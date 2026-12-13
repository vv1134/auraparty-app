import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Power, RefreshCw, Send, Volume2 } from 'lucide-react';
import { apiRequest, getWsUrl } from '../api';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { GiftModal } from '../components/GiftModal';
import { MiniGamesDrawer } from '../components/MiniGamesDrawer';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import {
  GiftItem,
  RoomGamesState,
  RoomMessage,
  RoomTheme,
  SeatMember,
  UserProfile,
} from '../types';

interface RoomDetail {
  id: string;
  room_code: string;
  title: string;
  host_id: string;
  host_name: string;
  host_avatar: string;
  theme_id: string;
  announcement: string;
  heat_score: number;
}

interface RoomViewProps {
  roomId: string;
  user: UserProfile;
  onRefreshUser: () => void;
  onBack: () => void;
  onOpenWallet: () => void;
  onToast: (msg: string) => void;
}

type MicPermissionState = 'idle' | 'live' | 'muted' | 'denied' | 'insecure';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export function RoomView({
  roomId,
  user,
  onRefreshUser,
  onBack,
  onOpenWallet,
  onToast,
}: RoomViewProps) {
  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [seats, setSeats] = useState<SeatMember[]>([]);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [themes, setThemes] = useState<RoomTheme[]>([]);
  const [gifts, setGifts] = useState<GiftItem[]>([]);
  const [chatFilter, setChatFilter] = useState<'all' | 'chat'>('all');
  const [chatText, setChatText] = useState('');
  const [giftModalVisible, setGiftModalVisible] = useState(false);
  const [gamesVisible, setGamesVisible] = useState(false);
  const [themeModalVisible, setThemeModalVisible] = useState(false);
  const [checkinVisible, setCheckinVisible] = useState(false);
  const [selectedOwnSeat, setSelectedOwnSeat] = useState<SeatMember | null>(null);
  const [selectedSpeakerSeat, setSelectedSpeakerSeat] = useState<SeatMember | null>(null);
  const [announcementModalVisible, setAnnouncementModalVisible] = useState(false);
  const [announcementInput, setAnnouncementInput] = useState('');
  const [floatingReaction, setFloatingReaction] = useState('');
  const [gamesState, setGamesState] = useState<RoomGamesState | null>(null);
  const [giftBanner, setGiftBanner] = useState('');

  // Live WebRTC Voice State
  const [micStatus, setMicStatus] = useState<MicPermissionState>('idle');
  const [micLevel, setMicLevel] = useState(0);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [speakingUsers, setSpeakingUsers] = useState<Record<string, boolean>>({});
  const [connectedPeersCount, setConnectedPeersCount] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const peerMicRef = useRef<Map<string, boolean>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const audioElemsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<number | null>(null);
  const lastSpeakingRef = useRef(false);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === 1) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const syncConnectedCount = useCallback(() => {
    setConnectedPeersCount(peersRef.current.size);
  }, []);

  const closePeer = useCallback(
    (peerId: string) => {
      const pc = peersRef.current.get(peerId);
      if (pc) {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.close();
        peersRef.current.delete(peerId);
      }
      const audio = audioElemsRef.current.get(peerId);
      if (audio) {
        audio.srcObject = null;
        audio.remove();
        audioElemsRef.current.delete(peerId);
      }
      pendingIceRef.current.delete(peerId);
      syncConnectedCount();
    },
    [syncConnectedCount]
  );

  const unlockRemoteAudio = useCallback(() => {
    let anyBlocked = false;
    for (const audio of audioElemsRef.current.values()) {
      audio.play().catch(() => {
        anyBlocked = true;
      });
    }
    setAudioBlocked(anyBlocked);
  }, []);

  const createPeerConnection = useCallback(
    (peerId: string) => {
      closePeer(peerId);
      const pc = new RTCPeerConnection(RTC_CONFIG);

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (evt) => {
        if (evt.candidate) {
          sendWs({
            type: 'rtc_ice',
            targetUserId: peerId,
            candidate: evt.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (evt) => {
        const stream = evt.streams[0] || new MediaStream([evt.track]);
        let audio = audioElemsRef.current.get(peerId);
        if (!audio) {
          audio = document.createElement('audio');
          audio.autoplay = true;
          audio.setAttribute('playsinline', 'true');
          audio.style.display = 'none';
          document.body.appendChild(audio);
          audioElemsRef.current.set(peerId, audio);
        }
        audio.srcObject = stream;
        audio.play().catch(() => setAudioBlocked(true));
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          closePeer(peerId);
        }
      };

      peersRef.current.set(peerId, pc);
      syncConnectedCount();
      return pc;
    },
    [closePeer, sendWs, syncConnectedCount]
  );

  const initiateOfferTo = useCallback(
    async (peerId: string) => {
      if (!localStreamRef.current) return;
      const pc = createPeerConnection(peerId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendWs({
        type: 'rtc_offer',
        targetUserId: peerId,
        sdp: pc.localDescription,
      });
    },
    [createPeerConnection, sendWs]
  );

  const stopVoiceMeter = useCallback(() => {
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicLevel(0);
    if (lastSpeakingRef.current) {
      lastSpeakingRef.current = false;
      sendWs({ type: 'rtc_speaking', isSpeaking: false });
      setSpeakingUsers((prev) => ({ ...prev, [user.id]: false }));
    }
  }, [sendWs, user.id]);

  const startVoiceMeter = useCallback(
    (stream: MediaStream) => {
      stopVoiceMeter();
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        const ctx = new AudioCtx();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        audioCtxRef.current = ctx;

        const data = new Uint8Array(analyser.frequencyBinCount);
        meterTimerRef.current = window.setInterval(() => {
          const track = stream.getAudioTracks()[0];
          if (!track || !track.enabled) {
            setMicLevel(0);
            if (lastSpeakingRef.current) {
              lastSpeakingRef.current = false;
              sendWs({ type: 'rtc_speaking', isSpeaking: false });
              setSpeakingUsers((prev) => ({ ...prev, [user.id]: false }));
            }
            return;
          }
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;
          const level = Math.min(100, Math.round((avg / 70) * 100));
          setMicLevel(level);
          const speaking = level > 14;
          if (speaking !== lastSpeakingRef.current) {
            lastSpeakingRef.current = speaking;
            sendWs({ type: 'rtc_speaking', isSpeaking: speaking });
            setSpeakingUsers((prev) => ({ ...prev, [user.id]: speaking }));
          }
        }, 160);
      } catch {
        // Ignore if AudioContext cannot start
      }
    },
    [sendWs, stopVoiceMeter, user.id]
  );

  const stopLocalMic = useCallback(() => {
    stopVoiceMeter();
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    sendWs({ type: 'rtc_stopped' });
    setMicStatus('idle');
    for (const peerId of Array.from(peersRef.current.keys())) {
      if (!peerMicRef.current.get(peerId)) {
        closePeer(peerId);
      }
    }
  }, [closePeer, sendWs, stopVoiceMeter]);

  const startLocalMic = useCallback(async () => {
    if (localStreamRef.current) {
      const track = localStreamRef.current.getAudioTracks()[0];
      if (track) track.enabled = true;
      setMicStatus('live');
      return true;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicStatus('insecure');
      onToast('Mic blocked: browser requires HTTPS (or localhost) for microphone access.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      localStreamRef.current = stream;
      setMicStatus('live');
      startVoiceMeter(stream);
      sendWs({ type: 'rtc_hello', hasMic: true });

      // Initiate WebRTC offers cleanly using deterministic ID tie-breaker for speaker<->speaker
      for (const [peerId, peerHasMic] of peerMicRef.current.entries()) {
        if (!peerHasMic || user.id < peerId) {
          initiateOfferTo(peerId).catch(() => {});
        }
      }
      return true;
    } catch {
      setMicStatus('denied');
      onToast('Microphone permission denied. Allow mic in browser site settings.');
      return false;
    }
  }, [initiateOfferTo, onToast, sendWs, startVoiceMeter, user.id]);

  const loadRoom = useCallback(async () => {
    const [roomRes, giftsRes] = await Promise.all([
      apiRequest<{
        room: RoomDetail;
        seats: SeatMember[];
        messages: RoomMessage[];
        themes: RoomTheme[];
      }>(`/api/rooms/${roomId}`),
      apiRequest<{ gifts: GiftItem[] }>('/api/gifts'),
    ]);
    setRoom(roomRes.room);
    setSeats(roomRes.seats);
    setMessages(roomRes.messages);
    setThemes(roomRes.themes);
    setGifts(giftsRes.gifts);
  }, [roomId]);

  useEffect(() => {
    loadRoom().catch((err) => onToast(err.message));
  }, [loadRoom, onToast]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    const ws = new WebSocket(getWsUrl());
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'join_room', roomId }));
    };

    ws.onmessage = async (evt) => {
      try {
        const data = JSON.parse(evt.data);
        if (data.type === 'chat_message' && data.message) {
          setMessages((prev) => [...prev.slice(-79), data.message]);
        } else if (data.type === 'seats_updated' && data.seats) {
          setSeats(data.seats);
          if (data.kickedUserId === user.id) {
            stopLocalMic();
            onToast('You were removed from the mic seat by Host/Admin.');
          }
        } else if (data.type === 'room_announcement' && data.announcement) {
          setRoom((prev) => (prev ? { ...prev, announcement: data.announcement } : prev));
        } else if (data.type === 'reaction' && data.emoji) {
          setFloatingReaction(`${data.userName}: ${data.emoji}`);
          setTimeout(() => setFloatingReaction(''), 2200);
        } else if (data.type === 'error_notice' && data.error) {
          onToast(data.error);
        } else if (data.type === 'gift_sent') {
          if (data.message) setMessages((prev) => [...prev.slice(-79), data.message]);
          if (data.seats) setSeats(data.seats);
          if (data.gift) {
            setGiftBanner(
              `${data.gift.senderName} sent ${data.gift.quantity}x ${data.gift.icon} ${data.gift.name} to ${data.gift.recipientName}!`
            );
            setTimeout(() => setGiftBanner(''), 3500);
          }
          onRefreshUser();
        } else if (data.type === 'game_state' && data.games) {
          setGamesState(data.games);
        } else if (data.type === 'theme_updated') {
          setRoom((prev) => (prev ? { ...prev, theme_id: data.themeId } : prev));
        } else if (data.type === 'rtc_speaking') {
          setSpeakingUsers((prev) => ({
            ...prev,
            [data.userId]: Boolean(data.isSpeaking),
          }));
        } else if (data.type === 'rtc_room_peers' && Array.isArray(data.peers)) {
          for (const p of data.peers) {
            peerMicRef.current.set(p.userId, Boolean(p.hasMic));
          }
        } else if (data.type === 'rtc_hello' && data.fromUserId) {
          const peerId = String(data.fromUserId);
          const peerHasMic = Boolean(data.hasMic);
          peerMicRef.current.set(peerId, peerHasMic);

          if (localStreamRef.current) {
            if (!peerHasMic || user.id < peerId) {
              initiateOfferTo(peerId).catch(() => {});
            }
          }
        } else if (data.type === 'rtc_peer_stopped' && data.fromUserId) {
          const peerId = String(data.fromUserId);
          peerMicRef.current.set(peerId, false);
          setSpeakingUsers((prev) => ({ ...prev, [peerId]: false }));
          if (!localStreamRef.current) {
            closePeer(peerId);
          }
        } else if (data.type === 'rtc_offer' && data.fromUserId && data.sdp) {
          const peerId = String(data.fromUserId);
          const pc = createPeerConnection(peerId);
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          const buffered = pendingIceRef.current.get(peerId) || [];
          pendingIceRef.current.delete(peerId);
          for (const cand of buffered) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendWs({
            type: 'rtc_answer',
            targetUserId: peerId,
            sdp: pc.localDescription,
          });
        } else if (data.type === 'rtc_answer' && data.fromUserId && data.sdp) {
          const peerId = String(data.fromUserId);
          const pc = peersRef.current.get(peerId);
          if (pc && pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
            const buffered = pendingIceRef.current.get(peerId) || [];
            pendingIceRef.current.delete(peerId);
            for (const cand of buffered) {
              await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            }
          }
        } else if (data.type === 'rtc_ice' && data.fromUserId && data.candidate) {
          const peerId = String(data.fromUserId);
          const pc = peersRef.current.get(peerId);
          if (pc && pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(data.candidate)).catch(() => {});
          } else {
            const list = pendingIceRef.current.get(peerId) || [];
            list.push(data.candidate);
            pendingIceRef.current.set(peerId, list);
          }
        }
      } catch {
        // Ignore malformed frame or transient RTC state
      }
    };

    return () => {
      stopLocalMic();
      for (const peerId of Array.from(peersRef.current.keys())) {
        closePeer(peerId);
      }
      ws.close();
      wsRef.current = null;
    };
  }, [
    closePeer,
    createPeerConnection,
    initiateOfferTo,
    onRefreshUser,
    roomId,
    sendWs,
    stopLocalMic,
    user.id,
  ]);

  const handleSeatAction = async (seatNumber: number, action: 'take' | 'leave' | 'toggle_mute') => {
    try {
      if (action === 'take') {
        await startLocalMic();
      } else if (action === 'leave') {
        stopLocalMic();
      } else if (action === 'toggle_mute') {
        if (!localStreamRef.current) {
          await startLocalMic();
        } else {
          const track = localStreamRef.current.getAudioTracks()[0];
          if (track) {
            track.enabled = !track.enabled;
            setMicStatus(track.enabled ? 'live' : 'muted');
          }
        }
      }

      const res = await apiRequest<{ seats: SeatMember[] }>(`/api/rooms/${roomId}/seats`, {
        method: 'POST',
        body: { seatNumber, action },
      });
      setSeats(res.seats);
      setSelectedOwnSeat(null);
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const mySeat = seats.find((s) => s.user_id === user.id);

  const handleQuickMicToggle = async () => {
    if (!mySeat) {
      const openSeat = seats.find(
        (s) => !s.user_id && (s.seat_number !== 1 || room?.host_id === user.id)
      );
      if (!openSeat) {
        onToast('All mic seats are currently occupied.');
        return;
      }
      await handleSeatAction(openSeat.seat_number, 'take');
      return;
    }
    if (micStatus === 'idle' || micStatus === 'denied' || micStatus === 'insecure') {
      await startLocalMic();
      return;
    }
    await handleSeatAction(mySeat.seat_number, 'toggle_mute');
  };

  const handleSeatTap = (seat: SeatMember) => {
    if (!seat.user_id) {
      handleSeatAction(seat.seat_number, 'take');
      return;
    }
    if (seat.user_id === user.id) {
      setSelectedOwnSeat(seat);
      return;
    }
    if (isHostOrAdmin && seat.seat_number >= 2) {
      setSelectedSpeakerSeat(seat);
      return;
    }
    setGiftModalVisible(true);
  };

  const isHostOrAdmin =
    room?.host_id === user.id || user.role === 'admin' || user.role === 'super_admin';

  const handleKickSpeaker = async (seatNumber: number) => {
    try {
      const res = await apiRequest<{ seats: SeatMember[] }>(`/api/rooms/${roomId}/kick-seat`, {
        method: 'POST',
        body: { seatNumber },
      });
      setSeats(res.seats);
      setSelectedSpeakerSeat(null);
      onToast(`Vacated seat #${seatNumber}`);
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/api/rooms/${roomId}/announcement`, {
        method: 'PATCH',
        body: { announcement: announcementInput.trim() },
      });
      setAnnouncementModalVisible(false);
      onToast('Announcement updated!');
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const handleSendChat = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed) return;
    sendWs({ type: 'chat', content: trimmed });
    setChatText('');
  };

  const activeTheme =
    themes.find((t) => t.id === room?.theme_id) || {
      id: 'emerald_palace',
      name: 'Emerald Crescent',
      bgTop: '#062c1e',
      bgBottom: '#0b4a33',
      accent: '#f3c14b',
    };

  const displayedMessages =
    chatFilter === 'chat' ? messages.filter((m) => m.type === 'chat') : messages;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: `linear-gradient(180deg, ${activeTheme.bgTop} 0%, ${activeTheme.bgBottom} 55%, ${activeTheme.bgTop} 100%)`,
        color: '#fff',
        position: 'relative',
      }}
    >
      {/* Top Room Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 14px 6px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(255,255,255,0.1)',
            borderRadius: 24,
            padding: '5px 12px',
          }}
        >
          <AvatarDisplay avatarUrl={room?.host_avatar} size={32} fallback="👑" />
          <div>
            <div style={{ fontWeight: 800, fontSize: 13 }}>{room?.title || 'Loading...'}</div>
            <div style={{ fontSize: 11, color: 'var(--text-emerald)' }}>
              ID: {room?.room_code || '---'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => loadRoom()} style={ctrlBtnStyle} title="Refresh">
            <RefreshCw size={15} />
          </button>
          <button
            onClick={() => {
              stopLocalMic();
              onBack();
            }}
            style={ctrlBtnStyle}
            title="Leave Room"
          >
            <Power size={15} />
          </button>
        </div>
      </div>

      {/* Sub-bar: Heat, Coins, Live Mic Control & Audio Unlock */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 14px 8px', flexWrap: 'wrap' }}>
        <span style={chipStyle}>🏆 {room?.heat_score || 0}</span>
        <span style={chipStyle}>🪙 {user.coinBalance.toLocaleString()}</span>

        <button
          onClick={handleQuickMicToggle}
          style={{
            ...chipStyle,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            cursor: 'pointer',
            background:
              micStatus === 'live'
                ? 'rgba(46, 201, 107, 0.35)'
                : micStatus === 'denied' || micStatus === 'insecure'
                ? 'rgba(220, 38, 38, 0.35)'
                : 'rgba(245, 194, 66, 0.2)',
            borderColor: micStatus === 'live' ? '#2ec96b' : 'rgba(245,194,66,0.45)',
          }}
        >
          {micStatus === 'live' ? <Mic size={12} /> : <MicOff size={12} />}
          <span>
            {micStatus === 'live'
              ? `Mic Live (${micLevel}%)`
              : micStatus === 'muted'
              ? 'Mic Muted'
              : micStatus === 'denied'
              ? 'Mic Blocked'
              : micStatus === 'insecure'
              ? 'HTTPS Needed for Mic'
              : 'Tap to Speak'}
          </span>
        </button>

        {audioBlocked ? (
          <button
            onClick={unlockRemoteAudio}
            style={{
              ...chipStyle,
              background: 'var(--gold-primary)',
              color: 'var(--text-dark)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <Volume2 size={12} />
            <span>Enable Audio</span>
          </button>
        ) : connectedPeersCount > 0 ? (
          <span style={chipStyle}>🔊 {connectedPeersCount} Voice Peer</span>
        ) : null}
      </div>

      {micStatus === 'idle' ? (
        <div style={{ padding: '0 14px 8px' }}>
          <button
            onClick={handleQuickMicToggle}
            className="gold-btn"
            style={{
              width: '100%',
              padding: '9px 14px',
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <Mic size={16} />
            <span>
              {mySeat
                ? 'Allow Microphone Permission to Talk Live'
                : 'Take Seat & Allow Microphone to Talk'}
            </span>
          </button>
        </div>
      ) : null}

      {micStatus === 'insecure' || micStatus === 'denied' ? (
        <div
          style={{
            margin: '0 14px 8px',
            padding: '8px 10px',
            borderRadius: 12,
            background: 'rgba(220, 38, 38, 0.22)',
            border: '1px solid rgba(255, 148, 148, 0.5)',
            fontSize: 11,
            color: '#ffd6d6',
            lineHeight: 1.4,
          }}
        >
          {micStatus === 'insecure'
            ? `Browser blocked mic on ${window.location.origin} (plain HTTP). Open the HTTPS URL on port 4443 (https://<LAN-IP>:4443) or http://localhost:4000 so Chrome asks for Mic Permission!`
            : 'Microphone permission was denied. Enable Microphone in your browser site settings and tap Mic again.'}
        </div>
      ) : null}

      {/* 8 Golden Mic Seats Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 10,
          padding: '6px 10px 10px',
        }}
      >
        {seats.map((seat) => {
          const isHostSeat = seat.seat_number === 1;
          const occupied = Boolean(seat.user_id);
          const isSpeaking = Boolean(seat.user_id && speakingUsers[seat.user_id]);
          return (
            <button
              key={seat.seat_number}
              onClick={() => handleSeatTap(seat)}
              style={{
                background: 'none',
                border: 'none',
                color: '#fff',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: '50%',
                  border: `2.5px solid ${
                    isSpeaking
                      ? '#4eff9f'
                      : occupied
                      ? '#2ec96b'
                      : isHostSeat
                      ? '#ffd863'
                      : 'var(--gold-primary)'
                  }`,
                  boxShadow: isSpeaking ? '0 0 14px rgba(78, 255, 159, 0.85)' : 'none',
                  background: occupied ? 'rgba(25,156,77,0.35)' : 'rgba(0,0,0,0.32)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  position: 'relative',
                }}
              >
                {occupied ? (
                  <AvatarDisplay avatarUrl={seat.avatar_url} size={52} fallback="🎤" />
                ) : (
                  <span style={{ fontSize: 22 }}>{isHostSeat ? '🎙️' : '🪑'}</span>
                )}
                {occupied && seat.is_muted ? (
                  <span
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      right: 0,
                      background: '#111',
                      borderRadius: 8,
                      fontSize: 10,
                      padding: '1px 3px',
                    }}
                  >
                    🔇
                  </span>
                ) : null}
              </div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  marginTop: 4,
                  maxWidth: 74,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {occupied ? seat.name : isHostSeat ? 'Host' : `No.${seat.seat_number}`}
              </div>
              <div style={{ fontSize: 10, color: '#f3b7d8' }}>♡ {seat.charm_in_room}</div>
            </button>
          );
        })}
      </div>

      {giftBanner || floatingReaction ? (
        <div
          style={{
            margin: '0 14px 6px',
            borderRadius: 16,
            padding: '6px 12px',
            background: 'linear-gradient(135deg, #ffdf6d 0%, #f5b82e 100%)',
            color: 'var(--text-dark)',
            fontWeight: 800,
            fontSize: 12,
            textAlign: 'center',
          }}
        >
          {giftBanner ? `🎉 ${giftBanner}` : floatingReaction}
        </div>
      ) : null}

      {/* Chat Area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '0 14px', minHeight: 0, position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8, flexWrap: 'wrap' }}>
          {(['all', 'chat'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setChatFilter(f)}
              style={{
                background: 'none',
                border: 'none',
                borderBottom: chatFilter === f ? '2px solid var(--gold-primary)' : '2px solid transparent',
                color: chatFilter === f ? '#fff' : 'rgba(255,255,255,0.55)',
                fontWeight: 700,
                fontSize: 14,
                padding: '2px 0',
                cursor: 'pointer',
              }}
            >
              {f === 'all' ? 'All' : 'Chat'}
            </button>
          ))}
          {isHostOrAdmin ? (
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
              <button
                onClick={() => {
                  setAnnouncementInput(room?.announcement || '');
                  setAnnouncementModalVisible(true);
                }}
                style={{
                  background: 'rgba(255,255,255,0.12)',
                  border: '1px solid rgba(245,194,66,0.45)',
                  borderRadius: 12,
                  padding: '4px 8px',
                  color: 'var(--gold-light)',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                📢 Notice
              </button>
              <button
                onClick={() => setThemeModalVisible(true)}
                style={{
                  background: 'rgba(245,194,66,0.2)',
                  border: '1px solid var(--gold-primary)',
                  borderRadius: 12,
                  padding: '4px 8px',
                  color: 'var(--gold-light)',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                🎨 Theme
              </button>
            </div>
          ) : null}
        </div>

        <div
          style={{
            background: 'rgba(0,0,0,0.34)',
            borderRadius: 12,
            padding: '7px 10px',
            marginBottom: 6,
            border: '1px solid rgba(166,222,193,0.22)',
            fontSize: 11,
            color: '#bde7d2',
            lineHeight: 1.4,
          }}
        >
          📢 {room?.announcement || 'Tap any seat to grant Microphone permission & speak live via WebRTC.'}
        </div>

        {/* Live Reaction Strip */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
          {['👏', '❤️', '🔥', '😂', '👑', '🎉'].map((emoji) => (
            <button
              key={emoji}
              onClick={() => sendWs({ type: 'reaction', emoji })}
              style={{
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(245,194,66,0.25)',
                borderRadius: 14,
                padding: '3px 8px',
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              {emoji}
            </button>
          ))}
        </div>

        <div className="scroll-area" style={{ paddingRight: 64, paddingBottom: 10 }}>
          {displayedMessages.map((m) => (
            <div
              key={m.id}
              style={{
                background:
                  m.type === 'gift'
                    ? 'rgba(245,194,66,0.25)'
                    : m.type === 'system'
                    ? 'rgba(255,255,255,0.09)'
                    : 'rgba(0,0,0,0.32)',
                border: m.type === 'gift' ? '1px solid var(--gold-primary)' : 'none',
                borderRadius: 12,
                padding: '6px 10px',
                marginBottom: 6,
                fontSize: 12,
                lineHeight: 1.4,
                maxWidth: '94%',
              }}
            >
              <strong style={{ color: 'var(--gold-light)' }}>{m.sender_name}: </strong>
              {m.content}
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>

        {/* Right Floating Shortcuts */}
        <div
          style={{
            position: 'absolute',
            right: 12,
            bottom: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <button onClick={() => setCheckinVisible(true)} style={floatShortcutStyle}>
            <span style={{ fontSize: 20 }}>🎁</span>
            <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--gold-light)' }}>receive</span>
          </button>
          <button onClick={() => setGamesVisible(true)} style={floatShortcutStyle}>
            <span style={{ fontSize: 20 }}>🎮</span>
            <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--gold-light)' }}>Games</span>
          </button>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <form
        onSubmit={handleSendChat}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 12px 12px',
          background: 'rgba(0,0,0,0.35)',
        }}
      >
        <input
          value={chatText}
          onChange={(e) => setChatText(e.target.value)}
          placeholder="Topics share with everyone"
          style={{
            flex: 1,
            background: 'rgba(255,255,255,0.12)',
            border: 'none',
            borderRadius: 20,
            padding: '9px 14px',
            color: '#fff',
            fontSize: 13,
            outline: 'none',
          }}
        />
        <button
          type="submit"
          style={{
            width: 34,
            height: 34,
            borderRadius: '50%',
            border: 'none',
            background: 'rgba(245,194,66,0.28)',
            color: 'var(--gold-light)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <Send size={15} />
        </button>
        <button
          type="button"
          onClick={() => setGiftModalVisible(true)}
          style={{
            width: 44,
            height: 44,
            borderRadius: '50%',
            border: '1.5px solid var(--gold-light)',
            background: 'linear-gradient(135deg, #27b85c 0%, #12853e 100%)',
            fontSize: 20,
            cursor: 'pointer',
          }}
        >
          🎁
        </button>
        <button
          type="button"
          onClick={() => setGamesVisible(true)}
          style={actionCircleStyle}
        >
          🎮
        </button>
        <button
          type="button"
          onClick={onOpenWallet}
          style={actionCircleStyle}
        >
          🪙
        </button>
      </form>

      <GiftModal
        visible={giftModalVisible}
        onClose={() => setGiftModalVisible(false)}
        gifts={gifts}
        seats={seats}
        currentUserId={user.id}
        coinBalance={user.coinBalance}
        onOpenWallet={() => {
          setGiftModalVisible(false);
          onOpenWallet();
        }}
        onSendGift={async ({ recipientId, giftId, quantity }) => {
          await apiRequest('/api/gifts/send', {
            method: 'POST',
            body: { roomId, recipientId, giftId, quantity },
          });
          onRefreshUser();
        }}
      />

      <MiniGamesDrawer
        visible={gamesVisible}
        onClose={() => setGamesVisible(false)}
        games={gamesState}
        currentUserId={user.id}
        onSendWs={sendWs}
        onOpenCheckin={() => setCheckinVisible(true)}
      />

      {/* Own Seat Control Modal */}
      {selectedOwnSeat ? (
        <div className="modal-backdrop" onClick={() => setSelectedOwnSeat(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--text-dark)' }}>
            <h3 style={{ margin: '0 0 10px' }}>Seat #{selectedOwnSeat.seat_number} Controls</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                className="gold-btn"
                onClick={() => handleSeatAction(selectedOwnSeat.seat_number, 'toggle_mute')}
              >
                {micStatus === 'muted' || selectedOwnSeat.is_muted
                  ? 'Unmute Live Mic 🎙️'
                  : 'Mute Live Mic 🔇'}
              </button>
              <button
                onClick={() => handleSeatAction(selectedOwnSeat.seat_number, 'leave')}
                style={{
                  borderRadius: 999,
                  padding: '10px 16px',
                  border: 'none',
                  background: 'var(--danger)',
                  color: '#fff',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Leave Mic Seat
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Host / Admin Moderation Modal for Other Seated Speakers */}
      {selectedSpeakerSeat ? (
        <div className="modal-backdrop" onClick={() => setSelectedSpeakerSeat(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--text-dark)' }}>
            <h3 style={{ margin: '0 0 10px' }}>
              Seat #{selectedSpeakerSeat.seat_number}: {selectedSpeakerSeat.name}
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                className="emerald-btn"
                onClick={() => {
                  setSelectedSpeakerSeat(null);
                  setGiftModalVisible(true);
                }}
              >
                🎁 Send Creator Gift
              </button>
              <button
                onClick={() => handleKickSpeaker(selectedSpeakerSeat.seat_number)}
                style={{
                  borderRadius: 999,
                  padding: '10px 16px',
                  border: 'none',
                  background: 'var(--danger)',
                  color: '#fff',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                ⛔ Remove Speaker from Seat
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Room Announcement Modal */}
      {announcementModalVisible ? (
        <div className="modal-backdrop" onClick={() => setAnnouncementModalVisible(false)}>
          <form className="modal-card" onSubmit={handleSaveAnnouncement} onClick={(e) => e.stopPropagation()} style={{ color: 'var(--text-dark)' }}>
            <h3 style={{ margin: '0 0 10px' }}>📢 Update Room Announcement</h3>
            <textarea
              className="input-sand"
              rows={3}
              value={announcementInput}
              onChange={(e) => setAnnouncementInput(e.target.value)}
              placeholder="Write room announcement..."
              required
            />
            <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
              <button
                type="button"
                onClick={() => setAnnouncementModalVisible(false)}
                style={{
                  padding: '10px 16px',
                  borderRadius: 18,
                  border: 'none',
                  background: 'var(--sandstone-muted)',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button type="submit" className="emerald-btn" style={{ flex: 1 }}>
                Update
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Host Theme Modal */}
      {themeModalVisible ? (
        <div className="modal-backdrop" onClick={() => setThemeModalVisible(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--text-dark)' }}>
            <h3 style={{ margin: '0 0 12px' }}>Select Room Theme</h3>
            {themes.map((t) => (
              <button
                key={t.id}
                onClick={async () => {
                  await apiRequest(`/api/rooms/${roomId}/theme`, {
                    method: 'PATCH',
                    body: { themeId: t.id },
                  });
                  setThemeModalVisible(false);
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 6px',
                  background: 'none',
                  border: 'none',
                  borderBottom: '1px solid var(--divider)',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <span style={{ width: 20, height: 20, borderRadius: '50%', background: t.bgBottom }} />
                <span>{t.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <DailyCheckinModal
        visible={checkinVisible}
        onClose={() => setCheckinVisible(false)}
        streak={user.checkinStreak}
        checkedInToday={false}
        onSuccess={onRefreshUser}
      />
    </div>
  );
}

const ctrlBtnStyle: React.CSSProperties = {
  width: 32,
  height: 32,
  borderRadius: '50%',
  border: 'none',
  background: 'rgba(255,255,255,0.14)',
  color: '#fff',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
};

const chipStyle: React.CSSProperties = {
  background: 'rgba(0,0,0,0.28)',
  borderRadius: 12,
  padding: '4px 10px',
  border: '1px solid rgba(245,194,66,0.3)',
  color: 'var(--gold-light)',
  fontSize: 11,
  fontWeight: 700,
};

const floatShortcutStyle: React.CSSProperties = {
  background: 'rgba(0,0,0,0.45)',
  borderRadius: 14,
  padding: '5px 8px',
  border: '1px solid var(--gold-border)',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  cursor: 'pointer',
};

const actionCircleStyle: React.CSSProperties = {
  width: 38,
  height: 38,
  borderRadius: '50%',
  border: 'none',
  background: 'rgba(255,255,255,0.14)',
  fontSize: 18,
  cursor: 'pointer',
};

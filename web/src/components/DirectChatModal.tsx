import { useCallback, useEffect, useRef, useState } from 'react';
import { ImagePlus, Send, Smile, X } from 'lucide-react';
import { apiRequest, resolveMediaUrl } from '../api';
import { ANIMATED_STICKERS } from '../utils/animatedStickers';
import { resizeImageToDataUrl } from '../utils/imageResize';
import { AvatarDisplay } from './AvatarDisplay';
import { DirectChatSkeleton } from './AppSkeleton';
import { VipName } from './VipName';
import { BadgeChip } from './badges/BadgeChip';

export interface ChatPeer {
  id: string;
  uid?: string;
  name: string;
  avatar_url?: string;
  vip_level?: number;
  user_level?: number;
  equipped_frame?: string;
  equipped_badge?: string;
}

interface DirectChatModalProps {
  peer: ChatPeer | null;
  currentUserId: string;
  onClose: () => void;
  onOpenProfile?: (peerId: string) => void;
  onToast?: (msg: string) => void;
}

interface DmRow {
  id: string;
  sender_id: string;
  receiver_id?: string;
  content: string;
  image_url?: string;
  created_at: string;
}

export function DirectChatModal({ peer, currentUserId, onClose, onOpenProfile, onToast }: DirectChatModalProps) {
  const [messages, setMessages] = useState<DmRow[]>([]);
  const [loadingThread, setLoadingThread] = useState(true);
  const [text, setText] = useState('');
  const [pendingPhoto, setPendingPhoto] = useState('');
  const [zoomPhoto, setZoomPhoto] = useState('');
  const [showStickers, setShowStickers] = useState(false);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadThread = useCallback(async () => {
    if (!peer?.id) return;
    setLoadingThread(true);
    try {
      const res = await apiRequest<{ messages: DmRow[] }>(`/api/messages/dm/${peer.id}`);
      setMessages(res.messages || []);
    } finally {
      setLoadingThread(false);
    }
  }, [peer?.id]);

  useEffect(() => {
    setMessages([]);
    loadThread().catch(() => {});
  }, [loadThread]);

  useEffect(() => {
    if (!peer?.id) return;
    const onIncoming = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.sender_id === peer.id || detail?.receiver_id === peer.id) {
        setMessages((prev) => (prev.some((m) => m.id === detail.id) ? prev : [...prev, detail]));
      }
    };
    window.addEventListener('auraparty-dm', onIncoming);
    return () => window.removeEventListener('auraparty-dm', onIncoming);
  }, [peer?.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!peer) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = text.trim();
    if ((!content && !pendingPhoto) || sending) return;
    setSending(true);
    try {
      const res = await apiRequest<{ message: DmRow }>('/api/messages/dm', {
        method: 'POST',
        body: { receiverId: peer.id, content, imageDataUrl: pendingPhoto || undefined },
      });
      setMessages((prev) => [...prev, res.message]);
      setText('');
      setPendingPhoto('');
    } catch (err: any) {
      onToast?.(err.message || 'Could not send message');
    } finally {
      setSending(false);
    }
  };

  const handleSendSticker = async (stickerUrl: string) => {
    if (sending) return;
    setSending(true);
    setShowStickers(false);
    try {
      const res = await apiRequest<{ message: DmRow }>('/api/messages/dm', {
        method: 'POST',
        body: { receiverId: peer.id, content: '', stickerUrl },
      });
      setMessages((prev) => [...prev, res.message]);
    } catch (err: any) {
      onToast?.(err.message || 'Could not send sticker');
    } finally {
      setSending(false);
    }
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setPendingPhoto(dataUrl);
    } catch (err: any) {
      onToast?.(err.message || 'Could not read image');
    }
  };

  return (
    <div className="modal-backdrop bottom" style={{ zIndex: 120 }} onClick={onClose}>
      <div
        data-theme="nocturne"
        className="modal-sheet"
        style={{
          height: '76vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'linear-gradient(180deg, #131836 0%, #090d1e 100%)',
          color: '#fff',
          borderTop: '2px solid var(--gold-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            paddingBottom: 10,
            borderBottom: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          <button
            onClick={() => onOpenProfile?.(peer.id)}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              color: '#fff',
              cursor: 'pointer',
              flex: 1,
              textAlign: 'left',
            }}
          >
            <AvatarDisplay
              avatarUrl={peer.avatar_url}
              size={42}
              frameId={peer.equipped_frame}
              userLevel={peer.user_level}
            />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 15 }}>
                  <VipName name={peer.name} vipLevel={peer.vip_level} uid={peer.uid} />
                </strong>
                {peer.equipped_badge ? <BadgeChip badgeId={peer.equipped_badge} compact /> : null}
              </div>
              {peer.uid ? <div style={{ fontSize: 11, color: '#94a3b8' }}>UID: {peer.uid} • Tap to view profile</div> : null}
            </div>
          </button>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.12)',
              border: 'none',
              borderRadius: '50%',
              width: 30,
              height: 30,
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="scroll-area" style={{ flex: 1, padding: '12px 4px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {loadingThread && messages.length === 0 ? (
            <DirectChatSkeleton />
          ) : messages.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: 12, marginTop: 32 }}>
              Start a private conversation with {peer.name}!
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.sender_id === currentUserId;
              const isSticker = String(m.image_url || '').startsWith('/assets/stickers_anim/');
              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: mine ? 'flex-end' : 'flex-start',
                    maxWidth: '78%',
                    background: isSticker
                      ? 'rgba(15, 23, 42, 0.55)'
                      : mine
                      ? 'linear-gradient(135deg, #27b85c, #0f766e)'
                      : 'rgba(255,255,255,0.1)',
                    border: isSticker
                      ? '1px solid rgba(250, 204, 21, 0.35)'
                      : mine
                      ? '1px solid #6ee7b7'
                      : '1px solid rgba(255,255,255,0.14)',
                    borderRadius: 14,
                    padding: isSticker ? '6px 10px' : '8px 12px',
                    fontSize: 13,
                    color: '#fff',
                  }}
                >
                  {m.image_url ? (
                    isSticker ? (
                      <img
                        src={resolveMediaUrl(m.image_url)}
                        alt="Animated Sticker"
                        style={{ width: 82, height: 82, objectFit: 'contain', display: 'block', margin: '0 auto' }}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setZoomPhoto(resolveMediaUrl(m.image_url))}
                        style={{
                          display: 'block',
                          padding: 0,
                          border: 'none',
                          background: 'none',
                          cursor: 'pointer',
                          marginBottom: m.content ? 6 : 0,
                          borderRadius: 10,
                          overflow: 'hidden',
                        }}
                      >
                        <img
                          src={resolveMediaUrl(m.image_url)}
                          alt="Chat attachment"
                          style={{ maxWidth: 210, maxHeight: 220, borderRadius: 10, display: 'block', objectFit: 'cover' }}
                        />
                      </button>
                    )
                  ) : null}
                  {m.content ? <div>{m.content}</div> : null}
                  <div style={{ fontSize: 9, opacity: 0.7, marginTop: 3, textAlign: mine ? 'right' : 'left' }}>
                    {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {pendingPhoto ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 6 }}>
            <div style={{ position: 'relative' }}>
              <img
                src={pendingPhoto}
                alt="Preview"
                style={{ width: 56, height: 56, borderRadius: 10, objectFit: 'cover', border: '1.5px solid #fde047' }}
              />
              <button
                type="button"
                onClick={() => setPendingPhoto('')}
                style={{
                  position: 'absolute',
                  top: -6,
                  right: -6,
                  width: 18,
                  height: 18,
                  borderRadius: '50%',
                  border: 'none',
                  background: '#ef4444',
                  color: '#fff',
                  fontSize: 10,
                  fontWeight: 900,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>
            <span style={{ fontSize: 11, color: '#fde047' }}>Photo ready — tap Send!</span>
          </div>
        ) : null}

        {showStickers ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(6, 1fr)',
              gap: 6,
              padding: '8px 6px',
              marginTop: 6,
              borderRadius: 12,
              background: 'rgba(15, 23, 42, 0.92)',
              border: '1px solid rgba(250, 204, 21, 0.35)',
              maxHeight: 170,
              overflowY: 'auto',
            }}
          >
            {ANIMATED_STICKERS.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => handleSendSticker(st.url)}
                style={{
                  background: 'rgba(255,255,255,0.06)',
                  border: `1px solid ${st.ring}55`,
                  borderRadius: 10,
                  padding: 4,
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 2,
                }}
              >
                <img src={st.url} alt={st.label} style={{ width: 38, height: 38, objectFit: 'contain' }} />
                <span style={{ fontSize: 8.5, color: '#cbd5e1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>
                  {st.label}
                </span>
              </button>
            ))}
          </div>
        ) : null}

        <form onSubmit={handleSend} style={{ display: 'flex', alignItems: 'center', gap: 6, paddingTop: 8 }}>
          <button
            type="button"
            onClick={() => setShowStickers((v) => !v)}
            title="Animated Stickers"
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: showStickers ? 'rgba(250,204,21,0.22)' : 'rgba(255,255,255,0.12)',
              border: '1px solid rgba(250,204,21,0.45)',
              color: '#fde047',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <Smile size={18} />
          </button>
          <label
            title="Send Photo"
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: 'rgba(255,255,255,0.12)',
              border: '1px solid rgba(250,204,21,0.45)',
              color: '#fde047',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <ImagePlus size={18} />
            <input type="file" accept="image/*" onChange={handlePickPhoto} style={{ display: 'none' }} />
          </label>
          <input
            className="input-sand"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={pendingPhoto ? 'Optional caption...' : `Message ${peer.name}...`}
            style={{ flex: 1, minWidth: 0 }}
          />
          <button
            type="submit"
            disabled={sending}
            className="gold-btn"
            style={{ padding: '0 14px', height: 38, display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}
          >
            <Send size={15} /> Send
          </button>
        </form>
      </div>

      {zoomPhoto ? (
        <div
          className="modal-backdrop"
          style={{ zIndex: 140, background: 'rgba(0,0,0,0.88)' }}
          onClick={() => setZoomPhoto('')}
        >
          <img
            src={zoomPhoto}
            alt="Full Photo"
            style={{ maxWidth: '94vw', maxHeight: '84vh', borderRadius: 14, border: '2px solid #fde047', objectFit: 'contain' }}
          />
        </div>
      ) : null}
    </div>
  );
}

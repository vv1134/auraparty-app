import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ChevronLeft, ChevronRight, Hand, Heart, Lock, Mic, MicOff, Minimize2, Music, Pause, Play, Power, RefreshCw, Rocket, Send, Settings, Shield, Smile, Swords, Trash2, Tv, Unlock, Upload, Users, Video, VideoOff, Volume2 } from 'lucide-react';
import { apiRequest, getServerBaseUrl, getWsUrl, isNativeAndroidApk, nativeVibrate, resolveMediaUrl } from '../api';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { formatUserLevelBadge, formatUserVipBadge, VipName } from '../components/VipName';
import { GiftModal } from '../components/GiftModal';
import { MiniGamesDrawer } from '../components/MiniGamesDrawer';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import { GiftAnimationOverlay } from '../components/GiftAnimationOverlay';
import { BeautyFilterPreset, LiveVideoTile } from '../components/LiveVideoTile';
import { LuxuryGiftArt } from '../components/gifts/LuxuryGiftArt';
import { LiveStageCanvas } from '../components/LiveStageCanvas';
import { ErrorRetryCard, RoomStageSkeleton } from '../components/AppSkeleton';
import { BadgeChip } from '../components/badges/BadgeChip';
import { AuraIcon, AuraIconName } from '../components/icons/AuraSvgIcons';
import { KickHistoryItem, ModListUser, RoomSettingsModal } from '../components/RoomSettingsModal';
import { resizeImageToDataUrl } from '../utils/imageResize';
import { ANIMATED_STICKERS, resolveStickerSpec } from '../utils/animatedStickers';
import { AppThemeId, getAppTheme } from '../utils/appTheme';
import { computeRoomLevel, ROOM_LEVEL_SPECS } from '../utils/vipTiers';
import { getRoomThroneTier } from '../utils/profileTier';
import { hasGopGopCard, isVideoEntranceEffect, resolveVideoEntrance, resolveVideoEntranceForUser } from '../utils/sheruUtils';
import { createSheruVoiceProcessor, SheruVoiceHandle } from '../utils/sheruVoiceFx';

const ROOM_LOGO_PRESETS: Array<{ id: string; label: string; icon: AuraIconName }> = [
  { id: 'crown_emerald', label: 'Crown', icon: 'crown' },
  { id: 'lion_gold', label: 'Lion', icon: 'lion' },
  { id: 'tiger_flame', label: 'Tiger', icon: 'tiger' },
  { id: 'music_party', label: 'Stage', icon: 'party' },
  { id: 'game_arena', label: 'Games', icon: 'gamepad' },
  { id: 'palace_royal', label: 'Palace', icon: 'palace' },
];

const ROOM_PROMO_GAMES: Array<{
  id: string;
  title: string;
  hook: string;
  tag: string;
  thumb: string;
  action: 'center' | 'drawer';
}> = [
  { id: 'royal_roulette', title: 'Royal Roulette', hook: '200x Jili Wheel', tag: 'NEW', thumb: '/assets/art/game_roulette.jpg', action: 'center' },
  { id: 'mines', title: 'Royal Mines', hook: '5x5 Gem Vault', tag: 'NEW', thumb: '/assets/art/game_mines.svg', action: 'center' },
  { id: 'greedy_cat', title: 'Greedy Cat', hook: '45x Food Feast', tag: 'HOT', thumb: '/assets/games/sprites/cat_mascot_king.png', action: 'center' },
  { id: 'teen_patti', title: 'Teen Patti', hook: '3-Chair 2.85x', tag: 'NEW', thumb: '/assets/games/sprites/tp_throne_sapphire.png', action: 'center' },
  { id: 'ludo', title: 'Royal Ludo', hook: '1v1 & 4P Match', tag: 'LIVE', thumb: '/assets/games/sprites/piece_ludo_crown.png', action: 'center' },
  { id: 'carrom', title: 'Carrom Arena', hook: 'Live Striker PvP', tag: 'PVP', thumb: '/assets/games/sprites/piece_carrom_striker.png', action: 'drawer' },
  { id: 'lucky_olympus', title: 'Lucky Olympus', hook: 'Zeus Jackpot', tag: 'WIN', thumb: '/assets/games/sprites/piece_olympus_orb.png', action: 'center' },
  { id: 'lion_tiger', title: 'Lion vs Tiger', hook: 'Royal Arena', tag: 'HOT', thumb: '/assets/games/sprites/beast_lion_crest.png', action: 'center' },
  { id: 'crash', title: 'Space Crash', hook: 'Up to 25x', tag: 'TURBO', thumb: '/assets/games/sprites/crash_starship.png', action: 'center' },
  { id: 'fishing', title: 'Ocean Fishing', hook: 'Gold Cannon', tag: 'FUN', thumb: '/assets/games/sprites/fish_shark.png', action: 'center' },
  { id: 'slot_frenzy', title: 'Slot Frenzy', hook: 'Triple 777', tag: 'SPIN', thumb: '/assets/games/sprites/sym_lucky_777.png', action: 'center' },
  { id: 'chicken_cross', title: 'Chicken Cross', hook: 'Dash Lanes', tag: 'NEW', thumb: '/assets/games/sprites/chicken_hero.png', action: 'center' },
];
import {
  EntranceEvent,
  GiftAnimEvent,
  GiftItem,
  GlobalBanner,
  LuckyBag,
  RoomGamesState,
  RoomMessage,
  RoomPkState,
  RoomRocket,
  RoomTheme,
  SeatMember,
  TopGifter,
  UserProfile,
} from '../types';
import {
  getSharedAudioContext,
  isAmbientMusicPlaying,
  isEffectsEnabled,
  isSoundEnabled,
  playEntranceFanfare,
  playGiftFanfare,
  playPkEventSfx,
  playRoomActionSfx,
  setExternalAudioDucked,
  setSfxDuckLevel,
  toggleAmbientMusic,
} from '../utils/soundFx';

interface RoomDetail {
  host_vip?: number;
  id: string;
  room_code: string;
  title: string;
  host_id: string;
  host_name: string;
  host_avatar: string;
  host_role?: string;
  theme_id: string;
  logo_url?: string;
  rules?: string;
  announcement: string;
  heat_score: number;
  member_count?: number;
  peak_visitors?: number;
  room_level?: number;
  room_mode?: 'party' | 'duo_1v1' | 'video_live' | 'video_pk';
  likes_count?: number;
  celebrity_seat_enabled?: number | boolean;
  public_chat_enabled?: number | boolean;
  has_passcode?: boolean;
  passcode?: string;
  mic_mode?: number;
  super_mic_enabled?: number | boolean;
  mic_access?: 'anyone' | 'invite_only' | 'admin_only';
}

interface VisitorMember {
  userId: string;
  id?: string;
  uid?: string;
  custom_uid?: string;
  name: string;
  avatarUrl?: string;
  avatar_url?: string;
  userLevel?: number;
  vipLevel?: number;
  equippedBadge?: string;
  equipped_enter_effect?: string;
  equippedEnterEffect?: string;
}

interface MicRequestMember {
  userId: string;
  name: string;
  avatarUrl?: string;
  userLevel?: number;
  seatNumber?: number;
}

interface RoomViewProps {
  roomId: string;
  user: UserProfile;
  onRefreshUser: () => void;
  onBack: () => void;
  onMinimize?: (info: { id: string; title: string; avatar: string }) => void;
  onOpenWallet: () => void;
  onOpenStore: (tab: 'store' | 'love' | 'backpack') => void;
  onOpenGameCenter: (gameId?: string) => void;
  onLuckyBagEvent: (bag: LuckyBag | null) => void;
  onGlobalBannerEvent: (banner: GlobalBanner) => void;
  onOpenProfile?: (
    userIdOrUid: string,
    seatMod?: {
      roomId: string;
      seatNumber: number;
      isLocked?: boolean;
      onUpdated?: () => void;
    }
  ) => void;
  onToast: (msg: string) => void;
}

type MicPermissionState = 'idle' | 'live' | 'muted' | 'denied' | 'insecure';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

function buildVideoEmbedUrl(
  provider: 'youtube' | 'vimeo' | 'dailymotion' | 'gdrive',
  videoId: string,
  startSec: number,
  isPlaying: boolean
): string {
  const base = getServerBaseUrl().replace(/\/+$/, '');
  const params = new URLSearchParams({
    provider,
    id: videoId,
    start: String(Math.max(0, Math.floor(startSec))),
    playing: isPlaying ? '1' : '0',
  });
  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && base.startsWith('http://')) {
    return `https://auraparty-app.onrender.com/embed/video?${params.toString()}`;
  }
  if (base) return `${base}/embed/video?${params.toString()}`;
  if (isNativeAndroidApk()) return `https://auraparty-app.onrender.com/embed/video?${params.toString()}`;
  return `/embed/video?${params.toString()}`;
}

interface SeatReactionItem {
  reactionId: string;
  emoji: string;
  senderName: string;
  ts: number;
}

const SEAT_REACTIONS = ANIMATED_STICKERS.map((s) => ({
  id: s.id,
  label: s.label,
  emoji: s.emoji,
  image: s.url,
  ring: s.ring,
  category: s.category,
}));

type SeatReactionSpec = (typeof SEAT_REACTIONS)[number];

function formatCompactCoins(n: number): string {
  const num = Number(n || 0);
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(num);
}

function SeatReactionOverlay({ reaction }: { reaction?: SeatReactionItem }) {
  if (!reaction) return null;
  const resolved = resolveStickerSpec(reaction.reactionId);
  const spec =
    (resolved && SEAT_REACTIONS.find((r) => r.id === resolved.id)) ||
    SEAT_REACTIONS.find((r) => r.id === reaction.reactionId || r.emoji === reaction.emoji) ||
    SEAT_REACTIONS[0];
  return (
    <div
      key={reaction.ts}
      className="seat-reaction-anim"
      style={{
        position: 'absolute',
        inset: -8,
        zIndex: 24,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <span
        className="seat-reaction-ring"
        style={{
          position: 'absolute',
          inset: 2,
          borderRadius: '50%',
          border: `2.5px solid ${spec.ring}`,
        }}
      />
      <img
        src={spec.image}
        alt={spec.label}
        style={{
          width: 48,
          height: 48,
          objectFit: 'contain',
          filter: `drop-shadow(0 0 10px ${spec.ring})`,
        }}
      />
      <span
        style={{
          marginTop: -6,
          background: 'rgba(10, 4, 24, 0.9)',
          border: `1px solid ${spec.ring}`,
          borderRadius: 999,
          padding: '1px 6px',
          fontSize: 9,
          fontWeight: 900,
          color: '#fff',
          whiteSpace: 'nowrap',
          boxShadow: '0 2px 8px rgba(0,0,0,0.55)',
        }}
      >
        {spec.label}
      </span>
    </div>
  );
}

function SeatReactionGrid({
  title,
  onPick,
}: {
  title: string;
  onPick: (sr: SeatReactionSpec) => void;
}) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 11, fontWeight: 800, color: '#fde047', marginBottom: 6 }}>
        ✨ {title}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, maxHeight: 170, overflowY: 'auto' }}>
        {SEAT_REACTIONS.map((sr) => (
          <button
            key={sr.id}
            type="button"
            onClick={() => onPick(sr)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              padding: '5px 4px',
              borderRadius: 12,
              border: `1px solid ${sr.ring}`,
              background: 'rgba(255,255,255,0.08)',
              color: '#fff',
              fontSize: 10,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            <img src={sr.image} alt={sr.label} style={{ width: 24, height: 24, objectFit: 'contain' }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sr.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function RoomView({
  roomId,
  user,
  onRefreshUser,
  onBack,
  onMinimize,
  onOpenWallet,
  onOpenStore,
  onOpenGameCenter,
  onLuckyBagEvent,
  onGlobalBannerEvent,
  onOpenProfile,
  onToast,
}: RoomViewProps) {
  const roomContainerRef = useRef<HTMLDivElement | null>(null);
  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [roomError, setRoomError] = useState('');
  const [seats, setSeats] = useState<SeatMember[]>([]);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [themes, setThemes] = useState<RoomTheme[]>([]);
  const [gifts, setGifts] = useState<GiftItem[]>([]);
  const [rocket, setRocket] = useState<RoomRocket | null>(null);
  const [rocketLevels, setRocketLevels] = useState<any[]>([]);
  const [rocketModalVisible, setRocketModalVisible] = useState(false);
  const [rocketAwardTab, setRocketAwardTab] = useState<'Top1' | 'Top2' | 'Top3' | 'In Room'>('Top1');
  const [musicOn, setMusicOn] = useState(isAmbientMusicPlaying());
  const [giftAnim, setGiftAnim] = useState<GiftAnimEvent | null>(null);
  const [entranceAnim, setEntranceAnim] = useState<EntranceEvent | null>(null);
  const [sheruEntrance, setSheruEntrance] = useState<EntranceEvent | null>(null);
  const [sheruVideoAudioMuted, setSheruVideoAudioMuted] = useState(false);
  const sheruVideoRef = useRef<HTMLVideoElement | null>(null);
  const sheruTimerRef = useRef<number | null>(null);
  const sheruActiveRef = useRef(false);
  const sheruTriggerTsRef = useRef<Map<string, number>>(new Map());
  const prevVisitorIdsRef = useRef<Set<string> | null>(null);

  const triggerSheruEntrance = useCallback(
    (payload: {
      userId?: string;
      userName?: string;
      userAvatar?: string;
      role?: string;
      equippedFrame?: string;
      vipLevel?: number;
      userLevel?: number;
      enterEffectId?: string;
    }) => {
      const uidKey = String(payload.userId || '58731334');
      const spec = resolveVideoEntrance(payload.enterEffectId);
      const nowTs = Date.now();
      const prevTs = sheruTriggerTsRef.current.get(uidKey) || 0;
      if (nowTs - prevTs < 15000) return;
      sheruTriggerTsRef.current.set(uidKey, nowTs);

      if (entranceTimerRef.current) {
        window.clearTimeout(entranceTimerRef.current);
        entranceTimerRef.current = null;
      }
      setEntranceAnim(null);
      if (sheruTimerRef.current) {
        window.clearTimeout(sheruTimerRef.current);
        sheruTimerRef.current = null;
      }
      sheruActiveRef.current = true;
      setExternalAudioDucked(true);
      setSheruVideoAudioMuted(false);
      setSheruEntrance({
        id: `${nowTs}_${uidKey}_${spec.effectId}`,
        userName: payload.userName || 'Sheru Bhai',
        userAvatar: payload.userAvatar,
        role: payload.role,
        equippedFrame: payload.equippedFrame,
        vipLevel: Number(payload.vipLevel || 0),
        userLevel: Number(payload.userLevel || 1),
        enterEffectId: spec.effectId,
      });
      sheruTimerRef.current = window.setTimeout(() => {
        setSheruEntrance(null);
        sheruTimerRef.current = null;
      }, spec.durationMs);
    },
    []
  );
  const [chatFilter, setChatFilter] = useState<'all' | 'chat'>('all');
  const [chatText, setChatText] = useState('');
  const [giftModalVisible, setGiftModalVisible] = useState(false);
  const [gamesVisible, setGamesVisible] = useState(false);
  const [drawerInitialTab, setDrawerInitialTab] = useState<'arena' | 'party'>('arena');
  const [drawerTableId, setDrawerTableId] = useState('');
  const [roomMpTable, setRoomMpTable] = useState<any | null>(null);
  const [themeModalVisible, setThemeModalVisible] = useState(false);
  const [roomLevelModalVisible, setRoomLevelModalVisible] = useState(false);
  const [checkinVisible, setCheckinVisible] = useState(false);
  const [selectedOwnSeat, setSelectedOwnSeat] = useState<SeatMember | null>(null);
  const [selectedSpeakerSeat, setSelectedSpeakerSeat] = useState<SeatMember | null>(null);
  const [selectedEmptySeat, setSelectedEmptySeat] = useState<SeatMember | null>(null);
  const [requestSeatTarget, setRequestSeatTarget] = useState<SeatMember | null>(null);
  const [highlightOpenSeats, setHighlightOpenSeats] = useState(false);
  const [selectedChatMessage, setSelectedChatMessage] = useState<RoomMessage | null>(null);
  const [announcementModalVisible, setAnnouncementModalVisible] = useState(false);
  const [announcementInput, setAnnouncementInput] = useState('');
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [rulesModalVisible, setRulesModalVisible] = useState(false);
  const [visitorsModalVisible, setVisitorsModalVisible] = useState(false);
  const [visitors, setVisitors] = useState<VisitorMember[]>([]);
  const [micRequests, setMicRequests] = useState<MicRequestMember[]>([]);
  const [roomAdmins, setRoomAdmins] = useState<ModListUser[]>([]);
  const [bannedUsers, setBannedUsers] = useState<ModListUser[]>([]);
  const [chatBannedUsers, setChatBannedUsers] = useState<ModListUser[]>([]);
  const [kickHistory, setKickHistory] = useState<KickHistoryItem[]>([]);
  const [isChatBanned, setIsChatBanned] = useState(false);
  const [passcodePromptVisible, setPasscodePromptVisible] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [duoInviteUid, setDuoInviteUid] = useState('');
  const [duoInviteBusy, setDuoInviteBusy] = useState(false);
  const verifiedPasscodeRef = useRef('');
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [giftTargetUser, setGiftTargetUser] = useState<{ id: string; name: string; avatar_url?: string; user_level?: number } | null>(null);
  const [pkTargetSide, setPkTargetSide] = useState<'left' | 'right' | undefined>(undefined);
  const [camEnabled, setCamEnabled] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [beautyFilter, setBeautyFilter] = useState<BeautyFilterPreset>('soft');
  const [localVideoStream, setLocalVideoStream] = useState<MediaStream | null>(null);
  const [remoteVideoStreams, setRemoteVideoStreams] = useState<Record<string, MediaStream>>({});
  const [peerVideoUsers, setPeerVideoUsers] = useState<Record<string, boolean>>({});
  const [likesCount, setLikesCount] = useState(0);
  const [heartPulse, setHeartPulse] = useState(false);
  const [floatingReaction, setFloatingReaction] = useState('');
  const [seatReactions, setSeatReactions] = useState<Record<string, SeatReactionItem>>({});
  const [gamesState, setGamesState] = useState<RoomGamesState | null>(null);
  const [topGifters, setTopGifters] = useState<TopGifter[]>([]);
  const [roomPk, setRoomPk] = useState<RoomPkState>({ active: false, redScore: 0, blueScore: 0, leftVotes: 0, rightVotes: 0 });
  const [pkClockMs, setPkClockMs] = useState(() => Date.now());
  useEffect(() => {
    if (!roomPk.active) return;
    const t = window.setInterval(() => setPkClockMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [roomPk.active]);
  const [roomToolsOpen, setRoomToolsOpen] = useState(false);
  const [promoVisible, setPromoVisible] = useState(true);
  const [promoGameIdx, setPromoGameIdx] = useState(0);
  const [exitConfirmVisible, setExitConfirmVisible] = useState(false);
  const [streamSummaryVisible, setStreamSummaryVisible] = useState(false);
  const [roomEnteredAt] = useState<number>(() => Date.now());
  const [peakAudience, setPeakAudience] = useState(1);
  const [checkedInToday, setCheckedInToday] = useState(false);

  useEffect(() => {
    setPeakAudience((prev) => Math.max(prev, visitors.length || 1, Number(room?.member_count || 1)));
  }, [visitors.length, room?.member_count]);

  useEffect(() => {
    if (!checkinVisible) return;
    apiRequest<{ checkedInToday: boolean }>('/api/rewards/summary')
      .then((res) => setCheckedInToday(Boolean(res.checkedInToday)))
      .catch(() => {});
  }, [checkinVisible]);
  const [aiVoiceEnabled, setAiVoiceEnabled] = useState(true);
  const aiVoiceEnabledRef = useRef(true);
  useEffect(() => {
    aiVoiceEnabledRef.current = aiVoiceEnabled;
    if (!aiVoiceEnabled) {
      try {
        (window as any).AuraNative?.stopSpeech?.();
        window.speechSynthesis?.cancel();
      } catch {}
    }
  }, [aiVoiceEnabled]);
  useEffect(() => {
    return () => {
      try {
        (window as any).AuraNative?.stopSpeech?.();
        window.speechSynthesis?.cancel();
      } catch {}
    };
  }, []);
  const promoScrollRef = useRef<HTMLDivElement | null>(null);
  const promoPausedUntilRef = useRef<number>(0);
  const lastEntranceShownRef = useRef<Map<string, number>>(new Map());
  const entranceTimerRef = useRef<number | null>(null);
  const callbacksRef = useRef({
    onRefreshUser,
    onToast,
    onLuckyBagEvent,
    onGlobalBannerEvent,
    onBack,
  });
  useEffect(() => {
    callbacksRef.current = {
      onRefreshUser,
      onToast,
      onLuckyBagEvent,
      onGlobalBannerEvent,
      onBack,
    };
  }, [onBack, onGlobalBannerEvent, onLuckyBagEvent, onRefreshUser, onToast]);

  // Room Multi-Source Watch-Party Cinema Mode state
  const [roomVideo, setRoomVideo] = useState<{
    active: boolean;
    provider?: 'youtube' | 'vimeo' | 'dailymotion' | 'gdrive' | 'direct_video';
    videoId: string;
    mediaUrl?: string;
    title: string;
    isPlaying?: boolean;
    currentPositionSec?: number;
    updatedBy?: string;
  } | null>(null);
  const [localPhoneVideo, setLocalPhoneVideo] = useState<{ name: string; url: string } | null>(null);
  const [videoClockSec, setVideoClockSec] = useState(0);
  const videoIframeRef = useRef<HTMLIFrameElement | null>(null);
  const directVideoRef = useRef<HTMLVideoElement | null>(null);
  const mountedVideoKeyRef = useRef('');
  const mountedStartSecRef = useRef(0);
  const mountedPlayingRef = useRef(true);
  const videoSyncAnchorRef = useRef<{ sec: number; atMs: number; isPlaying: boolean }>({
    sec: 0,
    atMs: 0,
    isPlaying: true,
  });
  const roomVideoRef = useRef<typeof roomVideo>(null);
  const isHostOrAdminRef = useRef(false);
  const sendWsRef = useRef<(payload: Record<string, unknown>) => void>(() => {});
  const lastVideoHeartbeatRef = useRef(0);
  const suppressHeartbeatUntilRef = useRef(0);
  const lastGuestResyncRef = useRef(0);
  const localPhoneVideoUrlRef = useRef('');
  const [videoModalVisible, setVideoModalVisible] = useState(false);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [videoTitleInput, setVideoTitleInput] = useState('');

  // Shared Server-Synced Room Music & Phone Audio Player state
  const [musicModalVisible, setMusicModalVisible] = useState(false);
  const [roomMusic, setRoomMusic] = useState<{
    active: boolean;
    trackId?: string;
    audioUrl?: string;
    title?: string;
    isPlaying?: boolean;
    currentPositionSec?: number;
    serverNowMs?: number;
    djId?: string;
    djName?: string;
  } | null>(null);
  const [musicAudioBlocked, setMusicAudioBlocked] = useState(false);
  const [musicMutedLocal, setMusicMutedLocal] = useState(false);
  const [songUploading, setSongUploading] = useState(false);
  const [songUrlInput, setSongUrlInput] = useState('');
  const [songTitleInput, setSongTitleInput] = useState('');
  const [phoneSongs, setPhoneSongs] = useState<Array<{ id: string; name: string; url: string }>>([]);
  const [songPlaying, setSongPlaying] = useState(false);
  const [songVolume, setSongVolume] = useState(0.85);
  const phoneAudioRef = useRef<HTMLAudioElement | null>(null);
  const phoneSongsRef = useRef<Array<{ url: string }>>([]);

  const [giftBanner, setGiftBanner] = useState('');
  const [giftBannerInfo, setGiftBannerInfo] = useState<{
    senderName: string;
    senderAvatar?: string;
    recipientName: string;
    recipientAvatar?: string;
    giftId: string;
    giftName: string;
    quantity: number;
  } | null>(null);
  const giftBannerTimerRef = useRef<number | null>(null);
  const [appTheme, setAppThemeState] = useState<AppThemeId>(() => getAppTheme());

  useEffect(() => {
    const onThemeChange = () => setAppThemeState(getAppTheme());
    window.addEventListener('auraparty_theme_change', onThemeChange);
    return () => {
      window.removeEventListener('auraparty_theme_change', onThemeChange);
      if (giftBannerTimerRef.current) window.clearTimeout(giftBannerTimerRef.current);
    };
  }, []);

  useEffect(() => {
    phoneSongsRef.current = phoneSongs;
  }, [phoneSongs]);

  useEffect(() => {
    localPhoneVideoUrlRef.current = localPhoneVideo?.url || '';
  }, [localPhoneVideo]);

  useEffect(() => {
    return () => {
      for (const s of phoneSongsRef.current) {
        try {
          URL.revokeObjectURL(s.url);
        } catch {
          // ignore
        }
      }
      if (localPhoneVideoUrlRef.current) {
        try {
          URL.revokeObjectURL(localPhoneVideoUrlRef.current);
        } catch {
          // ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    if (!roomVideo?.active || roomVideo.isPlaying === false) return;
    const id = window.setInterval(() => {
      setVideoClockSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [roomVideo?.active, roomVideo?.isPlaying]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const d = ev.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'ap_video_ready') {
        const anchor = videoSyncAnchorRef.current;
        const elapsed =
          anchor.isPlaying && anchor.atMs > 0 ? Math.max(0, (Date.now() - anchor.atMs) / 1000) : 0;
        const liveSec = Math.max(0, Math.floor(anchor.sec + elapsed));
        videoIframeRef.current?.contentWindow?.postMessage(
          { type: 'ap_video_cmd', sec: liveSec, isPlaying: anchor.isPlaying },
          '*'
        );
        return;
      }
      if (d.type === 'ap_yt_tick') {
        const ytState = Number(d.state);
        const ytTime = Math.max(0, Math.floor(Number(d.currentTime || 0)));
        if (ytState === 1 || ytState === 2) {
          setVideoClockSec(ytTime);
        }
        const curVideo = roomVideoRef.current;
        if (!curVideo?.active) return;
        const now = Date.now();
        if (isHostOrAdminRef.current) {
          if (ytState === 1 || ytState === 2) {
            videoSyncAnchorRef.current = { sec: ytTime, atMs: now, isPlaying: ytState === 1 };
          }
          if (now < suppressHeartbeatUntilRef.current) return;
          if (ytState !== 1 && ytState !== 2) return;
          const nextPlaying = ytState === 1;
          const prevPlaying = curVideo.isPlaying !== false;
          const stateChanged = nextPlaying !== prevPlaying;
          if (stateChanged || now - lastVideoHeartbeatRef.current >= 4000) {
            lastVideoHeartbeatRef.current = now;
            sendWsRef.current({
              type: 'room_video_update',
              action: 'heartbeat',
              positionSec: ytTime,
              isPlaying: nextPlaying,
            });
          }
        } else if (ytState === 1 && now >= suppressHeartbeatUntilRef.current && now - lastGuestResyncRef.current >= 5000) {
          const anchor = videoSyncAnchorRef.current;
          if (anchor.isPlaying && anchor.atMs > 0) {
            const expectedSec = Math.max(0, Math.floor(anchor.sec + (now - anchor.atMs) / 1000));
            if (Math.abs(ytTime - expectedSec) > 4.5) {
              lastGuestResyncRef.current = now;
              videoIframeRef.current?.contentWindow?.postMessage(
                { type: 'ap_video_cmd', sec: expectedSec, isPlaying: true },
                '*'
              );
            }
          }
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    const el = phoneAudioRef.current;
    if (!el) return;
    el.muted = Boolean(sheruEntrance);
    el.volume = sheruEntrance || musicMutedLocal ? 0 : songVolume;
  }, [songVolume, musicMutedLocal, sheruEntrance]);

  // Mute every room sound source while Sheru Bhai's entrance dialogue plays, duck SFX during music/video, and restore cleanly
  useEffect(() => {
    const active = Boolean(sheruEntrance);
    sheruActiveRef.current = active;
    setExternalAudioDucked(active);

    const mediaPlaying =
      !active &&
      ((Boolean(roomMusic?.active) && roomMusic?.isPlaying !== false && !musicMutedLocal) ||
        (Boolean(roomVideo?.active) && roomVideo?.isPlaying !== false));
    setSfxDuckLevel(mediaPlaying ? 0.34 : 1);

    for (const audio of audioElemsRef.current.values()) {
      audio.muted = active;
    }
    if (directVideoRef.current) {
      directVideoRef.current.muted = active;
    }
    if (videoIframeRef.current?.contentWindow && roomVideo?.active) {
      try {
        videoIframeRef.current.contentWindow.postMessage(
          { type: 'ap_video_cmd', isPlaying: active ? false : roomVideo.isPlaying !== false },
          '*'
        );
      } catch {}
    }
    const songEl = phoneAudioRef.current;
    if (songEl) {
      songEl.muted = active;
      songEl.volume = active || musicMutedLocal ? 0 : songVolume;
      if (active) {
        if (!songEl.paused) songEl.pause();
      } else if (roomMusic?.active && roomMusic.isPlaying !== false && songEl.src) {
        songEl.play().catch(() => {});
      }
    }
    if (active) {
      try {
        (window as any).AuraNative?.stopSpeech?.();
        window.speechSynthesis?.cancel();
      } catch {}
    }
  }, [sheruEntrance, musicMutedLocal, songVolume, roomMusic?.active, roomMusic?.isPlaying, roomVideo?.active, roomVideo?.isPlaying]);

  useEffect(() => {
    return () => {
      if (sheruTimerRef.current) {
        window.clearTimeout(sheruTimerRef.current);
        sheruTimerRef.current = null;
      }
      sheruActiveRef.current = false;
      setExternalAudioDucked(false);
      setSfxDuckLevel(1);
      for (const audio of audioElemsRef.current.values()) {
        audio.muted = false;
      }
      if (phoneAudioRef.current) {
        phoneAudioRef.current.muted = false;
      }
      if (directVideoRef.current) {
        directVideoRef.current.muted = false;
      }
    };
  }, []);

  useEffect(() => {
    const el = phoneAudioRef.current;
    if (!el) return;
    if (!roomMusic?.active || !roomMusic.audioUrl) {
      el.pause();
      el.removeAttribute('src');
      el.removeAttribute('data-track');
      setSongPlaying(false);
      setMusicAudioBlocked(false);
      return;
    }

    const trackKey = roomMusic.trackId || roomMusic.audioUrl;
    const fullSrc = resolveMediaUrl(roomMusic.audioUrl);
    if (el.getAttribute('data-track') !== trackKey) {
      el.setAttribute('data-track', trackKey);
      el.src = fullSrc;
      el.loop = true;
    }
    el.muted = Boolean(sheruEntrance);
    el.volume = sheruEntrance || musicMutedLocal ? 0 : songVolume;

    const targetPos = Math.max(0, Number(roomMusic.currentPositionSec || 0));
    if (Number.isFinite(el.duration) && el.duration > 15) {
      const wrapped = targetPos % el.duration;
      if (Math.abs(el.currentTime - wrapped) > 2.8) {
        try {
          el.currentTime = wrapped;
        } catch {}
      }
    }

    if (roomMusic.isPlaying !== false && !sheruEntrance) {
      el.play()
        .then(() => {
          setSongPlaying(true);
          setMusicAudioBlocked(false);
        })
        .catch(() => {
          setMusicAudioBlocked(true);
        });
    } else {
      el.pause();
      if (!sheruEntrance) setSongPlaying(false);
    }
  }, [roomMusic, musicMutedLocal, songVolume, sheruEntrance]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!promoVisible || Date.now() < promoPausedUntilRef.current) return;
      setPromoGameIdx((idx) => {
        const next = (idx + 1) % ROOM_PROMO_GAMES.length;
        const scroller = promoScrollRef.current;
        if (scroller) {
          if (next === 0) {
            scroller.scrollTo({ left: 0, behavior: 'smooth' });
          } else {
            scroller.scrollTo({ left: next * 96, behavior: 'smooth' });
          }
        }
        return next;
      });
    }, 3400);
    return () => window.clearInterval(timer);
  }, [promoVisible]);

  // Live WebRTC Voice State
  const [micStatus, setMicStatus] = useState<MicPermissionState>('idle');
  const [micLevel, setMicLevel] = useState(0);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [speakingUsers, setSpeakingUsers] = useState<Record<string, boolean>>({});
  const [connectedPeersCount, setConnectedPeersCount] = useState(0);
  const isSheruVoiceHolder = hasGopGopCard(user);
  const [sheruVoiceOn, setSheruVoiceOn] = useState(true);
  const [sheruVoiceUsers, setSheruVoiceUsers] = useState<Record<string, boolean>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const roomThroneLevelRef = useRef<number>(0);
  useEffect(() => {
    const throneTier = getRoomThroneTier(
      room?.heat_score || 0,
      Math.max(visitors.length, 1),
      room?.peak_visitors || room?.member_count || 1
    );
    if (roomThroneLevelRef.current > 0 && throneTier.level > roomThroneLevelRef.current) {
      if (isSoundEnabled() && isEffectsEnabled()) {
        playGiftFanfare('A', 2, 'gift_crown');
      }
      onToast(`👑 Room Leveled Up to Lv.${throneTier.level}: ${throneTier.title}!`);
    }
    roomThroneLevelRef.current = throneTier.level;
  }, [onToast, room?.heat_score, room?.member_count, room?.peak_visitors, visitors.length]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const rawMicStreamRef = useRef<MediaStream | null>(null);
  const sheruVoiceProcRef = useRef<SheruVoiceHandle | null>(null);
  const sheruVoiceOnRef = useRef(true);
  sheruVoiceOnRef.current = sheruVoiceOn;
  const hasRealMicRef = useRef(false);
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
  sendWsRef.current = sendWs;

  const syncConnectedCount = useCallback(() => {
    setConnectedPeersCount(peersRef.current.size);
  }, []);

  const localVideoStreamRef = useRef<MediaStream | null>(null);
  const studioCamTimerRef = useRef<number | null>(null);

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
      setRemoteVideoStreams((prev) => {
        if (!prev[peerId]) return prev;
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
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
      if (localVideoStreamRef.current) {
        for (const vTrack of localVideoStreamRef.current.getVideoTracks()) {
          pc.addTrack(vTrack, localVideoStreamRef.current);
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
        if (evt.track.kind === 'video' || stream.getVideoTracks().length > 0) {
          setRemoteVideoStreams((prev) => ({ ...prev, [peerId]: stream }));
          setPeerVideoUsers((prev) => ({ ...prev, [peerId]: true }));
        }
        if (evt.track.kind === 'audio' || stream.getAudioTracks().length > 0) {
          let audio = audioElemsRef.current.get(peerId);
          if (!audio) {
            audio = document.createElement('audio');
            audio.autoplay = true;
            audio.muted = sheruActiveRef.current;
            audio.setAttribute('playsinline', 'true');
            audio.style.display = 'none';
            document.body.appendChild(audio);
            audioElemsRef.current.set(peerId, audio);
          }
          audio.srcObject = stream;
          audio.play().catch(() => setAudioBlocked(true));
        }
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
      if (!localStreamRef.current && !localVideoStreamRef.current) return;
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

  const meterSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const meterOwnsCtxRef = useRef<boolean>(false);

  const stopVoiceMeter = useCallback(() => {
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (meterSourceRef.current) {
      try {
        meterSourceRef.current.disconnect();
      } catch {}
      meterSourceRef.current = null;
    }
    if (audioCtxRef.current && meterOwnsCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
    meterOwnsCtxRef.current = false;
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
      const shared = getSharedAudioContext();
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!shared && !AudioCtx) return;
      try {
        const ctx = shared || new AudioCtx();
        meterOwnsCtxRef.current = !shared;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        meterSourceRef.current = src;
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

  const stopLocalVideo = useCallback(
    (silent = false) => {
      if (studioCamTimerRef.current !== null) {
        window.clearInterval(studioCamTimerRef.current);
        studioCamTimerRef.current = null;
      }
      if (localVideoStreamRef.current) {
        for (const t of localVideoStreamRef.current.getTracks()) {
          t.stop();
        }
        localVideoStreamRef.current = null;
      }
      setLocalVideoStream(null);
      setCamEnabled(false);
      if (!silent) {
        sendWs({ type: 'rtc_hello', hasMic: hasRealMicRef.current, hasVideo: false });
      }
    },
    [sendWs]
  );

  const stopLocalMic = useCallback(() => {
    stopVoiceMeter();
    stopLocalVideo(true);
    hasRealMicRef.current = false;
    if (sheruVoiceProcRef.current) {
      sheruVoiceProcRef.current.destroy();
      sheruVoiceProcRef.current = null;
    }
    if (rawMicStreamRef.current) {
      for (const track of rawMicStreamRef.current.getTracks()) {
        track.stop();
      }
      rawMicStreamRef.current = null;
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    if (isSheruVoiceHolder) {
      sendWs({ type: 'rtc_sheru_voice', enabled: false });
      setSheruVoiceUsers((prev) => ({ ...prev, [user.id]: false }));
    }
    sendWs({ type: 'rtc_stopped' });
    setMicStatus('idle');
    for (const peerId of Array.from(peersRef.current.keys())) {
      if (!peerMicRef.current.get(peerId)) {
        closePeer(peerId);
      }
    }
  }, [closePeer, isSheruVoiceHolder, sendWs, stopLocalVideo, stopVoiceMeter, user.id]);

  const toggleSheruVoice = useCallback(() => {
    if (!isSheruVoiceHolder) return;
    const next = !sheruVoiceOnRef.current;
    sheruVoiceOnRef.current = next;
    setSheruVoiceOn(next);
    sheruVoiceProcRef.current?.setEnabled(next);
    sendWs({ type: 'rtc_sheru_voice', enabled: next });
    setSheruVoiceUsers((prev) => ({ ...prev, [user.id]: next }));
    onToast(next ? '🔥 Sheru Heavy Voice Effect: ON' : 'Sheru Voice Effect: OFF (Normal mic)');
  }, [isSheruVoiceHolder, onToast, sendWs, user.id]);

  const startLocalMic = useCallback(async () => {
    if (hasRealMicRef.current && localStreamRef.current) {
      for (const track of rawMicStreamRef.current?.getAudioTracks() || []) {
        track.enabled = true;
      }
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
      const rawStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      rawMicStreamRef.current = rawStream;
      let outboundStream = rawStream;
      if (isSheruVoiceHolder) {
        try {
          const proc = await createSheruVoiceProcessor(rawStream, sheruVoiceOnRef.current);
          sheruVoiceProcRef.current = proc;
          outboundStream = proc.processedStream;
        } catch {
          outboundStream = rawStream;
        }
      }
      hasRealMicRef.current = true;
      localStreamRef.current = outboundStream;
      setMicStatus('live');
      startVoiceMeter(outboundStream);
      sendWs({ type: 'rtc_hello', hasMic: true, hasVideo: Boolean(localVideoStreamRef.current) });
      if (isSheruVoiceHolder) {
        sendWs({ type: 'rtc_sheru_voice', enabled: sheruVoiceOnRef.current });
        setSheruVoiceUsers((prev) => ({ ...prev, [user.id]: sheruVoiceOnRef.current }));
      }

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
  }, [initiateOfferTo, isSheruVoiceHolder, onToast, sendWs, startVoiceMeter, user.id]);

  const startLocalVideo = useCallback(
    async (facingOverride?: 'user' | 'environment') => {
      const targetFacing = facingOverride || facingMode;
      stopLocalVideo(true);

      let videoStream: MediaStream | null = null;
      let usedStudioFallback = false;

      if (navigator.mediaDevices?.getUserMedia) {
        try {
          videoStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: targetFacing, width: { ideal: 640 }, height: { ideal: 480 } },
            audio: false,
          });
        } catch {
          videoStream = null;
        }
      }

      if (!videoStream && typeof document !== 'undefined') {
        try {
          const cvs = document.createElement('canvas');
          cvs.width = 480;
          cvs.height = 360;
          const ctx2d = cvs.getContext('2d');
          let tick = 0;
          const drawFrame = () => {
            if (!ctx2d) return;
            tick += 1;
            const g = ctx2d.createLinearGradient(0, 0, 480, 360);
            g.addColorStop(0, '#091128');
            g.addColorStop(0.5, '#172554');
            g.addColorStop(1, '#2d124d');
            ctx2d.fillStyle = g;
            ctx2d.fillRect(0, 0, 480, 360);

            const pulse = 58 + Math.sin(tick * 0.14) * 8;
            ctx2d.strokeStyle = 'rgba(250, 204, 21, 0.55)';
            ctx2d.lineWidth = 3;
            ctx2d.beginPath();
            ctx2d.arc(240, 165, pulse, 0, Math.PI * 2);
            ctx2d.stroke();

            ctx2d.fillStyle = '#0f172a';
            ctx2d.beginPath();
            ctx2d.arc(240, 165, 44, 0, Math.PI * 2);
            ctx2d.fill();
            ctx2d.strokeStyle = '#fde047';
            ctx2d.lineWidth = 2.5;
            ctx2d.stroke();

            ctx2d.fillStyle = '#fef08a';
            ctx2d.font = 'bold 30px sans-serif';
            ctx2d.textAlign = 'center';
            ctx2d.textBaseline = 'middle';
            ctx2d.fillText((user.name || 'A').charAt(0).toUpperCase(), 240, 167);

            ctx2d.fillStyle = '#ffffff';
            ctx2d.font = 'bold 16px sans-serif';
            ctx2d.fillText(`${user.name} • LIVE STUDIO`, 240, 252);
            ctx2d.fillStyle = '#93c5fd';
            ctx2d.font = '12px sans-serif';
            ctx2d.fillText('AuraParty HD Stream', 240, 276);
          };
          drawFrame();
          if (typeof (cvs as any).captureStream === 'function') {
            studioCamTimerRef.current = window.setInterval(drawFrame, 80);
            videoStream = (cvs as any).captureStream(15);
            usedStudioFallback = true;
          }
        } catch {
          videoStream = null;
        }
      }

      if (!videoStream) {
        onToast('Camera unavailable on this device.');
        return false;
      }

      localVideoStreamRef.current = videoStream;
      setLocalVideoStream(videoStream);
      setCamEnabled(true);

      if (!hasRealMicRef.current) {
        startLocalMic().catch(() => {});
      }

      const vTrack = videoStream.getVideoTracks()[0];
      if (vTrack) {
        for (const [peerId, pc] of peersRef.current.entries()) {
          const vSender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (vSender) {
            await vSender.replaceTrack(vTrack).catch(() => {});
          } else {
            pc.addTrack(vTrack, videoStream);
            initiateOfferTo(peerId).catch(() => {});
          }
        }
      }
      sendWs({ type: 'rtc_hello', hasMic: hasRealMicRef.current, hasVideo: true });
      if (usedStudioFallback) {
        onToast('📹 Studio Cam LIVE (no hardware webcam detected — streaming HD Studio Canvas)');
      } else {
        onToast('📹 Live Camera ON!');
      }
      return true;
    },
    [facingMode, initiateOfferTo, onToast, sendWs, startLocalMic, stopLocalVideo, user.name]
  );

  const flipCamera = useCallback(async () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (camEnabled) {
      await startLocalVideo(next);
    }
  }, [camEnabled, facingMode, startLocalVideo]);

  const refreshRoomMpBanner = useCallback(async () => {
    try {
      const res = await apiRequest<{ tables: any[] }>(`/api/multiplayer/tables?roomId=${encodeURIComponent(roomId)}`);
      const active = (res.tables || []).find((t) => t.status === 'waiting' || t.status === 'playing') || null;
      setRoomMpTable(active);
    } catch {
      // ignore
    }
  }, [roomId]);

  const joinAndOpenRoomTable = useCallback(
    async (tableId: string) => {
      try {
        const tableRes = await apiRequest<{ table: any }>(`/api/multiplayer/tables/${encodeURIComponent(tableId)}`);
        const tbl = tableRes?.table;
        const alreadyIn = (tbl?.players || []).some((p: any) => p.id === user.id);
        if (tbl && !alreadyIn && tbl.status === 'waiting') {
          await apiRequest(`/api/multiplayer/tables/${tbl.id}/join`, { method: 'POST' });
          onRefreshUser();
        }
      } catch (err: any) {
        onToast(err.message || 'Table no longer available');
      }
      setDrawerInitialTab('arena');
      setDrawerTableId(tableId);
      setGamesVisible(true);
    },
    [onRefreshUser, onToast, user.id]
  );

  useEffect(() => {
    (window as any).__AURAPARTY_ROOM_BACK__ = () => {
      if ((window as any).__AURAPARTY_MP_BACK__ && gamesVisible && (window as any).__AURAPARTY_MP_BACK__()) {
        return true;
      }
      if (gamesVisible) {
        setGamesVisible(false);
        return true;
      }
      if (giftModalVisible) {
        setGiftModalVisible(false);
        return true;
      }
      if (themeModalVisible) {
        setThemeModalVisible(false);
        return true;
      }
      if (roomLevelModalVisible) {
        setRoomLevelModalVisible(false);
        return true;
      }
      if (visitorsModalVisible) {
        setVisitorsModalVisible(false);
        return true;
      }
      if (exitConfirmVisible) {
        setExitConfirmVisible(false);
        return true;
      }
      if (settingsModalVisible) {
        setSettingsModalVisible(false);
        return true;
      }
      return false;
    };
    return () => {
      delete (window as any).__AURAPARTY_ROOM_BACK__;
    };
  }, [exitConfirmVisible, gamesVisible, giftModalVisible, roomLevelModalVisible, settingsModalVisible, themeModalVisible, visitorsModalVisible]);

  const loadRoom = useCallback(async (passOverride?: string) => {
    const code = passOverride !== undefined ? passOverride : verifiedPasscodeRef.current;
    const qs = code ? `?passcode=${encodeURIComponent(code)}` : '';
    setRoomError('');
    try {
      const [roomRes, giftsRes] = await Promise.all([
        apiRequest<{
          room: RoomDetail;
          seats: SeatMember[];
          messages: RoomMessage[];
          themes: RoomTheme[];
          roomAdmins?: ModListUser[];
          bannedUsers?: ModListUser[];
          chatBannedUsers?: ModListUser[];
          kickHistory?: KickHistoryItem[];
          isChatBanned?: boolean;
          rocket?: RoomRocket;
          rocketLevels?: any[];
          activeLuckyBag?: LuckyBag | null;
          topGifters?: TopGifter[];
          roomPk?: RoomPkState;
          roomMusic?: any;
        }>(`/api/rooms/${roomId}${qs}`),
        apiRequest<{ gifts: GiftItem[] }>('/api/gifts'),
      ]);
      setPasscodePromptVisible(false);
      setRoomError('');
      setRoom(roomRes.room);
      setLikesCount(Number(roomRes.room?.likes_count || 0));
      setSeats(roomRes.seats);
      setMessages(roomRes.messages);
      setThemes(roomRes.themes);
      if (roomRes.roomAdmins) setRoomAdmins(roomRes.roomAdmins);
      if (roomRes.bannedUsers) setBannedUsers(roomRes.bannedUsers);
      if (roomRes.chatBannedUsers) setChatBannedUsers(roomRes.chatBannedUsers);
      if (roomRes.kickHistory) setKickHistory(roomRes.kickHistory);
      if (roomRes.isChatBanned !== undefined) setIsChatBanned(Boolean(roomRes.isChatBanned));
      if (roomRes.rocket) setRocket(roomRes.rocket);
      if (roomRes.rocketLevels) setRocketLevels(roomRes.rocketLevels);
      if (Array.isArray(roomRes.topGifters)) setTopGifters(roomRes.topGifters);
      if (roomRes.roomPk) setRoomPk(roomRes.roomPk);
      if (roomRes.roomMusic) {
        setRoomMusic(roomRes.roomMusic.active ? roomRes.roomMusic : null);
      }
      if (roomRes.activeLuckyBag && !roomRes.activeLuckyBag.claimed_by_me) {
        callbacksRef.current.onLuckyBagEvent(roomRes.activeLuckyBag);
      }
      setGifts(giftsRes.gifts);
      refreshRoomMpBanner();
    } catch (err: any) {
      if (String(err?.message || '').toLowerCase().includes('passcode')) {
        setPasscodePromptVisible(true);
      } else {
        setRoomError(err?.message || 'Unable to load room');
        throw err;
      }
    }
  }, [refreshRoomMpBanner, roomId]);

  useEffect(() => {
    loadRoom().catch((err) => callbacksRef.current.onToast(err.message));
  }, [loadRoom]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    prevVisitorIdsRef.current = null;
    const ws = new WebSocket(getWsUrl());
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'join_room', roomId, passcode: verifiedPasscodeRef.current || undefined }));
      const myVideoEffect = resolveVideoEntranceForUser({
        name: user.name,
        uid: user.uid,
        customUid: user.customUid,
        equippedEnterEffect: user.equippedEnterEffect,
      });
      if (myVideoEffect) {
        triggerSheruEntrance({
          userId: user.id,
          userName: user.name,
          userAvatar: user.avatarUrl,
          role: user.role,
          equippedFrame: user.equippedFrame,
          vipLevel: user.vipLevel,
          userLevel: user.userLevel,
          enterEffectId: myVideoEffect,
        });
      }
    };

    const pingTimer = window.setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 20000);

    ws.onmessage = async (evt) => {
      try {
        const data = JSON.parse(evt.data);
        if (data.type === 'chat_message' && data.message) {
          setMessages((prev) => [...prev.slice(-79), data.message]);
        } else if (data.type === 'message_deleted' && data.messageId) {
          setMessages((prev) => prev.filter((m) => m.id !== data.messageId));
        } else if (data.type === 'chat_cleared') {
          setMessages((prev) => prev.filter((m) => m.type !== 'chat'));
        } else if (data.type === 'user_messages_cleared' && data.userId) {
          setMessages((prev) => prev.filter((m) => !(m.user_id === data.userId && m.type === 'chat')));
        } else if (data.type === 'passcode_required') {
          setPasscodePromptVisible(true);
        } else if (data.type === 'room_moderation_updated') {
          if (Array.isArray(data.roomAdmins)) setRoomAdmins(data.roomAdmins);
          if (Array.isArray(data.bannedUsers)) setBannedUsers(data.bannedUsers);
          if (Array.isArray(data.chatBannedUsers)) {
            setChatBannedUsers(data.chatBannedUsers);
            setIsChatBanned(data.chatBannedUsers.some((c: any) => c.user_id === user.id));
          }
          if (Array.isArray(data.kickHistory)) setKickHistory(data.kickHistory);
        } else if (data.type === 'room_chat_banned') {
          const nextBan = Boolean(data.banned);
          setIsChatBanned(nextBan);
          callbacksRef.current.onToast(
            nextBan ? 'You were Chat Banned in this room by Owner/Admin.' : 'Your room chat permission was restored.'
          );
        } else if (data.type === 'seats_updated' && data.seats) {
          setSeats((prev) => {
            const prevCount = prev.filter((s) => s.user_id).length;
            const nextCount = data.seats.filter((s: SeatMember) => s.user_id).length;
            if (nextCount > prevCount) playRoomActionSfx('seat_join');
            else if (nextCount < prevCount) playRoomActionSfx('seat_leave');
            return data.seats;
          });
          if (Array.isArray(data.roomAdmins)) setRoomAdmins(data.roomAdmins);
          if (data.kickedUserId === user.id) {
            stopLocalMic();
            callbacksRef.current.onToast('You were removed from the mic seat by Host/Admin.');
          }
        } else if (data.type === 'kicked_from_room' && data.targetUserId === user.id) {
          stopLocalMic();
          callbacksRef.current.onToast(data.banned ? 'You were banned from this room.' : 'You were kicked from this room.');
          callbacksRef.current.onBack();
          return;
        } else if (data.type === 'room_announcement' && data.announcement) {
          setRoom((prev) => (prev ? { ...prev, announcement: data.announcement } : prev));
        } else if (data.type === 'reaction' && (data.emoji || data.reactionId || data.stickerId)) {
          const stkSpec = resolveStickerSpec(String(data.stickerId || data.reactionId || ''));
          setFloatingReaction(
            stkSpec
              ? `${stkSpec.emoji} ${data.userName}: ${stkSpec.label}`
              : data.emoji === '✨'
              ? `✨ ${data.userName} ignited Living Aura! ✨`
              : `${data.userName}: ${data.emoji || '👏'}`
          );
          setTimeout(() => setFloatingReaction(''), 2200);
          const rKeySeat = data.seatNumber ? `seat:${data.seatNumber}` : '';
          const rKeyUser = data.targetUserId ? `user:${data.targetUserId}` : (!rKeySeat && data.userId ? `user:${data.userId}` : '');
          const ts = Date.now();
          const item: SeatReactionItem = {
            reactionId: String(data.stickerId || data.reactionId || ''),
            emoji: String(data.emoji || stkSpec?.emoji || '✨'),
            senderName: String(data.userName || 'Guest'),
            ts,
          };
          if (rKeySeat || rKeyUser) {
            setSeatReactions((prev) => {
              const next = { ...prev };
              if (rKeySeat) next[rKeySeat] = item;
              if (rKeyUser) next[rKeyUser] = item;
              return next;
            });
            window.setTimeout(() => {
              setSeatReactions((prev) => {
                const next = { ...prev };
                if (rKeySeat && next[rKeySeat]?.ts === ts) delete next[rKeySeat];
                if (rKeyUser && next[rKeyUser]?.ts === ts) delete next[rKeyUser];
                return next;
              });
            }, 2550);
          }
        } else if (data.type === 'multiplayer_invite' && data.table) {
          setRoomMpTable(data.table);
          window.dispatchEvent(new CustomEvent('auraparty_mp_event', { detail: data }));
          callbacksRef.current.onToast(`🎮 Room Invite: ${String(data.table.gameType || 'Game').toUpperCase()} ready to join!`);
        } else if (data.type === 'multiplayer_refresh' || data.type === 'multiplayer_table') {
          window.dispatchEvent(new CustomEvent('auraparty_mp_event', { detail: data }));
          refreshRoomMpBanner();
        } else if (data.type === 'error_notice' && data.error) {
          callbacksRef.current.onToast(data.error);
        } else if (data.type === 'gift_sent') {
          if (data.message) setMessages((prev) => [...prev.slice(-79), data.message]);
          if (data.seats) setSeats(data.seats);
          if (Array.isArray(data.topGifters)) setTopGifters(data.topGifters);
          if (data.rocket) setRocket(data.rocket);
          if (data.roomLevel || data.roomHeatScore !== undefined) {
            setRoom((prev) =>
              prev
                ? {
                    ...prev,
                    heat_score: Number(data.roomHeatScore ?? prev.heat_score),
                    room_level: Number(data.roomLevel ?? prev.room_level ?? 1),
                  }
                : prev
            );
          }
          if (data.gift) {
            if (giftBannerTimerRef.current) window.clearTimeout(giftBannerTimerRef.current);
            setGiftBanner(
              `${data.gift.senderName} sent ${data.gift.quantity}x ${data.gift.icon} ${data.gift.name} to ${data.gift.recipientName}!`
            );
            setGiftBannerInfo({
              senderName: data.gift.senderName || 'Guest',
              senderAvatar: data.gift.senderAvatar,
              recipientName: data.gift.recipientName || 'Host',
              recipientAvatar: data.gift.recipientAvatar,
              giftId: data.gift.id || '',
              giftName: data.gift.name || 'Gift',
              quantity: Number(data.gift.quantity || 1),
            });
            giftBannerTimerRef.current = window.setTimeout(() => {
              setGiftBanner('');
              setGiftBannerInfo(null);
            }, 3800);

            if (isEffectsEnabled()) {
              const tier = data.gift.tier || 'standard';
              const sLevel = Number(data.gift.senderLevel || 1);
              const sVip = Number(data.gift.senderVip || 0);
              playGiftFanfare(tier, sVip, data.gift.id);
              nativeVibrate(tier === 'SS' || tier === 'S' ? 120 : 45);

              let sourcePoint: { x: number; y: number } | undefined;
              let targetPoint: { x: number; y: number } | undefined;
              const containerEl = roomContainerRef.current;
              if (containerEl) {
                const cr = containerEl.getBoundingClientRect();
                const findSeatPoint = (uid?: string) => {
                  if (!uid) return undefined;
                  const el = Array.from(containerEl.querySelectorAll('[data-seat-user]')).find(
                    (node) => node.getAttribute('data-seat-user') === uid
                  ) as HTMLElement | undefined;
                  if (!el) return undefined;
                  const r = el.getBoundingClientRect();
                  if (r.width === 0 || r.height === 0) return undefined;
                  return {
                    x: Math.round(r.left - cr.left + r.width / 2),
                    y: Math.round(r.top - cr.top + Math.min(r.height * 0.44, 34)),
                  };
                };

                targetPoint =
                  findSeatPoint(data.gift.recipientId) || {
                    x: Math.round(cr.width * 0.5),
                    y: Math.round(Math.min(210, cr.height * 0.28)),
                  };
                sourcePoint =
                  findSeatPoint(data.gift.senderId) ||
                  (data.gift.senderId === user.id
                    ? { x: Math.round(cr.width * 0.85), y: Math.round(Math.max(120, cr.height - 34)) }
                    : { x: Math.round(cr.width * 0.22), y: Math.round(Math.max(120, cr.height - 62)) });
              }

              setGiftAnim({
                id: `${Date.now()}_${Math.random()}`,
                giftId: data.gift.id,
                giftName: data.gift.name,
                giftIcon: data.gift.icon,
                tier,
                quantity: Number(data.gift.quantity || 1),
                totalCoins: Number(data.gift.totalCoins || 0),
                senderId: data.gift.senderId,
                senderName: data.gift.senderName,
                senderAvatar: data.gift.senderAvatar,
                senderLevel: sLevel,
                senderVip: sVip,
                recipientId: data.gift.recipientId,
                recipientName: data.gift.recipientName,
                recipientAvatar: data.gift.recipientAvatar,
                creatorDiamonds: Number(data.gift.creatorDiamonds || 0),
                sourcePoint,
                targetPoint,
              });
              setTimeout(() => setGiftAnim(null), tier === 'SS' ? 4500 : tier === 'S' ? 3900 : 2800);
            }
          }
          callbacksRef.current.onRefreshUser();
        } else if (data.type === 'user_left_room' && data.userId) {
          lastEntranceShownRef.current.delete(String(data.userId));
          sheruTriggerTsRef.current.delete(String(data.userId));
          setMessages((prev) => prev.filter((m) => !(m.user_id === data.userId && m.type === 'chat')));
        } else if (data.type === 'room_entrance') {
          const enterUid = String(data.userId || '');
          const enterId = data.enterEffectId || 'welcome_aura_carpet';
          const videoEffectId = isVideoEntranceEffect(enterId)
            ? enterId
            : resolveVideoEntranceForUser({
                enterEffectId: enterId,
                name: data.userName,
                uid: data.rawUid || data.uid,
                customUid: data.customUid,
                userUid: data.userUid,
              });
          if (videoEffectId) {
            triggerSheruEntrance({
              userId: enterUid || String(data.userUid || '58731334'),
              userName: data.userName,
              userAvatar: data.userAvatar,
              role: data.role,
              equippedFrame: data.equippedFrame,
              vipLevel: Number(data.vipLevel || 0),
              userLevel: Number(data.userLevel || 1),
              enterEffectId: videoEffectId,
            });
            return;
          }
          if (isEffectsEnabled()) {
            const nowTs = Date.now();
            const prevShown = lastEntranceShownRef.current.get(enterUid) || 0;
            if (enterUid && nowTs - prevShown < 10 * 1000) {
              return;
            }
            if (enterUid) {
              lastEntranceShownRef.current.set(enterUid, nowTs);
            }

            playEntranceFanfare(enterId);
            nativeVibrate(enterId === 'welcome_aura_carpet' ? 28 : 60);
            if (entranceTimerRef.current) {
              window.clearTimeout(entranceTimerRef.current);
              entranceTimerRef.current = null;
            }
            setEntranceAnim({
              id: `${nowTs}_${enterUid}`,
              userName: data.userName,
              userAvatar: data.userAvatar,
              role: data.role,
              equippedFrame: data.equippedFrame,
              vipLevel: Number(data.vipLevel || 0),
              userLevel: Number(data.userLevel || 1),
              enterEffectId: enterId,
            });
            entranceTimerRef.current = window.setTimeout(
              () => {
                setEntranceAnim(null);
                entranceTimerRef.current = null;
              },
              enterId === 'welcome_aura_carpet' ? 2550 : 3450
            );
          }
        } else if (data.type === 'lucky_bag_banner' && data.bag) {
          callbacksRef.current.onLuckyBagEvent(data.bag);
        } else if (data.type === 'global_banner' && data.banner) {
          callbacksRef.current.onGlobalBannerEvent(data.banner);
        } else if (data.type === 'game_state' && data.games) {
          setGamesState(data.games);
          if (Array.isArray(data.games?.party?.micRequests)) {
            setMicRequests(data.games.party.micRequests);
          }
          if (data.games?.party?.teamPk) {
            const nextPk = data.games.party.teamPk;
            setRoomPk((prev) => {
              if (!prev?.active && nextPk.active) {
                playPkEventSfx('start');
              } else if (prev?.active && !nextPk.active) {
                playPkEventSfx(Number(nextPk.redScore || 0) === Number(nextPk.blueScore || 0) ? 'draw' : 'win');
              }
              return nextPk;
            });
          }
        } else if (data.type === 'room_video_state' && data.video) {
          if (!data.video.active) {
            mountedVideoKeyRef.current = '';
            mountedStartSecRef.current = 0;
            mountedPlayingRef.current = true;
            videoSyncAnchorRef.current = { sec: 0, atMs: Date.now(), isPlaying: false };
            setRoomVideo(null);
            setVideoClockSec(0);
          } else {
            const v = data.video;
            const mediaKey = `${v.provider || 'youtube'}:${v.videoId}:${v.mediaUrl || ''}`;
            const sec = Math.max(0, Math.floor(Number(v.currentPositionSec || 0)));
            const playing = v.isPlaying !== false;
            videoSyncAnchorRef.current = { sec, atMs: Date.now(), isPlaying: playing };
            setVideoClockSec(sec);
            if (mountedVideoKeyRef.current !== mediaKey) {
              mountedVideoKeyRef.current = mediaKey;
              mountedStartSecRef.current = sec;
              mountedPlayingRef.current = playing;
              suppressHeartbeatUntilRef.current = Date.now() + 3500;
            } else {
              suppressHeartbeatUntilRef.current = Date.now() + 2000;
              // Sync already-mounted player seamlessly without reloading iframe
              const provider = v.provider || 'youtube';
              if (provider === 'direct_video' && directVideoRef.current) {
                if (Math.abs(directVideoRef.current.currentTime - sec) > 2.0) {
                  directVideoRef.current.currentTime = sec;
                }
                if (!playing) directVideoRef.current.pause();
                else directVideoRef.current.play().catch(() => {});
              } else if (videoIframeRef.current?.contentWindow) {
                videoIframeRef.current.contentWindow.postMessage(
                  { type: 'ap_video_cmd', sec, isPlaying: playing },
                  '*'
                );
              }
            }
            setRoomVideo(v);
          }
        } else if (data.type === 'room_music_state' && data.music) {
          setRoomMusic(data.music.active ? data.music : null);
        } else if (data.type === 'theme_updated') {
          setRoom((prev) => (prev ? { ...prev, theme_id: data.themeId } : prev));
        } else if (data.type === 'room_settings_updated' && data.room) {
          setRoom((prev) => (prev ? { ...prev, ...data.room, passcode: prev.passcode ?? data.room.passcode } : data.room));
          if (Array.isArray(data.seats)) setSeats(data.seats);
        } else if (data.type === 'room_stats_updated') {
          setRoom((prev) =>
            prev
              ? {
                  ...prev,
                  heat_score: Number(data.heat_score ?? prev.heat_score),
                  member_count: Number(data.member_count ?? prev.member_count ?? 1),
                  peak_visitors: Number(data.peak_visitors ?? prev.peak_visitors ?? 1),
                  room_level: Number(data.room_level ?? prev.room_level ?? 1),
                }
              : prev
          );
        } else if (data.type === 'room_visitors' && Array.isArray(data.visitors)) {
          const normalizedVisitors: VisitorMember[] = (data.visitors as any[]).map((v) => ({
            ...v,
            userId: String(v.userId || v.id || ''),
            avatarUrl: v.avatarUrl || v.avatar_url || '',
            userLevel: Number(v.userLevel ?? v.user_level ?? 1),
            vipLevel: Number(v.vipLevel ?? v.vip_level ?? 0),
          }));
          setVisitors(normalizedVisitors);
          const nextIds = new Set<string>();
          for (const v of normalizedVisitors) {
            const vid = v.userId;
            if (!vid) continue;
            nextIds.add(vid);
            if (
              prevVisitorIdsRef.current &&
              !prevVisitorIdsRef.current.has(vid) &&
              vid !== user.id
            ) {
              const visitorVideoEffect = resolveVideoEntranceForUser({
                name: v.name,
                uid: v.uid,
                customUid: v.custom_uid,
                equippedEnterEffect: v.equipped_enter_effect || v.equippedEnterEffect,
              });
              if (visitorVideoEffect) {
                triggerSheruEntrance({
                  userId: vid,
                  userName: v.name,
                  userAvatar: v.avatarUrl,
                  vipLevel: v.vipLevel,
                  userLevel: v.userLevel,
                  enterEffectId: visitorVideoEffect,
                });
              }
            }
          }
          prevVisitorIdsRef.current = nextIds;
        } else if (data.type === 'ai_voice_line' && data.text) {
          if (aiVoiceEnabledRef.current && isEffectsEnabled() && !sheruActiveRef.current) {
            const spoken = String(data.text)
              .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
              .replace(/\s+/g, ' ')
              .trim();
            if (spoken) {
              try {
                const native = (window as any).AuraNative;
                if (native?.speakText) {
                  native.speakText(spoken, String(data.gender || 'male'));
                } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                  const utt = new SpeechSynthesisUtterance(spoken);
                  utt.lang = 'en-IN';
                  utt.pitch = data.gender === 'female' ? 1.16 : 0.95;
                  utt.rate = 1.03;
                  window.speechSynthesis.speak(utt);
                }
              } catch {}
            }
          }
        } else if (data.type === 'mic_requests' && Array.isArray(data.requests)) {
          setMicRequests((prev) => {
            if (data.requests.length > prev.length) {
              const latest = data.requests[data.requests.length - 1];
              if (latest && latest.userId !== user.id) {
                callbacksRef.current.onToast(
                  `✋ ${latest.name} requested a mic seat${latest.seatNumber ? ` #${latest.seatNumber}` : ''}!`
                );
              }
            }
            return data.requests;
          });
        } else if (data.type === 'rtc_speaking') {
          setSpeakingUsers((prev) => ({
            ...prev,
            [data.userId]: Boolean(data.isSpeaking),
          }));
        } else if (data.type === 'rtc_sheru_voice' && data.userId) {
          setSheruVoiceUsers((prev) => ({
            ...prev,
            [data.userId]: Boolean(data.enabled),
          }));
        } else if (data.type === 'rtc_room_peers' && Array.isArray(data.peers)) {
          const nextVids: Record<string, boolean> = {};
          for (const p of data.peers) {
            peerMicRef.current.set(p.userId, Boolean(p.hasMic));
            nextVids[p.userId] = Boolean(p.hasVideo);
          }
          setPeerVideoUsers((prev) => ({ ...prev, ...nextVids }));
        } else if (data.type === 'rtc_hello' && data.fromUserId) {
          const peerId = String(data.fromUserId);
          const peerHasMic = Boolean(data.hasMic);
          const peerHasVideo = Boolean(data.hasVideo);
          peerMicRef.current.set(peerId, peerHasMic);
          setPeerVideoUsers((prev) => ({ ...prev, [peerId]: peerHasVideo }));

          if (localStreamRef.current || localVideoStreamRef.current) {
            if (!peerHasMic || user.id < peerId) {
              initiateOfferTo(peerId).catch(() => {});
            }
          }
        } else if (data.type === 'rtc_peer_stopped' && data.fromUserId) {
          const peerId = String(data.fromUserId);
          peerMicRef.current.set(peerId, false);
          setPeerVideoUsers((prev) => ({ ...prev, [peerId]: false }));
          setSpeakingUsers((prev) => ({ ...prev, [peerId]: false }));
          setSheruVoiceUsers((prev) => ({ ...prev, [peerId]: false }));
          setRemoteVideoStreams((prev) => {
            if (!prev[peerId]) return prev;
            const next = { ...prev };
            delete next[peerId];
            return next;
          });
          if (!localStreamRef.current && !localVideoStreamRef.current) {
            closePeer(peerId);
          }
        } else if (data.type === 'room_liked') {
          setLikesCount(Number(data.likesCount || 0));
          setHeartPulse(true);
          window.setTimeout(() => setHeartPulse(false), 380);
          playRoomActionSfx('like');
        } else if (data.type === 'pk_vote_pulse') {
          playPkEventSfx('vote');
          setRoomPk((prev) => ({
            ...prev,
            leftVotes: Number(data.leftVotes ?? prev.leftVotes ?? 0),
            rightVotes: Number(data.rightVotes ?? prev.rightVotes ?? 0),
          }));
        } else if (data.type === 'video_pk_ended' && data.pk) {
          setRoomPk(data.pk);
          if (data.pk.lastResult) {
            callbacksRef.current.onToast(data.pk.lastResult);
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
      window.clearInterval(pingTimer);
      if (entranceTimerRef.current) {
        window.clearTimeout(entranceTimerRef.current);
        entranceTimerRef.current = null;
      }
      stopLocalMic();
      for (const peerId of Array.from(peersRef.current.keys())) {
        closePeer(peerId);
      }
      ws.close();
      wsRef.current = null;
    };
  }, [roomId, user.id]);

  const handleSeatAction = async (seatNumber: number, action: 'take' | 'leave' | 'toggle_mute') => {
    try {
      const res = await apiRequest<{ seats: SeatMember[] }>(`/api/rooms/${roomId}/seats`, {
        method: 'POST',
        body: { seatNumber, action },
      });
      setSeats(res.seats);
      setSelectedOwnSeat(null);
      setRequestSeatTarget(null);
      if (action === 'take') {
        sendWs({ type: 'clear_hand', targetUserId: user.id });
        await startLocalMic();
      } else if (action === 'leave') {
        stopLocalMic();
      } else if (action === 'toggle_mute') {
        if (!localStreamRef.current) {
          await startLocalMic();
        } else {
          const track = localStreamRef.current.getAudioTracks()[0];
          if (track) {
            const nextEnabled = !track.enabled;
            track.enabled = nextEnabled;
            for (const rt of rawMicStreamRef.current?.getAudioTracks() || []) {
              rt.enabled = nextEnabled;
            }
            setMicStatus(nextEnabled ? 'live' : 'muted');
          }
        }
      }
    } catch (err: any) {
      if (action === 'take') {
        stopLocalMic();
      }
      onToast(err.message);
    }
  };

  const mySeat = seats.find((s) => s.user_id === user.id);
  const myMicRequest = micRequests.find((r) => r.userId === user.id);

  // Force-sync WebRTC local mic when Host/Admin mutes your seat remotely
  useEffect(() => {
    if (mySeat?.is_muted && localStreamRef.current) {
      let mutedNow = false;
      for (const track of localStreamRef.current.getAudioTracks()) {
        if (track.enabled) {
          track.enabled = false;
          mutedNow = true;
        }
      }
      for (const track of rawMicStreamRef.current?.getAudioTracks() || []) {
        track.enabled = false;
      }
      if (mutedNow) {
        setMicStatus('muted');
        onToast('Your mic seat was muted by Room Owner/Admin.');
      }
    }
  }, [mySeat?.is_muted, onToast]);

  const handleQuickMicToggle = async () => {
    if (!mySeat) {
      const openSeat =
        ((room?.mic_access || 'anyone') === 'anyone' || isHostOrAdmin) &&
        seats.find((s) => !s.user_id && !s.is_locked && (s.seat_number !== 1 || room?.host_id === user.id));
      if (openSeat) {
        setHighlightOpenSeats(true);
        window.setTimeout(() => setHighlightOpenSeats(false), 2400);
        onToast('Tap any empty mic seat above to sit & speak!');
        return;
      }
      const fallbackGuestSeat =
        seats.find((s) => s.seat_number >= 2 && !s.user_id) || seats.find((s) => s.seat_number >= 2) || null;
      if (fallbackGuestSeat && !isHostOrAdmin) {
        setRequestSeatTarget(fallbackGuestSeat);
      } else {
        onToast('All open mic seats are occupied or locked.');
      }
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
      if (seat.seat_number === 1 && !isRoomOwner) {
        onToast('Top Crown Throne is reserved exclusively for the Room Owner.');
        return;
      }
      if (isHostOrAdmin && seat.seat_number >= 2) {
        setSelectedEmptySeat(seat);
        return;
      }
      if ((seat.is_locked || (room?.mic_access || 'anyone') !== 'anyone') && !isHostOrAdmin) {
        setRequestSeatTarget(seat);
        return;
      }
      handleSeatAction(seat.seat_number, 'take');
      return;
    }
    if (seat.user_id === user.id) {
      setSelectedOwnSeat(seat);
      return;
    }
    setSelectedSpeakerSeat(seat);
  };

  const handleRoomModerate = async (
    action: string,
    opts?: { targetUserId?: string; targetUid?: string; historyId?: string; reason?: string }
  ) => {
    try {
      const res = await apiRequest<{
        seats?: SeatMember[];
        roomAdmins?: ModListUser[];
        bannedUsers?: ModListUser[];
        chatBannedUsers?: ModListUser[];
        kickHistory?: KickHistoryItem[];
      }>(`/api/rooms/${roomId}/moderate`, {
        method: 'POST',
        body: {
          action,
          targetUserId: opts?.targetUserId,
          targetUid: opts?.targetUid,
          historyId: opts?.historyId,
          reason: opts?.reason,
        },
      });
      if (res.seats) setSeats(res.seats);
      if (res.roomAdmins) setRoomAdmins(res.roomAdmins);
      if (res.bannedUsers) setBannedUsers(res.bannedUsers);
      if (res.chatBannedUsers) setChatBannedUsers(res.chatBannedUsers);
      if (res.kickHistory) setKickHistory(res.kickHistory);
      setSelectedSpeakerSeat(null);
      setSelectedChatMessage(null);
      if (action === 'promote_admin') onToast('Promoted to Room Admin!');
      else if (action === 'demote_admin') onToast('Removed Room Admin role');
      else if (action === 'kick_room') onToast('Kicked user from room');
      else if (action === 'ban_room') onToast('Banned user from room');
      else if (action === 'unban_room') onToast('Unbanned user cleanly');
      else if (action === 'ban_chat') onToast('User Chat Banned in this room');
      else if (action === 'unban_chat') onToast('User Chat Permission Restored');
      else if (action === 'clear_kick_history') onToast('Kick history updated');
    } catch (err: any) {
      onToast(err.message || 'Moderation failed');
    }
  };

  const handleDeleteChatMessage = async (messageId: string) => {
    try {
      await apiRequest(`/api/rooms/${roomId}/messages/${messageId}`, { method: 'DELETE' });
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      setSelectedChatMessage(null);
      onToast('Message deleted');
    } catch (err: any) {
      onToast(err.message || 'Could not delete message');
    }
  };

  const handleClearAllRoomChat = async () => {
    try {
      await apiRequest(`/api/rooms/${roomId}/messages`, { method: 'DELETE' });
      setMessages((prev) => prev.filter((m) => m.type !== 'chat'));
      onToast('All public chat cleared');
    } catch (err: any) {
      onToast(err.message || 'Could not clear chat');
    }
  };

  const handleUpdateRoomSettingsPatch = async (patch: Record<string, any>) => {
    try {
      const res = await apiRequest<{ room: RoomDetail; seats?: SeatMember[] }>(`/api/rooms/${roomId}/settings`, {
        method: 'PATCH',
        body: patch,
      });
      setRoom(res.room);
      if (Array.isArray(res.seats)) setSeats(res.seats);
      onToast('Room settings updated!');
    } catch (err: any) {
      onToast(err.message || 'Could not update settings');
      throw err;
    }
  };

  const handleSeatControl = async (
    seatNumber: number,
    action: 'lock' | 'unlock' | 'mute_seat' | 'unmute_seat' | 'mute_all' | 'unmute_all' | 'assign_user' | 'toggle_celebrity',
    targetUserId?: string
  ) => {
    try {
      const res = await apiRequest<{ seats?: SeatMember[]; room?: RoomDetail; celebritySeatEnabled?: boolean }>(
        `/api/rooms/${roomId}/seat-control`,
        {
          method: 'POST',
          body: { seatNumber, action, targetUserId },
        }
      );
      if (res.seats) setSeats(res.seats);
      if (res.room) setRoom(res.room);
      setSelectedEmptySeat(null);
      if (action === 'lock') onToast(`Seat #${seatNumber} locked`);
      else if (action === 'unlock') onToast(`Seat #${seatNumber} unlocked`);
      else if (action === 'mute_seat') onToast(`Seat #${seatNumber} muted`);
      else if (action === 'unmute_seat') onToast(`Seat #${seatNumber} unmuted`);
      else if (action === 'mute_all') onToast('All guest mics muted');
      else if (action === 'unmute_all') onToast('All guest mics unmuted');
      else if (action === 'assign_user') onToast(`Assigned seat #${seatNumber}`);
      else if (action === 'toggle_celebrity') {
        onToast(res.celebritySeatEnabled ? '⭐ Celebrity Seat (#8) Spotlight ON!' : 'Celebrity Seat (#8) Spotlight OFF');
      }
    } catch (err: any) {
      onToast(err.message || 'Seat control failed');
    }
  };

  const handleUploadRoomPhoto = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const f = ev.target.files?.[0];
    if (!f) return;
    if (roomLevel < 4) {
      ev.target.value = '';
      setRoomLevelModalVisible(true);
      onToast('🔒 Custom Cover Photo unlocks at Room Level 4 (10,000+ Score)!');
      return;
    }
    try {
      const dataUrl = await resizeImageToDataUrl(f);
      const res = await apiRequest<{ room: RoomDetail }>(`/api/rooms/${roomId}/settings`, {
        method: 'PATCH',
        body: { logoUrl: dataUrl },
      });
      setRoom(res.room);
      onToast('Room cover photo updated!');
    } catch (err: any) {
      onToast(err.message || 'Could not upload room photo');
    }
  };

  const isRoomOwner = room?.host_id === user.id || user.role === 'admin' || user.role === 'super_admin';
  const isHostOrAdmin = isRoomOwner || roomAdmins.some((a) => a.user_id === user.id);
  isHostOrAdminRef.current = isHostOrAdmin;
  roomVideoRef.current = roomVideo;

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

  const performExitRoom = useCallback(() => {
    setSheruEntrance(null);
    setExternalAudioDucked(false);
    sendWs({ type: 'leave_room' });
    apiRequest(`/api/rooms/${roomId}/leave`, { method: 'POST' }).catch(() => {});
    stopLocalMic();
    for (const peerId of Array.from(peersRef.current.keys())) {
      closePeer(peerId);
    }
    onBack();
  }, [closePeer, onBack, roomId, sendWs, stopLocalMic]);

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

  const isRoomPhotoBg = Boolean(
    room?.logo_url &&
      (room.logo_url.startsWith('/uploads/') ||
        room.logo_url.startsWith('/assets/') ||
        room.logo_url.startsWith('http') ||
        room.logo_url.startsWith('data:image/'))
  );
  const wallpaperUrl = isRoomPhotoBg
    ? resolveMediaUrl(room?.logo_url)
    : activeTheme.id === 'theme_aura_palace'
    ? '/assets/aura/tassels/aura_room_palace_bg.webp'
    : activeTheme.id === 'theme_obsidian_lounge'
    ? '/assets/art/crest_lion.jpg'
    : activeTheme.id === 'theme_cyber_neon'
    ? '/assets/art/game_crash.jpg'
    : activeTheme.id === 'theme_diamond_gala'
    ? '/assets/art/game_olympus.jpg'
    : activeTheme.id.includes('emperor') || activeTheme.id.includes('empress') || activeTheme.id.includes('royal_gold') || activeTheme.id === 'theme_celestial_jade'
    ? '/assets/art/theme_emperor.jpg'
    : '/assets/art/theme_campfire.jpg';

  const isDamaskMode = !isRoomPhotoBg && (appTheme === 'damask' || activeTheme.id === 'theme_imperial_damask');
  const roomBgImage = isRoomPhotoBg
    ? `linear-gradient(180deg, rgba(6,9,18,0.46) 0%, rgba(7,11,22,0.56) 50%, rgba(5,8,16,0.84) 100%), url('${wallpaperUrl}')`
    : isDamaskMode
    ? `url('/assets/art/damask_pattern.svg'), linear-gradient(180deg, rgba(84,10,25,0.92) 0%, rgba(44,4,13,0.96) 55%, rgba(28,3,8,0.98) 100%)`
    : `linear-gradient(180deg, ${activeTheme.bgTop}d8 0%, ${activeTheme.bgBottom}b8 55%, ${activeTheme.bgTop}ee 100%), url('${wallpaperUrl}')`;

  const displayedMessages =
    chatFilter === 'chat' ? messages.filter((m) => m.type === 'chat') : messages;

  const peakVisitorCount = Math.max(visitors.length, Number(room?.peak_visitors || 1));
  const roomScore = Math.max(0, Number(room?.heat_score || 0)) + Math.max(0, peakVisitorCount - 1) * 50;
  const isInfinityRoom = user.role === 'super_admin' || room?.host_role === 'super_admin';
  const roomLevel = isInfinityRoom ? 5 : computeRoomLevel(room?.heat_score, peakVisitorCount, room?.room_level);

  if (!room && !passcodePromptVisible) {
    return (
      <div
        ref={roomContainerRef}
        style={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          overflow: 'hidden',
          background: 'linear-gradient(180deg, #062c1e 0%, #0b4a33 55%, #07131e 100%)',
          color: '#fff',
          position: 'relative',
          paddingTop: 'env(safe-area-inset-top, 0px)',
        }}
      >
        <LiveStageCanvas variant="room" density={22} />
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 12px',
            position: 'relative',
            zIndex: 2,
          }}
        >
          <button onClick={performExitRoom} className="back-btn" style={{ color: '#fff' }}>‹</button>
          <span style={{ fontSize: 13, fontWeight: 800, color: 'rgba(255,255,255,0.88)' }}>
            {roomError ? 'Room Unavailable' : 'Entering Live Stage…'}
          </span>
          <span style={{ width: 32 }} />
        </div>
        {roomError ? (
          <div style={{ padding: '24px 16px', position: 'relative', zIndex: 2 }}>
            <ErrorRetryCard
              title="Couldn't enter room"
              message={roomError}
              onRetry={() => loadRoom().catch(() => {})}
            />
          </div>
        ) : (
          <div style={{ flex: 1, overflow: 'hidden', position: 'relative', zIndex: 2 }}>
            <RoomStageSkeleton />
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={roomContainerRef}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflow: 'hidden',
        backgroundImage: roomBgImage,
        backgroundSize: isRoomPhotoBg ? 'cover' : isDamaskMode ? '160px 160px, 100% 100%' : 'cover',
        backgroundPosition: 'center',
        color: '#fff',
        position: 'relative',
      }}
    >
      <LiveStageCanvas variant="room" density={26} />
      {sheruEntrance ? (
        (() => {
          const activeVideoSpec = resolveVideoEntrance(sheruEntrance.enterEffectId);
          return (
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                top: '20%',
                zIndex: 2,
                pointerEvents: 'none',
                overflow: 'hidden',
                WebkitMaskImage:
                  'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.22) 12%, rgba(0,0,0,0.72) 28%, rgba(0,0,0,0.96) 44%, #000 58%, #000 100%)',
                maskImage:
                  'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.22) 12%, rgba(0,0,0,0.72) 28%, rgba(0,0,0,0.96) 44%, #000 58%, #000 100%)',
              }}
            >
              <video
                key={sheruEntrance.id}
                ref={sheruVideoRef}
                src={activeVideoSpec.videoUrl}
                poster={activeVideoSpec.posterUrl}
                autoPlay
                playsInline
                muted={sheruVideoAudioMuted}
                preload="auto"
                onEnded={() => {
                  if (sheruTimerRef.current) {
                    window.clearTimeout(sheruTimerRef.current);
                    sheruTimerRef.current = null;
                  }
                  setSheruEntrance(null);
                }}
                onError={() => {
                  if (sheruTimerRef.current) {
                    window.clearTimeout(sheruTimerRef.current);
                    sheruTimerRef.current = null;
                  }
                  setSheruEntrance(null);
                }}
                onCanPlay={(e) => {
                  const v = e.currentTarget;
                  if (v.paused) {
                    v.play().catch(() => {
                      v.muted = true;
                      setSheruVideoAudioMuted(true);
                      v.play().catch(() => setSheruEntrance(null));
                    });
                  }
                }}
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  v.play().catch(() => {
                    v.muted = true;
                    setSheruVideoAudioMuted(true);
                    v.play().catch(() => setSheruEntrance(null));
                  });
                }}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: activeVideoSpec.objectPosition || 'center bottom',
                  display: 'block',
                  filter: 'contrast(1.04) saturate(1.08)',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background:
                    'linear-gradient(to bottom, rgba(8,4,18,0.52) 0%, rgba(8,4,18,0.2) 34%, transparent 56%, rgba(0,0,0,0.18) 100%)',
                  pointerEvents: 'none',
                }}
              />
            </div>
          );
        })()
      ) : null}

      {/* Top Room Header */}
      <div
        style={{
          position: 'relative',
          zIndex: 6,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          padding: '10px 10px 4px',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            flex: 1,
            minWidth: 0,
            background: isDamaskMode ? 'rgba(64,9,21,0.72)' : 'rgba(255,255,255,0.1)',
            border: isDamaskMode ? '1px solid rgba(223,176,76,0.45)' : 'none',
            borderRadius: 24,
            padding: '4px 8px',
            overflow: 'hidden',
          }}
        >
          {isHostOrAdmin ? (
            <label style={{ cursor: 'pointer', position: 'relative', display: 'inline-flex' }} title="Change Room Photo">
              {(() => {
                const preset = ROOM_LOGO_PRESETS.find((p) => p.id === room?.logo_url);
                return preset ? (
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 9,
                      background: 'linear-gradient(135deg, rgba(16,185,129,0.3), rgba(245,194,66,0.3))',
                      border: '1.5px solid var(--gold-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AuraIcon name={preset.icon} size={22} />
                  </div>
                ) : (
                  <AvatarDisplay avatarUrl={room?.logo_url || room?.host_avatar} size={34} shape="square" />
                );
              })()}
              <span
                style={{
                  position: 'absolute',
                  bottom: -2,
                  right: -2,
                  background: '#10b981',
                  borderRadius: 6,
                  width: 14,
                  height: 14,
                  fontSize: 9,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid #fff',
                }}
              >
                +
              </span>
              <input type="file" accept="image/*" onChange={handleUploadRoomPhoto} style={{ display: 'none' }} />
            </label>
          ) : (() => {
            const preset = ROOM_LOGO_PRESETS.find((p) => p.id === room?.logo_url);
            return preset ? (
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 9,
                  background: 'linear-gradient(135deg, rgba(16,185,129,0.3), rgba(245,194,66,0.3))',
                  border: '1.5px solid var(--gold-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AuraIcon name={preset.icon} size={22} />
              </div>
            ) : (
              <AvatarDisplay avatarUrl={room?.logo_url || room?.host_avatar} size={34} shape="square" />
            );
          })()}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {room?.title || 'Loading...'}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-emerald)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              ID: {room?.room_code || '---'}
            </div>
          </div>
          <button
            onClick={() => setRulesModalVisible(true)}
            style={{
              background: 'rgba(245,194,66,0.22)',
              border: '1px solid var(--gold-primary)',
              borderRadius: 10,
              padding: '2px 7px',
              color: '#fde047',
              fontSize: 10,
              fontWeight: 800,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            Rules
          </button>
        </div>

        <div style={{ display: 'flex', gap: 4, position: 'relative', zIndex: 2, flexShrink: 0 }}>
          <button
            onClick={() => {
              if (!roomMusic?.active && roomLevel < 2 && !musicOn) {
                setRoomLevelModalVisible(true);
                onToast('🔒 Room Music unlocks at Room Level 2 (500+ Heat & Visitors)!');
                return;
              }
              setMusicModalVisible(true);
            }}
            style={{
              ...ctrlBtnStyle,
              position: 'relative',
              background: roomMusic?.active || musicOn || songPlaying ? 'rgba(52, 211, 153, 0.35)' : roomLevel < 2 ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.14)',
              border: roomMusic?.active || musicOn || songPlaying ? '1px solid #34d399' : 'none',
              opacity: !roomMusic?.active && roomLevel < 2 && !musicOn && !songPlaying ? 0.72 : 1,
            }}
            title={roomMusic?.active ? `Now Playing: ${roomMusic.title}` : roomLevel < 2 ? 'Room Music (Unlocks at Lv.2)' : 'Room Music Deck'}
          >
            <Music size={14} />
          </button>
          {isHostOrAdmin ? (
            <button
              onClick={() => {
                if (roomLevel < 5 && !roomVideo?.active) {
                  setRoomLevelModalVisible(true);
                  onToast('🔒 Synced Video Cinema unlocks at Room Level 5 (25,000+ Heat & Visitors)!');
                  return;
                }
                setVideoModalVisible(true);
              }}
              style={{
                ...ctrlBtnStyle,
                position: 'relative',
                background: roomVideo?.active
                  ? 'linear-gradient(135deg, #dc2626, #f59e0b)'
                  : roomLevel < 5
                  ? 'rgba(255,255,255,0.08)'
                  : 'rgba(255,255,255,0.14)',
                border: roomVideo?.active ? '1px solid #fde047' : 'none',
                opacity: roomLevel < 5 && !roomVideo?.active ? 0.72 : 1,
              }}
              title={roomLevel < 5 ? 'Video Cinema (Unlocks at Room Lv.5)' : 'Room Video Cinema (Host/Admin)'}
            >
              <Tv size={14} />
              {roomLevel < 5 && !roomVideo?.active ? (
                <span style={{ position: 'absolute', bottom: -2, right: -2, display: 'inline-flex' }}>
                  <Lock size={9} color="#fde047" />
                </span>
              ) : null}
            </button>
          ) : null}
          <button
            onClick={() => setRocketModalVisible(true)}
            style={{
              ...ctrlBtnStyle,
              background: 'linear-gradient(135deg, #4f46e5, #9333ea)',
              border: '1px solid #facc15',
            }}
            title="Room Rocket"
          >
            <Rocket size={15} />
          </button>
          <button onClick={() => loadRoom()} style={ctrlBtnStyle} title="Refresh">
            <RefreshCw size={15} />
          </button>
          {isHostOrAdmin ? (
            <button
              type="button"
              onClick={() => setSettingsModalVisible(true)}
              style={ctrlBtnStyle}
              title="Room Settings"
            >
              <Settings size={15} />
            </button>
          ) : null}
          {onMinimize && room ? (
            <button
              type="button"
              onClick={() =>
                onMinimize({
                  id: roomId,
                  title: room.title,
                  avatar: room.logo_url || room.host_avatar || '/assets/avatars/avatar_overlord.jpg',
                })
              }
              style={ctrlBtnStyle}
              title="Minimize Room (Keep Mic & Audio Live)"
            >
              <Minimize2 size={15} />
            </button>
          ) : null}
          <button
            onClick={() => {
              if (onMinimize && room) {
                setExitConfirmVisible(true);
              } else {
                performExitRoom();
              }
            }}
            style={ctrlBtnStyle}
            title="Minimize or Exit Room"
          >
            <Power size={15} />
          </button>
        </div>
      </div>

      {/* Ultra-Slim Single-Line Top Info Strip (Room Level, Coins, Online, Seat Hand) */}
      {(() => {
        const curLevelSpec = ROOM_LEVEL_SPECS.find((s) => s.level === roomLevel) || ROOM_LEVEL_SPECS[0];
        const nextLevelSpec = ROOM_LEVEL_SPECS.find((s) => s.level === roomLevel + 1);
        return (
          <div className="no-scrollbar" style={{ position: 'relative', zIndex: 6, display: 'flex', alignItems: 'center', gap: 4, padding: '2px 10px 4px', flexWrap: 'nowrap', overflowX: 'auto', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setRoomLevelModalVisible(true)}
              title={`${curLevelSpec.title}${nextLevelSpec ? ` • Next Lv.${nextLevelSpec.level} at ${nextLevelSpec.minScore.toLocaleString()}` : ' • MAX LEVEL'}`}
              style={{
                ...chipStyle,
                padding: '3px 8px',
                fontSize: 10.5,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                background: 'linear-gradient(135deg, rgba(168,85,247,0.34), rgba(245,194,66,0.26))',
                borderColor: '#fde047',
              }}
            >
              <AuraIcon name="palace" size={11} />
              <span>{isInfinityRoom ? 'Room AURA ∞' : `Room Lv.${roomLevel}`}</span>
              <span style={{ color: '#fde047' }}>• {(room?.heat_score || 0).toLocaleString()}</span>
            </button>
            <button
              type="button"
              onClick={onOpenWallet}
              style={{ ...chipStyle, padding: '3px 8px', fontSize: 10.5, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <AuraIcon name="coin" size={11} />
              <span>{user.coinBalance.toLocaleString()}</span>
            </button>
            <button
              onClick={() => setVisitorsModalVisible(true)}
              style={{
                ...chipStyle,
                padding: '3px 8px',
                fontSize: 10.5,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                background: micRequests.length > 0 && isHostOrAdmin ? 'rgba(245,194,66,0.28)' : 'rgba(0,0,0,0.34)',
              }}
            >
              <Users size={11} />
              <span>{Math.max(visitors.length, 1)}</span>
              {micRequests.length > 0 && isHostOrAdmin ? (
                <span style={{ color: '#fde047', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                  • {micRequests.length} <Hand size={10} />
                </span>
              ) : null}
            </button>
            {!mySeat && !isHostOrAdmin ? (
              <button
                onClick={() => {
                  if (myMicRequest) {
                    sendWs({ type: 'clear_hand', targetUserId: user.id });
                    onToast('Cancelled mic seat request.');
                    return;
                  }
                  const target =
                    seats.find((s) => s.seat_number >= 2 && !s.user_id) ||
                    seats.find((s) => s.seat_number >= 2);
                  if (target) {
                    setRequestSeatTarget(target);
                  } else {
                    sendWs({ type: 'raise_hand' });
                    onToast('Mic seat request sent to Host!');
                  }
                }}
                style={{
                  ...chipStyle,
                  padding: '3px 8px',
                  fontSize: 10.5,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  background: myMicRequest ? 'rgba(245,194,66,0.28)' : 'rgba(56,189,248,0.22)',
                  borderColor: myMicRequest ? '#f5c242' : '#38bdf8',
                  color: myMicRequest ? '#fef08a' : '#e0f2fe',
                }}
              >
                <Hand size={11} />
                <span>{myMicRequest ? 'Requested ⏳' : 'Request Seat'}</span>
              </button>
            ) : null}
            {String(room?.host_id || '').startsWith('ai_bot_') ? (
              <button
                onClick={() => {
                  const next = !aiVoiceEnabled;
                  setAiVoiceEnabled(next);
                  onToast(next ? 'AI Host Voice Audio ON 🔊' : 'AI Host Voice Audio Muted 🔇');
                }}
                style={{
                  ...chipStyle,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  background: aiVoiceEnabled ? 'rgba(16,185,129,0.22)' : 'rgba(148,163,184,0.18)',
                  borderColor: aiVoiceEnabled ? '#34d399' : 'rgba(255,255,255,0.2)',
                  color: aiVoiceEnabled ? '#a7f3d0' : '#cbd5e1',
                }}
              >
                <Volume2 size={11} />
                <span>{aiVoiceEnabled ? 'AI Voice' : 'Muted'}</span>
              </button>
            ) : null}
            {audioBlocked ? (
              <button
                onClick={unlockRemoteAudio}
                style={{
                  ...chipStyle,
                  background: 'var(--gold-primary)',
                  color: 'var(--text-dark)',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Volume2 size={11} />
                <span>Audio</span>
              </button>
            ) : connectedPeersCount > 0 ? (
              <span style={{ ...chipStyle, whiteSpace: 'nowrap', flexShrink: 0 }}>🔊 {connectedPeersCount}</span>
            ) : null}
          </div>
        );
      })()}

      {micStatus === 'insecure' || micStatus === 'denied' ? (
        <div
          style={{
            margin: '0 12px 4px',
            padding: '6px 10px',
            borderRadius: 10,
            background: 'rgba(220, 38, 38, 0.22)',
            border: '1px solid rgba(255, 148, 148, 0.5)',
            fontSize: 10.5,
            color: '#ffd6d6',
            lineHeight: 1.35,
          }}
        >
          {micStatus === 'insecure'
            ? `Mic needs HTTPS (${window.location.origin}). Use HTTPS or localhost.`
            : 'Mic permission denied. Enable Microphone in settings and tap Mic below.'}
        </div>
      ) : null}

      {/* Synced Multi-App & Local Watch-Party Video Cinema Stage (Above Seats so Guests Sit & Watch Below) */}
      {(roomVideo?.active && roomVideo.videoId) || localPhoneVideo ? (
        <div
          style={{
            margin: '0 10px 6px',
            borderRadius: 14,
            overflow: 'hidden',
            border: '1.5px solid #fde047',
            background: '#050814',
            boxShadow: '0 6px 20px rgba(0,0,0,0.58)',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              padding: '4px 8px',
              background: 'rgba(15, 23, 42, 0.94)',
              borderBottom: '1px solid rgba(253, 224, 71, 0.28)',
              fontSize: 10.5,
            }}
          >
            <span style={{ fontWeight: 800, color: '#fef08a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
              📺 {localPhoneVideo ? `${localPhoneVideo.name} (Phone Video)` : `${roomVideo?.title || 'Room Cinema'}`}
              {!localPhoneVideo && roomVideo?.updatedBy ? ` • ${roomVideo.updatedBy}` : ''}
            </span>
            {!localPhoneVideo ? (
              <span style={{ fontSize: 9.5, fontWeight: 800, color: '#6ee7b7', flexShrink: 0 }}>
                {Math.floor(videoClockSec / 60)}:{String(videoClockSec % 60).padStart(2, '0')}
              </span>
            ) : null}
            {isHostOrAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() => setVideoModalVisible(true)}
                  style={{
                    background: 'rgba(255,255,255,0.12)',
                    border: 'none',
                    borderRadius: 8,
                    color: '#e2e8f0',
                    fontSize: 9.5,
                    fontWeight: 800,
                    padding: '2px 7px',
                    cursor: 'pointer',
                  }}
                >
                  Change
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (localPhoneVideo) {
                      URL.revokeObjectURL(localPhoneVideo.url);
                      setLocalPhoneVideo(null);
                    }
                    if (roomVideo?.active) sendWs({ type: 'room_video_update', action: 'stop', active: false });
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#fca5a5',
                    fontSize: 12,
                    fontWeight: 900,
                    cursor: 'pointer',
                    padding: '0 2px',
                  }}
                  title="Close Video Mode"
                >
                  ✕
                </button>
              </>
            ) : null}
          </div>

          <div style={{ width: '100%', height: 152, background: '#000' }}>
            {localPhoneVideo ? (
              <video
                src={localPhoneVideo.url}
                controls
                autoPlay
                playsInline
                style={{ width: '100%', height: '100%', display: 'block', background: '#000' }}
              />
            ) : roomVideo?.provider === 'direct_video' && roomVideo.mediaUrl ? (
              <video
                key={roomVideo.mediaUrl}
                ref={directVideoRef}
                src={roomVideo.mediaUrl}
                controls={isHostOrAdmin}
                autoPlay={roomVideo.isPlaying !== false}
                playsInline
                onCanPlay={(e) => {
                  const v = e.currentTarget;
                  if (v.paused && roomVideo.isPlaying !== false) {
                    v.play().catch(() => {
                      v.muted = true;
                      v.play().catch(() => {});
                    });
                  }
                }}
            onLoadedMetadata={(e) => {
                  const vid = e.currentTarget;
                  if (mountedStartSecRef.current > 1 && Math.abs(vid.currentTime - mountedStartSecRef.current) > 1.5) {
                    vid.currentTime = mountedStartSecRef.current;
                  }
                  if (roomVideo.isPlaying === false) vid.pause();
                }}
                onPlay={(e) => {
                  if (!isHostOrAdmin || Date.now() < suppressHeartbeatUntilRef.current) return;
                  sendWs({
                    type: 'room_video_update',
                    action: 'play',
                    positionSec: Math.floor(e.currentTarget.currentTime || 0),
                  });
                }}
                onPause={(e) => {
                  if (!isHostOrAdmin || Date.now() < suppressHeartbeatUntilRef.current) return;
                  sendWs({
                    type: 'room_video_update',
                    action: 'pause',
                    positionSec: Math.floor(e.currentTarget.currentTime || 0),
                  });
                }}
                onSeeked={(e) => {
                  if (!isHostOrAdmin || Date.now() < suppressHeartbeatUntilRef.current) return;
                  sendWs({
                    type: 'room_video_update',
                    action: 'seek',
                    positionSec: Math.floor(e.currentTarget.currentTime || 0),
                  });
                }}
                onTimeUpdate={(e) => {
                  const pos = Math.floor(e.currentTarget.currentTime || 0);
                  setVideoClockSec(pos);
                  if (!isHostOrAdmin || Date.now() < suppressHeartbeatUntilRef.current) return;
                  const now = Date.now();
                  if (now - lastVideoHeartbeatRef.current >= 4000) {
                    lastVideoHeartbeatRef.current = now;
                    sendWs({
                      type: 'room_video_update',
                      action: 'heartbeat',
                      positionSec: pos,
                      isPlaying: !e.currentTarget.paused,
                    });
                  }
                }}
                style={{ width: '100%', height: '100%', display: 'block', background: '#000' }}
              />
            ) : (
              <iframe
                key={`${roomVideo?.provider || 'youtube'}:${roomVideo?.videoId}`}
                ref={videoIframeRef}
                src={buildVideoEmbedUrl(
                  (roomVideo?.provider && roomVideo.provider !== 'direct_video'
                    ? roomVideo.provider
                    : 'youtube') as 'youtube' | 'vimeo' | 'dailymotion' | 'gdrive',
                  roomVideo?.videoId || '',
                  mountedStartSecRef.current,
                  mountedPlayingRef.current
                )}
                title={roomVideo?.title || 'Room Video'}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
              />
            )}
          </div>

          {!localPhoneVideo && roomVideo?.active ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
                padding: '4px 8px',
                background: 'rgba(15, 23, 42, 0.96)',
                borderTop: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              {isHostOrAdmin ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      sendWs({
                        type: 'room_video_update',
                        action: roomVideo.isPlaying === false ? 'play' : 'pause',
                        positionSec:
                          roomVideo.provider === 'direct_video' && directVideoRef.current
                            ? Math.floor(directVideoRef.current.currentTime)
                            : videoClockSec,
                      })
                    }
                    style={{ ...chipStyle, padding: '2px 8px', fontSize: 10, cursor: 'pointer' }}
                  >
                    {roomVideo.isPlaying === false ? '▶ Play All' : '⏸ Pause All'}
                  </button>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      onClick={() => {
                        const target = Math.max(0, (roomVideo.provider === 'direct_video' && directVideoRef.current ? Math.floor(directVideoRef.current.currentTime) : videoClockSec) - 15);
                        sendWs({ type: 'room_video_update', action: 'seek', positionSec: target });
                      }}
                      style={{ ...chipStyle, padding: '2px 7px', fontSize: 10, cursor: 'pointer' }}
                    >
                      ⏪ -15s
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = (roomVideo.provider === 'direct_video' && directVideoRef.current ? Math.floor(directVideoRef.current.currentTime) : videoClockSec) + 15;
                        sendWs({ type: 'room_video_update', action: 'seek', positionSec: target });
                      }}
                      style={{ ...chipStyle, padding: '2px 7px', fontSize: 10, cursor: 'pointer' }}
                    >
                      +15s ⏩
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        sendWs({
                          type: 'room_video_update',
                          action: 'sync',
                          positionSec:
                            roomVideo.provider === 'direct_video' && directVideoRef.current
                              ? Math.floor(directVideoRef.current.currentTime)
                              : videoClockSec,
                        })
                      }
                      style={{ ...chipStyle, padding: '2px 7px', fontSize: 10, borderColor: '#34d399', color: '#6ee7b7', cursor: 'pointer' }}
                    >
                      🔄 Sync Everyone
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <span style={{ fontSize: 10, fontWeight: 700, color: '#cbd5e1' }}>
                    👑 Host Cinema • {roomVideo.isPlaying === false ? '⏸ Paused' : '▶ Synced Live'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      sendWs({ type: 'room_video_sync_req' });
                      onToast('Syncing with Room Host playback...');
                    }}
                    style={{ ...chipStyle, padding: '2px 8px', fontSize: 10, borderColor: '#34d399', color: '#6ee7b7', cursor: 'pointer' }}
                  >
                    🔄 Re-sync
                  </button>
                </>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Aura Top 1/2/3 Supporter Podium + Treasure Shortcut + Live PK Arena HUD */}
      <div style={{ position: 'relative', zIndex: 6, padding: '0 10px 4px', display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, overflowX: 'auto', scrollbarWidth: 'none' }}>
          <span
            style={{
              ...chipStyle,
              background: 'linear-gradient(135deg, rgba(245,158,11,0.34), rgba(168,85,247,0.28))',
              borderColor: 'rgba(253,224,71,0.65)',
              color: '#fef08a',
              fontWeight: 900,
              fontSize: 9.5,
              flexShrink: 0,
            }}
          >
            👑 Top Supporters
          </span>
          {topGifters.length === 0 ? (
            <span style={{ fontSize: 10, color: 'rgba(226,232,240,0.7)', whiteSpace: 'nowrap' }}>
              Send a gift to claim Top #1 Throne!
            </span>
          ) : (
            topGifters.slice(0, 3).map((tg, idx) => {
              const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉';
              const borderCol = idx === 0 ? '#fde047' : idx === 1 ? '#e2e8f0' : '#fb923c';
              return (
                <button
                  key={tg.userId}
                  type="button"
                  onClick={() => onOpenProfile?.(tg.userId)}
                  style={{
                    ...chipStyle,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '2px 7px',
                    borderColor: borderCol,
                    background: idx === 0 ? 'rgba(250,204,21,0.18)' : 'rgba(0,0,0,0.36)',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <span style={{ fontSize: 10 }}>{medal}</span>
                  <AvatarDisplay avatarUrl={tg.avatarUrl} size={18} userLevel={tg.userLevel} />
                  <span style={{ maxWidth: 54, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 800, color: '#fff', fontSize: 10 }}>
                    {tg.name}
                  </span>
                  <span style={{ fontSize: 9.5, fontWeight: 900, color: borderCol }}>
                    {formatCompactCoins(tg.totalCoins)}
                  </span>
                </button>
              );
            })
          )}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            {isHostOrAdmin ? (
              <button
                type="button"
                onClick={() => {
                  if (roomPk.active) {
                    sendWs({ type: 'team_pk_stop' });
                  } else {
                    sendWs(
                      room?.room_mode === 'video_pk'
                        ? { type: 'video_pk_start', durationMins: 5, title: '1v1 Video PK Battle' }
                        : { type: 'team_pk_start', durationMins: 5, title: 'Aura Red vs Blue PK' }
                    );
                  }
                }}
                style={{
                  ...chipStyle,
                  padding: '2px 8px',
                  fontSize: 9.5,
                  fontWeight: 900,
                  cursor: 'pointer',
                  background: roomPk.active
                    ? 'linear-gradient(90deg, #ef4444, #b91c1c)'
                    : 'linear-gradient(90deg, #dc2626, #2563eb)',
                  borderColor: '#fde047',
                  color: '#fff',
                }}
              >
                {roomPk.active ? '🛑 End PK' : '🥊 Start PK'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setGiftTargetUser(null);
                setGiftModalVisible(true);
              }}
              style={{
                ...chipStyle,
                padding: '2px 7px',
                fontSize: 9.5,
                fontWeight: 900,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                background: 'linear-gradient(135deg, rgba(250,204,21,0.28), rgba(16,185,129,0.28))',
                borderColor: '#fde047',
                color: '#fef08a',
              }}
            >
              <img src="/assets/gifts_anim/gift_treasure_chest.webp" alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />
              <span>Treasure</span>
            </button>
          </div>
        </div>

        {roomPk.active && roomPk.mode !== 'video_1v1' && room?.room_mode !== 'video_pk' ? (() => {
          const red = Number(roomPk.redScore || 0);
          const blue = Number(roomPk.blueScore || 0);
          const total = Math.max(1, red + blue);
          const redPct = red + blue === 0 ? 50 : Math.max(12, Math.min(88, Math.round((red / total) * 100)));
          const remSec = roomPk.endsAt ? Math.max(0, Math.floor((roomPk.endsAt - pkClockMs) / 1000)) : 0;
          const mm = String(Math.floor(remSec / 60)).padStart(2, '0');
          const ss = String(remSec % 60).padStart(2, '0');
          return (
            <div
              style={{
                background: 'linear-gradient(90deg, rgba(127,29,29,0.9), rgba(15,23,42,0.92), rgba(30,58,138,0.9))',
                border: '1.5px solid #fde047',
                borderRadius: 12,
                padding: '5px 8px',
                boxShadow: '0 4px 16px rgba(0,0,0,0.45)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10, fontWeight: 900, marginBottom: 3 }}>
                <span style={{ color: '#fca5a5' }}>🔴 RED {red.toLocaleString()}</span>
                <span style={{ color: '#fde047', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <img src="/assets/gifts_anim/gift_pk_gloves.webp" alt="" style={{ width: 16, height: 16, objectFit: 'contain' }} />
                  <span>VS • {mm}:{ss}</span>
                </span>
                <span style={{ color: '#93c5fd' }}>{blue.toLocaleString()} BLUE 🔵</span>
              </div>
              <div style={{ height: 8, borderRadius: 999, background: '#2563eb', overflow: 'hidden', display: 'flex', border: '1px solid rgba(255,255,255,0.28)' }}>
                <div
                  style={{
                    width: `${redPct}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #ef4444, #f97316)',
                    transition: 'width 0.35s ease',
                  }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, gap: 6 }}>
                <button
                  type="button"
                  onClick={() => sendWs({ type: 'video_pk_vote', side: 'left' })}
                  style={{ background: 'rgba(239,68,68,0.32)', border: '1px solid #f87171', borderRadius: 8, color: '#fee2e2', fontSize: 9.5, fontWeight: 800, padding: '1px 7px', cursor: 'pointer' }}
                >
                  🗳️ Vote Red ({roomPk.leftVotes || 0})
                </button>
                <span style={{ fontSize: 9.5, color: '#e2e8f0', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {roomPk.mvpName ? `MVP: ${roomPk.mvpName}` : 'Seats 1–4 vs 5+'}
                </span>
                <button
                  type="button"
                  onClick={() => sendWs({ type: 'video_pk_vote', side: 'right' })}
                  style={{ background: 'rgba(59,130,246,0.32)', border: '1px solid #60a5fa', borderRadius: 8, color: '#dbeafe', fontSize: 9.5, fontWeight: 800, padding: '1px 7px', cursor: 'pointer' }}
                >
                  🗳️ Vote Blue ({roomPk.rightVotes || 0})
                </button>
              </div>
            </div>
          );
        })() : null}
      </div>

      {/* Live Video Broadcast Stage OR 1v1 Split-Screen Video PK Arena OR Private Audio Duo OR Evolving Throne */}
      {(() => {
        const isVideoPkMode = room?.room_mode === 'video_pk' || roomPk.mode === 'video_1v1';
        const isVideoLiveMode = room?.room_mode === 'video_live' && !isVideoPkMode;

        if (isVideoPkMode || isVideoLiveMode) {
          const seat1 = seats.find((s) => s.seat_number === 1);
          const seat2 = seats.find((s) => s.seat_number === 2);
          const leftUid = roomPk.leftUserId || seat1?.user_id || room?.host_id || '';
          const leftName = roomPk.leftName || seat1?.name || room?.host_name || 'Host';
          const leftAvatar = roomPk.leftAvatar || seat1?.avatar_url || room?.host_avatar;
          const rightUid = roomPk.rightUserId || seat2?.user_id || '';
          const rightName = roomPk.rightName || seat2?.name || '';
          const rightAvatar = roomPk.rightAvatar || seat2?.avatar_url;

          const amLeft = Boolean(leftUid && leftUid === user.id);
          const amRight = Boolean(rightUid && rightUid === user.id);
          const amOnVideoStage = amLeft || amRight || (isVideoLiveMode && Boolean(mySeat));

          const leftStream = amLeft ? localVideoStream : remoteVideoStreams[leftUid] || null;
          const leftHasVid = amLeft ? camEnabled : Boolean(remoteVideoStreams[leftUid]?.getVideoTracks().length || peerVideoUsers[leftUid]);
          const rightStream = amRight ? localVideoStream : rightUid ? remoteVideoStreams[rightUid] || null : null;
          const rightHasVid = amRight ? camEnabled : Boolean(rightUid && (remoteVideoStreams[rightUid]?.getVideoTracks().length || peerVideoUsers[rightUid]));

          const red = Number(roomPk.redScore || 0);
          const blue = Number(roomPk.blueScore || 0);
          const totalPk = Math.max(1, red + blue);
          const leftPct = red + blue === 0 ? 50 : Math.max(14, Math.min(86, Math.round((red / totalPk) * 100)));
          const remSec = roomPk.endsAt ? Math.max(0, Math.floor((roomPk.endsAt - pkClockMs) / 1000)) : 0;
          const mm = String(Math.floor(remSec / 60)).padStart(2, '0');
          const ss = String(remSec % 60).padStart(2, '0');

          return (
            <div style={{ position: 'relative', zIndex: 6, padding: '2px 10px 6px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {isVideoPkMode ? (
                <>
                  {/* Dual Split-Screen 1v1 Live Video Stage with Center VS Badge */}
                  <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <LiveVideoTile
                      side="left"
                      streamerName={leftName}
                      streamerAvatar={leftAvatar}
                      streamerVip={seat1?.vip_level || room?.host_vip || 0}
                      streamerLevel={seat1?.user_level || 1}
                      stream={leftStream}
                      isSelf={amLeft}
                      hasVideoTrack={leftHasVid}
                      isSpeaking={Boolean(leftUid && speakingUsers[leftUid])}
                      beautyFilter={beautyFilter}
                      score={red}
                      votes={Number(roomPk.leftVotes || 0)}
                      pkActive={roomPk.active}
                      canStartCam={amLeft && !camEnabled}
                      onStartCam={() => startLocalVideo()}
                      onVote={() => {
                        if (roomPk.active) sendWs({ type: 'video_pk_vote', side: 'left' });
                        else sendWs({ type: 'room_like' });
                      }}
                      onGift={() => {
                        setPkTargetSide('left');
                        setGiftTargetUser({ id: leftUid, name: leftName, avatar_url: leftAvatar });
                        setGiftModalVisible(true);
                      }}
                      onTapProfile={() => leftUid && onOpenProfile?.(leftUid)}
                    />
                    <LiveVideoTile
                      side="right"
                      streamerName={rightName || 'Open 1v1 Slot'}
                      streamerAvatar={rightAvatar}
                      streamerVip={seat2?.vip_level || 0}
                      streamerLevel={seat2?.user_level || 1}
                      stream={rightStream}
                      isSelf={amRight}
                      hasVideoTrack={rightHasVid}
                      isSpeaking={Boolean(rightUid && speakingUsers[rightUid])}
                      beautyFilter={beautyFilter}
                      score={blue}
                      votes={Number(roomPk.rightVotes || 0)}
                      pkActive={roomPk.active}
                      canJoinChallenger={!rightUid && !amLeft}
                      canStartCam={amRight && !camEnabled}
                      onJoinChallenger={() => {
                        sendWs({ type: 'video_pk_join' });
                        startLocalVideo().catch(() => {});
                      }}
                      onStartCam={() => startLocalVideo()}
                      onVote={() => {
                        if (roomPk.active) sendWs({ type: 'video_pk_vote', side: 'right' });
                        else sendWs({ type: 'room_like' });
                      }}
                      onGift={
                        rightUid
                          ? () => {
                              setPkTargetSide('right');
                              setGiftTargetUser({ id: rightUid, name: rightName, avatar_url: rightAvatar });
                              setGiftModalVisible(true);
                            }
                          : undefined
                      }
                      onTapProfile={() => rightUid && onOpenProfile?.(rightUid)}
                    />
                    {/* Center Glowing VS & Timer Medallion */}
                    <div
                      style={{
                        position: 'absolute',
                        left: '50%',
                        top: 8,
                        transform: 'translateX(-50%)',
                        zIndex: 4,
                        background: 'linear-gradient(135deg, #111827, #1e1b4b)',
                        border: '1.5px solid #fde047',
                        borderRadius: 999,
                        padding: '3px 9px',
                        boxShadow: '0 4px 16px rgba(0,0,0,0.65)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <Swords size={12} color="#fde047" />
                      <span style={{ fontSize: 10, fontWeight: 900, color: '#fef08a' }}>
                        {roomPk.active ? `${mm}:${ss}` : '1v1 VS'}
                      </span>
                    </div>
                  </div>

                  {/* PK Score Progress Bar */}
                  <div
                    style={{
                      background: 'linear-gradient(90deg, rgba(127,29,29,0.85), rgba(15,23,42,0.92), rgba(30,58,138,0.85))',
                      border: '1px solid rgba(253,224,71,0.55)',
                      borderRadius: 10,
                      padding: '4px 8px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, fontWeight: 800, marginBottom: 3 }}>
                      <span style={{ color: '#fca5a5' }}>{leftName}: {red.toLocaleString()} ({roomPk.leftVotes || 0} votes)</span>
                      <span style={{ color: '#fde047' }}>{roomPk.mvpName ? `MVP: ${roomPk.mvpName}` : roomPk.active ? 'LIVE PK' : 'READY'}</span>
                      <span style={{ color: '#93c5fd' }}>{blue.toLocaleString()} ({roomPk.rightVotes || 0} votes)</span>
                    </div>
                    <div style={{ height: 7, borderRadius: 999, background: '#2563eb', overflow: 'hidden', display: 'flex' }}>
                      <div style={{ width: `${leftPct}%`, height: '100%', background: 'linear-gradient(90deg, #ef4444, #f97316)', transition: 'width 0.3s ease' }} />
                    </div>
                  </div>
                </>
              ) : (
                /* Solo Video Live Stage + Optional Co-Host Audio Seats */
                <LiveVideoTile
                  side="solo"
                  streamerName={leftName}
                  streamerAvatar={leftAvatar}
                  streamerVip={room?.host_vip || 0}
                  streamerLevel={seat1?.user_level || 1}
                  stream={leftStream}
                  isSelf={amLeft}
                  hasVideoTrack={leftHasVid}
                  isSpeaking={Boolean(leftUid && speakingUsers[leftUid])}
                  beautyFilter={beautyFilter}
                  score={Number(room?.heat_score || 0)}
                  canStartCam={amLeft && !camEnabled}
                  onStartCam={() => startLocalVideo()}
                  onTapProfile={() => leftUid && onOpenProfile?.(leftUid)}
                />
              )}

              {/* Video Broadcaster & Audience Live Controls Strip */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflowX: 'auto', scrollbarWidth: 'none', paddingBottom: 1 }}>
                {amOnVideoStage ? (
                  <>
                    <button
                      type="button"
                      onClick={() => (camEnabled ? stopLocalVideo() : startLocalVideo())}
                      style={{
                        ...chipStyle,
                        background: camEnabled ? 'rgba(236,72,153,0.35)' : 'rgba(16,185,129,0.3)',
                        borderColor: camEnabled ? '#f472b6' : '#34d399',
                        color: '#fff',
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '4px 9px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      {camEnabled ? <VideoOff size={12} /> : <Video size={12} />}
                      <span>{camEnabled ? 'Cam Off' : 'Go Live Cam'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={flipCamera}
                      style={{
                        ...chipStyle,
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '4px 8px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <Camera size={12} />
                      <span>Flip</span>
                    </button>
                    {(['none', 'soft', 'warm', 'glam'] as BeautyFilterPreset[]).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setBeautyFilter(preset)}
                        style={{
                          ...chipStyle,
                          padding: '3px 7px',
                          fontSize: 9.5,
                          fontWeight: 700,
                          background: beautyFilter === preset ? 'rgba(250,204,21,0.28)' : 'rgba(0,0,0,0.35)',
                          borderColor: beautyFilter === preset ? '#fde047' : 'rgba(255,255,255,0.18)',
                          color: beautyFilter === preset ? '#fef08a' : '#e2e8f0',
                          cursor: 'pointer',
                          flexShrink: 0,
                          textTransform: 'capitalize',
                        }}
                      >
                        ✨ {preset}
                      </button>
                    ))}
                  </>
                ) : null}
                {isHostOrAdmin ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (roomPk.active) sendWs({ type: 'video_pk_stop' });
                      else sendWs({ type: 'video_pk_start', durationMins: 3, title: '1v1 Video PK Showdown' });
                    }}
                    style={{
                      ...chipStyle,
                      background: roomPk.active ? 'rgba(239,68,68,0.4)' : 'linear-gradient(135deg, #dc2626, #2563eb)',
                      borderColor: '#fde047',
                      color: '#fff',
                      fontSize: 10,
                      fontWeight: 800,
                      padding: '4px 9px',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    {roomPk.active ? '🛑 End 1v1 PK' : '⚔️ Start 1v1 Video PK'}
                  </button>
                ) : null}
                {amRight ? (
                  <button
                    type="button"
                    onClick={() => {
                      stopLocalVideo();
                      sendWs({ type: 'video_pk_leave' });
                    }}
                    style={{ ...chipStyle, background: 'rgba(239,68,68,0.3)', borderColor: '#f87171', color: '#fecaca', fontSize: 10, fontWeight: 800, padding: '4px 8px', cursor: 'pointer', flexShrink: 0 }}
                  >
                    Leave 1v1 Slot
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => sendWs({ type: 'room_like' })}
                  className={heartPulse ? 'ap-tap' : ''}
                  style={{
                    ...chipStyle,
                    marginLeft: 'auto',
                    background: 'linear-gradient(135deg, rgba(225,29,72,0.55), rgba(244,63,94,0.45))',
                    borderColor: '#fda4af',
                    color: '#fff',
                    fontSize: 10,
                    fontWeight: 900,
                    padding: '4px 9px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <Heart size={12} fill="#fff" />
                  <span>{likesCount.toLocaleString()}</span>
                </button>
              </div>
            </div>
          );
        }

        if (Number(room?.mic_mode || 8) === 2) {
          const duoSeats = [seats.find((s) => s.seat_number === 1), seats.find((s) => s.seat_number === 2)].filter(
            (s): s is SeatMember => Boolean(s)
          );
          const sendDuoInvite = async (ev: React.FormEvent) => {
            ev.preventDefault();
            if (!duoInviteUid.trim()) return;
            setDuoInviteBusy(true);
            try {
              const res = await apiRequest<{ invitedUser?: { name: string } }>(`/api/rooms/${roomId}/invite-duo`, {
                method: 'POST',
                body: { uid: duoInviteUid.trim() },
              });
              onToast(`🎧 Invited ${res.invitedUser?.name || duoInviteUid.trim()} to this 1v1 Room!`);
              setDuoInviteUid('');
            } catch (err: any) {
              onToast(err.message || 'Could not send 1v1 invite');
            } finally {
              setDuoInviteBusy(false);
            }
          };

          return (
            <div style={{ position: 'relative', zIndex: 6, padding: '6px 12px 6px', flexShrink: 0 }}>
              <div
                style={{
                  borderRadius: 22,
                  padding: '14px 12px',
                  background: 'linear-gradient(145deg, rgba(64,14,96,0.72), rgba(20,8,44,0.86))',
                  border: '1.5px solid rgba(244,114,182,0.45)',
                  boxShadow: '0 10px 26px rgba(0,0,0,0.4)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#f9a8d4', letterSpacing: 0.4 }}>
                    🔒 PRIVATE 1v1 AUDIO DUO {room?.has_passcode ? '• PASSCODE LOCKED' : ''}
                  </span>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: '#a7f3d0' }}>
                    {duoSeats.filter((s) => s.user_id).length}/2 Seated
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  {duoSeats.map((seat) => {
                    const occupied = Boolean(seat.user_id);
                    const isSpeaking = Boolean(seat.user_id && speakingUsers[seat.user_id]);
                    const isGiftTarget = Boolean(seat.user_id && giftAnim?.recipientId && seat.user_id === giftAnim.recipientId);
                    const labelRole = seat.seat_number === 1 ? 'HOST DUO #1' : 'GUEST DUO #2';
                    return (
                      <button
                        key={seat.seat_number}
                        type="button"
                        data-seat-user={occupied ? seat.user_id || '' : seat.seat_number === 1 ? room?.host_id || '' : ''}
                        onClick={() => handleSeatTap(seat)}
                        style={{
                          background: occupied
                            ? 'linear-gradient(160deg, rgba(16,185,129,0.22), rgba(15,23,42,0.72))'
                            : 'rgba(0,0,0,0.3)',
                          borderRadius: 18,
                          padding: '14px 8px 10px',
                          border: `2px solid ${
                            isGiftTarget
                              ? '#fde047'
                              : isSpeaking
                              ? '#4eff9f'
                              : occupied
                              ? '#34d399'
                              : 'rgba(244,114,182,0.4)'
                          }`,
                          boxShadow: isSpeaking
                            ? '0 0 22px rgba(78,255,159,0.55)'
                            : 'none',
                          color: '#fff',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          cursor: 'pointer',
                          position: 'relative',
                        }}
                      >
                        <span style={{ fontSize: 9, fontWeight: 800, color: '#fde047', marginBottom: 8 }}>{labelRole}</span>
                        <div style={{ position: 'relative', marginBottom: 8 }}>
                          {occupied ? (
                            <AvatarDisplay
                              avatarUrl={seat.avatar_url}
                              size={58}
                              frameId={seat.equipped_frame}
                              micWaveId={seat.equipped_mic_wave}
                              userLevel={seat.user_level}
                              isSpeaking={isSpeaking}
                              reserveFrameSpace
                            />
                          ) : seat.is_locked ? (
                            <div style={{ width: 58, height: 58, borderRadius: '50%', background: 'rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Lock size={22} color="#fbbf24" />
                            </div>
                          ) : (
                            <div style={{ width: 58, height: 58, borderRadius: '50%', background: 'rgba(244,114,182,0.16)', border: '1.5px dashed rgba(244,114,182,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Mic size={22} color="#f9a8d4" />
                            </div>
                          )}
                          {occupied && seat.user_id && sheruVoiceUsers[seat.user_id] ? (
                        <span
                          style={{
                            position: 'absolute',
                            top: -6,
                            right: -6,
                            background: 'linear-gradient(135deg, #f59e0b, #b91c1c)',
                            color: '#fffbeb',
                            borderRadius: 8,
                            fontSize: 7.5,
                            fontWeight: 900,
                            padding: '1px 4px',
                            border: '1px solid #fde047',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.55)',
                          }}
                        >
                          🔥 VOICE
                        </span>
                      ) : null}
                      {seat.is_muted ? (
                            <span style={{ position: 'absolute', bottom: 0, right: 0, background: '#111', borderRadius: 8, padding: 3, border: '1px solid #f87171' }}>
                              <MicOff size={11} color="#f87171" />
                            </span>
                          ) : null}
                          <SeatReactionOverlay
                            reaction={
                              seatReactions[`seat:${seat.seat_number}`] ||
                              (seat.user_id ? seatReactions[`user:${seat.user_id}`] : undefined)
                            }
                          />
                        </div>
                        <div style={{ fontSize: 12.5, fontWeight: 800, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {occupied ? (
                            <VipName name={seat.name} vipLevel={seat.vip_level} role={seat.role} uid={seat.uid} />
                          ) : (
                            seat.seat_number === 1 ? 'Host Seat #1' : 'Tap to Join 1v1'
                          )}
                        </div>
                        <div style={{ fontSize: 10.5, color: '#f9a8d4', marginTop: 2 }}>♡ {seat.charm_in_room}</div>
                      </button>
                    );
                  })}
                </div>

                {isHostOrAdmin ? (
                  <form onSubmit={sendDuoInvite} style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                    <input
                      className="input-sand"
                      value={duoInviteUid}
                      onChange={(e) => setDuoInviteUid(e.target.value)}
                      placeholder="Invite Friend by UID (e.g. 100001)..."
                      style={{ flex: 1, fontSize: 12, padding: '6px 10px' }}
                    />
                    <button
                      type="submit"
                      disabled={duoInviteBusy || !duoInviteUid.trim()}
                      className="emerald-btn"
                      style={{ padding: '6px 12px', fontSize: 11.5, flexShrink: 0 }}
                    >
                      {duoInviteBusy ? 'Sending...' : 'Invite 🎧'}
                    </button>
                  </form>
                ) : null}
              </div>
            </div>
          );
        }

        const throneSeat = seats.find((s) => s.seat_number === 1);
        const guestSeats = seats.filter((s) => s.seat_number >= 2);
        const throneOccupied = Boolean(throneSeat?.user_id);
        const throneSpeaking = Boolean(throneSeat?.user_id && speakingUsers[throneSeat.user_id]);
        const throneTier = getRoomThroneTier(
          room?.heat_score || 0,
          Math.max(visitors.length, 1),
          room?.peak_visitors || room?.member_count || 1
        );

        return (
          <div style={{ position: 'relative', zIndex: 6, padding: '2px 8px 4px', flexShrink: 0 }}>
            {throneSeat ? (
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
                <button
                  data-seat-user={throneOccupied ? throneSeat.user_id || '' : room?.host_id || ''}
                  onClick={() => handleSeatTap(throneSeat)}
                  className="damask-gold-frame"
                  style={{
                    background: throneTier.level >= 2
                      ? throneTier.throneBg
                      : isDamaskMode
                      ? 'linear-gradient(135deg, rgba(112,16,38,0.92), rgba(52,6,17,0.94))'
                      : throneTier.throneBg,
                    border: `2px solid ${
                      giftAnim?.recipientId && (giftAnim.recipientId === throneSeat.user_id || (!throneOccupied && giftAnim.recipientId === room?.host_id))
                        ? '#fde047'
                        : throneSpeaking
                        ? '#4eff9f'
                        : throneTier.throneBorder
                    }`,
                    borderRadius: 20,
                    padding: '6px 14px',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    cursor: 'pointer',
                    boxShadow:
                      giftAnim?.recipientId && (giftAnim.recipientId === throneSeat.user_id || (!throneOccupied && giftAnim.recipientId === room?.host_id))
                        ? '0 0 26px #fde047, 0 0 44px rgba(245,194,66,0.8)'
                        : throneSpeaking
                        ? '0 0 20px rgba(78,255,159,0.6)'
                        : throneTier.seatGlow,
                  }}
                >
                  {throneTier.throneImage ? (
                    <img
                      src={throneTier.throneImage}
                      alt={throneTier.title}
                      style={{
                        width: 44,
                        height: 44,
                        objectFit: 'contain',
                        flexShrink: 0,
                        filter: `drop-shadow(0 0 8px ${throneTier.throneBorder})`,
                      }}
                    />
                  ) : null}
                  <div style={{ position: 'relative', flexShrink: 0 }}>
                    <AvatarDisplay
                      avatarUrl={throneOccupied ? throneSeat.avatar_url : room?.host_avatar}
                      size={46}
                      frameId={throneSeat.equipped_frame}
                      micWaveId={throneSeat.equipped_mic_wave}
                      userLevel={throneSeat.user_level}
                      isSpeaking={throneSpeaking}
                      reserveFrameSpace
                    />
                    <SeatReactionOverlay
                      reaction={
                        seatReactions['seat:1'] ||
                        (throneOccupied && throneSeat.user_id ? seatReactions[`user:${throneSeat.user_id}`] : undefined)
                      }
                    />
                  </div>
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontSize: 9, fontWeight: 700, color: throneTier.accentColor, letterSpacing: 0.6 }}>
                      {throneTier.level >= 2 ? throneTier.title.toUpperCase() : 'OWNER THRONE'}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>
                      <VipName
                        name={throneOccupied ? throneSeat.name : room?.host_name}
                        vipLevel={throneOccupied ? throneSeat.vip_level : 0}
                        role={throneOccupied ? throneSeat.role : undefined}
                        uid={throneOccupied ? throneSeat.uid : undefined}
                        fallback="Host Throne"
                      />
                    </div>
                    <div style={{ fontSize: 10, color: '#6ee7b7', fontWeight: 600 }}>
                      {throneOccupied
                        ? sheruVoiceUsers[throneSeat.user_id!]
                          ? `🔥 Boss Voice • ${throneSeat.charm_in_room}`
                          : `Mic Active • ${throneSeat.charm_in_room}`
                        : 'Tap (Host Only)'}
                    </div>
                  </div>
                </button>
              </div>
            ) : null}

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                rowGap: guestSeats.length > 8 ? 10 : 18,
                columnGap: 8,
                paddingTop: 6,
              }}
            >
              {guestSeats.map((seat) => {
                const occupied = Boolean(seat.user_id);
                const isSpeaking = Boolean(seat.user_id && speakingUsers[seat.user_id]);
                const isGiftTarget = Boolean(seat.user_id && giftAnim?.recipientId && seat.user_id === giftAnim.recipientId);
                const seatIsRoomAdmin = Boolean(seat.user_id && roomAdmins.some((a) => a.user_id === seat.user_id));
                const isCelebSeat = Boolean(room?.celebrity_seat_enabled) && seat.seat_number === 8 && roomLevel >= 3;
                return (
                  <button
                    key={seat.seat_number}
                    data-seat-user={seat.user_id || ''}
                    onClick={() => handleSeatTap(seat)}
                    style={{
                      width: '22%',
                      minWidth: 68,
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
                      className={!occupied && !seat.is_locked && highlightOpenSeats ? 'seat-invite-pulse' : undefined}
                      style={{
                        width: 54,
                        height: 54,
                        borderRadius: '50%',
                        border: `2px solid ${
                          isGiftTarget
                            ? '#fde047'
                            : isSpeaking
                            ? '#4eff9f'
                            : isCelebSeat
                            ? '#e879f9'
                            : seatIsRoomAdmin
                            ? '#38bdf8'
                            : occupied
                            ? '#2ec96b'
                            : 'rgba(229,184,66,0.38)'
                        }`,
                        boxShadow: isGiftTarget
                          ? '0 0 24px #fde047, 0 0 40px rgba(245,194,66,0.85)'
                          : isSpeaking
                          ? '0 0 14px rgba(78, 255, 159, 0.85)'
                          : isCelebSeat
                          ? '0 0 18px rgba(217,70,239,0.85), inset 0 0 8px rgba(253,224,71,0.45)'
                          : isDamaskMode
                          ? 'inset 0 0 0 2px rgba(255,224,140,0.2), 0 4px 10px rgba(0,0,0,0.45)'
                          : 'none',
                        background: isCelebSeat
                          ? 'radial-gradient(circle, #7e22ce, #3b0764)'
                          : occupied
                          ? isDamaskMode
                            ? 'radial-gradient(circle, #7a1026, #420612)'
                            : 'rgba(25,156,77,0.32)'
                          : isDamaskMode
                          ? [
                              'radial-gradient(circle, #7a1026, #420612)',
                              'radial-gradient(circle, #0e5a3b, #06301d)',
                              'radial-gradient(circle, #174475, #0a203b)',
                            ][(seat.seat_number - 2) % 3]
                          : 'rgba(0,0,0,0.3)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'visible',
                        position: 'relative',
                      }}
                    >
                      {occupied ? (
                        <AvatarDisplay
                          avatarUrl={seat.avatar_url}
                          size={44}
                          frameId={seat.equipped_frame}
                          micWaveId={seat.equipped_mic_wave}
                          userLevel={seat.user_level}
                          isSpeaking={isSpeaking}
                          reserveFrameSpace={false}
                        />
                      ) : seat.is_locked ? (
                        <Lock size={18} color="#fbbf24" />
                      ) : isCelebSeat ? (
                        <AuraIcon name="crown" size={22} />
                      ) : (
                        <Mic size={17} color="rgba(255,255,255,0.55)" />
                      )}
                      {isCelebSeat ? (
                        <span
                          style={{
                            position: 'absolute',
                            top: -5,
                            left: -6,
                            background: 'linear-gradient(135deg, #a855f7, #f59e0b)',
                            color: '#fff',
                            borderRadius: 8,
                            fontSize: 7.5,
                            fontWeight: 700,
                            padding: '1px 4px',
                            border: '1px solid #fde047',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.5)',
                          }}
                        >
                          CELEB
                        </span>
                      ) : null}
                      {occupied && seat.user_id && sheruVoiceUsers[seat.user_id] ? (
                        <span
                          style={{
                            position: 'absolute',
                            top: -6,
                            right: -6,
                            background: 'linear-gradient(135deg, #f59e0b, #b91c1c)',
                            color: '#fffbeb',
                            borderRadius: 8,
                            fontSize: 7.5,
                            fontWeight: 900,
                            padding: '1px 4px',
                            border: '1px solid #fde047',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.55)',
                          }}
                        >
                          🔥 VOICE
                        </span>
                      ) : null}
                      {seat.is_muted ? (
                        <span
                          style={{
                            position: 'absolute',
                            bottom: 0,
                            right: 0,
                            background: '#111',
                            border: '1px solid rgba(248,113,113,0.6)',
                            borderRadius: 8,
                            padding: 2,
                            display: 'inline-flex',
                          }}
                        >
                          <MicOff size={10} color="#f87171" />
                        </span>
                      ) : null}
                      {seatIsRoomAdmin ? (
                        <span
                          style={{
                            position: 'absolute',
                            top: -4,
                            right: -4,
                            background: '#0284c7',
                            color: '#fff',
                            borderRadius: 8,
                            fontSize: 8,
                            fontWeight: 900,
                            padding: '1px 4px',
                            border: '1px solid #fff',
                          }}
                        >
                          ADM
                        </span>
                      ) : null}
                      <SeatReactionOverlay
                        reaction={
                          seatReactions[`seat:${seat.seat_number}`] ||
                          (seat.user_id ? seatReactions[`user:${seat.user_id}`] : undefined)
                        }
                      />
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        marginTop: occupied && seat.equipped_frame ? 16 : 6,
                        maxWidth: 72,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        color: isCelebSeat ? '#f5d0fe' : undefined,
                      }}
                    >
                      {occupied ? (
                        <VipName name={seat.name} vipLevel={seat.vip_level} role={seat.role} uid={seat.uid} />
                      ) : isCelebSeat ? (
                        'Celeb #8'
                      ) : (
                        `No.${seat.seat_number}`
                      )}
                    </div>
                    {occupied && seat.equipped_badge ? <BadgeChip badgeId={seat.equipped_badge} compact /> : null}
                    <div style={{ fontSize: 10, color: '#f3b7d8' }}>♡ {seat.charm_in_room}</div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {giftBannerInfo ? (
        <div style={{ position: 'relative', margin: '2px 12px 6px', paddingTop: 14, flexShrink: 0, zIndex: 4 }}>
          <img
            src="/assets/art/ribbon_winged_crest.png"
            alt=""
            style={{
              position: 'absolute',
              top: 0,
              left: '50%',
              transform: 'translateX(-50%)',
              width: 112,
              height: 30,
              objectFit: 'contain',
              pointerEvents: 'none',
              zIndex: 2,
            }}
          />
          <div
            className="card-flip-in"
            style={{
              borderRadius: 999,
              padding: '5px 8px',
              background: 'linear-gradient(135deg, #2d123d 0%, #6d1f57 48%, #9a4412 100%)',
              border: '1.5px solid #fde047',
              boxShadow: '0 4px 16px rgba(245, 184, 46, 0.34)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, flex: 1 }}>
              <AvatarDisplay
                avatarUrl={giftBannerInfo.senderAvatar}
                fallback={giftBannerInfo.senderName.slice(0, 1).toUpperCase()}
                size={24}
              />
              <span
                style={{
                  fontWeight: 900,
                  color: '#fef08a',
                  fontSize: 11,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {giftBannerInfo.senderName}
              </span>
              <span style={{ fontSize: 10, fontWeight: 800, color: '#fbcfe8', flexShrink: 0 }}>→</span>
              <AvatarDisplay
                avatarUrl={giftBannerInfo.recipientAvatar}
                fallback={giftBannerInfo.recipientName.slice(0, 1).toUpperCase()}
                size={22}
              />
              <span
                style={{
                  fontWeight: 900,
                  color: '#ffffff',
                  fontSize: 11,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {giftBannerInfo.recipientName}
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                background: 'rgba(15, 23, 42, 0.72)',
                borderRadius: 999,
                padding: '2px 8px 2px 4px',
                border: '1px solid rgba(253, 224, 71, 0.45)',
                flexShrink: 0,
              }}
            >
              <LuxuryGiftArt giftId={giftBannerInfo.giftId} size={22} />
              <span style={{ fontSize: 11, fontWeight: 900, color: '#fde047' }}>×{giftBannerInfo.quantity}</span>
            </div>
          </div>
        </div>
      ) : giftBanner || floatingReaction ? (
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
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '0 10px', minHeight: 0, overflow: 'hidden', position: 'relative', zIndex: 6 }}>
        {/* Single Compact Utility Bar (Chat filter + Daily + Settings Drawer Toggle) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexShrink: 0, overflowX: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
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
                  fontSize: 12.5,
                  padding: '2px 0',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {f === 'all' ? 'All' : 'Chat'}
              </button>
            ))}
          </div>

          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
            <button onClick={() => setCheckinVisible(true)} style={{ ...chipStyle, padding: '2px 7px', fontSize: 10, display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
              <AuraIcon name="gift" size={12} /> Daily
            </button>
            {isHostOrAdmin ? (
              <button
                type="button"
                onClick={() => setRoomToolsOpen((v) => !v)}
                style={{
                  ...chipStyle,
                  padding: '2px 8px',
                  fontSize: 10,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  cursor: 'pointer',
                  borderColor: roomToolsOpen ? '#fde047' : undefined,
                  background: roomToolsOpen ? 'rgba(245,194,66,0.28)' : 'rgba(0,0,0,0.34)',
                }}
              >
                <Settings size={11} />
                <span>Settings</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Collapsible Host Settings Row (Hidden by default so Room stays clean!) */}
        {isHostOrAdmin && roomToolsOpen ? (
          <div style={{ display: 'flex', gap: 5, marginBottom: 5, flexShrink: 0, overflowX: 'auto', paddingBottom: 2 }}>
            <button
              onClick={() => {
                handleSeatControl(2, 'mute_all');
                setRoomToolsOpen(false);
              }}
              className="room-damask-pill"
              style={{
                background: 'rgba(239,68,68,0.25)',
                border: '1px solid rgba(239,68,68,0.6)',
                borderRadius: 12,
                padding: '4px 8px',
                color: '#fecaca',
                fontSize: 10,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <MicOff size={11} /> Mute All
            </button>
            <button
              onClick={() => {
                setSettingsModalVisible(true);
                setRoomToolsOpen(false);
              }}
              className="room-damask-pill-emerald"
              style={{
                background: 'rgba(16,185,129,0.28)',
                border: '1px solid #34d399',
                borderRadius: 12,
                padding: '4px 8px',
                color: '#ecfdf5',
                fontSize: 10,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              ⚙ Room Settings
            </button>
            <button
              onClick={() => {
                setAnnouncementInput(room?.announcement || '');
                setAnnouncementModalVisible(true);
                setRoomToolsOpen(false);
              }}
              className="room-damask-pill"
              style={{
                background: 'rgba(255,255,255,0.12)',
                border: '1px solid rgba(245,194,66,0.45)',
                borderRadius: 12,
                padding: '4px 8px',
                color: 'var(--gold-light)',
                fontSize: 10,
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              📢 Notice
            </button>
            <button
              onClick={() => {
                if (roomLevel < 2) {
                  setRoomLevelModalVisible(true);
                  onToast('🔒 Room Themes unlock at Room Level 2 (500+ Score)!');
                  return;
                }
                setThemeModalVisible(true);
                setRoomToolsOpen(false);
              }}
              className="room-damask-pill"
              style={{
                background: roomLevel < 2 ? 'rgba(255,255,255,0.08)' : 'rgba(245,194,66,0.2)',
                border: `1px solid ${roomLevel < 2 ? 'rgba(255,255,255,0.25)' : 'var(--gold-primary)'}`,
                borderRadius: 12,
                padding: '4px 8px',
                color: roomLevel < 2 ? '#cbd5e1' : 'var(--gold-light)',
                fontSize: 10,
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {roomLevel < 2 ? '🔒 Theme (Lv.2)' : '🎨 Theme'}
            </button>
            <button
              onClick={() => {
                if (roomLevel < 3) {
                  setRoomLevelModalVisible(true);
                  onToast('🔒 Celebrity Seat (#8) unlocks at Room Level 3 (2,500+ Score)!');
                  return;
                }
                handleSeatControl(8, 'toggle_celebrity');
                setRoomToolsOpen(false);
              }}
              className="room-damask-pill"
              style={{
                background: room?.celebrity_seat_enabled ? 'linear-gradient(135deg, #7e22ce, #db2777)' : 'rgba(168,85,247,0.22)',
                border: `1px solid ${roomLevel < 3 ? 'rgba(255,255,255,0.25)' : '#e879f9'}`,
                borderRadius: 12,
                padding: '4px 8px',
                color: '#f5d0fe',
                fontSize: 10,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {roomLevel < 3 ? '🔒 Celeb #8 (Lv.3)' : room?.celebrity_seat_enabled ? '⭐ Celeb #8 ON' : '⭐ Celeb #8 OFF'}
            </button>
            <button
              onClick={() => {
                if (roomPk.active) sendWs({ type: 'team_pk_stop' });
                else sendWs(
                  room?.room_mode === 'video_pk'
                    ? { type: 'video_pk_start', durationMins: 5, title: '1v1 Video PK Battle' }
                    : { type: 'team_pk_start', durationMins: 5, title: 'Aura Red vs Blue PK' }
                );
                setRoomToolsOpen(false);
              }}
              className="room-damask-pill"
              style={{
                background: roomPk.active ? 'rgba(239,68,68,0.35)' : 'linear-gradient(135deg, #dc2626, #2563eb)',
                border: '1px solid #fde047',
                borderRadius: 12,
                padding: '4px 8px',
                color: '#fff',
                fontSize: 10,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {roomPk.active ? '🛑 End PK Battle' : '🥊 Start PK (5m)'}
            </button>
          </div>
        ) : null}

        {/* Sleek Single-Line Room Notice Ticker */}
        <div
          className="damask-parchment"
          style={{
            background: 'rgba(0,0,0,0.28)',
            borderRadius: 10,
            padding: '4px 9px',
            marginBottom: 4,
            border: '1px solid rgba(166,222,193,0.18)',
            fontSize: 10.5,
            color: '#bde7d2',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            flexShrink: 0,
          }}
        >
          📢 {room?.announcement || 'Welcome! Tap 🎤 at bottom to talk or play games.'}
        </div>

        {/* Shared Synced Room Music Now-Playing Strip (Visible & Audible to Everyone!) */}
        {roomMusic?.active ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              background: 'linear-gradient(90deg, rgba(6,78,59,0.92), rgba(15,23,42,0.9))',
              border: '1px solid #34d399',
              borderRadius: 10,
              padding: '4px 8px',
              marginBottom: 5,
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              onClick={() => setMusicModalVisible(true)}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                minWidth: 0,
                flex: 1,
                textAlign: 'left',
                color: '#ecfdf5',
                cursor: 'pointer',
              }}
            >
              <Music size={12} color="#34d399" />
              <span style={{ fontSize: 10.5, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {roomMusic.title || 'Room Music'}
              </span>
              <span style={{ fontSize: 9.5, color: '#a7f3d0', flexShrink: 0 }}>
                • {roomMusic.djName || 'DJ'}
              </span>
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
              {musicAudioBlocked ? (
                <button
                  type="button"
                  onClick={() => {
                    const el = phoneAudioRef.current;
                    if (!el) return;
                    el.volume = musicMutedLocal ? 0 : songVolume;
                    el.play()
                      .then(() => {
                        setSongPlaying(true);
                        setMusicAudioBlocked(false);
                      })
                      .catch(() => {});
                  }}
                  style={{
                    background: 'linear-gradient(90deg, #f59e0b, #10b981)',
                    border: 'none',
                    borderRadius: 999,
                    padding: '2px 8px',
                    color: '#fff',
                    fontSize: 9.5,
                    fontWeight: 900,
                    cursor: 'pointer',
                  }}
                >
                  🔊 Tap to Listen
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMusicMutedLocal((m) => !m)}
                  style={{
                    background: musicMutedLocal ? 'rgba(239,68,68,0.28)' : 'rgba(16,185,129,0.28)',
                    border: `1px solid ${musicMutedLocal ? '#fca5a5' : '#34d399'}`,
                    borderRadius: 999,
                    padding: '2px 7px',
                    color: '#fff',
                    fontSize: 9.5,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {musicMutedLocal ? '🔇 Muted' : '🔊 Live'}
                </button>
              )}
              {(isHostOrAdmin || roomMusic.djId === user.id) ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      sendWs({
                        type: 'room_music_update',
                        action: roomMusic.isPlaying === false ? 'play' : 'pause',
                        positionSec: Math.floor(phoneAudioRef.current?.currentTime || roomMusic.currentPositionSec || 0),
                      })
                    }
                    style={{ background: 'rgba(255,255,255,0.14)', border: 'none', borderRadius: 6, padding: '2px 6px', color: '#fef08a', fontSize: 10, cursor: 'pointer' }}
                    title={roomMusic.isPlaying === false ? 'Resume for Room' : 'Pause for Room'}
                  >
                    {roomMusic.isPlaying === false ? <Play size={11} /> : <Pause size={11} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'room_music_update', action: 'stop', active: false })}
                    style={{ background: 'rgba(239,68,68,0.35)', border: 'none', borderRadius: 6, padding: '2px 6px', color: '#fecaca', fontSize: 9.5, fontWeight: 900, cursor: 'pointer' }}
                    title="Stop Room Music"
                  >
                    ⏹
                  </button>
                </>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Live Room Multiplayer Game Invite Banner */}
        {roomMpTable ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              background: 'linear-gradient(135deg, rgba(6,78,59,0.92), rgba(30,27,75,0.94))',
              border: '1.5px solid #fde047',
              borderRadius: 12,
              padding: '7px 10px',
              marginBottom: 6,
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 800, color: '#fef08a', minWidth: 0 }}>
              🎮 {String(roomMpTable.gameType).toUpperCase()} ({roomMpTable.players?.length || 1}/{roomMpTable.maxPlayers || 2}) •{' '}
              <span style={{ color: '#6ee7b7' }}>
                {roomMpTable.mode === 'coins' ? `🪙 ${roomMpTable.stakeCoins}` : 'FREE'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => joinAndOpenRoomTable(roomMpTable.id)}
              className="gold-btn"
              style={{ padding: '4px 10px', fontSize: 11, flexShrink: 0 }}
            >
              {(roomMpTable.players || []).some((p: any) => p.id === user.id) ? 'Open Game ›' : 'Join & Play ›'}
            </button>
          </div>
        ) : null}

        {sheruEntrance ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              background: 'linear-gradient(90deg, rgba(180,83,9,0.78), rgba(88,28,135,0.72))',
              border: '1px solid rgba(253,224,71,0.65)',
              borderRadius: 999,
              padding: '3px 10px',
              marginBottom: 4,
              flexShrink: 0,
            }}
          >
            <span style={{ fontSize: 10.5, fontWeight: 900, color: '#fef08a' }}>
              {sheruEntrance.enterEffectId === 'enter_sheru_bhai'
                ? `🦁 ${sheruEntrance.userName || 'Sheru Bhai'} entered • Room audio muted`
                : `🎬 ${sheruEntrance.userName || 'VIP'} • ${resolveVideoEntrance(sheruEntrance.enterEffectId).title} • Audio muted`}
            </span>
            {sheruVideoAudioMuted ? (
              <button
                type="button"
                onClick={() => {
                  const v = sheruVideoRef.current;
                  if (v) {
                    v.muted = false;
                    v.play().catch(() => {});
                  }
                  setSheruVideoAudioMuted(false);
                }}
                style={{
                  background: '#f59e0b',
                  border: 'none',
                  borderRadius: 999,
                  padding: '2px 8px',
                  color: '#1f1204',
                  fontSize: 9.5,
                  fontWeight: 900,
                  cursor: 'pointer',
                }}
              >
                🔊 Unmute Audio
              </button>
            ) : null}
          </div>
        ) : null}

        <div
          className="scroll-area"
          style={{
            paddingRight: promoVisible ? 110 : 2,
            paddingBottom: 6,
            opacity: sheruEntrance ? 0.25 : 1,
            transition: 'opacity 0.35s ease',
          }}
        >
          {displayedMessages.map((m) => {
            let meta: any = {};
            try {
              meta = m.meta_json ? JSON.parse(m.meta_json) : {};
            } catch {
              meta = {};
            }
            const bubbleBg =
              meta.chatBubble === 'bubble_hayi_cyan'
                ? 'linear-gradient(135deg, #082f49e8, #0284c7d8)'
                : meta.chatBubble === 'bubble_royal_gold'
                ? 'linear-gradient(135deg, #78350fe8, #b45309d8)'
                : meta.chatBubble === 'bubble_love_heart'
                ? 'linear-gradient(135deg, #831843e8, #db2777d8)'
                : meta.chatBubble === 'bubble_emerald_vip'
                ? 'linear-gradient(135deg, #064e3be8, #059669d8)'
                : m.type === 'gift'
                ? 'rgba(245,194,66,0.25)'
                : m.type === 'system'
                ? isDamaskMode ? 'rgba(92,14,32,0.82)' : 'rgba(255,255,255,0.09)'
                : m.type === 'game'
                ? 'rgba(147,51,234,0.28)'
                : isDamaskMode ? 'rgba(66,8,21,0.78)' : 'rgba(0,0,0,0.34)';

            const bubbleRadius =
              meta.chatBubble === 'bubble_hayi_cyan'
                ? '4px 14px 4px 14px'
                : meta.chatBubble === 'bubble_royal_gold'
                ? 6
                : 12;

            return (
              <div
                key={m.id}
                style={{
                  background: meta.chatCard && String(meta.chatCard).startsWith('aura_card_')
                    ? `linear-gradient(95deg, rgba(11,16,32,0.88), rgba(18,12,38,0.84)), url('/assets/aura/tassels/${String(meta.chatCard).replace('aura_card_', '') === 'black_gold' ? 'black_gold_tassels.webp' : String(meta.chatCard).replace('aura_card_', '') === 'lucky_tassels' ? 'lucky_gift_tassels.webp' : String(meta.chatCard).replace('aura_card_', '') === 'purple_tassels' ? 'purple_tassels.png' : `${String(meta.chatCard).replace('aura_card_', '')}.webp`}') center/cover`
                    : bubbleBg,
                  border:
                    meta.chatCard && String(meta.chatCard).startsWith('aura_card_')
                      ? '1.5px solid #fde047'
                      : meta.chatBubble === 'bubble_hayi_cyan'
                      ? '1.5px solid #67e8f9'
                      : meta.chatBubble === 'bubble_royal_gold'
                      ? '2px double #fde047'
                      : meta.chatBubble === 'bubble_love_heart'
                      ? '1.5px solid #fbcfe8'
                      : meta.chatBubble === 'bubble_emerald_vip'
                      ? '1.5px solid #6ee7b7'
                      : m.type === 'gift' || isDamaskMode
                      ? '1px solid rgba(223,176,76,0.58)'
                      : 'none',
                  borderRadius: bubbleRadius,
                  padding: '6px 10px',
                  marginBottom: 6,
                  fontSize: 12,
                  lineHeight: 1.4,
                  maxWidth: '94%',
                  boxShadow: meta.chatBubble ? '0 3px 12px rgba(0,0,0,0.45)' : undefined,
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 6,
                }}
              >
                <div
                  onClick={() => {
                    if (isHostOrAdmin && m.type === 'chat') {
                      setSelectedChatMessage(m);
                    }
                  }}
                  style={{ flex: 1, minWidth: 0, cursor: isHostOrAdmin && m.type === 'chat' ? 'pointer' : 'default' }}
                >
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      if (m.user_id) onOpenProfile?.(m.user_id);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      marginRight: 4,
                      color: 'var(--gold-light)',
                      fontWeight: 800,
                      fontSize: 12,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      flexWrap: 'wrap',
                      cursor: m.user_id ? 'pointer' : 'default',
                    }}
                  >
                    {meta.chatBubble && ['bubble_hayi_cyan', 'bubble_royal_gold', 'bubble_love_heart', 'bubble_emerald_vip'].includes(String(meta.chatBubble)) ? (
                      <img
                        src={`/assets/store/${meta.chatBubble}.png`}
                        alt=""
                        style={{ width: 17, height: 17, objectFit: 'contain', flexShrink: 0 }}
                      />
                    ) : null}
                    {meta.userLevel || m.sender_role === 'super_admin' ? `[${formatUserLevelBadge(Number(meta.userLevel || 1), m.sender_role)}]` : ''}
                    {m.sender_badge ? <BadgeChip badgeId={m.sender_badge} compact /> : null}
                    <span><VipName name={m.sender_name} vipLevel={m.sender_vip} role={m.sender_role} />:</span>
                  </button>
                  {(() => {
                    const chatStk = meta.stickerId ? resolveStickerSpec(String(meta.stickerId)) : undefined;
                    if (chatStk) {
                      return (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                          <img
                            src={chatStk.url}
                            alt={chatStk.label}
                            style={{ width: 58, height: 58, objectFit: 'contain', display: 'block' }}
                          />
                          <span style={{ fontSize: 11, color: '#fef08a', fontWeight: 700 }}>{chatStk.label}</span>
                        </div>
                      );
                    }
                    return m.content;
                  })()}
                  {meta.tableId ? (
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        joinAndOpenRoomTable(String(meta.tableId));
                      }}
                      style={{
                        marginLeft: 8,
                        padding: '2px 9px',
                        borderRadius: 999,
                        border: '1px solid #fde047',
                        background: 'rgba(250,204,21,0.22)',
                        color: '#fde047',
                        fontSize: 10,
                        fontWeight: 900,
                        cursor: 'pointer',
                      }}
                    >
                      Tap to Join ›
                    </button>
                  ) : null}
                </div>
                {isHostOrAdmin && m.type !== 'system' ? (
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      handleDeleteChatMessage(m.id);
                    }}
                    title="Delete Message (Admin)"
                    style={{
                      background: 'rgba(239,68,68,0.18)',
                      border: 'none',
                      borderRadius: 6,
                      padding: '3px 4px',
                      color: '#fca5a5',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    <Trash2 size={11} />
                  </button>
                ) : null}
              </div>
            );
          })}
          <div ref={chatEndRef} />
        </div>

        {/* Compact Bottom-Right Corner Horizontally Scrollable Game Widget */}
        {promoVisible ? (
          <div
            style={{
              position: 'absolute',
              right: 6,
              bottom: 8,
              zIndex: 10,
              width: 102,
              borderRadius: 14,
              background: 'linear-gradient(145deg, rgba(15,23,42,0.92), rgba(46,16,74,0.92))',
              border: '1.5px solid rgba(245, 194, 66, 0.72)',
              boxShadow: '0 8px 20px rgba(0,0,0,0.45)',
              padding: '5px 5px 6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 }}>
              <span style={{ fontSize: 8.5, fontWeight: 900, color: '#fde047', letterSpacing: 0.3 }}>
                🎮 GAMES
              </span>
              <button
                type="button"
                onClick={() => setPromoVisible(false)}
                style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.65)', fontSize: 10.5, lineHeight: 1, padding: '0 2px', cursor: 'pointer' }}
                title="Minimize game bar"
              >
                ✕
              </button>
            </div>
            <div
              ref={promoScrollRef}
              onScroll={(e) => {
                promoPausedUntilRef.current = Date.now() + 8000;
                const idx = Math.min(ROOM_PROMO_GAMES.length - 1, Math.max(0, Math.round(e.currentTarget.scrollLeft / 96)));
                if (idx !== promoGameIdx) setPromoGameIdx(idx);
              }}
              style={{
                display: 'flex',
                gap: 6,
                overflowX: 'auto',
                scrollSnapType: 'x mandatory',
                paddingBottom: 2,
              }}
            >
              {ROOM_PROMO_GAMES.map((g, i) => {
                const active = i === promoGameIdx;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      if (g.action === 'drawer') {
                        setDrawerInitialTab('arena');
                        setDrawerTableId('');
                        setGamesVisible(true);
                      } else {
                        onOpenGameCenter(g.id);
                      }
                    }}
                    style={{
                      flexShrink: 0,
                      scrollSnapAlign: 'center',
                      width: 90,
                      borderRadius: 10,
                      padding: '4px 5px',
                      background: active ? 'rgba(245,194,66,0.22)' : 'rgba(255,255,255,0.06)',
                      border: `1px solid ${active ? '#fde047' : 'rgba(255,255,255,0.16)'}`,
                      color: '#fff',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 2,
                      cursor: 'pointer',
                      textAlign: 'center',
                    }}
                  >
                    <img src={g.thumb} alt={g.title} style={{ width: 32, height: 32, objectFit: 'contain', flexShrink: 0 }} />
                    <div style={{ width: '100%', minWidth: 0 }}>
                      <div style={{ fontSize: 9.5, fontWeight: 900, color: '#fef08a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {g.title}
                      </div>
                      <div style={{ fontSize: 7.8, fontWeight: 700, color: '#6ee7b7', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {g.hook}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 3 }}>
              <button
                type="button"
                onClick={() => {
                  promoPausedUntilRef.current = Date.now() + 8000;
                  promoScrollRef.current?.scrollBy({ left: -96, behavior: 'smooth' });
                }}
                style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: 6, color: '#fff', width: 18, height: 16, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                aria-label="Previous game"
              >
                <ChevronLeft size={10} />
              </button>
              <span style={{ fontSize: 8.5, fontWeight: 800, color: 'rgba(255,255,255,0.75)' }}>
                {promoGameIdx + 1}/{ROOM_PROMO_GAMES.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  promoPausedUntilRef.current = Date.now() + 8000;
                  promoScrollRef.current?.scrollBy({ left: 96, behavior: 'smooth' });
                }}
                style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: 6, color: '#fff', width: 18, height: 16, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                aria-label="Next game"
              >
                <ChevronRight size={10} />
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setPromoVisible(true)}
            style={{
              position: 'absolute',
              right: 8,
              bottom: 8,
              zIndex: 10,
              padding: '4px 10px',
              borderRadius: 999,
              background: 'linear-gradient(135deg, rgba(16,185,129,0.9), rgba(15,23,42,0.94))',
              border: '1px solid #fde047',
              color: '#fef08a',
              fontSize: 9.5,
              fontWeight: 900,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
            }}
          >
            🎮 Games
          </button>
        )}
      </div>

      {/* Free Live Seat Animations + Normal Emoji Tray above Chat Input */}
      {emojiPickerOpen ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            padding: '7px 10px',
            maxHeight: 204,
            overflowY: 'auto',
            flexShrink: 0,
            background: isDamaskMode ? 'rgba(56,6,17,0.97)' : 'rgba(11,15,28,0.97)',
            borderTop: '1px solid rgba(223,176,76,0.45)',
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 5 }}>
            {SEAT_REACTIONS.map((sr) => (
              <button
                key={sr.id}
                type="button"
                onClick={() => {
                  sendWs({
                    type: 'reaction',
                    stickerId: sr.id,
                    reactionId: sr.id,
                    emoji: sr.emoji,
                    postChat: true,
                  });
                  setEmojiPickerOpen(false);
                }}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 2,
                  background: 'rgba(255,255,255,0.08)',
                  border: `1px solid ${sr.ring}88`,
                  borderRadius: 10,
                  padding: '4px 3px',
                  color: '#fff',
                  fontSize: 9,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                <img src={sr.image} alt={sr.label} style={{ width: 32, height: 32, objectFit: 'contain' }} />
                <span style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sr.label}</span>
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {['😂', '❤️', '🔥', '😭', '👏', '🥳', '😍', '😎', '🙏', '🥰', '🤯', '🫡', '💃', '🕺', '✨', '👍', '💯', '😅', '🤦', '🤗'].map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => {
                  setChatText((t) => `${t}${em}`);
                  sendWs({ type: 'reaction', emoji: em });
                }}
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 10,
                  padding: '5px 8px',
                  fontSize: 17,
                  cursor: 'pointer',
                }}
              >
                {em}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Bottom Chat, Mic, Games & Gift Bar */}
      <form
        onSubmit={handleSendChat}
        style={{
          position: 'relative',
          zIndex: 7,
          display: 'flex',
          alignItems: 'center',
          gap: 5,
          padding: '6px 8px 10px',
          flexShrink: 0,
          background: isDamaskMode ? 'rgba(38,4,11,0.88)' : 'rgba(0,0,0,0.46)',
          borderTop: isDamaskMode ? '1px solid rgba(223,176,76,0.3)' : '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <button
          type="button"
          onClick={() => setEmojiPickerOpen((v) => !v)}
          style={{
            width: 31,
            height: 31,
            borderRadius: '50%',
            border: emojiPickerOpen ? '1px solid #f5c242' : 'none',
            background: 'rgba(255,255,255,0.12)',
            color: '#fde047',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
          title="Free Emojis"
        >
          <Smile size={16} />
        </button>
        <input
          value={chatText}
          onChange={(e) => setChatText(e.target.value)}
          disabled={!isHostOrAdmin && (room?.public_chat_enabled === 0 || isChatBanned)}
          placeholder={
            !isHostOrAdmin && isChatBanned
              ? 'Chat muted by Admin'
              : !isHostOrAdmin && room?.public_chat_enabled === 0
              ? 'Public chat paused...'
              : 'Say hi...'
          }
          style={{
            flex: 1,
            minWidth: 0,
            background: isDamaskMode ? 'rgba(72,10,24,0.9)' : 'rgba(255,255,255,0.12)',
            border: isDamaskMode ? '1.25px solid #d4a644' : 'none',
            borderRadius: 20,
            padding: '7px 11px',
            color: '#fff',
            fontSize: 12.5,
            outline: 'none',
          }}
        />
        <button
          type="submit"
          style={{
            width: 30,
            height: 30,
            borderRadius: '50%',
            border: 'none',
            background: 'rgba(245,194,66,0.26)',
            color: 'var(--gold-light)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
          title="Send Message"
        >
          <Send size={13} />
        </button>
        <button
          type="button"
          onClick={handleQuickMicToggle}
          style={{
            ...actionCircleStyle,
            width: 34,
            height: 34,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background:
              micStatus === 'live'
                ? 'linear-gradient(135deg, #10b981, #059669)'
                : micStatus === 'denied' || micStatus === 'insecure'
                ? 'rgba(220, 38, 38, 0.45)'
                : micStatus === 'muted'
                ? 'rgba(245, 158, 11, 0.34)'
                : 'rgba(255,255,255,0.14)',
            border: micStatus === 'live' ? '1.5px solid #86efac' : '1px solid rgba(253,224,71,0.45)',
            color: '#fff',
            boxShadow: micStatus === 'live' ? `0 0 ${Math.min(18, 6 + Math.round(micLevel / 8))}px rgba(16,185,129,0.8)` : undefined,
          }}
          title={micStatus === 'live' ? `Mic Live (${micLevel}%) • Tap to Mute` : 'Tap to Speak / Toggle Mic'}
        >
          {micStatus === 'live' ? <Mic size={16} /> : <MicOff size={16} />}
        </button>
        {isSheruVoiceHolder && mySeat ? (
          <button
            type="button"
            onClick={toggleSheruVoice}
            style={{
              ...actionCircleStyle,
              width: 'auto',
              height: 32,
              padding: '0 9px',
              borderRadius: 999,
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 3,
              fontSize: 10,
              fontWeight: 900,
              background: sheruVoiceOn
                ? 'linear-gradient(135deg, #f59e0b, #b45309)'
                : 'rgba(255,255,255,0.12)',
              border: sheruVoiceOn ? '1.5px solid #fde047' : '1px solid rgba(255,255,255,0.22)',
              color: sheruVoiceOn ? '#fffbeb' : '#cbd5e1',
              boxShadow: sheruVoiceOn ? '0 0 12px rgba(245,158,11,0.55)' : undefined,
            }}
            title="Sheru Bhai Heavy Deep Voice FX"
          >
            <span>{sheruVoiceOn ? '🔥 Boss' : '🎙️ Norm'}</span>
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            setDrawerInitialTab('arena');
            setDrawerTableId('');
            setGamesVisible(true);
          }}
          style={{ ...actionCircleStyle, width: 34, height: 34, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          title="Multiplayer Arena & Party Games"
        >
          <AuraIcon name="gamepad" size={19} />
        </button>
        <button
          type="button"
          onClick={() => setGiftModalVisible(true)}
          style={{
            width: 37,
            height: 37,
            borderRadius: '50%',
            border: isDamaskMode ? '2px solid #fff3c4' : '1.5px solid var(--gold-light)',
            background: isDamaskMode
              ? 'radial-gradient(circle at 35% 30%, #ffe994 0%, #dfb04c 60%, #9a6507 100%)'
              : 'linear-gradient(135deg, #27b85c 0%, #12853e 100%)',
            boxShadow: isDamaskMode ? '0 0 16px rgba(245,194,66,0.65)' : undefined,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
          title="Send Gift"
        >
          <AuraIcon name="gift" size={21} />
        </button>
      </form>

      <GiftModal
        visible={giftModalVisible}
        onClose={() => {
          setGiftModalVisible(false);
          setGiftTargetUser(null);
          setPkTargetSide(undefined);
        }}
        gifts={gifts}
        seats={seats}
        currentUserId={user.id}
        coinBalance={user.coinBalance}
        hasGopGopCard={isSheruVoiceHolder}
        directRecipient={giftTargetUser}
        targetSide={pkTargetSide}
        onOpenWallet={() => {
          setGiftModalVisible(false);
          setGiftTargetUser(null);
          setPkTargetSide(undefined);
          onOpenWallet();
        }}
        onPreviewGift={(g, recipientId) => {
          setGiftModalVisible(false);
          setGiftTargetUser(null);
          setPkTargetSide(undefined);
          const tier = g.tier || (g.coinCost >= 15000000 ? 'SS' : g.coinCost >= 5000000 ? 'S' : g.coinCost >= 1500000 ? 'A' : g.coinCost >= 400000 ? 'B' : 'standard');
          if (isEffectsEnabled()) {
            playGiftFanfare(tier, user.vipLevel || 0, g.id);
          }
          const targetSeat = seats.find((s) => s.user_id === recipientId) || seats.find((s) => s.user_id && s.user_id !== user.id);
          const cr = roomContainerRef.current?.getBoundingClientRect();
          setGiftAnim({
            id: `preview_${Date.now()}_${g.id}`,
            giftId: g.id,
            giftName: g.name,
            giftIcon: g.icon,
            tier,
            quantity: 1,
            totalCoins: g.coinCost,
            senderId: user.id,
            senderName: user.name,
            senderAvatar: user.avatarUrl,
            senderLevel: user.userLevel || 1,
            senderVip: user.vipLevel || 0,
            recipientId: targetSeat?.user_id || user.id,
            recipientName: targetSeat?.name || user.name,
            recipientAvatar: targetSeat?.avatar_url || user.avatarUrl,
            creatorDiamonds: Math.floor(g.coinCost * 0.7),
            sourcePoint: cr ? { x: Math.round(cr.width * 0.82), y: Math.round(Math.max(120, cr.height - 40)) } : undefined,
            targetPoint: cr ? { x: Math.round(cr.width * 0.5), y: Math.round(Math.min(210, cr.height * 0.28)) } : undefined,
          });
          setTimeout(() => setGiftAnim(null), tier === 'SS' ? 4500 : tier === 'S' ? 3900 : 3000);
        }}
        onSendGift={async ({ recipientId, giftId, quantity, paymentMode, targetSide }) => {
          await apiRequest('/api/gifts/send', {
            method: 'POST',
            body: { roomId, recipientId, giftId, quantity, paymentMode, targetSide },
          });
          setPkTargetSide(undefined);
          onRefreshUser();
        }}
      />

      <MiniGamesDrawer
        visible={gamesVisible}
        onClose={() => {
          setGamesVisible(false);
          setDrawerTableId('');
          refreshRoomMpBanner();
        }}
        games={gamesState}
        roomId={roomId}
        user={user}
        currentUserId={user.id}
        initialTab={drawerInitialTab}
        initialTableId={drawerTableId}
        onSendWs={sendWs}
        onRefreshUser={onRefreshUser}
        onToast={onToast}
        onDropLuckyBag={async (totalCoins, totalSlots) => {
          await apiRequest(`/api/rooms/${roomId}/lucky-bag`, {
            method: 'POST',
            body: { totalCoins, totalSlots },
          });
          onRefreshUser();
          onToast(`🧧 Lucky Bag (${totalCoins} Coins) sent to room!`);
        }}
        onOpenCheckin={() => setCheckinVisible(true)}
        onOpenStore={onOpenStore}
        onOpenGameCenter={onOpenGameCenter}
      />

      {/* Full-Screen Level & Tier Gift Animations + Room Entrance VFX */}
      <GiftAnimationOverlay giftEvent={giftAnim} entranceEvent={entranceAnim} />

      {/* Screenshot #7: Room Rocket Progression Modal */}
      {rocketModalVisible ? (
        (() => {
          const curLv = rocket?.level || 1;
          const tierObj = rocketLevels.find((r) => r.level === curLv) || { targetCoins: 1000, rewardCoins: 150, rewardXp: 250 };
          const pct = Math.min(100, Math.round(((rocket?.progress_coins || 0) / tierObj.targetCoins) * 100));
          return (
            <div className="modal-backdrop bottom" onClick={() => setRocketModalVisible(false)}>
              <div
                className="modal-sheet"
                style={{ background: 'linear-gradient(180deg, #1e1b4b 0%, #090d16 100%)', color: '#fff', borderTop: '2px solid #facc15' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#fde047' }}>
                    🚀 Room Rocket LV.{curLv} (Launches: {rocket?.total_launches || 0})
                  </span>
                  <button onClick={() => setRocketModalVisible(false)} style={{ background: 'none', border: 'none', color: '#fff', fontSize: 18 }}>✕</button>
                </div>

                <div style={{ textAlign: 'center', marginBottom: 12 }}>
                  <div style={{ fontSize: 64, filter: 'drop-shadow(0 0 18px #38bdf8)' }}>🚀</div>
                  <div style={{ height: 12, borderRadius: 999, background: 'rgba(255,255,255,0.14)', overflow: 'hidden', margin: '10px 0 4px' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, #818cf8, #fde047)' }} />
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#bae6fd' }}>
                    ⚡ {pct}% ({(rocket?.progress_coins || 0).toLocaleString()} / {tierObj.targetCoins.toLocaleString()} Coins)
                  </div>
                </div>

                <div style={{ textAlign: 'center', fontSize: 13, fontWeight: 900, color: '#fde047', marginBottom: 8 }}>AWARD</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 10 }}>
                  {(['Top1', 'Top2', 'Top3', 'In Room'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setRocketAwardTab(t)}
                      style={{
                        background: rocketAwardTab === t ? '#4f46e5' : 'rgba(255,255,255,0.08)',
                        border: 'none',
                        borderRadius: 10,
                        padding: '6px 4px',
                        color: '#fff',
                        fontSize: 11,
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 12 }}>
                  <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: 10, textAlign: 'center' }}>
                    <div style={{ fontSize: 26 }}>🪐</div>
                    <div style={{ fontSize: 10, marginTop: 4 }}>Rocket Frame</div>
                  </div>
                  <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: 10, textAlign: 'center' }}>
                    <div style={{ fontSize: 26 }}>🎫</div>
                    <div style={{ fontSize: 10, marginTop: 4 }}>+{tierObj.rewardXp} XP</div>
                  </div>
                  <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: 10, textAlign: 'center' }}>
                    <div style={{ fontSize: 26 }}>🪙</div>
                    <div style={{ fontSize: 10, marginTop: 4 }}>{tierObj.rewardCoins} Coins</div>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setRocketModalVisible(false);
                    setGiftModalVisible(true);
                  }}
                  className="gold-btn"
                  style={{ width: '100%' }}
                >
                  🎁 Send Gift to Fuel Rocket!
                </button>
              </div>
            </div>
          );
        })()
      ) : null}

      {/* Own Seat Control Modal */}
      {selectedOwnSeat ? (
        <div className="modal-backdrop" onClick={() => setSelectedOwnSeat(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 10px' }}>Seat #{selectedOwnSeat.seat_number} Controls</h3>
            <SeatReactionGrid
              title="Free Seat Animations (Show on Your Seat)"
              onPick={(sr) => {
                const sn = selectedOwnSeat.seat_number;
                setSelectedOwnSeat(null);
                sendWs({ type: 'reaction', reactionId: sr.id, emoji: sr.emoji, seatNumber: sn, targetUserId: user.id });
              }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {isSheruVoiceHolder ? (
                <button
                  type="button"
                  onClick={toggleSheruVoice}
                  style={{
                    borderRadius: 999,
                    padding: '10px 16px',
                    border: '1px solid rgba(253, 224, 71, 0.7)',
                    background: sheruVoiceOn
                      ? 'linear-gradient(135deg, #d97706, #991b1b)'
                      : 'rgba(255,255,255,0.12)',
                    color: '#fff',
                    fontWeight: 900,
                    cursor: 'pointer',
                  }}
                >
                  {sheruVoiceOn ? '🔥 Sheru Heavy Voice: ON' : '🎙️ Sheru Heavy Voice: OFF'}
                </button>
              ) : null}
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

      {/* Speaker Action Sheet (Open Profile / Send Gift / Room Owner & Admin Moderation) */}
      {selectedSpeakerSeat ? (
        <div className="modal-backdrop" onClick={() => setSelectedSpeakerSeat(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <AvatarDisplay
                avatarUrl={selectedSpeakerSeat.avatar_url}
                size={46}
                frameId={selectedSpeakerSeat.equipped_frame}
                userLevel={selectedSpeakerSeat.user_level}
              />
              <div>
                <h3 style={{ margin: 0, fontSize: 16 }}>
                  {selectedSpeakerSeat.name}
                </h3>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>
                  {selectedSpeakerSeat.seat_number === 1 ? 'Owner Throne' : `Mic Seat #${selectedSpeakerSeat.seat_number}`} • {formatUserLevelBadge(selectedSpeakerSeat.user_level || 1, selectedSpeakerSeat.role, selectedSpeakerSeat.uid)}
                </div>
              </div>
            </div>
            <SeatReactionGrid
              title={`Free Seat Reaction (${selectedSpeakerSeat.name || 'Speaker'})`}
              onPick={(sr) => {
                const targetSeat = selectedSpeakerSeat;
                setSelectedSpeakerSeat(null);
                sendWs({
                  type: 'reaction',
                  reactionId: sr.id,
                  emoji: sr.emoji,
                  seatNumber: targetSeat.seat_number,
                  targetUserId: targetSeat.user_id || undefined,
                });
              }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {selectedSpeakerSeat.user_id && onOpenProfile ? (
                <button
                  className="gold-btn"
                  onClick={() => {
                    const targetSeat = selectedSpeakerSeat;
                    setSelectedSpeakerSeat(null);
                    onOpenProfile(
                      targetSeat.user_id!,
                      isHostOrAdmin && targetSeat.seat_number >= 2 && targetSeat.user_id !== room?.host_id
                        ? {
                            roomId,
                            seatNumber: targetSeat.seat_number,
                            isLocked: Boolean(targetSeat.is_locked),
                            onUpdated: () => loadRoom(),
                          }
                        : undefined
                    );
                  }}
                >
                  View Profile, Gifts Wall & Relationships
                </button>
              ) : null}
              <button
                className="emerald-btn"
                onClick={() => {
                  const targetSeat = selectedSpeakerSeat;
                  setSelectedSpeakerSeat(null);
                  if (targetSeat.user_id) {
                    setGiftTargetUser({
                      id: targetSeat.user_id,
                      name: targetSeat.name || 'Speaker',
                      avatar_url: targetSeat.avatar_url,
                      user_level: targetSeat.user_level,
                    });
                  }
                  setGiftModalVisible(true);
                }}
              >
                Send Gift or Prank Effect
              </button>

              {isRoomOwner && selectedSpeakerSeat.user_id && selectedSpeakerSeat.user_id !== room?.host_id ? (
                <button
                  onClick={() => {
                    const alreadyAdm = roomAdmins.some((a) => a.user_id === selectedSpeakerSeat.user_id);
                    handleRoomModerate(
                      alreadyAdm ? 'demote_admin' : 'promote_admin',
                      { targetUserId: selectedSpeakerSeat.user_id! }
                    );
                  }}
                  style={{
                    borderRadius: 999,
                    padding: '9px 14px',
                    border: '1px solid #38bdf8',
                    background: 'rgba(2,132,199,0.2)',
                    color: '#bae6fd',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  <Shield size={14} />
                  <span>
                    {roomAdmins.some((a) => a.user_id === selectedSpeakerSeat.user_id)
                      ? 'Remove Room Admin Role'
                      : 'Promote to Room Admin'}
                  </span>
                </button>
              ) : null}

              {isHostOrAdmin && selectedSpeakerSeat.seat_number >= 2 && selectedSpeakerSeat.user_id !== room?.host_id ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <button
                      onClick={async () => {
                        const sn = selectedSpeakerSeat.seat_number;
                        const nextAct = selectedSpeakerSeat.is_muted ? 'unmute_seat' : 'mute_seat';
                        setSelectedSpeakerSeat(null);
                        await handleSeatControl(sn, nextAct);
                      }}
                      style={{
                        borderRadius: 999,
                        padding: '9px 10px',
                        border: '1px solid rgba(56,189,248,0.6)',
                        background: 'rgba(2,132,199,0.22)',
                        color: '#bae6fd',
                        fontWeight: 800,
                        fontSize: 11,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 5,
                      }}
                    >
                      {selectedSpeakerSeat.is_muted ? <Mic size={13} /> : <MicOff size={13} />}
                      <span>{selectedSpeakerSeat.is_muted ? 'Unmute Mic' : 'Mute Mic'}</span>
                    </button>
                    <button
                      onClick={async () => {
                        const sn = selectedSpeakerSeat.seat_number;
                        const nextAction = selectedSpeakerSeat.is_locked ? 'unlock' : 'lock';
                        setSelectedSpeakerSeat(null);
                        await handleSeatControl(sn, nextAction);
                      }}
                      style={{
                        borderRadius: 999,
                        padding: '9px 10px',
                        border: '1px solid #f5c242',
                        background: 'rgba(245,194,66,0.16)',
                        color: '#fde047',
                        fontWeight: 800,
                        fontSize: 11,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 5,
                      }}
                    >
                      {selectedSpeakerSeat.is_locked ? <Unlock size={13} /> : <Lock size={13} />}
                      <span>{selectedSpeakerSeat.is_locked ? 'Unlock Seat' : 'Lock Seat'}</span>
                    </button>
                  </div>
                  <button
                    onClick={() => {
                      const uid = selectedSpeakerSeat.user_id;
                      if (!uid) return;
                      const alreadyChatBanned = chatBannedUsers.some((c) => c.user_id === uid);
                      handleRoomModerate(alreadyChatBanned ? 'unban_chat' : 'ban_chat', { targetUserId: uid });
                    }}
                    style={{
                      borderRadius: 999,
                      padding: '9px 14px',
                      border: '1px solid rgba(251,146,60,0.55)',
                      background: 'rgba(234,88,12,0.2)',
                      color: '#fed7aa',
                      fontWeight: 800,
                      fontSize: 11.5,
                      cursor: 'pointer',
                    }}
                  >
                    {chatBannedUsers.some((c) => c.user_id === selectedSpeakerSeat.user_id)
                      ? 'Allow Public Chat for User'
                      : 'Ban Public Chat (Mute Text)'}
                  </button>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <button
                      onClick={() => handleKickSpeaker(selectedSpeakerSeat.seat_number)}
                      style={{
                        borderRadius: 999,
                        padding: '9px 10px',
                        border: '1px solid rgba(248,113,113,0.6)',
                        background: 'rgba(220,38,38,0.25)',
                        color: '#fecaca',
                        fontWeight: 800,
                        fontSize: 11,
                        cursor: 'pointer',
                      }}
                    >
                      Kick Seat
                    </button>
                    <button
                      onClick={() => selectedSpeakerSeat.user_id && handleRoomModerate('kick_room', { targetUserId: selectedSpeakerSeat.user_id })}
                      style={{
                        borderRadius: 999,
                        padding: '9px 10px',
                        border: 'none',
                        background: '#dc2626',
                        color: '#fff',
                        fontWeight: 800,
                        fontSize: 11,
                        cursor: 'pointer',
                      }}
                    >
                      Kick Room
                    </button>
                  </div>
                  <button
                    onClick={() => selectedSpeakerSeat.user_id && handleRoomModerate('ban_room', { targetUserId: selectedSpeakerSeat.user_id })}
                    style={{
                      borderRadius: 999,
                      padding: '9px 14px',
                      border: 'none',
                      background: '#7f1d1d',
                      color: '#fecaca',
                      fontWeight: 800,
                      fontSize: 12,
                      cursor: 'pointer',
                    }}
                  >
                    Ban User Permanently From Room
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Room Announcement Modal */}
      {announcementModalVisible ? (
        <div className="modal-backdrop" onClick={() => setAnnouncementModalVisible(false)}>
          <form className="modal-card" onSubmit={handleSaveAnnouncement} onClick={(e) => e.stopPropagation()}>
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
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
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

      {/* Room Rules Modal */}
      {rulesModalVisible ? (
        <div className="modal-backdrop" onClick={() => setRulesModalVisible(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px', color: 'var(--gold-light)' }}>📜 {room?.title} — Room Rules</h3>
            <div style={{ fontSize: 13, color: '#e2e8f0', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
              {room?.rules || '1. Be respectful to all guests.\n2. No spam or abusive audio.\n3. Have fun!'}
            </div>
            <button onClick={() => setRulesModalVisible(false)} className="emerald-btn" style={{ width: '100%', marginTop: 12 }}>
              Understood ✓
            </button>
          </div>
        </div>
      ) : null}

      {/* Empty Seat Admin Control Sheet (Lock / Unlock & Mute / Unmute Even When Empty) */}
      {selectedEmptySeat && isHostOrAdmin ? (
        <div className="modal-backdrop" onClick={() => setSelectedEmptySeat(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>
              Mic Seat #{selectedEmptySeat.seat_number}
            </h3>
            <p style={{ margin: '0 0 12px', fontSize: 12, color: '#cbd5e1' }}>
              Status: {selectedEmptySeat.is_locked ? '🔒 Locked' : '🔓 Open'} •{' '}
              {selectedEmptySeat.is_muted ? '🔇 Pre-Muted' : '🎙️ Live Mic Ready'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="emerald-btn"
                onClick={async () => {
                  const sn = selectedEmptySeat.seat_number;
                  setSelectedEmptySeat(null);
                  await handleSeatAction(sn, 'take');
                }}
              >
                Take Mic Seat #{selectedEmptySeat.seat_number}
              </button>
              <button
                type="button"
                className="gold-btn"
                onClick={() =>
                  handleSeatControl(
                    selectedEmptySeat.seat_number,
                    selectedEmptySeat.is_muted ? 'unmute_seat' : 'mute_seat'
                  )
                }
              >
                {selectedEmptySeat.is_muted ? 'Unmute This Seat 🎙️' : 'Mute This Seat 🔇'}
              </button>
              <button
                type="button"
                onClick={() =>
                  handleSeatControl(
                    selectedEmptySeat.seat_number,
                    selectedEmptySeat.is_locked ? 'unlock' : 'lock'
                  )
                }
                style={{
                  borderRadius: 999,
                  padding: '10px 14px',
                  border: '1px solid #f5c242',
                  background: 'rgba(245,194,66,0.16)',
                  color: '#fde047',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {selectedEmptySeat.is_locked ? 'Unlock Seat 🔓' : 'Lock Seat 🔒'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Locked / Approval-Only Seat Request Sheet (Guest UX) */}
      {requestSeatTarget && !isHostOrAdmin ? (
        <div className="modal-backdrop" onClick={() => setRequestSeatTarget(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 14,
                  background: 'rgba(245,194,66,0.16)',
                  border: '1px solid rgba(245,194,66,0.45)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fbbf24',
                  flexShrink: 0,
                }}
              >
                {requestSeatTarget.is_locked ? <Lock size={20} /> : <Hand size={20} />}
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 16 }}>
                  {requestSeatTarget.is_locked
                    ? `Seat #${requestSeatTarget.seat_number} is Locked`
                    : `Host Approval Needed`}
                </h3>
                <div style={{ fontSize: 11.5, color: '#cbd5e1', marginTop: 2 }}>
                  {(room?.mic_access || 'anyone') !== 'anyone'
                    ? 'This room requires Host / Admin approval before sitting on mic.'
                    : 'This mic seat is currently locked by the Room Owner / Admin.'}
                </div>
              </div>
            </div>

            {myMicRequest ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: 'rgba(245,194,66,0.14)',
                    border: '1px solid rgba(245,194,66,0.35)',
                    fontSize: 12.5,
                    color: '#fef08a',
                    fontWeight: 700,
                    textAlign: 'center',
                  }}
                >
                  ✋ Your request is live in the Host&apos;s mic queue!
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sendWs({ type: 'clear_hand', targetUserId: user.id });
                    setRequestSeatTarget(null);
                    onToast('Cancelled mic seat request.');
                  }}
                  style={{
                    borderRadius: 999,
                    padding: '10px 14px',
                    border: '1px solid rgba(248,113,113,0.45)',
                    background: 'rgba(220,38,38,0.2)',
                    color: '#fecaca',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Cancel Request
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
                <button
                  type="button"
                  className="gold-btn"
                  onClick={() => {
                    sendWs({ type: 'raise_hand', seatNumber: requestSeatTarget.seat_number });
                    setRequestSeatTarget(null);
                    onToast(`✋ Seat #${requestSeatTarget.seat_number} request sent to Host!`);
                  }}
                >
                  ✋ Request Seat #{requestSeatTarget.seat_number} from Host
                </button>
                <button
                  type="button"
                  onClick={() => setRequestSeatTarget(null)}
                  style={{
                    borderRadius: 999,
                    padding: '9px 14px',
                    border: '1px solid rgba(255,255,255,0.18)',
                    background: 'rgba(255,255,255,0.08)',
                    color: '#e2e8f0',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Stay in Chat
                </button>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Admin Message Moderation Sheet */}
      {selectedChatMessage && isHostOrAdmin ? (
        <div className="modal-backdrop" onClick={() => setSelectedChatMessage(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 4px', fontSize: 15 }}>Message Moderation</h3>
            <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 10, padding: 8, borderRadius: 10, background: 'rgba(255,255,255,0.06)' }}>
              <strong>{selectedChatMessage.sender_name}:</strong> {selectedChatMessage.content}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                onClick={() => handleDeleteChatMessage(selectedChatMessage.id)}
                style={{
                  borderRadius: 999,
                  padding: '10px 14px',
                  border: 'none',
                  background: '#dc2626',
                  color: '#fff',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Delete This Message
              </button>
              {selectedChatMessage.user_id !== room?.host_id && selectedChatMessage.user_id !== user.id ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const already = chatBannedUsers.some((c) => c.user_id === selectedChatMessage.user_id);
                      handleRoomModerate(already ? 'unban_chat' : 'ban_chat', {
                        targetUserId: selectedChatMessage.user_id,
                      });
                    }}
                    style={{
                      borderRadius: 999,
                      padding: '10px 14px',
                      border: '1px solid #fb923c',
                      background: 'rgba(234,88,12,0.22)',
                      color: '#fed7aa',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {chatBannedUsers.some((c) => c.user_id === selectedChatMessage.user_id)
                      ? 'Allow Public Chat for User'
                      : 'Ban Public Chat (Mute Text)'}
                  </button>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => handleRoomModerate('kick_room', { targetUserId: selectedChatMessage.user_id })}
                      style={{ borderRadius: 999, padding: '9px', border: '1px solid rgba(248,113,113,0.5)', background: 'rgba(220,38,38,0.24)', color: '#fecaca', fontWeight: 800, cursor: 'pointer' }}
                    >
                      Kick Room
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRoomModerate('ban_room', { targetUserId: selectedChatMessage.user_id })}
                      style={{ borderRadius: 999, padding: '9px', border: 'none', background: '#7f1d1d', color: '#fecaca', fontWeight: 800, cursor: 'pointer' }}
                    >
                      Ban Room
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Passcode Entry Gate Modal */}
      {passcodePromptVisible ? (
        <div className="modal-backdrop">
          <form
            className="modal-card"
            onSubmit={async (e) => {
              e.preventDefault();
              const cleanCode = passcodeInput.trim();
              verifiedPasscodeRef.current = cleanCode;
              try {
                await loadRoom(cleanCode);
                if (wsRef.current?.readyState === WebSocket.OPEN) {
                  wsRef.current.send(JSON.stringify({ type: 'join_room', roomId, passcode: cleanCode }));
                }
              } catch (err: any) {
                onToast(err.message || 'Incorrect passcode');
              }
            }}
          >
            <h3 style={{ margin: '0 0 8px' }}>🔒 Room Password Required</h3>
            <p style={{ margin: '0 0 10px', fontSize: 12, color: '#cbd5e1' }}>
              Enter the room passcode set by the Owner to enter.
            </p>
            <input
              className="input-sand"
              type="password"
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="Enter passcode..."
              required
              autoFocus
              style={{ marginBottom: 12 }}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => {
                  setPasscodePromptVisible(false);
                  onBack();
                }}
                style={{ padding: '10px 16px', borderRadius: 16, border: 'none', background: 'rgba(255,255,255,0.14)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
              >
                Back
              </button>
              <button type="submit" className="emerald-btn" style={{ flex: 1 }}>
                Enter Room
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Full Screenshot-Matched Room Settings Screen */}
      {room ? (
        <RoomSettingsModal
          visible={settingsModalVisible}
          room={room}
          roomLevel={roomLevel}
          isRoomOwner={isRoomOwner}
          logoPresets={ROOM_LOGO_PRESETS}
          roomAdmins={roomAdmins}
          bannedUsers={bannedUsers}
          chatBannedUsers={chatBannedUsers}
          kickHistory={kickHistory}
          visitors={visitors}
          onClose={() => setSettingsModalVisible(false)}
          onUpdateSettings={handleUpdateRoomSettingsPatch}
          onOpenThemePicker={() => setThemeModalVisible(true)}
          onModerate={handleRoomModerate}
          onClearRoomChat={handleClearAllRoomChat}
          onToast={onToast}
        />
      ) : null}

      {/* Online Visitors & Mic Request Stage Drawer */}
      {visitorsModalVisible ? (
        <div className="modal-backdrop bottom" onClick={() => setVisitorsModalVisible(false)}>
          <div
            className="modal-sheet"
            style={{ background: '#0b0f22', color: '#fff', maxHeight: '72vh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong style={{ fontSize: 16 }}>👥 Room Visitors ({visitors.length})</strong>
              <button onClick={() => setVisitorsModalVisible(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 18, cursor: 'pointer' }}>
                ✕
              </button>
            </div>

            {isHostOrAdmin ? (
              <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                <button className="gold-btn" style={{ padding: '6px 12px', fontSize: 11 }} onClick={() => handleSeatControl(2, 'unmute_all')}>
                  🎙️ Unmute All Mics
                </button>
                <button
                  style={{
                    background: 'rgba(239,68,68,0.2)',
                    border: '1px solid #ef4444',
                    color: '#fecaca',
                    borderRadius: 999,
                    padding: '6px 12px',
                    fontSize: 11,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                  onClick={() => handleSeatControl(2, 'mute_all')}
                >
                  <MicOff size={11} /> Mute All Mics
                </button>
              </div>
            ) : null}

            <div className="scroll-area" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {micRequests.length > 0 && isHostOrAdmin ? (
                <div style={{ marginBottom: 8 }}>
                  <div style={{ fontSize: 12, fontWeight: 900, color: '#fde047', marginBottom: 6 }}>
                    ✋ Mic Queue Requests ({micRequests.length})
                  </div>
                  {micRequests.map((reqUser) => (
                    <div
                      key={reqUser.userId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        background: 'rgba(245,194,66,0.14)',
                        border: '1px solid rgba(245,194,66,0.45)',
                        borderRadius: 12,
                        padding: '8px 10px',
                        marginBottom: 6,
                      }}
                    >
                      <AvatarDisplay avatarUrl={reqUser.avatarUrl} size={34} userLevel={reqUser.userLevel} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 800 }}>{reqUser.name}</div>
                        {reqUser.seatNumber ? (
                          <div style={{ fontSize: 10.5, color: '#fef08a', fontWeight: 700 }}>
                            Requested Seat #{reqUser.seatNumber}
                          </div>
                        ) : null}
                      </div>
                      <button
                        className="emerald-btn"
                        style={{ padding: '5px 12px', fontSize: 11 }}
                        onClick={async () => {
                          const targetSeatNum = reqUser.seatNumber && reqUser.seatNumber >= 2
                            ? reqUser.seatNumber
                            : seats.find((s) => s.seat_number >= 2 && !s.user_id && !s.is_locked)?.seat_number || 2;
                          await handleSeatControl(targetSeatNum, 'assign_user', reqUser.userId);
                          sendWs({ type: 'clear_hand', targetUserId: reqUser.userId });
                        }}
                      >
                        Approve Seat
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}

              {visitors.map((v) => {
                const vid = String(v.userId || v.id || '');
                return (
                <button
                  key={vid || v.name}
                  onClick={() => {
                    setVisitorsModalVisible(false);
                    if (vid) onOpenProfile?.(vid);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: 14,
                    padding: '8px 10px',
                    color: '#fff',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <AvatarDisplay avatarUrl={v.avatarUrl || v.avatar_url} size={38} userLevel={v.userLevel} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>{v.name}</span>
                      {v.equippedBadge ? <BadgeChip badgeId={v.equippedBadge} compact /> : null}
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>
                      {formatUserLevelBadge(v.userLevel || 1)} • {formatUserVipBadge(v.vipLevel || 0)}
                    </div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--gold-light)' }}>Profile ›</span>
                </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Shared Synced Room Audio Element (Plays uploaded MP3 / room audio for everyone) */}
      <audio
        ref={phoneAudioRef}
        loop
        onPlay={() => setSongPlaying(true)}
        onPause={() => setSongPlaying(false)}
        style={{ display: 'none' }}
      />

      {/* Unified Room Music Player Modal */}
      {musicModalVisible ? (() => {
        const hasActiveRoomTrack = Boolean(roomMusic?.active);
        const canStartOrChangeMusic = hasActiveRoomTrack
          ? Boolean(isHostOrAdmin || roomMusic?.djId === user.id)
          : Boolean(isHostOrAdmin || mySeat);

        const handlePickPhoneAudio = async (ev: React.ChangeEvent<HTMLInputElement>) => {
          const file = ev.target.files?.[0];
          ev.target.value = '';
          if (!file) return;
          if (file.size > 10_000_000) {
            onToast('Audio file must be under 10 MB so all listeners stream smoothly!');
            return;
          }
          setSongUploading(true);
          try {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ''));
              reader.onerror = () => reject(new Error('Could not read audio file'));
              reader.readAsDataURL(file);
            });
            const trackTitle = file.name.replace(/\.[^/.]+$/, '').slice(0, 60) || 'Room Song';
            const up = await apiRequest<{ url: string; title: string }>(`/api/rooms/${roomId}/music`, {
              method: 'POST',
              body: { audioDataUrl: dataUrl, title: trackTitle },
            });
            setPhoneSongs((prev) => [...prev, { id: `${Date.now()}`, name: up.title, url: up.url }]);
            sendWs({
              type: 'room_music_update',
              action: 'start',
              audioUrl: up.url,
              title: up.title,
              positionSec: 0,
            });
            onToast(`🎵 Broadcast started for everyone: ${up.title}`);
          } catch (err: any) {
            onToast(err?.message || 'Could not upload room audio');
          } finally {
            setSongUploading(false);
          }
        };

        return (
          <div className="modal-backdrop bottom" onClick={() => setMusicModalVisible(false)}>
            <div
              className="modal-sheet"
              style={{ background: 'linear-gradient(180deg, #063d2d 0%, #090d16 100%)', color: '#fff', borderTop: '2px solid #34d399' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h3 style={{ margin: 0, fontSize: 16, color: '#6ee7b7', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Music size={17} /> {hasActiveRoomTrack ? 'Now Playing in Room' : 'Room Music Deck'}
                </h3>
                <button onClick={() => setMusicModalVisible(false)} style={{ background: 'none', border: 'none', color: '#fff', fontSize: 18, cursor: 'pointer' }}>✕</button>
              </div>

              {hasActiveRoomTrack && roomMusic ? (
                <div style={{ background: 'rgba(0,0,0,0.38)', borderRadius: 14, padding: 12, marginBottom: 12, border: '1px solid #34d399' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <strong style={{ fontSize: 13.5, color: '#fef08a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                      🎵 {roomMusic.title || 'Room Music'}
                    </strong>
                    <span style={{ fontSize: 10, fontWeight: 900, color: roomMusic.isPlaying === false ? '#fca5a5' : '#6ee7b7', marginLeft: 8 }}>
                      {roomMusic.isPlaying === false ? 'PAUSED' : 'LIVE FOR ALL'}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: '#a7f3d0', marginBottom: 10 }}>
                    DJ: <strong>{roomMusic.djName || 'Host'}</strong> • Everyone in this room hears the same track
                  </div>

                  <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                    {musicAudioBlocked ? (
                      <button
                        type="button"
                        onClick={() => {
                          const el = phoneAudioRef.current;
                          if (!el) return;
                          el.volume = musicMutedLocal ? 0 : songVolume;
                          el.play()
                            .then(() => {
                              setSongPlaying(true);
                              setMusicAudioBlocked(false);
                            })
                            .catch(() => {});
                        }}
                        className="gold-btn"
                        style={{ flex: 1, padding: '8px 10px', fontSize: 12 }}
                      >
                        🔊 Tap to Start Audio on Your Phone
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setMusicMutedLocal((m) => !m)}
                        style={{
                          flex: 1,
                          padding: '8px 10px',
                          borderRadius: 10,
                          border: `1px solid ${musicMutedLocal ? '#fca5a5' : '#34d399'}`,
                          background: musicMutedLocal ? 'rgba(239,68,68,0.22)' : 'rgba(16,185,129,0.22)',
                          color: '#fff',
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        {musicMutedLocal ? '🔇 Unmute Audio' : '🔊 Listening (Tap to Mute)'}
                      </button>
                    )}

                    {canStartOrChangeMusic ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            sendWs({
                              type: 'room_music_update',
                              action: roomMusic.isPlaying === false ? 'play' : 'pause',
                              positionSec: Math.floor(phoneAudioRef.current?.currentTime || roomMusic.currentPositionSec || 0),
                            })
                          }
                          className="emerald-btn"
                          style={{ padding: '8px 12px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          {roomMusic.isPlaying === false ? <Play size={14} /> : <Pause size={14} />}
                          {roomMusic.isPlaying === false ? 'Resume' : 'Pause'}
                        </button>
                        <button
                          type="button"
                          onClick={() => sendWs({ type: 'room_music_update', action: 'stop', active: false })}
                          style={{
                            padding: '8px 12px',
                            borderRadius: 10,
                            border: '1px solid #ef4444',
                            background: 'rgba(239,68,68,0.22)',
                            color: '#fecaca',
                            fontSize: 11.5,
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          Stop All
                        </button>
                      </>
                    ) : null}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 11 }}>
                    <span>My Vol: {Math.round(songVolume * 100)}%</span>
                    <input
                      type="range"
                      min={0.05}
                      max={1}
                      step={0.05}
                      value={songVolume}
                      onChange={(e) => setSongVolume(Number(e.target.value))}
                      style={{ flex: 1 }}
                    />
                  </div>
                </div>
              ) : null}

              {canStartOrChangeMusic ? (
                <>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      padding: '10px 14px',
                      borderRadius: 14,
                      border: '1.5px dashed #fde047',
                      background: 'rgba(245,194,66,0.14)',
                      color: '#fef08a',
                      fontWeight: 900,
                      fontSize: 12.5,
                      cursor: songUploading ? 'wait' : 'pointer',
                      marginBottom: 10,
                      opacity: songUploading ? 0.6 : 1,
                    }}
                  >
                    <Upload size={16} />
                    <span>{songUploading ? 'Uploading & Syncing to Room...' : hasActiveRoomTrack ? 'Switch Phone Audio (Sync All)' : 'Pick Song from Phone (Sync Everyone)'}</span>
                    <input
                      type="file"
                      accept="audio/*"
                      disabled={songUploading}
                      style={{ display: 'none' }}
                      onChange={handlePickPhoneAudio}
                    />
                  </label>

                  <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                    <input
                      className="input-sand"
                      value={songUrlInput}
                      onChange={(e) => setSongUrlInput(e.target.value)}
                      placeholder="Or paste HTTPS MP3 / Audio URL..."
                      style={{ flex: 1, fontSize: 11 }}
                    />
                    <input
                      className="input-sand"
                      value={songTitleInput}
                      onChange={(e) => setSongTitleInput(e.target.value)}
                      placeholder="Title"
                      style={{ width: 92, fontSize: 11 }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!songUrlInput.trim()) return;
                        sendWs({
                          type: 'room_music_update',
                          action: 'start',
                          audioUrl: songUrlInput.trim(),
                          title: songTitleInput.trim() || 'Shared Audio Stream',
                        });
                        setSongUrlInput('');
                        setSongTitleInput('');
                      }}
                      className="emerald-btn"
                      style={{ padding: '6px 10px', fontSize: 11 }}
                    >
                      Play
                    </button>
                  </div>

                  {phoneSongs.length > 0 ? (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                      {phoneSongs.slice(-5).map((ps) => (
                        <button
                          key={ps.id}
                          type="button"
                          onClick={() =>
                            sendWs({
                              type: 'room_music_update',
                              action: 'start',
                              audioUrl: ps.url,
                              title: ps.name,
                            })
                          }
                          style={{
                            padding: '4px 9px',
                            borderRadius: 999,
                            border: '1px solid rgba(52,211,153,0.45)',
                            background: 'rgba(16,185,129,0.16)',
                            color: '#a7f3d0',
                            fontSize: 10,
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          🎵 {ps.name}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      if (roomMusic?.audioUrl === '/assets/audio/ambient_party.wav') {
                        sendWs({ type: 'room_music_update', action: 'stop', active: false });
                      } else {
                        if (musicOn) setMusicOn(toggleAmbientMusic());
                        sendWs({
                          type: 'room_music_update',
                          action: 'start',
                          audioUrl: '/assets/audio/ambient_party.wav',
                          title: 'AuraParty Lounge Beat (Sync)',
                        });
                      }
                    }}
                    className="gold-btn"
                    style={{ width: '100%', padding: '9px 14px', fontSize: 12 }}
                  >
                    {roomMusic?.audioUrl === '/assets/audio/ambient_party.wav'
                      ? '🔇 Stop Party Lounge Beat'
                      : '🎶 Play Party Lounge Beat (All Listeners)'}
                  </button>
                </>
              ) : (
                <div style={{ fontSize: 11.5, color: '#cbd5e1', textAlign: 'center', padding: '6px 4px' }}>
                  {hasActiveRoomTrack
                    ? `🎵 ${roomMusic?.djName || 'Host'} is managing room music right now.`
                    : '🎙️ Take a mic seat or ask the Room Host/Admin to start music for everyone.'}
                </div>
              )}
            </div>
          </div>
        );
      })() : null}

      {/* Room Synced Cinema Mode Modal (Host/Admin Only: YouTube, Vimeo, Dailymotion, Drive, MP4 Links & Phone Videos) */}
      {isHostOrAdmin && videoModalVisible ? (
        <div className="modal-backdrop bottom" onClick={() => setVideoModalVisible(false)}>
          <div
            className="modal-sheet"
            style={{ background: 'linear-gradient(180deg, #1f102e 0%, #090d16 100%)', color: '#fff', borderTop: '2px solid #f59e0b' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h3 style={{ margin: 0, fontSize: 16, color: '#fde047', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Tv size={17} /> Synced Room Cinema Mode
              </h3>
              <button onClick={() => setVideoModalVisible(false)} style={{ background: 'none', border: 'none', color: '#fff', fontSize: 18, cursor: 'pointer' }}>✕</button>
            </div>
            <p style={{ fontSize: 11, color: '#cbd5e1', margin: '0 0 10px' }}>
              Supports <strong>YouTube, Vimeo, Dailymotion, Google Drive, Direct MP4 URLs</strong> (live synced for latecomers & all viewers!) or videos from your phone!
            </p>
            <input
              className="input-sand"
              value={videoUrlInput}
              onChange={(e) => setVideoUrlInput(e.target.value)}
              placeholder="Paste YouTube / Vimeo / Dailymotion / Drive / HTTPS MP4 Link"
              style={{ marginBottom: 8 }}
            />
            <input
              className="input-sand"
              value={videoTitleInput}
              onChange={(e) => setVideoTitleInput(e.target.value)}
              placeholder="Video Title (optional)"
              style={{ marginBottom: 10 }}
            />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
              {[
                { label: '🎧 Lofi Chill Radio', id: 'jfKfPfyJRdk' },
                { label: '🌃 Synthwave Beats', id: '4xDzrJKXOOY' },
              ].map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setVideoUrlInput(preset.id);
                    setVideoTitleInput(preset.label);
                  }}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 12,
                    border: '1px solid rgba(253,224,71,0.4)',
                    background: 'rgba(255,255,255,0.08)',
                    color: '#fef08a',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {preset.label}
                </button>
              ))}
              <label
                style={{
                  padding: '5px 10px',
                  borderRadius: 12,
                  border: '1px dashed #34d399',
                  background: 'rgba(16,185,129,0.2)',
                  color: '#6ee7b7',
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                📂 Pick Phone Video
                <input
                  type="file"
                  accept="video/*"
                  style={{ display: 'none' }}
                  onChange={(ev) => {
                    const f = ev.target.files?.[0];
                    if (!f) return;
                    if (localPhoneVideo?.url) URL.revokeObjectURL(localPhoneVideo.url);
                    setLocalPhoneVideo({ name: f.name.replace(/\.[^/.]+$/, ''), url: URL.createObjectURL(f) });
                    setVideoModalVisible(false);
                    onToast(`📺 Playing local video: ${f.name}`);
                    ev.target.value = '';
                  }}
                />
              </label>
              <a
                href="https://m.youtube.com"
                target="_blank"
                rel="noreferrer"
                style={{
                  padding: '5px 10px',
                  borderRadius: 12,
                  border: '1px solid rgba(239,68,68,0.6)',
                  background: 'rgba(239,68,68,0.2)',
                  color: '#fecaca',
                  fontSize: 11,
                  fontWeight: 800,
                  textDecoration: 'none',
                }}
              >
                🔍 Open YouTube
              </a>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => {
                  if (!videoUrlInput.trim()) {
                    onToast('Paste a YouTube, Vimeo, Drive, or MP4 link first');
                    return;
                  }
                  if (localPhoneVideo?.url) {
                    URL.revokeObjectURL(localPhoneVideo.url);
                    setLocalPhoneVideo(null);
                  }
                  sendWs({
                    type: 'room_video_update',
                    action: 'start',
                    active: true,
                    urlOrId: videoUrlInput.trim(),
                    title: videoTitleInput.trim() || 'Room Cinema Stage',
                  });
                  setVideoModalVisible(false);
                }}
                className="gold-btn"
                style={{ flex: 1 }}
              >
                ▶ Sync & Play for Room
              </button>
              {(roomVideo?.active || localPhoneVideo) ? (
                <button
                  type="button"
                  onClick={() => {
                    if (localPhoneVideo?.url) {
                      URL.revokeObjectURL(localPhoneVideo.url);
                      setLocalPhoneVideo(null);
                    }
                    sendWs({ type: 'room_video_update', action: 'stop', active: false });
                    setVideoModalVisible(false);
                  }}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 18,
                    border: '1px solid #ef4444',
                    background: 'rgba(239,68,68,0.22)',
                    color: '#fecaca',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Stop Video
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Room Level Progression & Progressive Unlocks Modal */}
      {roomLevelModalVisible ? (
        <div className="modal-backdrop bottom" onClick={() => setRoomLevelModalVisible(false)}>
          <div
            className="modal-sheet"
            style={{ background: '#0b1024', color: '#fff', maxHeight: '78vh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: 16, color: '#fde047' }}>🏰 Room Level {roomLevel} • Power & Unlocks</strong>
              <button
                type="button"
                onClick={() => setRoomLevelModalVisible(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 18, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            <div
              style={{
                background: 'linear-gradient(135deg, rgba(126,34,206,0.32), rgba(245,158,11,0.22))',
                border: '1px solid rgba(250,204,21,0.45)',
                borderRadius: 12,
                padding: '9px 12px',
                marginBottom: 10,
                fontSize: 11.5,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}>
                <span>Current Score: {roomScore.toLocaleString()}</span>
                <span style={{ color: '#6ee7b7' }}>Heat {(room?.heat_score || 0).toLocaleString()} + {peakVisitorCount} Peak Visitors</span>
              </div>
              <div style={{ fontSize: 10.5, color: '#e2e8f0', marginTop: 4 }}>
                Grow your room via Gifts (+Heat) & Visitors (+50/visitor) to unlock Music, Celebrity Seat #8, Arena Tables, and Cinema!
              </div>
            </div>
            <div className="scroll-area" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {ROOM_LEVEL_SPECS.map((spec) => {
                const unlocked = roomLevel >= spec.level;
                return (
                  <div
                    key={spec.level}
                    style={{
                      borderRadius: 12,
                      padding: '9px 11px',
                      background: unlocked ? 'rgba(16,185,129,0.14)' : 'rgba(255,255,255,0.05)',
                      border: `1.5px solid ${unlocked ? '#34d399' : 'rgba(255,255,255,0.14)'}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <strong style={{ fontSize: 13, color: unlocked ? '#6ee7b7' : '#fde047' }}>{spec.title}</strong>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 900,
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: unlocked ? '#10b981' : 'rgba(245,158,11,0.25)',
                          color: unlocked ? '#062c1e' : '#fde047',
                        }}
                      >
                        {unlocked ? '✓ UNLOCKED' : `🔒 ${spec.minScore.toLocaleString()} Score`}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.45 }}>
                      {spec.unlocks.map((u) => `• ${u}`).join('   ')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {exitConfirmVisible ? (
        <div
          className="modal-overlay"
          style={{ alignItems: 'center', zIndex: 420 }}
          onClick={() => setExitConfirmVisible(false)}
        >
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 340, padding: '18px 16px' }}
          >
            <div style={{ textAlign: 'center', marginBottom: 14 }}>
              <div style={{ fontSize: 16, fontWeight: 900, color: '#fff6d5' }}>
                Leave or Minimize Room?
              </div>
              <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 6, lineHeight: 1.45 }}>
                Minimize to browse the app while keeping your room mic & live voice active, or exit completely.
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {onMinimize && room ? (
                <button
                  type="button"
                  onClick={() => {
                    setExitConfirmVisible(false);
                    onMinimize({
                      id: roomId,
                      title: room.title,
                      avatar: room.logo_url || room.host_avatar || '/assets/avatars/avatar_overlord.jpg',
                    });
                  }}
                  style={{
                    width: '100%',
                    borderRadius: 12,
                    border: '1px solid rgba(250, 204, 21, 0.55)',
                    background: 'linear-gradient(135deg, #22c55e, #059669)',
                    color: '#fff',
                    fontWeight: 900,
                    fontSize: 13,
                    padding: '11px 14px',
                    cursor: 'pointer',
                  }}
                >
                <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  <AuraIcon name="mic" size={16} />
                  <span>Keep Room Live (Minimize)</span>
                </span>
              </button>
              ) : null}
              {isHostOrAdmin || room?.room_mode === 'video_live' || room?.room_mode === 'video_pk' ? (
                <button
                  type="button"
                  onClick={() => {
                    setExitConfirmVisible(false);
                    setStreamSummaryVisible(true);
                  }}
                  style={{
                    width: '100%',
                    borderRadius: 12,
                    border: '1px solid rgba(56, 189, 248, 0.5)',
                    background: 'rgba(2, 132, 199, 0.24)',
                    color: '#bae6fd',
                    fontWeight: 800,
                    fontSize: 12.5,
                    padding: '10px 14px',
                    cursor: 'pointer',
                  }}
                >
                  📊 End &amp; View Broadcast Summary
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setExitConfirmVisible(false);
                  performExitRoom();
                }}
                style={{
                  width: '100%',
                  borderRadius: 12,
                  border: '1px solid rgba(248, 113, 113, 0.45)',
                  background: 'rgba(220, 38, 38, 0.24)',
                  color: '#fecaca',
                  fontWeight: 700,
                  fontSize: 13,
                  padding: '10px 14px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <Power size={14} />
                <span>Exit Room Completely</span>
              </button>
              <button
                type="button"
                onClick={() => setExitConfirmVisible(false)}
                style={{
                  width: '100%',
                  borderRadius: 12,
                  border: '1px solid rgba(255,255,255,0.14)',
                  background: 'rgba(255,255,255,0.06)',
                  color: '#e2e8f0',
                  fontWeight: 700,
                  fontSize: 12.5,
                  padding: '9px 14px',
                  cursor: 'pointer',
                }}
              >
                Stay Here
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {streamSummaryVisible ? (
        <div
          className="modal-overlay"
          style={{ alignItems: 'center', zIndex: 430 }}
          onClick={() => setStreamSummaryVisible(false)}
        >
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 348, padding: '20px 18px', textAlign: 'center' }}
          >
            <div style={{ fontSize: 30, marginBottom: 4 }}>📡</div>
            <div style={{ fontSize: 17, fontWeight: 900, color: '#fff6d5' }}>
              Live Broadcast Summary
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 3, marginBottom: 14 }}>
              {room?.title || 'AuraParty Stage'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
              {[
                { label: 'Duration', val: `${Math.max(1, Math.round((Date.now() - roomEnteredAt) / 60000))} min`, color: '#38bdf8' },
                { label: 'Peak Audience', val: `${Math.max(peakAudience, visitors.length, Number(room?.peak_visitors || 1))}`, color: '#34d399' },
                { label: 'Hearts Liked', val: Number(room?.likes_count || 0).toLocaleString(), color: '#f472b6' },
                { label: 'Room Heat', val: Number(room?.heat_score || 0).toLocaleString(), color: '#fde047' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  style={{
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: 12,
                    padding: '10px 8px',
                  }}
                >
                  <div style={{ fontSize: 16, fontWeight: 900, color: stat.color }}>{stat.val}</div>
                  <div style={{ fontSize: 10.5, color: '#cbd5e1', marginTop: 2 }}>{stat.label}</div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => setStreamSummaryVisible(false)}
                style={{
                  flex: 1,
                  borderRadius: 12,
                  border: '1px solid rgba(255,255,255,0.18)',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: 12.5,
                  padding: '10px',
                  cursor: 'pointer',
                }}
              >
                Resume Live
              </button>
              <button
                type="button"
                onClick={() => {
                  setStreamSummaryVisible(false);
                  performExitRoom();
                }}
                className="emerald-btn"
                style={{ flex: 1, borderRadius: 12, padding: '10px', fontSize: 12.5 }}
              >
                End &amp; Leave
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <DailyCheckinModal
        visible={checkinVisible}
        onClose={() => setCheckinVisible(false)}
        streak={user.checkinStreak}
        checkedInToday={checkedInToday}
        onSuccess={() => {
          setCheckedInToday(true);
          onRefreshUser();
        }}
      />
    </div>
  );
}

const ctrlBtnStyle: React.CSSProperties = {
  width: 28,
  height: 28,
  borderRadius: '50%',
  border: 'none',
  background: 'rgba(255,255,255,0.14)',
  color: '#fff',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  flexShrink: 0,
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

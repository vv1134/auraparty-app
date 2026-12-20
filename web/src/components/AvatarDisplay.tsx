import { useEffect, useId, useState } from 'react';
import { resolveMediaUrl } from '../api';

interface AvatarDisplayProps {
  avatarUrl?: string | null;
  size?: number;
  fallback?: string;
  frameId?: string;
  micWaveId?: string;
  isSpeaking?: boolean;
  userLevel?: number;
  shape?: 'circle' | 'square';
  reserveFrameSpace?: boolean;
}

export function isImageAvatar(value?: string | null): boolean {
  if (!value) return false;
  return (
    value.startsWith('/uploads/') ||
    value.startsWith('/assets/') ||
    value.startsWith('http://') ||
    value.startsWith('https://') ||
    value.startsWith('data:image/')
  );
}

interface RoyalFrameSpec {
  c1: string;
  c2: string;
  c3: string;
  glow: string;
  motif: 'wings' | 'frost' | 'flame' | 'crescent' | 'laurel' | 'cyber' | 'rose';
}

export const AVATAR_PRESETS = [
  { id: 'prince', name: 'Royal Prince', url: '/assets/avatars/avatar_prince.jpg' },
  { id: 'empress', name: 'Royal Empress', url: '/assets/avatars/avatar_empress.jpg' },
  { id: 'overlord', name: 'Shadow Overlord', url: '/assets/avatars/avatar_overlord.jpg' },
  { id: 'cyber', name: 'Neon Cyber DJ', url: '/assets/avatars/avatar_cyber_dj.jpg' },
];

const FRAME_LAYOUT: Record<string, { scale: number; cyPct: number }> = {
  frame_royal_wings: { scale: 1.94, cyPct: 43 },
  frame_frost_crown: { scale: 1.96, cyPct: 52 },
  frame_speed_racer: { scale: 1.98, cyPct: 50 },
  frame_crescent_eid: { scale: 1.94, cyPct: 47 },
  frame_golden_laurel: { scale: 1.92, cyPct: 53 },
  frame_cyber_matrix: { scale: 1.92, cyPct: 50 },
  frame_love_rose: { scale: 1.84, cyPct: 50 },
  vip_frame_1: { scale: 1.72, cyPct: 60 },
  vip_frame_2: { scale: 2.02, cyPct: 58 },
  vip_frame_3: { scale: 1.78, cyPct: 59 },
  vip_frame_4: { scale: 2.04, cyPct: 59 },
  vip_frame_5: { scale: 2.24, cyPct: 56 },
  vip_frame_6: { scale: 2.16, cyPct: 56 },
  vip_frame_7: { scale: 2.26, cyPct: 55.5 },
  vip_frame_8: { scale: 2.08, cyPct: 56.5 },
  vip_frame_9: { scale: 1.94, cyPct: 53 },
  vip_frame_10: { scale: 2.42, cyPct: 54.5 },
  vip_frame_super_admin: { scale: 2.18, cyPct: 52.5 },
  frame_masti_angel_wings: { scale: 2.39, cyPct: 53.4 },
  frame_masti_flame_crown: { scale: 2.46, cyPct: 56.3 },
  frame_masti_sapphire_wings: { scale: 2.62, cyPct: 52.5 },
  yari_rank_gold: { scale: 1.98, cyPct: 55 },
  yari_rank_silver: { scale: 1.56, cyPct: 60 },
  yari_rank_bronze: { scale: 1.56, cyPct: 60 },
  yari_family_gold: { scale: 1.62, cyPct: 57 },
  yari_family_azure: { scale: 1.62, cyPct: 57 },
  yari_family_emerald: { scale: 1.62, cyPct: 57 },
  yari_cp_left: { scale: 1.92, cyPct: 56 },
  yari_cp_right: { scale: 1.92, cyPct: 56 },
  yari_imperial_0: { scale: 1.68, cyPct: 53 },
};

export function getFrameClearance(frameId?: string, size = 44): { top: number; bottom: number; side: number } {
  if (!frameId || !STORE_FRAME_IMAGES.has(frameId)) {
    return { top: 0, bottom: 0, side: 0 };
  }
  const lay = FRAME_LAYOUT[frameId] || { scale: 1.85, cyPct: 52 };
  const framePx = Math.round(size * 0.9 * lay.scale);
  const half = size / 2;
  const top = Math.max(0, Math.ceil(framePx * (lay.cyPct / 100) - half));
  const bottom = Math.max(0, Math.ceil(framePx * (1 - lay.cyPct / 100) - half));
  const side = Math.max(0, Math.ceil(framePx / 2 - half));
  return { top, bottom, side };
}

function resolveDefaultPortrait(avatarUrl?: string | null, fallback?: string): string {
  const s = String(avatarUrl || fallback || '');
  if (s.includes('🛡') || s.includes('🦁')) return '/assets/avatars/avatar_overlord.jpg';
  if (s.includes('👸') || s.includes('💖') || s.includes('👩') || s.includes('🌸')) return '/assets/avatars/avatar_empress.jpg';
  if (s.includes('🎤') || s.includes('🎧') || s.includes('🎵')) return '/assets/avatars/avatar_cyber_dj.jpg';
  return '/assets/avatars/avatar_prince.jpg';
}

const YARI_FRAME_URL_MAP: Record<string, string> = {
  yari_rank_gold: '/assets/yari/frames/yari_rank_gold.png',
  yari_rank_silver: '/assets/yari/frames/yari_rank_silver.png',
  yari_rank_bronze: '/assets/yari/frames/yari_rank_bronze.png',
  yari_family_gold: '/assets/yari/frames/yari_family_gold.png',
  yari_family_azure: '/assets/yari/frames/yari_family_azure.png',
  yari_family_emerald: '/assets/yari/frames/yari_family_emerald.png',
  yari_cp_left: '/assets/yari/frames/yari_cp_left.png',
  yari_cp_right: '/assets/yari/frames/yari_cp_right.png',
  yari_imperial_0: '/assets/yari/frames/yari_imperial_0.png',
};

const STORE_FRAME_IMAGES = new Set([
  'frame_royal_wings',
  'frame_frost_crown',
  'frame_speed_racer',
  'frame_crescent_eid',
  'frame_golden_laurel',
  'frame_cyber_matrix',
  'frame_love_rose',
  'vip_frame_1',
  'vip_frame_2',
  'vip_frame_3',
  'vip_frame_4',
  'vip_frame_5',
  'vip_frame_6',
  'vip_frame_7',
  'vip_frame_8',
  'vip_frame_9',
  'vip_frame_10',
  'vip_frame_super_admin',
  'frame_masti_angel_wings',
  'frame_masti_flame_crown',
  'frame_masti_sapphire_wings',
  'yari_rank_gold',
  'yari_rank_silver',
  'yari_rank_bronze',
  'yari_family_gold',
  'yari_family_azure',
  'yari_family_emerald',
  'yari_cp_left',
  'yari_cp_right',
  'yari_imperial_0',
]);

const STORE_MIC_WAVE_IMAGES = new Set([
  'mic_ss_violet',
  'mic_hex_neon',
  'mic_cyan_arc',
  'mic_solar_fire',
  'mic_gold_orbit',
]);

const FRAME_STYLES: Record<string, RoyalFrameSpec> = {
  frame_royal_wings: {
    c1: '#fde047',
    c2: '#a855f7',
    c3: '#f59e0b',
    glow: '0 0 18px rgba(168,85,247,0.85), 0 0 8px rgba(250,204,21,0.9)',
    motif: 'wings',
  },
  frame_frost_crown: {
    c1: '#e0f2fe',
    c2: '#38bdf8',
    c3: '#1d4ed8',
    glow: '0 0 18px rgba(56,189,248,0.85)',
    motif: 'frost',
  },
  frame_speed_racer: {
    c1: '#fef08a',
    c2: '#f97316',
    c3: '#dc2626',
    glow: '0 0 16px rgba(249,115,22,0.85)',
    motif: 'flame',
  },
  frame_crescent_eid: {
    c1: '#fde68a',
    c2: '#34d399',
    c3: '#065f46',
    glow: '0 0 16px rgba(52,211,153,0.85)',
    motif: 'crescent',
  },
  frame_golden_laurel: {
    c1: '#fef08a',
    c2: '#f59e0b',
    c3: '#991b1b',
    glow: '0 0 18px rgba(245,158,11,0.9)',
    motif: 'laurel',
  },
  frame_cyber_matrix: {
    c1: '#67e8f9',
    c2: '#06b6d4',
    c3: '#10b981',
    glow: '0 0 16px rgba(34,211,238,0.85)',
    motif: 'cyber',
  },
  frame_love_rose: {
    c1: '#fbcfe8',
    c2: '#ec4899',
    c3: '#f59e0b',
    glow: '0 0 16px rgba(244,114,182,0.85)',
    motif: 'rose',
  },
  vip_frame_1: {
    c1: '#fde68a',
    c2: '#d97706',
    c3: '#78350f',
    glow: '0 0 14px rgba(217,119,6,0.85)',
    motif: 'laurel',
  },
  vip_frame_2: {
    c1: '#f8fafc',
    c2: '#cbd5e1',
    c3: '#475569',
    glow: '0 0 16px rgba(203,213,225,0.85)',
    motif: 'wings',
  },
  vip_frame_3: {
    c1: '#6ee7b7',
    c2: '#10b981',
    c3: '#064e3b',
    glow: '0 0 18px rgba(16,185,129,0.88)',
    motif: 'crescent',
  },
  vip_frame_4: {
    c1: '#bae6fd',
    c2: '#38bdf8',
    c3: '#1d4ed8',
    glow: '0 0 18px rgba(56,189,248,0.9)',
    motif: 'frost',
  },
  vip_frame_5: {
    c1: '#f5d0fe',
    c2: '#a855f7',
    c3: '#6b21a8',
    glow: '0 0 20px rgba(168,85,247,0.92)',
    motif: 'wings',
  },
  vip_frame_6: {
    c1: '#fecdd3',
    c2: '#f43f5e',
    c3: '#881337',
    glow: '0 0 20px rgba(244,63,94,0.92)',
    motif: 'flame',
  },
  vip_frame_7: {
    c1: '#ffffff',
    c2: '#e2e8f0',
    c3: '#38bdf8',
    glow: '0 0 22px rgba(226,232,240,0.95)',
    motif: 'frost',
  },
  vip_frame_8: {
    c1: '#fef08a',
    c2: '#facc15',
    c3: '#b45309',
    glow: '0 0 24px rgba(250,204,21,0.95)',
    motif: 'wings',
  },
  vip_frame_9: {
    c1: '#fda4af',
    c2: '#be123c',
    c3: '#f5c242',
    glow: '0 0 24px rgba(225,29,72,0.92), 0 0 10px rgba(245,194,66,0.9)',
    motif: 'laurel',
  },
  vip_frame_10: {
    c1: '#fef08a',
    c2: '#22d3ee',
    c3: '#f59e0b',
    glow: '0 0 28px rgba(253,224,71,0.98), 0 0 16px rgba(34,211,238,0.9)',
    motif: 'wings',
  },
  vip_frame_super_admin: {
    c1: '#fde047',
    c2: '#10b981',
    c3: '#a855f7',
    glow: '0 0 28px rgba(168,85,247,0.96), 0 0 14px rgba(16,185,129,0.9), 0 0 8px rgba(253,224,71,0.9)',
    motif: 'wings',
  },
};

const MIC_WAVE_COLORS: Record<string, string> = {
  mic_ss_violet: '#c084fc',
  mic_hex_neon: '#38bdf8',
  mic_cyan_arc: '#22d3ee',
  mic_solar_fire: '#f97316',
  mic_gold_orbit: '#f5c242',
};

function RoyalOrnamentalRingSvg({ spec }: { spec: RoyalFrameSpec }) {
  const uid = useId().replace(/:/g, '');
  const gMain = `rfm_${uid}`;
  const gSub = `rfs_${uid}`;

  return (
    <svg
      viewBox="0 0 120 120"
      style={{
        position: 'absolute',
        inset: '-16%',
        width: '132%',
        height: '132%',
        pointerEvents: 'none',
        zIndex: 3,
        overflow: 'visible',
      }}
    >
      <defs>
        <linearGradient id={gMain} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={spec.c1} />
          <stop offset="50%" stopColor={spec.c2} />
          <stop offset="100%" stopColor={spec.c3} />
        </linearGradient>
        <linearGradient id={gSub} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fffbeb" />
          <stop offset="100%" stopColor={spec.c2} />
        </linearGradient>
      </defs>

      {/* Outer Metallic Filigree Ring */}
      <circle
        cx="60"
        cy="60"
        r="49"
        fill="none"
        stroke={`url(#${gMain})`}
        strokeWidth="4.2"
      />
      <circle
        cx="60"
        cy="60"
        r="45.5"
        fill="none"
        stroke={`url(#${gSub})`}
        strokeWidth="1.2"
        strokeDasharray="6 3"
      />

      {/* Motif Specific Multi-Layer Royal Sculpted Wings / Wreath / Imperial Crown */}
      {spec.motif === 'wings' ? (
        <>
          {/* Outer Dual Layered Feathered Wings */}
          <path
            d="M14 66 C-4 50, -4 26, 18 16 C12 30, 14 42, 22 48 C13 45, 7 44, 14 66 Z"
            fill={`url(#${gMain})`}
            stroke="#fffbeb"
            strokeWidth="1.2"
          />
          <path
            d="M18 54 C4 44, 4 29, 19 23 C15 33, 17 41, 22 46 Z"
            fill={`url(#${gSub})`}
            opacity="0.8"
          />
          <path
            d="M106 66 C124 50, 124 26, 102 16 C108 30, 106 42, 98 48 C107 45, 113 44, 106 66 Z"
            fill={`url(#${gMain})`}
            stroke="#fffbeb"
            strokeWidth="1.2"
          />
          <path
            d="M102 54 C116 44, 116 29, 101 23 C105 33, 103 41, 98 46 Z"
            fill={`url(#${gSub})`}
            opacity="0.8"
          />
          {/* Top Grand 5-Peak Crown + Ruby Center Gem */}
          <path d="M40 15 L45 2 L53 10 L60 -2 L67 10 L75 2 L80 15 Z" fill={`url(#${gMain})`} stroke="#fffbeb" strokeWidth="1.2" />
          <circle cx="60" cy="9" r="2.6" fill="#ef4444" stroke="#fff" strokeWidth="0.7" />
          <polygon points="60,102 67,112 60,120 53,112" fill={spec.c1} stroke="#fff" strokeWidth="1" />
        </>
      ) : spec.motif === 'frost' ? (
        <>
          <path d="M43 15 L49 2 L55 9 L60 -2 L65 9 L71 2 L77 15 Z" fill={`url(#${gMain})`} stroke="#fff" strokeWidth="1.2" />
          <polygon points="10,60 1,53 1,67" fill={spec.c1} stroke="#fff" strokeWidth="0.8" />
          <polygon points="110,60 119,53 119,67" fill={spec.c1} stroke="#fff" strokeWidth="0.8" />
          <polygon points="60,118 68,108 60,102 52,108" fill="#bae6fd" stroke="#fff" strokeWidth="1" />
        </>
      ) : spec.motif === 'laurel' || spec.motif === 'crescent' ? (
        <>
          <path
            d="M22 95 C6 76, 6 42, 22 22 C15 43, 18 72, 28 88 Z"
            fill={`url(#${gMain})`}
            stroke="#fef08a"
            strokeWidth="1.1"
          />
          <path
            d="M98 95 C114 76, 114 42, 98 22 C105 43, 102 72, 92 88 Z"
            fill={`url(#${gMain})`}
            stroke="#fef08a"
            strokeWidth="1.1"
          />
          <path d="M45 14 L50 3 L60 -1 L70 3 L75 14 Z" fill={`url(#${gMain})`} stroke="#fffbeb" strokeWidth="1.1" />
          <circle cx="60" cy="110" r="5.5" fill={spec.c1} stroke="#fff" strokeWidth="1.2" />
        </>
      ) : spec.motif === 'rose' ? (
        <>
          <circle cx="18" cy="28" r="7" fill={spec.c2} stroke="#fbcfe8" strokeWidth="1.2" />
          <circle cx="102" cy="28" r="7" fill={spec.c2} stroke="#fbcfe8" strokeWidth="1.2" />
          <path d="M50 13 C50 5, 60 5, 60 10 C60 5, 70 5, 70 13 C70 20, 60 22, 60 22 C60 22, 50 20, 50 13 Z" fill="#ec4899" stroke="#fef08a" strokeWidth="1.2" />
          <circle cx="60" cy="110" r="5" fill="#fde047" stroke="#ec4899" strokeWidth="1" />
        </>
      ) : (
        <>
          <path d="M12 46 L1 34 L18 30 Z" fill={`url(#${gMain})`} stroke="#fff" strokeWidth="0.9" />
          <path d="M108 46 L119 34 L102 30 Z" fill={`url(#${gMain})`} stroke="#fff" strokeWidth="0.9" />
          <polygon points="60,0 69,14 51,14" fill={spec.c1} stroke="#fff" strokeWidth="1.1" />
          <rect x="42" y="106" width="36" height="8" rx="4" fill={`url(#${gMain})`} stroke="#fff" strokeWidth="0.9" />
        </>
      )}
    </svg>
  );
}

export function AvatarDisplay({
  avatarUrl,
  size = 44,
  fallback = '🎧',
  frameId,
  micWaveId,
  isSpeaking = false,
  userLevel,
  shape = 'circle',
  reserveFrameSpace = true,
}: AvatarDisplayProps) {
  const [imgError, setImgError] = useState(false);
  const [imgRetry, setImgRetry] = useState(0);
  const [frameImgErr, setFrameImgErr] = useState(false);
  const [micImgErr, setMicImgErr] = useState(false);

  useEffect(() => {
    setImgError(false);
    setImgRetry(0);
  }, [avatarUrl]);

  useEffect(() => {
    setFrameImgErr(false);
  }, [frameId]);

  useEffect(() => {
    setMicImgErr(false);
  }, [micWaveId]);

  const hasPngFrame = Boolean(frameId && STORE_FRAME_IMAGES.has(frameId) && !frameImgErr);
  const hasPngMicWave = Boolean(micWaveId && STORE_MIC_WAVE_IMAGES.has(micWaveId) && !micImgErr);
  const src = resolveMediaUrl(avatarUrl);
  // Only show ornamental frames when the user actually equipped a Store/VIP frame (never force crowns onto frameless chairs)
  const frameSpec = frameId ? FRAME_STYLES[frameId] : undefined;
  const waveColor = (micWaveId && MIC_WAVE_COLORS[micWaveId]) || '#4eff9f';

  const isSquare = shape === 'square';
  const radiusVal = isSquare ? Math.max(8, Math.round(size * 0.22)) : '50%';
  const defaultPortrait = resolveDefaultPortrait(avatarUrl, fallback);
  const core = isImageAvatar(avatarUrl) && !imgError ? (
    <img
      src={imgRetry > 0 && src.startsWith('http') ? `${src}${src.includes('?') ? '&' : '?'}r=${imgRetry}` : src}
      alt=""
      onError={() => {
        if (imgRetry < 2 && (avatarUrl?.startsWith('/uploads/') || avatarUrl?.startsWith('http'))) {
          window.setTimeout(() => {
            setImgRetry((n) => n + 1);
            setImgError(false);
          }, 3000);
        }
        setImgError(true);
      }}
      style={{
        width: '100%',
        height: '100%',
        borderRadius: radiusVal,
        objectFit: 'cover',
        display: 'block',
      }}
    />
  ) : (
    <img
      src={defaultPortrait}
      alt=""
      style={{
        width: '100%',
        height: '100%',
        borderRadius: radiusVal,
        objectFit: 'cover',
        display: 'block',
      }}
    />
  );

  if (!frameSpec && !micWaveId && !isSpeaking) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: radiusVal,
          overflow: 'hidden',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          background: 'rgba(15, 23, 42, 0.72)',
        }}
      >
        {core}
      </div>
    );
  }

  const showAuraHalo = isSpeaking;
  const clearance = reserveFrameSpace && hasPngFrame ? getFrameClearance(frameId, size) : { top: 0, bottom: 0, side: 0 };

  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        borderRadius: radiusVal,
        boxShadow: frameSpec ? frameSpec.glow : showAuraHalo ? `0 0 12px ${waveColor}55` : undefined,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'visible',
        flexShrink: 0,
        marginTop: clearance.top,
        marginBottom: clearance.bottom,
        marginLeft: clearance.side,
        marginRight: clearance.side,
      }}
    >
      {hasPngMicWave && (isSpeaking || size >= 52) ? (
        <img
          src={`/assets/store/${micWaveId}.png`}
          alt=""
          onError={() => setMicImgErr(true)}
          className="spin-slow"
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            width: Math.round(size * 1.62),
            height: Math.round(size * 1.62),
            marginLeft: -Math.round(size * 0.81),
            marginTop: -Math.round(size * 0.81),
            borderRadius: '50%',
            objectFit: 'contain',
            mixBlendMode: 'screen',
            opacity: isSpeaking ? 0.96 : 0.42,
            pointerEvents: 'none',
            zIndex: 1,
            filter: `drop-shadow(0 0 8px ${waveColor})`,
          }}
        />
      ) : null}

      <div
        className={isSpeaking ? 'aura-breathe-glow' : undefined}
        style={{
          position: 'relative',
          width: hasPngFrame ? Math.round(size * 0.9) : '100%',
          height: hasPngFrame ? Math.round(size * 0.9) : '100%',
          borderRadius: radiusVal,
          overflow: 'hidden',
          background: 'rgba(15, 23, 42, 0.85)',
          zIndex: 2,
        }}
      >
        {core}
      </div>

      {isSpeaking ? (
        <span
          className="mic-wave-ring"
          style={{
            borderColor: waveColor,
            boxShadow: `0 0 12px ${waveColor}`,
            zIndex: 2,
          }}
        />
      ) : null}

      {hasPngFrame ? (
        (() => {
          const lay = (frameId && FRAME_LAYOUT[frameId]) || { scale: 1.85, cyPct: 52 };
          const framePx = Math.round(size * 0.9 * lay.scale);
          return (
            <img
              src={(frameId && YARI_FRAME_URL_MAP[frameId]) || `/assets/store/${frameId}.png`}
              alt=""
              onError={() => setFrameImgErr(true)}
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                width: framePx,
                height: framePx,
                transform: `translate(-50%, -${lay.cyPct}%)`,
                objectFit: 'contain',
                pointerEvents: 'none',
                zIndex: 3,
                filter: `drop-shadow(0 0 6px ${frameSpec?.c2 || '#f5c242'})`,
              }}
            />
          );
        })()
      ) : frameSpec ? (
        <RoyalOrnamentalRingSvg spec={frameSpec} />
      ) : null}
    </div>
  );
}

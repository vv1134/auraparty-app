import { useId } from 'react';
import { resolveMediaUrl } from '../api';

interface AvatarDisplayProps {
  avatarUrl?: string | null;
  size?: number;
  fallback?: string;
  frameId?: string;
  micWaveId?: string;
  isSpeaking?: boolean;
  userLevel?: number;
}

export function isImageAvatar(value?: string | null): boolean {
  if (!value) return false;
  return (
    value.startsWith('/uploads/') ||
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
};

function getLevelRingSpec(userLevel?: number): RoyalFrameSpec | null {
  const lv = Number(userLevel || 0);
  if (lv <= 0) return null;
  if (lv >= 30) {
    return {
      c1: '#fef08a',
      c2: '#f59e0b',
      c3: '#9333ea',
      glow: '0 0 18px rgba(250,204,21,0.85)',
      motif: 'wings',
    };
  }
  if (lv >= 15) {
    return {
      c1: '#bae6fd',
      c2: '#3b82f6',
      c3: '#facc15',
      glow: '0 0 14px rgba(59,130,246,0.75)',
      motif: 'frost',
    };
  }
  if (lv >= 5) {
    return {
      c1: '#a7f3d0',
      c2: '#10b981',
      c3: '#f59e0b',
      glow: '0 0 12px rgba(16,185,129,0.7)',
      motif: 'laurel',
    };
  }
  return {
    c1: '#fde68a',
    c2: '#d97706',
    c3: '#78350f',
    glow: '0 0 8px rgba(217,119,6,0.45)',
    motif: 'crescent',
  };
}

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

      {/* Motif Specific Royal Sculpted Side Wings / Wreath / Tiara */}
      {spec.motif === 'wings' ? (
        <>
          <path
            d="M12 62 C3 48, 3 30, 18 22 C13 34, 15 44, 21 50 C14 46, 8 44, 12 62 Z"
            fill={`url(#${gMain})`}
            stroke="#fffbeb"
            strokeWidth="0.9"
          />
          <path
            d="M108 62 C117 48, 117 30, 102 22 C107 34, 105 44, 99 50 C106 46, 112 44, 108 62 Z"
            fill={`url(#${gMain})`}
            stroke="#fffbeb"
            strokeWidth="0.9"
          />
          <path d="M44 13 L48 3 L55 9 L60 1 L65 9 L72 3 L76 13 Z" fill={`url(#${gMain})`} stroke="#fffbeb" strokeWidth="1" />
          <polygon points="60,104 65,112 60,117 55,112" fill={spec.c1} stroke={spec.c2} strokeWidth="0.9" />
        </>
      ) : spec.motif === 'frost' ? (
        <>
          <path d="M46 13 L51 3 L56 9 L60 0 L64 9 L69 3 L74 13 Z" fill={`url(#${gMain})`} stroke="#fff" strokeWidth="1" />
          <polygon points="10,60 3,55 3,65" fill={spec.c1} />
          <polygon points="110,60 117,55 117,65" fill={spec.c1} />
          <polygon points="60,115 66,107 60,104 54,107" fill="#bae6fd" stroke="#0284c7" strokeWidth="0.9" />
        </>
      ) : spec.motif === 'laurel' || spec.motif === 'crescent' ? (
        <>
          <path
            d="M22 92 C10 76, 10 46, 22 28 C17 45, 19 72, 27 86 Z"
            fill={`url(#${gMain})`}
            stroke="#fef08a"
            strokeWidth="0.8"
          />
          <path
            d="M98 92 C110 76, 110 46, 98 28 C103 45, 101 72, 93 86 Z"
            fill={`url(#${gMain})`}
            stroke="#fef08a"
            strokeWidth="0.8"
          />
          <path d="M47 13 L51 5 L60 2 L69 5 L73 13 Z" fill={`url(#${gMain})`} stroke="#fffbeb" strokeWidth="0.9" />
          <circle cx="60" cy="110" r="4.5" fill={spec.c1} stroke={spec.c3} strokeWidth="1.2" />
        </>
      ) : spec.motif === 'rose' ? (
        <>
          <circle cx="20" cy="30" r="6" fill={spec.c2} stroke="#fbcfe8" strokeWidth="1" />
          <circle cx="100" cy="30" r="6" fill={spec.c2} stroke="#fbcfe8" strokeWidth="1" />
          <path d="M52 12 C52 6, 60 6, 60 10 C60 6, 68 6, 68 12 C68 18, 60 20, 60 20 C60 20, 52 18, 52 12 Z" fill="#ec4899" stroke="#fef08a" strokeWidth="1" />
          <circle cx="60" cy="110" r="4" fill="#fde047" />
        </>
      ) : (
        <>
          <path d="M12 44 L4 34 L16 32 Z" fill={`url(#${gMain})`} />
          <path d="M108 44 L116 34 L104 32 Z" fill={`url(#${gMain})`} />
          <polygon points="60,2 67,13 53,13" fill={spec.c1} stroke="#fff" strokeWidth="0.9" />
          <rect x="44" y="106" width="32" height="7" rx="3.5" fill={`url(#${gMain})`} stroke="#fff" strokeWidth="0.8" />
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
}: AvatarDisplayProps) {
  const src = resolveMediaUrl(avatarUrl);
  const frameSpec = (frameId ? FRAME_STYLES[frameId] : undefined) || getLevelRingSpec(userLevel);
  const waveColor = (micWaveId && MIC_WAVE_COLORS[micWaveId]) || '#4eff9f';

  const core = isImageAvatar(avatarUrl) ? (
    <img
      src={src}
      alt="Profile"
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        objectFit: 'cover',
        display: 'block',
      }}
    />
  ) : (
    <span
      style={{
        fontSize: Math.round(size * 0.54),
        lineHeight: 1,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
      }}
    >
      {avatarUrl || fallback}
    </span>
  );

  if (!frameSpec && !micWaveId && !isSpeaking) {
    return core;
  }

  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        borderRadius: '50%',
        boxShadow: frameSpec ? frameSpec.glow : undefined,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'visible',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: '50%',
          overflow: 'hidden',
          background: 'rgba(15, 23, 42, 0.85)',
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
          }}
        />
      ) : null}

      {frameSpec ? <RoyalOrnamentalRingSvg spec={frameSpec} /> : null}
    </div>
  );
}

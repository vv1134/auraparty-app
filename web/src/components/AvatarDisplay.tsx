import { resolveMediaUrl } from '../api';

interface AvatarDisplayProps {
  avatarUrl?: string | null;
  size?: number;
  fallback?: string;
  frameId?: string;
  micWaveId?: string;
  isSpeaking?: boolean;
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

const FRAME_STYLES: Record<string, { border: string; glow: string; badge: string }> = {
  frame_royal_wings: {
    border: '3px solid #c084fc',
    glow: '0 0 14px rgba(192,132,252,0.9), 0 0 4px #f5c242',
    badge: '🦅',
  },
  frame_frost_crown: {
    border: '3px solid #38bdf8',
    glow: '0 0 14px rgba(56,189,248,0.85)',
    badge: '❄️',
  },
  frame_speed_racer: {
    border: '3px solid #f97316',
    glow: '0 0 12px rgba(249,115,22,0.85)',
    badge: '🏎️',
  },
  frame_crescent_eid: {
    border: '3px solid #34d399',
    glow: '0 0 12px rgba(52,211,153,0.85)',
    badge: '🌙',
  },
  frame_golden_laurel: {
    border: '3px solid #f5c242',
    glow: '0 0 12px rgba(245,194,66,0.9)',
    badge: '👑',
  },
  frame_cyber_matrix: {
    border: '2.5px solid #22d3ee',
    glow: '0 0 12px rgba(34,211,238,0.85)',
    badge: '💠',
  },
  frame_love_rose: {
    border: '3px solid #f472b6',
    glow: '0 0 12px rgba(244,114,182,0.85)',
    badge: '💖',
  },
};

const MIC_WAVE_COLORS: Record<string, string> = {
  mic_ss_violet: '#c084fc',
  mic_hex_neon: '#38bdf8',
  mic_cyan_arc: '#22d3ee',
  mic_solar_fire: '#f97316',
  mic_gold_orbit: '#f5c242',
};

export function AvatarDisplay({
  avatarUrl,
  size = 44,
  fallback = '🎧',
  frameId,
  micWaveId,
  isSpeaking = false,
}: AvatarDisplayProps) {
  const src = resolveMediaUrl(avatarUrl);
  const frameStyle = frameId ? FRAME_STYLES[frameId] : undefined;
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
        fontSize: Math.round(size * 0.56),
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

  if (!frameStyle && !micWaveId && !isSpeaking) {
    return core;
  }

  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        borderRadius: '50%',
        border: frameStyle ? frameStyle.border : undefined,
        boxShadow: frameStyle ? frameStyle.glow : undefined,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'visible',
        flexShrink: 0,
      }}
    >
      <div style={{ width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden' }}>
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

      {frameStyle ? (
        <span
          style={{
            position: 'absolute',
            top: -5,
            right: -5,
            fontSize: Math.max(10, Math.round(size * 0.28)),
            filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.8))',
            pointerEvents: 'none',
          }}
        >
          {frameStyle.badge}
        </span>
      ) : null}
    </div>
  );
}

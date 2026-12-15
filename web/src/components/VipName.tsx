import React from 'react';

export interface VipNameVisual {
  background?: string;
  color: string;
  glow: string;
  animated: boolean;
  pillText?: string;
  pillBg?: string;
}

export function isAuraInfinity(role?: string, uid?: string): boolean {
  return role === 'super_admin' || String(uid || '') === '100';
}

export function formatUserLevelBadge(level = 1, role = 'user', uid = ''): string {
  if (isAuraInfinity(role, uid)) return 'AURA ∞';
  return `Lv.${level || 1}`;
}

export function formatUserVipBadge(vipLevel = 0, role = 'user', uid = ''): string {
  if (isAuraInfinity(role, uid)) return 'VIP ∞';
  return `VIP ${vipLevel || 0}`;
}

export function getVipNameVisual(vipLevel = 0, role = 'user', uid = ''): VipNameVisual {
  const isSuper = role === 'super_admin' || String(uid) === '100';
  if (isSuper) {
    return {
      background: 'linear-gradient(90deg, #fde047 0%, #6ee7b7 28%, #c084fc 58%, #fb7185 82%, #fde047 100%)',
      color: '#fde047',
      glow: 'drop-shadow(0 0 8px rgba(253,224,71,0.55))',
      animated: true,
      pillText: 'OVERLORD',
      pillBg: 'linear-gradient(135deg, #064e3b, #6b21a8, #b45309)',
    };
  }
  const lv = Number(vipLevel || 0);
  if (lv >= 10) {
    return {
      background: 'linear-gradient(90deg, #fde047 0%, #67e8f9 33%, #f472b6 66%, #fde047 100%)',
      color: '#fde047',
      glow: 'drop-shadow(0 0 8px rgba(253,224,71,0.58))',
      animated: true,
    };
  }
  if (lv === 9) {
    return {
      background: 'linear-gradient(90deg, #fb7185 0%, #fde047 50%, #be123c 100%)',
      color: '#fda4af',
      glow: 'drop-shadow(0 0 6px rgba(251,113,133,0.55))',
      animated: true,
    };
  }
  if (lv === 8) {
    return {
      background: 'linear-gradient(90deg, #fef08a 0%, #f59e0b 50%, #fde047 100%)',
      color: '#facc15',
      glow: 'drop-shadow(0 0 6px rgba(250,204,21,0.52))',
      animated: true,
    };
  }
  if (lv === 7) {
    return {
      background: 'linear-gradient(90deg, #ffffff 0%, #bae6fd 50%, #e2e8f0 100%)',
      color: '#f8fafc',
      glow: 'drop-shadow(0 0 6px rgba(186,230,253,0.48))',
      animated: true,
    };
  }
  if (lv === 6) {
    return {
      background: 'linear-gradient(90deg, #fecdd3 0%, #f43f5e 52%, #fb923c 100%)',
      color: '#fda4af',
      glow: 'drop-shadow(0 0 5px rgba(244,63,94,0.45))',
      animated: true,
    };
  }
  if (lv === 5) {
    return {
      background: 'linear-gradient(90deg, #f5d0fe 0%, #c084fc 50%, #f472b6 100%)',
      color: '#e879f9',
      glow: 'drop-shadow(0 0 5px rgba(192,132,252,0.48))',
      animated: false,
    };
  }
  if (lv === 4) {
    return {
      background: 'linear-gradient(90deg, #bae6fd 0%, #38bdf8 55%, #818cf8 100%)',
      color: '#7dd3fc',
      glow: 'drop-shadow(0 0 5px rgba(56,189,248,0.42))',
      animated: false,
    };
  }
  if (lv === 3) {
    return {
      background: 'linear-gradient(90deg, #a7f3d0 0%, #10b981 55%, #fde047 100%)',
      color: '#6ee7b7',
      glow: 'drop-shadow(0 0 5px rgba(16,185,129,0.42))',
      animated: false,
    };
  }
  if (lv === 2) {
    return {
      background: 'linear-gradient(90deg, #f8fafc 0%, #cbd5e1 55%, #93c5fd 100%)',
      color: '#e2e8f0',
      glow: 'drop-shadow(0 0 4px rgba(203,213,225,0.4))',
      animated: false,
    };
  }
  if (lv === 1) {
    return {
      background: 'linear-gradient(90deg, #fde68a 0%, #d97706 55%, #fb923c 100%)',
      color: '#fbbf24',
      glow: 'drop-shadow(0 0 4px rgba(217,119,6,0.4))',
      animated: false,
    };
  }
  return { color: 'inherit', glow: 'none', animated: false };
}

interface VipNameProps {
  name?: string | null;
  vipLevel?: number;
  role?: string;
  uid?: string;
  fallback?: string;
  showBadge?: boolean;
  style?: React.CSSProperties;
}

export function VipName({
  name,
  vipLevel = 0,
  role = 'user',
  uid = '',
  fallback = 'Guest',
  showBadge = false,
  style,
}: VipNameProps) {
  const display = name || fallback;
  const vis = getVipNameVisual(vipLevel, role, uid);

  if (!vis.background) {
    return <span style={style}>{display}</span>;
  }

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%', verticalAlign: 'bottom' }}>
      <span
        className={vis.animated ? 'vip-name-shimmer' : undefined}
        style={{
          backgroundImage: vis.background,
          backgroundSize: vis.animated ? '200% auto' : '100% auto',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          color: vis.color,
          filter: vis.glow,
          fontWeight: 700,
          letterSpacing: '-0.01em',
          ...style,
        }}
      >
        {display}
      </span>
      {showBadge && vis.pillText ? (
        <span
          style={{
            background: vis.pillBg,
            border: '1px solid #fde047',
            color: '#fef08a',
            fontSize: 9,
            fontWeight: 700,
            padding: '2px 7px',
            borderRadius: 999,
            letterSpacing: 0.4,
            flexShrink: 0,
            WebkitTextFillColor: '#fef08a',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <img src="/assets/ui/icon_medallion_vip.png" alt="" style={{ width: 12, height: 12, objectFit: 'contain' }} />
          {vis.pillText}
        </span>
      ) : null}
    </span>
  );
}

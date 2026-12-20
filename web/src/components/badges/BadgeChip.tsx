import { useId, useState } from 'react';

const BADGE_PNG_MAP: Record<string, string> = {
  super_admin: '/assets/store/badge_super_admin.png',
  official_admin: '/assets/store/badge_official_admin.png',
  official: '/assets/store/badge_official_admin.png',
  super_merchant: '/assets/store/badge_merchant.png',
  merchant: '/assets/store/badge_merchant.png',
  gamer_ultimate: '/assets/store/badge_gamer_ultimate.png',
  gamer_master: '/assets/store/badge_gamer_ultimate.png',
  gamer_pro: '/assets/store/badge_gamer_ultimate.png',
  active_600: '/assets/store/badge_aura_legend.png',
  vip_partner: '/assets/store/badge_aura_legend.png',
  official_host: '/assets/store/badge_aura_legend.png',
  yari_svip_9: '/assets/yari/svip/svip_9.png',
  yari_royal_crown: '/assets/yari/badges/yari_crown_0.png',
  yari_cp_eternal: '/assets/yari/badges/yari_cp_badge.png',
};

interface BadgeMeta {
  label: string;
  primary: string;
  secondary: string;
  text: string;
  symbol: 'crown' | 'shield' | 'wing' | 'coin' | 'mic' | 'star' | 'gem';
}

const BADGE_META: Record<string, BadgeMeta> = {
  super_admin: {
    label: 'SUPER ADMIN',
    primary: '#7e22ce',
    secondary: '#facc15',
    text: '#fef08a',
    symbol: 'crown',
  },
  official_admin: {
    label: 'OFFICIAL ADMIN',
    primary: '#059669',
    secondary: '#fde047',
    text: '#ecfdf5',
    symbol: 'shield',
  },
  official: {
    label: 'OFFICIAL',
    primary: '#0284c7',
    secondary: '#bae6fd',
    text: '#f0f9ff',
    symbol: 'wing',
  },
  super_merchant: {
    label: 'SUPER MERCHANT',
    primary: '#d97706',
    secondary: '#fffbeb',
    text: '#fef3c7',
    symbol: 'crown',
  },
  merchant: {
    label: 'MERCHANT',
    primary: '#b45309',
    secondary: '#fde047',
    text: '#fefce8',
    symbol: 'coin',
  },
  official_host: {
    label: 'HOST PRO',
    primary: '#be185d',
    secondary: '#fbcfe8',
    text: '#fdf2f8',
    symbol: 'mic',
  },
  vip_partner: {
    label: 'PARTNER',
    primary: '#9333ea',
    secondary: '#f9a8d4',
    text: '#faf5ff',
    symbol: 'gem',
  },
  active_30: {
    label: 'STAR 30m',
    primary: '#0d9488',
    secondary: '#6ee7b7',
    text: '#f0fdfa',
    symbol: 'star',
  },
  active_180: {
    label: 'OWL 3h',
    primary: '#2563eb',
    secondary: '#93c5fd',
    text: '#eff6ff',
    symbol: 'star',
  },
  active_600: {
    label: 'LEGEND 10h',
    primary: '#ca8a04',
    secondary: '#fef08a',
    text: '#fefce8',
    symbol: 'crown',
  },
  gamer_noob: {
    label: 'NOOB GAMER',
    primary: '#059669',
    secondary: '#6ee7b7',
    text: '#ecfdf5',
    symbol: 'star',
  },
  gamer_pro: {
    label: 'PRO GAMER',
    primary: '#0284c7',
    secondary: '#7dd3fc',
    text: '#f0f9ff',
    symbol: 'wing',
  },
  gamer_master: {
    label: 'STRATEGIST',
    primary: '#7e22ce',
    secondary: '#e9d5ff',
    text: '#faf5ff',
    symbol: 'gem',
  },
  gamer_ultimate: {
    label: 'ULTIMATE GAMER',
    primary: '#b45309',
    secondary: '#fef08a',
    text: '#fffbeb',
    symbol: 'crown',
  },
  yari_svip_9: {
    label: 'YARI SVIP 9',
    primary: '#b45309',
    secondary: '#fde047',
    text: '#fef08a',
    symbol: 'crown',
  },
  yari_royal_crown: {
    label: 'YARI CROWN #1',
    primary: '#d97706',
    secondary: '#fef08a',
    text: '#fffbeb',
    symbol: 'crown',
  },
  yari_cp_eternal: {
    label: 'ETERNAL CP',
    primary: '#be185d',
    secondary: '#fbcfe8',
    text: '#fdf2f8',
    symbol: 'gem',
  },
};

export function BadgeCrestSvg({ badgeId, size = 18 }: { badgeId: string; size?: number }) {
  const uid = useId().replace(/:/g, '');
  const [err, setErr] = useState(false);
  const pngSrc = BADGE_PNG_MAP[badgeId];
  if (pngSrc && !err) {
    return (
      <img
        src={pngSrc}
        alt=""
        onError={() => setErr(true)}
        style={{
          width: Math.round(size * 1.15),
          height: Math.round(size * 1.15),
          objectFit: 'contain',
          display: 'inline-block',
          flexShrink: 0,
        }}
      />
    );
  }
  const meta = BADGE_META[badgeId] || BADGE_META.official;

  return (
    <svg width={size} height={size} viewBox="0 0 28 28" style={{ display: 'inline-block', flexShrink: 0 }}>
      <defs>
        <linearGradient id={`bg_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={meta.secondary} />
          <stop offset="55%" stopColor={meta.primary} />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
      </defs>
      <path
        d="M14 2L24 6V14C24 20.5 19.5 24.8 14 26.5C8.5 24.8 4 20.5 4 14V6L14 2Z"
        fill={`url(#bg_${uid})`}
        stroke={meta.secondary}
        strokeWidth="1.6"
      />
      {meta.symbol === 'crown' ? (
        <path d="M8 17L9.5 11L14 14L18.5 11L20 17Z" fill="#fffbeb" />
      ) : meta.symbol === 'coin' ? (
        <>
          <circle cx="14" cy="14" r="5.5" fill="#facc15" stroke="#fff" strokeWidth="1.2" />
          <path d="M14 10.5V17.5M11.5 14H16.5" stroke="#78350f" strokeWidth="1.4" strokeLinecap="round" />
        </>
      ) : meta.symbol === 'wing' ? (
        <path d="M7 15C10 11 14 11 14 11C14 11 18 11 21 15C17 16 14 19 14 19C14 19 11 16 7 15Z" fill="#fff" />
      ) : meta.symbol === 'mic' ? (
        <>
          <rect x="12" y="9" width="4" height="7" rx="2" fill="#fff" />
          <path d="M10 14C10 16.5 18 16.5 18 14M14 17.5V20" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
        </>
      ) : meta.symbol === 'gem' ? (
        <polygon points="14,8 19,13 14,20 9,13" fill="#fff" />
      ) : (
        <polygon
          points="14,8 15.8,12 20,12.5 16.8,15.3 17.8,19.5 14,17.2 10.2,19.5 11.2,15.3 8,12.5 12.2,12"
          fill="#fffbeb"
        />
      )}
    </svg>
  );
}

export function BadgeChip({ badgeId, compact = false }: { badgeId?: string; compact?: boolean }) {
  if (!badgeId) return null;
  const meta = BADGE_META[badgeId];
  if (!meta) return null;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: compact ? 3 : 4,
        padding: compact ? '1px 6px' : '2px 8px',
        borderRadius: 999,
        background: `linear-gradient(135deg, ${meta.primary}, #0b1120)`,
        border: `1px solid ${meta.secondary}`,
        boxShadow: `0 0 10px ${meta.primary}66`,
        color: meta.text,
        fontSize: compact ? 8 : 9,
        fontWeight: 900,
        letterSpacing: 0.3,
        lineHeight: 1.2,
        whiteSpace: 'nowrap',
      }}
    >
      <BadgeCrestSvg badgeId={badgeId} size={compact ? 12 : 14} />
      <span>{meta.label}</span>
    </span>
  );
}

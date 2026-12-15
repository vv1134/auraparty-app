import { useId } from 'react';
import { MultiplayerGameType } from './MultiplayerLobby';

const MULTIPLAYER_COVER_IMAGES: Record<MultiplayerGameType, string> = {
  ludo: '/assets/games/ludo_board_hd.jpg',
  carrom: '/assets/games/carrom_board_hd.jpg',
  cards: '/assets/art/game_cards.png',
  ttt: '/assets/art/game_ttt.png',
  roulette: '/assets/art/game_roulette.jpg',
};

/**
 * Custom Gemini Studio Cover Art for all 4 Multiplayer Arena Games.
 */
export function GameCoverArt({ gameType, height = 84 }: { gameType: MultiplayerGameType; height?: number }) {
  const coverSrc = MULTIPLAYER_COVER_IMAGES[gameType];

  if (coverSrc) {
    return (
      <div
        style={{
          position: 'relative',
          width: '100%',
          height,
          overflow: 'hidden',
          background: '#0f172a',
        }}
      >
        <img
          src={coverSrc}
          alt={gameType}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(10,14,28,0.12) 0%, rgba(10,14,28,0.08) 55%, rgba(10,14,28,0.72) 100%)',
            pointerEvents: 'none',
          }}
        />
      </div>
    );
  }

  const uid = useId().replace(/:/g, '');

  if (gameType === 'ludo') {
    return (
      <svg viewBox="0 0 200 110" style={{ width: '100%', height, display: 'block' }}>
        <defs>
          <linearGradient id={`lg_${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#065f46" />
            <stop offset="55%" stopColor="#047857" />
            <stop offset="100%" stopColor="#022c22" />
          </linearGradient>
        </defs>
        <rect width="200" height="110" fill={`url(#lg_${uid})`} />
        {/* Perspective Ludo Board Preview */}
        <g transform="translate(102, 10) rotate(8)">
          <rect width="84" height="84" rx="10" fill="#fef3c7" stroke="#f59e0b" strokeWidth="3" />
          <rect x="4" y="4" width="32" height="32" rx="5" fill="#dc2626" />
          <rect x="48" y="4" width="32" height="32" rx="5" fill="#10b981" />
          <rect x="4" y="48" width="32" height="32" rx="5" fill="#2563eb" />
          <rect x="48" y="48" width="32" height="32" rx="5" fill="#eab308" />
          <polygon points="36,36 48,36 42,42" fill="#10b981" />
          <polygon points="48,36 48,48 42,42" fill="#eab308" />
          <polygon points="36,48 48,48 42,42" fill="#2563eb" />
          <polygon points="36,36 36,48 42,42" fill="#dc2626" />
        </g>
        {/* 3D Ivory Die + Crimson Pawn */}
        <g transform="translate(122, 54) rotate(-14)">
          <rect width="34" height="34" rx="8" fill="#fffbeb" stroke="#f59e0b" strokeWidth="2.5" />
          <circle cx="10" cy="10" r="3" fill="#b91c1c" />
          <circle cx="24" cy="10" r="3" fill="#b91c1c" />
          <circle cx="17" cy="17" r="3" fill="#b91c1c" />
          <circle cx="10" cy="24" r="3" fill="#b91c1c" />
          <circle cx="24" cy="24" r="3" fill="#b91c1c" />
        </g>
        <circle cx="168" cy="70" r="14" fill="#ef4444" stroke="#fde047" strokeWidth="2.5" />
        <circle cx="164" cy="65" r="4" fill="#fff" opacity="0.65" />
      </svg>
    );
  }

  if (gameType === 'carrom') {
    return (
      <svg viewBox="0 0 200 110" style={{ width: '100%', height, display: 'block' }}>
        <defs>
          <linearGradient id={`cg_${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#78350f" />
            <stop offset="60%" stopColor="#451a03" />
            <stop offset="100%" stopColor="#1c0a00" />
          </linearGradient>
        </defs>
        <rect width="200" height="110" fill={`url(#cg_${uid})`} />
        <rect x="96" y="10" width="90" height="90" rx="12" fill="#5c280b" stroke="#f59e0b" strokeWidth="2.5" />
        <rect x="104" y="18" width="74" height="74" rx="4" fill="#f5e7c6" />
        <circle cx="110" cy="24" r="5" fill="#090d16" />
        <circle cx="172" cy="24" r="5" fill="#090d16" />
        <circle cx="110" cy="86" r="5" fill="#090d16" />
        <circle cx="172" cy="86" r="5" fill="#090d16" />
        <circle cx="141" cy="55" r="18" fill="none" stroke="#b45309" strokeWidth="1.2" opacity="0.6" />
        <circle cx="141" cy="55" r="7" fill="#dc2626" stroke="#fde047" strokeWidth="1.5" />
        <circle cx="131" cy="49" r="5.5" fill="#fef3c7" stroke="#92400e" strokeWidth="1.2" />
        <circle cx="151" cy="49" r="5.5" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.2" />
        <circle cx="141" cy="79" r="8" fill="#eab308" stroke="#fff" strokeWidth="1.5" />
      </svg>
    );
  }

  if (gameType === 'cards') {
    return (
      <svg viewBox="0 0 200 110" style={{ width: '100%', height, display: 'block' }}>
        <defs>
          <linearGradient id={`ug_${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#991b1b" />
            <stop offset="55%" stopColor="#581c87" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>
        <rect width="200" height="110" fill={`url(#ug_${uid})`} />
        <g transform="translate(106, 20) rotate(-14)">
          <rect width="42" height="62" rx="7" fill="#dc2626" stroke="#fff" strokeWidth="2" />
          <ellipse cx="21" cy="31" rx="14" ry="22" transform="rotate(20 21 31)" fill="rgba(255,255,255,0.22)" />
          <text x="21" y="38" textAnchor="middle" fill="#fff" fontSize="20" fontWeight="900">7</text>
        </g>
        <g transform="translate(128, 14) rotate(4)">
          <rect width="44" height="64" rx="7" fill="#059669" stroke="#fde047" strokeWidth="2.5" />
          <ellipse cx="22" cy="32" rx="15" ry="23" transform="rotate(20 22 32)" fill="rgba(255,255,255,0.24)" />
          <text x="22" y="39" textAnchor="middle" fill="#fef08a" fontSize="18" fontWeight="900">+2</text>
        </g>
        <g transform="translate(150, 26) rotate(20)">
          <rect width="40" height="60" rx="7" fill="#1e293b" stroke="#38bdf8" strokeWidth="2" />
          <circle cx="20" cy="30" r="11" fill="#f59e0b" />
          <path d="M20 19 A11 11 0 0 1 31 30 L20 30 Z" fill="#ef4444" />
          <path d="M20 30 L31 30 A11 11 0 0 1 20 41 Z" fill="#10b981" />
          <path d="M20 30 L20 41 A11 11 0 0 1 9 30 Z" fill="#3b82f6" />
        </g>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 200 110" style={{ width: '100%', height, display: 'block' }}>
      <defs>
        <linearGradient id={`tg_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1e3a8a" />
          <stop offset="55%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#064e3b" />
        </linearGradient>
      </defs>
      <rect width="200" height="110" fill={`url(#tg_${uid})`} />
      <g transform="translate(110, 16)">
        <rect width="74" height="74" rx="10" fill="rgba(15,23,42,0.85)" stroke="#f59e0b" strokeWidth="2" />
        <line x1="25" y1="6" x2="25" y2="68" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
        <line x1="49" y1="6" x2="49" y2="68" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
        <line x1="6" y1="25" x2="68" y2="25" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
        <line x1="6" y1="49" x2="68" y2="49" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
        <path d="M9 9 L20 20 M20 9 L9 20" stroke="#fde047" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M32 32 L42 42 M42 32 L32 42" stroke="#fde047" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M55 55 L65 65 M65 55 L55 65" stroke="#fde047" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="60" cy="14" r="6" fill="none" stroke="#34d399" strokeWidth="3" />
        <circle cx="14" cy="60" r="6" fill="none" stroke="#34d399" strokeWidth="3" />
        <line x1="8" y1="8" x2="66" y2="66" stroke="#facc15" strokeWidth="2.5" opacity="0.85" />
      </g>
    </svg>
  );
}

/**
 * Glossy 3D Ivory Ludo Dice SVG with rounded pip wells.
 */
export function LudoDiceSvg({ value, rolling = false, size = 38 }: { value: number; rolling?: boolean; size?: number }) {
  const pips: Record<number, Array<[number, number]>> = {
    1: [[18, 18]],
    2: [[10, 10], [26, 26]],
    3: [[10, 10], [18, 18], [26, 26]],
    4: [[10, 10], [26, 10], [10, 26], [26, 26]],
    5: [[10, 10], [26, 10], [18, 18], [10, 26], [26, 26]],
    6: [[10, 9], [26, 9], [10, 18], [26, 18], [10, 27], [26, 27]],
  };
  const coords = pips[Math.min(6, Math.max(1, value || 6))] || pips[6];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      className={rolling ? 'dice-tumbling' : ''}
      style={{ filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.45))', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id="ludoDieGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#fde68a" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="32" height="32" rx="8" fill="url(#ludoDieGrad)" stroke="#d97706" strokeWidth="2.2" />
      {coords.map(([cx, cy], idx) => (
        <circle key={idx} cx={cx} cy={cy} r={value === 1 ? 4 : 2.8} fill={value === 1 ? '#dc2626' : '#1e293b'} />
      ))}
    </svg>
  );
}

/**
 * Glossy 3D Ludo Teardrop Pawn Token SVG.
 */
export function LudoPawnSvg({ color, movable }: { color: string; movable?: boolean }) {
  const fills: Record<string, [string, string]> = {
    red: ['#f87171', '#991b1b'],
    green: ['#34d399', '#065f46'],
    yellow: ['#fde047', '#b45309'],
    blue: ['#60a5fa', '#1e40af'],
  };
  const [light, dark] = fills[color] || fills.red;
  return (
    <svg
      width={movable ? 19 : 15}
      height={movable ? 19 : 15}
      viewBox="0 0 24 24"
      style={{ filter: movable ? 'drop-shadow(0 0 4px #fde047)' : 'drop-shadow(0 1px 2px rgba(0,0,0,0.6))' }}
    >
      <ellipse cx="12" cy="19.5" rx="7" ry="2.8" fill={dark} stroke="#fef08a" strokeWidth="1.2" />
      <path d="M7 18 C7 13, 10 10, 12 4 C14 10, 17 13, 17 18 Z" fill={dark} />
      <circle cx="12" cy="9" r="5" fill={light} stroke="#fff" strokeWidth="1.4" />
      <circle cx="10.2" cy="7.5" r="1.6" fill="#fff" opacity="0.7" />
    </svg>
  );
}

/**
 * Neon Royal Tic-Tac-Toe X (Golden Sword Crest) & O (Emerald Halo Ring) SVGs.
 */
export function TttSymbolSvg({ mark, size = 44 }: { mark: 'X' | 'O' | null; size?: number }) {
  if (!mark) return null;
  if (mark === 'X') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" style={{ filter: 'drop-shadow(0 0 8px rgba(250,204,21,0.7))' }}>
        <defs>
          <linearGradient id="tttX" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>
        </defs>
        <path d="M11 11 L37 37 M37 11 L11 37" stroke="url(#tttX)" strokeWidth="6.5" strokeLinecap="round" />
        <circle cx="24" cy="24" r="4" fill="#fff" opacity="0.8" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" style={{ filter: 'drop-shadow(0 0 8px rgba(52,211,153,0.75))' }}>
      <defs>
        <linearGradient id="tttO" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6ee7b7" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="14" fill="none" stroke="url(#tttO)" strokeWidth="6.2" />
      <circle cx="24" cy="24" r="8" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
    </svg>
  );
}

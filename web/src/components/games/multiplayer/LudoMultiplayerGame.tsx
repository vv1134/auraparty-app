import { useEffect, useState } from 'react';
import { playGameFx } from '../../../utils/soundFx';
import { LudoDiceSvg, LudoPawnSvg } from './MultiplayerGameArt';

interface LudoMultiplayerGameProps {
  tableId: string;
  players: Array<{ id: string; name: string; avatarUrl?: string; isBot?: boolean }>;
  currentUserId: string;
  state: {
    tokens: number[][];
    colors: string[];
    phase: 'roll' | 'move';
    dice: number | null;
    lastDice: number | null;
    turnIndex: number;
    lastEvent?: string;
  };
  disabled?: boolean;
  onAction: (action: string, payload?: Record<string, unknown>) => Promise<void>;
}

const COLOR_HEX: Record<string, { bg: string; glow: string }> = {
  red: { bg: '#dc2626', glow: '#f87171' },
  green: { bg: '#059669', glow: '#34d399' },
  yellow: { bg: '#d97706', glow: '#facc15' },
  blue: { bg: '#2563eb', glow: '#60a5fa' },
};

// Exact cell centers (%) measured on the 13x13 (5 + 3 + 5) Baroque Ludo board asset
const GRID_PCT = [5.03, 12.35, 19.68, 27.0, 34.33, 42.0, 49.95, 57.9, 65.59, 72.93, 80.27, 87.62, 94.96];

// 44-tile clockwise outer perimeter [rowIdx, colIdx] in 0..12 grid
const PERIM_44: Array<[number, number]> = [
  // Seat 0 (Red TL) arm -> Top-Left
  [5, 1], [5, 2], [5, 3], [5, 4],
  [4, 5], [3, 5], [2, 5], [1, 5], [0, 5],
  [0, 6], [0, 7],
  // Seat 1 (Green TR) arm -> Top-Right
  [1, 7], [2, 7], [3, 7], [4, 7],
  [5, 8], [5, 9], [5, 10], [5, 11], [5, 12],
  [6, 12], [7, 12],
  // Seat 2 (Blue BR) arm -> Bottom-Right
  [7, 11], [7, 10], [7, 9], [7, 8],
  [8, 7], [9, 7], [10, 7], [11, 7], [12, 7],
  [12, 6], [12, 5],
  // Seat 3 (Yellow BL) arm -> Bottom-Left
  [11, 5], [10, 5], [9, 5], [8, 5],
  [7, 4], [7, 3], [7, 2], [7, 1], [7, 0],
  [6, 0], [5, 0],
];

const LOCAL_QUADRANT_POS = [0, 0.85, 1.7, 2.55, 3.4, 4.25, 5.1, 6.0, 6.9, 7.8, 8.7, 9.45, 10.15];

// Exact 4 home lanes [rowFrac, colFrac] on the 13x13 Baroque grid (steps 51..56)
const HOME_LANES: Array<Array<[number, number]>> = [
  [[6, 1], [6, 2], [6, 3], [6, 4], [6, 4.65], [6, 5.2]],
  [[1, 6], [2, 6], [3, 6], [4, 6], [4.65, 6], [5.2, 6]],
  [[6, 11], [6, 10], [6, 9], [6, 8], [6, 7.35], [6, 6.8]],
  [[11, 6], [10, 6], [9, 6], [8, 6], [7.35, 6], [6.8, 6]],
];

const FINISH_CENTER_PCT: Array<[number, number]> = [
  [49.95, 43.2], // Red left triangle
  [43.2, 49.95], // Green top triangle
  [49.95, 56.7], // Blue right triangle
  [56.7, 49.95], // Yellow bottom triangle
];

// Exact circular filigree yard docks [topPct, leftPct] matching ludo_board_hd.jpg
const YARD_DOCK_PCT: Array<Array<[number, number]>> = [
  [[12.55, 12.55], [12.55, 25.73], [25.73, 12.55], [25.73, 25.73]],
  [[12.55, 73.29], [12.55, 86.47], [25.73, 73.29], [25.73, 86.47]],
  [[73.29, 73.29], [73.29, 86.47], [86.47, 73.29], [86.47, 86.47]],
  [[73.29, 12.55], [73.29, 25.73], [86.47, 12.55], [86.47, 25.73]],
];

function gridCoordToPct(val: number): number {
  const clamped = Math.max(0, Math.min(12, val));
  const lo = Math.floor(clamped);
  const hi = Math.min(12, lo + 1);
  const t = clamped - lo;
  return GRID_PCT[lo] + (GRID_PCT[hi] - GRID_PCT[lo]) * t;
}

function getTokenCenterPct(seatIdx: number, tokenIdx: number, step: number): [number, number] {
  const s = seatIdx % 4;
  if (step < 0) return YARD_DOCK_PCT[s][tokenIdx % 4];
  if (step <= 50) {
    // Map server 0..50 across 4 quadrants (13 steps each -> 11 perimeter tiles each)
    const startPerim = s * 11;
    const quadrant = Math.floor(step / 13);
    const local = step % 13;
    const pFloat = (startPerim + quadrant * 11 + LOCAL_QUADRANT_POS[local]) % 44;
    const i0 = Math.floor(pFloat) % 44;
    const i1 = (i0 + 1) % 44;
    const frac = pFloat - Math.floor(pFloat);
    const [r0, c0] = PERIM_44[i0];
    const [r1, c1] = PERIM_44[i1];
    // Interpolate along straight axis smoothly; snap if turning corner
    const r = Math.abs(r1 - r0) <= 1 ? r0 + (r1 - r0) * frac : r0;
    const c = Math.abs(c1 - c0) <= 1 ? c0 + (c1 - c0) * frac : c0;
    return [gridCoordToPct(r), gridCoordToPct(c)];
  }
  if (step <= 56) {
    const [r, c] = HOME_LANES[s][Math.min(5, step - 51)];
    return [gridCoordToPct(r), gridCoordToPct(c)];
  }
  return FINISH_CENTER_PCT[s];
}

export function LudoMultiplayerGame({ tableId, players, currentUserId, state, disabled, onAction }: LudoMultiplayerGameProps) {
  const [rollingAnim, setRollingAnim] = useState(false);
  const mySeat = players.findIndex((p) => p.id === currentUserId);
  const isMyTurn = !disabled && mySeat >= 0 && mySeat === state.turnIndex;

  useEffect(() => {
    const onLive = (ev: Event) => {
      const d = (ev as CustomEvent).detail;
      if (d?.tableId === tableId && d?.event?.kind === 'ludo_rolling') {
        setRollingAnim(true);
        playGameFx('dice');
        window.setTimeout(() => setRollingAnim(false), 600);
      }
    };
    window.addEventListener('auraparty_mp_live', onLive);
    return () => window.removeEventListener('auraparty_mp_live', onLive);
  }, [tableId]);

  const canMoveToken = (seatIdx: number, tokenIdx: number) => {
    if (!isMyTurn || seatIdx !== mySeat || state.phase !== 'move' || !state.dice) return false;
    const pos = state.tokens[seatIdx][tokenIdx];
    return (pos === -1 && state.dice === 6) || (pos >= 0 && pos + state.dice <= 57);
  };

  // Group overlapping tokens at exact same tile/socket for crisp fan offset
  const coordBuckets = new Map<string, Array<{ seatIdx: number; tokenIdx: number; color: string; topPct: number; leftPct: number; movable: boolean }>>();
  (state.tokens || []).forEach((arr, seatIdx) => {
    const color = state.colors?.[seatIdx] || 'red';
    arr.forEach((step, tokenIdx) => {
      const [topPct, leftPct] = getTokenCenterPct(seatIdx, tokenIdx, step);
      const key = `${topPct.toFixed(1)},${leftPct.toFixed(1)}`;
      const list = coordBuckets.get(key) || [];
      list.push({ seatIdx, tokenIdx, color, topPct, leftPct, movable: canMoveToken(seatIdx, tokenIdx) });
      coordBuckets.set(key, list);
    });
  });

  const currentDice = state.dice || state.lastDice || 6;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      {/* Active Player Badges */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', width: '100%' }}>
        {players.map((p, idx) => {
          const active = idx === state.turnIndex;
          const col = COLOR_HEX[state.colors?.[idx] || 'red'];
          const homeCount = (state.tokens?.[idx] || []).filter((t) => t === 57).length;
          return (
            <div
              key={p.id}
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                background: active ? col.bg : 'rgba(255,255,255,0.08)',
                border: active ? `1.5px solid #fde047` : '1px solid rgba(255,255,255,0.14)',
                boxShadow: active ? `0 0 12px ${col.glow}` : undefined,
                fontSize: 10,
                fontWeight: 800,
                color: '#fff',
              }}
            >
              {active ? '🎲 ' : ''}
              {p.name} ({homeCount}/4 👑)
            </div>
          );
        })}
      </div>

      {/* 1024px Rosewood & Jewel Ludo Board Image + Crisp Pawn Overlay */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 340,
          aspectRatio: '1 / 1',
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: '0 14px 34px rgba(0,0,0,0.75)',
          border: '2px solid #eab308',
        }}
      >
        <img
          src="/assets/games/ludo_board_hd.jpg"
          alt="Royal Ludo Board"
          style={{ width: '100%', height: '100%', display: 'block', objectFit: 'cover', pointerEvents: 'none' }}
        />

        {/* Direct Full-Bleed Overlay Mapped Pixel-Exact to 1024x1024 Baroque Board */}
        <div style={{ position: 'absolute', inset: 0 }}>
          {Array.from(coordBuckets.values()).flatMap((group) =>
            group.map((tk, stackIdx) => {
              const offsetX = group.length > 1 ? ((stackIdx % 2) - 0.5) * 2.1 : 0;
              const offsetY = group.length > 1 ? (Math.floor(stackIdx / 2) - 0.5) * 1.8 : 0;
              return (
                <button
                  key={`${tk.seatIdx}_${tk.tokenIdx}`}
                  type="button"
                  disabled={!tk.movable}
                  onClick={() => {
                    playGameFx('spin');
                    onAction('ludo_move', { tokenIndex: tk.tokenIdx }).catch(() => {});
                  }}
                  style={{
                    position: 'absolute',
                    left: `${tk.leftPct + offsetX}%`,
                    top: `${tk.topPct + offsetY}%`,
                    transform: `translate(-50%, -56%) scale(${tk.movable ? 1.24 : 1})`,
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    cursor: tk.movable ? 'pointer' : 'default',
                    zIndex: tk.movable ? 12 : 4,
                    transition: 'left 0.28s cubic-bezier(0.22,1,0.36,1), top 0.28s cubic-bezier(0.22,1,0.36,1), transform 0.16s ease',
                  }}
                  title={`Token #${tk.tokenIdx + 1}`}
                >
                  <LudoPawnSvg color={tk.color} movable={tk.movable} />
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Live Dice & Action Bar */}
      <div
        style={{
          width: '100%',
          maxWidth: 340,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          background: 'linear-gradient(135deg, rgba(16,24,48,0.94), rgba(6,44,30,0.9))',
          borderRadius: 14,
          padding: '8px 12px',
          border: '1.5px solid rgba(245,194,66,0.48)',
        }}
      >
        <div style={{ fontSize: 11, fontWeight: 800, color: '#fef3c7', flex: 1 }}>
          {rollingAnim ? '🎲 Opponent rolling dice...' : state.lastEvent || 'Roll the Dice!'}
        </div>
        <button
          type="button"
          disabled={!isMyTurn || state.phase !== 'roll'}
          onClick={() => {
            setRollingAnim(true);
            window.setTimeout(() => setRollingAnim(false), 550);
            (window as any).__AURAPARTY_SEND_WS__?.({ type: 'mp_live_event', tableId, event: { kind: 'ludo_rolling' } });
            playGameFx('dice');
            onAction('ludo_roll', {}).catch(() => {});
          }}
          className="gold-btn"
          style={{
            padding: '5px 12px',
            fontSize: 12,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            opacity: isMyTurn && state.phase === 'roll' ? 1 : 0.72,
          }}
        >
          <LudoDiceSvg value={currentDice} rolling={rollingAnim || (isMyTurn && state.phase === 'roll')} size={28} />
          <span>{state.phase === 'move' && isMyTurn ? `Pick (${state.dice})` : isMyTurn ? 'ROLL' : `${currentDice}`}</span>
        </button>
      </div>
    </div>
  );
}

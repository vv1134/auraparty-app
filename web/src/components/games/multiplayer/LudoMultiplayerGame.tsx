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

// Classic 52-cell clockwise outer Ludo ring coordinates [row, col] in 15x15 grid
const OUTER_RING: Array<[number, number]> = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
];

const STARTS = [0, 13, 26, 39];
const HOME_LANES: Array<Array<[number, number]>> = [
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],
];

// Exact fractional center coords [rowFrac, colFrac] matching ludo_board_hd.jpg circular yard docks
const YARD_CENTER_FRACS: Array<Array<[number, number]>> = [
  [[1.9, 1.9], [1.9, 4.1], [4.1, 1.9], [4.1, 4.1]],
  [[1.9, 10.9], [1.9, 13.1], [4.1, 10.9], [4.1, 13.1]],
  [[10.9, 10.9], [10.9, 13.1], [13.1, 10.9], [13.1, 13.1]],
  [[10.9, 1.9], [10.9, 4.1], [13.1, 1.9], [13.1, 4.1]],
];

function getTokenCenterFrac(seatIdx: number, tokenIdx: number, step: number): [number, number] {
  if (step < 0) return YARD_CENTER_FRACS[seatIdx % 4][tokenIdx % 4];
  if (step <= 50) {
    const [r, c] = OUTER_RING[(STARTS[seatIdx % 4] + step) % 52];
    return [r + 0.5, c + 0.5];
  }
  if (step <= 56) {
    const [r, c] = HOME_LANES[seatIdx % 4][step - 51];
    return [r + 0.5, c + 0.5];
  }
  return [7.5, 7.5];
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
  const coordBuckets = new Map<string, Array<{ seatIdx: number; tokenIdx: number; color: string; r: number; c: number; movable: boolean }>>();
  (state.tokens || []).forEach((arr, seatIdx) => {
    const color = state.colors?.[seatIdx] || 'red';
    arr.forEach((step, tokenIdx) => {
      const [r, c] = getTokenCenterFrac(seatIdx, tokenIdx, step);
      const key = `${r.toFixed(1)},${c.toFixed(1)}`;
      const list = coordBuckets.get(key) || [];
      list.push({ seatIdx, tokenIdx, color, r, c, movable: canMoveToken(seatIdx, tokenIdx) });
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

        {/* Inner Playfield Matches 32px Bezel Margin of 1024x1024 Texture (3.125%) */}
        <div style={{ position: 'absolute', inset: '3.125%' }}>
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
                    left: `${(tk.c / 15) * 100 + offsetX}%`,
                    top: `${(tk.r / 15) * 100 + offsetY}%`,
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

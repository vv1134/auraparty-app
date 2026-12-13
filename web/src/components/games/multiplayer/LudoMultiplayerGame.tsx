import { playGameFx } from '../../../utils/soundFx';
import { LudoDiceSvg, LudoPawnSvg } from './MultiplayerGameArt';

interface LudoMultiplayerGameProps {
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

const COLOR_HEX: Record<string, { bg: string; light: string; glow: string }> = {
  red: { bg: '#dc2626', light: '#fecaca', glow: '#f87171' },
  green: { bg: '#059669', light: '#a7f3d0', glow: '#34d399' },
  yellow: { bg: '#d97706', light: '#fef08a', glow: '#facc15' },
  blue: { bg: '#2563eb', light: '#bfdbfe', glow: '#60a5fa' },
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
const SAFE_GLOBAL = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const HOME_LANES: Array<Array<[number, number]>> = [
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],
];
const YARD_SLOTS: Array<Array<[number, number]>> = [
  [[2, 2], [2, 3], [3, 2], [3, 3]],
  [[2, 11], [2, 12], [3, 11], [3, 12]],
  [[11, 11], [11, 12], [12, 11], [12, 12]],
  [[11, 2], [11, 3], [12, 2], [12, 3]],
];

function getTokenGridPos(seatIdx: number, tokenIdx: number, step: number): [number, number] {
  if (step < 0) return YARD_SLOTS[seatIdx % 4][tokenIdx % 4];
  if (step <= 50) return OUTER_RING[(STARTS[seatIdx % 4] + step) % 52];
  if (step <= 56) return HOME_LANES[seatIdx % 4][step - 51];
  return [7, 7];
}

export function LudoMultiplayerGame({ players, currentUserId, state, disabled, onAction }: LudoMultiplayerGameProps) {
  const mySeat = players.findIndex((p) => p.id === currentUserId);
  const isMyTurn = !disabled && mySeat >= 0 && mySeat === state.turnIndex;

  const canMoveToken = (seatIdx: number, tokenIdx: number) => {
    if (!isMyTurn || seatIdx !== mySeat || state.phase !== 'move' || !state.dice) return false;
    const pos = state.tokens[seatIdx][tokenIdx];
    return (pos === -1 && state.dice === 6) || (pos >= 0 && pos + state.dice <= 57);
  };

  // Map grid coordinates -> tokens sitting on that cell
  const cellTokens = new Map<string, Array<{ seatIdx: number; tokenIdx: number; color: string; movable: boolean }>>();
  (state.tokens || []).forEach((arr, seatIdx) => {
    const color = state.colors?.[seatIdx] || 'red';
    arr.forEach((step, tokenIdx) => {
      const [r, c] = getTokenGridPos(seatIdx, tokenIdx, step);
      const key = `${r},${c}`;
      const list = cellTokens.get(key) || [];
      list.push({ seatIdx, tokenIdx, color, movable: canMoveToken(seatIdx, tokenIdx) });
      cellTokens.set(key, list);
    });
  });

  const renderCellBg = (r: number, c: number) => {
    // 4 Home Yards (6x6 corners)
    if (r < 6 && c < 6) return '#b91c1c';
    if (r < 6 && c > 8) return '#047857';
    if (r > 8 && c > 8) return '#b45309';
    if (r > 8 && c < 6) return '#1d4ed8';
    // Center 3x3 crown sanctuary
    if (r >= 6 && r <= 8 && c >= 6 && c <= 8) return 'linear-gradient(135deg, #f59e0b, #78350f)';
    // Colored home lanes & start squares
    if (r === 7 && c >= 1 && c <= 5) return '#fca5a5';
    if (r === 6 && c === 1) return '#ef4444';
    if (c === 7 && r >= 1 && r <= 5) return '#6ee7b7';
    if (r === 1 && c === 8) return '#10b981';
    if (r === 7 && c >= 9 && c <= 13) return '#fde047';
    if (r === 8 && c === 13) return '#f59e0b';
    if (c === 7 && r >= 9 && r <= 13) return '#93c5fd';
    if (r === 13 && c === 6) return '#3b82f6';
    return '#f8fafc';
  };

  const ringIdxMap = new Map<string, number>();
  OUTER_RING.forEach(([r, c], idx) => ringIdxMap.set(`${r},${c}`, idx));

  const currentDice = state.dice || state.lastDice || 6;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      {/* Players Row */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', width: '100%' }}>
        {players.map((p, idx) => {
          const active = idx === state.turnIndex;
          const col = COLOR_HEX[state.colors?.[idx] || 'red'];
          const homeCount = (state.tokens?.[idx] || []).filter((t) => t === 57).length;
          return (
            <div
              key={p.id}
              style={{
                padding: '4px 9px',
                borderRadius: 10,
                background: active ? col.bg : 'rgba(255,255,255,0.08)',
                border: active ? `1.5px solid ${col.glow}` : '1px solid rgba(255,255,255,0.14)',
                fontSize: 10,
                fontWeight: 800,
                color: '#fff',
              }}
            >
              {active ? '🎲 ' : ''}
              {p.name} ({homeCount}/4 🏠)
            </div>
          );
        })}
      </div>

      {/* 15x15 Ornate Royal Ludo Board */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 332,
          aspectRatio: '1 / 1',
          padding: 4,
          background: 'linear-gradient(135deg, #92400e, #451a03)',
          border: '2.5px solid #fde047',
          borderRadius: 16,
          boxShadow: '0 14px 32px rgba(0,0,0,0.72), inset 0 0 12px rgba(250,204,21,0.35)',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            display: 'grid',
            gridTemplateColumns: 'repeat(15, 1fr)',
            gridTemplateRows: 'repeat(15, 1fr)',
            background: '#1e293b',
            borderRadius: 10,
            overflow: 'hidden',
          }}
        >
          {/* Ornate Center 4-Triangle Finish Sanctuary SVG Overlay */}
          <svg
            viewBox="0 0 100 100"
            style={{
              position: 'absolute',
              left: '40%',
              top: '40%',
              width: '20%',
              height: '20%',
              pointerEvents: 'none',
              zIndex: 1,
            }}
          >
            <polygon points="0,0 100,0 50,50" fill="#10b981" stroke="#fff" strokeWidth="2" />
            <polygon points="100,0 100,100 50,50" fill="#f59e0b" stroke="#fff" strokeWidth="2" />
            <polygon points="0,100 100,100 50,50" fill="#3b82f6" stroke="#fff" strokeWidth="2" />
            <polygon points="0,0 0,100 50,50" fill="#ef4444" stroke="#fff" strokeWidth="2" />
            <circle cx="50" cy="50" r="14" fill="#fffbeb" stroke="#d97706" strokeWidth="2" />
          </svg>

          {Array.from({ length: 225 }, (_, cellIdx) => {
            const r = Math.floor(cellIdx / 15);
            const c = cellIdx % 15;
            const key = `${r},${c}`;
            const tokensHere = cellTokens.get(key) || [];
            const ringIdx = ringIdxMap.get(key);
            const isSafe = ringIdx !== undefined && SAFE_GLOBAL.has(ringIdx);
            const isCenter = r === 7 && c === 7;
            const isYardSlot =
              YARD_SLOTS.some((slots) => slots.some(([sr, sc]) => sr === r && sc === c));

            return (
              <div
                key={key}
                style={{
                  position: 'relative',
                  background: isYardSlot ? '#fffbeb' : renderCellBg(r, c),
                  border: isYardSlot ? '1.5px solid #fde047' : '0.5px solid rgba(15,23,42,0.18)',
                  borderRadius: isYardSlot ? '50%' : 0,
                  margin: isYardSlot ? 1.5 : 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {isCenter ? (
                  <span style={{ fontSize: 12, position: 'relative', zIndex: 2 }}>👑</span>
                ) : isSafe ? (
                  <span style={{ fontSize: 10, color: '#d97706', fontWeight: 900 }}>★</span>
                ) : null}

                {tokensHere.map((tk, stackIdx) => {
                  return (
                    <button
                      key={`${tk.seatIdx}_${tk.tokenIdx}`}
                      disabled={!tk.movable}
                      onClick={() => {
                        playGameFx('spin');
                        onAction('ludo_move', { tokenIndex: tk.tokenIdx }).catch(() => {});
                      }}
                      style={{
                        position: 'absolute',
                        background: 'transparent',
                        border: 'none',
                        transform: `translate(${(stackIdx % 2) * 4 - (tokensHere.length > 1 ? 2 : 0)}px, ${Math.floor(stackIdx / 2) * 3}px) scale(${tk.movable ? 1.15 : 1})`,
                        cursor: tk.movable ? 'pointer' : 'default',
                        zIndex: tk.movable ? 6 : 3,
                        padding: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      title={`Token #${tk.tokenIdx + 1}`}
                    >
                      <LudoPawnSvg color={tk.color} movable={tk.movable} />
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* Glossy 3D Dice & Status Footer */}
      <div
        style={{
          width: '100%',
          maxWidth: 332,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          background: 'linear-gradient(135deg, rgba(16,24,48,0.92), rgba(6,44,30,0.88))',
          borderRadius: 14,
          padding: '8px 12px',
          border: '1.5px solid rgba(245,194,66,0.45)',
          boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
        }}
      >
        <div style={{ fontSize: 11, fontWeight: 800, color: '#fef3c7', flex: 1 }}>
          {state.lastEvent || 'Roll the Dice!'}
        </div>
        <button
          type="button"
          disabled={!isMyTurn || state.phase !== 'roll'}
          onClick={() => {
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
            opacity: isMyTurn && state.phase === 'roll' ? 1 : 0.7,
          }}
        >
          <LudoDiceSvg value={currentDice} rolling={isMyTurn && state.phase === 'roll'} size={28} />
          <span>{state.phase === 'move' && isMyTurn ? `Pick (${state.dice})` : isMyTurn ? 'ROLL' : `${currentDice}`}</span>
        </button>
      </div>
    </div>
  );
}

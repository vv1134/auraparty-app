import { playGameFx } from '../../../utils/soundFx';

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

      {/* 15x15 Royal Ludo Board */}
      <div
        style={{
          width: '100%',
          maxWidth: 330,
          aspectRatio: '1 / 1',
          display: 'grid',
          gridTemplateColumns: 'repeat(15, 1fr)',
          gridTemplateRows: 'repeat(15, 1fr)',
          background: '#1e293b',
          border: '3px solid #f59e0b',
          borderRadius: 10,
          overflow: 'hidden',
          boxShadow: '0 10px 26px rgba(0,0,0,0.65)',
        }}
      >
        {Array.from({ length: 225 }, (_, cellIdx) => {
          const r = Math.floor(cellIdx / 15);
          const c = cellIdx % 15;
          const key = `${r},${c}`;
          const tokensHere = cellTokens.get(key) || [];
          const ringIdx = ringIdxMap.get(key);
          const isSafe = ringIdx !== undefined && SAFE_GLOBAL.has(ringIdx);
          const isCenter = r === 7 && c === 7;

          return (
            <div
              key={key}
              style={{
                position: 'relative',
                background: renderCellBg(r, c),
                border: '0.5px solid rgba(15,23,42,0.22)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {isCenter ? <span style={{ fontSize: 11 }}>👑</span> : isSafe ? <span style={{ fontSize: 8, color: '#64748b' }}>★</span> : null}

              {tokensHere.map((tk, stackIdx) => {
                const pal = COLOR_HEX[tk.color] || COLOR_HEX.red;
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
                      width: tk.movable ? 16 : 13,
                      height: tk.movable ? 16 : 13,
                      borderRadius: '50%',
                      background: pal.bg,
                      border: tk.movable ? '2px solid #fff' : '1.5px solid #fef08a',
                      boxShadow: tk.movable ? `0 0 8px #fde047, 0 0 0 2px ${pal.glow}` : '0 1px 3px rgba(0,0,0,0.5)',
                      transform: `translate(${(stackIdx % 2) * 3 - (tokensHere.length > 1 ? 1.5 : 0)}px, ${Math.floor(stackIdx / 2) * 3}px)`,
                      cursor: tk.movable ? 'pointer' : 'default',
                      zIndex: tk.movable ? 5 : 2,
                      padding: 0,
                    }}
                    title={`Token #${tk.tokenIdx + 1}`}
                  />
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Dice & Status Footer */}
      <div
        style={{
          width: '100%',
          maxWidth: 330,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          background: 'rgba(0,0,0,0.42)',
          borderRadius: 12,
          padding: '8px 12px',
          border: '1px solid rgba(245,194,66,0.35)',
        }}
      >
        <div style={{ fontSize: 11, fontWeight: 700, color: '#e2e8f0', flex: 1 }}>
          {state.lastEvent || 'Roll the Dice!'}
        </div>
        <button
          disabled={!isMyTurn || state.phase !== 'roll'}
          onClick={() => {
            playGameFx('dice');
            onAction('ludo_roll', {}).catch(() => {});
          }}
          className="gold-btn"
          style={{
            padding: '8px 14px',
            fontSize: 13,
            minWidth: 104,
            opacity: isMyTurn && state.phase === 'roll' ? 1 : 0.65,
          }}
        >
          🎲 {state.phase === 'move' && isMyTurn ? `Rolled ${state.dice}` : isMyTurn ? `Roll (${currentDice})` : `Last: ${currentDice}`}
        </button>
      </div>
    </div>
  );
}

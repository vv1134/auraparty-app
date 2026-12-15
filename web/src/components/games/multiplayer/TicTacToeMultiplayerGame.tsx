import { playGameFx } from '../../../utils/soundFx';
import { TttSymbolSvg } from './MultiplayerGameArt';

interface TicTacToeMultiplayerProps {
  players: Array<{ id: string; name: string; avatarUrl?: string; isBot?: boolean }>;
  currentUserId: string;
  state: {
    board: Array<'X' | 'O' | null>;
    turnIndex: number;
    winLine: number[] | null;
    lastEvent?: string;
  };
  disabled?: boolean;
  onAction: (action: string, payload?: Record<string, unknown>) => Promise<void>;
}

const CELL_CENTERS: Array<[number, number]> = [
  [16.6, 16.6], [50, 16.6], [83.3, 16.6],
  [16.6, 50], [50, 50], [83.3, 50],
  [16.6, 83.3], [50, 83.3], [83.3, 83.3],
];

export function TicTacToeMultiplayerGame({
  players,
  currentUserId,
  state,
  disabled,
  onAction,
}: TicTacToeMultiplayerProps) {
  const mySeat = players.findIndex((p) => p.id === currentUserId);
  const isMyTurn = !disabled && mySeat >= 0 && mySeat === state.turnIndex;
  const winLine = state.winLine;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '8px 0' }}>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', width: '100%' }}>
        {players.map((p, idx) => {
          const sym = idx === 0 ? 'X' : 'O';
          const isMe = idx === mySeat;
          const active = idx === state.turnIndex && !winLine;
          return (
            <div
              key={p.id}
              style={{
                flex: 1,
                maxWidth: 155,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 10px',
                borderRadius: 14,
                background: active
                  ? 'linear-gradient(135deg, rgba(245,194,66,0.28), rgba(6,78,59,0.8))'
                  : 'rgba(255,255,255,0.06)',
                border: active ? '2px solid #fde047' : '1px solid rgba(255,255,255,0.14)',
              }}
            >
              <TttSymbolSvg mark={sym} size={22} />
              <div style={{ fontSize: 12, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {p.name}{isMe ? ' (YOU)' : ''}
              </div>
            </div>
          );
        })}
      </div>

      {/* Carved Obsidian-Emerald Stone Grid + Winning Beam */}
      <div
        style={{
          position: 'relative',
          padding: 14,
          borderRadius: 22,
          background: 'radial-gradient(circle at top, #0a3d2b 0%, #090e1c 80%)',
          border: '2.5px solid #eab308',
          boxShadow: '0 16px 36px rgba(0,0,0,0.65), inset 0 0 18px rgba(52,211,153,0.18)',
        }}
      >
        <div
          style={{
            position: 'relative',
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 82px))',
            gap: 8,
          }}
        >
          {(state.board || Array(9).fill(null)).map((cell, idx) => {
            const isWinCell = winLine?.includes(idx);
            const playable = isMyTurn && !cell;
            return (
              <button
                key={idx}
                type="button"
                disabled={!playable}
                onClick={() => {
                  playGameFx('spin');
                  onAction('ttt_move', { cellIndex: idx }).catch(() => {});
                }}
                className={cell ? 'card-flip-in' : ''}
                style={{
                  width: 'min(82px, 24vw)',
                  height: 'min(82px, 24vw)',
                  borderRadius: 16,
                  border: isWinCell ? '2px solid #fde047' : '1.5px solid rgba(245,194,66,0.28)',
                  background: isWinCell
                    ? 'radial-gradient(circle, rgba(250,204,21,0.34), rgba(16,24,48,0.92))'
                    : 'linear-gradient(155deg, rgba(255,255,255,0.11), rgba(15,23,42,0.88))',
                  boxShadow: playable ? 'inset 0 0 12px rgba(250,204,21,0.12)' : '0 4px 10px rgba(0,0,0,0.45)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: playable ? 'pointer' : 'default',
                }}
              >
                <TttSymbolSvg mark={cell} size={46} />
              </button>
            );
          })}

          {winLine && winLine.length === 3 ? (
            <svg
              viewBox="0 0 100 100"
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 4 }}
            >
              <line
                x1={CELL_CENTERS[winLine[0]][0]}
                y1={CELL_CENTERS[winLine[0]][1]}
                x2={CELL_CENTERS[winLine[2]][0]}
                y2={CELL_CENTERS[winLine[2]][1]}
                stroke="#fde047"
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.92"
              />
            </svg>
          ) : null}
        </div>
      </div>

      <div style={{ fontSize: 12, fontWeight: 800, color: isMyTurn ? '#fde047' : '#38bdf8', textAlign: 'center' }}>
        {isMyTurn ? `🔥 YOUR TURN (${mySeat === 0 ? 'X' : 'O'}) — Tap an empty tile!` : `⏳ Waiting for ${players[state.turnIndex]?.name || 'Opponent'}... (${state.lastEvent || ''})`}
      </div>
    </div>
  );
}

import { playGameFx } from '../../../utils/soundFx';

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

export function TicTacToeMultiplayerGame({
  players,
  currentUserId,
  state,
  disabled,
  onAction,
}: TicTacToeMultiplayerProps) {
  const mySeat = players.findIndex((p) => p.id === currentUserId);
  const isMyTurn = !disabled && mySeat >= 0 && mySeat === state.turnIndex;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '8px 0' }}>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', width: '100%' }}>
        {players.map((p, idx) => {
          const sym = idx === 0 ? 'X' : 'O';
          const active = idx === state.turnIndex && !state.winLine;
          return (
            <div
              key={p.id}
              style={{
                flex: 1,
                maxWidth: 150,
                textAlign: 'center',
                padding: '8px 10px',
                borderRadius: 12,
                background: active ? 'rgba(245,194,66,0.22)' : 'rgba(255,255,255,0.06)',
                border: active ? '1.5px solid #fde047' : '1px solid rgba(255,255,255,0.14)',
              }}
            >
              <div style={{ fontSize: 15, fontWeight: 900, color: sym === 'X' ? '#fde047' : '#34d399' }}>{sym}</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {p.name}
              </div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 84px)',
          gap: 10,
          padding: 14,
          borderRadius: 18,
          background: 'linear-gradient(145deg, rgba(6,44,30,0.88), rgba(15,23,42,0.95))',
          border: '2px solid rgba(245,194,66,0.48)',
          boxShadow: '0 12px 30px rgba(0,0,0,0.55)',
        }}
      >
        {(state.board || Array(9).fill(null)).map((cell, idx) => {
          const isWinCell = state.winLine?.includes(idx);
          const playable = isMyTurn && !cell;
          return (
            <button
              key={idx}
              disabled={!playable}
              onClick={() => {
                playGameFx('spin');
                onAction('ttt_move', { cellIndex: idx }).catch(() => {});
              }}
              className={cell ? 'card-flip-in' : ''}
              style={{
                width: 84,
                height: 84,
                borderRadius: 14,
                border: isWinCell ? '2px solid #fde047' : '1.5px solid rgba(255,255,255,0.18)',
                background: isWinCell ? 'rgba(245,194,66,0.28)' : 'rgba(255,255,255,0.08)',
                color: cell === 'X' ? '#fde047' : '#34d399',
                fontSize: 38,
                fontWeight: 900,
                cursor: playable ? 'pointer' : 'default',
                textShadow: cell ? '0 0 14px currentColor' : 'none',
              }}
            >
              {cell || ''}
            </button>
          );
        })}
      </div>

      <div style={{ fontSize: 12, fontWeight: 800, color: '#fde047', textAlign: 'center' }}>
        {state.lastEvent || (isMyTurn ? 'Your move!' : 'Waiting for opponent...')}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { RoomGamesState } from '../types';

interface MiniGamesDrawerProps {
  visible: boolean;
  onClose: () => void;
  games: RoomGamesState | null;
  currentUserId: string;
  onSendWs: (msg: Record<string, unknown>) => void;
  onOpenCheckin: () => void;
}

type GameTab = 'quiz' | 'ttt' | 'word';

export function MiniGamesDrawer({
  visible,
  onClose,
  games,
  currentUserId,
  onSendWs,
  onOpenCheckin,
}: MiniGamesDrawerProps) {
  const [tab, setTab] = useState<GameTab>('quiz');
  const [wordGuessInput, setWordGuessInput] = useState('');

  if (!visible) return null;

  const quiz = games?.quiz;
  const ttt = games?.ttt;
  const word = games?.word;

  return (
    <div className="modal-backdrop bottom" onClick={onClose}>
      <div
        className="modal-sheet"
        style={{
          background: 'linear-gradient(180deg, #0a6882 0%, #063d52 55%, #042736 100%)',
          color: '#fff',
          borderTop: '2px solid var(--gold-primary)',
          minHeight: '62vh',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.16)',
              border: 'none',
              color: '#fff',
              padding: '5px 10px',
              borderRadius: 14,
              fontWeight: 700,
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            ‹ Back
          </button>
          <strong style={{ color: 'var(--gold-light)', fontSize: 15 }}>🎮 Social Party Games</strong>
          <span
            style={{
              background: 'rgba(46,201,107,0.25)',
              border: '1px solid #2ec96b',
              color: '#b4ffd0',
              fontSize: 11,
              fontWeight: 700,
              padding: '3px 8px',
              borderRadius: 10,
            }}
          >
            Safe • Free
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {[
            { id: 'quiz', label: '🧠 Live Quiz' },
            { id: 'ttt', label: '⭕ Tic-Tac-Toe' },
            { id: 'word', label: '🔤 Word Puzzle' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as GameTab)}
              style={{
                padding: '7px 10px',
                borderRadius: 16,
                border: 'none',
                background: tab === item.id ? 'var(--gold-primary)' : 'rgba(255,255,255,0.12)',
                color: tab === item.id ? 'var(--text-dark)' : '#e6f6fc',
                fontSize: 12,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {item.label}
            </button>
          ))}
          <button
            onClick={() => {
              onClose();
              onOpenCheckin();
            }}
            style={{
              padding: '7px 10px',
              borderRadius: 16,
              border: 'none',
              background: 'rgba(255,255,255,0.12)',
              color: '#e6f6fc',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            🎁 Check-in
          </button>
        </div>

        <div
          style={{
            background: 'rgba(0,0,0,0.25)',
            borderRadius: 16,
            padding: 14,
            border: '1px solid rgba(255,255,255,0.15)',
          }}
        >
          {tab === 'quiz' ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <strong style={{ color: 'var(--gold-light)' }}>Live Room Trivia</strong>
                <button
                  onClick={() => onSendWs({ type: 'quiz_start' })}
                  className="emerald-btn"
                  style={{ padding: '6px 12px', fontSize: 12 }}
                >
                  {quiz?.active ? 'Next Question' : 'Start Quiz'}
                </button>
              </div>
              {quiz?.active && quiz.question ? (
                <>
                  <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>
                    {quiz.question.question}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {quiz.question.options.map((opt, idx) => (
                      <button
                        key={idx}
                        onClick={() => onSendWs({ type: 'quiz_answer', optionIndex: idx })}
                        style={{
                          textAlign: 'left',
                          background: 'rgba(255,255,255,0.12)',
                          border: '1px solid rgba(245,194,66,0.35)',
                          color: '#fff',
                          borderRadius: 12,
                          padding: 10,
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {String.fromCharCode(65 + idx)}. {opt}
                      </button>
                    ))}
                  </div>
                  <div style={{ fontSize: 12, color: '#b5e3f2', marginTop: 8, textAlign: 'center' }}>
                    Answered in room: {quiz.answeredCount} • +10 XP per correct answer
                  </div>
                  {Object.keys(quiz.scores || {}).length > 0 ? (
                    <div
                      style={{
                        marginTop: 10,
                        background: 'rgba(255,255,255,0.08)',
                        borderRadius: 10,
                        padding: 8,
                        fontSize: 12,
                      }}
                    >
                      <div style={{ color: 'var(--gold-primary)', fontWeight: 700, marginBottom: 4 }}>
                        Room Leaderboard:
                      </div>
                      {Object.entries(quiz.scores).map(([name, pts]) => (
                        <div key={name}>🏆 {name}: {pts} pts</div>
                      ))}
                    </div>
                  ) : null}
                </>
              ) : (
                <p style={{ fontSize: 13, color: '#c4e6f2', margin: 0 }}>
                  Tap “Start Quiz” to launch a live trivia question for everyone in the chatroom!
                </p>
              )}
            </>
          ) : null}

          {tab === 'ttt' ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <strong style={{ color: 'var(--gold-light)' }}>1v1 Tic-Tac-Toe</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  {ttt?.active && !ttt.playerO && ttt.playerX?.id !== currentUserId ? (
                    <button
                      onClick={() => onSendWs({ type: 'ttt_join' })}
                      className="gold-btn"
                      style={{ padding: '6px 10px', fontSize: 12 }}
                    >
                      Join as O
                    </button>
                  ) : null}
                  <button
                    onClick={() => onSendWs({ type: 'ttt_start' })}
                    className="emerald-btn"
                    style={{ padding: '6px 12px', fontSize: 12 }}
                  >
                    New Match
                  </button>
                </div>
              </div>
              {ttt?.active ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <div style={{ fontSize: 12, color: '#b5e3f2' }}>
                    X: {ttt.playerX?.name || '—'} vs O: {ttt.playerO?.name || 'Waiting...'}
                  </div>
                  <div style={{ color: 'var(--gold-light)', fontWeight: 800, margin: '8px 0' }}>
                    {ttt.winner
                      ? ttt.winner === 'DRAW'
                        ? 'Match Draw!'
                        : `Winner: ${ttt.winner === 'X' ? ttt.playerX?.name : ttt.playerO?.name} (${ttt.winner})`
                      : `Turn: ${ttt.turn}`}
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 66px)',
                      gap: 6,
                    }}
                  >
                    {ttt.board.map((cell, idx) => (
                      <button
                        key={idx}
                        onClick={() => onSendWs({ type: 'ttt_move', cellIndex: idx })}
                        style={{
                          width: 66,
                          height: 66,
                          borderRadius: 12,
                          background: 'rgba(255,255,255,0.14)',
                          border: '1px solid rgba(245,194,66,0.35)',
                          color: cell === 'X' ? 'var(--gold-primary)' : '#7ef5b1',
                          fontSize: 28,
                          fontWeight: 900,
                          cursor: 'pointer',
                        }}
                      >
                        {cell || ''}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p style={{ fontSize: 13, color: '#c4e6f2', margin: 0 }}>
                  Tap “New Match” to challenge someone in this room to 1v1 Tic-Tac-Toe!
                </p>
              )}
            </>
          ) : null}

          {tab === 'word' ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <strong style={{ color: 'var(--gold-light)' }}>Emoji Word Guess</strong>
                <button
                  onClick={() => onSendWs({ type: 'word_start' })}
                  className="emerald-btn"
                  style={{ padding: '6px 12px', fontSize: 12 }}
                >
                  {word?.active ? 'Next Puzzle' : 'Start Puzzle'}
                </button>
              </div>
              {word?.active ? (
                <div>
                  <div style={{ fontSize: 36, textAlign: 'center', margin: '8px 0' }}>{word.emojis}</div>
                  <div style={{ fontSize: 12, color: '#b5e3f2', textAlign: 'center' }}>
                    Hint: {word.hint} ({word.length} letters)
                  </div>
                  {word.winnerName ? (
                    <div style={{ color: '#9ef5be', fontWeight: 800, textAlign: 'center', marginTop: 10 }}>
                      🎉 {word.winnerName} solved it! Word: {word.revealedWord}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                      <input
                        className="input-dark"
                        value={wordGuessInput}
                        onChange={(e) => setWordGuessInput(e.target.value)}
                        placeholder="Type your guess..."
                      />
                      <button
                        className="gold-btn"
                        onClick={() => {
                          if (!wordGuessInput.trim()) return;
                          onSendWs({ type: 'word_guess', guess: wordGuessInput.trim() });
                          setWordGuessInput('');
                        }}
                      >
                        Guess
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p style={{ fontSize: 13, color: '#c4e6f2', margin: 0 }}>
                  Tap “Start Puzzle” to challenge the room with an emoji word clue!
                </p>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

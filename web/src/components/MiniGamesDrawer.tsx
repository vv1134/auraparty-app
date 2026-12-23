import { useEffect, useState } from 'react';
import { RoomGamesState, UserProfile } from '../types';
import { isEffectsEnabled, isSoundEnabled, setEffectsEnabled, setSoundEnabled } from '../utils/soundFx';
import { AuraIcon, AuraIconName } from './icons/AuraSvgIcons';
import { MultiplayerLobby } from './games/multiplayer/MultiplayerLobby';

interface MiniGamesDrawerProps {
  visible: boolean;
  onClose: () => void;
  games: RoomGamesState | null;
  roomId: string;
  user: UserProfile;
  currentUserId: string;
  initialTab?: DrawerTab;
  initialTableId?: string;
  onSendWs: (msg: Record<string, unknown>) => void;
  onRefreshUser: () => void;
  onToast: (msg: string) => void;
  onDropLuckyBag: (totalCoins: number, totalSlots: number) => Promise<void>;
  onOpenCheckin: () => void;
  onOpenStore: (tab: 'store' | 'love' | 'backpack') => void;
  onOpenGameCenter: (gameId?: string) => void;
}

type DrawerTab = 'party' | 'arena' | 'quiz' | 'ttt' | 'word';

export function MiniGamesDrawer({
  visible,
  onClose,
  games,
  roomId,
  user,
  currentUserId,
  initialTab = 'arena',
  initialTableId = '',
  onSendWs,
  onRefreshUser,
  onToast,
  onDropLuckyBag,
  onOpenCheckin,
  onOpenStore,
  onOpenGameCenter,
}: MiniGamesDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [wordGuessInput, setWordGuessInput] = useState('');

  useEffect(() => {
    if (visible) {
      setTab(initialTab);
    }
  }, [initialTab, visible]);
  const [luckyBagModal, setLuckyBagModal] = useState(false);
  const [bagCoins, setBagCoins] = useState(100000);
  const [bagSlots, setBagSlots] = useState(5);
  const [voteQuestion, setVoteQuestion] = useState('Next room vibe?');
  const [voteModal, setVoteModal] = useState(false);
  const [effectsOn, setEffectsOn] = useState(isEffectsEnabled());
  const [musicOn, setMusicOn] = useState(isSoundEnabled());

  if (!visible) return null;

  const quiz = games?.quiz;
  const ttt = games?.ttt;
  const word = games?.word;
  const party = games?.party;

  return (
    <div className="modal-backdrop bottom" onClick={onClose}>
      <div
        className="modal-sheet"
        style={{
          background: 'linear-gradient(180deg, #161622 0%, #09181f 100%)',
          color: '#fff',
          borderTop: '2px solid var(--gold-primary)',
          minHeight: '64vh',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <button onClick={onClose} style={backPill}>‹ Back</button>
          <strong style={{ color: 'var(--gold-light)', fontSize: 15 }}>🎉 Room Party & Props</strong>
          <button
            onClick={() => {
              onClose();
              onOpenGameCenter();
            }}
            className="gold-btn"
            style={{ padding: '4px 10px', fontSize: 11 }}
          >
            🎮 9 Games
          </button>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {[
            { id: 'party', label: '🏮 Party & Store' },
            { id: 'arena', label: '🎮 Arena (5 Games)' },
            { id: 'quiz', label: '🧠 Trivia' },
            { id: 'ttt', label: '⭕ TTT' },
            { id: 'word', label: '🔤 Word' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as DrawerTab)}
              style={{
                padding: '6px 10px',
                borderRadius: 14,
                border: 'none',
                background: tab === item.id ? 'var(--gold-primary)' : 'rgba(255,255,255,0.1)',
                color: tab === item.id ? '#111' : '#e6f6fc',
                fontSize: 11,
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
              padding: '6px 10px',
              borderRadius: 14,
              border: 'none',
              background: 'rgba(255,255,255,0.1)',
              color: '#e6f6fc',
              fontSize: 11,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <AuraIcon name="gift" size={14} />
              Check-in
            </span>
          </button>
        </div>

        {tab === 'arena' ? (
          <div style={{ maxHeight: '60vh', overflowY: 'auto', paddingBottom: 8 }}>
            <MultiplayerLobby
              user={user}
              roomId={roomId}
              initialTableId={initialTableId}
              compact
              onRefreshUser={onRefreshUser}
              onToast={onToast}
            />
          </div>
        ) : null}

        {tab === 'party' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Props Store Row (Screenshot #5) */}
            <div>
              <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>Props Store</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                {([
                  { svg: 'store', label: 'Store', action: () => { onClose(); onOpenStore('store'); } },
                  { svg: 'love_store', label: 'Love Store', action: () => { onClose(); onOpenStore('love'); } },
                  { svg: 'backpack', label: 'Prop Warehouse', action: () => { onClose(); onOpenStore('backpack'); } },
                ] as { svg: AuraIconName; label: string; action: () => void }[]).map((item) => (
                  <button key={item.label} onClick={item.action} style={tileBtn}>
                    <AuraIcon name={item.svg} size={30} />
                    <span style={{ fontSize: 11, fontWeight: 700, marginTop: 4 }}>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Party Activities Grid (Screenshot #5) */}
            <div>
              <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>Party</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
                {([
                  { svg: 'swords', label: 'Team PK', action: () => onSendWs({ type: 'team_pk_start', mode: 'team_pk' }) },
                  { svg: 'lucky_bag', label: 'Lucky bag', action: () => setLuckyBagModal(true) },
                  { svg: 'party', label: 'Mic pk', action: () => onSendWs({ type: 'team_pk_start', mode: 'mic_pk' }) },
                  { svg: 'gem', label: 'Lucky number', action: () => onSendWs({ type: 'lucky_number_draw' }) },
                  { svg: 'trophy', label: 'Super winner', action: () => onSendWs({ type: 'super_winner_spin' }) },
                  { svg: 'bell', label: 'Vote', action: () => setVoteModal(true) },
                  { svg: 'cat', label: 'Greedy Cat', action: () => { onClose(); onOpenGameCenter('greedy_cat'); } },
                  { svg: 'ludo_dice', label: 'All 11 Games', action: () => { onClose(); onOpenGameCenter(); } },
                ] as { svg: AuraIconName; label: string; action: () => void }[]).map((item) => (
                  <button key={item.label} onClick={item.action} style={tileBtn}>
                    <AuraIcon name={item.svg} size={28} />
                    <span style={{ fontSize: 10, fontWeight: 700, marginTop: 4 }}>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Active Team PK / Vote Status inside Drawer */}
            {party?.teamPk?.active ? (
              <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 14, padding: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--gold-light)', marginBottom: 6 }}>
                  ⚡ {party.teamPk.title}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                  <span style={{ color: '#f87171', fontWeight: 800 }}>Red Team: {party.teamPk.redScore}</span>
                  <span style={{ color: '#60a5fa', fontWeight: 800 }}>Blue Team: {party.teamPk.blueScore}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button onClick={() => onSendWs({ type: 'team_pk_cheer', side: 'red', points: 25 })} style={{ ...miniCheer('#dc2626') }}>
                    +25 Cheer Red
                  </button>
                  <button onClick={() => onSendWs({ type: 'team_pk_cheer', side: 'blue', points: 25 })} style={{ ...miniCheer('#2563eb') }}>
                    +25 Cheer Blue
                  </button>
                </div>
              </div>
            ) : null}

            {party?.vote?.active ? (
              <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 14, padding: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 900, marginBottom: 6 }}>🗳️ {party.vote.question}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {party.vote.options.map((opt, idx) => (
                    <button
                      key={idx}
                      onClick={() => onSendWs({ type: 'vote_cast', optionIndex: idx })}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        background: 'rgba(255,255,255,0.1)',
                        border: '1px solid rgba(245,194,66,0.3)',
                        borderRadius: 10,
                        padding: '6px 10px',
                        color: '#fff',
                        fontSize: 12,
                        cursor: 'pointer',
                      }}
                    >
                      <span>{opt}</span>
                      <strong>{party.vote.counts[idx] || 0} votes</strong>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Effect Settings & Music Row (Screenshot #5 bottom) */}
            <div style={{ display: 'flex', gap: 14, paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
              <button
                onClick={() => {
                  const next = !effectsOn;
                  setEffectsEnabled(next);
                  setEffectsOn(next);
                }}
                style={settingToggleBtn}
              >
                <span style={{ fontSize: 20 }}>📣</span>
                <span>Effect settings: {effectsOn ? 'ON' : 'OFF'}</span>
              </button>
              <button
                onClick={() => {
                  const next = !musicOn;
                  setSoundEnabled(next);
                  setMusicOn(next);
                }}
                style={settingToggleBtn}
              >
                <span style={{ fontSize: 20 }}>🎵</span>
                <span>Sound/SFX: {musicOn ? 'ON' : 'OFF'}</span>
              </button>
            </div>
          </div>
        ) : null}

        {/* Safe Social Games: Trivia / TTT / Word */}
        {tab !== 'party' ? (
          <div style={{ background: 'rgba(0,0,0,0.3)', borderRadius: 16, padding: 14, border: '1px solid rgba(255,255,255,0.15)' }}>
            {tab === 'quiz' ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <strong style={{ color: 'var(--gold-light)' }}>Live Room Trivia</strong>
                  <button onClick={() => onSendWs({ type: 'quiz_start' })} className="emerald-btn" style={{ padding: '6px 12px', fontSize: 12 }}>
                    {quiz?.active ? 'Next Question' : 'Start Quiz'}
                  </button>
                </div>
                {quiz?.active && quiz.question ? (
                  <>
                    <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>{quiz.question.question}</div>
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
                  </>
                ) : (
                  <p style={{ fontSize: 13, color: '#c4e6f2', margin: 0 }}>Tap “Start Quiz” to challenge the room!</p>
                )}
              </>
            ) : null}

            {tab === 'ttt' ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <strong style={{ color: 'var(--gold-light)' }}>1v1 Tic-Tac-Toe</strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {ttt?.active && !ttt.playerO && ttt.playerX?.id !== currentUserId ? (
                      <button onClick={() => onSendWs({ type: 'ttt_join' })} className="gold-btn" style={{ padding: '6px 10px', fontSize: 12 }}>
                        Join O
                      </button>
                    ) : null}
                    <button onClick={() => onSendWs({ type: 'ttt_start' })} className="emerald-btn" style={{ padding: '6px 12px', fontSize: 12 }}>
                      New Match
                    </button>
                  </div>
                </div>
                {ttt?.active ? (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <div style={{ color: 'var(--gold-light)', fontWeight: 800, margin: '6px 0' }}>
                      {ttt.winner ? (ttt.winner === 'DRAW' ? 'Draw!' : `Winner: ${ttt.winner}`) : `Turn: ${ttt.turn}`}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 64px)', gap: 6 }}>
                      {ttt.board.map((cell, idx) => (
                        <button
                          key={idx}
                          onClick={() => onSendWs({ type: 'ttt_move', cellIndex: idx })}
                          style={{
                            width: 64,
                            height: 64,
                            borderRadius: 12,
                            background: 'rgba(255,255,255,0.14)',
                            border: '1px solid rgba(245,194,66,0.35)',
                            color: cell === 'X' ? 'var(--gold-primary)' : '#7ef5b1',
                            fontSize: 26,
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
                  <p style={{ fontSize: 13, color: '#c4e6f2', margin: 0 }}>Tap “New Match” to start 1v1 Tic-Tac-Toe.</p>
                )}
              </>
            ) : null}

            {tab === 'word' ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <strong style={{ color: 'var(--gold-light)' }}>Emoji Word Guess</strong>
                  <button onClick={() => onSendWs({ type: 'word_start' })} className="emerald-btn" style={{ padding: '6px 12px', fontSize: 12 }}>
                    {word?.active ? 'Next Puzzle' : 'Start Puzzle'}
                  </button>
                </div>
                {word?.active ? (
                  <div>
                    <div style={{ fontSize: 34, textAlign: 'center', margin: '8px 0' }}>{word.emojis}</div>
                    <div style={{ fontSize: 12, color: '#b5e3f2', textAlign: 'center' }}>
                      Hint: {word.hint} ({word.length} letters)
                    </div>
                    {word.winnerName ? (
                      <div style={{ color: '#9ef5be', fontWeight: 800, textAlign: 'center', marginTop: 10 }}>
                        🎉 {word.winnerName} solved it! ({word.revealedWord})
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
                  <p style={{ fontSize: 13, color: '#c4e6f2', margin: 0 }}>Tap “Start Puzzle” for an emoji word clue.</p>
                )}
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Drop Lucky Bag Sub-Modal */}
      {luckyBagModal ? (
        <div className="modal-backdrop" onClick={() => setLuckyBagModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px' }}>🧧 Drop Room Lucky Bag</h3>
            <label style={{ fontSize: 12, fontWeight: 700 }}>Total Coins Pool</label>
            <input
              type="number"
              className="input-sand"
              value={bagCoins}
              onChange={(e) => setBagCoins(Number(e.target.value))}
              min={60000}
              max={50000000}
              step={30000}
              style={{ margin: '4px 0 10px' }}
            />
            <label style={{ fontSize: 12, fontWeight: 700 }}>Number of Lucky Envelopes</label>
            <input
              type="number"
              className="input-sand"
              value={bagSlots}
              onChange={(e) => setBagSlots(Number(e.target.value))}
              min={2}
              max={20}
              style={{ margin: '4px 0 12px' }}
            />
            <button
              className="emerald-btn"
              style={{ width: '100%' }}
              onClick={async () => {
                await onDropLuckyBag(bagCoins, bagSlots);
                setLuckyBagModal(false);
              }}
            >
              Send Lucky Bag ({bagCoins.toLocaleString()} 🪙)
            </button>
          </div>
        </div>
      ) : null}

      {/* Create Room Vote / Audience Poll Sub-Modal */}
      {voteModal ? (
        <div className="modal-backdrop" onClick={() => setVoteModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px' }}>🗳️ Launch Room Poll / Dare</h3>
            <input
              className="input-sand"
              value={voteQuestion}
              onChange={(e) => setVoteQuestion(e.target.value)}
              placeholder="Ask room a question (e.g. Next round vibe?)"
              style={{ marginBottom: 8 }}
            />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
              {[
                { label: '🎵 Vibe Poll', q: 'What should we do next?', opts: ['Sing Songs 🎶', 'Shayari 🌙', 'Play Ludo 🎲'] },
                { label: '🔥 PK Vote', q: 'Who wins this 1v1 Dare?', opts: ['Left Host 🔴', 'Right Rival 🔵', 'Both Tie 🤝'] },
                { label: '🎭 Truth/Dare', q: 'Host Penalty Wheel!', opts: ['Truth 💬', 'Dance 💃', 'Sing Song 🎤'] },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    onSendWs({ type: 'vote_start', question: preset.q, options: preset.opts });
                    setVoteModal(false);
                  }}
                  style={{
                    fontSize: 10.5,
                    fontWeight: 800,
                    padding: '5px 8px',
                    borderRadius: 999,
                    border: '1px solid var(--accent-royal)',
                    background: 'var(--accent-royal-soft)',
                    color: 'var(--accent-royal)',
                    cursor: 'pointer',
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <button
              className="emerald-btn"
              style={{ width: '100%' }}
              onClick={() => {
                onSendWs({
                  type: 'vote_start',
                  question: voteQuestion.trim() || 'Room Audience Poll',
                  options: ['Songs 🎶', 'Shayari 🌙', 'Games 🎮'],
                });
                setVoteModal(false);
              }}
            >
              Start Custom Poll
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const backPill: React.CSSProperties = {
  background: 'rgba(255,255,255,0.14)',
  border: 'none',
  color: '#fff',
  padding: '5px 10px',
  borderRadius: 14,
  fontWeight: 700,
  fontSize: 12,
  cursor: 'pointer',
};

const tileBtn: React.CSSProperties = {
  background: 'rgba(255,255,255,0.06)',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: 14,
  padding: '10px 4px',
  minWidth: 0,
  color: '#fff',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
};

const settingToggleBtn: React.CSSProperties = {
  flex: 1,
  background: 'rgba(255,255,255,0.06)',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: 12,
  padding: '8px 10px',
  color: '#fff',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer',
};

const miniCheer = (bg: string): React.CSSProperties => ({
  background: bg,
  border: 'none',
  borderRadius: 10,
  padding: '6px 8px',
  color: '#fff',
  fontSize: 11,
  fontWeight: 800,
  cursor: 'pointer',
});

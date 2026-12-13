import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { apiRequest } from '../../api';
import { UserProfile } from '../../types';
import { AvatarDisplay } from '../AvatarDisplay';
import { playGameFx, isSoundEnabled, setSoundEnabled } from '../../utils/soundFx';

interface GreedyItem {
  id: string;
  name: string;
  emoji: string;
  multiplier: number;
  group: string;
  angle: number;
}

const ITEMS: GreedyItem[] = [
  { id: 'chicken', name: 'Chicken', emoji: '🍗', multiplier: 45, group: 'pizza', angle: 0 },
  { id: 'tomato', name: 'Tomato', emoji: '🍅', multiplier: 5, group: 'salad', angle: 45 },
  { id: 'meat', name: 'Lamb', emoji: '🍖', multiplier: 15, group: 'pizza', angle: 90 },
  { id: 'pepper', name: 'Pepper', emoji: '🫑', multiplier: 5, group: 'salad', angle: 135 },
  { id: 'fish', name: 'Fish', emoji: '🐟', multiplier: 25, group: 'pizza', angle: 180 },
  { id: 'carrot', name: 'Carrot', emoji: '🥕', multiplier: 5, group: 'salad', angle: 225 },
  { id: 'shrimp', name: 'Shrimp', emoji: '🍤', multiplier: 10, group: 'pizza', angle: 270 },
  { id: 'corn', name: 'Corn', emoji: '🌽', multiplier: 5, group: 'salad', angle: 315 },
];

const WAGERS = [100, 1000, 10000, 50000, 100000];

interface GreedyCatGameProps {
  user: UserProfile;
  kings: Array<{ id: string; name: string; avatar_url: string; total_won: number }>;
  aajKiJeet: number;
  records: any[];
  onRefreshUser: () => void;
  onRefreshSummary: () => void;
  onToast: (msg: string) => void;
  onBack: () => void;
}

export function GreedyCatGame({
  user,
  kings,
  aajKiJeet,
  records,
  onRefreshUser,
  onRefreshSummary,
  onToast,
  onBack,
}: GreedyCatGameProps) {
  const [practice, setPractice] = useState(user.coinBalance < 100);
  const [practiceChips, setPracticeChips] = useState(25000);
  const [selectedId, setSelectedId] = useState<string>('tomato');
  const [wager, setWager] = useState<number>(100);
  const [spinning, setSpinning] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState<number>(0);
  const [countdown, setCountdown] = useState(18);
  const [lastResult, setLastResult] = useState<{ winner: GreedyItem; payout: number } | null>(null);
  const [showRankModal, setShowRankModal] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showRecordsModal, setShowRecordsModal] = useState(false);
  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [roundNum, setRoundNum] = useState(775820);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 18 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
  };

  const handleSpin = async () => {
    if (spinning) return;
    if (practice && practiceChips < wager) {
      setPracticeChips(25000);
      onToast('Practice chips refilled to 25,000!');
      return;
    }

    setSpinning(true);
    setLastResult(null);

    try {
      const res = await apiRequest('/api/games/play', {
        method: 'POST',
        body: {
          gameId: 'greedy_cat',
          betAmount: wager,
          currency: 'COIN',
          practice,
          choice: { selectedId },
        },
      });

      const winItem: GreedyItem = res.detail?.winningItem || ITEMS[0];
      const winIndex = Math.max(0, ITEMS.findIndex((i) => i.id === winItem.id));

      // Animate wheel cursor around all 8 items before landing cleanly
      let step = 0;
      const totalSteps = 16 + winIndex;
      const timer = window.setInterval(() => {
        step += 1;
        setHighlightIdx(step % 8);
        playGameFx('spin');
        if (step >= totalSteps) {
          window.clearInterval(timer);
          setHighlightIdx(winIndex);
          setSpinning(false);
          setRoundNum((n) => n + 1);
          const payout = Number(res.payoutAmount || 0);
          setLastResult({ winner: winItem, payout });
          if (practice) {
            setPracticeChips((c) => c - wager + payout);
          } else {
            onRefreshUser();
            onRefreshSummary();
          }
          if (payout > 0) {
            playGameFx('win');
            onToast(`🎉 ${winItem.emoji} ${winItem.name} (${winItem.multiplier}x)! Won ${payout.toLocaleString()}!`);
          } else {
            playGameFx('lose');
          }
        }
      }, 95);
    } catch (err: any) {
      setSpinning(false);
      onToast(err.message || 'Could not spin wheel');
    }
  };

  const formatShortTime = (idx: number) => `${Math.floor(idx / 8) + 1}s`;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'linear-gradient(180deg, #38bdf8 0%, #0284c7 55%, #7f1d1d 100%)',
        color: '#fff',
        position: 'relative',
      }}
    >
      {/* Top Bar (Round + Ranking Crown + Sound + Rules + Mode Toggle) */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px 6px' }}>
        <button onClick={onBack} style={topPillStyle}>‹ Back</button>
        <div style={{ fontSize: 11, fontWeight: 800, color: '#082f49' }}>Current Round {roundNum}</div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button onClick={toggleSound} style={topCircleStyle} title="Toggle Sound">
            {soundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
          <button onClick={() => setShowRulesModal(true)} style={topPillStyle}>
            Rule ›
          </button>
        </div>
      </div>

      {/* Mode Switch + King Ranking Button */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 12px 6px' }}>
        <button
          onClick={() => setShowRankModal(true)}
          style={{
            background: 'linear-gradient(135deg, #fde047, #f59e0b)',
            border: '2px solid #fff',
            borderRadius: 999,
            padding: '4px 10px',
            color: '#451a03',
            fontWeight: 900,
            fontSize: 11,
            cursor: 'pointer',
          }}
        >
          👑 Raja Rank
        </button>

        <div style={{ display: 'flex', background: 'rgba(0,0,0,0.28)', borderRadius: 999, padding: 3, gap: 4 }}>
          <button
            onClick={() => setPractice(false)}
            style={{
              ...modeChipStyle,
              background: !practice ? 'var(--gold-primary)' : 'transparent',
              color: !practice ? '#2b1b06' : '#fff',
            }}
          >
            🪙 Coins Mode
          </button>
          <button
            onClick={() => setPractice(true)}
            style={{
              ...modeChipStyle,
              background: practice ? '#34d399' : 'transparent',
              color: practice ? '#042116' : '#fff',
            }}
          >
            🎮 Practice
          </button>
        </div>
      </div>

      {/* Host Level-up Purple Motivation Banner (Screenshot #14) */}
      <div
        style={{
          margin: '0 12px 6px',
          borderRadius: 10,
          padding: '5px 10px',
          background: 'linear-gradient(90deg, #5b21b6, #7c3aed)',
          border: '1px solid #c4b5fd',
          fontSize: 11,
          textAlign: 'center',
          fontWeight: 700,
        }}
      >
        Level up karne ke liye 60K Xcoins receive/play karein • Tap any food below!
      </div>

      {/* Ferris Wheel Stage (Screenshot #17) */}
      <div className="scroll-area" style={{ padding: '4px 12px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ position: 'relative', width: 296, height: 296, flexShrink: 0 }}>
          {/* Decorative Brass Ring */}
          <div
            style={{
              position: 'absolute',
              inset: 28,
              borderRadius: '50%',
              border: '8px solid #d97706',
              boxShadow: 'inset 0 0 18px rgba(0,0,0,0.35), 0 0 20px rgba(251,191,36,0.5)',
            }}
          />

          {/* 8 Radial Food Pods */}
          {ITEMS.map((item, idx) => {
            const rad = ((item.angle - 90) * Math.PI) / 180;
            const cx = 148 + Math.cos(rad) * 108;
            const cy = 148 + Math.sin(rad) * 108;
            const isSelected = selectedId === item.id;
            const isLit = highlightIdx === idx;
            const isWin = lastResult?.winner.id === item.id;

            return (
              <button
                key={item.id}
                onClick={() => !spinning && setSelectedId(item.id)}
                style={{
                  position: 'absolute',
                  left: cx - 34,
                  top: cy - 34,
                  width: 68,
                  height: 68,
                  borderRadius: '50%',
                  background: isWin
                    ? '#fef08a'
                    : isLit
                    ? '#fde047'
                    : isSelected
                    ? '#ecfdf5'
                    : '#fffbeb',
                  border: `3.5px solid ${isSelected ? '#16a34a' : isLit ? '#dc2626' : '#f59e0b'}`,
                  boxShadow: isLit ? '0 0 18px #facc15' : '0 4px 10px rgba(0,0,0,0.3)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'transform 0.12s',
                  transform: isLit ? 'scale(1.12)' : 'scale(1)',
                  padding: 2,
                }}
              >
                <span style={{ fontSize: 24, lineHeight: 1 }}>{item.emoji}</span>
                <span style={{ fontSize: 9, fontWeight: 900, color: '#92400e', marginTop: 2 }}>
                  {item.multiplier} times
                </span>
              </button>
            );
          })}

          {/* Center Greedy Cat + Countdown Hub */}
          <div
            style={{
              position: 'absolute',
              left: 148 - 44,
              top: 148 - 44,
              width: 88,
              height: 88,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #fde047, #d97706)',
              border: '3px solid #fff',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              boxShadow: '0 6px 16px rgba(0,0,0,0.35)',
            }}
          >
            <span style={{ fontSize: 28, lineHeight: 1 }}>🐱</span>
            <span style={{ fontSize: 9, fontWeight: 900, color: '#451a03' }}>Samay chunen</span>
            <span style={{ fontSize: 12, fontWeight: 900, color: '#7c2d12' }}>{countdown} s</span>
          </div>
        </div>

        {/* Salad (Veggie Combo 2x) & Pizza (Meat Combo 3.5x) Side Pots */}
        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 10, marginTop: -8, marginBottom: 8 }}>
          <button
            onClick={() => !spinning && setSelectedId('salad')}
            style={{
              flex: 1,
              background: selectedId === 'salad' ? '#16a34a' : '#fffbeb',
              color: selectedId === 'salad' ? '#fff' : '#14532d',
              border: '2.5px solid #f59e0b',
              borderRadius: 16,
              padding: '6px 10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              fontWeight: 900,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            <span>🥗</span>
            <span>Salad (2x)</span>
          </button>
          <button
            onClick={() => !spinning && setSelectedId('pizza')}
            style={{
              flex: 1,
              background: selectedId === 'pizza' ? '#dc2626' : '#fffbeb',
              color: selectedId === 'pizza' ? '#fff' : '#7c2d12',
              border: '2.5px solid #f59e0b',
              borderRadius: 16,
              padding: '6px 10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              fontWeight: 900,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            <span>🍕</span>
            <span>Pizza (3.5x)</span>
          </button>
        </div>

        {/* Wager Board */}
        <div
          style={{
            width: '100%',
            background: 'linear-gradient(180deg, #d97706, #b45309)',
            borderRadius: 16,
            border: '2px solid #fde047',
            padding: 10,
            marginBottom: 8,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 800, color: '#fef3c7', textAlign: 'center', marginBottom: 6 }}>
            Selected: <strong style={{ color: '#fff' }}>{selectedId.toUpperCase()}</strong> • Wager ki rashi chunen
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, marginBottom: 8 }}>
            {WAGERS.map((amt) => {
              const active = wager === amt;
              return (
                <button
                  key={amt}
                  onClick={() => setWager(amt)}
                  style={{
                    background: active ? '#fef08a' : 'rgba(69,26,3,0.45)',
                    border: `2px solid ${active ? '#fff' : '#fbbf24'}`,
                    borderRadius: 10,
                    padding: '6px 2px',
                    color: active ? '#451a03' : '#fff',
                    fontSize: 11,
                    fontWeight: 900,
                    cursor: 'pointer',
                  }}
                >
                  🪙 {amt >= 1000 ? `${amt / 1000}K` : amt}
                </button>
              );
            })}
          </div>
          <button
            disabled={spinning}
            onClick={handleSpin}
            className="gold-btn"
            style={{ width: '100%', padding: '11px', fontSize: 15, boxShadow: '0 4px 12px rgba(0,0,0,0.35)' }}
          >
            {spinning
              ? 'Spinning Wheel...'
              : practice
              ? `Spin Free Practice (${wager.toLocaleString()})`
              : `Spin with ${wager.toLocaleString()} Coins`}
          </button>
        </div>

        {/* Bottom 3 Stats (Screenshot #17) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, width: '100%' }}>
          <div style={bottomStatStyle}>
            <div style={{ fontSize: 10, opacity: 0.85 }}>Aaj ki jeet</div>
            <div style={{ fontSize: 13, fontWeight: 900, color: '#fde047' }}>🪙 {aajKiJeet.toLocaleString()}</div>
          </div>
          <button onClick={() => setShowRecordsModal(true)} style={{ ...bottomStatStyle, cursor: 'pointer' }}>
            <div style={{ fontSize: 10, opacity: 0.85 }}>Mere record</div>
            <div style={{ fontSize: 12, fontWeight: 900, color: '#fff' }}>{records.length} rounds ›</div>
          </button>
          <div style={bottomStatStyle}>
            <div style={{ fontSize: 10, opacity: 0.85 }}>{practice ? 'Practice Chips' : 'Coins balance'}</div>
            <div style={{ fontSize: 13, fontWeight: 900, color: '#fde047' }}>
              🪙 {(practice ? practiceChips : user.coinBalance).toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Screenshot #14: Kal ka Raja / Aaj ka Raja Top-5 Modal */}
      {showRankModal ? (
        <div className="modal-backdrop" onClick={() => setShowRankModal(false)}>
          <div
            className="modal-card"
            style={{ background: 'linear-gradient(180deg, #38bdf8, #0284c7)', border: '3px solid #fde047', color: '#fff' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong>⏳ 12:00:13 Daily Raja</strong>
              <button onClick={() => setShowRankModal(false)} style={{ background: 'none', border: 'none', color: '#fff', fontSize: 18 }}>
                ✕
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12, textAlign: 'center' }}>
              {[
                { label: 'Kal ka raja', entry: kings[1] || kings[0] },
                { label: 'Aaj ka raja', entry: kings[0] },
              ].map((col, idx) => (
                <div key={idx} style={{ background: 'rgba(255,255,255,0.18)', borderRadius: 14, padding: 10 }}>
                  <div style={{ fontSize: 11, fontWeight: 800 }}>{col.label}</div>
                  <div style={{ margin: '6px auto', display: 'flex', justifyContent: 'center' }}>
                    <AvatarDisplay avatarUrl={col.entry?.avatar_url} size={48} frameId="frame_golden_laurel" fallback="👑" />
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 900 }}>{col.entry?.name || 'Awaiting Winner'}</div>
                  <div style={{ fontSize: 11, color: '#fef08a', fontWeight: 800 }}>
                    🐔 {(col.entry?.total_won || 0).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {kings.slice(1, 5).map((k, idx) => (
                <div
                  key={k.id}
                  style={{
                    background: 'rgba(255,255,255,0.2)',
                    borderRadius: 12,
                    padding: '7px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <strong style={{ width: 16 }}>{idx + 2}</strong>
                  <AvatarDisplay avatarUrl={k.avatar_url} size={30} />
                  <span style={{ flex: 1, fontSize: 13, fontWeight: 800 }}>{k.name}</span>
                  <span style={{ fontSize: 12, fontWeight: 900, color: '#fef08a' }}>
                    {(k.total_won || 0).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {showRulesModal ? (
        <div className="modal-backdrop" onClick={() => setShowRulesModal(false)}>
          <div className="modal-card" style={{ color: 'var(--text-dark)' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px' }}>🐱 Greedy Cat Rules</h3>
            <p style={{ fontSize: 13, lineHeight: 1.5, margin: 0 }}>
              1. Pick a food item on the wheel OR choose <strong>Salad (2x)</strong> (Tomato/Pepper/Carrot/Corn) or <strong>Pizza (3.5x)</strong> (Chicken/Lamb/Fish/Shrimp).<br />
              2. Pick your wager (Coins Mode or 100% free Practice Mode) and tap Spin.<br />
              3. Multipliers: Chicken 45x, Fish 25x, Lamb 15x, Shrimp 10x, Veggies 5x.
            </p>
            <button onClick={() => setShowRulesModal(false)} className="emerald-btn" style={{ width: '100%', marginTop: 12 }}>
              Got It ({formatShortTime(countdown)})
            </button>
          </div>
        </div>
      ) : null}

      {showRecordsModal ? (
        <div className="modal-backdrop" onClick={() => setShowRecordsModal(false)}>
          <div className="modal-card" style={{ color: 'var(--text-dark)' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 10px' }}>📜 Mere Game Records</h3>
            {records.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No Coin rounds played yet. Switch to Coins Mode or spin above!</p>
            ) : (
              records.slice(0, 12).map((r) => (
                <div key={r.id} style={{ padding: '7px 0', borderBottom: '1px solid var(--divider)', fontSize: 12, display: 'flex', justifyContent: 'space-between' }}>
                  <span>{r.game_id} (Bet {r.bet_amount})</span>
                  <strong style={{ color: r.payout_amount > 0 ? 'var(--emerald-mid)' : 'var(--danger)' }}>
                    {r.payout_amount > 0 ? `+${r.payout_amount}` : '0'} ({r.multiplier}x)
                  </strong>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

const topPillStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.28)',
  border: '1px solid rgba(255,255,255,0.45)',
  borderRadius: 16,
  padding: '4px 10px',
  color: '#082f49',
  fontSize: 12,
  fontWeight: 800,
  cursor: 'pointer',
};

const topCircleStyle: React.CSSProperties = {
  width: 28,
  height: 28,
  borderRadius: '50%',
  background: 'rgba(0,0,0,0.3)',
  border: 'none',
  color: '#fff',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
};

const modeChipStyle: React.CSSProperties = {
  border: 'none',
  borderRadius: 999,
  padding: '4px 10px',
  fontSize: 11,
  fontWeight: 800,
  cursor: 'pointer',
};

const bottomStatStyle: React.CSSProperties = {
  background: '#fffbeb',
  color: '#7c2d12',
  border: '1.5px solid #fde047',
  borderRadius: 12,
  padding: '6px 8px',
  textAlign: 'center',
};

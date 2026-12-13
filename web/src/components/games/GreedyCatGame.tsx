import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { apiRequest } from '../../api';
import { UserProfile } from '../../types';
import { AvatarDisplay } from '../AvatarDisplay';
import { AuraIcon, AuraIconName } from '../icons/AuraSvgIcons';
import { LiveStageCanvas } from '../LiveStageCanvas';
import { playGameFx, isSoundEnabled, setSoundEnabled } from '../../utils/soundFx';

interface GreedyItem {
  id: string;
  name: string;
  iconName: AuraIconName;
  multiplier: number;
  group: string;
  angle: number;
}

const ITEMS: GreedyItem[] = [
  { id: 'chicken', name: 'Chicken', iconName: 'chicken', multiplier: 45, group: 'pizza', angle: 0 },
  { id: 'tomato', name: 'Tomato', iconName: 'tomato', multiplier: 5, group: 'salad', angle: 45 },
  { id: 'meat', name: 'Lamb', iconName: 'meat', multiplier: 15, group: 'pizza', angle: 90 },
  { id: 'pepper', name: 'Pepper', iconName: 'pepper', multiplier: 5, group: 'salad', angle: 135 },
  { id: 'fish', name: 'Fish', iconName: 'fish', multiplier: 25, group: 'pizza', angle: 180 },
  { id: 'carrot', name: 'Carrot', iconName: 'carrot', multiplier: 5, group: 'salad', angle: 225 },
  { id: 'shrimp', name: 'Shrimp', iconName: 'shrimp', multiplier: 10, group: 'pizza', angle: 270 },
  { id: 'corn', name: 'Corn', iconName: 'corn', multiplier: 5, group: 'salad', angle: 315 },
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
  const [showWinnerSpotlight, setShowWinnerSpotlight] = useState(false);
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
    setShowWinnerSpotlight(false);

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

      const srvId = res.detail?.winningItem?.id || 'tomato';
      const winItem = ITEMS.find((i) => i.id === srvId) || ITEMS[1];
      const winIndex = Math.max(0, ITEMS.findIndex((i) => i.id === winItem.id));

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
          setShowWinnerSpotlight(true);
          window.setTimeout(() => setShowWinnerSpotlight(false), 2300);

          if (practice) {
            setPracticeChips((c) => c - wager + payout);
          } else {
            onRefreshUser();
            onRefreshSummary();
          }
          if (payout > 0) {
            playGameFx('win');
            onToast(`🎉 ${winItem.name} (${winItem.multiplier}x)! Won +${payout.toLocaleString()}!`);
          } else {
            playGameFx('lose');
          }
        }
      }, 85);
    } catch (err: any) {
      setSpinning(false);
      onToast(err.message || 'Could not spin wheel');
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'linear-gradient(180deg, #073859 0%, #06213d 55%, #2b0b18 100%)',
        color: '#fff',
        position: 'relative',
      }}
    >
      <LiveStageCanvas variant="cosmic" density={22} />

      {/* Top Bar */}
      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px 6px' }}>
        <button onClick={onBack} style={topPillStyle}>‹ Back</button>
        <div style={{ fontSize: 11, fontWeight: 800, color: '#bae6fd' }}>Round #{roundNum}</div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button onClick={toggleSound} style={topCircleStyle} title="Toggle Sound">
            {soundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
          <button onClick={() => setShowRulesModal(true)} style={topPillStyle}>
            Rule ›
          </button>
        </div>
      </div>

      {/* Mode Switch + Raja Rank */}
      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 12px 6px' }}>
        <button
          onClick={() => setShowRankModal(true)}
          className="gold-btn"
          style={{ padding: '4px 10px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
        >
          <AuraIcon name="crown" size={14} /> Raja Rank
        </button>

        <div style={{ display: 'flex', background: 'rgba(0,0,0,0.4)', borderRadius: 999, padding: 3, gap: 4 }}>
          <button
            onClick={() => setPractice(false)}
            style={{
              ...modeChipStyle,
              background: !practice ? 'var(--gold-primary)' : 'transparent',
              color: !practice ? '#2b1b06' : '#fff',
            }}
          >
            Coins Mode
          </button>
          <button
            onClick={() => setPractice(true)}
            style={{
              ...modeChipStyle,
              background: practice ? '#34d399' : 'transparent',
              color: practice ? '#042116' : '#fff',
            }}
          >
            Practice
          </button>
        </div>
      </div>

      {/* Ferris Wheel Stage */}
      <div className="scroll-area" style={{ position: 'relative', zIndex: 2, padding: '4px 12px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ position: 'relative', width: 298, height: 298, flexShrink: 0 }}>
          {/* Outer Animated Halo */}
          <div
            className="spin-slow"
            style={{
              position: 'absolute',
              inset: 20,
              borderRadius: '50%',
              border: '3px dashed rgba(245, 194, 66, 0.5)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 30,
              borderRadius: '50%',
              border: '8px solid #d97706',
              boxShadow: 'inset 0 0 22px rgba(0,0,0,0.55), 0 0 24px rgba(251,191,36,0.45)',
            }}
          />

          {/* 8 Radial Vector Food Medallions */}
          {ITEMS.map((item, idx) => {
            const rad = ((item.angle - 90) * Math.PI) / 180;
            const cx = 149 + Math.cos(rad) * 108;
            const cy = 149 + Math.sin(rad) * 108;
            const isSelected = selectedId === item.id;
            const isLit = highlightIdx === idx;
            const isWin = lastResult?.winner.id === item.id;

            return (
              <button
                key={item.id}
                onClick={() => !spinning && setSelectedId(item.id)}
                style={{
                  position: 'absolute',
                  left: cx - 35,
                  top: cy - 35,
                  width: 70,
                  height: 70,
                  borderRadius: '50%',
                  background: isWin
                    ? 'linear-gradient(135deg, #fef08a, #f59e0b)'
                    : isLit
                    ? '#fde047'
                    : isSelected
                    ? '#065f46'
                    : '#131b38',
                  border: `3px solid ${isSelected ? '#34d399' : isLit ? '#ef4444' : '#f5c242'}`,
                  boxShadow: isLit ? '0 0 20px #facc15' : '0 4px 12px rgba(0,0,0,0.45)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'transform 0.1s',
                  transform: isLit ? 'scale(1.14)' : 'scale(1)',
                  padding: 2,
                }}
              >
                <AuraIcon name={item.iconName} size={32} />
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 900,
                    color: isWin || isLit ? '#451a03' : '#fde047',
                    marginTop: 1,
                  }}
                >
                  {item.multiplier}x
                </span>
              </button>
            );
          })}

          {/* Center Greedy Cat Mascot Hub */}
          <div
            style={{
              position: 'absolute',
              left: 149 - 45,
              top: 149 - 45,
              width: 90,
              height: 90,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #ffe994, #d97706)',
              border: '3px solid #fff',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
            }}
          >
            <AuraIcon name="cat" size={38} />
            <span style={{ fontSize: 9, fontWeight: 900, color: '#451a03' }}>Samay chunen</span>
            <span style={{ fontSize: 12, fontWeight: 900, color: '#7c2d12' }}>{countdown}s</span>
          </div>

          {/* Animated Winner Pop Overlay on Wheel */}
          {showWinnerSpotlight && lastResult ? (
            <div
              className="winner-roar-pop"
              style={{
                position: 'absolute',
                inset: 14,
                borderRadius: '50%',
                background:
                  lastResult.payout > 0
                    ? 'radial-gradient(circle, rgba(250,204,21,0.94) 0%, rgba(180,83,9,0.92) 85%)'
                    : 'radial-gradient(circle, rgba(15,23,42,0.94) 0%, rgba(30,41,59,0.92) 85%)',
                border: '3px solid #fff',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 10,
                pointerEvents: 'none',
                textAlign: 'center',
              }}
            >
              <AuraIcon name={lastResult.winner.iconName} size={68} />
              <div style={{ fontSize: 16, fontWeight: 900, color: lastResult.payout > 0 ? '#451a03' : '#fde047', marginTop: 4 }}>
                {lastResult.winner.name.toUpperCase()} ({lastResult.winner.multiplier}x)
              </div>
              <div style={{ fontSize: 13, fontWeight: 900, color: lastResult.payout > 0 ? '#065f46' : '#cbd5e1' }}>
                {lastResult.payout > 0 ? `WON +${lastResult.payout.toLocaleString()}!` : 'Try Next Spin!'}
              </div>
            </div>
          ) : null}
        </div>

        {/* Salad & Pizza Combo Pots */}
        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 10, marginTop: -4, marginBottom: 8 }}>
          <button
            onClick={() => !spinning && setSelectedId('salad')}
            style={{
              flex: 1,
              background: selectedId === 'salad' ? 'linear-gradient(135deg,#16a34a,#065f46)' : 'rgba(20,26,52,0.85)',
              color: '#fff',
              border: `2px solid ${selectedId === 'salad' ? '#34d399' : '#f59e0b'}`,
              borderRadius: 16,
              padding: '7px 10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              fontWeight: 900,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            <AuraIcon name="salad" size={24} />
            <span>Salad (2x)</span>
          </button>
          <button
            onClick={() => !spinning && setSelectedId('pizza')}
            style={{
              flex: 1,
              background: selectedId === 'pizza' ? 'linear-gradient(135deg,#dc2626,#7f1d1d)' : 'rgba(20,26,52,0.85)',
              color: '#fff',
              border: `2px solid ${selectedId === 'pizza' ? '#fca5a5' : '#f59e0b'}`,
              borderRadius: 16,
              padding: '7px 10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              fontWeight: 900,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            <AuraIcon name="pizza" size={24} />
            <span>Pizza (3.5x)</span>
          </button>
        </div>

        {/* Wager Board */}
        <div
          style={{
            width: '100%',
            background: 'linear-gradient(180deg, rgba(180,83,9,0.9), rgba(120,53,15,0.95))',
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
                    background: active ? '#fef08a' : 'rgba(15,20,42,0.65)',
                    border: `2px solid ${active ? '#fff' : '#fbbf24'}`,
                    borderRadius: 10,
                    padding: '6px 2px',
                    color: active ? '#451a03' : '#fff',
                    fontSize: 11,
                    fontWeight: 900,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 3,
                  }}
                >
                  <AuraIcon name="coin" size={14} /> {amt >= 1000 ? `${amt / 1000}K` : amt}
                </button>
              );
            })}
          </div>
          <button
            disabled={spinning}
            onClick={handleSpin}
            className="gold-btn"
            style={{ width: '100%', padding: '11px', fontSize: 15 }}
          >
            {spinning
              ? 'Spinning Ferris Wheel...'
              : practice
              ? `Spin Free Practice (${wager.toLocaleString()})`
              : `Spin with ${wager.toLocaleString()} Coins`}
          </button>
        </div>

        {/* Bottom 3 Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, width: '100%' }}>
          <div style={bottomStatStyle}>
            <div style={{ fontSize: 10, opacity: 0.85 }}>Aaj ki jeet</div>
            <div style={{ fontSize: 13, fontWeight: 900, color: '#fde047' }}>{aajKiJeet.toLocaleString()}</div>
          </div>
          <button onClick={() => setShowRecordsModal(true)} style={{ ...bottomStatStyle, cursor: 'pointer' }}>
            <div style={{ fontSize: 10, opacity: 0.85 }}>Mere record</div>
            <div style={{ fontSize: 12, fontWeight: 900, color: '#fff' }}>{records.length} rounds ›</div>
          </button>
          <div style={bottomStatStyle}>
            <div style={{ fontSize: 10, opacity: 0.85 }}>{practice ? 'Practice Chips' : 'Coins balance'}</div>
            <div style={{ fontSize: 13, fontWeight: 900, color: '#fde047' }}>
              {(practice ? practiceChips : user.coinBalance).toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Daily Raja Modal */}
      {showRankModal ? (
        <div className="modal-backdrop" onClick={() => setShowRankModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong>Daily Raja Leaderboard</strong>
              <button onClick={() => setShowRankModal(false)} style={{ background: 'none', border: 'none', color: '#fff', fontSize: 18 }}>✕</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12, textAlign: 'center' }}>
              {[
                { label: 'Kal ka raja', entry: kings[1] || kings[0] },
                { label: 'Aaj ka raja', entry: kings[0] },
              ].map((col, idx) => (
                <div key={idx} style={{ background: 'rgba(255,255,255,0.1)', borderRadius: 14, padding: 10 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#fde047' }}>{col.label}</div>
                  <div style={{ margin: '6px auto', display: 'flex', justifyContent: 'center' }}>
                    <AvatarDisplay avatarUrl={col.entry?.avatar_url} size={46} frameId="frame_golden_laurel" fallback="👑" />
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 900 }}>{col.entry?.name || 'Awaiting Winner'}</div>
                  <div style={{ fontSize: 11, color: '#6ee7b7', fontWeight: 800 }}>
                    {(col.entry?.total_won || 0).toLocaleString()} Coins
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {showRulesModal ? (
        <div className="modal-backdrop" onClick={() => setShowRulesModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px' }}>Greedy Cat Rules</h3>
            <p style={{ fontSize: 13, lineHeight: 1.5, margin: 0, color: '#cbd5e1' }}>
              Pick any food (5x–45x) OR Salad (2x veggies) / Pizza (3.5x meats) pot, select wager, and spin!
            </p>
            <button onClick={() => setShowRulesModal(false)} className="emerald-btn" style={{ width: '100%', marginTop: 12 }}>Got It</button>
          </div>
        </div>
      ) : null}

      {showRecordsModal ? (
        <div className="modal-backdrop" onClick={() => setShowRecordsModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 10px' }}>Mere Game Records</h3>
            {records.length === 0 ? (
              <p style={{ fontSize: 13, color: '#94a3b8' }}>No Coin rounds played yet.</p>
            ) : (
              records.slice(0, 12).map((r) => (
                <div key={r.id} style={{ padding: '7px 0', borderBottom: '1px solid var(--divider)', fontSize: 12, display: 'flex', justifyContent: 'space-between' }}>
                  <span>{r.game_id} (Bet {r.bet_amount})</span>
                  <strong style={{ color: r.payout_amount > 0 ? '#34d399' : '#f87171' }}>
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
  background: 'rgba(255,255,255,0.16)',
  border: '1px solid rgba(255,255,255,0.35)',
  borderRadius: 16,
  padding: '4px 10px',
  color: '#fff',
  fontSize: 12,
  fontWeight: 800,
  cursor: 'pointer',
};

const topCircleStyle: React.CSSProperties = {
  width: 28,
  height: 28,
  borderRadius: '50%',
  background: 'rgba(0,0,0,0.4)',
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
  background: 'rgba(15, 20, 42, 0.9)',
  color: '#fff',
  border: '1.5px solid rgba(245, 194, 66, 0.55)',
  borderRadius: 12,
  padding: '6px 8px',
  textAlign: 'center',
};

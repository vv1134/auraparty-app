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
  spriteUrl: string;
  multiplier: number;
  group: string;
  angle: number;
}

const ITEMS: GreedyItem[] = [
  { id: 'chicken', name: 'Roast Chicken', iconName: 'chicken', spriteUrl: '/assets/games/sprites/food_chicken.png', multiplier: 45, group: 'pizza', angle: 0 },
  { id: 'tomato', name: 'Ruby Tomato', iconName: 'tomato', spriteUrl: '/assets/games/sprites/food_tomato.png', multiplier: 5, group: 'salad', angle: 45 },
  { id: 'meat', name: 'Prime Steak', iconName: 'meat', spriteUrl: '/assets/games/sprites/food_meat.png', multiplier: 15, group: 'pizza', angle: 90 },
  { id: 'pepper', name: 'Bell Pepper', iconName: 'pepper', spriteUrl: '/assets/games/sprites/food_pepper.png', multiplier: 5, group: 'salad', angle: 135 },
  { id: 'fish', name: 'Emperor Fish', iconName: 'fish', spriteUrl: '/assets/games/sprites/food_fish.png', multiplier: 25, group: 'pizza', angle: 180 },
  { id: 'carrot', name: 'Gold Carrot', iconName: 'carrot', spriteUrl: '/assets/games/sprites/food_carrot.png', multiplier: 5, group: 'salad', angle: 225 },
  { id: 'shrimp', name: 'Tiger Shrimp', iconName: 'shrimp', spriteUrl: '/assets/games/sprites/food_shrimp.png', multiplier: 10, group: 'pizza', angle: 270 },
  { id: 'corn', name: 'Royal Corn', iconName: 'corn', spriteUrl: '/assets/games/sprites/food_corn.png', multiplier: 5, group: 'salad', angle: 315 },
];

const WAGERS = [30000, 100000, 300000, 1000000, 5000000];
const VEG_IDS = ['tomato', 'pepper', 'carrot', 'corn'];
const NONVEG_IDS = ['shrimp', 'meat', 'fish', 'chicken'];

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
  kings = [],
  aajKiJeet = 0,
  records = [],
  onRefreshUser,
  onRefreshSummary,
  onToast,
  onBack,
}: GreedyCatGameProps) {
  const [useFunWallet, setUseFunWallet] = useState(user.coinBalance < 30000);
  const [stakes, setStakes] = useState<Record<string, number>>({ tomato: 30000 });
  const [chip, setChip] = useState<number>(30000);
  const [spinning, setSpinning] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState<number>(0);
  const [countdown, setCountdown] = useState(18);
  const [lastResult, setLastResult] = useState<{ winner: GreedyItem; payout: number } | null>(null);
  const [showWinnerSpotlight, setShowWinnerSpotlight] = useState(false);
  const [resetSeconds, setResetSeconds] = useState(0);
  const [showRankModal, setShowRankModal] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showRecordsModal, setShowRecordsModal] = useState(false);

  useEffect(() => {
    (window as any).__AURAPARTY_ACTIVE_GAME_BUSY__ = spinning;
    return () => {
      (window as any).__AURAPARTY_ACTIVE_GAME_BUSY__ = false;
    };
  }, [spinning]);
  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const computeSyncedRound = () => 775800 + (Math.floor(Date.now() / 18000) % 99999);
  const computeSyncedCountdown = () => 18 - (Math.floor(Date.now() / 1000) % 18);
  const [roundNum, setRoundNum] = useState(computeSyncedRound);

  const totalWager = Object.values(stakes).reduce((acc, v) => acc + Number(v || 0), 0);
  const availableBalance = useFunWallet ? Number(user.funCoins || 0) : user.coinBalance;

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(computeSyncedCountdown());
      setRoundNum(computeSyncedRound());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const resetRoundNow = () => {
    setResetSeconds(0);
    setShowWinnerSpotlight(false);
    setLastResult(null);
    setHighlightIdx(0);
    setStakes({});
    setCountdown(computeSyncedCountdown());
  };

  useEffect(() => {
    if (resetSeconds <= 0) return;
    const id = window.setTimeout(() => {
      if (resetSeconds <= 1) {
        resetRoundNow();
      } else {
        setResetSeconds((s) => s - 1);
      }
    }, 1000);
    return () => window.clearTimeout(id);
  }, [resetSeconds]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
  };

  const applyPlateBet = (id: string) => {
    if (spinning) return;
    setStakes((prev) => ({ ...prev, [id]: (prev[id] || 0) + chip }));
  };

  const applyGroupMultiBet = (ids: string[], label: string) => {
    if (spinning) return;
    setStakes((prev) => {
      const next = { ...prev };
      for (const id of ids) next[id] = (next[id] || 0) + chip;
      return next;
    });
    onToast(`${label}: +${chip} applied to all 4 plates!`);
  };

  const handleSpin = async () => {
    if (spinning) return;
    if (totalWager < 30000) {
      onToast('Minimum bet is 30,000 Coins! Select a plate, Salad (5x), or Non-Veg (10x–45x).');
      return;
    }
    if (availableBalance < totalWager) {
      onToast(
        useFunWallet
          ? 'Not enough Fun Coins! Switch to Real Coins or contact an Official Merchant.'
          : 'Not enough Real Coins! Buy from an Official Merchant or switch to Fun Coins.'
      );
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
          betAmount: totalWager,
          currency: useFunWallet ? 'FUN' : 'COIN',
          practice: false,
          choice: { stakes },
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
          setResetSeconds(3);

          onRefreshUser();
          onRefreshSummary();
          if (payout > 0) {
            playGameFx('win');
            onToast(`🎉 ${winItem.name} (${winItem.multiplier}x)! Won +${payout.toLocaleString()} ${useFunWallet ? 'Fun' : 'Real'} Coins!`);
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

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        width: '100%',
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

        <div style={{ display: 'flex', background: 'rgba(0,0,0,0.45)', borderRadius: 999, padding: 3, gap: 4 }}>
          <button
            onClick={() => setUseFunWallet(false)}
            style={{
              ...modeChipStyle,
              background: !useFunWallet ? 'var(--gold-primary)' : 'transparent',
              color: !useFunWallet ? '#2b1b06' : '#fff',
            }}
          >
            Real Coins
          </button>
          <button
            onClick={() => setUseFunWallet(true)}
            style={{
              ...modeChipStyle,
              background: useFunWallet ? '#38bdf8' : 'transparent',
              color: useFunWallet ? '#042116' : '#fff',
            }}
          >
            Fun Coins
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

          {/* 8 Radial Vector Food Medallions with Stacked Bet Chips */}
          {ITEMS.map((item, idx) => {
            const rad = ((item.angle - 90) * Math.PI) / 180;
            const cx = 149 + Math.cos(rad) * 108;
            const cy = 149 + Math.sin(rad) * 108;
            const plateBet = stakes[item.id] || 0;
            const isSelected = plateBet > 0;
            const isLit = highlightIdx === idx;
            const isWin = lastResult?.winner.id === item.id;

            return (
              <button
                key={item.id}
                onClick={() => applyPlateBet(item.id)}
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
                    ? item.group === 'salad'
                      ? '#065f46'
                      : '#7f1d1d'
                    : '#131b38',
                  border: `3px solid ${isSelected ? '#34d399' : isLit ? '#ef4444' : '#f5c242'}`,
                  boxShadow: isLit ? '0 0 22px #facc15' : '0 4px 12px rgba(0,0,0,0.45)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'transform 0.1s',
                  transform: isLit ? 'scale(1.15)' : 'scale(1)',
                  padding: 2,
                }}
              >
                <img
                  src={item.spriteUrl}
                  alt={item.name}
                  style={{
                    width: 44,
                    height: 44,
                    objectFit: 'contain',
                  }}
                />
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 900,
                    color: isWin || isLit ? '#451a03' : '#fde047',
                    marginTop: -2,
                  }}
                >
                  {item.multiplier}x
                </span>
                {plateBet > 0 ? (
                  <span
                    style={{
                      position: 'absolute',
                      top: -5,
                      right: -4,
                      background: '#38bdf8',
                      color: '#0f172a',
                      fontSize: 8,
                      fontWeight: 900,
                      padding: '1px 5px',
                      borderRadius: 999,
                      border: '1px solid #fff',
                    }}
                  >
                    {plateBet >= 1000 ? `${(plateBet / 1000).toFixed(plateBet % 1000 === 0 ? 0 : 1)}K` : plateBet}
                  </span>
                ) : null}
              </button>
            );
          })}

          {/* Center Gemini Crowned Lucky Cat Mascot Hub */}
          <div
            style={{
              position: 'absolute',
              left: 149 - 46,
              top: 149 - 46,
              width: 92,
              height: 92,
              borderRadius: '50%',
              background: 'radial-gradient(circle, #fffbeb 0%, #f59e0b 75%, #92400e 100%)',
              border: '3px solid #fde047',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              boxShadow: '0 6px 24px rgba(245,158,11,0.55)',
            }}
          >
            <img
              src="/assets/games/sprites/cat_mascot_king.png"
              alt="Lucky Cat"
              style={{ width: 52, height: 52, objectFit: 'contain', marginBottom: -4 }}
            />
            <span style={{ fontSize: 12, fontWeight: 900, color: '#7c2d12', lineHeight: 1.1 }}>{countdown}s</span>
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
                pointerEvents: 'auto',
                cursor: 'pointer',
                textAlign: 'center',
              }}
              onClick={resetRoundNow}
            >
              <img
                src={lastResult.winner.spriteUrl}
                alt={lastResult.winner.name}
                style={{ width: 88, height: 88, objectFit: 'contain' }}
              />
              <div style={{ fontSize: 16, fontWeight: 900, color: lastResult.payout > 0 ? '#451a03' : '#fde047', marginTop: 4 }}>
                {lastResult.winner.name.toUpperCase()} ({lastResult.winner.multiplier}x)
              </div>
              <div style={{ fontSize: 13, fontWeight: 900, color: lastResult.payout > 0 ? '#065f46' : '#cbd5e1' }}>
                {lastResult.payout > 0 ? `WON +${lastResult.payout.toLocaleString()}!` : 'Try Next Spin!'}
              </div>
              <div
                style={{
                  marginTop: 6,
                  padding: '3px 10px',
                  borderRadius: 999,
                  background: 'rgba(0,0,0,0.45)',
                  color: '#fff',
                  fontSize: 10,
                  fontWeight: 900,
                }}
              >
                Next round in {resetSeconds || 3}s • Tap to skip
              </div>
            </div>
          ) : null}
        </div>

        {/* Salad 5x & Non-Veg 10x–45x Multi-Apply Basket Buttons */}
        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 8, marginTop: -2, marginBottom: 8 }}>
          <button
            onClick={() => applyGroupMultiBet(VEG_IDS, '🥗 Salad 5x')}
            style={{
              flex: 1,
              background: 'linear-gradient(135deg,#16a34a,#065f46)',
              color: '#fff',
              border: '2px solid #34d399',
              borderRadius: 16,
              padding: '7px 8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              fontWeight: 900,
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            <img src="/assets/games/sprites/food_tomato.png" alt="Salad" style={{ width: 28, height: 28, objectFit: 'contain' }} />
            <div style={{ textAlign: 'left', lineHeight: 1.15 }}>
              <div>SALAD (5x All 4)</div>
              <div style={{ fontSize: 9, opacity: 0.9 }}>Multi-Apply +{chip}</div>
            </div>
          </button>
          <button
            onClick={() => applyGroupMultiBet(NONVEG_IDS, '🍖 Non-Veg 10x–45x')}
            style={{
              flex: 1,
              background: 'linear-gradient(135deg,#dc2626,#7f1d1d)',
              color: '#fff',
              border: '2px solid #fbbf24',
              borderRadius: 16,
              padding: '7px 8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              fontWeight: 900,
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            <img src="/assets/games/sprites/food_chicken.png" alt="Non-Veg" style={{ width: 28, height: 28, objectFit: 'contain' }} />
            <div style={{ textAlign: 'left', lineHeight: 1.15 }}>
              <div>NON-VEG (10–45x)</div>
              <div style={{ fontSize: 9, opacity: 0.9 }}>Multi-Apply +{chip}</div>
            </div>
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, fontWeight: 800, color: '#fef3c7', marginBottom: 6 }}>
            <span>
              Total Stake: <strong style={{ color: '#fff' }}>{totalWager.toLocaleString()}</strong> ({Object.keys(stakes).length} plates)
            </span>
            <button
              onClick={() => !spinning && setStakes({})}
              style={{
                background: 'rgba(0,0,0,0.4)',
                border: '1px solid #fde047',
                borderRadius: 999,
                padding: '2px 8px',
                color: '#fde047',
                fontSize: 10,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Clear Bets
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6, marginBottom: 8 }}>
            {WAGERS.map((amt) => {
              const active = chip === amt;
              return (
                <button
                  key={amt}
                  onClick={() => setChip(amt)}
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
                  <AuraIcon name={useFunWallet ? 'fun_coin' : 'coin'} size={14} /> {amt >= 1000000 ? `${amt / 1000000}M` : amt >= 1000 ? `${amt / 1000}K` : amt}
                </button>
              );
            })}
          </div>
          <button
            disabled={spinning || resetSeconds > 0}
            onClick={handleSpin}
            className="gold-btn"
            style={{ width: '100%', padding: '11px', fontSize: 15 }}
          >
            {spinning
              ? 'Spinning Ferris Wheel...'
              : resetSeconds > 0
              ? `Next round ready in ${resetSeconds}s...`
              : useFunWallet
              ? `Spin Fun Wallet (${totalWager.toLocaleString()})`
              : `Bet & Spin (${totalWager.toLocaleString()} Real Coins)`}
          </button>
        </div>

        {/* Bottom 3 Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, width: '100%' }}>
          <div style={bottomStatStyle}>
            <div style={{ fontSize: 10, opacity: 0.85 }}>Aaj ki jeet</div>
            <div style={{ fontSize: 13, fontWeight: 900, color: '#fde047' }}>{aajKiJeet.toLocaleString()}</div>
          </div>
          <button onClick={() => setShowRecordsModal(true)} style={{ ...bottomStatStyle, cursor: 'pointer' }}>
            <div style={{ fontSize: 10, opacity: 0.85 }}>Mere record</div>
            <div style={{ fontSize: 12, fontWeight: 900, color: '#fff' }}>{records.length} rounds ›</div>
          </button>
          <div style={bottomStatStyle}>
            <div style={{ fontSize: 10, opacity: 0.85 }}>{useFunWallet ? 'Fun Coins' : 'Real Coins'}</div>
            <div style={{ fontSize: 13, fontWeight: 900, color: useFunWallet ? '#38bdf8' : '#fde047' }}>
              {availableBalance.toLocaleString()}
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
              4 Veg/Salad items pay 5x each! 4 Non-Veg items pay 10x, 15x, 25x, and 45x! Tap plates directly OR tap SALAD / NON-VEG to multi-apply bets across all 4 plates at once!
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

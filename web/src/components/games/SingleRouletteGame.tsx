import { useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '../../api';
import { UserProfile } from '../../types';
import { playGameFx } from '../../utils/soundFx';
import { AuraIcon } from '../icons/AuraSvgIcons';
import { LiveStageCanvas } from '../LiveStageCanvas';

interface SingleRouletteGameProps {
  user: UserProfile;
  onRefreshUser: () => void;
  onRefreshSummary: () => void;
  onToast: (msg: string) => void;
  onBack: () => void;
}

interface RouletteBet {
  target: string;
  amount: number;
}

const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];
const RED_SET = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const MIN_TOTAL_BET = 30000;
const CHIP_VALUES = [10000, 30000, 100000, 300000, 1000000];
const CHIP_COLORS: Record<number, { bg: string; border: string }> = {
  10000: { bg: '#0284c7', border: '#bae6fd' },
  30000: { bg: '#059669', border: '#a7f3d0' },
  100000: { bg: '#9333ea', border: '#f5d0fe' },
  300000: { bg: '#dc2626', border: '#fecaca' },
  1000000: { bg: '#b45309', border: '#fde047' },
};
const RACETRACK_VOISINS = [22, 18, 29, 7, 28];
const RACETRACK_TIERS = [27, 13, 36, 11];
const RACETRACK_ORPHELINS = [1, 20, 14, 31];

function pocketColor(n: number): 'green' | 'red' | 'black' {
  if (n === 0) return 'green';
  return RED_SET.has(n) ? 'red' : 'black';
}

function fmtChip(v: number): string {
  if (v >= 1000000) return `${(v / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(v);
}

export function SingleRouletteGame({
  user,
  onRefreshUser,
  onRefreshSummary,
  onToast,
  onBack,
}: SingleRouletteGameProps) {
  const [useFunWallet, setUseFunWallet] = useState(user.coinBalance < MIN_TOTAL_BET);
  const [selectedChip, setSelectedChip] = useState<number>(30000);
  const [localBets, setLocalBets] = useState<RouletteBet[]>([]);
  const [lastRoundBets, setLastRoundBets] = useState<RouletteBet[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [wheelDeg, setWheelDeg] = useState(0);
  const [ballDeg, setBallDeg] = useState(0);
  const [luckyPreview, setLuckyPreview] = useState<Array<{ num: number; mult: number }>>([
    { num: 7, mult: 100 },
    { num: 17, mult: 150 },
    { num: 29, mult: 88 },
  ]);
  const [history, setHistory] = useState<Array<{ num: number; color: 'green' | 'red' | 'black'; luckyMult?: number | null }>>([]);
  const [lastResultMsg, setLastResultMsg] = useState('Place chips (min 30K total) & spin the Royal Wheel!');
  const [lastWinBanner, setLastWinBanner] = useState<{ winNum: number; winColor: 'green' | 'red' | 'black'; payout: number; luckyMult?: number | null } | null>(null);

  const spinTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
    };
  }, []);

  const availableBalance = useFunWallet ? Number(user.funCoins || 0) : user.coinBalance;
  const totalLocalStaked = useMemo(() => localBets.reduce((sum, b) => sum + b.amount, 0), [localBets]);

  const stakeByTarget = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of localBets) {
      map.set(b.target, (map.get(b.target) || 0) + b.amount);
    }
    return map;
  }, [localBets]);

  const luckyMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const ln of luckyPreview) map.set(ln.num, ln.mult);
    return map;
  }, [luckyPreview]);

  const boardRows = useMemo(
    () => [
      Array.from({ length: 12 }, (_, c) => (c + 1) * 3),
      Array.from({ length: 12 }, (_, c) => c * 3 + 2),
      Array.from({ length: 12 }, (_, c) => c * 3 + 1),
    ],
    []
  );

  const canBet = !spinning;

  const placeSingleBet = (target: string, amountOverride?: number) => {
    if (!canBet) return;
    const roomLeft = availableBalance - totalLocalStaked;
    const amt = Math.min(amountOverride ?? selectedChip, roomLeft);
    if (amt <= 0) {
      onToast(useFunWallet ? 'Not enough Fun Coins!' : 'Not enough Real Coins!');
      return;
    }
    playGameFx('dice');
    setLocalBets((prev) => [...prev, { target, amount: amt }]);
  };

  const placeSectorCallBet = (nums: number[]) => {
    if (!canBet) return;
    const avail = availableBalance - totalLocalStaked;
    const chipEach = Math.min(selectedChip, Math.floor(avail / nums.length));
    if (chipEach <= 0) {
      onToast('Not enough balance for sector call bet');
      return;
    }
    playGameFx('dice');
    setLocalBets((prev) => [...prev, ...nums.map((n) => ({ target: `n:${n}`, amount: chipEach }))]);
  };

  const handleSpin = async () => {
    if (spinning) return;
    if (localBets.length === 0 || totalLocalStaked < MIN_TOTAL_BET) {
      onToast(`Place at least ${fmtChip(MIN_TOTAL_BET)} total bet on the table!`);
      return;
    }
    if (availableBalance < totalLocalStaked) {
      onToast('Insufficient balance for placed chips!');
      return;
    }

    setSpinning(true);
    setLastRoundBets(localBets);
    playGameFx('spin');

    try {
      const res = await apiRequest<{
        payoutAmount: number;
        multiplier: number;
        detail: {
          winNum: number;
          winColor: 'green' | 'red' | 'black';
          luckyNumbers: Array<{ num: number; mult: number }>;
          luckyMult: number | null;
        };
      }>('/api/games/play', {
        method: 'POST',
        body: {
          gameId: 'royal_roulette',
          betAmount: totalLocalStaked,
          currency: useFunWallet ? 'FUN' : 'COIN',
          practice: false,
          choice: { bets: localBets },
        },
      });

      const winNum = Number(res.detail.winNum);
      const winColor = res.detail.winColor;
      const idx = Math.max(0, WHEEL_ORDER.indexOf(winNum));
      const pocketCenterDeg = idx * (360 / 37);

      setWheelDeg((prev) => prev + 1080 + (360 - (prev % 360)));
      setBallDeg((prev) => {
        const base = Math.ceil(prev / 360) * 360;
        return base - 1440 + pocketCenterDeg;
      });

      if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
      spinTimerRef.current = window.setTimeout(() => {
        setSpinning(false);
        setLuckyPreview(res.detail.luckyNumbers || luckyPreview);
        setHistory((prev) => [{ num: winNum, color: winColor, luckyMult: res.detail.luckyMult }, ...prev].slice(0, 14));
        setLastWinBanner({ winNum, winColor, payout: res.payoutAmount, luckyMult: res.detail.luckyMult });
        onRefreshUser();
        onRefreshSummary();

        if (res.payoutAmount > 0) {
          playGameFx('win');
          const luckyNote = res.detail.luckyMult ? ` ⚡ ${res.detail.luckyMult}x LUCKY!` : '';
          setLastResultMsg(`🎡 Ball landed on ${winNum} (${winColor.toUpperCase()}) • Won ${fmtChip(res.payoutAmount)}!${luckyNote}`);
          onToast(`🎡 ${winNum} ${winColor.toUpperCase()}! Won ${fmtChip(res.payoutAmount)}!`);
        } else {
          playGameFx('lose');
          setLastResultMsg(`🎡 Landed on ${winNum} (${winColor.toUpperCase()}) — Place chips or tap Rebet!`);
        }
      }, 2200);
    } catch (err: any) {
      setSpinning(false);
      onToast(err?.message || 'Roulette spin failed');
    }
  };

  const renderChipBadge = (amt: number | undefined) => {
    if (!amt) return null;
    return (
      <span
        style={{
          position: 'absolute',
          top: -4,
          right: -4,
          background: 'linear-gradient(135deg, #fde047, #f59e0b)',
          color: '#1c1204',
          borderRadius: 999,
          fontSize: 8,
          fontWeight: 900,
          padding: '0 4px',
          border: '1px solid #fff',
          boxShadow: '0 2px 5px rgba(0,0,0,0.65)',
          zIndex: 4,
          pointerEvents: 'none',
        }}
      >
        {fmtChip(amt)}
      </span>
    );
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
        background: 'linear-gradient(180deg, #07392c 0%, #051c16 55%, #030911 100%)',
        color: '#fff',
        position: 'relative',
      }}
    >
      <LiveStageCanvas variant="gold" density={20} />

      {/* Top Bar */}
      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px' }}>
        <button
          type="button"
          onClick={onBack}
          style={{
            background: 'rgba(255,255,255,0.14)',
            border: '1px solid rgba(255,255,255,0.2)',
            borderRadius: 14,
            padding: '5px 10px',
            color: '#fff',
            fontSize: 12,
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          ‹ Back
        </button>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <AuraIcon name="crown" size={18} />
          <strong style={{ fontSize: 14, color: '#fde047', letterSpacing: 0.4 }}>ROYAL ROULETTE</strong>
        </div>
        <button
          type="button"
          disabled={spinning}
          onClick={() => setUseFunWallet((p) => !p)}
          style={{
            border: 'none',
            borderRadius: 14,
            padding: '5px 10px',
            background: useFunWallet ? '#38bdf8' : 'var(--gold-primary)',
            color: '#111',
            fontSize: 11,
            fontWeight: 900,
            cursor: spinning ? 'not-allowed' : 'pointer',
          }}
        >
          {useFunWallet ? 'Fun Wallet' : 'Real Coins'}
        </button>
      </div>

      {/* Balance Strip */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 12px',
          background: 'rgba(0,0,0,0.45)',
          borderTop: '1px solid rgba(250,204,21,0.22)',
          borderBottom: '1px solid rgba(250,204,21,0.22)',
          fontSize: 11.5,
        }}
      >
        <span style={{ fontWeight: 800, color: useFunWallet ? '#38bdf8' : '#fde047', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <AuraIcon name={useFunWallet ? 'fun_coin' : 'coin'} size={15} />
          {useFunWallet ? `Fun: ${availableBalance.toLocaleString()}` : `Real: ${availableBalance.toLocaleString()}`}
        </span>
        <span style={{ fontSize: 10.5, fontWeight: 800, color: totalLocalStaked >= MIN_TOTAL_BET ? '#6ee7b7' : '#fbbf24' }}>
          Bet: {fmtChip(totalLocalStaked)} {totalLocalStaked < MIN_TOTAL_BET ? `(Min ${fmtChip(MIN_TOTAL_BET)})` : '✓'}
        </span>
      </div>

      <div className="scroll-area" style={{ position: 'relative', zIndex: 2, padding: '8px 10px 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* European Wheel + Jili Fortune Lucky Numbers + History */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '124px 1fr',
            gap: 10,
            alignItems: 'center',
            background: 'radial-gradient(circle at 25% 50%, #083d2e 0%, #04130f 90%)',
            border: '1.5px solid rgba(250, 204, 21, 0.45)',
            borderRadius: 16,
            padding: 10,
          }}
        >
          {/* 37-Pocket Wheel */}
          <div style={{ position: 'relative', width: 118, height: 118, margin: '0 auto' }}>
            <svg
              viewBox="0 0 120 120"
              style={{
                width: '100%',
                height: '100%',
                transform: `rotate(${wheelDeg}deg)`,
                transition: spinning ? 'transform 2.1s cubic-bezier(0.12, 0.88, 0.22, 1)' : 'none',
              }}
            >
              <circle cx="60" cy="60" r="58" fill="#5c280b" stroke="#f59e0b" strokeWidth="3" />
              {WHEEL_ORDER.map((num, idx) => {
                const a1 = ((idx - 0.5) * 360) / 37 - 90;
                const a2 = ((idx + 0.5) * 360) / 37 - 90;
                const rad1 = (a1 * Math.PI) / 180;
                const rad2 = (a2 * Math.PI) / 180;
                const x1 = 60 + Math.cos(rad1) * 53;
                const y1 = 60 + Math.sin(rad1) * 53;
                const x2 = 60 + Math.cos(rad2) * 53;
                const y2 = 60 + Math.sin(rad2) * 53;
                const col = pocketColor(num) === 'green' ? '#059669' : pocketColor(num) === 'red' ? '#dc2626' : '#0f172a';
                const midRad = ((a1 + a2) * 0.5 * Math.PI) / 180;
                const tx = 60 + Math.cos(midRad) * 43;
                const ty = 60 + Math.sin(midRad) * 43;
                return (
                  <g key={num}>
                    <path
                      d={`M60,60 L${x1.toFixed(1)},${y1.toFixed(1)} A53,53 0 0,1 ${x2.toFixed(1)},${y2.toFixed(1)} Z`}
                      fill={col}
                      stroke="#eab308"
                      strokeWidth="0.45"
                    />
                    <text x={tx.toFixed(1)} y={ty.toFixed(1)} fill="#fff" fontSize="4.6" fontWeight="800" textAnchor="middle" dominantBaseline="central">
                      {num}
                    </text>
                  </g>
                );
              })}
              <circle cx="60" cy="60" r="26" fill="#064e3b" stroke="#fde047" strokeWidth="1.8" />
              <circle cx="60" cy="60" r="8" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.5" />
            </svg>

            <div
              style={{
                position: 'absolute',
                inset: 0,
                transform: `rotate(${ballDeg}deg)`,
                transition: spinning ? 'transform 2.1s cubic-bezier(0.08, 0.9, 0.18, 1)' : 'none',
                pointerEvents: 'none',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: 8,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: 9,
                  height: 9,
                  borderRadius: '50%',
                  background: 'radial-gradient(circle at 35% 30%, #ffffff, #fde047 65%, #b45309)',
                  boxShadow: '0 0 8px #fde047',
                }}
              />
            </div>

            {lastWinBanner && !spinning ? (
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  background:
                    lastWinBanner.winColor === 'green'
                      ? '#059669'
                      : lastWinBanner.winColor === 'red'
                      ? '#dc2626'
                      : '#0f172a',
                  border: '2px solid #fde047',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 900,
                  fontSize: 13,
                  boxShadow: '0 0 12px rgba(0,0,0,0.8)',
                }}
              >
                {lastWinBanner.winNum}
              </div>
            ) : null}
          </div>

          {/* Lucky Numbers + Roadmap */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <div style={{ fontSize: 10, fontWeight: 900, color: '#fde047' }}>
              ⚡ ROYAL MULTIPLIERS (UP TO 200x)
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              {luckyPreview.map((ln) => {
                const col = pocketColor(ln.num);
                return (
                  <button
                    key={ln.num}
                    type="button"
                    disabled={!canBet}
                    onClick={() => placeSingleBet(`n:${ln.num}`)}
                    style={{
                      flex: 1,
                      padding: '4px 3px',
                      borderRadius: 10,
                      border: '1.5px solid #fde047',
                      background:
                        col === 'green'
                          ? '#065f46'
                          : col === 'red'
                          ? 'linear-gradient(135deg,#991b1b,#dc2626)'
                          : 'linear-gradient(135deg,#1e293b,#090d16)',
                      color: '#fff',
                      cursor: canBet ? 'pointer' : 'default',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 900 }}>{ln.num}</div>
                    <div style={{ fontSize: 9, fontWeight: 900, color: '#fde047' }}>{ln.mult}x</div>
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 4, overflowX: 'auto', scrollbarWidth: 'none' }}>
              {history.length === 0 ? (
                <span style={{ fontSize: 9.5, color: '#94a3b8' }}>Instant Solo Spin • Recent spins show here</span>
              ) : (
                history.map((h, i) => (
                  <span
                    key={i}
                    style={{
                      flexShrink: 0,
                      minWidth: 22,
                      height: 20,
                      padding: '0 4px',
                      borderRadius: 6,
                      fontSize: 10,
                      fontWeight: 900,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: h.color === 'green' ? '#059669' : h.color === 'red' ? '#dc2626' : '#1e293b',
                      border: i === 0 ? '1.5px solid #fde047' : '1px solid rgba(255,255,255,0.2)',
                    }}
                  >
                    {h.num}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Status Pill */}
        <div
          style={{
            textAlign: 'center',
            fontSize: 11,
            fontWeight: 800,
            color: '#fef08a',
            background: 'rgba(0,0,0,0.38)',
            borderRadius: 8,
            padding: '5px 8px',
          }}
        >
          {lastResultMsg}
        </div>

        {/* Racetrack Call Bets */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
          {[
            { label: 'Voisins', fn: () => placeSectorCallBet(RACETRACK_VOISINS) },
            { label: 'Tiers', fn: () => placeSectorCallBet(RACETRACK_TIERS) },
            { label: 'Orphelins', fn: () => placeSectorCallBet(RACETRACK_ORPHELINS) },
            { label: '⚡ Lucky 3', fn: () => placeSectorCallBet(luckyPreview.map((x) => x.num)) },
          ].map((rb) => (
            <button
              key={rb.label}
              type="button"
              disabled={!canBet}
              onClick={rb.fn}
              style={{
                padding: '5px 4px',
                borderRadius: 8,
                border: '1px solid rgba(250,204,21,0.45)',
                background: 'rgba(15, 23, 42, 0.85)',
                color: '#fde047',
                fontSize: 9.5,
                fontWeight: 800,
                cursor: canBet ? 'pointer' : 'default',
              }}
            >
              {rb.label}
            </button>
          ))}
        </div>

        {/* Felt Table */}
        <div
          style={{
            background: 'linear-gradient(160deg, #064e3b, #022c22)',
            border: '1.5px solid #ca8a04',
            borderRadius: 12,
            padding: 6,
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <button
            type="button"
            disabled={!canBet}
            onClick={() => placeSingleBet('n:0')}
            style={{
              position: 'relative',
              padding: '5px 0',
              borderRadius: 7,
              border: luckyMap.has(0) ? '1.5px solid #fde047' : '1px solid rgba(255,255,255,0.28)',
              background: '#059669',
              color: '#fff',
              fontWeight: 900,
              fontSize: 12,
              cursor: canBet ? 'pointer' : 'default',
            }}
          >
            0 {luckyMap.has(0) ? `⚡${luckyMap.get(0)}x` : ''}
            {renderChipBadge(stakeByTarget.get('n:0'))}
          </button>

          {boardRows.map((rowNums, rIdx) => {
            const colKey = `col${3 - rIdx}`;
            return (
              <div key={rIdx} style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr) 32px', gap: 2.5 }}>
                {rowNums.map((num) => {
                  const isRed = RED_SET.has(num);
                  const mult = luckyMap.get(num);
                  const key = `n:${num}`;
                  return (
                    <button
                      key={num}
                      type="button"
                      disabled={!canBet}
                      onClick={() => placeSingleBet(key)}
                      style={{
                        position: 'relative',
                        padding: '6px 0',
                        borderRadius: 5,
                        border: mult ? '1.5px solid #fde047' : '1px solid rgba(255,255,255,0.2)',
                        background: isRed ? '#b91c1c' : '#0f172a',
                        color: mult ? '#fde047' : '#fff',
                        fontSize: 10,
                        fontWeight: 900,
                        cursor: canBet ? 'pointer' : 'default',
                      }}
                    >
                      {num}
                      {renderChipBadge(stakeByTarget.get(key))}
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={!canBet}
                  onClick={() => placeSingleBet(colKey)}
                  style={{
                    position: 'relative',
                    borderRadius: 5,
                    border: '1px solid rgba(250,204,21,0.45)',
                    background: 'rgba(0,0,0,0.4)',
                    color: '#fde047',
                    fontSize: 9,
                    fontWeight: 800,
                    cursor: canBet ? 'pointer' : 'default',
                  }}
                >
                  2:1
                  {renderChipBadge(stakeByTarget.get(colKey))}
                </button>
              </div>
            );
          })}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
            {[
              { k: 'doz1', label: '1st 12' },
              { k: 'doz2', label: '2nd 12' },
              { k: 'doz3', label: '3rd 12' },
            ].map((d) => (
              <button
                key={d.k}
                type="button"
                disabled={!canBet}
                onClick={() => placeSingleBet(d.k)}
                style={{
                  position: 'relative',
                  padding: '5px 0',
                  borderRadius: 6,
                  border: '1px solid rgba(250,204,21,0.35)',
                  background: 'rgba(0,0,0,0.34)',
                  color: '#fef08a',
                  fontSize: 10,
                  fontWeight: 800,
                  cursor: canBet ? 'pointer' : 'default',
                }}
              >
                {d.label}
                {renderChipBadge(stakeByTarget.get(d.k))}
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 4 }}>
            {[
              { k: 'low', label: '1-18', bg: 'rgba(0,0,0,0.34)' },
              { k: 'even', label: 'EVEN', bg: 'rgba(0,0,0,0.34)' },
              { k: 'red', label: 'RED', bg: '#b91c1c' },
              { k: 'black', label: 'BLACK', bg: '#0f172a' },
              { k: 'odd', label: 'ODD', bg: 'rgba(0,0,0,0.34)' },
              { k: 'high', label: '19-36', bg: 'rgba(0,0,0,0.34)' },
            ].map((o) => (
              <button
                key={o.k}
                type="button"
                disabled={!canBet}
                onClick={() => placeSingleBet(o.k)}
                style={{
                  position: 'relative',
                  padding: '6px 0',
                  borderRadius: 6,
                  border: '1px solid rgba(250,204,21,0.35)',
                  background: o.bg,
                  color: '#fff',
                  fontSize: 9.5,
                  fontWeight: 900,
                  cursor: canBet ? 'pointer' : 'default',
                }}
              >
                {o.label}
                {renderChipBadge(stakeByTarget.get(o.k))}
              </button>
            ))}
          </div>
        </div>

        {/* Chips + Controls */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 5, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 4 }}>
            {CHIP_VALUES.map((val) => {
              const spec = CHIP_COLORS[val];
              const active = selectedChip === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => setSelectedChip(val)}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    background: spec.bg,
                    border: active ? '2.5px solid #fde047' : `1.5px dashed ${spec.border}`,
                    color: '#fff',
                    fontSize: 9,
                    fontWeight: 900,
                    cursor: 'pointer',
                    boxShadow: active ? '0 0 12px rgba(250,204,21,0.7)' : undefined,
                  }}
                >
                  {fmtChip(val)}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              disabled={!canBet || localBets.length === 0}
              onClick={() => setLocalBets((prev) => prev.slice(0, -1))}
              style={toolBtnStyle}
            >
              Undo
            </button>
            <button
              type="button"
              disabled={!canBet || localBets.length === 0 || totalLocalStaked * 2 > availableBalance}
              onClick={() => {
                playGameFx('dice');
                setLocalBets((prev) => [...prev, ...prev]);
              }}
              style={toolBtnStyle}
            >
              2x
            </button>
            <button
              type="button"
              disabled={!canBet || lastRoundBets.length === 0}
              onClick={() => {
                const sum = lastRoundBets.reduce((a, b) => a + b.amount, 0);
                if (sum > availableBalance) {
                  onToast('Insufficient balance for Rebet');
                  return;
                }
                playGameFx('dice');
                setLocalBets(lastRoundBets);
              }}
              style={toolBtnStyle}
            >
              Rebet
            </button>
            <button
              type="button"
              disabled={!canBet || localBets.length === 0}
              onClick={() => setLocalBets([])}
              style={toolBtnStyle}
            >
              Clear
            </button>
          </div>
        </div>

        <button
          type="button"
          disabled={!canBet}
          onClick={handleSpin}
          className="gold-btn"
          style={{
            width: '100%',
            padding: '11px 14px',
            fontSize: 13.5,
            fontWeight: 900,
            opacity: spinning ? 0.6 : 1,
          }}
        >
          {spinning
            ? '🎡 Spinning Royal Wheel...'
            : totalLocalStaked > 0
            ? `🎡 SPIN WHEEL (${fmtChip(totalLocalStaked)} ${useFunWallet ? 'Fun' : 'Coins'})`
            : '🎡 PLACE CHIPS ON TABLE (MIN 30K)'}
        </button>
      </div>
    </div>
  );
}

const toolBtnStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.1)',
  border: '1px solid rgba(255,255,255,0.22)',
  borderRadius: 8,
  color: '#e2e8f0',
  fontSize: 10,
  fontWeight: 800,
  padding: '6px 8px',
  cursor: 'pointer',
};

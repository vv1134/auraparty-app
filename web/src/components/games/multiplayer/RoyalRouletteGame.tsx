import { useEffect, useMemo, useRef, useState } from 'react';
import { playGameFx } from '../../../utils/soundFx';

interface RouletteBet {
  target: string;
  amount: number;
}

interface RouletteSpinResult {
  round: number;
  winNum: number;
  winColor: 'green' | 'red' | 'black';
  luckyMult: number | null;
  results: Array<{ seatIdx: number; name: string; wagered: number; returned: number; net: number; chipsAfter: number }>;
  seq: number;
}

interface RoyalRouletteProps {
  players: Array<{ id: string; name: string; avatarUrl?: string; isBot?: boolean }>;
  currentUserId: string;
  state: {
    round: number;
    totalRounds: number;
    chips: number[];
    pendingBets?: RouletteBet[][];
    pendingTotals?: number[];
    ready?: boolean[];
    luckyNumbers: Array<{ num: number; mult: number }>;
    history: Array<{ round: number; num: number; color: string; luckyMult?: number | null }>;
    lastSpin: RouletteSpinResult | null;
    lastEvent?: string;
    seq?: number;
  };
  disabled?: boolean;
  onAction: (action: string, payload: Record<string, unknown>) => Promise<void>;
}

const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];
const RED_SET = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const CHIP_VALUES = [50, 100, 500, 1000, 2500];
const CHIP_COLORS: Record<number, { bg: string; border: string }> = {
  50: { bg: '#0284c7', border: '#bae6fd' },
  100: { bg: '#059669', border: '#a7f3d0' },
  500: { bg: '#9333ea', border: '#f5d0fe' },
  1000: { bg: '#dc2626', border: '#fecaca' },
  2500: { bg: '#b45309', border: '#fde047' },
};

const RACETRACK_VOISINS = [22, 18, 29, 7, 28, 12, 35, 3, 26, 0, 32, 15, 19, 4, 21, 2, 25];
const RACETRACK_TIERS = [27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33];
const RACETRACK_ORPHELINS = [1, 20, 14, 31, 9, 17, 34, 6];

function pocketColor(n: number): 'green' | 'red' | 'black' {
  if (n === 0) return 'green';
  return RED_SET.has(n) ? 'red' : 'black';
}

export function RoyalRouletteGame({ players, currentUserId, state, disabled, onAction }: RoyalRouletteProps) {
  const mySeat = Math.max(0, players.findIndex((p) => p.id === currentUserId));
  const myChips = Number(state.chips?.[mySeat] ?? 0);
  const myLocked = Boolean(state.ready?.[mySeat]);

  const [selectedChip, setSelectedChip] = useState<number>(100);
  const [localBets, setLocalBets] = useState<RouletteBet[]>([]);
  const [lastRoundBets, setLastRoundBets] = useState<RouletteBet[]>([]);
  const [wheelDeg, setWheelDeg] = useState(0);
  const [ballDeg, setBallDeg] = useState(0);
  const [spinning, setSpinning] = useState(false);

  const lastAnimSeqRef = useRef<number>(Number(state.lastSpin?.seq || 0));
  const spinTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
    };
  }, []);

  // Animate authentic wheel + counter-rotating ball landing cleanly on winning pocket
  useEffect(() => {
    const spin = state.lastSpin;
    if (!spin || Number(spin.seq) <= lastAnimSeqRef.current) return;
    lastAnimSeqRef.current = Number(spin.seq);

    const idx = Math.max(0, WHEEL_ORDER.indexOf(spin.winNum));
    const sliceDeg = 360 / 37;
    const pocketCenterDeg = idx * sliceDeg;

    setSpinning(true);
    playGameFx('spin');

    setWheelDeg((prev) => prev + 1080 + (360 - (prev % 360)));
    setBallDeg((prev) => {
      const base = Math.ceil(prev / 360) * 360;
      return base - 1440 + pocketCenterDeg;
    });

    if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
    spinTimerRef.current = window.setTimeout(() => {
      setSpinning(false);
      setLocalBets([]);
      const myRes = spin.results?.[mySeat];
      if (myRes && myRes.returned > 0) {
        playGameFx('win');
      }
    }, 2200);
  }, [mySeat, state.lastSpin]);

  // Clear local staged bets when round advances after spin
  useEffect(() => {
    if (!myLocked) {
      setLocalBets([]);
    }
  }, [state.round, myLocked]);

  const totalLocalStaked = useMemo(
    () => localBets.reduce((acc, b) => acc + b.amount, 0),
    [localBets]
  );

  const stakeByTarget = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of localBets) {
      map.set(b.target, (map.get(b.target) || 0) + b.amount);
    }
    return map;
  }, [localBets]);

  const luckyMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const ln of state.luckyNumbers || []) {
      map.set(ln.num, ln.mult);
    }
    return map;
  }, [state.luckyNumbers]);

  const hotStats = useMemo(() => {
    const hist = state.history || [];
    const counts = new Map<number, number>();
    let reds = 0;
    let blacks = 0;
    for (const h of hist) {
      counts.set(h.num, (counts.get(h.num) || 0) + 1);
      if (h.color === 'red') reds++;
      else if (h.color === 'black') blacks++;
    }
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    return {
      hot: sorted.slice(0, 3).map((x) => x[0]),
      redPct: hist.length ? Math.round((reds / hist.length) * 100) : 49,
      blackPct: hist.length ? Math.round((blacks / hist.length) * 100) : 49,
    };
  }, [state.history]);

  const canBet = !disabled && !myLocked && !spinning && myChips > 0;

  const placeSingleBet = (target: string, chipOverride?: number) => {
    if (!canBet) return;
    const amt = Math.min(chipOverride ?? selectedChip, myChips - totalLocalStaked);
    if (amt <= 0) return;
    playGameFx('dice');
    setLocalBets((prev) => [...prev, { target, amount: amt }]);
  };

  const placeSectorCallBet = (nums: number[]) => {
    if (!canBet) return;
    const avail = myChips - totalLocalStaked;
    const chipEach = Math.min(selectedChip, Math.floor(avail / nums.length));
    if (chipEach <= 0) return;
    playGameFx('dice');
    setLocalBets((prev) => [...prev, ...nums.map((n) => ({ target: `n:${n}`, amount: chipEach }))]);
  };

  const handleDouble = () => {
    if (!canBet || localBets.length === 0) return;
    if (totalLocalStaked * 2 > myChips) return;
    playGameFx('dice');
    setLocalBets((prev) => [...prev, ...prev]);
  };

  const handleRebet = () => {
    if (!canBet || lastRoundBets.length === 0) return;
    const sum = lastRoundBets.reduce((a, b) => a + b.amount, 0);
    if (sum > myChips) return;
    playGameFx('dice');
    setLocalBets(lastRoundBets);
  };

  const handleSpin = async () => {
    if (!canBet || localBets.length === 0) return;
    setLastRoundBets(localBets);
    await onAction('roulette_spin', { bets: localBets });
  };

  // Build 12 columns x 3 rows European grid: row0=[3,6..36], row1=[2,5..35], row2=[1,4..34]
  const boardRows = [
    Array.from({ length: 12 }, (_, c) => (c + 1) * 3),
    Array.from({ length: 12 }, (_, c) => c * 3 + 2),
    Array.from({ length: 12 }, (_, c) => c * 3 + 1),
  ];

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
        {amt >= 1000 ? `${(amt / 1000).toFixed(1).replace(/\.0$/, '')}K` : amt}
      </span>
    );
  };

  const displaySpin = state.lastSpin;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, color: '#fff' }}>
      {/* Top Bar: Round Progress & Live Player Bankrolls */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          background: 'rgba(6, 30, 22, 0.9)',
          border: '1px solid rgba(250, 204, 21, 0.35)',
          borderRadius: 12,
          padding: '6px 10px',
        }}
      >
        <span style={{ fontSize: 11, fontWeight: 900, color: '#fde047' }}>
          🎡 Round {state.round}/{state.totalRounds || 5}
        </span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {players.map((p, idx) => (
            <span
              key={p.id}
              style={{
                fontSize: 10,
                fontWeight: 800,
                padding: '2px 7px',
                borderRadius: 999,
                background: idx === mySeat ? 'rgba(16,185,129,0.28)' : 'rgba(255,255,255,0.08)',
                border: idx === mySeat ? '1px solid #34d399' : '1px solid rgba(255,255,255,0.14)',
                color: '#ecfdf5',
              }}
            >
              {p.isBot ? '🤖 ' : ''}{p.name.split(' ')[0]}: {Number(state.chips?.[idx] || 0).toLocaleString()}
              {state.ready?.[idx] && !p.isBot ? ' ✓' : ''}
            </span>
          ))}
        </div>
      </div>

      {/* European Wheel + Jili Fortune Lucky Numbers + Hot/Cold Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '128px 1fr',
          gap: 10,
          alignItems: 'center',
          background: 'radial-gradient(circle at 25% 50%, #083d2e 0%, #04130f 90%)',
          border: '1.5px solid rgba(250, 204, 21, 0.45)',
          borderRadius: 16,
          padding: 10,
        }}
      >
        {/* 37-Pocket Precision European Wheel */}
        <div style={{ position: 'relative', width: 122, height: 122, margin: '0 auto' }}>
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
                  <text
                    x={tx.toFixed(1)}
                    y={ty.toFixed(1)}
                    fill="#fff"
                    fontSize="4.6"
                    fontWeight="800"
                    textAnchor="middle"
                    dominantBaseline="central"
                  >
                    {num}
                  </text>
                </g>
              );
            })}
            <circle cx="60" cy="60" r="26" fill="#064e3b" stroke="#fde047" strokeWidth="1.8" />
            <circle cx="60" cy="60" r="8" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.5" />
          </svg>

          {/* Orbiting Ivory Ball Indicator */}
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
                top: 9,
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

          {displaySpin && !spinning ? (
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
                  displaySpin.winColor === 'green'
                    ? '#059669'
                    : displaySpin.winColor === 'red'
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
              {displaySpin.winNum}
            </div>
          ) : null}
        </div>

        {/* Right Info: Jili Fortune Numbers + Red/Black Meter + Roadmap */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          <div style={{ fontSize: 10, fontWeight: 900, color: '#fde047' }}>
            ⚡ JILI ROYAL MULTIPLIERS (STRAIGHT-UP)
          </div>
          <div style={{ display: 'flex', gap: 5 }}>
            {(state.luckyNumbers || []).map((ln) => {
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
                    boxShadow: '0 0 10px rgba(250,204,21,0.28)',
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 900 }}>{ln.num}</div>
                  <div style={{ fontSize: 9, fontWeight: 900, color: '#fde047' }}>{ln.mult}x ⚡</div>
                </button>
              );
            })}
          </div>

          <div style={{ fontSize: 9.5, color: '#a7f3d0', display: 'flex', justifyContent: 'space-between' }}>
            <span>Red {hotStats.redPct}% • Black {hotStats.blackPct}%</span>
            {hotStats.hot.length > 0 ? <span>Hot: {hotStats.hot.join(', ')}</span> : <span>Tap grid to bet</span>}
          </div>

          {/* Last Spin Roadmap Chips */}
          <div style={{ display: 'flex', gap: 4, overflowX: 'auto', scrollbarWidth: 'none', paddingBottom: 1 }}>
            {(state.history || []).length === 0 ? (
              <span style={{ fontSize: 9.5, color: '#94a3b8' }}>No spins yet — place chips below!</span>
            ) : (
              [...(state.history || [])].reverse().slice(0, 10).map((h, i) => (
                <span
                  key={`${h.round}_${i}`}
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

      {/* Status Event Pill */}
      {state.lastEvent ? (
        <div
          style={{
            textAlign: 'center',
            fontSize: 11,
            fontWeight: 800,
            color: '#fef08a',
            background: 'rgba(0,0,0,0.35)',
            borderRadius: 8,
            padding: '4px 8px',
          }}
        >
          {state.lastEvent}
        </div>
      ) : null}

      {/* Jili Racetrack Call Bets (French Sectors) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
        {[
          { label: 'Voisins (0)', fn: () => placeSectorCallBet(RACETRACK_VOISINS.slice(0, 5)) },
          { label: 'Tiers (1/3)', fn: () => placeSectorCallBet(RACETRACK_TIERS.slice(0, 4)) },
          { label: 'Orphelins', fn: () => placeSectorCallBet(RACETRACK_ORPHELINS.slice(0, 4)) },
          { label: '⚡ Lucky 3', fn: () => placeSectorCallBet((state.luckyNumbers || []).map((x) => x.num)) },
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

      {/* European Number Felt Grid (0 + 3x12 Numbers + Columns) */}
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
        {/* Zero Pocket */}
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

        {/* 1..36 Numbers + 2:1 Columns */}
        {boardRows.map((rowNums, rIdx) => {
          const colKey = `col${3 - rIdx}`;
          return (
            <div key={rIdx} style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr) 34px', gap: 2.5 }}>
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
                      fontSize: 10.5,
                      fontWeight: 900,
                      cursor: canBet ? 'pointer' : 'default',
                      boxShadow: mult ? '0 0 8px rgba(250,204,21,0.5)' : undefined,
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

        {/* Dozens */}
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

        {/* Outside Even-Money Bets */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 3 }}>
          {[
            { k: 'low', label: '1-18', bg: 'rgba(0,0,0,0.34)' },
            { k: 'even', label: 'EVEN', bg: 'rgba(0,0,0,0.34)' },
            { k: 'red', label: 'RED', bg: '#b91c1c' },
            { k: 'black', label: 'BLACK', bg: '#090d16' },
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
                padding: '6px 2px',
                borderRadius: 6,
                border: '1px solid rgba(255,255,255,0.22)',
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

      {/* Chip Selector + Undo / 2x / Rebet / Spin Controls */}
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
                  fontSize: 9.5,
                  fontWeight: 900,
                  cursor: 'pointer',
                  boxShadow: active ? '0 0 12px rgba(250,204,21,0.7)' : undefined,
                }}
              >
                {val >= 1000 ? `${(val / 1000).toFixed(1).replace(/\.0$/, '')}K` : val}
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
            disabled={!canBet || localBets.length === 0 || totalLocalStaked * 2 > myChips}
            onClick={handleDouble}
            style={toolBtnStyle}
          >
            2x
          </button>
          <button
            type="button"
            disabled={!canBet || lastRoundBets.length === 0}
            onClick={handleRebet}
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
        disabled={!canBet || localBets.length === 0}
        onClick={handleSpin}
        className="gold-btn"
        style={{
          width: '100%',
          padding: '10px 14px',
          fontSize: 13,
          fontWeight: 900,
          opacity: !canBet || localBets.length === 0 ? 0.55 : 1,
        }}
      >
        {myLocked
          ? 'Bet Locked ✓ Waiting for Opponent...'
          : spinning
          ? '🎡 Spinning Royal Wheel...'
          : `🎡 SPIN ROYAL ROULETTE (${totalLocalStaked.toLocaleString()} Chips)`}
      </button>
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

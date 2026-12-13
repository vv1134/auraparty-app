import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../api';
import { UserProfile } from '../../types';
import { playGameFx } from '../../utils/soundFx';

interface ArcadeGameProps {
  gameId: string;
  user: UserProfile;
  onRefreshUser: () => void;
  onRefreshSummary: () => void;
  onToast: (msg: string) => void;
  onBack: () => void;
}

const GAME_TITLES: Record<string, { title: string; bg: string }> = {
  lucky_olympus: { title: '⚡ LUCKY OLYMPUS', bg: 'linear-gradient(180deg,#1e3a8a,#0f172a)' },
  lion_tiger: { title: '🦁 LION OR TIGER 🐯', bg: 'linear-gradient(180deg,#7c2d12,#1c1917)' },
  crash: { title: '🚀 SPACE CRASH', bg: 'linear-gradient(180deg,#1e1b4b,#090d16)' },
  fishing: { title: '🦈 OCEAN FISHING', bg: 'linear-gradient(180deg,#0369a1,#042f2e)' },
  slot_frenzy: { title: '🎰 SLOT FRENZY 777', bg: 'linear-gradient(180deg,#14532d,#052e16)' },
  chicken_cross: { title: '🐔 CHICKEN CROSS', bg: 'linear-gradient(180deg,#1e3a8a,#172554)' },
  teen_patti: { title: '🃏 TEEN PATTI', bg: 'linear-gradient(180deg,#7f1d1d,#270808)' },
  ludo: { title: '🎲 LUDO ARENA', bg: 'linear-gradient(180deg,#064e3b,#022c22)' },
};

const WAGER_OPTIONS = [50, 100, 500, 1000, 5000];

export function ArcadeGameShell({
  gameId,
  user,
  onRefreshUser,
  onRefreshSummary,
  onToast,
  onBack,
}: ArcadeGameProps) {
  const [practice, setPractice] = useState(user.coinBalance < 50);
  const [practiceChips, setPracticeChips] = useState(25000);
  const [wager, setWager] = useState(100);
  const [busy, setBusy] = useState(false);

  const meta = GAME_TITLES[gameId] || { title: gameId.toUpperCase(), bg: '#062c1e' };

  const playRound = async (choice: Record<string, unknown> = {}, customBet = wager) => {
    if (practice && practiceChips < customBet) {
      setPracticeChips(25000);
      onToast('Practice chips refilled to 25,000!');
      return null;
    }
    setBusy(true);
    try {
      const res = await apiRequest('/api/games/play', {
        method: 'POST',
        body: { gameId, betAmount: customBet, currency: 'COIN', practice, choice },
      });
      const payout = Number(res.payoutAmount || 0);
      if (practice) {
        setPracticeChips((c) => c - customBet + payout);
      } else {
        onRefreshUser();
        onRefreshSummary();
      }
      if (payout > 0) {
        playGameFx('win');
      } else {
        playGameFx('lose');
      }
      return res;
    } catch (err: any) {
      onToast(err.message || 'Round failed');
      return null;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: meta.bg, color: '#fff' }}>
      {/* Unified Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px' }}>
        <button onClick={onBack} style={pillBtn}>‹ Back</button>
        <strong style={{ fontSize: 14, color: 'var(--gold-light)' }}>{meta.title}</strong>
        <button
          onClick={() => setPractice((p) => !p)}
          style={{
            ...pillBtn,
            background: practice ? '#34d399' : 'var(--gold-primary)',
            color: '#111',
          }}
        >
          {practice ? '🎮 Practice' : '🪙 Coins'}
        </button>
      </div>

      {/* Balance & Wager Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 12px',
          background: 'rgba(0,0,0,0.28)',
          fontSize: 12,
        }}
      >
        <span style={{ fontWeight: 800, color: 'var(--gold-light)' }}>
          {practice ? `Practice: ${practiceChips.toLocaleString()}` : `🪙 ${user.coinBalance.toLocaleString()}`}
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          {WAGER_OPTIONS.map((w) => (
            <button
              key={w}
              onClick={() => setWager(w)}
              style={{
                padding: '3px 7px',
                borderRadius: 10,
                border: `1px solid ${wager === w ? '#fde047' : 'rgba(255,255,255,0.25)'}`,
                background: wager === w ? 'var(--gold-primary)' : 'transparent',
                color: wager === w ? '#111' : '#fff',
                fontSize: 10,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {w >= 1000 ? `${w / 1000}K` : w}
            </button>
          ))}
        </div>
      </div>

      <div className="scroll-area" style={{ padding: 14 }}>
        {gameId === 'lucky_olympus' && <LuckyOlympusBoard busy={busy} onPlay={() => playRound()} wager={wager} />}
        {gameId === 'lion_tiger' && <LionTigerBoard busy={busy} onPlay={(side) => playRound({ side })} wager={wager} />}
        {gameId === 'crash' && <CrashBoard busy={busy} onPlay={(targetCashout) => playRound({ targetCashout })} wager={wager} />}
        {gameId === 'fishing' && <FishingBoard busy={busy} onPlay={(targetId) => playRound({ targetId })} wager={wager} />}
        {gameId === 'slot_frenzy' && <SlotFrenzyBoard busy={busy} onPlay={() => playRound()} wager={wager} />}
        {gameId === 'chicken_cross' && <ChickenCrossBoard busy={busy} onPlay={(steps) => playRound({ steps })} wager={wager} />}
        {gameId === 'teen_patti' && <TeenPattiBoard busy={busy} onPlay={() => playRound()} wager={wager} />}
        {gameId === 'ludo' && <LudoBoard busy={busy} onReward={(didWin) => playRound({ didWin })} />}
      </div>
    </div>
  );
}

/* 1. Lucky Olympus */
function LuckyOlympusBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: () => Promise<any>; wager: number }) {
  const [grid, setGrid] = useState<string[]>(['⚡', '👑', '🔱', '🏺', '💎', '💍', '⚡', '👑', '💎', '🔱', '🏺', '⚡', '👑', '💎', '💍']);
  const [status, setStatus] = useState('Match 4+ Zeus symbols & hit Lightning Orbs up to 50x!');

  const spin = async () => {
    playGameFx('spin');
    const res = await onPlay();
    if (!res) return;
    setGrid(res.detail.grid);
    setStatus(
      res.payoutAmount > 0
        ? `⚡ ZEUS STRIKE (${res.detail.lightningOrb}x Orb)! Won +${res.payoutAmount.toLocaleString()}!`
        : `Orb ${res.detail.lightningOrb}x • Try again!`
    );
  };

  return (
    <div style={cardBox}>
      <div style={{ textAlign: 'center', fontSize: 13, color: '#fde047', fontWeight: 800, marginBottom: 10 }}>
        ⚡ Gates of Olympus Grid
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 12 }}>
        {grid.map((sym, i) => (
          <div key={i} style={cellTile}>{sym}</div>
        ))}
      </div>
      <div style={statusLine}>{status}</div>
      <button disabled={busy} onClick={spin} className="gold-btn" style={{ width: '100%' }}>
        {busy ? '⚡ Summoning...' : `Spin Olympus (${wager})`}
      </button>
    </div>
  );
}

/* 2. Lion or Tiger */
function LionTigerBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: (side: string) => Promise<any>; wager: number }) {
  const [side, setSide] = useState<'lion' | 'tiger' | 'tie'>('lion');
  const [cards, setCards] = useState<{ lion: number; tiger: number; outcome: string; won: number } | null>(null);
  const [history, setHistory] = useState<string[]>(['🦁', '🐯', '🦁', '🦁', '🐯']);

  const deal = async () => {
    playGameFx('dice');
    const res = await onPlay(side);
    if (!res) return;
    setCards({
      lion: res.detail.lionCard,
      tiger: res.detail.tigerCard,
      outcome: res.detail.outcome,
      won: res.payoutAmount,
    });
    const badge = res.detail.outcome === 'lion' ? '🦁' : res.detail.outcome === 'tiger' ? '🐯' : '⚔️';
    setHistory((h) => [badge, ...h].slice(0, 10));
  };

  const formatCard = (n: number) => (n === 1 ? 'A' : n === 11 ? 'J' : n === 12 ? 'Q' : n === 13 ? 'K' : String(n));

  return (
    <div style={cardBox}>
      <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginBottom: 12 }}>
        {history.map((h, i) => (
          <span key={i} style={{ background: 'rgba(255,255,255,0.12)', borderRadius: 999, padding: '3px 7px', fontSize: 12 }}>{h}</span>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div style={arenaCard('#b45309')}>
          <div style={{ fontSize: 28 }}>🦁</div>
          <div style={{ fontSize: 11 }}>LION (1.95x)</div>
          <div style={{ fontSize: 28, fontWeight: 900, marginTop: 6 }}>{cards ? formatCard(cards.lion) : '?'}</div>
        </div>
        <strong style={{ color: '#fde047' }}>VS</strong>
        <div style={arenaCard('#9a3412')}>
          <div style={{ fontSize: 28 }}>🐯</div>
          <div style={{ fontSize: 11 }}>TIGER (1.95x)</div>
          <div style={{ fontSize: 28, fontWeight: 900, marginTop: 6 }}>{cards ? formatCard(cards.tiger) : '?'}</div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 12 }}>
        {(['lion', 'tie', 'tiger'] as const).map((opt) => (
          <button
            key={opt}
            onClick={() => setSide(opt)}
            style={{
              padding: '9px 6px',
              borderRadius: 12,
              border: `2px solid ${side === opt ? '#fde047' : 'rgba(255,255,255,0.2)'}`,
              background: side === opt ? 'var(--gold-primary)' : 'rgba(255,255,255,0.08)',
              color: side === opt ? '#111' : '#fff',
              fontWeight: 900,
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            {opt === 'lion' ? '🦁 Lion' : opt === 'tiger' ? '🐯 Tiger' : '⚔️ Tie 8x'}
          </button>
        ))}
      </div>
      {cards ? (
        <div style={statusLine}>
          Outcome: {cards.outcome.toUpperCase()} • {cards.won > 0 ? `Won +${cards.won}!` : 'Better luck next card!'}
        </div>
      ) : null}
      <button disabled={busy} onClick={deal} className="gold-btn" style={{ width: '100%' }}>
        {busy ? 'Dealing...' : `Deal Cards (${wager})`}
      </button>
    </div>
  );
}

/* 3. Crash Rocket */
function CrashBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: (t: number) => Promise<any>; wager: number }) {
  const [target, setTarget] = useState(2.0);
  const [liveMult, setLiveMult] = useState(1.0);
  const [crashedAt, setCrashedAt] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [resultMsg, setResultMsg] = useState('Set auto cashout multiplier & launch the rocket!');
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => { if (timerRef.current) window.clearInterval(timerRef.current); }, []);

  const launch = async () => {
    if (running || busy) return;
    setCrashedAt(null);
    setLiveMult(1.0);
    setRunning(true);
    const res = await onPlay(target);
    if (!res) {
      setRunning(false);
      return;
    }
    const crashPt = Number(res.detail.crashPoint || 1.2);
    let m = 1.0;
    timerRef.current = window.setInterval(() => {
      m = Number((m + 0.14).toFixed(2));
      if (m >= Math.min(crashPt, target)) {
        window.clearInterval(timerRef.current!);
        setLiveMult(crashPt);
        setCrashedAt(crashPt);
        setRunning(false);
        setResultMsg(
          res.payoutAmount > 0
            ? `🚀 Cashed out at ${target}x (Crashed at ${crashPt}x)! Won +${res.payoutAmount}!`
            : `💥 Rocket crashed early at ${crashPt}x!`
        );
      } else {
        setLiveMult(m);
      }
    }, 65);
  };

  return (
    <div style={cardBox}>
      <div
        style={{
          height: 150,
          borderRadius: 14,
          background: 'radial-gradient(circle at bottom, #312e81, #030712)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 12,
          border: '1px solid rgba(129,140,248,0.45)',
        }}
      >
        <div style={{ fontSize: 38 }}>{crashedAt && crashedAt < target ? '💥' : '🚀'}</div>
        <div style={{ fontSize: 34, fontWeight: 900, color: crashedAt && crashedAt < target ? '#f87171' : '#fde047' }}>
          {liveMult.toFixed(2)}x
        </div>
      </div>
      <div style={{ marginBottom: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
          <span>Auto Cashout Target</span>
          <strong style={{ color: '#fde047' }}>{target.toFixed(1)}x</strong>
        </div>
        <input
          type="range"
          min={1.2}
          max={15}
          step={0.2}
          value={target}
          onChange={(e) => setTarget(Number(e.target.value))}
          style={{ width: '100%' }}
        />
      </div>
      <div style={statusLine}>{resultMsg}</div>
      <button disabled={running || busy} onClick={launch} className="gold-btn" style={{ width: '100%' }}>
        {running ? 'Flying...' : `Launch Rocket (${wager})`}
      </button>
    </div>
  );
}

/* 4. Ocean Fishing */
function FishingBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: (t: string) => Promise<any>; wager: number }) {
  const [msg, setMsg] = useState('Tap any sea creature to fire net cannon!');
  const fishes = [
    { id: 'goldfish', label: '🐠 Goldfish', mult: '2x' },
    { id: 'clownfish', label: '🐡 Clownfish', mult: '4x' },
    { id: 'puffer', label: '🐙 Octopus', mult: '8x' },
    { id: 'shark', label: '🦈 Golden Shark', mult: '20x' },
  ];

  const shoot = async (targetId: string) => {
    playGameFx('dice');
    const res = await onPlay(targetId);
    if (!res) return;
    setMsg(
      res.payoutAmount > 0
        ? `🎯 Caught ${res.detail.targetName}! Won +${res.payoutAmount.toLocaleString()}!`
        : `💨 ${res.detail.targetName} escaped the net!`
    );
  };

  return (
    <div style={cardBox}>
      <div style={{ fontSize: 12, textAlign: 'center', color: '#bae6fd', marginBottom: 10 }}>
        Cannon Bet: {wager} per shot
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
        {fishes.map((f) => (
          <button
            key={f.id}
            disabled={busy}
            onClick={() => shoot(f.id)}
            style={{
              background: 'linear-gradient(135deg, rgba(14,116,144,0.85), rgba(8,47,73,0.95))',
              border: '1.5px solid #22d3ee',
              borderRadius: 16,
              padding: '16px 10px',
              color: '#fff',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: 34 }}>{f.label.split(' ')[0]}</div>
            <div style={{ fontSize: 13, fontWeight: 900, marginTop: 4 }}>{f.label.slice(2)}</div>
            <div style={{ fontSize: 11, color: '#fde047', fontWeight: 800 }}>Reward {f.mult}</div>
          </button>
        ))}
      </div>
      <div style={statusLine}>{msg}</div>
    </div>
  );
}

/* 5. Slot Frenzy 777 */
function SlotFrenzyBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: () => Promise<any>; wager: number }) {
  const [reels, setReels] = useState(['7️⃣', '💎', '👑']);
  const [msg, setMsg] = useState('Match 2 or 3 symbols for instant multiplier (up to 25x)!');

  const pull = async () => {
    playGameFx('spin');
    const res = await onPlay();
    if (!res) return;
    setReels(res.detail.reels);
    setMsg(res.payoutAmount > 0 ? `🎰 JACKPOT (${res.multiplier}x)! Won +${res.payoutAmount}!` : 'No match — pull again!');
  };

  return (
    <div style={cardBox}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 14 }}>
        {reels.map((r, i) => (
          <div
            key={i}
            style={{
              background: '#052e16',
              border: '2.5px solid #fde047',
              borderRadius: 16,
              height: 84,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 40,
            }}
          >
            {r}
          </div>
        ))}
      </div>
      <div style={statusLine}>{msg}</div>
      <button disabled={busy} onClick={pull} className="gold-btn" style={{ width: '100%' }}>
        {busy ? 'Spinning...' : `Spin 777 (${wager})`}
      </button>
    </div>
  );
}

/* 6. Chicken Cross */
function ChickenCrossBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: (s: number) => Promise<any>; wager: number }) {
  const [steps, setSteps] = useState(2);
  const [msg, setMsg] = useState('Choose how many traffic lanes to cross safely!');
  const laneMults = [1.25, 1.65, 2.25, 3.2, 5.0, 9.0];

  const runCross = async () => {
    playGameFx('dice');
    const res = await onPlay(steps);
    if (!res) return;
    setMsg(
      res.payoutAmount > 0
        ? `🐔 Safely crossed ${steps} lanes (${laneMults[steps - 1]}x)! Won +${res.payoutAmount}!`
        : `🚚 Car hit lane #${res.detail.trapStep}! Try fewer lanes!`
    );
  };

  return (
    <div style={cardBox}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6, marginBottom: 14 }}>
        {laneMults.map((m, idx) => {
          const lane = idx + 1;
          const active = lane <= steps;
          return (
            <button
              key={lane}
              onClick={() => setSteps(lane)}
              style={{
                padding: '12px 2px',
                borderRadius: 12,
                border: `2px solid ${active ? '#fde047' : 'rgba(255,255,255,0.2)'}`,
                background: active ? 'rgba(250,204,21,0.22)' : 'rgba(255,255,255,0.06)',
                color: '#fff',
                cursor: 'pointer',
              }}
            >
              <div style={{ fontSize: 18 }}>{lane === steps ? '🐔' : '🛣️'}</div>
              <div style={{ fontSize: 10, fontWeight: 900, marginTop: 4 }}>{m}x</div>
            </button>
          );
        })}
      </div>
      <div style={statusLine}>{msg}</div>
      <button disabled={busy} onClick={runCross} className="gold-btn" style={{ width: '100%' }}>
        {busy ? 'Crossing...' : `Dash ${steps} Lanes (${laneMults[steps - 1]}x) • Bet ${wager}`}
      </button>
    </div>
  );
}

/* 7. Teen Patti */
function TeenPattiBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: () => Promise<any>; wager: number }) {
  const [hand, setHand] = useState<any>(null);
  const fmt = (n: number) => (n === 14 ? 'A' : n === 13 ? 'K' : n === 12 ? 'Q' : n === 11 ? 'J' : String(n));

  const show = async () => {
    playGameFx('dice');
    const res = await onPlay();
    if (!res) return;
    setHand({ ...res.detail, payout: res.payoutAmount });
  };

  return (
    <div style={cardBox}>
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 11, color: '#fca5a5', textAlign: 'center', marginBottom: 4 }}>
          Dealer Hand {hand ? `(${hand.dealerHand})` : ''}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
          {(hand?.dealerCards || [0, 0, 0]).map((c: number, i: number) => (
            <div key={i} style={playingCardStyle}>{c ? `${fmt(c)}♠` : '🂠'}</div>
          ))}
        </div>
      </div>

      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 11, color: '#fde047', textAlign: 'center', marginBottom: 4 }}>
          Your Hand {hand ? `(${hand.playerHand})` : ''}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
          {(hand?.playerCards || [0, 0, 0]).map((c: number, i: number) => (
            <div key={i} style={{ ...playingCardStyle, background: '#fffbeb', color: '#991b1b' }}>
              {c ? `${fmt(c)}♥️` : '🂡'}
            </div>
          ))}
        </div>
      </div>

      <div style={statusLine}>
        {hand
          ? hand.payout > 0
            ? `🎉 YOU WON +${hand.payout}!`
            : 'Dealer won this Show!'
          : 'Tap Show Cards to play 3-Card Teen Patti vs Dealer!'}
      </div>
      <button disabled={busy} onClick={show} className="gold-btn" style={{ width: '100%' }}>
        {busy ? 'Dealing...' : `Chaal & Show (${wager})`}
      </button>
    </div>
  );
}

/* 8. Interactive Ludo Race */
function LudoBoard({ busy, onReward }: { busy: boolean; onReward: (didWin: boolean) => Promise<any> }) {
  const [youPos, setYouPos] = useState(0);
  const [botPos, setBotPos] = useState(0);
  const [lastDice, setLastDice] = useState<number | null>(null);
  const [msg, setMsg] = useState('Roll Dice! First to reach Step 24 Home Crown wins!');
  const GOAL = 24;

  const rollDice = async () => {
    if (busy) return;
    playGameFx('dice');
    const youRoll = Math.floor(Math.random() * 6) + 1;
    const botRoll = Math.floor(Math.random() * 6) + 1;
    setLastDice(youRoll);
    const nextYou = Math.min(GOAL, youPos + youRoll);
    const nextBot = nextYou >= GOAL ? botPos : Math.min(GOAL, botPos + botRoll);
    setYouPos(nextYou);
    setBotPos(nextBot);

    if (nextYou >= GOAL || nextBot >= GOAL) {
      const won = nextYou >= GOAL;
      await onReward(won);
      setMsg(won ? '👑 YOU REACHED LUDO HOME FIRST! Reward Credited!' : '🤖 Bot reached Home! Tap Play Again!');
      setYouPos(0);
      setBotPos(0);
    } else {
      setMsg(`🎲 You rolled ${youRoll} (Step ${nextYou}/${GOAL}) • Bot rolled ${botRoll} (Step ${nextBot}/${GOAL})`);
    }
  };

  return (
    <div style={cardBox}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 4, marginBottom: 12 }}>
        {Array.from({ length: 24 }, (_, idx) => {
          const step = idx + 1;
          const isYou = youPos === step;
          const isBot = botPos === step;
          const isSafe = step === 6 || step === 12 || step === 18 || step === 24;
          return (
            <div
              key={step}
              style={{
                height: 36,
                borderRadius: 8,
                background: step === 24 ? '#f59e0b' : isSafe ? 'rgba(52,211,153,0.28)' : 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 13,
                fontWeight: 900,
              }}
            >
              {isYou && isBot ? '🟢🔴' : isYou ? '🟢' : isBot ? '🔴' : step === 24 ? '👑' : isSafe ? '⭐' : step}
            </div>
          );
        })}
      </div>
      <div style={{ textAlign: 'center', fontSize: 28, marginBottom: 6 }}>
        🎲 {lastDice ?? '?'}
      </div>
      <div style={statusLine}>{msg}</div>
      <button disabled={busy} onClick={rollDice} className="gold-btn" style={{ width: '100%' }}>
        Roll Dice & Move Token
      </button>
    </div>
  );
}

const pillBtn: React.CSSProperties = {
  background: 'rgba(255,255,255,0.16)',
  border: 'none',
  borderRadius: 14,
  padding: '5px 10px',
  color: '#fff',
  fontSize: 12,
  fontWeight: 800,
  cursor: 'pointer',
};

const cardBox: React.CSSProperties = {
  background: 'rgba(0,0,0,0.32)',
  borderRadius: 18,
  border: '1.5px solid rgba(245,194,66,0.4)',
  padding: 14,
};

const cellTile: React.CSSProperties = {
  background: 'rgba(255,255,255,0.1)',
  borderRadius: 10,
  border: '1px solid rgba(250,204,21,0.3)',
  height: 46,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 22,
};

const statusLine: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  color: '#fef08a',
  textAlign: 'center',
  marginBottom: 10,
  minHeight: 18,
};

const arenaCard = (bg: string): React.CSSProperties => ({
  background: bg,
  borderRadius: 14,
  border: '2px solid #fde047',
  padding: '12px 8px',
  textAlign: 'center',
});

const playingCardStyle: React.CSSProperties = {
  width: 54,
  height: 74,
  borderRadius: 10,
  background: '#1e293b',
  border: '2px solid #fde047',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 18,
  fontWeight: 900,
};

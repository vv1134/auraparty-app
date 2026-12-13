import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../api';
import { UserProfile } from '../../types';
import { playGameFx } from '../../utils/soundFx';
import { AuraIcon, AuraIconName } from '../icons/AuraSvgIcons';
import { LiveStageCanvas } from '../LiveStageCanvas';

interface ArcadeGameProps {
  gameId: string;
  user: UserProfile;
  onRefreshUser: () => void;
  onRefreshSummary: () => void;
  onToast: (msg: string) => void;
  onBack: () => void;
}

const GAME_TITLES: Record<string, { title: string; icon: AuraIconName; bg: string }> = {
  lucky_olympus: { title: 'LUCKY OLYMPUS', icon: 'bolt', bg: 'linear-gradient(180deg,#162a68,#070d20)' },
  lion_tiger: { title: 'LION OR TIGER', icon: 'lion', bg: 'linear-gradient(180deg,#4a1313,#0d0816)' },
  crash: { title: 'SPACE CRASH', icon: 'rocket', bg: 'linear-gradient(180deg,#1e1b4b,#060812)' },
  fishing: { title: 'OCEAN FISHING', icon: 'shark', bg: 'linear-gradient(180deg,#03547e,#021d2b)' },
  slot_frenzy: { title: 'SLOT FRENZY 777', icon: 'seven', bg: 'linear-gradient(180deg,#0e4727,#041a0d)' },
  chicken_cross: { title: 'CHICKEN CROSS', icon: 'chicken', bg: 'linear-gradient(180deg,#172e66,#09122b)' },
  teen_patti: { title: 'TEEN PATTI', icon: 'crown', bg: 'linear-gradient(180deg,#5e1212,#190505)' },
  ludo: { title: 'LUDO ARENA', icon: 'ludo_dice', bg: 'linear-gradient(180deg,#064030,#021c15)' },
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
  const [useFunWallet, setUseFunWallet] = useState(user.coinBalance < 50);
  const [wager, setWager] = useState(100);
  const [busy, setBusy] = useState(false);

  const meta = GAME_TITLES[gameId] || { title: gameId.toUpperCase(), icon: 'gamepad' as AuraIconName, bg: '#070a14' };
  const practice = useFunWallet;
  const availableBalance = useFunWallet ? Number(user.funCoins || 0) : user.coinBalance;

  const playRound = async (choice: Record<string, unknown> = {}, customBet = wager) => {
    if (availableBalance < customBet) {
      onToast(
        useFunWallet
          ? 'Not enough Fun Coins! Switch to Real Coins or contact an Official Merchant.'
          : 'Not enough Real Coins! Buy from Official Merchants or play in Fun Coins mode.'
      );
      return null;
    }
    setBusy(true);
    try {
      const res = await apiRequest('/api/games/play', {
        method: 'POST',
        body: { gameId, betAmount: customBet, currency: useFunWallet ? 'FUN' : 'COIN', practice: false, choice },
      });
      onRefreshUser();
      onRefreshSummary();
      return res;
    } catch (err: any) {
      onToast(err.message || 'Round failed');
      return null;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: meta.bg, color: '#fff', position: 'relative' }}>
      <LiveStageCanvas variant="cosmic" density={22} />

      {/* Unified Header */}
      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px' }}>
        <button onClick={onBack} style={pillBtn}>‹ Back</button>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <AuraIcon name={meta.icon} size={20} />
          <strong style={{ fontSize: 14, color: 'var(--gold-light)' }}>{meta.title}</strong>
        </div>
        <button
          onClick={() => setUseFunWallet((p) => !p)}
          style={{
            ...pillBtn,
            background: useFunWallet ? '#38bdf8' : 'var(--gold-primary)',
            color: '#111',
          }}
        >
          {useFunWallet ? 'Fun Wallet' : 'Real Coins'}
        </button>
      </div>

      {/* Balance & Wager Bar */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 12px',
          background: 'rgba(0,0,0,0.38)',
          fontSize: 12,
        }}
      >
        <span style={{ fontWeight: 800, color: practice ? '#38bdf8' : 'var(--gold-light)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <AuraIcon name={practice ? 'fun_coin' : 'coin'} size={16} />
          {practice ? `Fun: ${availableBalance.toLocaleString()}` : `Real: ${availableBalance.toLocaleString()}`}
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

      <div className="scroll-area" style={{ position: 'relative', zIndex: 2, padding: 14 }}>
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

/* 1. Lucky Olympus with Spinning Grid + Zeus Lightning Strike */
function LuckyOlympusBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: () => Promise<any>; wager: number }) {
  const symToIcon: Record<string, AuraIconName> = {
    '⚡': 'bolt',
    '👑': 'crown',
    '🔱': 'trident',
    '🏺': 'amphora',
    '💎': 'diamond',
    '💍': 'ring',
  };
  const [grid, setGrid] = useState<AuraIconName[]>([
    'bolt', 'crown', 'trident', 'amphora', 'diamond',
    'ring', 'bolt', 'crown', 'diamond', 'trident',
    'amphora', 'bolt', 'crown', 'diamond', 'ring',
  ]);
  const [spinning, setSpinning] = useState(false);
  const [lightningStrike, setLightningStrike] = useState<number | null>(null);
  const [status, setStatus] = useState('Spin to align 4+ Zeus relics & hit Lightning Orbs!');

  const spin = async () => {
    if (spinning || busy) return;
    setSpinning(true);
    setLightningStrike(null);
    playGameFx('spin');

    const res = await onPlay();
    if (!res) {
      setSpinning(false);
      return;
    }

    const iconsList: AuraIconName[] = ['bolt', 'crown', 'trident', 'amphora', 'diamond', 'ring'];
    let ticks = 0;
    const iv = window.setInterval(() => {
      ticks += 1;
      setGrid(Array.from({ length: 15 }, () => iconsList[Math.floor(Math.random() * iconsList.length)]));
      if (ticks >= 7) {
        window.clearInterval(iv);
        const mapped = (res.detail.grid as string[]).map((s) => symToIcon[s] || 'bolt');
        setGrid(mapped);
        setSpinning(false);
        const orb = Number(res.detail.lightningOrb || 1);
        if (orb > 1 || res.payoutAmount > 0) {
          setLightningStrike(orb);
          playGameFx('win');
          setTimeout(() => setLightningStrike(null), 1900);
        } else {
          playGameFx('lose');
        }
        setStatus(
          res.payoutAmount > 0
            ? `ZEUS STRIKE (${orb}x Orb)! Won +${res.payoutAmount.toLocaleString()}!`
            : `Orb ${orb}x • Spin again for Thunder Bonus!`
        );
      }
    }, 90);
  };

  return (
    <div style={{ ...cardBox, position: 'relative', overflow: 'hidden' }}>
      <div style={{ textAlign: 'center', fontSize: 13, color: '#fde047', fontWeight: 900, marginBottom: 10 }}>
        Zeus Gates of Olympus Cascade
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 12 }}>
        {grid.map((icon, i) => (
          <div key={i} className={spinning ? 'reel-spinning' : ''} style={cellTile}>
            <AuraIcon name={icon} size={28} />
          </div>
        ))}
      </div>

      {lightningStrike ? (
        <div
          className="winner-roar-pop"
          style={{
            position: 'absolute',
            inset: 0,
            background: 'radial-gradient(circle, rgba(250,204,21,0.35), rgba(30,58,138,0.85))',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 6,
            pointerEvents: 'none',
          }}
        >
          <AuraIcon name="bolt" size={76} />
          <div style={{ fontSize: 22, fontWeight: 900, color: '#fde047', textShadow: '0 2px 12px #000' }}>
            {lightningStrike}x LIGHTNING ORB!
          </div>
        </div>
      ) : null}

      <div style={statusLine}>{status}</div>
      <button disabled={spinning || busy} onClick={spin} className="gold-btn" style={{ width: '100%' }}>
        {spinning ? 'Summoning Lightning...' : `Spin Olympus (${wager})`}
      </button>
    </div>
  );
}

/* 2. Lion or Tiger with Card-Flip Reveal & Dedicated Winner Animation */
function LionTigerBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: (side: string) => Promise<any>; wager: number }) {
  const [side, setSide] = useState<'lion' | 'tiger' | 'tie'>('lion');
  const [phase, setPhase] = useState<'idle' | 'dealing' | 'flip_lion' | 'reveal'>('idle');
  const [cards, setCards] = useState<{ lion: number; tiger: number; outcome: string; won: number } | null>(null);
  const [winnerBanner, setWinnerBanner] = useState<{ outcome: 'lion' | 'tiger' | 'tie'; won: number } | null>(null);
  const [history, setHistory] = useState<AuraIconName[]>(['lion', 'tiger', 'lion', 'lion', 'tiger']);

  const deal = async () => {
    if (phase !== 'idle' || busy) return;
    setWinnerBanner(null);
    setPhase('dealing');
    playGameFx('dice');

    const res = await onPlay(side);
    if (!res) {
      setPhase('idle');
      return;
    }

    const nextCards = {
      lion: res.detail.lionCard,
      tiger: res.detail.tigerCard,
      outcome: res.detail.outcome as 'lion' | 'tiger' | 'tie',
      won: Number(res.payoutAmount || 0),
    };
    setCards(nextCards);

    window.setTimeout(() => {
      setPhase('flip_lion');
      playGameFx('spin');
    }, 320);

    window.setTimeout(() => {
      setPhase('reveal');
      setWinnerBanner({ outcome: nextCards.outcome, won: nextCards.won });
      const outcomeIcon: AuraIconName = nextCards.outcome === 'tie' ? 'swords' : nextCards.outcome;
      setHistory((h) => [outcomeIcon, ...h].slice(0, 10));
      if (nextCards.won > 0) playGameFx('win');
      else playGameFx('lose');
    }, 820);

    window.setTimeout(() => {
      setWinnerBanner(null);
      setPhase('idle');
    }, 3000);
  };

  const formatCard = (n: number) => (n === 1 ? 'A' : n === 11 ? 'J' : n === 12 ? 'Q' : n === 13 ? 'K' : String(n));

  return (
    <div style={{ ...cardBox, position: 'relative', overflow: 'hidden' }}>
      {/* Roadmap Bead Track */}
      <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginBottom: 12 }}>
        {history.map((h, i) => (
          <span key={i} style={{ background: 'rgba(255,255,255,0.1)', borderRadius: 999, padding: 4, border: '1px solid rgba(255,255,255,0.16)' }}>
            <AuraIcon name={h} size={16} />
          </span>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div
          className={phase === 'flip_lion' || phase === 'reveal' ? 'card-flip-in' : ''}
          style={{
            ...arenaCard('linear-gradient(160deg, #92400e, #451a03)'),
            boxShadow: cards?.outcome === 'lion' && phase === 'reveal' ? '0 0 24px #fde047' : undefined,
          }}
        >
          <AuraIcon name="lion" size={38} />
          <div style={{ fontSize: 11, fontWeight: 800, marginTop: 4 }}>LION (1.95x)</div>
          <div style={{ fontSize: 28, fontWeight: 900, marginTop: 4, color: '#fde047' }}>
            {cards && (phase === 'flip_lion' || phase === 'reveal') ? formatCard(cards.lion) : phase === 'dealing' ? '...' : '?'}
          </div>
        </div>

        <AuraIcon name="swords" size={28} />

        <div
          className={phase === 'reveal' ? 'card-flip-in' : ''}
          style={{
            ...arenaCard('linear-gradient(160deg, #9a3412, #431407)'),
            boxShadow: cards?.outcome === 'tiger' && phase === 'reveal' ? '0 0 24px #fb923c' : undefined,
          }}
        >
          <AuraIcon name="tiger" size={38} />
          <div style={{ fontSize: 11, fontWeight: 800, marginTop: 4 }}>TIGER (1.95x)</div>
          <div style={{ fontSize: 28, fontWeight: 900, marginTop: 4, color: '#fdba74' }}>
            {cards && phase === 'reveal' ? formatCard(cards.tiger) : phase === 'dealing' || phase === 'flip_lion' ? '...' : '?'}
          </div>
        </div>
      </div>

      {/* Dedicated Winner Lion / Tiger Animation Overlay */}
      {winnerBanner ? (
        <div
          className="winner-roar-pop"
          style={{
            position: 'absolute',
            inset: 0,
            background:
              winnerBanner.outcome === 'lion'
                ? 'radial-gradient(circle, rgba(245,158,11,0.92), rgba(69,26,3,0.94))'
                : winnerBanner.outcome === 'tiger'
                ? 'radial-gradient(circle, rgba(234,88,12,0.92), rgba(67,20,7,0.94))'
                : 'radial-gradient(circle, rgba(147,51,234,0.92), rgba(30,27,75,0.94))',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 8,
            pointerEvents: 'none',
            textAlign: 'center',
          }}
        >
          <AuraIcon
            name={winnerBanner.outcome === 'lion' ? 'lion' : winnerBanner.outcome === 'tiger' ? 'tiger' : 'swords'}
            size={88}
          />
          <div style={{ fontSize: 22, fontWeight: 900, color: '#fff', marginTop: 6, textShadow: '0 2px 10px #000' }}>
            {winnerBanner.outcome === 'lion'
              ? 'LION WINS THE ARENA!'
              : winnerBanner.outcome === 'tiger'
              ? 'TIGER WINS THE ARENA!'
              : 'CLASH TIE! 8x!'}
          </div>
          <div style={{ fontSize: 15, fontWeight: 900, color: '#fde047', marginTop: 4 }}>
            {winnerBanner.won > 0 ? `YOU WON +${winnerBanner.won.toLocaleString()} COINS!` : 'Bet Placed — Try Next Battle!'}
          </div>
        </div>
      ) : null}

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
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
            }}
          >
            <AuraIcon name={opt === 'tie' ? 'swords' : opt} size={18} />
            <span>{opt === 'lion' ? 'Lion' : opt === 'tiger' ? 'Tiger' : 'Tie 8x'}</span>
          </button>
        ))}
      </div>

      <div style={statusLine}>
        {cards && phase === 'idle'
          ? `Last: ${cards.outcome.toUpperCase()} (${cards.won > 0 ? `+${cards.won}` : '0'})`
          : 'Pick Lion, Tiger, or Tie & Deal!'}
      </div>
      <button disabled={phase !== 'idle' || busy} onClick={deal} className="gold-btn" style={{ width: '100%' }}>
        {phase !== 'idle' ? 'Revealing Winner...' : `Deal Battle (${wager})`}
      </button>
    </div>
  );
}

/* 3. Crash Rocket with Smooth Animated SVG Flight Curve */
function CrashBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: (t: number) => Promise<any>; wager: number }) {
  const [target, setTarget] = useState(2.0);
  const [liveMult, setLiveMult] = useState(1.0);
  const [crashed, setCrashed] = useState(false);
  const [wonAmt, setWonAmt] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [resultMsg, setResultMsg] = useState('Set Auto Cashout & Launch the Rocket!');
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => { if (timerRef.current) window.clearInterval(timerRef.current); }, []);

  const launch = async () => {
    if (running || busy) return;
    setCrashed(false);
    setWonAmt(null);
    setLiveMult(1.0);
    setRunning(true);
    playGameFx('spin');
    const res = await onPlay(target);
    if (!res) {
      setRunning(false);
      return;
    }
    const crashPt = Number(res.detail.crashPoint || 1.2);
    let m = 1.0;
    timerRef.current = window.setInterval(() => {
      m = Number((m + 0.14).toFixed(2));
      const stopAt = Math.min(crashPt, target);
      if (m >= stopAt) {
        window.clearInterval(timerRef.current!);
        setLiveMult(stopAt);
        setRunning(false);
        const didWin = res.payoutAmount > 0;
        setCrashed(!didWin);
        setWonAmt(res.payoutAmount);
        if (didWin) playGameFx('win');
        else playGameFx('lose');
        setResultMsg(
          didWin
            ? `Cashed out at ${target}x (Max ${crashPt}x)! Won +${res.payoutAmount.toLocaleString()}!`
            : `Rocket boom at ${crashPt}x before ${target}x!`
        );
      } else {
        setLiveMult(m);
      }
    }, 55);
  };

  const pct = Math.min(1, (liveMult - 1) / Math.max(1.5, target - 0.5));
  const rx = 20 + pct * 230;
  const ry = 128 - Math.pow(pct, 1.45) * 98;

  return (
    <div style={cardBox}>
      <div
        style={{
          height: 158,
          borderRadius: 14,
          background: 'radial-gradient(circle at bottom, #1e1b4b, #030712)',
          position: 'relative',
          overflow: 'hidden',
          marginBottom: 12,
          border: '1px solid rgba(129,140,248,0.45)',
        }}
      >
        <svg viewBox="0 0 280 140" style={{ width: '100%', height: '100%' }}>
          <defs>
            <linearGradient id="crashGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor={crashed ? '#ef4444' : '#fde047'} />
            </linearGradient>
          </defs>
          <path
            d={`M 20 128 Q ${20 + pct * 140} 126 ${rx} ${ry}`}
            fill="none"
            stroke="url(#crashGrad)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx={rx} cy={ry} r={crashed ? 18 : 7} fill={crashed ? '#ef4444' : '#fde047'} opacity={crashed ? 0.5 : 0.9} />
        </svg>

        <div style={{ position: 'absolute', left: rx - 14, top: Math.max(8, ry - 20), pointerEvents: 'none' }}>
          <AuraIcon name={crashed ? 'bolt' : 'rocket'} size={34} />
        </div>

        <div
          style={{
            position: 'absolute',
            top: 12,
            left: 14,
            fontSize: 30,
            fontWeight: 900,
            color: crashed ? '#f87171' : wonAmt ? '#34d399' : '#fde047',
            textShadow: '0 2px 10px rgba(0,0,0,0.8)',
          }}
        >
          {liveMult.toFixed(2)}x
        </div>
      </div>

      <div style={{ marginBottom: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
          <span>Auto Cashout Target</span>
          <strong style={{ color: '#fde047' }}>{target.toFixed(1)}x</strong>
        </div>
        <input type="range" min={1.2} max={15} step={0.2} value={target} onChange={(e) => setTarget(Number(e.target.value))} style={{ width: '100%' }} />
      </div>
      <div style={statusLine}>{resultMsg}</div>
      <button disabled={running || busy} onClick={launch} className="gold-btn" style={{ width: '100%' }}>
        {running ? 'Rocket Flying...' : `Launch Rocket (${wager})`}
      </button>
    </div>
  );
}

/* 4. Live Ocean Fishing with Swimming Targets + Laser Net Shot */
function FishingBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: (t: string) => Promise<any>; wager: number }) {
  const [msg, setMsg] = useState('Tap any swimming target to fire Cannon Net!');
  const [laserTarget, setLaserTarget] = useState<string | null>(null);
  const [hitBurst, setHitBurst] = useState<{ id: string; text: string; won: boolean } | null>(null);

  const fishes = [
    { id: 'goldfish', name: 'Goldfish', icon: 'fish' as AuraIconName, mult: '2x', top: 18, anim: 'swimPatrolA 7.5s linear infinite' },
    { id: 'clownfish', name: 'Sea Reef', icon: 'shrimp' as AuraIconName, mult: '4x', top: 68, anim: 'swimPatrolB 6.2s linear infinite' },
    { id: 'puffer', name: 'Ocean King', icon: 'fish' as AuraIconName, mult: '8x', top: 118, anim: 'swimPatrolA 5.2s linear infinite' },
    { id: 'shark', name: 'Gold Shark', icon: 'shark' as AuraIconName, mult: '20x', top: 168, anim: 'swimPatrolB 4.4s linear infinite' },
  ];

  const shoot = async (targetId: string) => {
    if (busy) return;
    setLaserTarget(targetId);
    playGameFx('dice');
    setTimeout(() => setLaserTarget(null), 320);

    const res = await onPlay(targetId);
    if (!res) return;
    const won = res.payoutAmount > 0;
    if (won) playGameFx('win');
    else playGameFx('lose');
    setHitBurst({
      id: targetId,
      text: won ? `+${res.payoutAmount}!` : 'Missed!',
      won,
    });
    setTimeout(() => setHitBurst(null), 1100);
    setMsg(won ? `Caught ${res.detail.targetName}! Won +${res.payoutAmount.toLocaleString()}!` : `${res.detail.targetName} escaped!`);
  };

  return (
    <div style={cardBox}>
      <div
        style={{
          position: 'relative',
          height: 245,
          borderRadius: 16,
          background: 'linear-gradient(180deg, #0369a1 0%, #082f49 100%)',
          border: '1.5px solid #22d3ee',
          overflow: 'hidden',
          marginBottom: 10,
        }}
      >
        {fishes.map((f) => (
          <button
            key={f.id}
            disabled={busy}
            onClick={() => shoot(f.id)}
            style={{
              position: 'absolute',
              top: f.top,
              left: 12,
              background: laserTarget === f.id ? 'rgba(34,211,238,0.4)' : 'rgba(0,0,0,0.35)',
              border: '1.5px solid rgba(56,189,248,0.65)',
              borderRadius: 999,
              padding: '4px 10px',
              color: '#fff',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              cursor: 'pointer',
              animation: f.anim,
            }}
          >
            <AuraIcon name={f.icon} size={28} />
            <span style={{ fontSize: 11, fontWeight: 900, color: '#fde047' }}>{f.mult}</span>
          </button>
        ))}

        {/* Floating Capture Result */}
        {hitBurst ? (
          <div
            style={{
              position: 'absolute',
              top: 85,
              left: '50%',
              transform: 'translateX(-50%)',
              fontSize: 22,
              fontWeight: 900,
              color: hitBurst.won ? '#fde047' : '#fca5a5',
              textShadow: '0 2px 10px #000',
              animation: 'floatScoreUp 1.05s ease-out forwards',
              pointerEvents: 'none',
            }}
          >
            {hitBurst.text}
          </div>
        ) : null}

        {/* Bottom Energy Cannon */}
        <div style={{ position: 'absolute', bottom: 4, left: '50%', transform: 'translateX(-50%)', textAlign: 'center', pointerEvents: 'none' }}>
          <AuraIcon name="rocket" size={30} />
          <div style={{ fontSize: 9, fontWeight: 900, color: '#bae6fd' }}>CANNON ({wager})</div>
        </div>
      </div>
      <div style={statusLine}>{msg}</div>
    </div>
  );
}

/* 5. Slot Frenzy 777 with Staggered Reel Stops & Payline Glow */
function SlotFrenzyBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: () => Promise<any>; wager: number }) {
  const mapSym: Record<string, AuraIconName> = {
    '7️⃣': 'seven',
    '💎': 'diamond',
    '👑': 'crown',
    '🔔': 'bell',
    '🍒': 'cherry',
  };
  const [reels, setReels] = useState<AuraIconName[]>(['seven', 'diamond', 'crown']);
  const [spinningIdx, setSpinningIdx] = useState<number>(-1);
  const [msg, setMsg] = useState('Spin 777 Reels for up to 25x Jackpot!');

  const pull = async () => {
    if (spinningIdx >= 0 || busy) return;
    setSpinningIdx(0);
    playGameFx('spin');
    const res = await onPlay();
    if (!res) {
      setSpinningIdx(-1);
      return;
    }
    const target = (res.detail.reels as string[]).map((s) => mapSym[s] || 'seven');
    setTimeout(() => setSpinningIdx(1), 250);
    setTimeout(() => {
      setReels((prev) => [target[0], prev[1], prev[2]]);
      setSpinningIdx(2);
      playGameFx('dice');
    }, 520);
    setTimeout(() => {
      setReels((prev) => [target[0], target[1], prev[2]]);
      setSpinningIdx(3);
      playGameFx('dice');
    }, 820);
    setTimeout(() => {
      setReels(target);
      setSpinningIdx(-1);
      if (res.payoutAmount > 0) playGameFx('win');
      else playGameFx('lose');
      setMsg(res.payoutAmount > 0 ? `JACKPOT (${res.multiplier}x)! Won +${res.payoutAmount.toLocaleString()}!` : 'No match — spin again!');
    }, 1100);
  };

  return (
    <div style={cardBox}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 14 }}>
        {reels.map((r, i) => {
          const isRolling = spinningIdx >= 0 && spinningIdx <= i;
          return (
            <div
              key={i}
              style={{
                background: '#052e16',
                border: '2.5px solid #fde047',
                borderRadius: 16,
                height: 86,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}
            >
              <div className={isRolling ? 'reel-spinning' : 'card-flip-in'}>
                <AuraIcon name={r} size={46} />
              </div>
            </div>
          );
        })}
      </div>
      <div style={statusLine}>{msg}</div>
      <button disabled={spinningIdx >= 0 || busy} onClick={pull} className="gold-btn" style={{ width: '100%' }}>
        {spinningIdx >= 0 ? 'Spinning Reels...' : `Spin 777 (${wager})`}
      </button>
    </div>
  );
}

/* 6. Chicken Cross with Animated Lane-by-Lane Hopping */
function ChickenCrossBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: (s: number) => Promise<any>; wager: number }) {
  const [steps, setSteps] = useState(2);
  const [chickenLane, setChickenLane] = useState(0);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState('Choose target lanes and tap Dash!');
  const laneMults = [1.25, 1.65, 2.25, 3.2, 5.0, 9.0];

  const runCross = async () => {
    if (running || busy) return;
    setRunning(true);
    setChickenLane(0);
    const res = await onPlay(steps);
    if (!res) {
      setRunning(false);
      return;
    }

    const trap = Number(res.detail.trapStep || 7);
    const maxReach = Math.min(steps, res.detail.survived ? steps : trap);
    let cur = 0;
    const iv = window.setInterval(() => {
      cur += 1;
      setChickenLane(cur);
      playGameFx('dice');
      if (cur >= maxReach) {
        window.clearInterval(iv);
        setRunning(false);
        if (res.payoutAmount > 0) {
          playGameFx('win');
          setMsg(`Cleared ${steps} lanes (${laneMults[steps - 1]}x)! Won +${res.payoutAmount.toLocaleString()}!`);
        } else {
          playGameFx('lose');
          setMsg(`Blocked at lane #${trap}! Try again!`);
        }
      }
    }, 240);
  };

  return (
    <div style={cardBox}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6, marginBottom: 14 }}>
        {laneMults.map((m, idx) => {
          const lane = idx + 1;
          const active = lane <= steps;
          const isHere = chickenLane === lane || (chickenLane === 0 && lane === 1);
          return (
            <button
              key={lane}
              onClick={() => !running && setSteps(lane)}
              style={{
                padding: '12px 2px',
                borderRadius: 12,
                border: `2px solid ${isHere ? '#34d399' : active ? '#fde047' : 'rgba(255,255,255,0.2)'}`,
                background: isHere ? 'rgba(52,211,153,0.28)' : active ? 'rgba(250,204,21,0.16)' : 'rgba(255,255,255,0.06)',
                color: '#fff',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <AuraIcon name={isHere ? 'chicken' : 'sportscar'} size={24} />
              <div style={{ fontSize: 10, fontWeight: 900, marginTop: 4 }}>{m}x</div>
            </button>
          );
        })}
      </div>
      <div style={statusLine}>{msg}</div>
      <button disabled={running || busy} onClick={runCross} className="gold-btn" style={{ width: '100%' }}>
        {running ? `Hopping Lane ${chickenLane}...` : `Dash ${steps} Lanes (${laneMults[steps - 1]}x) • ${wager}`}
      </button>
    </div>
  );
}

/* 7. Teen Patti with Sequential Card Flip Reveal + Winner Crest */
function TeenPattiBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: () => Promise<any>; wager: number }) {
  const [hand, setHand] = useState<any>(null);
  const [dealing, setDealing] = useState(false);
  const [showWinOverlay, setShowWinOverlay] = useState(false);
  const fmt = (n: number) => (n === 14 ? 'A' : n === 13 ? 'K' : n === 12 ? 'Q' : n === 11 ? 'J' : String(n));

  const show = async () => {
    if (dealing || busy) return;
    setDealing(true);
    setShowWinOverlay(false);
    playGameFx('dice');
    const res = await onPlay();
    setTimeout(() => {
      setDealing(false);
      if (!res) return;
      setHand({ ...res.detail, payout: res.payoutAmount });
      setShowWinOverlay(true);
      setTimeout(() => setShowWinOverlay(false), 2100);
      if (res.payoutAmount > 0) playGameFx('win');
      else playGameFx('lose');
    }, 450);
  };

  return (
    <div style={{ ...cardBox, position: 'relative', overflow: 'hidden' }}>
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 11, color: '#fca5a5', textAlign: 'center', marginBottom: 4 }}>
          Dealer Hand {hand ? `(${hand.dealerHand})` : ''}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
          {(hand?.dealerCards || [0, 0, 0]).map((c: number, i: number) => (
            <div key={i} className={hand && !dealing ? 'card-flip-in' : ''} style={playingCardStyle}>
              {c ? `${fmt(c)} ♠` : '?'}
            </div>
          ))}
        </div>
      </div>

      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 11, color: '#fde047', textAlign: 'center', marginBottom: 4 }}>
          Your Hand {hand ? `(${hand.playerHand})` : ''}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
          {(hand?.playerCards || [0, 0, 0]).map((c: number, i: number) => (
            <div key={i} className={hand && !dealing ? 'card-flip-in' : ''} style={{ ...playingCardStyle, background: '#fffbeb', color: '#991b1b' }}>
              {c ? `${fmt(c)} ♥` : 'A'}
            </div>
          ))}
        </div>
      </div>

      {showWinOverlay && hand ? (
        <div
          className="winner-roar-pop"
          style={{
            position: 'absolute',
            inset: 0,
            background: hand.payout > 0 ? 'radial-gradient(circle, rgba(245,158,11,0.92), rgba(127,29,29,0.94))' : 'radial-gradient(circle, rgba(30,41,59,0.9), rgba(15,23,42,0.95))',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 6,
            pointerEvents: 'none',
          }}
        >
          <AuraIcon name={hand.payout > 0 ? 'crown' : 'swords'} size={66} />
          <div style={{ fontSize: 20, fontWeight: 900, color: '#fde047', marginTop: 6 }}>
            {hand.payout > 0 ? `${hand.playerHand.toUpperCase()} WINS!` : `${hand.dealerHand.toUpperCase()} WON`}
          </div>
          {hand.payout > 0 ? <div style={{ fontSize: 15, fontWeight: 900 }}>+{hand.payout.toLocaleString()} Coins!</div> : null}
        </div>
      ) : null}

      <div style={statusLine}>
        {hand ? (hand.payout > 0 ? `WON +${hand.payout.toLocaleString()} Coins!` : 'Dealer won this Show!') : 'Tap Chaal & Show to reveal 3 Cards!'}
      </div>
      <button disabled={dealing || busy} onClick={show} className="gold-btn" style={{ width: '100%' }}>
        {dealing ? 'Dealing 3 Cards...' : `Chaal & Show (${wager})`}
      </button>
    </div>
  );
}

/* 8. Interactive Ludo with Rolling 3D Dice & Hopping Pawns */
function LudoBoard({ busy, onReward }: { busy: boolean; onReward: (didWin: boolean) => Promise<any> }) {
  const [youPos, setYouPos] = useState(0);
  const [botPos, setBotPos] = useState(0);
  const [lastDice, setLastDice] = useState<number>(6);
  const [rolling, setRolling] = useState(false);
  const [msg, setMsg] = useState('Roll Dice! Reach Step 24 Home Crown first to win!');
  const GOAL = 24;

  const rollDice = async () => {
    if (rolling || busy) return;
    setRolling(true);
    playGameFx('dice');

    setTimeout(async () => {
      setRolling(false);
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
        if (won) playGameFx('win');
        else playGameFx('lose');
        setMsg(won ? 'YOU REACHED LUDO HOME FIRST! Reward Credited!' : 'Bot reached Home! Tap to play again!');
        setYouPos(0);
        setBotPos(0);
      } else {
        setMsg(`You rolled ${youRoll} (Step ${nextYou}/${GOAL}) • Bot rolled ${botRoll} (Step ${nextBot}/${GOAL})`);
      }
    }, 360);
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
                background: step === 24 ? '#d97706' : isYou ? '#059669' : isBot ? '#b91c1c' : isSafe ? 'rgba(52,211,153,0.22)' : 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 11,
                fontWeight: 900,
              }}
            >
              {isYou ? <AuraIcon name="crown" size={18} /> : isBot ? <AuraIcon name="lion" size={18} /> : step === 24 ? <AuraIcon name="trophy" size={18} /> : isSafe ? '★' : step}
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 8 }}>
        <div className={rolling ? 'dice-tumbling' : ''}>
          <AuraIcon name="ludo_dice" size={44} />
        </div>
        <span style={{ fontSize: 24, fontWeight: 900, color: '#fde047' }}>{rolling ? '...' : lastDice}</span>
      </div>
      <div style={statusLine}>{msg}</div>
      <button disabled={rolling || busy} onClick={rollDice} className="gold-btn" style={{ width: '100%' }}>
        {rolling ? 'Rolling...' : 'Roll Dice & Move Pawn'}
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
  background: 'rgba(8,12,28,0.82)',
  borderRadius: 18,
  border: '1.5px solid rgba(245,194,66,0.45)',
  padding: 14,
};

const cellTile: React.CSSProperties = {
  background: 'rgba(255,255,255,0.08)',
  borderRadius: 10,
  border: '1px solid rgba(250,204,21,0.3)',
  height: 46,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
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
  width: 56,
  height: 76,
  borderRadius: 10,
  background: '#1e293b',
  border: '2px solid #fde047',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 18,
  fontWeight: 900,
};

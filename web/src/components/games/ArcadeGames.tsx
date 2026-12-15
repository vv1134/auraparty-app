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

const GAME_TITLES: Record<string, { title: string; icon: AuraIconName; bg: string; heroImg: string }> = {
  lucky_olympus: {
    title: 'LUCKY OLYMPUS',
    icon: 'bolt',
    bg: 'linear-gradient(180deg,#162a68,#070d20)',
    heroImg: '/assets/art/game_olympus.jpg',
  },
  lion_tiger: {
    title: 'LION OR TIGER',
    icon: 'lion',
    bg: 'linear-gradient(180deg,#4a1313,#0d0816)',
    heroImg: '/assets/art/game_lion_tiger.jpg',
  },
  crash: {
    title: 'SPACE CRASH',
    icon: 'rocket',
    bg: 'linear-gradient(180deg,#1e1b4b,#060812)',
    heroImg: '/assets/art/game_crash.jpg',
  },
  fishing: {
    title: 'OCEAN FISHING',
    icon: 'shark',
    bg: 'linear-gradient(180deg,#03547e,#021d2b)',
    heroImg: '/assets/art/game_fishing.png',
  },
  slot_frenzy: {
    title: 'SLOT FRENZY 777',
    icon: 'seven',
    bg: 'linear-gradient(180deg,#0e4727,#041a0d)',
    heroImg: '/assets/art/game_slots.png',
  },
  chicken_cross: {
    title: 'CHICKEN CROSS',
    icon: 'chicken',
    bg: 'linear-gradient(180deg,#172e66,#09122b)',
    heroImg: '/assets/art/game_chicken.jpg',
  },
  teen_patti: {
    title: 'TEEN PATTI ROYAL',
    icon: 'crown',
    bg: 'linear-gradient(180deg,#5e1212,#190505)',
    heroImg: '/assets/art/game_teen_patti.jpg',
  },
  ludo: {
    title: 'LUDO ROYAL ARENA',
    icon: 'ludo_dice',
    bg: 'linear-gradient(180deg,#064030,#021c15)',
    heroImg: '/assets/games/ludo_board_hd.jpg',
  },
};

const WAGER_OPTIONS = [30000, 100000, 300000, 1000000, 5000000];

const OLYMPUS_SPRITES: Record<string, string> = {
  '⚡': '/assets/games/sprites/sym_zeus_bolt.png',
  '👑': '/assets/games/sprites/sym_royal_crown.png',
  '🔱': '/assets/games/sprites/sym_poseidon_trident.png',
  '🏺': '/assets/games/sprites/sym_gold_chalice.png',
  '💎': '/assets/games/sprites/sym_blue_diamond.png',
  '💍': '/assets/games/sprites/sym_emerald_ring.png',
};

const OLYMPUS_KEYS = Object.keys(OLYMPUS_SPRITES);

const SLOT_SPRITES: Record<string, string> = {
  '7️⃣': '/assets/games/sprites/sym_lucky_777.png',
  '💎': '/assets/games/sprites/sym_blue_diamond.png',
  '👑': '/assets/games/sprites/sym_royal_crown.png',
  '🔔': '/assets/games/sprites/sym_gold_bell.png',
  '🍒': '/assets/games/sprites/sym_ruby_cherries.png',
  '🍇': '/assets/games/sprites/sym_gold_chalice.png',
};

export function ArcadeGameShell({
  gameId,
  user,
  onRefreshUser,
  onRefreshSummary,
  onToast,
  onBack,
}: ArcadeGameProps) {
  const [useFunWallet, setUseFunWallet] = useState(user.coinBalance < 30000);
  const [wager, setWager] = useState(30000);
  const [busy, setBusy] = useState(false);

  const meta = GAME_TITLES[gameId] || {
    title: gameId.toUpperCase(),
    icon: 'gamepad' as AuraIconName,
    bg: '#070a14',
    heroImg: '/assets/art/banner_dragon.jpg',
  };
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
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, width: '100%', height: '100%', background: meta.bg, color: '#fff', position: 'relative' }}>
      <LiveStageCanvas variant="cosmic" density={24} />

      {/* Unified Royal Header */}
      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px' }}>
        <button onClick={onBack} style={pillBtn}>‹ Back</button>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <AuraIcon name={meta.icon} size={20} />
          <strong style={{ fontSize: 14, color: 'var(--gold-light)', letterSpacing: 0.4 }}>{meta.title}</strong>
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
          flexWrap: 'wrap',
          gap: 6,
          padding: '6px 12px',
          background: 'rgba(0,0,0,0.42)',
          borderTop: '1px solid rgba(250,204,21,0.2)',
          borderBottom: '1px solid rgba(250,204,21,0.2)',
          fontSize: 12,
        }}
      >
        <span style={{ fontWeight: 800, color: practice ? '#38bdf8' : 'var(--gold-light)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <AuraIcon name={practice ? 'fun_coin' : 'coin'} size={16} />
          {practice ? `Fun: ${availableBalance.toLocaleString()}` : `Real: ${availableBalance.toLocaleString()}`}
        </span>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {WAGER_OPTIONS.map((w) => (
            <button
              key={w}
              onClick={() => setWager(w)}
              style={{
                padding: '3px 7px',
                borderRadius: 10,
                border: `1px solid ${wager === w ? '#fde047' : 'rgba(255,255,255,0.25)'}`,
                background: wager === w ? 'var(--gold-primary)' : 'rgba(255,255,255,0.06)',
                color: wager === w ? '#111' : '#fff',
                fontSize: 10,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {w >= 1000000 ? `${w / 1000000}M` : w >= 1000 ? `${w / 1000}K` : w}
            </button>
          ))}
        </div>
      </div>

      <div className="scroll-area" style={{ position: 'relative', zIndex: 2, padding: 12 }}>
        {/* Royal Backdrop Hero Banner */}
        <div
          style={{
            height: 68,
            borderRadius: 14,
            marginBottom: 10,
            overflow: 'hidden',
            position: 'relative',
            border: '1.5px solid rgba(250,204,21,0.55)',
            boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
          }}
        >
          <img
            src={meta.heroImg}
            alt={meta.title}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(90deg, rgba(6,10,24,0.88) 0%, rgba(6,10,24,0.35) 60%, rgba(6,10,24,0.82) 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 14px',
            }}
          >
            <div>
              <div style={{ fontSize: 10, fontWeight: 900, color: '#6ee7b7', letterSpacing: 0.5 }}>
                ROYAL GEMINI EDITION
              </div>
              <div style={{ fontSize: 15, fontWeight: 900, color: '#fde047' }}>{meta.title}</div>
            </div>
            <span
              style={{
                padding: '3px 9px',
                borderRadius: 999,
                background: 'rgba(250,204,21,0.2)',
                border: '1px solid #fde047',
                fontSize: 10,
                fontWeight: 900,
                color: '#fffbeb',
              }}
            >
              Bet: {wager >= 1000 ? `${wager / 1000}K` : wager}
            </span>
          </div>
        </div>

        {gameId === 'lucky_olympus' && <LuckyOlympusBoard busy={busy} onPlay={() => playRound()} wager={wager} />}
        {gameId === 'lion_tiger' && <LionTigerBoard busy={busy} onPlay={(side) => playRound({ side })} wager={wager} />}
        {gameId === 'crash' && <CrashBoard busy={busy} onPlay={(targetCashout) => playRound({ targetCashout })} wager={wager} />}
        {gameId === 'fishing' && <FishingBoard busy={busy} onPlay={(targetId) => playRound({ targetId })} wager={wager} />}
        {gameId === 'slot_frenzy' && <SlotFrenzyBoard busy={busy} onPlay={() => playRound()} wager={wager} />}
        {gameId === 'chicken_cross' && <ChickenCrossBoard busy={busy} onPlay={(steps) => playRound({ steps })} wager={wager} />}
        {gameId === 'teen_patti' && <TeenPattiBoard busy={busy} onPlay={(pot) => playRound({ pot })} wager={wager} />}
        {gameId === 'ludo' && <LudoBoard busy={busy} onReward={(didWin) => playRound({ didWin })} />}
      </div>
    </div>
  );
}

/* 1. Lucky Olympus with Gemini 3D Relics & Lightning Sphere Strike */
function LuckyOlympusBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: () => Promise<any>; wager: number }) {
  const [grid, setGrid] = useState<string[]>([
    '⚡', '👑', '🔱', '🏺', '💎',
    '💍', '⚡', '👑', '💎', '🔱',
    '🏺', '⚡', '👑', '💎', '💍',
  ]);
  const [spinning, setSpinning] = useState(false);
  const [lightningStrike, setLightningStrike] = useState<number | null>(null);
  const [status, setStatus] = useState('Spin to align 4+ Zeus Relics & hit Lightning Orbs!');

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

    let ticks = 0;
    const iv = window.setInterval(() => {
      ticks += 1;
      setGrid(Array.from({ length: 15 }, () => OLYMPUS_KEYS[Math.floor(Math.random() * OLYMPUS_KEYS.length)]));
      if (ticks >= 8) {
        window.clearInterval(iv);
        setGrid((res.detail.grid as string[]) || OLYMPUS_KEYS);
        setSpinning(false);
        const orb = Number(res.detail.lightningOrb || 1);
        if (orb > 1 || res.payoutAmount > 0) {
          setLightningStrike(orb);
          playGameFx('win');
          setTimeout(() => setLightningStrike(null), 2000);
        } else {
          playGameFx('lose');
        }
        setStatus(
          res.payoutAmount > 0
            ? `ZEUS STRIKE (${orb}x Orb)! Won +${res.payoutAmount.toLocaleString()}!`
            : `Orb ${orb}x • Spin again for Thunder Bonus!`
        );
      }
    }, 85);
  };

  return (
    <div style={{ ...cardBox, position: 'relative', overflow: 'hidden', border: '2px solid #eab308' }}>
      <div style={{ textAlign: 'center', fontSize: 12, color: '#fde047', fontWeight: 900, marginBottom: 10, letterSpacing: 0.4 }}>
        ⚡ ZEUS GATES OF OLYMPUS CASCADE ⚡
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          gap: 6,
          marginBottom: 12,
          padding: 8,
          borderRadius: 14,
          background: 'linear-gradient(180deg, rgba(15,23,66,0.92), rgba(7,12,34,0.96))',
          border: '1.5px solid rgba(250,204,21,0.45)',
        }}
      >
        {grid.map((sym, i) => (
          <div key={i} className={spinning ? 'reel-spinning' : undefined} style={cellTile}>
            <img
              src={OLYMPUS_SPRITES[sym] || OLYMPUS_SPRITES['⚡']}
              alt={sym}
              style={{
                width: '100%',
                maxWidth: 36,
                height: 36,
                objectFit: 'contain',
              }}
            />
          </div>
        ))}
      </div>

      {lightningStrike ? (
        <div
          className="winner-roar-pop"
          style={{
            position: 'absolute',
            inset: 0,
            background: 'radial-gradient(circle, rgba(250,204,21,0.42), rgba(15,23,66,0.92))',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 6,
            pointerEvents: 'none',
          }}
        >
          <img
            src="/assets/games/sprites/piece_olympus_orb.png"
            alt="Lightning Orb"
            style={{ width: 96, height: 96, objectFit: 'contain' }}
          />
          <div style={{ fontSize: 22, fontWeight: 900, color: '#fde047', textShadow: '0 2px 12px #000', marginTop: 4 }}>
            {lightningStrike}x LIGHTNING ORB!
          </div>
        </div>
      ) : null}

      <div style={statusLine}>{status}</div>
      <button disabled={spinning || busy} onClick={spin} className="gold-btn" style={{ width: '100%' }}>
        {spinning ? '⚡ Summoning Zeus Lightning...' : `Spin Olympus (${wager})`}
      </button>
    </div>
  );
}

/* 2. Lion or Tiger with Gemini Beast Crests & Mandala Card Flip */
function LionTigerBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: (side: string) => Promise<any>; wager: number }) {
  const [side, setSide] = useState<'lion' | 'tiger' | 'tie'>('lion');
  const [phase, setPhase] = useState<'idle' | 'dealing' | 'flip_lion' | 'reveal'>('idle');
  const [cards, setCards] = useState<{ lion: number; tiger: number; outcome: string; won: number } | null>(null);
  const [winnerBanner, setWinnerBanner] = useState<{ outcome: 'lion' | 'tiger' | 'tie'; won: number } | null>(null);
  const [history, setHistory] = useState<Array<'lion' | 'tiger' | 'tie'>>(['lion', 'tiger', 'lion', 'lion', 'tiger']);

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
    }, 340);

    window.setTimeout(() => {
      setPhase('reveal');
      setWinnerBanner({ outcome: nextCards.outcome, won: nextCards.won });
      setHistory((h) => [nextCards.outcome, ...h].slice(0, 10));
      if (nextCards.won > 0) playGameFx('win');
      else playGameFx('lose');
    }, 860);

    window.setTimeout(() => {
      setWinnerBanner(null);
      setPhase('idle');
    }, 3000);
  };

  const formatCard = (n: number) => (n === 1 ? 'A' : n === 11 ? 'J' : n === 12 ? 'Q' : n === 13 ? 'K' : String(n));

  return (
    <div style={{ ...cardBox, position: 'relative', overflow: 'hidden', border: '2px solid #eab308' }}>
      {/* Live Bead History Row */}
      <div style={{ display: 'flex', gap: 5, justifyContent: 'center', marginBottom: 12 }}>
        {history.map((h, i) => (
          <span
            key={i}
            style={{
              width: 24,
              height: 24,
              borderRadius: '50%',
              background: 'rgba(0,0,0,0.45)',
              border: `1.5px solid ${h === 'lion' ? '#fde047' : h === 'tiger' ? '#fb923c' : '#c084fc'}`,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            {h === 'tie' ? (
              <span style={{ fontSize: 10, fontWeight: 900, color: '#e9d5ff' }}>TIE</span>
            ) : (
              <img
                src={h === 'lion' ? '/assets/games/sprites/beast_lion_crest.png' : '/assets/games/sprites/beast_tiger_crest.png'}
                alt={h}
                style={{ width: 20, height: 20, objectFit: 'contain' }}
              />
            )}
          </span>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <div
          className={phase === 'flip_lion' || phase === 'reveal' ? 'card-flip-in' : ''}
          style={{
            ...arenaCard('linear-gradient(160deg, #92400e, #3f1805)'),
            boxShadow: cards?.outcome === 'lion' && phase === 'reveal' ? '0 0 24px #fde047' : undefined,
          }}
        >
          <img src="/assets/games/sprites/beast_lion_crest.png" alt="Lion" style={{ width: 48, height: 48, objectFit: 'contain' }} />
          <div style={{ fontSize: 10, fontWeight: 900, marginTop: 2, color: '#fde047' }}>ROYAL LION (1.95x)</div>
          <div style={{ marginTop: 6, display: 'flex', justifyContent: 'center' }}>
            {cards && (phase === 'flip_lion' || phase === 'reveal') ? (
              <div style={{ ...playingCardStyle, width: 48, height: 64, background: '#fffbeb', color: '#991b1b', fontSize: 22 }}>
                {formatCard(cards.lion)}
              </div>
            ) : (
              <img
                src="/assets/games/sprites/card_back_royal.png"
                alt="Card"
                className={phase === 'dealing' ? 'reel-spinning' : undefined}
                style={{ width: 48, height: 64, borderRadius: 8, objectFit: 'cover', border: '1.5px solid #fde047' }}
              />
            )}
          </div>
        </div>

        <div style={{ textAlign: 'center' }}>
          <AuraIcon name="swords" size={28} />
          <div style={{ fontSize: 9, fontWeight: 900, color: '#cbd5e1', marginTop: 2 }}>VS</div>
        </div>

        <div
          className={phase === 'reveal' ? 'card-flip-in' : ''}
          style={{
            ...arenaCard('linear-gradient(160deg, #9a3412, #431407)'),
            boxShadow: cards?.outcome === 'tiger' && phase === 'reveal' ? '0 0 24px #fb923c' : undefined,
          }}
        >
          <img src="/assets/games/sprites/beast_tiger_crest.png" alt="Tiger" style={{ width: 48, height: 48, objectFit: 'contain' }} />
          <div style={{ fontSize: 10, fontWeight: 900, marginTop: 2, color: '#fdba74' }}>ROYAL TIGER (1.95x)</div>
          <div style={{ marginTop: 6, display: 'flex', justifyContent: 'center' }}>
            {cards && phase === 'reveal' ? (
              <div style={{ ...playingCardStyle, width: 48, height: 64, background: '#fffbeb', color: '#0f172a', fontSize: 22 }}>
                {formatCard(cards.tiger)}
              </div>
            ) : (
              <img
                src="/assets/games/sprites/card_back_royal.png"
                alt="Card"
                className={phase === 'dealing' || phase === 'flip_lion' ? 'reel-spinning' : undefined}
                style={{ width: 48, height: 64, borderRadius: 8, objectFit: 'cover', border: '1.5px solid #fb923c' }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Dedicated Winner Crest Roar Overlay */}
      {winnerBanner ? (
        <div
          className="winner-roar-pop"
          style={{
            position: 'absolute',
            inset: 0,
            background:
              winnerBanner.outcome === 'lion'
                ? 'radial-gradient(circle, rgba(245,158,11,0.92), rgba(69,26,3,0.95))'
                : winnerBanner.outcome === 'tiger'
                ? 'radial-gradient(circle, rgba(234,88,12,0.92), rgba(67,20,7,0.95))'
                : 'radial-gradient(circle, rgba(147,51,234,0.92), rgba(30,27,75,0.95))',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 8,
            pointerEvents: 'none',
            textAlign: 'center',
          }}
        >
          <img
            src={
              winnerBanner.outcome === 'lion'
                ? '/assets/games/sprites/beast_lion_crest.png'
                : winnerBanner.outcome === 'tiger'
                ? '/assets/games/sprites/beast_tiger_crest.png'
                : '/assets/games/sprites/sym_royal_crown.png'
            }
            alt={winnerBanner.outcome}
            style={{ width: 96, height: 96, objectFit: 'contain' }}
          />
          <div style={{ fontSize: 22, fontWeight: 900, color: '#fff', marginTop: 6, textShadow: '0 2px 10px #000' }}>
            {winnerBanner.outcome === 'lion'
              ? 'GOLDEN LION WINS!'
              : winnerBanner.outcome === 'tiger'
              ? 'IMPERIAL TIGER WINS!'
              : 'ROYAL TIE! 8x!'}
          </div>
          <div style={{ fontSize: 15, fontWeight: 900, color: '#fde047', marginTop: 4 }}>
            {winnerBanner.won > 0 ? `YOU WON +${winnerBanner.won.toLocaleString()} COINS!` : 'Tap Deal for Next Battle!'}
          </div>
        </div>
      ) : null}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginBottom: 12 }}>
        {(['lion', 'tie', 'tiger'] as const).map((opt) => (
          <button
            key={opt}
            onClick={() => setSide(opt)}
            style={{
              padding: '8px 4px',
              borderRadius: 12,
              minWidth: 0,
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
            {opt === 'tie' ? (
              <AuraIcon name="swords" size={18} />
            ) : (
              <img
                src={opt === 'lion' ? '/assets/games/sprites/beast_lion_crest.png' : '/assets/games/sprites/beast_tiger_crest.png'}
                alt={opt}
                style={{ width: 22, height: 22, objectFit: 'contain' }}
              />
            )}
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

/* 3. Space Crash with Gemini Starship Rocket + Nebula Trajectory */
function CrashBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: (t: number) => Promise<any>; wager: number }) {
  const [target, setTarget] = useState(2.0);
  const [liveMult, setLiveMult] = useState(1.0);
  const [crashed, setCrashed] = useState(false);
  const [wonAmt, setWonAmt] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [resultMsg, setResultMsg] = useState('Set Auto Cashout & Launch Imperial Starship!');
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
      m = Number((m + 0.12).toFixed(2));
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
            : `Starship boom at ${crashPt}x before ${target}x!`
        );
      } else {
        setLiveMult(m);
      }
    }, 55);
  };

  const pct = Math.min(1, (liveMult - 1) / Math.max(1.5, target - 0.5));
  const rx = 26 + pct * 224;
  const ry = 134 - Math.pow(pct, 1.35) * 102;

  return (
    <div style={{ ...cardBox, border: '2px solid #818cf8' }}>
      <div
        style={{
          height: 170,
          borderRadius: 16,
          backgroundImage: "linear-gradient(180deg, rgba(10,12,38,0.55), rgba(3,7,18,0.86)), url('/assets/art/game_crash.jpg')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          position: 'relative',
          overflow: 'hidden',
          marginBottom: 12,
          border: '1.5px solid rgba(165,180,252,0.5)',
        }}
      >
        <svg viewBox="0 0 280 150" style={{ width: '100%', height: '100%' }}>
          <defs>
            <linearGradient id="crashGradV98" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="60%" stopColor="#c084fc" />
              <stop offset="100%" stopColor={crashed ? '#ef4444' : '#fde047'} />
            </linearGradient>
          </defs>
          <path
            d={`M 22 134 Q ${22 + pct * 145} 130 ${rx} ${ry}`}
            fill="none"
            stroke="url(#crashGradV98)"
            strokeWidth="5"
            strokeLinecap="round"
          />
          {crashed ? (
            <circle cx={rx} cy={ry} r={22} fill="rgba(239,68,68,0.55)" />
          ) : null}
        </svg>

        <img
          src={crashed ? '/assets/games/sprites/sym_zeus_bolt.png' : '/assets/games/sprites/crash_starship.png'}
          alt="Starship"
          style={{
            position: 'absolute',
            left: `calc(${(rx / 280) * 100}% - 24px)`,
            top: `calc(${(ry / 150) * 100}% - 24px)`,
            width: 48,
            height: 48,
            objectFit: 'contain',
            pointerEvents: 'none',
          }}
        />

        <div
          style={{
            position: 'absolute',
            top: 12,
            left: 14,
            fontSize: 32,
            fontWeight: 900,
            color: crashed ? '#f87171' : wonAmt ? '#34d399' : '#fde047',
            textShadow: '0 2px 12px rgba(0,0,0,0.9)',
          }}
        >
          {liveMult.toFixed(2)}x
        </div>
      </div>

      {/* Quick Multiplier Presets */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
        {[1.5, 2.0, 3.0, 5.0, 10.0].map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => !running && setTarget(preset)}
            style={{
              flex: 1,
              padding: '5px 0',
              borderRadius: 10,
              border: `1.5px solid ${target === preset ? '#fde047' : 'rgba(255,255,255,0.2)'}`,
              background: target === preset ? 'rgba(250,204,21,0.25)' : 'rgba(255,255,255,0.06)',
              color: target === preset ? '#fde047' : '#cbd5e1',
              fontSize: 11,
              fontWeight: 900,
              cursor: 'pointer',
            }}
          >
            {preset}x
          </button>
        ))}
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
        {running ? '🚀 Starship Ascending...' : `Launch Starship (${wager})`}
      </button>
    </div>
  );
}

/* 4. Ocean Fishing with Gemini Sea Creatures & Rotating Plasma Cannon Turret */
function FishingBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: (t: string) => Promise<any>; wager: number }) {
  const [msg, setMsg] = useState('Tap any swimming Sea Creature to fire Plasma Net!');
  const [laserTarget, setLaserTarget] = useState<{ id: string; angle: number } | null>(null);
  const [hitBurst, setHitBurst] = useState<{ id: string; text: string; won: boolean } | null>(null);

  const fishes = [
    { id: 'goldfish', name: 'Crown Koi', sprite: '/assets/games/sprites/fish_goldfish.png', mult: '2x', top: 18, angle: -24, anim: 'swimPatrolA 7.2s linear infinite' },
    { id: 'clownfish', name: 'King Prawn', sprite: '/assets/games/sprites/food_shrimp.png', mult: '4x', top: 68, angle: 18, anim: 'swimPatrolB 6.0s linear infinite' },
    { id: 'puffer', name: 'Emperor Fish', sprite: '/assets/games/sprites/food_fish.png', mult: '8x', top: 118, angle: -12, anim: 'swimPatrolA 5.0s linear infinite' },
    { id: 'shark', name: 'Gold Shark', sprite: '/assets/games/sprites/fish_shark.png', mult: '20x', top: 168, angle: 8, anim: 'swimPatrolB 4.2s linear infinite' },
  ];

  const shoot = async (targetId: string, angle: number) => {
    if (busy) return;
    setLaserTarget({ id: targetId, angle });
    playGameFx('dice');
    setTimeout(() => setLaserTarget(null), 360);

    const res = await onPlay(targetId);
    if (!res) return;
    const won = res.payoutAmount > 0;
    if (won) playGameFx('win');
    else playGameFx('lose');
    setHitBurst({
      id: targetId,
      text: won ? `+${res.payoutAmount}!` : 'Escaped!',
      won,
    });
    setTimeout(() => setHitBurst(null), 1150);
    setMsg(won ? `Captured ${res.detail.targetName}! Won +${res.payoutAmount.toLocaleString()}!` : `${res.detail.targetName} escaped the net!`);
  };

  return (
    <div style={{ ...cardBox, border: '2px solid #22d3ee' }}>
      <div
        style={{
          position: 'relative',
          height: 268,
          borderRadius: 16,
          backgroundImage: "linear-gradient(180deg, rgba(3,105,161,0.52) 0%, rgba(4,28,46,0.82) 100%), url('/assets/art/game_fishing.png')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          border: '1.5px solid #38bdf8',
          overflow: 'hidden',
          marginBottom: 10,
        }}
      >
        {fishes.map((f) => {
          const hit = laserTarget?.id === f.id;
          return (
            <button
              key={f.id}
              disabled={busy}
              onClick={() => shoot(f.id, f.angle)}
              style={{
                position: 'absolute',
                top: f.top,
                left: 12,
                background: hit ? 'rgba(34,211,238,0.45)' : 'rgba(4,20,38,0.55)',
                border: `1.5px solid ${hit ? '#fde047' : 'rgba(103,232,249,0.7)'}`,
                borderRadius: 999,
                padding: '3px 10px 3px 6px',
                color: '#fff',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
                animation: f.anim,
                boxShadow: hit ? '0 0 18px #38bdf8' : '0 4px 10px rgba(0,0,0,0.45)',
              }}
            >
              <img src={f.sprite} alt={f.name} style={{ width: 38, height: 38, objectFit: 'contain' }} />
              <div style={{ textAlign: 'left', lineHeight: 1.1 }}>
                <div style={{ fontSize: 10, fontWeight: 900, color: '#e0f2fe' }}>{f.name}</div>
                <div style={{ fontSize: 11, fontWeight: 900, color: '#fde047' }}>{f.mult}</div>
              </div>
            </button>
          );
        })}

        {/* Floating Capture Burst */}
        {hitBurst ? (
          <div
            style={{
              position: 'absolute',
              top: 90,
              left: '50%',
              transform: 'translateX(-50%)',
              fontSize: 24,
              fontWeight: 900,
              color: hitBurst.won ? '#fde047' : '#fca5a5',
              textShadow: '0 2px 12px #000',
              animation: 'floatScoreUp 1.1s ease-out forwards',
              pointerEvents: 'none',
            }}
          >
            {hitBurst.text}
          </div>
        ) : null}

        {/* Plasma Net Beam Flash */}
        {laserTarget ? (
          <div
            style={{
              position: 'absolute',
              bottom: 36,
              left: '50%',
              width: 6,
              height: 185,
              marginLeft: -3,
              background: 'linear-gradient(180deg, rgba(103,232,249,0), #22d3ee 45%, #fde047)',
              borderRadius: 99,
              transformOrigin: 'bottom center',
              transform: `rotate(${laserTarget.angle}deg)`,
              boxShadow: '0 0 16px #22d3ee',
              pointerEvents: 'none',
            }}
          />
        ) : null}

        {/* Bottom Gemini Plasma Turret Cannon */}
        <div style={{ position: 'absolute', bottom: 4, left: '50%', transform: 'translateX(-50%)', textAlign: 'center', pointerEvents: 'none' }}>
          <img
            src="/assets/games/sprites/cannon_turret.png"
            alt="Plasma Cannon"
            style={{
              width: 54,
              height: 54,
              objectFit: 'contain',
              transform: `rotate(${laserTarget ? laserTarget.angle : 0}deg)`,
              transition: 'transform 0.14s ease',
            }}
          />
          <div style={{ fontSize: 9, fontWeight: 900, color: '#bae6fd', marginTop: -4 }}>TURRET ({wager})</div>
        </div>
      </div>
      <div style={statusLine}>{msg}</div>
    </div>
  );
}

/* 5. Slot Frenzy 777 with Gemini 3D Jewels & Payline Laser */
function SlotFrenzyBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: () => Promise<any>; wager: number }) {
  const [reels, setReels] = useState<string[]>(['7️⃣', '💎', '👑']);
  const [spinningIdx, setSpinningIdx] = useState<number>(-1);
  const [msg, setMsg] = useState('Spin Royal 777 Reels for up to 25x Jackpot!');

  const pull = async () => {
    if (spinningIdx >= 0 || busy) return;
    setSpinningIdx(0);
    playGameFx('spin');
    const res = await onPlay();
    if (!res) {
      setSpinningIdx(-1);
      return;
    }
    const target = (res.detail.reels as string[]) || ['7️⃣', '💎', '👑'];
    setTimeout(() => setSpinningIdx(1), 240);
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
    <div style={{ ...cardBox, border: '2px solid #fbbf24' }}>
      <div
        style={{
          position: 'relative',
          padding: 12,
          borderRadius: 16,
          background: 'linear-gradient(180deg, #14532d 0%, #052e16 100%)',
          border: '2px solid #fde047',
          boxShadow: 'inset 0 0 24px rgba(0,0,0,0.6)',
          marginBottom: 12,
        }}
      >
        {/* Horizontal Payline Laser */}
        <div
          style={{
            position: 'absolute',
            left: 10,
            right: 10,
            top: '50%',
            height: 2,
            background: 'linear-gradient(90deg, transparent, rgba(250,204,21,0.7), transparent)',
            pointerEvents: 'none',
          }}
        />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, position: 'relative', zIndex: 2 }}>
          {reels.map((sym, i) => {
            const isRolling = spinningIdx >= 0 && spinningIdx <= i;
            return (
              <div
                key={i}
                style={{
                  background: 'radial-gradient(circle, #064e3b, #021d14)',
                  border: '2.5px solid #fde047',
                  borderRadius: 14,
                  height: 94,
                  minWidth: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  boxShadow: 'inset 0 6px 14px rgba(0,0,0,0.55)',
                }}
              >
                <img
                  src={SLOT_SPRITES[sym] || SLOT_SPRITES['7️⃣']}
                  alt={sym}
                  className={isRolling ? 'reel-spinning' : undefined}
                  style={{ width: '100%', maxWidth: 60, height: 60, objectFit: 'contain' }}
                />
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-around', fontSize: 10, color: '#fde047', fontWeight: 800, marginBottom: 8 }}>
        <span>777 ×3 = 25x</span>
        <span>💎 ×3 = 15x</span>
        <span>👑/🔔 ×3 = 8x</span>
      </div>

      <div style={statusLine}>{msg}</div>
      <button disabled={spinningIdx >= 0 || busy} onClick={pull} className="gold-btn" style={{ width: '100%' }}>
        {spinningIdx >= 0 ? '🎰 Spinning Royal Reels...' : `Spin 777 (${wager})`}
      </button>
    </div>
  );
}

/* 6. Chicken Cross Highway with Gemini Chicken Hero & Racing Supercars */
function ChickenCrossBoard({ busy, onPlay, wager }: { busy: boolean; onPlay: (s: number) => Promise<any>; wager: number }) {
  const [steps, setSteps] = useState(2);
  const [chickenLane, setChickenLane] = useState(0);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState('Choose Highway Lanes & tap Dash!');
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
          setMsg(`Traffic block at lane #${trap}! Try again!`);
        }
      }
    }, 250);
  };

  return (
    <div style={{ ...cardBox, border: '2px solid #38bdf8' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
          gap: 5,
          marginBottom: 12,
          padding: 7,
          borderRadius: 14,
          background: 'linear-gradient(180deg, #1e293b 0%, #0f172a 100%)',
          border: '1.5px solid rgba(255,255,255,0.2)',
          overflow: 'hidden',
        }}
      >
        {laneMults.map((m, idx) => {
          const lane = idx + 1;
          const active = lane <= steps;
          const isHere = chickenLane === lane || (chickenLane === 0 && lane === 1);
          return (
            <button
              key={lane}
              onClick={() => !running && setSteps(lane)}
              style={{
                minWidth: 0,
                width: '100%',
                overflow: 'hidden',
                padding: '8px 2px',
                borderRadius: 10,
                borderTop: `2px solid ${isHere ? '#34d399' : active ? '#fde047' : 'rgba(255,255,255,0.2)'}`,
                borderBottom: `2px solid ${isHere ? '#34d399' : active ? '#fde047' : 'rgba(255,255,255,0.2)'}`,
                borderLeft: '1.5px dashed rgba(255,255,255,0.25)',
                borderRight: '1.5px dashed rgba(255,255,255,0.25)',
                background: isHere ? 'rgba(52,211,153,0.28)' : active ? 'rgba(250,204,21,0.16)' : '#1e293b',
                color: '#fff',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'space-between',
                height: 86,
              }}
            >
              <span style={{ fontSize: 9, fontWeight: 900, color: '#fde047' }}>{m}x</span>
              <img
                src={isHere ? '/assets/games/sprites/chicken_hero.png' : '/assets/games/sprites/traffic_sportscar.png'}
                alt={isHere ? 'Chicken Hero' : 'Traffic Car'}
                style={{ width: '100%', maxWidth: 32, height: 32, objectFit: 'contain' }}
              />
              <span style={{ fontSize: 8, color: '#94a3b8', fontWeight: 800 }}>L{lane}</span>
            </button>
          );
        })}
      </div>
      <div style={statusLine}>{msg}</div>
      <button disabled={running || busy} onClick={runCross} className="gold-btn" style={{ width: '100%' }}>
        {running ? `🐔 Hopping Lane ${chickenLane}...` : `Dash ${steps} Lanes (${laneMults[steps - 1]}x) • ${wager}`}
      </button>
    </div>
  );
}

const TEEN_PATTI_CHAIRS = [
  {
    id: 'A' as const,
    name: 'Pot A',
    subtitle: 'Emerald',
    accent: '#34d399',
    border: '#10b981',
    bg: 'linear-gradient(180deg, rgba(6,95,70,0.68) 0%, rgba(4,47,46,0.92) 100%)',
    sprite: '/assets/games/sprites/tp_throne_emerald.png',
  },
  {
    id: 'B' as const,
    name: 'Pot B',
    subtitle: 'Sapphire',
    accent: '#38bdf8',
    border: '#0ea5e9',
    bg: 'linear-gradient(180deg, rgba(12,74,110,0.72) 0%, rgba(15,23,42,0.92) 100%)',
    sprite: '/assets/games/sprites/tp_throne_sapphire.png',
  },
  {
    id: 'C' as const,
    name: 'Pot C',
    subtitle: 'Ruby',
    accent: '#fb7185',
    border: '#f43f5e',
    bg: 'linear-gradient(180deg, rgba(136,19,55,0.68) 0%, rgba(28,10,20,0.92) 100%)',
    sprite: '/assets/games/sprites/tp_throne_ruby.png',
  },
];

/* 7. 3-Chair Royal Teen Patti Pot Arena with Velvet Thrones & Live 3-Hand Showdown */
function TeenPattiBoard({
  busy,
  onPlay,
  wager,
}: {
  busy: boolean;
  onPlay: (pot: 'A' | 'B' | 'C') => Promise<any>;
  wager: number;
}) {
  const [selectedPot, setSelectedPot] = useState<'A' | 'B' | 'C'>('B');
  const [hand, setHand] = useState<any>(null);
  const [dealing, setDealing] = useState(false);
  const [showWinOverlay, setShowWinOverlay] = useState(false);

  const fmt = (n: number) => (n === 14 ? 'A' : n === 13 ? 'K' : n === 12 ? 'Q' : n === 11 ? 'J' : String(n));

  const show = async () => {
    if (dealing || busy) return;
    setDealing(true);
    setShowWinOverlay(false);
    playGameFx('dice');
    const res = await onPlay(selectedPot);
    setTimeout(() => {
      setDealing(false);
      if (!res) return;
      setHand({ ...res.detail, payout: res.payoutAmount });
      setShowWinOverlay(true);
      setTimeout(() => setShowWinOverlay(false), 2100);
      if (res.payoutAmount > 0) playGameFx('win');
      else playGameFx('lose');
    }, 520);
  };

  const winningChair = TEEN_PATTI_CHAIRS.find((c) => c.id === hand?.winnerPot) || TEEN_PATTI_CHAIRS[1];
  const winnerHandLabel = hand?.pots?.[hand?.winnerPot]?.hand || hand?.dealerHand || 'High Card';

  return (
    <div
      style={{
        ...cardBox,
        position: 'relative',
        overflow: 'hidden',
        background: 'radial-gradient(circle at top center, #065f46 0%, #052e23 58%, #090d16 100%)',
        border: '2px solid #eab308',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: 10,
          padding: '6px 10px',
          borderRadius: 12,
          background: 'rgba(15, 23, 42, 0.56)',
          border: '1px solid rgba(250, 204, 21, 0.3)',
        }}
      >
        <div style={{ fontSize: 11, fontWeight: 900, color: '#fde047', letterSpacing: 0.4 }}>
          ROYAL 3-CHAIR POT ARENA
        </div>
        <div style={{ fontSize: 10, fontWeight: 800, color: '#a7f3d0' }}>
          Pick Best Hand • 2.85x
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginBottom: 12 }}>
        {TEEN_PATTI_CHAIRS.map((chair) => {
          const isChosen = selectedPot === chair.id;
          const isWinner = !dealing && hand?.winnerPot === chair.id;
          const potData = hand?.pots?.[chair.id];
          const cards: Array<{ v: number; s: string }> | null = Array.isArray(potData?.cards) ? potData.cards : null;

          return (
            <button
              key={chair.id}
              type="button"
              disabled={dealing || busy}
              onClick={() => setSelectedPot(chair.id)}
              style={{
                background: chair.bg,
                borderRadius: 16,
                padding: '8px 6px 9px',
                border: isWinner
                  ? '2px solid #fde047'
                  : isChosen
                    ? `2px solid ${chair.accent}`
                    : '1px solid rgba(255,255,255,0.16)',
                boxShadow: isWinner
                  ? '0 0 16px rgba(250, 204, 21, 0.48)'
                  : isChosen
                    ? `0 6px 16px rgba(0, 0, 0, 0.42), inset 0 0 10px ${chair.accent}33`
                    : '0 4px 10px rgba(0, 0, 0, 0.32)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 5,
                cursor: dealing || busy ? 'default' : 'pointer',
                color: '#fff',
                position: 'relative',
                minWidth: 0,
              }}
            >
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 900,
                  padding: '2px 7px',
                  borderRadius: 99,
                  background: isWinner
                    ? 'linear-gradient(135deg, #fde047, #f59e0b)'
                    : isChosen
                      ? chair.border
                      : 'rgba(15, 23, 42, 0.72)',
                  color: isWinner ? '#1f102e' : '#ffffff',
                  letterSpacing: 0.3,
                }}
              >
                {isWinner ? 'CROWN WINNER' : isChosen ? 'YOUR SEAT' : '2.85x'}
              </span>

              <img
                src={chair.sprite}
                alt={`${chair.name} ${chair.subtitle}`}
                style={{
                  width: 60,
                  height: 60,
                  objectFit: 'contain',
                  transform: isWinner ? 'scale(1.06)' : undefined,
                }}
              />

              <div style={{ textAlign: 'center', lineHeight: 1.15 }}>
                <div style={{ fontSize: 12, fontWeight: 900, color: isWinner ? '#fde047' : '#ffffff' }}>
                  {chair.name}
                </div>
                <div style={{ fontSize: 9, fontWeight: 700, color: chair.accent }}>{chair.subtitle}</div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', gap: 3, width: '100%', marginTop: 2 }}>
                {cards && !dealing
                  ? cards.map((card, idx) => {
                      const isRed = card.s === '♥' || card.s === '♦';
                      return (
                        <div
                          key={idx}
                          className="card-flip-in"
                          style={{
                            flex: '1 1 0',
                            minWidth: 0,
                            maxWidth: 26,
                            height: 35,
                            borderRadius: 6,
                            background: '#fffdf7',
                            color: isRed ? '#b91c1c' : '#0f172a',
                            border: isWinner ? '1.5px solid #f59e0b' : '1px solid rgba(148,163,184,0.65)',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 10,
                            fontWeight: 900,
                            lineHeight: 1.05,
                            boxShadow: '0 2px 5px rgba(0,0,0,0.35)',
                          }}
                        >
                          <span>{fmt(card.v)}</span>
                          <span style={{ fontSize: 9 }}>{card.s || '♠'}</span>
                        </div>
                      );
                    })
                  : [0, 1, 2].map((idx) => (
                      <img
                        key={idx}
                        src="/assets/games/sprites/card_back_royal.png"
                        alt="Card Back"
                        className={dealing ? 'reel-spinning' : undefined}
                        style={{
                          flex: '1 1 0',
                          minWidth: 0,
                          maxWidth: 26,
                          height: 35,
                          borderRadius: 6,
                          border: isChosen ? '1.5px solid #fde047' : '1px solid rgba(253,224,71,0.55)',
                          objectFit: 'cover',
                        }}
                      />
                    ))}
              </div>

              <div
                style={{
                  fontSize: 9,
                  fontWeight: 800,
                  color: isWinner ? '#fde047' : '#e2e8f0',
                  background: 'rgba(2, 6, 23, 0.55)',
                  borderRadius: 8,
                  padding: '3px 5px',
                  width: '100%',
                  textAlign: 'center',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {!dealing && potData ? potData.hand : isChosen ? 'Seated • 2.85x' : 'Tap Chair'}
              </div>
            </button>
          );
        })}
      </div>

      {showWinOverlay && hand ? (
        <div
          className="winner-roar-pop"
          style={{
            position: 'absolute',
            inset: 0,
            background:
              hand.payout > 0
                ? 'radial-gradient(circle, rgba(245,158,11,0.93), rgba(127,29,29,0.95))'
                : 'radial-gradient(circle, rgba(15,23,42,0.92), rgba(15,23,42,0.96))',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 6,
            pointerEvents: 'none',
            padding: 14,
            textAlign: 'center',
          }}
        >
          <img
            src={hand.payout > 0 ? '/assets/games/sprites/sym_royal_crown.png' : winningChair.sprite}
            alt="Pot Result"
            style={{ width: 84, height: 84, objectFit: 'contain' }}
          />
          <div style={{ fontSize: 19, fontWeight: 900, color: '#fde047', marginTop: 6 }}>
            {hand.payout > 0
              ? `POT ${hand.chosenPot} CROWNED!`
              : `POT ${hand.winnerPot || 'B'} WON (${winnerHandLabel})`}
          </div>
          <div style={{ fontSize: 13, fontWeight: 800, color: '#fff', marginTop: 4 }}>
            {hand.payout > 0 ? `+${hand.payout.toLocaleString()} Coins • ${winnerHandLabel}` : `Your Pot ${hand.chosenPot}: ${hand.playerHand}`}
          </div>
        </div>
      ) : null}

      <div style={statusLine}>
        {hand
          ? hand.payout > 0
            ? `Pot ${hand.chosenPot} won +${hand.payout.toLocaleString()} Coins (${winnerHandLabel})!`
            : `Pot ${hand.winnerPot || ''} took the pot with ${winnerHandLabel}. Try next deal!`
          : `Seated on Pot ${selectedPot} (${TEEN_PATTI_CHAIRS.find((c) => c.id === selectedPot)?.subtitle}) • Tap Deal!`}
      </div>
      <button disabled={dealing || busy} onClick={show} className="gold-btn" style={{ width: '100%' }}>
        {dealing ? '🃏 Dealing All 3 Thrones...' : `Bet Pot ${selectedPot} & Deal (${wager})`}
      </button>
    </div>
  );
}

/* 8. Interactive Ludo Royal Circuit with Gemini Crowned Pawn & Alternating Lion Bot Turns */
function LudoBoard({ busy, onReward }: { busy: boolean; onReward: (didWin: boolean) => Promise<any> }) {
  const [youPos, setYouPos] = useState(0);
  const [botPos, setBotPos] = useState(0);
  const [turn, setTurn] = useState<'you' | 'bot'>('you');
  const [lastDice, setLastDice] = useState<number>(6);
  const [rolling, setRolling] = useState(false);
  const [msg, setMsg] = useState('Your Turn! Roll Dice to reach Crown Home Step 24 first!');
  const GOAL = 24;
  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  }, []);

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
  };

  const runBotTurn = (curYouPos: number, curBotPos: number, sixStreak = 0) => {
    setTurn('bot');
    setMsg(sixStreak > 0 ? '🤖 Lion Bot got a 6! Bonus roll...' : '⏳ Lion Bot is getting ready to roll...');
    schedule(() => {
      setRolling(true);
      playGameFx('dice');
      setMsg('🤖 Lion Bot rolling dice...');
      schedule(async () => {
        setRolling(false);
        const botRoll = Math.floor(Math.random() * 6) + 1;
        setLastDice(botRoll);
        const nextBot = Math.min(GOAL, curBotPos + botRoll);
        setBotPos(nextBot);
        playGameFx('spin');

        if (nextBot >= GOAL) {
          await onReward(false);
          if (!mountedRef.current) return;
          playGameFx('lose');
          setMsg('🤖 Lion Bot reached Home first! Tap Roll Dice to play again!');
          setYouPos(0);
          setBotPos(0);
          setTurn('you');
          return;
        }

        if (botRoll === 6 && sixStreak < 2) {
          setMsg(`🤖 Lion Bot rolled 6 (Step ${nextBot}/${GOAL}) — Bot bonus roll!`);
          runBotTurn(curYouPos, nextBot, sixStreak + 1);
          return;
        }

        schedule(() => {
          setTurn('you');
          setMsg(`🤖 Lion Bot rolled ${botRoll} (Step ${nextBot}/${GOAL}) • Your Turn!`);
        }, 550);
      }, 420);
    }, 650);
  };

  const rollDice = async () => {
    if (rolling || busy || turn !== 'you') return;
    setRolling(true);
    playGameFx('dice');
    setMsg('🎲 Rolling your dice...');

    schedule(async () => {
      setRolling(false);
      const youRoll = Math.floor(Math.random() * 6) + 1;
      setLastDice(youRoll);
      const nextYou = Math.min(GOAL, youPos + youRoll);
      setYouPos(nextYou);
      playGameFx('spin');

      if (nextYou >= GOAL) {
        await onReward(true);
        if (!mountedRef.current) return;
        playGameFx('win');
        setMsg('👑 YOU REACHED LUDO HOME FIRST! Reward Credited!');
        setYouPos(0);
        setBotPos(0);
        setTurn('you');
        return;
      }

      if (youRoll === 6) {
        setMsg(`🎲 You rolled 6! (Step ${nextYou}/${GOAL}) — Bonus Roll, Your Turn!`);
        setTurn('you');
        return;
      }

      setMsg(`You rolled ${youRoll} (Step ${nextYou}/${GOAL}) — Passing turn to Lion Bot...`);
      runBotTurn(nextYou, botPos, 0);
    }, 380);
  };

  return (
    <div style={{ ...cardBox, border: '2px solid #eab308' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
        <div
          style={{
            flex: 1,
            padding: '5px 10px',
            borderRadius: 12,
            background: turn === 'you' ? 'rgba(16,185,129,0.28)' : 'rgba(255,255,255,0.06)',
            border: turn === 'you' ? '1.5px solid #fde047' : '1px solid rgba(255,255,255,0.14)',
            fontSize: 11,
            fontWeight: 800,
            color: '#fff',
            textAlign: 'center',
          }}
        >
          {turn === 'you' ? '🔥 YOU' : 'YOU'} • Step {youPos}/{GOAL}
        </div>
        <div
          style={{
            flex: 1,
            padding: '5px 10px',
            borderRadius: 12,
            background: turn === 'bot' ? 'rgba(56,189,248,0.24)' : 'rgba(255,255,255,0.06)',
            border: turn === 'bot' ? '1.5px solid #38bdf8' : '1px solid rgba(255,255,255,0.14)',
            fontSize: 11,
            fontWeight: 800,
            color: '#fff',
            textAlign: 'center',
          }}
        >
          {turn === 'bot' ? '⏳ LION BOT' : 'LION BOT'} • Step {botPos}/{GOAL}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 5, marginBottom: 12 }}>
        {Array.from({ length: 24 }, (_, idx) => {
          const step = idx + 1;
          const isYou = youPos === step;
          const isBot = botPos === step;
          const isSafe = step === 6 || step === 12 || step === 18 || step === 24;
          return (
            <div
              key={step}
              style={{
                height: 40,
                minWidth: 0,
                borderRadius: 10,
                background:
                  step === 24
                    ? 'linear-gradient(135deg, #f59e0b, #b45309)'
                    : isYou
                    ? '#065f46'
                    : isBot
                    ? '#7f1d1d'
                    : isSafe
                    ? 'rgba(52,211,153,0.22)'
                    : 'rgba(255,255,255,0.08)',
                border: `1.5px solid ${step === 24 || isYou ? '#fde047' : 'rgba(255,255,255,0.2)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 11,
                fontWeight: 900,
              }}
            >
              {isYou ? (
                <img src="/assets/games/sprites/piece_ludo_crown.png" alt="You" style={{ width: 28, height: 28, objectFit: 'contain' }} />
              ) : isBot ? (
                <img src="/assets/games/sprites/beast_lion_crest.png" alt="Bot" style={{ width: 26, height: 26, objectFit: 'contain' }} />
              ) : step === 24 ? (
                <img src="/assets/games/sprites/sym_royal_crown.png" alt="Home" style={{ width: 28, height: 28, objectFit: 'contain' }} />
              ) : isSafe ? (
                '★'
              ) : (
                step
              )}
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 8 }}>
        <div className={rolling ? 'dice-tumbling' : ''}>
          <AuraIcon name="ludo_dice" size={44} />
        </div>
        <span style={{ fontSize: 26, fontWeight: 900, color: '#fde047' }}>{rolling ? '...' : lastDice}</span>
      </div>
      <div style={statusLine}>{msg}</div>
      <button disabled={rolling || busy || turn !== 'you'} onClick={rollDice} className="gold-btn" style={{ width: '100%', opacity: turn !== 'you' ? 0.55 : 1 }}>
        {turn !== 'you'
          ? '⏳ Waiting for Lion Bot...'
          : rolling
          ? 'Rolling Ivory Dice...'
          : '🎲 Your Turn — Roll Dice'}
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
  background: 'rgba(8,12,28,0.86)',
  borderRadius: 18,
  border: '1.5px solid rgba(245,194,66,0.45)',
  padding: 12,
};

const cellTile: React.CSSProperties = {
  background: 'rgba(255,255,255,0.08)',
  borderRadius: 10,
  border: '1px solid rgba(250,204,21,0.34)',
  height: 48,
  minWidth: 0,
  overflow: 'hidden',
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
  padding: '10px 6px',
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

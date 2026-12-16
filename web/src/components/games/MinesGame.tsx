import { useEffect, useState } from 'react';
import { apiRequest } from '../../api';
import { UserProfile } from '../../types';
import { playGameFx } from '../../utils/soundFx';
import { AuraIcon } from '../icons/AuraSvgIcons';
import { LiveStageCanvas } from '../LiveStageCanvas';

interface MinesGameProps {
  user: UserProfile;
  onRefreshUser: () => void;
  onRefreshSummary: () => void;
  onToast: (msg: string) => void;
  onBack: () => void;
}

interface MinesRoundState {
  id: string;
  currency: 'COIN' | 'FUN';
  betAmount: number;
  minesCount: number;
  revealed: number[];
  mines?: number[];
  status: 'active' | 'busted' | 'cashed_out';
  multiplier: number;
  currentPayout: number;
  nextMultiplier: number;
  nextPayout: number;
  payoutAmount: number;
}

const WAGER_OPTIONS = [30000, 100000, 300000, 1000000, 5000000];
const MINE_PRESETS = [1, 3, 5, 8, 12, 16];

function fmtCompact(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return n.toLocaleString();
}

export function MinesGame({
  user,
  onRefreshUser,
  onRefreshSummary,
  onToast,
  onBack,
}: MinesGameProps) {
  const [useFunWallet, setUseFunWallet] = useState(user.coinBalance < 30000);
  const [wager, setWager] = useState(30000);
  const [minesCount, setMinesCount] = useState(3);
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState<MinesRoundState | null>(null);
  const [bustedTile, setBustedTile] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState('Choose Mines count & stake, then reveal hidden Gems!');

  const availableBalance = useFunWallet ? Number(user.funCoins || 0) : user.coinBalance;
  const isPlaying = round?.status === 'active';

  useEffect(() => {
    let cancelled = false;
    apiRequest<{ round: MinesRoundState | null }>('/api/games/mines/active')
      .then((res) => {
        if (!cancelled && res.round) {
          setRound(res.round);
          setUseFunWallet(res.round.currency === 'FUN');
          setMinesCount(res.round.minesCount);
          setWager(res.round.betAmount);
          setStatusMsg(`Resumed active round (${res.round.revealed.length} Gems found • ${res.round.multiplier}x)!`);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleStart = async () => {
    if (busy || isPlaying) return;
    if (availableBalance < wager) {
      onToast(
        useFunWallet
          ? 'Not enough Fun Coins! Switch to Real Coins or contact an Official Merchant.'
          : 'Not enough Real Coins! Switch to Fun Coins or top up in Wallet.'
      );
      return;
    }

    setBusy(true);
    setBustedTile(null);
    playGameFx('dice');
    try {
      const res = await apiRequest<{ round: MinesRoundState }>('/api/games/mines/start', {
        method: 'POST',
        body: {
          betAmount: wager,
          minesCount,
          currency: useFunWallet ? 'FUN' : 'COIN',
        },
      });
      setRound(res.round);
      setStatusMsg(`Tap any covered tile to uncover Gems! Next Gem = ${res.round.nextMultiplier}x`);
      onRefreshUser();
    } catch (err: any) {
      if (err?.data?.round) {
        setRound(err.data.round);
      }
      onToast(err?.message || 'Failed to start Mines round');
    } finally {
      setBusy(false);
    }
  };

  const handleRevealTile = async (tileIndex: number) => {
    if (busy || !round || round.status !== 'active') return;
    if (round.revealed.includes(tileIndex)) return;

    setBusy(true);
    try {
      const res = await apiRequest<{
        busted: boolean;
        autoCashout: boolean;
        tileIndex: number;
        round: MinesRoundState;
      }>('/api/games/mines/reveal', {
        method: 'POST',
        body: { roundId: round.id, tileIndex },
      });

      setRound(res.round);
      if (res.busted) {
        setBustedTile(tileIndex);
        playGameFx('lose');
        setStatusMsg('💥 BOOM! You hit a hidden mine — start a fresh board!');
        onRefreshUser();
        onRefreshSummary();
      } else if (res.autoCashout) {
        playGameFx('win');
        setStatusMsg(
          `💎 FULL BOARD CLEARED! Won ${res.round.payoutAmount.toLocaleString()} (${res.round.multiplier}x)!`
        );
        onToast(`💎 Max Clear! +${fmtCompact(res.round.payoutAmount)}!`);
        onRefreshUser();
        onRefreshSummary();
      } else {
        playGameFx('spin');
        setStatusMsg(
          `💎 Safe Gem (${res.round.revealed.length}/${25 - res.round.minesCount}) • Cash out ${fmtCompact(res.round.currentPayout)} (${res.round.multiplier}x)`
        );
      }
    } catch (err: any) {
      onToast(err?.message || 'Could not reveal tile');
    } finally {
      setBusy(false);
    }
  };

  const handleRandomPick = () => {
    if (busy || !round || round.status !== 'active') return;
    const revealedSet = new Set(round.revealed);
    const candidates = Array.from({ length: 25 }, (_, i) => i).filter((i) => !revealedSet.has(i));
    if (candidates.length === 0) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    handleRevealTile(pick);
  };

  const handleCashout = async () => {
    if (busy || !round || round.status !== 'active' || round.revealed.length < 1) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ cashedOut: boolean; round: MinesRoundState }>('/api/games/mines/cashout', {
        method: 'POST',
        body: { roundId: round.id },
      });
      setRound(res.round);
      playGameFx('win');
      setStatusMsg(
        `🏆 Cashed out ${res.round.payoutAmount.toLocaleString()} (${res.round.multiplier}x)!`
      );
      onToast(`💎 +${fmtCompact(res.round.payoutAmount)} won at ${res.round.multiplier}x!`);
      onRefreshUser();
      onRefreshSummary();
    } catch (err: any) {
      onToast(err?.message || 'Cashout failed');
    } finally {
      setBusy(false);
    }
  };

  const revealedSet = new Set(round?.revealed || []);
  const minesSet = new Set(round?.mines || []);
  const isFinished = round && round.status !== 'active';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        width: '100%',
        height: '100%',
        background: 'linear-gradient(180deg, #07302e 0%, #051821 55%, #030912 100%)',
        color: '#fff',
        position: 'relative',
      }}
    >
      <LiveStageCanvas variant="gold" density={22} />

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
          <AuraIcon name="diamond" size={18} />
          <strong style={{ fontSize: 14, color: '#6ee7b7', letterSpacing: 0.4 }}>ROYAL MINES</strong>
        </div>
        <button
          type="button"
          disabled={Boolean(isPlaying)}
          onClick={() => setUseFunWallet((p) => !p)}
          style={{
            border: 'none',
            borderRadius: 14,
            padding: '5px 10px',
            background: useFunWallet ? '#38bdf8' : 'var(--gold-primary)',
            color: '#111',
            fontSize: 11,
            fontWeight: 900,
            cursor: isPlaying ? 'not-allowed' : 'pointer',
            opacity: isPlaying ? 0.65 : 1,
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
          background: 'rgba(0,0,0,0.45)',
          borderTop: '1px solid rgba(52,211,153,0.22)',
          borderBottom: '1px solid rgba(52,211,153,0.22)',
          fontSize: 11.5,
        }}
      >
        <span style={{ fontWeight: 800, color: useFunWallet ? '#38bdf8' : '#fde047', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <AuraIcon name={useFunWallet ? 'fun_coin' : 'coin'} size={15} />
          {useFunWallet ? `Fun: ${availableBalance.toLocaleString()}` : `Real: ${availableBalance.toLocaleString()}`}
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          {WAGER_OPTIONS.map((w) => (
            <button
              key={w}
              type="button"
              disabled={Boolean(isPlaying)}
              onClick={() => setWager(w)}
              style={{
                padding: '3px 7px',
                borderRadius: 9,
                border: `1px solid ${wager === w ? '#fde047' : 'rgba(255,255,255,0.2)'}`,
                background: wager === w ? 'var(--gold-primary)' : 'rgba(255,255,255,0.06)',
                color: wager === w ? '#111' : '#fff',
                fontSize: 10,
                fontWeight: 800,
                cursor: isPlaying ? 'not-allowed' : 'pointer',
                opacity: isPlaying && wager !== w ? 0.45 : 1,
              }}
            >
              {fmtCompact(w)}
            </button>
          ))}
        </div>
      </div>

      <div className="scroll-area" style={{ position: 'relative', zIndex: 2, padding: '10px 12px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Live Multiplier & Mine Selector HUD */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            background: 'rgba(6, 24, 24, 0.85)',
            border: '1px solid rgba(52, 211, 153, 0.35)',
            borderRadius: 14,
            padding: '8px 10px',
          }}
        >
          <div>
            <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700 }}>CURRENT MULTIPLIER</div>
            <div style={{ fontSize: 18, fontWeight: 900, color: round?.status === 'busted' ? '#f87171' : '#34d399' }}>
              {round ? `${round.multiplier}x` : '1.00x'}
            </div>
            <div style={{ fontSize: 10.5, color: '#fde047', fontWeight: 800 }}>
              {isPlaying && round.revealed.length > 0
                ? `Win: ${fmtCompact(round.currentPayout)}`
                : isFinished && round.status === 'cashed_out'
                ? `Cashed: +${fmtCompact(round.payoutAmount)}`
                : `Stake: ${fmtCompact(wager)}`}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700 }}>NEXT GEM PAYOUT</div>
            <div style={{ fontSize: 18, fontWeight: 900, color: '#fde047' }}>
              {isPlaying ? `${round.nextMultiplier}x` : `${Math.max(1.01, Number((0.97 / ((25 - minesCount) / 25)).toFixed(2)))}x`}
            </div>
            <div style={{ fontSize: 10.5, color: '#a7f3d0', fontWeight: 700 }}>
              {isPlaying
                ? `Safe Left: ${25 - round.minesCount - round.revealed.length}`
                : `Mines: ${minesCount} • Gems: ${25 - minesCount}`}
            </div>
          </div>
        </div>

        {/* Mine Count Selector */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11, fontWeight: 800, color: '#cbd5e1' }}>💣 Mines ({minesCount}):</span>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            {MINE_PRESETS.map((m) => (
              <button
                key={m}
                type="button"
                disabled={Boolean(isPlaying)}
                onClick={() => setMinesCount(m)}
                style={{
                  padding: '4px 8px',
                  borderRadius: 8,
                  border: `1px solid ${minesCount === m ? '#34d399' : 'rgba(255,255,255,0.2)'}`,
                  background: minesCount === m ? 'rgba(16,185,129,0.28)' : 'rgba(255,255,255,0.06)',
                  color: minesCount === m ? '#6ee7b7' : '#e2e8f0',
                  fontSize: 10.5,
                  fontWeight: 800,
                  cursor: isPlaying ? 'not-allowed' : 'pointer',
                }}
              >
                {m}
              </button>
            ))}
            <button
              type="button"
              disabled={Boolean(isPlaying) || minesCount <= 1}
              onClick={() => setMinesCount((c) => Math.max(1, c - 1))}
              style={stepBtnStyle}
            >
              -
            </button>
            <button
              type="button"
              disabled={Boolean(isPlaying) || minesCount >= 24}
              onClick={() => setMinesCount((c) => Math.min(24, c + 1))}
              style={stepBtnStyle}
            >
              +
            </button>
          </div>
        </div>

        {/* 5x5 Interactive Royal Mines Vault Board */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
            gap: 7,
            padding: 10,
            borderRadius: 18,
            background: 'linear-gradient(160deg, rgba(4, 34, 30, 0.92), rgba(2, 12, 20, 0.96))',
            border: '1.5px solid rgba(250, 204, 21, 0.42)',
            boxShadow: '0 10px 28px rgba(0, 0, 0, 0.55)',
          }}
        >
          {Array.from({ length: 25 }, (_, idx) => {
            const isRevealed = revealedSet.has(idx);
            const isMine = minesSet.has(idx);
            const hitHere = bustedTile === idx;
            const revealSafe = isRevealed && !isMine;
            const showEndMine = Boolean(isFinished && isMine);
            const showEndSafe = Boolean(isFinished && !isMine && !isRevealed);

            let bg = 'linear-gradient(145deg, #134e4a, #0b292c)';
            let border = '1px solid rgba(94, 234, 212, 0.28)';
            let shadow = 'inset 0 1px 0 rgba(255,255,255,0.14), 0 3px 6px rgba(0,0,0,0.45)';

            if (revealSafe) {
              bg = 'linear-gradient(145deg, #065f46, #047857)';
              border = '1.5px solid #34d399';
              shadow = '0 0 14px rgba(52,211,153,0.45)';
            } else if (hitHere) {
              bg = 'linear-gradient(145deg, #991b1b, #dc2626)';
              border = '1.5px solid #fca5a5';
              shadow = '0 0 18px rgba(239,68,68,0.75)';
            } else if (showEndMine) {
              bg = 'rgba(127, 29, 29, 0.55)';
              border = '1px solid rgba(248,113,113,0.5)';
            } else if (showEndSafe) {
              bg = 'rgba(6, 78, 59, 0.42)';
              border = '1px solid rgba(52,211,153,0.28)';
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={!isPlaying || isRevealed || busy}
                onClick={() => handleRevealTile(idx)}
                style={{
                  aspectRatio: '1 / 1',
                  borderRadius: 12,
                  border,
                  background: bg,
                  boxShadow: shadow,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: isPlaying && !isRevealed ? 'pointer' : 'default',
                  transition: 'transform 0.14s ease, box-shadow 0.2s ease',
                  transform: revealSafe || hitHere ? 'scale(1.03)' : 'scale(1)',
                  padding: 0,
                  fontSize: 22,
                }}
              >
                {revealSafe ? (
                  <img
                    src="/assets/games/sprites/sym_blue_diamond.png"
                    alt="Gem"
                    style={{ width: '68%', height: '68%', objectFit: 'contain', filter: 'drop-shadow(0 0 6px rgba(52,211,153,0.8))' }}
                  />
                ) : hitHere || showEndMine ? (
                  <span style={{ fontSize: hitHere ? 25 : 19, opacity: hitHere ? 1 : 0.8 }}>💣</span>
                ) : showEndSafe ? (
                  <span style={{ fontSize: 16, opacity: 0.48 }}>💎</span>
                ) : (
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'rgba(167,243,208,0.22)' }} />
                )}
              </button>
            );
          })}
        </div>

        <div style={{ textAlign: 'center', fontSize: 11.5, fontWeight: 700, color: '#fef08a', minHeight: 18 }}>
          {statusMsg}
        </div>

        {/* Action Controls */}
        {!isPlaying ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleStart}
            className="gold-btn"
            style={{ width: '100%', padding: '12px 16px', fontSize: 14, fontWeight: 900 }}
          >
            {busy ? 'Shuffling Royal Vault...' : `💎 START MINES ROUND (${fmtCompact(wager)} ${useFunWallet ? 'Fun' : 'Coins'})`}
          </button>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: round.revealed.length >= 1 ? '1fr 2fr' : '1fr', gap: 8 }}>
            <button
              type="button"
              disabled={busy}
              onClick={handleRandomPick}
              style={{
                padding: '11px 10px',
                borderRadius: 14,
                border: '1px solid rgba(56,189,248,0.55)',
                background: 'rgba(14, 116, 144, 0.45)',
                color: '#e0f2fe',
                fontSize: 12,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ✨ Auto Pick
            </button>
            {round.revealed.length >= 1 ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleCashout}
                className="emerald-btn"
                style={{ padding: '11px 14px', fontSize: 13.5, fontWeight: 900 }}
              >
                {busy
                  ? 'Cashing Out...'
                  : `💰 CASH OUT ${fmtCompact(round.currentPayout)} (${round.multiplier}x)`}
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

const stepBtnStyle: React.CSSProperties = {
  width: 24,
  height: 24,
  borderRadius: 7,
  border: '1px solid rgba(255,255,255,0.22)',
  background: 'rgba(255,255,255,0.08)',
  color: '#fff',
  fontWeight: 900,
  fontSize: 12,
  cursor: 'pointer',
};

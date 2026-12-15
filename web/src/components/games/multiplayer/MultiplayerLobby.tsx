import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../../api';
import { UserProfile } from '../../../types';
import { AvatarDisplay } from '../../AvatarDisplay';
import { CarromGame } from './CarromGame';
import { LudoMultiplayerGame } from './LudoMultiplayerGame';
import { RoyalCardsGame } from './RoyalCardsGame';
import { RoyalRouletteGame } from './RoyalRouletteGame';
import { TicTacToeMultiplayerGame } from './TicTacToeMultiplayerGame';
import { GameCoverArt } from './MultiplayerGameArt';
import { playGameFx } from '../../../utils/soundFx';

export type MultiplayerGameType = 'ludo' | 'carrom' | 'cards' | 'ttt' | 'roulette';

interface MultiplayerTable {
  id: string;
  roomId: string;
  gameType: MultiplayerGameType;
  mode: 'free' | 'coins';
  stakeCoins: number;
  potCoins: number;
  maxPlayers: number;
  hostId: string;
  invitedUserId: string;
  status: 'waiting' | 'playing' | 'finished' | 'cancelled';
  players: Array<{ id: string; name: string; avatarUrl?: string; userLevel?: number; isBot?: boolean }>;
  state: any;
  winnerId: string;
}

interface FriendCandidate {
  id: string;
  uid: string;
  custom_uid?: string;
  name: string;
  avatar_url: string;
  user_level: number;
  i_follow: number;
  follows_me: number;
}

const GAME_META: Record<MultiplayerGameType, { title: string; icon: string; subtitle: string; gradient: string }> = {
  ludo: { title: 'Royal Ludo', icon: '🎲', subtitle: '2–4P Classic Board', gradient: 'linear-gradient(135deg,#065f46,#022c22)' },
  carrom: { title: 'Carrom Physics', icon: '🎯', subtitle: '2–4P Striker Arena', gradient: 'linear-gradient(135deg,#78350f,#451a03)' },
  cards: { title: 'Royal UNO Cards', icon: '🃏', subtitle: '2–4P Color Clash', gradient: 'linear-gradient(135deg,#991b1b,#450a0a)' },
  ttt: { title: 'Tic-Tac-Toe', icon: '⭕', subtitle: '1v1 Speed Duel', gradient: 'linear-gradient(135deg,#1d4ed8,#0f172a)' },
  roulette: { title: 'Royal Roulette', icon: '🎡', subtitle: '2–4P Jili Fortune Wheel', gradient: 'linear-gradient(135deg,#064e3b,#78350f)' },
};

interface MultiplayerLobbyProps {
  user: UserProfile;
  roomId?: string;
  initialGameType?: MultiplayerGameType;
  initialTableId?: string;
  compact?: boolean;
  onRefreshUser: () => void;
  onToast: (msg: string) => void;
  onBack?: () => void;
}

export function MultiplayerLobby({
  user,
  roomId = '',
  initialGameType = 'ludo',
  initialTableId = '',
  compact = false,
  onRefreshUser,
  onToast,
  onBack,
}: MultiplayerLobbyProps) {
  const [tables, setTables] = useState<MultiplayerTable[]>([]);
  const [friends, setFriends] = useState<FriendCandidate[]>([]);
  const [activeTable, setActiveTable] = useState<MultiplayerTable | null>(null);
  const [gameType, setGameType] = useState<MultiplayerGameType>(initialGameType);
  const [mode, setMode] = useState<'free' | 'coins'>('free');
  const [stakeCoins, setStakeCoins] = useState<number>(30000);
  const [maxPlayers, setMaxPlayers] = useState<number>(2);
  const [opponentMode, setOpponentMode] = useState<'open' | 'bot' | 'friend'>('open');
  const [invitedFriendId, setInvitedFriendId] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const activeTableIdRef = useRef<string>('');
  const activeTableRef = useRef<MultiplayerTable | null>(null);
  const invitedFriendRef = useRef<string>('');
  const actionInFlightRef = useRef(false);
  activeTableIdRef.current = activeTable?.id || '';
  activeTableRef.current = activeTable;
  invitedFriendRef.current = invitedFriendId;

  // Monotonic merge: never let stale HTTP poll overwrite a newer seq/status
  const applyTableIfNewer = useCallback((incoming: MultiplayerTable | null | undefined) => {
    if (!incoming) return;
    setActiveTable((prev) => {
      if (!prev || prev.id !== incoming.id) return incoming;
      const prevSeq = Number(prev.state?.seq || 0);
      const nextSeq = Number(incoming.state?.seq || 0);
      if (incoming.status !== prev.status) {
        if (prev.status === 'waiting' && incoming.status !== 'waiting') return incoming;
        if (incoming.status === 'finished' || incoming.status === 'cancelled') return incoming;
      }
      if (nextSeq > prevSeq) return incoming;
      if (nextSeq === prevSeq && incoming.players.length >= prev.players.length) return incoming;
      return prev;
    });
  }, []);

  useEffect(() => {
    (window as any).__AURAPARTY_MP_BACK__ = () => {
      if (activeTableIdRef.current) {
        setActiveTable(null);
        return true;
      }
      if (onBack) {
        onBack();
        return true;
      }
      return false;
    };
    return () => {
      delete (window as any).__AURAPARTY_MP_BACK__;
    };
  }, [onBack]);

  useEffect(() => {
    if (!initialTableId) return;
    apiRequest<{ table: MultiplayerTable }>(`/api/multiplayer/tables/${encodeURIComponent(initialTableId)}`)
      .then((res) => {
        if (res?.table) applyTableIfNewer(res.table);
      })
      .catch(() => {});
  }, [initialTableId, applyTableIfNewer]);

  const loadLobby = useCallback(async () => {
    const openId = activeTableIdRef.current;
    // When actively playing inside a match, fetch only our single table cleanly (avoid bulky lobby scans & races)
    if (openId && activeTableRef.current?.status === 'playing') {
      try {
        const single = await apiRequest<{ table: MultiplayerTable }>(`/api/multiplayer/tables/${openId}`);
        if (!actionInFlightRef.current) {
          applyTableIfNewer(single.table);
        }
      } catch {
        // ignore transient fetch failure
      }
      return;
    }

    const query = roomId ? `?roomId=${encodeURIComponent(roomId)}` : '';
    const res = await apiRequest<{ tables: MultiplayerTable[]; friends: FriendCandidate[] }>(`/api/multiplayer/tables${query}`);
    setTables(res.tables || []);
    setFriends(res.friends || []);
    if (!invitedFriendRef.current && res.friends?.[0]?.id) {
      setInvitedFriendId(res.friends[0].id);
    }
    if (openId && !actionInFlightRef.current) {
      const updated = (res.tables || []).find((t) => t.id === openId);
      if (updated) {
        applyTableIfNewer(updated);
      } else {
        try {
          const single = await apiRequest<{ table: MultiplayerTable }>(`/api/multiplayer/tables/${openId}`);
          applyTableIfNewer(single.table);
        } catch {
          // ignore transient fetch failure
        }
      }
    }
  }, [roomId, applyTableIfNewer]);

  useEffect(() => {
    loadLobby().catch(() => {});
  }, [loadLobby]);

  // Instant WebSocket event updates + adaptive fallback safety sync
  useEffect(() => {
    const intervalMs = activeTable?.status === 'playing' ? 1100 : 2500;
    const iv = window.setInterval(() => {
      loadLobby().catch(() => {});
    }, intervalMs);

    const onWsMp = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.table && activeTableIdRef.current && detail.table.id === activeTableIdRef.current) {
        applyTableIfNewer(detail.table);
        return;
      }
      if (!activeTableIdRef.current || detail?.type === 'multiplayer_refresh') {
        loadLobby().catch(() => {});
      }
    };
    window.addEventListener('auraparty_mp_event', onWsMp);
    return () => {
      window.clearInterval(iv);
      window.removeEventListener('auraparty_mp_event', onWsMp);
    };
  }, [loadLobby, applyTableIfNewer, activeTable?.status]);

  const handleCreate = async () => {
    if (busy) return;
    if (mode === 'coins' && opponentMode === 'bot') {
      onToast('Practice Bots are only allowed in Free mode. Choose Open Table or Challenge Friend for Coins!');
      return;
    }
    if (mode === 'coins' && user.coinBalance < stakeCoins) {
      onToast(`Need ${stakeCoins} Real Coins to host a staked table!`);
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ table: MultiplayerTable; matchedExisting?: boolean }>('/api/multiplayer/tables', {
        method: 'POST',
        body: {
          gameType,
          mode,
          stakeCoins: mode === 'coins' ? stakeCoins : 0,
          maxPlayers: gameType === 'ttt' ? 2 : maxPlayers,
          roomId,
          invitedUserId: opponentMode === 'friend' ? invitedFriendId : '',
          withBot: opponentMode === 'bot' && mode === 'free',
          autoMatch: opponentMode === 'open',
        },
      });
      setActiveTable(res.table);
      onRefreshUser();
      await loadLobby();
      onToast(
        res.table.status === 'playing'
          ? res.matchedExisting
            ? '⚡ Matched with waiting player — Game Started!'
            : 'Match started!'
          : roomId
          ? '📣 Room Invite sent! Waiting for challenger...'
          : 'Table open! Ask friend to tap Play or Join...'
      );
    } catch (err: any) {
      onToast(err.message || 'Could not create match');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (tableId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ table: MultiplayerTable }>(`/api/multiplayer/tables/${tableId}/join`, { method: 'POST' });
      setActiveTable(res.table);
      onRefreshUser();
      await loadLobby();
    } catch (err: any) {
      onToast(err.message || 'Could not join table');
    } finally {
      setBusy(false);
    }
  };

  const handleAction = useCallback(
    async (action: string, payload: Record<string, unknown> = {}) => {
      const cur = activeTableRef.current;
      if (!cur || actionInFlightRef.current) return;
      actionInFlightRef.current = true;
      setBusy(true);
      try {
        const res = await apiRequest<{ table: MultiplayerTable }>(`/api/multiplayer/tables/${cur.id}/action`, {
          method: 'POST',
          body: { action, payload: { ...payload, expectedSeq: cur.state?.seq } },
        });
        applyTableIfNewer(res.table);
        if (res.table.status === 'finished') {
          if (res.table.winnerId === user.id) playGameFx('win');
          onRefreshUser();
        }
      } catch (err: any) {
        onToast(err.message || 'Invalid move');
        // Refresh table state on 409 sync conflict
        loadLobby().catch(() => {});
      } finally {
        actionInFlightRef.current = false;
        setBusy(false);
      }
    },
    [applyTableIfNewer, loadLobby, onRefreshUser, onToast, user.id]
  );

  const handleCarromShootComplete = useCallback(
    (payload: Record<string, unknown>) => handleAction('carrom_shot', payload),
    [handleAction]
  );

  const handleStartEarly = async () => {
    if (!activeTable || busy) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ table: MultiplayerTable }>(`/api/multiplayer/tables/${activeTable.id}/start`, { method: 'POST' });
      setActiveTable(res.table);
      await loadLobby();
    } catch (err: any) {
      onToast(err.message || 'Cannot start yet');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!activeTable || busy) return;
    setBusy(true);
    try {
      await apiRequest(`/api/multiplayer/tables/${activeTable.id}/cancel`, { method: 'POST' });
      setActiveTable(null);
      onRefreshUser();
      await loadLobby();
      onToast('Table cancelled & stakes refunded.');
    } catch (err: any) {
      onToast(err.message || 'Could not cancel');
    } finally {
      setBusy(false);
    }
  };

  if (activeTable) {
    const meta = GAME_META[activeTable.gameType];
    const isSeated = activeTable.players.some((p) => p.id === user.id);
    const isWinner = activeTable.winnerId === user.id;
    const winnerPlayer = activeTable.players.find((p) => p.id === activeTable.winnerId);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Active Table Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <button
            onClick={() => setActiveTable(null)}
            style={{
              background: 'rgba(255,255,255,0.14)',
              border: 'none',
              borderRadius: 14,
              padding: '5px 12px',
              color: '#fff',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            ‹ Tables
          </button>
          <strong style={{ color: '#fde047', fontSize: 14 }}>
            {meta.icon} {meta.title}
          </strong>
          <span
            style={{
              fontSize: 11,
              fontWeight: 900,
              padding: '3px 9px',
              borderRadius: 999,
              background: activeTable.mode === 'coins' ? 'rgba(250,204,21,0.2)' : 'rgba(16,185,129,0.2)',
              color: activeTable.mode === 'coins' ? '#fde047' : '#6ee7b7',
              border: '1px solid rgba(255,255,255,0.2)',
            }}
          >
            {activeTable.mode === 'coins' ? `🪙 Pot ${activeTable.potCoins}` : 'Free Fun'}
          </span>
        </div>

        {/* Waiting Room State */}
        {activeTable.status === 'waiting' ? (
          <div className="card-white" style={{ textAlign: 'center', padding: 16 }}>
            <div style={{ fontSize: 15, fontWeight: 900, color: '#fde047', marginBottom: 6 }}>
              Waiting for Players ({activeTable.players.length}/{activeTable.maxPlayers})
            </div>
            <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 12 }}>
              {activeTable.mode === 'coins'
                ? `Entry Stake: ${activeTable.stakeCoins} Real Coins • Winner takes full pot!`
                : 'Free Friendly Table — invite friends or room members!'}
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
              {activeTable.players.map((p) => (
                <div key={p.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                  <AvatarDisplay avatarUrl={p.avatarUrl} size={44} userLevel={p.userLevel} />
                  <span style={{ fontSize: 11, fontWeight: 800 }}>{p.name}</span>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              {!isSeated ? (
                <button type="button" disabled={busy} onClick={() => handleJoin(activeTable.id)} className="gold-btn">
                  {activeTable.mode === 'coins' ? `Join (${activeTable.stakeCoins} Coins)` : 'Join Free Match'}
                </button>
              ) : null}
              {activeTable.hostId === user.id && activeTable.players.length >= 2 ? (
                <button type="button" disabled={busy} onClick={handleStartEarly} className="emerald-btn">
                  Start Now
                </button>
              ) : null}
              {activeTable.hostId === user.id && activeTable.mode === 'free' && activeTable.players.length === 1 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const gt = activeTable.gameType;
                    await apiRequest(`/api/multiplayer/tables/${activeTable.id}/cancel`, { method: 'POST' }).catch(() => {});
                    const botRes = await apiRequest<{ table: MultiplayerTable }>('/api/multiplayer/tables', {
                      method: 'POST',
                      body: { gameType: gt, mode: 'free', stakeCoins: 0, maxPlayers: 2, roomId, withBot: true },
                    });
                    setActiveTable(botRes.table);
                    await loadLobby();
                  }}
                  className="emerald-btn"
                  style={{ padding: '9px 14px', fontSize: 12 }}
                >
                  🤖 Play vs Bot Now
                </button>
              ) : null}
              {activeTable.hostId === user.id ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCancel}
                  style={{
                    padding: '9px 14px',
                    borderRadius: 12,
                    border: '1px solid #ef4444',
                    background: 'rgba(239,68,68,0.2)',
                    color: '#fecaca',
                    fontWeight: 800,
                    fontSize: 12,
                    cursor: 'pointer',
                  }}
                >
                  Cancel & Refund
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Finished Match Banner */}
        {activeTable.status === 'finished' ? (
          <div
            className="winner-roar-pop"
            style={{
              background: isWinner
                ? 'linear-gradient(135deg, rgba(245,158,11,0.28), rgba(6,78,59,0.92))'
                : 'linear-gradient(135deg, rgba(30,41,59,0.9), rgba(15,23,42,0.95))',
              border: '2px solid #fde047',
              borderRadius: 16,
              padding: 14,
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 24 }}>{winnerPlayer ? '🏆' : '🤝'}</div>
            <div style={{ fontSize: 16, fontWeight: 900, color: '#fde047' }}>
              {winnerPlayer ? `${winnerPlayer.name} WON!` : 'Match Draw!'}
            </div>
            {activeTable.potCoins > 0 && winnerPlayer ? (
              <div style={{ fontSize: 13, fontWeight: 800, color: '#6ee7b7', marginTop: 2 }}>
                Pot Settled: +{activeTable.potCoins.toLocaleString()} Real Coins
              </div>
            ) : null}
            <button onClick={() => setActiveTable(null)} className="gold-btn" style={{ marginTop: 10, padding: '7px 16px', fontSize: 12 }}>
              Back to Multiplayer Tables
            </button>
          </div>
        ) : null}

        {/* Active Board Render */}
        {activeTable.status === 'playing' || activeTable.status === 'finished' ? (
          <div>
            {activeTable.gameType === 'ludo' ? (
              <LudoMultiplayerGame
                tableId={activeTable.id}
                players={activeTable.players}
                currentUserId={user.id}
                state={activeTable.state}
                disabled={activeTable.status !== 'playing' || busy}
                onAction={handleAction}
              />
            ) : activeTable.gameType === 'carrom' ? (
              <CarromGame
                tableId={activeTable.id}
                players={activeTable.players}
                currentUserId={user.id}
                state={activeTable.state}
                disabled={activeTable.status !== 'playing' || busy}
                onShootComplete={handleCarromShootComplete}
              />
            ) : activeTable.gameType === 'cards' ? (
              <RoyalCardsGame
                players={activeTable.players}
                currentUserId={user.id}
                state={activeTable.state}
                disabled={activeTable.status !== 'playing' || busy}
                onAction={handleAction}
              />
            ) : activeTable.gameType === 'roulette' ? (
              <RoyalRouletteGame
                players={activeTable.players}
                currentUserId={user.id}
                state={activeTable.state}
                disabled={activeTable.status !== 'playing' || busy}
                onAction={handleAction}
              />
            ) : (
              <TicTacToeMultiplayerGame
                players={activeTable.players}
                currentUserId={user.id}
                state={activeTable.state}
                disabled={activeTable.status !== 'playing' || busy}
                onAction={handleAction}
              />
            )}

            {activeTable.status === 'playing' && isSeated ? (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 10 }}>
                <button
                  disabled={busy}
                  onClick={() => handleAction('forfeit', {})}
                  style={{
                    background: 'rgba(239,68,68,0.18)',
                    border: '1px solid rgba(239,68,68,0.45)',
                    color: '#fca5a5',
                    borderRadius: 999,
                    padding: '4px 12px',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Forfeit Match
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {onBack ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button type="button" onClick={onBack} className="back-btn" style={{ color: '#fff', cursor: 'pointer' }}>‹</button>
          <strong style={{ color: '#fde047', fontSize: 16 }}>🎮 Multiplayer Arena (Room & Friends)</strong>
          <span style={{ fontSize: 12, fontWeight: 800, color: '#fde047' }}>🪙 {user.coinBalance.toLocaleString()}</span>
        </div>
      ) : null}

      {/* 5 Illustrated Studio Cover Art Game Tiles */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
        {(['ludo', 'carrom', 'cards', 'ttt', 'roulette'] as MultiplayerGameType[]).map((gt) => {
          const meta = GAME_META[gt];
          const selected = gameType === gt;
          return (
            <button
              key={gt}
              type="button"
              onClick={() => {
                setGameType(gt);
                if (gt === 'ttt') setMaxPlayers(2);
              }}
              className="shimmer-card"
              style={{
                position: 'relative',
                gridColumn: gt === 'roulette' ? 'span 2' : undefined,
                border: selected ? '2px solid #fde047' : '1px solid rgba(255,255,255,0.2)',
                borderRadius: 16,
                padding: 0,
                overflow: 'hidden',
                color: '#fff',
                textAlign: 'left',
                cursor: 'pointer',
                boxShadow: selected ? '0 0 22px rgba(250,204,21,0.45)' : '0 8px 18px rgba(0,0,0,0.45)',
              }}
            >
              <GameCoverArt gameType={gt} height={compact ? 72 : 86} />
              <div
                style={{
                  position: 'absolute',
                  left: 8,
                  top: 8,
                  bottom: 8,
                  maxWidth: '54%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  textShadow: '0 2px 6px rgba(0,0,0,0.9)',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 900, color: selected ? '#fde047' : '#fff' }}>
                  {meta.title}
                </div>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#cbd5e1' }}>{meta.subtitle}</div>
              </div>
              {selected ? (
                <span
                  style={{
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    background: '#fde047',
                    color: '#1c1917',
                    fontSize: 9,
                    fontWeight: 900,
                    padding: '1px 7px',
                    borderRadius: 999,
                  }}
                >
                  SELECTED
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Create Match Configuration Card */}
      <div className="card-white" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 13, fontWeight: 900, color: '#fde047' }}>
          Launch {GAME_META[gameType].title} Table
        </div>

        {/* Mode Toggle: Free vs Real Coins */}
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            onClick={() => setMode('free')}
            style={{
              flex: 1,
              padding: '7px 8px',
              borderRadius: 10,
              border: 'none',
              background: mode === 'free' ? '#10b981' : 'rgba(255,255,255,0.1)',
              color: mode === 'free' ? '#042f2e' : '#fff',
              fontSize: 11,
              fontWeight: 900,
              cursor: 'pointer',
            }}
          >
            🎁 Free Play (0 Coins)
          </button>
          <button
            onClick={() => {
              setMode('coins');
              if (opponentMode === 'bot') setOpponentMode('open');
            }}
            style={{
              flex: 1,
              padding: '7px 8px',
              borderRadius: 10,
              border: 'none',
              background: mode === 'coins' ? 'var(--gold-primary)' : 'rgba(255,255,255,0.1)',
              color: mode === 'coins' ? '#241402' : '#fff',
              fontSize: 11,
              fontWeight: 900,
              cursor: 'pointer',
            }}
          >
            🪙 Real Coin Wager
          </button>
        </div>

        {mode === 'coins' ? (
          <div style={{ display: 'flex', gap: 5 }}>
            {[30000, 100000, 300000, 1000000, 5000000].map((amt) => (
              <button
                key={amt}
                onClick={() => setStakeCoins(amt)}
                style={{
                  flex: 1,
                  padding: '5px 2px',
                  borderRadius: 8,
                  border: stakeCoins === amt ? '1.5px solid #fde047' : '1px solid rgba(255,255,255,0.16)',
                  background: stakeCoins === amt ? 'rgba(250,204,21,0.22)' : 'rgba(0,0,0,0.35)',
                  color: '#fde047',
                  fontSize: 11,
                  fontWeight: 900,
                  cursor: 'pointer',
                }}
              >
                {amt >= 1000000 ? `${amt / 1000000}M` : `${amt / 1000}K`}
              </button>
            ))}
          </div>
        ) : null}

        {/* Players Count (for 2-4P games) */}
        {gameType !== 'ttt' && opponentMode !== 'bot' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700 }}>
            <span style={{ color: '#cbd5e1' }}>Seats:</span>
            {[2, 3, 4].map((cnt) => (
              <button
                key={cnt}
                onClick={() => setMaxPlayers(cnt)}
                style={{
                  padding: '4px 10px',
                  borderRadius: 8,
                  border: 'none',
                  background: maxPlayers === cnt ? '#38bdf8' : 'rgba(255,255,255,0.1)',
                  color: maxPlayers === cnt ? '#082f49' : '#fff',
                  fontWeight: 800,
                  fontSize: 11,
                  cursor: 'pointer',
                }}
              >
                {cnt}P
              </button>
            ))}
          </div>
        ) : null}

        {/* Opponent Mode */}
        <div style={{ display: 'flex', gap: 5 }}>
          <button
            onClick={() => setOpponentMode('open')}
            style={oppPillStyle(opponentMode === 'open')}
          >
            {roomId ? '🎙️ Room Table' : '🌐 Open Table'}
          </button>
          <button
            disabled={mode === 'coins'}
            onClick={() => setOpponentMode('bot')}
            style={{ ...oppPillStyle(opponentMode === 'bot'), opacity: mode === 'coins' ? 0.45 : 1 }}
          >
            🤖 Vs Aura Bot
          </button>
          <button
            onClick={() => setOpponentMode('friend')}
            style={oppPillStyle(opponentMode === 'friend')}
          >
            👥 Invite Friend
          </button>
        </div>

        {opponentMode === 'friend' ? (
          <select
            className="input-sand"
            value={invitedFriendId}
            onChange={(e) => setInvitedFriendId(e.target.value)}
            style={{ fontSize: 12 }}
          >
            {friends.length === 0 ? (
              <option value="">No friends/users available</option>
            ) : (
              friends.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.i_follow && f.follows_me ? '💞 Mutual • ' : f.i_follow ? 'Following • ' : ''}
                  {f.name} (UID {f.custom_uid || f.uid})
                </option>
              ))
            )}
          </select>
        ) : null}

        <button type="button" disabled={busy} onClick={handleCreate} className="gold-btn" style={{ width: '100%', padding: 10 }}>
          {busy
            ? 'Matching...'
            : opponentMode === 'bot'
            ? `🤖 Play ${GAME_META[gameType].title} vs Bot (Free)`
            : mode === 'coins'
            ? `⚡ Quick Match ${GAME_META[gameType].title} (${stakeCoins} Coins)`
            : `⚡ Quick Match / Play ${GAME_META[gameType].title} (Free)`}
        </button>
      </div>

      {/* Live / Open Tables List */}
      <div>
        <div style={{ fontSize: 13, fontWeight: 900, color: '#fde047', marginBottom: 6 }}>
          ⚡ Live & Open Tables ({tables.filter((t) => t.status !== 'cancelled').length})
        </div>
        {tables.filter((t) => t.status !== 'cancelled').length === 0 ? (
          <div className="card-white" style={{ textAlign: 'center', fontSize: 12, color: '#94a3b8' }}>
            No open tables yet. Start one above and challenge a friend or room member!
          </div>
        ) : (
          tables
            .filter((t) => t.status !== 'cancelled')
            .map((t) => {
              const gm = GAME_META[t.gameType];
              const alreadyIn = t.players.some((p) => p.id === user.id);
              return (
                <div
                  key={t.id}
                  className="card-white"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    marginBottom: 8,
                    padding: '10px 12px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>
                      {gm.icon} {gm.title}{' '}
                      <span style={{ fontSize: 10, color: t.mode === 'coins' ? '#fde047' : '#6ee7b7' }}>
                        • {t.mode === 'coins' ? `🪙 ${t.stakeCoins}` : 'FREE'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>
                      {t.players.map((p) => p.name).join(' vs ')} ({t.players.length}/{t.maxPlayers}) • {t.status.toUpperCase()}
                    </div>
                  </div>
                  {alreadyIn || t.status !== 'waiting' ? (
                    <button onClick={() => setActiveTable(t)} className="emerald-btn" style={{ padding: '6px 12px', fontSize: 11 }}>
                      {t.status === 'finished' ? 'View' : 'Open'}
                    </button>
                  ) : (
                    <button disabled={busy} onClick={() => handleJoin(t.id)} className="gold-btn" style={{ padding: '6px 12px', fontSize: 11 }}>
                      {t.mode === 'coins' ? `Join ${t.stakeCoins}🪙` : 'Join'}
                    </button>
                  )}
                </div>
              );
            })
        )}
      </div>
    </div>
  );
}

function oppPillStyle(active: boolean): React.CSSProperties {
  return {
    flex: 1,
    padding: '6px 4px',
    borderRadius: 10,
    border: active ? '1.5px solid #fde047' : '1px solid rgba(255,255,255,0.14)',
    background: active ? 'rgba(56,189,248,0.22)' : 'rgba(255,255,255,0.06)',
    color: active ? '#e0f2fe' : '#cbd5e1',
    fontSize: 10,
    fontWeight: 800,
    cursor: 'pointer',
  };
}

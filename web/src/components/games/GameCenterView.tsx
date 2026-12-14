import { Component, ErrorInfo, ReactNode, useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../api';
import { UserProfile } from '../../types';
import { AvatarDisplay } from '../AvatarDisplay';
import { LiveStageCanvas } from '../LiveStageCanvas';
import { GreedyCatGame } from './GreedyCatGame';
import { ArcadeGameShell } from './ArcadeGames';
import { MultiplayerLobby, MultiplayerGameType } from './multiplayer/MultiplayerLobby';
import { GameCoverArt } from './multiplayer/MultiplayerGameArt';

class GameBoundary extends Component<
  { onBack: () => void; onToast: (msg: string) => void; children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { onBack: () => void; onToast: (msg: string) => void; children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Game view encountered a render issue' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('GameBoundary caught error:', error, info);
    this.props.onToast('Game recovered from a display glitch.');
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 14,
            padding: 24,
            background: 'linear-gradient(180deg, #0b2239 0%, #091229 55%, #060914 100%)',
            color: '#fff',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 900, color: '#fde047' }}>Game Display Recovered</div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', maxWidth: 280 }}>
            {this.state.message}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={() => this.setState({ hasError: false, message: '' })}
              style={{
                padding: '10px 18px',
                borderRadius: 14,
                border: '1px solid rgba(250,204,21,0.5)',
                background: 'linear-gradient(135deg, #f59e0b, #eab308)',
                color: '#1f1204',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Retry Game
            </button>
            <button
              onClick={this.props.onBack}
              style={{
                padding: '10px 18px',
                borderRadius: 14,
                border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(255,255,255,0.1)',
                color: '#fff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Back to Game Center
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

interface GameCenterViewProps {
  user: UserProfile;
  initialGameId?: string;
  onRefreshUser: () => void;
  onBack: () => void;
  onOpenWallet: () => void;
  onToast: (msg: string) => void;
}

interface GameSummaryResponse {
  games: Array<{ id: string; name: string; badge: string; icon: string; accent: string; bg: string }>;
  luckyStars: Array<{ id: string; name: string; avatar_url: string; total_won: number }>;
  greedyKings: Array<{ id: string; name: string; avatar_url: string; total_won: number }>;
  aajKiJeet: number;
  myRecords: any[];
}

const GAME_ART_MAP: Record<string, string> = {
  lucky_olympus: '/assets/art/game_olympus.jpg',
  greedy_cat: '/assets/art/game_greedy_cat.jpg',
  lion_tiger: '/assets/art/game_lion_tiger.jpg',
  crash: '/assets/art/game_crash.jpg',
  chicken_cross: '/assets/art/game_chicken.jpg',
  teen_patti: '/assets/art/game_teen_patti.jpg',
  fishing: '/assets/art/game_fishing.png',
  slot_frenzy: '/assets/art/game_slots.png',
  ludo: '/assets/games/ludo_board_hd.jpg',
};

function renderCustomSvgArt(gameId: string) {
  if (gameId === 'fishing') {
    return (
      <svg viewBox="0 0 120 120" style={{ width: '100%', height: '100%' }}>
        <defs>
          <radialGradient id="oceanGlow" cx="50%" cy="40%" r="65%">
            <stop offset="0%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#082f49" />
          </radialGradient>
        </defs>
        <rect width="120" height="120" fill="url(#oceanGlow)" />
        <circle cx="88" cy="28" r="18" fill="#38bdf8" opacity="0.3" />
        <text x="60" y="72" textAnchor="middle" fontSize="54">🦈</text>
        <text x="28" y="42" textAnchor="middle" fontSize="24">💣</text>
      </svg>
    );
  }
  if (gameId === 'slot_frenzy') {
    return (
      <svg viewBox="0 0 120 120" style={{ width: '100%', height: '100%' }}>
        <defs>
          <linearGradient id="slotGlow" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7c2d12" />
            <stop offset="50%" stopColor="#166534" />
            <stop offset="100%" stopColor="#052e16" />
          </linearGradient>
        </defs>
        <rect width="120" height="120" fill="url(#slotGlow)" />
        <circle cx="60" cy="56" r="42" fill="#facc15" opacity="0.2" />
        <text x="60" y="70" textAnchor="middle" fontSize="48" fontWeight="900" fill="#fde047">777</text>
        <text x="26" y="34" fontSize="22">💎</text>
        <text x="82" y="96" fontSize="22">🪙</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 120" style={{ width: '100%', height: '100%' }}>
      <defs>
        <linearGradient id="ludoGlow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#065f46" />
          <stop offset="100%" stopColor="#022c22" />
        </linearGradient>
      </defs>
      <rect width="120" height="120" fill="url(#ludoGlow)" />
      <rect x="20" y="20" width="36" height="36" rx="8" fill="#ef4444" opacity="0.85" />
      <rect x="64" y="20" width="36" height="36" rx="8" fill="#22c55e" opacity="0.85" />
      <rect x="20" y="64" width="36" height="36" rx="8" fill="#3b82f6" opacity="0.85" />
      <rect x="64" y="64" width="36" height="36" rx="8" fill="#eab308" opacity="0.85" />
      <text x="60" y="72" textAnchor="middle" fontSize="44">🎲</text>
    </svg>
  );
}

export function GameCenterView({
  user,
  initialGameId,
  onRefreshUser,
  onBack,
  onOpenWallet,
  onToast,
}: GameCenterViewProps) {
  const [summary, setSummary] = useState<GameSummaryResponse | null>(null);
  const [activeGameId, setActiveGameId] = useState<string>(initialGameId || '');
  const [multiplayerGame, setMultiplayerGame] = useState<MultiplayerGameType | null>(null);

  const loadSummary = useCallback(async () => {
    const res = await apiRequest<GameSummaryResponse>('/api/games/summary');
    setSummary(res);
  }, []);

  useEffect(() => {
    loadSummary().catch(() => {});
  }, [loadSummary]);

  useEffect(() => {
    if (!multiplayerGame && !activeGameId) {
      delete (window as any).__AURAPARTY_VIEW_BACK__;
      return;
    }
    (window as any).__AURAPARTY_VIEW_BACK__ = () => {
      if ((window as any).__AURAPARTY_MP_BACK__ && (window as any).__AURAPARTY_MP_BACK__()) {
        return true;
      }
      if (multiplayerGame) {
        setMultiplayerGame(null);
        return true;
      }
      if (activeGameId) {
        setActiveGameId('');
        return true;
      }
      return false;
    };
    return () => {
      delete (window as any).__AURAPARTY_VIEW_BACK__;
    };
  }, [activeGameId, multiplayerGame]);

  if (multiplayerGame) {
    return (
      <GameBoundary onBack={() => setMultiplayerGame(null)} onToast={onToast}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            minHeight: 0,
            width: '100%',
            height: '100%',
            background: 'linear-gradient(180deg, #0b2239 0%, #091229 55%, #060914 100%)',
            color: '#fff',
            position: 'relative',
            padding: 12,
            overflowY: 'auto',
          }}
        >
          <MultiplayerLobby
            user={user}
            initialGameType={multiplayerGame}
            onRefreshUser={() => {
              onRefreshUser();
              loadSummary().catch(() => {});
            }}
            onToast={onToast}
            onBack={() => setMultiplayerGame(null)}
          />
        </div>
      </GameBoundary>
    );
  }

  if (activeGameId === 'greedy_cat') {
    return (
      <GameBoundary onBack={() => setActiveGameId('')} onToast={onToast}>
        <GreedyCatGame
          user={user}
          kings={summary?.greedyKings || []}
          aajKiJeet={summary?.aajKiJeet || 0}
          records={summary?.myRecords || []}
          onRefreshUser={onRefreshUser}
          onRefreshSummary={loadSummary}
          onToast={onToast}
          onBack={() => setActiveGameId('')}
        />
      </GameBoundary>
    );
  }

  if (activeGameId) {
    return (
      <GameBoundary onBack={() => setActiveGameId('')} onToast={onToast}>
        <ArcadeGameShell
          gameId={activeGameId}
          user={user}
          onRefreshUser={onRefreshUser}
          onRefreshSummary={loadSummary}
          onToast={onToast}
          onBack={() => setActiveGameId('')}
        />
      </GameBoundary>
    );
  }

  const stars = summary?.luckyStars || [];
  const games = summary?.games || [];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        width: '100%',
        height: '100%',
        background: 'linear-gradient(180deg, #0b2239 0%, #091229 55%, #060914 100%)',
        color: '#fff',
        position: 'relative',
      }}
    >
      <LiveStageCanvas variant="cosmic" density={28} />

      {/* Top Bar */}
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px' }}>
        <button onClick={onBack} className="back-btn" style={{ color: '#fff' }}>‹</button>
        <strong style={{ fontSize: 18, color: 'var(--gold-light)' }}>Game Center</strong>
        <button
          onClick={onOpenWallet}
          className="gold-btn"
          style={{ padding: '5px 11px', fontSize: 11 }}
        >
          + Free Coins
        </button>
      </div>

      {/* Player Balance Row */}
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px 10px' }}>
        <AvatarDisplay avatarUrl={user.avatarUrl} size={44} frameId={user.equippedFrame} />
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <strong style={{ fontSize: 15 }}>{user.name}</strong>
            <span style={{ background: '#22c55e', borderRadius: 10, padding: '1px 7px', fontSize: 10, fontWeight: 900 }}>
              ★ {user.userLevel}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 14, fontSize: 12, color: '#fde047', fontWeight: 800, marginTop: 2 }}>
            <span>🪙 {user.coinBalance.toLocaleString()}</span>
            <span>💎 {user.diamondBalance.toLocaleString()}</span>
          </div>
        </div>
      </div>

      <div className="scroll-area" style={{ position: 'relative', zIndex: 1, padding: '4px 12px 24px' }}>
        {/* LUCKY STAR Top-3 Banner (Screenshot #16) */}
        <div
          className="shimmer-card"
          style={{
            background: 'linear-gradient(135deg, #5b21b6 0%, #9333ea 55%, #4f46e5 100%)',
            borderRadius: 16,
            border: '1.5px solid #fde047',
            padding: '10px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 14,
            gap: 8,
            boxShadow: '0 8px 24px rgba(124, 58, 237, 0.38)',
          }}
        >
          <div>
            <div style={{ fontSize: 17, fontWeight: 900, letterSpacing: 0.4, color: '#fff' }}>LUCKY STAR</div>
            <div style={{ fontSize: 10, color: '#e9d5ff', fontWeight: 700 }}>Top 3 Winners • Coins + Free Practice</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {[0, 1, 2].map((idx) => {
              const s = stars[idx];
              return (
                <div key={idx} style={{ textAlign: 'center' }}>
                  <div style={{ display: 'flex', justifyContent: 'center' }}>
                    <AvatarDisplay avatarUrl={s?.avatar_url} size={34} frameId="frame_golden_laurel" fallback={idx === 0 ? '👑' : '🌟'} />
                  </div>
                  <div style={{ fontSize: 9, color: '#fde047', fontWeight: 900, marginTop: 2 }}>
                    🪙 {s ? `${(s.total_won / 1000).toFixed(1)}K` : `${(3 - idx) * 10}K`}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* v9.0.0: Real Multiplayer Arena (Room & Friends — Free or Real Coins) */}
        <div
          style={{
            background: 'linear-gradient(135deg, rgba(6,78,59,0.72), rgba(15,23,42,0.92))',
            border: '1.5px solid rgba(52,211,153,0.55)',
            borderRadius: 16,
            padding: 10,
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 900, color: '#6ee7b7' }}>👑 Multiplayer Arena (Friends & Room)</div>
              <div style={{ fontSize: 10, color: '#cbd5e1' }}>Real Physics Carrom • Royal Ludo • UNO Cards • TTT</div>
            </div>
            <button
              onClick={() => setMultiplayerGame('ludo')}
              className="emerald-btn"
              style={{ padding: '5px 10px', fontSize: 10 }}
            >
              Open Lobby
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 7 }}>
            {[
              { id: 'ludo' as const, label: 'Ludo 4P' },
              { id: 'carrom' as const, label: 'Carrom' },
              { id: 'cards' as const, label: 'UNO' },
              { id: 'ttt' as const, label: 'TTT 1v1' },
            ].map((mp) => (
              <button
                key={mp.id}
                onClick={() => setMultiplayerGame(mp.id)}
                style={{
                  position: 'relative',
                  border: '1.5px solid rgba(250,204,21,0.45)',
                  borderRadius: 12,
                  padding: 0,
                  overflow: 'hidden',
                  cursor: 'pointer',
                  background: '#090d1e',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.45)',
                }}
              >
                <GameCoverArt gameType={mp.id} height={54} />
                <div
                  style={{
                    background: 'rgba(5,8,20,0.92)',
                    padding: '3px 2px',
                    fontSize: 10,
                    fontWeight: 900,
                    color: '#fde047',
                    textAlign: 'center',
                  }}
                >
                  {mp.label}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* 9 Illustrated Game Cover Cards Grid (Screenshot #16 + Ludo) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {games.map((g) => {
            const imgSrc = GAME_ART_MAP[g.id];
            return (
              <button
                key={g.id}
                onClick={() => setActiveGameId(g.id)}
                style={{
                  position: 'relative',
                  borderRadius: 16,
                  border: `1.5px solid ${g.accent}`,
                  padding: 0,
                  overflow: 'hidden',
                  height: 126,
                  cursor: 'pointer',
                  color: '#fff',
                  boxShadow: '0 8px 20px rgba(0,0,0,0.5)',
                  background: '#090d1e',
                }}
              >
                {imgSrc ? (
                  <img
                    src={imgSrc}
                    alt={g.name}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                ) : (
                  renderCustomSvgArt(g.id)
                )}

                {g.badge ? (
                  <span
                    style={{
                      position: 'absolute',
                      top: 6,
                      right: 6,
                      background: g.badge === 'Hot' ? '#ef4444' : '#ec4899',
                      color: '#fff',
                      fontSize: 9,
                      fontWeight: 900,
                      padding: '2px 7px',
                      borderRadius: 999,
                      boxShadow: '0 2px 8px rgba(0,0,0,0.45)',
                    }}
                  >
                    {g.badge}
                  </span>
                ) : null}

                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'linear-gradient(180deg, transparent, rgba(5,7,18,0.94) 55%)',
                    padding: '16px 4px 6px',
                    fontSize: 10,
                    fontWeight: 900,
                    letterSpacing: 0.3,
                    textShadow: '0 1px 4px #000',
                  }}
                >
                  {g.name}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

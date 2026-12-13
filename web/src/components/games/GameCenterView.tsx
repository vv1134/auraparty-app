import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../api';
import { UserProfile } from '../../types';
import { AvatarDisplay } from '../AvatarDisplay';
import { GreedyCatGame } from './GreedyCatGame';
import { ArcadeGameShell } from './ArcadeGames';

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

  const loadSummary = useCallback(async () => {
    const res = await apiRequest<GameSummaryResponse>('/api/games/summary');
    setSummary(res);
  }, []);

  useEffect(() => {
    loadSummary().catch(() => {});
  }, [loadSummary]);

  if (activeGameId === 'greedy_cat') {
    return (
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
    );
  }

  if (activeGameId) {
    return (
      <ArcadeGameShell
        gameId={activeGameId}
        user={user}
        onRefreshUser={onRefreshUser}
        onRefreshSummary={loadSummary}
        onToast={onToast}
        onBack={() => setActiveGameId('')}
      />
    );
  }

  const stars = summary?.luckyStars || [];
  const games = summary?.games || [];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'linear-gradient(180deg, #0b7380 0%, #074c76 45%, #062c5c 100%)',
        color: '#fff',
      }}
    >
      {/* Top Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px' }}>
        <button onClick={onBack} className="back-btn" style={{ color: '#fff' }}>‹</button>
        <strong style={{ fontSize: 18, color: 'var(--gold-light)' }}>Game Center</strong>
        <button
          onClick={onOpenWallet}
          style={{
            background: 'rgba(255,255,255,0.16)',
            border: '1px solid var(--gold-primary)',
            borderRadius: 16,
            padding: '4px 10px',
            color: 'var(--gold-light)',
            fontSize: 11,
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          + Coins
        </button>
      </div>

      {/* Player Balance Row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px 10px' }}>
        <AvatarDisplay avatarUrl={user.avatarUrl} size={42} frameId={user.equippedFrame} />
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

      <div className="scroll-area" style={{ padding: '4px 12px 24px' }}>
        {/* LUCKY STAR Top-3 Banner (Screenshot #16) */}
        <div
          style={{
            background: 'linear-gradient(135deg, #6d28d9 0%, #9333ea 55%, #6366f1 100%)',
            borderRadius: 16,
            border: '1.5px solid #e9d5ff',
            padding: '10px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 14,
            gap: 8,
          }}
        >
          <div>
            <div style={{ fontSize: 17, fontWeight: 900, letterSpacing: 0.4, color: '#fff' }}>LUCKY STAR</div>
            <div style={{ fontSize: 10, color: '#e9d5ff', fontWeight: 700 }}>Top 3 Winners • Coins + Practice</div>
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

        {/* 9 Game Cards Grid (Screenshot #16 + Ludo) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {games.map((g) => (
            <button
              key={g.id}
              onClick={() => setActiveGameId(g.id)}
              style={{
                position: 'relative',
                background: g.bg,
                borderRadius: 16,
                border: `1.5px solid ${g.accent}`,
                padding: '18px 6px 10px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'space-between',
                minHeight: 118,
                cursor: 'pointer',
                color: '#fff',
                boxShadow: '0 6px 16px rgba(0,0,0,0.35)',
              }}
            >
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
                  }}
                >
                  {g.badge}
                </span>
              ) : null}
              <div style={{ fontSize: 40, lineHeight: 1, marginTop: 4 }}>{g.icon}</div>
              <div
                style={{
                  marginTop: 10,
                  width: '100%',
                  background: 'rgba(0,0,0,0.36)',
                  borderRadius: 8,
                  padding: '4px 4px',
                  fontSize: 10,
                  fontWeight: 900,
                  letterSpacing: 0.2,
                }}
              >
                {g.name}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

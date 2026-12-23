import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { OrnateHeader } from '../components/OrnateHeader';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { formatUserLevelBadge, VipName } from '../components/VipName';
import { PullToRefresh } from '../components/PullToRefresh';
import { ErrorRetryCard, ListRowsSkeleton } from '../components/AppSkeleton';
import { AuraIcon, AuraIconName } from '../components/icons/AuraSvgIcons';

interface RankingsViewProps {
  initialTab: 'gift' | 'cp' | 'family';
  onBack: () => void;
  onOpenProfile?: (userIdOrUid: string) => void;
  onOpenRoom?: (roomId: string) => void;
}

export function RankingsView({ initialTab, onBack, onOpenProfile, onOpenRoom }: RankingsViewProps) {
  const [tab, setTab] = useState<'gift' | 'cp' | 'family'>(initialTab);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<{
    giftRanking: any[];
    cpRanking: any[];
    familyRanking: any[];
  }>({ giftRanking: [], cpRanking: [], familyRanking: [] });

  const loadRankings = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    setError('');
    try {
      const d = await apiRequest<any>('/api/rooms/rankings');
      setData(d);
    } catch (err: any) {
      setError(err?.message || 'Unable to load rankings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRankings().catch(() => {});
  }, [loadRankings]);

  const rows =
    tab === 'gift' ? data.giftRanking : tab === 'cp' ? data.cpRanking : data.familyRanking;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--app-bg, var(--bg-light))', color: 'var(--text-ink)' }}>
      <OrnateHeader title="Rankings" onBack={onBack} />

      <div style={{ display: 'flex', gap: 8, padding: 12 }}>
        {[
          { key: 'gift', label: 'Gift Ranking', icon: 'crown' as AuraIconName },
          { key: 'cp', label: 'Level Ranking', icon: 'level' as AuraIconName },
          { key: 'family', label: 'Top Rooms', icon: 'palace' as AuraIconName },
        ].map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setTab(item.key as any)}
              className="ap-tap"
              style={{
                flex: 1,
                padding: '8px 4px',
                borderRadius: 16,
                border: active ? '1px solid transparent' : '1px solid var(--border-subtle)',
                background: active
                  ? 'linear-gradient(135deg, var(--accent-royal) 0%, var(--accent-royal-deep) 100%)'
                  : 'var(--surface-card)',
                color: active ? '#ffffff' : 'var(--text-secondary)',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 5,
                boxShadow: active ? '0 4px 12px rgba(37, 99, 235, 0.24)' : 'var(--shadow-card)',
              }}
            >
              <AuraIcon name={item.icon} size={15} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <PullToRefresh
        onRefresh={() => loadRankings({ silent: true })}
        style={{ padding: '0 12px 30px' }}
      >
        {loading && rows.length === 0 ? (
          <ListRowsSkeleton rows={6} />
        ) : error && rows.length === 0 ? (
          <ErrorRetryCard title="Couldn't load Rankings" message={error} onRetry={() => loadRankings()} />
        ) : rows.length === 0 ? (
          <div className="card-white" style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)', fontSize: 13 }}>
            No ranking entries recorded yet.
          </div>
        ) : (
          rows.map((item, idx) => (
            <button
              type="button"
              key={item.id}
              onClick={() => {
                if (tab === 'family') onOpenRoom?.(item.id);
                else onOpenProfile?.(item.id);
              }}
              className="ap-tap"
              style={{
                width: '100%',
                textAlign: 'left',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 16,
                marginBottom: 8,
                border: idx === 0 ? '1px solid rgba(217, 155, 24, 0.55)' : '1px solid var(--border-subtle)',
                background:
                  idx === 0
                    ? 'linear-gradient(135deg, #fef08a 0%, #f5b82e 100%)'
                    : 'var(--surface-card)',
                color: idx === 0 ? '#231604' : 'var(--text-ink)',
                boxShadow: 'var(--shadow-card)',
                cursor: 'pointer',
                overflow: 'hidden',
              }}
            >
              <strong style={{ width: 28, fontSize: 15, flexShrink: 0 }}>#{idx + 1}</strong>
              <AvatarDisplay
                avatarUrl={tab === 'family' ? (item.logo_url || item.host_avatar) : item.avatar_url}
                size={36}
                shape={tab === 'family' ? 'square' : 'circle'}
                frameId={tab === 'family' ? undefined : item.equipped_frame}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {tab === 'family' ? (
                    item.title
                  ) : (
                    <VipName name={item.name} vipLevel={item.vip_level} role={item.role} uid={item.uid} />
                  )}
                </div>
                <div style={{ fontSize: 11, color: idx === 0 ? '#5c3c09' : 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {tab === 'family'
                    ? `Host: ${item.host_name}`
                    : `UID: ${item.uid} • ${formatUserLevelBadge(item.user_level, item.role, item.uid)}`}
                </div>
              </div>
              <span style={{ fontSize: 12, fontWeight: 800, flexShrink: 0, color: idx === 0 ? '#064e3b' : 'var(--text-emerald)' }}>
                {tab === 'gift'
                  ? `${Number(item.charm_score || 0).toLocaleString()} Charm`
                  : tab === 'cp'
                  ? `${Number(item.xp || 0).toLocaleString()} XP`
                  : `${Number(item.heat_score || 0).toLocaleString()} Heat`}
              </span>
            </button>
          ))
        )}
      </PullToRefresh>
    </div>
  );
}

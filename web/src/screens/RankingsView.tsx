import { useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { OrnateHeader } from '../components/OrnateHeader';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { formatUserLevelBadge, VipName } from '../components/VipName';
import { PullToRefresh } from '../components/PullToRefresh';
import { AuraIcon, AuraIconName } from '../components/icons/AuraSvgIcons';

interface RankingsViewProps {
  initialTab: 'gift' | 'cp' | 'family';
  onBack: () => void;
  onOpenProfile?: (userIdOrUid: string) => void;
  onOpenRoom?: (roomId: string) => void;
}

export function RankingsView({ initialTab, onBack, onOpenProfile, onOpenRoom }: RankingsViewProps) {
  const [tab, setTab] = useState<'gift' | 'cp' | 'family'>(initialTab);
  const [data, setData] = useState<{
    giftRanking: any[];
    cpRanking: any[];
    familyRanking: any[];
  }>({ giftRanking: [], cpRanking: [], familyRanking: [] });

  useEffect(() => {
    apiRequest<any>('/api/rooms/rankings').then(setData).catch(() => {});
  }, []);

  const rows =
    tab === 'gift' ? data.giftRanking : tab === 'cp' ? data.cpRanking : data.familyRanking;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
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
              style={{
                flex: 1,
                padding: '8px 4px',
                borderRadius: 16,
                border: '1px solid rgba(245,194,66,0.35)',
                background: active ? 'var(--gold-primary)' : 'rgba(255,255,255,0.08)',
                color: active ? 'var(--text-dark)' : '#cbd5e1',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 5,
              }}
            >
              <AuraIcon name={item.icon} size={15} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <PullToRefresh
        onRefresh={async () => {
          const d = await apiRequest<any>('/api/rooms/rankings');
          setData(d);
        }}
        style={{ padding: '0 12px 30px' }}
      >
        {rows.map((item, idx) => (
          <button
            type="button"
            key={item.id}
            onClick={() => {
              if (tab === 'family') onOpenRoom?.(item.id);
              else onOpenProfile?.(item.id);
            }}
            style={{
              width: '100%',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 14,
              marginBottom: 8,
              border: '1px solid var(--gold-border)',
              background:
                idx === 0
                  ? 'linear-gradient(135deg, #ffdf6d 0%, #f5b82e 100%)'
                  : 'linear-gradient(135deg, rgba(30, 14, 58, 0.9), rgba(14, 7, 30, 0.96))',
              color: idx === 0 ? '#2b1b06' : '#f8fafc',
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
              <div style={{ fontSize: 11, color: idx === 0 ? '#5c3c09' : '#cbd5e1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {tab === 'family'
                  ? `Host: ${item.host_name}`
                  : `UID: ${item.uid} • ${formatUserLevelBadge(item.user_level, item.role, item.uid)}`}
              </div>
            </div>
            <span style={{ fontSize: 12, fontWeight: 800, flexShrink: 0, color: idx === 0 ? '#064e3b' : '#34d399' }}>
              {tab === 'gift'
                ? `${Number(item.charm_score || 0).toLocaleString()} Charm`
                : tab === 'cp'
                ? `${Number(item.xp || 0).toLocaleString()} XP`
                : `${Number(item.heat_score || 0).toLocaleString()} Heat`}
            </span>
          </button>
        ))}
      </PullToRefresh>
    </div>
  );
}

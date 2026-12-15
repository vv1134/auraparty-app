import { useCallback, useEffect, useState } from 'react';
import { BarChart2, CheckSquare, Palette, Plus, Search, Share2, Users, X } from 'lucide-react';
import { apiRequest, resolveMediaUrl } from '../api';
import { getAppTheme, toggleAppTheme } from '../utils/appTheme';
import { OrnateHeader } from '../components/OrnateHeader';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { VipName } from '../components/VipName';
import { SUPER_ADMIN_COVER_URL } from '../utils/vipTiers';
import { LiveStageCanvas } from '../components/LiveStageCanvas';
import { PullToRefresh } from '../components/PullToRefresh';
import { BadgeChip } from '../components/badges/BadgeChip';
import { AuraIdentityModal } from '../components/AuraIdentityModal';
import { AuraIcon, AuraIconName } from '../components/icons/AuraSvgIcons';
import { computeAuraProfile } from '../utils/profileTier';
import { resizeImageToDataUrl } from '../utils/imageResize';
import { RoomRow, UserProfile } from '../types';

const ROOM_LOGO_PRESETS: Array<{ id: string; label: string; icon: AuraIconName }> = [
  { id: 'crown_emerald', label: 'Crown', icon: 'crown' },
  { id: 'lion_gold', label: 'Lion', icon: 'lion' },
  { id: 'tiger_flame', label: 'Tiger', icon: 'tiger' },
  { id: 'music_party', label: 'Stage', icon: 'party' },
  { id: 'game_arena', label: 'Games', icon: 'gamepad' },
  { id: 'palace_royal', label: 'Palace', icon: 'palace' },
];

export function renderRoomLogo(logoUrl: string | undefined, fallbackAvatar: string | undefined, size = 44) {
  const radius = Math.max(8, Math.round(size * 0.22));
  const preset = ROOM_LOGO_PRESETS.find((p) => p.id === logoUrl);
  if (preset) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          background: 'linear-gradient(135deg, rgba(16,185,129,0.28), rgba(245,194,66,0.28))',
          border: '1.5px solid var(--gold-primary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <AuraIcon name={preset.icon} size={Math.round(size * 0.68)} />
      </div>
    );
  }
  return <AvatarDisplay avatarUrl={logoUrl || fallbackAvatar} size={size} shape="square" />;
}

interface PartyViewProps {
  user: UserProfile;
  onRefreshUser: () => void;
  onOpenRoom: (roomId: string) => void;
  onOpenRankings: (tab: 'gift' | 'cp' | 'family') => void;
  onOpenGames?: (gameId?: string) => void;
  onOpenStore?: () => void;
  onOpenAgency?: () => void;
  onOpenFreeCoins?: () => void;
  onOpenProfile?: (userIdOrUid: string) => void;
  onToast: (msg: string) => void;
}

export function PartyView({
  user,
  onRefreshUser,
  onOpenRoom,
  onOpenRankings,
  onOpenGames,
  onOpenStore,
  onOpenAgency,
  onOpenFreeCoins,
  onOpenProfile,
  onToast,
}: PartyViewProps) {
  const [headerTab, setHeaderTab] = useState<'mine' | 'party' | 'events'>('party');
  const [filterPill, setFilterPill] = useState<'popular' | 'new'>('popular');
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [createVisible, setCreateVisible] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAnnouncement, setNewAnnouncement] = useState('');
  const [newRules, setNewRules] = useState('1. Respect all guests. 2. Clean audio & chat. 3. Have fun!');
  const [newLogoUrl, setNewLogoUrl] = useState('crown_emerald');
  const [checkinVisible, setCheckinVisible] = useState(false);
  const [checkedInToday, setCheckedInToday] = useState(false);
  const [auraModalVisible, setAuraModalVisible] = useState(false);
  const userAura = computeAuraProfile(user);
  const [lanModalVisible, setLanModalVisible] = useState(false);
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [lanHttpsUrls, setLanHttpsUrls] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResult, setSearchResult] = useState<{
    users: Array<{ id: string; uid: string; custom_uid?: string; name: string; avatar_url: string; user_level: number; vip_level: number }>;
    rooms: Array<{ id: string; room_code: string; title: string; host_name: string; logo_url?: string; host_avatar?: string; member_count: number }>;
  }>({ users: [], rooms: [] });

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResult({ users: [], rooms: [] });
      return;
    }
    const timer = window.setTimeout(() => {
      apiRequest<{ users: any[]; rooms: any[] }>(`/api/auth/search?q=${encodeURIComponent(q)}`)
        .then((res) => setSearchResult({ users: res.users || [], rooms: res.rooms || [] }))
        .catch(() => setSearchResult({ users: [], rooms: [] }));
    }, 240);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const openLanModal = async () => {
    try {
      const res = await apiRequest<{ urls: string[]; httpsUrls?: string[] }>('/api/network-info');
      setLanUrls(res.urls);
      setLanHttpsUrls(res.httpsUrls || []);
    } catch {
      setLanUrls([window.location.origin]);
      setLanHttpsUrls([]);
    }
    setLanModalVisible(true);
  };

  const loadRooms = useCallback(async () => {
    const queryTab = headerTab === 'party' ? filterPill : headerTab;
    const [roomsRes, rewardRes] = await Promise.all([
      apiRequest<{ rooms: RoomRow[] }>(`/api/rooms?tab=${queryTab}`),
      apiRequest<{ checkedInToday: boolean }>('/api/rewards/summary'),
    ]);
    setRooms(roomsRes.rooms);
    setCheckedInToday(rewardRes.checkedInToday);
  }, [headerTab, filterPill]);

  useEffect(() => {
    loadRooms().catch(() => {});
  }, [loadRooms]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      const res = await apiRequest<{ room: RoomRow }>('/api/rooms', {
        method: 'POST',
        body: {
          title: newTitle.trim(),
          announcement:
            newAnnouncement.trim() ||
            'Welcome! Respect everyone, enjoy safe mini-games & creator gifting.',
          rules: newRules.trim() || '1. Respect all guests. 2. Clean audio & chat. 3. Have fun!',
          logoUrl: newLogoUrl,
        },
      });
      setCreateVisible(false);
      setNewTitle('');
      setNewAnnouncement('');
      await loadRooms();
      onOpenRoom(res.room.id);
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const featuredRooms = rooms.filter((r) => r.is_featured === 1).slice(0, 2);
  const listRooms = rooms.filter((r) => !featuredRooms.some((f) => f.id === r.id));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', position: 'relative', background: 'var(--bg-light)' }}>
      <LiveStageCanvas variant="cosmic" density={26} />
      <OrnateHeader
        tabs={[
          { key: 'mine', label: 'Mine' },
          { key: 'party', label: 'Party' },
          { key: 'events', label: 'Events', badgeDot: true },
        ]}
        activeTab={headerTab}
        onTabChange={(k) => setHeaderTab(k as any)}
        rightElement={
          <>
            <button
              className="icon-btn-circle"
              onClick={() => {
                const next = toggleAppTheme();
                onToast(next === 'damask' ? '🏰 Imperial Damask Theme Activated!' : '💎 Royal Emerald Theme Activated!');
              }}
              title={`Switch App Theme (Current: ${getAppTheme() === 'damask' ? 'Imperial Damask' : 'Royal Emerald'})`}
            >
              <Palette size={15} />
            </button>
            <button className="icon-btn-circle" onClick={openLanModal} title="Share Local Server Link">
              <Share2 size={15} />
            </button>
            <button className="icon-btn-circle" onClick={() => setCheckinVisible(true)} title="Daily Check-in">
              <CheckSquare size={15} />
            </button>
            <button className="icon-btn-circle" onClick={() => onOpenRankings('gift')} title="Rankings">
              <BarChart2 size={15} />
            </button>
            <button className="icon-btn-circle" onClick={() => setCreateVisible(true)} title="Create Room">
              <Plus size={16} />
            </button>
          </>
        }
      />

      <PullToRefresh
        onRefresh={async () => {
          await Promise.all([loadRooms(), onRefreshUser()]);
          onToast('Rooms refreshed');
        }}
        style={{ position: 'relative', zIndex: 1, padding: '12px 12px 84px' }}
      >
        {/* Global Search Bar for User UID/Name or Room Code */}
        <div style={{ marginBottom: 10, position: 'relative' }}>
          <div
            className="damask-parchment"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: 'rgba(255,255,255,0.09)',
              border: '1px solid rgba(245,194,66,0.38)',
              borderRadius: 16,
              padding: '7px 12px',
            }}
          >
            <Search size={15} color="#f5c242" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search UID, user name, or Room ID..."
              style={{
                flex: 1,
                background: 'none',
                border: 'none',
                color: '#fff',
                fontSize: 13,
                outline: 'none',
              }}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 0 }}
              >
                <X size={14} />
              </button>
            ) : null}
          </div>

          {searchQuery.trim() && (searchResult.users.length > 0 || searchResult.rooms.length > 0) ? (
            <div
              style={{
                marginTop: 6,
                background: 'rgba(11,16,36,0.96)',
                border: '1.5px solid var(--gold-primary)',
                borderRadius: 16,
                padding: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                boxShadow: '0 12px 28px rgba(0,0,0,0.6)',
              }}
            >
              {searchResult.users.map((su) => (
                <button
                  key={su.id}
                  onClick={() => {
                    setSearchQuery('');
                    onOpenProfile?.(su.id);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    background: 'rgba(255,255,255,0.06)',
                    border: 'none',
                    borderRadius: 12,
                    padding: '6px 10px',
                    color: '#fff',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <AvatarDisplay avatarUrl={su.avatar_url} size={34} userLevel={su.user_level} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 800 }}>
                      <VipName name={su.name} vipLevel={su.vip_level} uid={su.uid} />
                    </div>
                    <div style={{ fontSize: 10, color: '#a6dec1' }}>User UID: {su.custom_uid || su.uid} • Lv.{su.user_level}</div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--gold-light)' }}>Profile ›</span>
                </button>
              ))}
              {searchResult.rooms.map((sr) => (
                <button
                  key={sr.id}
                  onClick={() => {
                    setSearchQuery('');
                    onOpenRoom(sr.id);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    background: 'rgba(16,185,129,0.14)',
                    border: 'none',
                    borderRadius: 12,
                    padding: '6px 10px',
                    color: '#fff',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  {renderRoomLogo(sr.logo_url, sr.host_avatar, 34)}
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 800 }}>{sr.title}</div>
                    <div style={{ fontSize: 10, color: '#6ee7b7' }}>Room ID: {sr.room_code} • Host: {sr.host_name}</div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#6ee7b7' }}>Join ›</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Super Admin Exclusive Command Sanctuary Strip OR VIP Premium Dashboard Summary */}
        {user.role === 'super_admin' || String(user.uid) === '100' ? (
          <div
            className="shimmer-card super-admin-obsidian-card"
            style={{
              backgroundImage: `linear-gradient(90deg, rgba(8,5,18,0.92) 0%, rgba(6,44,32,0.72) 60%, rgba(12,8,24,0.88) 100%), url('${SUPER_ADMIN_COVER_URL}')`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              borderRadius: 16,
              padding: '11px 14px',
              marginBottom: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <AvatarDisplay
                avatarUrl={user.avatarUrl}
                size={42}
                frameId={user.equippedFrame || 'vip_frame_super_admin'}
                reserveFrameSpace
              />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>
                  <VipName name={user.name} vipLevel={user.vipLevel} role={user.role} uid={user.uid} showBadge />
                </div>
                <div style={{ fontSize: 10.5, color: '#6ee7b7', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <AuraIcon name="crown" size={12} />
                  <span>Overlord Authority • Room ID: 100</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenProfile?.(user.id)}
              className="gold-btn"
              style={{ padding: '5px 10px', fontSize: 10.5, flexShrink: 0 }}
            >
              Sanctuary ›
            </button>
          </div>
        ) : null}

        {/* Hero Wallet Banner: Fun Coins (1-time Claim) + Real Coins Overview */}
        <button
          onClick={() => onOpenFreeCoins?.()}
          className="shimmer-card"
          style={{
            width: '100%',
            backgroundImage: "linear-gradient(90deg, rgba(10,12,28,0.9) 0%, rgba(16,24,48,0.48) 60%, rgba(10,12,28,0.78) 100%), url('/assets/art/banner_treasure.jpg')",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            borderRadius: 18,
            padding: '12px 14px',
            border: '1px solid rgba(245, 194, 66, 0.45)',
            color: '#fff',
            textAlign: 'left',
            marginBottom: 12,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 10px 26px rgba(0, 0, 0, 0.48)',
          }}
        >
          <div>
            <div style={{ fontSize: 10, fontWeight: 900, color: '#38bdf8', letterSpacing: 0.4 }}>
              {user.funCoinsClaimed ? 'OFFICIAL MERCHANTS + FUN PLAY WALLET' : '1-TIME WELCOME BONUS AVAILABLE'}
            </div>
            <div style={{ fontSize: 15, fontWeight: 900, color: 'var(--gold-light)', marginTop: 2 }}>
              {user.funCoinsClaimed ? 'Real & Fun Wallets Ready!' : 'Claim 1-Time +100,000 Fun Coins!'}
            </div>
            <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>
              Real: {user.coinBalance.toLocaleString()} • Fun: {(user.funCoins || 0).toLocaleString()}
            </div>
          </div>
          <span className="gold-btn" style={{ padding: '6px 12px', fontSize: 11 }}>
            {user.funCoinsClaimed ? 'Wallet ›' : 'Claim 100K'}
          </span>
        </button>

        {/* Living Aura Identity Bar */}
        <button
          type="button"
          onClick={() => setAuraModalVisible(true)}
          style={{
            width: '100%',
            background: userAura.cardOverlay,
            border: `1.25px solid ${userAura.borderColor}`,
            borderRadius: 14,
            padding: '8px 12px',
            marginBottom: 12,
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            cursor: 'pointer',
            textAlign: 'left',
            boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
          }}
        >
          <img
            src={userAura.orbImage}
            alt="Aura"
            className="spin-slow"
            style={{ width: 34, height: 34, borderRadius: '50%', mixBlendMode: 'screen', flexShrink: 0 }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 900, color: userAura.accentColor }}>
              ✨ YOUR LIVING AURA • {userAura.tierName.toUpperCase()}
            </div>
            <div style={{ fontSize: 11, color: '#e2e8f0', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {userAura.auraScore.toLocaleString()} Aura Power • {userAura.auraElement} ({userAura.dailyResonancePct}% Resonance)
            </div>
          </div>
          <span style={{ fontSize: 11, fontWeight: 900, color: '#fde047', flexShrink: 0 }}>
            Pulse ›
          </span>
        </button>

        {/* 3 Ranking Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 10 }}>
          {[
            {
              key: 'gift',
              title: 'Gift Ranking',
              icon: 'vip' as AuraIconName,
              sub: 'Top Creators',
              bg: 'linear-gradient(155deg, rgba(225, 29, 72, 0.28) 0%, rgba(18, 12, 24, 0.94) 100%)',
              border: 'rgba(251, 113, 133, 0.45)',
            },
            {
              key: 'cp',
              title: 'CP Ranking',
              icon: 'relationship' as AuraIconName,
              sub: 'Level Leaders',
              bg: 'linear-gradient(155deg, rgba(147, 51, 234, 0.28) 0%, rgba(16, 12, 32, 0.94) 100%)',
              border: 'rgba(192, 132, 252, 0.45)',
            },
            {
              key: 'family',
              title: 'Family',
              icon: 'palace' as AuraIconName,
              sub: 'Top Rooms',
              bg: 'linear-gradient(155deg, rgba(37, 99, 235, 0.28) 0%, rgba(12, 16, 36, 0.94) 100%)',
              border: 'rgba(96, 165, 250, 0.45)',
            },
          ].map((c) => (
            <button
              key={c.key}
              onClick={() => onOpenRankings(c.key as any)}
              className="shimmer-card"
              style={{
                background: c.bg,
                borderRadius: 16,
                padding: '10px 6px',
                border: `1px solid ${c.border}`,
                boxShadow: '0 8px 20px rgba(0,0,0,0.34)',
                color: '#fff',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 12, marginBottom: 4 }}>{c.title}</div>
              <AuraIcon name={c.icon} size={34} />
              <div style={{ fontSize: 10, color: 'var(--gold-light)', fontWeight: 700, marginTop: 4 }}>{c.sub}</div>
            </button>
          ))}
        </div>

        {/* Quick Hub Row: 9 Games, Store & Pariwar Agency */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 12 }}>
          <button
            onClick={() => onOpenGames?.()}
            className="shimmer-card"
            style={{
              background: 'linear-gradient(145deg, rgba(2, 132, 199, 0.3) 0%, rgba(12, 18, 38, 0.94) 100%)',
              borderRadius: 14,
              border: '1px solid rgba(56, 189, 248, 0.44)',
              padding: '9px 6px',
              color: '#e0f2fe',
              fontSize: 11,
              fontWeight: 900,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
            }}
          >
            <AuraIcon name="gamepad" size={20} /> 9 Games
          </button>
          <button
            onClick={() => onOpenStore?.()}
            className="shimmer-card"
            style={{
              background: 'linear-gradient(145deg, rgba(16, 185, 129, 0.28) 0%, rgba(9, 24, 20, 0.94) 100%)',
              borderRadius: 14,
              border: '1px solid rgba(245, 194, 66, 0.44)',
              padding: '9px 6px',
              color: 'var(--gold-light)',
              fontSize: 11,
              fontWeight: 900,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
            }}
          >
            <AuraIcon name="store" size={20} /> Props Store
          </button>
          <button
            onClick={() => onOpenAgency?.()}
            className="shimmer-card"
            style={{
              background: 'linear-gradient(145deg, rgba(126, 34, 206, 0.3) 0%, rgba(20, 12, 36, 0.94) 100%)',
              borderRadius: 14,
              border: '1px solid rgba(192, 132, 252, 0.44)',
              padding: '9px 6px',
              color: '#f3e8ff',
              fontSize: 11,
              fontWeight: 900,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
            }}
          >
            <AuraIcon name="lion" size={20} /> Pariwar 7150
          </button>
        </div>

        {/* Popular / New Filter Pills */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
          {[
            { key: 'popular', label: 'Popular', icon: 'trophy' as AuraIconName },
            { key: 'new', label: 'New', icon: 'sparkles' as AuraIconName },
          ].map((p) => {
            const active = filterPill === p.key;
            return (
              <button
                key={p.key}
                onClick={() => setFilterPill(p.key as any)}
                style={{
                  padding: '7px 15px',
                  borderRadius: 18,
                  border: `1px solid ${active ? '#2ec96b' : 'var(--gold-border)'}`,
                  background: active
                    ? 'linear-gradient(135deg, #27b85c 0%, #12853e 100%)'
                    : 'rgba(255,255,255,0.08)',
                  color: active ? '#fff' : '#cbd5e1',
                  fontWeight: active ? 700 : 500,
                  fontSize: 13,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <AuraIcon name={p.icon} size={15} />
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>

        {/* 2 Featured Spotlight Room Cards */}
        {featuredRooms.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
            {featuredRooms.map((room, idx) => {
              const hasRoomBgPhoto = Boolean(
                room.logo_url &&
                  (room.logo_url.startsWith('/uploads/') ||
                    room.logo_url.startsWith('/assets/') ||
                    room.logo_url.startsWith('http') ||
                    room.logo_url.startsWith('data:image/'))
              );
              const spotBgUrl = hasRoomBgPhoto ? resolveMediaUrl(room.logo_url) : '';
              return (
              <button
                key={room.id}
                onClick={() => onOpenRoom(room.id)}
                style={{
                  position: 'relative',
                  borderRadius: 16,
                  padding: 11,
                  border: '1px solid rgba(245, 194, 66, 0.45)',
                  background: hasRoomBgPhoto
                    ? `linear-gradient(180deg, rgba(10,14,28,0.42) 0%, rgba(10,14,28,0.92) 100%), url('${spotBgUrl}') center / cover no-repeat`
                    : idx === 0
                    ? 'linear-gradient(145deg, rgba(16, 185, 129, 0.28) 0%, rgba(10, 26, 22, 0.94) 100%)'
                    : 'linear-gradient(145deg, rgba(56, 189, 248, 0.28) 0%, rgba(12, 18, 40, 0.94) 100%)',
                  color: '#fff',
                  textAlign: 'left',
                  cursor: 'pointer',
                  minHeight: 142,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  overflow: 'hidden',
                  boxShadow: '0 8px 22px rgba(0, 0, 0, 0.35)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                  <span
                    style={{
                      background: 'rgba(245, 194, 66, 0.2)',
                      border: '1px solid rgba(245, 194, 66, 0.55)',
                      color: '#fde047',
                      fontWeight: 700,
                      fontSize: 9.5,
                      padding: '2px 7px',
                      borderRadius: 999,
                    }}
                  >
                    {idx === 0 ? 'Recommended' : 'Trending'}
                  </span>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: '#fde047' }}>#{idx + 1}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', margin: '8px 0' }}>
                  {renderRoomLogo(room.logo_url, room.host_avatar, 58)}
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {room.title}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5, marginTop: 4, color: '#cbd5e1' }}>
                    <VipName name={room.host_name} vipLevel={room.host_vip} role={room.host_role} />
                    <span style={{ color: 'var(--gold-light)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Users size={11} /> {room.member_count}
                    </span>
                  </div>
                </div>
              </button>
              );
            })}
          </div>
        ) : null}

        {/* Room Rows (Live DB Rooms Only — Zero Dummy Rooms) */}
        {rooms.length === 0 ? (
          <div className="card-white" style={{ textAlign: 'center', padding: 24, marginBottom: 12 }}>
            <AuraIcon name="party" size={44} />
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--gold-light)', marginTop: 8 }}>
              No Live Rooms Open Yet
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', margin: '4px 0 12px' }}>
              Tap Create Room above to launch your own chatroom with custom Room Logo & Rules!
            </div>
            <button onClick={() => setCreateVisible(true)} className="emerald-btn">
              + Create First Live Room
            </button>
          </div>
        ) : null}

        {listRooms.map((room) => (
          <button
            key={room.id}
            onClick={() => onOpenRoom(room.id)}
            className="card-white"
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              marginBottom: 10,
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <div
              style={{
                width: 68,
                height: 68,
                borderRadius: 14,
                background: 'rgba(15,23,42,0.85)',
                border: '1px solid var(--gold-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              {renderRoomLogo(room.logo_url, room.host_avatar, 66)}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {room.title}
              </div>
              <div style={{ fontSize: 11.5, color: '#cbd5e1', marginTop: 3, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>Host: <VipName name={room.host_name} vipLevel={room.host_vip} role={room.host_role} /></span>
                <BadgeChip badgeId={room.host_badge} compact />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                <span
                  style={{
                    background: 'linear-gradient(135deg,#25c961,#0e853a)',
                    color: '#fff',
                    fontSize: 10,
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: 10,
                  }}
                >
                  VIP {room.host_vip || 1}
                </span>
                <span
                  style={{
                    background: 'var(--sandstone)',
                    border: '1px solid var(--gold-border)',
                    fontSize: 10,
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: 10,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <AuraIcon name="gamepad" size={12} /> Quiz • TTT
                </span>
                <span
                  style={{
                    marginLeft: 'auto',
                    background: 'var(--sandstone-muted)',
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: 10,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <Users size={11} /> {room.member_count}
                </span>
              </div>
            </div>
          </button>
        ))}

        {rooms.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 30, color: 'var(--text-muted)', fontSize: 13 }}>
            No rooms yet in this tab. Tap + above to create one!
          </div>
        ) : null}
      </PullToRefresh>

      <button className="floating-gift" onClick={() => setCheckinVisible(true)}>
        <AuraIcon name="gift" size={34} />
        <span className="receive-pill">receive</span>
      </button>

      {createVisible ? (
        <div className="modal-backdrop" onClick={() => setCreateVisible(false)}>
          <form className="modal-card" onSubmit={handleCreateRoom} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 10px', fontSize: 16.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
              <AuraIcon name="mic" size={20} />
              <span>Create Live Chatroom</span>
            </h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
              <label
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 18,
                  border: '2px dashed var(--gold-primary)',
                  background: 'rgba(245,194,66,0.12)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  flexShrink: 0,
                  position: 'relative',
                }}
                title="Upload Room Photo from Phone"
              >
                {newLogoUrl.startsWith('data:') ? (
                  <img src={newLogoUrl} alt="Room cover" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <>
                    <AuraIcon name={ROOM_LOGO_PRESETS.find((p) => p.id === newLogoUrl)?.icon || 'crown'} size={28} />
                    <span style={{ fontSize: 8.5, fontWeight: 900, color: '#fde047', marginTop: 2 }}>+ PHOTO</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (ev) => {
                    const f = ev.target.files?.[0];
                    if (f) {
                      try {
                        setNewLogoUrl(await resizeImageToDataUrl(f));
                        onToast('Room photo ready!');
                      } catch (err: any) {
                        onToast(err.message || 'Invalid image');
                      }
                    }
                  }}
                />
              </label>
              <div style={{ flex: 1, minWidth: 0 }}>
                <input
                  className="input-sand"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Room Name (e.g. Bollywood Hits & Games)"
                  required
                />
                <div style={{ fontSize: 10, color: '#a7f3d0', marginTop: 4 }}>
                  Tap icon on left to upload your Room Photo from phone!
                </div>
              </div>
            </div>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--gold-light)', marginBottom: 5 }}>
              Or choose preset badge:
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {ROOM_LOGO_PRESETS.map((preset) => (
                <button
                  type="button"
                  key={preset.id}
                  onClick={() => setNewLogoUrl(preset.id)}
                  style={{
                    padding: '5px 8px',
                    borderRadius: 12,
                    border: `1.5px solid ${newLogoUrl === preset.id ? '#34d399' : 'rgba(255,255,255,0.2)'}`,
                    background: newLogoUrl === preset.id ? 'rgba(16,185,129,0.25)' : 'rgba(255,255,255,0.06)',
                    color: '#fff',
                    fontSize: 10,
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    cursor: 'pointer',
                  }}
                >
                  <AuraIcon name={preset.icon} size={16} />
                  {preset.label}
                </button>
              ))}
            </div>
            <input
              className="input-sand"
              value={newAnnouncement}
              onChange={(e) => setNewAnnouncement(e.target.value)}
              placeholder="Room Announcement (optional)"
              style={{ marginBottom: 8 }}
            />
            <textarea
              className="input-sand"
              rows={2}
              value={newRules}
              onChange={(e) => setNewRules(e.target.value)}
              placeholder="Set your Room Rules (visible to all guests)"
              style={{ marginBottom: 12 }}
            />
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={() => setCreateVisible(false)}
                style={{
                  padding: '10px 18px',
                  borderRadius: 20,
                  border: 'none',
                  background: 'var(--sandstone-muted)',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button type="submit" className="emerald-btn" style={{ flex: 1 }}>
                Go Live
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {lanModalVisible ? (
        <div className="modal-backdrop" onClick={() => setLanModalVisible(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px' }}>📶 Multi-User Wi-Fi Server Link</h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 10px' }}>
              For <strong>Live Voice Chat & Mic Permission</strong> on a 2nd phone over the same Wi-Fi, open the <strong>HTTPS</strong> link below (tap Advanced → Proceed once):
            </p>
            {lanHttpsUrls.map((url) => (
              <div
                key={url}
                style={{
                  background: '#e7f8ee',
                  border: '1.5px solid var(--emerald-bright)',
                  borderRadius: 12,
                  padding: '8px 10px',
                  marginBottom: 8,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <code style={{ fontSize: 12, fontWeight: 800, wordBreak: 'break-all', color: 'var(--emerald-deep)' }}>
                  🎙️ {url}
                </code>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(url).catch(() => {});
                    onToast(`Copied HTTPS Voice URL: ${url}`);
                  }}
                  className="emerald-btn"
                  style={{ padding: '5px 10px', fontSize: 11 }}
                >
                  Copy
                </button>
              </div>
            ))}
            {(lanUrls.length ? lanUrls : [window.location.origin]).map((url) => (
              <div
                key={url}
                style={{
                  background: 'var(--sandstone)',
                  border: '1px solid var(--gold-border)',
                  borderRadius: 12,
                  padding: '8px 10px',
                  marginBottom: 8,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <code style={{ fontSize: 12, fontWeight: 800, wordBreak: 'break-all' }}>{url}</code>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(url).catch(() => {});
                    onToast(`Copied: ${url}`);
                  }}
                  className="gold-btn"
                  style={{ padding: '5px 10px', fontSize: 11 }}
                >
                  Copy
                </button>
              </div>
            ))}
            <div style={{ fontSize: 11, color: 'var(--emerald-mid)', lineHeight: 1.45, marginTop: 6 }}>
              💡 Note: Plain HTTP LAN links work for chat/gifts/games, while <strong>HTTPS (:4443)</strong> enables the Microphone Permission popup on all phones on Wi-Fi!
            </div>
            <button
              onClick={() => setLanModalVisible(false)}
              className="emerald-btn"
              style={{ width: '100%', marginTop: 12 }}
            >
              Done
            </button>
          </div>
        </div>
      ) : null}

      <DailyCheckinModal
        visible={checkinVisible}
        onClose={() => setCheckinVisible(false)}
        streak={user.checkinStreak}
        checkedInToday={checkedInToday}
        onSuccess={() => {
          onRefreshUser();
          loadRooms().catch(() => {});
        }}
      />

      <AuraIdentityModal
        visible={auraModalVisible}
        user={user}
        onClose={() => setAuraModalVisible(false)}
        onOpenStoreFrames={() => {
          setAuraModalVisible(false);
          onOpenStore?.();
        }}
        onOpenGames={() => {
          setAuraModalVisible(false);
          onOpenGames?.();
        }}
        onToast={onToast}
      />
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { CheckSquare, Loader2, Plus, Search, Share2, Trophy, Users, X } from 'lucide-react';
import { apiRequest, resolveMediaUrl } from '../api';
import { OrnateHeader } from '../components/OrnateHeader';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { formatUserLevelBadge, VipName } from '../components/VipName';
import { LiveStageCanvas } from '../components/LiveStageCanvas';
import { PullToRefresh } from '../components/PullToRefresh';
import { AuraIdentityModal } from '../components/AuraIdentityModal';
import { EventsHub } from '../components/EventsHub';
import { ErrorRetryCard, PartySkeleton, SmartImage } from '../components/AppSkeleton';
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

export function renderRoomLogo(
  logoUrl: string | undefined,
  fallbackAvatar: string | undefined,
  size = 44,
  shape: 'circle' | 'square' = 'square'
) {
  const radius = shape === 'circle' ? '50%' : Math.max(8, Math.round(size * 0.22));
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
  return <AvatarDisplay avatarUrl={logoUrl || fallbackAvatar} size={size} shape={shape} />;
}

interface PartyViewProps {
  user: UserProfile;
  onRefreshUser: () => void;
  onOpenRoom: (roomId: string) => void;
  onOpenRankings: (tab: 'gift' | 'cp' | 'family') => void;
  onOpenGames?: (gameId?: string) => void;
  onOpenStore?: () => void;
  onOpenFamilies?: () => void;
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
  onOpenFamilies,
  onOpenFreeCoins,
  onOpenProfile,
  onToast,
}: PartyViewProps) {
  const [headerTab, setHeaderTab] = useState<'mine' | 'party' | 'events'>('party');
  const [filterPill, setFilterPill] = useState<'popular' | 'video' | 'new' | 'pk'>('popular');
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState('');
  const [createVisible, setCreateVisible] = useState(false);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAnnouncement, setNewAnnouncement] = useState('');
  const [newRules, setNewRules] = useState('1. Respect all guests. 2. Clean audio & chat. 3. Have fun!');
  const [newLogoUrl, setNewLogoUrl] = useState('crown_emerald');
  const [newRoomMode, setNewRoomMode] = useState<'party' | 'video_live' | 'video_pk' | 'duo_1v1'>('party');
  const [newPasscode, setNewPasscode] = useState('');
  const [newInviteUid, setNewInviteUid] = useState('');
  const [checkinVisible, setCheckinVisible] = useState(false);
  const [checkedInToday, setCheckedInToday] = useState(false);
  const [auraModalVisible, setAuraModalVisible] = useState(false);
  const userAura = computeAuraProfile(user);
  const [lanModalVisible, setLanModalVisible] = useState(false);
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [lanHttpsUrls, setLanHttpsUrls] = useState<string[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<{
    users: Array<{ id: string; uid: string; custom_uid?: string; name: string; avatar_url: string; user_level: number; vip_level: number }>;
    rooms: Array<{ id: string; room_code: string; title: string; host_name: string; logo_url?: string; host_avatar?: string; member_count: number }>;
  }>({ users: [], rooms: [] });

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResult({ users: [], rooms: [] });
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = window.setTimeout(() => {
      apiRequest<{ users: any[]; rooms: any[] }>(`/api/auth/search?q=${encodeURIComponent(q)}`)
        .then((res) => setSearchResult({ users: res.users || [], rooms: res.rooms || [] }))
        .catch(() => setSearchResult({ users: [], rooms: [] }))
        .finally(() => setSearching(false));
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

  const loadRooms = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) {
      setLoadingRooms((prev) => prev || rooms.length === 0);
    }
    setRoomsError('');
    try {
      const queryTab = headerTab === 'party' ? (filterPill === 'pk' ? 'popular' : filterPill) : headerTab === 'events' ? 'popular' : headerTab;
      const [roomsRes, rewardRes] = await Promise.all([
        apiRequest<{ rooms: RoomRow[] }>(`/api/rooms?tab=${queryTab}`),
        apiRequest<{ checkedInToday: boolean }>('/api/rewards/summary'),
      ]);
      setRooms(roomsRes.rooms);
      setCheckedInToday(rewardRes.checkedInToday);
    } catch (err: any) {
      setRoomsError(err?.message || 'Unable to load party rooms');
    } finally {
      setLoadingRooms(false);
    }
  }, [headerTab, filterPill, rooms.length]);

  useEffect(() => {
    setLoadingRooms(true);
    loadRooms().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [headerTab, filterPill]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || creatingRoom) return;
    setCreatingRoom(true);
    try {
      const defaultAnn =
        newRoomMode === 'duo_1v1'
          ? 'Private 1v1 Audio Duo — enjoy safe voice call!'
          : newRoomMode === 'video_live'
          ? 'Live Video Broadcast — tap Heart to support & send animated gifts!'
          : newRoomMode === 'video_pk'
          ? '1v1 Live Video PK Arena — comment, vote & gift your favorite streamer!'
          : 'Welcome! Respect everyone, enjoy safe mini-games & creator gifting.';
      const res = await apiRequest<{ room: RoomRow; invitedUser?: { name: string } | null }>('/api/rooms', {
        method: 'POST',
        body: {
          title: newTitle.trim(),
          announcement: newAnnouncement.trim() || defaultAnn,
          rules: newRules.trim() || '1. Respect all guests. 2. Clean audio & chat. 3. Have fun!',
          logoUrl: newLogoUrl,
          roomMode: newRoomMode,
          passcode: newPasscode.trim(),
          inviteUid: newInviteUid.trim(),
        },
      });
      setCreateVisible(false);
      setNewTitle('');
      setNewAnnouncement('');
      setNewPasscode('');
      setNewInviteUid('');
      setNewRoomMode('party');
      if (res.invitedUser?.name) {
        onToast(`Sent 1v1 invite to ${res.invitedUser.name}!`);
      }
      await loadRooms({ silent: true });
      onOpenRoom(res.room.id);
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setCreatingRoom(false);
    }
  };

  const visibleRooms =
    headerTab === 'party' && filterPill === 'pk'
      ? rooms.filter((r) => Boolean(r.isPkLive) || r.room_mode === 'video_pk')
      : rooms;
  const sortedRooms = [...visibleRooms].sort(
    (a, b) =>
      Number(Boolean(b.isPkLive) || b.room_mode === 'video_pk') -
        Number(Boolean(a.isPkLive) || a.room_mode === 'video_pk') ||
      (b.is_featured || 0) - (a.is_featured || 0)
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', position: 'relative', background: 'var(--app-bg, var(--bg-light))' }}>
      <LiveStageCanvas variant="cosmic" density={20} />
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
              onClick={() => setSearchOpen((prev) => !prev)}
              title="Search UID or Room"
              style={searchOpen ? { background: 'var(--accent-royal-soft)', borderColor: 'var(--accent-royal)', color: 'var(--accent-royal)' } : undefined}
            >
              <Search size={15} />
            </button>
            <button className="icon-btn-circle" onClick={() => onOpenRankings('gift')} title="Rankings">
              <Trophy size={15} />
            </button>
            <button
              className="icon-btn-circle"
              onClick={() => setCheckinVisible(true)}
              title="Daily Rewards & Check-in"
              style={{ position: 'relative' }}
            >
              <CheckSquare size={15} />
              {!checkedInToday ? (
                <span
                  style={{
                    position: 'absolute',
                    top: 3,
                    right: 3,
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: '#f43f5e',
                    border: '1.5px solid var(--surface-card)',
                  }}
                />
              ) : null}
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
        style={{ position: 'relative', zIndex: 1, padding: '10px 14px 86px' }}
      >
        {/* Expandable Search Bar + LAN Server Link */}
        {searchOpen || searchQuery.trim() ? (
          <div style={{ marginBottom: 10, position: 'relative' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--surface-card)',
                border: '1px solid var(--border-strong)',
                borderRadius: 14,
                padding: '7px 12px',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <Search size={15} color="var(--accent-royal)" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search UID, user name, or Room ID..."
                autoFocus
                style={{
                  flex: 1,
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-ink)',
                  fontSize: 13,
                  outline: 'none',
                }}
              />
              <button
                type="button"
                onClick={openLanModal}
                title="LAN Invite Link"
                style={{
                  background: 'var(--accent-royal-soft)',
                  border: '1px solid var(--accent-royal-border)',
                  borderRadius: 999,
                  padding: '3px 8px',
                  color: 'var(--accent-royal)',
                  fontSize: 11,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  cursor: 'pointer',
                }}
              >
                <Share2 size={11} /> LAN
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(false);
                }}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
              >
                <X size={14} />
              </button>
            </div>

            {searchQuery.trim() && (searching || searchResult.users.length > 0 || searchResult.rooms.length > 0) ? (
              <div
                style={{
                  marginTop: 6,
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 14,
                  padding: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                {searching && searchResult.users.length === 0 && searchResult.rooms.length === 0 ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10, fontSize: 12, color: 'var(--text-muted)' }}>
                    <Loader2 size={14} className="spin-slow" />
                    <span>Searching AuraParty...</span>
                  </div>
                ) : null}
                {searchResult.users.map((su) => (
                  <button
                    key={su.id}
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                      onOpenProfile?.(su.id);
                    }}
                    className="ap-tap"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      background: 'var(--surface-muted)',
                      border: 'none',
                      borderRadius: 12,
                      padding: '6px 10px',
                      color: 'var(--text-ink)',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <AvatarDisplay avatarUrl={su.avatar_url} size={34} userLevel={su.user_level} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>
                        <VipName name={su.name} vipLevel={su.vip_level} uid={su.uid} />
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>UID: {su.custom_uid || su.uid} • {formatUserLevelBadge(su.user_level, (su as any).role, su.uid)}</div>
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent-royal)' }}>Profile ›</span>
                  </button>
                ))}
                {searchResult.rooms.map((sr) => (
                  <button
                    key={sr.id}
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                      onOpenRoom(sr.id);
                    }}
                    className="ap-tap"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      background: 'var(--accent-royal-soft)',
                      border: 'none',
                      borderRadius: 12,
                      padding: '6px 10px',
                      color: 'var(--text-ink)',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    {renderRoomLogo(sr.logo_url, sr.host_avatar, 34)}
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{sr.title}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Room ID: {sr.room_code} • Host: {sr.host_name}</div>
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-emerald)' }}>Join ›</span>
                  </button>
                ))}
              </div>
            ) : searchQuery.trim() && !searching ? (
              <div
                style={{
                  marginTop: 6,
                  background: 'var(--surface-card)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 12,
                  padding: '10px 12px',
                  fontSize: 12,
                  color: 'var(--text-muted)',
                  textAlign: 'center',
                }}
              >
                No users or rooms found for &ldquo;{searchQuery.trim()}&rdquo;
              </div>
            ) : null}
          </div>
        ) : null}

        {loadingRooms && rooms.length === 0 && headerTab !== 'events' ? (
          <PartySkeleton />
        ) : (
          <>
            {/* Royal Sapphire Flagship Promo & Wallet Banner */}
            <button
              onClick={() => onOpenFreeCoins?.()}
              className="shimmer-card ap-tap"
              style={{
                width: '100%',
                background: 'linear-gradient(120deg, #1d4ed8 0%, #2563eb 52%, #0f172a 100%)',
                borderRadius: 18,
                padding: '11px 12px',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                color: '#ffffff',
                textAlign: 'left',
                marginBottom: 12,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                boxShadow: '0 12px 26px rgba(37, 99, 235, 0.24)',
              }}
            >
              <img
                src="/assets/ui/icon_tiger_crest.png"
                alt="AuraParty"
                style={{
                  width: 50,
                  height: 50,
                  objectFit: 'contain',
                  filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.4))',
                  flexShrink: 0,
                }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: '-0.02em', color: '#ffffff' }}>
                  {!user.welcomeCoinsClaimed
                    ? 'Claim +1,000,000 Free Coins!'
                    : !user.funCoinsClaimed
                    ? 'Claim +10,000,000 Fun Coins!'
                    : 'Welcome To AuraParty'}
                </div>
                <div style={{ fontSize: 11.5, color: 'rgba(226, 232, 240, 0.92)', marginTop: 2, lineHeight: 1.35 }}>
                  Coins: {user.coinBalance.toLocaleString()} • Fun: {(user.funCoins || 0).toLocaleString()} • {formatUserLevelBadge(user.userLevel, user.role, user.uid)}
                </div>
              </div>
              <span
                style={{
                  background: 'rgba(255, 255, 255, 0.16)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255, 255, 255, 0.28)',
                  borderRadius: 999,
                  padding: '5px 11px',
                  fontSize: 11,
                  fontWeight: 700,
                  color: '#fef08a',
                  flexShrink: 0,
                }}
              >
                {!user.welcomeCoinsClaimed ? 'Claim 1M' : !user.funCoinsClaimed ? 'Claim 10M' : 'Wallet ›'}
              </span>
            </button>

            {/* Single Sleek Horizontal Scrollable Pill Strip */}
            <div
              className="no-scrollbar"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                overflowX: 'auto',
                paddingBottom: 2,
                marginBottom: 12,
              }}
            >
              {[
                { key: 'popular', label: 'Popular', icon: 'trophy' as AuraIconName, active: filterPill === 'popular' && headerTab === 'party', onClick: () => { setHeaderTab('party'); setFilterPill('popular'); } },
                { key: 'video', label: 'Video Live', icon: 'tv_cinema' as AuraIconName, active: filterPill === 'video' && headerTab === 'party', onClick: () => { setHeaderTab('party'); setFilterPill('video'); } },
                { key: 'pk', label: 'PK Live', icon: 'vip' as AuraIconName, active: filterPill === 'pk' && headerTab === 'party', onClick: () => { setHeaderTab('party'); setFilterPill('pk'); } },
                { key: 'new', label: 'New', icon: 'sparkles' as AuraIconName, active: filterPill === 'new' && headerTab === 'party', onClick: () => { setHeaderTab('party'); setFilterPill('new'); } },
                { key: 'events_hub', label: '24h Events', icon: 'crown' as AuraIconName, active: headerTab === 'events', onClick: () => setHeaderTab('events') },
                { key: 'games', label: '11+ Games', icon: 'gamepad' as AuraIconName, active: false, onClick: () => onOpenGames?.() },
                { key: 'store', label: 'Store', icon: 'store' as AuraIconName, active: false, onClick: () => onOpenStore?.() },
                { key: 'gift_top', label: 'Gift Top', icon: 'vip' as AuraIconName, active: false, onClick: () => onOpenRankings('gift') },
                { key: 'cp_top', label: 'CP Top', icon: 'relationship' as AuraIconName, active: false, onClick: () => onOpenRankings('cp') },
                { key: 'family', label: 'Family', icon: 'palace' as AuraIconName, active: false, onClick: () => onOpenFamilies?.() },
                { key: 'aura', label: 'My Aura', icon: 'badge_shield' as AuraIconName, active: false, onClick: () => setAuraModalVisible(true) },
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={pill.onClick}
                  className="ap-tap"
                  style={{
                    flexShrink: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: pill.active ? '1px solid transparent' : '1px solid var(--border-subtle)',
                    background: pill.active
                      ? 'linear-gradient(135deg, var(--accent-royal) 0%, var(--accent-royal-deep) 100%)'
                      : 'var(--surface-card)',
                    color: pill.active ? '#ffffff' : 'var(--text-secondary)',
                    fontSize: 12,
                    fontWeight: pill.active ? 700 : 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    boxShadow: pill.active ? '0 4px 12px rgba(37, 99, 235, 0.25)' : '0 2px 6px rgba(15, 23, 42, 0.04)',
                  }}
                >
                  <AuraIcon name={pill.icon} size={15} />
                  <span>{pill.label}</span>
                </button>
              ))}
            </div>

            {/* 24H Events Arena OR Error Retry OR 2-Column Square Photo Room Grid */}
            {headerTab === 'events' ? (
              <EventsHub
                currentUserId={user.id}
                onRefreshUser={onRefreshUser}
                onOpenGames={() => onOpenGames?.()}
                onOpenPartyRooms={() => setHeaderTab('party')}
                onToast={onToast}
              />
            ) : roomsError && rooms.length === 0 ? (
              <ErrorRetryCard
                title="Couldn't load live rooms"
                message={roomsError}
                onRetry={() => {
                  setLoadingRooms(true);
                  loadRooms();
                }}
              />
            ) : sortedRooms.length === 0 ? (
              <div className="card-white ap-page-enter" style={{ textAlign: 'center', padding: 24, marginBottom: 12 }}>
                <AuraIcon name="party" size={44} />
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-ink)', marginTop: 8 }}>
                  {filterPill === 'pk' ? 'No PK Battles Live Right Now' : 'No Live Rooms Open Yet'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', margin: '4px 0 14px' }}>
                  {filterPill === 'pk'
                    ? 'Switch back to Popular or launch your own room to start a PK battle!'
                    : 'Tap below to launch your live audio room with custom Room Photo!'}
                </div>
                <button onClick={() => setCreateVisible(true)} className="royal-btn ap-tap">
                  + Create Live Room
                </button>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {sortedRooms.map((room, idx) => {
                  const photoCandidate =
                    room.logo_url &&
                    (room.logo_url.startsWith('/uploads/') ||
                      room.logo_url.startsWith('/assets/') ||
                      room.logo_url.startsWith('http') ||
                      room.logo_url.startsWith('data:image/'))
                      ? resolveMediaUrl(room.logo_url)
                      : room.host_avatar &&
                        (room.host_avatar.startsWith('/uploads/') ||
                          room.host_avatar.startsWith('/assets/') ||
                          room.host_avatar.startsWith('http') ||
                          room.host_avatar.startsWith('data:image/'))
                      ? resolveMediaUrl(room.host_avatar)
                      : '';

                  return (
                    <button
                      key={room.id}
                      onClick={() => onOpenRoom(room.id)}
                      className="ap-tap"
                      style={{
                        position: 'relative',
                        aspectRatio: '1 / 1.06',
                        borderRadius: 18,
                        overflow: 'hidden',
                        border: '1px solid var(--border-subtle)',
                        background:
                          idx % 2 === 0
                            ? 'linear-gradient(155deg, #1e3a8a 0%, #0f172a 100%)'
                            : 'linear-gradient(155deg, #1e40af 0%, #172554 100%)',
                        padding: 0,
                        cursor: 'pointer',
                        textAlign: 'left',
                        boxShadow: 'var(--shadow-card)',
                      }}
                    >
                      {photoCandidate ? (
                        <SmartImage
                          src={photoCandidate}
                          alt={room.title}
                          wrapperStyle={{ position: 'absolute', inset: 0 }}
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            objectPosition: 'center top',
                            display: 'block',
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            paddingBottom: 24,
                          }}
                        >
                          {renderRoomLogo(room.logo_url, room.host_avatar, 78)}
                        </div>
                      )}

                      {/* Top Row: Tag / VIP + Member Count */}
                      <div
                        style={{
                          position: 'absolute',
                          top: 8,
                          left: 8,
                          right: 8,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 4,
                          zIndex: 2,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span
                            style={{
                              background:
                                room.is_featured === 1
                                  ? 'linear-gradient(90deg, #f59e0b, #d97706)'
                                  : 'rgba(15, 23, 42, 0.72)',
                              backdropFilter: 'blur(6px)',
                              border: '1px solid rgba(255,255,255,0.2)',
                              color: '#fff',
                              fontSize: 10,
                              fontWeight: 700,
                              padding: '2px 7px',
                              borderRadius: 6,
                            }}
                          >
                            {room.is_featured === 1 ? 'Hot' : `VIP ${room.host_vip || 1}`}
                          </span>
                          {room.room_mode === 'video_pk' ? (
                            <span
                              style={{
                                background: 'linear-gradient(90deg, #dc2626, #2563eb)',
                                border: '1px solid rgba(254,240,138,0.65)',
                                color: '#fff',
                                fontSize: 9.5,
                                fontWeight: 800,
                                padding: '2px 6px',
                                borderRadius: 6,
                              }}
                            >
                              ⚔️ VIDEO PK
                            </span>
                          ) : room.room_mode === 'video_live' ? (
                            <span
                              style={{
                                background: 'linear-gradient(90deg, #ec4899, #8b5cf6)',
                                border: '1px solid rgba(255,255,255,0.45)',
                                color: '#fff',
                                fontSize: 9.5,
                                fontWeight: 800,
                                padding: '2px 6px',
                                borderRadius: 6,
                              }}
                            >
                              📹 LIVE
                            </span>
                          ) : room.isPkLive ? (
                            <span
                              style={{
                                background: 'linear-gradient(90deg, #ef4444, #f97316)',
                                border: '1px solid rgba(254,240,138,0.55)',
                                color: '#fff',
                                fontSize: 10,
                                fontWeight: 800,
                                padding: '2px 6px',
                                borderRadius: 6,
                              }}
                            >
                              PK
                            </span>
                          ) : null}
                        </div>

                        <span
                          style={{
                            background: 'rgba(15, 23, 42, 0.72)',
                            backdropFilter: 'blur(6px)',
                            borderRadius: 999,
                            padding: '2px 7px',
                            fontSize: 10.5,
                            fontWeight: 600,
                            color: '#fff',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                          }}
                        >
                          <Users size={10} /> {room.member_count}
                        </span>
                      </div>

                      {/* Bottom Fade Overlay + Live Equalizer Pill & Room Info */}
                      <div
                        style={{
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          bottom: 0,
                          padding: '28px 9px 9px',
                          background:
                            'linear-gradient(180deg, rgba(15, 23, 42, 0) 0%, rgba(15, 23, 42, 0.88) 70%, rgba(9, 12, 20, 0.96) 100%)',
                          zIndex: 2,
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '3px 8px',
                            borderRadius: 8,
                            background:
                              room.mic_mode === 2
                                ? 'linear-gradient(90deg, rgba(225, 29, 72, 0.92), rgba(244, 63, 94, 0.94))'
                                : 'linear-gradient(90deg, rgba(37, 99, 235, 0.92), rgba(14, 165, 233, 0.94))',
                            color: '#fff',
                            fontSize: 10,
                            fontWeight: 600,
                            marginBottom: 4,
                          }}
                        >
                          <span className="ap-eq-bars" aria-hidden="true">
                            <span />
                            <span />
                            <span />
                          </span>
                          <span>{room.mic_mode === 2 ? '1v1 Duo' : 'Audio Room'}{room.has_passcode ? ' 🔒' : ''}</span>
                        </span>
                        <div
                          style={{
                            fontSize: 12.5,
                            fontWeight: 700,
                            color: '#fff',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {room.title}
                        </div>
                        <div
                          style={{
                            fontSize: 10.5,
                            color: 'rgba(226, 232, 240, 0.9)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            marginTop: 1,
                          }}
                        >
                          <VipName name={room.host_name} vipLevel={room.host_vip} role={room.host_role} />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </PullToRefresh>

      {createVisible ? (
        <div className="modal-backdrop" onClick={() => setCreateVisible(false)}>
          <form className="modal-card" onSubmit={handleCreateRoom} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 10px', fontSize: 16.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7, color: 'var(--text-ink)' }}>
              <AuraIcon name="mic" size={20} />
              <span>Create Live Chatroom</span>
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
              <button
                type="button"
                onClick={() => setNewRoomMode('party')}
                style={{
                  padding: '8px 10px',
                  borderRadius: 12,
                  border: newRoomMode === 'party' ? '1.5px solid var(--accent-royal)' : '1px solid var(--border-subtle)',
                  background: newRoomMode === 'party' ? 'var(--accent-royal-soft)' : 'var(--surface-muted)',
                  color: newRoomMode === 'party' ? 'var(--accent-royal)' : 'var(--text-ink)',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                🎙️ Party Room (8 Mics)
              </button>
              <button
                type="button"
                onClick={() => setNewRoomMode('video_live')}
                style={{
                  padding: '8px 10px',
                  borderRadius: 12,
                  border: newRoomMode === 'video_live' ? '1.5px solid #ec4899' : '1px solid var(--border-subtle)',
                  background: newRoomMode === 'video_live' ? 'rgba(236, 72, 153, 0.14)' : 'var(--surface-muted)',
                  color: newRoomMode === 'video_live' ? '#ec4899' : 'var(--text-ink)',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                📹 Video Live Stream
              </button>
              <button
                type="button"
                onClick={() => setNewRoomMode('video_pk')}
                style={{
                  padding: '8px 10px',
                  borderRadius: 12,
                  border: newRoomMode === 'video_pk' ? '1.5px solid #f59e0b' : '1px solid var(--border-subtle)',
                  background: newRoomMode === 'video_pk' ? 'rgba(245, 158, 11, 0.16)' : 'var(--surface-muted)',
                  color: newRoomMode === 'video_pk' ? '#d97706' : 'var(--text-ink)',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ⚔️ 1v1 Video PK Battle
              </button>
              <button
                type="button"
                onClick={() => setNewRoomMode('duo_1v1')}
                style={{
                  padding: '8px 10px',
                  borderRadius: 12,
                  border: newRoomMode === 'duo_1v1' ? '1.5px solid #e11d48' : '1px solid var(--border-subtle)',
                  background: newRoomMode === 'duo_1v1' ? 'rgba(225, 29, 72, 0.14)' : 'var(--surface-muted)',
                  color: newRoomMode === 'duo_1v1' ? '#e11d48' : 'var(--text-ink)',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                🔒 Private 1v1 (2 Seats)
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
              <label
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 18,
                  border: '2px dashed var(--accent-royal)',
                  background: 'var(--accent-royal-soft)',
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
                    <span style={{ fontSize: 9, fontWeight: 800, color: 'var(--accent-royal)', marginTop: 2 }}>+ PHOTO</span>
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
                <div style={{ fontSize: 10.5, color: 'var(--text-emerald)', marginTop: 4, fontWeight: 600 }}>
                  Tap icon on left to upload your Room Photo from phone!
                </div>
              </div>
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 5 }}>
              Or choose preset badge:
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {ROOM_LOGO_PRESETS.map((preset) => (
                <button
                  type="button"
                  key={preset.id}
                  onClick={() => setNewLogoUrl(preset.id)}
                  style={{
                    padding: '5px 9px',
                    borderRadius: 12,
                    border: `1.5px solid ${newLogoUrl === preset.id ? 'var(--accent-royal)' : 'var(--border-subtle)'}`,
                    background: newLogoUrl === preset.id ? 'var(--accent-royal-soft)' : 'var(--surface-muted)',
                    color: newLogoUrl === preset.id ? 'var(--accent-royal)' : 'var(--text-ink)',
                    fontSize: 10.5,
                    fontWeight: 700,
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
            {newRoomMode === 'duo_1v1' ? (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                <input
                  className="input-sand"
                  value={newPasscode}
                  onChange={(e) => setNewPasscode(e.target.value)}
                  placeholder="Passcode (optional)"
                  maxLength={16}
                />
                <input
                  className="input-sand"
                  value={newInviteUid}
                  onChange={(e) => setNewInviteUid(e.target.value)}
                  placeholder="Invite Friend UID (optional)"
                  maxLength={24}
                />
              </div>
            ) : null}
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
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--surface-muted)',
                  color: 'var(--text-ink)',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button type="submit" disabled={creatingRoom} className="royal-btn ap-tap" style={{ flex: 1 }}>
                {creatingRoom ? 'Launching...' : 'Go Live'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {lanModalVisible ? (
        <div className="modal-backdrop" onClick={() => setLanModalVisible(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px', color: 'var(--text-ink)' }}>📶 Multi-User Wi-Fi Server Link</h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 10px' }}>
              For <strong>Live Voice Chat &amp; Mic Permission</strong> on a 2nd phone over the same Wi-Fi, open the <strong>HTTPS</strong> link below (tap Advanced → Proceed once):
            </p>
            {lanHttpsUrls.map((url) => (
              <div
                key={url}
                style={{
                  background: 'rgba(16, 185, 129, 0.12)',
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
                <code style={{ fontSize: 12, fontWeight: 800, wordBreak: 'break-all', color: 'var(--text-emerald)' }}>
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
                  background: 'var(--surface-muted)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 12,
                  padding: '8px 10px',
                  marginBottom: 8,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <code style={{ fontSize: 12, fontWeight: 700, wordBreak: 'break-all', color: 'var(--text-ink)' }}>{url}</code>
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
            <div style={{ fontSize: 11, color: 'var(--text-emerald)', lineHeight: 1.45, marginTop: 6 }}>
              💡 Note: Plain HTTP LAN links work for chat/gifts/games, while <strong>HTTPS (:4443)</strong> enables the Microphone Permission popup on all phones on Wi-Fi!
            </div>
            <button
              onClick={() => setLanModalVisible(false)}
              className="royal-btn"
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

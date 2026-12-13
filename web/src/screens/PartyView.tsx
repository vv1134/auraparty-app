import { useCallback, useEffect, useState } from 'react';
import { BarChart2, CheckSquare, Plus, Share2 } from 'lucide-react';
import { apiRequest } from '../api';
import { OrnateHeader } from '../components/OrnateHeader';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { LiveStageCanvas } from '../components/LiveStageCanvas';
import { AuraIcon, AuraIconName } from '../components/icons/AuraSvgIcons';
import { RoomRow, UserProfile } from '../types';

interface PartyViewProps {
  user: UserProfile;
  onRefreshUser: () => void;
  onOpenRoom: (roomId: string) => void;
  onOpenRankings: (tab: 'gift' | 'cp' | 'family') => void;
  onOpenGames?: (gameId?: string) => void;
  onOpenStore?: () => void;
  onOpenAgency?: () => void;
  onOpenFreeCoins?: () => void;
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
  onToast,
}: PartyViewProps) {
  const [headerTab, setHeaderTab] = useState<'mine' | 'party' | 'events'>('party');
  const [filterPill, setFilterPill] = useState<'popular' | 'new'>('popular');
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [createVisible, setCreateVisible] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAnnouncement, setNewAnnouncement] = useState('');
  const [checkinVisible, setCheckinVisible] = useState(false);
  const [checkedInToday, setCheckedInToday] = useState(false);
  const [lanModalVisible, setLanModalVisible] = useState(false);
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [lanHttpsUrls, setLanHttpsUrls] = useState<string[]>([]);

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

      <div className="scroll-area" style={{ position: 'relative', zIndex: 1, padding: '12px 12px 84px' }}>
        {/* Hero Treasure Chest Banner + Wallet Under Integration Free Coins CTA */}
        <button
          onClick={() => onOpenFreeCoins?.()}
          className="shimmer-card"
          style={{
            width: '100%',
            backgroundImage: "linear-gradient(90deg, rgba(10,12,28,0.88) 0%, rgba(16,24,48,0.45) 60%, rgba(10,12,28,0.75) 100%), url('/assets/art/banner_treasure.jpg')",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            borderRadius: 16,
            padding: '12px 14px',
            border: '1.5px solid var(--gold-primary)',
            color: '#fff',
            textAlign: 'left',
            marginBottom: 12,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
          }}
        >
          <div>
            <div style={{ fontSize: 10, fontWeight: 900, color: '#34d399', letterSpacing: 0.4 }}>
              🚧 WALLET UNDER INTEGRATION
            </div>
            <div style={{ fontSize: 15, fontWeight: 900, color: 'var(--gold-light)', marginTop: 2 }}>
              Use Free Fun Coins to Play & Gift!
            </div>
            <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>
              Tap to Claim +50,000 Free Coins • Balance: 🪙 {user.coinBalance.toLocaleString()}
            </div>
          </div>
          <span className="gold-btn" style={{ padding: '6px 12px', fontSize: 11 }}>
            Claim 🎁
          </span>
        </button>

        {/* 3 Ranking Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 10 }}>
          {[
            { key: 'gift', title: 'Gift Ranking', icon: 'crown' as AuraIconName, sub: 'Top Creators', bg: 'linear-gradient(135deg,#f2593f,#8a1812)' },
            { key: 'cp', title: 'CP Ranking', icon: 'relationship' as AuraIconName, sub: 'Level Leaders', bg: 'linear-gradient(135deg,#9333ea,#4c1d95)' },
            { key: 'family', title: 'Family', icon: 'palace' as AuraIconName, sub: 'Top Rooms', bg: 'linear-gradient(135deg,#2563eb,#172554)' },
          ].map((c) => (
            <button
              key={c.key}
              onClick={() => onOpenRankings(c.key as any)}
              className="shimmer-card"
              style={{
                background: c.bg,
                borderRadius: 14,
                padding: '10px 6px',
                border: '1.5px solid var(--gold-primary)',
                color: '#fff',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 12, marginBottom: 4 }}>{c.title}</div>
              <AuraIcon name={c.icon} size={32} />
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
              background: 'linear-gradient(135deg, #0284c7, #1e3a8a)',
              borderRadius: 12,
              border: '1px solid #38bdf8',
              padding: '8px 6px',
              color: '#fff',
              fontSize: 11,
              fontWeight: 900,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
            }}
          >
            <AuraIcon name="gamepad" size={18} /> 9 Games
          </button>
          <button
            onClick={() => onOpenStore?.()}
            className="shimmer-card"
            style={{
              background: 'linear-gradient(135deg, #0e583c, #042116)',
              borderRadius: 12,
              border: '1px solid var(--gold-primary)',
              padding: '8px 6px',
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
            <AuraIcon name="store" size={18} /> Props Store
          </button>
          <button
            onClick={() => onOpenAgency?.()}
            className="shimmer-card"
            style={{
              background: 'linear-gradient(135deg, #6d28d9, #3b0764)',
              borderRadius: 12,
              border: '1px solid #c084fc',
              padding: '8px 6px',
              color: '#fff',
              fontSize: 11,
              fontWeight: 900,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
            }}
          >
            <AuraIcon name="lion" size={18} /> Pariwar 7150
          </button>
        </div>

        {/* Popular / New Filter Pills */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
          {[
            { key: 'popular', label: '🔥 Popular' },
            { key: 'new', label: '✨ New' },
          ].map((p) => {
            const active = filterPill === p.key;
            return (
              <button
                key={p.key}
                onClick={() => setFilterPill(p.key as any)}
                style={{
                  padding: '7px 16px',
                  borderRadius: 18,
                  border: `1px solid ${active ? '#2ec96b' : 'var(--gold-border)'}`,
                  background: active
                    ? 'linear-gradient(135deg, #27b85c 0%, #12853e 100%)'
                    : 'rgba(255,255,255,0.08)',
                  color: active ? '#fff' : '#cbd5e1',
                  fontWeight: active ? 800 : 700,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* 2 Featured Spotlight Room Cards */}
        {featuredRooms.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
            {featuredRooms.map((room, idx) => (
              <button
                key={room.id}
                onClick={() => onOpenRoom(room.id)}
                style={{
                  position: 'relative',
                  borderRadius: 16,
                  padding: 10,
                  border: '2px solid var(--gold-primary)',
                  background:
                    idx === 0
                      ? 'linear-gradient(135deg, #25a852 0%, #0b5c29 100%)'
                      : 'linear-gradient(135deg, #5fb8ff 0%, #2463b8 100%)',
                  color: '#fff',
                  textAlign: 'left',
                  cursor: 'pointer',
                  minHeight: 136,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <span
                  style={{
                    position: 'absolute',
                    top: -8,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    background: 'var(--gold-primary)',
                    border: '1.5px solid #fff',
                    color: 'var(--text-dark)',
                    fontWeight: 900,
                    fontSize: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {idx + 1}
                </span>
                <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--gold-light)', textAlign: 'center', marginTop: 8 }}>
                  {idx === 0 ? 'Recommended Room' : 'Trending Live'}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', margin: '4px 0' }}>
                  <AvatarDisplay avatarUrl={room.host_avatar} size={46} fallback="🎙️" />
                </div>
                <div style={{ fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  🇮🇳 {room.title}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginTop: 4 }}>
                  <span>{room.host_name}</span>
                  <span style={{ color: 'var(--gold-light)', fontWeight: 800 }}>📊 {room.member_count}</span>
                </div>
              </button>
            ))}
          </div>
        ) : null}

        {/* Room Rows */}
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
                width: 66,
                height: 66,
                borderRadius: 12,
                background: 'var(--sandstone)',
                border: '1.5px solid var(--gold-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              <AvatarDisplay avatarUrl={room.host_avatar} size={56} fallback="🎧" />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                🇮🇳 {room.title}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                Host: {room.host_name}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                <span
                  style={{
                    background: 'linear-gradient(135deg,#25c961,#0e853a)',
                    color: '#fff',
                    fontSize: 10,
                    fontWeight: 800,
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
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: 10,
                  }}
                >
                  🎮 Quiz • TTT
                </span>
                <span
                  style={{
                    marginLeft: 'auto',
                    background: 'var(--sandstone-muted)',
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: 10,
                  }}
                >
                  📊 {room.member_count}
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
      </div>

      <button className="floating-gift" onClick={() => setCheckinVisible(true)}>
        <AuraIcon name="gift" size={34} />
        <span className="receive-pill">receive</span>
      </button>

      {createVisible ? (
        <div className="modal-backdrop" onClick={() => setCreateVisible(false)}>
          <form className="modal-card" onSubmit={handleCreateRoom} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 12px', fontSize: 17 }}>🎙 Create Live Chatroom</h3>
            <input
              className="input-sand"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Room Title (e.g. Evening Music & Quiz)"
              style={{ marginBottom: 10 }}
              required
            />
            <input
              className="input-sand"
              value={newAnnouncement}
              onChange={(e) => setNewAnnouncement(e.target.value)}
              placeholder="Room Announcement (optional)"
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
    </div>
  );
}

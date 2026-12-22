import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, ImagePlus, MessageCircle, Settings, Users } from 'lucide-react';
import { apiRequest, resolveMediaUrl } from '../api';
import { resizeImageToDataUrl } from '../utils/imageResize';
import { OrnateHeader } from '../components/OrnateHeader';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { VipName } from '../components/VipName';
import { PullToRefresh } from '../components/PullToRefresh';
import { LiveStageCanvas } from '../components/LiveStageCanvas';
import { ErrorRetryCard, ListRowsSkeleton } from '../components/AppSkeleton';
import { AuraIcon } from '../components/icons/AuraSvgIcons';
import { UserProfile } from '../types';
import { getNotifyPrefs, NotifyPrefs, saveNotifyPrefs } from '../utils/soundFx';

interface NoticeRow {
  id: string;
  title: string;
  body: string;
  category: string;
  action_route?: string;
  is_read: number;
  created_at: string;
}

interface LedgerRow {
  id: string;
  currency: string;
  delta: number;
  tx_type: string;
  note: string;
}

interface FriendRow {
  id: string;
  uid: string;
  name: string;
  avatar_url: string;
  vip_level: number;
  user_level: number;
}

interface DmRow {
  id: string;
  sender_id: string;
  content: string;
  image_url?: string;
}

interface ConversationRow {
  peer_id: string;
  peer_uid: string;
  peer_name: string;
  peer_avatar: string;
  peer_vip: number;
  peer_level: number;
  last_content: string;
  last_at: string;
  unread_count: number;
}

interface MessagesViewProps {
  user: UserProfile;
  onNavigate?: (route: string) => void;
  onOpenProfile?: (userIdOrUid: string) => void;
  onStartChat?: (peer: {
    id: string;
    uid?: string;
    name: string;
    avatarUrl?: string;
    vipLevel?: number;
    userLevel?: number;
  }) => void;
}

const NOTICE_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'gift_received', label: 'Gifts' },
  { id: 'game_reward', label: 'Games' },
  { id: 'agency', label: 'Agency' },
  { id: 'notice', label: 'System' },
];

export function MessagesView({ user, onNavigate, onOpenProfile, onStartChat }: MessagesViewProps) {
  const [tab, setTab] = useState<'message' | 'friends'>('message');
  const [notices, setNotices] = useState<NoticeRow[]>([]);
  const [records, setRecords] = useState<LedgerRow[]>([]);
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [inboxError, setInboxError] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [expanded, setExpanded] = useState<'notice' | 'records' | null>('notice');
  const [activePeer, setActivePeer] = useState<FriendRow | null>(null);
  const [dmMessages, setDmMessages] = useState<DmRow[]>([]);
  const [dmText, setDmText] = useState('');
  const [dmPhoto, setDmPhoto] = useState('');
  const [showPrefs, setShowPrefs] = useState(false);
  const [prefs, setPrefs] = useState<NotifyPrefs>(getNotifyPrefs());

  const loadSummary = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) {
      setLoadingInbox((prev) => prev || (notices.length === 0 && conversations.length === 0 && friends.length === 0));
    }
    setInboxError('');
    try {
      const res = await apiRequest<{
        notices: NoticeRow[];
        rewardRecords: LedgerRow[];
        friends: FriendRow[];
        conversations?: ConversationRow[];
      }>('/api/messages/summary');
      setNotices(res.notices);
      setRecords(res.rewardRecords);
      setFriends(res.friends);
      setConversations(res.conversations || []);
    } catch (err: any) {
      setInboxError(err?.message || 'Unable to load inbox');
    } finally {
      setLoadingInbox(false);
    }
  }, [notices.length, conversations.length, friends.length]);

  useEffect(() => {
    loadSummary().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onIncomingDm = () => {
      loadSummary({ silent: true }).catch(() => {});
    };
    window.addEventListener('auraparty-dm', onIncomingDm);
    return () => window.removeEventListener('auraparty-dm', onIncomingDm);
  }, [loadSummary]);

  const markNoticeRead = async (notice: NoticeRow) => {
    if (!notice.is_read) {
      await apiRequest(`/api/messages/notices/${notice.id}/read`, { method: 'PATCH' }).catch(() => {});
      setNotices((prev) => prev.map((n) => (n.id === notice.id ? { ...n, is_read: 1 } : n)));
    }
    if (notice.action_route && onNavigate) {
      onNavigate(notice.action_route);
    }
  };

  const markAllRead = async () => {
    await apiRequest('/api/messages/notices/read-all', { method: 'POST' }).catch(() => {});
    setNotices((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
  };

  const updatePref = (key: keyof NotifyPrefs) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    saveNotifyPrefs(next);
  };

  const openChatWithPeer = async (peer: FriendRow) => {
    if (onStartChat) {
      onStartChat({
        id: peer.id,
        uid: peer.uid,
        name: peer.name,
        avatarUrl: peer.avatar_url,
        vipLevel: peer.vip_level,
        userLevel: peer.user_level,
      });
      return;
    }
    setActivePeer(peer);
    const res = await apiRequest<{ messages: DmRow[] }>(`/api/messages/dm/${peer.id}`);
    setDmMessages(res.messages);
  };

  const sendDm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeer || (!dmText.trim() && !dmPhoto)) return;
    const res = await apiRequest<{ message: DmRow }>('/api/messages/dm', {
      method: 'POST',
      body: { receiverId: activePeer.id, content: dmText.trim(), imageDataUrl: dmPhoto || undefined },
    });
    setDmMessages((prev) => [...prev, res.message]);
    setDmText('');
    setDmPhoto('');
  };

  const handlePickDmPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setDmPhoto(await resizeImageToDataUrl(file));
    } catch {
      // ignore invalid image
    }
  };

  const unreadNotices = notices.filter((n) => !n.is_read);
  const visibleNotices =
    filterCat === 'all' ? notices : notices.filter((n) => (n.category || 'notice') === filterCat);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', color: '#fff', position: 'relative' }}>
      <LiveStageCanvas variant="cosmic" density={16} />
      <OrnateHeader
        tabs={[
          { key: 'message', label: 'Message', badgeDot: unreadNotices.length > 0 },
          { key: 'friends', label: 'Friends' },
        ]}
        activeTab={tab}
        onTabChange={(k) => setTab(k as any)}
        rightElement={
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="icon-btn-circle" onClick={() => setShowPrefs(true)} title="Notification Settings">
              <Settings size={14} />
            </button>
            <button className="icon-btn-circle" onClick={() => loadSummary({ silent: true })} title="Refresh">
              <MessageCircle size={15} />
            </button>
          </div>
        }
      />

      <PullToRefresh onRefresh={() => loadSummary({ silent: true })} style={{ padding: '12px 12px 84px', position: 'relative', zIndex: 1 }}>
        <div
          className="shimmer-card"
          style={{
            background: 'linear-gradient(125deg, rgba(76, 29, 149, 0.78) 0%, rgba(147, 51, 234, 0.45) 55%, rgba(219, 39, 119, 0.38) 100%)',
            borderRadius: 16,
            padding: '13px 14px',
            textAlign: 'center',
            border: '1px solid rgba(245, 194, 66, 0.35)',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
            marginBottom: 14,
          }}
        >
          <div style={{ color: 'var(--gold-light)', fontWeight: 700, fontSize: 15, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
            <AuraIcon name="bell" size={18} />
            <span>Inbox &amp; Live Alerts</span>
          </div>
          <div style={{ color: '#e9d5ff', fontSize: 11, marginTop: 3 }}>
            Gift Alerts, Lucky Bags, Game Wins &amp; Direct Messages
          </div>
        </div>

        {loadingInbox && notices.length === 0 && conversations.length === 0 && friends.length === 0 ? (
          <ListRowsSkeleton rows={5} />
        ) : inboxError && notices.length === 0 && friends.length === 0 ? (
          <ErrorRetryCard
            title="Couldn't load inbox"
            message={inboxError}
            onRetry={() => {
              setLoadingInbox(true);
              loadSummary();
            }}
          />
        ) : tab === 'message' ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
                {NOTICE_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => {
                      setFilterCat(f.id);
                      setExpanded('notice');
                    }}
                    style={{
                      flexShrink: 0,
                      padding: '4px 10px',
                      borderRadius: 14,
                      border: `1px solid ${filterCat === f.id ? 'var(--emerald-mid)' : 'var(--divider)'}`,
                      background: filterCat === f.id ? 'var(--emerald-mid)' : 'rgba(255,255,255,0.08)',
                      color: filterCat === f.id ? '#fff' : '#cbd5e1',
                      fontSize: 11,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              {unreadNotices.length > 0 ? (
                <button
                  onClick={markAllRead}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--emerald-mid)',
                    fontSize: 11,
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <CheckCheck size={14} /> Read all
                </button>
              ) : null}
            </div>

            <button
              onClick={() => setExpanded(expanded === 'notice' ? null : 'notice')}
              style={rowBtnStyle}
            >
              <div style={greenIconStyle}>
                <Bell size={22} color="#fff" />
                {unreadNotices.length > 0 ? <span style={badgeStyle}>{unreadNotices.length}</span> : null}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 16, fontWeight: 800 }}>Notifications</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {notices[0]?.title || 'System notifications, Lucky Bags & Gift Alerts'}
                </div>
              </div>
              <span style={{ fontSize: 20, color: 'var(--text-muted)' }}>
                {expanded === 'notice' ? '⌄' : '›'}
              </span>
            </button>

            {expanded === 'notice' ? (
              <div style={{ padding: '8px 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {visibleNotices.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: 14 }}>
                    No notifications in this category yet.
                  </div>
                ) : (
                  visibleNotices.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => markNoticeRead(n)}
                      style={{
                        background: n.is_read ? 'rgba(255,255,255,0.05)' : 'rgba(245,194,66,0.12)',
                        borderRadius: 12,
                        padding: 10,
                        border: `1px solid ${n.is_read ? 'rgba(255,255,255,0.1)' : 'var(--gold-primary)'}`,
                        textAlign: 'left',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 8,
                        alignItems: 'center',
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>
                          {!n.is_read ? '🟢 ' : ''}
                          {n.title}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{n.body}</div>
                      </div>
                      {n.action_route ? (
                        <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--emerald-mid)' }}>Open ›</span>
                      ) : null}
                    </button>
                  ))
                )}
              </div>
            ) : null}

            <button
              onClick={() => setExpanded(expanded === 'records' ? null : 'records')}
              style={rowBtnStyle}
            >
              <div style={greenIconStyle}>
                <Bell size={18} color="#fff" />
                {records.length > 0 ? <span style={badgeStyle}>{records.length}</span> : null}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 16, fontWeight: 800 }}>Reward & Ledger Records</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {records[0]?.note || 'Your verified Coin, Diamond & Gem ledger'}
                </div>
              </div>
              <span style={{ fontSize: 20, color: 'var(--text-muted)' }}>
                {expanded === 'records' ? '⌄' : '›'}
              </span>
            </button>

            {conversations.length > 0 ? (
              <div style={{ marginTop: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--gold-light)', marginBottom: 8 }}>
                  Direct Messages ({conversations.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {conversations.map((c) => (
                    <div
                      key={c.peer_id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        background: 'rgba(255,255,255,0.06)',
                        borderRadius: 14,
                        padding: '9px 12px',
                        border: '1px solid rgba(255,255,255,0.1)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile?.(c.peer_id)}
                        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', flexShrink: 0 }}
                      >
                        <AvatarDisplay avatarUrl={c.peer_avatar} size={42} userLevel={c.peer_level} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openChatWithPeer({
                            id: c.peer_id,
                            uid: c.peer_uid,
                            name: c.peer_name,
                            avatar_url: c.peer_avatar,
                            vip_level: c.peer_vip,
                            user_level: c.peer_level,
                          })
                        }
                        style={{ flex: 1, minWidth: 0, background: 'none', border: 'none', textAlign: 'left', color: '#fff', padding: 0, cursor: 'pointer' }}
                      >
                        <div style={{ fontSize: 14, fontWeight: 800 }}>
                          <VipName name={c.peer_name} vipLevel={c.peer_vip} uid={c.peer_uid} />
                        </div>
                        <div style={{ fontSize: 11, color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {c.last_content}
                        </div>
                      </button>
                      {c.unread_count > 0 ? <span style={badgeStyle}>{c.unread_count}</span> : null}
                      <button
                        type="button"
                        onClick={() =>
                          openChatWithPeer({
                            id: c.peer_id,
                            uid: c.peer_uid,
                            name: c.peer_name,
                            avatar_url: c.peer_avatar,
                            vip_level: c.peer_vip,
                            user_level: c.peer_level,
                          })
                        }
                        className="gold-btn"
                        style={{ padding: '4px 10px', fontSize: 11 }}
                      >
                        Chat
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {expanded === 'records' ? (
              <div style={{ padding: '8px 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {records.map((r) => (
                  <div
                    key={r.id}
                    style={{
                      background: 'var(--sandstone)',
                      borderRadius: 12,
                      padding: 10,
                      border: '1px solid var(--divider)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 800 }}>
                      <span>{r.tx_type}</span>
                      <span style={{ color: r.delta >= 0 ? 'var(--emerald-mid)' : 'var(--danger)' }}>
                        {r.delta >= 0 ? `+${r.delta}` : r.delta} {r.currency}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{r.note}</div>
                  </div>
                ))}
              </div>
            ) : null}
          </>
        ) : friends.length === 0 ? (
          <div className="card-white ap-page-enter" style={{ textAlign: 'center', padding: 24 }}>
            <div style={{ display: 'inline-flex', padding: 12, borderRadius: '50%', background: 'rgba(147,51,234,0.2)', color: '#d8b4fe' }}>
              <Users size={26} />
            </div>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: '#fff', marginTop: 8 }}>
              No Friends Added Yet
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
              Follow users in Party Rooms or Discover to message them directly!
            </div>
          </div>
        ) : (
          friends.map((f) => (
            <div key={f.id} style={rowBtnStyle}>
              <button
                type="button"
                onClick={() => onOpenProfile?.(f.id)}
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: '50%',
                  background: 'var(--sandstone)',
                  border: '1.5px solid var(--gold-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  flexShrink: 0,
                  padding: 0,
                  cursor: 'pointer',
                }}
              >
                <AvatarDisplay avatarUrl={f.avatar_url} size={48} fallback="🌟" userLevel={f.user_level} />
              </button>
              <button
                type="button"
                onClick={() => onOpenProfile?.(f.id)}
                style={{ flex: 1, background: 'none', border: 'none', textAlign: 'left', color: 'inherit', padding: 0, cursor: 'pointer' }}
              >
                <div style={{ fontSize: 15.5, fontWeight: 700 }}>
                  <VipName name={f.name} vipLevel={f.vip_level} uid={f.uid} />
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  UID: {f.uid} • Lv.{f.user_level} • VIP {f.vip_level}
                </div>
              </button>
              <button
                type="button"
                onClick={() => openChatWithPeer(f)}
                className="ap-tap"
                style={{
                  background: 'var(--gold-primary)',
                  border: '1px solid rgba(255,255,255,0.65)',
                  borderRadius: 16,
                  padding: '6px 13px',
                  fontSize: 12,
                  fontWeight: 800,
                  color: '#2b1b06',
                  cursor: 'pointer',
                }}
              >
                Chat
              </button>
            </div>
          ))
        )}
      </PullToRefresh>

      {/* Notification Preferences Modal */}
      {showPrefs ? (
        <div className="modal-backdrop" onClick={() => setShowPrefs(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 12px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
              <AuraIcon name="bell" size={19} />
              <span>Notification Preferences</span>
            </h3>
            {[
              { key: 'banners', label: 'Floating Top Banners (Lucky Bag & Gifts)' },
              { key: 'bigWins', label: 'Global Game Jackpot Announcements' },
              { key: 'push', label: 'System Notification Bar Alerts' },
              { key: 'sound', label: 'Notification & Gift Fanfare Sounds' },
            ].map((item) => {
              const checked = prefs[item.key as keyof NotifyPrefs];
              return (
                <div
                  key={item.key}
                  onClick={() => updatePref(item.key as keyof NotifyPrefs)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    padding: '11px 0',
                    borderBottom: '1px solid var(--divider)',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <span>{item.label}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    data-checked={checked ? 'true' : 'false'}
                    className="ap-switch"
                    onClick={(e) => {
                      e.stopPropagation();
                      updatePref(item.key as keyof NotifyPrefs);
                    }}
                  >
                    <span className="ap-switch-thumb" />
                  </button>
                </div>
              );
            })}
            <button onClick={() => setShowPrefs(false)} className="gold-btn ap-tap" style={{ width: '100%', marginTop: 14 }}>
              Done
            </button>
          </div>
        </div>
      ) : null}

      {activePeer ? (
        <div className="modal-backdrop bottom" onClick={() => setActivePeer(null)}>
          <div
            className="modal-sheet"
            style={{ background: '#0b0f22', color: '#fff', height: '72vh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: 10,
                borderBottom: '1px solid var(--divider)',
              }}
            >
              <strong style={{ fontSize: 17 }}>
                {activePeer.name}
              </strong>
              <button
                onClick={() => setActivePeer(null)}
                style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <div className="scroll-area" style={{ padding: '12px 0' }}>
              {dmMessages.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: 24, fontSize: 13 }}>
                  Start a conversation with {activePeer.name}!
                </div>
              ) : (
                dmMessages.map((m) => {
                  const mine = m.sender_id === user.id;
                  return (
                    <div
                      key={m.id}
                      style={{
                        display: 'flex',
                        justifyContent: mine ? 'flex-end' : 'flex-start',
                        marginBottom: 8,
                      }}
                    >
                      <div
                        style={{
                          padding: '8px 12px',
                          borderRadius: 14,
                          maxWidth: '80%',
                          background: mine ? 'var(--emerald-mid)' : 'rgba(255,255,255,0.1)',
                          color: '#fff',
                          fontSize: 13,
                        }}
                      >
                        {m.image_url ? (
                          <img
                            src={resolveMediaUrl(m.image_url)}
                            alt="Photo"
                            style={{ maxWidth: 190, maxHeight: 200, borderRadius: 10, display: 'block', marginBottom: m.content ? 6 : 0 }}
                          />
                        ) : null}
                        {m.content}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {dmPhoto ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <img src={dmPhoto} alt="Preview" style={{ width: 44, height: 44, borderRadius: 8, objectFit: 'cover', border: '1px solid #fde047' }} />
                <button type="button" onClick={() => setDmPhoto('')} style={{ border: 'none', background: 'rgba(239,68,68,0.8)', color: '#fff', borderRadius: 8, padding: '2px 7px', fontSize: 11, cursor: 'pointer' }}>
                  Remove
                </button>
              </div>
            ) : null}

            <form onSubmit={sendDm} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.12)',
                  border: '1px solid rgba(250,204,21,0.45)',
                  color: '#fde047',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
                title="Send Photo"
              >
                <ImagePlus size={18} />
                <input type="file" accept="image/*" onChange={handlePickDmPhoto} style={{ display: 'none' }} />
              </label>
              <input
                className="input-sand"
                value={dmText}
                onChange={(e) => setDmText(e.target.value)}
                placeholder="Type message..."
              />
              <button type="submit" className="emerald-btn">
                Send
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const rowBtnStyle: React.CSSProperties = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  padding: '12px 0',
  background: 'none',
  border: 'none',
  borderBottom: '1px solid var(--divider)',
  textAlign: 'left',
  cursor: 'pointer',
};

const greenIconStyle: React.CSSProperties = {
  width: 46,
  height: 46,
  borderRadius: '50%',
  background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.3), rgba(147, 51, 234, 0.35))',
  border: '1px solid rgba(110, 231, 183, 0.42)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 20,
  position: 'relative',
  flexShrink: 0,
};

const badgeStyle: React.CSSProperties = {
  position: 'absolute',
  top: -3,
  right: -3,
  background: 'var(--danger)',
  color: '#fff',
  fontSize: 10,
  fontWeight: 800,
  padding: '2px 6px',
  borderRadius: 999,
};

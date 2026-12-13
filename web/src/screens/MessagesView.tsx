import { useCallback, useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { apiRequest } from '../api';
import { OrnateHeader } from '../components/OrnateHeader';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { UserProfile } from '../types';

interface NoticeRow {
  id: string;
  title: string;
  body: string;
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
}

export function MessagesView({ user }: { user: UserProfile }) {
  const [tab, setTab] = useState<'message' | 'friends'>('message');
  const [notices, setNotices] = useState<NoticeRow[]>([]);
  const [records, setRecords] = useState<LedgerRow[]>([]);
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [expanded, setExpanded] = useState<'notice' | 'records' | null>('notice');
  const [activePeer, setActivePeer] = useState<FriendRow | null>(null);
  const [dmMessages, setDmMessages] = useState<DmRow[]>([]);
  const [dmText, setDmText] = useState('');

  const loadSummary = useCallback(async () => {
    const res = await apiRequest<{
      notices: NoticeRow[];
      rewardRecords: LedgerRow[];
      friends: FriendRow[];
    }>('/api/messages/summary');
    setNotices(res.notices);
    setRecords(res.rewardRecords);
    setFriends(res.friends);
  }, []);

  useEffect(() => {
    loadSummary().catch(() => {});
  }, [loadSummary]);

  const openChatWithPeer = async (peer: FriendRow) => {
    setActivePeer(peer);
    const res = await apiRequest<{ messages: DmRow[] }>(`/api/messages/dm/${peer.id}`);
    setDmMessages(res.messages);
  };

  const sendDm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeer || !dmText.trim()) return;
    const res = await apiRequest<{ message: DmRow }>('/api/messages/dm', {
      method: 'POST',
      body: { receiverId: activePeer.id, content: dmText.trim() },
    });
    setDmMessages((prev) => [...prev, res.message]);
    setDmText('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#fff' }}>
      <OrnateHeader
        tabs={[
          { key: 'message', label: 'Message' },
          { key: 'friends', label: 'Friends' },
        ]}
        activeTab={tab}
        onTabChange={(k) => setTab(k as any)}
        rightElement={
          <button className="icon-btn-circle" onClick={loadSummary}>
            <MessageCircle size={15} />
          </button>
        }
      />

      <div className="scroll-area" style={{ padding: '12px 12px 84px' }}>
        <div
          style={{
            background: 'linear-gradient(90deg, #5c2808 0%, #a35114 50%, #5c2808 100%)',
            borderRadius: 14,
            padding: 14,
            textAlign: 'center',
            border: '1.5px solid var(--gold-primary)',
            marginBottom: 14,
          }}
        >
          <div style={{ color: 'var(--gold-light)', fontWeight: 900, fontSize: 16 }}>
            🏆 वार्षिक प्रायोजक • Creator Celebration 🏆
          </div>
          <div style={{ color: '#ffe3b3', fontSize: 11, marginTop: 3 }}>
            Transparent Rewards & Verified Ledger Records
          </div>
        </div>

        {tab === 'message' ? (
          <>
            <button
              onClick={() => setExpanded(expanded === 'notice' ? null : 'notice')}
              style={rowBtnStyle}
            >
              <div style={greenIconStyle}>
                <span>🔔</span>
                {notices.length > 0 ? <span style={badgeStyle}>{notices.length}</span> : null}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 16, fontWeight: 800 }}>Notice</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {notices[0]?.title || 'System notifications & safety updates'}
                </div>
              </div>
              <span style={{ fontSize: 20, color: 'var(--text-muted)' }}>
                {expanded === 'notice' ? '⌄' : '›'}
              </span>
            </button>

            {expanded === 'notice' ? (
              <div style={{ padding: '8px 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {notices.map((n) => (
                  <div
                    key={n.id}
                    style={{
                      background: 'var(--sandstone)',
                      borderRadius: 12,
                      padding: 10,
                      border: '1px solid var(--divider)',
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 800 }}>{n.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{n.body}</div>
                  </div>
                ))}
              </div>
            ) : null}

            <button
              onClick={() => setExpanded(expanded === 'records' ? null : 'records')}
              style={rowBtnStyle}
            >
              <div style={greenIconStyle}>
                <span>🎁</span>
                {records.length > 0 ? <span style={badgeStyle}>{records.length}</span> : null}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 16, fontWeight: 800 }}>Reward Records</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {records[0]?.note || 'Your verified Coin, Diamond & Gem ledger'}
                </div>
              </div>
              <span style={{ fontSize: 20, color: 'var(--text-muted)' }}>
                {expanded === 'records' ? '⌄' : '›'}
              </span>
            </button>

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
        ) : (
          friends.map((f) => (
            <button key={f.id} onClick={() => openChatWithPeer(f)} style={rowBtnStyle}>
              <div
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
                }}
              >
                <AvatarDisplay avatarUrl={f.avatar_url} size={48} fallback="🌟" />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 800 }}>{f.name}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  UID: {f.uid} • Lv.{f.user_level} • VIP {f.vip_level}
                </div>
              </div>
              <span
                style={{
                  background: 'var(--gold-light)',
                  border: '1px solid var(--gold-rich)',
                  borderRadius: 16,
                  padding: '5px 12px',
                  fontSize: 12,
                  fontWeight: 800,
                }}
              >
                Chat
              </span>
            </button>
          ))
        )}
      </div>

      {activePeer ? (
        <div className="modal-backdrop bottom" onClick={() => setActivePeer(null)}>
          <div
            className="modal-sheet"
            style={{ background: '#fff', height: '72vh', display: 'flex', flexDirection: 'column' }}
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
                {activePeer.avatar_url} {activePeer.name}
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
                          background: mine ? 'var(--emerald-mid)' : 'var(--sandstone)',
                          color: mine ? '#fff' : 'var(--text-dark)',
                          fontSize: 13,
                        }}
                      >
                        {m.content}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={sendDm} style={{ display: 'flex', gap: 8 }}>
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
  width: 48,
  height: 48,
  borderRadius: '50%',
  background: 'var(--emerald-bright)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 22,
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

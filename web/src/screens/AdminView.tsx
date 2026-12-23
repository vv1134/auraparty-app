import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { OrnateHeader } from '../components/OrnateHeader';
import { ErrorRetryCard, ListRowsSkeleton } from '../components/AppSkeleton';
import { BadgeChip } from '../components/badges/BadgeChip';
import { UserProfile } from '../types';

interface AdminViewProps {
  currentUser: UserProfile;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export function AdminView({ currentUser, onBack, onToast }: AdminViewProps) {
  const [tab, setTab] = useState<'overview' | 'users' | 'badges' | 'ledger' | 'revenue' | 'team' | 'payouts'>('overview');
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [users, setUsers] = useState<any[]>([]);
  const [badgeApps, setBadgeApps] = useState<any[]>([]);
  const [badgeCatalog, setBadgeCatalog] = useState<any[]>([]);
  const [auditLedger, setAuditLedger] = useState<{ entries: any[]; merchantTransfers: any[]; totals: any } | null>(null);
  const [grantTargetId, setGrantTargetId] = useState('');
  const [grantBadgeId, setGrantBadgeId] = useState('merchant');
  const [quickUid, setQuickUid] = useState('');
  const [quickCoins, setQuickCoins] = useState('5000');
  const [searchQuery, setSearchQuery] = useState('');
  const [payouts, setPayouts] = useState<any[]>([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [rooms, setRooms] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [revenueData, setRevenueData] = useState<{
    summary: {
      grossPaidInr: number;
      totalCommissionInr: number;
      withdrawnInr: number;
      availableInr: number;
    };
    ledger: any[];
    payouts: any[];
  } | null>(null);

  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [coinInputs, setCoinInputs] = useState<Record<string, string>>({});
  const [currencyChoice, setCurrencyChoice] = useState<Record<string, 'COIN' | 'DIAMOND'>>({});

  // Platform Withdrawal Form
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawUpi, setWithdrawUpi] = useState('');

  // Create Co-Admin Form
  const [newAdmName, setNewAdmName] = useState('');
  const [newAdmEmail, setNewAdmEmail] = useState('');
  const [newAdmPhone, setNewAdmPhone] = useState('+91');
  const [newAdmPass, setNewAdmPass] = useState('');

  const isSuperAdmin = currentUser.role === 'super_admin';

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [ov, usr, pay, ord, rms, rev, bdg, ldg] = await Promise.all([
        apiRequest<{ stats: any }>('/api/admin/overview'),
        apiRequest<{ users: any[] }>('/api/admin/users'),
        apiRequest<{ payouts: any[] }>('/api/admin/payouts'),
        apiRequest<{ orders: any[] }>('/api/admin/orders'),
        apiRequest<{ rooms: any[] }>('/api/rooms?tab=popular'),
        apiRequest<any>('/api/admin/revenue'),
        apiRequest<{ applications: any[]; catalog: any[] }>('/api/admin/badges/applications'),
        apiRequest<{ entries: any[]; merchantTransfers: any[]; totals: any }>('/api/admin/ledger'),
      ]);
      setStats(ov.stats);
      setUsers(usr.users);
      if (!grantTargetId && usr.users.length > 0) setGrantTargetId(usr.users[0].id);
      setPayouts(pay.payouts);
      setOrders(ord.orders);
      setRooms(rms.rooms);
      setRevenueData(rev);
      setBadgeApps(bdg.applications || []);
      setBadgeCatalog(bdg.catalog || []);
      setAuditLedger(ldg);
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load admin console');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [grantTargetId]);

  const handleReviewBadgeApp = async (appId: string, status: 'approved' | 'rejected') => {
    try {
      await apiRequest(`/api/admin/badges/applications/${appId}`, {
        method: 'POST',
        body: { status },
      });
      onToast(`Badge application ${status}!`);
      await loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const handleDirectBadgeGrant = async (action: 'grant' | 'revoke') => {
    if (!grantTargetId || !grantBadgeId) return;
    try {
      await apiRequest(`/api/admin/users/${grantTargetId}/badges`, {
        method: 'POST',
        body: { badgeId: grantBadgeId, action },
      });
      onToast(`Badge ${action}ed cleanly!`);
      await loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const handleCreditByUid = async (e: React.FormEvent) => {
    e.preventDefault();
    const delta = parseInt(quickCoins, 10);
    if (!quickUid.trim() || !Number.isFinite(delta) || delta === 0) {
      onToast('Enter UID & non-zero Coins');
      return;
    }
    try {
      const res = await apiRequest<{ name: string; uid: string; nextBalance: number }>('/api/admin/coins-by-uid', {
        method: 'POST',
        body: { uid: quickUid.trim(), currency: 'COIN', delta, note: 'Official Admin / Merchant Stock' },
      });
      setQuickUid('');
      onToast(`${res.name} (${res.uid}) Real Coins: ${res.nextBalance.toLocaleString()}`);
      await loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  useEffect(() => {
    loadAll().catch((err) => onToast(err.message));
  }, [loadAll, onToast]);

  const handleAiCastAction = async (action: 'start' | 'stop' | 'purge' | 'reset_coins' | 'spawn_room') => {
    if (aiBusy) return;
    setAiBusy(true);
    try {
      const res = await apiRequest<{ running: boolean; botCount: number; roomCount: number }>('/api/admin/ai-cast', {
        method: 'POST',
        body: { action },
      });
      onToast(
        action === 'purge'
          ? 'All AI Demo accounts & rooms removed cleanly'
          : action === 'stop'
          ? 'AI Demo Cast paused'
          : action === 'reset_coins'
          ? 'All AI accounts reset to 10,000 Coins'
          : action === 'spawn_room'
          ? `New AI Room launched (Total AI Rooms: ${res.roomCount})`
          : `AI Demo Cast active (${res.botCount} bots across ${res.roomCount} rooms)`
      );
      await loadAll();
    } catch (err: any) {
      onToast(err.message || 'AI Cast control failed');
    } finally {
      setAiBusy(false);
    }
  };

  const reviewKyc = async (userId: string, status: 'verified' | 'unverified') => {
    try {
      await apiRequest(`/api/admin/kyc/${userId}`, {
        method: 'POST',
        body: { status },
      });
      onToast(`KYC updated to ${status}`);
      await loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const toggleBanUser = async (userId: string, currentlyBanned: boolean) => {
    try {
      await apiRequest(`/api/admin/users/${userId}/ban`, {
        method: 'POST',
        body: { banned: !currentlyBanned },
      });
      onToast(!currentlyBanned ? 'User permanently banned' : 'User restored');
      await loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const deleteUser = async (userId: string) => {
    try {
      await apiRequest(`/api/admin/users/${userId}`, { method: 'DELETE' });
      onToast('User account deleted');
      await loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const togglePerm = async (
    userId: string,
    key: 'canChat' | 'canSpeak' | 'canGift' | 'canCreateRoom',
    currentVal: boolean
  ) => {
    try {
      await apiRequest(`/api/admin/users/${userId}/permissions`, {
        method: 'PATCH',
        body: { [key]: !currentVal },
      });
      onToast(`Permission ${key} ${!currentVal ? 'enabled' : 'disabled'}`);
      await loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const adjustUserBalance = async (userId: string, sign: 1 | -1) => {
    const raw = parseInt(coinInputs[userId] || '500', 10);
    if (!Number.isFinite(raw) || raw <= 0) {
      onToast('Enter a positive number first');
      return;
    }
    const currency = currencyChoice[userId] || 'COIN';
    const delta = raw * sign;
    try {
      await apiRequest(`/api/admin/users/${userId}/coins`, {
        method: 'POST',
        body: {
          currency,
          delta,
          note: delta > 0 ? 'Admin credit' : 'Admin deduction',
        },
      });
      onToast(`${delta > 0 ? 'Added' : 'Deducted'} ${Math.abs(delta)} ${currency}`);
      await loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const toggleAdminRole = async (userId: string, currentRole: string) => {
    const nextRole = currentRole === 'admin' ? 'user' : 'admin';
    try {
      await apiRequest(`/api/admin/users/${userId}/role`, {
        method: 'POST',
        body: { role: nextRole },
      });
      onToast(`Role updated to ${nextRole.toUpperCase()}`);
      await loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/admins', {
        method: 'POST',
        body: {
          name: newAdmName.trim(),
          email: newAdmEmail.trim(),
          phone: newAdmPhone.trim(),
          password: newAdmPass,
        },
      });
      setNewAdmName('');
      setNewAdmEmail('');
      setNewAdmPass('');
      onToast('New Co-Admin created!');
      await loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const handleWithdrawRevenue = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(withdrawAmount);
    if (!Number.isFinite(amount) || amount < 10) {
      onToast('Minimum platform withdrawal is ₹10');
      return;
    }
    try {
      const res = await apiRequest<{ payout: any; mode: string }>('/api/admin/revenue/withdraw', {
        method: 'POST',
        body: { amountInr: amount, upiId: withdrawUpi.trim() },
      });
      setWithdrawAmount('');
      onToast(`Platform payout ₹${res.payout.amount_inr} (${res.mode}) ${res.payout.status}`);
      await loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const reviewPayout = async (payoutId: string, status: 'SUCCESS' | 'FAILED') => {
    try {
      await apiRequest(`/api/admin/payouts/${payoutId}`, {
        method: 'POST',
        body: { status },
      });
      onToast(`Payout marked ${status}`);
      await loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const toggleFeatureRoom = async (roomId: string) => {
    try {
      const res = await apiRequest<{ isFeatured: boolean }>(`/api/admin/rooms/${roomId}/feature`, {
        method: 'POST',
      });
      onToast(res.isFeatured ? 'Room pinned to Spotlight ★' : 'Room unpinned');
      await loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const closeRoom = async (roomId: string) => {
    try {
      await apiRequest(`/api/admin/rooms/${roomId}`, { method: 'DELETE' });
      onToast('Room closed by Admin');
      await loadAll();
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const publishNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeBody.trim()) return;
    try {
      await apiRequest('/api/admin/notices', {
        method: 'POST',
        body: { title: noticeTitle.trim(), body: noticeBody.trim() },
      });
      setNoticeTitle('');
      setNoticeBody('');
      onToast('System notice broadcast to all users.');
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      String(u.name).toLowerCase().includes(q) ||
      String(u.email).toLowerCase().includes(q) ||
      String(u.uid).includes(q)
    );
  });

  const adminTeam = users.filter((u) => u.role === 'admin' || u.role === 'super_admin');

  if ((loading || loadError) && !stats) {
    return (
      <div data-theme="nocturne" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#090c14', color: '#f8fafc' }}>
        <OrnateHeader
          variant="emerald"
          title={isSuperAdmin ? '🛡️ Super Admin Panel' : '🛡️ Co-Admin Panel'}
          onBack={onBack}
        />
        <div className="scroll-area" style={{ padding: '12px 12px 32px' }}>
          {loading ? (
            <ListRowsSkeleton rows={6} />
          ) : (
            <ErrorRetryCard
              title="Couldn't load Admin Panel"
              message={loadError}
              onRetry={() => loadAll().catch(() => {})}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div data-theme="nocturne" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#090c14', color: '#f8fafc' }}>
      <OrnateHeader
        variant="emerald"
        title={isSuperAdmin ? '🛡️ Super Admin Panel' : '🛡️ Co-Admin Panel'}
        onBack={onBack}
      />

      <div
        style={{
          display: 'flex',
          gap: 6,
          padding: '8px 10px',
          background: 'var(--emerald-deep)',
          overflowX: 'auto',
          flexShrink: 0,
        }}
      >
        {[
          { key: 'overview', label: 'Overview' },
          { key: 'users', label: 'Users' },
          { key: 'badges', label: 'Badges & Merchants' },
          { key: 'ledger', label: 'Real-Time Audit' },
          { key: 'revenue', label: 'Earning' },
          { key: 'team', label: 'Multi-Admin' },
          { key: 'payouts', label: 'Payouts & Rooms' },
        ].map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setTab(item.key as any)}
              style={{
                flexShrink: 0,
                padding: '7px 11px',
                borderRadius: 14,
                border: 'none',
                background: active ? 'var(--gold-primary)' : 'rgba(255,255,255,0.1)',
                color: active ? 'var(--text-dark)' : '#fff',
                fontSize: 11,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="scroll-area" style={{ padding: '12px 12px 32px' }}>
        {tab === 'overview' ? (
          <>
            <div
              className="card-white"
              style={{
                marginBottom: 10,
                borderColor: stats?.dbStorage?.persistent ? '#10b981' : '#f59e0b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div>
                <div style={{ fontSize: 12, fontWeight: 900, color: stats?.dbStorage?.persistent ? '#6ee7b7' : '#fde047' }}>
                  {stats?.dbStorage?.persistent
                    ? `Cloud Database Active (${stats.dbStorage.provider})`
                    : 'Local Ephemeral Storage Only'}
                </div>
                <div style={{ fontSize: 10, color: '#cbd5e1', marginTop: 2 }}>
                  {stats?.dbStorage?.persistent
                    ? 'Users, coins, rooms & chats persist safely across all updates.'
                    : 'Add Neon PostgreSQL DATABASE_URL in Render Environment so redeploys keep all data.'}
                </div>
              </div>
              <span style={{ fontSize: 11, fontWeight: 800, color: '#fff' }}>
                SM: {stats?.totalSuperMerchants ?? 0} • M: {stats?.totalMerchants ?? 0}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
              {[
                { label: 'Users / Banned', val: `${stats?.totalUsers ?? 0} / ${stats?.bannedCount ?? 0}` },
                { label: 'Admin Team', val: stats?.adminCount ?? 1 },
                { label: 'Gross Cashfree INR', val: `₹${stats?.paidInr ?? 0}` },
                { label: 'Admin Profit (30%)', val: `₹${stats?.availablePlatformInr ?? 0}` },
              ].map((s) => (
                <div
                  key={s.label}
                  style={{
                    borderRadius: 14,
                    padding: 12,
                    border: '1px solid var(--gold-dark)',
                    background: 'linear-gradient(135deg, #ffdf6d 0%, #f5b82e 100%)',
                    color: '#231604',
                  }}
                >
                  <div style={{ fontSize: 20, fontWeight: 900 }}>{s.val}</div>
                  <div style={{ fontSize: 11, fontWeight: 700 }}>{s.label}</div>
                </div>
              ))}
            </div>

            <div
              className="card-white"
              style={{
                marginBottom: 14,
                borderColor: stats?.aiCast?.running ? '#34d399' : 'rgba(255,255,255,0.18)',
                background: 'linear-gradient(145deg, rgba(10,36,28,0.92), rgba(20,10,40,0.92))',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#fde047' }}>
                  🤖 AI Demo Cast Studio (Ad Testing)
                </div>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: stats?.aiCast?.running ? 'rgba(16,185,129,0.24)' : 'rgba(148,163,184,0.2)',
                    color: stats?.aiCast?.running ? '#6ee7b7' : '#cbd5e1',
                  }}
                >
                  {stats?.aiCast?.running ? 'LIVE RUNNING' : 'PAUSED'}
                </span>
              </div>
              <div style={{ fontSize: 11, color: '#cbd5e1', marginBottom: 10 }}>
                AI Hosts: <strong>{stats?.aiCast?.botCount ?? 0}</strong> • AI Rooms: <strong>{stats?.aiCast?.roomCount ?? 0}</strong> • Isolated from real revenue &amp; rankings.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
                <button
                  type="button"
                  disabled={aiBusy}
                  className="emerald-btn"
                  style={{ fontSize: 11.5, padding: '8px 10px' }}
                  onClick={() => handleAiCastAction(stats?.aiCast?.running ? 'stop' : 'start')}
                >
                  {stats?.aiCast?.running ? 'Pause AI Cast' : 'Start AI Cast'}
                </button>
                <button
                  type="button"
                  disabled={aiBusy}
                  className="gold-btn"
                  style={{ fontSize: 11.5, padding: '8px 10px' }}
                  onClick={() => handleAiCastAction('spawn_room')}
                >
                  + New AI Room
                </button>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => handleAiCastAction('reset_coins')}
                  style={{
                    borderRadius: 999,
                    border: '1px solid rgba(255,255,255,0.2)',
                    background: 'rgba(255,255,255,0.08)',
                    color: '#fef08a',
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '8px 10px',
                    cursor: 'pointer',
                  }}
                >
                  Reset 10K Coins
                </button>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => handleAiCastAction('purge')}
                  style={{
                    borderRadius: 999,
                    border: '1px solid rgba(248,113,113,0.5)',
                    background: 'rgba(220,38,38,0.22)',
                    color: '#fecaca',
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '8px 10px',
                    cursor: 'pointer',
                  }}
                >
                  Remove All Demo Bots
                </button>
              </div>
            </div>

            <form className="card-white" onSubmit={publishNotice} style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>
                📢 Broadcast System Notice
              </div>
              <input
                className="input-sand"
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                placeholder="Notice Title"
                style={{ marginBottom: 8 }}
                required
              />
              <textarea
                className="input-sand"
                rows={3}
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                placeholder="Announcement body for all users..."
                style={{ marginBottom: 10 }}
                required
              />
              <button type="submit" className="emerald-btn" style={{ width: '100%' }}>
                Send System Notice
              </button>
            </form>

            <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>Recent Cashfree Orders</div>
            {orders.map((o) => (
              <div
                key={o.id}
                className="card-white"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 800 }}>
                    {o.user_name} • ₹{o.amount_inr} ({o.coins_total} Coins)
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {o.order_id} • {o.payment_method}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    color: o.status === 'PAID' ? 'var(--emerald-mid)' : 'var(--gold-dark)',
                  }}
                >
                  {o.status}
                </span>
              </div>
            ))}
          </>
        ) : null}

        {tab === 'users' ? (
          <>
            <input
              className="input-sand"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="🔍 Search user by name, email, or UID..."
              style={{ marginBottom: 10 }}
            />
            {filteredUsers.map((u) => {
              const isSelfOrSuper = u.role === 'super_admin' || u.id === currentUser.id;
              return (
                <div key={u.id} className="card-white" style={{ marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 14 }}>
                      {u.name} (UID: {u.uid})
                    </strong>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: 8,
                        background:
                          u.is_banned
                            ? '#fee2e2'
                            : u.role !== 'user'
                            ? '#dcfce7'
                            : 'var(--sandstone)',
                        color: u.is_banned ? 'var(--danger)' : 'var(--emerald-deep)',
                      }}
                    >
                      {u.is_banned ? 'BANNED' : u.role.toUpperCase()}
                    </span>
                  </div>

                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                    {u.email} • 🪙 <strong>{u.coin_balance.toLocaleString()}</strong> • 💎{' '}
                    <strong>{u.diamond_balance.toLocaleString()}</strong> • KYC: {u.kyc_status.toUpperCase()}
                  </div>

                  {!isSelfOrSuper ? (
                    <>
                      {/* Permissions Toggles */}
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>
                        {(
                          [
                            ['canChat', u.can_chat, '💬 Chat'],
                            ['canSpeak', u.can_speak, '🎙️ Mic'],
                            ['canGift', u.can_gift, '🎁 Gift'],
                            ['canCreateRoom', u.can_create_room, '🏠 Room'],
                          ] as const
                        ).map(([key, val, label]) => {
                          const enabled = Boolean(val);
                          return (
                            <button
                              key={key}
                              onClick={() => togglePerm(u.id, key, enabled)}
                              style={{
                                padding: '4px 8px',
                                borderRadius: 10,
                                border: `1px solid ${enabled ? '#2ec96b' : '#f87171'}`,
                                background: enabled ? '#ecfdf5' : '#fef2f2',
                                color: enabled ? '#065f46' : '#991b1b',
                                fontSize: 10,
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              {label}: {enabled ? 'ON' : 'OFF'}
                            </button>
                          );
                        })}
                      </div>

                      {/* Coin & Diamond Increase / Deduct Controls */}
                      <div style={{ display: 'flex', gap: 5, marginTop: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <select
                          value={currencyChoice[u.id] || 'COIN'}
                          onChange={(e) =>
                            setCurrencyChoice((p) => ({
                              ...p,
                              [u.id]: e.target.value as 'COIN' | 'DIAMOND',
                            }))
                          }
                          style={{
                            padding: '6px 6px',
                            borderRadius: 10,
                            border: '1px solid var(--gold-border)',
                            background: 'var(--sandstone)',
                            fontSize: 11,
                            fontWeight: 700,
                          }}
                        >
                          <option value="COIN">Coins 🪙</option>
                          <option value="DIAMOND">Diamonds 💎</option>
                        </select>
                        <input
                          className="input-sand"
                          type="number"
                          placeholder="Amount"
                          value={coinInputs[u.id] || ''}
                          onChange={(e) => setCoinInputs((p) => ({ ...p, [u.id]: e.target.value }))}
                          style={{ width: 88, padding: '6px 8px', fontSize: 12 }}
                        />
                        <button
                          onClick={() => adjustUserBalance(u.id, 1)}
                          style={{
                            padding: '6px 9px',
                            borderRadius: 10,
                            border: 'none',
                            background: 'var(--emerald-bright)',
                            color: '#fff',
                            fontSize: 11,
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          + Add
                        </button>
                        <button
                          onClick={() => adjustUserBalance(u.id, -1)}
                          style={{
                            padding: '6px 9px',
                            borderRadius: 10,
                            border: 'none',
                            background: '#d97706',
                            color: '#fff',
                            fontSize: 11,
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          − Deduct
                        </button>
                      </div>

                      {/* KYC, Ban, Delete & Role Actions */}
                      <div style={{ display: 'flex', gap: 5, marginTop: 8, flexWrap: 'wrap' }}>
                        <button
                          onClick={() => reviewKyc(u.id, u.kyc_status === 'verified' ? 'unverified' : 'verified')}
                          style={{
                            padding: '5px 9px',
                            borderRadius: 10,
                            border: 'none',
                            background: '#0f766e',
                            color: '#fff',
                            fontSize: 11,
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          {u.kyc_status === 'verified' ? 'Reset KYC' : 'Approve KYC ✓'}
                        </button>
                        <button
                          onClick={() => toggleBanUser(u.id, Boolean(u.is_banned))}
                          style={{
                            padding: '5px 9px',
                            borderRadius: 10,
                            border: 'none',
                            background: u.is_banned ? '#2563eb' : 'var(--danger)',
                            color: '#fff',
                            fontSize: 11,
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          {u.is_banned ? 'Unban' : 'Ban 🚫'}
                        </button>
                        {isSuperAdmin ? (
                          <>
                            <button
                              onClick={() => toggleAdminRole(u.id, u.role)}
                              style={{
                                padding: '5px 9px',
                                borderRadius: 10,
                                border: 'none',
                                background: '#7c3aed',
                                color: '#fff',
                                fontSize: 11,
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              {u.role === 'admin' ? 'Remove Admin' : 'Make Admin'}
                            </button>
                            <button
                              onClick={() => deleteUser(u.id)}
                              style={{
                                padding: '5px 9px',
                                borderRadius: 10,
                                border: '1px solid var(--danger)',
                                background: '#fff',
                                color: 'var(--danger)',
                                fontSize: 11,
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              Delete
                            </button>
                          </>
                        ) : null}
                      </div>
                    </>
                  ) : null}
                </div>
              );
            })}
          </>
        ) : null}

        {tab === 'revenue' ? (
          <>
            <div
              style={{
                borderRadius: 16,
                padding: 16,
                background: 'linear-gradient(135deg, #042116 0%, #0e583c 100%)',
                border: '1.5px solid var(--gold-primary)',
                color: '#fff',
                marginBottom: 12,
              }}
            >
              <div style={{ fontSize: 12, color: 'var(--gold-light)', fontWeight: 700 }}>
                💰 Platform Commission (30% of Room Gifts)
              </div>
              <div style={{ fontSize: 30, fontWeight: 900, color: 'var(--gold-primary)', margin: '4px 0' }}>
                ₹{revenueData?.summary.availableInr ?? 0}
              </div>
              <div style={{ fontSize: 11, color: '#bde7d2' }}>
                Gross Paid Recharges: ₹{revenueData?.summary.grossPaidInr ?? 0} • Total Commission: ₹
                {revenueData?.summary.totalCommissionInr ?? 0} • Withdrawn: ₹
                {revenueData?.summary.withdrawnInr ?? 0}
              </div>
            </div>

            {isSuperAdmin ? (
              <form className="card-white" onSubmit={handleWithdrawRevenue} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 4 }}>
                  🏦 Withdraw Admin Profit (Cashfree Payouts)
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 10 }}>
                  Withdraw realized 30% platform gift commission to Owner UPI (min ₹10).
                </div>
                <input
                  className="input-sand"
                  type="number"
                  min={10}
                  step="0.01"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="Amount INR (e.g. 100)"
                  style={{ marginBottom: 8 }}
                  required
                />
                <input
                  className="input-sand"
                  value={withdrawUpi}
                  onChange={(e) => setWithdrawUpi(e.target.value)}
                  placeholder="Owner UPI ID (e.g. owner@okicici)"
                  style={{ marginBottom: 10 }}
                  required
                />
                <button type="submit" className="emerald-btn" style={{ width: '100%' }}>
                  Withdraw Platform Profit
                </button>
              </form>
            ) : (
              <div className="card-white" style={{ marginBottom: 14, fontSize: 12, color: 'var(--text-muted)' }}>
                Only Super Admin can initiate Platform Profit withdrawals.
              </div>
            )}

            <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 8 }}>Admin Withdrawals</div>
            {(revenueData?.payouts || []).map((ap) => (
              <div
                key={ap.id}
                className="card-white"
                style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 800 }}>
                    ₹{ap.amount_inr} → {ap.upi_id}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {ap.admin_name} • {ap.transfer_id}
                  </div>
                </div>
                <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--emerald-mid)' }}>
                  {ap.status}
                </span>
              </div>
            ))}

            <div style={{ fontSize: 14, fontWeight: 800, margin: '12px 0 8px' }}>
              Platform Commission Ledger
            </div>
            {(revenueData?.ledger || []).map((entry) => (
              <div
                key={entry.id}
                className="card-white"
                style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}
              >
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>{entry.entry_type}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{entry.note}</div>
                </div>
                <strong
                  style={{
                    fontSize: 12,
                    color: entry.amount_inr >= 0 ? 'var(--emerald-mid)' : 'var(--danger)',
                  }}
                >
                  {entry.amount_inr >= 0 ? `+₹${entry.amount_inr}` : `₹${entry.amount_inr}`}
                </strong>
              </div>
            ))}
          </>
        ) : null}

        {tab === 'team' ? (
          <>
            {isSuperAdmin ? (
              <form className="card-white" onSubmit={handleCreateAdmin} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>
                  ➕ Add Co-Admin Account (Multi-Admin)
                </div>
                <input
                  className="input-sand"
                  value={newAdmName}
                  onChange={(e) => setNewAdmName(e.target.value)}
                  placeholder="Co-Admin Name"
                  style={{ marginBottom: 8 }}
                  required
                />
                <input
                  className="input-sand"
                  type="email"
                  value={newAdmEmail}
                  onChange={(e) => setNewAdmEmail(e.target.value)}
                  placeholder="Co-Admin Email"
                  style={{ marginBottom: 8 }}
                  required
                />
                <input
                  className="input-sand"
                  value={newAdmPhone}
                  onChange={(e) => setNewAdmPhone(e.target.value)}
                  placeholder="+919876543210"
                  style={{ marginBottom: 8 }}
                  required
                />
                <input
                  className="input-sand"
                  type="password"
                  value={newAdmPass}
                  onChange={(e) => setNewAdmPass(e.target.value)}
                  placeholder="Password (min 6 chars)"
                  style={{ marginBottom: 10 }}
                  required
                />
                <button type="submit" className="emerald-btn" style={{ width: '100%' }}>
                  Create Admin Account
                </button>
              </form>
            ) : null}

            <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>
              Active Admin Team ({adminTeam.length})
            </div>
            {adminTeam.map((adm) => (
              <div
                key={adm.id}
                className="card-white"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}
              >
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800 }}>
                    🛡️ {adm.name} ({adm.role === 'super_admin' ? 'Super Admin' : 'Co-Admin'})
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {adm.email} • UID: {adm.uid}
                  </div>
                </div>
                {isSuperAdmin && adm.role !== 'super_admin' ? (
                  <button
                    onClick={() => toggleAdminRole(adm.id, adm.role)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: 10,
                      border: 'none',
                      background: 'var(--danger)',
                      color: '#fff',
                      fontSize: 11,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Revoke
                  </button>
                ) : null}
              </div>
            ))}
          </>
        ) : null}

        {tab === 'payouts' ? (
          <>
            <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>
              Creator Diamond Payouts
            </div>
            {payouts.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 16 }}>
                No creator payout requests yet.
              </div>
            ) : (
              payouts.map((p) => (
                <div key={p.id} className="card-white" style={{ marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 14 }}>
                      {p.user_name} • ₹{p.amount_inr}
                    </strong>
                    <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--gold-dark)' }}>
                      {p.status}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                    UPI: {p.upi_id} • {p.diamonds_debited} 💎 • {p.transfer_id}
                  </div>
                  {p.status === 'PROCESSING' ? (
                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                      <button
                        onClick={() => reviewPayout(p.id, 'SUCCESS')}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 12,
                          border: 'none',
                          background: 'var(--emerald-bright)',
                          color: '#fff',
                          fontSize: 12,
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Mark Paid ✓
                      </button>
                      <button
                        onClick={() => reviewPayout(p.id, 'FAILED')}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 12,
                          border: 'none',
                          background: 'var(--danger)',
                          color: '#fff',
                          fontSize: 12,
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Reject & Refund 💎
                      </button>
                    </div>
                  ) : null}
                </div>
              ))
            )}

            <div style={{ fontSize: 15, fontWeight: 800, margin: '14px 0 8px' }}>
              Room Spotlight & Moderation
            </div>
            {rooms.map((r) => (
              <div
                key={r.id}
                className="card-white"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8 }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {r.is_featured ? '⭐ ' : ''}{r.title}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    Host: {r.host_name} • ID: {r.room_code} • Heat: {r.heat_score}
                  </div>
                </div>
                <button
                  onClick={() => toggleFeatureRoom(r.id)}
                  className="gold-btn"
                  style={{ padding: '6px 10px', fontSize: 11 }}
                >
                  {r.is_featured ? 'Unpin' : 'Feature ★'}
                </button>
                <button
                  onClick={() => closeRoom(r.id)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 12,
                    border: 'none',
                    background: 'var(--danger)',
                    color: '#fff',
                    fontSize: 11,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Close
                </button>
              </div>
            ))}
          </>
        ) : null}

        {tab === 'badges' ? (
          <>
            <form onSubmit={handleCreditByUid} className="card-white" style={{ marginBottom: 12, borderColor: '#f59e0b' }}>
              <div style={{ fontSize: 14, fontWeight: 900, color: '#fde047', marginBottom: 6 }}>
                🪙 Credit / Stock Real Coins by UID (Official Merchants)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                <input className="input-sand" placeholder="User/Merchant UID" value={quickUid} onChange={(e) => setQuickUid(e.target.value)} />
                <input className="input-sand" type="number" placeholder="Real Coins (+ or -)" value={quickCoins} onChange={(e) => setQuickCoins(e.target.value)} />
              </div>
              <button type="submit" className="gold-btn" style={{ width: '100%' }}>
                Transfer Real Coins by UID
              </button>
            </form>

            <div className="card-white" style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 14, fontWeight: 900, marginBottom: 8 }}>🏅 Direct Grant / Revoke Official Badge</div>
              <select
                className="input-sand"
                value={grantTargetId}
                onChange={(e) => setGrantTargetId(e.target.value)}
                style={{ marginBottom: 8 }}
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id} style={{ color: '#111' }}>
                    {u.name} (UID: {u.uid})
                  </option>
                ))}
              </select>
              <select
                className="input-sand"
                value={grantBadgeId}
                onChange={(e) => setGrantBadgeId(e.target.value)}
                style={{ marginBottom: 8 }}
              >
                {badgeCatalog.map((b) => (
                  <option key={b.id} value={b.id} style={{ color: '#111' }}>
                    {b.name} {b.adminOnly ? '(Super Admin)' : ''}
                  </option>
                ))}
              </select>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => handleDirectBadgeGrant('grant')} className="emerald-btn" style={{ flex: 1 }}>
                  Grant Badge ✓
                </button>
                <button
                  onClick={() => handleDirectBadgeGrant('revoke')}
                  style={{ flex: 1, borderRadius: 999, border: 'none', background: 'var(--danger)', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
                >
                  Revoke ✕
                </button>
              </div>
            </div>

            <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 8 }}>Pending & Recent Badge Applications</div>
            {badgeApps.length === 0 ? (
              <div className="card-white" style={{ fontSize: 12, color: '#94a3b8' }}>No badge applications yet.</div>
            ) : (
              badgeApps.map((appRow) => (
                <div key={appRow.id} className="card-white" style={{ marginBottom: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 13 }}>{appRow.user_name} (UID: {appRow.user_uid})</strong>
                    <BadgeChip badgeId={appRow.badge_id} compact />
                  </div>
                  <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 4 }}>
                    Fee Paid: {appRow.coin_fee_paid} Coins • Status: <strong style={{ color: '#fde047' }}>{appRow.status.toUpperCase()}</strong>
                  </div>
                  {appRow.status === 'pending' ? (
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <button onClick={() => handleReviewBadgeApp(appRow.id, 'approved')} className="emerald-btn" style={{ padding: '6px 12px', fontSize: 11 }}>
                        Approve ✓
                      </button>
                      <button
                        onClick={() => handleReviewBadgeApp(appRow.id, 'rejected')}
                        style={{ padding: '6px 12px', borderRadius: 12, border: 'none', background: 'var(--danger)', color: '#fff', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                      >
                        Reject & Refund
                      </button>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </>
        ) : null}

        {tab === 'ledger' ? (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
              <div className="card-white" style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 10, color: '#94a3b8' }}>Circulating Real Coins</div>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#fde047' }}>
                  {(auditLedger?.totals?.circulatingRealCoins || 0).toLocaleString()}
                </div>
              </div>
              <div className="card-white" style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 10, color: '#94a3b8' }}>Circulating Fun Coins</div>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#38bdf8' }}>
                  {(auditLedger?.totals?.circulatingFunCoins || 0).toLocaleString()}
                </div>
              </div>
              <div className="card-white" style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 10, color: '#94a3b8' }}>Withdrawable Diamonds</div>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#34d399' }}>
                  {(auditLedger?.totals?.pendingCreatorDiamonds || 0).toLocaleString()}
                </div>
              </div>
              <div className="card-white" style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 10, color: '#94a3b8' }}>Merchant Coins Sold</div>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#f59e0b' }}>
                  {(auditLedger?.totals?.totalMerchantSoldCoins || 0).toLocaleString()}
                </div>
              </div>
            </div>

            <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 6 }}>Official Merchant Coin Sales</div>
            {(auditLedger?.merchantTransfers || []).map((mt) => (
              <div key={mt.id} className="card-white" style={{ marginBottom: 6, fontSize: 12, display: 'flex', justifyContent: 'space-between' }}>
                <span>
                  <strong>{mt.merchant_name}</strong> → <strong>{mt.buyer_name}</strong> ({mt.buyer_uid})
                </span>
                <strong style={{ color: '#fde047' }}>+{mt.coins_amount.toLocaleString()} Coins</strong>
              </div>
            ))}

            <div style={{ fontSize: 14, fontWeight: 800, margin: '12px 0 6px' }}>Real-Time User Coin & Earning Trail</div>
            {(auditLedger?.entries || []).map((l) => (
              <div key={l.id} className="card-white" style={{ marginBottom: 6, fontSize: 11, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 800 }}>{l.user_name} ({l.user_uid}) • {l.tx_type}</div>
                  <div style={{ color: '#94a3b8' }}>{l.note}</div>
                </div>
                <strong style={{ color: l.delta >= 0 ? '#34d399' : '#f87171', whiteSpace: 'nowrap' }}>
                  {l.delta >= 0 ? `+${l.delta}` : l.delta} {l.currency}
                </strong>
              </div>
            ))}
          </>
        ) : null}
      </div>
    </div>
  );
}

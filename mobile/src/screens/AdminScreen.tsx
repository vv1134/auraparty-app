import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { OrnateHeader } from '../components/OrnateHeader';
import { COLORS, GRADIENTS } from '../theme/tokens';

export function AdminScreen({ navigation }: { navigation: any }) {
  const { user: currentUser } = useAuth();
  const isSuperAdmin = currentUser?.role === 'super_admin';

  const [tab, setTab] = useState<'overview' | 'users' | 'revenue' | 'team' | 'payouts'>('overview');
  const [stats, setStats] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [revenue, setRevenue] = useState<any>(null);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawUpi, setWithdrawUpi] = useState('');
  const [newAdmName, setNewAdmName] = useState('');
  const [newAdmEmail, setNewAdmEmail] = useState('');
  const [newAdmPass, setNewAdmPass] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const loadAll = useCallback(async () => {
    const [ov, usr, pay, ord, rms, rev] = await Promise.all([
      apiRequest<{ stats: any }>('/api/admin/overview'),
      apiRequest<{ users: any[] }>('/api/admin/users'),
      apiRequest<{ payouts: any[] }>('/api/admin/payouts'),
      apiRequest<{ orders: any[] }>('/api/admin/orders'),
      apiRequest<{ rooms: any[] }>('/api/rooms?tab=popular'),
      apiRequest<any>('/api/admin/revenue'),
    ]);
    setStats(ov.stats);
    setUsers(usr.users);
    setPayouts(pay.payouts);
    setOrders(ord.orders);
    setRooms(rms.rooms);
    setRevenue(rev);
  }, []);

  useEffect(() => {
    loadAll().catch((err) => Alert.alert('Admin Access Error', err.message));
  }, [loadAll]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAll().catch(() => {});
    setRefreshing(false);
  };

  const reviewKyc = async (userId: string, status: 'verified' | 'unverified') => {
    await apiRequest(`/api/admin/kyc/${userId}`, { method: 'POST', body: { status } });
    await loadAll();
  };

  const toggleBan = async (userId: string, currentlyBanned: boolean) => {
    await apiRequest(`/api/admin/users/${userId}/ban`, {
      method: 'POST',
      body: { banned: !currentlyBanned },
    });
    await loadAll();
  };

  const adjustCoins = async (userId: string, delta: number) => {
    try {
      await apiRequest(`/api/admin/users/${userId}/coins`, {
        method: 'POST',
        body: { currency: 'COIN', delta, note: delta > 0 ? 'Admin credit' : 'Admin deduct' },
      });
      await loadAll();
    } catch (err: any) {
      Alert.alert('Balance Error', err.message);
    }
  };

  const togglePerm = async (
    userId: string,
    key: 'canChat' | 'canSpeak' | 'canGift' | 'canCreateRoom',
    cur: boolean
  ) => {
    await apiRequest(`/api/admin/users/${userId}/permissions`, {
      method: 'PATCH',
      body: { [key]: !cur },
    });
    await loadAll();
  };

  const toggleAdminRole = async (userId: string, role: string) => {
    await apiRequest(`/api/admin/users/${userId}/role`, {
      method: 'POST',
      body: { role: role === 'admin' ? 'user' : 'admin' },
    });
    await loadAll();
  };

  const createCoAdmin = async () => {
    if (!newAdmName.trim() || !newAdmEmail.trim() || !newAdmPass) return;
    try {
      await apiRequest('/api/admin/admins', {
        method: 'POST',
        body: {
          name: newAdmName.trim(),
          email: newAdmEmail.trim(),
          phone: '+919900000010',
          password: newAdmPass,
        },
      });
      setNewAdmName('');
      setNewAdmEmail('');
      setNewAdmPass('');
      Alert.alert('Success', 'New Co-Admin created!');
      await loadAll();
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
  };

  const withdrawProfit = async () => {
    const amountInr = parseFloat(withdrawAmount);
    if (!Number.isFinite(amountInr) || amountInr < 10) {
      Alert.alert('Invalid Amount', 'Minimum platform withdrawal is ₹10');
      return;
    }
    try {
      const res = await apiRequest<any>('/api/admin/revenue/withdraw', {
        method: 'POST',
        body: { amountInr, upiId: withdrawUpi.trim() },
      });
      setWithdrawAmount('');
      Alert.alert('Payout Initiated', `₹${res.payout.amount_inr} (${res.mode}) ${res.payout.status}`);
      await loadAll();
    } catch (err: any) {
      Alert.alert('Withdrawal Error', err.message);
    }
  };

  const reviewPayout = async (payoutId: string, status: 'SUCCESS' | 'FAILED') => {
    await apiRequest(`/api/admin/payouts/${payoutId}`, { method: 'POST', body: { status } });
    await loadAll();
  };

  const closeRoom = async (roomId: string) => {
    await apiRequest(`/api/admin/rooms/${roomId}`, { method: 'DELETE' });
    await loadAll();
  };

  const publishNotice = async () => {
    if (!noticeTitle.trim() || !noticeBody.trim()) return;
    await apiRequest('/api/admin/notices', {
      method: 'POST',
      body: { title: noticeTitle.trim(), body: noticeBody.trim() },
    });
    setNoticeTitle('');
    setNoticeBody('');
    Alert.alert('Notice Published', 'System notice broadcast to all users.');
  };

  const adminTeam = users.filter((u) => u.role === 'admin' || u.role === 'super_admin');

  return (
    <View style={styles.root}>
      <OrnateHeader
        variant="emerald"
        title={isSuperAdmin ? '🛡️ Super Admin Panel' : '🛡️ Co-Admin Panel'}
        onBack={() => navigation.goBack()}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBarWrap}>
        {[
          { key: 'overview', label: 'Overview' },
          { key: 'users', label: 'Users & Control' },
          { key: 'revenue', label: 'Admin Earning' },
          { key: 'team', label: 'Multi-Admin' },
          { key: 'payouts', label: 'Payouts & Rooms' },
        ].map((item) => (
          <TouchableOpacity
            key={item.key}
            onPress={() => setTab(item.key as any)}
            style={[styles.tabPill, tab === item.key && styles.tabPillActive]}
          >
            <Text style={[styles.tabText, tab === item.key && { color: COLORS.textDark }]}>
              {item.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.scroll}
      >
        {tab === 'overview' ? (
          <>
            <View style={styles.statsGrid}>
              {[
                { label: 'Users / Banned', val: `${stats?.totalUsers ?? 0} / ${stats?.bannedCount ?? 0}` },
                { label: 'Admin Team', val: stats?.adminCount ?? 1 },
                { label: 'Gross Cashfree INR', val: `₹${stats?.paidInr ?? 0}` },
                { label: 'Admin Profit (30%)', val: `₹${stats?.availablePlatformInr ?? 0}` },
              ].map((s) => (
                <LinearGradient key={s.label} colors={GRADIENTS.goldCard} style={styles.statCard}>
                  <Text style={styles.statVal}>{s.val}</Text>
                  <Text style={styles.statLbl}>{s.label}</Text>
                </LinearGradient>
              ))}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>📢 Broadcast System Notice</Text>
              <TextInput
                value={noticeTitle}
                onChangeText={setNoticeTitle}
                placeholder="Notice Title"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
              />
              <TextInput
                value={noticeBody}
                onChangeText={setNoticeBody}
                placeholder="Announcement body for all users..."
                placeholderTextColor={COLORS.textMuted}
                multiline
                style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]}
              />
              <TouchableOpacity onPress={publishNotice}>
                <LinearGradient colors={GRADIENTS.emeraldButton} style={styles.ctaBtn}>
                  <Text style={styles.ctaText}>Send System Notice</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>

            <Text style={styles.sectionTitle}>Recent Cashfree Orders</Text>
            {orders.map((o) => (
              <View key={o.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowMain}>
                    {o.user_name} • ₹{o.amount_inr} ({o.coins_total} Coins)
                  </Text>
                  <Text style={styles.rowSub}>
                    {o.order_id} • {o.payment_method}
                  </Text>
                </View>
                <Text style={[styles.statusTag, o.status === 'PAID' && { color: COLORS.emeraldMid }]}>
                  {o.status}
                </Text>
              </View>
            ))}
          </>
        ) : null}

        {tab === 'users' ? (
          users.map((u) => {
            const isLocked = u.role === 'super_admin' || u.id === currentUser?.id;
            return (
              <View key={u.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.rowMain}>
                    {u.name} (UID: {u.uid}) {u.is_banned ? '🚫' : ''}
                  </Text>
                  <Text style={styles.statusTag}>{u.role.toUpperCase()}</Text>
                </View>
                <Text style={styles.rowSub}>
                  {u.email} • 🪙 {u.coin_balance} • 💎 {u.diamond_balance} • KYC: {u.kyc_status}
                </Text>
                {!isLocked ? (
                  <>
                    <View style={styles.btnRow}>
                      <TouchableOpacity
                        onPress={() => togglePerm(u.id, 'canChat', Boolean(u.can_chat))}
                        style={[
                          styles.smallBtn,
                          { backgroundColor: u.can_chat ? COLORS.emeraldBright : COLORS.danger },
                        ]}
                      >
                        <Text style={styles.smallBtnText}>Chat: {u.can_chat ? 'ON' : 'OFF'}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => togglePerm(u.id, 'canSpeak', Boolean(u.can_speak))}
                        style={[
                          styles.smallBtn,
                          { backgroundColor: u.can_speak ? COLORS.emeraldBright : COLORS.danger },
                        ]}
                      >
                        <Text style={styles.smallBtnText}>Mic: {u.can_speak ? 'ON' : 'OFF'}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => togglePerm(u.id, 'canGift', Boolean(u.can_gift))}
                        style={[
                          styles.smallBtn,
                          { backgroundColor: u.can_gift ? COLORS.emeraldBright : COLORS.danger },
                        ]}
                      >
                        <Text style={styles.smallBtnText}>Gift: {u.can_gift ? 'ON' : 'OFF'}</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={styles.btnRow}>
                      <TouchableOpacity
                        onPress={() => adjustCoins(u.id, 1000)}
                        style={[styles.smallBtn, { backgroundColor: COLORS.emeraldBright }]}
                      >
                        <Text style={styles.smallBtnText}>+1000 🪙</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => adjustCoins(u.id, -500)}
                        style={[styles.smallBtn, { backgroundColor: '#d97706' }]}
                      >
                        <Text style={styles.smallBtnText}>−500 🪙</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => reviewKyc(u.id, u.kyc_status === 'verified' ? 'unverified' : 'verified')}
                        style={[styles.smallBtn, { backgroundColor: '#0f766e' }]}
                      >
                        <Text style={styles.smallBtnText}>
                          {u.kyc_status === 'verified' ? 'Reset KYC' : 'KYC ✓'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => toggleBan(u.id, Boolean(u.is_banned))}
                        style={[styles.smallBtn, { backgroundColor: COLORS.danger }]}
                      >
                        <Text style={styles.smallBtnText}>{u.is_banned ? 'Unban' : 'Ban 🚫'}</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                ) : null}
              </View>
            );
          })
        ) : null}

        {tab === 'revenue' ? (
          <>
            <LinearGradient colors={GRADIENTS.emeraldBg} style={styles.revCard}>
              <Text style={{ color: COLORS.goldLight, fontSize: 12, fontWeight: '700' }}>
                💰 Platform Commission (30% of Room Gifts)
              </Text>
              <Text style={{ color: COLORS.goldPrimary, fontSize: 28, fontWeight: '900', marginVertical: 4 }}>
                ₹{revenue?.summary?.availableInr ?? 0}
              </Text>
              <Text style={{ color: '#bde7d2', fontSize: 11 }}>
                Gross Recharges: ₹{revenue?.summary?.grossPaidInr ?? 0} • Withdrawn: ₹
                {revenue?.summary?.withdrawnInr ?? 0}
              </Text>
            </LinearGradient>

            {isSuperAdmin ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>🏦 Withdraw Platform Profit</Text>
                <TextInput
                  value={withdrawAmount}
                  onChangeText={setWithdrawAmount}
                  placeholder="Amount INR (min ₹10)"
                  keyboardType="numeric"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />
                <TextInput
                  value={withdrawUpi}
                  onChangeText={setWithdrawUpi}
                  placeholder="Owner UPI ID (e.g. owner@okicici)"
                  autoCapitalize="none"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />
                <TouchableOpacity onPress={withdrawProfit}>
                  <LinearGradient colors={GRADIENTS.emeraldButton} style={styles.ctaBtn}>
                    <Text style={styles.ctaText}>Withdraw via Cashfree</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            ) : null}
          </>
        ) : null}

        {tab === 'team' ? (
          <>
            {isSuperAdmin ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>➕ Create Co-Admin Account</Text>
                <TextInput
                  value={newAdmName}
                  onChangeText={setNewAdmName}
                  placeholder="Co-Admin Name"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />
                <TextInput
                  value={newAdmEmail}
                  onChangeText={setNewAdmEmail}
                  placeholder="Co-Admin Email"
                  autoCapitalize="none"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />
                <TextInput
                  value={newAdmPass}
                  onChangeText={setNewAdmPass}
                  placeholder="Password (min 6 chars)"
                  secureTextEntry
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />
                <TouchableOpacity onPress={createCoAdmin}>
                  <LinearGradient colors={GRADIENTS.emeraldButton} style={styles.ctaBtn}>
                    <Text style={styles.ctaText}>Create Admin</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            ) : null}

            {adminTeam.map((adm) => (
              <View key={adm.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowMain}>
                    🛡️ {adm.name} ({adm.role})
                  </Text>
                  <Text style={styles.rowSub}>{adm.email}</Text>
                </View>
                {isSuperAdmin && adm.role !== 'super_admin' ? (
                  <TouchableOpacity
                    onPress={() => toggleAdminRole(adm.id, adm.role)}
                    style={[styles.smallBtn, { backgroundColor: COLORS.danger }]}
                  >
                    <Text style={styles.smallBtnText}>Revoke</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ))}
          </>
        ) : null}

        {tab === 'payouts' ? (
          <>
            {payouts.map((p) => (
              <View key={p.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.rowMain}>
                    {p.user_name} • ₹{p.amount_inr}
                  </Text>
                  <Text style={styles.statusTag}>{p.status}</Text>
                </View>
                <Text style={styles.rowSub}>
                  UPI: {p.upi_id} • {p.diamonds_debited} 💎 • {p.transfer_id}
                </Text>
                {p.status === 'PROCESSING' ? (
                  <View style={styles.btnRow}>
                    <TouchableOpacity
                      onPress={() => reviewPayout(p.id, 'SUCCESS')}
                      style={[styles.smallBtn, { backgroundColor: COLORS.emeraldBright }]}
                    >
                      <Text style={styles.smallBtnText}>Mark Paid ✓</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => reviewPayout(p.id, 'FAILED')}
                      style={[styles.smallBtn, { backgroundColor: COLORS.danger }]}
                    >
                      <Text style={styles.smallBtnText}>Reject & Refund 💎</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            ))}
            <Text style={styles.sectionTitle}>Rooms Moderation</Text>
            {rooms.map((r) => (
              <View key={r.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowMain}>{r.title}</Text>
                  <Text style={styles.rowSub}>
                    Host: {r.host_name} • ID: {r.room_code}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => closeRoom(r.id)}
                  style={[styles.smallBtn, { backgroundColor: COLORS.danger }]}
                >
                  <Text style={styles.smallBtnText}>Close</Text>
                </TouchableOpacity>
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgLight },
  tabBarWrap: {
    maxHeight: 52,
    backgroundColor: COLORS.emeraldDeep,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  tabPill: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginRight: 8,
  },
  tabPillActive: { backgroundColor: COLORS.goldPrimary },
  tabText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  scroll: { padding: 12, paddingBottom: 40 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  statCard: {
    width: '48.5%',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.goldDark,
  },
  statVal: { fontSize: 20, fontWeight: '900', color: COLORS.textDark },
  statLbl: { fontSize: 11, fontWeight: '700', color: COLORS.textDark, marginTop: 2 },
  revCard: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: COLORS.goldPrimary,
    marginBottom: 12,
  },
  card: {
    backgroundColor: COLORS.cardWhite,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.divider,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.textDark, marginBottom: 8 },
  input: {
    backgroundColor: COLORS.sandstone,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    marginBottom: 8,
    color: COLORS.textDark,
  },
  ctaBtn: { borderRadius: 18, paddingVertical: 11, alignItems: 'center' },
  ctaText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.textDark, marginVertical: 8 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardWhite,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.divider,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowMain: { fontSize: 14, fontWeight: '800', color: COLORS.textDark },
  rowSub: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  statusTag: { fontSize: 11, fontWeight: '800', color: COLORS.goldDark },
  btnRow: { flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' },
  smallBtn: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  smallBtnText: { color: '#fff', fontSize: 11, fontWeight: '800' },
});

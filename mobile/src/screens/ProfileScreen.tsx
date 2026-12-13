import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { OrnateHeader } from '../components/OrnateHeader';
import { COLORS, GRADIENTS } from '../theme/tokens';

export function ProfileScreen({ navigation }: { navigation: any }) {
  const { user, refreshUser, logout } = useAuth();
  const [kycModalVisible, setKycModalVisible] = useState(false);
  const [panInput, setPanInput] = useState('');
  const [upiInput, setUpiInput] = useState(user?.kycUpiId || '');
  const [bankInput, setBankInput] = useState('');
  const [ifscInput, setIfscInput] = useState('');
  const [kycBusy, setKycBusy] = useState(false);
  const [kycError, setKycError] = useState('');

  const submitKyc = async () => {
    setKycError('');
    setKycBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/kyc', {
        method: 'POST',
        body: {
          panNumber: panInput.trim(),
          upiId: upiInput.trim(),
          bankAccount: bankInput.trim(),
          ifsc: ifscInput.trim(),
        },
      });
      await refreshUser();
      setKycModalVisible(false);
      Alert.alert('KYC Status', res.message);
    } catch (err: any) {
      setKycError(err.message || 'KYC submission failed');
    } finally {
      setKycBusy(false);
    }
  };

  const menuItems = [
    {
      icon: '🪪',
      label: 'Creator KYC & Payouts',
      badge: user?.kycStatus === 'verified' ? 'Verified ✓' : 'Action Needed',
      onPress: () => setKycModalVisible(true),
    },
    {
      icon: '🏅',
      label: 'Medal of Honor',
      badge: `Lv.${user?.userLevel || 1}`,
      onPress: () =>
        Alert.alert('Medal of Honor', `Current XP: ${user?.xp || 0} • Level ${user?.userLevel || 1}`),
    },
    {
      icon: '🎨',
      label: 'Customization Center',
      onPress: () => navigation.navigate('Party'),
    },
    {
      icon: '🛍️',
      label: 'Shop (Gifts & Coins)',
      onPress: () => navigation.navigate('Wallet'),
    },
    {
      icon: '⭐',
      label: 'Props (Gems Inventory)',
      badge: `💎 ${user?.gemBalance || 0}`,
      onPress: () => navigation.navigate('Wallet'),
    },
    {
      icon: '🏠',
      label: 'Family Rankings',
      onPress: () => navigation.navigate('Rankings', { initialTab: 'family' }),
    },
    {
      icon: '💛',
      label: 'CP & BestFriend Rankings',
      onPress: () => navigation.navigate('Rankings', { initialTab: 'cp' }),
    },
  ];

  return (
    <View style={styles.root}>
      <OrnateHeader title="My Profile" />

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* User Identity Header matching Screenshot 3 */}
        <View style={styles.profileTop}>
          <View style={styles.avatarCircle}>
            <Text style={{ fontSize: 38 }}>{user?.avatarUrl || '🎧'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName}>
              {user?.name || 'User'} 🇮🇳
            </Text>
            <View style={styles.uidRow}>
              <Text style={styles.uidText}>UID: {user?.uid || '---'}</Text>
              <View style={styles.lvPill}>
                <Text style={styles.lvPillText}>▲ Lv.{user?.userLevel || 1}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Stats Row: Follow | Fans | Charm */}
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{user?.followCount ?? 0}</Text>
            <Text style={styles.statLabel}>Follow</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{user?.fansCount ?? 0}</Text>
            <Text style={styles.statLabel}>Fans</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{(user?.charmScore ?? 0).toLocaleString()}</Text>
            <Text style={styles.statLabel}>Charm</Text>
          </View>
        </View>

        {/* Admin Control Panel Banner (visible only to authenticated Admin accounts) */}
        {user?.role === 'admin' || user?.role === 'super_admin' ? (
          <TouchableOpacity
            onPress={() => navigation.navigate('Admin')}
            activeOpacity={0.88}
          >
            <LinearGradient colors={GRADIENTS.emeraldButton} style={styles.adminPanelCard}>
              <Text style={{ fontSize: 28 }}>🛡️</Text>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.adminPanelTitle}>Admin Control Panel</Text>
                <Text style={styles.adminPanelSub}>
                  Review KYC, Payouts, Cashfree Orders & Rooms
                </Text>
              </View>
              <Text style={styles.walletArrow}>›</Text>
            </LinearGradient>
          </TouchableOpacity>
        ) : null}

        {/* Big Golden Wallet Banner Card matching Screenshot 3 */}
        <TouchableOpacity
          onPress={() => navigation.navigate('Wallet')}
          activeOpacity={0.88}
        >
          <LinearGradient colors={GRADIENTS.goldCard} style={styles.walletBanner}>
            <View style={styles.firstTag}>
              <Text style={styles.firstTagText}>First recharge package</Text>
            </View>
            <View style={styles.walletBannerBody}>
              <Text style={{ fontSize: 40 }}>💰</Text>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.walletTitle}>Wallet</Text>
                <Text style={styles.walletSub}>
                  🪙 {user?.coinBalance?.toLocaleString() || 0} Coins • 💎{' '}
                  {user?.diamondBalance?.toLocaleString() || 0} Diamonds
                </Text>
              </View>
              <Text style={styles.walletArrow}>›</Text>
            </View>
          </LinearGradient>
        </TouchableOpacity>

        {/* VIP & User Level Dual Cards matching Screenshot 3 */}
        <View style={styles.dualRow}>
          <LinearGradient colors={GRADIENTS.vipCard} style={styles.dualCard}>
            <View>
              <Text style={styles.dualLabel}>VIP</Text>
              <Text style={styles.dualVal}>VIP{user?.vipLevel || 0}</Text>
            </View>
            <Text style={{ fontSize: 32 }}>🛡️</Text>
          </LinearGradient>

          <LinearGradient colors={GRADIENTS.levelCard} style={styles.dualCard}>
            <View>
              <Text style={styles.dualLabel}>User Level</Text>
              <Text style={styles.dualVal}>LV.{user?.userLevel || 1}</Text>
            </View>
            <Text style={{ fontSize: 32 }}>🔺</Text>
          </LinearGradient>
        </View>

        {/* Menu List Items matching Screenshot 3 */}
        <View style={styles.menuList}>
          {menuItems.map((item) => (
            <TouchableOpacity
              key={item.label}
              onPress={item.onPress}
              style={styles.menuRow}
            >
              <View style={styles.menuIconWrap}>
                <Text style={{ fontSize: 16 }}>{item.icon}</Text>
              </View>
              <Text style={styles.menuLabel}>{item.label}</Text>
              {item.badge ? (
                <View style={styles.menuBadge}>
                  <Text style={styles.menuBadgeText}>{item.badge}</Text>
                </View>
              ) : null}
              <Text style={styles.chevron}>›</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity onPress={logout} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Creator KYC Verification Modal */}
      <Modal
        visible={kycModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setKycModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🪪 Creator KYC Verification</Text>
            <Text style={styles.modalSub}>
              Required before withdrawing Creator Diamonds to your UPI via Cashfree Payouts.
            </Text>

            <TextInput
              value={panInput}
              onChangeText={setPanInput}
              placeholder="PAN Number (e.g. ABCDE1234F)"
              autoCapitalize="characters"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={upiInput}
              onChangeText={setUpiInput}
              placeholder="Payout UPI ID (e.g. name@okicici)"
              autoCapitalize="none"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={bankInput}
              onChangeText={setBankInput}
              placeholder="Bank Account (Optional)"
              keyboardType="number-pad"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={ifscInput}
              onChangeText={setIfscInput}
              placeholder="IFSC Code (Optional)"
              autoCapitalize="characters"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />

            {kycError ? <Text style={styles.errText}>{kycError}</Text> : null}

            <View style={styles.modalBtns}>
              <TouchableOpacity
                onPress={() => setKycModalVisible(false)}
                style={styles.cancelBtn}
              >
                <Text style={{ fontWeight: '700', color: COLORS.textDark }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={submitKyc} disabled={kycBusy} style={{ flex: 1 }}>
                <LinearGradient colors={GRADIENTS.emeraldButton} style={styles.saveBtn}>
                  {kycBusy ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={{ color: '#fff', fontWeight: '800' }}>Verify & Save KYC</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.cardWhite },
  scroll: { padding: 14, paddingBottom: 40 },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 },
  avatarCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.sandstone,
    borderWidth: 2,
    borderColor: COLORS.goldPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userName: { fontSize: 20, fontWeight: '900', color: COLORS.textDark },
  uidRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  uidText: { fontSize: 13, color: COLORS.textMuted, fontWeight: '600' },
  lvPill: {
    backgroundColor: '#3a342c',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  lvPillText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
  },
  statBox: { alignItems: 'center' },
  statVal: { fontSize: 19, fontWeight: '900', color: COLORS.textDark },
  statLabel: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  walletBanner: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: COLORS.goldDark,
  },
  firstTag: {
    alignSelf: 'center',
    backgroundColor: '#ffe994',
    paddingHorizontal: 14,
    paddingVertical: 3,
    borderRadius: 12,
    marginBottom: 8,
  },
  firstTagText: { color: COLORS.textDark, fontSize: 11, fontWeight: '800' },
  walletBannerBody: { flexDirection: 'row', alignItems: 'center' },
  walletTitle: { fontSize: 22, fontWeight: '900', color: '#fff' },
  walletSub: { fontSize: 12, color: COLORS.textDark, fontWeight: '700', marginTop: 2 },
  walletArrow: { fontSize: 26, color: '#fff', fontWeight: '800' },
  adminPanelCard: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.goldPrimary,
  },
  adminPanelTitle: { fontSize: 17, fontWeight: '900', color: COLORS.goldLight },
  adminPanelSub: { fontSize: 11, color: '#d8f9e6', fontWeight: '700', marginTop: 2 },
  dualRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  dualCard: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dualLabel: { color: '#fff', fontSize: 12, fontWeight: '700' },
  dualVal: { color: '#fff', fontSize: 20, fontWeight: '900', marginTop: 2 },
  menuList: { borderTopWidth: 1, borderTopColor: COLORS.divider },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
    gap: 12,
  },
  menuIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.sandstone,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: { flex: 1, fontSize: 15, fontWeight: '700', color: COLORS.textDark },
  menuBadge: {
    backgroundColor: COLORS.sandstone,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
  },
  menuBadgeText: { fontSize: 11, fontWeight: '800', color: COLORS.emeraldMid },
  chevron: { fontSize: 22, color: COLORS.textMuted },
  logoutBtn: {
    marginTop: 20,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.danger,
    alignItems: 'center',
  },
  logoutText: { color: COLORS.danger, fontWeight: '800', fontSize: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 18,
    borderWidth: 2,
    borderColor: COLORS.goldPrimary,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textDark },
  modalSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 4, marginBottom: 12 },
  input: {
    backgroundColor: COLORS.sandstone,
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    marginBottom: 8,
    color: COLORS.textDark,
  },
  errText: { color: COLORS.danger, fontSize: 12, marginBottom: 8, textAlign: 'center' },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 6 },
  cancelBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 18,
    backgroundColor: COLORS.sandstoneMuted,
  },
  saveBtn: { borderRadius: 18, paddingVertical: 11, alignItems: 'center' },
});

import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { OrnateHeader } from '../components/OrnateHeader';
import { COLORS, GRADIENTS } from '../theme/tokens';

interface CoinPackage {
  id: string;
  amountInr: number;
  coinsBase: number;
  coinsBonus: number;
  badge: string;
}

interface WalletOrder {
  id: string;
  order_id: string;
  amount_inr: number;
  coins_total: number;
  payment_method: string;
  status: string;
  created_at: string;
}

interface PayoutRecord {
  id: string;
  transfer_id: string;
  diamonds_debited: number;
  amount_inr: number;
  upi_id: string;
  status: string;
  created_at: string;
}

interface WalletSummary {
  coinBalance: number;
  diamondBalance: number;
  gemBalance: number;
  kycStatus: string;
  kycUpiId: string;
  packages: CoinPackage[];
  cashfreeMode: string;
  orders: WalletOrder[];
  payouts: PayoutRecord[];
  economy: {
    DIAMONDS_PER_INR: number;
    MIN_PAYOUT_DIAMONDS: number;
    CREATOR_SHARE_RATIO: number;
  };
}

export function WalletScreen({ navigation }: { navigation: any }) {
  const { refreshUser } = useAuth();
  const [tab, setTab] = useState<'coin' | 'diamond' | 'gem'>('coin');
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'GPAY' | 'PAYTM' | 'CARD'>('UPI');
  const [pendingSandboxOrder, setPendingSandboxOrder] = useState<WalletOrder | null>(null);
  const [recordsVisible, setRecordsVisible] = useState(false);
  const [busyOrder, setBusyOrder] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Payout form state
  const [payoutDiamonds, setPayoutDiamonds] = useState('1000');
  const [payoutUpi, setPayoutUpi] = useState('');
  const [payoutBusy, setPayoutBusy] = useState(false);

  const loadWallet = useCallback(async () => {
    const res = await apiRequest<WalletSummary>('/api/wallet');
    setWallet(res);
    if (res.kycUpiId && !payoutUpi) setPayoutUpi(res.kycUpiId);
  }, [payoutUpi]);

  useEffect(() => {
    loadWallet().catch(() => {});
  }, [loadWallet]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadWallet(), refreshUser()]).catch(() => {});
    setRefreshing(false);
  };

  const handleSelectPackage = async (pkg: CoinPackage) => {
    setBusyOrder(true);
    try {
      const res = await apiRequest<{
        order: WalletOrder;
        checkout: { mode: string; checkoutUrl: string };
      }>('/api/wallet/recharge', {
        method: 'POST',
        body: { packageId: pkg.id, paymentMethod },
      });

      if (res.checkout.mode === 'sandbox_local') {
        setPendingSandboxOrder(res.order);
      }
      await WebBrowser.openBrowserAsync(res.checkout.checkoutUrl).catch(() => {});
      await onRefresh();
    } catch (err: any) {
      Alert.alert('Checkout Error', err.message);
    } finally {
      setBusyOrder(false);
    }
  };

  const handleCompleteSandbox = async () => {
    if (!pendingSandboxOrder) return;
    setBusyOrder(true);
    try {
      const res = await apiRequest<{ coinBalance: number }>('/api/wallet/sandbox-complete', {
        method: 'POST',
        body: { orderId: pendingSandboxOrder.order_id },
      });
      setPendingSandboxOrder(null);
      await onRefresh();
      Alert.alert('Sandbox Test Credited', `New Coin Balance: ${res.coinBalance.toLocaleString()}`);
    } catch (err: any) {
      Alert.alert('Sandbox Error', err.message);
    } finally {
      setBusyOrder(false);
    }
  };

  const handlePayout = async () => {
    const numDiamonds = parseInt(payoutDiamonds, 10);
    if (!Number.isFinite(numDiamonds) || numDiamonds < 1000) {
      Alert.alert('Minimum Withdrawal', 'Minimum withdrawal is 1,000 Diamonds (₹100).');
      return;
    }
    setPayoutBusy(true);
    try {
      const res = await apiRequest<{ payout: PayoutRecord; mode: string }>('/api/wallet/payout', {
        method: 'POST',
        body: { diamonds: numDiamonds, upiId: payoutUpi.trim() || undefined },
      });
      await onRefresh();
      Alert.alert(
        'Payout Initiated',
        `Transfer ${res.payout.transfer_id} for ₹${res.payout.amount_inr} (${res.mode}) is ${res.payout.status}.`
      );
    } catch (err: any) {
      Alert.alert('Payout Error', err.message);
    } finally {
      setPayoutBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      {/* Screenshot 6 Top Header: < Wallet */}
      <OrnateHeader title="Wallet" onBack={() => navigation.goBack()} />

      {/* 3 Sub-Tabs matching Screenshot 6: Coin | Diamond | Gem */}
      <View style={styles.subTabs}>
        {[
          { key: 'coin', label: 'Coin' },
          { key: 'diamond', label: 'Diamond' },
          { key: 'gem', label: 'Gem' },
        ].map((t) => {
          const active = tab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              onPress={() => setTab(t.key as any)}
              style={styles.subTabBtn}
            >
              <Text style={[styles.subTabText, active && styles.subTabTextActive]}>
                {t.label}
              </Text>
              {active ? <View style={styles.subTabLine} /> : null}
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.scroll}
      >
        {tab === 'coin' ? (
          <>
            {/* Golden Balance Card matching Screenshot 6 */}
            <LinearGradient colors={GRADIENTS.goldCard} style={styles.balanceCard}>
              <View>
                <Text style={styles.balLabel}>🪙 balance:</Text>
                <Text style={styles.balValue}>
                  {(wallet?.coinBalance ?? 0).toLocaleString()}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setRecordsVisible(true)}
                style={styles.recordsPill}
              >
                <Text style={styles.recordsPillText}>Recharge records</Text>
              </TouchableOpacity>
            </LinearGradient>

            <LinearGradient colors={['#e85a34', '#f29238']} style={styles.promoBanner}>
              <Text style={styles.promoBannerText}>
                🎁 Support your favorite chatroom creators — 70% goes directly to them!
              </Text>
            </LinearGradient>

            {/* Recharge methods header matching Screenshot 6 */}
            <View style={styles.methodHeader}>
              <Text style={styles.methodTitle}>Recharge methods</Text>
              <View style={styles.countryPill}>
                <Text style={styles.countryText}>🇮🇳 India</Text>
              </View>
            </View>

            <View style={styles.gatewayBanner}>
              <Text style={{ fontSize: 22 }}>🏦</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.gwName}>Cashfree Payments (Official PG)</Text>
                <Text style={styles.gwMode}>
                  Mode: {wallet?.cashfreeMode === 'production' ? 'Live INR' : 'Sandbox Test Mode'}
                </Text>
              </View>
            </View>

            {/* UPI / GPay / Paytm / Card method chips */}
            <View style={styles.payMethodRow}>
              {(['UPI', 'GPAY', 'PAYTM', 'CARD'] as const).map((m) => (
                <TouchableOpacity
                  key={m}
                  onPress={() => setPaymentMethod(m)}
                  style={[styles.payChip, paymentMethod === m && styles.payChipActive]}
                >
                  <Text
                    style={[
                      styles.payChipText,
                      paymentMethod === m && { color: COLORS.textDark },
                    ]}
                  >
                    {m === 'GPAY' ? 'GPay' : m === 'PAYTM' ? 'Paytm' : m}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {pendingSandboxOrder ? (
              <View style={styles.sandboxBox}>
                <Text style={styles.sandboxTitle}>
                  🧪 Sandbox Order Pending: {pendingSandboxOrder.order_id} (₹
                  {pendingSandboxOrder.amount_inr})
                </Text>
                <Text style={styles.sandboxSub}>
                  No live Cashfree keys are configured in server `.env`. Complete this test order to verify coin crediting without charging real money.
                </Text>
                <TouchableOpacity onPress={handleCompleteSandbox} disabled={busyOrder}>
                  <LinearGradient colors={GRADIENTS.emeraldButton} style={styles.sandboxBtn}>
                    <Text style={{ color: '#fff', fontWeight: '800' }}>
                      Simulate Cashfree Success (+{pendingSandboxOrder.coins_total} Coins)
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            ) : null}

            {/* 6 INR Recharge Package Cards Grid matching Screenshot 6 */}
            <View style={styles.pkgGrid}>
              {(wallet?.packages || []).map((pkg) => (
                <TouchableOpacity
                  key={pkg.id}
                  disabled={busyOrder}
                  onPress={() => handleSelectPackage(pkg)}
                  style={styles.pkgCard}
                  activeOpacity={0.85}
                >
                  <View style={styles.pkgBadge}>
                    <Text style={styles.pkgBadgeText}>{pkg.badge}</Text>
                  </View>
                  <Text style={styles.pkgCoinIcon}>🪙</Text>
                  <Text style={styles.pkgCoins}>{pkg.coinsBase.toLocaleString()}</Text>
                  <Text style={styles.pkgBonus}>+{pkg.coinsBonus.toLocaleString()}</Text>
                  <LinearGradient colors={GRADIENTS.goldCard} style={styles.pkgPriceBtn}>
                    <Text style={styles.pkgPriceText}>INR {pkg.amountInr}</Text>
                  </LinearGradient>
                </TouchableOpacity>
              ))}
            </View>
          </>
        ) : null}

        {tab === 'diamond' ? (
          <View>
            <LinearGradient colors={['#275bb5', '#4c8bf5']} style={styles.balanceCard}>
              <View>
                <Text style={[styles.balLabel, { color: '#e3efff' }]}>
                  💎 Creator Diamonds (Withdrawable):
                </Text>
                <Text style={styles.balValue}>
                  {(wallet?.diamondBalance ?? 0).toLocaleString()}
                </Text>
                <Text style={{ color: '#e3efff', fontSize: 12, fontWeight: '700' }}>
                  ≈ ₹{((wallet?.diamondBalance ?? 0) / 10).toFixed(2)} INR (10 💎 = ₹1)
                </Text>
              </View>
            </LinearGradient>

            <View style={styles.payoutCard}>
              <Text style={styles.payoutTitle}>Withdraw via Cashfree Payouts</Text>
              <Text style={styles.payoutSub}>
                KYC Status:{' '}
                <Text style={{ fontWeight: '900', color: COLORS.emeraldMid }}>
                  {wallet?.kycStatus?.toUpperCase()}
                </Text>
                {wallet?.kycStatus !== 'verified'
                  ? ' — Verify KYC in Profile tab first.'
                  : ''}
              </Text>

              <Text style={styles.inputLbl}>Diamonds to Withdraw (Min 1,000 = ₹100)</Text>
              <TextInput
                value={payoutDiamonds}
                onChangeText={setPayoutDiamonds}
                keyboardType="number-pad"
                style={styles.input}
              />

              <Text style={styles.inputLbl}>UPI ID</Text>
              <TextInput
                value={payoutUpi}
                onChangeText={setPayoutUpi}
                placeholder="creator@okicici"
                autoCapitalize="none"
                style={styles.input}
              />

              <TouchableOpacity
                onPress={handlePayout}
                disabled={payoutBusy || wallet?.kycStatus !== 'verified'}
              >
                <LinearGradient
                  colors={
                    wallet?.kycStatus === 'verified'
                      ? GRADIENTS.emeraldButton
                      : ['#a3a3a3', '#7a7a7a']
                  }
                  style={styles.payoutBtn}
                >
                  {payoutBusy ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>
                      Request UPI Payout (₹
                      {((parseInt(payoutDiamonds, 10) || 0) / 10).toFixed(2)})
                    </Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>

            <Text style={styles.histTitle}>Recent Payouts</Text>
            {(wallet?.payouts || []).map((p) => (
              <View key={p.id} style={styles.histRow}>
                <View>
                  <Text style={styles.histMain}>
                    ₹{p.amount_inr} → {p.upi_id}
                  </Text>
                  <Text style={styles.histSub}>{p.transfer_id}</Text>
                </View>
                <Text style={styles.histStatus}>{p.status}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {tab === 'gem' ? (
          <View>
            <LinearGradient colors={GRADIENTS.levelCard} style={styles.balanceCard}>
              <View>
                <Text style={[styles.balLabel, { color: '#f3ddff' }]}>
                  ✨ Free Entertainment Gems:
                </Text>
                <Text style={styles.balValue}>{(wallet?.gemBalance ?? 0).toLocaleString()}</Text>
                <Text style={{ color: '#f3ddff', fontSize: 12 }}>
                  Earned from Daily Check-ins & Invites (Non-cash profile rewards)
                </Text>
              </View>
            </LinearGradient>
          </View>
        ) : null}
      </ScrollView>

      {/* Recharge Records Modal */}
      <Modal
        visible={recordsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setRecordsVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
              <Text style={styles.modalTitle}>Recharge & Order Records</Text>
              <TouchableOpacity onPress={() => setRecordsVisible(false)}>
                <Text style={{ fontSize: 18 }}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 340 }}>
              {(wallet?.orders || []).length === 0 ? (
                <Text style={{ color: COLORS.textMuted }}>No recharge orders yet.</Text>
              ) : (
                wallet?.orders.map((o) => (
                  <View key={o.id} style={styles.histRow}>
                    <View>
                      <Text style={styles.histMain}>
                        INR {o.amount_inr} → +{o.coins_total} Coins ({o.payment_method})
                      </Text>
                      <Text style={styles.histSub}>{o.order_id}</Text>
                    </View>
                    <Text
                      style={[
                        styles.histStatus,
                        o.status === 'PAID' && { color: COLORS.emeraldMid },
                      ]}
                    >
                      {o.status}
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgLight },
  subTabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.goldLight,
    justifyContent: 'space-around',
    paddingTop: 8,
  },
  subTabBtn: { alignItems: 'center', paddingBottom: 8, minWidth: 70 },
  subTabText: { fontSize: 15, fontWeight: '700', color: COLORS.textMuted },
  subTabTextActive: { color: COLORS.textDark, fontWeight: '900' },
  subTabLine: {
    width: 24,
    height: 3,
    backgroundColor: COLORS.textDark,
    borderRadius: 2,
    marginTop: 4,
  },
  scroll: { padding: 14, paddingBottom: 40 },
  balanceCard: {
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  balLabel: { color: COLORS.textDark, fontSize: 13, fontWeight: '700' },
  balValue: { color: '#fff', fontSize: 32, fontWeight: '900', marginTop: 2 },
  recordsPill: {
    borderWidth: 1,
    borderColor: '#fff',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(0,0,0,0.12)',
  },
  recordsPillText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  promoBanner: {
    borderRadius: 12,
    padding: 11,
    marginBottom: 14,
  },
  promoBannerText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  methodHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  methodTitle: { fontSize: 15, fontWeight: '800', color: COLORS.textDark },
  countryPill: {
    backgroundColor: COLORS.cardWhite,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.divider,
  },
  countryText: { fontSize: 12, fontWeight: '700', color: COLORS.textDark },
  gatewayBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardWhite,
    borderRadius: 12,
    padding: 10,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    marginBottom: 10,
  },
  gwName: { fontSize: 14, fontWeight: '800', color: COLORS.textDark },
  gwMode: { fontSize: 11, color: COLORS.emeraldMid, fontWeight: '700' },
  payMethodRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  payChip: {
    flex: 1,
    backgroundColor: COLORS.cardWhite,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.divider,
  },
  payChipActive: { backgroundColor: COLORS.goldPrimary, borderColor: COLORS.goldDark },
  payChipText: { fontSize: 12, fontWeight: '800', color: COLORS.textMuted },
  sandboxBox: {
    backgroundColor: '#e7f8ee',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderColor: COLORS.emeraldBright,
    marginBottom: 12,
  },
  sandboxTitle: { fontSize: 13, fontWeight: '800', color: COLORS.emeraldDeep },
  sandboxSub: { fontSize: 11, color: COLORS.emeraldDark, marginVertical: 6 },
  sandboxBtn: { borderRadius: 16, paddingVertical: 10, alignItems: 'center' },
  pkgGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  pkgCard: {
    width: '31%',
    backgroundColor: COLORS.cardWhite,
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.divider,
  },
  pkgBadge: {
    backgroundColor: '#e55c3c',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginBottom: 6,
  },
  pkgBadgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },
  pkgCoinIcon: { fontSize: 26 },
  pkgCoins: { fontSize: 15, fontWeight: '900', color: COLORS.textDark, marginTop: 4 },
  pkgBonus: { fontSize: 11, color: COLORS.textMuted, marginBottom: 8 },
  pkgPriceBtn: {
    width: '100%',
    borderRadius: 14,
    paddingVertical: 6,
    alignItems: 'center',
  },
  pkgPriceText: { color: COLORS.textDark, fontWeight: '800', fontSize: 12 },
  payoutCard: {
    backgroundColor: COLORS.cardWhite,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.divider,
    marginBottom: 16,
  },
  payoutTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textDark },
  payoutSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 4, marginBottom: 10 },
  inputLbl: { fontSize: 12, fontWeight: '700', color: COLORS.textDark, marginBottom: 4 },
  input: {
    backgroundColor: COLORS.sandstone,
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    marginBottom: 10,
    color: COLORS.textDark,
  },
  payoutBtn: { borderRadius: 20, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  histTitle: { fontSize: 15, fontWeight: '800', color: COLORS.textDark, marginBottom: 8 },
  histRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.cardWhite,
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.divider,
  },
  histMain: { fontSize: 13, fontWeight: '700', color: COLORS.textDark },
  histSub: { fontSize: 11, color: COLORS.textMuted },
  histStatus: { fontSize: 12, fontWeight: '800', color: COLORS.goldDark },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textDark },
});

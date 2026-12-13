import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Share,
  RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import { COLORS, GRADIENTS } from '../theme/tokens';

interface RewardsSummary {
  inviteCode: string;
  invitedCount: number;
  inviteRewardGemsPerUser: number;
  totalInviteGems: number;
  totalCreatorDiamonds: number;
  totalCreatorInr: number;
  withdrawableDiamonds: number;
  withdrawableInr: number;
  coinBalance: number;
  gemBalance: number;
  checkinStreak: number;
  checkedInToday: boolean;
  recentActivity: {
    tx_type: string;
    currency: string;
    delta: number;
    name: string;
    user_level: number;
    avatar_url: string;
  }[];
}

/**
 * Center "$" Tab matching Screenshot 1 (Deep Emerald & Gold Invite/Creator Rewards Center).
 * Displays real server-verified Gems, Referral Code, and Creator Diamond INR earnings.
 */
export function InviteRewardsScreen({ navigation }: { navigation: any }) {
  const insets = useSafeAreaInsets();
  const { user, refreshUser } = useAuth();
  const [segment, setSegment] = useState<'coins' | 'inr' | 'privileges'>('inr');
  const [summary, setSummary] = useState<RewardsSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [checkinVisible, setCheckinVisible] = useState(false);

  const loadSummary = useCallback(async () => {
    const res = await apiRequest<RewardsSummary>('/api/rewards/summary');
    setSummary(res);
  }, []);

  useEffect(() => {
    loadSummary().catch(() => {});
  }, [loadSummary]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadSummary(), refreshUser()]).catch(() => {});
    setRefreshing(false);
  };

  const handleShareInvite = async () => {
    const code = summary?.inviteCode || user?.inviteCode || '';
    await Share.share({
      message: `Join me on AuraParty for live chatrooms, safe social trivia & creator gifting! Use my invite code: ${code}`,
    });
  };

  return (
    <LinearGradient colors={GRADIENTS.emeraldBg} style={{ flex: 1 }}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.goldLight} />}
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: Math.max(insets.top, 12) + 6 },
        ]}
      >
        {/* Top Title matching Screenshot 1 */}
        <View style={styles.headerRow}>
          <View style={{ width: 28 }} />
          <Text style={styles.headerTitle}>Invite & Creator Hub</Text>
          <TouchableOpacity onPress={onRefresh}>
            <Text style={styles.refreshIcon}>↻</Text>
          </TouchableOpacity>
        </View>

        {/* 3 Segment Pills: Coins | INR Creator | Privileges */}
        <View style={styles.segmentContainer}>
          {[
            { key: 'coins', label: 'Coins' },
            { key: 'inr', label: 'INR (Creator)' },
            { key: 'privileges', label: 'Privileges' },
          ].map((item) => {
            const active = segment === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                onPress={() => setSegment(item.key as any)}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Hero Treasure Chest Banner matching Screenshot 1 */}
        <LinearGradient
          colors={['#176b43', '#0a3f29', '#124e34']}
          style={styles.heroCard}
        >
          <Text style={styles.heroArt}>💎 👑 🪙</Text>
          <Text style={styles.heroSub}>
            {segment === 'coins'
              ? 'Recharge Coins via Cashfree UPI/Cards'
              : segment === 'privileges'
              ? 'Level up VIP & Host Badges transparently'
              : 'Earn 70% Creator Diamonds on room gifts'}
          </Text>
          <View style={styles.heroAmountRow}>
            <Text style={styles.heroLead}>
              {segment === 'coins'
                ? 'Your Coins:'
                : segment === 'privileges'
                ? 'Free Gems:'
                : 'Withdrawable:'}
            </Text>
            <Text style={styles.heroBigValue}>
              {segment === 'coins'
                ? `🪙 ${(summary?.coinBalance ?? user?.coinBalance ?? 0).toLocaleString()}`
                : segment === 'privileges'
                ? `💎 ${(summary?.gemBalance ?? user?.gemBalance ?? 0).toLocaleString()}`
                : `₹${(summary?.withdrawableInr ?? 0).toFixed(2)}`}
            </Text>
          </View>
        </LinearGradient>

        {/* Transparent Economy Stats Strip */}
        <View style={styles.countdownWrap}>
          <Text style={styles.countdownTitle}>Verified Ledger Summary</Text>
          <View style={styles.circlesRow}>
            {[
              { val: String(summary?.invitedCount || 0), lbl: 'Invited' },
              { val: String(summary?.totalInviteGems || 0), lbl: 'Invite Gems' },
              { val: String(summary?.totalCreatorDiamonds || 0), lbl: 'Diamonds' },
              { val: `Lv.${user?.userLevel || 1}`, lbl: 'Level' },
            ].map((c) => (
              <View key={c.lbl} style={styles.circleItem}>
                <View style={styles.circleRing}>
                  <Text style={styles.circleVal}>{c.val}</Text>
                </View>
                <Text style={styles.circleLbl}>{c.lbl}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Live Verified Activity Ticker */}
        <View style={styles.tickerBar}>
          <Text style={styles.tickerText} numberOfLines={1}>
            {summary?.recentActivity?.[0]
              ? `${summary.recentActivity[0].avatar_url} ${summary.recentActivity[0].name} (Lv.${summary.recentActivity[0].user_level}) +${summary.recentActivity[0].delta} ${summary.recentActivity[0].currency}`
              : '👑 All rewards and creator gifts are logged on your verified ledger.'}
          </Text>
        </View>

        {/* Sandstone Reward Summary Card matching Screenshot 1 bottom card */}
        <View style={styles.sandCard}>
          <TouchableOpacity
            onPress={() => setCheckinVisible(true)}
            style={styles.receiveBadge}
          >
            <Text style={styles.receiveBadgeText}>🎁 receive</Text>
          </TouchableOpacity>

          <View style={styles.sandRow}>
            <View style={styles.userAvatarBox}>
              <Text style={{ fontSize: 28 }}>{user?.avatarUrl || '🎧'}</Text>
              <View style={styles.lvBadge}>
                <Text style={styles.lvText}>Lv.{user?.userLevel || 1}</Text>
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.totalRewardLabel}>
                Verified Creator Earnings (10 💎 = ₹1)
              </Text>
              <Text style={styles.totalRewardAmount}>
                ₹{(summary?.withdrawableInr ?? 0).toFixed(2)}
              </Text>
              <Text style={styles.inviteCodeLabel}>
                Your Invite Code: {summary?.inviteCode || user?.inviteCode}
              </Text>
            </View>
          </View>

          <TouchableOpacity onPress={handleShareInvite} activeOpacity={0.85}>
            <LinearGradient colors={GRADIENTS.emeraldButton} style={styles.inviteCta}>
              <Text style={styles.inviteCtaText}>Invite users (Share Code) ↗</Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => navigation.navigate('Wallet')}
            style={styles.walletLinkBtn}
          >
            <Text style={styles.walletLinkText}>
              Open Wallet & Cashfree Payouts →
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <DailyCheckinModal
        visible={checkinVisible}
        onClose={() => setCheckinVisible(false)}
        streak={summary?.checkinStreak || 0}
        checkedInToday={summary?.checkedInToday || false}
        onSuccess={() => {
          loadSummary().catch(() => {});
          refreshUser().catch(() => {});
        }}
      />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 14, paddingBottom: 32 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerTitle: { color: '#fff', fontSize: 19, fontWeight: '800' },
  refreshIcon: { color: '#fff', fontSize: 22, fontWeight: '700' },
  segmentContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 24,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    marginBottom: 14,
  },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 20, alignItems: 'center' },
  segmentBtnActive: {
    backgroundColor: COLORS.emeraldBright,
    borderWidth: 1,
    borderColor: COLORS.goldLight,
  },
  segmentText: { color: '#c4b898', fontWeight: '700', fontSize: 12 },
  segmentTextActive: { color: '#fff', fontWeight: '800' },
  heroCard: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 2,
    borderColor: COLORS.goldPrimary,
    alignItems: 'center',
    marginBottom: 14,
  },
  heroArt: { fontSize: 44, marginBottom: 8 },
  heroSub: { color: COLORS.goldLight, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  heroAmountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 10,
    marginTop: 10,
  },
  heroLead: { color: '#d7f7e4', fontSize: 16, fontWeight: '700' },
  heroBigValue: { color: COLORS.goldPrimary, fontSize: 28, fontWeight: '900' },
  countdownWrap: { alignItems: 'center', marginBottom: 12 },
  countdownTitle: { color: COLORS.goldLight, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  circlesRow: { flexDirection: 'row', gap: 10 },
  circleItem: { alignItems: 'center' },
  circleRing: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: COLORS.goldPrimary,
    backgroundColor: 'rgba(20,148,72,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleVal: { color: '#fff', fontWeight: '900', fontSize: 13 },
  circleLbl: { color: COLORS.textEmeraldMuted, fontSize: 10, marginTop: 4 },
  tickerBar: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(245,194,66,0.25)',
  },
  tickerText: { color: '#a8f2c8', fontSize: 12, textAlign: 'center', fontWeight: '600' },
  sandCard: {
    backgroundColor: COLORS.sandstone,
    borderRadius: 20,
    padding: 16,
    borderWidth: 2,
    borderColor: COLORS.goldPrimary,
  },
  receiveBadge: {
    position: 'absolute',
    right: 12,
    top: -12,
    backgroundColor: COLORS.goldLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.goldRich,
  },
  receiveBadgeText: { fontSize: 11, fontWeight: '800', color: COLORS.textDark },
  sandRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 },
  userAvatarBox: { alignItems: 'center' },
  lvBadge: {
    backgroundColor: COLORS.emeraldBright,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    marginTop: -4,
  },
  lvText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  totalRewardLabel: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700' },
  totalRewardAmount: { color: '#d4492b', fontSize: 26, fontWeight: '900', marginVertical: 2 },
  inviteCodeLabel: { color: COLORS.emeraldMid, fontSize: 12, fontWeight: '800' },
  inviteCta: {
    borderRadius: 24,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.goldPrimary,
  },
  inviteCtaText: { color: COLORS.goldLight, fontWeight: '900', fontSize: 16 },
  walletLinkBtn: { marginTop: 10, alignItems: 'center' },
  walletLinkText: { color: COLORS.emeraldMid, fontWeight: '800', fontSize: 13 },
});

import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { OrnateHeader } from '../components/OrnateHeader';
import { COLORS, GRADIENTS } from '../theme/tokens';

interface NoticeRow {
  id: string;
  title: string;
  body: string;
  created_at: string;
}

interface LedgerRow {
  id: string;
  currency: string;
  delta: number;
  balance_after: number;
  tx_type: string;
  note: string;
  created_at: string;
}

interface FriendRow {
  id: string;
  uid: string;
  name: string;
  avatar_url: string;
  vip_level: number;
  user_level: number;
  is_following: number;
}

interface DmRow {
  id: string;
  sender_id: string;
  content: string;
  created_at: string;
}

export function MessagesScreen() {
  const { user } = useAuth();
  const [tab, setTab] = useState<'message' | 'friends'>('message');
  const [notices, setNotices] = useState<NoticeRow[]>([]);
  const [records, setRecords] = useState<LedgerRow[]>([]);
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [expandedSection, setExpandedSection] = useState<'notice' | 'records' | null>('notice');
  const [refreshing, setRefreshing] = useState(false);

  // Direct Message chat modal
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

  const onRefresh = async () => {
    setRefreshing(true);
    await loadSummary().catch(() => {});
    setRefreshing(false);
  };

  const openChatWithPeer = async (peer: FriendRow) => {
    setActivePeer(peer);
    const res = await apiRequest<{ messages: DmRow[] }>(`/api/messages/dm/${peer.id}`);
    setDmMessages(res.messages);
  };

  const sendDm = async () => {
    if (!activePeer || !dmText.trim()) return;
    const res = await apiRequest<{ message: DmRow }>('/api/messages/dm', {
      method: 'POST',
      body: { receiverId: activePeer.id, content: dmText.trim() },
    });
    setDmMessages((prev) => [...prev, res.message]);
    setDmText('');
  };

  return (
    <View style={styles.root}>
      {/* Screenshot 2 Header: Message | Friends */}
      <OrnateHeader
        tabs={[
          { key: 'message', label: 'Message' },
          { key: 'friends', label: 'Friends' },
        ]}
        activeTab={tab}
        onTabChange={(k) => setTab(k as any)}
        rightElement={
          <TouchableOpacity onPress={onRefresh}>
            <Text style={{ fontSize: 18 }}>💬</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.scroll}
      >
        {/* Annual Celebration Promo Banner matching Screenshot 2 */}
        <LinearGradient colors={['#5c2808', '#a35114', '#5c2808']} style={styles.banner}>
          <Text style={styles.bannerTitle}>🏆 वार्षिक प्रायोजक • Creator Celebration 🏆</Text>
          <Text style={styles.bannerSub}>Transparent Rewards & Verified Ledger Records</Text>
        </LinearGradient>

        {tab === 'message' ? (
          <>
            {/* Notice Row matching Screenshot 2 */}
            <TouchableOpacity
              style={styles.rowCard}
              onPress={() =>
                setExpandedSection(expandedSection === 'notice' ? null : 'notice')
              }
            >
              <View style={styles.greenIcon}>
                <Text style={{ fontSize: 22 }}>🔔</Text>
                {notices.length > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{notices.length}</Text>
                  </View>
                ) : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Notice</Text>
                <Text style={styles.rowPreview} numberOfLines={1}>
                  {notices[0]?.title || 'System notifications & safety updates'}
                </Text>
              </View>
              <Text style={styles.chevron}>{expandedSection === 'notice' ? '⌄' : '›'}</Text>
            </TouchableOpacity>

            {expandedSection === 'notice' ? (
              <View style={styles.expandedList}>
                {notices.map((n) => (
                  <View key={n.id} style={styles.subCard}>
                    <Text style={styles.subCardTitle}>{n.title}</Text>
                    <Text style={styles.subCardBody}>{n.body}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Reward Records Row matching Screenshot 2 */}
            <TouchableOpacity
              style={styles.rowCard}
              onPress={() =>
                setExpandedSection(expandedSection === 'records' ? null : 'records')
              }
            >
              <View style={styles.greenIcon}>
                <Text style={{ fontSize: 22 }}>🎁</Text>
                {records.length > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{records.length}</Text>
                  </View>
                ) : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Reward Records</Text>
                <Text style={styles.rowPreview} numberOfLines={1}>
                  {records[0]?.note || 'Your verified Coin, Diamond & Gem ledger'}
                </Text>
              </View>
              <Text style={styles.chevron}>{expandedSection === 'records' ? '⌄' : '›'}</Text>
            </TouchableOpacity>

            {expandedSection === 'records' ? (
              <View style={styles.expandedList}>
                {records.map((r) => (
                  <View key={r.id} style={styles.subCard}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={styles.subCardTitle}>{r.tx_type}</Text>
                      <Text
                        style={{
                          fontWeight: '800',
                          color: r.delta >= 0 ? COLORS.emeraldMid : COLORS.danger,
                        }}
                      >
                        {r.delta >= 0 ? `+${r.delta}` : r.delta} {r.currency}
                      </Text>
                    </View>
                    <Text style={styles.subCardBody}>{r.note}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : (
          friends.map((f) => (
            <TouchableOpacity
              key={f.id}
              style={styles.rowCard}
              onPress={() => openChatWithPeer(f)}
            >
              <View style={styles.friendAvatar}>
                <Text style={{ fontSize: 24 }}>{f.avatar_url || '🌟'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{f.name}</Text>
                <Text style={styles.rowPreview}>
                  UID: {f.uid} • Lv.{f.user_level} • VIP {f.vip_level}
                </Text>
              </View>
              <View style={styles.dmPill}>
                <Text style={styles.dmPillText}>Chat</Text>
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      {/* Direct Message Modal */}
      <Modal
        visible={Boolean(activePeer)}
        transparent
        animationType="slide"
        onRequestClose={() => setActivePeer(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.dmModal}>
            <View style={styles.dmHeader}>
              <Text style={styles.dmTitle}>
                {activePeer?.avatar_url} {activePeer?.name}
              </Text>
              <TouchableOpacity onPress={() => setActivePeer(null)}>
                <Text style={{ fontSize: 18, color: COLORS.textDark }}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ flex: 1, marginVertical: 10 }}>
              {dmMessages.length === 0 ? (
                <Text style={{ color: COLORS.textMuted, textAlign: 'center', marginTop: 20 }}>
                  Start a conversation with {activePeer?.name}!
                </Text>
              ) : (
                dmMessages.map((m) => {
                  const mine = m.sender_id === user?.id;
                  return (
                    <View
                      key={m.id}
                      style={[
                        styles.dmBubble,
                        mine ? styles.dmBubbleMine : styles.dmBubblePeer,
                      ]}
                    >
                      <Text style={{ color: mine ? '#fff' : COLORS.textDark }}>
                        {m.content}
                      </Text>
                    </View>
                  );
                })
              )}
            </ScrollView>
            <View style={styles.dmInputRow}>
              <TextInput
                value={dmText}
                onChangeText={setDmText}
                placeholder="Type message..."
                placeholderTextColor={COLORS.textMuted}
                style={styles.dmInput}
              />
              <TouchableOpacity onPress={sendDm}>
                <LinearGradient colors={GRADIENTS.emeraldButton} style={styles.dmSendBtn}>
                  <Text style={{ color: '#fff', fontWeight: '800' }}>Send</Text>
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
  scroll: { padding: 12, paddingBottom: 40 },
  banner: {
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.goldPrimary,
    marginBottom: 14,
  },
  bannerTitle: { color: COLORS.goldLight, fontWeight: '900', fontSize: 16 },
  bannerSub: { color: '#ffe3b3', fontSize: 11, marginTop: 3 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
    gap: 12,
  },
  greenIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.emeraldBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: COLORS.danger,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  rowTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textDark },
  rowPreview: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  chevron: { fontSize: 22, color: COLORS.textMuted, paddingHorizontal: 4 },
  expandedList: { paddingVertical: 6, gap: 8 },
  subCard: {
    backgroundColor: COLORS.sandstone,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.divider,
  },
  subCardTitle: { fontSize: 13, fontWeight: '800', color: COLORS.textDark },
  subCardBody: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  friendAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.sandstone,
    borderWidth: 1.5,
    borderColor: COLORS.goldPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dmPill: {
    backgroundColor: COLORS.goldLight,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.goldRich,
  },
  dmPillText: { fontSize: 12, fontWeight: '800', color: COLORS.textDark },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  dmModal: {
    height: '72%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 16,
  },
  dmHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  dmTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textDark },
  dmBubble: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    marginBottom: 8,
    maxWidth: '80%',
  },
  dmBubbleMine: { backgroundColor: COLORS.emeraldMid, alignSelf: 'flex-end' },
  dmBubblePeer: { backgroundColor: COLORS.sandstone, alignSelf: 'flex-start' },
  dmInputRow: { flexDirection: 'row', gap: 8 },
  dmInput: {
    flex: 1,
    backgroundColor: COLORS.sandstone,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 9,
    color: COLORS.textDark,
  },
  dmSendBtn: { borderRadius: 18, paddingHorizontal: 18, paddingVertical: 10 },
});

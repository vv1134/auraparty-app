import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Modal,
  TextInput,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { OrnateHeader } from '../components/OrnateHeader';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import { COLORS, GRADIENTS } from '../theme/tokens';

interface RoomRow {
  id: string;
  room_code: string;
  title: string;
  host_id: string;
  host_name: string;
  host_avatar: string;
  host_vip: number;
  member_count: number;
  heat_score: number;
  is_featured: number;
  featured_rank: number | null;
}

export function PartyScreen({ navigation }: { navigation: any }) {
  const { user, refreshUser } = useAuth();
  const [headerTab, setHeaderTab] = useState<'mine' | 'party' | 'events'>('party');
  const [filterPill, setFilterPill] = useState<'popular' | 'new'>('popular');
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [createVisible, setCreateVisible] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAnnouncement, setNewAnnouncement] = useState('');
  const [checkinVisible, setCheckinVisible] = useState(false);
  const [checkedInToday, setCheckedInToday] = useState(false);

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

  const onRefresh = async () => {
    setRefreshing(true);
    await loadRooms().catch(() => {});
    setRefreshing(false);
  };

  const handleCreateRoom = async () => {
    if (!newTitle.trim()) return;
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
    navigation.navigate('Room', { roomId: res.room.id });
  };

  const featuredRooms = rooms.filter((r) => r.is_featured === 1).slice(0, 2);
  const listRooms = rooms.filter((r) => !featuredRooms.some((f) => f.id === r.id));

  return (
    <View style={styles.root}>
      {/* Screenshot 7 Top Header: Mine | Party | Events + right action icons */}
      <OrnateHeader
        tabs={[
          { key: 'mine', label: 'Mine' },
          { key: 'party', label: 'Party' },
          { key: 'events', label: 'Events', badgeDot: true },
        ]}
        activeTab={headerTab}
        onTabChange={(k) => setHeaderTab(k as any)}
        rightElement={
          <View style={styles.headerIcons}>
            <TouchableOpacity
              onPress={() => setCheckinVisible(true)}
              style={styles.iconPill}
            >
              <Text style={styles.iconEmoji}>✅</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate('Rankings', { initialTab: 'gift' })}
              style={styles.iconPill}
            >
              <Text style={styles.iconEmoji}>📊</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setCreateVisible(true)}
              style={styles.iconPill}
            >
              <Text style={styles.iconEmoji}>➕</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Promo Strip matching "पुरस्कार जीतने के लिए उपहार दें" */}
        <LinearGradient colors={['#2c1406', '#5c260a', '#2c1406']} style={styles.promoStrip}>
          <Text style={styles.promoTitle}>🏆 पुरस्कार जीतने के लिए क्रिएटर्स को उपहार दें 🏆</Text>
        </LinearGradient>

        {/* 3 Ranking Cards matching Gift Ranking / CP Ranking / Family */}
        <View style={styles.rankingRow}>
          <TouchableOpacity
            style={styles.rankCardWrap}
            onPress={() => navigation.navigate('Rankings', { initialTab: 'gift' })}
          >
            <LinearGradient colors={GRADIENTS.giftRankCard} style={styles.rankCard}>
              <Text style={styles.rankCardTitle}>Gift Ranking</Text>
              <Text style={styles.rankCardEmblem}>👑</Text>
              <Text style={styles.rankSub}>Top Creators</Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.rankCardWrap}
            onPress={() => navigation.navigate('Rankings', { initialTab: 'cp' })}
          >
            <LinearGradient colors={GRADIENTS.cpRankCard} style={styles.rankCard}>
              <Text style={styles.rankCardTitle}>CP Ranking</Text>
              <Text style={styles.rankCardEmblem}>💜</Text>
              <Text style={styles.rankSub}>Level Leaders</Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.rankCardWrap}
            onPress={() => navigation.navigate('Rankings', { initialTab: 'family' })}
          >
            <LinearGradient colors={GRADIENTS.familyRankCard} style={styles.rankCard}>
              <Text style={styles.rankCardTitle}>Family</Text>
              <Text style={styles.rankCardEmblem}>🏰</Text>
              <Text style={styles.rankSub}>Top Rooms</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* Popular / New Filter Pills */}
        <View style={styles.filterRow}>
          <TouchableOpacity onPress={() => setFilterPill('popular')}>
            <LinearGradient
              colors={filterPill === 'popular' ? GRADIENTS.emeraldButton : ['#f7ecd1', '#ebd9af']}
              style={[styles.filterPill, filterPill === 'popular' && styles.filterPillActive]}
            >
              <Text
                style={[
                  styles.filterText,
                  filterPill === 'popular' && { color: '#fff', fontWeight: '800' },
                ]}
              >
                🔥 Popular
              </Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setFilterPill('new')}>
            <LinearGradient
              colors={filterPill === 'new' ? GRADIENTS.emeraldButton : ['#f7ecd1', '#ebd9af']}
              style={[styles.filterPill, filterPill === 'new' && styles.filterPillActive]}
            >
              <Text
                style={[
                  styles.filterText,
                  filterPill === 'new' && { color: '#fff', fontWeight: '800' },
                ]}
              >
                ✨ New
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* 2 Featured Spotlight Room Cards matching 1 (Emerald/Gold) and 2 (Ice Blue) */}
        {featuredRooms.length > 0 ? (
          <View style={styles.featuredRow}>
            {featuredRooms.map((room, idx) => (
              <TouchableOpacity
                key={room.id}
                style={{ flex: 1 }}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('Room', { roomId: room.id })}
              >
                <LinearGradient
                  colors={idx === 0 ? GRADIENTS.featuredGreen : GRADIENTS.featuredIce}
                  style={styles.featuredCard}
                >
                  <View style={styles.featuredRankBadge}>
                    <Text style={styles.featuredRankText}>{idx + 1}</Text>
                  </View>
                  <Text style={styles.featuredLabel}>
                    {idx === 0 ? 'Recommended Room' : 'Trending Live'}
                  </Text>
                  <Text style={styles.featuredAvatar}>{room.host_avatar || '🎙️'}</Text>
                  <Text style={styles.featuredTitle} numberOfLines={1}>
                    🇮🇳 {room.title}
                  </Text>
                  <View style={styles.featuredFooter}>
                    <Text style={styles.featuredHost} numberOfLines={1}>
                      {room.host_name}
                    </Text>
                    <Text style={styles.featuredCount}>📊 {room.member_count}</Text>
                  </View>
                </LinearGradient>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        {/* Room List Rows matching Screenshot 7 */}
        {listRooms.map((room) => (
          <TouchableOpacity
            key={room.id}
            style={styles.roomRowCard}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('Room', { roomId: room.id })}
          >
            <View style={styles.roomSquareAvatar}>
              <Text style={{ fontSize: 30 }}>{room.host_avatar || '🎧'}</Text>
            </View>
            <View style={styles.roomRowInfo}>
              <Text style={styles.roomTitle} numberOfLines={1}>
                🇮🇳 {room.title}
              </Text>
              <Text style={styles.roomHostName} numberOfLines={1}>
                {room.host_avatar} {room.host_name}
              </Text>
              <View style={styles.badgesLine}>
                <LinearGradient colors={GRADIENTS.vipCard} style={styles.vipPill}>
                  <Text style={styles.vipPillText}>VIP {room.host_vip || 1}</Text>
                </LinearGradient>
                <View style={styles.safeGameBadge}>
                  <Text style={styles.safeGameText}>🎮 Quiz • TTT</Text>
                </View>
                <View style={styles.countPill}>
                  <Text style={styles.countText}>📊 {room.member_count}</Text>
                </View>
              </View>
            </View>
          </TouchableOpacity>
        ))}

        {rooms.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>No rooms yet in this tab. Tap ➕ to start one!</Text>
          </View>
        ) : null}
      </ScrollView>

      {/* Floating Daily Check-in Gift Shortcut */}
      <TouchableOpacity
        style={styles.floatingGift}
        onPress={() => setCheckinVisible(true)}
        activeOpacity={0.85}
      >
        <Text style={{ fontSize: 28 }}>🎁</Text>
        <View style={styles.receivePill}>
          <Text style={styles.receiveText}>receive</Text>
        </View>
      </TouchableOpacity>

      {/* Create Room Modal */}
      <Modal
        visible={createVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCreateVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>🎙 Create Live Chatroom</Text>
            <TextInput
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder="Room Title (e.g. Evening Music & Quiz)"
              placeholderTextColor={COLORS.textMuted}
              style={styles.modalInput}
            />
            <TextInput
              value={newAnnouncement}
              onChangeText={setNewAnnouncement}
              placeholder="Room Announcement (optional)"
              placeholderTextColor={COLORS.textMuted}
              style={styles.modalInput}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setCreateVisible(false)}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleCreateRoom} style={{ flex: 1 }}>
                <LinearGradient colors={GRADIENTS.emeraldButton} style={styles.createBtn}>
                  <Text style={styles.createText}>Go Live</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <DailyCheckinModal
        visible={checkinVisible}
        onClose={() => setCheckinVisible(false)}
        streak={user?.checkinStreak || 0}
        checkedInToday={checkedInToday}
        onSuccess={() => {
          refreshUser().catch(() => {});
          loadRooms().catch(() => {});
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgLight },
  headerIcons: { flexDirection: 'row', gap: 8 },
  iconPill: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(13, 84, 53, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconEmoji: { fontSize: 14 },
  scrollContent: { padding: 12, paddingBottom: 90 },
  promoStrip: {
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.goldPrimary,
    marginBottom: 12,
  },
  promoTitle: { color: COLORS.goldLight, fontWeight: '800', fontSize: 13 },
  rankingRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  rankCardWrap: { flex: 1 },
  rankCard: {
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.goldPrimary,
  },
  rankCardTitle: { color: '#fff', fontWeight: '800', fontSize: 12 },
  rankCardEmblem: { fontSize: 28, marginVertical: 4 },
  rankSub: { color: COLORS.goldLight, fontSize: 10, fontWeight: '700' },
  filterRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  filterPill: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
  },
  filterPillActive: { borderColor: COLORS.emeraldGlow },
  filterText: { color: COLORS.textDark, fontWeight: '700', fontSize: 13 },
  featuredRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  featuredCard: {
    borderRadius: 16,
    padding: 10,
    borderWidth: 2,
    borderColor: COLORS.goldPrimary,
    minHeight: 138,
    justifyContent: 'space-between',
  },
  featuredRankBadge: {
    position: 'absolute',
    top: -6,
    alignSelf: 'center',
    backgroundColor: COLORS.goldPrimary,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  featuredRankText: { color: COLORS.textDark, fontWeight: '900', fontSize: 12 },
  featuredLabel: {
    color: COLORS.goldLight,
    fontSize: 10,
    fontWeight: '800',
    marginTop: 10,
    textAlign: 'center',
  },
  featuredAvatar: { fontSize: 34, textAlign: 'center', marginVertical: 4 },
  featuredTitle: { color: '#fff', fontWeight: '800', fontSize: 13 },
  featuredFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  featuredHost: { color: '#e6f7ee', fontSize: 11, flex: 1 },
  featuredCount: { color: COLORS.goldLight, fontSize: 11, fontWeight: '800' },
  roomRowCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.cardWhite,
    borderRadius: 14,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.divider,
    alignItems: 'center',
  },
  roomSquareAvatar: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: COLORS.sandstone,
    borderWidth: 1.5,
    borderColor: COLORS.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  roomRowInfo: { flex: 1 },
  roomTitle: { fontSize: 15, fontWeight: '800', color: COLORS.textDark },
  roomHostName: { fontSize: 12, color: COLORS.textMuted, marginTop: 3 },
  badgesLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  vipPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  vipPillText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  safeGameBadge: {
    backgroundColor: COLORS.sandstone,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
  },
  safeGameText: { color: COLORS.textDark, fontSize: 10, fontWeight: '700' },
  countPill: {
    marginLeft: 'auto',
    backgroundColor: COLORS.sandstoneMuted,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  countText: { color: COLORS.textDark, fontSize: 11, fontWeight: '700' },
  emptyBox: { padding: 30, alignItems: 'center' },
  emptyText: { color: COLORS.textMuted, fontSize: 13 },
  floatingGift: {
    position: 'absolute',
    right: 14,
    bottom: 18,
    alignItems: 'center',
  },
  receivePill: {
    backgroundColor: COLORS.goldPrimary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fff',
    marginTop: -4,
  },
  receiveText: { fontSize: 10, fontWeight: '800', color: COLORS.textDark },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.cardWhite,
    borderRadius: 20,
    padding: 18,
    borderWidth: 2,
    borderColor: COLORS.goldPrimary,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textDark, marginBottom: 12 },
  modalInput: {
    backgroundColor: COLORS.sandstone,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    marginBottom: 10,
    color: COLORS.textDark,
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  cancelBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: COLORS.sandstoneMuted,
  },
  cancelText: { color: COLORS.textDark, fontWeight: '700' },
  createBtn: { borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  createText: { color: '#fff', fontWeight: '800', fontSize: 14 },
});

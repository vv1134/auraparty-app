import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  Modal,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiRequest, getWsUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { GiftItem, GiftModal, SeatMember } from '../components/GiftModal';
import { MiniGamesDrawer, RoomGamesState } from '../components/MiniGamesDrawer';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import { COLORS, GRADIENTS } from '../theme/tokens';

interface RoomDetail {
  id: string;
  room_code: string;
  title: string;
  host_id: string;
  host_name: string;
  host_avatar: string;
  theme_id: string;
  announcement: string;
  heat_score: number;
}

interface RoomTheme {
  id: string;
  name: string;
  bgTop: string;
  bgBottom: string;
  accent: string;
}

interface RoomMessage {
  id: string;
  user_id: string;
  sender_name: string;
  sender_avatar?: string;
  sender_vip?: number;
  type: 'chat' | 'gift' | 'system' | 'game';
  content: string;
  created_at: string;
}

export function RoomScreen({ route, navigation }: { route: any; navigation: any }) {
  const { roomId } = route.params;
  const insets = useSafeAreaInsets();
  const { user, refreshUser } = useAuth();

  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [seats, setSeats] = useState<(SeatMember & { charm_in_room: number; is_muted: number })[]>([]);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [themes, setThemes] = useState<RoomTheme[]>([]);
  const [gifts, setGifts] = useState<GiftItem[]>([]);
  const [chatFilter, setChatFilter] = useState<'all' | 'chat'>('all');
  const [chatText, setChatText] = useState('');
  const [giftModalVisible, setGiftModalVisible] = useState(false);
  const [gamesVisible, setGamesVisible] = useState(false);
  const [themeModalVisible, setThemeModalVisible] = useState(false);
  const [checkinVisible, setCheckinVisible] = useState(false);
  const [gamesState, setGamesState] = useState<RoomGamesState | null>(null);
  const [giftBanner, setGiftBanner] = useState<string>('');

  const wsRef = useRef<WebSocket | null>(null);

  const loadRoom = useCallback(async () => {
    const [roomRes, giftsRes] = await Promise.all([
      apiRequest<{
        room: RoomDetail;
        seats: (SeatMember & { charm_in_room: number; is_muted: number })[];
        messages: RoomMessage[];
        themes: RoomTheme[];
      }>(`/api/rooms/${roomId}`),
      apiRequest<{ gifts: GiftItem[] }>('/api/gifts'),
    ]);
    setRoom(roomRes.room);
    setSeats(roomRes.seats);
    setMessages(roomRes.messages);
    setThemes(roomRes.themes);
    setGifts(giftsRes.gifts);
  }, [roomId]);

  useEffect(() => {
    loadRoom().catch(() => {});
  }, [loadRoom]);

  useEffect(() => {
    const ws = new WebSocket(getWsUrl());
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'join_room', roomId }));
    };

    ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data);
        if (data.type === 'chat_message' && data.message) {
          setMessages((prev) => [...prev.slice(-79), data.message]);
        } else if (data.type === 'seats_updated' && data.seats) {
          setSeats(data.seats);
        } else if (data.type === 'gift_sent') {
          if (data.message) setMessages((prev) => [...prev.slice(-79), data.message]);
          if (data.seats) setSeats(data.seats);
          if (data.gift) {
            setGiftBanner(
              `${data.gift.senderName} sent ${data.gift.quantity}x ${data.gift.icon} ${data.gift.name} to ${data.gift.recipientName}!`
            );
            setTimeout(() => setGiftBanner(''), 3500);
          }
          refreshUser().catch(() => {});
        } else if (data.type === 'game_state' && data.games) {
          setGamesState(data.games);
        } else if (data.type === 'theme_updated') {
          setRoom((prev) => (prev ? { ...prev, theme_id: data.themeId } : prev));
        }
      } catch {
        // Ignore malformed frame
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [roomId, refreshUser]);

  const sendWs = (payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === 1) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const handleSeatTap = async (seat: SeatMember & { is_muted: number }) => {
    if (!seat.user_id) {
      try {
        const res = await apiRequest<{ seats: any[] }>(`/api/rooms/${roomId}/seats`, {
          method: 'POST',
          body: { seatNumber: seat.seat_number, action: 'take' },
        });
        setSeats(res.seats);
      } catch (err: any) {
        Alert.alert('Seat Info', err.message);
      }
      return;
    }

    if (seat.user_id === user?.id) {
      Alert.alert(`Seat #${seat.seat_number}`, 'Manage your mic seat', [
        {
          text: seat.is_muted ? 'Unmute Mic' : 'Mute Mic',
          onPress: async () => {
            const res = await apiRequest<{ seats: any[] }>(`/api/rooms/${roomId}/seats`, {
              method: 'POST',
              body: { seatNumber: seat.seat_number, action: 'toggle_mute' },
            });
            setSeats(res.seats);
          },
        },
        {
          text: 'Leave Seat',
          style: 'destructive',
          onPress: async () => {
            const res = await apiRequest<{ seats: any[] }>(`/api/rooms/${roomId}/seats`, {
              method: 'POST',
              body: { seatNumber: seat.seat_number, action: 'leave' },
            });
            setSeats(res.seats);
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]);
      return;
    }

    // Tapping another seated speaker opens Gift modal
    setGiftModalVisible(true);
  };

  const handleSendChat = () => {
    const trimmed = chatText.trim();
    if (!trimmed) return;
    sendWs({ type: 'chat', content: trimmed });
    setChatText('');
  };

  const activeTheme =
    themes.find((t) => t.id === room?.theme_id) || {
      id: 'emerald_palace',
      name: 'Emerald Crescent',
      bgTop: '#062c1e',
      bgBottom: '#0b4a33',
      accent: '#f3c14b',
    };

  const displayedMessages =
    chatFilter === 'chat' ? messages.filter((m) => m.type === 'chat') : messages;

  return (
    <LinearGradient
      colors={[activeTheme.bgTop, activeTheme.bgBottom, activeTheme.bgTop]}
      style={[styles.root, { paddingTop: Math.max(insets.top, 10) }]}
    >
      {/* Top Room Header matching Screenshot 5 */}
      <View style={styles.topHeader}>
        <View style={styles.roomBadge}>
          <Text style={styles.hostEmoji}>{room?.host_avatar || '👑'}</Text>
          <View style={{ maxWidth: 165 }}>
            <Text style={styles.roomName} numberOfLines={1}>
              {room?.title || 'Loading Room...'}
            </Text>
            <Text style={styles.roomId}>ID: {room?.room_code || '---'}</Text>
          </View>
        </View>

        <View style={styles.topControls}>
          <TouchableOpacity onPress={() => loadRoom()} style={styles.ctrlBtn}>
            <Text style={styles.ctrlIcon}>↻</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.ctrlBtn}>
            <Text style={styles.ctrlIcon}>⏻</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.subBar}>
        <View style={styles.rankChip}>
          <Text style={styles.rankChipText}>🏆 Heat: {room?.heat_score || 0}</Text>
        </View>
        <View style={styles.rankChip}>
          <Text style={styles.rankChipText}>🪙 {user?.coinBalance?.toLocaleString() || 0}</Text>
        </View>
      </View>

      {/* 8 Golden Mic Seats Grid matching Screenshot 5 */}
      <View style={styles.seatsGrid}>
        {seats.map((seat) => {
          const isHostSeat = seat.seat_number === 1;
          const occupied = Boolean(seat.user_id);
          return (
            <TouchableOpacity
              key={seat.seat_number}
              style={styles.seatWrap}
              onPress={() => handleSeatTap(seat)}
              activeOpacity={0.75}
            >
              <View
                style={[
                  styles.seatCircle,
                  occupied && styles.seatCircleOccupied,
                  isHostSeat && { borderColor: '#ffd863' },
                ]}
              >
                <Text style={styles.seatEmoji}>
                  {occupied ? seat.avatar_url || '🎤' : isHostSeat ? '🎙️' : '🪑'}
                </Text>
                {occupied && seat.is_muted ? (
                  <View style={styles.muteDot}>
                    <Text style={{ fontSize: 9 }}>🔇</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.seatLabel} numberOfLines={1}>
                {occupied ? seat.name : isHostSeat ? 'Host' : `No.${seat.seat_number}`}
              </Text>
              <Text style={styles.seatCharm}>♡ {seat.charm_in_room}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {giftBanner ? (
        <LinearGradient colors={GRADIENTS.goldCard} style={styles.giftToast}>
          <Text style={styles.giftToastText}>🎉 {giftBanner}</Text>
        </LinearGradient>
      ) : null}

      {/* Chat Filter Tabs + Safety Rules Banner */}
      <View style={styles.chatArea}>
        <View style={styles.chatTabs}>
          <TouchableOpacity onPress={() => setChatFilter('all')}>
            <Text style={[styles.chatTabText, chatFilter === 'all' && styles.chatTabActive]}>
              All
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setChatFilter('chat')}>
            <Text style={[styles.chatTabText, chatFilter === 'chat' && styles.chatTabActive]}>
              Chat
            </Text>
          </TouchableOpacity>
          {room?.host_id === user?.id ? (
            <TouchableOpacity
              onPress={() => setThemeModalVisible(true)}
              style={styles.themePill}
            >
              <Text style={styles.themePillText}>🎨 Change Theme</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.safetyNoticeBox}>
          <Text style={styles.safetyNoticeText}>
            🛡️ Safety Notice: Keep conversations respectful. Only transparent Coin gifting (70% Creator Diamonds) and safe social games are supported—no fraud or betting.
          </Text>
        </View>

        <FlatList
          data={displayedMessages}
          keyExtractor={(item) => item.id}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 12 }}
          renderItem={({ item }) => (
            <View
              style={[
                styles.msgBubble,
                item.type === 'gift' && styles.giftBubble,
                item.type === 'system' && styles.sysBubble,
              ]}
            >
              <Text style={styles.msgText}>
                <Text style={styles.msgSender}>{item.sender_name}: </Text>
                {item.content}
              </Text>
            </View>
          )}
        />

        {/* Floating right icons inside room matching Screenshot 5 */}
        <View style={styles.roomRightFloat}>
          <TouchableOpacity
            onPress={() => setCheckinVisible(true)}
            style={styles.floatShortcut}
          >
            <Text style={{ fontSize: 22 }}>🎁</Text>
            <Text style={styles.floatLabel}>receive</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setGamesVisible(true)}
            style={styles.floatShortcut}
          >
            <Text style={{ fontSize: 22 }}>🎮</Text>
            <Text style={styles.floatLabel}>Games</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Bottom Action Bar matching Screenshot 5 */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <TextInput
            value={chatText}
            onChangeText={setChatText}
            placeholder="Topics share with everyone"
            placeholderTextColor="#a6dec1"
            onSubmitEditing={handleSendChat}
            style={styles.chatInput}
          />
          <TouchableOpacity onPress={handleSendChat} style={styles.sendChatBtn}>
            <Text style={styles.sendChatIcon}>➤</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setGiftModalVisible(true)}>
            <LinearGradient colors={GRADIENTS.emeraldButton} style={styles.centerGiftBtn}>
              <Text style={{ fontSize: 20 }}>🎁</Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setGamesVisible(true)} style={styles.actionCircle}>
            <Text style={{ fontSize: 18 }}>🎮</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => navigation.navigate('Wallet')}
            style={styles.actionCircle}
          >
            <Text style={{ fontSize: 18 }}>🪙</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <GiftModal
        visible={giftModalVisible}
        onClose={() => setGiftModalVisible(false)}
        gifts={gifts}
        seats={seats}
        currentUserId={user?.id || ''}
        coinBalance={user?.coinBalance || 0}
        onOpenWallet={() => {
          setGiftModalVisible(false);
          navigation.navigate('Wallet');
        }}
        onSendGift={async ({ recipientId, giftId, quantity }) => {
          await apiRequest('/api/gifts/send', {
            method: 'POST',
            body: { roomId, recipientId, giftId, quantity },
          });
          await refreshUser();
        }}
      />

      <MiniGamesDrawer
        visible={gamesVisible}
        onClose={() => setGamesVisible(false)}
        games={gamesState}
        currentUserId={user?.id || ''}
        onSendWs={sendWs}
        onOpenCheckin={() => setCheckinVisible(true)}
      />

      {/* Host Room Theme Picker */}
      <Modal
        visible={themeModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setThemeModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.themeModal}>
            <Text style={styles.themeModalTitle}>Select Room Theme</Text>
            {themes.map((t) => (
              <TouchableOpacity
                key={t.id}
                onPress={async () => {
                  await apiRequest(`/api/rooms/${roomId}/theme`, {
                    method: 'PATCH',
                    body: { themeId: t.id },
                  });
                  setThemeModalVisible(false);
                }}
                style={styles.themeOption}
              >
                <View style={[styles.themeDot, { backgroundColor: t.bgBottom }]} />
                <Text style={styles.themeOptionText}>{t.name}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              onPress={() => setThemeModalVisible(false)}
              style={{ marginTop: 10, alignItems: 'center' }}
            >
              <Text style={{ color: COLORS.textMuted, fontWeight: '700' }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <DailyCheckinModal
        visible={checkinVisible}
        onClose={() => setCheckinVisible(false)}
        streak={user?.checkinStreak || 0}
        checkedInToday={false}
        onSuccess={() => refreshUser().catch(() => {})}
      />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  roomBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 24,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 8,
  },
  hostEmoji: { fontSize: 22 },
  roomName: { color: '#fff', fontWeight: '800', fontSize: 13 },
  roomId: { color: COLORS.textEmeraldMuted, fontSize: 11 },
  topControls: { flexDirection: 'row', gap: 10 },
  ctrlBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctrlIcon: { color: '#fff', fontSize: 16, fontWeight: '800' },
  subBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    marginTop: 8,
  },
  rankChip: {
    backgroundColor: 'rgba(0,0,0,0.28)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(245,194,66,0.3)',
  },
  rankChipText: { color: COLORS.goldLight, fontSize: 11, fontWeight: '700' },
  seatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 10,
    marginTop: 12,
  },
  seatWrap: {
    width: '25%',
    alignItems: 'center',
    marginBottom: 12,
  },
  seatCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    borderColor: COLORS.goldPrimary,
    backgroundColor: 'rgba(0,0,0,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatCircleOccupied: {
    backgroundColor: 'rgba(25, 156, 77, 0.35)',
    borderColor: COLORS.emeraldGlow,
  },
  seatEmoji: { fontSize: 24 },
  muteDot: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#111',
    borderRadius: 8,
    padding: 2,
  },
  seatLabel: { color: '#fff', fontSize: 11, fontWeight: '700', marginTop: 4, maxWidth: 74 },
  seatCharm: { color: '#f3b7d8', fontSize: 10 },
  giftToast: {
    marginHorizontal: 14,
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  giftToastText: { color: COLORS.textDark, fontWeight: '800', fontSize: 12, textAlign: 'center' },
  chatArea: {
    flex: 1,
    paddingHorizontal: 14,
  },
  chatTabs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: 8,
  },
  chatTabText: { color: 'rgba(255,255,255,0.55)', fontWeight: '700', fontSize: 14 },
  chatTabActive: { color: '#fff', borderBottomWidth: 2, borderBottomColor: COLORS.goldPrimary },
  themePill: {
    marginLeft: 'auto',
    backgroundColor: 'rgba(245,194,66,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.goldPrimary,
  },
  themePillText: { color: COLORS.goldLight, fontSize: 11, fontWeight: '700' },
  safetyNoticeBox: {
    backgroundColor: 'rgba(0,0,0,0.34)',
    borderRadius: 12,
    padding: 9,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(166,222,193,0.22)',
  },
  safetyNoticeText: { color: '#bde7d2', fontSize: 11, lineHeight: 16 },
  msgBubble: {
    backgroundColor: 'rgba(0,0,0,0.32)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 6,
    alignSelf: 'flex-start',
    maxWidth: '84%',
  },
  giftBubble: {
    backgroundColor: 'rgba(245,194,66,0.25)',
    borderWidth: 1,
    borderColor: COLORS.goldPrimary,
  },
  sysBubble: {
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  msgText: { color: '#fff', fontSize: 12, lineHeight: 17 },
  msgSender: { color: COLORS.goldLight, fontWeight: '800' },
  roomRightFloat: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    gap: 10,
  },
  floatShortcut: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 14,
    padding: 6,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
  },
  floatLabel: { color: COLORS.goldLight, fontSize: 10, fontWeight: '700' },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 8,
    backgroundColor: 'rgba(0,0,0,0.32)',
  },
  chatInput: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    color: '#fff',
    fontSize: 13,
  },
  sendChatBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(245,194,66,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendChatIcon: { color: COLORS.goldLight, fontSize: 14, fontWeight: '900' },
  centerGiftBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.goldLight,
  },
  actionCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 24,
  },
  themeModal: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    borderWidth: 2,
    borderColor: COLORS.goldPrimary,
  },
  themeModalTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textDark, marginBottom: 10 },
  themeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
    gap: 10,
  },
  themeDot: { width: 22, height: 22, borderRadius: 11 },
  themeOptionText: { fontSize: 14, fontWeight: '700', color: COLORS.textDark },
});

import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, GRADIENTS } from '../theme/tokens';

export interface GiftItem {
  id: string;
  name: string;
  icon: string;
  coinCost: number;
  category: string;
}

export interface SeatMember {
  seat_number: number;
  user_id: string | null;
  name?: string;
  avatar_url?: string;
}

interface GiftModalProps {
  visible: boolean;
  onClose: () => void;
  gifts: GiftItem[];
  seats: SeatMember[];
  currentUserId: string;
  coinBalance: number;
  onOpenWallet: () => void;
  onSendGift: (payload: { recipientId: string; giftId: string; quantity: number }) => Promise<void>;
}

export function GiftModal({
  visible,
  onClose,
  gifts,
  seats,
  currentUserId,
  coinBalance,
  onOpenWallet,
  onSendGift,
}: GiftModalProps) {
  const eligibleRecipients = seats.filter((s) => s.user_id && s.user_id !== currentUserId);
  const [selectedRecipientId, setSelectedRecipientId] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedGiftId, setSelectedGiftId] = useState<string>(gifts[0]?.id || 'gift_rose');
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const categories = ['All', ...Array.from(new Set(gifts.map((g) => g.category)))];
  const visibleGifts =
    selectedCategory === 'All'
      ? gifts
      : gifts.filter((g) => g.category === selectedCategory);

  const targetId =
    selectedRecipientId && eligibleRecipients.some((r) => r.user_id === selectedRecipientId)
      ? selectedRecipientId
      : eligibleRecipients[0]?.user_id || '';

  const activeGift = gifts.find((g) => g.id === selectedGiftId) || gifts[0];
  const totalCost = activeGift ? activeGift.coinCost * quantity : 0;
  const creatorDiamonds = Math.floor(totalCost * 0.7);

  const handleSend = async () => {
    if (!targetId || !activeGift) return;
    setBusy(true);
    setError('');
    try {
      await onSendGift({ recipientId: targetId, giftId: activeGift.id, quantity });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Could not send gift');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.topRow}>
            <Text style={styles.title}>🎁 Send Creator Gift</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.close}>✕</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.note}>
            Transparent Creator Share: 70% of gift value is credited as withdrawable Creator Diamonds (₹0.10/💎).
          </Text>

          <Text style={styles.sectionLabel}>Select Seated Speaker:</Text>
          {eligibleRecipients.length === 0 ? (
            <Text style={styles.emptyRecipients}>No other speakers are currently seated on mic.</Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.recipientsRow}>
              {eligibleRecipients.map((r) => {
                const selected = r.user_id === targetId;
                return (
                  <TouchableOpacity
                    key={r.seat_number}
                    onPress={() => setSelectedRecipientId(r.user_id!)}
                    style={[styles.recipientChip, selected && styles.recipientChipActive]}
                  >
                    <Text style={styles.recAvatar}>{r.avatar_url || '🎤'}</Text>
                    <Text style={styles.recName} numberOfLines={1}>
                      {r.seat_number === 1 ? 'Host' : `#${r.seat_number}`} {r.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setSelectedCategory(cat)}
                  style={[
                    styles.qtyChip,
                    { marginRight: 6 },
                    active && styles.qtyChipActive,
                  ]}
                >
                  <Text style={[styles.qtyText, active && { color: COLORS.textDark }]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <ScrollView style={{ maxHeight: 220, marginBottom: 12 }}>
            <View style={styles.giftsGrid}>
              {visibleGifts.map((g) => {
                const selected = g.id === activeGift?.id;
                return (
                  <TouchableOpacity
                    key={g.id}
                    onPress={() => setSelectedGiftId(g.id)}
                    style={[styles.giftCard, selected && styles.giftCardActive]}
                  >
                    <Text style={styles.giftIcon}>{g.icon}</Text>
                    <Text style={styles.giftName} numberOfLines={1}>
                      {g.name}
                    </Text>
                    <Text style={styles.giftCost}>🪙 {g.coinCost}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.qtyRow}>
            <Text style={styles.balanceText}>Coins: 🪙 {coinBalance.toLocaleString()}</Text>
            <View style={styles.qtyBtns}>
              {[1, 5, 10].map((q) => (
                <TouchableOpacity
                  key={q}
                  onPress={() => setQuantity(q)}
                  style={[styles.qtyChip, quantity === q && styles.qtyChipActive]}
                >
                  <Text style={[styles.qtyText, quantity === q && { color: COLORS.textDark }]}>
                    x{q}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <View style={styles.footerRow}>
            <TouchableOpacity onPress={onOpenWallet} style={styles.rechargeBtn}>
              <Text style={styles.rechargeText}>+ Recharge</Text>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={busy || !targetId}
              onPress={handleSend}
              style={{ flex: 1 }}
            >
              <LinearGradient
                colors={!targetId ? ['#44594e', '#2d3f36'] : GRADIENTS.emeraldButton}
                style={styles.sendBtn}
              >
                {busy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.sendText}>
                    Send ({totalCost} 🪙 → {creatorDiamonds} 💎)
                  </Text>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#072f21',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 16,
    borderTopWidth: 1.5,
    borderColor: COLORS.goldPrimary,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.goldLight,
  },
  close: {
    fontSize: 18,
    color: COLORS.textLight,
    padding: 4,
  },
  note: {
    fontSize: 11,
    color: COLORS.textEmeraldMuted,
    marginTop: 4,
    marginBottom: 10,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textLight,
    marginBottom: 6,
  },
  emptyRecipients: {
    fontSize: 12,
    color: '#f7b29c',
    marginBottom: 12,
  },
  recipientsRow: {
    marginBottom: 12,
  },
  recipientChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 8,
    borderWidth: 1,
    borderColor: 'rgba(245,194,66,0.25)',
  },
  recipientChipActive: {
    backgroundColor: 'rgba(245,194,66,0.25)',
    borderColor: COLORS.goldPrimary,
  },
  recAvatar: { fontSize: 14, marginRight: 5 },
  recName: { fontSize: 12, color: COLORS.textLight, fontWeight: '700', maxWidth: 110 },
  giftsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  giftCard: {
    width: '31%',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  giftCardActive: {
    backgroundColor: 'rgba(245,194,66,0.2)',
    borderColor: COLORS.goldPrimary,
  },
  giftIcon: { fontSize: 26 },
  giftName: { fontSize: 11, color: COLORS.textLight, fontWeight: '700', marginTop: 4 },
  giftCost: { fontSize: 11, color: COLORS.goldPrimary, fontWeight: '800', marginTop: 2 },
  qtyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  balanceText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.goldLight,
  },
  qtyBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  qtyChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  qtyChipActive: {
    backgroundColor: COLORS.goldPrimary,
  },
  qtyText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textLight,
  },
  errorText: {
    color: '#ff9696',
    fontSize: 12,
    marginBottom: 8,
    textAlign: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rechargeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.goldPrimary,
  },
  rechargeText: {
    color: COLORS.goldPrimary,
    fontWeight: '800',
    fontSize: 13,
  },
  sendBtn: {
    borderRadius: 22,
    paddingVertical: 12,
    alignItems: 'center',
  },
  sendText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 13,
  },
});

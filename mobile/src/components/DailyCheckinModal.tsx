import React, { useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { apiRequest } from '../api/client';
import { COLORS, GRADIENTS } from '../theme/tokens';

interface DailyCheckinModalProps {
  visible: boolean;
  onClose: () => void;
  streak: number;
  checkedInToday: boolean;
  onSuccess: () => void;
}

const DAYS = [25, 40, 60, 80, 100, 140, 250];

export function DailyCheckinModal({
  visible,
  onClose,
  streak,
  checkedInToday,
  onSuccess,
}: DailyCheckinModalProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  const handleClaim = async () => {
    setBusy(true);
    setFeedback('');
    try {
      const res = await apiRequest<{ rewardGems: number; streak: number }>('/api/rewards/checkin', {
        method: 'POST',
      });
      setFeedback(`Claimed Day ${res.streak}: +${res.rewardGems} Free Entertainment Gems!`);
      onSuccess();
    } catch (err: any) {
      setFeedback(err.message || 'Already claimed today');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <LinearGradient colors={GRADIENTS.emeraldBg} style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>🎁 Daily Check-In Rewards</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.subtitle}>
            Free daily streak Gems for fun & profile perks (non-wagering entertainment reward).
          </Text>

          <View style={styles.grid}>
            {DAYS.map((gems, idx) => {
              const day = idx + 1;
              const claimed = day <= streak;
              return (
                <View key={day} style={[styles.dayBox, claimed && styles.dayBoxClaimed]}>
                  <Text style={styles.dayLabel}>Day {day}</Text>
                  <Text style={styles.gemIcon}>💎</Text>
                  <Text style={styles.gemAmount}>+{gems}</Text>
                </View>
              );
            })}
          </View>

          {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}

          <TouchableOpacity
            disabled={busy || checkedInToday}
            onPress={handleClaim}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={checkedInToday ? ['#4b6558', '#33483e'] : GRADIENTS.goldCard}
              style={styles.ctaBtn}
            >
              {busy ? (
                <ActivityIndicator color={COLORS.textDark} />
              ) : (
                <Text style={[styles.ctaText, checkedInToday && { color: '#cfe4d9' }]}>
                  {checkedInToday ? 'Already Claimed Today ✓' : 'Claim Today’s Gems'}
                </Text>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </LinearGradient>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1.5,
    borderColor: COLORS.goldPrimary,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.goldLight,
  },
  closeText: {
    fontSize: 18,
    color: COLORS.textLight,
    padding: 4,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textEmeraldMuted,
    marginTop: 6,
    marginBottom: 14,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
    marginBottom: 14,
  },
  dayBox: {
    width: '22%',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(245,194,66,0.28)',
  },
  dayBoxClaimed: {
    backgroundColor: 'rgba(46,201,107,0.25)',
    borderColor: COLORS.emeraldGlow,
  },
  dayLabel: {
    fontSize: 10,
    color: COLORS.textLight,
    fontWeight: '700',
  },
  gemIcon: {
    fontSize: 16,
    marginVertical: 2,
  },
  gemAmount: {
    fontSize: 11,
    color: COLORS.goldPrimary,
    fontWeight: '800',
  },
  feedback: {
    color: '#9ef2bf',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 10,
    fontWeight: '600',
  },
  ctaBtn: {
    borderRadius: 24,
    paddingVertical: 12,
    alignItems: 'center',
  },
  ctaText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textDark,
  },
});

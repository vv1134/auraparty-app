import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { apiRequest } from '../api/client';
import { OrnateHeader } from '../components/OrnateHeader';
import { COLORS, GRADIENTS } from '../theme/tokens';

export function RankingsScreen({ route, navigation }: { route: any; navigation: any }) {
  const [tab, setTab] = useState<'gift' | 'cp' | 'family'>(route.params?.initialTab || 'gift');
  const [data, setData] = useState<{
    giftRanking: any[];
    cpRanking: any[];
    familyRanking: any[];
  }>({ giftRanking: [], cpRanking: [], familyRanking: [] });

  useEffect(() => {
    apiRequest<any>('/api/rooms/rankings').then(setData).catch(() => {});
  }, []);

  const rows =
    tab === 'gift' ? data.giftRanking : tab === 'cp' ? data.cpRanking : data.familyRanking;

  return (
    <View style={styles.root}>
      <OrnateHeader title="Rankings" onBack={() => navigation.goBack()} />

      <View style={styles.tabRow}>
        {[
          { key: 'gift', label: '👑 Gift Ranking' },
          { key: 'cp', label: '💜 Level Ranking' },
          { key: 'family', label: '🏰 Top Rooms' },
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
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {rows.map((item, idx) => (
          <LinearGradient
            key={item.id}
            colors={idx === 0 ? GRADIENTS.goldCard : ['#ffffff', '#fffaf0']}
            style={styles.rowCard}
          >
            <Text style={styles.rankNum}>#{idx + 1}</Text>
            <Text style={{ fontSize: 28 }}>
              {tab === 'family' ? item.host_avatar || '🏰' : item.avatar_url || '👑'}
            </Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowName}>
                {tab === 'family' ? item.title : item.name}
              </Text>
              <Text style={styles.rowSub}>
                {tab === 'family'
                  ? `Host: ${item.host_name}`
                  : `UID: ${item.uid} • Lv.${item.user_level}`}
              </Text>
            </View>
            <Text style={styles.scoreText}>
              {tab === 'gift'
                ? `${Number(item.charm_score || 0).toLocaleString()} Charm`
                : tab === 'cp'
                ? `${Number(item.xp || 0).toLocaleString()} XP`
                : `${Number(item.heat_score || 0).toLocaleString()} Heat`}
            </Text>
          </LinearGradient>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgLight },
  tabRow: { flexDirection: 'row', gap: 8, padding: 12 },
  tabPill: {
    flex: 1,
    backgroundColor: COLORS.sandstoneMuted,
    paddingVertical: 8,
    borderRadius: 16,
    alignItems: 'center',
  },
  tabPillActive: { backgroundColor: COLORS.goldPrimary },
  tabText: { fontSize: 12, fontWeight: '800', color: COLORS.textMuted },
  scroll: { paddingHorizontal: 12, paddingBottom: 30 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    marginBottom: 8,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
  },
  rankNum: { fontSize: 16, fontWeight: '900', color: COLORS.textDark, width: 32 },
  rowName: { fontSize: 15, fontWeight: '800', color: COLORS.textDark },
  rowSub: { fontSize: 11, color: COLORS.textMuted },
  scoreText: { fontSize: 12, fontWeight: '800', color: COLORS.emeraldMid },
});

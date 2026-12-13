import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, GRADIENTS } from '../theme/tokens';

interface HeaderTab {
  key: string;
  label: string;
  badgeDot?: boolean;
}

interface OrnateHeaderProps {
  title?: string;
  tabs?: HeaderTab[];
  activeTab?: string;
  onTabChange?: (key: string) => void;
  onBack?: () => void;
  rightElement?: React.ReactNode;
  variant?: 'gold' | 'emerald';
}

export function OrnateHeader({
  title,
  tabs,
  activeTab,
  onTabChange,
  onBack,
  rightElement,
  variant = 'gold',
}: OrnateHeaderProps) {
  const insets = useSafeAreaInsets();
  const isEmerald = variant === 'emerald';
  const colors = isEmerald ? GRADIENTS.emeraldBg : GRADIENTS.goldHeader;

  return (
    <LinearGradient
      colors={colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.container, { paddingTop: Math.max(insets.top, 10) + 6 }]}
    >
      {/* Subtle decorative lantern/crescent accents matching the ornate arch headers */}
      <Text style={[styles.ornamentLeft, isEmerald && { color: 'rgba(245,194,66,0.28)' }]}>
        🏮 ✦
      </Text>
      <Text style={[styles.ornamentRight, isEmerald && { color: 'rgba(245,194,66,0.28)' }]}>
        ☪ 🏮
      </Text>

      <View style={styles.row}>
        <View style={styles.leftSlot}>
          {onBack ? (
            <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.7}>
              <Text style={[styles.backText, isEmerald && { color: COLORS.textLight }]}>‹</Text>
            </TouchableOpacity>
          ) : null}

          {title ? (
            <Text style={[styles.title, isEmerald && { color: COLORS.textLight }]}>{title}</Text>
          ) : null}

          {tabs && tabs.length > 0 ? (
            <View style={styles.tabsRow}>
              {tabs.map((t) => {
                const active = t.key === activeTab;
                return (
                  <TouchableOpacity
                    key={t.key}
                    onPress={() => onTabChange?.(t.key)}
                    style={styles.tabBtn}
                    activeOpacity={0.7}
                  >
                    <View style={styles.tabLabelWrap}>
                      <Text
                        style={[
                          styles.tabLabel,
                          isEmerald && { color: 'rgba(255,248,226,0.65)' },
                          active &&
                            (isEmerald
                              ? styles.tabLabelActiveEmerald
                              : styles.tabLabelActiveGold),
                        ]}
                      >
                        {t.label}
                      </Text>
                      {t.badgeDot ? <View style={styles.badgeDot} /> : null}
                    </View>
                    {active ? (
                      <View
                        style={[
                          styles.activeIndicator,
                          isEmerald && { backgroundColor: COLORS.goldPrimary },
                        ]}
                      />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}
        </View>

        <View style={styles.rightSlot}>{rightElement}</View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(182, 116, 8, 0.25)',
    overflow: 'hidden',
  },
  ornamentLeft: {
    position: 'absolute',
    top: 6,
    left: 14,
    fontSize: 15,
    color: 'rgba(182, 116, 8, 0.22)',
  },
  ornamentRight: {
    position: 'absolute',
    top: 6,
    right: 14,
    fontSize: 15,
    color: 'rgba(182, 116, 8, 0.22)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 36,
  },
  leftSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  backBtn: {
    paddingRight: 10,
    paddingVertical: 2,
  },
  backText: {
    fontSize: 30,
    lineHeight: 32,
    fontWeight: '600',
    color: COLORS.textDark,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.textDark,
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  tabBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  tabLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: 'rgba(43, 27, 6, 0.55)',
  },
  tabLabelActiveGold: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.textDark,
  },
  tabLabelActiveEmerald: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.goldLight,
  },
  badgeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.danger,
    marginLeft: 3,
    marginTop: -10,
  },
  activeIndicator: {
    width: 18,
    height: 3,
    borderRadius: 2,
    backgroundColor: COLORS.emeraldMid,
    marginTop: 3,
  },
  rightSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});

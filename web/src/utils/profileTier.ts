export interface ProfileAuraTier {
  tierName: string;
  tierIcon: string;
  accentColor: string;
  borderColor: string;
  cardOverlay: string;
  boxShadow: string;
  pillBg: string;
  nextLevelXp: number;
  currentLevelXp: number;
}

/**
 * Computes progressive profile card aesthetics, titles, and staggered XP thresholds for any user level.
 */
export function getProfileAuraTier(level = 1): ProfileAuraTier {
  const lv = Math.max(1, Math.floor(level));
  const currentLevelXp = 250 * Math.pow(lv - 1, 2);
  const nextLevelXp = 250 * Math.pow(lv, 2);

  if (lv >= 50) {
    return {
      tierName: 'Supreme Cosmic Emperor',
      tierIcon: '👑',
      accentColor: '#fde047',
      borderColor: '#facc15',
      cardOverlay: 'linear-gradient(135deg, rgba(14,116,144,0.72) 0%, rgba(120,53,15,0.86) 50%, rgba(15,23,42,0.94) 100%)',
      boxShadow: '0 12px 32px rgba(250, 204, 21, 0.35), inset 0 0 24px rgba(34, 211, 238, 0.25)',
      pillBg: 'linear-gradient(90deg, #f59e0b, #22d3ee)',
      currentLevelXp,
      nextLevelXp,
    };
  }
  if (lv >= 30) {
    return {
      tierName: 'Sovereign Mystic Aura',
      tierIcon: '🔮',
      accentColor: '#e9d5ff',
      borderColor: '#a855f7',
      cardOverlay: 'linear-gradient(135deg, rgba(88,28,135,0.78) 0%, rgba(49,46,129,0.88) 55%, rgba(15,23,42,0.94) 100%)',
      boxShadow: '0 10px 28px rgba(168, 85, 247, 0.35)',
      pillBg: 'linear-gradient(90deg, #a855f7, #ec4899)',
      currentLevelXp,
      nextLevelXp,
    };
  }
  if (lv >= 15) {
    return {
      tierName: 'Imperial Gold Crest',
      tierIcon: '🦁',
      accentColor: '#fde047',
      borderColor: '#f59e0b',
      cardOverlay: 'linear-gradient(135deg, rgba(120,53,15,0.76) 0%, rgba(28,25,23,0.9) 60%, rgba(10,14,32,0.94) 100%)',
      boxShadow: '0 10px 28px rgba(245, 158, 11, 0.3)',
      pillBg: 'linear-gradient(90deg, #f59e0b, #eab308)',
      currentLevelXp,
      nextLevelXp,
    };
  }
  if (lv >= 5) {
    return {
      tierName: 'Emerald Knight',
      tierIcon: '🛡️',
      accentColor: '#6ee7b7',
      borderColor: '#10b981',
      cardOverlay: 'linear-gradient(135deg, rgba(6,78,59,0.78) 0%, rgba(15,23,42,0.9) 100%)',
      boxShadow: '0 10px 24px rgba(16, 185, 129, 0.28)',
      pillBg: 'linear-gradient(90deg, #10b981, #059669)',
      currentLevelXp,
      nextLevelXp,
    };
  }
  return {
    tierName: 'Rising Star',
    tierIcon: '🌟',
    accentColor: '#93c5fd',
    borderColor: '#38bdf8',
    cardOverlay: 'linear-gradient(135deg, rgba(10,14,32,0.74) 0%, rgba(16,12,38,0.9) 100%)',
    boxShadow: '0 10px 26px rgba(0, 0, 0, 0.55)',
    pillBg: 'linear-gradient(90deg, #0284c7, #2563eb)',
    currentLevelXp,
    nextLevelXp,
  };
}

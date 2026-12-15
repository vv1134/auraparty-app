import { UserProfile } from '../types';

export interface ProfileAuraTier {
  tierName: string;
  tierIcon: string;
  auraElement: string;
  auraMeaning: string;
  accentColor: string;
  borderColor: string;
  cardOverlay: string;
  boxShadow: string;
  pillBg: string;
  nextLevelXp: number;
  currentLevelXp: number;
}

export interface ComputedAuraProfile extends ProfileAuraTier {
  auraScore: number;
  dailyResonancePct: number;
  orbImage: string;
}

/**
 * Computes progressive Aura identity, titles, and staggered XP thresholds for any user level.
 */
export function getProfileAuraTier(level = 1): ProfileAuraTier {
  const lv = Math.max(1, Math.floor(level));
  const USER_LEVEL_BASE_XP = 100000;
  const currentLevelXp = USER_LEVEL_BASE_XP * Math.pow(lv - 1, 2);
  const nextLevelXp = USER_LEVEL_BASE_XP * Math.pow(lv, 2);

  if (lv >= 50) {
    return {
      tierName: 'Supreme Cosmic Aura',
      tierIcon: '👑',
      auraElement: 'Celestial Prismatic',
      auraMeaning: 'Legendary multi-spectrum Aura commanding full-screen meteor showers and royal crowns.',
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
      auraElement: 'Amethyst Cosmic',
      auraMeaning: 'High-vibration mystic Aura radiating ultraviolet spotlight rings in voice rooms.',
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
      tierName: 'Imperial Solar Aura',
      tierIcon: '🦁',
      auraElement: '24K Solar Gold',
      auraMeaning: 'Sovereign golden Aura amplifying gifting fanfare and Ludo/Carrom prestige.',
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
      tierName: 'Emerald Flame Aura',
      tierIcon: '🛡️',
      auraElement: 'Jade Equilibrium',
      auraMeaning: 'Balanced emerald Aura that charges room harmony on mic & arena wins.',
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
    tierName: 'Crimson Spark Aura',
    tierIcon: '✨',
    auraElement: 'Ruby Ignition',
    auraMeaning: 'Your awakening party Aura — speak, play & gift to evolve it into Sovereign Gold.',
    accentColor: '#fda4af',
    borderColor: '#e11d48',
    cardOverlay: 'linear-gradient(135deg, rgba(136,19,55,0.76) 0%, rgba(16,12,38,0.92) 100%)',
    boxShadow: '0 10px 26px rgba(225, 29, 72, 0.32)',
    pillBg: 'linear-gradient(90deg, #e11d48, #f59e0b)',
    currentLevelXp,
    nextLevelXp,
  };
}

export function computeAuraProfile(user: UserProfile): ComputedAuraProfile {
  const base = getProfileAuraTier(user.userLevel);
  const auraScore = Math.max(
    100,
    Math.round(
      (user.xp || 0) +
        (user.charmScore || 0) * 2 +
        (user.totalWagered || 0) * 0.05 +
        (user.checkinStreak || 0) * 150 +
        (user.vipLevel || 0) * 1000
    )
  );
  const dailyResonancePct = Math.min(99, 68 + ((user.userLevel * 7 + (user.checkinStreak || 0) * 5) % 31));
  return {
    ...base,
    auraScore,
    dailyResonancePct,
    orbImage: '/assets/store/aura_core_emblem.png',
  };
}

export function computeRoomAuraLevel(heatScore = 0): { level: number; label: string; nextAt: number } {
  const h = Math.max(0, Number(heatScore || 0));
  if (h >= 50000) return { level: 6, label: 'Supreme Celestial Aura', nextAt: 100000 };
  if (h >= 20000) return { level: 5, label: 'Sovereign Gold Aura', nextAt: 50000 };
  if (h >= 7500) return { level: 4, label: 'Mystic Violet Aura', nextAt: 20000 };
  if (h >= 2000) return { level: 3, label: 'Emerald Surge Aura', nextAt: 7500 };
  if (h >= 500) return { level: 2, label: 'Crimson Flame Aura', nextAt: 2000 };
  return { level: 1, label: 'Awakening Spark', nextAt: 500 };
}

export interface RoomThroneTier {
  level: number;
  title: string;
  badgeText: string;
  throneImage?: string;
  seatFrameImage?: string;
  throneBg: string;
  throneBorder: string;
  seatBorder: string;
  seatGlow: string;
  accentColor: string;
  nextRequirement: string;
  progressPct: number;
}

/**
 * Progressively upgrades a room's Owner Throne & Guest Mic Seats as more visitors enter & heat grows.
 */
export function getRoomThroneTier(
  heatScore = 0,
  visitorCount = 1,
  peakVisitors = 1
): RoomThroneTier {
  const heat = Math.max(0, Number(heatScore || 0));
  const crowd = Math.max(Number(visitorCount || 1), Number(peakVisitors || 1));
  const power = heat + Math.max(0, crowd - 1) * 140;

  if (power >= 7500 || crowd >= 10) {
    return {
      level: 5,
      title: 'Imperial Phoenix Throne',
      badgeText: 'IMPERIAL LV.5',
      throneImage: '/assets/store/throne_imperial.png',
      seatFrameImage: '/assets/store/seat_imperial.png',
      throneBg: 'linear-gradient(135deg, rgba(88,28,135,0.92) 0%, rgba(120,53,15,0.88) 100%)',
      throneBorder: '#facc15',
      seatBorder: '#c084fc',
      seatGlow: '0 0 16px rgba(192,132,252,0.75)',
      accentColor: '#fde047',
      nextRequirement: 'MAX IMPERIAL THRONE UNLOCKED!',
      progressPct: 100,
    };
  }
  if (power >= 2500 || crowd >= 6) {
    return {
      level: 4,
      title: 'Diamond Crystal Throne',
      badgeText: 'DIAMOND LV.4',
      throneImage: '/assets/store/throne_diamond.png',
      seatFrameImage: '/assets/store/seat_diamond.png',
      throneBg: 'linear-gradient(135deg, rgba(12,74,110,0.92) 0%, rgba(30,58,138,0.88) 100%)',
      throneBorder: '#67e8f9',
      seatBorder: '#38bdf8',
      seatGlow: '0 0 15px rgba(56,189,248,0.72)',
      accentColor: '#bae6fd',
      nextRequirement: '10 Visitors or 7,500 Heat → Imperial Throne',
      progressPct: Math.min(99, Math.round((power / 7500) * 100)),
    };
  }
  if (power >= 800 || crowd >= 4) {
    return {
      level: 3,
      title: 'Emerald Royal Throne',
      badgeText: 'EMERALD LV.3',
      throneImage: '/assets/store/throne_golden.png',
      seatFrameImage: '/assets/store/seat_golden.png',
      throneBg: 'linear-gradient(135deg, rgba(6,78,59,0.92) 0%, rgba(120,53,15,0.72) 100%)',
      throneBorder: '#34d399',
      seatBorder: '#34d399',
      seatGlow: '0 0 13px rgba(52,211,153,0.65)',
      accentColor: '#6ee7b7',
      nextRequirement: '6 Visitors or 2,500 Heat → Diamond Throne',
      progressPct: Math.min(99, Math.round((power / 2500) * 100)),
    };
  }
  if (power >= 120 || crowd >= 2) {
    return {
      level: 2,
      title: 'Golden Sun Throne',
      badgeText: 'GOLDEN LV.2',
      throneImage: '/assets/store/throne_golden.png',
      seatFrameImage: '/assets/store/seat_golden.png',
      throneBg: 'linear-gradient(135deg, rgba(146,64,14,0.9) 0%, rgba(69,26,3,0.92) 100%)',
      throneBorder: '#fbbf24',
      seatBorder: '#f59e0b',
      seatGlow: '0 0 12px rgba(245,158,11,0.65)',
      accentColor: '#fde047',
      nextRequirement: '4 Visitors or 800 Heat → Emerald Throne',
      progressPct: Math.min(99, Math.round((power / 800) * 100)),
    };
  }
  return {
    level: 1,
    title: 'Crimson Sanctuary',
    badgeText: 'SANCTUARY LV.1',
    throneBg: 'linear-gradient(135deg, rgba(112,16,38,0.88) 0%, rgba(11,58,40,0.6) 100%)',
    throneBorder: '#dfb04c',
    seatBorder: '#dfb04c',
    seatGlow: '0 0 8px rgba(223,176,76,0.35)',
    accentColor: '#fde8a3',
    nextRequirement: '2+ Visitors or 120 Heat → Golden Throne',
    progressPct: Math.max(12, Math.min(99, Math.round((power / 120) * 100))),
  };
}

export interface VipTierMeta {
  level: number;
  name: string;
  shortLabel: string;
  coinThreshold: number;
  frameId: string;
  enterEffectId: string;
  color: string;
  glow: string;
  perks: string[];
}

export const COVER_PRESETS: Array<{ id: string; name: string; url: string; tag: string }> = [
  { id: 'cyber', name: 'Neon Rooftop Lounge', url: '/assets/art/cover_cyber_rooftop.jpg', tag: 'Urban' },
  { id: 'penthouse', name: 'Emerald Arabian Penthouse', url: '/assets/art/cover_emerald_penthouse.jpg', tag: 'Royal' },
  { id: 'aurora', name: 'Cosmic Aurora Castle', url: '/assets/art/cover_cosmic_aurora.jpg', tag: 'Mystic' },
  { id: 'rose', name: 'Rose-Gold Velvet Villa', url: '/assets/art/cover_rose_villa.jpg', tag: 'Luxury' },
];

export const SUPER_ADMIN_COVER_URL = '/assets/art/cover_super_admin_sovereign.jpg';

export const VIP_TIERS: VipTierMeta[] = [
  {
    level: 1,
    name: 'VIP 1 • Bronze Crown',
    shortLabel: '4M Coins',
    coinThreshold: 4000000,
    frameId: 'vip_frame_1',
    enterEffectId: 'vip_enter_1',
    color: '#d97706',
    glow: 'rgba(217, 119, 6, 0.45)',
    perks: ['VIP 1 Bronze Sovereign Halo Frame', 'VIP Badge on Profile & Chat', 'Priority Room Entry Banner'],
  },
  {
    level: 2,
    name: 'VIP 2 • Silver Wing',
    shortLabel: '10M Coins',
    coinThreshold: 10000000,
    frameId: 'vip_frame_2',
    enterEffectId: 'vip_enter_2',
    color: '#cbd5e1',
    glow: 'rgba(203, 213, 225, 0.45)',
    perks: ['VIP 2 Silver Winged Crest Frame', 'Sparkling Room Nameplate', 'Priority Mic Request Queue'],
  },
  {
    level: 3,
    name: 'VIP 3 • Emerald Shield',
    shortLabel: '20M Coins',
    coinThreshold: 20000000,
    frameId: 'vip_frame_3',
    enterEffectId: 'vip_enter_3',
    color: '#10b981',
    glow: 'rgba(16, 185, 129, 0.5)',
    perks: [
      'VIP 3 Emerald Royal Laurel Frame',
      'Profile Privacy Shield (Hide profile from lower VIPs while viewing anyone)',
      'Stealth Profile & Visitor Mode Toggle',
    ],
  },
  {
    level: 4,
    name: 'VIP 4 • Sapphire Aura',
    shortLabel: '40M Coins',
    coinThreshold: 40000000,
    frameId: 'vip_frame_4',
    enterEffectId: 'vip_enter_4',
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.5)',
    perks: ['VIP 4 Sapphire Storm Halo Frame', 'Coloured Royal Chat Bubble Tag', 'Includes VIP 1-3 Perks'],
  },
  {
    level: 5,
    name: 'VIP 5 • Amethyst Phoenix',
    shortLabel: '70M Coins',
    coinThreshold: 70000000,
    frameId: 'vip_frame_5',
    enterEffectId: 'vip_enter_5',
    color: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.5)',
    perks: ['VIP 5 Amethyst Phoenix Ring Frame', 'Stealth Room Visit Privacy', 'Top Supporter Spotlight'],
  },
  {
    level: 6,
    name: 'VIP 6 • Ruby Dragon',
    shortLabel: '110M Coins',
    coinThreshold: 110000000,
    frameId: 'vip_frame_6',
    enterEffectId: 'vip_enter_6',
    color: '#f43f5e',
    glow: 'rgba(244, 63, 94, 0.55)',
    perks: ['VIP 6 Ruby Dragon Crest Frame', 'Priority Global Gift Ticker', 'Exclusive Soundwave Halo'],
  },
  {
    level: 7,
    name: 'VIP 7 • Platinum Crest',
    shortLabel: '160M Coins',
    coinThreshold: 160000000,
    frameId: 'vip_frame_7',
    enterEffectId: 'vip_enter_7',
    color: '#e2e8f0',
    glow: 'rgba(226, 232, 240, 0.55)',
    perks: ['VIP 7 Platinum Crown Frame', 'Custom Entry Fanfare Boost', 'Hide Wealth & Gift History'],
  },
  {
    level: 8,
    name: 'VIP 8 • Celestial Lion',
    shortLabel: '220M Coins',
    coinThreshold: 220000000,
    frameId: 'vip_frame_8',
    enterEffectId: 'vip_enter_8',
    color: '#facc15',
    glow: 'rgba(250, 204, 21, 0.55)',
    perks: ['VIP 8 Celestial Gold Lion Frame', 'Sovereign Room Spotlight', 'Elite Donor Halo'],
  },
  {
    level: 9,
    name: 'VIP 9 • Imperial Damask',
    shortLabel: '300M Coins',
    coinThreshold: 300000000,
    frameId: 'vip_frame_9',
    enterEffectId: 'vip_enter_9',
    color: '#fb7185',
    glow: 'rgba(251, 113, 133, 0.6)',
    perks: ['VIP 9 Imperial Crimson Damask Frame', 'Supreme Entry Showcase', 'Extended Privacy Shield'],
  },
  {
    level: 10,
    name: 'VIP 10 • Supreme Emperor',
    shortLabel: '400M Coins',
    coinThreshold: 400000000,
    frameId: 'vip_frame_10',
    enterEffectId: 'vip_enter_10',
    color: '#fde047',
    glow: 'rgba(253, 224, 71, 0.72)',
    perks: [
      'VIP 10 Supreme Emperor Halo Frame',
      'Anti-Kick Room Immunity (Room hosts cannot kick or ban you)',
      'Full Ghost Mode & Max Privacy Shield',
    ],
  },
];

export interface RoomLevelSpec {
  level: number;
  minScore: number;
  title: string;
  unlocks: string[];
}

export const ROOM_LEVEL_SPECS: RoomLevelSpec[] = [
  { level: 1, minScore: 0, title: 'Lv.1 Starter Room', unlocks: ['Voice Chat (8 Mics + Throne)', 'Room Gifting', 'Kick & Moderation'] },
  { level: 2, minScore: 500, title: 'Lv.2 Lively Club', unlocks: ['Room Music Player & Phone Songs', 'Custom Room Themes'] },
  { level: 3, minScore: 2500, title: 'Lv.3 Celebrity Stage', unlocks: ['Celebrity Spotlight Seat (#8)', 'Lucky Bag & Room Rocket Boosts'] },
  { level: 4, minScore: 10000, title: 'Lv.4 Royal Arena', unlocks: ['Custom Cover Upload', 'Live Room Ludo/Carrom Tables'] },
  { level: 5, minScore: 25000, title: 'Lv.5 Grand Cinema Palace', unlocks: ['Synced YouTube & Multi-App Video Cinema'] },
];

export function computeRoomLevel(heatScore = 0, peakVisitors = 1, persistedLevel = 1): number {
  const score = Math.max(0, Number(heatScore || 0)) + Math.max(0, Number(peakVisitors || 1) - 1) * 50;
  let lv = 1;
  for (const spec of ROOM_LEVEL_SPECS) {
    if (score >= spec.minScore) lv = spec.level;
  }
  return Math.max(lv, Number(persistedLevel || 1));
}

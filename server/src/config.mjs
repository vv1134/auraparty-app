import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '..');

/**
 * Loads runtime configuration from process.env with safe local sandbox defaults.
 */
export function getConfig(overrides = {}) {
  const cashfreeEnv = overrides.cashfreeEnv || process.env.CASHFREE_ENV || 'sandbox';
  const isProd = cashfreeEnv === 'production';

  return {
    port: Number(overrides.port ?? process.env.PORT ?? 4000),
    httpsPort: Number(overrides.httpsPort ?? process.env.HTTPS_PORT ?? 4443),
    enableLocalHttps:
      (overrides.enableLocalHttps ?? process.env.ENABLE_LOCAL_HTTPS ?? 'true') !== 'false',
    host: overrides.host ?? process.env.HOST ?? '0.0.0.0',
    jwtSecret:
      overrides.jwtSecret ??
      process.env.JWT_SECRET ??
      'dev-only-auraparty-secret-change-in-production',
    dbPath:
      overrides.dbPath ??
      process.env.DB_PATH ??
      path.join(SERVER_ROOT, 'data', 'auraparty.db'),
    publicBaseUrl:
      overrides.publicBaseUrl ??
      process.env.PUBLIC_BASE_URL ??
      'http://localhost:4000',
    admin: {
      email: (overrides.adminEmail ?? process.env.ADMIN_EMAIL ?? 'admin@auraparty.app').toLowerCase(),
      password:
        overrides.adminPassword ??
        process.env.ADMIN_PASSWORD ??
        (isProd ? '' : 'Admin@Aura2026'),
    },
    cashfree: {
      env: cashfreeEnv,
      pgBaseUrl: isProd
        ? 'https://api.cashfree.com/pg'
        : 'https://sandbox.cashfree.com/pg',
      payoutBaseUrl: isProd
        ? 'https://api.cashfree.com/payout'
        : 'https://sandbox.cashfree.com/payout',
      clientId: overrides.cfClientId ?? process.env.CASHFREE_CLIENT_ID ?? '',
      clientSecret:
        overrides.cfClientSecret ?? process.env.CASHFREE_CLIENT_SECRET ?? '',
      apiVersion:
        overrides.cfApiVersion ??
        process.env.CASHFREE_API_VERSION ??
        '2023-08-01',
      webhookSecret:
        overrides.cfWebhookSecret ?? process.env.CASHFREE_WEBHOOK_SECRET ?? '',
      payoutClientId:
        overrides.cfPayoutClientId ??
        process.env.CASHFREE_PAYOUT_CLIENT_ID ??
        '',
      payoutClientSecret:
        overrides.cfPayoutClientSecret ??
        process.env.CASHFREE_PAYOUT_CLIENT_SECRET ??
        '',
    },
    googleClientId:
      overrides.googleClientId ??
      process.env.GOOGLE_CLIENT_ID ??
      '',
  };
}

/**
 * Scaled Mass-Play Coin Economy (₹1 INR = 40,000 Coins -> ₹100 = 4,000,000 Coins):
 * - Free New User Welcome Bonus: 1,000,000 Real Coins
 * - Recharge / Merchant rate: 40,000 Coins = ₹1 INR (₹100 = 4,000,000 Coins)
 */
export const ECONOMY = {
  COINS_PER_INR: 40000,
  WELCOME_FREE_COINS: 1000000,
  CREATOR_SHARE_RATIO: 0.6,
  DIAMONDS_PER_INR: 125,
  AGENCY_INR_PER_LAKH_DIAMONDS: 800,
  AGENCY_CREATION_FEE_COINS: 3000000,
  AGENCY_MAX_MEMBERS: 100,
  FAMILY_CREATION_FEE_COINS: 3000000,
  FAMILY_INITIAL_MAX_MEMBERS: 50,
  DIAMONDS_PER_EXCHANGE_COIN: 5,
  FUN_COINS_PER_EXCHANGE_DIAMOND: 5,
  MIN_PAYOUT_DIAMONDS: 10000,
  INVITE_REWARD_GEMS: 500,
  DAILY_CHECKIN_GEMS: [100, 200, 350, 500, 750, 1000, 2000],
  FUN_BONUS_COINS: 10000000,
};

export const VIP_TIERS = [
  { level: 1, name: 'VIP 1 • Bronze Crown', coinThreshold: 4000000, frameId: 'vip_frame_1', enterEffectId: 'vip_enter_1', color: '#d97706', perks: ['VIP 1 Bronze Crown Frame', 'VIP 1 Vintage Roadster Entry', 'Priority Room Entry Banner'] },
  { level: 2, name: 'VIP 2 • Silver Wing', coinThreshold: 10000000, frameId: 'vip_frame_2', enterEffectId: 'vip_enter_2', color: '#cbd5e1', perks: ['VIP 2 Silver Wing Frame', 'VIP 2 Turbo Spyder Entry', 'Sparkling Room Nameplate'] },
  { level: 3, name: 'VIP 3 • Emerald Shield', coinThreshold: 20000000, frameId: 'vip_frame_3', enterEffectId: 'vip_enter_3', color: '#10b981', perks: ['VIP 3 Emerald Laurel Frame', 'VIP 3 Emerald GT Entry', 'Stealth Profile Shield & Privacy Toggle'] },
  { level: 4, name: 'VIP 4 • Sapphire Aura', coinThreshold: 40000000, frameId: 'vip_frame_4', enterEffectId: 'vip_enter_4', color: '#38bdf8', perks: ['VIP 4 Sapphire Frame', 'VIP 4 Sapphire Hyper-Speedster Entry', 'All VIP 1-3 Privacy Perks'] },
  { level: 5, name: 'VIP 5 • Amethyst Phoenix', coinThreshold: 70000000, frameId: 'vip_frame_5', enterEffectId: 'vip_enter_5', color: '#a855f7', perks: ['VIP 5 Amethyst Phoenix Frame', 'VIP 5 Amethyst Aero Roadster Entry', 'Stealth Room Visit Privacy'] },
  { level: 6, name: 'VIP 6 • Ruby Dragon', coinThreshold: 110000000, frameId: 'vip_frame_6', enterEffectId: 'vip_enter_6', color: '#f43f5e', perks: ['VIP 6 Ruby Dragon Frame', 'VIP 6 Ruby Formula Hypercar Entry', 'Priority Global Gift Spotlight'] },
  { level: 7, name: 'VIP 7 • Platinum Crest', coinThreshold: 160000000, frameId: 'vip_frame_7', enterEffectId: 'vip_enter_7', color: '#e2e8f0', perks: ['VIP 7 Platinum Crown Frame', 'VIP 7 Platinum Landaulet Limo Entry', 'Hide Wealth & Gift Wall'] },
  { level: 8, name: 'VIP 8 • Celestial Lion', coinThreshold: 220000000, frameId: 'vip_frame_8', enterEffectId: 'vip_enter_8', color: '#facc15', perks: ['VIP 8 Celestial Lion Frame', 'VIP 8 Solid Gold Convertible Entry', 'Sovereign Room Spotlight'] },
  { level: 9, name: 'VIP 9 • Imperial Damask', coinThreshold: 300000000, frameId: 'vip_frame_9', enterEffectId: 'vip_enter_9', color: '#fb7185', perks: ['VIP 9 Imperial Damask Frame', 'VIP 9 Crimson Maharaja Entry', 'Extended Profile Shield'] },
  { level: 10, name: 'VIP 10 • Supreme Emperor', coinThreshold: 400000000, frameId: 'vip_frame_10', enterEffectId: 'vip_enter_10', color: '#fde047', perks: ['VIP 10 Supreme Emperor Frame', 'VIP 10 Diamond Hover-Hypercar Entry', 'Anti-Kick Room Immunity & Ghost Mode'] },
];

export function computeVipLevelFromPoints(points = 0) {
  const p = Math.max(0, Number(points || 0));
  let lv = 0;
  for (const t of VIP_TIERS) {
    if (p >= t.coinThreshold) lv = t.level;
  }
  return lv;
}

export const ROOM_LEVEL_THRESHOLDS = [
  { level: 1, minScore: 0, title: 'Lv.1 Starter Room', unlocks: ['Voice Chat (8 Mics + Throne)', 'Room Gifting', 'Kick & Moderation'] },
  { level: 2, minScore: 500, title: 'Lv.2 Lively Club', unlocks: ['Room Music Player & Phone Songs', 'Custom Room Themes'] },
  { level: 3, minScore: 2500, title: 'Lv.3 Celebrity Stage', unlocks: ['Celebrity Spotlight Seat (#8)', 'Lucky Bag & Room Rocket Boosts'] },
  { level: 4, minScore: 10000, title: 'Lv.4 Royal Arena', unlocks: ['Room Cover & Full Customization', 'Live Room Ludo/Carrom Arena Tables'] },
  { level: 5, minScore: 25000, title: 'Lv.5 Grand Cinema Palace', unlocks: ['Synced YouTube & Video Cinema Stage'] },
];

export function computeRoomLevelFromStats(heatScore = 0, peakVisitors = 1) {
  const score = Math.max(0, Number(heatScore || 0)) + Math.max(0, Number(peakVisitors || 1) - 1) * 50;
  let lv = 1;
  for (const tier of ROOM_LEVEL_THRESHOLDS) {
    if (score >= tier.minScore) lv = tier.level;
  }
  return lv;
}

/**
 * Coin-aligned progressive XP-to-Level curve (calibrated to ₹100 = 4,000,000 Coins, 40,000 Coins/₹1):
 * Lv.2 = 100,000 XP (1L), Lv.3 = 400,000 XP (4L), Lv.5 = 1,600,000 XP, Lv.7 = 3,600,000 XP,
 * Lv.10 = 8,100,000 XP, Lv.20 = 36,100,000 XP, Lv.40 = 152,100,000 XP, Lv.64 = 396,900,000 XP.
 */
export const USER_LEVEL_BASE_XP = 100000;

export function xpThresholdForLevel(level) {
  const safeLv = Math.max(1, Math.floor(Number(level || 1)));
  return USER_LEVEL_BASE_XP * Math.pow(safeLv - 1, 2);
}

export function calculateLevelFromXp(xp) {
  const safeXp = Math.max(0, Number(xp || 0));
  return Math.max(1, Math.min(99, Math.floor(Math.sqrt(safeXp / USER_LEVEL_BASE_XP)) + 1));
}

export const RELATIONSHIP_TYPES = {
  cp: { id: 'cp', label: 'CP (Couple)', coinCost: 3000000 },
  brother: { id: 'brother', label: 'Brother', coinCost: 1500000 },
  sister: { id: 'sister', label: 'Sister', coinCost: 1500000 },
  friend: { id: 'friend', label: 'Best Friend', coinCost: 4000000 },
};

export const BADGE_CATALOG = [
  {
    id: 'super_admin',
    name: 'Super Admin',
    category: 'staff',
    coinFee: 0,
    minMinutes: 0,
    autoUnlock: false,
    adminOnly: true,
    desc: 'Platform Supreme Owner & Compliance Authority',
    color: '#a855f7',
  },
  {
    id: 'official_admin',
    name: 'Official Admin',
    category: 'staff',
    coinFee: 0,
    minMinutes: 0,
    autoUnlock: false,
    adminOnly: true,
    desc: 'Verified Platform Administrator & Moderator',
    color: '#10b981',
  },
  {
    id: 'official',
    name: 'Official',
    category: 'staff',
    coinFee: 0,
    minMinutes: 0,
    autoUnlock: false,
    adminOnly: true,
    desc: 'Official AuraParty Staff & Support Emblem',
    color: '#38bdf8',
  },
  {
    id: 'super_merchant',
    name: 'Super Merchant',
    category: 'commerce',
    coinFee: 0,
    minMinutes: 0,
    autoUnlock: false,
    adminOnly: true,
    desc: 'Platform Master Coin Supplier — Appointed only by Super Admin to supply Official Merchants',
    color: '#f59e0b',
  },
  {
    id: 'merchant',
    name: 'Official Merchant',
    category: 'commerce',
    coinFee: 5000000,
    minMinutes: 0,
    autoUnlock: false,
    adminOnly: false,
    desc: 'Authorized Coin Seller — Officially transfer & sell Real Coins to Users by UID',
    color: '#f59e0b',
  },
  {
    id: 'official_host',
    name: 'Official Host',
    category: 'creator',
    coinFee: 3000000,
    minMinutes: 0,
    autoUnlock: false,
    adminOnly: false,
    desc: 'Certified Live Room Host & Creator Badge',
    color: '#ec4899',
  },
  {
    id: 'vip_partner',
    name: 'Royal Partner',
    category: 'prestige',
    coinFee: 10000000,
    minMinutes: 0,
    autoUnlock: false,
    adminOnly: false,
    desc: 'Prestigious AuraParty Partner Halo Badge',
    color: '#fde047',
  },
  {
    id: 'yari_svip_9',
    name: 'Yari SVIP-9 Sovereign',
    category: 'prestige',
    coinFee: 25000000,
    minMinutes: 0,
    autoUnlock: false,
    adminOnly: false,
    desc: 'Extracted Yari SVIP-9 Supreme Royal crest emblem',
    color: '#fde047',
  },
  {
    id: 'yari_royal_crown',
    name: 'Yari Royal Crown #1',
    category: 'prestige',
    coinFee: 15000000,
    minMinutes: 0,
    autoUnlock: false,
    adminOnly: false,
    desc: 'Top-Rank Yari Golden Crown badge',
    color: '#facc15',
  },
  {
    id: 'yari_cp_eternal',
    name: 'Yari Eternal CP Bond',
    category: 'prestige',
    coinFee: 8000000,
    minMinutes: 0,
    autoUnlock: false,
    adminOnly: false,
    desc: 'Yari Forever Couple diamond heart emblem',
    color: '#f472b6',
  },
  {
    id: 'active_30',
    name: 'Rising Star (30m)',
    category: 'milestone',
    coinFee: 0,
    minMinutes: 30,
    autoUnlock: true,
    adminOnly: false,
    desc: 'Auto-unlock after 30+ active minutes inside AuraParty',
    color: '#34d399',
  },
  {
    id: 'active_180',
    name: 'Night Owl (3h)',
    category: 'milestone',
    coinFee: 0,
    minMinutes: 180,
    autoUnlock: true,
    adminOnly: false,
    desc: 'Auto-unlock after 180+ active minutes inside AuraParty',
    color: '#60a5fa',
  },
  {
    id: 'active_600',
    name: 'Aura Legend (10h)',
    category: 'milestone',
    coinFee: 0,
    minMinutes: 600,
    autoUnlock: true,
    adminOnly: false,
    desc: 'Auto-unlock after 600+ active minutes inside AuraParty',
    color: '#facc15',
  },
  {
    id: 'gamer_noob',
    name: 'Noob Gamer',
    category: 'gamer',
    coinFee: 0,
    minMinutes: 0,
    minWagered: 150000,
    autoUnlock: false,
    autoGamer: true,
    adminOnly: false,
    desc: 'Auto-unlock after wagering 150,000+ Real Coins in Games',
    color: '#34d399',
  },
  {
    id: 'gamer_pro',
    name: 'Pro Gamer',
    category: 'gamer',
    coinFee: 0,
    minMinutes: 0,
    minWagered: 1500000,
    autoUnlock: false,
    autoGamer: true,
    adminOnly: false,
    desc: 'Auto-unlock after wagering 1,500,000+ Real Coins in Games',
    color: '#38bdf8',
  },
  {
    id: 'gamer_master',
    name: 'Master Strategist',
    category: 'gamer',
    coinFee: 0,
    minMinutes: 0,
    minWagered: 7500000,
    autoUnlock: false,
    autoGamer: true,
    adminOnly: false,
    desc: 'Auto-unlock after wagering 7,500,000+ Real Coins in Games',
    color: '#a855f7',
  },
  {
    id: 'gamer_ultimate',
    name: 'Ultimate Gamer',
    category: 'gamer',
    coinFee: 0,
    minMinutes: 0,
    minWagered: 30000000,
    autoUnlock: false,
    autoGamer: true,
    adminOnly: false,
    desc: 'Auto-unlock after wagering 30,000,000+ Real Coins in Games',
    color: '#facc15',
  },
];

export const ROOM_LOGOS = [
  { id: 'crown_emerald', name: 'Royal Crown', icon: 'crown' },
  { id: 'lion_gold', name: 'Imperial Lion', icon: 'lion' },
  { id: 'tiger_flame', name: 'Fierce Tiger', icon: 'tiger' },
  { id: 'music_party', name: 'Party Stage', icon: 'party' },
  { id: 'game_arena', name: 'Arcade Arena', icon: 'gamepad' },
  { id: 'palace_royal', name: 'Grand Palace', icon: 'palace' },
];

export const COIN_PACKAGES = [
  {
    id: 'pkg_100',
    amountInr: 100,
    coinsBase: 4000000,
    coinsBonus: 0,
    badge: 'Standard ₹100 • 4M',
    bonusPercent: '40K/₹1',
  },
  {
    id: 'pkg_250',
    amountInr: 250,
    coinsBase: 10000000,
    coinsBonus: 1000000,
    badge: 'First Recharge +10%',
    bonusPercent: '10.0%',
  },
  {
    id: 'pkg_500',
    amountInr: 500,
    coinsBase: 20000000,
    coinsBonus: 2500000,
    badge: '+12.5%',
    bonusPercent: '12.5%',
  },
  {
    id: 'pkg_1000',
    amountInr: 1000,
    coinsBase: 40000000,
    coinsBonus: 6000000,
    badge: '+15.0%',
    bonusPercent: '15.0%',
  },
  {
    id: 'pkg_2500',
    amountInr: 2500,
    coinsBase: 100000000,
    coinsBonus: 20000000,
    badge: '+20.0%',
    bonusPercent: '20.0%',
  },
  {
    id: 'pkg_5000',
    amountInr: 5000,
    coinsBase: 200000000,
    coinsBonus: 50000000,
    badge: '+25.0% VIP Best',
    bonusPercent: '25.0%',
  },
];

export const GIFT_CATALOG = [
  // Classic (10)
  { id: 'gift_heart', name: 'Emerald Heart', icon: '💚', coinCost: 30000, category: 'Classic' },
  { id: 'gift_clap', name: 'Golden Clap', icon: '👏', coinCost: 45000, category: 'Classic' },
  { id: 'gift_rose', name: 'Golden Rose', icon: '🌹', coinCost: 60000, category: 'Classic' },
  { id: 'gift_tulip', name: 'Spring Tulip', icon: '🌷', coinCost: 90000, category: 'Classic' },
  { id: 'gift_hibiscus', name: 'Royal Hibiscus', icon: '🌺', coinCost: 120000, category: 'Classic' },
  { id: 'gift_sunflower', name: 'Sunbeam Bloom', icon: '🌻', coinCost: 150000, category: 'Classic' },
  { id: 'gift_bouquet', name: 'Velvet Bouquet', icon: '💐', coinCost: 200000, category: 'Classic' },
  { id: 'gift_butterfly', name: 'Silk Butterfly', icon: '🦋', coinCost: 250000, category: 'Classic' },
  { id: 'gift_teddy', name: 'Cuddle Bear', icon: '🧸', coinCost: 320000, category: 'Classic' },
  { id: 'gift_dove', name: 'Peace Dove', icon: '🕊️', coinCost: 400000, category: 'Classic' },

  // Treats & Chai (9)
  { id: 'gift_candy', name: 'Sweet Candy', icon: '🍬', coinCost: 50000, category: 'Treats' },
  { id: 'gift_lollipop', name: 'Lollipop', icon: '🍭', coinCost: 75000, category: 'Treats' },
  { id: 'gift_tea', name: 'Royal Chai', icon: '☕', coinCost: 120000, category: 'Treats' },
  { id: 'gift_donut', name: 'Glazed Donut', icon: '🍩', coinCost: 160000, category: 'Treats' },
  { id: 'gift_cupcake', name: 'Gold Cupcake', icon: '🧁', coinCost: 220000, category: 'Treats' },
  { id: 'gift_icecream', name: 'Gelato Cone', icon: '🍨', coinCost: 280000, category: 'Treats' },
  { id: 'gift_pizza', name: 'Party Pizza', icon: '🍕', coinCost: 350000, category: 'Treats' },
  { id: 'gift_cake', name: 'Celebration Cake', icon: '🎂', coinCost: 450000, category: 'Treats' },
  { id: 'gift_feast', name: 'Biryani Feast', icon: '🍛', coinCost: 600000, category: 'Treats' },

  // Music & Party (9)
  { id: 'gift_mic', name: 'Golden Mic', icon: '🎙️', coinCost: 250000, category: 'Party' },
  { id: 'gift_headphones', name: 'Studio Beats', icon: '🎧', coinCost: 350000, category: 'Party' },
  { id: 'gift_guitar', name: 'Rock Guitar', icon: '🎸', coinCost: 450000, category: 'Party' },
  { id: 'gift_drum', name: 'Dholak Beat', icon: '🥁', coinCost: 550000, category: 'Party' },
  { id: 'gift_disco', name: 'Disco Spark', icon: '🪩', coinCost: 700000, category: 'Party' },
  { id: 'gift_confetti', name: 'Party Popper', icon: '🎉', coinCost: 850000, category: 'Party' },
  { id: 'gift_balloon', name: 'Festive Balloon', icon: '🎈', coinCost: 180000, category: 'Party' },
  { id: 'gift_fireworks', name: 'Sky Fireworks', icon: '🎆', coinCost: 1100000, category: 'Party' },
  { id: 'gift_sparkler', name: 'Diwali Sparkler', icon: '🎇', coinCost: 1400000, category: 'Party' },

  // Royal (9)
  { id: 'gift_lantern', name: 'Emerald Lantern', icon: '🏮', coinCost: 600000, category: 'Royal' },
  { id: 'gift_diya', name: 'Sacred Diya', icon: '🪔', coinCost: 750000, category: 'Royal' },
  { id: 'gift_crescent', name: 'Moonlit Crescent', icon: '🌙', coinCost: 900000, category: 'Royal' },
  { id: 'gift_peacock', name: 'Royal Peacock', icon: '🦚', coinCost: 1200000, category: 'Royal' },
  { id: 'gift_tiger', name: 'Bengal Tiger', icon: '🐯', coinCost: 1600000, category: 'Royal' },
  { id: 'gift_lion', name: 'Sovereign Lion', icon: '🦁', coinCost: 2000000, category: 'Royal' },
  { id: 'gift_crown', name: 'Maharaja Crown', icon: '👑', coinCost: 2500000, category: 'Royal' },
  { id: 'gift_trophy', name: 'Champion Trophy', icon: '🏆', coinCost: 3000000, category: 'Royal' },
  { id: 'gift_medal', name: 'Honor Medal', icon: '🥇', coinCost: 3500000, category: 'Royal' },

  // Luxury (9)
  { id: 'gift_perfume', name: 'Royal Attar', icon: '🧴', coinCost: 2000000, category: 'Luxury' },
  { id: 'gift_watch', name: 'Gold Chronos', icon: '⌚', coinCost: 3000000, category: 'Luxury' },
  { id: 'gift_bag', name: 'Designer Bag', icon: '👜', coinCost: 4000000, category: 'Luxury' },
  { id: 'gift_gem', name: 'Emerald Gem', icon: '💎', coinCost: 5000000, category: 'Luxury' },
  { id: 'gift_ring', name: 'Kohinoor Ring', icon: '💍', coinCost: 7000000, category: 'Luxury' },
  { id: 'gift_necklace', name: 'Pearl Necklace', icon: '📿', coinCost: 9000000, category: 'Luxury' },
  { id: 'gift_villa', name: 'Royal Villa', icon: '🏡', coinCost: 12000000, category: 'Luxury' },
  { id: 'gift_palace', name: 'Golden Palace', icon: '🕌', coinCost: 16000000, category: 'Luxury' },
  { id: 'gift_castle', name: 'Emperor Castle', icon: '🏰', coinCost: 20000000, category: 'Luxury' },

  // Signature Animated Showcases: Kiss, Magic, Lucky & Popular (4)
  { id: 'gift_kiss', name: 'Velvet Flying Kiss', icon: '💋', coinCost: 2200000, category: 'Classic' },
  { id: 'gift_lucky_clover', name: 'Fortune Lucky Chest', icon: '🍀', coinCost: 3200000, category: 'Lucky' },
  { id: 'gift_magic_wand', name: 'Arcane Aura Wand', icon: '🪄', coinCost: 5500000, category: 'Magic' },
  { id: 'gift_ferris_wheel', name: 'Royal Ferris Wheel', icon: '🎡', coinCost: 10000000, category: 'Popular' },
  { id: 'gift_pk_gloves', name: 'PK Champion Gloves', icon: '🥊', coinCost: 1000000, category: 'Party' },
  { id: 'gift_treasure_chest', name: 'Royal Treasure Chest', icon: '🪙', coinCost: 6000000, category: 'Luxury' },
  { id: 'gift_pegasus_wings', name: 'Celestial Pegasus Wings', icon: '🪽', coinCost: 22000000, category: 'Royal' },

  // Vehicles & Grand (9)
  { id: 'gift_bike', name: 'Superbike', icon: '🏍️', coinCost: 4000000, category: 'Grand' },
  { id: 'gift_sportscar', name: 'Hypercar', icon: '🏎️', coinCost: 8000000, category: 'Grand' },
  { id: 'gift_suv', name: 'Royal Limo', icon: '🚘', coinCost: 12000000, category: 'Grand' },
  { id: 'gift_yacht', name: 'Luxury Yacht', icon: '🛥️', coinCost: 18000000, category: 'Grand' },
  { id: 'gift_cruiser', name: 'Ocean Cruise', icon: '🛳️', coinCost: 25000000, category: 'Grand' },
  { id: 'gift_golden_dragon', name: 'Golden Lightning Dragon', icon: '🐉', coinCost: 30000000, category: 'Grand' },
  { id: 'gift_chopper', name: 'VIP Chopper', icon: '🚁', coinCost: 32000000, category: 'Grand' },
  { id: 'gift_jet', name: 'Private Jet', icon: '🛩️', coinCost: 40000000, category: 'Grand' },
  { id: 'gift_rocket', name: 'Galaxy Rocket', icon: '🚀', coinCost: 50000000, category: 'Grand' },

  // Prank / Teasing Interactive Gifts (4)
  { id: 'gift_tomato', name: 'Velvet Tomato', icon: '🍅', coinCost: 300000, category: 'Prank', tier: 'B' },
  { id: 'gift_slipper', name: 'Golden Chappal', icon: '🩴', coinCost: 500000, category: 'Prank', tier: 'A' },
  { id: 'gift_water_splash', name: 'Crystal Splash', icon: '💦', coinCost: 800000, category: 'Prank', tier: 'A' },
  { id: 'gift_egg_splat', name: 'Golden Egg Splat', icon: '🥚', coinCost: 1200000, category: 'Prank', tier: 'S' },

  // Yari Royal Collection (Extracted Video/SVGA Gifts & Lucky Pouches)
  { id: 'gift_yari_red_bag', name: 'Yari Golden Red Envelop', icon: '🧧', coinCost: 1500000, category: 'Lucky', tier: 'A' },
  { id: 'gift_yari_gift_box', name: 'Yari Ribbon Surprise Box', icon: '🎁', coinCost: 2500000, category: 'Classic', tier: 'A' },
  { id: 'gift_yari_lucky_bag', name: 'Yari Fortune Lucky Pouch', icon: '💰', coinCost: 3500000, category: 'Lucky', tier: 'S' },
  { id: 'gift_yari_treasure', name: 'Yari Royal Treasure Chest', icon: '👑', coinCost: 8000000, category: 'Luxury', tier: 'S' },
  { id: 'gift_yari_cp_ring', name: 'Yari Eternal CP Ring', icon: '💍', coinCost: 12000000, category: 'Luxury', tier: 'SS' },
  { id: 'gift_yari_money_tree', name: 'Yari Golden Money Tree', icon: '🌳', coinCost: 25000000, category: 'Grand', tier: 'SS' },
];

export const ROOM_THEMES = [
  { id: 'theme_imperial_damask', name: 'Imperial Ruby Damask', bgTop: '#4a0816', bgBottom: '#2b040c', accent: '#f5c242' },
  { id: 'theme_yari_palace', name: 'Yari Imperial Silk Lounge', bgTop: '#160b2e', bgBottom: '#2d124d', accent: '#fde047' },
  { id: 'emerald_palace', name: 'Emerald Crescent', bgTop: '#062c1e', bgBottom: '#0b4a33', accent: '#f3c14b' },
  { id: 'royal_gold', name: 'Royal Gold Gala', bgTop: '#332104', bgBottom: '#5a3a08', accent: '#ffd56a' },
  { id: 'midnight_sky', name: 'Midnight Star', bgTop: '#0d1536', bgBottom: '#1c2a63', accent: '#7cd4ff' },
  { id: 'crimson_velvet', name: 'Ruby Durbar', bgTop: '#360a14', bgBottom: '#621326', accent: '#ffba52' },
  { id: 'theme_royal_empress', name: 'Golden Empress Throne', bgTop: '#3b1507', bgBottom: '#7c2d12', accent: '#fbbf24' },
  { id: 'theme_royal_emperor', name: 'Golden Emperor Throne', bgTop: '#240f02', bgBottom: '#5c2a06', accent: '#f59e0b' },
  { id: 'theme_sunset_highway', name: 'Forest Horizon Route', bgTop: '#0c1f3f', bgBottom: '#0d4a3c', accent: '#34d399' },
  { id: 'theme_blossom_beach', name: 'Blossom Ocean Bay', bgTop: '#0c3b61', bgBottom: '#6b1d4f', accent: '#f472b6' },
  { id: 'theme_treasure_crimson', name: 'Ruby Treasure Vault', bgTop: '#450a0a', bgBottom: '#7f1d1d', accent: '#facc15' },
  { id: 'theme_treasure_violet', name: 'Mystic Violet Vault', bgTop: '#230b4d', bgBottom: '#4c1d95', accent: '#fbbf24' },
  { id: 'theme_obsidian_lounge', name: 'Obsidian Gold Lounge', bgTop: '#09090b', bgBottom: '#1c1917', accent: '#f59e0b' },
  { id: 'theme_cyber_neon', name: 'Cyber Emerald Club', bgTop: '#042f2e', bgBottom: '#0f172a', accent: '#22d3ee' },
  { id: 'theme_celestial_jade', name: 'Celestial Jade Pavilion', bgTop: '#052e16', bgBottom: '#14532d', accent: '#fde047' },
  { id: 'theme_diamond_gala', name: 'Diamond Crystal Gala', bgTop: '#0c1445', bgBottom: '#1e1b4b', accent: '#93c5fd' },
];

export const QUIZ_BANK = [
  {
    id: 'q1',
    question: 'Which Indian city is known as the Pink City?',
    options: ['Jaipur', 'Udaipur', 'Jodhpur', 'Bikaner'],
    answerIndex: 0,
  },
  {
    id: 'q2',
    question: 'Which payment rail powers instant QR & phone transfers in India?',
    options: ['SWIFT', 'UPI', 'IBAN', 'ACH'],
    answerIndex: 1,
  },
  {
    id: 'q3',
    question: 'What is the largest planet in our solar system?',
    options: ['Saturn', 'Neptune', 'Jupiter', 'Mars'],
    answerIndex: 2,
  },
  {
    id: 'q4',
    question: 'Which instrument is Ustad Zakir Hussain world-famous for playing?',
    options: ['Sitar', 'Tabla', 'Flute', 'Santoor'],
    answerIndex: 1,
  },
  {
    id: 'q5',
    question: 'In cricket, how many balls are in one standard over?',
    options: ['4', '5', '6', '8'],
    answerIndex: 2,
  },
];

export const WORD_PUZZLES = [
  { id: 'w1', emojis: '👑 🕌 ✨', hint: 'Royal home for a king or queen', word: 'PALACE' },
  { id: 'w2', emojis: '☕ 🌧️ 🎶', hint: 'Classic Indian hot drink', word: 'CHAI' },
  { id: 'w3', emojis: '🏏 🏆 🇮🇳', hint: 'Most popular bat-and-ball sport in India', word: 'CRICKET' },
  { id: 'w4', emojis: '💎 💍 🌟', hint: 'Precious sparkling stone', word: 'DIAMOND' },
  { id: 'w5', emojis: '🌙 ⭐ 🏮', hint: 'Night light carried in festivals', word: 'LANTERN' },
];

/**
 * Resolves animation tier ('standard' | 'B' | 'A' | 'S' | 'SS') for a gift spend.
 */
export function getGiftAnimationTier(coinCost, quantity = 1) {
  const total = Number(coinCost || 0) * Math.max(1, Number(quantity || 1));
  if (total >= 15000000 || Number(coinCost) >= 15000000) return 'SS';
  if (total >= 5000000 || Number(coinCost) >= 5000000) return 'S';
  if (total >= 1500000 || Number(coinCost) >= 1500000) return 'A';
  if (total >= 400000 || Number(coinCost) >= 400000) return 'B';
  return 'standard';
}

export const STORE_CATALOG = [
  // VIP Tier Exclusive Frames (VIP 1 - VIP 10, unlocked automatically on VIP rank or direct purchase)
  { id: 'vip_frame_1', name: 'VIP 1 Bronze Sovereign Halo', category: 'frames', storeType: 'vip', vipRequired: 1, tier: 'B', coinCost: 2000000, days: 365, previewEmoji: '🥉', primaryColor: '#d97706', secondaryColor: '#fef08a' },
  { id: 'vip_frame_2', name: 'VIP 2 Silver Winged Crest', category: 'frames', storeType: 'vip', vipRequired: 2, tier: 'B', coinCost: 4000000, days: 365, previewEmoji: '🥈', primaryColor: '#cbd5e1', secondaryColor: '#f8fafc' },
  { id: 'vip_frame_3', name: 'VIP 3 Emerald Royal Laurel', category: 'frames', storeType: 'vip', vipRequired: 3, tier: 'A', coinCost: 6000000, days: 365, previewEmoji: '💚', primaryColor: '#10b981', secondaryColor: '#fde047' },
  { id: 'vip_frame_4', name: 'VIP 4 Sapphire Storm Halo', category: 'frames', storeType: 'vip', vipRequired: 4, tier: 'A', coinCost: 10000000, days: 365, previewEmoji: '💠', primaryColor: '#38bdf8', secondaryColor: '#e0f2fe' },
  { id: 'vip_frame_5', name: 'VIP 5 Amethyst Phoenix Ring', category: 'frames', storeType: 'vip', vipRequired: 5, tier: 'S', coinCost: 15000000, days: 365, previewEmoji: '🔮', primaryColor: '#a855f7', secondaryColor: '#f5c242' },
  { id: 'vip_frame_6', name: 'VIP 6 Ruby Dragon Crest', category: 'frames', storeType: 'vip', vipRequired: 6, tier: 'S', coinCost: 20000000, days: 365, previewEmoji: '🐉', primaryColor: '#f43f5e', secondaryColor: '#fde047' },
  { id: 'vip_frame_7', name: 'VIP 7 Platinum Crown Frame', category: 'frames', storeType: 'vip', vipRequired: 7, tier: 'S', coinCost: 26000000, days: 365, previewEmoji: '🪙', primaryColor: '#e2e8f0', secondaryColor: '#38bdf8' },
  { id: 'vip_frame_8', name: 'VIP 8 Celestial Gold Lion', category: 'frames', storeType: 'vip', vipRequired: 8, tier: 'SS', coinCost: 32000000, days: 365, previewEmoji: '🦁', primaryColor: '#facc15', secondaryColor: '#f97316' },
  { id: 'vip_frame_9', name: 'VIP 9 Imperial Crimson Damask', category: 'frames', storeType: 'vip', vipRequired: 9, tier: 'SS', coinCost: 36000000, days: 365, previewEmoji: '🏰', primaryColor: '#be123c', secondaryColor: '#fde047' },
  { id: 'vip_frame_10', name: 'VIP 10 Supreme Emperor Halo', category: 'frames', storeType: 'vip', vipRequired: 10, tier: 'SS', coinCost: 40000000, days: 365, previewEmoji: '👑', primaryColor: '#fde047', secondaryColor: '#22d3ee' },
  { id: 'vip_frame_super_admin', name: 'Overlord Twin-Dragon Crown', category: 'frames', storeType: 'admin', vipRequired: 99, tier: 'SS', coinCost: 0, days: 3650, previewEmoji: '🐲', primaryColor: '#a855f7', secondaryColor: '#fde047' },

  // VIP Tier Exclusive Open-Top Entrance Rides (VIP 1 - VIP 10 + Super Admin Exclusive)
  { id: 'vip_enter_1', name: 'VIP 1 Bronze Vintage Roadster', category: 'enter_effect', storeType: 'vip', vipRequired: 1, tier: 'B', coinCost: 2000000, days: 365, previewEmoji: '🚘', primaryColor: '#d97706', secondaryColor: '#fef08a' },
  { id: 'vip_enter_2', name: 'VIP 2 Silver Turbo Spyder', category: 'enter_effect', storeType: 'vip', vipRequired: 2, tier: 'B', coinCost: 4000000, days: 365, previewEmoji: '🏎️', primaryColor: '#cbd5e1', secondaryColor: '#38bdf8' },
  { id: 'vip_enter_3', name: 'VIP 3 Emerald GT Convertible', category: 'enter_effect', storeType: 'vip', vipRequired: 3, tier: 'A', coinCost: 6000000, days: 365, previewEmoji: '💚', primaryColor: '#10b981', secondaryColor: '#fde047' },
  { id: 'vip_enter_4', name: 'VIP 4 Sapphire Hyper-Speedster', category: 'enter_effect', storeType: 'vip', vipRequired: 4, tier: 'A', coinCost: 10000000, days: 365, previewEmoji: '🚙', primaryColor: '#38bdf8', secondaryColor: '#e0f2fe' },
  { id: 'vip_enter_5', name: 'VIP 5 Amethyst Aero Roadster', category: 'enter_effect', storeType: 'vip', vipRequired: 5, tier: 'S', coinCost: 15000000, days: 365, previewEmoji: '🔮', primaryColor: '#a855f7', secondaryColor: '#fde047' },
  { id: 'vip_enter_6', name: 'VIP 6 Ruby Carbon Formula', category: 'enter_effect', storeType: 'vip', vipRequired: 6, tier: 'S', coinCost: 20000000, days: 365, previewEmoji: '🏎️', primaryColor: '#f43f5e', secondaryColor: '#fde047' },
  { id: 'vip_enter_7', name: 'VIP 7 Platinum Landaulet Limo', category: 'enter_effect', storeType: 'vip', vipRequired: 7, tier: 'S', coinCost: 26000000, days: 365, previewEmoji: '🚘', primaryColor: '#e2e8f0', secondaryColor: '#38bdf8' },
  { id: 'vip_enter_8', name: 'VIP 8 24K Gold Convertible', category: 'enter_effect', storeType: 'vip', vipRequired: 8, tier: 'SS', coinCost: 32000000, days: 365, previewEmoji: '👑', primaryColor: '#facc15', secondaryColor: '#f97316' },
  { id: 'vip_enter_9', name: 'VIP 9 Maharaja Crimson GT', category: 'enter_effect', storeType: 'vip', vipRequired: 9, tier: 'SS', coinCost: 36000000, days: 365, previewEmoji: '🏰', primaryColor: '#be123c', secondaryColor: '#fde047' },
  { id: 'vip_enter_10', name: 'VIP 10 Supreme Diamond Hypercar', category: 'enter_effect', storeType: 'vip', vipRequired: 10, tier: 'SS', coinCost: 40000000, days: 365, previewEmoji: '💎', primaryColor: '#fde047', secondaryColor: '#22d3ee' },
  { id: 'vip_enter_super_admin', name: 'Overlord Obsidian Dragon Targa', category: 'enter_effect', storeType: 'admin', vipRequired: 99, tier: 'SS', coinCost: 0, days: 3650, previewEmoji: '🐉', primaryColor: '#a855f7', secondaryColor: '#10b981' },

  // Avatar Frames (Store & Love + Masti Winged Collection)
  { id: 'frame_masti_angel_wings', name: 'Masti Gold Angel Wings', category: 'frames', storeType: 'store', tier: 'SS', coinCost: 16000000, days: 7, previewEmoji: '🪽', primaryColor: '#facc15', secondaryColor: '#fef08a' },
  { id: 'frame_masti_flame_crown', name: 'Sovereign Phoenix Wings', category: 'frames', storeType: 'love', tier: 'S', coinCost: 9000000, days: 7, previewEmoji: '🔥', primaryColor: '#ec4899', secondaryColor: '#fbbf24' },
  { id: 'frame_masti_sapphire_wings', name: 'Sapphire Top-1 Wings', category: 'frames', storeType: 'store', tier: 'S', coinCost: 10000000, days: 7, previewEmoji: '💎', primaryColor: '#38bdf8', secondaryColor: '#e0f2fe' },
  { id: 'frame_royal_wings', name: 'Imperial Wings Halo', category: 'frames', storeType: 'store', tier: 'SS', coinCost: 18000000, days: 7, previewEmoji: '🦅', primaryColor: '#a855f7', secondaryColor: '#f5c242' },
  { id: 'frame_frost_crown', name: 'Cryo Sapphire Crown', category: 'frames', storeType: 'store', tier: 'S', coinCost: 8000000, days: 7, previewEmoji: '❄️', primaryColor: '#38bdf8', secondaryColor: '#fef08a' },
  { id: 'frame_speed_racer', name: 'Speed Hypercar Crest', category: 'frames', storeType: 'store', tier: 'A', coinCost: 3500000, days: 7, previewEmoji: '🏎️', primaryColor: '#f97316', secondaryColor: '#60a5fa' },
  { id: 'frame_crescent_eid', name: 'Crescent Night Frame', category: 'frames', storeType: 'store', tier: 'A', coinCost: 4000000, days: 7, previewEmoji: '🌙', primaryColor: '#2563eb', secondaryColor: '#2ec96b' },
  { id: 'frame_golden_laurel', name: 'Maharaja Flame Halo', category: 'frames', storeType: 'store', tier: 'B', coinCost: 1500000, days: 7, previewEmoji: '👑', primaryColor: '#f5c242', secondaryColor: '#ef4444' },
  { id: 'frame_cyber_matrix', name: 'Emerald Cyber Tech', category: 'frames', storeType: 'store', tier: 'A', coinCost: 3000000, days: 7, previewEmoji: '💠', primaryColor: '#10b981', secondaryColor: '#22d3ee' },
  { id: 'frame_love_rose', name: 'Soulmate Rose Ring', category: 'frames', storeType: 'love', tier: 'A', coinCost: 2500000, days: 7, previewEmoji: '💖', primaryColor: '#ec4899', secondaryColor: '#fde047' },

  // Yari Rank, Family & CP Frames Collection (9)
  { id: 'yari_rank_gold', name: 'Yari #1 Champion Gold Crown', category: 'frames', storeType: 'store', tier: 'SS', coinCost: 18000000, days: 30, previewEmoji: '👑', primaryColor: '#f59e0b', secondaryColor: '#fef08a' },
  { id: 'yari_rank_silver', name: 'Yari #2 Silver Glory Ring', category: 'frames', storeType: 'store', tier: 'S', coinCost: 10000000, days: 30, previewEmoji: '🥈', primaryColor: '#cbd5e1', secondaryColor: '#60a5fa' },
  { id: 'yari_rank_bronze', name: 'Yari #3 Bronze Honor Ring', category: 'frames', storeType: 'store', tier: 'A', coinCost: 6000000, days: 30, previewEmoji: '🥉', primaryColor: '#d97706', secondaryColor: '#fde68a' },
  { id: 'yari_family_gold', name: 'Yari Clan Sovereign Hex', category: 'frames', storeType: 'store', tier: 'SS', coinCost: 15000000, days: 30, previewEmoji: '🛡️', primaryColor: '#facc15', secondaryColor: '#fef08a' },
  { id: 'yari_family_azure', name: 'Yari Clan Azure Hex', category: 'frames', storeType: 'store', tier: 'S', coinCost: 9000000, days: 30, previewEmoji: '🔷', primaryColor: '#3b82f6', secondaryColor: '#bae6fd' },
  { id: 'yari_family_emerald', name: 'Yari Clan Copper Hex', category: 'frames', storeType: 'store', tier: 'A', coinCost: 5000000, days: 30, previewEmoji: '⚜️', primaryColor: '#ea580c', secondaryColor: '#fed7aa' },
  { id: 'yari_cp_left', name: 'Yari Winged Heart Crown (L)', category: 'frames', storeType: 'love', tier: 'SS', coinCost: 16000000, days: 30, previewEmoji: '💝', primaryColor: '#f43f5e', secondaryColor: '#fde047' },
  { id: 'yari_cp_right', name: 'Yari Winged Heart Crown (R)', category: 'frames', storeType: 'love', tier: 'SS', coinCost: 16000000, days: 30, previewEmoji: '💘', primaryColor: '#ec4899', secondaryColor: '#fde047' },
  { id: 'yari_imperial_0', name: 'Yari Imperial Dynasty Wreath', category: 'frames', storeType: 'store', tier: 'SS', coinCost: 22000000, days: 30, previewEmoji: '🏆', primaryColor: '#facc15', secondaryColor: '#f97316' },

  // Premium Full-Stage Video Entrances (50M / 100M / 150M Real Coins)
  {
    id: 'pventry_modi',
    name: 'Modi Ji • Lavde Na Bhojyam',
    category: 'premium_entry',
    storeType: 'store',
    tier: 'S',
    coinCost: 50000000,
    days: 30,
    previewEmoji: '🏛️',
    primaryColor: '#f59e0b',
    secondaryColor: '#fef08a',
    videoUrl: '/assets/media/pventry_modi.mp4',
    posterUrl: '/assets/media/pventry_modi.jpg',
    durationMs: 12500,
  },
  {
    id: 'pventry_gandhi',
    name: 'Gandhi Ji • Jis Raah Pe Tum',
    category: 'premium_entry',
    storeType: 'store',
    tier: 'SS',
    coinCost: 100000000,
    days: 30,
    previewEmoji: '🕊️',
    primaryColor: '#10b981',
    secondaryColor: '#fde047',
    videoUrl: '/assets/media/pventry_gandhi.mp4',
    posterUrl: '/assets/media/pventry_gandhi.jpg',
    durationMs: 12500,
  },
  {
    id: 'pventry_jack',
    name: 'JACK • Duniya Ka Papa 🔥',
    category: 'premium_entry',
    storeType: 'store',
    tier: 'SS',
    coinCost: 150000000,
    days: 30,
    previewEmoji: '⚡',
    primaryColor: '#a855f7',
    secondaryColor: '#fde047',
    videoUrl: '/assets/media/pventry_jack.mp4',
    posterUrl: '/assets/media/pventry_jack.jpg',
    durationMs: 26500,
  },

  // Enter & Welcome Admission Effects (10)
  { id: 'enter_pegasus_chariot', name: 'Winged White Pegasus Chariot', category: 'enter_effect', storeType: 'store', tier: 'SS', coinCost: 28000000, days: 7, previewEmoji: '🦄', primaryColor: '#f472b6', secondaryColor: '#fde047' },
  { id: 'enter_golden_knight', name: 'Golden Lion Knight', category: 'enter_effect', storeType: 'store', tier: 'SS', coinCost: 16000000, days: 7, previewEmoji: '🛡️', primaryColor: '#f59e0b', secondaryColor: '#fef08a' },
  { id: 'enter_neon_phoenix', name: 'Cosmic Aura Phoenix', category: 'enter_effect', storeType: 'store', tier: 'SS', coinCost: 25000000, days: 7, previewEmoji: '🦅', primaryColor: '#9333ea', secondaryColor: '#fbbf24' },
  { id: 'enter_royal_chariot', name: 'Golden Winged Chariot', category: 'enter_effect', storeType: 'store', tier: 'SS', coinCost: 20000000, days: 7, previewEmoji: '🐎', primaryColor: '#d97706', secondaryColor: '#fef08a' },
  { id: 'enter_butterfly', name: 'Monarch Aura Butterfly', category: 'enter_effect', storeType: 'store', tier: 'S', coinCost: 8500000, days: 7, previewEmoji: '🦋', primaryColor: '#10b981', secondaryColor: '#fde047' },
  { id: 'enter_love_car', name: 'Velvet Love Roadster', category: 'enter_effect', storeType: 'love', tier: 'S', coinCost: 10000000, days: 7, previewEmoji: '💖', primaryColor: '#ec4899', secondaryColor: '#fde047' },
  { id: 'enter_hypercar', name: 'Carbon Hypercar Arrival', category: 'enter_effect', storeType: 'store', tier: 'A', coinCost: 5500000, days: 7, previewEmoji: '🏎️', primaryColor: '#ef4444', secondaryColor: '#fbbf24' },
  { id: 'enter_balloon_car', name: 'Love Balloon Roadster', category: 'enter_effect', storeType: 'love', tier: 'A', coinCost: 4000000, days: 7, previewEmoji: '🎈', primaryColor: '#ec4899', secondaryColor: '#60a5fa' },
  { id: 'enter_fire_bike', name: 'Inferno Superbike', category: 'enter_effect', storeType: 'store', tier: 'B', coinCost: 2500000, days: 7, previewEmoji: '🏍️', primaryColor: '#f97316', secondaryColor: '#38bdf8' },
  { id: 'enter_ice_wolf', name: 'Frost Spirit Wolf', category: 'enter_effect', storeType: 'store', tier: 'B', coinCost: 2000000, days: 7, previewEmoji: '🐺', primaryColor: '#38bdf8', secondaryColor: '#e0f2fe' },

  // Chat Information Cards (Screenshot #4)
  { id: 'card_phantom_ss', name: 'Imperial Phantom Card', category: 'chat_card', storeType: 'store', tier: 'SS', coinCost: 12000000, days: 7, previewEmoji: '🎴', primaryColor: '#6d28d9', secondaryColor: '#f5c242' },
  { id: 'card_abyss_blue', name: 'Deep Emerald Crest Card', category: 'chat_card', storeType: 'store', tier: 'A', coinCost: 3500000, days: 7, previewEmoji: '🪪', primaryColor: '#0f766e', secondaryColor: '#38bdf8' },
  { id: 'card_velvet_cp', name: 'Velvet Rose Couple Card', category: 'chat_card', storeType: 'love', tier: 'A', coinCost: 2500000, days: 7, previewEmoji: '💌', primaryColor: '#be185d', secondaryColor: '#fda4af' },
  { id: 'yari_card_black_gold', name: 'Yari Black-Gold Sovereign Tassel', category: 'chat_card', storeType: 'store', tier: 'SS', coinCost: 14000000, days: 30, previewEmoji: '🖤', primaryColor: '#18181b', secondaryColor: '#facc15' },
  { id: 'yari_card_blue_tassels', name: 'Yari Sapphire Silk Tassel', category: 'chat_card', storeType: 'store', tier: 'S', coinCost: 8000000, days: 30, previewEmoji: '💙', primaryColor: '#1d4ed8', secondaryColor: '#93c5fd' },
  { id: 'yari_card_green_tassels', name: 'Yari Emerald Jade Tassel', category: 'chat_card', storeType: 'store', tier: 'A', coinCost: 5000000, days: 30, previewEmoji: '💚', primaryColor: '#047857', secondaryColor: '#6ee7b7' },
  { id: 'yari_card_orange_tassels', name: 'Yari Amber Royal Tassel', category: 'chat_card', storeType: 'store', tier: 'A', coinCost: 5000000, days: 30, previewEmoji: '🧡', primaryColor: '#c2410c', secondaryColor: '#fde047' },
  { id: 'yari_card_pink_tassels', name: 'Yari Blossom Romance Tassel', category: 'chat_card', storeType: 'love', tier: 'S', coinCost: 7500000, days: 30, previewEmoji: '🩷', primaryColor: '#be185d', secondaryColor: '#fbcfe8' },
  { id: 'yari_card_purple_tassels', name: 'Yari Amethyst Mystic Tassel', category: 'chat_card', storeType: 'store', tier: 'S', coinCost: 9000000, days: 30, previewEmoji: '💜', primaryColor: '#6d28d9', secondaryColor: '#e9d5ff' },
  { id: 'yari_card_lucky_tassels', name: 'Yari Fortune Lucky Tassel', category: 'chat_card', storeType: 'store', tier: 'SS', coinCost: 12000000, days: 30, previewEmoji: '🍀', primaryColor: '#b45309', secondaryColor: '#fef08a' },

  // Chat Bubbles (Screenshot #2)
  { id: 'bubble_hayi_cyan', name: 'Aura Tech Prism Bubble', category: 'chat_bubble', storeType: 'store', tier: 'B', coinCost: 1500000, days: 7, previewEmoji: '💬', primaryColor: '#0284c7', secondaryColor: '#67e8f9' },
  { id: 'bubble_royal_gold', name: 'Maharaja Gold Scroll', category: 'chat_bubble', storeType: 'store', tier: 'A', coinCost: 3000000, days: 7, previewEmoji: '📜', primaryColor: '#b45309', secondaryColor: '#fde047' },
  { id: 'bubble_emerald_vip', name: 'Emerald Flame Bubble', category: 'chat_bubble', storeType: 'store', tier: 'A', coinCost: 2500000, days: 7, previewEmoji: '💚', primaryColor: '#047857', secondaryColor: '#6ee7b7' },
  { id: 'bubble_love_heart', name: 'Sweetheart Wing Bubble', category: 'chat_bubble', storeType: 'love', tier: 'B', coinCost: 1800000, days: 7, previewEmoji: '💕', primaryColor: '#db2777', secondaryColor: '#fbcfe8' },

  // Mic Voice Waves (Screenshot #12)
  { id: 'mic_ss_violet', name: 'SS Cosmic Eq Wave', category: 'mic_voice', storeType: 'store', tier: 'SS', coinCost: 14000000, days: 7, previewEmoji: '🟣', primaryColor: '#9333ea', secondaryColor: '#f472b6' },
  { id: 'mic_hex_neon', name: 'A Hexagon Sonic Ring', category: 'mic_voice', storeType: 'store', tier: 'A', coinCost: 4500000, days: 7, previewEmoji: '🔷', primaryColor: '#2563eb', secondaryColor: '#67e8f9' },
  { id: 'mic_cyan_arc', name: 'A Hydro Pulse Ring', category: 'mic_voice', storeType: 'store', tier: 'A', coinCost: 3500000, days: 7, previewEmoji: '🌀', primaryColor: '#0ea5e9', secondaryColor: '#bae6fd' },
  { id: 'mic_solar_fire', name: 'B Eclipse Flame Wave', category: 'mic_voice', storeType: 'store', tier: 'B', coinCost: 2000000, days: 7, previewEmoji: '🔥', primaryColor: '#ea580c', secondaryColor: '#fde047' },
  { id: 'mic_gold_orbit', name: 'B Royal Gold Radar', category: 'mic_voice', storeType: 'store', tier: 'B', coinCost: 1500000, days: 7, previewEmoji: '✨', primaryColor: '#eab308', secondaryColor: '#fef9c3' },

  // Room Themes (Screenshot #3)
  { id: 'theme_royal_empress', name: 'Golden Empress Throne', category: 'themes', storeType: 'store', tier: 'S', coinCost: 9000000, days: 7, previewEmoji: '👸', primaryColor: '#7c2d12', secondaryColor: '#fbbf24' },
  { id: 'theme_royal_emperor', name: 'Golden Emperor Throne', category: 'themes', storeType: 'store', tier: 'S', coinCost: 9000000, days: 7, previewEmoji: '🤴', primaryColor: '#451a03', secondaryColor: '#f59e0b' },
  { id: 'theme_sunset_highway', name: 'Forest Horizon Route', category: 'themes', storeType: 'store', tier: 'A', coinCost: 3500000, days: 7, previewEmoji: '🛣️', primaryColor: '#1e3a8a', secondaryColor: '#34d399' },
  { id: 'theme_blossom_beach', name: 'Blossom Ocean Bay', category: 'themes', storeType: 'love', tier: 'A', coinCost: 3500000, days: 7, previewEmoji: '🏖️', primaryColor: '#0369a1', secondaryColor: '#f472b6' },
  { id: 'theme_treasure_crimson', name: 'Ruby Treasure Vault', category: 'themes', storeType: 'store', tier: 'B', coinCost: 2000000, days: 7, previewEmoji: '🪙', primaryColor: '#7f1d1d', secondaryColor: '#facc15' },
  { id: 'theme_treasure_violet', name: 'Mystic Violet Vault', category: 'themes', storeType: 'store', tier: 'B', coinCost: 2000000, days: 7, previewEmoji: '🔮', primaryColor: '#4c1d95', secondaryColor: '#fbbf24' },
  { id: 'theme_obsidian_lounge', name: 'Obsidian Gold Lounge', category: 'themes', storeType: 'store', tier: 'SS', coinCost: 15000000, days: 7, previewEmoji: '🖤', primaryColor: '#18181b', secondaryColor: '#f59e0b' },
  { id: 'theme_cyber_neon', name: 'Cyber Emerald Club', category: 'themes', storeType: 'store', tier: 'S', coinCost: 6000000, days: 7, previewEmoji: '⚡', primaryColor: '#042f2e', secondaryColor: '#22d3ee' },
  { id: 'theme_celestial_jade', name: 'Celestial Jade Pavilion', category: 'themes', storeType: 'store', tier: 'A', coinCost: 4000000, days: 7, previewEmoji: '🪷', primaryColor: '#064e3b', secondaryColor: '#fde047' },
  { id: 'theme_diamond_gala', name: 'Diamond Crystal Gala', category: 'themes', storeType: 'love', tier: 'S', coinCost: 7500000, days: 7, previewEmoji: '💠', primaryColor: '#1e1b4b', secondaryColor: '#93c5fd' },
  { id: 'theme_yari_palace', name: 'Yari Imperial Silk Lounge', category: 'themes', storeType: 'store', tier: 'SS', coinCost: 16000000, days: 30, previewEmoji: '🏮', primaryColor: '#2d124d', secondaryColor: '#fde047' },

  // Custom VIP ID (Screenshot #9)
  { id: 'id_vip_gold_8', name: 'VIP Golden 8-Digit ID', category: 'custom_id', storeType: 'store', tier: 'S', coinCost: 5000000, days: 30, previewEmoji: '🆔', primaryColor: '#d97706', secondaryColor: '#fef08a' },
];

export const GREEDY_CAT_ITEMS = [
  { id: 'chicken', name: 'Chicken', emoji: '🍗', multiplier: 45, group: 'pizza', angle: 0 },
  { id: 'tomato', name: 'Tomato', emoji: '🍅', multiplier: 5, group: 'salad', angle: 45 },
  { id: 'meat', name: 'Lamb', emoji: '🍖', multiplier: 15, group: 'pizza', angle: 90 },
  { id: 'pepper', name: 'Pepper', emoji: '🫑', multiplier: 5, group: 'salad', angle: 135 },
  { id: 'fish', name: 'Fish', emoji: '🐟', multiplier: 25, group: 'pizza', angle: 180 },
  { id: 'carrot', name: 'Carrot', emoji: '🥕', multiplier: 5, group: 'salad', angle: 225 },
  { id: 'shrimp', name: 'Shrimp', emoji: '🍤', multiplier: 10, group: 'pizza', angle: 270 },
  { id: 'corn', name: 'Corn', emoji: '🌽', multiplier: 5, group: 'salad', angle: 315 },
];

export const GAMES_CATALOG = [
  { id: 'royal_roulette', name: 'ROYAL ROULETTE', badge: 'Hot', icon: '🎡', accent: '#f59e0b', bg: 'linear-gradient(135deg,#064e3b,#022c22)' },
  { id: 'mines', name: 'ROYAL MINES', badge: 'New', icon: '💎', accent: '#10b981', bg: 'linear-gradient(135deg,#0f766e,#042f2e)' },
  { id: 'lucky_olympus', name: 'LUCKY OLYMPUS', badge: 'New', icon: '⚡', accent: '#f59e0b', bg: 'linear-gradient(135deg,#1d4ed8,#0f172a)' },
  { id: 'greedy_cat', name: 'GREEDY CAT', badge: 'Hot', icon: '🐱', accent: '#38bdf8', bg: 'linear-gradient(135deg,#0284c7,#1e3a8a)' },
  { id: 'lion_tiger', name: 'LION OR TIGER', badge: 'Hot', icon: '🦁', accent: '#ef4444', bg: 'linear-gradient(135deg,#7c2d12,#31102f)' },
  { id: 'crash', name: 'CRASH', badge: 'Hot', icon: '🚀', accent: '#818cf8', bg: 'linear-gradient(135deg,#312e81,#0f172a)' },
  { id: 'fishing', name: 'FISHING', badge: '', icon: '🦈', accent: '#22d3ee', bg: 'linear-gradient(135deg,#0e7490,#082f49)' },
  { id: 'slot_frenzy', name: 'SLOT FRENZY', badge: '', icon: '🎰', accent: '#22c55e', bg: 'linear-gradient(135deg,#166534,#052e16)' },
  { id: 'chicken_cross', name: 'CHICKEN CROSS', badge: '', icon: '🐔', accent: '#fb923c', bg: 'linear-gradient(135deg,#1e3a8a,#172554)' },
  { id: 'teen_patti', name: 'TEEN PATTI', badge: 'New', icon: '🃏', accent: '#facc15', bg: 'linear-gradient(135deg,#991b1b,#450a0a)' },
  { id: 'ludo', name: 'LUDO', badge: 'Classic', icon: '🎲', accent: '#10b981', bg: 'linear-gradient(135deg,#065f46,#022c22)' },
];

export const ROCKET_LEVEL_THRESHOLDS = [
  { level: 1, targetCoins: 500000, rewardCoins: 75000, rewardXp: 500, label: 'LV.1 Silver Rocket' },
  { level: 2, targetCoins: 1500000, rewardCoins: 200000, rewardXp: 1200, label: 'LV.2 Azure Rocket' },
  { level: 3, targetCoins: 4000000, rewardCoins: 500000, rewardXp: 3000, label: 'LV.3 Plasma Rocket' },
  { level: 4, targetCoins: 10000000, rewardCoins: 1500000, rewardXp: 7500, label: 'LV.4 Inferno Rocket' },
  { level: 5, targetCoins: 25000000, rewardCoins: 4000000, rewardXp: 20000, label: 'LV.5 Sovereign Gold Rocket' },
];

/**
 * Linear 1-Month Agency Salary Chart (₹800 per 1,00,000 Diamonds, no hourly session timer).
 */
export const AGENCY_SALARY_TIERS = [
  { tier: 1, label: '1 Lakh', targetDiamonds: 100000, salaryInr: 800 },
  { tier: 2, label: '2 Lakh', targetDiamonds: 200000, salaryInr: 1600 },
  { tier: 3, label: '5 Lakh', targetDiamonds: 500000, salaryInr: 4000 },
  { tier: 4, label: '1 Million (10L)', targetDiamonds: 1000000, salaryInr: 8000 },
  { tier: 5, label: '2 Million (20L)', targetDiamonds: 2000000, salaryInr: 16000 },
  { tier: 6, label: '3 Million (30L)', targetDiamonds: 3000000, salaryInr: 24000 },
  { tier: 7, label: '5 Million (50L)', targetDiamonds: 5000000, salaryInr: 40000 },
  { tier: 8, label: '7.5 Million (75L)', targetDiamonds: 7500000, salaryInr: 60000 },
  { tier: 9, label: '10 Million (1 Cr)', targetDiamonds: 10000000, salaryInr: 80000 },
];

export function currentCycleMonth(date = new Date()) {
  return date.toISOString().slice(0, 7);
}

export function diamondsToAgencyInr(diamonds = 0) {
  return Number(((Math.max(0, Number(diamonds || 0)) / 100000) * ECONOMY.AGENCY_INR_PER_LAKH_DIAMONDS).toFixed(2));
}

/**
 * Family (Clan) levels: starts at 50 max members (Lv.1) and expands capacity on level-up.
 */
export const FAMILY_LEVEL_TIERS = [
  { level: 1, minXp: 0, maxMembers: 50, title: 'Lv.1 Starter Family' },
  { level: 2, minXp: 2500000, maxMembers: 75, title: 'Lv.2 Rising Clan' },
  { level: 3, minXp: 10000000, maxMembers: 100, title: 'Lv.3 Golden Dynasty' },
  { level: 4, minXp: 30000000, maxMembers: 150, title: 'Lv.4 Diamond Empire' },
  { level: 5, minXp: 100000000, maxMembers: 200, title: 'Lv.5 Sovereign House' },
  { level: 6, minXp: 300000000, maxMembers: 300, title: 'Lv.6 Imperial Legacy' },
];

export function computeFamilyTier(xp = 0) {
  const safeXp = Math.max(0, Number(xp || 0));
  let cur = FAMILY_LEVEL_TIERS[0];
  let next = FAMILY_LEVEL_TIERS[1] || null;
  for (let i = 0; i < FAMILY_LEVEL_TIERS.length; i += 1) {
    if (safeXp >= FAMILY_LEVEL_TIERS[i].minXp) {
      cur = FAMILY_LEVEL_TIERS[i];
      next = FAMILY_LEVEL_TIERS[i + 1] || null;
    }
  }
  return {
    level: cur.level,
    maxMembers: cur.maxMembers,
    title: cur.title,
    nextLevel: next?.level || null,
    nextMinXp: next?.minXp || null,
    nextMaxMembers: next?.maxMembers || null,
  };
}

export const EVENT_TEMPLATES = [
  {
    templateId: 'evt_gift_crown',
    title: 'Royal Gifting Crown Cup',
    subtitle: 'Send luxury gifts in voice rooms to climb the 24h Crown Arena.',
    metric: 'gift_coins',
    unitLabel: 'Coins Gifted',
    iconUrl: '/assets/art/event_badge_gifting.png',
    milestoneTarget: 500000,
    milestoneCoins: 200000,
    firstFrameId: 'frame_royal_wings',
    firstEnterId: '',
    firstCoins: 5000000,
    secondFrameId: 'frame_frost_crown',
    secondEnterId: '',
    secondCoins: 2000000,
    thirdCoins: 1000000,
  },
  {
    templateId: 'evt_vip_ride',
    title: 'VIP Hypercar Ride Sprint',
    subtitle: 'Rack up room gifts & arcade stakes within 24h for a Super Entry Ride.',
    metric: 'combined_spend',
    unitLabel: 'Arena Pts',
    iconUrl: '/assets/art/event_badge_ride.png',
    milestoneTarget: 800000,
    milestoneCoins: 250000,
    firstFrameId: '',
    firstEnterId: 'enter_hypercar',
    firstCoins: 4000000,
    secondFrameId: '',
    secondEnterId: 'enter_fire_bike',
    secondCoins: 1500000,
    thirdCoins: 800000,
  },
  {
    templateId: 'evt_arcade_champ',
    title: 'Arcade 24h Championship',
    subtitle: 'Compete in Ludo, Carrom & Royal Slots with Coins to win Neon Frames.',
    metric: 'game_wager',
    unitLabel: 'Coins Wagered',
    iconUrl: '/assets/art/event_badge_arcade.png',
    milestoneTarget: 300000,
    milestoneCoins: 150000,
    firstFrameId: 'frame_speed_racer',
    firstEnterId: '',
    firstCoins: 3000000,
    secondFrameId: 'frame_cyber_matrix',
    secondEnterId: '',
    secondCoins: 1200000,
    thirdCoins: 600000,
  },
  {
    templateId: 'evt_voice_star',
    title: 'Voice Party Host Star',
    subtitle: 'Chat, host live rooms & win room quizzes to unlock the Golden Knight.',
    metric: 'room_activity',
    unitLabel: 'Party Pts',
    iconUrl: '/assets/art/event_badge_voice.png',
    milestoneTarget: 250,
    milestoneCoins: 150000,
    firstFrameId: '',
    firstEnterId: 'enter_golden_knight',
    firstCoins: 2500000,
    secondFrameId: 'frame_golden_laurel',
    secondEnterId: '',
    secondCoins: 1000000,
    thirdCoins: 500000,
  },
  {
    templateId: 'evt_masti_pk',
    title: 'Masti PK & Treasure Battle Cup',
    subtitle: 'Send gifts during live Room PK Battles to win Angel Wings Frames & Coins!',
    metric: 'gift_coins',
    unitLabel: 'PK Coins',
    iconUrl: '/assets/gifts_anim/gift_pk_gloves.webp',
    milestoneTarget: 1000000,
    milestoneCoins: 350000,
    firstFrameId: 'frame_masti_angel_wings',
    firstEnterId: '',
    firstCoins: 6000000,
    secondFrameId: 'frame_masti_sapphire_wings',
    secondEnterId: '',
    secondCoins: 2500000,
    thirdCoins: 1200000,
  },
  {
    templateId: 'evt_masti_pegasus',
    title: 'Celestial Pegasus & Dragon Gala',
    subtitle: '24h combined gift & arcade spending showdown for the Winged Pegasus Chariot.',
    metric: 'combined_spend',
    unitLabel: 'Gala Pts',
    iconUrl: '/assets/gifts_anim/gift_golden_dragon.webp',
    milestoneTarget: 2000000,
    milestoneCoins: 500000,
    firstFrameId: '',
    firstEnterId: 'enter_pegasus_chariot',
    firstCoins: 8000000,
    secondFrameId: 'frame_masti_flame_crown',
    secondEnterId: '',
    secondCoins: 3000000,
    thirdCoins: 1500000,
  },
];

export const ANIMATED_STICKERS = [
  { id: 'stk_kiss', label: 'Flying Kiss', emoji: '😘', category: 'Mood', ring: '#f472b6' },
  { id: 'stk_laugh', label: 'LOL Tears', emoji: '😂', category: 'Mood', ring: '#38bdf8' },
  { id: 'stk_fire', label: 'Lit Vibe', emoji: '🔥', category: 'Mood', ring: '#fb923c' },
  { id: 'stk_love', label: 'Heart Eyes', emoji: '😍', category: 'Mood', ring: '#ec4899' },
  { id: 'stk_crown', label: 'Boss Party', emoji: '👑', category: 'Party', ring: '#facc15' },
  { id: 'stk_money', label: 'Cash Rain', emoji: '🤑', category: 'Party', ring: '#22c55e' },
  { id: 'stk_pk', label: 'PK Clash', emoji: '🥊', category: 'Party', ring: '#ef4444' },
  { id: 'stk_angel', label: 'Angel Blush', emoji: '😇', category: 'Mood', ring: '#f9a8d4' },
  { id: 'stk_cry', label: 'Drama Cry', emoji: '😭', category: 'Mood', ring: '#60a5fa' },
  { id: 'stk_dholak', label: 'Nacho Beat', emoji: '🥁', category: 'Desi', ring: '#f59e0b' },
  { id: 'stk_chai', label: 'Chai Cheers', emoji: '☕', category: 'Desi', ring: '#fbbf24' },
  { id: 'stk_namaste', label: 'Namaste', emoji: '🙏', category: 'Desi', ring: '#fde047' },
  { id: 'stk_mic', label: 'Rock Mic', emoji: '🎤', category: 'Party', ring: '#c084fc' },
  { id: 'stk_lucky', label: 'Lucky 777', emoji: '🍀', category: 'Party', ring: '#34d399' },
  { id: 'stk_rocket', label: 'Blast Off', emoji: '🚀', category: 'Party', ring: '#f43f5e' },
  { id: 'stk_clap', label: 'Bravo Clap', emoji: '👏', category: 'Mood', ring: '#fde047' },
  { id: 'stk_rose', label: 'Dil Rose', emoji: '🌹', category: 'Desi', ring: '#fb7185' },
  { id: 'stk_sleep', label: 'Goodnight', emoji: '🌙', category: 'Mood', ring: '#818cf8' },
];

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
 * Transparent exchange rates:
 * - Recharge rate: 10 Coins = ₹1 INR (plus package bonus)
 * - Creator gifting share: 70% of gift Coins become Creator Diamonds
 * - Payout rate: 100 Diamonds = ₹1 INR (₹0.01 per Diamond), min ₹100 (10,000 Diamonds)
 */
export const ECONOMY = {
  COINS_PER_INR: 10,
  CREATOR_SHARE_RATIO: 0.7,
  DIAMONDS_PER_INR: 100,
  DIAMONDS_PER_EXCHANGE_COIN: 5,
  MIN_PAYOUT_DIAMONDS: 10000,
  INVITE_REWARD_GEMS: 150,
  DAILY_CHECKIN_GEMS: [25, 40, 60, 80, 100, 140, 250],
  FUN_BONUS_COINS: 50000,
};

/**
 * Staggered progressive XP-to-Level curve:
 * Lv.2 = 250 XP, Lv.3 = 1,000 XP, Lv.5 = 4,000 XP, Lv.10 = 20,250 XP, Lv.20 = 90,250 XP, Lv.50 = 600,250 XP.
 */
export function xpThresholdForLevel(level) {
  const safeLv = Math.max(1, Math.floor(Number(level || 1)));
  return 250 * Math.pow(safeLv - 1, 2);
}

export function calculateLevelFromXp(xp) {
  const safeXp = Math.max(0, Number(xp || 0));
  return Math.max(1, Math.min(99, Math.floor(Math.sqrt(safeXp / 250)) + 1));
}

export const RELATIONSHIP_TYPES = {
  cp: { id: 'cp', label: 'CP (Couple)', coinCost: 10000 },
  brother: { id: 'brother', label: 'Brother', coinCost: 5000 },
  sister: { id: 'sister', label: 'Sister', coinCost: 5000 },
  friend: { id: 'friend', label: 'Best Friend', coinCost: 15000 },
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
    coinFee: 1000,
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
    coinFee: 300,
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
    coinFee: 2500,
    minMinutes: 0,
    autoUnlock: false,
    adminOnly: false,
    desc: 'Prestigious AuraParty Partner Halo Badge',
    color: '#fde047',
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
    minWagered: 100,
    autoUnlock: false,
    autoGamer: true,
    adminOnly: false,
    desc: 'Auto-unlock after wagering 100+ Real Coins in Games',
    color: '#34d399',
  },
  {
    id: 'gamer_pro',
    name: 'Pro Gamer',
    category: 'gamer',
    coinFee: 0,
    minMinutes: 0,
    minWagered: 10000,
    autoUnlock: false,
    autoGamer: true,
    adminOnly: false,
    desc: 'Auto-unlock after wagering 10,000+ Real Coins in Games',
    color: '#38bdf8',
  },
  {
    id: 'gamer_master',
    name: 'Master Strategist',
    category: 'gamer',
    coinFee: 0,
    minMinutes: 0,
    minWagered: 50000,
    autoUnlock: false,
    autoGamer: true,
    adminOnly: false,
    desc: 'Auto-unlock after wagering 50,000+ Real Coins in Games',
    color: '#a855f7',
  },
  {
    id: 'gamer_ultimate',
    name: 'Ultimate Gamer',
    category: 'gamer',
    coinFee: 0,
    minMinutes: 0,
    minWagered: 250000,
    autoUnlock: false,
    autoGamer: true,
    adminOnly: false,
    desc: 'Auto-unlock after wagering 250,000+ Real Coins in Games',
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
    id: 'pkg_110',
    amountInr: 110,
    coinsBase: 1100,
    coinsBonus: 110,
    badge: 'First recharge',
    bonusPercent: '10.0%',
  },
  {
    id: 'pkg_550',
    amountInr: 550,
    coinsBase: 5500,
    coinsBonus: 220,
    badge: '+4.0%',
    bonusPercent: '4.0%',
  },
  {
    id: 'pkg_1100',
    amountInr: 1100,
    coinsBase: 11000,
    coinsBonus: 660,
    badge: '+6.0%',
    bonusPercent: '6.0%',
  },
  {
    id: 'pkg_2200',
    amountInr: 2200,
    coinsBase: 22000,
    coinsBonus: 1540,
    badge: '+7.0%',
    bonusPercent: '7.0%',
  },
  {
    id: 'pkg_5500',
    amountInr: 5500,
    coinsBase: 55000,
    coinsBonus: 4125,
    badge: '+7.5%',
    bonusPercent: '7.5%',
  },
  {
    id: 'pkg_11000',
    amountInr: 11000,
    coinsBase: 110000,
    coinsBonus: 8800,
    badge: '+8.0%',
    bonusPercent: '8.0%',
  },
];

export const GIFT_CATALOG = [
  // Classic (10)
  { id: 'gift_heart', name: 'Emerald Heart', icon: '💚', coinCost: 5, category: 'Classic' },
  { id: 'gift_clap', name: 'Golden Clap', icon: '👏', coinCost: 10, category: 'Classic' },
  { id: 'gift_rose', name: 'Golden Rose', icon: '🌹', coinCost: 20, category: 'Classic' },
  { id: 'gift_tulip', name: 'Spring Tulip', icon: '🌷', coinCost: 25, category: 'Classic' },
  { id: 'gift_hibiscus', name: 'Royal Hibiscus', icon: '🌺', coinCost: 30, category: 'Classic' },
  { id: 'gift_sunflower', name: 'Sunbeam Bloom', icon: '🌻', coinCost: 40, category: 'Classic' },
  { id: 'gift_bouquet', name: 'Velvet Bouquet', icon: '💐', coinCost: 60, category: 'Classic' },
  { id: 'gift_butterfly', name: 'Silk Butterfly', icon: '🦋', coinCost: 75, category: 'Classic' },
  { id: 'gift_teddy', name: 'Cuddle Bear', icon: '🧸', coinCost: 90, category: 'Classic' },
  { id: 'gift_dove', name: 'Peace Dove', icon: '🕊️', coinCost: 110, category: 'Classic' },

  // Treats & Chai (9)
  { id: 'gift_candy', name: 'Sweet Candy', icon: '🍬', coinCost: 10, category: 'Treats' },
  { id: 'gift_lollipop', name: 'Lollipop', icon: '🍭', coinCost: 15, category: 'Treats' },
  { id: 'gift_tea', name: 'Royal Chai', icon: '☕', coinCost: 50, category: 'Treats' },
  { id: 'gift_donut', name: 'Glazed Donut', icon: '🍩', coinCost: 55, category: 'Treats' },
  { id: 'gift_cupcake', name: 'Gold Cupcake', icon: '🧁', coinCost: 65, category: 'Treats' },
  { id: 'gift_icecream', name: 'Gelato Cone', icon: '🍨', coinCost: 70, category: 'Treats' },
  { id: 'gift_pizza', name: 'Party Pizza', icon: '🍕', coinCost: 85, category: 'Treats' },
  { id: 'gift_cake', name: 'Celebration Cake', icon: '🎂', coinCost: 120, category: 'Treats' },
  { id: 'gift_feast', name: 'Biryani Feast', icon: '🍛', coinCost: 180, category: 'Treats' },

  // Music & Party (9)
  { id: 'gift_mic', name: 'Golden Mic', icon: '🎙️', coinCost: 80, category: 'Party' },
  { id: 'gift_headphones', name: 'Studio Beats', icon: '🎧', coinCost: 100, category: 'Party' },
  { id: 'gift_guitar', name: 'Rock Guitar', icon: '🎸', coinCost: 140, category: 'Party' },
  { id: 'gift_drum', name: 'Dholak Beat', icon: '🥁', coinCost: 160, category: 'Party' },
  { id: 'gift_disco', name: 'Disco Spark', icon: '🪩', coinCost: 220, category: 'Party' },
  { id: 'gift_confetti', name: 'Party Popper', icon: '🎉', coinCost: 250, category: 'Party' },
  { id: 'gift_balloon', name: 'Festive Balloon', icon: '🎈', coinCost: 45, category: 'Party' },
  { id: 'gift_fireworks', name: 'Sky Fireworks', icon: '🎆', coinCost: 350, category: 'Party' },
  { id: 'gift_sparkler', name: 'Diwali Sparkler', icon: '🎇', coinCost: 400, category: 'Party' },

  // Royal (9)
  { id: 'gift_lantern', name: 'Emerald Lantern', icon: '🏮', coinCost: 150, category: 'Royal' },
  { id: 'gift_diya', name: 'Sacred Diya', icon: '🪔', coinCost: 175, category: 'Royal' },
  { id: 'gift_crescent', name: 'Moonlit Crescent', icon: '🌙', coinCost: 200, category: 'Royal' },
  { id: 'gift_peacock', name: 'Royal Peacock', icon: '🦚', coinCost: 300, category: 'Royal' },
  { id: 'gift_tiger', name: 'Bengal Tiger', icon: '🐯', coinCost: 420, category: 'Royal' },
  { id: 'gift_lion', name: 'Sovereign Lion', icon: '🦁', coinCost: 480, category: 'Royal' },
  { id: 'gift_crown', name: 'Maharaja Crown', icon: '👑', coinCost: 500, category: 'Royal' },
  { id: 'gift_trophy', name: 'Champion Trophy', icon: '🏆', coinCost: 650, category: 'Royal' },
  { id: 'gift_medal', name: 'Honor Medal', icon: '🥇', coinCost: 750, category: 'Royal' },

  // Luxury (9)
  { id: 'gift_perfume', name: 'Royal Attar', icon: '🧴', coinCost: 550, category: 'Luxury' },
  { id: 'gift_watch', name: 'Gold Chronos', icon: '⌚', coinCost: 850, category: 'Luxury' },
  { id: 'gift_bag', name: 'Designer Bag', icon: '👜', coinCost: 950, category: 'Luxury' },
  { id: 'gift_gem', name: 'Emerald Gem', icon: '💎', coinCost: 1000, category: 'Luxury' },
  { id: 'gift_ring', name: 'Kohinoor Ring', icon: '💍', coinCost: 1200, category: 'Luxury' },
  { id: 'gift_necklace', name: 'Pearl Necklace', icon: '📿', coinCost: 1500, category: 'Luxury' },
  { id: 'gift_villa', name: 'Royal Villa', icon: '🏡', coinCost: 2400, category: 'Luxury' },
  { id: 'gift_palace', name: 'Golden Palace', icon: '🕌', coinCost: 3000, category: 'Luxury' },
  { id: 'gift_castle', name: 'Emperor Castle', icon: '🏰', coinCost: 5000, category: 'Luxury' },

  // Signature Animated Showcases: Kiss, Magic, Lucky & Popular (4)
  { id: 'gift_kiss', name: 'Velvet Flying Kiss', icon: '💋', coinCost: 650, category: 'Classic' },
  { id: 'gift_lucky_clover', name: 'Fortune Lucky Chest', icon: '🍀', coinCost: 900, category: 'Lucky' },
  { id: 'gift_magic_wand', name: 'Arcane Aura Wand', icon: '🪄', coinCost: 1600, category: 'Magic' },
  { id: 'gift_ferris_wheel', name: 'Royal Ferris Wheel', icon: '🎡', coinCost: 2800, category: 'Popular' },

  // Vehicles & Grand (8)
  { id: 'gift_bike', name: 'Superbike', icon: '🏍️', coinCost: 1100, category: 'Grand' },
  { id: 'gift_sportscar', name: 'Hypercar', icon: '🏎️', coinCost: 1800, category: 'Grand' },
  { id: 'gift_suv', name: 'Royal Limo', icon: '🚘', coinCost: 2200, category: 'Grand' },
  { id: 'gift_yacht', name: 'Luxury Yacht', icon: '🛥️', coinCost: 3500, category: 'Grand' },
  { id: 'gift_cruiser', name: 'Ocean Cruise', icon: '🛳️', coinCost: 4500, category: 'Grand' },
  { id: 'gift_chopper', name: 'VIP Chopper', icon: '🚁', coinCost: 6000, category: 'Grand' },
  { id: 'gift_jet', name: 'Private Jet', icon: '🛩️', coinCost: 8000, category: 'Grand' },
  { id: 'gift_rocket', name: 'Galaxy Rocket', icon: '🚀', coinCost: 10000, category: 'Grand' },

  // Prank / Teasing Interactive Gifts (4)
  { id: 'gift_tomato', name: 'Velvet Tomato', icon: '🍅', coinCost: 150, category: 'Prank', tier: 'B' },
  { id: 'gift_slipper', name: 'Golden Chappal', icon: '🩴', coinCost: 200, category: 'Prank', tier: 'A' },
  { id: 'gift_water_splash', name: 'Crystal Splash', icon: '💦', coinCost: 250, category: 'Prank', tier: 'A' },
  { id: 'gift_egg_splat', name: 'Golden Egg Splat', icon: '🥚', coinCost: 300, category: 'Prank', tier: 'S' },
];

export const ROOM_THEMES = [
  { id: 'theme_imperial_damask', name: 'Imperial Ruby Damask', bgTop: '#4a0816', bgBottom: '#2b040c', accent: '#f5c242' },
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
  if (total >= 4000 || Number(coinCost) >= 4000) return 'SS';
  if (total >= 1500 || Number(coinCost) >= 1500) return 'S';
  if (total >= 450 || Number(coinCost) >= 450) return 'A';
  if (total >= 100 || Number(coinCost) >= 100) return 'B';
  return 'standard';
}

export const STORE_CATALOG = [
  // Avatar Frames (Screenshot #10)
  { id: 'frame_royal_wings', name: 'Imperial Wings Halo', category: 'frames', storeType: 'store', tier: 'SS', coinCost: 1600, days: 7, previewEmoji: '🦅', primaryColor: '#a855f7', secondaryColor: '#f5c242' },
  { id: 'frame_frost_crown', name: 'Cryo Sapphire Crown', category: 'frames', storeType: 'store', tier: 'S', coinCost: 800, days: 7, previewEmoji: '❄️', primaryColor: '#38bdf8', secondaryColor: '#fef08a' },
  { id: 'frame_speed_racer', name: 'Speed Hypercar Crest', category: 'frames', storeType: 'store', tier: 'A', coinCost: 250, days: 7, previewEmoji: '🏎️', primaryColor: '#f97316', secondaryColor: '#60a5fa' },
  { id: 'frame_crescent_eid', name: 'Crescent Night Frame', category: 'frames', storeType: 'store', tier: 'A', coinCost: 300, days: 7, previewEmoji: '🌙', primaryColor: '#2563eb', secondaryColor: '#2ec96b' },
  { id: 'frame_golden_laurel', name: 'Maharaja Flame Halo', category: 'frames', storeType: 'store', tier: 'B', coinCost: 90, days: 7, previewEmoji: '👑', primaryColor: '#f5c242', secondaryColor: '#ef4444' },
  { id: 'frame_cyber_matrix', name: 'Emerald Cyber Tech', category: 'frames', storeType: 'store', tier: 'A', coinCost: 180, days: 7, previewEmoji: '💠', primaryColor: '#10b981', secondaryColor: '#22d3ee' },
  { id: 'frame_love_rose', name: 'Soulmate Rose Ring', category: 'frames', storeType: 'love', tier: 'A', coinCost: 150, days: 7, previewEmoji: '💖', primaryColor: '#ec4899', secondaryColor: '#fde047' },

  // Enter & Welcome Admission Effects (9)
  { id: 'enter_golden_knight', name: 'Golden Lion Knight', category: 'enter_effect', storeType: 'store', tier: 'SS', coinCost: 1800, days: 7, previewEmoji: '🛡️', primaryColor: '#f59e0b', secondaryColor: '#fef08a' },
  { id: 'enter_neon_phoenix', name: 'Cosmic Aura Phoenix', category: 'enter_effect', storeType: 'store', tier: 'SS', coinCost: 2800, days: 7, previewEmoji: '🦅', primaryColor: '#9333ea', secondaryColor: '#fbbf24' },
  { id: 'enter_royal_chariot', name: 'Golden Winged Chariot', category: 'enter_effect', storeType: 'store', tier: 'SS', coinCost: 2200, days: 7, previewEmoji: '🐎', primaryColor: '#d97706', secondaryColor: '#fef08a' },
  { id: 'enter_butterfly', name: 'Monarch Aura Butterfly', category: 'enter_effect', storeType: 'store', tier: 'S', coinCost: 650, days: 7, previewEmoji: '🦋', primaryColor: '#10b981', secondaryColor: '#fde047' },
  { id: 'enter_love_car', name: 'Velvet Love Roadster', category: 'enter_effect', storeType: 'love', tier: 'S', coinCost: 750, days: 7, previewEmoji: '💖', primaryColor: '#ec4899', secondaryColor: '#fde047' },
  { id: 'enter_hypercar', name: 'Carbon Hypercar Arrival', category: 'enter_effect', storeType: 'store', tier: 'A', coinCost: 450, days: 7, previewEmoji: '🏎️', primaryColor: '#ef4444', secondaryColor: '#fbbf24' },
  { id: 'enter_balloon_car', name: 'Love Balloon Roadster', category: 'enter_effect', storeType: 'love', tier: 'A', coinCost: 350, days: 7, previewEmoji: '🎈', primaryColor: '#ec4899', secondaryColor: '#60a5fa' },
  { id: 'enter_fire_bike', name: 'Inferno Superbike', category: 'enter_effect', storeType: 'store', tier: 'B', coinCost: 200, days: 7, previewEmoji: '🏍️', primaryColor: '#f97316', secondaryColor: '#38bdf8' },
  { id: 'enter_ice_wolf', name: 'Frost Spirit Wolf', category: 'enter_effect', storeType: 'store', tier: 'B', coinCost: 180, days: 7, previewEmoji: '🐺', primaryColor: '#38bdf8', secondaryColor: '#e0f2fe' },

  // Chat Information Cards (Screenshot #4)
  { id: 'card_phantom_ss', name: 'Imperial Phantom Card', category: 'chat_card', storeType: 'store', tier: 'SS', coinCost: 1200, days: 7, previewEmoji: '🎴', primaryColor: '#6d28d9', secondaryColor: '#f5c242' },
  { id: 'card_abyss_blue', name: 'Deep Emerald Crest Card', category: 'chat_card', storeType: 'store', tier: 'A', coinCost: 320, days: 7, previewEmoji: '🪪', primaryColor: '#0f766e', secondaryColor: '#38bdf8' },
  { id: 'card_velvet_cp', name: 'Velvet Rose Couple Card', category: 'chat_card', storeType: 'love', tier: 'A', coinCost: 260, days: 7, previewEmoji: '💌', primaryColor: '#be185d', secondaryColor: '#fda4af' },

  // Chat Bubbles (Screenshot #2)
  { id: 'bubble_hayi_cyan', name: 'Aura Tech Prism Bubble', category: 'chat_bubble', storeType: 'store', tier: 'B', coinCost: 80, days: 7, previewEmoji: '💬', primaryColor: '#0284c7', secondaryColor: '#67e8f9' },
  { id: 'bubble_royal_gold', name: 'Maharaja Gold Scroll', category: 'chat_bubble', storeType: 'store', tier: 'A', coinCost: 160, days: 7, previewEmoji: '📜', primaryColor: '#b45309', secondaryColor: '#fde047' },
  { id: 'bubble_emerald_vip', name: 'Emerald Flame Bubble', category: 'chat_bubble', storeType: 'store', tier: 'A', coinCost: 140, days: 7, previewEmoji: '💚', primaryColor: '#047857', secondaryColor: '#6ee7b7' },
  { id: 'bubble_love_heart', name: 'Sweetheart Wing Bubble', category: 'chat_bubble', storeType: 'love', tier: 'B', coinCost: 90, days: 7, previewEmoji: '💕', primaryColor: '#db2777', secondaryColor: '#fbcfe8' },

  // Mic Voice Waves (Screenshot #12)
  { id: 'mic_ss_violet', name: 'SS Cosmic Eq Wave', category: 'mic_voice', storeType: 'store', tier: 'SS', coinCost: 1400, days: 7, previewEmoji: '🟣', primaryColor: '#9333ea', secondaryColor: '#f472b6' },
  { id: 'mic_hex_neon', name: 'A Hexagon Sonic Ring', category: 'mic_voice', storeType: 'store', tier: 'A', coinCost: 300, days: 7, previewEmoji: '🔷', primaryColor: '#2563eb', secondaryColor: '#67e8f9' },
  { id: 'mic_cyan_arc', name: 'A Hydro Pulse Ring', category: 'mic_voice', storeType: 'store', tier: 'A', coinCost: 240, days: 7, previewEmoji: '🌀', primaryColor: '#0ea5e9', secondaryColor: '#bae6fd' },
  { id: 'mic_solar_fire', name: 'B Eclipse Flame Wave', category: 'mic_voice', storeType: 'store', tier: 'B', coinCost: 120, days: 7, previewEmoji: '🔥', primaryColor: '#ea580c', secondaryColor: '#fde047' },
  { id: 'mic_gold_orbit', name: 'B Royal Gold Radar', category: 'mic_voice', storeType: 'store', tier: 'B', coinCost: 60, days: 7, previewEmoji: '✨', primaryColor: '#eab308', secondaryColor: '#fef9c3' },

  // Room Themes (Screenshot #3)
  { id: 'theme_royal_empress', name: 'Golden Empress Throne', category: 'themes', storeType: 'store', tier: 'S', coinCost: 500, days: 7, previewEmoji: '👸', primaryColor: '#7c2d12', secondaryColor: '#fbbf24' },
  { id: 'theme_royal_emperor', name: 'Golden Emperor Throne', category: 'themes', storeType: 'store', tier: 'S', coinCost: 500, days: 7, previewEmoji: '🤴', primaryColor: '#451a03', secondaryColor: '#f59e0b' },
  { id: 'theme_sunset_highway', name: 'Forest Horizon Route', category: 'themes', storeType: 'store', tier: 'A', coinCost: 220, days: 7, previewEmoji: '🛣️', primaryColor: '#1e3a8a', secondaryColor: '#34d399' },
  { id: 'theme_blossom_beach', name: 'Blossom Ocean Bay', category: 'themes', storeType: 'love', tier: 'A', coinCost: 220, days: 7, previewEmoji: '🏖️', primaryColor: '#0369a1', secondaryColor: '#f472b6' },
  { id: 'theme_treasure_crimson', name: 'Ruby Treasure Vault', category: 'themes', storeType: 'store', tier: 'B', coinCost: 150, days: 7, previewEmoji: '🪙', primaryColor: '#7f1d1d', secondaryColor: '#facc15' },
  { id: 'theme_treasure_violet', name: 'Mystic Violet Vault', category: 'themes', storeType: 'store', tier: 'B', coinCost: 150, days: 7, previewEmoji: '🔮', primaryColor: '#4c1d95', secondaryColor: '#fbbf24' },
  { id: 'theme_obsidian_lounge', name: 'Obsidian Gold Lounge', category: 'themes', storeType: 'store', tier: 'SS', coinCost: 600, days: 7, previewEmoji: '🖤', primaryColor: '#18181b', secondaryColor: '#f59e0b' },
  { id: 'theme_cyber_neon', name: 'Cyber Emerald Club', category: 'themes', storeType: 'store', tier: 'S', coinCost: 350, days: 7, previewEmoji: '⚡', primaryColor: '#042f2e', secondaryColor: '#22d3ee' },
  { id: 'theme_celestial_jade', name: 'Celestial Jade Pavilion', category: 'themes', storeType: 'store', tier: 'A', coinCost: 260, days: 7, previewEmoji: '🪷', primaryColor: '#064e3b', secondaryColor: '#fde047' },
  { id: 'theme_diamond_gala', name: 'Diamond Crystal Gala', category: 'themes', storeType: 'love', tier: 'S', coinCost: 420, days: 7, previewEmoji: '💠', primaryColor: '#1e1b4b', secondaryColor: '#93c5fd' },

  // Custom VIP ID (Screenshot #9)
  { id: 'id_vip_gold_8', name: 'VIP Golden 8-Digit ID', category: 'custom_id', storeType: 'store', tier: 'S', coinCost: 350, days: 30, previewEmoji: '🆔', primaryColor: '#d97706', secondaryColor: '#fef08a' },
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
  { level: 1, targetCoins: 1000, rewardCoins: 150, rewardXp: 250, label: 'LV.1 Silver Rocket' },
  { level: 2, targetCoins: 3000, rewardCoins: 450, rewardXp: 600, label: 'LV.2 Azure Rocket' },
  { level: 3, targetCoins: 7500, rewardCoins: 1200, rewardXp: 1500, label: 'LV.3 Plasma Rocket' },
  { level: 4, targetCoins: 15000, rewardCoins: 3000, rewardXp: 3500, label: 'LV.4 Inferno Rocket' },
  { level: 5, targetCoins: 30000, rewardCoins: 8000, rewardXp: 10000, label: 'LV.5 Sovereign Gold Rocket' },
];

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
  };
}

/**
 * Transparent exchange rates:
 * - Recharge rate: 10 Coins = ₹1 INR (plus package bonus)
 * - Creator gifting share: 70% of gift Coins become Creator Diamonds
 * - Payout rate: 10 Diamonds = ₹1 INR (₹0.10 per Diamond), min ₹100 (1000 Diamonds)
 */
export const ECONOMY = {
  COINS_PER_INR: 10,
  CREATOR_SHARE_RATIO: 0.7,
  DIAMONDS_PER_INR: 10,
  MIN_PAYOUT_DIAMONDS: 1000,
  INVITE_REWARD_GEMS: 150,
  DAILY_CHECKIN_GEMS: [25, 40, 60, 80, 100, 140, 250],
};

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

  // Vehicles & Grand (8)
  { id: 'gift_bike', name: 'Superbike', icon: '🏍️', coinCost: 1100, category: 'Grand' },
  { id: 'gift_sportscar', name: 'Hypercar', icon: '🏎️', coinCost: 1800, category: 'Grand' },
  { id: 'gift_suv', name: 'Royal Limo', icon: '🚘', coinCost: 2200, category: 'Grand' },
  { id: 'gift_yacht', name: 'Luxury Yacht', icon: '🛥️', coinCost: 3500, category: 'Grand' },
  { id: 'gift_cruiser', name: 'Ocean Cruise', icon: '🛳️', coinCost: 4500, category: 'Grand' },
  { id: 'gift_chopper', name: 'VIP Chopper', icon: '🚁', coinCost: 6000, category: 'Grand' },
  { id: 'gift_jet', name: 'Private Jet', icon: '🛩️', coinCost: 8000, category: 'Grand' },
  { id: 'gift_rocket', name: 'Galaxy Rocket', icon: '🚀', coinCost: 10000, category: 'Grand' },
];

export const ROOM_THEMES = [
  { id: 'emerald_palace', name: 'Emerald Crescent', bgTop: '#062c1e', bgBottom: '#0b4a33', accent: '#f3c14b' },
  { id: 'royal_gold', name: 'Royal Gold Gala', bgTop: '#332104', bgBottom: '#5a3a08', accent: '#ffd56a' },
  { id: 'midnight_sky', name: 'Midnight Star', bgTop: '#0d1536', bgBottom: '#1c2a63', accent: '#7cd4ff' },
  { id: 'crimson_velvet', name: 'Ruby Durbar', bgTop: '#360a14', bgBottom: '#621326', accent: '#ffba52' },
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

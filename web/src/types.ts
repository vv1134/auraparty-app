declare global {
  const __AURAPARTY_BUILD_ID__: string;
  const __AURAPARTY_CLOUD_SERVER__: string;
}

export interface UserBadge {
  badge_id: string;
  granted_by?: string;
  note?: string;
  created_at: string;
}

export interface BadgeDefinition {
  id: string;
  name: string;
  category: string;
  coinFee: number;
  minMinutes: number;
  autoUnlock: boolean;
  adminOnly: boolean;
  desc: string;
  color: string;
}

export interface UserProfile {
  id: string;
  uid: string;
  role: 'user' | 'admin' | 'super_admin';
  isInfinityLevel?: boolean;
  hasGopGopCard?: boolean;
  isBot?: boolean;
  permissions?: {
    canChat: boolean;
    canSpeak: boolean;
    canGift: boolean;
    canCreateRoom: boolean;
  };
  name: string;
  email: string;
  phone: string;
  avatarUrl: string;
  coverUrl?: string;
  countryCode: string;
  gender: string;
  age: number;
  bio: string;
  coinBalance: number;
  welcomeCoinsClaimed?: boolean;
  funCoins?: number;
  funCoinsClaimed?: boolean;
  activeMinutes?: number;
  diamondBalance: number;
  gemBalance: number;
  charmScore: number;
  vipLevel: number;
  vipPoints?: number;
  vipHideProfile?: boolean;
  vipStealthMode?: boolean;
  preferredLanguage?: 'en' | 'hi' | 'pa';
  userLevel: number;
  xp: number;
  totalWagered?: number;
  kycStatus: 'unverified' | 'pending' | 'verified';
  kycUpiId: string;
  inviteCode: string;
  checkinStreak: number;
  lastCheckinDate: string;
  followCount?: number;
  fansCount?: number;
  customUid?: string;
  equippedFrame?: string;
  equippedEnterEffect?: string;
  equippedChatBubble?: string;
  equippedMicWave?: string;
  equippedChatCard?: string;
  equippedTheme?: string;
  equippedBadge?: string;
  badges?: UserBadge[];
  whatsappNumber?: string;
  merchantParentId?: string;
  agencyId?: string;
  familyId?: string;
  hostPoints?: number;
  nobleTier?: number;
}

export interface RoomRow {
  id: string;
  room_code: string;
  title: string;
  host_id: string;
  host_name: string;
  host_avatar: string;
  host_vip: number;
  host_role?: string;
  host_badge?: string;
  theme_id: string;
  logo_url?: string;
  rules?: string;
  announcement: string;
  member_count: number;
  heat_score: number;
  room_level?: number;
  room_mode?: 'party' | 'duo_1v1' | 'video_live' | 'video_pk';
  likes_count?: number;
  celebrity_seat_enabled?: number;
  mic_mode?: number;
  has_passcode?: number | boolean;
  is_featured: number;
  isPkLive?: boolean;
}

export interface TopGifter {
  userId: string;
  uid?: string;
  name: string;
  avatarUrl?: string;
  vipLevel?: number;
  userLevel?: number;
  equippedFrame?: string;
  totalCoins: number;
}

export interface RoomPkState {
  active: boolean;
  mode?: 'team' | 'video_1v1';
  title?: string;
  startsAt?: number;
  endsAt?: number;
  redScore: number;
  blueScore: number;
  leftVotes?: number;
  rightVotes?: number;
  leftUserId?: string;
  leftName?: string;
  leftAvatar?: string;
  rightUserId?: string;
  rightName?: string;
  rightAvatar?: string;
  winnerSide?: 'left' | 'right' | 'draw';
  mvpName?: string;
  lastResult?: string;
}

export interface SeatMember {
  seat_number: number;
  user_id: string | null;
  name?: string;
  uid?: string;
  role?: string;
  avatar_url?: string;
  vip_level?: number;
  user_level?: number;
  equipped_frame?: string;
  equipped_mic_wave?: string;
  equipped_badge?: string;
  charm_in_room: number;
  is_muted: number;
  is_locked?: number;
}

export interface RoomMessage {
  id: string;
  user_id: string;
  sender_name: string;
  sender_avatar?: string;
  sender_vip?: number;
  sender_role?: string;
  sender_level?: number;
  sender_frame?: string;
  sender_badge?: string;
  meta_json?: string;
  type: 'chat' | 'gift' | 'system' | 'game';
  content: string;
  created_at: string;
}

export interface RoomTheme {
  id: string;
  name: string;
  bgTop: string;
  bgBottom: string;
  accent: string;
}

export type GiftTier = 'standard' | 'B' | 'A' | 'S' | 'SS';

export interface GiftItem {
  id: string;
  name: string;
  icon: string;
  coinCost: number;
  category: string;
  tier?: GiftTier;
}

export interface StoreItem {
  id: string;
  name: string;
  category: string;
  storeType: 'store' | 'love' | 'vip';
  vipRequired?: number;
  tier: string;
  coinCost: number;
  days: number;
  previewEmoji: string;
  primaryColor: string;
  secondaryColor: string;
  videoUrl?: string;
  posterUrl?: string;
  durationMs?: number;
}

export interface RoomRocket {
  room_id: string;
  level: number;
  progress_coins: number;
  total_launches: number;
  reset_at: string;
}

export interface LuckyBag {
  id: string;
  room_id: string;
  sender_id: string;
  sender_name: string;
  sender_avatar?: string;
  total_coins: number;
  total_slots: number;
  remaining_coins: number;
  remaining_slots: number;
  claimed_by_me?: number;
  message: string;
  created_at: string;
}

export interface GlobalBanner {
  id: string;
  kind: 'big_win' | 'luxury_gift' | 'lucky_bag' | 'level_up';
  gameId?: string;
  gameName?: string;
  roomId?: string;
  userName: string;
  userAvatar?: string;
  vipLevel?: number;
  senderLevel?: number;
  giftName?: string;
  recipientName?: string;
  amount?: number;
  currency?: string;
  multiplier?: number;
  bag?: LuckyBag;
}

export interface GiftAnimEvent {
  id: string;
  giftId: string;
  giftName: string;
  giftIcon: string;
  tier: GiftTier;
  quantity: number;
  totalCoins: number;
  senderId?: string;
  senderName: string;
  senderAvatar?: string;
  senderLevel: number;
  senderVip: number;
  recipientId?: string;
  recipientName: string;
  recipientAvatar?: string;
  creatorDiamonds: number;
  sourcePoint?: { x: number; y: number };
  targetPoint?: { x: number; y: number };
}

export interface EntranceEvent {
  id: string;
  userName: string;
  userAvatar?: string;
  role?: string;
  equippedFrame?: string;
  vipLevel: number;
  userLevel: number;
  enterEffectId: string;
}

export interface RoomGamesState {
  quiz: {
    active: boolean;
    question: {
      id: string;
      question: string;
      options: string[];
      answerIndex: number;
    } | null;
    answeredCount: number;
    scores: Record<string, number>;
  };
  ttt: {
    active: boolean;
    board: (string | null)[];
    playerX: { id: string; name: string } | null;
    playerO: { id: string; name: string } | null;
    turn: 'X' | 'O';
    winner: string | null;
  };
  word: {
    active: boolean;
    emojis?: string;
    hint?: string;
    length?: number;
    winnerName?: string | null;
    revealedWord?: string | null;
  };
  party?: {
    teamPk: {
      active: boolean;
      title: string;
      endsAt: number;
      redScore: number;
      blueScore: number;
    };
    vote: {
      active: boolean;
      question: string;
      options: string[];
      counts: number[];
    };
    lastLuckyNumber: { userName: string; number: number } | null;
    lastSuperWinner: { winnerName: string } | null;
  };
}

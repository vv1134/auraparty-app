export interface UserProfile {
  id: string;
  uid: string;
  role: 'user' | 'admin' | 'super_admin';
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
  countryCode: string;
  gender: string;
  age: number;
  bio: string;
  coinBalance: number;
  diamondBalance: number;
  gemBalance: number;
  charmScore: number;
  vipLevel: number;
  userLevel: number;
  xp: number;
  kycStatus: 'unverified' | 'pending' | 'verified';
  kycUpiId: string;
  inviteCode: string;
  checkinStreak: number;
  lastCheckinDate: string;
  followCount?: number;
  fansCount?: number;
}

export interface RoomRow {
  id: string;
  room_code: string;
  title: string;
  host_id: string;
  host_name: string;
  host_avatar: string;
  host_vip: number;
  theme_id: string;
  announcement: string;
  member_count: number;
  heat_score: number;
  is_featured: number;
}

export interface SeatMember {
  seat_number: number;
  user_id: string | null;
  name?: string;
  uid?: string;
  avatar_url?: string;
  vip_level?: number;
  charm_in_room: number;
  is_muted: number;
}

export interface RoomMessage {
  id: string;
  user_id: string;
  sender_name: string;
  sender_avatar?: string;
  sender_vip?: number;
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

export interface GiftItem {
  id: string;
  name: string;
  icon: string;
  coinCost: number;
  category: string;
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
}

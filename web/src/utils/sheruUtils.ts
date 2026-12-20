export const SHERU_UIDS = new Set(['58731334']);

export interface VideoEntranceSpec {
  effectId: string;
  title: string;
  badgeLabel: string;
  videoUrl: string;
  posterUrl: string;
  durationMs: number;
  accentColor: string;
  objectPosition?: string;
}

export const VIDEO_ENTRANCE_SPECS: Record<string, VideoEntranceSpec> = {
  enter_sheru_bhai: {
    effectId: 'enter_sheru_bhai',
    title: 'Sheru Bhai Dialogue Entry',
    badgeLabel: '🦁 Sheru Bhai Entered',
    videoUrl: '/assets/media/sheru_entrance.mp4',
    posterUrl: '/assets/art/ghop_card_front.jpg',
    durationMs: 16000,
    accentColor: '#fde047',
    objectPosition: 'center center',
  },
  pventry_modi: {
    effectId: 'pventry_modi',
    title: 'Modi Ji • Lavde Na Bhojyam',
    badgeLabel: '🏛️ Premium Entry • Modi Ji',
    videoUrl: '/assets/media/pventry_modi.mp4',
    posterUrl: '/assets/media/pventry_modi.jpg',
    durationMs: 12500,
    accentColor: '#f59e0b',
    objectPosition: 'center 22%',
  },
  pventry_gandhi: {
    effectId: 'pventry_gandhi',
    title: 'Gandhi Ji • Jis Raah Pe Tum',
    badgeLabel: '🕊️ Premium Entry • Gandhi Ji',
    videoUrl: '/assets/media/pventry_gandhi.mp4',
    posterUrl: '/assets/media/pventry_gandhi.jpg',
    durationMs: 12500,
    accentColor: '#10b981',
    objectPosition: 'center 18%',
  },
  pventry_jack: {
    effectId: 'pventry_jack',
    title: 'JACK • Duniya Ka Papa 🔥',
    badgeLabel: '⚡ Premium Entry • Duniya Ka Papa',
    videoUrl: '/assets/media/pventry_jack.mp4',
    posterUrl: '/assets/media/pventry_jack.jpg',
    durationMs: 26800,
    accentColor: '#a855f7',
    objectPosition: 'center center',
  },
};

export function hasGopGopCard(user?: {
  hasGopGopCard?: boolean;
  uid?: string | null;
  customUid?: string | null;
  custom_uid?: string | null;
} | null): boolean {
  if (!user) return false;
  if (user.hasGopGopCard) return true;
  const uid = String(user.uid || '').trim().toLowerCase();
  const customUid = String(user.customUid ?? user.custom_uid ?? '').trim().toLowerCase();
  return (
    SHERU_UIDS.has(uid) ||
    SHERU_UIDS.has(customUid) ||
    uid === 'sheru' ||
    customUid === 'sheru'
  );
}

export function isVideoEntranceEffect(effectId?: string | null): boolean {
  const id = String(effectId || '').trim();
  return Boolean(id && VIDEO_ENTRANCE_SPECS[id]);
}

export function resolveVideoEntrance(effectId?: string | null): VideoEntranceSpec {
  const id = String(effectId || '').trim();
  return VIDEO_ENTRANCE_SPECS[id] || VIDEO_ENTRANCE_SPECS.enter_sheru_bhai;
}

export function isSheruIdentity(info: {
  name?: string | null;
  uid?: string | number | null;
  customUid?: string | number | null;
  userUid?: string | number | null;
}): boolean {
  for (const candidate of [info.uid, info.customUid, info.userUid]) {
    const val = String(candidate ?? '').trim().toLowerCase();
    if (val && (SHERU_UIDS.has(val) || val === 'sheru')) return true;
  }
  const nm = String(info.name || '').trim().toLowerCase();
  return /\bsheru\b/i.test(nm) || nm.includes('sheru');
}

export function resolveVideoEntranceForUser(info: {
  enterEffectId?: string | null;
  equippedEnterEffect?: string | null;
  name?: string | null;
  uid?: string | number | null;
  customUid?: string | number | null;
  userUid?: string | number | null;
}): string {
  const explicit = String(info.enterEffectId || info.equippedEnterEffect || '').trim();
  if (explicit.startsWith('pventry_') && VIDEO_ENTRANCE_SPECS[explicit]) {
    return explicit;
  }
  if (explicit === 'enter_sheru_bhai' || isSheruIdentity(info)) {
    return 'enter_sheru_bhai';
  }
  return '';
}

export function formatMillionCoins(coins: number): string {
  if (coins >= 1000000 && coins % 1000000 === 0) {
    return `${coins / 1000000}M`;
  }
  return coins.toLocaleString();
}

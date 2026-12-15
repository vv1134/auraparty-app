export interface AnimatedStickerSpec {
  id: string;
  label: string;
  emoji: string;
  category: 'Mood' | 'Party' | 'Desi';
  ring: string;
  url: string;
}

const RAW_STICKERS: Array<Omit<AnimatedStickerSpec, 'url'>> = [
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

export const ANIMATED_STICKERS: AnimatedStickerSpec[] = RAW_STICKERS.map((s) => ({
  ...s,
  url: `/assets/stickers_anim/${s.id}.webp`,
}));

export const LEGACY_REACTION_TO_STICKER: Record<string, string> = {
  fire: 'stk_fire',
  heart: 'stk_love',
  laugh: 'stk_laugh',
  clap: 'stk_clap',
  crown: 'stk_crown',
  music: 'stk_dholak',
  kiss: 'stk_kiss',
  party: 'stk_lucky',
  shock: 'stk_cry',
  sunglasses: 'stk_money',
};

export function resolveStickerSpec(rawId?: string): AnimatedStickerSpec | undefined {
  if (!rawId) return undefined;
  const mapped = LEGACY_REACTION_TO_STICKER[rawId] || rawId;
  return ANIMATED_STICKERS.find((s) => s.id === mapped);
}

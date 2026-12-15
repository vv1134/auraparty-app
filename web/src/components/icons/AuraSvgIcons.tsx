import React from 'react';

export type AuraIconName =
  | 'coin'
  | 'diamond'
  | 'gem'
  | 'crown'
  | 'gift'
  | 'lucky_bag'
  | 'rocket'
  | 'party'
  | 'discover'
  | 'message'
  | 'profile'
  | 'store'
  | 'love_store'
  | 'backpack'
  | 'vip'
  | 'noble'
  | 'level'
  | 'agency'
  | 'relationship'
  | 'gamepad'
  | 'ludo_dice'
  | 'bell'
  | 'trophy'
  | 'lion'
  | 'tiger'
  | 'swords'
  | 'cat'
  | 'chicken'
  | 'tomato'
  | 'meat'
  | 'pepper'
  | 'fish'
  | 'carrot'
  | 'shrimp'
  | 'corn'
  | 'salad'
  | 'pizza'
  | 'bolt'
  | 'trident'
  | 'amphora'
  | 'ring'
  | 'seven'
  | 'cherry'
  | 'shark'
  | 'sportscar'
  | 'palace'
  | 'fun_coin'
  | 'wallet'
  | 'mic'
  | 'badge_shield'
  | 'camera'
  | 'cover_gallery'
  | 'settings'
  | 'edit'
  | 'copy'
  | 'sparkles'
  | 'cinema'
  | 'lock'
  | 'megaphone'
  | 'heart'
  | 'center_orb'
  | 'reel'
  | 'tasks'
  | 'post'
  | 'gift_heart'
  | 'gift_clap'
  | 'gift_rose'
  | 'gift_tulip'
  | 'gift_hibiscus'
  | 'gift_sunflower'
  | 'gift_bouquet'
  | 'gift_butterfly'
  | 'gift_teddy'
  | 'gift_dove'
  | 'gift_candy'
  | 'gift_lollipop'
  | 'gift_tea'
  | 'gift_donut'
  | 'gift_cupcake'
  | 'gift_icecream'
  | 'gift_cake'
  | 'gift_feast'
  | 'gift_mic'
  | 'gift_headphones'
  | 'gift_guitar'
  | 'gift_drum'
  | 'gift_disco'
  | 'gift_confetti'
  | 'gift_balloon'
  | 'gift_fireworks'
  | 'gift_sparkler'
  | 'gift_lantern'
  | 'gift_diya'
  | 'gift_crescent'
  | 'gift_peacock'
  | 'gift_medal'
  | 'gift_perfume'
  | 'gift_watch'
  | 'gift_bag'
  | 'gift_necklace'
  | 'gift_villa'
  | 'gift_castle'
  | 'gift_bike'
  | 'gift_suv'
  | 'gift_yacht'
  | 'gift_cruiser'
  | 'gift_chopper'
  | 'gift_jet'
  | 'gift_kiss'
  | 'gift_lucky_clover'
  | 'gift_magic_wand'
  | 'gift_ferris_wheel';

interface AuraIconProps {
  name: AuraIconName | string;
  size?: number;
  className?: string;
}

const GEMINI_UI_PNG_MAP: Record<string, string> = {
  coin: '/assets/ui/icon_real_coin.png',
  fun_coin: '/assets/ui/icon_fun_coin.png',
  diamond: '/assets/ui/icon_diamond.png',
  wallet: '/assets/ui/icon_wallet.png',
  store: '/assets/ui/icon_store.png',
  mic: '/assets/ui/icon_host_mic.png',
  agency: '/assets/ui/icon_agency_briefcase.png',
  vip: '/assets/ui/icon_gem_badge.png',
  noble: '/assets/ui/icon_medallion_vip.png',
  crown: '/assets/ui/icon_medallion_vip.png',
  badge_shield: '/assets/ui/icon_gem_badge.png',
  gamepad: '/assets/ui/icon_gamepad.png',
  ludo_dice: '/assets/ui/icon_ludo_dice.png',
  palace: '/assets/ui/icon_family_palace.png',
  backpack: '/assets/ui/icon_backpack.png',
  lion: '/assets/ui/icon_lion_crest.png',
  tiger: '/assets/ui/icon_tiger_crest.png',
  tasks: '/assets/ui/icon_tasks_checklist.png',
  post: '/assets/ui/icon_post_pen.png',
  reel: '/assets/ui/icon_video_reel.png',
  center_orb: '/assets/ui/nav_center_orb.png',
  camera: '/assets/ui/icon_camera.png',
  cover_gallery: '/assets/ui/icon_cover_gallery.png',
  settings: '/assets/ui/icon_settings.png',
  edit: '/assets/ui/icon_edit_pen.png',
  copy: '/assets/ui/icon_copy.png',
  sparkles: '/assets/ui/icon_sparkles_aura.png',
  level: '/assets/ui/icon_level_star.png',
  relationship: '/assets/ui/icon_heart_vip.png',
  heart: '/assets/ui/icon_heart_vip.png',
  love_store: '/assets/ui/icon_heart_vip.png',
  rocket: '/assets/ui/icon_rocket.png',
  lucky_bag: '/assets/ui/icon_lucky_bag.png',
  cinema: '/assets/ui/icon_cinema_tv.png',
  trophy: '/assets/ui/icon_trophy_rank.png',
  lock: '/assets/ui/icon_lock.png',
  megaphone: '/assets/ui/icon_megaphone.png',
  bell: '/assets/ui/icon_bell_notify.png',
  gift: '/assets/ui/icon_gift_box.png',
  party: '/assets/ui/nav_party.png',
  discover: '/assets/ui/nav_discover.png',
  message: '/assets/ui/nav_message.png',
  profile: '/assets/ui/nav_profile.png',
};

export function AuraIcon({ name, size = 24, className }: AuraIconProps) {
  const s = size;
  const uid = name.replace(/[^a-z0-9]/gi, '');
  const pngSrc = GEMINI_UI_PNG_MAP[name];
  if (pngSrc) {
    return (
      <img
        src={pngSrc}
        alt=""
        className={className}
        style={{
          width: s,
          height: s,
          objectFit: 'contain',
          display: 'inline-block',
          verticalAlign: 'middle',
          flexShrink: 0,
          filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.45))',
        }}
      />
    );
  }

  const svg = (children: React.ReactNode) => (
    <svg
      width={s}
      height={s}
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={`gGold_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff7cc" />
          <stop offset="45%" stopColor="#f5c242" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id={`gEm_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6ee7b7" />
          <stop offset="50%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#065f46" />
        </linearGradient>
        <linearGradient id={`gCyan_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#bae6fd" />
          <stop offset="50%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0369a1" />
        </linearGradient>
        <linearGradient id={`gRuby_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fca5a5" />
          <stop offset="50%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </linearGradient>
        <linearGradient id={`gPurp_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e9d5ff" />
          <stop offset="50%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#581c87" />
        </linearGradient>
        <linearGradient id={`gRose_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fbcfe8" />
          <stop offset="50%" stopColor="#ec4899" />
          <stop offset="100%" stopColor="#831843" />
        </linearGradient>
      </defs>
      {children}
    </svg>
  );

  switch (name) {
    case 'coin':
      return svg(
        <>
          <circle cx="24" cy="24" r="20" fill={`url(#gGold_${uid})`} stroke="#fef08a" strokeWidth="2" />
          <circle cx="24" cy="24" r="14" fill="none" stroke="#92400e" strokeWidth="1.8" strokeDasharray="3 2" />
          <path d="M18 17L24 24L30 17M18 31L24 24L30 31" stroke="#78350f" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );

    case 'diamond':
      return svg(
        <>
          <polygon points="14,10 34,10 43,20 24,41 5,20" fill={`url(#gCyan_${uid})`} stroke="#e0f2fe" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="14,10 34,10 28,20 20,20" fill="#e0f2fe" opacity="0.6" />
          <polygon points="20,20 28,20 24,41" fill="#0284c7" opacity="0.55" />
          <line x1="5" y1="20" x2="43" y2="20" stroke="#bae6fd" strokeWidth="1.5" />
        </>
      );

    case 'gem':
      return svg(
        <>
          <polygon points="24,5 40,16 34,40 14,40 8,16" fill={`url(#gPurp_${uid})`} stroke="#f3e8ff" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="24,11 33,18 29,34 19,34 15,18" fill="#c084fc" opacity="0.55" />
        </>
      );

    case 'crown':
      return svg(
        <>
          <path d="M7 34L5 15L15 23L24 10L33 23L43 15L41 34H7Z" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="2" strokeLinejoin="round" />
          <rect x="8" y="34" width="32" height="5" rx="2.5" fill="#d97706" stroke="#fef08a" strokeWidth="1.5" />
          <circle cx="24" cy="9" r="3" fill="#fef08a" />
          <circle cx="24" cy="27" r="3" fill="#10b981" stroke="#fff" strokeWidth="1" />
        </>
      );

    case 'gift':
      return svg(
        <>
          <rect x="8" y="20" width="32" height="22" rx="4" fill={`url(#gRuby_${uid})`} stroke="#fde047" strokeWidth="2" />
          <rect x="6" y="14" width="36" height="8" rx="3" fill="#dc2626" stroke="#fde047" strokeWidth="2" />
          <rect x="21" y="14" width="6" height="28" fill={`url(#gGold_${uid})`} />
          <path d="M24 14C19 7 12 9 14 14H24ZM24 14C29 7 36 9 34 14H24Z" fill="#fde047" />
        </>
      );

    case 'lucky_bag':
      return svg(
        <>
          <rect x="10" y="9" width="28" height="32" rx="6" fill={`url(#gRuby_${uid})`} stroke="#fde047" strokeWidth="2.2" />
          <path d="M10 18Q24 25 38 18" stroke="#fde047" strokeWidth="2.5" fill="none" />
          <circle cx="24" cy="23" r="6.5" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="1.5" />
          <text x="24" y="26.5" textAnchor="middle" fontSize="9" fontWeight="900" fill="#78350f">₹</text>
        </>
      );

    case 'rocket':
      return svg(
        <>
          <path d="M24 5C31 12 34 22 33 32H15C14 22 17 12 24 5Z" fill={`url(#gCyan_${uid})`} stroke="#e0f2fe" strokeWidth="2" />
          <circle cx="24" cy="20" r="4.5" fill="#fde047" stroke="#0369a1" strokeWidth="1.5" />
          <path d="M15 26L8 34L15 33Z" fill="#ef4444" />
          <path d="M33 26L40 34L33 33Z" fill="#ef4444" />
          <path d="M19 32L24 44L29 32Z" fill="#f97316" />
        </>
      );

    case 'party':
      return svg(
        <>
          <path d="M8 38V23C8 14 24 7 24 7C24 7 40 14 40 23V38H8Z" fill={`url(#gEm_${uid})`} stroke="#fde047" strokeWidth="2" />
          <path d="M18 38V27C18 23 24 20 24 20C24 20 30 23 30 27V38" fill="#041b14" stroke="#fde047" strokeWidth="1.8" />
          <circle cx="24" cy="7" r="3" fill="#fde047" />
        </>
      );

    case 'discover':
      return svg(
        <>
          <circle cx="24" cy="24" r="18" fill={`url(#gPurp_${uid})`} stroke="#fde047" strokeWidth="2" />
          <polygon points="29,15 26,26 17,31 20,20" fill="#fde047" stroke="#fff" strokeWidth="1.2" />
          <circle cx="24" cy="24" r="2.5" fill="#ef4444" />
        </>
      );

    case 'message':
      return svg(
        <>
          <rect x="6" y="12" width="36" height="24" rx="5" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="2" />
          <path d="M7 14L24 27L41 14" stroke="#78350f" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );

    case 'profile':
      return svg(
        <>
          <circle cx="24" cy="17" r="8" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="1.8" />
          <path d="M10 40C10 31 16 27 24 27C32 27 38 31 38 40" fill={`url(#gEm_${uid})`} stroke="#fde047" strokeWidth="2" strokeLinecap="round" />
        </>
      );

    case 'store':
      return svg(
        <>
          <path d="M8 18L11 9H37L40 18H8Z" fill="#ef4444" stroke="#fde047" strokeWidth="1.8" />
          <rect x="10" y="18" width="28" height="21" rx="3" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="1.8" />
          <rect x="19" y="25" width="10" height="14" rx="2" fill="#0f172a" />
        </>
      );

    case 'love_store':
      return svg(
        <>
          <path d="M24 40C24 40 7 29 7 17C7 11 12 7 17 7C21 7 24 10 24 12C24 10 27 7 31 7C36 7 41 11 41 17C41 29 24 40 24 40Z" fill="#ec4899" stroke="#fbcfe8" strokeWidth="2" />
        </>
      );

    case 'backpack':
      return svg(
        <>
          <path d="M18 12V8H30V12" stroke="#fde047" strokeWidth="3" strokeLinecap="round" />
          <rect x="10" y="12" width="28" height="28" rx="8" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="2" />
          <rect x="14" y="23" width="20" height="12" rx="4" fill="#92400e" />
          <circle cx="24" cy="23" r="2.5" fill="#fef08a" />
        </>
      );

    case 'vip':
      return svg(
        <>
          <polygon points="24,4 42,14 38,34 24,44 10,34 6,14" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="2" />
          <text x="24" y="29" textAnchor="middle" fontSize="13" fontWeight="900" fill="#451a03">VIP</text>
        </>
      );

    case 'noble':
      return svg(
        <>
          <circle cx="24" cy="24" r="18" fill={`url(#gPurp_${uid})`} stroke="#fde047" strokeWidth="2.2" />
          <path d="M15 28L19 16L24 22L29 16L33 28H15Z" fill="#fde047" />
        </>
      );

    case 'level':
      return svg(
        <>
          <path d="M24 5L40 12V24C40 34 32 41 24 44C16 41 8 34 8 24V12L24 5Z" fill={`url(#gEm_${uid})`} stroke="#fde047" strokeWidth="2" />
          <path d="M24 14L27 21L35 22L29 27L31 35L24 31L17 35L19 27L13 22L21 21Z" fill="#fde047" />
        </>
      );

    case 'agency':
      return svg(
        <>
          <circle cx="17" cy="18" r="6" fill={`url(#gCyan_${uid})`} />
          <circle cx="31" cy="18" r="6" fill={`url(#gGold_${uid})`} />
          <path d="M7 36C7 29 12 26 17 26C22 26 26 29 26 36" fill={`url(#gCyan_${uid})`} />
          <path d="M22 36C22 29 26 26 31 26C36 26 41 29 41 36" fill={`url(#gGold_${uid})`} />
        </>
      );

    case 'relationship':
      return svg(
        <>
          <circle cx="18" cy="24" r="10" fill="none" stroke="#f472b6" strokeWidth="3.5" />
          <circle cx="30" cy="24" r="10" fill="none" stroke="#fde047" strokeWidth="3.5" />
          <circle cx="24" cy="14" r="3" fill="#fff" />
        </>
      );

    case 'gamepad':
      return svg(
        <>
          <rect x="6" y="14" width="36" height="20" rx="10" fill={`url(#gCyan_${uid})`} stroke="#e0f2fe" strokeWidth="2" />
          <path d="M15 20V28M11 24H19" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
          <circle cx="32" cy="21" r="2.3" fill="#fde047" />
          <circle cx="36" cy="25" r="2.3" fill="#ef4444" />
        </>
      );

    case 'ludo_dice':
      return svg(
        <>
          <rect x="8" y="8" width="32" height="32" rx="7" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="2" />
          <circle cx="16" cy="16" r="2.8" fill="#78350f" />
          <circle cx="32" cy="16" r="2.8" fill="#78350f" />
          <circle cx="24" cy="24" r="2.8" fill="#ef4444" />
          <circle cx="16" cy="32" r="2.8" fill="#78350f" />
          <circle cx="32" cy="32" r="2.8" fill="#78350f" />
        </>
      );

    case 'bell':
      return svg(
        <>
          <path d="M24 7C17 7 13 13 13 21V29L9 34H39L35 29V21C35 13 31 7 24 7Z" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="24" cy="38" r="3.5" fill="#fde047" />
        </>
      );

    case 'trophy':
      return svg(
        <>
          <path d="M13 10H35V20C35 27 30 32 24 32C18 32 13 27 13 20V10Z" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="2" />
          <path d="M13 13H7C7 20 10 23 13 23M35 13H41C41 20 38 23 35 23" stroke="#fde047" strokeWidth="2.5" />
          <rect x="21" y="32" width="6" height="6" fill="#d97706" />
          <rect x="15" y="38" width="18" height="4" rx="2" fill="#fde047" />
        </>
      );

    case 'lion':
      return svg(
        <>
          <circle cx="24" cy="24" r="19" fill="#92400e" stroke="#fde047" strokeWidth="2.5" />
          <circle cx="24" cy="25" r="13" fill={`url(#gGold_${uid})`} />
          <path d="M16 14L20 9L24 13L28 9L32 14Z" fill="#fde047" />
          <circle cx="19" cy="23" r="2" fill="#1e293b" />
          <circle cx="29" cy="23" r="2" fill="#1e293b" />
          <polygon points="21,28 27,28 24,32" fill="#78350f" />
        </>
      );

    case 'tiger':
      return svg(
        <>
          <circle cx="24" cy="25" r="17" fill="#ea580c" stroke="#fde047" strokeWidth="2.5" />
          <polygon points="10,16 14,7 19,13" fill="#c2410c" stroke="#fde047" strokeWidth="1.5" />
          <polygon points="38,16 34,7 29,13" fill="#c2410c" stroke="#fde047" strokeWidth="1.5" />
          <path d="M14 19L19 21M34 19L29 21M24 12V18" stroke="#1c1917" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="18" cy="24" r="2.2" fill="#fef08a" />
          <circle cx="30" cy="24" r="2.2" fill="#fef08a" />
          <ellipse cx="24" cy="31" rx="5" ry="4" fill="#fff7ed" />
          <polygon points="21,29 27,29 24,32" fill="#dc2626" />
        </>
      );

    case 'swords':
      return svg(
        <>
          <path d="M10 38L36 12M31 11L37 17M12 30L18 36" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M38 38L12 12M17 11L11 17M36 30L30 36" stroke={`url(#gGold_${uid})`} strokeWidth="3.5" strokeLinecap="round" />
        </>
      );

    case 'cat':
      return svg(
        <>
          <circle cx="24" cy="26" r="15" fill="#fffbeb" stroke="#f59e0b" strokeWidth="2" />
          <polygon points="11,19 12,8 20,14" fill="#fffbeb" stroke="#f59e0b" strokeWidth="2" />
          <polygon points="37,19 36,8 28,14" fill="#fffbeb" stroke="#f59e0b" strokeWidth="2" />
          <rect x="13" y="19" width="9" height="6" rx="2" fill="#4c1d95" />
          <rect x="26" y="19" width="9" height="6" rx="2" fill="#4c1d95" />
          <line x1="22" y1="22" x2="26" y2="22" stroke="#4c1d95" strokeWidth="2" />
          <circle cx="24" cy="28" r="2" fill="#ec4899" />
          <path d="M20 32Q24 35 28 32" stroke="#78350f" strokeWidth="2" fill="none" strokeLinecap="round" />
        </>
      );

    case 'chicken':
      return svg(
        <>
          <path d="M20 12C20 8 24 6 26 9C28 6 32 8 31 12" fill="#ef4444" />
          <circle cx="24" cy="25" r="14" fill="#fff7ed" stroke="#f59e0b" strokeWidth="2" />
          <circle cx="19" cy="23" r="2.2" fill="#1e293b" />
          <circle cx="29" cy="23" r="2.2" fill="#1e293b" />
          <polygon points="21,26 27,26 24,31" fill="#f97316" />
        </>
      );

    case 'tomato':
      return svg(
        <>
          <circle cx="24" cy="26" r="15" fill={`url(#gRuby_${uid})`} stroke="#fca5a5" strokeWidth="1.5" />
          <path d="M18 13Q24 8 30 13L24 16Z" fill="#22c55e" />
        </>
      );

    case 'meat':
      return svg(
        <>
          <ellipse cx="22" cy="25" rx="14" ry="11" fill="#b91c1c" stroke="#fca5a5" strokeWidth="2" />
          <circle cx="19" cy="25" r="4" fill="#fffbeb" />
          <rect x="33" y="22" width="9" height="6" rx="3" fill="#fffbeb" />
        </>
      );

    case 'pepper':
      return svg(
        <>
          <path d="M14 18C14 14 34 14 34 18C36 28 32 39 24 39C16 39 12 28 14 18Z" fill="#22c55e" stroke="#86efac" strokeWidth="1.8" />
          <path d="M24 9V15" stroke="#15803d" strokeWidth="3" strokeLinecap="round" />
        </>
      );

    case 'fish':
      return svg(
        <>
          <ellipse cx="22" cy="24" rx="14" ry="9" fill={`url(#gCyan_${uid})`} stroke="#e0f2fe" strokeWidth="1.8" />
          <polygon points="34,24 43,16 43,32" fill="#0284c7" stroke="#bae6fd" strokeWidth="1.5" />
          <circle cx="15" cy="22" r="2" fill="#0f172a" />
        </>
      );

    case 'carrot':
      return svg(
        <>
          <polygon points="15,15 33,15 24,41" fill="#f97316" stroke="#fed7aa" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M20 14L17 7M24 14V6M28 14L31 7" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" />
        </>
      );

    case 'shrimp':
      return svg(
        <>
          <path d="M32 14C22 10 13 17 15 27C16 33 23 36 29 33" stroke="#fb923c" strokeWidth="8" strokeLinecap="round" fill="none" />
          <circle cx="31" cy="14" r="3" fill="#fff7ed" />
        </>
      );

    case 'corn':
      return svg(
        <>
          <ellipse cx="24" cy="23" rx="8" ry="15" fill={`url(#gGold_${uid})`} stroke="#fef08a" strokeWidth="1.8" />
          <path d="M14 26Q20 39 24 40Q28 39 34 26" fill="#22c55e" />
        </>
      );

    case 'salad':
      return svg(
        <>
          <path d="M8 24H40C38 35 32 40 24 40C16 40 10 35 8 24Z" fill="#16a34a" stroke="#bbf7d0" strokeWidth="2" />
          <circle cx="17" cy="20" r="6" fill="#22c55e" />
          <circle cx="30" cy="20" r="6" fill="#ef4444" />
          <circle cx="24" cy="17" r="6" fill="#fde047" />
        </>
      );

    case 'pizza':
      return svg(
        <>
          <polygon points="24,8 40,38 8,38" fill="#fbbf24" stroke="#92400e" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="24" cy="24" r="3.2" fill="#dc2626" />
          <circle cx="19" cy="32" r="3.2" fill="#dc2626" />
          <circle cx="29" cy="32" r="3" fill="#22c55e" />
        </>
      );

    case 'bolt':
      return svg(
        <polygon points="27,5 12,26 23,26 20,43 36,20 25,20" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="2" strokeLinejoin="round" />
      );

    case 'trident':
      return svg(
        <path d="M24 6V42M14 10V22Q24 28 34 22V10" stroke={`url(#gGold_${uid})`} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      );

    case 'amphora':
      return svg(
        <>
          <ellipse cx="24" cy="29" rx="10" ry="12" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="1.8" />
          <rect x="19" y="10" width="10" height="8" rx="2" fill="#d97706" />
        </>
      );

    case 'ring':
      return svg(
        <>
          <circle cx="24" cy="28" r="12" fill="none" stroke={`url(#gGold_${uid})`} strokeWidth="4" />
          <polygon points="18,12 30,12 24,20" fill={`url(#gCyan_${uid})`} stroke="#fff" strokeWidth="1.5" />
        </>
      );

    case 'seven':
      return svg(
        <>
          <rect x="6" y="8" width="36" height="32" rx="8" fill="#7f1d1d" stroke="#fde047" strokeWidth="2" />
          <text x="24" y="32" textAnchor="middle" fontSize="22" fontWeight="900" fill="#fde047">777</text>
        </>
      );

    case 'cherry':
      return svg(
        <>
          <path d="M18 30C18 20 24 12 28 10M30 30C30 20 26 12 28 10" stroke="#22c55e" strokeWidth="2.5" />
          <circle cx="17" cy="33" r="6.5" fill={`url(#gRuby_${uid})`} />
          <circle cx="31" cy="33" r="6.5" fill={`url(#gRuby_${uid})`} />
        </>
      );

    case 'shark':
      return svg(
        <>
          <path d="M6 26C14 16 28 16 40 24L35 28C25 32 14 31 6 26Z" fill={`url(#gGold_${uid})`} stroke="#fef08a" strokeWidth="2" />
          <polygon points="20,18 25,8 29,18" fill="#f59e0b" />
          <circle cx="33" cy="23" r="1.8" fill="#111" />
        </>
      );

    case 'sportscar':
      return svg(
        <>
          <path d="M7 29L13 20H30L41 27V33H7Z" fill={`url(#gRuby_${uid})`} stroke="#fde047" strokeWidth="2" />
          <circle cx="15" cy="33" r="4.5" fill="#1e293b" stroke="#fff" strokeWidth="1.5" />
          <circle cx="33" cy="33" r="4.5" fill="#1e293b" stroke="#fff" strokeWidth="1.5" />
        </>
      );

    case 'palace':
      return svg(
        <>
          <path d="M24 6C19 12 16 16 16 20H32C32 16 29 12 24 6Z" fill={`url(#gGold_${uid})`} />
          <rect x="10" y="20" width="28" height="20" rx="2" fill={`url(#gEm_${uid})`} stroke="#fde047" strokeWidth="2" />
          <rect x="20" y="28" width="8" height="12" rx="4" fill="#fde047" />
        </>
      );

    case 'fun_coin':
      return svg(
        <>
          <circle cx="24" cy="24" r="19" fill={`url(#gCyan_${uid})`} stroke="#e0f2fe" strokeWidth="2" />
          <circle cx="24" cy="24" r="14" fill="none" stroke="#fff" strokeWidth="1.5" strokeDasharray="3 2" />
          <text x="24" y="29" textAnchor="middle" fontSize="14" fontWeight="900" fill="#fff">FUN</text>
        </>
      );

    case 'badge_shield':
      return svg(
        <>
          <path d="M24 5L40 11V24C40 34 33 41 24 44C15 41 8 34 8 24V11L24 5Z" fill={`url(#gPurp_${uid})`} stroke="#fde047" strokeWidth="2" />
          <polygon points="24,14 27,20 33,21 28.5,25 29.8,31 24,28 18.2,31 19.5,25 15,21 21,20" fill={`url(#gGold_${uid})`} />
        </>
      );

    case 'gift_heart':
      return svg(
        <path d="M24 40C24 40 8 29 8 17C8 11.5 12.5 8 17.5 8C21 8 23.2 10 24 12C24.8 10 27 8 30.5 8C35.5 8 40 11.5 40 17C40 29 24 40 24 40Z" fill={`url(#gEm_${uid})`} stroke="#a7f3d0" strokeWidth="2" />
      );

    case 'gift_clap':
      return svg(
        <>
          <path d="M12 28L20 12L25 15L22 25L32 14L36 18L28 32C24 38 14 36 12 28Z" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="1.8" />
          <path d="M8 16L13 18M14 8L17 13M34 8L31 13" stroke="#fde047" strokeWidth="2.2" strokeLinecap="round" />
        </>
      );

    case 'gift_rose':
      return svg(
        <>
          <path d="M24 28V42M24 34C28 32 32 34 32 34" stroke="#22c55e" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M14 17C14 10 24 7 24 14C24 7 34 10 34 17C34 25 24 29 24 29C24 29 14 25 14 17Z" fill={`url(#gRuby_${uid})`} stroke="#fecdd3" strokeWidth="1.8" />
          <circle cx="24" cy="17" r="4.5" fill="#fb7185" />
        </>
      );

    case 'gift_tulip':
      return svg(
        <>
          <path d="M24 27V42" stroke="#22c55e" strokeWidth="3" strokeLinecap="round" />
          <path d="M15 10L20 15L24 9L28 15L33 10C35 20 31 28 24 28C17 28 13 20 15 10Z" fill={`url(#gRose_${uid})`} stroke="#fef08a" strokeWidth="1.6" />
        </>
      );

    case 'gift_hibiscus':
      return svg(
        <>
          <circle cx="24" cy="14" r="7" fill={`url(#gRuby_${uid})`} />
          <circle cx="33" cy="21" r="7" fill={`url(#gRose_${uid})`} />
          <circle cx="30" cy="31" r="7" fill={`url(#gRuby_${uid})`} />
          <circle cx="18" cy="31" r="7" fill={`url(#gRose_${uid})`} />
          <circle cx="15" cy="21" r="7" fill={`url(#gRuby_${uid})`} />
          <circle cx="24" cy="23" r="4.5" fill="#fde047" />
        </>
      );

    case 'gift_sunflower':
      return svg(
        <>
          <circle cx="24" cy="24" r="16" fill={`url(#gGold_${uid})`} stroke="#fef08a" strokeWidth="2.5" strokeDasharray="6 3" />
          <circle cx="24" cy="24" r="8" fill="#78350f" stroke="#fde047" strokeWidth="2" />
        </>
      );

    case 'gift_bouquet':
      return svg(
        <>
          <polygon points="15,24 33,24 24,42" fill={`url(#gPurp_${uid})`} stroke="#fde047" strokeWidth="1.8" />
          <circle cx="17" cy="17" r="6" fill={`url(#gRuby_${uid})`} stroke="#fff" strokeWidth="1.2" />
          <circle cx="24" cy="12" r="6.5" fill={`url(#gGold_${uid})`} stroke="#fff" strokeWidth="1.2" />
          <circle cx="31" cy="17" r="6" fill={`url(#gRose_${uid})`} stroke="#fff" strokeWidth="1.2" />
        </>
      );

    case 'gift_butterfly':
      return svg(
        <>
          <path d="M22 24C13 10 4 14 7 25C9 31 18 30 22 25Z" fill={`url(#gCyan_${uid})`} stroke="#e0f2fe" strokeWidth="1.5" />
          <path d="M26 24C35 10 44 14 41 25C39 31 30 30 26 25Z" fill={`url(#gPurp_${uid})`} stroke="#e9d5ff" strokeWidth="1.5" />
          <rect x="22.5" y="13" width="3" height="22" rx="1.5" fill="#fde047" />
        </>
      );

    case 'gift_teddy':
      return svg(
        <>
          <circle cx="15" cy="13" r="5" fill="#b45309" stroke="#fde68a" strokeWidth="1.5" />
          <circle cx="33" cy="13" r="5" fill="#b45309" stroke="#fde68a" strokeWidth="1.5" />
          <circle cx="24" cy="24" r="13" fill={`url(#gGold_${uid})`} stroke="#fef3c7" strokeWidth="2" />
          <circle cx="20" cy="21" r="1.8" fill="#111" />
          <circle cx="28" cy="21" r="1.8" fill="#111" />
          <ellipse cx="24" cy="27" rx="5" ry="4" fill="#fef3c7" />
        </>
      );

    case 'gift_dove':
      return svg(
        <>
          <path d="M8 28C16 14 28 12 40 16C34 22 30 27 24 32C18 35 11 33 8 28Z" fill="#f8fafc" stroke="#bae6fd" strokeWidth="2" />
          <path d="M24 20L16 8C24 10 30 14 31 19" fill="#e0f2fe" />
        </>
      );

    case 'gift_candy':
      return svg(
        <>
          <polygon points="6,19 14,24 6,29" fill={`url(#gRose_${uid})`} />
          <polygon points="42,19 34,24 42,29" fill={`url(#gRose_${uid})`} />
          <ellipse cx="24" cy="24" rx="11" ry="8" fill={`url(#gCyan_${uid})`} stroke="#fff" strokeWidth="2" />
          <path d="M19 17L29 31M25 16L33 27" stroke="#fde047" strokeWidth="2" />
        </>
      );

    case 'gift_lollipop':
      return svg(
        <>
          <line x1="24" y1="28" x2="24" y2="43" stroke="#e2e8f0" strokeWidth="3" strokeLinecap="round" />
          <circle cx="24" cy="18" r="11" fill={`url(#gRose_${uid})`} stroke="#fde047" strokeWidth="2" />
          <path d="M24 18A5 5 0 1 1 29 18A8 8 0 1 1 16 18" stroke="#fff" strokeWidth="2" />
        </>
      );

    case 'gift_tea':
      return svg(
        <>
          <path d="M12 20H32V30C32 36 27 39 22 39C17 39 12 36 12 30V20Z" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="2" />
          <path d="M32 22H36C39 22 39 30 35 30H32" stroke="#fde047" strokeWidth="2.4" />
          <path d="M18 14C16 10 20 8 18 5M25 14C23 10 27 8 25 5" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </>
      );

    case 'gift_donut':
      return svg(
        <>
          <circle cx="24" cy="24" r="15" fill={`url(#gRose_${uid})`} stroke="#fde68a" strokeWidth="3" />
          <circle cx="24" cy="24" r="5" fill="#0f172a" stroke="#fbcfe8" strokeWidth="2" />
        </>
      );

    case 'gift_cupcake':
      return svg(
        <>
          <polygon points="14,24 34,24 30,40 18,40" fill={`url(#gGold_${uid})`} stroke="#fff" strokeWidth="1.5" />
          <path d="M12 24C12 16 18 12 24 12C30 12 36 16 36 24Z" fill={`url(#gRose_${uid})`} />
          <circle cx="24" cy="10" r="3" fill="#ef4444" />
        </>
      );

    case 'gift_icecream':
      return svg(
        <>
          <polygon points="16,23 32,23 24,42" fill={`url(#gGold_${uid})`} stroke="#fef3c7" strokeWidth="1.6" />
          <circle cx="20" cy="18" r="6" fill={`url(#gRose_${uid})`} />
          <circle cx="28" cy="18" r="6" fill={`url(#gCyan_${uid})`} />
          <circle cx="24" cy="13" r="6" fill="#fef08a" />
        </>
      );

    case 'gift_cake':
      return svg(
        <>
          <rect x="9" y="24" width="30" height="15" rx="4" fill={`url(#gRose_${uid})`} stroke="#fde047" strokeWidth="2" />
          <rect x="14" y="16" width="20" height="8" rx="3" fill={`url(#gGold_${uid})`} />
          <rect x="23" y="9" width="2" height="7" fill="#fff" />
          <circle cx="24" cy="7" r="2.5" fill="#fde047" />
        </>
      );

    case 'gift_feast':
      return svg(
        <>
          <path d="M8 26H40C38 36 32 40 24 40C16 40 10 36 8 26Z" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="2" />
          <path d="M12 26C12 17 36 17 36 26Z" fill="#ea580c" stroke="#fde047" strokeWidth="1.5" />
          <circle cx="20" cy="21" r="2.2" fill="#22c55e" />
          <circle cx="28" cy="22" r="2.2" fill="#fde047" />
        </>
      );

    case 'gift_mic':
      return svg(
        <>
          <rect x="17" y="7" width="14" height="20" rx="7" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="2" />
          <path d="M12 22C12 29 17 33 24 33C31 33 36 29 36 22" stroke="#bae6fd" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="24" y1="33" x2="24" y2="41" stroke="#fde047" strokeWidth="3" />
          <line x1="17" y1="41" x2="31" y2="41" stroke="#fde047" strokeWidth="3" strokeLinecap="round" />
        </>
      );

    case 'gift_headphones':
      return svg(
        <>
          <path d="M10 27V23C10 15 16 9 24 9C32 9 38 15 38 23V27" stroke={`url(#gCyan_${uid})`} strokeWidth="4" strokeLinecap="round" />
          <rect x="7" y="24" width="7" height="13" rx="3.5" fill={`url(#gPurp_${uid})`} stroke="#fff" strokeWidth="1.5" />
          <rect x="34" y="24" width="7" height="13" rx="3.5" fill={`url(#gPurp_${uid})`} stroke="#fff" strokeWidth="1.5" />
        </>
      );

    case 'gift_guitar':
      return svg(
        <>
          <line x1="28" y1="20" x2="39" y2="9" stroke={`url(#gGold_${uid})`} strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="20" cy="28" r="10" fill={`url(#gRuby_${uid})`} stroke="#fde047" strokeWidth="2" />
          <circle cx="26" cy="22" r="6" fill={`url(#gRuby_${uid})`} />
          <circle cx="20" cy="28" r="3" fill="#111" stroke="#fde047" strokeWidth="1.2" />
        </>
      );

    case 'gift_drum':
      return svg(
        <>
          <ellipse cx="24" cy="24" rx="16" ry="11" fill={`url(#gRuby_${uid})`} stroke="#fde047" strokeWidth="2.2" />
          <line x1="11" y1="19" x2="17" y2="33" stroke="#fef08a" strokeWidth="2" />
          <line x1="21" y1="16" x2="27" y2="33" stroke="#fef08a" strokeWidth="2" />
          <line x1="31" y1="19" x2="37" y2="33" stroke="#fef08a" strokeWidth="2" />
        </>
      );

    case 'gift_disco':
      return svg(
        <>
          <line x1="24" y1="4" x2="24" y2="11" stroke="#cbd5e1" strokeWidth="2" />
          <circle cx="24" cy="26" r="14" fill={`url(#gCyan_${uid})`} stroke="#fff" strokeWidth="2" />
          <path d="M11 26H37M24 12V40M14 17H34M14 35H34" stroke="#e0f2fe" strokeWidth="1.3" opacity="0.8" />
        </>
      );

    case 'gift_confetti':
      return svg(
        <>
          <polygon points="8,38 18,16 32,30" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="1.8" />
          <circle cx="30" cy="12" r="3" fill="#ef4444" />
          <circle cx="38" cy="19" r="3" fill="#38bdf8" />
          <circle cx="22" cy="9" r="2.5" fill="#22c55e" />
        </>
      );

    case 'gift_balloon':
      return svg(
        <>
          <path d="M24 32C24 38 21 41 24 44" stroke="#e2e8f0" strokeWidth="1.8" />
          <ellipse cx="24" cy="19" rx="12" ry="14" fill={`url(#gRose_${uid})`} stroke="#fbcfe8" strokeWidth="2" />
          <circle cx="19" cy="14" r="3" fill="#fff" opacity="0.5" />
        </>
      );

    case 'gift_fireworks':
    case 'gift_sparkler':
      return svg(
        <>
          <circle cx="24" cy="22" r="14" fill="none" stroke="#fde047" strokeWidth="3" strokeDasharray="3 4" />
          <circle cx="24" cy="22" r="8" fill="none" stroke="#ec4899" strokeWidth="3" strokeDasharray="2 3" />
          <circle cx="24" cy="22" r="4" fill="#38bdf8" />
          <line x1="24" y1="22" x2="24" y2="42" stroke="#f59e0b" strokeWidth="2.5" />
        </>
      );

    case 'gift_lantern':
      return svg(
        <>
          <line x1="24" y1="5" x2="24" y2="10" stroke="#fde047" strokeWidth="2" />
          <ellipse cx="24" cy="23" rx="12" ry="13" fill={`url(#gRuby_${uid})`} stroke="#fde047" strokeWidth="2" />
          <rect x="18" y="9" width="12" height="4" rx="1.5" fill="#f59e0b" />
          <rect x="18" y="34" width="12" height="4" rx="1.5" fill="#f59e0b" />
        </>
      );

    case 'gift_diya':
      return svg(
        <>
          <path d="M24 8C20 14 19 19 24 22C29 19 28 14 24 8Z" fill={`url(#gGold_${uid})`} stroke="#fef08a" strokeWidth="1.5" />
          <path d="M9 26H39C37 35 31 39 24 39C17 39 11 35 9 26Z" fill={`url(#gRuby_${uid})`} stroke="#fde047" strokeWidth="2" />
        </>
      );

    case 'gift_crescent':
      return svg(
        <>
          <path d="M29 9C20 10 14 18 15 27C16 35 23 40 31 39C25 37 21 31 22 24C23 17 26 12 29 9Z" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="1.8" />
          <polygon points="34,15 36,19 40,20 37,23 38,27 34,25 30,27 31,23 28,20 32,19" fill="#fde047" />
        </>
      );

    case 'gift_peacock':
      return svg(
        <>
          <circle cx="24" cy="24" r="16" fill={`url(#gEm_${uid})`} stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="5 3" />
          <path d="M24 14C20 20 20 30 24 36C28 30 28 20 24 14Z" fill={`url(#gCyan_${uid})`} stroke="#fde047" strokeWidth="1.5" />
          <circle cx="24" cy="18" r="2.2" fill="#fde047" />
        </>
      );

    case 'gift_medal':
      return svg(
        <>
          <polygon points="15,6 22,6 24,18 18,18" fill={`url(#gRuby_${uid})`} />
          <polygon points="26,6 33,6 30,18 24,18" fill={`url(#gCyan_${uid})`} />
          <circle cx="24" cy="29" r="11" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="2" />
          <text x="24" y="34" textAnchor="middle" fontSize="13" fontWeight="900" fill="#78350f">1</text>
        </>
      );

    case 'gift_perfume':
      return svg(
        <>
          <rect x="20" y="9" width="8" height="6" rx="2" fill={`url(#gGold_${uid})`} />
          <rect x="13" y="16" width="22" height="23" rx="6" fill={`url(#gPurp_${uid})`} stroke="#fbcfe8" strokeWidth="2" />
          <circle cx="24" cy="28" r="4" fill="#fde047" opacity="0.8" />
        </>
      );

    case 'gift_watch':
      return svg(
        <>
          <rect x="19" y="5" width="10" height="38" rx="3" fill="#475569" stroke="#cbd5e1" strokeWidth="1.2" />
          <circle cx="24" cy="24" r="11" fill="#0f172a" stroke={`url(#gGold_${uid})`} strokeWidth="3" />
          <path d="M24 18V24L29 26" stroke="#fde047" strokeWidth="2" strokeLinecap="round" />
        </>
      );

    case 'gift_bag':
      return svg(
        <>
          <path d="M17 18V14C17 10 31 10 31 14V18" stroke={`url(#gGold_${uid})`} strokeWidth="2.8" />
          <rect x="10" y="18" width="28" height="21" rx="5" fill={`url(#gRuby_${uid})`} stroke="#fde047" strokeWidth="2" />
        </>
      );

    case 'gift_necklace':
      return svg(
        <>
          <circle cx="24" cy="22" r="13" fill="none" stroke="#fffbeb" strokeWidth="3.2" strokeDasharray="3 3" />
          <polygon points="24,33 29,39 24,44 19,39" fill={`url(#gCyan_${uid})`} stroke="#fff" strokeWidth="1.4" />
        </>
      );

    case 'gift_villa':
      return svg(
        <>
          <polygon points="8,24 24,10 40,24" fill={`url(#gRuby_${uid})`} stroke="#fde047" strokeWidth="1.8" />
          <rect x="12" y="24" width="24" height="15" rx="2" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="1.6" />
          <rect x="20" y="29" width="8" height="10" fill="#78350f" />
        </>
      );

    case 'gift_castle':
      return svg(
        <>
          <rect x="9" y="18" width="8" height="22" fill={`url(#gPurp_${uid})`} stroke="#fde047" strokeWidth="1.5" />
          <rect x="31" y="18" width="8" height="22" fill={`url(#gPurp_${uid})`} stroke="#fde047" strokeWidth="1.5" />
          <rect x="17" y="22" width="14" height="18" fill={`url(#gGold_${uid})`} />
          <polygon points="13,10 18,18 8,18" fill="#ec4899" />
          <polygon points="35,10 40,18 30,18" fill="#ec4899" />
          <polygon points="24,7 30,22 18,22" fill="#facc15" />
        </>
      );

    case 'gift_bike':
      return svg(
        <>
          <circle cx="13" cy="32" r="6" fill="#0f172a" stroke="#f97316" strokeWidth="2.5" />
          <circle cx="35" cy="32" r="6" fill="#0f172a" stroke="#f97316" strokeWidth="2.5" />
          <path d="M13 32L21 20H30L35 32M19 20L15 16" stroke={`url(#gGold_${uid})`} strokeWidth="3" strokeLinecap="round" />
        </>
      );

    case 'gift_suv':
      return svg(
        <>
          <path d="M6 27L12 17H33L42 25V33H6Z" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="2" />
          <rect x="14" y="19" width="15" height="6" rx="2" fill="#0f172a" />
          <circle cx="14" cy="33" r="4.5" fill="#1e293b" stroke="#fff" strokeWidth="1.5" />
          <circle cx="34" cy="33" r="4.5" fill="#1e293b" stroke="#fff" strokeWidth="1.5" />
        </>
      );

    case 'gift_yacht':
    case 'gift_cruiser':
      return svg(
        <>
          <polygon points="8,30 40,30 35,38 13,38" fill={`url(#gCyan_${uid})`} stroke="#fff" strokeWidth="1.8" />
          <polygon points="15,30 22,17 33,17 36,30" fill="#f8fafc" stroke="#38bdf8" strokeWidth="1.5" />
          <polygon points="23,9 29,9 30,17 22,17" fill={`url(#gGold_${uid})`} />
        </>
      );

    case 'gift_chopper':
      return svg(
        <>
          <line x1="10" y1="14" x2="38" y2="14" stroke="#fde047" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="26" cy="25" rx="11" ry="7" fill={`url(#gEm_${uid})`} stroke="#fff" strokeWidth="1.8" />
          <path d="M15 25H6L5 20" stroke="#fde047" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M19 34H33" stroke="#cbd5e1" strokeWidth="2.5" strokeLinecap="round" />
        </>
      );

    case 'gift_jet':
      return svg(
        <>
          <path d="M6 26L41 18L29 29L33 38L23 31L13 36L17 28Z" fill={`url(#gCyan_${uid})`} stroke="#fff" strokeWidth="1.8" />
          <path d="M22 14L27 22L19 23Z" fill={`url(#gGold_${uid})`} />
        </>
      );

    case 'gift_kiss':
      return svg(
        <>
          <path d="M8 24C14 15 20 18 24 20C28 18 34 15 40 24C34 26 29 25 24 25C19 25 14 26 8 24Z" fill="#f43f5e" stroke="#fecdd3" strokeWidth="1.8" />
          <path d="M9 26C15 35 33 35 39 26C33 27 28 28 24 28C20 28 15 27 9 26Z" fill="#be123c" stroke="#fda4af" strokeWidth="1.8" />
        </>
      );

    case 'gift_lucky_clover':
      return svg(
        <>
          <circle cx="19" cy="18" r="6" fill={`url(#gEm_${uid})`} />
          <circle cx="29" cy="18" r="6" fill={`url(#gEm_${uid})`} />
          <circle cx="19" cy="28" r="6" fill={`url(#gEm_${uid})`} />
          <circle cx="29" cy="28" r="6" fill={`url(#gEm_${uid})`} />
          <path d="M24 26V40" stroke="#fde047" strokeWidth="3" strokeLinecap="round" />
        </>
      );

    case 'gift_magic_wand':
      return svg(
        <>
          <line x1="11" y1="37" x2="29" y2="19" stroke={`url(#gGold_${uid})`} strokeWidth="4" strokeLinecap="round" />
          <circle cx="32" cy="16" r="7" fill={`url(#gCyan_${uid})`} stroke="#fde047" strokeWidth="2" />
        </>
      );

    case 'gift_ferris_wheel':
      return svg(
        <>
          <circle cx="24" cy="22" r="13" stroke={`url(#gGold_${uid})`} strokeWidth="3" />
          <circle cx="24" cy="22" r="3.5" fill="#fde047" />
          <path d="M16 39L24 24L32 39" stroke="#fde047" strokeWidth="2.8" strokeLinecap="round" />
        </>
      );

    default:
      return svg(
        <circle cx="24" cy="24" r="14" fill={`url(#gGold_${uid})`} stroke="#fffbeb" strokeWidth="2" />
      );
  }
}

export function mapGiftToIconName(giftId: string, _category?: string): AuraIconName {
  if (!giftId) return 'gift';
  if (giftId === 'gift_rocket') return 'rocket';
  if (giftId === 'gift_palace') return 'palace';
  if (giftId === 'gift_sportscar') return 'sportscar';
  if (giftId === 'gift_gem') return 'diamond';
  if (giftId === 'gift_ring') return 'ring';
  if (giftId === 'gift_crown') return 'crown';
  if (giftId === 'gift_trophy') return 'trophy';
  if (giftId === 'gift_lion') return 'lion';
  if (giftId === 'gift_tiger') return 'tiger';
  if (giftId === 'gift_pizza') return 'pizza';
  // Every remaining gift ID in GIFT_CATALOG maps 1:1 to its dedicated bespoke SVG artwork!
  return giftId as AuraIconName;
}

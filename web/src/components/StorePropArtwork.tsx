import { useState } from 'react';
import { StoreItem, UserProfile } from '../types';
import { AvatarDisplay } from './AvatarDisplay';
import { AuraIcon } from './icons/AuraSvgIcons';
import { resolveVideoEntrance } from '../utils/sheruUtils';

const STORE_PNG_ITEMS = new Set([
  'frame_royal_wings',
  'frame_frost_crown',
  'frame_speed_racer',
  'frame_crescent_eid',
  'frame_golden_laurel',
  'frame_cyber_matrix',
  'frame_love_rose',
  'vip_frame_1',
  'vip_frame_2',
  'vip_frame_3',
  'vip_frame_4',
  'vip_frame_5',
  'vip_frame_6',
  'vip_frame_7',
  'vip_frame_8',
  'vip_frame_9',
  'vip_frame_10',
  'vip_frame_super_admin',
  'frame_masti_angel_wings',
  'frame_masti_flame_crown',
  'frame_masti_sapphire_wings',
  'vip_enter_1',
  'vip_enter_2',
  'vip_enter_3',
  'vip_enter_4',
  'vip_enter_5',
  'vip_enter_6',
  'vip_enter_7',
  'vip_enter_8',
  'vip_enter_9',
  'vip_enter_10',
  'vip_enter_super_admin',
  'enter_golden_knight',
  'enter_neon_phoenix',
  'enter_royal_chariot',
  'enter_pegasus_chariot',
  'enter_butterfly',
  'enter_love_car',
  'enter_hypercar',
  'enter_balloon_car',
  'enter_fire_bike',
  'enter_ice_wolf',
  'card_phantom_ss',
  'card_abyss_blue',
  'card_velvet_cp',
  'yari_card_black_gold',
  'yari_card_blue_tassels',
  'yari_card_green_tassels',
  'yari_card_orange_tassels',
  'yari_card_pink_tassels',
  'yari_card_purple_tassels',
  'yari_card_lucky_tassels',
  'bubble_hayi_cyan',
  'bubble_royal_gold',
  'bubble_emerald_vip',
  'bubble_love_heart',
  'mic_ss_violet',
  'mic_hex_neon',
  'mic_cyan_arc',
  'mic_solar_fire',
  'mic_gold_orbit',
  'id_vip_gold_8',
]);

const YARI_TASSEL_URL_MAP: Record<string, string> = {
  yari_card_black_gold: '/assets/yari/tassels/black_gold_tassels.webp',
  yari_card_blue_tassels: '/assets/yari/tassels/blue_tassels.webp',
  yari_card_green_tassels: '/assets/yari/tassels/green_tassels.webp',
  yari_card_orange_tassels: '/assets/yari/tassels/orange_tassels.webp',
  yari_card_pink_tassels: '/assets/yari/tassels/pink_tassels.webp',
  yari_card_purple_tassels: '/assets/yari/tassels/purple_tassels.png',
  yari_card_lucky_tassels: '/assets/yari/tassels/lucky_gift_tassels.webp',
};

const THEME_BACKDROPS: Record<string, string> = {
  theme_imperial_damask: '/assets/art/damask_pattern.svg',
  theme_yari_palace: '/assets/yari/tassels/yari_room_palace_bg.webp',
  theme_royal_empress: '/assets/art/theme_emperor.jpg',
  theme_royal_emperor: '/assets/art/theme_emperor.jpg',
  theme_sunset_highway: '/assets/art/theme_campfire.jpg',
  theme_blossom_beach: '/assets/art/prop_balloon_car.jpg',
  theme_treasure_crimson: '/assets/art/banner_treasure.jpg',
  theme_treasure_violet: '/assets/art/banner_dragon.jpg',
  theme_obsidian_lounge: '/assets/art/crest_lion.jpg',
  theme_cyber_neon: '/assets/art/game_crash.jpg',
  theme_celestial_jade: '/assets/games/ludo_board_hd.jpg',
  theme_diamond_gala: '/assets/art/game_olympus.jpg',
};

interface StorePropArtworkProps {
  item: StoreItem;
  user: UserProfile;
  large?: boolean;
}

export function StorePropArtwork({ item, user, large = false }: StorePropArtworkProps) {
  const [imgErr, setImgErr] = useState(false);

  // 1. Circular Frames -> live user photo inside hollow Gemini PNG frame
  if (item.category === 'frames') {
    return (
      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <AvatarDisplay avatarUrl={user.avatarUrl} size={large ? 76 : 42} frameId={item.id} reserveFrameSpace={false} />
      </div>
    );
  }

  // 1b. Premium Full-Stage Video Entrances -> Poster Thumbnail in Grid + Real Video Playback on Stage Preview
  if (item.category === 'premium_entry') {
    const spec = resolveVideoEntrance(item.id);
    if (large) {
      return (
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            width: '100%',
            height: 150,
            borderRadius: 12,
            overflow: 'hidden',
            border: `1.5px solid ${item.secondaryColor || '#fde047'}`,
            background: '#050814',
          }}
        >
          <video
            src={item.videoUrl || spec.videoUrl}
            poster={item.posterUrl || spec.posterUrl}
            autoPlay
            loop
            playsInline
            controls
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: spec.objectPosition || 'center center',
            }}
          />
        </div>
      );
    }
    return (
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          height: '100%',
          overflow: 'hidden',
        }}
      >
        <img
          src={item.posterUrl || spec.posterUrl}
          alt={item.name}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: spec.objectPosition || 'center center',
          }}
        />
        <span
          style={{
            position: 'absolute',
            bottom: 4,
            right: 4,
            padding: '1px 6px',
            borderRadius: 999,
            background: 'rgba(15, 23, 42, 0.86)',
            border: '1px solid #fde047',
            color: '#fef08a',
            fontSize: 8.5,
            fontWeight: 900,
          }}
        >
          🎬 VIDEO
        </span>
      </div>
    );
  }

  // 2. Gemini-rendered Hollow Mic Wave Rings -> live pulsing wave over user's avatar
  if (item.category === 'mic_voice' && STORE_PNG_ITEMS.has(item.id) && !imgErr) {
    const ringSize = large ? 128 : 82;
    return (
      <div style={{ position: 'relative', width: ringSize, height: ringSize, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2 }}>
        <img
          src={YARI_TASSEL_URL_MAP[item.id] || `/assets/store/${item.id}.png`}
          alt={item.name}
          onError={() => setImgErr(true)}
          className="spin-slow"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            borderRadius: '50%',
            objectFit: 'contain',
            mixBlendMode: 'screen',
            pointerEvents: 'none',
          }}
        />
        <AvatarDisplay avatarUrl={user.avatarUrl} size={large ? 60 : 38} />
      </div>
    );
  }

  // 3. Gemini-rendered Chat Bubbles, Chat Info Cards, Entrances & VIP Seal
  if (STORE_PNG_ITEMS.has(item.id) && !imgErr) {
    const isBubble = item.category === 'chat_bubble';
    const isCard = item.category === 'chat_card';
    const enterAnim =
      item.id === 'enter_butterfly'
        ? 'butterflyFlutterIn 3.4s ease-in-out infinite'
        : item.id === 'enter_royal_chariot' || item.id === 'enter_golden_knight' || item.id === 'enter_pegasus_chariot'
          ? 'chariotGallopIn 3.4s ease-in-out infinite'
          : item.id === 'enter_neon_phoenix' || item.id === 'enter_ice_wolf'
            ? 'phoenixSoarIn 3.4s ease-in-out infinite'
            : 'hypercarDriveIn 3.2s ease-in-out infinite';
    return (
      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%' }}>
        <img
          src={YARI_TASSEL_URL_MAP[item.id] || `/assets/store/${item.id}.png`}
          alt={item.name}
          onError={() => setImgErr(true)}
          style={{
            width: isBubble || isCard ? (large ? 228 : '92%') : (item.id.startsWith('vip_enter_') || ['enter_hypercar', 'enter_love_car', 'enter_royal_chariot', 'enter_pegasus_chariot'].includes(item.id)) ? (large ? 236 : 148) : large ? 138 : 82,
            height: isBubble || isCard ? 'auto' : large ? 116 : 74,
            maxHeight: large ? 122 : 80,
            objectFit: 'contain',
            filter: `drop-shadow(0 8px 18px rgba(0,0,0,0.8)) drop-shadow(0 0 12px ${item.primaryColor}aa)`,
            animation:
              large && item.category === 'enter_effect'
                ? enterAnim
                : large
                ? 'stageBeatPulse 2s ease-in-out infinite'
                : undefined,
          }}
        />
        {isBubble ? (
          <span
            style={{
              position: 'absolute',
              fontSize: large ? 11 : 8.5,
              fontWeight: 900,
              color: '#fffbeb',
              textShadow: '0 1px 4px rgba(0,0,0,0.95)',
              pointerEvents: 'none',
            }}
          >
            ✨ AuraParty
          </span>
        ) : null}
      </div>
    );
  }

  // 4. Themes
  const bgUrl = THEME_BACKDROPS[item.id];
  return (
    <>
      {bgUrl ? (
        <img
          src={bgUrl}
          alt={item.name}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: item.id === 'theme_imperial_damask' ? 0.5 : 0.9,
          }}
        />
      ) : null}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          padding: '4px 10px',
          borderRadius: 999,
          background: 'rgba(10,14,28,0.72)',
          border: `1px solid ${item.secondaryColor || '#fde047'}`,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
        }}
      >
        <AuraIcon name={item.category === 'themes' ? 'palace' : 'gem'} size={large ? 32 : 20} />
        <span style={{ fontSize: large ? 13 : 9.5, fontWeight: 900, color: '#fef08a' }}>
          {item.tier} Theme
        </span>
      </div>
    </>
  );
}

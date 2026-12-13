import { useState } from 'react';
import { StoreItem, UserProfile } from '../types';
import { AvatarDisplay } from './AvatarDisplay';
import { AuraIcon } from './icons/AuraSvgIcons';

const STORE_PNG_ITEMS = new Set([
  'frame_royal_wings',
  'frame_frost_crown',
  'frame_speed_racer',
  'frame_crescent_eid',
  'frame_golden_laurel',
  'frame_cyber_matrix',
  'frame_love_rose',
  'enter_golden_knight',
  'enter_hypercar',
  'enter_balloon_car',
  'enter_fire_bike',
  'enter_ice_wolf',
  'id_vip_gold_8',
]);

const THEME_BACKDROPS: Record<string, string> = {
  theme_imperial_damask: '/assets/art/damask_pattern.svg',
  theme_royal_empress: '/assets/art/theme_emperor.jpg',
  theme_royal_emperor: '/assets/art/theme_emperor.jpg',
  theme_sunset_highway: '/assets/art/theme_campfire.jpg',
  theme_blossom_beach: '/assets/art/prop_balloon_car.jpg',
  theme_treasure_crimson: '/assets/art/banner_treasure.jpg',
  theme_treasure_violet: '/assets/art/banner_dragon.jpg',
  theme_obsidian_lounge: '/assets/art/crest_lion.jpg',
  theme_cyber_neon: '/assets/art/game_crash.jpg',
  theme_celestial_jade: '/assets/art/game_ludo.jpg',
  theme_diamond_gala: '/assets/art/game_olympus.jpg',
};

interface StorePropArtworkProps {
  item: StoreItem;
  user: UserProfile;
  large?: boolean;
}

export function StorePropArtwork({ item, user, large = false }: StorePropArtworkProps) {
  const [imgErr, setImgErr] = useState(false);

  // 1. Frames -> live avatar inside real transparent Gemini ring
  if (item.category === 'frames') {
    return (
      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <AvatarDisplay avatarUrl={user.avatarUrl} size={large ? 92 : 52} frameId={item.id} />
      </div>
    );
  }

  // 2. Enter Effects & VIP ID -> crisp Gemini cutout PNG without ugly box corners
  if ((item.category === 'enter_effect' || item.category === 'custom_id') && STORE_PNG_ITEMS.has(item.id) && !imgErr) {
    return (
      <img
        src={`/assets/store/${item.id}.png`}
        alt={item.name}
        onError={() => setImgErr(true)}
        style={{
          position: 'relative',
          zIndex: 2,
          width: item.id === 'enter_hypercar' ? (large ? 225 : 138) : large ? 138 : 82,
          height: large ? 116 : 74,
          objectFit: 'contain',
          filter: `drop-shadow(0 8px 18px rgba(0,0,0,0.8)) drop-shadow(0 0 14px ${item.primaryColor}aa)`,
          animation:
            large && item.category === 'enter_effect'
              ? 'hypercarDriveIn 3.2s ease-in-out infinite'
              : large
              ? 'stageBeatPulse 2s ease-in-out infinite'
              : undefined,
        }}
      />
    );
  }

  // 3. Unique Bespoke Chat Bubbles
  if (item.category === 'chat_bubble') {
    const scale = large ? 1.45 : 1;
    const isGold = item.id === 'bubble_royal_gold';
    const isCyber = item.id === 'bubble_hayi_cyan';
    const isRose = item.id === 'bubble_love_heart';
    return (
      <div style={{ transform: `scale(${scale})`, position: 'relative', zIndex: 2 }}>
        <div
          style={{
            position: 'relative',
            padding: '7px 14px',
            borderRadius: isCyber ? '4px 14px 4px 14px' : isGold ? 6 : 999,
            background: isGold
              ? 'linear-gradient(135deg, #78350f, #b45309 55%, #451a03)'
              : isCyber
              ? 'linear-gradient(135deg, #082f49, #0284c7)'
              : isRose
              ? 'linear-gradient(135deg, #831843, #db2777)'
              : 'linear-gradient(135deg, #064e3b, #059669)',
            border: `2px ${isGold ? 'double' : 'solid'} ${item.secondaryColor}`,
            boxShadow: `0 4px 14px ${item.primaryColor}88, inset 0 0 8px rgba(255,255,255,0.22)`,
            color: '#fff',
            fontSize: 10.5,
            fontWeight: 900,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            whiteSpace: 'nowrap',
          }}
        >
          <span>{isGold ? '👑' : isCyber ? '💠' : isRose ? '🕊️' : '🌿'}</span>
          <span>{isGold ? 'Royal Decree' : isCyber ? 'Cyber Stream' : isRose ? 'Sweetheart' : 'Jade VIP'}</span>
          <span>{isGold ? '📜' : isCyber ? '⚡' : isRose ? '💖' : '✨'}</span>
        </div>
      </div>
    );
  }

  // 4. Unique Bespoke VIP Chat Information Cards
  if (item.category === 'chat_card') {
    const scale = large ? 1.42 : 1;
    const isPhantom = item.id === 'card_phantom_ss';
    const isCouple = item.id === 'card_velvet_cp';
    return (
      <div
        style={{
          transform: `scale(${scale})`,
          width: 132,
          padding: '7px 9px',
          borderRadius: 12,
          background: isPhantom
            ? 'linear-gradient(135deg, #3b0764, #7e22ce 50%, #1e1b4b)'
            : isCouple
            ? 'linear-gradient(135deg, #831843, #e11d48 55%, #4c0519)'
            : 'linear-gradient(135deg, #064e3b, #0284c7 65%, #0f172a)',
          border: `1.5px solid ${item.secondaryColor}`,
          boxShadow: `0 6px 16px ${item.primaryColor}88`,
          position: 'relative',
          zIndex: 2,
          textAlign: 'left',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              width: 24,
              height: 24,
              borderRadius: '50%',
              background: 'rgba(255,255,255,0.16)',
              border: `1.5px solid ${item.secondaryColor}`,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
            }}
          >
            {isPhantom ? '🦅' : isCouple ? '💞' : '🛡️'}
          </span>
          <div>
            <div style={{ fontSize: 9.5, fontWeight: 900, color: '#fef08a' }}>
              {isPhantom ? 'PHANTOM SS' : isCouple ? 'COUPLE CARD' : 'EMERALD CREST'}
            </div>
            <div style={{ fontSize: 8, color: '#e2e8f0' }}>Lv.{user.userLevel} • VIP {user.vipLevel}</div>
          </div>
        </div>
      </div>
    );
  }

  // 5. Unique Animated Mic Voice Wave Halos
  if (item.category === 'mic_voice') {
    const ringSize = large ? 96 : 62;
    const isHex = item.id === 'mic_hex_neon';
    const isSolar = item.id === 'mic_solar_fire';
    const isHydro = item.id === 'mic_cyan_arc';
    const isViolet = item.id === 'mic_ss_violet';
    return (
      <div style={{ position: 'relative', width: ringSize, height: ringSize, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2 }}>
        <div
          className="spin-slow"
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: isHex ? '24%' : '50%',
            border: `2.5px ${isSolar || isViolet ? 'dashed' : 'solid'} ${item.primaryColor}`,
            boxShadow: `0 0 16px ${item.primaryColor}, inset 0 0 12px ${item.secondaryColor}66`,
            transform: isHex ? 'rotate(15deg)' : undefined,
          }}
        />
        <div
          className="mic-wave-ring"
          style={{
            position: 'absolute',
            inset: 6,
            borderRadius: isHex ? '24%' : '50%',
            borderColor: item.secondaryColor,
            boxShadow: `0 0 12px ${item.secondaryColor}`,
          }}
        />
        <span
          style={{
            width: Math.round(ringSize * 0.56),
            height: Math.round(ringSize * 0.56),
            borderRadius: '50%',
            background: `radial-gradient(circle, ${item.primaryColor}55, #090d1e)`,
            border: `1.5px solid ${item.secondaryColor}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: large ? 22 : 16,
          }}
        >
          {isViolet ? '🎚️' : isHex ? '💠' : isHydro ? '🌊' : isSolar ? '🔥' : '✨'}
        </span>
      </div>
    );
  }

  // 6. Themes (Unique wallpaper + royal emblem badge)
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

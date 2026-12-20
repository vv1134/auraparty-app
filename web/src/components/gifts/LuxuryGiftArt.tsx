import { useState } from 'react';
import { AuraIcon, mapGiftToIconName } from '../icons/AuraSvgIcons';

interface LuxuryGiftArtProps {
  giftId: string;
  category?: string;
  size?: number;
}

const YARI_GIFT_IMAGE_MAP: Record<string, string> = {
  gift_yari_red_bag: '/assets/yari/gifts/yari_red_bag.webp',
  gift_yari_gift_box: '/assets/yari/svga_sprites/gift_icon_2.png',
  gift_yari_lucky_bag: '/assets/yari/gifts/yari_lucky_bag.webp',
  gift_yari_treasure: '/assets/yari/gifts/yari_treasure_chest.png',
  gift_yari_cp_ring: '/assets/yari/badges/yari_cp_badge.png',
  gift_yari_money_tree: '/assets/yari/gifts/yari_pop_treasure.png',
};

/**
 * Renders the looping Gemini-animated 3D WebP sprite for all gifts (plus extracted
 * Yari gift artwork, with automatic transparent PNG and studio SVG fallbacks).
 */
export function LuxuryGiftArt({ giftId, category, size = 56 }: LuxuryGiftArtProps) {
  const [stage, setStage] = useState<{ id: string; step: 'anim' | 'png' | 'svg' }>({
    id: giftId,
    step: 'anim',
  });
  const effectiveStep = stage.id === giftId ? stage.step : 'anim';

  const yariStaticUrl = YARI_GIFT_IMAGE_MAP[giftId];
  if (yariStaticUrl && effectiveStep !== 'svg') {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: size,
          height: size,
          position: 'relative',
          flexShrink: 0,
        }}
      >
        <img
          src={yariStaticUrl}
          alt=""
          onError={() => setStage({ id: giftId, step: 'svg' })}
          style={{
            width: size,
            height: size,
            maxHeight: size,
            objectFit: 'contain',
            display: 'block',
            filter: 'drop-shadow(0 4px 10px rgba(0, 0, 0, 0.65)) drop-shadow(0 0 8px rgba(245, 194, 66, 0.35))',
          }}
        />
      </span>
    );
  }

  if (effectiveStep === 'svg' || !giftId) {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <AuraIcon name={mapGiftToIconName(giftId, category)} size={size} />
      </span>
    );
  }

  const isWide = giftId === 'gift_sportscar' || giftId === 'enter_pegasus_chariot';
  const imgSrc =
    effectiveStep === 'anim'
      ? `/assets/gifts_anim/${giftId}.webp`
      : `/assets/gifts/${giftId}.png`;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        position: 'relative',
        flexShrink: 0,
      }}
    >
      <img
        src={imgSrc}
        alt=""
        onError={() =>
          setStage({
            id: giftId,
            step: effectiveStep === 'anim' ? 'png' : 'svg',
          })
        }
        style={{
          width: isWide ? Math.round(size * 1.18) : size,
          height: isWide ? 'auto' : size,
          maxHeight: size,
          objectFit: 'contain',
          display: 'block',
          filter: 'drop-shadow(0 4px 10px rgba(0, 0, 0, 0.65)) drop-shadow(0 0 8px rgba(245, 194, 66, 0.28))',
        }}
      />
    </span>
  );
}

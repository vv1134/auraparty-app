import { useState } from 'react';
import { AuraIcon, mapGiftToIconName } from '../icons/AuraSvgIcons';

interface LuxuryGiftArtProps {
  giftId: string;
  category?: string;
  size?: number;
}

const AURA_GIFT_IMAGE_MAP: Record<string, string> = {
  gift_aura_red_bag: '/assets/aura/gifts/aura_red_bag.webp',
  gift_aura_gift_box: '/assets/aura/svga_sprites/gift_icon_2.png',
  gift_aura_lucky_bag: '/assets/aura/gifts/aura_lucky_bag.webp',
  gift_aura_treasure: '/assets/aura/gifts/aura_treasure_chest.png',
  gift_aura_cp_ring: '/assets/aura/badges/aura_cp_badge.png',
  gift_aura_money_tree: '/assets/aura/gifts/aura_pop_treasure.png',
};

/**
 * Renders the looping animated 3D WebP sprite for all gifts (plus Aura
 * luxury gift artwork, with automatic transparent PNG and studio SVG fallbacks).
 */
export function LuxuryGiftArt({ giftId, category, size = 56 }: LuxuryGiftArtProps) {
  const [stage, setStage] = useState<{ id: string; step: 'anim' | 'png' | 'svg' }>({
    id: giftId,
    step: 'anim',
  });
  const effectiveStep = stage.id === giftId ? stage.step : 'anim';

  const auraStaticUrl = AURA_GIFT_IMAGE_MAP[giftId];
  if (auraStaticUrl && effectiveStep !== 'svg') {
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
          src={auraStaticUrl}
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

  const isWide = giftId === 'gift_sportscar' || giftId === 'gift_hypercar';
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

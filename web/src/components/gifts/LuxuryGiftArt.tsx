import { useState } from 'react';
import { AuraIcon, mapGiftToIconName } from '../icons/AuraSvgIcons';

interface LuxuryGiftArtProps {
  giftId: string;
  category?: string;
  size?: number;
}

/**
 * Renders the looping Gemini-animated 3D WebP sprite for all 66 gifts (with automatic
 * transparent PNG and studio SVG fallbacks if an asset isn't cached yet).
 */
export function LuxuryGiftArt({ giftId, category, size = 56 }: LuxuryGiftArtProps) {
  const [stage, setStage] = useState<{ id: string; step: 'anim' | 'png' | 'svg' }>({
    id: giftId,
    step: 'anim',
  });
  const effectiveStep = stage.id === giftId ? stage.step : 'anim';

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

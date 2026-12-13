import { useState } from 'react';
import { AuraIcon, mapGiftToIconName } from '../icons/AuraSvgIcons';

interface LuxuryGiftArtProps {
  giftId: string;
  category?: string;
  size?: number;
}

/**
 * Renders the dedicated Gemini-generated studio 3D transparent artwork for all 58 gifts,
 * with golden/neon rim drop-shadow and automatic SVG icon fallback if asset fails to load.
 */
export function LuxuryGiftArt({ giftId, category, size = 56 }: LuxuryGiftArtProps) {
  const [imgErr, setImgErr] = useState(false);

  if (imgErr || !giftId) {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <AuraIcon name={mapGiftToIconName(giftId, category)} size={size} />
      </span>
    );
  }

  const isWide = giftId === 'gift_sportscar';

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
        src={`/assets/gifts/${giftId}.png`}
        alt=""
        onError={() => setImgErr(true)}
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

import { useId } from 'react';
import { AuraIcon, mapGiftToIconName } from '../icons/AuraSvgIcons';

interface LuxuryGiftArtProps {
  giftId: string;
  category?: string;
  size?: number;
}

const GIFT_ART_BACKDROP: Record<string, string> = {
  gift_rocket: '/assets/art/game_crash.jpg',
  gift_jet: '/assets/art/game_crash.jpg',
  gift_sportscar: '/assets/art/prop_balloon_car.jpg',
  gift_suv: '/assets/art/prop_balloon_car.jpg',
  gift_bike: '/assets/art/prop_balloon_car.jpg',
  gift_palace: '/assets/art/theme_emperor.jpg',
  gift_castle: '/assets/art/theme_emperor.jpg',
  gift_crown: '/assets/art/theme_emperor.jpg',
  gift_lion: '/assets/art/game_lion_tiger.jpg',
  gift_tiger: '/assets/art/game_lion_tiger.jpg',
};

/**
 * Renders high-craft, 3D specular-shaded luxury studio gift artwork with golden rim lighting,
 * water-droplet / crystal refraction facets, and category aura backdrops.
 */
export function LuxuryGiftArt({ giftId, category, size = 56 }: LuxuryGiftArtProps) {
  const uid = useId().replace(/:/g, '');
  const hdBackdrop = GIFT_ART_BACKDROP[giftId];

  const renderStudioSculpt = () => {
    // Sculpted photorealistic multi-layered Crimson Velvet Rose with dew highlights
    if (giftId === 'gift_rose' || giftId === 'gift_bouquet' || giftId === 'gift_tulip' || giftId === 'gift_hibiscus') {
      return (
        <svg width={size} height={size} viewBox="0 0 96 96" style={{ display: 'block' }}>
          <defs>
            <radialGradient id={`rPed_${uid}`} cx="50%" cy="55%" r="50%">
              <stop offset="0%" stopColor="#881337" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#090d1e" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`rPet1_${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fda4af" />
              <stop offset="35%" stopColor="#e11d48" />
              <stop offset="100%" stopColor="#881337" />
            </linearGradient>
            <linearGradient id={`rPet2_${uid}`} x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="50%" stopColor="#be123c" />
              <stop offset="100%" stopColor="#4c0519" />
            </linearGradient>
            <linearGradient id={`rLeaf_${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#86efac" />
              <stop offset="55%" stopColor="#16a34a" />
              <stop offset="100%" stopColor="#052e16" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="44" fill={`url(#rPed_${uid})`} />
          <path d="M48 56V84" stroke="#22c55e" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M48 68C32 62 24 66 24 72C32 76 42 74 48 68Z" fill={`url(#rLeaf_${uid})`} stroke="#bbf7d0" strokeWidth="1" />
          <path d="M48 63C64 56 72 60 72 67C64 71 54 69 48 63Z" fill={`url(#rLeaf_${uid})`} stroke="#bbf7d0" strokeWidth="1" />
          {/* Multi-layered studio rose petals */}
          <path d="M22 36C22 19 44 13 48 25C52 13 74 19 74 36C74 52 58 60 48 60C38 60 22 52 22 36Z" fill={`url(#rPet2_${uid})`} stroke="#fecdd3" strokeWidth="1.2" />
          <path d="M28 34C28 21 44 18 48 28C52 18 68 21 68 34C68 47 55 54 48 54C41 54 28 47 28 34Z" fill={`url(#rPet1_${uid})`} />
          <path d="M35 32C35 23 48 21 53 29C58 21 62 27 60 36C57 44 48 47 41 44C36 42 35 37 35 32Z" fill="#f43f5e" stroke="#ffe4e6" strokeWidth="1" />
          <ellipse cx="47" cy="31" rx="7" ry="5" fill="#9f1239" />
          {/* Dewdrop & velvet sheen */}
          <circle cx="38" cy="27" r="2.2" fill="#fff" opacity="0.85" />
          <circle cx="58" cy="39" r="1.8" fill="#fff" opacity="0.75" />
          <circle cx="48" cy="31" r="1.5" fill="#ffe4e6" opacity="0.9" />
          {giftId === 'gift_bouquet' ? (
            <polygon points="34,58 62,58 48,84" fill="#be185d" stroke="#fde047" strokeWidth="1.6" />
          ) : null}
        </svg>
      );
    }

    // Faceted Royal Diamond / Kohinoor Ring with multi-angle studio light refraction
    if (giftId === 'gift_gem' || giftId === 'gift_ring' || giftId === 'gift_necklace') {
      return (
        <svg width={size} height={size} viewBox="0 0 96 96" style={{ display: 'block' }}>
          <defs>
            <linearGradient id={`dBody_${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="35%" stopColor="#7dd3fc" />
              <stop offset="70%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#1e3a8a" />
            </linearGradient>
            <linearGradient id={`dGold_${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="50%" stopColor="#f5c242" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="42" fill="rgba(56,189,248,0.14)" />
          {giftId === 'gift_ring' ? (
            <>
              <circle cx="48" cy="57" r="24" fill="none" stroke={`url(#dGold_${uid})`} strokeWidth="7.5" />
              <circle cx="48" cy="57" r="24" fill="none" stroke="#fffbeb" strokeWidth="1.5" strokeDasharray="5 4" />
            </>
          ) : null}
          {/* Multi-faceted Kohinoor Cut Gem */}
          <polygon points="32,20 64,20 77,34 48,60 19,34" fill={`url(#dBody_${uid})`} stroke="#e0f2fe" strokeWidth="1.6" />
          <polygon points="32,20 48,20 42,34 19,34" fill="#ffffff" opacity="0.65" />
          <polygon points="48,20 64,20 77,34 54,34" fill="#bae6fd" opacity="0.7" />
          <polygon points="42,34 54,34 48,60" fill="#38bdf8" opacity="0.75" />
          <line x1="19" y1="34" x2="77" y2="34" stroke="#ffffff" strokeWidth="1.3" opacity="0.85" />
          {/* 8-point Sparkle Flares */}
          <path d="M74 16L76 22L82 24L76 26L74 32L72 26L66 24L72 22Z" fill="#ffffff" />
          <path d="M22 18L23 22L27 23L23 24L22 28L21 24L17 23L21 22Z" fill="#fde047" />
        </svg>
      );
    }

    // Royal Maharaja Gold Crown with emerald & ruby cabochons
    if (giftId === 'gift_crown' || giftId === 'gift_trophy' || giftId === 'gift_medal') {
      return (
        <svg width={size} height={size} viewBox="0 0 96 96" style={{ display: 'block' }}>
          <defs>
            <linearGradient id={`crG_${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="45%" stopColor="#f5c242" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="42" fill="rgba(250,204,21,0.16)" />
          <path d="M16 66L12 30L32 45L48 20L64 45L84 30L80 66Z" fill={`url(#crG_${uid})`} stroke="#fffbeb" strokeWidth="2" strokeLinejoin="round" />
          <rect x="15" y="66" width="66" height="10" rx="5" fill={`url(#crG_${uid})`} stroke="#fef08a" strokeWidth="1.5" />
          <circle cx="12" cy="27" r="4" fill="#fde047" stroke="#fff" strokeWidth="1" />
          <circle cx="48" cy="17" r="5" fill="#fde047" stroke="#fff" strokeWidth="1" />
          <circle cx="84" cy="27" r="4" fill="#fde047" stroke="#fff" strokeWidth="1" />
          <polygon points="48,43 54,51 48,59 42,51" fill="#ef4444" stroke="#fecdd3" strokeWidth="1.2" />
          <circle cx="29" cy="54" r="4" fill="#10b981" stroke="#a7f3d0" strokeWidth="1" />
          <circle cx="67" cy="54" r="4" fill="#38bdf8" stroke="#bae6fd" strokeWidth="1" />
        </svg>
      );
    }

    // Studio-sculpted Prank/Tease Gifts: Golden Couture Chappal, Cracked Royal Egg, Crystal Splash & Ruby Tomato
    if (giftId === 'gift_slipper') {
      return (
        <svg width={size} height={size} viewBox="0 0 96 96" style={{ display: 'block' }}>
          <defs>
            <linearGradient id={`sl_${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="50%" stopColor="#ea580c" />
              <stop offset="100%" stopColor="#7c2d12" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="42" fill="rgba(234,88,12,0.18)" />
          <g transform="rotate(-24 48 48)">
            <ellipse cx="48" cy="50" rx="20" ry="34" fill={`url(#sl_${uid})`} stroke="#fffbeb" strokeWidth="2.2" />
            <ellipse cx="48" cy="50" rx="14" ry="27" fill="rgba(15,23,42,0.28)" />
            <path d="M31 36C40 24 56 24 65 36" fill="none" stroke="#fffbeb" strokeWidth="5" strokeLinecap="round" />
            <path d="M48 24V44" stroke="#f59e0b" strokeWidth="3.5" strokeLinecap="round" />
          </g>
          {/* Impact motion arcs */}
          <path d="M72 22L82 18M76 30L86 29M66 15L74 9" stroke="#fde047" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    }

    if (giftId === 'gift_egg_splat') {
      return (
        <svg width={size} height={size} viewBox="0 0 96 96" style={{ display: 'block' }}>
          <defs>
            <radialGradient id={`yk_${uid}`} cx="40%" cy="35%" r="55%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </radialGradient>
          </defs>
          <circle cx="48" cy="48" r="42" fill="rgba(245,158,11,0.16)" />
          <path d="M22 44C18 32 30 22 42 26C52 16 70 20 72 34C82 40 80 60 66 64C62 78 40 80 34 68C20 70 16 56 22 44Z" fill="#fffbeb" stroke="#fde68a" strokeWidth="2" />
          <circle cx="48" cy="48" r="17" fill={`url(#yk_${uid})`} stroke="#fef3c7" strokeWidth="1.5" />
          <circle cx="43" cy="43" r="4.5" fill="#fff" opacity="0.7" />
          {/* Cracked top porcelain shards */}
          <polygon points="32,20 44,12 40,26" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1" />
          <polygon points="56,14 68,20 55,25" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1" />
        </svg>
      );
    }

    if (giftId === 'gift_water_splash') {
      return (
        <svg width={size} height={size} viewBox="0 0 96 96" style={{ display: 'block' }}>
          <defs>
            <linearGradient id={`ws_${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0369a1" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="42" fill="rgba(56,189,248,0.18)" />
          <path d="M48 16C62 34 72 48 72 60C72 74 61 82 48 82C35 82 24 74 24 60C24 48 34 34 48 16Z" fill={`url(#ws_${uid})`} stroke="#f0f9ff" strokeWidth="2" />
          <path d="M37 56C37 64 41 70 48 72" fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" opacity="0.8" />
          <circle cx="24" cy="34" r="5" fill="#7dd3fc" opacity="0.85" />
          <circle cx="72" cy="32" r="4" fill="#bae6fd" opacity="0.85" />
          <circle cx="68" cy="22" r="2.5" fill="#ffffff" />
        </svg>
      );
    }

    if (giftId === 'gift_tomato') {
      return (
        <svg width={size} height={size} viewBox="0 0 96 96" style={{ display: 'block' }}>
          <defs>
            <radialGradient id={`tm_${uid}`} cx="38%" cy="35%" r="60%">
              <stop offset="0%" stopColor="#fca5a5" />
              <stop offset="50%" stopColor="#ef4444" />
              <stop offset="100%" stopColor="#991b1b" />
            </radialGradient>
          </defs>
          <circle cx="48" cy="48" r="42" fill="rgba(239,68,68,0.16)" />
          <circle cx="48" cy="52" r="25" fill={`url(#tm_${uid})`} stroke="#fecaca" strokeWidth="1.8" />
          <path d="M48 28L38 22L44 30L34 32L44 35L48 28Z" fill="#22c55e" stroke="#bbf7d0" strokeWidth="1" />
          <path d="M48 28L58 22L52 30L62 32L52 35L48 28Z" fill="#16a34a" stroke="#bbf7d0" strokeWidth="1" />
          <circle cx="38" cy="44" r="5" fill="#fff" opacity="0.45" />
        </svg>
      );
    }

    return <AuraIcon name={mapGiftToIconName(giftId, category)} size={Math.round(size * 0.88)} />;
  };

  if (hdBackdrop) {
    return (
      <div
        style={{
          position: 'relative',
          width: size,
          height: size,
          borderRadius: 16,
          overflow: 'hidden',
          border: '1.5px solid rgba(250, 204, 21, 0.72)',
          boxShadow: '0 6px 18px rgba(0, 0, 0, 0.55), inset 0 0 14px rgba(245, 194, 66, 0.25)',
          background: '#090d1e',
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <img
          src={hdBackdrop}
          alt={giftId}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.92 }}
        />
        <span
          style={{
            position: 'relative',
            zIndex: 1,
            filter: 'drop-shadow(0 3px 8px rgba(0,0,0,0.85))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {renderStudioSculpt()}
        </span>
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        borderRadius: 16,
        background: 'radial-gradient(circle at 50% 35%, rgba(250,204,21,0.18), rgba(15,23,42,0.92) 78%)',
        border: '1px solid rgba(250, 204, 21, 0.42)',
        boxShadow: '0 6px 16px rgba(0, 0, 0, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        margin: '0 auto',
      }}
    >
      {renderStudioSculpt()}
    </div>
  );
}

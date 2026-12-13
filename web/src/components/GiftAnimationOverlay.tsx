import { EntranceEvent, GiftAnimEvent } from '../types';
import { AvatarDisplay } from './AvatarDisplay';
import { AuraIcon, AuraIconName } from './icons/AuraSvgIcons';
import { LuxuryGiftArt } from './gifts/LuxuryGiftArt';

interface GiftAnimationOverlayProps {
  giftEvent: GiftAnimEvent | null;
  entranceEvent: EntranceEvent | null;
}

function getLevelAura(userLevel: number, vipLevel: number) {
  if (vipLevel >= 4 || userLevel >= 20) {
    return {
      title: 'COSMIC EMPEROR',
      border: '#facc15',
      glow: '0 0 42px rgba(250, 204, 21, 0.95), 0 0 70px rgba(168, 85, 247, 0.85)',
      particleCount: 30,
      bg: 'radial-gradient(circle, rgba(147,51,234,0.45) 0%, rgba(7,9,22,0.86) 75%)',
    };
  }
  if (vipLevel >= 2 || userLevel >= 10) {
    return {
      title: 'IMPERIAL BARON',
      border: '#f59e0b',
      glow: '0 0 32px rgba(245, 158, 11, 0.9)',
      particleCount: 22,
      bg: 'radial-gradient(circle, rgba(245,158,11,0.34) 0%, rgba(7,9,22,0.78) 78%)',
    };
  }
  if (vipLevel >= 1 || userLevel >= 5) {
    return {
      title: 'ROYAL KNIGHT',
      border: '#34d399',
      glow: '0 0 24px rgba(52, 211, 153, 0.85)',
      particleCount: 16,
      bg: 'radial-gradient(circle, rgba(16,185,129,0.28) 0%, rgba(7,9,22,0.68) 80%)',
    };
  }
  return {
    title: 'EMERALD STAR',
    border: '#e8b948',
    glow: '0 0 16px rgba(232, 185, 72, 0.75)',
    particleCount: 10,
    bg: 'radial-gradient(circle, rgba(245,194,66,0.16) 0%, rgba(7,9,22,0.42) 80%)',
  };
}

function getGiftArtwork(giftId: string, giftIcon: string): string | null {
  if (giftId === 'gift_rocket' || giftId === 'gift_jet') return '/assets/art/game_crash.jpg';
  if (giftId === 'gift_sportscar' || giftId === 'gift_suv' || giftId === 'gift_bike') {
    return '/assets/art/prop_balloon_car.jpg';
  }
  if (giftId === 'gift_palace' || giftId === 'gift_castle' || giftId === 'gift_crown') {
    return '/assets/art/theme_emperor.jpg';
  }
  if (giftId === 'gift_lion' || giftId === 'gift_tiger') return '/assets/art/game_lion_tiger.jpg';
  if (giftIcon === '🪙' || giftIcon === '💎') return '/assets/art/banner_treasure.jpg';
  return null;
}

const ENTER_META: Record<string, { label: string; svgIcon: AuraIconName; art?: string; gradient: string }> = {
  enter_golden_knight: {
    label: 'Golden Lion Knight Rides In!',
    svgIcon: 'lion',
    art: '/assets/art/crest_lion.jpg',
    gradient: 'linear-gradient(135deg, #b45309 0%, #f59e0b 55%, #fde047 100%)',
  },
  enter_hypercar: {
    label: 'Carbon Hypercar Roars Into Room!',
    svgIcon: 'sportscar',
    art: '/assets/art/prop_balloon_car.jpg',
    gradient: 'linear-gradient(135deg, #991b1b 0%, #ef4444 55%, #f59e0b 100%)',
  },
  enter_balloon_car: {
    label: 'Love Balloon Roadster Arrived!',
    svgIcon: 'sportscar',
    art: '/assets/art/prop_balloon_car.jpg',
    gradient: 'linear-gradient(135deg, #be185d 0%, #f472b6 55%, #60a5fa 100%)',
  },
  enter_fire_bike: {
    label: 'Inferno Superbike Entrance!',
    svgIcon: 'rocket',
    gradient: 'linear-gradient(135deg, #c2410c 0%, #fb923c 55%, #38bdf8 100%)',
  },
  enter_ice_wolf: {
    label: 'Frost Spirit Wolf Appeared!',
    svgIcon: 'tiger',
    gradient: 'linear-gradient(135deg, #0369a1 0%, #38bdf8 60%, #e0f2fe 100%)',
  },
};

const TIER_VISUAL: Record<string, { label: string; animName: string; duration: string; accent: string }> = {
  standard: { label: 'GIFT', animName: 'giftPopIn', duration: '2.2s', accent: '#34d399' },
  B: { label: 'B-TIER SURPRISE', animName: 'giftPopIn', duration: '2.7s', accent: '#60a5fa' },
  A: { label: 'A-TIER SHOWCASE', animName: 'sweepAcross', duration: '3.2s', accent: '#f59e0b' },
  S: { label: 'S-TIER IMPERIAL', animName: 'giftPopIn', duration: '3.9s', accent: '#ec4899' },
  SS: { label: 'SS-TIER SOVEREIGN', animName: 'rocketAscend', duration: '4.5s', accent: '#facc15' },
};

function resolveGiftChoreography(giftId: string, tierAnim: string): { anim: string; duration: string; motifLabel: string; particlePool: AuraIconName[] } {
  if (['gift_slipper', 'gift_egg_splat', 'gift_water_splash', 'gift_tomato'].includes(giftId)) {
    const isSmack = giftId === 'gift_slipper';
    return {
      anim: isSmack ? 'prankImpact' : 'splatDrop',
      duration: '3.0s',
      motifLabel: isSmack ? 'BOOM! Chappal Attack!' : 'Direct Prank Hit!',
      particlePool: ['gift_confetti', 'diamond', 'gift_disco', 'coin'],
    };
  }
  if (['gift_rose', 'gift_tulip', 'gift_hibiscus', 'gift_sunflower', 'gift_bouquet', 'gift_heart'].includes(giftId)) {
    return {
      anim: 'flowerBloom',
      duration: '3.2s',
      motifLabel: 'Petals blooming!',
      particlePool: ['gift_rose', 'gift_tulip', 'gift_hibiscus', 'gift_sunflower', 'gift_heart', 'gift_butterfly'],
    };
  }
  if (['gift_jet', 'gift_chopper', 'gift_rocket', 'gift_dove', 'gift_butterfly', 'gift_fireworks', 'gift_sparkler', 'gift_balloon'].includes(giftId)) {
    return {
      anim: 'skyFlyAcross',
      duration: '3.6s',
      motifLabel: 'Soaring across the sky!',
      particlePool: ['rocket', 'gift_jet', 'gift_fireworks', 'crown', 'diamond', 'gem'],
    };
  }
  if (['gift_bike', 'gift_sportscar', 'gift_suv', 'gift_yacht', 'gift_cruiser'].includes(giftId)) {
    return {
      anim: 'vehicleCruiseAcross',
      duration: '3.5s',
      motifLabel: 'Grand arrival cruise!',
      particlePool: ['sportscar', 'gift_yacht', 'coin', 'diamond', 'trophy', 'crown'],
    };
  }
  if (['gift_crown', 'gift_palace', 'gift_castle', 'gift_villa', 'gift_gem', 'gift_ring', 'gift_necklace', 'gift_lion', 'gift_tiger', 'gift_peacock', 'gift_trophy', 'gift_medal', 'gift_diya', 'gift_lantern', 'gift_crescent'].includes(giftId)) {
    return {
      anim: 'royalCrownDescend',
      duration: '3.8s',
      motifLabel: 'Imperial blessing descended!',
      particlePool: ['crown', 'diamond', 'coin', 'gem', 'trophy', 'lion'],
    };
  }
  return {
    anim: tierAnim === 'giftPopIn' ? 'stageBeatPulse' : tierAnim,
    duration: '2.8s',
    motifLabel: 'Stage celebration!',
    particlePool: ['coin', 'gift_confetti', 'gift_disco', 'diamond', 'crown', 'gift'],
  };
}

export function GiftAnimationOverlay({ giftEvent, entranceEvent }: GiftAnimationOverlayProps) {

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 55,
        overflow: 'hidden',
      }}
    >
      {/* Cinematic Stage Entrance VFX + Holographic Pedestal Portal */}
      {entranceEvent ? (
        (() => {
          const meta = ENTER_META[entranceEvent.enterEffectId] || ENTER_META.enter_fire_bike;
          return (
            <div
              key={entranceEvent.id}
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '90px 14px 72px',
                background: 'radial-gradient(circle at center, rgba(14,165,233,0.16) 0%, rgba(7,10,20,0.45) 70%, transparent 100%)',
              }}
            >
              {/* Top Entrance Ribbon */}
              <div
                style={{
                  animation: 'sweepAcross 3.3s ease-in-out forwards',
                  background: meta.gradient,
                  borderRadius: 999,
                  border: '2px solid #fff7d6',
                  padding: '6px 14px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  boxShadow: '0 8px 30px rgba(0,0,0,0.65)',
                }}
              >
                <AvatarDisplay avatarUrl={entranceEvent.userAvatar} size={34} />
                <div style={{ color: '#fff' }}>
                  <div style={{ fontSize: 12, fontWeight: 900, textShadow: '0 1px 2px rgba(0,0,0,0.6)' }}>
                    {entranceEvent.userName} • Lv.{entranceEvent.userLevel}
                    {entranceEvent.vipLevel > 0 ? ` • VIP${entranceEvent.vipLevel}` : ''}
                  </div>
                  <div style={{ fontSize: 10, fontWeight: 700, opacity: 0.95 }}>{meta.label}</div>
                </div>
              </div>

              {/* Center Stage Cruising Prop / Vehicle + Rotating Floor Speedometer Portal */}
              <div style={{ position: 'relative', width: 250, height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {/* Holographic Stage Floor Pedestal */}
                <div
                  style={{
                    position: 'absolute',
                    bottom: 6,
                    width: 210,
                    height: 210,
                    borderRadius: '50%',
                    border: '4px dashed #38bdf8',
                    boxShadow: '0 0 38px rgba(56,189,248,0.8), inset 0 0 28px rgba(245,194,66,0.45)',
                    background: 'radial-gradient(circle, rgba(56,189,248,0.34) 0%, rgba(168,85,247,0.22) 60%, transparent 72%)',
                    animation: 'haloPedestalSpin 3.2s linear infinite',
                  }}
                />
                <div
                  style={{
                    position: 'relative',
                    zIndex: 2,
                    animation: 'hypercarDriveIn 3.3s cubic-bezier(0.22, 0.85, 0.36, 1) forwards',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                  }}
                >
                  {meta.art ? (
                    <img
                      src={meta.art}
                      alt=""
                      style={{
                        width: 152,
                        height: 98,
                        borderRadius: 22,
                        objectFit: 'cover',
                        border: '2.5px solid #fde047',
                        boxShadow: '0 10px 30px rgba(0,0,0,0.75), 0 0 24px rgba(56,189,248,0.65)',
                      }}
                    />
                  ) : (
                    <AuraIcon name={meta.svgIcon} size={96} />
                  )}
                </div>
              </div>
            </div>
          );
        })()
      ) : null}

      {/* Tier + Level Scaled Gift Stage Animation */}
      {giftEvent ? (
        (() => {
          const tier = giftEvent.tier || 'standard';
          const aura = getLevelAura(giftEvent.senderLevel, giftEvent.senderVip);
          const vis = TIER_VISUAL[tier] || TIER_VISUAL.standard;
          const choreo = resolveGiftChoreography(giftEvent.giftId, vis.animName);
          const isGrand = tier === 'S' || tier === 'SS' || tier === 'A';
          const art = getGiftArtwork(giftEvent.giftId, giftEvent.giftIcon);
          const particleCount = Math.min(34, aura.particleCount + (tier === 'SS' ? 12 : tier === 'S' ? 8 : 4));

          return (
            <div
              key={giftEvent.id}
              className={tier === 'SS' ? 'gift-stage-shake' : ''}
              style={{
                position: 'absolute',
                inset: 0,
                background: aura.bg,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {/* Spinning Conic Starburst Light Rays behind Gift */}
              <div
                className="spin-slow"
                style={{
                  position: 'absolute',
                  width: tier === 'SS' ? 360 : isGrand ? 280 : 210,
                  height: tier === 'SS' ? 360 : isGrand ? 280 : 210,
                  borderRadius: '50%',
                  background: `conic-gradient(from 0deg, transparent 0deg, ${vis.accent}44 20deg, transparent 45deg, ${aura.border}44 90deg, transparent 130deg, ${vis.accent}44 180deg, transparent 225deg, ${aura.border}44 270deg, transparent 320deg)`,
                  filter: 'blur(4px)',
                }}
              />

              {/* Category-Matched Falling Petals / Sparkles / Jet Trails */}
              {Array.from({ length: particleCount }).map((_, idx) => (
                <span
                  key={idx}
                  style={{
                    position: 'absolute',
                    top: -12,
                    left: `${(idx * 37) % 94}%`,
                    display: 'inline-flex',
                    animation: `confettiDrop ${1.5 + ((idx % 5) * 0.35)}s ease-in ${(idx % 7) * 0.08}s forwards`,
                  }}
                >
                  <AuraIcon name={choreo.particlePool[idx % choreo.particlePool.length]} size={tier === 'SS' ? 24 : 18} />
                </span>
              ))}

              {/* Dual Shockwave Halo on A / S / SS */}
              {isGrand ? (
                <>
                  <div
                    style={{
                      position: 'absolute',
                      width: 150,
                      height: 150,
                      borderRadius: '50%',
                      border: `4px solid ${aura.border}`,
                      boxShadow: aura.glow,
                      animation: 'shockwaveRing 1.3s ease-out infinite',
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      width: 110,
                      height: 110,
                      borderRadius: '50%',
                      border: `3px solid ${vis.accent}`,
                      animation: 'shockwaveRing 1.3s ease-out 0.45s infinite',
                    }}
                  />
                </>
              ) : null}

              {/* Main Animated Gift Showcase with Matching Motion Choreography */}
              <div
                style={{
                  position: 'relative',
                  zIndex: 2,
                  animation: `${choreo.anim} ${choreo.duration} cubic-bezier(0.2, 0.85, 0.3, 1) forwards`,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                }}
              >
                {art ? (
                  <div
                    style={{
                      position: 'relative',
                      width: tier === 'SS' ? 156 : 128,
                      height: tier === 'SS' ? 156 : 128,
                      borderRadius: '50%',
                      border: `3.5px solid ${aura.border}`,
                      boxShadow: aura.glow,
                      overflow: 'hidden',
                    }}
                  >
                    <img src={art} alt={giftEvent.giftName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <span
                      style={{
                        position: 'absolute',
                        bottom: 4,
                        right: 4,
                        display: 'inline-flex',
                        filter: 'drop-shadow(0 2px 8px rgba(0,0,0,0.85))',
                      }}
                    >
                      <LuxuryGiftArt giftId={giftEvent.giftId} size={46} />
                    </span>
                  </div>
                ) : (
                  <div
                    style={{
                      filter: `drop-shadow(0 0 28px ${vis.accent})`,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <LuxuryGiftArt
                      giftId={giftEvent.giftId}
                      size={tier === 'SS' ? 124 : tier === 'S' ? 112 : tier === 'A' ? 100 : 90}
                    />
                  </div>
                )}

                <div
                  style={{
                    marginTop: 12,
                    padding: '9px 18px',
                    borderRadius: 18,
                    background: 'linear-gradient(135deg, rgba(17,22,48,0.95), rgba(8,10,24,0.98))',
                    border: `2px solid ${aura.border}`,
                    boxShadow: aura.glow,
                    color: '#fff',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 4 }}>
                    <span
                      style={{
                        background: vis.accent,
                        color: '#111',
                        fontSize: 9,
                        fontWeight: 900,
                        padding: '2px 8px',
                        borderRadius: 999,
                      }}
                    >
                      {vis.label} • {choreo.motifLabel}
                    </span>
                    <span
                      style={{
                        background: 'rgba(255,255,255,0.14)',
                        color: 'var(--gold-light)',
                        fontSize: 9,
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: 999,
                      }}
                    >
                      Lv.{giftEvent.senderLevel} • {aura.title}
                      {giftEvent.senderVip > 0 ? ` • VIP${giftEvent.senderVip}` : ''}
                    </span>
                  </div>

                  <div style={{ fontSize: 13, fontWeight: 900, color: 'var(--gold-light)' }}>
                    {giftEvent.senderName} → {giftEvent.recipientName}
                  </div>
                  <div style={{ fontSize: 11, color: '#6ee7b7', marginTop: 2 }}>
                    Sent {giftEvent.quantity}x {giftEvent.giftName} (+{giftEvent.creatorDiamonds.toLocaleString()} 💎)
                  </div>
                </div>
              </div>
            </div>
          );
        })()
      ) : null}
    </div>
  );
}

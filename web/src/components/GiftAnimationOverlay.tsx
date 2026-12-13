import { useState } from 'react';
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
      particleCount: 28,
      bg: 'radial-gradient(circle, rgba(147,51,234,0.42) 0%, rgba(7,9,22,0.82) 75%)',
    };
  }
  if (vipLevel >= 2 || userLevel >= 10) {
    return {
      title: 'IMPERIAL BARON',
      border: '#f59e0b',
      glow: '0 0 32px rgba(245, 158, 11, 0.9)',
      particleCount: 22,
      bg: 'radial-gradient(circle, rgba(245,158,11,0.32) 0%, rgba(7,9,22,0.74) 78%)',
    };
  }
  if (vipLevel >= 1 || userLevel >= 5) {
    return {
      title: 'ROYAL KNIGHT',
      border: '#34d399',
      glow: '0 0 24px rgba(52, 211, 153, 0.85)',
      particleCount: 16,
      bg: 'radial-gradient(circle, rgba(16,185,129,0.26) 0%, rgba(7,9,22,0.62) 80%)',
    };
  }
  return {
    title: 'EMERALD STAR',
    border: '#e8b948',
    glow: '0 0 16px rgba(232, 185, 72, 0.75)',
    particleCount: 12,
    bg: 'radial-gradient(circle, rgba(245,194,66,0.16) 0%, rgba(7,9,22,0.42) 80%)',
  };
}

const ENTER_META: Record<
  string,
  { label: string; svgIcon: AuraIconName; png: string; isCar?: boolean; gradient: string; aura: string }
> = {
  enter_golden_knight: {
    label: 'Golden Lion Knight Rides In!',
    svgIcon: 'lion',
    png: '/assets/store/enter_golden_knight.png',
    gradient: 'linear-gradient(135deg, #b45309 0%, #f59e0b 55%, #fde047 100%)',
    aura: '#fbbf24',
  },
  enter_hypercar: {
    label: 'Crimson Carbon Hypercar Roars In!',
    svgIcon: 'sportscar',
    png: '/assets/store/enter_hypercar.png',
    isCar: true,
    gradient: 'linear-gradient(135deg, #991b1b 0%, #ef4444 55%, #f59e0b 100%)',
    aura: '#ef4444',
  },
  enter_balloon_car: {
    label: 'Rose Balloon Roadster Arrived!',
    svgIcon: 'sportscar',
    png: '/assets/store/enter_balloon_car.png',
    isCar: true,
    gradient: 'linear-gradient(135deg, #be185d 0%, #f472b6 55%, #60a5fa 100%)',
    aura: '#f472b6',
  },
  enter_fire_bike: {
    label: 'Inferno Superbike Entrance!',
    svgIcon: 'rocket',
    png: '/assets/store/enter_fire_bike.png',
    isCar: true,
    gradient: 'linear-gradient(135deg, #c2410c 0%, #fb923c 55%, #38bdf8 100%)',
    aura: '#fb923c',
  },
  enter_ice_wolf: {
    label: 'Frost Spirit Wolf Appeared!',
    svgIcon: 'tiger',
    png: '/assets/store/enter_ice_wolf.png',
    gradient: 'linear-gradient(135deg, #0369a1 0%, #38bdf8 60%, #e0f2fe 100%)',
    aura: '#38bdf8',
  },
};

const TIER_VISUAL: Record<string, { label: string; animName: string; duration: string; accent: string }> = {
  standard: { label: 'GIFT', animName: 'giftPopIn', duration: '2.5s', accent: '#34d399' },
  B: { label: 'B-TIER SURPRISE', animName: 'giftPopIn', duration: '2.9s', accent: '#60a5fa' },
  A: { label: 'A-TIER SHOWCASE', animName: 'sweepAcross', duration: '3.4s', accent: '#f59e0b' },
  S: { label: 'S-TIER IMPERIAL', animName: 'giftPopIn', duration: '4.0s', accent: '#ec4899' },
  SS: { label: 'SS-TIER SOVEREIGN', animName: 'rocketAscend', duration: '4.6s', accent: '#facc15' },
};

function resolveGiftChoreography(
  giftId: string,
  tierAnim: string
): { anim: string; duration: string; motifLabel: string; particleMode: 'gift_rain' | 'rose_petal_bloom' | 'speed_blaze' | 'royal_shower' } {
  if (['gift_slipper', 'gift_egg_splat', 'gift_water_splash', 'gift_tomato'].includes(giftId)) {
    return {
      anim: giftId === 'gift_slipper' ? 'prankImpact' : 'splatDrop',
      duration: '3.1s',
      motifLabel: giftId === 'gift_slipper' ? 'BOOM! Couture Chappal!' : 'Direct Prank Hit!',
      particleMode: 'gift_rain',
    };
  }
  if (['gift_rose', 'gift_tulip', 'gift_hibiscus', 'gift_sunflower', 'gift_bouquet', 'gift_heart'].includes(giftId)) {
    return {
      anim: 'flowerBloom',
      duration: '3.4s',
      motifLabel: 'Full Screen Blossom!',
      particleMode: 'rose_petal_bloom',
    };
  }
  if (['gift_jet', 'gift_chopper', 'gift_rocket', 'gift_dove', 'gift_butterfly', 'gift_fireworks', 'gift_sparkler', 'gift_balloon'].includes(giftId)) {
    return {
      anim: giftId === 'gift_rocket' ? 'rocketAscend' : 'skyFlyAcross',
      duration: '3.7s',
      motifLabel: 'Sky Spectacular!',
      particleMode: 'gift_rain',
    };
  }
  if (['gift_bike', 'gift_sportscar', 'gift_suv', 'gift_yacht', 'gift_cruiser'].includes(giftId)) {
    return {
      anim: 'hypercarDriveIn',
      duration: '3.8s',
      motifLabel: 'VIP Grand Arrival!',
      particleMode: 'speed_blaze',
    };
  }
  if (['gift_crown', 'gift_palace', 'gift_castle', 'gift_villa', 'gift_gem', 'gift_ring', 'gift_necklace', 'gift_lion', 'gift_tiger', 'gift_peacock', 'gift_trophy', 'gift_medal', 'gift_diya', 'gift_lantern', 'gift_crescent'].includes(giftId)) {
    return {
      anim: 'royalCrownDescend',
      duration: '3.9s',
      motifLabel: 'Imperial Blessing!',
      particleMode: 'royal_shower',
    };
  }
  return {
    anim: tierAnim === 'giftPopIn' ? 'stageBeatPulse' : tierAnim,
    duration: '3.0s',
    motifLabel: 'Stage Celebration!',
    particleMode: 'gift_rain',
  };
}

export function GiftAnimationOverlay({ giftEvent, entranceEvent }: GiftAnimationOverlayProps) {
  const [enterErr, setEnterErr] = useState(false);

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
      {/* Premium Cutout Vehicle / Beast Entrance Animation */}
      {entranceEvent ? (
        (() => {
          const meta = ENTER_META[entranceEvent.enterEffectId] || ENTER_META.enter_hypercar;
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
                padding: '76px 14px 86px',
                background: 'radial-gradient(circle at center, rgba(245,194,66,0.16) 0%, rgba(7,10,20,0.52) 72%, transparent 100%)',
              }}
            >
              {/* Top Entrance Banner */}
              <div
                style={{
                  animation: 'sweepAcross 3.4s ease-in-out forwards',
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

              {/* Isolated Studio Hypercar / Beast Cruising over Rotating Holographic Pedestal */}
              <div style={{ position: 'relative', width: 310, height: 210, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {/* Speed streaks */}
                <div
                  style={{
                    position: 'absolute',
                    inset: '35% 0',
                    background: `linear-gradient(90deg, transparent, ${meta.aura}44, #fde04733, transparent)`,
                    filter: 'blur(12px)',
                    animation: 'sweepAcross 3.4s ease-in-out forwards',
                  }}
                />
                {/* Spinning Halo Floor Ring */}
                <div
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    width: 225,
                    height: 225,
                    borderRadius: '50%',
                    border: `4px dashed ${meta.aura}`,
                    boxShadow: `0 0 42px ${meta.aura}bb, inset 0 0 28px rgba(245,194,66,0.45)`,
                    background: `radial-gradient(circle, ${meta.aura}44 0%, rgba(168,85,247,0.22) 60%, transparent 72%)`,
                    animation: 'haloPedestalSpin 3.0s linear infinite',
                  }}
                />
                <div
                  style={{
                    position: 'relative',
                    zIndex: 2,
                    animation: 'hypercarDriveIn 3.4s cubic-bezier(0.22, 0.85, 0.36, 1) forwards',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {!enterErr ? (
                    <img
                      src={meta.png}
                      alt=""
                      onError={() => setEnterErr(true)}
                      style={{
                        width: meta.isCar ? 275 : 210,
                        height: 'auto',
                        maxHeight: 190,
                        objectFit: 'contain',
                        filter: `drop-shadow(0 14px 26px rgba(0,0,0,0.88)) drop-shadow(0 0 24px ${meta.aura}aa)`,
                      }}
                    />
                  ) : (
                    <AuraIcon name={meta.svgIcon} size={108} />
                  )}
                </div>
              </div>
            </div>
          );
        })()
      ) : null}

      {/* Gift-Matched Full-Screen Studio Artwork Shower & Stage Reveal */}
      {giftEvent ? (
        (() => {
          const tier = giftEvent.tier || 'standard';
          const aura = getLevelAura(giftEvent.senderLevel, giftEvent.senderVip);
          const vis = TIER_VISUAL[tier] || TIER_VISUAL.standard;
          const choreo = resolveGiftChoreography(giftEvent.giftId, vis.animName);
          const isGrand = tier === 'S' || tier === 'SS' || tier === 'A';
          const isVehicle = ['gift_sportscar', 'gift_suv', 'gift_bike', 'gift_yacht', 'gift_cruiser', 'gift_chopper', 'gift_jet'].includes(giftEvent.giftId);
          const particleCount = Math.min(34, aura.particleCount + (tier === 'SS' ? 14 : tier === 'S' ? 8 : 6));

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
              {/* Spinning Conic Starburst Light Rays */}
              <div
                className="spin-slow"
                style={{
                  position: 'absolute',
                  width: tier === 'SS' ? 370 : isGrand ? 300 : 230,
                  height: tier === 'SS' ? 370 : isGrand ? 300 : 230,
                  borderRadius: '50%',
                  background: `conic-gradient(from 0deg, transparent 0deg, ${vis.accent}44 20deg, transparent 45deg, ${aura.border}44 90deg, transparent 130deg, ${vis.accent}44 180deg, transparent 225deg, ${aura.border}44 270deg, transparent 320deg)`,
                  filter: 'blur(5px)',
                }}
              />

              {/* Full-Screen Shower Using the EXACT Real Sent Gemini Gift Artwork */}
              {Array.from({ length: particleCount }).map((_, idx) => {
                const pSize = 28 + ((idx * 9) % 24);
                const leftPct = (idx * 29 + 5) % 92;
                const dur = 1.6 + ((idx % 5) * 0.34);
                const delay = (idx % 8) * 0.09;
                return (
                  <span
                    key={idx}
                    style={{
                      position: 'absolute',
                      top: -36,
                      left: `${leftPct}%`,
                      display: 'inline-flex',
                      animation: `confettiDrop ${dur}s ease-in ${delay}s forwards`,
                    }}
                  >
                    <LuxuryGiftArt
                      giftId={idx % 6 === 5 && choreo.particleMode === 'royal_shower' ? 'gift_gem' : giftEvent.giftId}
                      size={pSize}
                    />
                  </span>
                );
              })}

              {/* Shockwave Halo Rings on A / S / SS */}
              {isGrand ? (
                <>
                  <div
                    style={{
                      position: 'absolute',
                      width: 170,
                      height: 170,
                      borderRadius: '50%',
                      border: `4px solid ${aura.border}`,
                      boxShadow: aura.glow,
                      animation: 'shockwaveRing 1.3s ease-out infinite',
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      width: 120,
                      height: 120,
                      borderRadius: '50%',
                      border: `3px solid ${vis.accent}`,
                      animation: 'shockwaveRing 1.3s ease-out 0.45s infinite',
                    }}
                  />
                </>
              ) : null}

              {/* Center Hero Stage Reveal */}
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
                <div
                  style={{
                    filter: `drop-shadow(0 0 28px ${vis.accent}) drop-shadow(0 12px 24px rgba(0,0,0,0.8))`,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <LuxuryGiftArt
                    giftId={giftEvent.giftId}
                    size={
                      isVehicle
                        ? tier === 'SS'
                          ? 230
                          : 195
                        : tier === 'SS'
                        ? 162
                        : tier === 'S'
                        ? 144
                        : tier === 'A'
                        ? 130
                        : 118
                    }
                  />
                </div>

                <div
                  style={{
                    marginTop: 10,
                    padding: '9px 18px',
                    borderRadius: 18,
                    background: 'linear-gradient(135deg, rgba(46,7,18,0.94), rgba(14,16,32,0.97))',
                    border: `2px solid ${aura.border}`,
                    boxShadow: aura.glow,
                    color: '#fff',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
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

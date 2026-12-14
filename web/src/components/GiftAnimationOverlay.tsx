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
  {
    label: string;
    svgIcon: AuraIconName;
    png: string;
    isCar?: boolean;
    isCarpet?: boolean;
    animName: string;
    gradient: string;
    aura: string;
  }
> = {
  welcome_aura_carpet: {
    label: 'Aura Stage Welcome!',
    svgIcon: 'crown',
    png: '/assets/store/aura_core_emblem.png',
    isCarpet: true,
    animName: 'welcomeCarpetUnroll',
    gradient: 'linear-gradient(135deg, #065f46 0%, #0f766e 50%, #f59e0b 100%)',
    aura: '#34d399',
  },
  enter_butterfly: {
    label: 'Monarch Aura Butterfly Glides In!',
    svgIcon: 'gift_butterfly',
    png: '/assets/store/enter_butterfly.png',
    animName: 'butterflyFlutterIn',
    gradient: 'linear-gradient(135deg, #065f46 0%, #10b981 52%, #fde047 100%)',
    aura: '#34d399',
  },
  enter_royal_chariot: {
    label: 'Golden Winged Chariot Arrives!',
    svgIcon: 'crown',
    png: '/assets/store/enter_royal_chariot.png',
    isCar: true,
    animName: 'chariotGallopIn',
    gradient: 'linear-gradient(135deg, #7f1d1d 0%, #d97706 55%, #fde047 100%)',
    aura: '#f59e0b',
  },
  enter_love_car: {
    label: 'Velvet Love Roadster Cruised In!',
    svgIcon: 'sportscar',
    png: '/assets/store/enter_love_car.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #9d174d 0%, #ec4899 55%, #fde047 100%)',
    aura: '#f472b6',
  },
  enter_neon_phoenix: {
    label: 'Cosmic Aura Phoenix Soars In!',
    svgIcon: 'rocket',
    png: '/assets/store/enter_neon_phoenix.png',
    isCar: true,
    animName: 'phoenixSoarIn',
    gradient: 'linear-gradient(135deg, #581c87 0%, #9333ea 55%, #f59e0b 100%)',
    aura: '#c084fc',
  },
  enter_golden_knight: {
    label: 'Golden Lion Knight Rides In!',
    svgIcon: 'lion',
    png: '/assets/store/enter_golden_knight.png',
    animName: 'chariotGallopIn',
    gradient: 'linear-gradient(135deg, #b45309 0%, #f59e0b 55%, #fde047 100%)',
    aura: '#fbbf24',
  },
  enter_hypercar: {
    label: 'Crimson Carbon Hypercar Roars In!',
    svgIcon: 'sportscar',
    png: '/assets/store/enter_hypercar.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #991b1b 0%, #ef4444 55%, #f59e0b 100%)',
    aura: '#ef4444',
  },
  enter_balloon_car: {
    label: 'Rose Balloon Roadster Arrived!',
    svgIcon: 'sportscar',
    png: '/assets/store/enter_balloon_car.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #be185d 0%, #f472b6 55%, #60a5fa 100%)',
    aura: '#f472b6',
  },
  enter_fire_bike: {
    label: 'Inferno Superbike Entrance!',
    svgIcon: 'rocket',
    png: '/assets/store/enter_fire_bike.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #c2410c 0%, #fb923c 55%, #38bdf8 100%)',
    aura: '#fb923c',
  },
  enter_ice_wolf: {
    label: 'Frost Spirit Wolf Appeared!',
    svgIcon: 'tiger',
    png: '/assets/store/enter_ice_wolf.png',
    animName: 'phoenixSoarIn',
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
  if (giftId === 'gift_kiss') {
    return {
      anim: 'kissBurstFloat',
      duration: '3.5s',
      motifLabel: 'Flying Velvet Kiss!',
      particleMode: 'rose_petal_bloom',
    };
  }
  if (giftId === 'gift_magic_wand') {
    return {
      anim: 'magicOrbitSpin',
      duration: '3.8s',
      motifLabel: 'Arcane Aura Spell!',
      particleMode: 'royal_shower',
    };
  }
  if (giftId === 'gift_lucky_clover') {
    return {
      anim: 'flowerBloom',
      duration: '3.5s',
      motifLabel: 'Fortune Clover Jackpot!',
      particleMode: 'royal_shower',
    };
  }
  if (giftId === 'gift_ferris_wheel') {
    return {
      anim: 'ferrisGlowSpin',
      duration: '4.1s',
      motifLabel: 'Royal Carnival Wheel!',
      particleMode: 'speed_blaze',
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
  const [failedEnterId, setFailedEnterId] = useState('');
  const enterErr = Boolean(entranceEvent && failedEnterId === entranceEvent.id);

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
      {/* Premium Welcome Carpet & VIP Admission Mount Animations */}
      {entranceEvent ? (
        (() => {
          const meta = ENTER_META[entranceEvent.enterEffectId] || ENTER_META.welcome_aura_carpet;
          if (meta.isCarpet) {
            return (
              <div
                key={entranceEvent.id}
                style={{
                  position: 'absolute',
                  top: 76,
                  left: 14,
                  right: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  pointerEvents: 'none',
                }}
              >
                <div
                  style={{
                    animation: 'welcomeCarpetUnroll 2.5s cubic-bezier(0.22, 0.88, 0.32, 1) forwards',
                    background: 'linear-gradient(90deg, rgba(6,78,59,0.92) 0%, rgba(16,185,129,0.88) 48%, rgba(217,119,6,0.92) 100%)',
                    borderRadius: 999,
                    border: '1.5px solid #fde047',
                    boxShadow: '0 8px 26px rgba(16, 185, 129, 0.42)',
                    padding: '6px 14px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 10,
                    maxWidth: '100%',
                  }}
                >
                  <AvatarDisplay avatarUrl={entranceEvent.userAvatar} size={30} />
                  <div style={{ color: '#fff', minWidth: 0 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 900, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      Welcome, {entranceEvent.userName}! • Lv.{entranceEvent.userLevel}
                    </div>
                    <div style={{ fontSize: 9.5, fontWeight: 700, color: '#fef08a' }}>
                      ✨ Stepped onto the Aura Stage
                    </div>
                  </div>
                  <img
                    src={meta.png}
                    alt=""
                    style={{ width: 28, height: 28, objectFit: 'contain', flexShrink: 0 }}
                  />
                </div>
              </div>
            );
          }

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

              {/* Isolated Studio Mount / Winged Butterfly / Chariot over Holographic Pedestal */}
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
                    animation: `${meta.animName} 3.4s cubic-bezier(0.22, 0.85, 0.36, 1) forwards`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {!enterErr ? (
                    <img
                      src={meta.png}
                      alt=""
                      onError={() => setFailedEnterId(entranceEvent.id)}
                      style={{
                        width: meta.isCar ? 265 : 215,
                        height: 'auto',
                        maxHeight: 195,
                        objectFit: 'contain',
                        filter: `drop-shadow(0 14px 26px rgba(0,0,0,0.88)) drop-shadow(0 0 22px ${meta.aura}aa)`,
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

      {/* Recipient-Targeted Studio Artwork Flight + Localized Profile Impact */}
      {giftEvent ? (
        (() => {
          const tier = giftEvent.tier || 'standard';
          const aura = getLevelAura(giftEvent.senderLevel, giftEvent.senderVip);
          const vis = TIER_VISUAL[tier] || TIER_VISUAL.standard;
          const choreo = resolveGiftChoreography(giftEvent.giftId, vis.animName);
          const isGrand = tier === 'S' || tier === 'SS';
          const isMedium = tier === 'A' || isGrand;
          const isVehicle = ['gift_sportscar', 'gift_suv', 'gift_bike', 'gift_yacht', 'gift_cruiser', 'gift_chopper', 'gift_jet'].includes(giftEvent.giftId);

          const sx = giftEvent.sourcePoint?.x ?? 290;
          const sy = giftEvent.sourcePoint?.y ?? 620;
          const tx = giftEvent.targetPoint?.x ?? 195;
          const ty = giftEvent.targetPoint?.y ?? 210;
          const heroSize = isVehicle ? 92 : isGrand ? 84 : 72;
          const swarmCount = Math.min(8, isGrand ? 7 : isMedium ? 5 : 4);
          const labelX = Math.max(115, Math.min(245, tx));

          return (
            <div
              key={giftEvent.id}
              className={tier === 'SS' ? 'gift-stage-shake' : ''}
              style={{
                position: 'absolute',
                inset: 0,
                background: isGrand
                  ? aura.bg
                  : `radial-gradient(circle at ${tx}px ${ty}px, ${vis.accent}2e 0%, rgba(7,10,20,0.22) 48%, transparent 78%)`,
              }}
            >
              {/* Localized Shockwave & Starburst Directly Around Recipient Seat */}
              <div
                style={{
                  position: 'absolute',
                  left: tx,
                  top: ty,
                  width: 1,
                  height: 1,
                  pointerEvents: 'none',
                }}
              >
                <div
                  className="spin-slow"
                  style={{
                    position: 'absolute',
                    left: -76,
                    top: -76,
                    width: 152,
                    height: 152,
                    borderRadius: '50%',
                    background: `conic-gradient(from 0deg, transparent 0deg, ${vis.accent}66 25deg, transparent 55deg, ${aura.border}66 110deg, transparent 150deg, ${vis.accent}66 210deg, transparent 250deg, ${aura.border}66 310deg, transparent 360deg)`,
                    animation: 'targetProfileBurst 2.4s ease-out forwards',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    left: -48,
                    top: -48,
                    width: 96,
                    height: 96,
                    borderRadius: '50%',
                    border: `3.5px solid ${aura.border}`,
                    boxShadow: aura.glow,
                    animation: 'shockwaveRing 1.15s ease-out infinite',
                  }}
                />
                {isMedium ? (
                  <div
                    style={{
                      position: 'absolute',
                      left: -62,
                      top: -62,
                      width: 124,
                      height: 124,
                      borderRadius: '50%',
                      border: `2.5px solid ${vis.accent}`,
                      animation: 'shockwaveRing 1.15s ease-out 0.35s infinite',
                    }}
                  />
                ) : null}

                {/* Floating +Diamonds Pill Rising From Recipient Avatar */}
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: -28,
                    whiteSpace: 'nowrap',
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: 'linear-gradient(135deg, rgba(6,78,59,0.95), rgba(15,23,42,0.95))',
                    border: '1.5px solid #fde047',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.65)',
                    fontSize: 11,
                    fontWeight: 900,
                    color: '#6ee7b7',
                    animation: 'diamondFloatUp 2.6s ease-out 0.45s both',
                  }}
                >
                  +{giftEvent.creatorDiamonds.toLocaleString()} 💎
                </div>
              </div>

              {/* Swarm of Gift Sprites Flying Curved Trajectory Toward Recipient Seat */}
              {Array.from({ length: swarmCount }).map((_, idx) => {
                const angle = ((idx * (360 / swarmCount)) * Math.PI) / 180;
                const radius = 34 + (idx % 2) * 18;
                const ox = Math.round(Math.cos(angle) * radius);
                const oy = Math.round(Math.sin(angle) * radius);
                const pSize = 26 + ((idx * 5) % 12);
                const delay = 0.08 + idx * 0.09;
                return (
                  <div
                    key={idx}
                    style={
                      {
                        position: 'absolute',
                        left: -pSize / 2,
                        top: -pSize / 2,
                        width: pSize,
                        height: pSize,
                        '--gx0': `${sx}px`,
                        '--gy0': `${sy}px`,
                        '--gx1': `${tx}px`,
                        '--gy1': `${ty}px`,
                        '--ox': `${ox}px`,
                        '--oy': `${oy}px`,
                        animation: `giftSwarmFlight 1.95s cubic-bezier(0.22, 0.85, 0.36, 1) ${delay}s both`,
                      } as React.CSSProperties
                    }
                  >
                    <LuxuryGiftArt
                      giftId={idx % 3 === 2 && choreo.particleMode === 'royal_shower' ? 'gift_gem' : giftEvent.giftId}
                      size={pSize}
                    />
                  </div>
                );
              })}

              {/* Primary Hero Gift Flying Straight From Sender -> Recipient Profile */}
              <div
                style={
                  {
                    position: 'absolute',
                    left: -heroSize / 2,
                    top: -heroSize / 2,
                    width: heroSize,
                    height: heroSize,
                    zIndex: 4,
                    '--gx0': `${sx}px`,
                    '--gy0': `${sy}px`,
                    '--gx1': `${tx}px`,
                    '--gy1': `${ty}px`,
                    animation: `giftFlyToTarget ${isGrand ? '2.8s' : '2.35s'} cubic-bezier(0.2, 0.88, 0.32, 1) both`,
                  } as React.CSSProperties
                }
              >
                <LuxuryGiftArt giftId={giftEvent.giftId} size={heroSize} />
              </div>

              {/* Grand S / SS Showcase Hero (Kept for Hypercars, Dragons, Castles) */}
              {isGrand ? (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                  }}
                >
                  <div
                    style={{
                      animation: `${choreo.anim} ${choreo.duration} cubic-bezier(0.2, 0.85, 0.3, 1) forwards`,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <LuxuryGiftArt giftId={giftEvent.giftId} size={isVehicle ? 190 : 148} />
                  </div>
                </div>
              ) : null}

              {/* Crisp Compact Toast Banner Anchored Near Recipient Side */}
              <div
                style={{
                  position: 'absolute',
                  left: labelX,
                  top: Math.min(ty + 54, 480),
                  transform: 'translateX(-50%)',
                  zIndex: 5,
                  padding: '7px 14px',
                  borderRadius: 16,
                  background: 'linear-gradient(135deg, rgba(46,7,18,0.92), rgba(14,16,32,0.96))',
                  border: `1.5px solid ${aura.border}`,
                  boxShadow: aura.glow,
                  color: '#fff',
                  textAlign: 'center',
                  maxWidth: 225,
                  animation: 'giftPopIn 2.5s ease-out both',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, marginBottom: 3, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      background: vis.accent,
                      color: '#111',
                      fontSize: 8.5,
                      fontWeight: 900,
                      padding: '1.5px 7px',
                      borderRadius: 999,
                    }}
                  >
                    {vis.label}
                  </span>
                  <span
                    style={{
                      background: 'rgba(255,255,255,0.14)',
                      color: 'var(--gold-light)',
                      fontSize: 8.5,
                      fontWeight: 800,
                      padding: '1.5px 7px',
                      borderRadius: 999,
                    }}
                  >
                    Lv.{giftEvent.senderLevel}
                    {giftEvent.senderVip > 0 ? ` • VIP${giftEvent.senderVip}` : ''}
                  </span>
                </div>
                <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--gold-light)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {giftEvent.senderName} → {giftEvent.recipientName}
                </div>
                <div style={{ fontSize: 10, color: '#6ee7b7', marginTop: 1 }}>
                  {giftEvent.quantity}x {giftEvent.giftName} (+{giftEvent.creatorDiamonds.toLocaleString()} 💎)
                </div>
              </div>
            </div>
          );
        })()
      ) : null}
    </div>
  );
}

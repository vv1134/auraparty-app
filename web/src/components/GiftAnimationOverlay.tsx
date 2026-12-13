import { EntranceEvent, GiftAnimEvent } from '../types';
import { AvatarDisplay } from './AvatarDisplay';

interface GiftAnimationOverlayProps {
  giftEvent: GiftAnimEvent | null;
  entranceEvent: EntranceEvent | null;
}

function getLevelAura(userLevel: number, vipLevel: number) {
  if (vipLevel >= 4 || userLevel >= 20) {
    return {
      title: 'COSMIC EMPEROR',
      border: '#facc15',
      glow: '0 0 36px rgba(250, 204, 21, 0.95), 0 0 60px rgba(168, 85, 247, 0.75)',
      particleCount: 28,
      bg: 'radial-gradient(circle, rgba(147,51,234,0.38) 0%, rgba(4,33,22,0.82) 72%)',
    };
  }
  if (vipLevel >= 2 || userLevel >= 10) {
    return {
      title: 'IMPERIAL BARON',
      border: '#f59e0b',
      glow: '0 0 28px rgba(245, 158, 11, 0.9)',
      particleCount: 20,
      bg: 'radial-gradient(circle, rgba(245,158,11,0.28) 0%, rgba(4,33,22,0.72) 75%)',
    };
  }
  if (vipLevel >= 1 || userLevel >= 5) {
    return {
      title: 'ROYAL KNIGHT',
      border: '#34d399',
      glow: '0 0 20px rgba(52, 211, 153, 0.85)',
      particleCount: 14,
      bg: 'radial-gradient(circle, rgba(16,185,129,0.24) 0%, rgba(4,33,22,0.6) 78%)',
    };
  }
  return {
    title: 'EMERALD STAR',
    border: '#e8b948',
    glow: '0 0 12px rgba(232, 185, 72, 0.65)',
    particleCount: 8,
    bg: 'transparent',
  };
}

const ENTER_META: Record<string, { label: string; icon: string; gradient: string }> = {
  enter_golden_knight: {
    label: 'Golden Lion Knight Rides In!',
    icon: '🛡️🦁',
    gradient: 'linear-gradient(135deg, #b45309 0%, #f59e0b 55%, #fde047 100%)',
  },
  enter_hypercar: {
    label: 'Carbon Hypercar Roars Into Room!',
    icon: '🏎️💨',
    gradient: 'linear-gradient(135deg, #991b1b 0%, #ef4444 55%, #f59e0b 100%)',
  },
  enter_balloon_car: {
    label: 'Love Balloon Roadster Arrived!',
    icon: '🎈🚘',
    gradient: 'linear-gradient(135deg, #be185d 0%, #f472b6 55%, #60a5fa 100%)',
  },
  enter_fire_bike: {
    label: 'Inferno Superbike Entrance!',
    icon: '🏍️🔥',
    gradient: 'linear-gradient(135deg, #c2410c 0%, #fb923c 55%, #38bdf8 100%)',
  },
  enter_ice_wolf: {
    label: 'Frost Spirit Wolf Appeared!',
    icon: '🐺❄️',
    gradient: 'linear-gradient(135deg, #0369a1 0%, #38bdf8 60%, #e0f2fe 100%)',
  },
};

const TIER_VISUAL: Record<string, { label: string; animName: string; duration: string; accent: string }> = {
  standard: { label: 'GIFT', animName: 'giftPopIn', duration: '2.1s', accent: '#34d399' },
  B: { label: 'B-TIER SURPRISE', animName: 'giftPopIn', duration: '2.6s', accent: '#60a5fa' },
  A: { label: 'A-TIER SHOWCASE', animName: 'sweepAcross', duration: '3.2s', accent: '#f59e0b' },
  S: { label: 'S-TIER IMPERIAL', animName: 'giftPopIn', duration: '3.8s', accent: '#ec4899' },
  SS: { label: 'SS-TIER SOVEREIGN', animName: 'rocketAscend', duration: '4.4s', accent: '#facc15' },
};

export function GiftAnimationOverlay({ giftEvent, entranceEvent }: GiftAnimationOverlayProps) {
  const particles = ['✨', '🪙', '💎', '🌟', '🎉', '👑'];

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
      {/* Room Entrance Banner / Ride-In Effect (Screenshot #8) */}
      {entranceEvent ? (
        <div
          key={entranceEvent.id}
          style={{
            position: 'absolute',
            top: 96,
            left: 16,
            right: 16,
            display: 'flex',
            justifyContent: 'center',
            animation: 'sweepAcross 3.2s ease-in-out forwards',
          }}
        >
          <div
            style={{
              background:
                ENTER_META[entranceEvent.enterEffectId]?.gradient || ENTER_META.enter_fire_bike.gradient,
              borderRadius: 999,
              border: '2px solid #fff7d6',
              padding: '7px 14px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              boxShadow: '0 8px 28px rgba(0,0,0,0.55)',
            }}
          >
            <AvatarDisplay avatarUrl={entranceEvent.userAvatar} size={32} />
            <div style={{ color: '#fff' }}>
              <div style={{ fontSize: 12, fontWeight: 900, textShadow: '0 1px 2px rgba(0,0,0,0.6)' }}>
                {entranceEvent.userName} • Lv.{entranceEvent.userLevel}
                {entranceEvent.vipLevel > 0 ? ` • VIP${entranceEvent.vipLevel}` : ''}
              </div>
              <div style={{ fontSize: 10, fontWeight: 700, opacity: 0.95 }}>
                {ENTER_META[entranceEvent.enterEffectId]?.label || 'Entered with VIP Aura!'}
              </div>
            </div>
            <span style={{ fontSize: 22 }}>
              {ENTER_META[entranceEvent.enterEffectId]?.icon || '✨'}
            </span>
          </div>
        </div>
      ) : null}

      {/* Tier + Level Scaled Gift Stage Animation */}
      {giftEvent ? (
        (() => {
          const tier = giftEvent.tier || 'standard';
          const aura = getLevelAura(giftEvent.senderLevel, giftEvent.senderVip);
          const vis = TIER_VISUAL[tier] || TIER_VISUAL.standard;
          const isGrand = tier === 'S' || tier === 'SS' || tier === 'A';
          const particleCount = Math.min(34, aura.particleCount + (tier === 'SS' ? 12 : tier === 'S' ? 8 : 2));

          return (
            <div
              key={giftEvent.id}
              className={tier === 'SS' ? 'gift-stage-shake' : ''}
              style={{
                position: 'absolute',
                inset: 0,
                background: isGrand ? aura.bg : 'transparent',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {/* Falling sparkles scaled by Sender Level + Gift Tier */}
              {Array.from({ length: particleCount }).map((_, idx) => (
                <span
                  key={idx}
                  style={{
                    position: 'absolute',
                    top: -10,
                    left: `${(idx * 37) % 94}%`,
                    fontSize: tier === 'SS' ? 22 : 16,
                    animation: `confettiDrop ${1.5 + ((idx % 5) * 0.35)}s ease-in ${(idx % 7) * 0.08}s forwards`,
                  }}
                >
                  {particles[idx % particles.length]}
                </span>
              ))}

              {/* Expanding Shockwave Halo on A / S / SS */}
              {isGrand ? (
                <div
                  style={{
                    position: 'absolute',
                    width: 150,
                    height: 150,
                    borderRadius: '50%',
                    border: `4px solid ${aura.border}`,
                    boxShadow: aura.glow,
                    animation: 'shockwaveRing 1.4s ease-out infinite',
                  }}
                />
              ) : null}

              {/* Main Animated Gift Showcase */}
              <div
                style={{
                  animation: `${vis.animName} ${vis.duration} cubic-bezier(0.2, 0.85, 0.3, 1) forwards`,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                }}
              >
                <div
                  style={{
                    fontSize: tier === 'SS' ? 92 : tier === 'S' ? 78 : tier === 'A' ? 68 : 54,
                    filter: `drop-shadow(0 0 22px ${vis.accent})`,
                    lineHeight: 1.05,
                  }}
                >
                  {giftEvent.giftIcon}
                </div>

                <div
                  style={{
                    marginTop: 10,
                    padding: '8px 16px',
                    borderRadius: 18,
                    background: 'linear-gradient(135deg, rgba(11,48,33,0.94), rgba(4,24,16,0.96))',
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
                        padding: '2px 7px',
                        borderRadius: 999,
                      }}
                    >
                      {vis.label}
                    </span>
                    <span
                      style={{
                        background: 'rgba(255,255,255,0.14)',
                        color: 'var(--gold-light)',
                        fontSize: 9,
                        fontWeight: 800,
                        padding: '2px 7px',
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
                  <div style={{ fontSize: 11, color: '#a6dec1', marginTop: 2 }}>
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

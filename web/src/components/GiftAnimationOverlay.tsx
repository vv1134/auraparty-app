import { useEffect, useRef, useState } from 'react';
import { EntranceEvent, GiftAnimEvent } from '../types';
import { AvatarDisplay } from './AvatarDisplay';
import { formatUserLevelBadge, VipName } from './VipName';
import { AuraIcon, AuraIconName } from './icons/AuraSvgIcons';
import { LuxuryGiftArt } from './gifts/LuxuryGiftArt';
import { isVideoEntranceEffect } from '../utils/sheruUtils';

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

interface WheelSpec {
  cxPct: number;
  cyPct: number;
  sizePct: number;
}

interface EnterVisualMeta {
  label: string;
  svgIcon: AuraIconName;
  png: string;
  rimPng?: string;
  isCar?: boolean;
  isCarpet?: boolean;
  animName: string;
  gradient: string;
  aura: string;
  flameColor?: string;
  beamColor?: string;
  rearWheel?: WheelSpec;
  frontWheel?: WheelSpec;
  cockpit?: { cxPct: number; cyPct: number };
}

const ENTER_META: Record<string, EnterVisualMeta> = {
  welcome_aura_carpet: {
    label: 'Aura Stage Welcome!',
    svgIcon: 'crown',
    png: '/assets/store/aura_core_emblem.png',
    isCarpet: true,
    animName: 'welcomeCarpetUnroll',
    gradient: 'linear-gradient(135deg, #065f46 0%, #0f766e 50%, #f59e0b 100%)',
    aura: '#34d399',
  },
  vip_enter_1: {
    label: 'VIP 1 Bronze Vintage Roadster Arrives!',
    svgIcon: 'sportscar',
    png: '/assets/store/vip_enter_1.png',
    rimPng: '/assets/store/vip_enter_1_rim.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #78350f 0%, #d97706 55%, #fef08a 100%)',
    aura: '#f59e0b',
    flameColor: '#fb923c',
    beamColor: '#fef08a',
    rearWheel: { cxPct: 24, cyPct: 68.8, sizePct: 13.8 },
    frontWheel: { cxPct: 85.8, cyPct: 68.8, sizePct: 13.8 },
    cockpit: { cxPct: 39, cyPct: 14 },
  },
  vip_enter_2: {
    label: 'VIP 2 Silver Turbo Spyder Roars In!',
    svgIcon: 'sportscar',
    png: '/assets/store/vip_enter_2.png',
    rimPng: '/assets/store/vip_enter_2_rim.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #334155 0%, #94a3b8 55%, #38bdf8 100%)',
    aura: '#bae6fd',
    flameColor: '#38bdf8',
    beamColor: '#e0f2fe',
    rearWheel: { cxPct: 17.7, cyPct: 64.1, sizePct: 13.7 },
    frontWheel: { cxPct: 78.3, cyPct: 66.2, sizePct: 13.7 },
    cockpit: { cxPct: 49, cyPct: 8 },
  },
  vip_enter_3: {
    label: 'VIP 3 Emerald GT Convertible Cruises In!',
    svgIcon: 'sportscar',
    png: '/assets/store/vip_enter_3.png',
    rimPng: '/assets/store/vip_enter_3_rim.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #064e3b 0%, #10b981 55%, #fde047 100%)',
    aura: '#34d399',
    flameColor: '#6ee7b7',
    beamColor: '#fef08a',
    rearWheel: { cxPct: 21.7, cyPct: 69.9, sizePct: 13.1 },
    frontWheel: { cxPct: 83.1, cyPct: 69.9, sizePct: 13.1 },
    cockpit: { cxPct: 40, cyPct: 11 },
  },
  vip_enter_4: {
    label: 'VIP 4 Sapphire Hyper-Speedster Blazes In!',
    svgIcon: 'sportscar',
    png: '/assets/store/vip_enter_4.png',
    rimPng: '/assets/store/vip_enter_4_rim.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 55%, #38bdf8 100%)',
    aura: '#38bdf8',
    flameColor: '#38bdf8',
    beamColor: '#7dd3fc',
    rearWheel: { cxPct: 18.7, cyPct: 65.7, sizePct: 13.7 },
    frontWheel: { cxPct: 78.8, cyPct: 65, sizePct: 13.7 },
    cockpit: { cxPct: 48, cyPct: 9 },
  },
  vip_enter_5: {
    label: 'VIP 5 Amethyst Phoenix Roadster Arrives!',
    svgIcon: 'sportscar',
    png: '/assets/store/vip_enter_5.png',
    rimPng: '/assets/store/vip_enter_5_rim.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #581c87 0%, #9333ea 55%, #facc15 100%)',
    aura: '#c084fc',
    flameColor: '#e879f9',
    beamColor: '#fde047',
    rearWheel: { cxPct: 17.3, cyPct: 63.4, sizePct: 13.3 },
    frontWheel: { cxPct: 77.7, cyPct: 65.7, sizePct: 13.3 },
    cockpit: { cxPct: 48, cyPct: 10 },
  },
  vip_enter_6: {
    label: 'VIP 6 Ruby Carbon Formula Streaks In!',
    svgIcon: 'sportscar',
    png: '/assets/store/vip_enter_6.png',
    rimPng: '/assets/store/vip_enter_6_rim.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #881337 0%, #e11d48 55%, #fb923c 100%)',
    aura: '#fb7185',
    flameColor: '#f97316',
    beamColor: '#fde047',
    rearWheel: { cxPct: 16.9, cyPct: 65.2, sizePct: 12.7 },
    frontWheel: { cxPct: 77.5, cyPct: 65.2, sizePct: 12.7 },
    cockpit: { cxPct: 45, cyPct: 11 },
  },
  vip_enter_7: {
    label: 'VIP 7 Platinum Landaulet Limousine Arrived!',
    svgIcon: 'sportscar',
    png: '/assets/store/vip_enter_7.png',
    rimPng: '/assets/store/vip_enter_7_rim.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #475569 0%, #cbd5e1 55%, #38bdf8 100%)',
    aura: '#e2e8f0',
    flameColor: '#67e8f9',
    beamColor: '#ffffff',
    rearWheel: { cxPct: 22.1, cyPct: 69.7, sizePct: 12.7 },
    frontWheel: { cxPct: 85.2, cyPct: 70.4, sizePct: 12.7 },
    cockpit: { cxPct: 29, cyPct: 11 },
  },
  vip_enter_8: {
    label: 'VIP 8 24K Solid Gold Convertible Shines In!',
    svgIcon: 'crown',
    png: '/assets/store/vip_enter_8.png',
    rimPng: '/assets/store/vip_enter_8_rim.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #92400e 0%, #f59e0b 55%, #fef08a 100%)',
    aura: '#facc15',
    flameColor: '#f59e0b',
    beamColor: '#fef9c3',
    rearWheel: { cxPct: 22.3, cyPct: 67.3, sizePct: 13.7 },
    frontWheel: { cxPct: 83.3, cyPct: 67.3, sizePct: 13.7 },
    cockpit: { cxPct: 45, cyPct: 12 },
  },
  vip_enter_9: {
    label: 'VIP 9 Imperial Crimson Maharaja GT Arrives!',
    svgIcon: 'crown',
    png: '/assets/store/vip_enter_9.png',
    rimPng: '/assets/store/vip_enter_9_rim.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #7f1d1d 0%, #be123c 55%, #fde047 100%)',
    aura: '#fb7185',
    flameColor: '#fde047',
    beamColor: '#fef08a',
    rearWheel: { cxPct: 19.9, cyPct: 69.2, sizePct: 14 },
    frontWheel: { cxPct: 81.6, cyPct: 66.4, sizePct: 14 },
    cockpit: { cxPct: 44, cyPct: 11 },
  },
  vip_enter_10: {
    label: 'VIP 10 Supreme Holographic Hypercar Enters!',
    svgIcon: 'crown',
    png: '/assets/store/vip_enter_10.png',
    rimPng: '/assets/store/vip_enter_10_rim.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #0e7490 0%, #9333ea 52%, #fde047 100%)',
    aura: '#22d3ee',
    flameColor: '#67e8f9',
    beamColor: '#e0f2fe',
    rearWheel: { cxPct: 18, cyPct: 66.9, sizePct: 13.4 },
    frontWheel: { cxPct: 78.8, cyPct: 66.9, sizePct: 13.4 },
    cockpit: { cxPct: 46, cyPct: 8 },
  },
  vip_enter_super_admin: {
    label: 'OVERLORD Twin-Dragon Obsidian Supercar Arrives!',
    svgIcon: 'lion',
    png: '/assets/store/vip_enter_super_admin.png',
    rimPng: '/assets/store/vip_enter_super_admin_rim.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #064e3b 0%, #581c87 52%, #f59e0b 100%)',
    aura: '#34d399',
    flameColor: '#a855f7',
    beamColor: '#6ee7b7',
    rearWheel: { cxPct: 19, cyPct: 69.7, sizePct: 13.4 },
    frontWheel: { cxPct: 80, cyPct: 70.3, sizePct: 13.4 },
    cockpit: { cxPct: 42, cyPct: 10 },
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
    flameColor: '#fbbf24',
    beamColor: '#fef08a',
  },
  enter_love_car: {
    label: 'Velvet Love Roadster Cruised In!',
    svgIcon: 'sportscar',
    png: '/assets/store/enter_love_car.png',
    rimPng: '/assets/store/vip_wheel_gold.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #9d174d 0%, #ec4899 55%, #fde047 100%)',
    aura: '#f472b6',
    flameColor: '#f472b6',
    beamColor: '#fbcfe8',
    cockpit: { cxPct: 46, cyPct: 14 },
  },
  enter_neon_phoenix: {
    label: 'Cosmic Aura Phoenix Soars In!',
    svgIcon: 'rocket',
    png: '/assets/store/enter_neon_phoenix.png',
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
    rimPng: '/assets/store/vip_wheel_gold.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #991b1b 0%, #ef4444 55%, #f59e0b 100%)',
    aura: '#ef4444',
    flameColor: '#f97316',
    beamColor: '#fef08a',
    cockpit: { cxPct: 48, cyPct: 16 },
  },
  enter_balloon_car: {
    label: 'Rose Balloon Roadster Arrived!',
    svgIcon: 'sportscar',
    png: '/assets/store/enter_balloon_car.png',
    rimPng: '/assets/store/vip_wheel_gold.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #be185d 0%, #f472b6 55%, #60a5fa 100%)',
    aura: '#f472b6',
    flameColor: '#f472b6',
    beamColor: '#e0f2fe',
    cockpit: { cxPct: 45, cyPct: 14 },
  },
  enter_fire_bike: {
    label: 'Inferno Superbike Entrance!',
    svgIcon: 'rocket',
    png: '/assets/store/enter_fire_bike.png',
    rimPng: '/assets/store/vip_wheel_gold.png',
    isCar: true,
    animName: 'hypercarDriveIn',
    gradient: 'linear-gradient(135deg, #c2410c 0%, #fb923c 55%, #38bdf8 100%)',
    aura: '#fb923c',
    flameColor: '#fb923c',
    beamColor: '#7dd3fc',
    cockpit: { cxPct: 44, cyPct: 12 },
  },
  enter_ice_wolf: {
    label: 'Frost Spirit Wolf Appeared!',
    svgIcon: 'tiger',
    png: '/assets/store/enter_ice_wolf.png',
    animName: 'phoenixSoarIn',
    gradient: 'linear-gradient(135deg, #0369a1 0%, #38bdf8 60%, #e0f2fe 100%)',
    aura: '#38bdf8',
  },
  enter_pegasus_chariot: {
    label: 'White Pegasus Sky Chariot Descends!',
    svgIcon: 'crown',
    png: '/assets/store/enter_pegasus_chariot.png',
    animName: 'chariotGallopIn',
    gradient: 'linear-gradient(135deg, #be185d 0%, #f472b6 45%, #fde047 100%)',
    aura: '#f472b6',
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
  if (giftId === 'gift_pk_gloves') {
    return {
      anim: 'prankImpact',
      duration: '3.4s',
      motifLabel: 'KNOCKOUT PK STRIKE!',
      particleMode: 'speed_blaze',
    };
  }
  if (giftId === 'gift_pegasus_wings') {
    return {
      anim: 'flowerBloom',
      duration: '4.1s',
      motifLabel: 'Celestial Pegasus Ascension!',
      particleMode: 'rose_petal_bloom',
    };
  }
  if (giftId === 'gift_golden_dragon' || giftId === 'gift_treasure_chest' || giftId === 'gift_yari_treasure' || giftId === 'gift_yari_money_tree') {
    return {
      anim: 'royalCrownDescend',
      duration: giftId === 'gift_golden_dragon' ? '4.8s' : '4.2s',
      motifLabel: giftId === 'gift_golden_dragon' ? 'GOLDEN DRAGON THUNDER!' : giftId === 'gift_yari_money_tree' ? 'YARI MONEY TREE JACKPOT!' : 'ROYAL TREASURE JACKPOT!',
      particleMode: 'royal_shower',
    };
  }
  if (giftId === 'gift_yari_cp_ring') {
    return {
      anim: 'flowerBloom',
      duration: '4.4s',
      motifLabel: 'YARI ETERNAL CP RING!',
      particleMode: 'rose_petal_bloom',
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

const YARI_GIFT_VIDEO_MAP: Record<string, string> = {
  gift_yari_red_bag: '/assets/yari/effects/money_open_1.mp4',
  gift_yari_lucky_bag: '/assets/yari/effects/money_open_2.mp4',
  gift_yari_gift_box: '/assets/yari/effects/money_open_3.mp4',
  gift_yari_treasure: '/assets/yari/effects/treasure_open_3.mp4',
  gift_yari_cp_ring: '/assets/yari/effects/bg_cpring_dialog.mp4',
  gift_yari_money_tree: '/assets/yari/effects/money_tree_level_3.mp4',
};

interface VideoStageFxProps {
  activeKey: string;
  targetX: number;
  targetY: number;
  palette: string[];
  lightning?: boolean;
  intense?: boolean;
}

/**
 * 60fps HTML5 Canvas video-stage VFX engine adding firework bursts, rotating aurora rays,
 * rising gold coins/petals, and lightning bolts whenever a gift or VIP ride enters the stage.
 */
function VideoStageCanvas({ activeKey, targetX, targetY, palette, lightning, intense }: VideoStageFxProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paletteKey = palette.join(',');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const parent = canvas.parentElement;
    const w = parent?.clientWidth || 390;
    const h = parent?.clientHeight || 760;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    type Spark = {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      alpha: number;
      decay: number;
      color: string;
      kind: 'spark' | 'ribbon' | 'coin';
      rot: number;
      vrot: number;
    };

    const sparks: Spark[] = [];
    const spawnBurst = (cx: number, cy: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const speed = (intense ? 2.4 : 1.7) + Math.random() * (intense ? 5.2 : 3.5);
        const kind = i % 5 === 0 ? 'coin' : i % 3 === 0 ? 'ribbon' : 'spark';
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed - 0.8,
          size: kind === 'coin' ? 4.5 + Math.random() * 2.5 : 2.4 + Math.random() * 3.6,
          alpha: 0.95,
          decay: 0.011 + Math.random() * 0.012,
          color: palette[i % palette.length],
          kind,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.18,
        });
      }
    };

    spawnBurst(targetX, targetY, intense ? 56 : 34);
    let burstTick = 0;
    let frame = 0;
    let rafId = 0;

    const render = () => {
      frame += 1;
      burstTick += 1;
      ctx.clearRect(0, 0, w, h);

      // Rotating celebration spotlight rays around target/stage center
      ctx.save();
      ctx.translate(targetX, targetY);
      ctx.rotate(frame * 0.012);
      const rayCount = intense ? 12 : 8;
      for (let r = 0; r < rayCount; r++) {
        ctx.rotate((Math.PI * 2) / rayCount);
        const grad = ctx.createLinearGradient(0, 0, 0, -Math.max(w, h) * 0.65);
        grad.addColorStop(0, `${palette[r % palette.length]}38`);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-6, 0);
        ctx.lineTo(6, 0);
        ctx.lineTo(28, -Math.max(w, h) * 0.6);
        ctx.lineTo(-28, -Math.max(w, h) * 0.6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Secondary colorful firework pops across the stage
      if (burstTick === 24 || (intense && burstTick % 42 === 0 && frame < 200)) {
        spawnBurst(w * (0.2 + Math.random() * 0.6), h * (0.18 + Math.random() * 0.32), intense ? 36 : 24);
      }

      // Electric golden/cyan lightning arcs for Masti Dragon & PK Gloves
      if (lightning && frame % 16 < 5) {
        ctx.save();
        ctx.strokeStyle = frame % 2 === 0 ? '#fde047' : '#38bdf8';
        ctx.lineWidth = 2.4;
        ctx.shadowColor = '#fde047';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        let lx = w * (0.2 + Math.random() * 0.6);
        let ly = 24;
        ctx.moveTo(lx, ly);
        while (ly < targetY + 40) {
          lx += (Math.random() - 0.5) * 44;
          ly += 24 + Math.random() * 28;
          ctx.lineTo(lx, ly);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Particle integration & draw
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.kind === 'coin' ? 0.08 : 0.05;
        p.vx *= 0.988;
        p.rot += p.vrot;
        p.alpha -= p.decay;
        if (p.alpha <= 0.02 || p.y > h + 20) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
        if (p.kind === 'coin') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'ribbon') {
          ctx.fillRect(-p.size * 1.4, -p.size * 0.45, p.size * 2.8, p.size * 0.9);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (frame < 260) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeKey, targetX, targetY, intense, lightning, paletteKey]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    />
  );
}

export function GiftAnimationOverlay({ giftEvent, entranceEvent: rawEntranceEvent }: GiftAnimationOverlayProps) {
  const [failedEnterId, setFailedEnterId] = useState('');
  const entranceEvent =
    rawEntranceEvent && !isVideoEntranceEffect(rawEntranceEvent.enterEffectId) ? rawEntranceEvent : null;
  const enterErr = Boolean(entranceEvent && failedEnterId === entranceEvent.id);

  const stageKey = giftEvent?.id || entranceEvent?.id || '';
  const stagePalette = giftEvent
    ? ['gift_pegasus_wings', 'gift_rose', 'gift_kiss'].includes(giftEvent.giftId)
      ? ['#f472b6', '#fde047', '#ffffff', '#c084fc']
      : ['gift_golden_dragon', 'gift_treasure_chest', 'gift_pk_gloves'].includes(giftEvent.giftId)
      ? ['#fde047', '#f97316', '#38bdf8', '#10b981']
      : ['#facc15', '#34d399', '#f472b6', '#38bdf8']
    : ['#fde047', '#34d399', '#60a5fa', '#f472b6'];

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
      {stageKey ? (
        <VideoStageCanvas
          activeKey={stageKey}
          targetX={giftEvent?.targetPoint?.x ?? 195}
          targetY={giftEvent?.targetPoint?.y ?? 260}
          palette={stagePalette}
          lightning={
            Boolean(giftEvent && ['gift_golden_dragon', 'gift_pk_gloves', 'gift_treasure_chest'].includes(giftEvent.giftId)) ||
            giftEvent?.tier === 'SS'
          }
          intense={Boolean(
            (giftEvent && (giftEvent.tier === 'S' || giftEvent.tier === 'SS' || giftEvent.giftId.startsWith('gift_masti') || ['gift_golden_dragon', 'gift_pegasus_wings', 'gift_treasure_chest', 'gift_pk_gloves'].includes(giftEvent.giftId))) ||
              entranceEvent
          )}
        />
      ) : null}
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
                      Welcome, {entranceEvent.userName}! • {formatUserLevelBadge(entranceEvent.userLevel, entranceEvent.role)}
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
                  <div style={{ fontSize: 12, fontWeight: 900, textShadow: '0 1px 2px rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <VipName name={entranceEvent.userName} vipLevel={entranceEvent.vipLevel} role={entranceEvent.role} showBadge />
                    <span>• {formatUserLevelBadge(entranceEvent.userLevel, entranceEvent.role)}</span>
                    {entranceEvent.vipLevel > 0 ? <span>• VIP{entranceEvent.vipLevel}</span> : null}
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
                    meta.isCar ? (
                      <div
                        style={{
                          position: 'relative',
                          width: 295,
                          animation: 'vehicleSuspension 0.42s ease-in-out infinite',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {/* Neon Asphalt Underglow Strip */}
                        <div
                          style={{
                            position: 'absolute',
                            bottom: -4,
                            left: '14%',
                            right: '14%',
                            height: 12,
                            borderRadius: '50%',
                            background: `radial-gradient(ellipse at center, ${meta.aura}cc 0%, transparent 72%)`,
                            filter: 'blur(5px)',
                            pointerEvents: 'none',
                          }}
                        />

                        {/* Blazing Turbo Exhaust Flame Jet */}
                        <div
                          style={{
                            position: 'absolute',
                            left: -34,
                            bottom: '16%',
                            width: 48,
                            height: 18,
                            borderRadius: '999px 0 0 999px',
                            background: `linear-gradient(90deg, transparent 0%, ${meta.flameColor || meta.aura}cc 48%, #ffffff 96%)`,
                            filter: `blur(1.5px) drop-shadow(0 0 10px ${meta.flameColor || meta.aura})`,
                            transformOrigin: 'right center',
                            animation: 'exhaustFlameJet 0.16s ease-in-out infinite',
                            pointerEvents: 'none',
                            zIndex: 1,
                          }}
                        />

                        {/* Sweeping Volumetric Headlight Beam */}
                        <div
                          style={{
                            position: 'absolute',
                            right: -54,
                            bottom: '22%',
                            width: 68,
                            height: 36,
                            clipPath: 'polygon(0% 38%, 100% 0%, 100% 100%, 0% 62%)',
                            background: `linear-gradient(90deg, ${meta.beamColor || '#fef08a'}aa 0%, transparent 95%)`,
                            filter: 'blur(3px)',
                            transformOrigin: 'left center',
                            animation: 'headlightBeamPulse 0.9s ease-in-out infinite',
                            pointerEvents: 'none',
                            zIndex: 1,
                          }}
                        />

                        {/* Seated VIP Rider Inside Open Cockpit */}
                        {meta.cockpit ? (
                          <div
                            style={{
                              position: 'absolute',
                              left: `${meta.cockpit.cxPct}%`,
                              top: `${meta.cockpit.cyPct}%`,
                              transform: 'translate(-50%, -46%)',
                              zIndex: 1,
                              pointerEvents: 'none',
                              filter: `drop-shadow(0 3px 10px ${meta.aura})`,
                            }}
                          >
                            <AvatarDisplay
                              avatarUrl={entranceEvent.userAvatar}
                              size={36}
                              reserveFrameSpace={false}
                              frameId={
                                entranceEvent.equippedFrame ||
                                (entranceEvent.role === 'super_admin'
                                  ? 'vip_frame_super_admin'
                                  : entranceEvent.vipLevel > 0
                                  ? `vip_frame_${Math.min(10, entranceEvent.vipLevel)}`
                                  : undefined)
                              }
                            />
                          </div>
                        ) : null}

                        {/* Vehicle Body Sprite */}
                        <img
                          src={meta.png}
                          alt=""
                          onError={() => setFailedEnterId(entranceEvent.id)}
                          style={{
                            position: 'relative',
                            zIndex: 2,
                            width: '100%',
                            height: 'auto',
                            objectFit: 'contain',
                            filter: `drop-shadow(0 12px 22px rgba(0,0,0,0.88)) drop-shadow(0 0 18px ${meta.aura}88)`,
                          }}
                        />

                        {/* Dual 60fps Spinning Factory Alloy Wheel Hubs */}
                        {meta.rimPng && meta.rearWheel ? (
                          <img
                            src={meta.rimPng}
                            alt=""
                            style={{
                              position: 'absolute',
                              left: `${meta.rearWheel.cxPct}%`,
                              top: `${meta.rearWheel.cyPct}%`,
                              width: `${meta.rearWheel.sizePct}%`,
                              aspectRatio: '1 / 1',
                              borderRadius: '50%',
                              pointerEvents: 'none',
                              zIndex: 3,
                              animation: 'wheelSpinFast 0.34s linear infinite',
                            }}
                          />
                        ) : null}
                        {meta.rimPng && meta.frontWheel ? (
                          <img
                            src={meta.rimPng}
                            alt=""
                            style={{
                              position: 'absolute',
                              left: `${meta.frontWheel.cxPct}%`,
                              top: `${meta.frontWheel.cyPct}%`,
                              width: `${meta.frontWheel.sizePct}%`,
                              aspectRatio: '1 / 1',
                              borderRadius: '50%',
                              pointerEvents: 'none',
                              zIndex: 3,
                              animation: 'wheelSpinFast 0.34s linear infinite',
                            }}
                          />
                        ) : null}
                      </div>
                    ) : (
                      <img
                        src={meta.png}
                        alt=""
                        onError={() => setFailedEnterId(entranceEvent.id)}
                        style={{
                          width: 215,
                          height: 'auto',
                          maxHeight: 195,
                          objectFit: 'contain',
                          filter: `drop-shadow(0 14px 26px rgba(0,0,0,0.88)) drop-shadow(0 0 22px ${meta.aura}aa)`,
                        }}
                      />
                    )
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

              {/* Yari Extracted MP4 Effect Layer (blended transparently over the stage) */}
              {YARI_GIFT_VIDEO_MAP[giftEvent.giftId] ? (
                <video
                  src={YARI_GIFT_VIDEO_MAP[giftEvent.giftId]}
                  autoPlay
                  muted
                  playsInline
                  style={{
                    position: 'absolute',
                    inset: '10% 4%',
                    width: '92%',
                    height: '78%',
                    objectFit: 'contain',
                    mixBlendMode: 'screen',
                    opacity: 0.94,
                    pointerEvents: 'none',
                    zIndex: 3,
                  }}
                />
              ) : null}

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
                  <VipName name={giftEvent.senderName} vipLevel={giftEvent.senderVip} /> → {giftEvent.recipientName}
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

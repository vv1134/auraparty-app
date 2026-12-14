const SOUND_KEY = 'auraparty_sound_enabled';
const EFFECTS_KEY = 'auraparty_effects_enabled';
const NOTIFY_PREF_KEY = 'auraparty_notify_prefs';

let sharedAudioCtx: AudioContext | null = null;
let ambientAudio: HTMLAudioElement | null = null;
let musicPlaying = false;
let audioUnlockInstalled = false;

function installAudioUnlock() {
  if (audioUnlockInstalled || typeof window === 'undefined') return;
  audioUnlockInstalled = true;
  const unlock = () => {
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (Ctx && !sharedAudioCtx) {
        sharedAudioCtx = new Ctx();
      }
      if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
        sharedAudioCtx.resume().catch(() => {});
      }
    } catch {
      // Ignore outside WebAudio contexts
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

if (typeof window !== 'undefined') {
  installAudioUnlock();
}

function getCtx(): AudioContext | null {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function isSoundEnabled(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage ? localStorage.getItem(SOUND_KEY) !== 'false' : true;
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean) {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      localStorage.setItem(SOUND_KEY, enabled ? 'true' : 'false');
    }
  } catch {
    // Ignore storage quota / security errors
  }
  if (!enabled && ambientAudio) {
    ambientAudio.pause();
    musicPlaying = false;
  }
}

export function isEffectsEnabled(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage ? localStorage.getItem(EFFECTS_KEY) !== 'false' : true;
  } catch {
    return true;
  }
}

export function setEffectsEnabled(enabled: boolean) {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      localStorage.setItem(EFFECTS_KEY, enabled ? 'true' : 'false');
    }
  } catch {
    // Ignore storage quota / security errors
  }
}

export function isAmbientMusicPlaying(): boolean {
  return musicPlaying;
}

export function toggleAmbientMusic(): boolean {
  if (!ambientAudio) {
    ambientAudio = new Audio('/assets/audio/ambient_party.wav');
    ambientAudio.loop = true;
    ambientAudio.volume = 0.25;
  }
  if (musicPlaying) {
    ambientAudio.pause();
    musicPlaying = false;
  } else {
    ambientAudio.play().catch(() => {});
    musicPlaying = true;
  }
  return musicPlaying;
}

function playBundledWav(src: string, volume = 0.78): boolean {
  if (!isSoundEnabled()) return false;
  try {
    const audio = new Audio(src);
    audio.volume = volume;
    audio.play().catch(() => {});
    return true;
  } catch {
    return false;
  }
}

export interface NotifyPrefs {
  banners: boolean;
  push: boolean;
  bigWins: boolean;
  sound: boolean;
}

export function getNotifyPrefs(): NotifyPrefs {
  try {
    const raw = localStorage.getItem(NOTIFY_PREF_KEY);
    if (raw) return { banners: true, push: true, bigWins: true, sound: true, ...JSON.parse(raw) };
  } catch {
    // fallback
  }
  return { banners: true, push: true, bigWins: true, sound: true };
}

export function saveNotifyPrefs(prefs: NotifyPrefs) {
  localStorage.setItem(NOTIFY_PREF_KEY, JSON.stringify(prefs));
  setSoundEnabled(prefs.sound);
}

function playTone(
  freq: number,
  delaySec: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  vol = 0.16,
  endFreq?: number
) {
  if (!isSoundEnabled()) return;
  const ctx = getCtx();
  if (!ctx) return;

  const trigger = () => {
    const t0 = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), t0);
    if (endFreq && endFreq > 0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + durationSec);
    }
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.min(0.45, vol), t0 + Math.min(0.03, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + durationSec + 0.03);
  };

  if (ctx.state === 'suspended') {
    ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
}

function playNoiseSweep(delaySec: number, durationSec: number, startHz: number, endHz: number, vol = 0.18) {
  if (!isSoundEnabled()) return;
  const ctx = getCtx();
  if (!ctx) return;

  const trigger = () => {
    const t0 = ctx.currentTime + delaySec;
    const frames = Math.max(256, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(startHz, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, endHz), t0 + durationSec);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + durationSec * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + durationSec + 0.03);
  };

  if (ctx.state === 'suspended') {
    ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
}

/**
 * Plays turbo car/bike engine roar, knight herald brass, or mystic spirit chord for VIP entrances.
 */
export function playEntranceFanfare(enterEffectId = 'enter_hypercar') {
  if (!isSoundEnabled() || !isEffectsEnabled()) return;

  const isVehicle = ['enter_hypercar', 'enter_fire_bike', 'enter_balloon_car'].includes(enterEffectId);
  if (isVehicle) {
    // Low sports exhaust rev + turbo spool + VIP arrival chime
    playTone(72, 0, 0.35, 'sawtooth', 0.24, 165);
    playTone(110, 0.28, 0.42, 'sawtooth', 0.26, 260);
    playNoiseSweep(0.05, 0.68, 220, 1400, 0.18);
    playTone(660, 0.52, 0.22, 'triangle', 0.16, 880);
    playTone(1046, 0.66, 0.34, 'sine', 0.18);
    playBundledWav('/assets/audio/sfx_gift_royal.wav', 0.58);
    return;
  }

  if (enterEffectId === 'enter_ice_wolf') {
    // Crystalline frost shimmer + resonant howl glide
    playTone(420, 0, 0.42, 'triangle', 0.16, 680);
    playTone(680, 0.32, 0.45, 'sine', 0.18, 510);
    playTone(1046, 0.18, 0.3, 'sine', 0.14);
    playTone(1318, 0.38, 0.35, 'sine', 0.15);
    playBundledWav('/assets/audio/sfx_lucky_bag.wav', 0.55);
    return;
  }

  // Golden Knight Royal Herald Fanfare
  [523, 659, 784, 1046].forEach((f, idx) => {
    playTone(f, idx * 0.09, 0.32, 'triangle', 0.2);
  });
  playBundledWav('/assets/audio/sfx_gift_royal.wav', 0.72);
}

/**
 * Plays bespoke animated gift SFX matched to gift category & tier.
 */
export function playGiftFanfare(tier: string, vipLevel = 0, giftId = '') {
  if (!isSoundEnabled()) return;

  if (['gift_sportscar', 'gift_bike', 'gift_suv', 'gift_yacht', 'gift_cruiser'].includes(giftId)) {
    playTone(78, 0, 0.32, 'sawtooth', 0.24, 195);
    playTone(130, 0.24, 0.38, 'sawtooth', 0.25, 290);
    playNoiseSweep(0.04, 0.65, 240, 1500, 0.17);
  } else if (['gift_rocket', 'gift_jet', 'gift_chopper', 'gift_fireworks'].includes(giftId)) {
    playNoiseSweep(0, 0.75, 180, 2600, 0.22);
    playTone(220, 0.05, 0.55, 'triangle', 0.2, 880);
    playTone(1174, 0.45, 0.35, 'sine', 0.22);
  } else if (['gift_slipper', 'gift_egg_splat', 'gift_water_splash', 'gift_tomato'].includes(giftId)) {
    playTone(480, 0, 0.18, 'square', 0.22, 110);
    playTone(220, 0.14, 0.22, 'sawtooth', 0.2, 520);
    playNoiseSweep(0.1, 0.24, 900, 280, 0.18);
  } else if (['gift_rose', 'gift_tulip', 'gift_hibiscus', 'gift_sunflower', 'gift_bouquet', 'gift_heart'].includes(giftId)) {
    [523, 659, 784, 987, 1318].forEach((f, idx) => {
      playTone(f, idx * 0.07, 0.28, 'sine', 0.16);
    });
  }

  if (tier === 'S' || tier === 'SS' || tier === 'A') {
    playBundledWav('/assets/audio/sfx_gift_royal.wav', tier === 'SS' ? 0.92 : 0.72);
  } else {
    playBundledWav('/assets/audio/sfx_lucky_bag.wav', 0.52);
  }

  const notes =
    tier === 'SS'
      ? [523, 659, 784, 1046, 1318, 1567]
      : tier === 'S'
      ? [523, 659, 784, 1046]
      : tier === 'A'
      ? [440, 554, 659, 880]
      : tier === 'B'
      ? [440, 554, 659]
      : [523, 659, 784];

  const wave: OscillatorType = vipLevel >= 3 || tier === 'SS' ? 'triangle' : 'sine';
  notes.forEach((f, idx) => playTone(f, idx * 0.075, 0.26, wave, tier === 'SS' ? 0.22 : 0.16));
}

export function playNotificationChime(kind: 'lucky_bag' | 'big_win' | 'general' = 'general') {
  if (!isSoundEnabled()) return;
  if (kind === 'lucky_bag') {
    playBundledWav('/assets/audio/sfx_lucky_bag.wav', 0.75);
    playTone(659, 0, 0.16, 'triangle', 0.16);
    playTone(987, 0.1, 0.22, 'triangle', 0.18);
  } else if (kind === 'big_win') {
    playBundledWav('/assets/audio/sfx_jackpot.wav', 0.85);
    [523, 659, 784, 1046].forEach((f, i) => playTone(f, i * 0.07, 0.26, 'triangle', 0.18));
  } else {
    playTone(660, 0, 0.14, 'sine', 0.14);
    playTone(880, 0.09, 0.18, 'sine', 0.15);
  }
}

export function playGameFx(kind: 'spin' | 'win' | 'lose' | 'dice') {
  if (!isSoundEnabled()) return;
  if (kind === 'win') {
    playBundledWav('/assets/audio/sfx_jackpot.wav', 0.78);
    [523, 659, 784, 1046].forEach((f, i) => playTone(f, i * 0.07, 0.24, 'triangle', 0.18));
  } else if (kind === 'lose') {
    playTone(300, 0, 0.16, 'sawtooth', 0.11);
    playTone(210, 0.12, 0.22, 'sawtooth', 0.1);
  } else if (kind === 'dice') {
    playTone(420, 0, 0.06, 'square', 0.11);
    playTone(580, 0.06, 0.07, 'square', 0.11);
  } else {
    playTone(760, 0, 0.05, 'sine', 0.1);
  }
}

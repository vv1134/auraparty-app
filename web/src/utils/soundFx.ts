import { isVideoEntranceEffect } from './sheruUtils';

const SOUND_KEY = 'auraparty_sound_enabled';
const CLICK_SOUND_KEY = 'auraparty_click_sound_enabled';
const EFFECTS_KEY = 'auraparty_effects_enabled';
const NOTIFY_PREF_KEY = 'auraparty_notify_prefs';

let sharedAudioCtx: AudioContext | null = null;
let masterGainNode: GainNode | null = null;
let ambientAudio: HTMLAudioElement | null = null;
let musicPlaying = false;
let externalAudioDucked = false;
let sfxDuckLevel = 1;
let ambientPausedByDuck = false;
let audioUnlockInstalled = false;
let coreSfxPreloaded = false;
let clickSfxInstalled = false;
let lastUiClickAt = 0;
const decodedSfxCache = new Map<string, AudioBuffer>();
const pendingDecodeMap = new Map<string, Promise<AudioBuffer | null>>();
const failedSfxSet = new Set<string>();

function loadAudioBuffer(src: string, ctx: AudioContext): Promise<AudioBuffer | null> {
  const cached = decodedSfxCache.get(src);
  if (cached) return Promise.resolve(cached);
  if (failedSfxSet.has(src)) return Promise.resolve(null);
  const inflight = pendingDecodeMap.get(src);
  if (inflight) return inflight;

  const p = fetch(src)
    .then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.arrayBuffer();
    })
    .then((buf) => ctx.decodeAudioData(buf))
    .then((decoded) => {
      decodedSfxCache.set(src, decoded);
      pendingDecodeMap.delete(src);
      return decoded;
    })
    .catch(() => {
      failedSfxSet.add(src);
      pendingDecodeMap.delete(src);
      return null;
    });

  pendingDecodeMap.set(src, p);
  return p;
}

export function preloadCoreSfx() {
  if (coreSfxPreloaded) return;
  const ctx = getCtx();
  if (!ctx) return;
  coreSfxPreloaded = true;
  const coreUrls = [
    '/assets/audio/sfx_car_roar.wav',
    '/assets/audio/sfx_flower_bloom.wav',
    '/assets/audio/sfx_dholak_party.wav',
    '/assets/audio/sfx_prank_splat.wav',
    '/assets/audio/sfx_royal_imperial.wav',
    '/assets/audio/sfx_jackpot.wav',
    '/assets/audio/sfx_lucky_bag.wav',
  ];
  for (const u of coreUrls) {
    loadAudioBuffer(u, ctx).catch(() => {});
  }
}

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
      preloadCoreSfx();
      if (sharedAudioCtx && sharedAudioCtx.state === 'running') {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('touchstart', unlock);
        window.removeEventListener('keydown', unlock);
      }
    } catch {
      // Ignore outside WebAudio contexts
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

export function playUiClick() {
  if (!isSoundEnabled() || !isClickSoundEnabled() || externalAudioDucked) return;
  const now = Date.now();
  if (now - lastUiClickAt < 45) return;
  lastUiClickAt = now;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const startAt = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, startAt);
    osc.frequency.exponentialRampToValueAtTime(520, startAt + 0.032);
    gain.gain.setValueAtTime(0.06, startAt);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.036);
    osc.connect(gain);
    gain.connect(getMasterGain(ctx));
    osc.start(startAt);
    osc.stop(startAt + 0.04);
  } catch {
    // Ignore audio errors outside gesture context
  }
}

export function installGlobalClickSfx() {
  if (clickSfxInstalled || typeof document === 'undefined') return;
  clickSfxInstalled = true;
  document.addEventListener(
    'click',
    (e) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const actionable = target.closest(
        'button, [role="button"], .clickable, input[type="button"], input[type="submit"], a[href]'
      ) as HTMLElement | null;
      if (!actionable) return;
      if ((actionable as HTMLButtonElement).disabled) return;
      if (actionable.dataset?.noClickSfx === '1') return;
      playUiClick();
    },
    { capture: true, passive: true }
  );
}

if (typeof window !== 'undefined') {
  installAudioUnlock();
  installGlobalClickSfx();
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

export function getSharedAudioContext(): AudioContext | null {
  return getCtx();
}

function computeTargetMasterGain(): number {
  if (!isSoundEnabled() || externalAudioDucked) return 0;
  return Math.max(0, Math.min(1, sfxDuckLevel));
}

function syncMasterGain() {
  try {
    if (sharedAudioCtx && masterGainNode) {
      const target = computeTargetMasterGain();
      masterGainNode.gain.setTargetAtTime(target, sharedAudioCtx.currentTime, 0.02);
    }
  } catch {
    // ignore WebAudio gain failures
  }
}

function getMasterGain(ctx: AudioContext): AudioNode {
  if (!masterGainNode || masterGainNode.context !== ctx) {
    masterGainNode = ctx.createGain();
    masterGainNode.gain.value = computeTargetMasterGain();
    masterGainNode.connect(ctx.destination);
  }
  return masterGainNode;
}

export function isExternalAudioDucked(): boolean {
  return externalAudioDucked;
}

export function setSfxDuckLevel(level: number) {
  sfxDuckLevel = Math.max(0, Math.min(1, Number.isFinite(level) ? level : 1));
  syncMasterGain();
}

export function setExternalAudioDucked(ducked: boolean) {
  externalAudioDucked = Boolean(ducked);
  syncMasterGain();
  if (ambientAudio) {
    if (externalAudioDucked) {
      if (musicPlaying && !ambientAudio.paused) {
        ambientPausedByDuck = true;
        ambientAudio.pause();
      }
    } else if (ambientPausedByDuck) {
      ambientPausedByDuck = false;
      if (musicPlaying && isSoundEnabled()) {
        ambientAudio.play().catch(() => {});
      }
    }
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
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('auraparty_sound_prefs_change'));
    }
  } catch {
    // Ignore storage quota / security errors
  }
  syncMasterGain();
  if (!enabled && ambientAudio) {
    ambientAudio.pause();
    musicPlaying = false;
  }
}

export function isClickSoundEnabled(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage
      ? localStorage.getItem(CLICK_SOUND_KEY) !== 'false'
      : true;
  } catch {
    return true;
  }
}

export function setClickSoundEnabled(enabled: boolean) {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      localStorage.setItem(CLICK_SOUND_KEY, enabled ? 'true' : 'false');
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('auraparty_sound_prefs_change'));
    }
  } catch {
    // Ignore storage quota / security errors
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

function playSynthCarRoar(volume = 0.85) {
  // Multi-oscillator V8 engine throttle roar + exhaust noise sweep fallback
  playTone(62, 0.0, 0.45, 'sawtooth', Math.min(0.32, volume * 0.3), 165);
  playTone(92, 0.02, 0.52, 'sawtooth', Math.min(0.24, volume * 0.22), 210);
  playTone(175, 0.46, 0.65, 'sawtooth', Math.min(0.28, volume * 0.25), 95);
  playNoiseSweep(0.05, 0.9, 180, 950, Math.min(0.24, volume * 0.22));
}

function playBundledWav(src: string, volume = 0.82, synthFallback?: () => void): boolean {
  if (!isSoundEnabled() || externalAudioDucked) return false;
  const ctx = getCtx();
  if (ctx) {
    const cached = decodedSfxCache.get(src);
    if (cached) {
      const playBuf = () => {
        if (!isSoundEnabled() || externalAudioDucked) return;
        const source = ctx.createBufferSource();
        source.buffer = cached;
        const gain = ctx.createGain();
        gain.gain.value = Math.min(1, Math.max(0.05, volume));
        source.connect(gain);
        gain.connect(getMasterGain(ctx));
        source.start(0);
      };
      if (ctx.state === 'suspended') {
        ctx.resume().then(playBuf).catch(() => {});
      } else {
        playBuf();
      }
      return true;
    }

    const isCarRoar = src.includes('sfx_car_roar');
    if (isCarRoar) {
      playSynthCarRoar(volume);
    }
    loadAudioBuffer(src, ctx).then((decoded) => {
      if (!isSoundEnabled() || externalAudioDucked) return;
      if (!decoded) {
        if (!isCarRoar && synthFallback) synthFallback();
        return;
      }
      if (isCarRoar) return;
      const runBuf = () => {
        if (!isSoundEnabled() || externalAudioDucked) return;
        const source = ctx.createBufferSource();
        source.buffer = decoded;
        const gain = ctx.createGain();
        gain.gain.value = Math.min(1, Math.max(0.05, volume));
        source.connect(gain);
        gain.connect(getMasterGain(ctx));
        source.start(0);
      };
      if (ctx.state === 'suspended') {
        ctx.resume().then(runBuf).catch(() => {});
      } else {
        runBuf();
      }
    });
    return true;
  }

  try {
    const audio = new Audio(src);
    audio.volume = volume;
    audio.play().catch(() => {
      if (synthFallback) synthFallback();
    });
    return true;
  } catch {
    if (synthFallback) synthFallback();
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
  try {
    localStorage.setItem(NOTIFY_PREF_KEY, JSON.stringify(prefs));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('auraparty_sound_prefs_change'));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function playTone(
  freq: number,
  delaySec: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  vol = 0.16,
  endFreq?: number
) {
  if (!isSoundEnabled() || externalAudioDucked) return;
  const ctx = getCtx();
  if (!ctx) return;

  const trigger = () => {
    if (externalAudioDucked) return;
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
    gain.connect(getMasterGain(ctx));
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
  if (!isSoundEnabled() || externalAudioDucked) return;
  const ctx = getCtx();
  if (!ctx) return;

  const trigger = () => {
    if (externalAudioDucked) return;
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
    gain.connect(getMasterGain(ctx));
    src.start(t0);
    src.stop(t0 + durationSec + 0.03);
  };

  if (ctx.state === 'suspended') {
    ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
}

const ENTRANCE_SFX_MAP: Record<string, string> = {
  welcome_aura_carpet: '/assets/audio/sfx_flower_bloom.wav',
  vip_enter_1: '/assets/audio/sfx_car_roar.wav',
  vip_enter_2: '/assets/audio/sfx_car_roar.wav',
  vip_enter_3: '/assets/audio/sfx_car_roar.wav',
  vip_enter_4: '/assets/audio/sfx_car_roar.wav',
  vip_enter_5: '/assets/audio/sfx_car_roar.wav',
  vip_enter_6: '/assets/audio/sfx_car_roar.wav',
  vip_enter_7: '/assets/audio/sfx_car_roar.wav',
  vip_enter_8: '/assets/audio/sfx_car_roar.wav',
  vip_enter_9: '/assets/audio/sfx_car_roar.wav',
  vip_enter_10: '/assets/audio/sfx_car_roar.wav',
  vip_enter_super_admin: '/assets/audio/sfx_car_roar.wav',
  enter_hypercar: '/assets/audio/sfx_car_roar.wav',
  enter_love_car: '/assets/audio/sfx_car_roar.wav',
  enter_balloon_car: '/assets/audio/sfx_car_roar.wav',
  enter_fire_bike: '/assets/audio/sfx_car_roar.wav',
  enter_golden_knight: '/assets/audio/sfx_lion_roar.wav',
  enter_royal_chariot: '/assets/audio/sfx_royal_imperial.wav',
  enter_pegasus_chariot: '/assets/audio/sfx_royal_imperial.wav',
  enter_neon_phoenix: '/assets/audio/sfx_royal_imperial.wav',
  enter_butterfly: '/assets/audio/sfx_flower_bloom.wav',
  enter_ice_wolf: '/assets/audio/sfx_wolf_howl.wav',
};

const GIFT_SFX_MAP: Record<string, string> = {
  // Supercars, Bikes & Limos
  gift_sportscar: '/assets/audio/sfx_car_roar.wav',
  gift_bike: '/assets/audio/sfx_car_roar.wav',
  gift_suv: '/assets/audio/sfx_car_roar.wav',
  // Big Cats (Lion & Tiger Roar)
  gift_lion: '/assets/audio/sfx_lion_roar.wav',
  gift_tiger: '/assets/audio/sfx_lion_roar.wav',
  // Aerial & Pyrotechnic
  gift_chopper: '/assets/audio/sfx_chopper_rotor.wav',
  gift_rocket: '/assets/audio/sfx_rocket_jet.wav',
  gift_jet: '/assets/audio/sfx_rocket_jet.wav',
  gift_fireworks: '/assets/audio/sfx_rocket_jet.wav',
  gift_sparkler: '/assets/audio/sfx_rocket_jet.wav',
  // Ocean Vessels
  gift_yacht: '/assets/audio/sfx_yacht_horn.wav',
  gift_cruiser: '/assets/audio/sfx_yacht_horn.wav',
  // Pranks & Splash
  gift_water_splash: '/assets/audio/sfx_water_splash.wav',
  gift_slipper: '/assets/audio/sfx_prank_splat.wav',
  gift_tomato: '/assets/audio/sfx_prank_splat.wav',
  gift_egg_splat: '/assets/audio/sfx_prank_splat.wav',
  // Flowers, Hearts & Sky Grace
  gift_rose: '/assets/audio/sfx_flower_bloom.wav',
  gift_kiss: '/assets/audio/sfx_flower_bloom.wav',
  gift_magic_wand: '/assets/audio/sfx_royal_imperial.wav',
  gift_lucky_clover: '/assets/audio/sfx_jackpot.wav',
  gift_ferris_wheel: '/assets/audio/sfx_dholak_party.wav',
  gift_tulip: '/assets/audio/sfx_flower_bloom.wav',
  gift_hibiscus: '/assets/audio/sfx_flower_bloom.wav',
  gift_sunflower: '/assets/audio/sfx_flower_bloom.wav',
  gift_bouquet: '/assets/audio/sfx_flower_bloom.wav',
  gift_heart: '/assets/audio/sfx_flower_bloom.wav',
  gift_butterfly: '/assets/audio/sfx_flower_bloom.wav',
  gift_dove: '/assets/audio/sfx_flower_bloom.wav',
  gift_teddy: '/assets/audio/sfx_flower_bloom.wav',
  gift_balloon: '/assets/audio/sfx_flower_bloom.wav',
  // Party Instruments, Treats & Music
  gift_drum: '/assets/audio/sfx_dholak_party.wav',
  gift_guitar: '/assets/audio/sfx_dholak_party.wav',
  gift_confetti: '/assets/audio/sfx_dholak_party.wav',
  gift_disco: '/assets/audio/sfx_dholak_party.wav',
  gift_mic: '/assets/audio/sfx_dholak_party.wav',
  gift_headphones: '/assets/audio/sfx_dholak_party.wav',
  gift_clap: '/assets/audio/sfx_dholak_party.wav',
  gift_cake: '/assets/audio/sfx_dholak_party.wav',
  gift_feast: '/assets/audio/sfx_dholak_party.wav',
  gift_pizza: '/assets/audio/sfx_dholak_party.wav',
  gift_cupcake: '/assets/audio/sfx_dholak_party.wav',
  gift_donut: '/assets/audio/sfx_dholak_party.wav',
  gift_icecream: '/assets/audio/sfx_dholak_party.wav',
  gift_tea: '/assets/audio/sfx_dholak_party.wav',
  gift_candy: '/assets/audio/sfx_dholak_party.wav',
  gift_lollipop: '/assets/audio/sfx_dholak_party.wav',
  // Imperial, Palace & Royal Jewels
  gift_crown: '/assets/audio/sfx_royal_imperial.wav',
  gift_palace: '/assets/audio/sfx_royal_imperial.wav',
  gift_castle: '/assets/audio/sfx_royal_imperial.wav',
  gift_villa: '/assets/audio/sfx_royal_imperial.wav',
  gift_gem: '/assets/audio/sfx_royal_imperial.wav',
  gift_ring: '/assets/audio/sfx_royal_imperial.wav',
  gift_necklace: '/assets/audio/sfx_royal_imperial.wav',
  gift_trophy: '/assets/audio/sfx_royal_imperial.wav',
  gift_medal: '/assets/audio/sfx_royal_imperial.wav',
  gift_diya: '/assets/audio/sfx_royal_imperial.wav',
  gift_lantern: '/assets/audio/sfx_royal_imperial.wav',
  gift_crescent: '/assets/audio/sfx_royal_imperial.wav',
  gift_peacock: '/assets/audio/sfx_royal_imperial.wav',
  gift_watch: '/assets/audio/sfx_royal_imperial.wav',
  gift_bag: '/assets/audio/sfx_royal_imperial.wav',
  gift_perfume: '/assets/audio/sfx_royal_imperial.wav',
  // Aura Signature PK & Mythic Gifts
  gift_pk_gloves: '/assets/audio/sfx_dholak_party.wav',
  gift_treasure_chest: '/assets/audio/sfx_jackpot.wav',
  gift_pegasus_wings: '/assets/audio/sfx_flower_bloom.wav',
  gift_golden_dragon: '/assets/audio/sfx_lion_roar.wav',
  // Aura Royal Collection (Audio SFX)
  gift_aura_red_bag: '/assets/aura/audio/combo_nor.ogg',
  gift_aura_gift_box: '/assets/aura/audio/combo_spec.ogg',
  gift_aura_lucky_bag: '/assets/aura/audio/combo_spec.ogg',
  gift_aura_treasure: '/assets/audio/sfx_jackpot.wav',
  gift_aura_cp_ring: '/assets/aura/audio/become_cp_voice.mp3',
  gift_aura_money_tree: '/assets/aura/audio/combo_spec.ogg',
};

function synthCategoryGiftFallback(giftId: string, tier: string) {
  if (['gift_rose', 'gift_tulip', 'gift_hibiscus', 'gift_sunflower', 'gift_bouquet', 'gift_heart', 'gift_kiss'].includes(giftId)) {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => playTone(f, idx * 0.06, 0.24, 'sine', 0.14));
  } else if (['gift_tomato', 'gift_slipper', 'gift_water_splash', 'gift_egg_splat'].includes(giftId)) {
    playTone(460, 0, 0.16, 'sawtooth', 0.14, 130);
    playNoiseSweep(0.04, 0.2, 600, 180, 0.15);
  } else if (['gift_candy', 'gift_lollipop', 'gift_tea', 'gift_donut', 'gift_cupcake', 'gift_icecream', 'gift_pizza', 'gift_cake', 'gift_feast'].includes(giftId)) {
    [587.33, 739.99, 880, 1174.66].forEach((f, idx) => playTone(f, idx * 0.055, 0.18, 'triangle', 0.13));
  } else if (['gift_mic', 'gift_headphones', 'gift_guitar', 'gift_drum', 'gift_disco', 'gift_confetti', 'gift_clap', 'gift_balloon', 'gift_fireworks', 'gift_sparkler', 'gift_pk_gloves'].includes(giftId)) {
    [440, 554.37, 659.25, 880].forEach((f, idx) => playTone(f, idx * 0.05, 0.2, 'triangle', 0.15));
  } else {
    const wave: OscillatorType = tier === 'SS' || tier === 'S' ? 'triangle' : 'sine';
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => playTone(f, idx * 0.065, 0.26, wave, 0.15));
  }
}

export function playAuraSfx(kind: 'cp' | 'pk' | 'combo' | 'combo_spec') {
  if (!isSoundEnabled() || !isEffectsEnabled() || externalAudioDucked) return;
  const map: Record<string, string> = {
    cp: '/assets/aura/audio/become_cp_voice.mp3',
    pk: '/assets/aura/audio/pk_start_voice.mp3',
    combo: '/assets/aura/audio/combo_nor.ogg',
    combo_spec: '/assets/aura/audio/combo_spec.ogg',
  };
  const fallback = () => {
    if (kind === 'pk') {
      playPkEventSfx('start');
    } else if (kind === 'cp') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => playTone(f, idx * 0.08, 0.3, 'sine', 0.16));
    } else {
      const notes = kind === 'combo_spec' ? [659.25, 783.99, 987.77, 1318.5] : [587.33, 783.99, 1046.5];
      notes.forEach((f, idx) => playTone(f, idx * 0.055, 0.18, 'triangle', 0.14));
    }
  };
  playBundledWav(map[kind], 0.85, fallback);
}

/**
 * Plays authentic DSP sound effects matched to VIP entrance vehicles & guardians (car V8 roar, lion roar, frost wolf howl).
 */
export function playEntranceFanfare(enterEffectId = 'enter_hypercar') {
  if (!isSoundEnabled() || !isEffectsEnabled() || externalAudioDucked) return;
  if (isVideoEntranceEffect(enterEffectId)) return;

  const wav = ENTRANCE_SFX_MAP[enterEffectId] || '/assets/audio/sfx_royal_imperial.wav';
  playBundledWav(wav, 0.92, () => {
    [440, 554.37, 659.25, 880].forEach((f, idx) => playTone(f, idx * 0.08, 0.28, 'triangle', 0.15));
  });

  if (
    enterEffectId === 'enter_golden_knight' ||
    enterEffectId === 'vip_enter_super_admin' ||
    /^vip_enter_(7|8|9|10)$/.test(enterEffectId)
  ) {
    [523, 659, 784, 1046].forEach((f, idx) => {
      playTone(f, 0.9 + idx * 0.08, 0.28, 'triangle', 0.14);
    });
  }
}

/**
 * Plays bespoke sound effects matching each gift (car roar, lion roar, chopper rotor, yacht horn, splash, prank slap, flower bloom, dholak beat, royal fanfare).
 */
export function playGiftFanfare(tier: string, vipLevel = 0, giftId = '') {
  if (!isSoundEnabled() || !isEffectsEnabled() || externalAudioDucked) return;

  const matchedWav = GIFT_SFX_MAP[giftId];
  const fallback = () => synthCategoryGiftFallback(giftId, tier);
  if (matchedWav) {
    const vol = tier === 'SS' || tier === 'S' ? 0.95 : tier === 'A' ? 0.88 : 0.78;
    playBundledWav(matchedWav, vol, fallback);
    if (tier === 'SS' || tier === 'S') {
      playTone(vipLevel >= 3 ? 1046 : 784, 0.95, 0.35, 'triangle', 0.12);
    } else if (tier === 'standard' || tier === 'B') {
      synthCategoryGiftFallback(giftId, tier);
    }
    return;
  }

  if (tier === 'S' || tier === 'SS' || tier === 'A') {
    playBundledWav('/assets/audio/sfx_gift_royal.wav', tier === 'SS' ? 0.9 : 0.72, fallback);
  } else {
    playBundledWav('/assets/audio/sfx_lucky_bag.wav', 0.55, fallback);
  }
  const wave: OscillatorType = vipLevel >= 3 || tier === 'SS' ? 'triangle' : 'sine';
  [523, 659, 784].forEach((f, idx) => playTone(f, idx * 0.075, 0.24, wave, 0.14));
}

export function playNotificationChime(kind: 'lucky_bag' | 'big_win' | 'general' = 'general') {
  if (!isSoundEnabled() || !getNotifyPrefs().sound || externalAudioDucked) return;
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

export function playPkEventSfx(kind: 'start' | 'tick' | 'win' | 'draw' | 'vote') {
  if (!isSoundEnabled() || !isEffectsEnabled() || externalAudioDucked) return;
  if (kind === 'start') {
    playTone(587.33, 0, 0.14, 'triangle', 0.18);
    playTone(880, 0.11, 0.24, 'triangle', 0.2);
    playTone(1174.66, 0.22, 0.34, 'triangle', 0.22);
  } else if (kind === 'win') {
    playBundledWav('/assets/audio/sfx_jackpot.wav', 0.82);
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => playTone(f, i * 0.07, 0.28, 'triangle', 0.18));
  } else if (kind === 'draw') {
    [493.88, 587.33, 493.88].forEach((f, i) => playTone(f, i * 0.09, 0.2, 'sine', 0.14));
  } else if (kind === 'tick') {
    playTone(980, 0, 0.045, 'square', 0.08);
  } else {
    playTone(740, 0, 0.07, 'sine', 0.12);
    playTone(1108.73, 0.055, 0.11, 'sine', 0.13);
  }
}

export function playRoomActionSfx(kind: 'seat_join' | 'seat_leave' | 'like' | 'poll' | 'cp_accept') {
  if (!isSoundEnabled() || !isEffectsEnabled() || externalAudioDucked) return;
  if (kind === 'seat_join') {
    playTone(523.25, 0, 0.09, 'sine', 0.12);
    playTone(783.99, 0.07, 0.14, 'sine', 0.13);
  } else if (kind === 'seat_leave') {
    playTone(622.25, 0, 0.09, 'sine', 0.1, 415.3);
  } else if (kind === 'like') {
    playTone(880, 0, 0.055, 'sine', 0.09, 1174.66);
  } else if (kind === 'poll') {
    playTone(659.25, 0, 0.08, 'triangle', 0.12);
    playTone(987.77, 0.06, 0.12, 'triangle', 0.12);
  } else {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playTone(f, i * 0.065, 0.24, 'sine', 0.15));
  }
}

export function playGameFx(kind: 'spin' | 'win' | 'lose' | 'dice') {
  if (!isSoundEnabled() || !isEffectsEnabled() || externalAudioDucked) return;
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

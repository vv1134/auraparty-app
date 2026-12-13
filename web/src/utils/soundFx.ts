const SOUND_KEY = 'auraparty_sound_enabled';
const EFFECTS_KEY = 'auraparty_effects_enabled';
const NOTIFY_PREF_KEY = 'auraparty_notify_prefs';

let sharedAudioCtx: AudioContext | null = null;
let ambientAudio: HTMLAudioElement | null = null;
let musicPlaying = false;

function getCtx(): AudioContext | null {
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function isSoundEnabled(): boolean {
  return localStorage.getItem(SOUND_KEY) !== 'false';
}

export function setSoundEnabled(enabled: boolean) {
  localStorage.setItem(SOUND_KEY, enabled ? 'true' : 'false');
  if (!enabled && ambientAudio) {
    ambientAudio.pause();
    musicPlaying = false;
  }
}

export function isEffectsEnabled(): boolean {
  return localStorage.getItem(EFFECTS_KEY) !== 'false';
}

export function setEffectsEnabled(enabled: boolean) {
  localStorage.setItem(EFFECTS_KEY, enabled ? 'true' : 'false');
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

function playBundledWav(src: string, volume = 0.65): boolean {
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

function playTone(freq: number, delaySec: number, durationSec: number, type: OscillatorType = 'sine', vol = 0.08) {
  if (!isSoundEnabled()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + delaySec);
  gain.gain.setValueAtTime(0.001, ctx.currentTime + delaySec);
  gain.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + delaySec + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delaySec + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + delaySec);
  osc.stop(ctx.currentTime + delaySec + durationSec + 0.02);
}

export function playGiftFanfare(tier: string, vipLevel = 0) {
  if (!isSoundEnabled()) return;
  if (tier === 'S' || tier === 'SS' || tier === 'A') {
    playBundledWav('/assets/audio/sfx_gift_royal.wav', tier === 'SS' ? 0.85 : 0.65);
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
      : [523, 659];

  const wave: OscillatorType = vipLevel >= 3 || tier === 'SS' ? 'triangle' : 'sine';
  notes.forEach((f, idx) => playTone(f, idx * 0.08, 0.24, wave, tier === 'SS' ? 0.12 : 0.08));
}

export function playNotificationChime(kind: 'lucky_bag' | 'big_win' | 'general' = 'general') {
  if (!isSoundEnabled()) return;
  if (kind === 'lucky_bag') {
    playBundledWav('/assets/audio/sfx_lucky_bag.wav', 0.7);
  } else if (kind === 'big_win') {
    playBundledWav('/assets/audio/sfx_jackpot.wav', 0.75);
  } else {
    playTone(660, 0, 0.12, 'sine', 0.07);
    playTone(880, 0.08, 0.16, 'sine', 0.07);
  }
}

export function playGameFx(kind: 'spin' | 'win' | 'lose' | 'dice') {
  if (!isSoundEnabled()) return;
  if (kind === 'win') {
    playBundledWav('/assets/audio/sfx_jackpot.wav', 0.7);
  } else if (kind === 'lose') {
    playTone(300, 0, 0.16, 'sawtooth', 0.05);
    playTone(210, 0.12, 0.2, 'sawtooth', 0.04);
  } else if (kind === 'dice') {
    playTone(420, 0, 0.05, 'square', 0.05);
    playTone(540, 0.05, 0.05, 'square', 0.05);
  } else {
    playTone(720, 0, 0.04, 'sine', 0.04);
  }
}

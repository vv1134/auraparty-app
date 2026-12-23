import { getSharedAudioContext } from './soundFx';

export interface SheruVoiceHandle {
  processedStream: MediaStream;
  setEnabled: (enabled: boolean) => void;
  isEnabled: () => boolean;
  destroy: () => void;
}

const WORKLET_CODE = `
class SheruPitchProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bufLen = 8192;
    this.mask = 8191;
    this.buf = new Float32Array(this.bufLen);
    this.writeIdx = 0;
    this.winLen = 2048;
    this.phase = 0;
    this.pitchFactor = 0.76; // -4.75 semitones: authoritative deep heavy male timbre
  }

  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    const output = outputs[0]?.[0];
    if (!input || !output) return true;

    const len = input.length;
    const step = (1.0 - this.pitchFactor) / this.winLen;

    for (let i = 0; i < len; i++) {
      this.buf[this.writeIdx] = input[i];

      const pA = this.phase;
      const pB = pA >= 0.5 ? pA - 0.5 : pA + 0.5;

      const dA = 64 + pA * this.winLen;
      const dB = 64 + pB * this.winLen;

      const posA = this.writeIdx - dA;
      const idxA0 = Math.floor(posA) & this.mask;
      const idxA1 = (idxA0 + 1) & this.mask;
      const fracA = posA - Math.floor(posA);
      const sA = this.buf[idxA0] * (1 - fracA) + this.buf[idxA1] * fracA;

      const posB = this.writeIdx - dB;
      const idxB0 = Math.floor(posB) & this.mask;
      const idxB1 = (idxB0 + 1) & this.mask;
      const fracB = posB - Math.floor(posB);
      const sB = this.buf[idxB0] * (1 - fracB) + this.buf[idxB1] * fracB;

      // Constant-sum Hann crossfade avoids volume pumping or Doppler clicks
      const wA = 0.5 * (1.0 - Math.cos(6.28318530718 * pA));
      const wB = 1.0 - wA;

      output[i] = sA * wA + sB * wB;

      this.writeIdx = (this.writeIdx + 1) & this.mask;
      this.phase += step;
      if (this.phase >= 1.0) this.phase -= 1.0;
    }
    return true;
  }
}
registerProcessor('sheru-pitch-processor', SheruPitchProcessor);
`;

function createWarmDriveCurve(): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const norm = Math.tanh(1.42);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    // Slight even-harmonic asymmetry adds thick baritone gravel without fuzz
    curve[i] = Math.tanh(x * 1.42 + 0.05 * x * x) / norm;
  }
  return curve;
}

function attachScriptPitchFallback(ctx: AudioContext): AudioNode {
  const bufLen = 8192;
  const mask = 8191;
  const ring = new Float32Array(bufLen);
  let writeIdx = 0;
  const winLen = 2048;
  let phase = 0;
  const pitchFactor = 0.76;
  const step = (1.0 - pitchFactor) / winLen;

  const node = ctx.createScriptProcessor(1024, 1, 1);
  node.onaudioprocess = (ev) => {
    const inp = ev.inputBuffer.getChannelData(0);
    const out = ev.outputBuffer.getChannelData(0);
    for (let i = 0; i < inp.length; i++) {
      ring[writeIdx] = inp[i];
      const pA = phase;
      const pB = pA >= 0.5 ? pA - 0.5 : pA + 0.5;
      const dA = 64 + pA * winLen;
      const dB = 64 + pB * winLen;

      const posA = writeIdx - dA;
      const idxA0 = Math.floor(posA) & mask;
      const idxA1 = (idxA0 + 1) & mask;
      const fracA = posA - Math.floor(posA);
      const sA = ring[idxA0] * (1 - fracA) + ring[idxA1] * fracA;

      const posB = writeIdx - dB;
      const idxB0 = Math.floor(posB) & mask;
      const idxB1 = (idxB0 + 1) & mask;
      const fracB = posB - Math.floor(posB);
      const sB = ring[idxB0] * (1 - fracB) + ring[idxB1] * fracB;

      const wA = 0.5 * (1.0 - Math.cos(6.28318530718 * pA));
      out[i] = sA * wA + sB * (1.0 - wA);

      writeIdx = (writeIdx + 1) & mask;
      phase += step;
      if (phase >= 1.0) phase -= 1.0;
    }
  };
  return node;
}

/**
 * Builds a live dual-path (wet heavy baritone / dry bypass) WebAudio vocal processor
 * routed into a WebRTC-compatible MediaStream so toggling never drops peer connections.
 */
export async function createSheruVoiceProcessor(
  rawStream: MediaStream,
  initialEnabled = true
): Promise<SheruVoiceHandle> {
  const sharedCtx = getSharedAudioContext();
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!sharedCtx && !AudioCtx) {
    return {
      processedStream: rawStream,
      setEnabled: () => {},
      isEnabled: () => false,
      destroy: () => {},
    };
  }

  const ownsCtx = !sharedCtx;
  const ctx = sharedCtx || new AudioCtx({ latencyHint: 'interactive' });
  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => {});
  }

  const source = ctx.createMediaStreamSource(rawStream);
  const dest = ctx.createMediaStreamDestination();

  const dryGain = ctx.createGain();
  const wetGain = ctx.createGain();
  let active = initialEnabled;
  dryGain.gain.value = active ? 0 : 1;
  wetGain.gain.value = active ? 1 : 0;

  source.connect(dryGain);
  dryGain.connect(dest);

  let workletUrl = '';
  let pitchNode: AudioNode;
  try {
    if (ctx.audioWorklet) {
      const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
      workletUrl = URL.createObjectURL(blob);
      await ctx.audioWorklet.addModule(workletUrl);
      pitchNode = new AudioWorkletNode(ctx, 'sheru-pitch-processor', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
      });
    } else {
      pitchNode = attachScriptPitchFallback(ctx);
    }
  } catch {
    pitchNode = attachScriptPitchFallback(ctx);
  }

  // Chest-resonance & authority vocal shaping chain
  const rumbleCut = ctx.createBiquadFilter();
  rumbleCut.type = 'highpass';
  rumbleCut.frequency.value = 55;
  rumbleCut.Q.value = 0.7;

  const chestBass = ctx.createBiquadFilter();
  chestBass.type = 'lowshelf';
  chestBass.frequency.value = 135;
  chestBass.gain.value = 9.5;

  const mudTrim = ctx.createBiquadFilter();
  mudTrim.type = 'peaking';
  mudTrim.frequency.value = 420;
  mudTrim.Q.value = 1.2;
  mudTrim.gain.value = -3.0;

  const presence = ctx.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 2350;
  presence.Q.value = 1.1;
  presence.gain.value = 4.0;

  const warmDrive = ctx.createWaveShaper();
  warmDrive.curve = createWarmDriveCurve();
  warmDrive.oversample = '2x';

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.knee.value = 12;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.14;

  const wetOutGain = ctx.createGain();
  wetOutGain.gain.value = 1.18;

  source.connect(rumbleCut);
  rumbleCut.connect(pitchNode);
  pitchNode.connect(chestBass);
  chestBass.connect(mudTrim);
  mudTrim.connect(presence);
  presence.connect(warmDrive);
  warmDrive.connect(comp);
  comp.connect(wetOutGain);
  wetOutGain.connect(wetGain);
  wetGain.connect(dest);

  // Sync mute state on raw track so peer track remains enabled/muted cleanly
  const rawTrack = rawStream.getAudioTracks()[0];
  const outTrack = dest.stream.getAudioTracks()[0];
  if (rawTrack && outTrack) {
    outTrack.enabled = rawTrack.enabled;
  }

  return {
    processedStream: dest.stream,
    setEnabled: (enabled: boolean) => {
      active = enabled;
      const now = ctx.currentTime;
      dryGain.gain.cancelScheduledValues(now);
      wetGain.gain.cancelScheduledValues(now);
      dryGain.gain.setTargetAtTime(enabled ? 0 : 1, now, 0.025);
      wetGain.gain.setTargetAtTime(enabled ? 1 : 0, now, 0.025);
    },
    isEnabled: () => active,
    destroy: () => {
      try {
        source.disconnect();
      } catch {}
      try {
        pitchNode.disconnect();
      } catch {}
      try {
        wetOutGain.disconnect();
        dryGain.disconnect();
        wetGain.disconnect();
      } catch {}
      if (workletUrl) {
        try {
          URL.revokeObjectURL(workletUrl);
        } catch {}
      }
      if (ownsCtx) {
        ctx.close().catch(() => {});
      }
    },
  };
}

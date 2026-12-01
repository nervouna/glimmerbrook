import { createRng } from '../sim/rng';

export type ReverbPreset = 'pastoral' | 'cavern' | 'hearth';

export interface StereoReverbIR {
  readonly left: Float32Array;
  readonly right: Float32Array;
  readonly length: number;
  readonly sampleRate: number;
}

export interface MasteringState {
  readonly initialized: boolean;
  readonly eqEnabled: boolean;
  readonly lowShelfHz: number;
  readonly lowShelfGainDb: number;
  readonly highShelfHz: number;
  readonly highShelfGainDb: number;
  readonly compressorThresholdDb: number;
  readonly compressorKneeDb: number;
  readonly compressorRatio: number;
  readonly compressorAttackSec: number;
  readonly compressorReleaseSec: number;
  readonly ceilingGain: number;
  readonly reverbPreset: ReverbPreset;
  readonly hasReverbIR: boolean;
  readonly sfxReverbWet: number;
  readonly musicReverbWet: number;
}

export interface AudioEngineOptions {
  contextFactory?: () => AudioContext | null;
  reverbDurationSec?: number;
  reverbDecay?: number;
  reverbWetLevel?: number;
  musicReverbWetLevel?: number;
  reverbPreset?: ReverbPreset;
}

const MASTER_LOW_SHELF_HZ = 120;
const MASTER_LOW_SHELF_GAIN_DB = 1.8;
const MASTER_HIGH_SHELF_HZ = 8500;
const MASTER_HIGH_SHELF_GAIN_DB = -1.5;
const MASTER_COMP_THRESHOLD_DB = -14;
const MASTER_COMP_KNEE_DB = 12;
const MASTER_COMP_RATIO = 3;
const MASTER_COMP_ATTACK_SEC = 0.008;
const MASTER_COMP_RELEASE_SEC = 0.18;
const MASTER_CEILING_GAIN = 0.92;

interface ReverbPresetConfig {
  readonly durationSec: number;
  readonly decay: number;
  readonly sfxWetScale: number;
  readonly musicWetScale: number;
  readonly seedLeft: number;
  readonly seedRight: number;
  readonly tailGain: number;
  readonly lpStart: number;
  readonly lpSpan: number;
  readonly earlyTaps: ReadonlyArray<{ timeSec: number; gainL: number; gainR: number }>;
}

const REVERB_PRESET_CONFIG: Record<ReverbPreset, ReverbPresetConfig> = {
  pastoral: {
    durationSec: 1.15,
    decay: 4.2,
    sfxWetScale: 1.0,
    musicWetScale: 1.0,
    seedLeft: 0x5256424c,
    seedRight: 0x52564252,
    tailGain: 0.55,
    lpStart: 0.42,
    lpSpan: 0.24,
    earlyTaps: [
      { timeSec: 0.011, gainL: 0.28, gainR: 0.19 },
      { timeSec: 0.019, gainL: 0.16, gainR: 0.25 },
      { timeSec: 0.031, gainL: 0.21, gainR: 0.14 },
      { timeSec: 0.044, gainL: 0.12, gainR: 0.18 },
    ],
  },
  cavern: {
    durationSec: 2.1,
    decay: 2.6,
    sfxWetScale: 1.65,
    musicWetScale: 1.45,
    seedLeft: 0x4341564c,
    seedRight: 0x43415652,
    tailGain: 0.62,
    lpStart: 0.58,
    lpSpan: 0.28,
    earlyTaps: [
      { timeSec: 0.017, gainL: 0.32, gainR: 0.18 },
      { timeSec: 0.033, gainL: 0.18, gainR: 0.3 },
      { timeSec: 0.054, gainL: 0.26, gainR: 0.22 },
      { timeSec: 0.081, gainL: 0.16, gainR: 0.24 },
      { timeSec: 0.118, gainL: 0.14, gainR: 0.12 },
    ],
  },
  hearth: {
    durationSec: 0.72,
    decay: 5.4,
    sfxWetScale: 0.72,
    musicWetScale: 0.75,
    seedLeft: 0x4852544c,
    seedRight: 0x48525452,
    tailGain: 0.46,
    lpStart: 0.3,
    lpSpan: 0.18,
    earlyTaps: [
      { timeSec: 0.007, gainL: 0.24, gainR: 0.2 },
      { timeSec: 0.013, gainL: 0.16, gainR: 0.22 },
      { timeSec: 0.021, gainL: 0.14, gainR: 0.11 },
    ],
  },
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(1, value));
}

function clampSample(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(-0.98, Math.min(0.98, value));
}

function defaultContextFactory(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as Window & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

export function generateStereoReverbIR(
  sampleRate: number,
  durationSec?: number,
  decay?: number,
  preset: ReverbPreset = 'pastoral',
): StereoReverbIR {
  const config = REVERB_PRESET_CONFIG[preset];
  const resolvedDuration = durationSec ?? config.durationSec;
  const resolvedDecay = decay ?? config.decay;
  const safeRate = Math.max(8000, Math.round(sampleRate));
  const length = Math.max(256, Math.round(safeRate * Math.max(0.1, resolvedDuration)));
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  const rngL = createRng(config.seedLeft);
  const rngR = createRng(config.seedRight);

  const fadeSamples = Math.max(1, Math.round(safeRate * 0.005));

  let lpL = 0;
  let lpR = 0;

  for (let i = 0; i < length; i += 1) {
    const t = i / safeRate;
    const progress = i / length;
    const fadeIn = i < fadeSamples ? i / fadeSamples : 1;
    const envelope = Math.exp(-t * resolvedDecay) * (1 - progress * 0.18) * fadeIn;

    const whiteL = rngL.next() * 2 - 1;
    const whiteR = rngR.next() * 2 - 1;
    const alpha = Math.max(0.05, config.lpStart - progress * config.lpSpan);
    lpL += alpha * (whiteL - lpL);
    lpR += alpha * (whiteR - lpR);

    left[i] = clampSample(lpL * envelope * config.tailGain);
    right[i] = clampSample(lpR * envelope * config.tailGain);
  }

  for (const tap of config.earlyTaps) {
    const idx = Math.min(length - 1, Math.round(tap.timeSec * safeRate));
    left[idx] = clampSample((left[idx] ?? 0) + tap.gainL);
    right[idx] = clampSample((right[idx] ?? 0) + tap.gainR);
  }

  return { left, right, length, sampleRate: safeRate };
}

export class AudioEngine {
  private readonly contextFactory: () => AudioContext | null;
  private readonly customReverbDurationSec: number | undefined;
  private readonly customReverbDecay: number | undefined;
  private readonly reverbWetLevel: number;
  private readonly musicReverbWetLevel: number;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private lowShelfFilter: BiquadFilterNode | null = null;
  private highShelfFilter: BiquadFilterNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbSendGain: GainNode | null = null;
  private musicReverbSendGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private ceilingGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private readonly irBufferCache = new Map<ReverbPreset, AudioBuffer>();

  private masterVolume = 0.85;
  private musicVolume = 0.7;
  private sfxVolume = 0.9;
  private muted = false;
  private reverbPreset: ReverbPreset;
  private eqEnabled = false;
  private hasReverbIR = false;
  private disposed = false;
  private gestureAttached = false;

  constructor(options: AudioEngineOptions = {}) {
    this.contextFactory = options.contextFactory ?? defaultContextFactory;
    this.customReverbDurationSec = options.reverbDurationSec;
    this.customReverbDecay = options.reverbDecay;
    this.reverbWetLevel = options.reverbWetLevel ?? 0.2;
    this.musicReverbWetLevel = options.musicReverbWetLevel ?? 0.28;
    this.reverbPreset = options.reverbPreset ?? 'pastoral';
    this.attachGestureUnlock();
  }

  getContext(): AudioContext | null {
    if (this.disposed) {
      return null;
    }
    return this.ctx;
  }

  getCurrentTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  getSfxInput(): AudioNode | null {
    return this.sfxGain;
  }

  getMusicInput(): AudioNode | null {
    return this.musicGain;
  }

  getReverbSendInput(): AudioNode | null {
    return this.reverbSendGain;
  }

  getMusicReverbSendInput(): AudioNode | null {
    return this.musicReverbSendGain;
  }

  getNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) {
      return null;
    }
    if (!this.noiseBuffer) {
      const length = Math.max(1024, Math.round(this.ctx.sampleRate * 1.0));
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      const rng = createRng(0x4e4f4953);
      for (let i = 0; i < length; i += 1) {
        data[i] = rng.next() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.noiseBuffer;
  }

  hasStereoReverbIR(): boolean {
    return this.hasReverbIR;
  }

  getReverbPreset(): ReverbPreset {
    return this.reverbPreset;
  }

  setReverbPreset(preset: ReverbPreset): void {
    if (this.disposed) {
      return;
    }
    const changed = preset !== this.reverbPreset;
    this.reverbPreset = preset;
    if (!this.ctx || !this.convolver || !changed) {
      return;
    }

    const irBuffer = this.getOrCreateIRBuffer(this.ctx, preset);
    this.convolver.buffer = irBuffer;
    this.hasReverbIR = true;
    this.applyReverbWetLevels(this.ctx.currentTime);
  }

  getMasteringState(): MasteringState {
    const wet = this.computePresetWetLevels(this.reverbPreset);
    return {
      initialized: this.ctx !== null,
      eqEnabled: this.eqEnabled,
      lowShelfHz: MASTER_LOW_SHELF_HZ,
      lowShelfGainDb: MASTER_LOW_SHELF_GAIN_DB,
      highShelfHz: MASTER_HIGH_SHELF_HZ,
      highShelfGainDb: MASTER_HIGH_SHELF_GAIN_DB,
      compressorThresholdDb: MASTER_COMP_THRESHOLD_DB,
      compressorKneeDb: MASTER_COMP_KNEE_DB,
      compressorRatio: MASTER_COMP_RATIO,
      compressorAttackSec: MASTER_COMP_ATTACK_SEC,
      compressorReleaseSec: MASTER_COMP_RELEASE_SEC,
      ceilingGain: MASTER_CEILING_GAIN,
      reverbPreset: this.reverbPreset,
      hasReverbIR: this.hasReverbIR,
      sfxReverbWet: wet.sfxWet,
      musicReverbWet: wet.musicWet,
    };
  }

  async unlock(): Promise<boolean> {
    if (this.disposed) {
      return false;
    }
    if (!this.ensureGraph()) {
      return false;
    }
    const ctx = this.ctx;
    if (!ctx) {
      return false;
    }
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      this.applyBusGains();
      if (ctx.state === 'running') {
        this.detachGestureUnlock();
      }
      return true;
    } catch {
      return false;
    }
  }

  setMasterVolume(value: number): void {
    this.masterVolume = clamp01(value);
    this.applyBusGains();
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  setMusicVolume(value: number): void {
    this.musicVolume = clamp01(value);
    this.applyBusGains();
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  setSfxVolume(value: number): void {
    this.sfxVolume = clamp01(value);
    this.applyBusGains();
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyBusGains();
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.detachGestureUnlock();

    this.musicGain?.disconnect();
    this.sfxGain?.disconnect();
    this.reverbSendGain?.disconnect();
    this.musicReverbSendGain?.disconnect();
    this.convolver?.disconnect();
    this.masterGain?.disconnect();
    this.lowShelfFilter?.disconnect();
    this.highShelfFilter?.disconnect();
    this.compressor?.disconnect();
    this.ceilingGain?.disconnect();

    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
    }

    this.ctx = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.reverbSendGain = null;
    this.musicReverbSendGain = null;
    this.convolver = null;
    this.masterGain = null;
    this.lowShelfFilter = null;
    this.highShelfFilter = null;
    this.compressor = null;
    this.ceilingGain = null;
    this.noiseBuffer = null;
    this.irBufferCache.clear();
    this.eqEnabled = false;
    this.hasReverbIR = false;
  }

  private computePresetWetLevels(preset: ReverbPreset): { sfxWet: number; musicWet: number } {
    const config = REVERB_PRESET_CONFIG[preset];
    return {
      sfxWet: clamp01(this.reverbWetLevel * config.sfxWetScale),
      musicWet: clamp01(this.musicReverbWetLevel * config.musicWetScale),
    };
  }

  private getOrCreateIRBuffer(ctx: AudioContext, preset: ReverbPreset): AudioBuffer {
    const cached = this.irBufferCache.get(preset);
    if (cached) {
      return cached;
    }
    const useCustom = preset === 'pastoral';
    const ir = generateStereoReverbIR(
      ctx.sampleRate,
      useCustom ? this.customReverbDurationSec : undefined,
      useCustom ? this.customReverbDecay : undefined,
      preset,
    );
    const irBuffer = ctx.createBuffer(2, ir.length, ir.sampleRate);
    irBuffer.getChannelData(0).set(ir.left);
    irBuffer.getChannelData(1).set(ir.right);
    this.irBufferCache.set(preset, irBuffer);
    return irBuffer;
  }

  private applyReverbWetLevels(now: number): void {
    const { sfxWet, musicWet } = this.computePresetWetLevels(this.reverbPreset);
    if (this.reverbSendGain) {
      if (typeof this.reverbSendGain.gain.setTargetAtTime === 'function') {
        this.reverbSendGain.gain.setTargetAtTime(sfxWet, now, 0.08);
      } else {
        this.reverbSendGain.gain.value = sfxWet;
      }
    }
    if (this.musicReverbSendGain) {
      if (typeof this.musicReverbSendGain.gain.setTargetAtTime === 'function') {
        this.musicReverbSendGain.gain.setTargetAtTime(musicWet, now, 0.08);
      } else {
        this.musicReverbSendGain.gain.value = musicWet;
      }
    }
  }

  private ensureGraph(): boolean {
    if (this.ctx) {
      return true;
    }
    const ctx = this.contextFactory();
    if (!ctx) {
      return false;
    }
    this.ctx = ctx;

    const masterGain = ctx.createGain();
    const musicGain = ctx.createGain();
    const sfxGain = ctx.createGain();
    const reverbSendGain = ctx.createGain();
    const musicReverbSendGain = ctx.createGain();
    const convolver = ctx.createConvolver();
    const compressor = ctx.createDynamicsCompressor();
    const ceilingGain = ctx.createGain();

    const { sfxWet, musicWet } = this.computePresetWetLevels(this.reverbPreset);
    masterGain.gain.value = 0;
    musicGain.gain.value = this.musicVolume;
    sfxGain.gain.value = this.sfxVolume;
    reverbSendGain.gain.value = sfxWet;
    musicReverbSendGain.gain.value = musicWet;
    ceilingGain.gain.value = MASTER_CEILING_GAIN;

    compressor.threshold.value = MASTER_COMP_THRESHOLD_DB;
    compressor.knee.value = MASTER_COMP_KNEE_DB;
    compressor.ratio.value = MASTER_COMP_RATIO;
    compressor.attack.value = MASTER_COMP_ATTACK_SEC;
    compressor.release.value = MASTER_COMP_RELEASE_SEC;

    convolver.buffer = this.getOrCreateIRBuffer(ctx, this.reverbPreset);
    this.hasReverbIR = true;

    musicGain.connect(masterGain);
    musicGain.connect(musicReverbSendGain);
    musicReverbSendGain.connect(convolver);
    sfxGain.connect(masterGain);
    sfxGain.connect(reverbSendGain);
    reverbSendGain.connect(convolver);
    convolver.connect(masterGain);

    let lowShelfFilter: BiquadFilterNode | null = null;
    let highShelfFilter: BiquadFilterNode | null = null;
    const maybeCreateBiquad = (
      ctx as AudioContext & { createBiquadFilter?: () => BiquadFilterNode }
    ).createBiquadFilter;

    if (typeof maybeCreateBiquad === 'function') {
      lowShelfFilter = maybeCreateBiquad.call(ctx);
      highShelfFilter = maybeCreateBiquad.call(ctx);

      lowShelfFilter.type = 'lowshelf';
      lowShelfFilter.frequency.value = MASTER_LOW_SHELF_HZ;
      if (lowShelfFilter.gain && typeof lowShelfFilter.gain.value === 'number') {
        lowShelfFilter.gain.value = MASTER_LOW_SHELF_GAIN_DB;
      }

      highShelfFilter.type = 'highshelf';
      highShelfFilter.frequency.value = MASTER_HIGH_SHELF_HZ;
      if (highShelfFilter.gain && typeof highShelfFilter.gain.value === 'number') {
        highShelfFilter.gain.value = MASTER_HIGH_SHELF_GAIN_DB;
      }

      masterGain.connect(lowShelfFilter);
      lowShelfFilter.connect(highShelfFilter);
      highShelfFilter.connect(compressor);
      this.eqEnabled = true;
    } else {
      masterGain.connect(compressor);
      this.eqEnabled = false;
    }

    compressor.connect(ceilingGain);
    ceilingGain.connect(ctx.destination);

    this.masterGain = masterGain;
    this.lowShelfFilter = lowShelfFilter;
    this.highShelfFilter = highShelfFilter;
    this.musicGain = musicGain;
    this.sfxGain = sfxGain;
    this.reverbSendGain = reverbSendGain;
    this.musicReverbSendGain = musicReverbSendGain;
    this.convolver = convolver;
    this.compressor = compressor;
    this.ceilingGain = ceilingGain;

    this.applyBusGains();
    return true;
  }

  private applyBusGains(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const masterTarget = this.muted ? 0 : this.masterVolume;
    this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.015);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.015);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.015);
  }

  private attachGestureUnlock(): void {
    if (this.gestureAttached || typeof window === 'undefined') {
      return;
    }
    this.gestureAttached = true;
    window.addEventListener('pointerdown', this.handleGesture, { passive: true });
    window.addEventListener('keydown', this.handleGesture, { passive: true });
  }

  private detachGestureUnlock(): void {
    if (!this.gestureAttached || typeof window === 'undefined') {
      return;
    }
    this.gestureAttached = false;
    window.removeEventListener('pointerdown', this.handleGesture);
    window.removeEventListener('keydown', this.handleGesture);
  }

  private readonly handleGesture = (): void => {
    void this.unlock();
  };
}

import { createRng } from '../sim/rng';

export interface StereoReverbIR {
  readonly left: Float32Array;
  readonly right: Float32Array;
  readonly length: number;
  readonly sampleRate: number;
}

export interface AudioEngineOptions {
  contextFactory?: () => AudioContext | null;
  reverbDurationSec?: number;
  reverbDecay?: number;
  reverbWetLevel?: number;
  musicReverbWetLevel?: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(1, value));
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
  durationSec = 1.15,
  decay = 4.2,
): StereoReverbIR {
  const safeRate = Math.max(8000, Math.round(sampleRate));
  const length = Math.max(256, Math.round(safeRate * Math.max(0.1, durationSec)));
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  const rngL = createRng(0x5256424c);
  const rngR = createRng(0x52564252);

  const fadeSamples = Math.max(1, Math.round(safeRate * 0.005));
  const earlyTaps = [
    { timeSec: 0.011, gainL: 0.28, gainR: 0.19 },
    { timeSec: 0.019, gainL: 0.16, gainR: 0.25 },
    { timeSec: 0.031, gainL: 0.21, gainR: 0.14 },
    { timeSec: 0.044, gainL: 0.12, gainR: 0.18 },
  ];

  let lpL = 0;
  let lpR = 0;

  for (let i = 0; i < length; i += 1) {
    const t = i / safeRate;
    const progress = i / length;
    const fadeIn = i < fadeSamples ? i / fadeSamples : 1;
    const envelope = Math.exp(-t * decay) * (1 - progress * 0.18) * fadeIn;

    const whiteL = rngL.next() * 2 - 1;
    const whiteR = rngR.next() * 2 - 1;
    const alpha = 0.42 - progress * 0.24;
    lpL += alpha * (whiteL - lpL);
    lpR += alpha * (whiteR - lpR);

    left[i] = lpL * envelope * 0.55;
    right[i] = lpR * envelope * 0.55;
  }

  for (const tap of earlyTaps) {
    const idx = Math.min(length - 1, Math.round(tap.timeSec * safeRate));
    left[idx] = (left[idx] ?? 0) + tap.gainL;
    right[idx] = (right[idx] ?? 0) + tap.gainR;
  }

  return { left, right, length, sampleRate: safeRate };
}

export class AudioEngine {
  private readonly contextFactory: () => AudioContext | null;
  private readonly reverbDurationSec: number;
  private readonly reverbDecay: number;
  private readonly reverbWetLevel: number;
  private readonly musicReverbWetLevel: number;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbSendGain: GainNode | null = null;
  private musicReverbSendGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private masterVolume = 0.85;
  private musicVolume = 0.7;
  private sfxVolume = 0.9;
  private muted = false;
  private hasReverbIR = false;
  private disposed = false;
  private gestureAttached = false;

  constructor(options: AudioEngineOptions = {}) {
    this.contextFactory = options.contextFactory ?? defaultContextFactory;
    this.reverbDurationSec = options.reverbDurationSec ?? 1.15;
    this.reverbDecay = options.reverbDecay ?? 4.2;
    this.reverbWetLevel = options.reverbWetLevel ?? 0.2;
    this.musicReverbWetLevel = options.musicReverbWetLevel ?? 0.28;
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
    this.compressor?.disconnect();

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
    this.compressor = null;
    this.noiseBuffer = null;
    this.hasReverbIR = false;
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

    masterGain.gain.value = 0;
    musicGain.gain.value = this.musicVolume;
    sfxGain.gain.value = this.sfxVolume;
    reverbSendGain.gain.value = this.reverbWetLevel;
    musicReverbSendGain.gain.value = this.musicReverbWetLevel;

    compressor.threshold.value = -14;
    compressor.knee.value = 12;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.16;

    const ir = generateStereoReverbIR(ctx.sampleRate, this.reverbDurationSec, this.reverbDecay);
    const irBuffer = ctx.createBuffer(2, ir.length, ir.sampleRate);
    irBuffer.getChannelData(0).set(ir.left);
    irBuffer.getChannelData(1).set(ir.right);
    convolver.buffer = irBuffer;
    this.hasReverbIR = true;

    musicGain.connect(masterGain);
    musicGain.connect(musicReverbSendGain);
    musicReverbSendGain.connect(convolver);
    sfxGain.connect(masterGain);
    sfxGain.connect(reverbSendGain);
    reverbSendGain.connect(convolver);
    convolver.connect(masterGain);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    this.masterGain = masterGain;
    this.musicGain = musicGain;
    this.sfxGain = sfxGain;
    this.reverbSendGain = reverbSendGain;
    this.musicReverbSendGain = musicReverbSendGain;
    this.convolver = convolver;
    this.compressor = compressor;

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

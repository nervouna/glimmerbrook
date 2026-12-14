import { STEPS } from '../content/gardenScore';
import { NPC_IDS, type NpcId } from '../content/npcs';
import type { GuestNote } from '../content/guests';
import { guestAnswer, type GardenScore, type ScorePulse } from '../sim/gardenScore';
import { createRng } from '../sim/rng';
import type { Season } from '../sim/state';
import type { AudioEngine } from './AudioEngine';
import { generateKarplusStrongBuffer, midiToFrequency, type MusicSequencer } from './MusicSequencer';

type Part = 'pluck' | 'reed' | 'bass' | 'brush' | NpcId;

const FILLS: Record<NpcId, { step: number; pitches: readonly GuestNote[]; ending: GuestNote }> = {
  mina: { step: 2, pitches: [3, 5], ending: 3 },
  bram: { step: 6, pitches: [4, 2], ending: 4 },
  sora: { step: 9, pitches: [5, 4, 3], ending: 1 },
  oren: { step: 13, pitches: [2, 3, 1], ending: 1 },
};

const ROOT = { spring: 60, summer: 62, autumn: 57, winter: 65 };
const BRIGHTNESS = { spring: 0.5, summer: 0.72, autumn: 0.31, winter: 0.61 };
const INTERVALS = [0, 2, 4, 7, 9];
const LENGTH = {
  pluck: 0.52, reed: 0.38, bass: 0.55, brush: 0.09,
  mina: 0.18, bram: 0.46, sora: 0.32, oren: 0.4,
};

function instrument(ctx: AudioContext, season: Season, part: Part, pitch: GuestNote): AudioBuffer {
  const rate = ctx.sampleRate;
  const duration = LENGTH[part];
  const buffer = ctx.createBuffer(1, Math.round(rate * duration), rate);
  const signal = buffer.getChannelData(0);
  const midi = ROOT[season] + INTERVALS[pitch - 1]!;
  const frequency = midiToFrequency(midi);
  const brightness = BRIGHTNESS[season];
  const rng = createRng(7919 + midi);
  if (part === 'pluck') {
    signal.set(generateKarplusStrongBuffer(rate, frequency, duration, 0.995, brightness, midi));
  }
  let air = 0;
  for (let i = 0; i < signal.length; i++) {
    const t = i / rate;
    const angle = 2 * Math.PI * frequency * t;
    const fade = Math.min(1, (duration - t) / 0.065);
    if (part === 'pluck') {
      signal[i] = signal[i]! * 0.21 * Math.exp(-3 * t) * fade;
    } else if (part === 'bass') {
      const body = Math.sin(angle / 4) + 0.23 * Math.sin(angle / 2);
      signal[i] = body * 0.11 * Math.min(1, t / 0.012) * Math.exp(-5 * t) * fade;
    } else if (part === 'reed') {
      air += (rng.next() * 2 - 1 - air) * 0.22;
      const breath = 2 * angle + 0.16 * Math.sin(32 * t);
      const tone = Math.sin(breath) + brightness * 0.21 * Math.sin(breath * 2) + air * 0.19;
      signal[i] = tone * 0.084 * Math.sin(Math.PI * (t / duration) ** 0.68) ** 2;
    } else if (part === 'mina') {
      const clay = Math.sin(angle) + 0.38 * Math.sin(angle * 2.8);
      signal[i] = clay * 0.11 * Math.min(1, t * 500) * Math.exp(-22 * t) * fade;
    } else if (part === 'bram') {
      const bronze = Math.sin(angle * 2) + 0.32 * Math.sin(angle * 5.1) * Math.exp(-11 * t);
      signal[i] = bronze * 0.071 * Math.min(1, t * 400) * Math.exp(-6 * t) * fade;
    } else if (part === 'sora') {
      const glass = Math.sin(angle * 4 + 0.16 * Math.sin(angle * 2));
      signal[i] = glass * 0.055 * Math.sin(Math.PI * t / duration) ** 2;
    } else if (part === 'oren') {
      const pipe = Math.sin(angle / 2) + 0.16 * Math.sin(1.5 * angle);
      signal[i] = pipe * 0.09 * Math.min(1, t * 24) * Math.exp(-2 * t) * fade;
    } else {
      air += (rng.next() * 2 - 1 - air) * 0.08;
      signal[i] = air * 0.19 * Math.min(1, t / 0.003) * Math.exp(-44 * t) * fade;
    }
  }
  return buffer;
}

export class GardenPlayer {
  private readonly engine: AudioEngine;
  private readonly music: MusicSequencer;
  private readonly sounds = new Map<string, AudioBuffer>();
  private readonly sources = new Set<AudioBufferSourceNode>();
  private score: GardenScore | null = null;
  private parts: readonly NpcId[] = [];
  private season: Season = 'spring';
  private end = STEPS;
  private elapsed = 0;
  private previousTime: number | null = null;
  private next = 0;
  private disposed = false;
  pulse: ScorePulse | null = null;

  constructor(engine: AudioEngine, music: MusicSequencer) {
    this.engine = engine;
    this.music = music;
  }

  play(score: GardenScore, season: Season, loop: boolean, parts: readonly NpcId[] = []): void {
    if (this.disposed) return;
    this.stop();
    this.parts = parts;
    this.score = score;
    this.season = season;
    this.end = loop ? Infinity : STEPS;
    this.elapsed = -0.03;
    this.next = 0;
    this.previousTime = null;
    this.music.setGardenPlaying(true);
    this.update(0);
  }

  setLoop(loop: boolean): void {
    if (!this.score) return;
    if (this.next > this.end) {
      this.play(this.score, this.season, loop, this.parts);
      return;
    }
    const phrases = Math.max(1, Math.ceil(this.next / STEPS));
    this.end = loop ? Infinity : phrases * STEPS;
  }

  audition(pitch: GuestNote, season: Season): void {
    if (this.disposed) return;
    this.stop();
    this.season = season;
    const ctx = this.engine.getContext();
    if (ctx?.state === 'running' && this.audible()) this.sound(ctx, 'pluck', pitch, ctx.currentTime);
  }

  private audible(): boolean {
    return !this.engine.isMuted() && this.engine.getMusicVolume() > 0 && this.engine.getMasterVolume() > 0;
  }

  private sound(ctx: AudioContext, part: Part, pitch: GuestNote, time: number): void {
    const output = this.engine.getMusicInput();
    if (!output) return;
    const key = [this.season, part, pitch].join('/');
    let buffer = this.sounds.get(key);
    if (!buffer) {
      buffer = instrument(ctx, this.season, part, pitch);
      this.sounds.set(key, buffer);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(output);
    source.onended = () => {
      source.disconnect();
      this.sources.delete(source);
    };
    this.sources.add(source);
    source.start(time);
  }

  private schedule(ctx: AudioContext, score: GardenScore, step: number, time: number): void {
    if (step === STEPS) {
      if (this.parts.length === NPC_IDS.length) {
        NPC_IDS.forEach((id, index) => {
          this.sound(ctx, id, FILLS[id].ending, time + index * 0.035);
        });
      }
      if (score.voice || score.notes.some(Boolean)) {
        this.sound(ctx, 'bass', 1, time);
        this.sound(ctx, 'pluck', 1, time);
        this.sound(ctx, 'reed', 4, time + 0.025);
      }
      return;
    }
    for (const id of this.parts) {
      const fill = FILLS[id];
      const note = fill.pitches[step - fill.step];
      if (note) this.sound(ctx, id, note, time);
    }
    const pitch = score.notes[step];
    if (pitch) {
      this.sound(ctx, 'pluck', pitch, time);
      if (step % 4 === 0) {
        this.sound(ctx, 'bass', step === 8 ? 4 : 1, time);
        this.sound(ctx, 'brush', 1, time);
      }
    }
    const answer = guestAnswer(score, step);
    if (answer) this.sound(ctx, 'reed', answer, time);
  }

  update(dt: number): ScorePulse | null {
    const score = this.score;
    const ctx = this.engine.getContext();
    const now = ctx?.state === 'running' ? ctx.currentTime : null;
    const audible = now !== null && this.audible();
    if (!audible) this.silence();
    if (!score) return null;

    const duration = 30 / score.bpm;
    this.elapsed += now !== null && this.previousTime !== null ? now - this.previousTime : dt;
    this.previousTime = now;
    const position = Math.max(0, this.elapsed / duration);
    if (position >= this.end + 2) {
      this.stop();
      return null;
    }

    const current = Math.floor(position);
    this.next = Math.max(this.next, current);
    if (ctx && now !== null && audible) {
      while (this.next * duration <= this.elapsed + 0.12 && this.next <= this.end) {
        const step = this.next === this.end ? STEPS : this.next % STEPS;
        this.schedule(ctx, score, step, now + Math.max(0, this.next * duration - this.elapsed));
        this.next++;
      }
    }
    this.pulse = current >= this.end
      ? { step: STEPS, phase: (position - this.end) / 2 }
      : { step: current % STEPS, phase: position - current };
    return this.pulse;
  }

  private silence(): void {
    for (const source of this.sources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    this.sources.clear();
  }

  stop(): void {
    this.silence();
    if (this.score) this.music.setGardenPlaying(false);
    this.score = null;
    this.pulse = null;
  }

  dispose(): void {
    this.stop();
    this.sounds.clear();
    this.disposed = true;
  }
}

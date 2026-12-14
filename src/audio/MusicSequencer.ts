import { createRng } from '../sim/rng';
import type { Season, Weather, ZoneId } from '../sim/state';
import type { AudioEngine } from './AudioEngine';

export type ThemeId = Season | 'festival' | 'cavern' | 'hearth' | 'heart_event';
export type PluckVoiceKind = 'guitar' | 'kalimba';
export type FanfareKind =
  | 'star_harvest'
  | 'rare_fish'
  | 'tool_upgrade'
  | 'restoration'
  | 'heart_event'
  | 'mastery';

export interface NoteStep {
  readonly step: number;
  readonly midi: number;
  readonly durationSteps: number;
  readonly velocity: number;
  readonly voice?: PluckVoiceKind;
}

export interface ChordStep {
  readonly step: number;
  readonly notes: readonly number[];
  readonly durationSteps: number;
  readonly velocity: number;
}

export interface MusicalTheme {
  readonly id: ThemeId;
  readonly key: string;
  readonly mode: string;
  readonly bpm: number;
  readonly beatsPerBar: number;
  readonly stepsPerBeat: number;
  readonly totalSteps: number;
  readonly primaryPluck: PluckVoiceKind;
  readonly chords: readonly ChordStep[];
  readonly pluck: readonly NoteStep[];
  readonly melody: readonly NoteStep[];
  readonly bass: readonly NoteStep[];
}

export interface MusicContext {
  readonly season: Season;
  readonly minuteOfDay: number;
  readonly weather: Weather;
  readonly zone: ZoneId;
  readonly festivalActive?: boolean;
  readonly celebrationActive?: boolean;
  readonly paused?: boolean;
  readonly titleScreen?: boolean;
  readonly heartEventActive?: boolean;
  readonly cavernFloor?: number;
}

export interface AdaptiveMixState {
  readonly themeId: ThemeId;
  readonly masterGate: number;
  readonly pluckGain: number;
  readonly rhodesGain: number;
  readonly fluteGain: number;
  readonly bassGain: number;
  readonly shimmerGain: number;
  readonly filterCutoffHz: number;
  readonly filterResonanceQ: number;
  readonly rainBedGain: number;
  readonly rainFilterCutoffHz: number;
  readonly nightAmbienceGain: number;
  readonly isIndoor: boolean;
  readonly isRaining: boolean;
  readonly isSnowing: boolean;
  readonly nightWeight: number;
}

const EPS = 0.0001;
const LOOKAHEAD_SEC = 0.12;
const MAX_STEPS_PER_UPDATE = 8;
const MIX_SMOOTH_SEC = 0.18;
const FILTER_SMOOTH_SEC = 0.24;
const BED_SMOOTH_SEC = 0.35;
const DETUNE_PLUS_3_CENTS = Math.pow(2, 3 / 1200);
const DETUNE_MINUS_3_CENTS = Math.pow(2, -3 / 1200);
const VIBRATO_6_CENTS_RATIO = Math.pow(2, 6 / 1200) - 1;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function generateKarplusStrongBuffer(
  sampleRate: number,
  frequencyHz: number,
  durationSec: number,
  damping = 0.994,
  brightness = 0.55,
  seed = 0x4b53504c,
): Float32Array {
  const safeRate = Math.max(8000, Math.round(sampleRate));
  const safeFreq = clamp(frequencyHz, 40, safeRate * 0.4);
  const safeDuration = clamp(durationSec, 0.05, 8);
  const safeDamping = clamp(damping, 0.9, 0.9995);
  const safeBrightness = clamp(brightness, 0.05, 0.98);
  const length = Math.max(64, Math.round(safeRate * safeDuration));

  const period = safeRate / safeFreq;
  const avgWeight = 0.52 - safeBrightness * 0.36;
  const delaySamples = Math.max(2, period - avgWeight);
  const delayInt = Math.floor(delaySamples);
  const frac = delaySamples - delayInt;

  const ringLen = delayInt + 4;
  const ring = new Float32Array(ringLen);
  const rng = createRng(seed >>> 0);

  const exciteLen = delayInt + 1;
  const exciteAlpha = 0.26 + safeBrightness * 0.66;
  let exLp = 0;
  let exMean = 0;
  for (let i = 0; i < exciteLen; i += 1) {
    const raw = rng.next() * 2 - 1;
    exLp += exciteAlpha * (raw - exLp);
    const bodyFundamental = Math.sin((2 * Math.PI * i) / exciteLen) * 0.38;
    const combined = exLp * 0.72 + bodyFundamental;
    ring[i] = combined;
    exMean += combined;
  }
  exMean /= exciteLen;
  for (let i = 0; i < exciteLen; i += 1) {
    ring[i] = (ring[i] ?? 0) - exMean;
  }

  const out = new Float32Array(length);
  const bodyAlpha = 0.22 + safeBrightness * 0.68;
  let writeIdx = exciteLen % ringLen;
  let prevDelayed = ring[0] ?? 0;
  let bodyLp = 0;
  let peak = 0;

  for (let i = 0; i < length; i += 1) {
    const r0 = (writeIdx - delayInt + ringLen) % ringLen;
    const r1 = (writeIdx - delayInt - 1 + ringLen) % ringLen;
    const delayed = (ring[r0] ?? 0) * (1 - frac) + (ring[r1] ?? 0) * frac;
    const filtered = (1 - avgWeight) * delayed + avgWeight * prevDelayed;
    prevDelayed = delayed;

    const nextVal = filtered * safeDamping;
    ring[writeIdx] = nextVal;
    writeIdx = (writeIdx + 1) % ringLen;

    bodyLp += bodyAlpha * (nextVal - bodyLp);
    out[i] = bodyLp;
    const absVal = Math.abs(bodyLp);
    if (absVal > peak) {
      peak = absVal;
    }
  }

  const normScale = peak > EPS ? 0.92 / peak : 1;
  const fadeInSamples = Math.max(1, Math.min(Math.floor(length * 0.05), Math.round(safeRate * 0.0025)));
  const fadeOutSamples = Math.max(8, Math.min(Math.floor(length * 0.2), Math.round(safeRate * 0.045)));
  const tailStart = Math.floor(length * 0.8);

  for (let i = 0; i < length; i += 1) {
    let sample = (out[i] ?? 0) * normScale;
    if (i < fadeInSamples) {
      sample *= i / fadeInSamples;
    }
    if (i >= tailStart) {
      const tailProgress = (i - tailStart) / Math.max(1, length - tailStart);
      sample *= Math.cos(tailProgress * Math.PI * 0.5);
    }
    if (i >= length - fadeOutSamples) {
      const remain = (length - 1 - i) / fadeOutSamples;
      sample *= clamp(remain, 0, 1);
    }
    out[i] = clamp(sample, -1, 1);
  }

  return out;
}

export function generatePinkNoiseBuffer(
  sampleRate: number,
  durationSec = 3.0,
  seed = 0x50494e4b,
): Float32Array {
  const safeRate = Math.max(8000, Math.round(sampleRate));
  const safeDuration = clamp(durationSec, 0.5, 10);
  const length = Math.max(256, Math.round(safeRate * safeDuration));
  const crossfadeLen = Math.max(64, Math.min(Math.floor(length * 0.15), Math.round(safeRate * 0.08)));
  const warmup = 512;
  const totalGen = length + crossfadeLen;
  const raw = new Float32Array(totalGen);

  const rng = createRng(seed >>> 0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = -warmup; i < totalGen; i += 1) {
    const white = rng.next() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
    if (i >= 0) {
      raw[i] = pink;
    }
  }

  const out = new Float32Array(length);
  let mean = 0;
  for (let i = 0; i < length; i += 1) {
    let val = raw[i] ?? 0;
    if (i < crossfadeLen) {
      const t = i / crossfadeLen;
      const wHead = Math.sin(t * Math.PI * 0.5);
      const wTail = Math.cos(t * Math.PI * 0.5);
      val = val * wHead + (raw[length + i] ?? 0) * wTail;
    }
    out[i] = val;
    mean += val;
  }
  mean /= length;

  let peak = 0;
  for (let i = 0; i < length; i += 1) {
    const centered = (out[i] ?? 0) - mean;
    out[i] = centered;
    const absVal = Math.abs(centered);
    if (absVal > peak) {
      peak = absVal;
    }
  }

  const scale = peak > EPS ? 0.85 / peak : 1;
  for (let i = 0; i < length; i += 1) {
    out[i] = clamp((out[i] ?? 0) * scale, -1, 1);
  }
  return out;
}

function buildArpeggioSteps(
  chords: readonly ChordStep[],
  pattern: readonly { offset: number; index: number; octaveShift?: number; velocity: number; durationSteps: number; voice?: PluckVoiceKind }[],
): NoteStep[] {
  const steps: NoteStep[] = [];
  for (const chord of chords) {
    for (const item of pattern) {
      const note = chord.notes[item.index % chord.notes.length];
      if (note === undefined) {
        continue;
      }
      steps.push({
        step: chord.step + item.offset,
        midi: note + (item.octaveShift ?? 0) * 12,
        durationSteps: item.durationSteps,
        velocity: item.velocity,
        voice: item.voice,
      });
    }
  }
  return steps;
}

const SPRING_CHORDS: readonly ChordStep[] = [
  { step: 0, notes: [53, 57, 60, 64], durationSteps: 8, velocity: 0.44 },
  { step: 8, notes: [55, 59, 62, 64], durationSteps: 8, velocity: 0.42 },
  { step: 16, notes: [57, 60, 64, 67], durationSteps: 8, velocity: 0.44 },
  { step: 24, notes: [50, 57, 60, 64], durationSteps: 8, velocity: 0.42 },
  { step: 32, notes: [58, 62, 65, 69], durationSteps: 8, velocity: 0.46 },
  { step: 40, notes: [57, 60, 64, 67], durationSteps: 8, velocity: 0.42 },
  { step: 48, notes: [55, 58, 62, 65], durationSteps: 8, velocity: 0.44 },
  { step: 56, notes: [48, 55, 60, 62], durationSteps: 4, velocity: 0.4 },
  { step: 60, notes: [48, 55, 58, 64], durationSteps: 4, velocity: 0.42 },
];

const SPRING_THEME: MusicalTheme = {
  id: 'spring',
  key: 'F Major',
  mode: 'Lydian Pastoral',
  bpm: 98,
  beatsPerBar: 4,
  stepsPerBeat: 2,
  totalSteps: 64,
  primaryPluck: 'guitar',
  chords: SPRING_CHORDS,
  pluck: buildArpeggioSteps(
    SPRING_CHORDS.filter((c) => c.durationSteps >= 8),
    [
      { offset: 0, index: 0, velocity: 0.62, durationSteps: 3, voice: 'guitar' },
      { offset: 1, index: 1, velocity: 0.5, durationSteps: 3, voice: 'guitar' },
      { offset: 2, index: 2, velocity: 0.56, durationSteps: 3, voice: 'guitar' },
      { offset: 3, index: 3, octaveShift: 1, velocity: 0.42, durationSteps: 2, voice: 'kalimba' },
      { offset: 4, index: 1, velocity: 0.52, durationSteps: 3, voice: 'guitar' },
      { offset: 5, index: 2, velocity: 0.48, durationSteps: 3, voice: 'guitar' },
      { offset: 6, index: 3, velocity: 0.54, durationSteps: 3, voice: 'guitar' },
      { offset: 7, index: 2, octaveShift: 1, velocity: 0.38, durationSteps: 2, voice: 'kalimba' },
    ],
  ).concat([
    { step: 56, midi: 48, durationSteps: 3, velocity: 0.58, voice: 'guitar' },
    { step: 58, midi: 55, durationSteps: 3, velocity: 0.5, voice: 'guitar' },
    { step: 60, midi: 60, durationSteps: 3, velocity: 0.52, voice: 'guitar' },
    { step: 62, midi: 76, durationSteps: 2, velocity: 0.44, voice: 'kalimba' },
  ]),
  melody: [
    { step: 2, midi: 72, durationSteps: 2, velocity: 0.58 },
    { step: 4, midi: 76, durationSteps: 2, velocity: 0.62 },
    { step: 6, midi: 77, durationSteps: 2, velocity: 0.64 },
    { step: 8, midi: 79, durationSteps: 4, velocity: 0.66 },
    { step: 12, midi: 83, durationSteps: 2, velocity: 0.6 },
    { step: 14, midi: 81, durationSteps: 2, velocity: 0.58 },
    { step: 16, midi: 79, durationSteps: 3, velocity: 0.62 },
    { step: 19, midi: 76, durationSteps: 1, velocity: 0.52 },
    { step: 20, midi: 72, durationSteps: 4, velocity: 0.56 },
    { step: 26, midi: 74, durationSteps: 2, velocity: 0.56 },
    { step: 28, midi: 76, durationSteps: 4, velocity: 0.58 },
    { step: 32, midi: 77, durationSteps: 3, velocity: 0.64 },
    { step: 35, midi: 81, durationSteps: 1, velocity: 0.56 },
    { step: 36, midi: 84, durationSteps: 4, velocity: 0.66 },
    { step: 40, midi: 81, durationSteps: 2, velocity: 0.6 },
    { step: 42, midi: 79, durationSteps: 2, velocity: 0.58 },
    { step: 44, midi: 76, durationSteps: 4, velocity: 0.56 },
    { step: 48, midi: 74, durationSteps: 3, velocity: 0.6 },
    { step: 51, midi: 77, durationSteps: 1, velocity: 0.54 },
    { step: 52, midi: 76, durationSteps: 2, velocity: 0.58 },
    { step: 54, midi: 74, durationSteps: 2, velocity: 0.54 },
    { step: 56, midi: 72, durationSteps: 6, velocity: 0.58 },
  ],
  bass: [
    { step: 0, midi: 41, durationSteps: 4, velocity: 0.68 },
    { step: 4, midi: 48, durationSteps: 4, velocity: 0.56 },
    { step: 8, midi: 43, durationSteps: 4, velocity: 0.66 },
    { step: 12, midi: 50, durationSteps: 4, velocity: 0.55 },
    { step: 16, midi: 45, durationSteps: 4, velocity: 0.66 },
    { step: 20, midi: 52, durationSteps: 4, velocity: 0.54 },
    { step: 24, midi: 38, durationSteps: 4, velocity: 0.68 },
    { step: 28, midi: 45, durationSteps: 4, velocity: 0.56 },
    { step: 32, midi: 46, durationSteps: 4, velocity: 0.68 },
    { step: 36, midi: 53, durationSteps: 4, velocity: 0.56 },
    { step: 40, midi: 45, durationSteps: 4, velocity: 0.64 },
    { step: 44, midi: 52, durationSteps: 4, velocity: 0.54 },
    { step: 48, midi: 43, durationSteps: 4, velocity: 0.66 },
    { step: 52, midi: 50, durationSteps: 4, velocity: 0.54 },
    { step: 56, midi: 48, durationSteps: 4, velocity: 0.66 },
    { step: 60, midi: 43, durationSteps: 4, velocity: 0.58 },
  ],
};

const SUMMER_CHORDS: readonly ChordStep[] = [
  { step: 0, notes: [55, 59, 62, 64], durationSteps: 5, velocity: 0.48 },
  { step: 5, notes: [55, 59, 62, 67], durationSteps: 3, velocity: 0.4 },
  { step: 8, notes: [53, 57, 60, 64], durationSteps: 5, velocity: 0.48 },
  { step: 13, notes: [53, 57, 60, 65], durationSteps: 3, velocity: 0.4 },
  { step: 16, notes: [52, 55, 60, 62], durationSteps: 5, velocity: 0.46 },
  { step: 21, notes: [52, 55, 60, 64], durationSteps: 3, velocity: 0.4 },
  { step: 24, notes: [50, 55, 57, 60], durationSteps: 4, velocity: 0.44 },
  { step: 28, notes: [50, 54, 57, 60], durationSteps: 4, velocity: 0.46 },
  { step: 32, notes: [52, 55, 59, 62], durationSteps: 5, velocity: 0.46 },
  { step: 37, notes: [52, 55, 59, 64], durationSteps: 3, velocity: 0.38 },
  { step: 40, notes: [53, 57, 60, 64], durationSteps: 5, velocity: 0.48 },
  { step: 45, notes: [53, 57, 60, 67], durationSteps: 3, velocity: 0.4 },
  { step: 48, notes: [57, 60, 64, 67], durationSteps: 5, velocity: 0.46 },
  { step: 53, notes: [57, 60, 64, 69], durationSteps: 3, velocity: 0.4 },
  { step: 56, notes: [50, 55, 60, 64], durationSteps: 8, velocity: 0.48 },
];

const SUMMER_THEME: MusicalTheme = {
  id: 'summer',
  key: 'G Major',
  mode: 'Mixolydian Sunlit',
  bpm: 106,
  beatsPerBar: 4,
  stepsPerBeat: 2,
  totalSteps: 64,
  primaryPluck: 'kalimba',
  chords: SUMMER_CHORDS,
  pluck: [
    { step: 0, midi: 67, durationSteps: 2, velocity: 0.56, voice: 'kalimba' },
    { step: 2, midi: 71, durationSteps: 2, velocity: 0.52, voice: 'kalimba' },
    { step: 3, midi: 74, durationSteps: 2, velocity: 0.58, voice: 'kalimba' },
    { step: 6, midi: 76, durationSteps: 2, velocity: 0.5, voice: 'guitar' },
    { step: 8, midi: 65, durationSteps: 2, velocity: 0.56, voice: 'kalimba' },
    { step: 10, midi: 69, durationSteps: 2, velocity: 0.52, voice: 'kalimba' },
    { step: 11, midi: 72, durationSteps: 2, velocity: 0.58, voice: 'kalimba' },
    { step: 14, midi: 76, durationSteps: 2, velocity: 0.5, voice: 'guitar' },
    { step: 16, midi: 64, durationSteps: 2, velocity: 0.54, voice: 'kalimba' },
    { step: 18, midi: 67, durationSteps: 2, velocity: 0.52, voice: 'kalimba' },
    { step: 19, midi: 72, durationSteps: 2, velocity: 0.58, voice: 'kalimba' },
    { step: 22, midi: 74, durationSteps: 2, velocity: 0.48, voice: 'guitar' },
    { step: 24, midi: 62, durationSteps: 2, velocity: 0.54, voice: 'guitar' },
    { step: 26, midi: 67, durationSteps: 2, velocity: 0.5, voice: 'kalimba' },
    { step: 28, midi: 66, durationSteps: 2, velocity: 0.54, voice: 'kalimba' },
    { step: 30, midi: 69, durationSteps: 2, velocity: 0.52, voice: 'kalimba' },
    { step: 32, midi: 64, durationSteps: 2, velocity: 0.56, voice: 'kalimba' },
    { step: 34, midi: 67, durationSteps: 2, velocity: 0.5, voice: 'kalimba' },
    { step: 35, midi: 71, durationSteps: 2, velocity: 0.56, voice: 'kalimba' },
    { step: 38, midi: 74, durationSteps: 2, velocity: 0.48, voice: 'guitar' },
    { step: 40, midi: 65, durationSteps: 2, velocity: 0.56, voice: 'kalimba' },
    { step: 42, midi: 69, durationSteps: 2, velocity: 0.52, voice: 'kalimba' },
    { step: 43, midi: 72, durationSteps: 2, velocity: 0.58, voice: 'kalimba' },
    { step: 46, midi: 77, durationSteps: 2, velocity: 0.5, voice: 'kalimba' },
    { step: 48, midi: 69, durationSteps: 2, velocity: 0.54, voice: 'kalimba' },
    { step: 50, midi: 72, durationSteps: 2, velocity: 0.52, voice: 'kalimba' },
    { step: 51, midi: 76, durationSteps: 2, velocity: 0.58, voice: 'kalimba' },
    { step: 54, midi: 79, durationSteps: 2, velocity: 0.5, voice: 'kalimba' },
    { step: 56, midi: 74, durationSteps: 3, velocity: 0.56, voice: 'guitar' },
    { step: 59, midi: 72, durationSteps: 2, velocity: 0.5, voice: 'kalimba' },
    { step: 61, midi: 71, durationSteps: 3, velocity: 0.52, voice: 'kalimba' },
  ],
  melody: [
    { step: 0, midi: 74, durationSteps: 2, velocity: 0.62 },
    { step: 2, midi: 79, durationSteps: 2, velocity: 0.66 },
    { step: 4, midi: 78, durationSteps: 2, velocity: 0.58 },
    { step: 6, midi: 76, durationSteps: 2, velocity: 0.6 },
    { step: 8, midi: 77, durationSteps: 3, velocity: 0.64 },
    { step: 11, midi: 76, durationSteps: 1, velocity: 0.54 },
    { step: 12, midi: 74, durationSteps: 4, velocity: 0.6 },
    { step: 18, midi: 72, durationSteps: 2, velocity: 0.58 },
    { step: 20, midi: 74, durationSteps: 2, velocity: 0.62 },
    { step: 22, midi: 76, durationSteps: 2, velocity: 0.64 },
    { step: 24, midi: 74, durationSteps: 6, velocity: 0.6 },
    { step: 32, midi: 79, durationSteps: 2, velocity: 0.66 },
    { step: 34, midi: 81, durationSteps: 2, velocity: 0.68 },
    { step: 36, midi: 79, durationSteps: 2, velocity: 0.62 },
    { step: 38, midi: 76, durationSteps: 2, velocity: 0.58 },
    { step: 40, midi: 77, durationSteps: 3, velocity: 0.64 },
    { step: 43, midi: 79, durationSteps: 1, velocity: 0.58 },
    { step: 44, midi: 81, durationSteps: 4, velocity: 0.64 },
    { step: 48, midi: 79, durationSteps: 2, velocity: 0.62 },
    { step: 50, midi: 76, durationSteps: 2, velocity: 0.58 },
    { step: 52, midi: 74, durationSteps: 2, velocity: 0.56 },
    { step: 54, midi: 72, durationSteps: 2, velocity: 0.54 },
    { step: 56, midi: 74, durationSteps: 6, velocity: 0.6 },
  ],
  bass: [
    { step: 0, midi: 43, durationSteps: 3, velocity: 0.72 },
    { step: 3, midi: 43, durationSteps: 2, velocity: 0.58 },
    { step: 5, midi: 50, durationSteps: 3, velocity: 0.62 },
    { step: 8, midi: 41, durationSteps: 3, velocity: 0.72 },
    { step: 11, midi: 41, durationSteps: 2, velocity: 0.58 },
    { step: 13, midi: 48, durationSteps: 3, velocity: 0.6 },
    { step: 16, midi: 48, durationSteps: 3, velocity: 0.7 },
    { step: 19, midi: 48, durationSteps: 2, velocity: 0.56 },
    { step: 21, midi: 43, durationSteps: 3, velocity: 0.6 },
    { step: 24, midi: 38, durationSteps: 4, velocity: 0.7 },
    { step: 28, midi: 45, durationSteps: 4, velocity: 0.62 },
    { step: 32, midi: 40, durationSteps: 3, velocity: 0.7 },
    { step: 35, midi: 47, durationSteps: 2, velocity: 0.56 },
    { step: 37, midi: 43, durationSteps: 3, velocity: 0.6 },
    { step: 40, midi: 41, durationSteps: 3, velocity: 0.72 },
    { step: 43, midi: 48, durationSteps: 2, velocity: 0.58 },
    { step: 45, midi: 45, durationSteps: 3, velocity: 0.6 },
    { step: 48, midi: 45, durationSteps: 3, velocity: 0.7 },
    { step: 51, midi: 52, durationSteps: 2, velocity: 0.56 },
    { step: 53, midi: 48, durationSteps: 3, velocity: 0.58 },
    { step: 56, midi: 38, durationSteps: 4, velocity: 0.7 },
    { step: 60, midi: 45, durationSteps: 4, velocity: 0.62 },
  ],
};

const AUTUMN_CHORDS: readonly ChordStep[] = [
  { step: 0, notes: [50, 53, 57, 64], durationSteps: 6, velocity: 0.46 },
  { step: 6, notes: [55, 59, 62, 64], durationSteps: 6, velocity: 0.44 },
  { step: 12, notes: [53, 57, 60, 64], durationSteps: 6, velocity: 0.46 },
  { step: 18, notes: [48, 55, 59, 64], durationSteps: 6, velocity: 0.44 },
  { step: 24, notes: [58, 62, 65, 69], durationSteps: 6, velocity: 0.46 },
  { step: 30, notes: [57, 60, 64, 67], durationSteps: 6, velocity: 0.44 },
  { step: 36, notes: [55, 58, 62, 65], durationSteps: 6, velocity: 0.46 },
  { step: 42, notes: [57, 62, 64, 67], durationSteps: 6, velocity: 0.44 },
];

const AUTUMN_THEME: MusicalTheme = {
  id: 'autumn',
  key: 'D Dorian',
  mode: 'Wistful Waltz',
  bpm: 86,
  beatsPerBar: 3,
  stepsPerBeat: 2,
  totalSteps: 48,
  primaryPluck: 'guitar',
  chords: AUTUMN_CHORDS,
  pluck: buildArpeggioSteps(AUTUMN_CHORDS, [
    { offset: 0, index: 0, velocity: 0.64, durationSteps: 4, voice: 'guitar' },
    { offset: 2, index: 1, velocity: 0.5, durationSteps: 3, voice: 'guitar' },
    { offset: 3, index: 2, velocity: 0.54, durationSteps: 3, voice: 'guitar' },
    { offset: 4, index: 3, velocity: 0.58, durationSteps: 3, voice: 'guitar' },
    { offset: 5, index: 2, velocity: 0.44, durationSteps: 2, voice: 'guitar' },
  ]),
  melody: [
    { step: 0, midi: 74, durationSteps: 3, velocity: 0.62 },
    { step: 3, midi: 76, durationSteps: 1, velocity: 0.54 },
    { step: 4, midi: 77, durationSteps: 2, velocity: 0.6 },
    { step: 6, midi: 79, durationSteps: 4, velocity: 0.64 },
    { step: 10, midi: 81, durationSteps: 2, velocity: 0.58 },
    { step: 12, midi: 76, durationSteps: 4, velocity: 0.62 },
    { step: 16, midi: 74, durationSteps: 2, velocity: 0.56 },
    { step: 18, midi: 72, durationSteps: 6, velocity: 0.58 },
    { step: 24, midi: 77, durationSteps: 3, velocity: 0.64 },
    { step: 27, midi: 76, durationSteps: 1, velocity: 0.54 },
    { step: 28, midi: 74, durationSteps: 2, velocity: 0.6 },
    { step: 30, midi: 76, durationSteps: 4, velocity: 0.62 },
    { step: 34, midi: 72, durationSteps: 2, velocity: 0.56 },
    { step: 36, midi: 74, durationSteps: 4, velocity: 0.6 },
    { step: 40, midi: 72, durationSteps: 2, velocity: 0.54 },
    { step: 42, midi: 69, durationSteps: 6, velocity: 0.56 },
  ],
  bass: [
    { step: 0, midi: 38, durationSteps: 4, velocity: 0.68 },
    { step: 4, midi: 45, durationSteps: 2, velocity: 0.52 },
    { step: 6, midi: 43, durationSteps: 4, velocity: 0.66 },
    { step: 10, midi: 50, durationSteps: 2, velocity: 0.52 },
    { step: 12, midi: 41, durationSteps: 4, velocity: 0.66 },
    { step: 16, midi: 48, durationSteps: 2, velocity: 0.52 },
    { step: 18, midi: 48, durationSteps: 4, velocity: 0.64 },
    { step: 22, midi: 43, durationSteps: 2, velocity: 0.52 },
    { step: 24, midi: 46, durationSteps: 4, velocity: 0.68 },
    { step: 28, midi: 53, durationSteps: 2, velocity: 0.52 },
    { step: 30, midi: 45, durationSteps: 4, velocity: 0.64 },
    { step: 34, midi: 52, durationSteps: 2, velocity: 0.5 },
    { step: 36, midi: 43, durationSteps: 4, velocity: 0.66 },
    { step: 40, midi: 50, durationSteps: 2, velocity: 0.52 },
    { step: 42, midi: 45, durationSteps: 6, velocity: 0.66 },
  ],
};

const WINTER_CHORDS: readonly ChordStep[] = [
  { step: 0, notes: [51, 55, 58, 62], durationSteps: 8, velocity: 0.42 },
  { step: 8, notes: [56, 60, 63, 67], durationSteps: 8, velocity: 0.42 },
  { step: 16, notes: [48, 55, 58, 62], durationSteps: 8, velocity: 0.4 },
  { step: 24, notes: [58, 62, 65, 67], durationSteps: 8, velocity: 0.42 },
  { step: 32, notes: [53, 56, 60, 67], durationSteps: 8, velocity: 0.42 },
  { step: 40, notes: [55, 58, 62, 67], durationSteps: 8, velocity: 0.4 },
  { step: 48, notes: [56, 60, 63, 67], durationSteps: 8, velocity: 0.42 },
  { step: 56, notes: [58, 62, 65, 67], durationSteps: 8, velocity: 0.4 },
];

const WINTER_THEME: MusicalTheme = {
  id: 'winter',
  key: 'Eb Major',
  mode: 'Pentatonic Lullaby',
  bpm: 74,
  beatsPerBar: 4,
  stepsPerBeat: 2,
  totalSteps: 64,
  primaryPluck: 'kalimba',
  chords: WINTER_CHORDS,
  pluck: buildArpeggioSteps(WINTER_CHORDS, [
    { offset: 0, index: 0, octaveShift: 1, velocity: 0.52, durationSteps: 4, voice: 'kalimba' },
    { offset: 2, index: 2, octaveShift: 1, velocity: 0.46, durationSteps: 4, voice: 'kalimba' },
    { offset: 4, index: 3, octaveShift: 1, velocity: 0.5, durationSteps: 4, voice: 'kalimba' },
    { offset: 6, index: 1, octaveShift: 1, velocity: 0.42, durationSteps: 3, voice: 'kalimba' },
  ]),
  melody: [
    { step: 0, midi: 75, durationSteps: 4, velocity: 0.52 },
    { step: 4, midi: 79, durationSteps: 4, velocity: 0.56 },
    { step: 8, midi: 77, durationSteps: 6, velocity: 0.54 },
    { step: 16, midi: 72, durationSteps: 4, velocity: 0.52 },
    { step: 20, midi: 75, durationSteps: 4, velocity: 0.54 },
    { step: 24, midi: 74, durationSteps: 6, velocity: 0.52 },
    { step: 32, midi: 72, durationSteps: 4, velocity: 0.54 },
    { step: 36, midi: 77, durationSteps: 4, velocity: 0.56 },
    { step: 40, midi: 79, durationSteps: 4, velocity: 0.58 },
    { step: 44, midi: 82, durationSteps: 4, velocity: 0.56 },
    { step: 48, midi: 80, durationSteps: 4, velocity: 0.54 },
    { step: 52, midi: 79, durationSteps: 4, velocity: 0.52 },
    { step: 56, midi: 75, durationSteps: 8, velocity: 0.54 },
  ],
  bass: [
    { step: 0, midi: 39, durationSteps: 8, velocity: 0.58 },
    { step: 8, midi: 44, durationSteps: 8, velocity: 0.58 },
    { step: 16, midi: 36, durationSteps: 8, velocity: 0.56 },
    { step: 24, midi: 46, durationSteps: 8, velocity: 0.58 },
    { step: 32, midi: 41, durationSteps: 8, velocity: 0.58 },
    { step: 40, midi: 43, durationSteps: 8, velocity: 0.56 },
    { step: 48, midi: 44, durationSteps: 8, velocity: 0.58 },
    { step: 56, midi: 46, durationSteps: 8, velocity: 0.56 },
  ],
};

const FESTIVAL_CHORDS: readonly ChordStep[] = [
  { step: 0, notes: [48, 55, 60, 64], durationSteps: 4, velocity: 0.48 },
  { step: 4, notes: [48, 55, 60, 67], durationSteps: 4, velocity: 0.44 },
  { step: 8, notes: [50, 57, 62, 66], durationSteps: 8, velocity: 0.48 },
  { step: 16, notes: [57, 60, 64, 67], durationSteps: 8, velocity: 0.46 },
  { step: 24, notes: [55, 59, 62, 64], durationSteps: 8, velocity: 0.48 },
  { step: 32, notes: [53, 57, 60, 64], durationSteps: 8, velocity: 0.48 },
  { step: 40, notes: [52, 55, 59, 62], durationSteps: 8, velocity: 0.46 },
  { step: 48, notes: [50, 57, 60, 64], durationSteps: 8, velocity: 0.46 },
  { step: 56, notes: [55, 60, 62, 67], durationSteps: 4, velocity: 0.46 },
  { step: 60, notes: [55, 59, 62, 65], durationSteps: 4, velocity: 0.48 },
];

const FESTIVAL_THEME: MusicalTheme = {
  id: 'festival',
  key: 'C Major',
  mode: 'Lydian Celebration',
  bpm: 116,
  beatsPerBar: 4,
  stepsPerBeat: 2,
  totalSteps: 64,
  primaryPluck: 'guitar',
  chords: FESTIVAL_CHORDS,
  pluck: buildArpeggioSteps(
    [
      { step: 0, notes: [48, 55, 60, 64], durationSteps: 8, velocity: 0.5 },
      { step: 8, notes: [50, 57, 62, 66], durationSteps: 8, velocity: 0.5 },
      { step: 16, notes: [57, 60, 64, 67], durationSteps: 8, velocity: 0.5 },
      { step: 24, notes: [55, 59, 62, 64], durationSteps: 8, velocity: 0.5 },
      { step: 32, notes: [53, 57, 60, 64], durationSteps: 8, velocity: 0.5 },
      { step: 40, notes: [52, 55, 59, 62], durationSteps: 8, velocity: 0.5 },
      { step: 48, notes: [50, 57, 60, 64], durationSteps: 8, velocity: 0.5 },
      { step: 56, notes: [55, 59, 62, 67], durationSteps: 8, velocity: 0.5 },
    ],
    [
      { offset: 0, index: 0, velocity: 0.66, durationSteps: 2, voice: 'guitar' },
      { offset: 1, index: 2, velocity: 0.56, durationSteps: 2, voice: 'guitar' },
      { offset: 2, index: 3, octaveShift: 1, velocity: 0.58, durationSteps: 2, voice: 'kalimba' },
      { offset: 3, index: 1, velocity: 0.52, durationSteps: 2, voice: 'guitar' },
      { offset: 4, index: 2, velocity: 0.62, durationSteps: 2, voice: 'guitar' },
      { offset: 5, index: 3, velocity: 0.54, durationSteps: 2, voice: 'guitar' },
      { offset: 6, index: 2, octaveShift: 1, velocity: 0.56, durationSteps: 2, voice: 'kalimba' },
      { offset: 7, index: 3, octaveShift: 1, velocity: 0.5, durationSteps: 2, voice: 'kalimba' },
    ],
  ),
  melody: [
    { step: 0, midi: 72, durationSteps: 2, velocity: 0.66 },
    { step: 2, midi: 76, durationSteps: 2, velocity: 0.68 },
    { step: 4, midi: 79, durationSteps: 2, velocity: 0.72 },
    { step: 6, midi: 81, durationSteps: 2, velocity: 0.68 },
    { step: 8, midi: 78, durationSteps: 3, velocity: 0.7 },
    { step: 11, midi: 79, durationSteps: 1, velocity: 0.64 },
    { step: 12, midi: 81, durationSteps: 4, velocity: 0.68 },
    { step: 16, midi: 84, durationSteps: 2, velocity: 0.72 },
    { step: 18, midi: 83, durationSteps: 2, velocity: 0.68 },
    { step: 20, midi: 81, durationSteps: 2, velocity: 0.66 },
    { step: 22, midi: 79, durationSteps: 2, velocity: 0.64 },
    { step: 24, midi: 79, durationSteps: 6, velocity: 0.68 },
    { step: 32, midi: 77, durationSteps: 2, velocity: 0.66 },
    { step: 34, midi: 79, durationSteps: 2, velocity: 0.68 },
    { step: 36, midi: 81, durationSteps: 2, velocity: 0.7 },
    { step: 38, midi: 84, durationSteps: 2, velocity: 0.72 },
    { step: 40, midi: 83, durationSteps: 2, velocity: 0.68 },
    { step: 42, midi: 79, durationSteps: 2, velocity: 0.64 },
    { step: 44, midi: 76, durationSteps: 4, velocity: 0.62 },
    { step: 48, midi: 74, durationSteps: 2, velocity: 0.64 },
    { step: 50, midi: 76, durationSteps: 2, velocity: 0.66 },
    { step: 52, midi: 77, durationSteps: 2, velocity: 0.68 },
    { step: 54, midi: 79, durationSteps: 2, velocity: 0.68 },
    { step: 56, midi: 79, durationSteps: 3, velocity: 0.7 },
    { step: 59, midi: 76, durationSteps: 1, velocity: 0.62 },
    { step: 60, midi: 74, durationSteps: 4, velocity: 0.64 },
  ],
  bass: [
    { step: 0, midi: 48, durationSteps: 2, velocity: 0.72 },
    { step: 2, midi: 43, durationSteps: 2, velocity: 0.6 },
    { step: 4, midi: 48, durationSteps: 2, velocity: 0.68 },
    { step: 6, midi: 45, durationSteps: 2, velocity: 0.6 },
    { step: 8, midi: 50, durationSteps: 2, velocity: 0.72 },
    { step: 10, midi: 45, durationSteps: 2, velocity: 0.6 },
    { step: 12, midi: 50, durationSteps: 2, velocity: 0.68 },
    { step: 14, midi: 47, durationSteps: 2, velocity: 0.6 },
    { step: 16, midi: 45, durationSteps: 2, velocity: 0.7 },
    { step: 18, midi: 40, durationSteps: 2, velocity: 0.58 },
    { step: 20, midi: 45, durationSteps: 2, velocity: 0.66 },
    { step: 22, midi: 43, durationSteps: 2, velocity: 0.6 },
    { step: 24, midi: 43, durationSteps: 4, velocity: 0.72 },
    { step: 28, midi: 47, durationSteps: 4, velocity: 0.62 },
    { step: 32, midi: 41, durationSteps: 2, velocity: 0.72 },
    { step: 34, midi: 48, durationSteps: 2, velocity: 0.6 },
    { step: 36, midi: 41, durationSteps: 2, velocity: 0.68 },
    { step: 38, midi: 45, durationSteps: 2, velocity: 0.6 },
    { step: 40, midi: 40, durationSteps: 4, velocity: 0.7 },
    { step: 44, midi: 47, durationSteps: 4, velocity: 0.6 },
    { step: 48, midi: 38, durationSteps: 4, velocity: 0.7 },
    { step: 52, midi: 45, durationSteps: 4, velocity: 0.6 },
    { step: 56, midi: 43, durationSteps: 4, velocity: 0.72 },
    { step: 60, midi: 47, durationSteps: 4, velocity: 0.66 },
  ],
};

const CAVERN_CHORDS: readonly ChordStep[] = [
  { step: 0, notes: [50, 57, 60, 64], durationSteps: 8, velocity: 0.44 },
  { step: 8, notes: [52, 59, 62, 67], durationSteps: 8, velocity: 0.42 },
  { step: 16, notes: [53, 57, 60, 64], durationSteps: 8, velocity: 0.44 },
  { step: 24, notes: [55, 59, 62, 64], durationSteps: 8, velocity: 0.42 },
  { step: 32, notes: [45, 52, 57, 60], durationSteps: 8, velocity: 0.44 },
  { step: 40, notes: [48, 55, 59, 64], durationSteps: 8, velocity: 0.42 },
  { step: 48, notes: [47, 55, 59, 62], durationSteps: 8, velocity: 0.4 },
  { step: 56, notes: [50, 55, 57, 60], durationSteps: 8, velocity: 0.42 },
];

const CAVERN_THEME: MusicalTheme = {
  id: 'cavern',
  key: 'D Dorian',
  mode: 'Crystalline Echoes',
  bpm: 84,
  beatsPerBar: 4,
  stepsPerBeat: 2,
  totalSteps: 64,
  primaryPluck: 'kalimba',
  chords: CAVERN_CHORDS,
  pluck: buildArpeggioSteps(CAVERN_CHORDS, [
    { offset: 0, index: 0, octaveShift: 1, velocity: 0.56, durationSteps: 3, voice: 'kalimba' },
    { offset: 2, index: 2, octaveShift: 1, velocity: 0.52, durationSteps: 3, voice: 'kalimba' },
    { offset: 3, index: 3, octaveShift: 1, velocity: 0.58, durationSteps: 3, voice: 'kalimba' },
    { offset: 5, index: 1, octaveShift: 1, velocity: 0.48, durationSteps: 2, voice: 'kalimba' },
    { offset: 6, index: 3, octaveShift: 2, velocity: 0.42, durationSteps: 2, voice: 'kalimba' },
  ]),
  melody: [
    { step: 2, midi: 74, durationSteps: 4, velocity: 0.58 },
    { step: 6, midi: 77, durationSteps: 2, velocity: 0.54 },
    { step: 8, midi: 79, durationSteps: 4, velocity: 0.6 },
    { step: 14, midi: 76, durationSteps: 2, velocity: 0.52 },
    { step: 16, midi: 81, durationSteps: 4, velocity: 0.62 },
    { step: 20, midi: 79, durationSteps: 4, velocity: 0.56 },
    { step: 24, midi: 76, durationSteps: 4, velocity: 0.54 },
    { step: 28, midi: 74, durationSteps: 4, velocity: 0.52 },
    { step: 34, midi: 72, durationSteps: 4, velocity: 0.56 },
    { step: 38, midi: 76, durationSteps: 2, velocity: 0.54 },
    { step: 40, midi: 79, durationSteps: 4, velocity: 0.6 },
    { step: 44, midi: 83, durationSteps: 4, velocity: 0.62 },
    { step: 48, midi: 81, durationSteps: 4, velocity: 0.58 },
    { step: 52, midi: 79, durationSteps: 4, velocity: 0.54 },
    { step: 56, midi: 74, durationSteps: 8, velocity: 0.56 },
  ],
  bass: [
    { step: 0, midi: 38, durationSteps: 8, velocity: 0.64 },
    { step: 8, midi: 40, durationSteps: 8, velocity: 0.6 },
    { step: 16, midi: 41, durationSteps: 8, velocity: 0.62 },
    { step: 24, midi: 43, durationSteps: 8, velocity: 0.6 },
    { step: 32, midi: 45, durationSteps: 8, velocity: 0.62 },
    { step: 40, midi: 48, durationSteps: 8, velocity: 0.6 },
    { step: 48, midi: 47, durationSteps: 8, velocity: 0.58 },
    { step: 56, midi: 38, durationSteps: 8, velocity: 0.64 },
  ],
};

const HEARTH_CHORDS: readonly ChordStep[] = [
  { step: 0, notes: [55, 59, 62, 66], durationSteps: 6, velocity: 0.46 },
  { step: 6, notes: [52, 59, 62, 66], durationSteps: 6, velocity: 0.44 },
  { step: 12, notes: [48, 55, 59, 64], durationSteps: 6, velocity: 0.46 },
  { step: 18, notes: [50, 57, 62, 66], durationSteps: 6, velocity: 0.44 },
  { step: 24, notes: [47, 54, 57, 62], durationSteps: 6, velocity: 0.44 },
  { step: 30, notes: [52, 55, 59, 62], durationSteps: 6, velocity: 0.44 },
  { step: 36, notes: [45, 52, 55, 60], durationSteps: 6, velocity: 0.45 },
  { step: 42, notes: [50, 55, 57, 64], durationSteps: 6, velocity: 0.44 },
];

const HEARTH_THEME: MusicalTheme = {
  id: 'hearth',
  key: 'G Major',
  mode: 'Hearthside Waltz',
  bpm: 78,
  beatsPerBar: 3,
  stepsPerBeat: 2,
  totalSteps: 48,
  primaryPluck: 'guitar',
  chords: HEARTH_CHORDS,
  pluck: buildArpeggioSteps(HEARTH_CHORDS, [
    { offset: 0, index: 0, velocity: 0.62, durationSteps: 4, voice: 'guitar' },
    { offset: 2, index: 1, velocity: 0.5, durationSteps: 3, voice: 'guitar' },
    { offset: 3, index: 2, velocity: 0.54, durationSteps: 3, voice: 'guitar' },
    { offset: 4, index: 3, velocity: 0.56, durationSteps: 3, voice: 'guitar' },
    { offset: 5, index: 2, velocity: 0.44, durationSteps: 2, voice: 'guitar' },
  ]),
  melody: [
    { step: 0, midi: 71, durationSteps: 3, velocity: 0.56 },
    { step: 3, midi: 74, durationSteps: 3, velocity: 0.58 },
    { step: 6, midi: 76, durationSteps: 4, velocity: 0.6 },
    { step: 10, midi: 74, durationSteps: 2, velocity: 0.54 },
    { step: 12, midi: 72, durationSteps: 4, velocity: 0.58 },
    { step: 16, midi: 71, durationSteps: 2, velocity: 0.52 },
    { step: 18, midi: 69, durationSteps: 6, velocity: 0.56 },
    { step: 24, midi: 74, durationSteps: 3, velocity: 0.58 },
    { step: 27, midi: 78, durationSteps: 3, velocity: 0.6 },
    { step: 30, midi: 79, durationSteps: 4, velocity: 0.62 },
    { step: 34, midi: 76, durationSteps: 2, velocity: 0.54 },
    { step: 36, midi: 74, durationSteps: 4, velocity: 0.58 },
    { step: 40, midi: 72, durationSteps: 2, velocity: 0.52 },
    { step: 42, midi: 71, durationSteps: 6, velocity: 0.56 },
  ],
  bass: [
    { step: 0, midi: 43, durationSteps: 4, velocity: 0.66 },
    { step: 4, midi: 50, durationSteps: 2, velocity: 0.52 },
    { step: 6, midi: 40, durationSteps: 4, velocity: 0.64 },
    { step: 10, midi: 47, durationSteps: 2, velocity: 0.52 },
    { step: 12, midi: 48, durationSteps: 4, velocity: 0.64 },
    { step: 16, midi: 43, durationSteps: 2, velocity: 0.52 },
    { step: 18, midi: 38, durationSteps: 4, velocity: 0.66 },
    { step: 22, midi: 45, durationSteps: 2, velocity: 0.52 },
    { step: 24, midi: 47, durationSteps: 4, velocity: 0.62 },
    { step: 28, midi: 42, durationSteps: 2, velocity: 0.5 },
    { step: 30, midi: 40, durationSteps: 4, velocity: 0.64 },
    { step: 34, midi: 47, durationSteps: 2, velocity: 0.5 },
    { step: 36, midi: 45, durationSteps: 4, velocity: 0.64 },
    { step: 40, midi: 40, durationSteps: 2, velocity: 0.5 },
    { step: 42, midi: 38, durationSteps: 6, velocity: 0.66 },
  ],
};

const HEART_EVENT_CHORDS: readonly ChordStep[] = [
  { step: 0, notes: [53, 57, 60, 64], durationSteps: 8, velocity: 0.48 },
  { step: 8, notes: [52, 55, 60, 64], durationSteps: 8, velocity: 0.46 },
  { step: 16, notes: [50, 57, 60, 64], durationSteps: 8, velocity: 0.48 },
  { step: 24, notes: [46, 53, 57, 62], durationSteps: 8, velocity: 0.46 },
  { step: 32, notes: [55, 58, 62, 65], durationSteps: 8, velocity: 0.48 },
  { step: 40, notes: [50, 57, 60, 65], durationSteps: 8, velocity: 0.46 },
  { step: 48, notes: [46, 53, 57, 60], durationSteps: 8, velocity: 0.46 },
  { step: 56, notes: [48, 55, 58, 62], durationSteps: 8, velocity: 0.45 },
];

const HEART_EVENT_THEME: MusicalTheme = {
  id: 'heart_event',
  key: 'F Major',
  mode: 'Storybook Nocturne',
  bpm: 72,
  beatsPerBar: 4,
  stepsPerBeat: 2,
  totalSteps: 64,
  primaryPluck: 'guitar',
  chords: HEART_EVENT_CHORDS,
  pluck: buildArpeggioSteps(HEART_EVENT_CHORDS, [
    { offset: 0, index: 0, velocity: 0.56, durationSteps: 4, voice: 'guitar' },
    { offset: 2, index: 1, velocity: 0.48, durationSteps: 3, voice: 'guitar' },
    { offset: 4, index: 2, velocity: 0.52, durationSteps: 3, voice: 'guitar' },
    { offset: 6, index: 3, octaveShift: 1, velocity: 0.42, durationSteps: 3, voice: 'kalimba' },
  ]),
  melody: [
    { step: 0, midi: 69, durationSteps: 4, velocity: 0.6 },
    { step: 4, midi: 72, durationSteps: 4, velocity: 0.64 },
    { step: 8, midi: 76, durationSteps: 6, velocity: 0.66 },
    { step: 14, midi: 74, durationSteps: 2, velocity: 0.58 },
    { step: 16, midi: 72, durationSteps: 4, velocity: 0.62 },
    { step: 20, midi: 74, durationSteps: 4, velocity: 0.6 },
    { step: 24, midi: 77, durationSteps: 6, velocity: 0.66 },
    { step: 30, midi: 76, durationSteps: 2, velocity: 0.58 },
    { step: 32, midi: 79, durationSteps: 4, velocity: 0.66 },
    { step: 36, midi: 77, durationSteps: 4, velocity: 0.64 },
    { step: 40, midi: 76, durationSteps: 4, velocity: 0.62 },
    { step: 44, midi: 74, durationSteps: 4, velocity: 0.58 },
    { step: 48, midi: 72, durationSteps: 4, velocity: 0.6 },
    { step: 52, midi: 74, durationSteps: 4, velocity: 0.62 },
    { step: 56, midi: 72, durationSteps: 8, velocity: 0.6 },
  ],
  bass: [
    { step: 0, midi: 41, durationSteps: 8, velocity: 0.62 },
    { step: 8, midi: 40, durationSteps: 8, velocity: 0.6 },
    { step: 16, midi: 38, durationSteps: 8, velocity: 0.62 },
    { step: 24, midi: 34, durationSteps: 8, velocity: 0.6 },
    { step: 32, midi: 43, durationSteps: 8, velocity: 0.62 },
    { step: 40, midi: 38, durationSteps: 8, velocity: 0.6 },
    { step: 48, midi: 46, durationSteps: 8, velocity: 0.6 },
    { step: 56, midi: 48, durationSteps: 8, velocity: 0.6 },
  ],
};

export const SEASONAL_THEMES: Record<ThemeId, MusicalTheme> = {
  spring: SPRING_THEME,
  summer: SUMMER_THEME,
  autumn: AUTUMN_THEME,
  winter: WINTER_THEME,
  festival: FESTIVAL_THEME,
  cavern: CAVERN_THEME,
  hearth: HEARTH_THEME,
  heart_event: HEART_EVENT_THEME,
};

function computeNightWeight(minuteOfDay: number): number {
  const wrapped = ((minuteOfDay % 1440) + 1440) % 1440;
  if (wrapped >= 360 && wrapped <= 1110) {
    return 0;
  }
  if (wrapped > 1110 && wrapped < 1170) {
    return (wrapped - 1110) / 60;
  }
  if (wrapped >= 1170 || wrapped < 330) {
    return 1;
  }
  return (360 - wrapped) / 30;
}

function computeNightAmbienceFactor(minuteOfDay: number): number {
  const wrapped = ((minuteOfDay % 1440) + 1440) % 1440;
  if (wrapped >= 360 && wrapped < 1140) {
    return 0;
  }
  if (wrapped >= 1140 && wrapped < 1170) {
    return lerp(0.35, 1.0, (wrapped - 1140) / 30);
  }
  if (wrapped >= 1170 || wrapped < 330) {
    return 1.0;
  }
  return clamp((360 - wrapped) / 30, 0, 1);
}

export function computeAdaptiveMixState(context: MusicContext): AdaptiveMixState {
  const isTitle = context.titleScreen === true;
  const isHeartEvent = !isTitle && context.heartEventActive === true;
  const isFestival =
    !isTitle &&
    !isHeartEvent &&
    (context.festivalActive === true || context.celebrationActive === true);
  const isCavern = !isTitle && !isHeartEvent && !isFestival && context.zone === 'cavern';
  const isFarmhouse = !isTitle && !isHeartEvent && !isFestival && context.zone === 'farmhouse';
  const themeId: ThemeId = isTitle
    ? 'spring'
    : isHeartEvent
      ? 'heart_event'
      : isFestival
        ? 'festival'
        : isCavern
          ? 'cavern'
          : isFarmhouse
            ? 'hearth'
            : context.season;

  const isIndoor = !isTitle && (context.zone === 'farmhouse' || context.zone === 'cavern');
  const isRaining = !isTitle && context.weather === 'rainy' && context.season !== 'winter';
  const isSnowing = !isTitle && context.weather === 'rainy' && context.season === 'winter';
  const cavernFloor = clamp(Math.round(context.cavernFloor ?? 1), 1, 10);
  const cavernDepthRatio = (cavernFloor - 1) / 9;

  const rawNightWeight = isTitle ? 0 : computeNightWeight(context.minuteOfDay);
  const effectiveNight = isFestival
    ? rawNightWeight * 0.2
    : isCavern || isHeartEvent
      ? 0
      : rawNightWeight;

  const basePluck = isFestival
    ? 0.94
    : themeId === 'winter'
      ? 0.78
      : isCavern
        ? 0.88
        : isHeartEvent
          ? 0.78
          : 0.85;
  const baseRhodes = isFestival ? 0.76 : isHeartEvent ? 0.84 : isCavern ? 0.74 : 0.72;
  const baseFlute = isFestival
    ? 0.88
    : themeId === 'winter'
      ? 0.62
      : isHeartEvent
        ? 0.82
        : isCavern
          ? 0.72
          : 0.74;
  const baseBass = isFestival ? 0.86 : themeId === 'winter' ? 0.6 : isCavern ? 0.74 : 0.76;

  let pluckGain = lerp(basePluck, 0.36, effectiveNight);
  let rhodesGain = lerp(baseRhodes, 0.84, effectiveNight);
  let fluteGain = lerp(baseFlute, 0, effectiveNight);
  let bassGain = lerp(baseBass, 0, effectiveNight);

  if (isSnowing && !isCavern && !isHeartEvent) {
    fluteGain *= 0.85;
    bassGain *= 0.85;
  }

  if (isFarmhouse) {
    fluteGain *= 0.45;
    pluckGain *= 0.85;
    rhodesGain = Math.min(0.95, rhodesGain * 1.06);
  }

  let filterCutoffHz: number;
  let filterResonanceQ = 0.72;
  if (isTitle) {
    filterCutoffHz = 12800;
  } else if (isHeartEvent) {
    filterCutoffHz = 8200;
  } else if (isCavern) {
    filterCutoffHz = lerp(4200, 1900, cavernDepthRatio);
    filterResonanceQ = lerp(0.85, 1.45, cavernDepthRatio);
  } else if (isIndoor && isRaining) {
    filterCutoffHz = 1350;
  } else if (isIndoor) {
    filterCutoffHz = 1500;
  } else if (isRaining) {
    filterCutoffHz = 2600;
  } else if (isSnowing) {
    filterCutoffHz = 5400;
  } else if (isFestival) {
    filterCutoffHz = 15000;
  } else {
    filterCutoffHz = lerp(14000, 8500, effectiveNight);
  }

  const wrappedMinute = ((context.minuteOfDay % 1440) + 1440) % 1440;
  const isDawn = !isTitle && !isIndoor && wrappedMinute >= 360 && wrappedMinute <= 510;
  const isGoldenHour = !isTitle && !isIndoor && wrappedMinute >= 1020 && wrappedMinute <= 1140;

  let shimmerGain = 0;
  if (isTitle) {
    shimmerGain = 0.14;
  } else {
    if (isDawn) {
      shimmerGain = Math.max(shimmerGain, 0.42);
    }
    if (isGoldenHour) {
      shimmerGain = Math.max(shimmerGain, 0.46);
    }
    if (context.season === 'winter' && !isCavern) {
      shimmerGain = Math.max(shimmerGain, isSnowing ? 0.54 : 0.3);
    }
    if (isHeartEvent) {
      shimmerGain = Math.max(shimmerGain, 0.52);
    }
    if (context.zone === 'cavern') {
      const cavernShimmer =
        cavernFloor >= 8 ? 0.58 : lerp(0.12, 0.24, (cavernFloor - 1) / 6);
      shimmerGain = Math.max(shimmerGain, cavernShimmer);
    }
  }

  const rainBedGain = isRaining && !isCavern && !isHeartEvent ? (isIndoor ? 0.11 : 0.24) : 0;
  const rainFilterCutoffHz = isRaining ? (isIndoor ? 820 : 2600) : 1800;

  const nightFactor =
    !isTitle && !isIndoor && !isRaining && !isHeartEvent && context.season !== 'winter'
      ? computeNightAmbienceFactor(context.minuteOfDay)
      : 0;
  const nightAmbienceGain = nightFactor * (isFestival ? 0.08 : 0.28);

  const masterGate = context.paused ? 0 : isTitle ? 0.72 : 1;

  return {
    themeId,
    masterGate,
    pluckGain,
    rhodesGain,
    fluteGain,
    bassGain,
    shimmerGain,
    filterCutoffHz,
    filterResonanceQ,
    rainBedGain,
    rainFilterCutoffHz,
    nightAmbienceGain,
    isIndoor,
    isRaining,
    isSnowing,
    nightWeight: rawNightWeight,
  };
}

interface SequencerGraph {
  ctx: AudioContext;
  pluckStemGain: GainNode;
  rhodesStemGain: GainNode;
  fluteStemGain: GainNode;
  bassStemGain: GainNode;
  shimmerStemGain: GainNode;
  musicFilter: BiquadFilterNode;
  duckGain: GainNode;
  sequencerGateGain: GainNode;
  rainHissFilter: BiquadFilterNode;
  rainBodyFilter: BiquadFilterNode;
  rainHissGain: GainNode;
  rainBodyGain: GainNode;
  rainFilter: BiquadFilterNode;
  rainBedGain: GainNode;
  nightBedGain: GainNode;
  fanfareBusGain: GainNode;
  rainSource: AudioBufferSourceNode | null;
}

const DEFAULT_MUSIC_CONTEXT: MusicContext = {
  season: 'spring',
  minuteOfDay: 480,
  weather: 'sunny',
  zone: 'homestead',
};

const DEFAULT_MIX_STATE: AdaptiveMixState = computeAdaptiveMixState(DEFAULT_MUSIC_CONTEXT);

export class MusicSequencer {
  private readonly engine: AudioEngine;
  private graph: SequencerGraph | null = null;
  private readonly pluckBufferCache = new Map<string, AudioBuffer>();
  private pinkNoiseBuffer: AudioBuffer | null = null;

  private activeThemeId: ThemeId = 'spring';
  private currentStep = 0;
  private nextStepTime: number | null = null;
  private nextCricketTime: number | null = null;
  private nextOwlTime: number | null = null;
  private ambientRng = createRng(0x4e494748);
  private duckUntilTime = 0;
  private duckActive = false;
  private gardenPlaying = false;
  private elapsedSeconds = 0;
  private contextOverrides: Partial<MusicContext> = {};
  private lastContext: MusicContext = DEFAULT_MUSIC_CONTEXT;
  private lastMixState: AdaptiveMixState = DEFAULT_MIX_STATE;
  private lastFanfare: FanfareKind | null = null;
  private disposed = false;

  constructor(engine: AudioEngine) {
    this.engine = engine;
  }

  setGardenPlaying(playing: boolean): void {
    this.gardenPlaying = playing;
    if (this.graph) this.updateGate(this.graph);
  }

  private updateGate(graph: SequencerGraph): void {
    const gate = this.gardenPlaying ? 0.08 : 1;
    const target = this.engine.isMuted() ? 0 : this.lastMixState.masterGate * gate;
    graph.sequencerGateGain.gain.setTargetAtTime(target, graph.ctx.currentTime, 0.08);
  }

  getActiveThemeId(): ThemeId {
    return this.activeThemeId;
  }

  getCurrentStep(): number {
    return this.currentStep;
  }

  getElapsedSeconds(): number {
    return this.elapsedSeconds;
  }

  getLastMixState(): AdaptiveMixState {
    return this.lastMixState;
  }

  getLastFanfare(): FanfareKind | null {
    return this.lastFanfare;
  }

  getPluckCacheSize(): number {
    return this.pluckBufferCache.size;
  }

  isGraphReady(): boolean {
    return this.graph !== null;
  }

  setContext(context: Partial<MusicContext>): void {
    if (this.disposed) {
      return;
    }
    this.contextOverrides = {
      ...this.contextOverrides,
      ...context,
    };
    const merged: MusicContext = {
      ...this.lastContext,
      ...this.contextOverrides,
    };
    this.lastContext = merged;
    this.lastMixState = computeAdaptiveMixState(merged);
  }

  update(dt: number, context?: MusicContext): void {
    if (this.disposed) {
      return;
    }
    const safeDt = Math.max(0, Number.isFinite(dt) ? dt : 0);
    this.elapsedSeconds += safeDt;

    const resolvedContext: MusicContext = context
      ? {
          ...context,
          heartEventActive: context.heartEventActive ?? this.contextOverrides.heartEventActive,
          cavernFloor: context.cavernFloor ?? this.contextOverrides.cavernFloor,
        }
      : {
          ...this.lastContext,
          ...this.contextOverrides,
        };
    this.lastContext = resolvedContext;

    const mix = computeAdaptiveMixState(resolvedContext);
    this.lastMixState = mix;

    const ctx = this.engine.getContext();
    const musicInput = this.engine.getMusicInput();

    if (mix.themeId !== this.activeThemeId) {
      this.activeThemeId = mix.themeId;
      this.currentStep = 0;
      if (ctx && ctx.state === 'running') {
        const alignTime = ctx.currentTime + 0.06;
        this.nextStepTime =
          this.nextStepTime === null ? alignTime : Math.max(alignTime, this.nextStepTime);
      } else {
        this.nextStepTime = null;
      }
    }

    if (!ctx || !musicInput) {
      return;
    }

    const graph = this.ensureGraph(ctx, musicInput);
    if (ctx.state !== 'running') {
      this.nextStepTime = null;
      this.nextCricketTime = null;
      this.nextOwlTime = null;
      return;
    }

    const now = ctx.currentTime;
    const shouldPlay = !resolvedContext.paused && !this.engine.isMuted();

    if (shouldPlay && mix.rainBedGain > 0.001) {
      this.ensureRainLoopStarted(graph, now);
    }

    this.updateGate(graph);
    graph.pluckStemGain.gain.setTargetAtTime(mix.pluckGain, now, MIX_SMOOTH_SEC);
    graph.rhodesStemGain.gain.setTargetAtTime(mix.rhodesGain, now, MIX_SMOOTH_SEC);
    graph.fluteStemGain.gain.setTargetAtTime(mix.fluteGain, now, MIX_SMOOTH_SEC);
    graph.bassStemGain.gain.setTargetAtTime(mix.bassGain, now, MIX_SMOOTH_SEC);
    graph.shimmerStemGain.gain.setTargetAtTime(mix.shimmerGain, now, MIX_SMOOTH_SEC);
    graph.musicFilter.frequency.setTargetAtTime(mix.filterCutoffHz, now, FILTER_SMOOTH_SEC);
    if (typeof graph.musicFilter.Q.setTargetAtTime === 'function') {
      graph.musicFilter.Q.setTargetAtTime(mix.filterResonanceQ, now, FILTER_SMOOTH_SEC);
    }
    graph.rainBedGain.gain.setTargetAtTime(shouldPlay ? mix.rainBedGain : 0, now, BED_SMOOTH_SEC);
    graph.rainFilter.frequency.setTargetAtTime(mix.rainFilterCutoffHz, now, FILTER_SMOOTH_SEC);
    graph.nightBedGain.gain.setTargetAtTime(
      shouldPlay ? mix.nightAmbienceGain : 0,
      now,
      BED_SMOOTH_SEC,
    );

    if (this.duckActive && now >= this.duckUntilTime) {
      graph.duckGain.gain.setTargetAtTime(1, now, 0.16);
      this.duckActive = false;
    }

    if (!shouldPlay) {
      this.nextStepTime = null;
      this.nextCricketTime = null;
      this.nextOwlTime = null;
      return;
    }

    const theme = SEASONAL_THEMES[this.activeThemeId];
    const stepDurationSec = 60 / (theme.bpm * theme.stepsPerBeat);

    if (this.nextStepTime === null || this.nextStepTime < now - 0.25) {
      this.nextStepTime = now + 0.04;
    }

    let scheduledSteps = 0;
    while (this.nextStepTime <= now + LOOKAHEAD_SEC && scheduledSteps < MAX_STEPS_PER_UPDATE) {
      this.scheduleThemeStep(graph, theme, this.currentStep, this.nextStepTime, stepDurationSec, mix);
      this.currentStep = (this.currentStep + 1) % theme.totalSteps;
      this.nextStepTime += stepDurationSec;
      scheduledSteps += 1;
    }

    if (mix.nightAmbienceGain > 0.005) {
      this.scheduleNightAmbience(graph, now);
    } else {
      this.nextCricketTime = null;
      this.nextOwlTime = null;
    }
  }

  playFanfare(kind: FanfareKind): void {
    this.lastFanfare = kind;
    if (this.disposed) {
      return;
    }
    const ctx = this.engine.getContext();
    const musicInput = this.engine.getMusicInput();
    if (!ctx || !musicInput || ctx.state !== 'running' || this.engine.isMuted()) {
      return;
    }

    const graph = this.ensureGraph(ctx, musicInput);
    const now = ctx.currentTime;
    const duckDuration = kind === 'restoration' || kind === 'mastery' ? 1.55 : 1.2;

    const duckParam = graph.duckGain.gain as AudioParam & {
      cancelScheduledValues?: (cancelTime: number) => AudioParam;
    };
    if (typeof duckParam.cancelScheduledValues === 'function') {
      duckParam.cancelScheduledValues(now);
    }
    graph.duckGain.gain.setTargetAtTime(0.55, now, 0.04);
    this.duckUntilTime = Math.max(this.duckUntilTime, now + duckDuration);
    this.duckActive = true;
    graph.duckGain.gain.setTargetAtTime(1, this.duckUntilTime, 0.16);

    const dest = graph.fanfareBusGain;
    if (kind === 'star_harvest') {
      const notes = [72, 76, 79, 83, 86, 91];
      for (let i = 0; i < notes.length; i += 1) {
        const midi = notes[i];
        if (midi === undefined) continue;
        const start = now + i * 0.068;
        this.triggerPluckVoice(ctx, dest, 'kalimba', midi, start, 0.65, 0.72);
        this.triggerBellShimmer(ctx, dest, midiToFrequency(midi) * 2, start, 0.35, 0.055);
      }
      return;
    }

    if (kind === 'rare_fish') {
      this.triggerRhodesChord(ctx, dest, [55, 59, 62, 66], now, 0.65, 0.52);
      this.triggerRhodesChord(ctx, dest, [60, 64, 67, 71], now + 0.34, 0.9, 0.58);
      const fluteNotes: ReadonlyArray<{ offset: number; midi: number; dur: number }> = [
        { offset: 0.02, midi: 79, dur: 0.14 },
        { offset: 0.14, midi: 81, dur: 0.14 },
        { offset: 0.26, midi: 83, dur: 0.16 },
        { offset: 0.4, midi: 86, dur: 0.65 },
      ];
      for (const n of fluteNotes) {
        this.triggerFluteVoice(ctx, dest, n.midi, now + n.offset, n.dur, 0.64);
      }
      this.triggerPluckVoice(ctx, dest, 'kalimba', 86, now + 0.4, 0.7, 0.62);
      return;
    }

    if (kind === 'tool_upgrade') {
      this.triggerBellShimmer(ctx, dest, midiToFrequency(74), now, 0.48, 0.13);
      this.triggerBellShimmer(ctx, dest, midiToFrequency(81), now + 0.11, 0.55, 0.14);
      this.triggerBellShimmer(ctx, dest, midiToFrequency(86), now + 0.22, 0.75, 0.12);
      this.triggerPluckVoice(ctx, dest, 'kalimba', 74, now, 0.5, 0.6);
      this.triggerPluckVoice(ctx, dest, 'kalimba', 81, now + 0.11, 0.55, 0.65);
      this.triggerRhodesChord(ctx, dest, [50, 57, 61, 64, 69], now + 0.22, 1.05, 0.56);
      return;
    }

    if (kind === 'heart_event') {
      const maj9Notes = [77, 81, 84, 88, 91];
      this.triggerRhodesChord(ctx, dest, [53, 57, 60, 64, 67], now + 0.12, 1.25, 0.56);
      for (let i = 0; i < maj9Notes.length; i += 1) {
        const midi = maj9Notes[i];
        if (midi === undefined) continue;
        const start = now + i * 0.085;
        this.triggerPluckVoice(ctx, dest, i % 2 === 0 ? 'guitar' : 'kalimba', midi, start, 0.85, 0.66);
        this.triggerBellShimmer(ctx, dest, midiToFrequency(midi), start + 0.01, 0.48, 0.055);
      }
      this.triggerFluteVoice(ctx, dest, 84, now + 0.34, 0.7, 0.54);
      return;
    }

    if (kind === 'mastery') {
      const bellNotes = [72, 79, 83, 86, 91];
      for (let i = 0; i < bellNotes.length; i += 1) {
        const midi = bellNotes[i];
        if (midi === undefined) continue;
        const start = now + i * 0.075;
        const freq = midiToFrequency(midi);
        this.triggerBellShimmer(ctx, dest, freq, start, 0.62, 0.12);
        this.triggerBellShimmer(ctx, dest, freq * 2, start + 0.015, 0.42, 0.06);
        this.triggerPluckVoice(ctx, dest, 'kalimba', midi, start, 0.72, 0.64);
      }
      this.triggerRhodesChord(ctx, dest, [48, 55, 60, 64, 67, 71], now + 0.28, 1.35, 0.64);
      this.triggerFluteVoice(ctx, dest, 79, now + 0.32, 0.85, 0.62);
      return;
    }

    const leitmotif: ReadonlyArray<{ offset: number; midi: number; dur: number }> = [
      { offset: 0, midi: 65, dur: 0.28 },
      { offset: 0.22, midi: 69, dur: 0.28 },
      { offset: 0.44, midi: 72, dur: 0.3 },
      { offset: 0.68, midi: 77, dur: 0.85 },
    ];
    for (const note of leitmotif) {
      this.triggerFluteVoice(ctx, dest, note.midi, now + note.offset, note.dur, 0.62);
      this.triggerPluckVoice(ctx, dest, 'kalimba', note.midi + 12, now + note.offset, 0.75, 0.58);
    }
    this.triggerRhodesChord(ctx, dest, [53, 57, 60, 64, 67], now + 0.66, 1.25, 0.62);
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.teardownGraph();
    this.pluckBufferCache.clear();
    this.pinkNoiseBuffer = null;
    this.nextStepTime = null;
    this.nextCricketTime = null;
    this.nextOwlTime = null;
  }

  private ensureGraph(ctx: AudioContext, musicInput: AudioNode): SequencerGraph {
    if (this.graph && this.graph.ctx === ctx) {
      return this.graph;
    }
    if (this.graph) {
      this.teardownGraph();
      this.pluckBufferCache.clear();
      this.pinkNoiseBuffer = null;
    }

    const pluckStemGain = ctx.createGain();
    const rhodesStemGain = ctx.createGain();
    const fluteStemGain = ctx.createGain();
    const bassStemGain = ctx.createGain();
    const shimmerStemGain = ctx.createGain();
    const musicFilter = ctx.createBiquadFilter();
    const duckGain = ctx.createGain();
    const sequencerGateGain = ctx.createGain();

    const rainHissFilter = ctx.createBiquadFilter();
    const rainBodyFilter = ctx.createBiquadFilter();
    const rainHissGain = ctx.createGain();
    const rainBodyGain = ctx.createGain();
    const rainFilter = ctx.createBiquadFilter();
    const rainBedGain = ctx.createGain();

    const nightBedGain = ctx.createGain();
    const fanfareBusGain = ctx.createGain();

    pluckStemGain.gain.value = this.lastMixState.pluckGain;
    rhodesStemGain.gain.value = this.lastMixState.rhodesGain;
    fluteStemGain.gain.value = this.lastMixState.fluteGain;
    bassStemGain.gain.value = this.lastMixState.bassGain;
    shimmerStemGain.gain.value = this.lastMixState.shimmerGain;

    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = this.lastMixState.filterCutoffHz;
    musicFilter.Q.value = this.lastMixState.filterResonanceQ;

    duckGain.gain.value = 1;
    sequencerGateGain.gain.value = 0;

    rainHissFilter.type = 'bandpass';
    rainHissFilter.frequency.value = 1850;
    rainHissFilter.Q.value = 0.65;
    rainHissGain.gain.value = 0.55;

    rainBodyFilter.type = 'lowpass';
    rainBodyFilter.frequency.value = 520;
    rainBodyFilter.Q.value = 0.85;
    rainBodyGain.gain.value = 0.72;

    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = this.lastMixState.rainFilterCutoffHz;
    rainFilter.Q.value = 0.7;

    rainBedGain.gain.value = 0;
    nightBedGain.gain.value = 0;
    fanfareBusGain.gain.value = 0.85;

    pluckStemGain.connect(musicFilter);
    rhodesStemGain.connect(musicFilter);
    fluteStemGain.connect(musicFilter);
    bassStemGain.connect(musicFilter);
    shimmerStemGain.connect(musicFilter);
    musicFilter.connect(duckGain);
    duckGain.connect(sequencerGateGain);

    rainHissFilter.connect(rainHissGain);
    rainBodyFilter.connect(rainBodyGain);
    rainHissGain.connect(rainFilter);
    rainBodyGain.connect(rainFilter);
    rainFilter.connect(rainBedGain);
    rainBedGain.connect(sequencerGateGain);

    nightBedGain.connect(sequencerGateGain);
    sequencerGateGain.connect(musicInput);
    fanfareBusGain.connect(musicInput);

    this.graph = {
      ctx,
      pluckStemGain,
      rhodesStemGain,
      fluteStemGain,
      bassStemGain,
      shimmerStemGain,
      musicFilter,
      duckGain,
      sequencerGateGain,
      rainHissFilter,
      rainBodyFilter,
      rainHissGain,
      rainBodyGain,
      rainFilter,
      rainBedGain,
      nightBedGain,
      fanfareBusGain,
      rainSource: null,
    };
    return this.graph;
  }

  private teardownGraph(): void {
    const graph = this.graph;
    if (!graph) {
      return;
    }
    if (graph.rainSource) {
      try {
        graph.rainSource.stop();
      } catch {
        this.pinkNoiseBuffer = null;
      }
      graph.rainSource.disconnect();
    }
    graph.pluckStemGain.disconnect();
    graph.rhodesStemGain.disconnect();
    graph.fluteStemGain.disconnect();
    graph.bassStemGain.disconnect();
    graph.shimmerStemGain.disconnect();
    graph.musicFilter.disconnect();
    graph.duckGain.disconnect();
    graph.sequencerGateGain.disconnect();
    graph.rainHissFilter.disconnect();
    graph.rainBodyFilter.disconnect();
    graph.rainHissGain.disconnect();
    graph.rainBodyGain.disconnect();
    graph.rainFilter.disconnect();
    graph.rainBedGain.disconnect();
    graph.nightBedGain.disconnect();
    graph.fanfareBusGain.disconnect();
    this.graph = null;
  }

  private ensureRainLoopStarted(graph: SequencerGraph, startTime: number): void {
    if (graph.rainSource) {
      return;
    }
    const ctx = graph.ctx;
    if (!this.pinkNoiseBuffer) {
      const pink = generatePinkNoiseBuffer(ctx.sampleRate, 3.0, 0x5241494e);
      const buffer = ctx.createBuffer(1, pink.length, ctx.sampleRate);
      buffer.getChannelData(0).set(pink);
      this.pinkNoiseBuffer = buffer;
    }
    const source = ctx.createBufferSource();
    source.buffer = this.pinkNoiseBuffer;
    source.loop = true;
    source.connect(graph.rainHissFilter);
    source.connect(graph.rainBodyFilter);
    source.start(startTime);
    graph.rainSource = source;
  }

  private scheduleThemeStep(
    graph: SequencerGraph,
    theme: MusicalTheme,
    step: number,
    startTime: number,
    stepDurationSec: number,
    mix: AdaptiveMixState,
  ): void {
    const ctx = graph.ctx;

    if (mix.rhodesGain > 0.005) {
      for (const chord of theme.chords) {
        if (chord.step === step) {
          const durationSec = Math.max(0.25, chord.durationSteps * stepDurationSec);
          this.triggerRhodesChord(
            ctx,
            graph.rhodesStemGain,
            chord.notes,
            startTime,
            durationSec,
            chord.velocity,
          );
        }
      }
    }

    if (mix.pluckGain > 0.005) {
      const nightSparse = mix.nightWeight >= 0.75 && theme.id !== 'festival';
      for (const note of theme.pluck) {
        if (note.step !== step) {
          continue;
        }
        if (nightSparse && step % 4 !== 0) {
          continue;
        }
        const voiceKind: PluckVoiceKind = nightSparse
          ? 'kalimba'
          : (note.voice ?? theme.primaryPluck);
        const midi = nightSparse && note.midi < 62 ? note.midi + 12 : note.midi;
        const durationSec = Math.max(0.22, note.durationSteps * stepDurationSec * 1.15);
        this.triggerPluckVoice(
          ctx,
          graph.pluckStemGain,
          voiceKind,
          midi,
          startTime,
          durationSec,
          note.velocity,
        );
      }
    }

    if (mix.fluteGain > 0.005) {
      for (const note of theme.melody) {
        if (note.step === step) {
          const durationSec = Math.max(0.18, note.durationSteps * stepDurationSec * 0.96);
          this.triggerFluteVoice(
            ctx,
            graph.fluteStemGain,
            note.midi,
            startTime,
            durationSec,
            note.velocity,
          );
        }
      }
    }

    if (mix.bassGain > 0.005) {
      for (const note of theme.bass) {
        if (note.step === step) {
          const durationSec = Math.max(0.2, note.durationSteps * stepDurationSec * 0.94);
          this.triggerBassVoice(
            ctx,
            graph.bassStemGain,
            note.midi,
            startTime,
            durationSec,
            note.velocity,
          );
        }
      }
    }

    if (mix.shimmerGain > 0.05 && step % 4 === 0) {
      const accentMelody = theme.melody.find((n) => n.step === step);
      const accentChord = theme.chords.find((c) => c.step === step);
      const topChordMidi = accentChord?.notes[accentChord.notes.length - 1];
      const shimmerMidi =
        accentMelody !== undefined
          ? Math.min(96, accentMelody.midi + 12)
          : topChordMidi !== undefined
            ? Math.min(96, topChordMidi + 24)
            : null;
      if (shimmerMidi !== null) {
        const vel = accentMelody?.velocity ?? accentChord?.velocity ?? 0.5;
        this.triggerCelestaVoice(
          ctx,
          graph.shimmerStemGain,
          shimmerMidi,
          startTime,
          Math.max(0.45, stepDurationSec * 2.5),
          vel,
        );
      }
    }
  }

  private triggerCelestaVoice(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    startTime: number,
    durationSec: number,
    velocity: number,
  ): void {
    const freq = midiToFrequency(midi);
    const peakGain = Math.max(EPS, 0.068 * velocity);
    const bodyOsc = ctx.createOscillator();
    const overtoneOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    const overtoneGain = ctx.createGain();

    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(clamp(freq, 80, ctx.sampleRate * 0.42), startTime);

    overtoneOsc.type = 'sine';
    overtoneOsc.frequency.setValueAtTime(clamp(freq * 2, 160, ctx.sampleRate * 0.42), startTime);

    bodyGain.gain.setValueAtTime(EPS, startTime);
    bodyGain.gain.linearRampToValueAtTime(peakGain, startTime + 0.006);
    bodyGain.gain.exponentialRampToValueAtTime(EPS, startTime + Math.max(0.18, durationSec));

    overtoneGain.gain.setValueAtTime(EPS, startTime);
    overtoneGain.gain.linearRampToValueAtTime(peakGain * 0.35, startTime + 0.004);
    overtoneGain.gain.exponentialRampToValueAtTime(
      EPS,
      startTime + Math.max(0.1, durationSec * 0.55),
    );

    bodyOsc.connect(bodyGain);
    overtoneOsc.connect(overtoneGain);
    overtoneGain.connect(bodyGain);
    this.connectWithOptionalPan(ctx, bodyGain, dest, 0.12);

    const stopTime = startTime + Math.max(0.2, durationSec) + 0.03;
    bodyOsc.start(startTime);
    overtoneOsc.start(startTime);
    bodyOsc.stop(stopTime);
    overtoneOsc.stop(stopTime);
  }

  private getOrCreatePluckBuffer(
    ctx: AudioContext,
    kind: PluckVoiceKind,
    midi: number,
  ): AudioBuffer {
    const roundedMidi = Math.round(clamp(midi, 28, 108));
    const cacheKey = `${kind}:${roundedMidi}`;
    const existing = this.pluckBufferCache.get(cacheKey);
    if (existing) {
      return existing;
    }
    const freqHz = midiToFrequency(roundedMidi);
    const durationSec = kind === 'kalimba' ? 1.5 : 2.0;
    const damping = kind === 'kalimba' ? 0.993 : 0.995;
    const brightness = kind === 'kalimba' ? 0.68 : 0.44;
    const seed = (kind === 'kalimba' ? 0x4b4c4d00 : 0x47545200) ^ roundedMidi;

    const samples = generateKarplusStrongBuffer(
      ctx.sampleRate,
      freqHz,
      durationSec,
      damping,
      brightness,
      seed,
    );
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.getChannelData(0).set(samples);
    this.pluckBufferCache.set(cacheKey, buffer);
    return buffer;
  }

  private connectWithOptionalPan(
    ctx: AudioContext,
    source: AudioNode,
    dest: AudioNode,
    pan: number,
  ): void {
    const maybeStereoCtx = ctx as AudioContext & {
      createStereoPanner?: () => StereoPannerNode;
    };
    if (typeof maybeStereoCtx.createStereoPanner === 'function') {
      const panner = maybeStereoCtx.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      source.connect(panner);
      panner.connect(dest);
      return;
    }
    source.connect(dest);
  }

  private triggerPluckVoice(
    ctx: AudioContext,
    dest: AudioNode,
    kind: PluckVoiceKind,
    midi: number,
    startTime: number,
    durationSec: number,
    velocity: number,
  ): void {
    const buffer = this.getOrCreatePluckBuffer(ctx, kind, midi);
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const env = ctx.createGain();
    const peakGain = Math.max(EPS, (kind === 'kalimba' ? 0.14 : 0.16) * velocity);
    const safeDur = Math.min(buffer.duration, Math.max(0.18, durationSec));
    const releaseStart = startTime + Math.max(0.05, safeDur * 0.65);
    const releaseTau = Math.max(0.03, safeDur * 0.14);

    env.gain.setValueAtTime(EPS, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.004);
    env.gain.setTargetAtTime(peakGain * 0.32, startTime + 0.015, Math.max(0.05, safeDur * 0.45));
    env.gain.setTargetAtTime(EPS, releaseStart, releaseTau);

    const pan = kind === 'kalimba' ? 0.18 : -0.16;
    source.connect(env);
    this.connectWithOptionalPan(ctx, env, dest, pan);

    source.start(startTime);
    source.stop(releaseStart + Math.max(0.14, releaseTau * 4));

    if (kind === 'kalimba') {
      const shimmer = ctx.createOscillator();
      const shimmerGain = ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(midiToFrequency(midi), startTime);
      shimmerGain.gain.setValueAtTime(EPS, startTime);
      shimmerGain.gain.linearRampToValueAtTime(peakGain * 0.3, startTime + 0.006);
      shimmerGain.gain.exponentialRampToValueAtTime(EPS, startTime + Math.min(0.45, safeDur * 0.65));
      shimmer.connect(shimmerGain);
      this.connectWithOptionalPan(ctx, shimmerGain, dest, pan);
      shimmer.start(startTime);
      shimmer.stop(startTime + Math.min(0.48, safeDur * 0.7));
    }
  }

  private triggerRhodesChord(
    ctx: AudioContext,
    dest: AudioNode,
    notes: readonly number[],
    startTime: number,
    durationSec: number,
    velocity: number,
  ): void {
    const count = Math.max(1, notes.length);
    const perNoteGain = (0.11 * velocity) / Math.sqrt(count);
    const releaseSec = 0.24;

    for (let i = 0; i < notes.length; i += 1) {
      const midi = notes[i];
      if (midi === undefined) continue;
      const baseFreq = midiToFrequency(midi);
      const onset = startTime + i * 0.012;

      const oscL = ctx.createOscillator();
      const oscR = ctx.createOscillator();
      const tineOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      const tineGain = ctx.createGain();

      oscL.type = 'sine';
      oscR.type = 'sine';
      tineOsc.type = 'sine';

      oscL.frequency.setValueAtTime(baseFreq * DETUNE_MINUS_3_CENTS, onset);
      oscR.frequency.setValueAtTime(baseFreq * DETUNE_PLUS_3_CENTS, onset);
      tineOsc.frequency.setValueAtTime(baseFreq * 2, onset);

      bodyGain.gain.setValueAtTime(EPS, onset);
      bodyGain.gain.linearRampToValueAtTime(perNoteGain, onset + 0.022);
      bodyGain.gain.setTargetAtTime(perNoteGain * 0.55, onset + 0.05, durationSec * 0.55);
      bodyGain.gain.setTargetAtTime(EPS, onset + durationSec, releaseSec * 0.35);

      tineGain.gain.setValueAtTime(EPS, onset);
      tineGain.gain.linearRampToValueAtTime(perNoteGain * 0.32, onset + 0.008);
      tineGain.gain.exponentialRampToValueAtTime(EPS, onset + Math.min(0.26, durationSec * 0.6));

      oscL.connect(bodyGain);
      oscR.connect(bodyGain);
      tineOsc.connect(tineGain);
      tineGain.connect(bodyGain);

      const spread = notes.length > 1 ? lerp(-0.22, 0.22, i / (notes.length - 1)) : 0;
      this.connectWithOptionalPan(ctx, bodyGain, dest, spread);

      const stopTime = onset + durationSec + releaseSec;
      oscL.start(onset);
      oscR.start(onset);
      tineOsc.start(onset);
      oscL.stop(stopTime);
      oscR.stop(stopTime);
      tineOsc.stop(onset + Math.min(0.3, durationSec * 0.65));
    }
  }

  private triggerFluteVoice(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    startTime: number,
    durationSec: number,
    velocity: number,
  ): void {
    const freq = midiToFrequency(midi);
    const peakGain = Math.max(EPS, 0.115 * velocity);
    const attackSec = Math.min(0.065, durationSec * 0.3);
    const releaseSec = 0.14;
    const stopTime = startTime + durationSec + releaseSec;

    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const harmGain = ctx.createGain();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(freq * 2, startTime);
    harmGain.gain.value = 0.11;

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.2, startTime);
    const vibDepthHz = freq * VIBRATO_6_CENTS_RATIO;
    lfoGain.gain.setValueAtTime(EPS, startTime);
    lfoGain.gain.linearRampToValueAtTime(vibDepthHz, startTime + Math.min(0.24, durationSec * 0.6));

    env.gain.setValueAtTime(EPS, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + attackSec);
    env.gain.setTargetAtTime(peakGain * 0.82, startTime + attackSec, Math.max(0.08, durationSec * 0.45));
    env.gain.setTargetAtTime(EPS, startTime + durationSec, releaseSec * 0.35);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(env);
    harmonic.connect(harmGain);
    harmGain.connect(env);
    this.connectWithOptionalPan(ctx, env, dest, 0.08);

    osc.start(startTime);
    harmonic.start(startTime);
    lfo.start(startTime);
    osc.stop(stopTime);
    harmonic.stop(stopTime);
    lfo.stop(stopTime);

    const noiseBuf = this.engine.getNoiseBuffer();
    if (noiseBuf) {
      const breathSrc = ctx.createBufferSource();
      const breathFilter = ctx.createBiquadFilter();
      const breathGain = ctx.createGain();
      const breathDur = Math.min(0.11, durationSec * 0.45);

      breathSrc.buffer = noiseBuf;
      breathSrc.loop = true;
      breathFilter.type = 'bandpass';
      breathFilter.frequency.setValueAtTime(clamp(freq * 2.1, 900, 4800), startTime);
      breathFilter.Q.setValueAtTime(3.2, startTime);

      breathGain.gain.setValueAtTime(EPS, startTime);
      breathGain.gain.linearRampToValueAtTime(peakGain * 0.24, startTime + breathDur * 0.3);
      breathGain.gain.exponentialRampToValueAtTime(EPS, startTime + breathDur);

      breathSrc.connect(breathFilter);
      breathFilter.connect(breathGain);
      this.connectWithOptionalPan(ctx, breathGain, dest, 0.08);
      breathSrc.start(startTime);
      breathSrc.stop(startTime + breathDur + 0.02);
    }
  }

  private triggerBassVoice(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    startTime: number,
    durationSec: number,
    velocity: number,
  ): void {
    const freq = midiToFrequency(midi);
    const peakGain = Math.max(EPS, 0.17 * velocity);
    const releaseSec = 0.14;
    const stopTime = startTime + durationSec + releaseSec;

    const bodyOsc = ctx.createOscillator();
    const subOsc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const subGain = ctx.createGain();
    const env = ctx.createGain();

    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(freq, startTime);

    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(midi > 45 ? freq * 0.5 : freq, startTime);
    subGain.gain.value = 0.55;

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(clamp(freq * 4.5, 260, 620), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      clamp(freq * 1.9, 140, 280),
      startTime + Math.min(0.18, durationSec * 0.6),
    );
    filter.Q.setValueAtTime(0.9, startTime);

    env.gain.setValueAtTime(EPS, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    env.gain.setTargetAtTime(peakGain * 0.38, startTime + 0.04, durationSec * 0.48);
    env.gain.setTargetAtTime(EPS, startTime + durationSec, releaseSec * 0.32);

    bodyOsc.connect(filter);
    filter.connect(env);
    subOsc.connect(subGain);
    subGain.connect(env);
    env.connect(dest);

    bodyOsc.start(startTime);
    subOsc.start(startTime);
    bodyOsc.stop(stopTime);
    subOsc.stop(stopTime);
  }

  private triggerBellShimmer(
    ctx: AudioContext,
    dest: AudioNode,
    freqHz: number,
    startTime: number,
    durationSec: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(clamp(freqHz, 60, ctx.sampleRate * 0.42), startTime);
    gain.gain.setValueAtTime(EPS, startTime);
    gain.gain.linearRampToValueAtTime(Math.max(EPS, peakGain), startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(EPS, startTime + Math.max(0.08, durationSec));
    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + Math.max(0.1, durationSec) + 0.02);
  }

  private scheduleNightAmbience(graph: SequencerGraph, now: number): void {
    const ctx = graph.ctx;
    if (this.nextCricketTime === null || this.nextCricketTime < now - 0.5) {
      this.nextCricketTime = now + 0.06;
    }
    if (this.nextOwlTime === null || this.nextOwlTime < now - 1.0) {
      this.nextOwlTime = now + 4.5 + this.ambientRng.next() * 4.5;
    }

    let safety = 0;
    while (this.nextCricketTime <= now + LOOKAHEAD_SEC && safety < 4) {
      this.triggerCricketChirp(ctx, graph.nightBedGain, this.nextCricketTime);
      this.nextCricketTime += 1.4 + this.ambientRng.next() * 1.4;
      safety += 1;
    }

    if (this.nextOwlTime <= now + LOOKAHEAD_SEC) {
      this.triggerOwlHoot(ctx, graph.nightBedGain, this.nextOwlTime);
      this.nextOwlTime += 11.5 + this.ambientRng.next() * 7.0;
    }
  }

  private triggerCricketChirp(ctx: AudioContext, dest: AudioNode, startTime: number): void {
    const baseFreq = this.ambientRng.next() > 0.5 ? 4260 : 4480;
    const pulses = 3;
    const pan = this.ambientRng.next() > 0.5 ? 0.45 : -0.45;

    for (let i = 0; i < pulses; i += 1) {
      const onset = startTime + i * 0.055;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, onset);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(baseFreq, onset);
      filter.Q.setValueAtTime(6.0, onset);

      gain.gain.setValueAtTime(EPS, onset);
      gain.gain.linearRampToValueAtTime(0.048, onset + 0.01);
      gain.gain.exponentialRampToValueAtTime(EPS, onset + 0.042);

      osc.connect(filter);
      filter.connect(gain);
      this.connectWithOptionalPan(ctx, gain, dest, pan);

      osc.start(onset);
      osc.stop(onset + 0.048);
    }
  }

  private triggerOwlHoot(ctx: AudioContext, dest: AudioNode, startTime: number): void {
    const notes: ReadonlyArray<{ offset: number; startHz: number; endHz: number; dur: number }> = [
      { offset: 0, startHz: 440, endHz: 428, dur: 0.24 },
      { offset: 0.34, startHz: 392, endHz: 370, dur: 0.48 },
    ];
    const pan = this.ambientRng.next() > 0.5 ? -0.35 : 0.35;

    for (const n of notes) {
      const onset = startTime + n.offset;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.startHz, onset);
      osc.frequency.exponentialRampToValueAtTime(n.endHz, onset + n.dur);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680, onset);
      filter.Q.setValueAtTime(0.8, onset);

      gain.gain.setValueAtTime(EPS, onset);
      gain.gain.linearRampToValueAtTime(0.068, onset + 0.05);
      gain.gain.exponentialRampToValueAtTime(EPS, onset + n.dur);

      osc.connect(filter);
      filter.connect(gain);
      this.connectWithOptionalPan(ctx, gain, dest, pan);

      osc.start(onset);
      osc.stop(onset + n.dur + 0.03);
    }
  }
}

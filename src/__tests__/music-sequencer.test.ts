import { describe, expect, it, vi } from 'vitest';
import { GardenPlayer } from '../audio/GardenPlayer';
import type { GardenScore } from '../sim/gardenScore';
import { AudioEngine } from '../audio/AudioEngine';
import {
  type FanfareKind,
  type MusicContext,
  MusicSequencer,
  SEASONAL_THEMES,
  type ThemeId,
  computeAdaptiveMixState,
  generateKarplusStrongBuffer,
  generatePinkNoiseBuffer,
  midiToFrequency,
} from '../audio/MusicSequencer';

function createMockAudioContext(options: { includeStereoPanner?: boolean } = {}) {
  const createAudioParam = (initial = 1) => ({
    value: initial,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });

  const makeNode = <T extends Record<string, unknown>>(extra: T) => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
    ...extra,
  });

  type MockGainNode = ReturnType<typeof makeNode<{ gain: ReturnType<typeof createAudioParam> }>>;
  type MockFilterNode = ReturnType<
    typeof makeNode<{
      type: BiquadFilterType;
      frequency: ReturnType<typeof createAudioParam>;
      Q: ReturnType<typeof createAudioParam>;
    }>
  >;
  type MockOscNode = ReturnType<
    typeof makeNode<{
      type: OscillatorType;
      frequency: ReturnType<typeof createAudioParam>;
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
    }>
  >;
  type MockSourceNode = ReturnType<
    typeof makeNode<{
      buffer: AudioBuffer | null;
      loop: boolean;
      playbackRate: ReturnType<typeof createAudioParam>;
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
    }>
  >;
  type MockPannerNode = ReturnType<typeof makeNode<{ pan: ReturnType<typeof createAudioParam> }>>;

  const createdOscillators: MockOscNode[] = [];
  const createdFilters: MockFilterNode[] = [];
  const createdGains: MockGainNode[] = [];
  const createdSources: MockSourceNode[] = [];
  const createdPanners: MockPannerNode[] = [];
  let convolverNode: ReturnType<
    typeof makeNode<{ buffer: AudioBuffer | null; normalize: boolean }>
  > | null = null;
  let compressorNode: ReturnType<
    typeof makeNode<{
      threshold: ReturnType<typeof createAudioParam>;
      knee: ReturnType<typeof createAudioParam>;
      ratio: ReturnType<typeof createAudioParam>;
      attack: ReturnType<typeof createAudioParam>;
      release: ReturnType<typeof createAudioParam>;
    }>
  > | null = null;

  const ctx: {
    state: 'suspended' | 'running' | 'closed';
    sampleRate: number;
    currentTime: number;
    destination: { connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> };
    resume: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
    createGain: ReturnType<typeof vi.fn>;
    createDynamicsCompressor: ReturnType<typeof vi.fn>;
    createConvolver: ReturnType<typeof vi.fn>;
    createBiquadFilter: ReturnType<typeof vi.fn>;
    createOscillator: ReturnType<typeof vi.fn>;
    createBufferSource: ReturnType<typeof vi.fn>;
    createBuffer: ReturnType<typeof vi.fn>;
    createStereoPanner?: ReturnType<typeof vi.fn>;
  } = {
    state: 'suspended',
    sampleRate: 44100,
    currentTime: 1.0,
    destination: makeNode({}),
    resume: vi.fn(async () => {
      ctx.state = 'running';
    }),
    close: vi.fn(async () => {
      ctx.state = 'closed';
    }),
    createGain: vi.fn(() => {
      const node = makeNode({ gain: createAudioParam(1) });
      createdGains.push(node);
      return node;
    }),
    createDynamicsCompressor: vi.fn(() => {
      const node = makeNode({
        threshold: createAudioParam(-14),
        knee: createAudioParam(12),
        ratio: createAudioParam(6),
        attack: createAudioParam(0.003),
        release: createAudioParam(0.16),
      });
      compressorNode = node;
      return node;
    }),
    createConvolver: vi.fn(() => {
      const node = makeNode({ buffer: null as AudioBuffer | null, normalize: true });
      convolverNode = node;
      return node;
    }),
    createBiquadFilter: vi.fn(() => {
      const node = makeNode({
        type: 'lowpass' as BiquadFilterType,
        frequency: createAudioParam(1000),
        Q: createAudioParam(1),
      });
      createdFilters.push(node);
      return node;
    }),
    createOscillator: vi.fn(() => {
      const node = makeNode({
        type: 'sine' as OscillatorType,
        frequency: createAudioParam(440),
        start: vi.fn(),
        stop: vi.fn(),
      });
      createdOscillators.push(node);
      return node;
    }),
    createBufferSource: vi.fn(() => {
      const node = makeNode({
        buffer: null as AudioBuffer | null,
        loop: false,
        playbackRate: createAudioParam(1),
        start: vi.fn(),
        stop: vi.fn(),
      });
      createdSources.push(node);
      return node;
    }),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => {
      const channelData = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: (ch: number) => channelData[ch]!,
      } as unknown as AudioBuffer;
    }),
  };

  if (options.includeStereoPanner !== false) {
    ctx.createStereoPanner = vi.fn(() => {
      const node = makeNode({ pan: createAudioParam(0) });
      createdPanners.push(node);
      return node;
    });
  }

  return {
    ctx,
    createdOscillators,
    createdFilters,
    createdGains,
    createdSources,
    createdPanners,
    getConvolver: () => convolverNode,
    getCompressor: () => compressorNode,
  };
}

function computeRms(samples: Float32Array, start: number, end: number): number {
  const safeStart = Math.max(0, start);
  const safeEnd = Math.min(samples.length, end);
  let sumSq = 0;
  for (let i = safeStart; i < safeEnd; i += 1) {
    const val = samples[i] ?? 0;
    sumSq += val * val;
  }
  return Math.sqrt(sumSq / Math.max(1, safeEnd - safeStart));
}

function normalizedAutocorrelation(samples: Float32Array, lag: number, start: number, windowLen: number): number {
  let num = 0;
  let denomA = 0;
  let denomB = 0;
  const end = Math.min(samples.length - lag, start + windowLen);
  for (let i = start; i < end; i += 1) {
    const a = samples[i] ?? 0;
    const b = samples[i + lag] ?? 0;
    num += a * b;
    denomA += a * a;
    denomB += b * b;
  }
  const denom = Math.sqrt(denomA * denomB);
  return denom > 1e-9 ? num / denom : 0;
}

describe('AudioEngine music reverb send', () => {
  it('routes music bus into both dry masterGain and dedicated musicReverbSendGain -> convolver', async () => {
    const mock = createMockAudioContext();
    const engine = new AudioEngine({
      contextFactory: () => mock.ctx as unknown as AudioContext,
      musicReverbWetLevel: 0.28,
      reverbWetLevel: 0.2,
    });

    expect(engine.getMusicReverbSendInput()).toBeNull();
    await engine.unlock();

    const musicInput = engine.getMusicInput() as unknown as { connect: ReturnType<typeof vi.fn> };
    const musicReverbSend = engine.getMusicReverbSendInput() as unknown as {
      gain: { value: number };
      connect: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    };
    const sfxReverbSend = engine.getReverbSendInput() as unknown as {
      gain: { value: number };
    };
    const convolver = mock.getConvolver();

    expect(musicInput).not.toBeNull();
    expect(musicReverbSend).not.toBeNull();
    expect(musicReverbSend).not.toBe(sfxReverbSend);
    expect(musicReverbSend.gain.value).toBeCloseTo(0.28, 4);
    expect(sfxReverbSend.gain.value).toBeCloseTo(0.2, 4);
    expect(musicInput.connect).toHaveBeenCalledWith(musicReverbSend);
    expect(musicReverbSend.connect).toHaveBeenCalledWith(convolver);

    engine.dispose();
    expect(musicReverbSend.disconnect).toHaveBeenCalledTimes(1);
    expect(engine.getMusicReverbSendInput()).toBeNull();
  });
});

describe('Karplus-Strong & pink-noise synthesis helpers', () => {
  it('generates deterministic, finite, decaying Karplus-Strong waveforms within [-1, 1] with strong pitch-period energy', () => {
    const sampleRate = 44100;
    const freqHz = 220;
    const bufA = generateKarplusStrongBuffer(sampleRate, freqHz, 1.4, 0.995, 0.45, 0x123456);
    const bufB = generateKarplusStrongBuffer(sampleRate, freqHz, 1.4, 0.995, 0.45, 0x123456);
    const bufOther = generateKarplusStrongBuffer(sampleRate, freqHz, 1.4, 0.995, 0.72, 0x654321);

    expect(bufA.length).toBe(Math.round(sampleRate * 1.4));
    expect(bufA).toEqual(bufB);

    let diffFromOther = 0;
    let peak = 0;
    let allFinite = true;
    let minSample = Infinity;
    let maxSample = -Infinity;
    for (let i = 0; i < bufA.length; i += 1) {
      const s = bufA[i]!;
      if (!Number.isFinite(s)) {
        allFinite = false;
      }
      if (s < minSample) minSample = s;
      if (s > maxSample) maxSample = s;
      peak = Math.max(peak, Math.abs(s));
      diffFromOther += Math.abs(s - (bufOther[i] ?? 0));
    }
    expect(allFinite).toBe(true);
    expect(minSample).toBeGreaterThanOrEqual(-1);
    expect(maxSample).toBeLessThanOrEqual(1);
    expect(peak).toBeGreaterThan(0.5);
    expect(diffFromOther).toBeGreaterThan(10);

    const earlyRms = computeRms(bufA, 200, 4410);
    const lateRms = computeRms(bufA, bufA.length - 8820, bufA.length);
    expect(earlyRms).toBeGreaterThan(0.05);
    expect(lateRms).toBeLessThan(earlyRms * 0.45);
    expect(Math.abs(bufA[0]!)).toBeLessThan(0.01);
    expect(Math.abs(bufA[bufA.length - 1]!)).toBeLessThan(0.01);

    const expectedLag = Math.round(sampleRate / freqHz);
    const halfLag = Math.round(expectedLag / 2);
    const corrAtPeriod = normalizedAutocorrelation(bufA, expectedLag, 4000, 6000);
    const corrAtHalfPeriod = normalizedAutocorrelation(bufA, halfLag, 4000, 6000);
    expect(corrAtPeriod).toBeGreaterThan(0.8);
    expect(corrAtPeriod).toBeGreaterThan(corrAtHalfPeriod + 0.5);

    const kalimbaBuf = generateKarplusStrongBuffer(sampleRate, midiToFrequency(72), 1.0, 0.993, 0.68, 0xabc);
    const kalimbaLag = Math.round(sampleRate / midiToFrequency(72));
    expect(normalizedAutocorrelation(kalimbaBuf, kalimbaLag, 2000, 4000)).toBeGreaterThan(0.75);
  });

  it('generates click-free deterministic pink noise for looping rain beds', () => {
    const sampleRate = 44100;
    const pinkA = generatePinkNoiseBuffer(sampleRate, 2.0, 0x5241494e);
    const pinkB = generatePinkNoiseBuffer(sampleRate, 2.0, 0x5241494e);

    expect(pinkA.length).toBe(sampleRate * 2);
    expect(pinkA).toEqual(pinkB);

    let peak = 0;
    let allFinite = true;
    let minSample = Infinity;
    let maxSample = -Infinity;
    for (let i = 0; i < pinkA.length; i += 1) {
      const s = pinkA[i]!;
      if (!Number.isFinite(s)) {
        allFinite = false;
      }
      if (s < minSample) minSample = s;
      if (s > maxSample) maxSample = s;
      peak = Math.max(peak, Math.abs(s));
    }
    expect(allFinite).toBe(true);
    expect(minSample).toBeGreaterThanOrEqual(-1);
    expect(maxSample).toBeLessThanOrEqual(1);
    expect(peak).toBeGreaterThan(0.5);
    expect(Math.abs((pinkA[0] ?? 0) - (pinkA[pinkA.length - 1] ?? 0))).toBeLessThan(0.25);
  });
});

describe('SEASONAL_THEMES & computeAdaptiveMixState', () => {
  it('defines distinct tempos, keys, and valid non-empty chord/pluck/melody/bass steps across all 8 themes', () => {
    const expectedThemes: ThemeId[] = [
      'spring',
      'summer',
      'autumn',
      'winter',
      'festival',
      'cavern',
      'hearth',
      'heart_event',
    ];
    const tempos = new Set<number>();
    const keys = new Set<string>();

    for (const id of expectedThemes) {
      const theme = SEASONAL_THEMES[id];
      expect(theme).toBeDefined();
      expect(theme.id).toBe(id);
      expect(theme.bpm).toBeGreaterThanOrEqual(68);
      expect(theme.bpm).toBeLessThanOrEqual(130);
      expect(theme.totalSteps).toBeGreaterThanOrEqual(32);
      expect(theme.chords.length).toBeGreaterThanOrEqual(4);
      expect(theme.pluck.length).toBeGreaterThanOrEqual(12);
      expect(theme.melody.length).toBeGreaterThanOrEqual(10);
      expect(theme.bass.length).toBeGreaterThanOrEqual(8);

      tempos.add(theme.bpm);
      keys.add(`${theme.key}:${theme.mode}`);

      for (const chord of theme.chords) {
        expect(chord.step).toBeGreaterThanOrEqual(0);
        expect(chord.step).toBeLessThan(theme.totalSteps);
        expect(chord.notes.length).toBeGreaterThanOrEqual(3);
        expect(chord.durationSteps).toBeGreaterThan(0);
      }
      for (const note of [...theme.pluck, ...theme.melody, ...theme.bass]) {
        expect(note.step).toBeGreaterThanOrEqual(0);
        expect(note.step).toBeLessThan(theme.totalSteps);
        expect(note.midi).toBeGreaterThanOrEqual(32);
        expect(note.midi).toBeLessThanOrEqual(96);
        expect(note.durationSteps).toBeGreaterThan(0);
        expect(note.velocity).toBeGreaterThan(0);
      }
    }

    expect(tempos.size).toBe(8);
    expect(keys.size).toBe(8);
    expect(SEASONAL_THEMES.autumn.beatsPerBar).toBe(3);
    expect(SEASONAL_THEMES.hearth.beatsPerBar).toBe(3);
    expect(SEASONAL_THEMES.cavern.bpm).toBeCloseTo(84, 0);
  });

  it('routes cavern, hearth, and heart_event themes and raises celesta shimmerGain at key moments', () => {
    const middayHomestead = computeAdaptiveMixState({
      season: 'spring',
      minuteOfDay: 720,
      weather: 'sunny',
      zone: 'homestead',
    });

    const cavernShallow = computeAdaptiveMixState({
      season: 'spring',
      minuteOfDay: 720,
      weather: 'sunny',
      zone: 'cavern',
      cavernFloor: 2,
    });
    expect(cavernShallow.themeId).toBe('cavern');
    expect(cavernShallow.rainBedGain).toBe(0);
    expect(cavernShallow.nightAmbienceGain).toBe(0);

    const cavernDeep = computeAdaptiveMixState({
      season: 'spring',
      minuteOfDay: 720,
      weather: 'sunny',
      zone: 'cavern',
      cavernFloor: 9,
    });
    expect(cavernDeep.themeId).toBe('cavern');
    expect(cavernDeep.filterCutoffHz).toBeLessThan(cavernShallow.filterCutoffHz);
    expect(cavernDeep.shimmerGain).toBeGreaterThan(cavernShallow.shimmerGain);
    expect(cavernDeep.shimmerGain).toBeGreaterThan(middayHomestead.shimmerGain);

    const hearthMix = computeAdaptiveMixState({
      season: 'spring',
      minuteOfDay: 720,
      weather: 'sunny',
      zone: 'farmhouse',
    });
    expect(hearthMix.themeId).toBe('hearth');
    expect(hearthMix.isIndoor).toBe(true);

    const heartEventInHearth = computeAdaptiveMixState({
      season: 'spring',
      minuteOfDay: 720,
      weather: 'sunny',
      zone: 'farmhouse',
      heartEventActive: true,
    });
    expect(heartEventInHearth.themeId).toBe('heart_event');
    expect(heartEventInHearth.shimmerGain).toBeGreaterThan(middayHomestead.shimmerGain);

    const dawnMix = computeAdaptiveMixState({
      season: 'spring',
      minuteOfDay: 420,
      weather: 'sunny',
      zone: 'homestead',
    });
    expect(dawnMix.shimmerGain).toBeGreaterThan(middayHomestead.shimmerGain);

    const goldenHourMix = computeAdaptiveMixState({
      season: 'autumn',
      minuteOfDay: 1080,
      weather: 'sunny',
      zone: 'homestead',
    });
    expect(goldenHourMix.shimmerGain).toBeGreaterThan(middayHomestead.shimmerGain);

    const winterSnowMix = computeAdaptiveMixState({
      season: 'winter',
      minuteOfDay: 720,
      weather: 'rainy',
      zone: 'homestead',
    });
    expect(winterSnowMix.shimmerGain).toBeGreaterThan(middayHomestead.shimmerGain);
  });

  it('transitions stem gains, low-pass cutoff, rain bed, and night crickets across all environmental states', () => {
    const dayOutdoor = computeAdaptiveMixState({
      season: 'spring',
      minuteOfDay: 720,
      weather: 'sunny',
      zone: 'homestead',
    });
    expect(dayOutdoor.themeId).toBe('spring');
    expect(dayOutdoor.pluckGain).toBeGreaterThan(0.7);
    expect(dayOutdoor.rhodesGain).toBeGreaterThan(0.6);
    expect(dayOutdoor.fluteGain).toBeGreaterThan(0.6);
    expect(dayOutdoor.bassGain).toBeGreaterThan(0.6);
    expect(dayOutdoor.filterCutoffHz).toBeCloseTo(14000, -1);
    expect(dayOutdoor.rainBedGain).toBe(0);
    expect(dayOutdoor.nightAmbienceGain).toBe(0);

    const duskOutdoor = computeAdaptiveMixState({
      season: 'spring',
      minuteOfDay: 1140,
      weather: 'sunny',
      zone: 'homestead',
    });
    expect(duskOutdoor.fluteGain).toBeLessThan(dayOutdoor.fluteGain);
    expect(duskOutdoor.fluteGain).toBeGreaterThan(0);
    expect(duskOutdoor.nightAmbienceGain).toBeGreaterThan(0);

    const nightOutdoor = computeAdaptiveMixState({
      season: 'summer',
      minuteOfDay: 1260,
      weather: 'sunny',
      zone: 'homestead',
    });
    expect(nightOutdoor.themeId).toBe('summer');
    expect(nightOutdoor.rhodesGain).toBeGreaterThan(0.75);
    expect(nightOutdoor.pluckGain).toBeGreaterThan(0.2);
    expect(nightOutdoor.pluckGain).toBeLessThan(dayOutdoor.pluckGain);
    expect(nightOutdoor.fluteGain).toBe(0);
    expect(nightOutdoor.bassGain).toBe(0);
    expect(nightOutdoor.nightAmbienceGain).toBeGreaterThan(0.2);
    expect(nightOutdoor.rainBedGain).toBe(0);

    const rainyOutdoor = computeAdaptiveMixState({
      season: 'autumn',
      minuteOfDay: 720,
      weather: 'rainy',
      zone: 'riverbank',
    });
    expect(rainyOutdoor.themeId).toBe('autumn');
    expect(rainyOutdoor.isRaining).toBe(true);
    expect(rainyOutdoor.filterCutoffHz).toBeCloseTo(2600, -1);
    expect(rainyOutdoor.rainBedGain).toBeGreaterThan(0.15);
    expect(rainyOutdoor.nightAmbienceGain).toBe(0);

    const dryIndoor = computeAdaptiveMixState({
      season: 'spring',
      minuteOfDay: 720,
      weather: 'sunny',
      zone: 'farmhouse',
    });
    expect(dryIndoor.isIndoor).toBe(true);
    expect(dryIndoor.filterCutoffHz).toBeCloseTo(1500, -1);
    expect(dryIndoor.fluteGain).toBeLessThan(dayOutdoor.fluteGain * 0.6);
    expect(dryIndoor.rainBedGain).toBe(0);

    const rainyIndoor = computeAdaptiveMixState({
      season: 'spring',
      minuteOfDay: 720,
      weather: 'rainy',
      zone: 'farmhouse',
    });
    expect(rainyIndoor.isIndoor).toBe(true);
    expect(rainyIndoor.isRaining).toBe(true);
    expect(rainyIndoor.filterCutoffHz).toBeCloseTo(1350, -1);
    expect(rainyIndoor.filterCutoffHz).toBeLessThan(dryIndoor.filterCutoffHz);
    expect(rainyIndoor.rainBedGain).toBeGreaterThan(0);
    expect(rainyIndoor.rainBedGain).toBeLessThan(rainyOutdoor.rainBedGain);
    expect(rainyIndoor.rainFilterCutoffHz).toBeLessThan(rainyOutdoor.rainFilterCutoffHz);
    expect(rainyIndoor.nightAmbienceGain).toBe(0);

    const winterSnow = computeAdaptiveMixState({
      season: 'winter',
      minuteOfDay: 720,
      weather: 'rainy',
      zone: 'homestead',
    });
    expect(winterSnow.themeId).toBe('winter');
    expect(winterSnow.isSnowing).toBe(true);
    expect(winterSnow.isRaining).toBe(false);
    expect(winterSnow.rainBedGain).toBe(0);
    expect(winterSnow.nightAmbienceGain).toBe(0);
    expect(winterSnow.filterCutoffHz).toBeLessThan(dayOutdoor.filterCutoffHz);

    const winterNight = computeAdaptiveMixState({
      season: 'winter',
      minuteOfDay: 1260,
      weather: 'sunny',
      zone: 'homestead',
    });
    expect(winterNight.nightAmbienceGain).toBe(0);

    const festivalNight = computeAdaptiveMixState({
      season: 'winter',
      minuteOfDay: 1200,
      weather: 'sunny',
      zone: 'square',
      festivalActive: true,
    });
    expect(festivalNight.themeId).toBe('festival');
    expect(festivalNight.fluteGain).toBeGreaterThan(0.5);
    expect(festivalNight.bassGain).toBeGreaterThan(0.5);

    const titleMix = computeAdaptiveMixState({
      season: 'winter',
      minuteOfDay: 1260,
      weather: 'rainy',
      zone: 'farmhouse',
      titleScreen: true,
    });
    expect(titleMix.themeId).toBe('spring');
    expect(titleMix.rainBedGain).toBe(0);
    expect(titleMix.masterGate).toBeGreaterThan(0);
    expect(titleMix.masterGate).toBeLessThan(1);

    const pausedMix = computeAdaptiveMixState({
      season: 'spring',
      minuteOfDay: 720,
      weather: 'sunny',
      zone: 'homestead',
      paused: true,
    });
    expect(pausedMix.masterGate).toBe(0);
  });
});

describe('MusicSequencer lifecycle, scheduling, fanfares, and headless safety', () => {
  it('operates safely in headless mode (AudioContext = null) across themes, fanfares, pause, and dispose', () => {
    const engine = new AudioEngine({ contextFactory: () => null });
    const sequencer = new MusicSequencer(engine);

    const contexts: MusicContext[] = [
      { season: 'spring', minuteOfDay: 600, weather: 'sunny', zone: 'homestead' },
      { season: 'summer', minuteOfDay: 1220, weather: 'sunny', zone: 'riverbank' },
      { season: 'autumn', minuteOfDay: 900, weather: 'rainy', zone: 'farmhouse' },
      { season: 'winter', minuteOfDay: 800, weather: 'rainy', zone: 'quarry' },
      { season: 'spring', minuteOfDay: 720, weather: 'sunny', zone: 'square', festivalActive: true },
      { season: 'spring', minuteOfDay: 720, weather: 'sunny', zone: 'homestead', paused: true },
    ];

    for (const ctx of contexts) {
      sequencer.update(0.016, ctx);
    }
    expect(sequencer.isGraphReady()).toBe(false);
    expect(sequencer.getActiveThemeId()).toBe('spring');
    expect(sequencer.getLastMixState().masterGate).toBe(0);

    const fanfares: FanfareKind[] = [
      'star_harvest',
      'rare_fish',
      'tool_upgrade',
      'restoration',
      'heart_event',
      'mastery',
    ];
    for (const kind of fanfares) {
      sequencer.playFanfare(kind);
      expect(sequencer.getLastFanfare()).toBe(kind);
    }

    sequencer.setContext({ heartEventActive: true, cavernFloor: 9 });
    sequencer.update(0.1, contexts[0]!);
    expect(sequencer.getActiveThemeId()).toBe('heart_event');
    expect(sequencer.getLastMixState().shimmerGain).toBeGreaterThan(0.3);
    sequencer.setContext({ heartEventActive: false });
    sequencer.update(0.1, { season: 'spring', minuteOfDay: 720, weather: 'sunny', zone: 'cavern' });
    expect(sequencer.getActiveThemeId()).toBe('cavern');
    expect(sequencer.getLastMixState().shimmerGain).toBeGreaterThan(0.3);
    sequencer.setContext({ cavernFloor: 1 });

    sequencer.dispose();
    sequencer.update(0.016, contexts[0]!);
    sequencer.playFanfare('star_harvest');
    engine.dispose();
  });

  it('schedules seasonal stems, smooth setTargetAtTime transitions, rain/night beds, fanfare ducking, and safe pause/resume', async () => {
    const mock = createMockAudioContext();
    const engine = new AudioEngine({
      contextFactory: () => mock.ctx as unknown as AudioContext,
    });
    const sequencer = new MusicSequencer(engine);

    const springDay: MusicContext = {
      season: 'spring',
      minuteOfDay: 720,
      weather: 'sunny',
      zone: 'homestead',
    };

    sequencer.update(0.016, springDay);
    expect(mock.createdOscillators.length).toBe(0);

    await engine.unlock();
    expect(mock.ctx.state).toBe('running');

    for (let i = 0; i < 12; i += 1) {
      sequencer.update(0.1, springDay);
      mock.ctx.currentTime += 0.1;
    }

    expect(sequencer.isGraphReady()).toBe(true);
    expect(sequencer.getCurrentStep()).toBeGreaterThan(2);
    expect(sequencer.getPluckCacheSize()).toBeGreaterThan(0);
    expect(mock.createdOscillators.length).toBeGreaterThan(8);
    expect(mock.createdSources.length).toBeGreaterThan(2);

    const setTargetCalledOnGains = mock.createdGains.some(
      (g) => g.gain.setTargetAtTime.mock.calls.length > 0,
    );
    const setTargetCalledOnFilters = mock.createdFilters.some(
      (f) => f.frequency.setTargetAtTime.mock.calls.length > 0,
    );
    expect(setTargetCalledOnGains).toBe(true);
    expect(setTargetCalledOnFilters).toBe(true);

    const themesToVisit: MusicContext[] = [
      { season: 'summer', minuteOfDay: 720, weather: 'sunny', zone: 'riverbank' },
      { season: 'autumn', minuteOfDay: 780, weather: 'rainy', zone: 'homestead' },
      { season: 'autumn', minuteOfDay: 800, weather: 'rainy', zone: 'farmhouse' },
      { season: 'winter', minuteOfDay: 840, weather: 'rainy', zone: 'quarry' },
      { season: 'spring', minuteOfDay: 900, weather: 'sunny', zone: 'square', festivalActive: true },
    ];
    for (const ctx of themesToVisit) {
      sequencer.update(0.05, ctx);
      mock.ctx.currentTime += 0.2;
      sequencer.update(0.05, ctx);
    }
    expect(sequencer.getActiveThemeId()).toBe('festival');

    const rainSources = mock.createdSources.filter((s) => s.loop === true);
    expect(rainSources.length).toBeGreaterThanOrEqual(1);

    const nightDry: MusicContext = {
      season: 'summer',
      minuteOfDay: 1260,
      weather: 'sunny',
      zone: 'homestead',
    };
    const oscBeforeNight = mock.createdOscillators.length;
    for (let i = 0; i < 60; i += 1) {
      sequencer.update(0.1, nightDry);
      mock.ctx.currentTime += 0.12;
    }
    expect(mock.createdOscillators.length).toBeGreaterThan(oscBeforeNight + 4);

    const fanfares: FanfareKind[] = [
      'star_harvest',
      'rare_fish',
      'tool_upgrade',
      'restoration',
      'heart_event',
      'mastery',
    ];
    for (const kind of fanfares) {
      const beforeOsc = mock.createdOscillators.length;
      const beforeSrc = mock.createdSources.length;
      sequencer.playFanfare(kind);
      expect(sequencer.getLastFanfare()).toBe(kind);
      expect(mock.createdOscillators.length + mock.createdSources.length).toBeGreaterThan(
        beforeOsc + beforeSrc,
      );
      mock.ctx.currentTime += 0.4;
    }

    const duckCalls = mock.createdGains.flatMap((g) =>
      g.gain.setTargetAtTime.mock.calls.filter(
        (call) => Math.abs((call[0] as number) - 0.55) < 0.01,
      ),
    );
    expect(duckCalls.length).toBeGreaterThanOrEqual(fanfares.length);

    sequencer.update(0.05, { ...springDay, paused: true });
    mock.ctx.currentTime += 30.0;
    const stepBeforeResume = sequencer.getCurrentStep();
    sequencer.update(0.05, springDay);
    const stepDeltaOnResume =
      (sequencer.getCurrentStep() - stepBeforeResume + SEASONAL_THEMES.spring.totalSteps) %
      SEASONAL_THEMES.spring.totalSteps;
    expect(stepDeltaOnResume).toBeLessThanOrEqual(2);

    engine.setMuted(true);
    const sourcesBeforeMute = mock.createdSources.length;
    sequencer.update(0.1, springDay);
    mock.ctx.currentTime += 0.5;
    sequencer.update(0.1, springDay);
    expect(mock.createdSources.length).toBe(sourcesBeforeMute);
    engine.setMuted(false);
    sequencer.update(0.1, springDay);

    sequencer.setContext({ heartEventActive: true, cavernFloor: 9 });
    sequencer.update(0.1, springDay);
    expect(sequencer.getActiveThemeId()).toBe('heart_event');
    expect(sequencer.getLastMixState().shimmerGain).toBeGreaterThan(0.3);
    sequencer.setContext({ heartEventActive: false });
    sequencer.update(0.1, { season: 'spring', minuteOfDay: 720, weather: 'sunny', zone: 'cavern' });
    expect(sequencer.getActiveThemeId()).toBe('cavern');
    expect(sequencer.getLastMixState().shimmerGain).toBeGreaterThan(0.3);
    sequencer.setContext({ cavernFloor: 1 });

    sequencer.dispose();
    expect(sequencer.isGraphReady()).toBe(false);
    expect(sequencer.getPluckCacheSize()).toBe(0);
    engine.dispose();
  });

  it('falls back cleanly when createStereoPanner is unavailable and reuses cached Karplus-Strong buffers', async () => {
    const mock = createMockAudioContext({ includeStereoPanner: false });
    const engine = new AudioEngine({
      contextFactory: () => mock.ctx as unknown as AudioContext,
    });
    await engine.unlock();

    const sequencer = new MusicSequencer(engine);
    const winterDay: MusicContext = {
      season: 'winter',
      minuteOfDay: 720,
      weather: 'sunny',
      zone: 'homestead',
    };

    for (let i = 0; i < 80; i += 1) {
      sequencer.update(0.1, winterDay);
      mock.ctx.currentTime += 0.25;
    }
    const cacheAfterFirstLoop = sequencer.getPluckCacheSize();
    expect(cacheAfterFirstLoop).toBeGreaterThan(0);

    for (let i = 0; i < 80; i += 1) {
      sequencer.update(0.1, winterDay);
      mock.ctx.currentTime += 0.25;
    }
    expect(sequencer.getPluckCacheSize()).toBe(cacheAfterFirstLoop);

    sequencer.playFanfare('restoration');
    expect(mock.createdPanners.length).toBe(0);

    sequencer.dispose();
    engine.dispose();
  });
});

describe('Garden performance transport', () => {
  const phrase: GardenScore = {
    bpm: 120, voice: null,
    notes: [1, 3, null, null, 5, null, 2, null, 4, 5, null, 3, 2, null, 1, null],
  };

  it('uses audio time once per onset, skips rests, crosses the loop seam and releases the coda', async () => {
    const mock = createMockAudioContext();
    const engine = new AudioEngine({ contextFactory: () => mock.ctx as unknown as AudioContext });
    const music = new MusicSequencer(engine);
    const player = new GardenPlayer(engine, music);
    await engine.unlock();
    player.play(phrase, 'spring', true);
    const sources = mock.createdSources;
    const firstCount = sources.length;
    expect(firstCount).toBeGreaterThan(1);
    const onset = sources[0]!.start.mock.calls[0]![0] as number;
    expect(onset).toBeGreaterThanOrEqual(1);
    expect(onset).toBeLessThan(1.1);
    for (let i = 0; i < 20; i++) player.update(0.1);
    expect(sources).toHaveLength(firstCount);
    mock.ctx.currentTime = onset + 0.18;
    player.update(0);
    expect(sources).toHaveLength(firstCount + 1);
    expect(sources.at(-1)!.start.mock.calls[0]![0]).toBeCloseTo(onset + 0.25);
    mock.ctx.currentTime = onset + 0.55;
    expect(player.update(0)?.step).toBe(2);
    expect(sources).toHaveLength(firstCount + 1);
    mock.ctx.currentTime = onset + 4.01;
    expect(player.update(0)?.step).toBe(0);
    expect(sources).toHaveLength(2 * firstCount + 1);
    player.play({ ...phrase, voice: 'hare' }, 'winter', false);
    expect(sources[0]!.disconnect).toHaveBeenCalled();
    const next = sources[2 * firstCount + 1]!;
    expect(next.buffer).not.toBe(sources[0]!.buffer);
    const start = next.start.mock.calls[0]![0] as number;
    mock.ctx.currentTime = start + 4.01;
    expect(player.update(0)?.step).toBe(16);
    mock.ctx.currentTime = start + 4.51;
    expect(player.update(0)).toBeNull();
    expect(sources.every((s) => s.disconnect.mock.calls.length > 0)).toBe(true);
    player.dispose();
    music.dispose();
    engine.dispose();
  });

  it('survives rapid stops, late gesture unlock, mute, hidden teardown and restart without sticking the gate', async () => {
    const mock = createMockAudioContext();
    const engine = new AudioEngine({ contextFactory: () => mock.ctx as unknown as AudioContext });
    const music = new MusicSequencer(engine);
    const player = new GardenPlayer(engine, music);
    player.play(phrase, 'summer', true);
    expect(player.update(0.3)?.step).toBe(1);
    player.stop();
    player.play(phrase, 'summer', true);
    const pending = engine.unlock();
    player.stop();
    await pending;
    expect(player.update(1)).toBeNull();
    expect(mock.createdSources).toHaveLength(0);
    music.update(0.1, { season: 'summer', minuteOfDay: 720, weather: 'sunny', zone: 'homestead' });
    const count = mock.createdSources.length;
    player.play(phrase, 'summer', true);
    const gate = mock.createdGains.find((node) => node.gain.setTargetAtTime.mock.calls.at(-1)?.[0] === 0.08);
    expect(gate).toBeDefined();
    const first = mock.createdSources.slice(count);
    expect(first.length).toBeGreaterThan(0);
    player.play(phrase, 'summer', true);
    expect(first.every((node) => node.disconnect.mock.calls.length === 1)).toBe(true);
    engine.setMuted(true);
    mock.ctx.currentTime += 0.53;
    expect(player.update(0)?.step).toBe(2);
    expect(mock.createdSources.slice(count).every((node) => node.disconnect.mock.calls.length === 1)).toBe(true);
    const silent = mock.createdSources.length;
    engine.setMuted(false);
    engine.setMusicVolume(0);
    player.play(phrase, 'summer', true);
    engine.setMusicVolume(0.4);
    engine.setMasterVolume(0);
    player.audition(3, 'summer');
    expect(mock.createdSources).toHaveLength(silent);
    engine.setMasterVolume(0.6);
    player.audition(3, 'summer');
    expect(mock.createdSources).toHaveLength(silent + 1);
    player.play(phrase, 'summer', true);
    player.stop();
    expect(gate!.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, mock.ctx.currentTime, 0.08);
    player.play(phrase, 'summer', true);
    player.dispose();
    player.play(phrase, 'summer', true);
    expect(player.update(0)).toBeNull();
    expect(gate!.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, mock.ctx.currentTime, 0.08);
    expect(mock.createdSources.slice(count).every((node) => node.disconnect.mock.calls.length === 1)).toBe(true);
    expect(engine.getMusicVolume()).toBe(0.4);
    expect(engine.getMasterVolume()).toBe(0.6);
    music.dispose();
    engine.dispose();
  });
});

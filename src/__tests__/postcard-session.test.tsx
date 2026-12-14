import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { AudioEngine } from '../audio/AudioEngine';
import { NPC_IDS } from '../content/npcs';
import { EXAMPLE_POSTCARD } from '../content/postcard';
import { GameApp } from '../game/GameApp';
import { PersistenceDriver } from '../game/Persistence';
import { PostcardSession } from '../game/PostcardSession';
import { decodePostcard, encodePostcard } from '../game/postcard';
import { gameStore } from '../game/store';
import { postcardText } from '../i18n/postcard';
import { CameraRig } from '../render/CameraRig';
import { createInitialWorldState } from '../sim/grid';
import { ConnectedTitleDiorama } from '../ui/TitleDiorama';

const sources: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }[] = [];
const clock = {
  currentTime: 0, state: 'suspended', sampleRate: 8000,
  createBuffer: (_: number, size: number) => ({ getChannelData: () => new Float32Array(size) }),
  createBufferSource() {
    const source = { start: vi.fn(), connect: vi.fn(), stop: vi.fn(), disconnect: vi.fn() };
    sources.push(source);
    return source;
  },
};
const unlock = vi.fn(async () => clock.state === 'running');
const render = vi.fn();
const preview = vi.fn();
const gate = vi.fn();
const release = vi.fn();
const host = {
  clientWidth: 900, clientHeight: 540, closest: () => null, setAttribute: vi.fn(),
} as unknown as HTMLElement;

vi.mock('../render/SceneManager', () => ({
  SceneManager: class {
    cameraRig = new CameraRig();
    domElement = new EventTarget();
    audioEngine = {
      unlock, getContext: () => clock, getMusicInput: () => ({}),
      muted: false, isMuted() { return this.muted; },
      setMuted(value: boolean) { this.muted = value; },
      setReverbPreset: vi.fn(), setMasterVolume: vi.fn(), setMusicVolume: vi.fn(),
      getMasterVolume: () => 1, getMusicVolume: () => 1, getSfxVolume: () => 1,
    };
    musicSequencer = { setGardenPlaying: gate, setContext: vi.fn() };
    setGardenPreview = preview;
    updateAndRender = render;
    dispose = release;
    resize = vi.fn();
    characterRig = { getFacingDirection: () => 'south', snapFacingYaw: vi.fn() };
    animalRenderer = { getChickenWorldPositions: () => [] };
    foleySynth = { playUiClick: vi.fn() };
    fishingFX = { clear: vi.fn() };
    juiceFX = { clear: vi.fn() };
    getPlayerScreenPos = () => ({ x: 0.5, y: 0.5 });
    isTransitioning = () => false;
    setTitleScreenActive = vi.fn();
    setCelebrationActive = vi.fn();
    beginTitleSwoopToPlayer = vi.fn();
    setPhotoModeActive = vi.fn();
    syncSeasonAndWeather = vi.fn();
    syncZoneState = vi.fn();
    snapCameraToPlayer = vi.fn();
  },
}));

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
let time = 0;
function advance(seconds: number) {
  if (clock.state === 'running') clock.currentTime += seconds;
  time += seconds * 1000;
  const callbacks = [...frames.values()];
  frames.clear();
  for (const next of callbacks) next(time);
}

const storage = new Map<string, string>();
const write = vi.fn((key: string, value: string) => storage.set(key, value));
const quartet = { ...EXAMPLE_POSTCARD, parts: [...NPC_IDS] };
const hash = encodePostcard(quartet);
const options = { reducedMotion: true, muted: false, masterVolume: 1, musicVolume: 1 };

beforeEach(() => {
  clock.currentTime = 0;
  clock.state = 'suspended';
  sources.length = 0;
  storage.clear();
  vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: write });
  vi.stubGlobal('window', Object.assign(new EventTarget(), {
    location: { search: '', hash }, setTimeout: vi.fn(), clearTimeout: vi.fn(),
  }));
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
    frames.set(++frameId, next);
    return frameId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
});

afterEach(() => {
  frames.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  gameStore.setState(gameStore.getInitialState(), true);
});

describe('Postcard isolation', () => {
  it('reopens before normal boot, declines audio, finishes or exits mid-song, then returns and loads real slots', async () => {
    const driver = new PersistenceDriver();
    const farm = createInitialWorldState();
    farm.arrivalLetterRead = true;
    expect((await driver.saveSlot('slot-1', farm)).ok).toBe(true);
    farm.player.gold = 876;
    expect((await driver.saveSlot('slot-2', farm)).ok).toBe(true);
    const before = new Map(storage);
    write.mockClear();
    const reads = vi.spyOn(PersistenceDriver.prototype, 'loadSlot');
    for (const duration of [4, 150, 8]) {
      const markup = renderToStaticMarkup(<App />);
      expect(markup).toContain('data-testid="postcard"');
      expect(markup).not.toContain('glimmer-canvas-mount');
      const loaded = decodePostcard(hash)!;
      const card = new PostcardSession(host, loaded, options, vi.fn());
      expect(reads).not.toHaveBeenCalled();
      card.play();
      for (let i = 0; i < duration; i++) advance(0.05);
      expect(render.mock.lastCall![0].ensemblePlayed).toBe(false);
      expect(render.mock.lastCall![14] === null).toBe(duration === 150);
      card.dispose();
      expect(frames.size).toBe(0);
      expect(storage).toEqual(before);
    }
    expect(sources).toHaveLength(0);
    window.location.hash = '#wildsong=bad';
    expect(renderToStaticMarkup(<App />)).toContain('postcard-invalid');
    expect(reads).not.toHaveBeenCalled();
    window.location.hash = '';
    const game = new GameApp(host);
    expect(game.world.guests.today).toEqual(EXAMPLE_POSTCARD.guests);
    const actions = gameStore.getState().actions!;
    await actions.loadSlotFromTitle('slot-2');
    expect(game.world.player.gold).toBe(876);
    expect(game.world.guests.today).toEqual([]);
    expect(game.world.ensemblePlayed).toBe(false);
    game.openTitleDiorama();
    await actions.startNewValley('slot-3');
    expect(game.world.zones.homestead.tiles.some((tile) => tile.placeable?.garden || tile.crop)).toBe(false);
    expect(game.world.guests.today).toEqual([]);
    game.dispose();
    expect(write).not.toHaveBeenCalled();
    expect(storage).toEqual(before);
    expect(frames.size).toBe(0);
  });

  it('replaces scheduled notes, runs the silent visual pulse and retires stale unlocks and frames on exit', async () => {
    let resume!: () => void;
    const delayed = new Promise<boolean>((resolve) => { resume = () => resolve(true); });
    unlock.mockReturnValueOnce(delayed);
    const step = vi.fn();
    const card = new PostcardSession(host, quartet, options, step);
    expect(unlock).not.toHaveBeenCalled();
    expect(preview.mock.lastCall![1].score).toMatchObject({
      draft: quartet.score, parts: quartet.parts, sites: quartet.sites, mode: 'concert',
    });
    card.play();
    card.stop();
    clock.state = 'running';
    card.play();
    expect(sources.length).toBeGreaterThan(0);
    const first = [...sources];
    card.play();
    expect(first.every((node) => node.disconnect.mock.calls.length === 1)).toBe(true);
    card.setMuted(true);
    expect(sources.every((node) => node.stop.mock.calls.length === 1)).toBe(true);
    const silentCount = sources.length;
    for (let i = 0; i < 10; i++) advance(0.05);
    expect(sources).toHaveLength(silentCount);
    expect(render.mock.lastCall![10]).toBe(true);
    expect(render.mock.lastCall![13]).toBe(true);
    expect(render.mock.lastCall![14].step).toBeGreaterThan(0);
    card.rotate(1);
    card.rotate(-1);
    card.setMuted(false);
    for (let i = 0; i < 10; i++) advance(0.05);
    expect(sources.length).toBeGreaterThan(silentCount);
    clock.state = 'suspended';
    advance(0.05);
    expect(sources.every((node) => node.disconnect.mock.calls.length === 1)).toBe(true);
    clock.state = 'running';
    card.play();
    const stale = [...frames.values()][0]!;
    card.dispose();
    const count = sources.length;
    const calls = step.mock.calls.length;
    resume();
    await delayed;
    stale(time + 500);
    card.play();
    expect(frames.size).toBe(0);
    expect(step).toHaveBeenCalledTimes(calls);
    expect(sources).toHaveLength(count);
    expect(sources.every((node) => node.stop.mock.calls.length === 1)).toBe(true);
    expect(gate).toHaveBeenLastCalledWith(false);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])('isolates the music box and restores mute=%s after preview and replay', (muted) => {
    const sourceAudio = new AudioEngine();
    sourceAudio.setMuted(muted);
    clock.state = 'running';
    const card = new PostcardSession(host, quartet, { ...options, sourceAudio, muted }, vi.fn());
    expect(sourceAudio.isMuted()).toBe(true);
    card.setGuests(quartet.guests.slice(1));
    card.play();
    advance(0.05);
    expect(render.mock.lastCall![0].guests.today).toEqual(quartet.guests.slice(1));
    expect(encodePostcard(quartet)).toBe(hash);
    card.setMuted(!muted);
    card.stop();
    card.play();
    expect(sourceAudio.isMuted()).toBe(true);
    card.dispose();
    expect(sourceAudio.isMuted()).toBe(muted);
    expect(sources.every((source) => source.disconnect.mock.calls.length === 1)).toBe(true);
    sourceAudio.dispose();
  });

  it('keeps typed text, controls and the secondary example in both locales', () => {
    expect(Object.keys(postcardText.en).sort()).toEqual(Object.keys(postcardText['zh-CN']).sort());
    for (const locale of ['zh-CN', 'en'] as const) {
      const copy = postcardText[locale];
      expect(Object.values(copy).every((value) => value.trim())).toBe(true);
      const state = { ...gameStore.getState(), titleScreenOpen: true, locale };
      vi.spyOn(gameStore, 'getInitialState').mockReturnValue(state);
      const title = renderToStaticMarkup(<ConnectedTitleDiorama />);
      expect(title).toContain(copy.example);
      expect(title.indexOf(copy.example)).toBeGreaterThan(title.indexOf('title-new-valley-btn'));
      const viewer = renderToStaticMarkup(<App />);
      expect(viewer).toContain(copy.play);
      expect(viewer).toContain(copy.leave);
      expect(viewer).not.toContain('score-box');
    }
  });

  it('returns focus to the example while the title holds new valleys until slots are ready', () => {
    const game = new GameApp(host);
    const loading = gameStore.getState();
    vi.spyOn(gameStore, 'getInitialState').mockReturnValue(loading);
    const title = renderToStaticMarkup(<ConnectedTitleDiorama returning onExample={vi.fn()} />);
    expect(title).toMatch(/data-testid="title-new-valley-btn"[^>]*disabled=""/);
    expect(title).toMatch(/data-testid="title-postcard"[^>]*autoFocus=""/i);
    expect(title).not.toContain('title-slots-drawer');
    game.dispose();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GUESTS } from '../content/guests';
import { GAMEPAD_BUTTON } from '../game/GamepadController';
import { GameApp } from '../game/GameApp';
import type { ScoreCommand } from '../game/ScoreStudio';
import { gameStore } from '../game/store';
import { CameraRig } from '../render/CameraRig';
import { frameGarden } from '../render/gardenFraming';
import { getTile } from '../sim/grid';
import { GardenEdits, gardenProgress } from '../sim/garden';
import { deserializeSave } from '../sim/save';

vi.mock('../render/SceneManager', () => ({
  SceneManager: class {
    cameraRig = new CameraRig({ maxWorldHeight: 64 });
    domElement = new EventTarget();
    audioEngine = {
      unlock: vi.fn(),
      setReverbPreset: vi.fn(),
      muted: false,
      isMuted() { return this.muted; },
      toggleMute() {
        this.muted = !this.muted;
        return this.muted;
      },
      getContext: () => ({
        currentTime: 0,
        createOscillator: () => {
          const param = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
          const osc = {
            frequency: param, connect: vi.fn(), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn(),
          };
          voices.push(osc);
          return osc;
        },
        createGain: () => ({
          connect: vi.fn(), disconnect: vi.fn(),
          gain: {
            setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(),
          },
        }),
      }),
      getSfxInput: () => ({}),
      getMasterVolume: () => 1,
      getMusicVolume: () => 1,
      getSfxVolume: () => 1,
    };
    animalRenderer = { getChickenWorldPositions: () => [] };
    musicSequencer = { setContext: vi.fn(), setGardenPlaying: vi.fn() };
    characterRig = { getFacingDirection: () => 'south', snapFacingYaw: vi.fn() };
    foleySynth = { playUiClick: vi.fn(), playPlaceablePlace: vi.fn() };
    juiceFX = { clear: vi.fn() };
    fishingFX = { clear: vi.fn() };
    getPlayerScreenPos = () => ({ x: 0.5, y: 0.5 });
    getTelemetry = () => ({});
    isTransitioning = () => false;
    setGardenPreview = vi.fn();
    setTitleScreenActive = vi.fn();
    setPhotoModeActive = vi.fn();
    setCelebrationActive = vi.fn();
    syncSeasonAndWeather = vi.fn();
    syncZoneState = vi.fn();
    snapCameraToPlayer = vi.fn();
    handleSimEvents = vi.fn();
    updateAndRender = vi.fn();
    dispose = vi.fn();
  },
}));

const voices: { disconnect: ReturnType<typeof vi.fn> }[] = [];

describe('Garden editor input boundaries', () => {
  let game: GameApp;

  function key(code: string, repeat = false) {
    game.inputController.handleKey({ code, repeat, shiftKey: false, preventDefault: vi.fn() });
  }

  beforeEach(() => {
    voices.length = 0;
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (name: string) => storage.get(name) ?? null,
      setItem: (name: string, value: string) => storage.set(name, value),
    });
    vi.stubGlobal('window', Object.assign(new EventTarget(), {
      location: { search: '?qa=1' }, setTimeout: vi.fn(), clearTimeout: vi.fn(),
    }));
    vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    game = new GameApp({ closest: () => null, setAttribute: vi.fn(), removeAttribute: vi.fn() } as unknown as HTMLElement);
  });

  afterEach(() => {
    game.dispose();
    gameStore.setState(gameStore.getInitialState(), true);
    vi.unstubAllGlobals();
  });

  function compactGarden() {
    const scene = game.sceneManager;
    const rig = scene.cameraRig;
    const bounds = { left: 0, top: 0, width: 700, height: 800 };
    Object.assign(scene.domElement, { getBoundingClientRect: () => bounds });
    Object.assign(scene, { resize: (w: number, h: number) => rig.setViewport(w, h) });
    vi.mocked(scene.setGardenPreview).mockImplementation((world, view, reduced = false) => {
      if (view) frameGarden(rig, world, view, bounds.width, bounds.height, reduced);
    });
    function resize(width: number, height: number) {
      Object.assign(bounds, { width, height });
      Object.assign(window, { innerWidth: width, innerHeight: height });
      window.dispatchEvent(new Event('resize'));
    }
    function pointer(type: string, clientX: number, clientY: number, pointerType = 'mouse') {
      const event = Object.assign(new Event(type), { clientX, clientY, pointerType, button: 0 });
      scene.domElement.dispatchEvent(event);
    }
    resize(bounds.width, bounds.height);
    key('KeyB');
    return { rig, pointer, resize };
  }

  it('places on the same edge tile with Space and an unmoved compact mouse click', () => {
    const { pointer, rig } = compactGarden();
    const zone = game.world.zones.homestead;
    for (const input of ['keyboard', 'mouse']) {
      pointer('pointermove', 53, 378);
      rig.update(0.33);
      expect(gameStore.getState().garden).toMatchObject({ x: 16, y: 14, issue: null });
      if (input === 'keyboard') key('Space');
      else pointer('pointerdown', 53, 378);
      expect(getTile(zone, 16, 14)?.placeable?.garden?.design).toBe('birdbath');
      expect(getTile(zone, 16, 15)?.placeable).toBeUndefined();
      key('KeyZ');
      key('Escape');
      key('KeyB');
    }
  });

  it('never turns an occupied preview into a placement on another tile', () => {
    const { pointer, rig } = compactGarden();
    pointer('pointermove', 32, 304);
    rig.update(0.33);
    const preview = gameStore.getState().garden!;
    expect(preview.issue).toBe('occupied');
    pointer('pointerdown', 32, 304);
    expect(gameStore.getState().garden).toMatchObject({ x: preview.x, y: preview.y, issue: 'occupied' });
    expect(gardenProgress(game.world).used).toBe(0);
  });

  it.each([0, 1, 2, 3] as const)('keeps the last touch framing through mouse hover, overview and resize at yaw %i', (yaw) => {
    const { pointer, resize, rig } = compactGarden();
    game.setCameraYaw(yaw);
    const initial = rig.getFocusTarget();
    pointer('pointermove', 53, 378);
    expect(rig.getFocusTarget()).toEqual(initial);
    pointer('pointerdown', 53, 378, 'touch');
    expect(rig.getFocusTarget()).not.toEqual(initial);
    expect(gardenProgress(game.world).used).toBe(0);
    const moves = [[700, 800, 350, 216], [844, 390, 28, 307], [390, 844, 6, 238]] as const;
    for (const [width, height, x, y] of moves) {
      resize(width, height);
      const focus = rig.getFocusTarget();
      const zoom = rig.worldHeight;
      pointer('pointermove', x, y);
      rig.update(0.33);
      expect(rig.getFocusTarget()).toEqual(focus);
      expect(rig.worldHeight).toBe(zoom);
      const preview = gameStore.getState().garden!;
      const hit = game.inputController.computeHoveredTile(game.world.zones.homestead, 17.5, 7.5);
      expect(hit).toMatchObject({ x: preview.x, y: preview.y });
      pointer('pointerdown', x, y);
      expect(gameStore.getState().garden).toMatchObject({ x: preview.x, y: preview.y });
      if (width === 844) key('KeyV');
    }
    expect(gameStore.getState().garden?.overview).toBe(true);
  });

  it('plays the arrival song from a fresh garden and returns to field controls', () => {
    game.setWeather('sunny');
    for (const code of ['Space', 'Digit8', 'Space', 'Digit2', 'Space', 'KeyB', 'Space']) key(code);
    expect(gameStore.getState().garden).toBeNull();
    expect(game.world.guests.today[0]?.id).toBe('hare');
    key('KeyF');
    key('KeyJ');
    expect(gameStore.getState().guest?.success).toBe(true);
    key('Enter');
    expect(gameStore.getState().garden?.score?.mode).toBe('concert');
    game.stepFrames(600);
    expect(gameStore.getState().garden).toBeNull();
    expect(gameStore.getState().guest).toBeNull();
    key('KeyB');
    expect(gameStore.getState().garden?.invitation).toBe(false);
  });

  it('walks the first keyboard sequence from the letter to a watered seed', () => {
    game.setWeather('sunny');
    game.openArrivalLetter();
    key('Enter');
    key('Space');
    expect(game.world.objectiveStep).toBe(1);
    key('Digit8');
    key('Space');
    expect(gameStore.getState().fieldHint).toMatchObject({ cropId: 'turnip', watered: false });
    key('Digit2');
    key('Space');
    expect(game.world.objectiveStep).toBe(3);
    expect(gameStore.getState().fieldHint?.watered).toBe(true);
    gameStore.getState().actions?.dismissObjective();
    expect(game.world.objectiveDismissed).toBe(true);
  });

  it('cycles snapped play views and restores the target across temporary cameras', () => {
    const rig = game.sceneManager.cameraRig;
    expect(rig.targetWorldHeight).toBe(15);
    key('KeyV');
    key('KeyV', true);
    expect(rig.targetWorldHeight).toBe(10);
    key('KeyP');
    gameStore.getState().actions?.setPhotoZoom(19);
    key('KeyV');
    expect(rig.targetWorldHeight).toBe(19);
    key('Escape');
    expect(rig.targetWorldHeight).toBe(10);
    key('KeyB');
    key('KeyV');
    expect(gameStore.getState().garden?.overview).toBe(true);
    rig.setZoom(26, true);
    key('Escape');
    expect(rig.worldHeight).toBe(10);
    expect(rig.isSnappingActive).toBe(true);
    expect(rig.getTexelWorldSize()).toBe(10 / rig.logicalHeight);
    gameStore.getState().actions?.setAccessibilitySettings({ reducedMotion: true });
    gameStore.getState().actions?.cycleView();
    expect(rig.worldHeight).toBe(21);
    game.setPlayerPosition(19.5, 8.5);
    key('KeyF');
    expect(gameStore.getState().restBenchOpen).toBe(true);
    key('KeyV');
    gameStore.getState().actions?.standUpFromBench();
    expect(rig.worldHeight).toBe(21);
    key('KeyV');
    expect(rig.worldHeight).toBe(15);
  });

  it('keeps the chosen view during a guest call and resets it for QA presets', () => {
    const rig = game.sceneManager.cameraRig;
    key('KeyV');
    game.applyPreset('wildsong_garden');
    expect(rig.targetWorldHeight).toBe(15);
    key('KeyV');
    key('KeyF');
    expect(gameStore.getState().guest?.visit.id).toBe('wren');
    key('KeyV');
    key('Escape');
    expect(rig.targetWorldHeight).toBe(10);
  });

  it('keeps native range keys while forwarding only photo commands from a focused slider', () => {
    class Slider {
      tagName = 'INPUT';
      type = 'range';
    }
    vi.stubGlobal('HTMLElement', Slider);
    const target = new Slider() as unknown as HTMLElement;
    const press = (code: string) => {
      const preventDefault = vi.fn();
      game.inputController.handleKey({ code, target, repeat: false, shiftKey: false, preventDefault });
      return preventDefault;
    };
    const rig = game.sceneManager.cameraRig;
    press('KeyP');
    expect(gameStore.getState().photoModeOpen).toBe(false);
    press('KeyV');
    expect(rig.targetWorldHeight).toBe(15);
    key('KeyP');
    expect(press('ArrowLeft')).not.toHaveBeenCalled();
    press('KeyQ');
    expect(rig.isRotating).toBe(true);
    press('Escape');
    expect(gameStore.getState().photoModeOpen).toBe(false);
    rig.setAzimuthIndex(0, true);
    key('KeyP');
    press('KeyE');
    expect(rig.isRotating).toBe(true);
    press('KeyP');
    expect(gameStore.getState().photoModeOpen).toBe(false);
  });

  function box() {
    return gameStore.getState().garden!.score!;
  }

  function score(command: ScoreCommand) {
    return gameStore.getState().actions!.scoreCommand(box(), command);
  }

  it('cancels stale Brookside deliveries across interruptions, repeat clicks, inventory changes and slot loads', async () => {
    game.applyPreset('brookside_projects');
    const actions = gameStore.getState().actions!;
    const dialogue = () => gameStore.getState().dialogue!;
    const reopen = () => {
      game.openNpcDialogue('mina');
      actions.projectCommand(dialogue(), 'open');
    };
    reopen();
    expect(dialogue().textKey).toBe('projects.mina.invite');
    actions.projectCommand(dialogue(), { plan: 'a' });
    const project = game.world.projects.mina!;
    const slot = game.world.player.inventory.findIndex((item) => item?.itemId === 'turnip' && item.quality === 1);
    const item = game.world.player.inventory[slot]!;
    const payment = { ...item, count: 1, slot, project };
    const stale = dialogue();
    actions.closeDialogue();
    actions.projectCommand(stale, payment);
    reopen();
    actions.projectCommand(stale, payment);
    expect(game.world.projects.mina?.given).toBe(0);
    game.world.player.inventory[slot] = { ...item, quality: 0 };
    actions.projectCommand(dialogue(), payment);
    expect(game.world.projects.mina).toEqual(project);
    expect(game.world.player.inventory[slot]?.count).toBe(item.count);
    game.world.player.inventory[slot] = item;
    actions.closeDialogue();
    reopen();
    const current = dialogue();
    actions.projectCommand(current, payment);
    actions.projectCommand(current, payment);
    expect(game.world.projects.mina?.given).toBe(1);
    expect(dialogue().textKey).toBe('projects.mina.a.progress');
    expect(await game.saveToSlot('slot-1')).toBe(true);
    const previous = dialogue();
    actions.projectCommand(previous, { plan: 'b' });
    expect(dialogue().textKey).toBe('projects.mina.b.progress');
    expect(await game.loadFromSlot('slot-1')).toBe(true);
    expect(dialogue()).toBeNull();
    reopen();
    actions.projectCommand(previous, { plan: 'b' });
    expect(dialogue().textKey).toBe('projects.mina.a.progress');
    game.applyPreset('wildsong_score');
    expect(dialogue()).toBeNull();
    expect(gameStore.getState().projects).toEqual({});
  });

  it('keeps the favorite and visitor intact and remembers only a finished four-part concert', async () => {
    game.applyPreset('brookside_projects');
    const actions = gameStore.getState().actions!;
    game.enterZone('homestead');
    actions.gardenCommand('toggle');
    actions.gardenCommand('score');
    expect(box().parts).toEqual(['bram', 'sora', 'oren']);
    await score({ part: 'mina' });
    expect(box().parts).not.toContain('mina');
    actions.gardenCommand('toggle');
    const world = game.world;
    game.openNpcDialogue('bram');
    const revealed = structuredClone(world);
    actions.projectCommand(gameStore.getState().dialogue!, 'open');
    expect(gameStore.getState().dialogue?.textKey).toBe('projects.bram.b.reveal');
    expect(world).toEqual(revealed);
    actions.closeDialogue();
    const favorite = structuredClone(world.gardenScore);
    expect(favorite?.voice).toBe('hare');
    world.projects = { ...world.projects, mina: { stage: 'built', plan: 'a', given: 3 } };
    actions.gardenCommand('toggle');
    actions.gardenCommand('score');
    await score('concert');
    game.stepFrames(15);
    await score('stop');
    expect(world.ensemblePlayed).toBe(false);
    await score({ part: 'bram' });
    await score('concert');
    game.stepFrames(420);
    expect(world.ensemblePlayed).toBe(false);
    await score({ part: 'bram' });
    for (let i = 0; i < 2; i++) {
      await score('concert');
      game.stepFrames(420);
      expect(box().mode).toBeNull();
      expect(world.ensemblePlayed).toBe(true);
      expect(world.gardenScore).toEqual(favorite);
      expect(box().draft).toEqual(favorite);
      expect(world.guests.today).toHaveLength(3);
      expect(game.sceneManager.musicSequencer.setGardenPlaying).toHaveBeenLastCalledWith(false);
    }
  });

  it('keeps a deliberate favorite local through cancel, edit, undo, reset, slot changes and stale commands', async () => {
    await game.saveToSlot('slot-2');
    key('KeyB');
    key('KeyL');
    expect(box().sites).toHaveLength(0);
    await score('concert');
    expect(box().mode).toBeNull();
    key('Escape');
    key('Space');
    expect(await game.saveToSlot('slot-1')).toBe(true);
    key('KeyB');
    key('KeyL');
    expect(box().source).toBe('generated');
    await score({ step: 15, pitch: 5 });
    await score({ bpm: 120 });
    const first = structuredClone(box().draft);
    expect(game.world.gardenScore).toBeUndefined();
    await score('save');
    expect(game.world.gardenScore).toEqual(first);
    expect(box().source).toBe('favorite');
    await score({ step: 15, pitch: 5 });
    const stale = box();
    key('Escape');
    key('Digit2');
    key('Space');
    key('KeyL');
    expect(box().draft).toEqual(first);
    await score('reset');
    expect(box().draft).not.toEqual(first);
    expect(game.world.gardenScore).toEqual(first);
    await score('recall');
    expect(box().draft).toEqual(first);
    key('Escape');
    key('KeyZ');
    expect(gameStore.getState().garden?.existing?.design).toBe('birdbath');
    key('KeyL');
    await score('play');
    expect(await game.loadFromSlot('slot-2')).toBe(true);
    expect(gameStore.getState().garden).toBeNull();
    expect(game.world.gardenScore).toBeUndefined();
    key('KeyB');
    key('Space');
    key('KeyL');
    await gameStore.getState().actions!.scoreCommand(stale, 'save');
    expect(game.world.gardenScore).toBeUndefined();
    await score({ bpm: 72 });
    await score('save');
    await score('concert');
    expect(await game.loadFromSlot('slot-1')).toBe(true);
    expect(game.world.gardenScore).toEqual(first);
    expect(await game.loadFromSlot('slot-2')).toBe(true);
    expect(game.world.gardenScore?.bpm).toBe(72);
  });

  it('keeps the previous favorite on write failure and a playable melody when QA rewinds before trust', async () => {
    game.applyPreset('wildsong_score');
    const original = structuredClone(game.world.gardenScore!);
    key('KeyB');
    key('KeyL');
    await score({ bpm: 60 });
    vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => { throw new Error('storage full'); });
    await score('save');
    expect(box().failed).toBe(true);
    expect(box().draft.bpm).toBe(60);
    expect(game.world.gardenScore).toEqual(original);
    await score('play');
    game.stepFrames(50);
    const step = box().step;
    await score('loop');
    expect(box().mode).toBe('preview');
    expect(box().step).toBe(step);
    game.setSeason('spring', 1);
    expect(gameStore.getState().garden).toBeNull();
    const reloaded = deserializeSave(game.qaHarness.exportSaveJson()).world;
    expect(reloaded.gardenScore).toEqual({ ...original, voice: null });
  });

  it('replays the dusk preset silently, releases playback on every exit and restores garden controls', async () => {
    game.applyPreset('wildsong_score');
    const before = structuredClone(game.world);
    expect(before.gardenScore?.voice).toBe('hare');
    const gate = game.sceneManager.musicSequencer.setGardenPlaying;
    key('KeyB');
    key('KeyL');
    expect(box().source).toBe('favorite');
    expect(box().voices).toEqual(['wren', 'hare', 'mouse']);
    key('KeyN');
    await score('loop');
    await score('play');
    await score('stop');
    await score('play');
    game.stepFrames(420);
    expect(box().mode).toBe('preview');
    expect(box().step).toBeGreaterThan(0);
    Object.assign(document, { hidden: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(gate).toHaveBeenLastCalledWith(false);
    expect(box().mode).toBeNull();
    Object.assign(document, { hidden: false });
    document.dispatchEvent(new Event('visibilitychange'));
    await score('concert');
    for (const code of ['ArrowUp', 'Space', 'KeyZ', 'KeyQ', 'KeyH']) key(code);
    expect(box().mode).toBe('concert');
    key('Escape');
    expect(box().mode).toBeNull();
    expect(gate).toHaveBeenLastCalledWith(false);
    await score('concert');
    game.stepFrames(600);
    expect(box().mode).toBeNull();
    expect(gate).toHaveBeenLastCalledWith(false);
    expect(game.world).toEqual(before);
    await score('play');
    game.setPaused(true);
    expect(gate).toHaveBeenLastCalledWith(false);
    game.setPaused(false);
    key('Escape');
    key('KeyH');
    gameStore.getState().actions!.gardenCommand({ locate: 'mouse' });
    expect(gameStore.getState().garden?.focus).toEqual({ x: 18, y: 12 });
    key('KeyH');
    key('KeyL');
    await score('concert');
    key('KeyB');
    expect(gate).toHaveBeenLastCalledWith(false);
    expect(game.isGameplayPaused()).toBe(false);
    game.stepFrames(12);
    expect(game.world.calendar.totalMinutes).toBeGreaterThan(before.calendar.totalMinutes);
    key('KeyB');
    key('KeyL');
    await score('play');
    game.dispose();
    expect(gate).toHaveBeenLastCalledWith(false);
  });

  it('cancels a charged hoe before clearing holds and consumes repeats until a fresh press', () => {
    game.world.player.toolTiers.hoe = 2;
    key('KeyW');
    key('Space');
    expect(game.inputController.getHeldPrimarySource()).toBe('keyboard');
    const before = structuredClone(game.world);
    key('KeyB');
    key('KeyB', true);
    const target = gameStore.getState().garden?.y;
    key('KeyW', true);
    expect(gameStore.getState().garden?.y).toBe(target);
    expect(game.isGameplayPaused()).toBe(true);
    expect(game.inputController.getHeldPrimarySource()).toBeNull();
    for (const code of ['Space', 'KeyR', 'KeyT', 'KeyZ', 'Escape']) key(code, true);
    for (const code of ['KeyI', 'Tab', 'KeyC', 'KeyM', 'KeyP', 'KeyF', 'KeyG', 'Digit9']) key(code);
    game.inputController.triggerVirtualPrimaryDown();
    game.inputController.triggerVirtualSecondary();
    game.inputController.setVirtualMoveVector(1, 1);
    game.stepFrames(60);
    expect(game.world).toEqual(before);
    expect(gameStore.getState().garden?.piece.rotation).toBe(0);
    key('KeyQ');
    key('Digit5');
    key('KeyR');
    key('KeyT');
    key('Space');
    key('Space', true);
    expect(gardenProgress(game.world).used).toBe(1);
    expect(gameStore.getState().garden?.piece).toEqual({ design: 'moss_lantern', tint: 'honey', rotation: 1 });
    key('Escape');
    key('Escape', true);
    key('KeyW', true);
    key('Space', true);
    expect(game.isGameplayPaused()).toBe(false);
    expect(game.sceneManager.cameraRig.azimuthIndex).toBe(0);
    expect(game.inputController.getHeldPrimarySource()).toBeNull();
    game.stepFrames(30);
    expect(game.world.calendar.totalMinutes).toBeGreaterThan(before.calendar.totalMinutes);
    expect(game.world.player).toEqual(before.player);
    expect(getTile(game.world.zones.homestead, 17, 8)?.tilled).toBe(false);
    key('Digit4');
    expect(game.world.player.selectedSlot).toBe(3);
  });

  it('discards an active repeat on entry and respects photo, modal, zone and title transitions', () => {
    game.inputController.triggerVirtualPrimaryDown();
    expect(getTile(game.world.zones.homestead, 17, 8)?.tilled).toBe(true);
    const stamina = game.world.player.stamina;
    key('KeyB');
    game.stepFrames(30);
    key('KeyB');
    expect(game.inputController.getHeldPrimarySource()).toBeNull();
    game.stepFrames(30);
    expect(game.world.player.stamina).toBe(stamina);
    key('KeyP');
    key('KeyB');
    expect(gameStore.getState().garden).toBeNull();
    key('Escape');
    key('KeyB');
    expect(gameStore.getState().garden).not.toBeNull();
    game.openJournal();
    key('KeyB');
    expect(gameStore.getState().garden).toBeNull();
    key('Escape');
    key('KeyB');
    game.enterZone('square');
    key('KeyB');
    expect(gameStore.getState().garden).toBeNull();
    game.enterZone('homestead');
    key('KeyB');
    game.openTitleDiorama(false);
    key('KeyB');
    expect(gameStore.getState().garden).toBeNull();
  });

  it('keeps placed pieces valid when QA rewinds progression or changes the day', () => {
    game.setRestorationStage(3);
    key('KeyB');
    for (let i = 0; i < 10; i++) {
      key('Space');
      key('ArrowDown');
    }
    expect(gardenProgress(game.world)).toMatchObject({ used: 10, capacity: 12 });
    game.setRestorationStage(0);
    expect(gardenProgress(deserializeSave(game.qaHarness.exportSaveJson()).world).used).toBe(10);
    game.setSeason('winter', 10);
    expect(gameStore.getState().garden).toBeNull();
    key('KeyB');
    expect(gameStore.getState().garden?.canUndo).toBe(false);
    key('Space');
    const restored = deserializeSave(game.qaHarness.exportSaveJson());
    expect(gardenProgress(restored.world).used).toBe(10);
    key('KeyX');
    expect(gardenProgress(game.world).used).toBe(9);
  });

  it('suppresses held gamepad axes and buttons until released after exit', () => {
    const pad = {
      connected: true,
      buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
      axes: [0, 0, 0],
    };
    vi.stubGlobal('navigator', { getGamepads: () => [pad] });
    key('KeyB');
    pad.axes = [1, 0, 1];
    pad.buttons[GAMEPAD_BUTTON.A]!.pressed = true;
    pad.buttons[GAMEPAD_BUTTON.RB]!.pressed = true;
    pad.buttons[GAMEPAD_BUTTON.START]!.pressed = true;
    game.stepFrames(4);
    key('Escape');
    game.stepFrames(8);
    expect(game.world.player.x).toBe(17);
    expect(game.world.player.subX).toBeUndefined();
    expect(game.world.player.stamina).toBe(100);
    expect(game.sceneManager.cameraRig.azimuthIndex).toBe(0);
    expect(game.isGameplayPaused()).toBe(false);
    pad.axes = [0, 0, 0];
    pad.buttons.forEach((button) => { button.pressed = false; });
    game.stepFrames(1);
    pad.buttons[GAMEPAD_BUTTON.RB]!.pressed = true;
    game.stepFrames(1);
    expect(game.world.player.selectedSlot).toBe(1);
  });

  it('forgets the previous history on slot load, including while QA holds the clock', async () => {
    game.setPaused(true);
    key('KeyB');
    key('Space');
    expect(await game.saveToSlot('slot-1')).toBe(true);
    key('Digit2');
    key('Space');
    expect(await game.saveToSlot('slot-2')).toBe(true);
    expect(await game.loadFromSlot('slot-1')).toBe(true);
    expect(gameStore.getState().garden).toBeNull();
    key('KeyB');
    key('KeyZ');
    expect(gameStore.getState().garden?.canUndo).toBe(false);
    expect(game.world.zones.homestead.tiles.find((t) => t.placeable?.garden)?.placeable?.garden?.design).toBe('birdbath');
    expect(await game.loadFromSlot('slot-2')).toBe(true);
    const saved = deserializeSave(game.qaHarness.exportSaveJson());
    expect(saved.world.zones.homestead.tiles.find((t) => t.placeable?.garden)?.placeable?.garden?.design).toBe('bell_arch');
  });

  it('isolates interrupted phrases across pause, mute, travel, repeated entry, slot swaps and edits', async () => {
    game.applyPreset('wildsong_garden');
    expect(game.world.guests.today).toHaveLength(3);
    const gold = game.world.player.gold;
    expect(await game.saveToSlot('slot-1')).toBe(true);
    expect(await game.saveToSlot('slot-2')).toBe(true);
    expect(gameStore.getState().contextualPrompt?.actionKey).toBe('guests.greet');
    const before = game.world.calendar.totalMinutes;
    key('KeyW');
    key('KeyF');
    expect(game.isGameplayPaused()).toBe(true);
    expect(voices.length).toBeGreaterThanOrEqual(GUESTS.wren.call.length);
    const stale = gameStore.getState().guest!;
    expect(stale.visit.id).toBe('wren');
    key('Digit1');
    key('Digit1', true);
    expect(gameStore.getState().guest?.matched).toBe(1);
    for (const code of ['KeyP', 'KeyI', 'KeyM', 'KeyB', 'KeyF', 'Digit9', 'Space']) key(code);
    game.stepFrames(120);
    expect(game.world.calendar.totalMinutes).toBe(before);
    expect(gameStore.getState().garden).toBeNull();
    expect(game.world.player.selectedSlot).toBe(0);
    key('KeyR');
    key('KeyN');
    expect(voices.every((v) => v.disconnect.mock.calls.length > 0)).toBe(true);
    const mutedCount = voices.length;
    key('KeyR');
    key('Escape');
    game.stepFrames(2);
    expect(game.world.calendar.totalMinutes).toBeGreaterThan(before);
    key('KeyF');
    expect(gameStore.getState().guest?.matched).toBe(0);
    key('KeyJ');
    expect(game.world.player.gold).toBe(gold + 5);
    expect(voices).toHaveLength(mutedCount);
    key('KeyN');
    key('KeyR');
    game.enterZone('square');
    expect(gameStore.getState().guest).toBeNull();
    expect(voices.every((v) => v.disconnect.mock.calls.length > 0)).toBe(true);
    game.enterZone('homestead');
    game.setPlayerPosition(17.5, 9.5);
    key('KeyF');
    key('Digit5');
    expect(gameStore.getState().guest?.wrong).toBe(true);
    for (const note of GUESTS.wren.call) key('Digit' + note);
    expect(gameStore.getState().guest?.success).toBe(true);
    expect(game.world.player.gold).toBe(gold + 5);
    expect(await game.saveToSlot('slot-2')).toBe(true);
    key('KeyR');
    expect(await game.loadFromSlot('slot-1')).toBe(true);
    expect(voices.every((v) => v.disconnect.mock.calls.length > 0)).toBe(true);
    expect(gameStore.getState().guest).toBeNull();
    key('KeyF');
    gameStore.getState().actions?.guestCommand(stale, 'join');
    expect(game.world.player.gold).toBe(gold);
    key('KeyR');
    game.setPaused(true);
    expect(gameStore.getState().guest).toBeNull();
    expect(voices.every((v) => v.disconnect.mock.calls.length > 0)).toBe(true);
    game.setPaused(false);
    expect(await game.loadFromSlot('slot-2')).toBe(true);
    key('KeyF');
    key('KeyJ');
    expect(game.world.player.gold).toBe(gold + 5);
    key('Escape');
    key('KeyB');
    key('KeyH');
    expect(gameStore.getState().garden?.guide).toBe(true);
    const beforeRecall = voices.length;
    gameStore.getState().actions?.gardenCommand({ listen: 'mouse' });
    expect(voices.length).toBeGreaterThan(beforeRecall);
    gameStore.getState().actions?.gardenCommand({ locate: 'wren' });
    expect(gameStore.getState().garden?.focus).toEqual({ x: 17, y: 10 });
    key('KeyH');
    key('KeyX');
    key('KeyZ');
    key('KeyB');
    key('KeyF');
    expect(gameStore.getState().guest).toBeNull();
    expect(game.world.guests.today.some((v) => v.id === 'wren')).toBe(false);
    expect(voices.every((v) => v.disconnect.mock.calls.length > 0)).toBe(true);
    key('Digit4');
    expect(game.world.player.selectedSlot).toBe(3);
  });

  it('keeps harvest and door prompts ahead of nearby visitors and interrupts on a perch edit', () => {
    game.applyPreset('wildsong_garden');
    const hover = vi.spyOn(game.inputController, 'computeHoveredTile');
    hover.mockReturnValue({ x: 17, y: 10, inRange: true });
    game.setPlayerPosition(17.5, 8.05);
    expect(gameStore.getState().contextualPrompt?.actionKey).toBe('prompts.enterFarmhouse');
    game.setPlayerPosition(17.5, 9.5);
    const t = getTile(game.world.zones.homestead, 17, 9)!;
    t.crop = { id: 'turnip', growthDays: 3, harvestable: true, regrowCountdown: 0 };
    game.stepFrames(1);
    expect(gameStore.getState().contextualPrompt?.actionKey).toBe('prompts.harvest');
    delete t.crop;
    hover.mockReturnValue({ x: 19, y: 11, inRange: true });
    game.setPlayerPosition(18.5, 10.5);
    game.inputController.triggerVirtualSecondary();
    expect(gameStore.getState().guest?.visit.id).toBe('hare');
    key('Escape');
    hover.mockRestore();
    game.setPlayerPosition(17.5, 9.5);
    key('KeyF');
    expect(gameStore.getState().guest?.visit.id).toBe('wren');
    new GardenEdits(game.world).apply(game.world, 17, 10, null);
    game.stepFrames(1);
    expect(gameStore.getState().guest).toBeNull();
    expect(voices.every((v) => v.disconnect.mock.calls.length > 0)).toBe(true);
    expect(game.isGameplayPaused()).toBe(false);
  });
});

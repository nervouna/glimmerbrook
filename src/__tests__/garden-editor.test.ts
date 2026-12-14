import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GAMEPAD_BUTTON } from '../game/GamepadController';
import { GameApp } from '../game/GameApp';
import { gameStore } from '../game/store';
import { CameraRig } from '../render/CameraRig';
import { getTile } from '../sim/grid';
import { gardenProgress } from '../sim/garden';
import { deserializeSave } from '../sim/save';

vi.mock('../render/SceneManager', () => ({
  SceneManager: class {
    cameraRig = new CameraRig();
    domElement = new EventTarget();
    audioEngine = {
      unlock: vi.fn(),
      setReverbPreset: vi.fn(),
      isMuted: () => false,
      getMasterVolume: () => 1,
      getMusicVolume: () => 1,
      getSfxVolume: () => 1,
    };
    animalRenderer = { getChickenWorldPositions: () => [] };
    musicSequencer = { setContext: vi.fn() };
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

describe('Garden editor input boundaries', () => {
  let game: GameApp;

  function key(code: string, repeat = false) {
    game.inputController.handleKey({ code, repeat, shiftKey: false, preventDefault: vi.fn() });
  }

  beforeEach(() => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (name: string) => storage.get(name) ?? null,
      setItem: (name: string, value: string) => storage.set(name, value),
    });
    vi.stubGlobal('window', Object.assign(new EventTarget(), {
      location: { search: '?qa=1' }, setTimeout: vi.fn(), clearTimeout: vi.fn(),
    }));
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    game = new GameApp({ closest: () => null, setAttribute: vi.fn(), removeAttribute: vi.fn() } as unknown as HTMLElement);
  });

  afterEach(() => {
    game.dispose();
    gameStore.setState(gameStore.getInitialState(), true);
    vi.unstubAllGlobals();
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
});

import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GameApp } from '../game/GameApp';
import { getFallbackSlotKey, type SaveSlotId } from '../game/Persistence';
import { gameStore } from '../game/store';
import { CameraRig } from '../render/CameraRig';
import { createInitialWorldState } from '../sim/grid';
import { serializeSave } from '../sim/save';
import { PauseSaveModal } from '../ui/PauseSaveModal';
import { TitleSlotsDrawer } from '../ui/TitleDiorama';
import { createSaveFlow } from '../ui/saveSafety';

vi.mock('../render/SceneManager', () => ({
  SceneManager: class {
    cameraRig = new CameraRig();
    domElement = new EventTarget();
    audioEngine = {
      unlock: vi.fn(), setReverbPreset: vi.fn(), isMuted: () => true,
      getMasterVolume: () => 0, getMusicVolume: () => 0, getSfxVolume: () => 0,
    };
    animalRenderer = { getChickenWorldPositions: () => [] };
    musicSequencer = { setContext: vi.fn(), setGardenPlaying: vi.fn() };
    characterRig = { getFacingDirection: () => 'south', snapFacingYaw: vi.fn() };
    foleySynth = { playUiClick: vi.fn() };
    juiceFX = { clear: vi.fn() };
    fishingFX = { clear: vi.fn() };
    getPlayerScreenPos = () => ({ x: 0.5, y: 0.5 });
    setTitleScreenActive = vi.fn();
    setPhotoModeActive = vi.fn();
    setCelebrationActive = vi.fn();
    syncSeasonAndWeather = vi.fn();
    syncZoneState = vi.fn();
    snapCameraToPlayer = vi.fn();
    handleSimEvents = vi.fn();
    startZoneTransition = (finish: () => void) => finish();
    updateAndRender = vi.fn();
    dispose = vi.fn();
  },
}));

function quotaError(): never {
  throw new DOMException('Quota exceeded', 'QuotaExceededError');
}

function openRequest<T>(result: T) {
  const request = { result, onsuccess: () => {} };
  queueMicrotask(() => request.onsuccess());
  return request;
}

function slotRefresh() {
  return new Promise<void>((resolve) => {
    const unsubscribe = gameStore.subscribe((state, previous) => {
      if (state.saveSlots === previous.saveSlots) return;
      unsubscribe();
      resolve();
    });
  });
}

function renderWarning(locale: 'en' | 'zh-CN') {
  const state = { ...gameStore.getState(), locale };
  const snapshot = vi.spyOn(gameStore, 'getInitialState').mockReturnValue(state);
  try {
    const view = state.titleScreenOpen
      ? <TitleSlotsDrawer newValleySlotMode={false} onClose={vi.fn()} />
      : <PauseSaveModal />;
    return renderToStaticMarkup(view).match(/<[^>]*role="alert"[^>]*>(.*?)<\//s)?.[1] ?? '';
  } finally {
    snapshot.mockRestore();
  }
}

const records = new Map<string, string>();
const put = vi.fn(quotaError);
const setItem = vi.fn((key: string, value: string) => {
  if (key.startsWith('glimmerbrook_slot_')) quotaError();
  records.set(key, value);
});
const removeItem = vi.fn((key: string) => { records.delete(key); });
let game: GameApp;

beforeEach(async () => {
  for (const index of [1, 2] as const) {
    const id: SaveSlotId = `slot-${index}`;
    const farm = createInitialWorldState(index);
    farm.player.gold = index * 100;
    records.set(getFallbackSlotKey(id), serializeSave(farm, id, `2026-12-0${index}T10:00:00Z`));
  }
  const objectStore = { put, get: () => openRequest(undefined), delete: quotaError };
  const db = { transaction: () => ({ objectStore: () => objectStore }), close: vi.fn() };
  vi.stubGlobal('indexedDB', { open: () => openRequest(db) });
  vi.stubGlobal('localStorage', { getItem: (key: string) => records.get(key) ?? null, setItem, removeItem });
  vi.stubGlobal('window', Object.assign(new EventTarget(), {
    location: { search: '' }, setTimeout: vi.fn(), clearTimeout: vi.fn(),
  }));
  vi.stubGlobal('document', new EventTarget());
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  const ready = slotRefresh();
  game = new GameApp({ closest: () => null, setAttribute: vi.fn() } as unknown as HTMLElement);
  await ready;
  expect(gameStore.getState().activeSaveSlot).toBe('slot-2');
});

afterEach(() => {
  game?.dispose();
  gameStore.setState(gameStore.getInitialState(), true);
  records.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function pause() {
  const ready = slotRefresh();
  gameStore.getState().actions!.togglePauseModal();
  await ready;
}

it('keeps the current farm and sends the next overnight save to slot 2 after both writes fail', async () => {
  expect(await game.loadFromSlot('slot-2')).toBe(true);
  const original = new Map(records);
  const farm = game.world;
  farm.player.gold = 321;
  await pause();
  const flow = createSaveFlow('pause');
  const disconnect = flow.connect();
  const target = gameStore.getState().saveSlots[0]!;
  flow.request('save', target);
  await flow.confirm(flow.view.getState().prompt!, 1);
  expect(flow.view.getState()).toMatchObject({ busy: false, failed: true, prompt: null });
  disconnect();
  expect(put).toHaveBeenCalledOnce();
  expect(setItem).toHaveBeenCalledWith(getFallbackSlotKey('slot-1'), expect.any(String));
  expect(records).toEqual(original);
  expect(game.world).toBe(farm);
  expect(farm.player.gold).toBe(321);
  expect(gameStore.getState().activeSaveSlot).toBe('slot-2');
  expect(gameStore.getState().toast?.messageKey).not.toBe('pause.savedSuccess');
  expect(renderWarning('en')).toMatch(/Slot 1.*save failed.*export.*JSON/i);
  expect(renderWarning('zh-CN')).toMatch(/存档槽 1.*保存失败.*导出.*JSON/);

  gameStore.getState().actions!.resumeGame();
  setItem.mockImplementationOnce((key, value) => { records.set(key, value); });
  game.triggerSleep();
  await gameStore.getState().actions!.beginNewDay();
  expect(setItem).toHaveBeenLastCalledWith(getFallbackSlotKey('slot-2'), expect.any(String));
  expect(records.get(getFallbackSlotKey('slot-1'))).toBe(original.get(getFallbackSlotKey('slot-1')));
  expect(await game.persistence.loadSlot('slot-2')).toMatchObject({
    ok: true, meta: { day: 2, isMidDay: false, gold: 321 },
  });
  expect(renderWarning('en')).toBe('');
});

it('keeps an overnight warning through other toasts and Pause refresh until a successful retry', async () => {
  await game.loadFromSlot('slot-2');
  game.triggerSleep();
  const actions = gameStore.getState().actions!;
  await actions.beginNewDay();
  expect(game.world.calendar.day).toBe(2);
  expect(gameStore.getState().activeSaveSlot).toBe('slot-2');
  gameStore.getState().setToast(null);
  expect(renderWarning('en')).toMatch(/Slot 2.*overnight save failed.*Esc.*JSON/i);
  expect(renderWarning('zh-CN')).toMatch(/存档槽 2.*自动保存失败.*Esc.*JSON/);
  await pause();
  expect(renderWarning('en')).toContain('JSON');
  expect(await actions.saveNow()).toBe(false);
  expect(renderWarning('en')).toMatch(/Slot 2.*save failed/i);
  setItem.mockImplementationOnce((key, value) => { records.set(key, value); });
  expect(await actions.saveNow()).toBe(true);
  expect(renderWarning('en')).toBe('');
  expect(gameStore.getState().toast?.messageKey).toBe('pause.savedSuccess');
});

it('reports rejected writes and only switches slots after success', async () => {
  await game.loadFromSlot('slot-2');
  const actions = gameStore.getState().actions!;
  vi.spyOn(game.persistence, 'saveSlot').mockRejectedValueOnce(new Error('Write rejected'));
  expect(await actions.saveToSlot('slot-1')).toBe(false);
  expect(gameStore.getState().activeSaveSlot).toBe('slot-2');
  expect(renderWarning('en')).toContain('JSON');
  setItem.mockImplementationOnce((key, value) => { records.set(key, value); });
  expect(await actions.saveToSlot('slot-1')).toBe(true);
  expect(gameStore.getState().activeSaveSlot).toBe('slot-1');
  expect(renderWarning('en')).toBe('');
});

it('only reports deletion after the slot reads back empty', async () => {
  const actions = gameStore.getState().actions!;
  removeItem.mockImplementationOnce(quotaError);
  expect(await actions.deleteSaveSlot('slot-1')).toBe(false);
  expect(gameStore.getState().toast?.messageKey).not.toBe('title.slotDeletedToast');
  expect(gameStore.getState().saveSlots[0]?.status).toBe('valid');
  expect(renderWarning('en')).toMatch(/Slot 1.*delet/i);
  expect(renderWarning('zh-CN')).toMatch(/存档槽 1.*删除/);
  expect(await actions.deleteSaveSlot('slot-1')).toBe(true);
  expect(gameStore.getState().toast?.messageKey).toBe('title.slotDeletedToast');
  expect(gameStore.getState().saveSlots[0]?.status).toBe('empty');
  expect(renderWarning('en')).toBe('');
});

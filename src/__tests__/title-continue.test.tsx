import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameApp } from '../game/GameApp';
import { PersistenceDriver, type SaveSlotId } from '../game/Persistence';
import { gameStore } from '../game/store';
import { createInitialWorldState } from '../sim/grid';
import { serializeSave } from '../sim/save';
import type { WorldState } from '../sim/state';
import { createCalendarState, formatClock } from '../sim/time';
import { ConnectedTitleDiorama } from '../ui/TitleDiorama';

function createProfile() {
  const records = new Map<string, string>();
  const localStorage: Storage = {
    get length() {
      return records.size;
    },
    clear() {
      records.clear();
    },
    key: (index) => Array.from(records.keys())[index] ?? null,
    getItem: (key: string) => records.get(key) ?? null,
    setItem(key: string, value: string) {
      records.set(key, value);
    },
    removeItem(key: string) {
      records.delete(key);
    },
  };
  return () => new PersistenceDriver({
    indexedDB: null,
    localStorage,
    nowIso: () => '2026-12-15T10:00:00.000Z',
  });
}

function garden(minute: number, gold: number) {
  const world = createInitialWorldState(128);
  world.arrivalLetterRead = true;
  world.calendar = createCalendarState(1, 'spring', 1, minute);
  world.player.gold = gold;
  return world;
}

async function expectContinue(persistence: PersistenceDriver, slotId: SaveSlotId, expected: WorldState) {
  const app = {
    persistence,
    world: createInitialWorldState(0),
    continueFromTitle: GameApp.prototype['continueFromTitle'],
    loadSlotFromTitle: GameApp.prototype['loadSlotFromTitle'],
    sceneManager: {
      audioEngine: { unlock: vi.fn() },
      foleySynth: { playUiClick: vi.fn() },
      beginTitleSwoopToPlayer: vi.fn(),
    },
    applyLoadedWorld(world: WorldState) {
      this.world = world;
    },
    renderSingleFrame: vi.fn(),
  };
  GameApp.prototype['registerStoreActions'].call(app);
  await GameApp.prototype['bootNormalTitlePersistence'].call(app);
  const state = gameStore.getState();
  vi.spyOn(gameStore, 'getInitialState').mockReturnValue({ ...state, titleScreenOpen: true });
  const html = renderToStaticMarkup(<ConnectedTitleDiorama />);
  const button = html.match(/data-testid="title-continue-btn"[^>]*>(.*?)<\/button>/s)?.[1];
  if (!state.actions) throw new Error('Missing title actions');
  await state.actions.continueFromTitle();
  expect(gameStore.getState().activeSaveSlot).toBe(slotId);
  expect(app.world).toEqual(expected);
  expect(button).toContain(`${formatClock(expected.calendar.minuteOfDay)} · ${expected.player.gold} g`);
}

afterEach(() => {
  vi.restoreAllMocks();
  gameStore.setState(gameStore.getInitialState(), true);
});

describe('Title Continue after importing dated backups', () => {
  it('previews and opens the last import after reload without redating the backup', async () => {
    const reload = createProfile();
    const driver = reload();
    await driver.saveSlot('slot-1', garden(600, 150));
    const imported = garden(840, 773);
    const backup = serializeSave(imported, 'First garden', '2021-04-01T09:00:00.000Z');
    expect((await driver.importSlotJson('slot-2', backup)).ok).toBe(true);
    const reopened = reload();
    const exported = await reopened.exportSlotJson('slot-2');
    if (!exported.ok) throw new Error(exported.error);
    expect(JSON.parse(exported.json)).toEqual(JSON.parse(backup));
    await expectContinue(reopened, 'slot-2', imported);
  });

  it('uses the lower slot number for both choices when write times tie across sessions', async () => {
    const reload = createProfile();
    const imported = garden(840, 773);
    const backup = serializeSave(imported, 'First garden', '2021-04-01T09:00:00.000Z');
    expect((await reload().importSlotJson('slot-1', backup)).ok).toBe(true);
    expect((await reload().saveSlot('slot-2', garden(600, 150))).ok).toBe(true);
    await expectContinue(reload(), 'slot-1', imported);
  });
});

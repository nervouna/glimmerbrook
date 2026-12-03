import { describe, expect, it } from 'vitest';
import { addToShippingBin, sleepAndAdvanceDay } from '../sim/economy';
import { plantSeedOnTile } from '../sim/farming';
import { createInitialWorldState, getTile, usePortal } from '../sim/grid';
import { addItemToInventory, selectHotbarSlot } from '../sim/inventory';
import { advanceClock } from '../sim/time';
import { useToolOnTile } from '../sim/tools';
import {
  PersistenceDriver,
  SAVE_SLOT_IDS,
  getFallbackSlotKey,
} from '../game/Persistence';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function createFailingIndexedDB(): IDBFactory {
  return {
    open() {
      throw new Error('IndexedDB disabled in private mode');
    },
    deleteDatabase() {
      throw new Error('IndexedDB disabled');
    },
    cmp() {
      return 0;
    },
    databases() {
      return Promise.reject(new Error('IndexedDB disabled'));
    },
  } as unknown as IDBFactory;
}

describe('Persistence multi-slot storage, fallback & corruption recovery', () => {
  it('saves, lists, and restores 3 slots with exact mid-day metadata over localStorage fallback', async () => {
    const storage = createMemoryStorage();
    const driver = new PersistenceDriver({
      indexedDB: null,
      localStorage: storage,
    });

    const initialSlots = await driver.listSlots();
    expect(initialSlots.map((s) => s.slotId)).toEqual([...SAVE_SLOT_IDS]);
    expect(initialSlots.every((s) => s.status === 'empty')).toBe(true);

    const world1 = createInitialWorldState(101);
    world1.player.gold = 420;
    world1.player.x = 16;
    world1.player.y = 13;
    world1.player.subX = 16.37;
    world1.player.subY = 13.84;
    world1.player.stamina = 64;
    world1.calendar = advanceClock(world1.calendar, 195).calendar;

    const tile = getTile(world1.zones.homestead, 17, 13)!;
    delete tile.obstacle;
    delete tile.placeable;
    tile.ground = 'grass';
    selectHotbarSlot(world1.player, 0);
    useToolOnTile(world1, 17, 13);
    selectHotbarSlot(world1.player, 7);
    plantSeedOnTile(world1, 17, 13);
    selectHotbarSlot(world1.player, 1);
    useToolOnTile(world1, 17, 13);

    addItemToInventory(world1.player.inventory, 'turnip', 3, 1);
    const turnipSlot = world1.player.inventory.findIndex(
      (s) => s?.itemId === 'turnip' && s.quality === 1,
    );
    addToShippingBin(world1, turnipSlot, 2);

    const save1 = await driver.saveSlot('slot-1', world1, {
      slotName: 'Spring Midday',
      savedAtIso: '2026-12-01T08:30:00.000Z',
      isMidDay: true,
    });
    expect(save1.ok).toBe(true);
    expect(save1.backend).toBe('localStorage');
    expect(storage.getItem(getFallbackSlotKey('slot-1'))).not.toBeNull();

    const world2 = createInitialWorldState(202);
    usePortal(world2, world2.zones.homestead.portals[0]!);
    sleepAndAdvanceDay(world2, false);
    const save2 = await driver.saveSlot('slot-2', world2, {
      slotName: 'Morning Checkpoint',
      savedAtIso: '2026-12-01T09:15:00.000Z',
      isMidDay: false,
    });
    expect(save2.ok).toBe(true);

    const slots = await driver.listSlots();
    expect(slots[0]).toMatchObject({
      slotId: 'slot-1',
      status: 'valid',
      meta: {
        slotId: 'slot-1',
        slotName: 'Spring Midday',
        savedAtIso: '2026-12-01T08:30:00.000Z',
        year: 1,
        season: 'spring',
        day: 1,
        minuteOfDay: world1.calendar.minuteOfDay,
        gold: 420,
        activeZone: 'homestead',
        isMidDay: true,
      },
    });
    expect(slots[1]).toMatchObject({
      slotId: 'slot-2',
      status: 'valid',
      meta: {
        slotId: 'slot-2',
        slotName: 'Morning Checkpoint',
        savedAtIso: '2026-12-01T09:15:00.000Z',
        day: 2,
        minuteOfDay: 360,
        activeZone: 'farmhouse',
        isMidDay: false,
      },
    });
    expect(slots[2]).toEqual({ slotId: 'slot-3', status: 'empty', meta: null });

    const loaded1 = await driver.loadSlot('slot-1');
    expect(loaded1.ok).toBe(true);
    if (loaded1.ok) {
      expect(loaded1.saveData.world).toEqual(world1);
      expect(loaded1.saveData.world.player.subX).toBeCloseTo(16.37, 5);
      expect(loaded1.saveData.world.player.subY).toBeCloseTo(13.84, 5);
      expect(getTile(loaded1.saveData.world.zones.homestead, 17, 13)?.watered).toBe(true);
      expect(loaded1.saveData.world.shippingBin).toEqual([
        { itemId: 'turnip', count: 2, quality: 1 },
      ]);
    }
  });

  it('resolves the latest valid save slot by savedAtIso and falls back seamlessly if IndexedDB throws', async () => {
    const storage = createMemoryStorage();
    const driver = new PersistenceDriver({
      indexedDB: createFailingIndexedDB(),
      localStorage: storage,
    });

    const older = createInitialWorldState(11);
    older.player.gold = 200;
    await driver.saveSlot('slot-1', older, {
      savedAtIso: '2026-12-01T07:00:00.000Z',
      isMidDay: false,
    });

    const newest = createInitialWorldState(22);
    newest.player.gold = 999;
    await driver.saveSlot('slot-3', newest, {
      savedAtIso: '2026-12-01T11:45:00.000Z',
      isMidDay: true,
    });

    const latest = await driver.loadLatestValidSave();
    expect(latest).not.toBeNull();
    expect(latest?.slotId).toBe('slot-3');
    expect(latest?.saveData.world.player.gold).toBe(999);
    expect(latest?.meta.isMidDay).toBe(true);
  });

  it('handles corrupt JSON and invalid SaveData payloads safely without crashing', async () => {
    const storage = createMemoryStorage();
    const driver = new PersistenceDriver({
      indexedDB: null,
      localStorage: storage,
    });

    const validWorld = createInitialWorldState(77);
    validWorld.player.gold = 333;
    await driver.saveSlot('slot-1', validWorld, {
      savedAtIso: '2026-12-01T06:00:00.000Z',
      isMidDay: false,
    });

    storage.setItem(getFallbackSlotKey('slot-2'), '{corrupt-json');

    const badSave = JSON.parse(storage.getItem(getFallbackSlotKey('slot-1'))!) as {
      meta: Record<string, unknown>;
      rawSave: string;
    };
    const parsedInner = JSON.parse(badSave.rawSave) as {
      world: { player: { x: number } };
    };
    parsedInner.world.player.x = -99;
    badSave.rawSave = JSON.stringify(parsedInner);
    badSave.meta.savedAtIso = '2026-12-01T23:59:00.000Z';
    storage.setItem(getFallbackSlotKey('slot-3'), JSON.stringify(badSave));

    const slots = await driver.listSlots();
    expect(slots[0]?.status).toBe('valid');
    expect(slots[1]?.status).toBe('corrupt');
    expect(slots[2]?.status).toBe('corrupt');

    const badLoad2 = await driver.loadSlot('slot-2');
    expect(badLoad2.ok).toBe(false);
    if (!badLoad2.ok) {
      expect(badLoad2.reason).toBe('corrupt');
    }

    const badLoad3 = await driver.loadSlot('slot-3');
    expect(badLoad3.ok).toBe(false);
    if (!badLoad3.ok) {
      expect(badLoad3.reason).toBe('corrupt');
    }

    const latest = await driver.loadLatestValidSave();
    expect(latest).not.toBeNull();
    expect(latest?.slotId).toBe('slot-1');
    expect(latest?.saveData.world.player.gold).toBe(333);
  });
});

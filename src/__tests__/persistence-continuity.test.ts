import { describe, expect, it, vi } from 'vitest';
import {
  ACCESSIBILITY_STORAGE_KEY,
  getFallbackSlotKey,
  PersistenceDriver,
  type SaveSlotId,
} from '../game/Persistence';
import { createInitialWorldState, getTile } from '../sim/grid';
import { serializeSave } from '../sim/save';
import { createCalendarState } from '../sim/time';

const now = '2026-12-15T10:00:00.000Z';
const past = '2025-01-01T12:00:00.000Z';
const key = getFallbackSlotKey('slot-1');

function garden(minute: number) {
  const world = createInitialWorldState(128);
  world.calendar = createCalendarState(1, 'spring', 1, minute);
  return world;
}

function quotaExceeded(): never {
  throw new DOMException('Storage full', 'QuotaExceededError');
}

function createStores() {
  const primary = new Map<SaveSlotId, unknown>();
  const fallback = new Map<string, string>();
  const localStorage = {
    getItem: vi.fn((name: string) => fallback.get(name) ?? null),
    setItem: vi.fn((name: string, value: string) => fallback.set(name, value)),
    removeItem: vi.fn((name: string) => fallback.delete(name)),
  };
  const put = vi.fn((write: { commit: () => void; abort: () => void }) => {
    queueMicrotask(write.commit);
  });
  const deletePrimary = vi.fn((commit: () => void) => queueMicrotask(commit));
  const db = {
    close() {},
    transaction() {
      const transaction = {
        oncomplete() {},
        onabort() {},
        objectStore: () => ({
          get(slotId: SaveSlotId) {
            const request = { result: primary.get(slotId), onsuccess() {} };
            queueMicrotask(() => request.onsuccess());
            return request;
          },
          put(record: { slotId: SaveSlotId }) {
            put({
              commit() {
                primary.set(record.slotId, record);
                transaction.oncomplete();
              },
              abort: () => transaction.onabort(),
            });
          },
          delete(slotId: SaveSlotId) {
            deletePrimary(() => {
              primary.delete(slotId);
              transaction.oncomplete();
            });
          },
        }),
      };
      return transaction;
    },
  };
  const open = vi.fn(() => {
    const request = { result: db, onsuccess() {} };
    queueMicrotask(() => request.onsuccess());
    return request;
  });
  function reload() {
    return new PersistenceDriver({
      indexedDB: { open } as unknown as IDBFactory,
      localStorage: localStorage as unknown as Storage,
      nowIso: () => now,
    });
  }
  function holdNextPut() {
    return new Promise<() => void>((resolve) => {
      put.mockImplementationOnce(({ commit }) => resolve(commit));
    });
  }
  return { primary, fallback, localStorage, open, put, deletePrimary, holdNextPut, reload };
}

async function expectCheckpoint(driver: PersistenceDriver, minuteOfDay: number) {
  const loaded = await driver.loadSlot('slot-1');
  expect(loaded).toMatchObject({ ok: true, meta: { minuteOfDay } });
  if (!loaded.ok) throw new Error(loaded.reason);
  expect(loaded.saveData.world.calendar.minuteOfDay).toBe(minuteOfDay);
  expect((await driver.listSlots())[0]).toEqual({
    slotId: 'slot-1',
    status: 'valid',
    meta: loaded.meta,
  });
  expect(await driver.loadLatestValidSave()).toEqual(loaded);
  const exported = await driver.exportSlotJson('slot-1');
  if (!exported.ok) throw new Error(exported.error);
  expect(JSON.parse(exported.json)).toEqual(loaded.saveData);
  return loaded;
}

describe('Checkpoint continuity across storage failures', () => {
  it('restores the fallback garden after reload and the recovered primary even if cleanup fails', async () => {
    const { reload, put, fallback, localStorage } = createStores();
    const driver = reload();
    expect((await driver.saveSlot('slot-1', garden(600))).backend).toBe('indexeddb');
    const newer = garden(1000);
    getTile(newer.zones.homestead, 11, 10)!.placeable = { id: 'planter' };
    put.mockImplementationOnce(quotaExceeded);
    expect(await driver.saveSlot('slot-1', newer)).toMatchObject({
      ok: true,
      backend: 'localStorage',
    });
    const copy = fallback.get(key);
    const loaded = await expectCheckpoint(reload(), 1000);
    expect(getTile(loaded.saveData.world.zones.homestead, 11, 10)?.placeable?.id).toBe('planter');
    expect(fallback.get(key)).toBe(copy);
    expect(put).toHaveBeenCalledTimes(2);
    expect(localStorage.setItem).toHaveBeenCalledTimes(1);

    localStorage.removeItem.mockImplementationOnce(quotaExceeded);
    expect((await reload().saveSlot('slot-1', garden(360))).backend).toBe('indexeddb');
    expect(fallback.get(key)).toBe(copy);
    await expectCheckpoint(reload(), 360);
    expect((await reload().saveSlot('slot-1', garden(400))).ok).toBe(true);
    expect(fallback.has(key)).toBe(false);
    await expectCheckpoint(reload(), 400);
  });

  it('keeps an old backup intact but orders its import after competing checkpoints', async () => {
    const { reload, put } = createStores();
    const driver = reload();
    await driver.saveSlot('slot-1', garden(600));
    await driver.saveSlot('slot-2', garden(800));
    await driver.saveSlot('slot-3', garden(900));
    const backup = serializeSave(garden(420), 'First spring', past);
    put.mockImplementationOnce(quotaExceeded);
    expect((await driver.importSlotJson('slot-1', backup)).ok).toBe(true);
    const loaded = await expectCheckpoint(reload(), 420);
    expect(loaded.meta).toMatchObject({ savedAtIso: past, slotName: 'First spring', isMidDay: true });
    expect(loaded.saveData).toEqual(JSON.parse(backup));
    expect((await driver.importSlotJson('slot-1', '{')).ok).toBe(false);
    await expectCheckpoint(reload(), 420);
  });

  it('continues from a new checkpoint after reopening several slots with the same timestamp', async () => {
    const { reload, put } = createStores();
    const driver = reload();
    await driver.saveSlot('slot-1', garden(500));
    put.mockImplementationOnce(quotaExceeded);
    await driver.saveSlot('slot-2', garden(700));
    const reopened = reload();
    expect((await reopened.loadLatestValidSave())?.slotId).toBe('slot-2');
    await reopened.saveSlot('slot-1', garden(900));
    await expectCheckpoint(reload(), 900);
  });

  it('compares legacy wrappers and bare saves, ignores either damaged copy and never repairs on read', async () => {
    const { reload, primary, fallback, put, localStorage } = createStores();
    const driver = reload();
    const old = serializeSave(garden(600), 'Old', past);
    const recent = serializeSave(garden(700), 'Recent', now);
    primary.set('slot-1', { slotId: 'slot-1', rawSave: old });
    fallback.set(key, recent);
    await expectCheckpoint(driver, 700);
    primary.set('slot-1', JSON.parse(recent));
    fallback.set(key, JSON.stringify({ slotId: 'slot-1', rawSave: old }));
    await expectCheckpoint(driver, 700);
    primary.set('slot-1', { rawSave: '{' });
    await expectCheckpoint(driver, 600);
    fallback.set(key, 'invalid');
    expect(await driver.loadSlot('slot-1')).toMatchObject({
      reason: 'corrupt',
      error: expect.any(String),
    });
    expect((await driver.listSlots())[0]?.status).toBe('corrupt');
    expect(await driver.loadLatestValidSave()).toBeNull();
    expect((await driver.exportSlotJson('slot-1')).ok).toBe(false);
    primary.set('slot-1', JSON.parse(old));
    await expectCheckpoint(driver, 600);
    expect(put).not.toHaveBeenCalled();
    expect(localStorage.setItem).not.toHaveBeenCalled();
    expect(localStorage.removeItem).not.toHaveBeenCalled();
  });

  it('preserves both copies on failure and clears just the explicitly deleted slot', async () => {
    const { reload, primary, fallback, put, localStorage } = createStores();
    const driver = reload();
    await driver.saveSlot('slot-2', garden(500));
    fallback.set(ACCESSIBILITY_STORAGE_KEY, 'settings');
    await driver.saveSlot('slot-1', garden(600));
    put.mockImplementationOnce(quotaExceeded);
    await driver.saveSlot('slot-1', garden(1000));
    const previous = fallback.get(key);
    const original = primary.get('slot-1');
    put.mockImplementationOnce(({ abort }) => queueMicrotask(abort));
    localStorage.setItem.mockImplementationOnce(quotaExceeded);
    expect(await driver.saveSlot('slot-1', garden(1100))).toMatchObject({ ok: false, backend: null });
    expect(fallback.get(key)).toBe(previous);
    expect(primary.get('slot-1')).toBe(original);
    await expectCheckpoint(reload(), 1000);

    const invalid = garden(1200);
    invalid.player.gold = -1;
    expect((await driver.saveSlot('slot-1', invalid)).ok).toBe(false);
    await expectCheckpoint(reload(), 1000);
    await driver.deleteSlot('slot-1');
    expect(primary.has('slot-1')).toBe(false);
    expect(fallback.has(key)).toBe(false);
    expect(await reload().loadSlot('slot-1')).toMatchObject({ reason: 'empty' });
    expect((await reload().loadLatestValidSave())?.slotId).toBe('slot-2');
    expect(fallback.get(ACCESSIBILITY_STORAGE_KEY)).toBe('settings');
  });

  it('retries removal of a fallback-only save when the primary is readable but read-only', async () => {
    const { reload, primary, put, deletePrimary, localStorage, fallback } = createStores();
    const driver = reload();
    put.mockImplementation(quotaExceeded);
    deletePrimary.mockImplementation(quotaExceeded);
    expect((await driver.saveSlot('slot-1', garden(900))).backend).toBe('localStorage');
    expect(primary.has('slot-1')).toBe(false);
    const original = fallback.get(key);
    localStorage.setItem.mockImplementation(quotaExceeded);
    localStorage.removeItem.mockImplementationOnce(quotaExceeded);

    await driver.deleteSlot('slot-1');
    expect(fallback.get(key)).toBe(original);
    await expectCheckpoint(reload(), 900);

    await driver.deleteSlot('slot-1');
    expect(fallback.has(key)).toBe(false);
    expect(localStorage.removeItem).toHaveBeenCalledTimes(2);
    expect(await reload().loadSlot('slot-1')).toMatchObject({ reason: 'empty' });
  });

  it.each(['unavailable', 'corrupt', 'checkpoint', 'marker'])(
    'retains the fallback when a deletion marker cannot be written over a primary in state %s',
    async (state) => {
      const { reload, primary, fallback, open, deletePrimary, localStorage } = createStores();
      const backup = serializeSave(garden(900), 'Latest', now);
      fallback.set(key, backup);
      primary.set('slot-1', serializeSave(garden(600), 'Earlier', past));
      if (state === 'corrupt') primary.set('slot-1', '{');
      if (state === 'marker') primary.set('slot-1', { slotId: 'slot-1', deleted: true, writtenAt: 1 });
      if (state === 'unavailable') open.mockImplementation(quotaExceeded);
      const original = primary.get('slot-1');
      deletePrimary.mockImplementation(quotaExceeded);
      localStorage.setItem.mockImplementation(quotaExceeded);

      await reload().deleteSlot('slot-1');
      open.mockReset();
      expect(localStorage.removeItem).not.toHaveBeenCalled();
      expect(primary.get('slot-1')).toBe(original);
      expect(fallback.get(key)).toBe(backup);
      await expectCheckpoint(reload(), 900);
    },
  );

  it('does not discard the fallback when accessing the IndexedDB factory itself throws', async () => {
    const { fallback, localStorage } = createStores();
    const backup = serializeSave(garden(900), 'Latest', now);
    fallback.set(key, backup);
    localStorage.setItem.mockImplementation(quotaExceeded);
    vi.stubGlobal('indexedDB', null);
    try {
      Object.defineProperty(globalThis, 'indexedDB', { configurable: true, get: quotaExceeded });
      const driver = new PersistenceDriver({ localStorage: localStorage as unknown as Storage });
      await driver.deleteSlot('slot-1');
      expect(fallback.get(key)).toBe(backup);
      expect(localStorage.removeItem).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('handles temporary unavailability without claiming an unwritten checkpoint', async () => {
    const { reload, open, localStorage } = createStores();
    const driver = reload();
    open.mockImplementation(quotaExceeded);
    expect((await driver.saveSlot('slot-1', garden(600))).backend).toBe('localStorage');
    localStorage.setItem.mockImplementationOnce(quotaExceeded);
    const backup = serializeSave(garden(900), 'Lost', past);
    expect((await driver.importSlotJson('slot-1', backup)).ok).toBe(false);
    await expectCheckpoint(reload(), 600);
    open.mockReset();
    localStorage.getItem.mockImplementation(quotaExceeded);
    localStorage.removeItem.mockImplementation(quotaExceeded);
    expect((await driver.saveSlot('slot-1', garden(800))).backend).toBe('indexeddb');
    await expectCheckpoint(reload(), 800);
    localStorage.getItem.mockReset();
    await expectCheckpoint(reload(), 800);
    const disabled = new PersistenceDriver({ indexedDB: null, localStorage: null });
    expect(await disabled.saveSlot('slot-1', garden(900))).toMatchObject({ ok: false, backend: null });
  });

  it.each(['indexeddb', 'localStorage'])('keeps a slot deleted when %s returns', async (offline) => {
    const { reload, open, localStorage, put } = createStores();
    const driver = reload();
    await driver.saveSlot('slot-1', garden(600));
    put.mockImplementationOnce(quotaExceeded);
    await driver.saveSlot('slot-1', garden(1000));
    if (offline === 'indexeddb') {
      open.mockImplementation(quotaExceeded);
    } else {
      localStorage.removeItem.mockImplementation(quotaExceeded);
      localStorage.getItem.mockImplementation(quotaExceeded);
    }
    await driver.deleteSlot('slot-1');
    open.mockReset();
    localStorage.removeItem.mockReset();
    localStorage.getItem.mockReset();
    const reopened = reload();
    expect(await reopened.loadSlot('slot-1')).toMatchObject({ reason: 'empty' });
    expect((await reopened.listSlots())[0]?.status).toBe('empty');
    expect(await reopened.loadLatestValidSave()).toBeNull();
    expect((await reopened.exportSlotJson('slot-1')).ok).toBe(false);
    put.mockImplementationOnce(quotaExceeded);
    expect((await reopened.saveSlot('slot-1', garden(400))).ok).toBe(true);
    await expectCheckpoint(reload(), 400);
  });
});

describe('Checkpoint order after a clock rollback', () => {
  function reopenBehindClock({ open, localStorage }: ReturnType<typeof createStores>) {
    return new PersistenceDriver({
      indexedDB: { open } as unknown as IDBFactory,
      localStorage: localStorage as unknown as Storage,
      nowIso: () => past,
    });
  }

  it('keeps both copies when a fresh session cannot establish the fallback order', async () => {
    const stores = createStores();
    const { reload, primary, fallback, localStorage, put } = stores;
    const first = reload();
    await first.saveSlot('slot-1', garden(600));
    const previous = garden(700);
    previous.player.gold = 777;
    put.mockImplementationOnce(quotaExceeded);
    expect((await first.saveSlot('slot-1', previous)).backend).toBe('localStorage');
    const original = primary.get('slot-1');
    const backup = fallback.get(key);

    localStorage.getItem.mockImplementation(quotaExceeded);
    localStorage.removeItem.mockImplementation(quotaExceeded);
    const reopened = reopenBehindClock(stores);
    expect((await reopened.listSlots())[0]?.meta?.minuteOfDay).toBe(600);
    const next = garden(900);
    next.player.gold = 999;
    const result = await reopened.saveSlot('slot-1', next);
    localStorage.getItem.mockReset();
    const restored = await expectCheckpoint(reload(), 700);
    expect(restored.meta.gold).toBe(777);
    expect(result).toMatchObject({ ok: false, backend: null, error: expect.any(String) });
    expect(primary.get('slot-1')).toBe(original);
    expect(fallback.get(key)).toBe(backup);

    expect((await reopened.saveSlot('slot-1', next)).backend).toBe('indexeddb');
    expect(fallback.get(key)).toBe(backup);
    const recovered = await expectCheckpoint(reload(), 900);
    expect(recovered.meta.gold).toBe(999);
  });

  it('keeps a fallback written while the primary is unreadable ahead of its hidden date', async () => {
    const stores = createStores();
    const { reload, primary, open, localStorage } = stores;
    const previous = garden(700);
    previous.player.gold = 777;
    await reload().saveSlot('slot-1', previous);
    const original = primary.get('slot-1');
    open.mockImplementation(quotaExceeded);
    const reopened = reopenBehindClock(stores);
    expect((await reopened.listSlots())[0]?.status).toBe('empty');
    const next = garden(900);
    next.player.gold = 999;
    expect((await reopened.saveSlot('slot-1', next)).backend).toBe('localStorage');
    open.mockReset();
    expect(primary.get('slot-1')).toBe(original);
    const restored = await expectCheckpoint(reload(), 900);
    expect(restored.meta.gold).toBe(999);

    localStorage.removeItem.mockImplementation(quotaExceeded);
    expect((await reopenBehindClock(stores).saveSlot('slot-1', garden(1000))).backend).toBe('indexeddb');
    await expectCheckpoint(reload(), 1000);
  });

  it('allows an absent fallback record and an IndexedDB-only profile to save', async () => {
    const stores = createStores();
    stores.localStorage.removeItem.mockImplementation(quotaExceeded);
    expect((await stores.reload().saveSlot('slot-1', garden(600))).backend).toBe('indexeddb');
    const primaryOnly = new PersistenceDriver({
      indexedDB: { open: stores.open } as unknown as IDBFactory,
      localStorage: null,
    });
    expect((await primaryOnly.saveSlot('slot-1', garden(900))).backend).toBe('indexeddb');
    await expectCheckpoint(stores.reload(), 900);
  });
});

describe('Concurrent operations within a persistence driver', () => {
  it('orders saves and reads by invocation, snapshots mutable worlds immediately and lets other slots progress', async () => {
    const { reload, holdNextPut } = createStores();
    const driver = reload();
    const world = garden(600);
    const initialGold = world.player.gold;
    const held = holdNextPut();
    const first = driver.saveSlot('slot-1', world);
    world.player.gold = 321;
    const release = await held;
    const before = driver.loadSlot('slot-1');
    world.calendar = createCalendarState(1, 'spring', 1, 1000);
    const second = driver.saveSlot('slot-1', world);
    const after = driver.exportSlotJson('slot-1');
    world.player.gold = 999;
    world.calendar.minuteOfDay = 1200;
    const other = await driver.saveSlot('slot-2', garden(700));
    const independent = await driver.loadSlot('slot-2');
    release();
    expect(other.ok).toBe(true);
    expect(independent).toMatchObject({ ok: true, meta: { minuteOfDay: 700 } });
    expect((await first).ok).toBe(true);
    expect(await before).toMatchObject({
      ok: true,
      saveData: { world: { calendar: { minuteOfDay: 600 }, player: { gold: initialGold } } },
    });
    expect((await second).ok).toBe(true);
    const exported = await after;
    if (!exported.ok) throw new Error(exported.error);
    expect(JSON.parse(exported.json).world).toMatchObject({
      calendar: { minuteOfDay: 1000 },
      player: { gold: 321 },
    });
    expect(await reload().loadSlot('slot-1')).toMatchObject({
      ok: true,
      meta: { minuteOfDay: 1000, gold: 321 },
    });
  });

  it('queues an import, listing, continue and delete behind a pending write without resurrecting it', async () => {
    const { reload, holdNextPut } = createStores();
    const driver = reload();
    const held = holdNextPut();
    const pending = driver.saveSlot('slot-3', garden(600));
    const release = await held;
    const imported = driver.importSlotJson('slot-3', serializeSave(garden(800), 'Backup', past));
    const listing = driver.listSlots();
    const latest = driver.loadLatestValidSave();
    const deleted = driver.deleteSlot('slot-3');
    await driver.loadSlot('slot-2');
    release();
    await Promise.all([pending, imported, deleted]);
    expect((await listing)[2]).toMatchObject({ status: 'valid', meta: { minuteOfDay: 800 } });
    expect(await latest).toMatchObject({ slotId: 'slot-3', meta: { minuteOfDay: 800 } });
    expect(await reload().loadSlot('slot-3')).toMatchObject({ reason: 'empty' });
  });
});

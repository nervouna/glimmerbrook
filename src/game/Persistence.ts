import {
  type AccessibilitySettings,
  DEFAULT_ACCESSIBILITY_SETTINGS,
  deserializeAccessibilitySettings,
  serializeAccessibilitySettings,
} from '../sim/accessibility';
import { SaveValidationError, deserializeSave, serializeSave } from '../sim/save';
import type { SaveData, Season, WorldState, ZoneId } from '../sim/state';
import { DAY_START_MINUTE } from '../sim/time';

export const SAVE_DB_NAME = 'glimmerbrook_saves_v1';
export const SAVE_STORE_NAME = 'slots';
export const ACCESSIBILITY_STORAGE_KEY = 'glimmerbrook_a11y_v1';
export const SAVE_SLOT_IDS = ['slot-1', 'slot-2', 'slot-3'] as const;
export type SaveSlotId = (typeof SAVE_SLOT_IDS)[number];

export type PersistenceBackend = 'indexeddb' | 'localStorage';

export function getFallbackSlotKey(slotId: SaveSlotId): string {
  return `glimmerbrook_slot_${slotId}`;
}

export interface SaveSlotMetadata {
  slotId: SaveSlotId;
  slotName: string;
  savedAtIso: string;
  writtenAt?: number;
  year: number;
  season: Season;
  day: number;
  minuteOfDay: number;
  gold: number;
  activeZone: ZoneId;
  isMidDay: boolean;
}

interface WriteOrder {
  writtenAt: number;
  offlineWriteId?: string;
}

interface StoredSlotRecord extends WriteOrder {
  slotId: SaveSlotId;
  meta: SaveSlotMetadata;
  rawSave: string;
}

interface DeletedSlotRecord extends WriteOrder {
  slotId: SaveSlotId;
  deleted: true;
}

export type SaveSlotSummary =
  | {
      slotId: SaveSlotId;
      status: 'empty';
      meta: null;
    }
  | {
      slotId: SaveSlotId;
      status: 'valid';
      meta: SaveSlotMetadata;
    }
  | {
      slotId: SaveSlotId;
      status: 'corrupt';
      meta: null;
      error: string;
    };

export type LoadSlotResult =
  | {
      ok: true;
      slotId: SaveSlotId;
      meta: SaveSlotMetadata;
      saveData: SaveData;
    }
  | {
      ok: false;
      slotId: SaveSlotId;
      reason: 'empty' | 'corrupt';
      error?: string;
    };

interface Checkpoint extends WriteOrder {
  value: LoadSlotResult;
}

type SlotRead = Checkpoint | Extract<LoadSlotResult, { ok: false }>;
type BackendRead = SlotRead | 'unavailable';

function orderOf(slot: BackendRead): WriteOrder | undefined {
  if (slot !== 'unavailable' && 'value' in slot) return slot;
}

function slotWriteTime(meta: SaveSlotMetadata): number {
  return meta.writtenAt ?? (Date.parse(meta.savedAtIso) || 0);
}

export function latestByWriteTime<T extends { meta: SaveSlotMetadata }>(
  slots: readonly T[],
): T | null {
  let latest: T | null = null;
  let latestTime = -Infinity;
  for (const slot of slots) {
    const time = slotWriteTime(slot.meta);
    const winsTie = latest && time === latestTime && slot.meta.slotId < latest.meta.slotId;
    if (time > latestTime || winsTie) {
      latest = slot;
      latestTime = time;
    }
  }
  return latest;
}

function selectSlot(primary: SlotRead, fallback: SlotRead): SlotRead {
  if (!('value' in primary)) {
    return 'value' in fallback || fallback.reason === 'corrupt' ? fallback : primary;
  }
  if ('value' in fallback) {
    if (fallback.offlineWriteId && fallback.offlineWriteId !== primary.offlineWriteId) {
      return fallback;
    }
    if (fallback.writtenAt >= primary.writtenAt) return fallback;
  }
  return primary;
}

export interface SaveSlotResult {
  ok: boolean;
  backend: PersistenceBackend | null;
  meta: SaveSlotMetadata;
  error?: string;
}

export interface SaveSlotOptions {
  slotName?: string;
  savedAtIso?: string;
  isMidDay?: boolean;
}

export interface PersistenceOptions {
  indexedDB?: IDBFactory | null;
  localStorage?: Storage | null;
  nowIso?: () => string;
}

function resolveDefaultIndexedDB(): IDBFactory | null | undefined {
  try {
    if (typeof globalThis !== 'undefined' && 'indexedDB' in globalThis && globalThis.indexedDB) {
      return globalThis.indexedDB;
    }
  } catch {
    return undefined;
  }
  return null;
}

function resolveDefaultLocalStorage(): Storage | null | undefined {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return undefined;
  }
  return null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export type ExportSlotJsonResult =
  | {
      ok: true;
      json: string;
      filename: string;
    }
  | {
      ok: false;
      error: string;
    };

export function buildSaveExportFilename(
  slotId: SaveSlotId,
  calendar: Pick<WorldState['calendar'], 'year' | 'season' | 'day'>,
): string {
  return `glimmerbrook-${slotId}-y${calendar.year}-${calendar.season}-d${calendar.day}.json`;
}

export function isSaveSlotId(value: string): value is SaveSlotId {
  return (SAVE_SLOT_IDS as readonly string[]).includes(value);
}

export class PersistenceDriver {
  private readonly idbFactory: IDBFactory | null | undefined;
  private readonly fallbackStorage: Storage | null | undefined;
  private readonly nowIso: () => string;
  private readonly pending = new Map<SaveSlotId, Promise<unknown>>();
  private readonly fallbackWrites = new Map<SaveSlotId, WriteOrder>();
  private lastWrittenAt = 0;

  constructor(options: PersistenceOptions = {}) {
    this.idbFactory =
      options.indexedDB !== undefined ? options.indexedDB : resolveDefaultIndexedDB();
    this.fallbackStorage =
      options.localStorage !== undefined ? options.localStorage : resolveDefaultLocalStorage();
    this.nowIso = options.nowIso ?? (() => new Date().toISOString());
  }

  private enqueue<T>(slotId: SaveSlotId, operation: () => Promise<T>): Promise<T> {
    const previous = this.pending.get(slotId) ?? Promise.resolve();
    const current = previous.then(operation, operation);
    this.pending.set(slotId, current);
    return current.finally(() => {
      if (this.pending.get(slotId) === current) {
        this.pending.delete(slotId);
      }
    });
  }

  async saveSlot(
    slotId: SaveSlotId,
    world: WorldState,
    options: SaveSlotOptions = {},
  ): Promise<SaveSlotResult> {
    const now = this.nowIso();
    const savedAtIso = options.savedAtIso ?? now;
    const slotName = options.slotName ?? slotId;
    const isMidDay = options.isMidDay ?? world.calendar.minuteOfDay > DAY_START_MINUTE;

    const meta: SaveSlotMetadata = {
      slotId,
      slotName,
      savedAtIso,
      year: world.calendar.year,
      season: world.calendar.season,
      day: world.calendar.day,
      minuteOfDay: world.calendar.minuteOfDay,
      gold: world.player.gold,
      activeZone: world.activeZone,
      isMidDay,
    };

    let rawSave: string;
    try {
      rawSave = serializeSave(world, slotName, savedAtIso);
      deserializeSave(rawSave);
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Invalid save data';
      return { ok: false, backend: null, meta, error };
    }

    const writtenAt = Date.parse(now) || 0;
    return this.enqueue(slotId, () => this.writeSlot({ slotId, meta, rawSave, writtenAt }));
  }

  private nextWriteTime(now: number, previous?: WriteOrder): number {
    const previousTime = previous?.writtenAt ?? 0;
    this.lastWrittenAt = Math.max(now, previousTime + 1, this.lastWrittenAt + 1);
    return this.lastWrittenAt;
  }

  private async writeSlot(record: StoredSlotRecord): Promise<SaveSlotResult> {
    const { slotId, meta } = record;
    const fallback = this.readFallback(slotId);
    const order = fallback === 'unavailable' ? this.fallbackWrites.get(slotId) : orderOf(fallback);
    if (fallback === 'unavailable' && !order && this.idbFactory) {
      return { ok: false, backend: null, meta, error: 'Cannot determine fallback save order' };
    }
    record.writtenAt = this.nextWriteTime(record.writtenAt, order);
    if (order?.offlineWriteId) record.offlineWriteId = order.offlineWriteId;
    if (this.idbFactory) {
      try {
        await this.putIdbRecord(record);
        this.removeFallbackRecord(slotId);
        return { ok: true, backend: 'indexeddb', meta };
      } catch {
        // Seamless fallback to localStorage below
      }
    }

    if (this.fallbackStorage) {
      try {
        const primary = await this.readPrimary(slotId);
        record.writtenAt = this.nextWriteTime(record.writtenAt, orderOf(primary));
        this.writeFallback(record, primary);
        return { ok: true, backend: 'localStorage', meta };
      } catch (err) {
        return {
          ok: false,
          backend: null,
          meta,
          error: err instanceof Error ? err.message : 'Failed to write to localStorage',
        };
      }
    }

    return {
      ok: false,
      backend: null,
      meta,
      error: 'No persistence backend available',
    };
  }

  async loadSlot(slotId: SaveSlotId): Promise<LoadSlotResult> {
    const slot = await this.readSlot(slotId);
    return 'value' in slot ? slot.value : slot;
  }

  async listSlots(): Promise<SaveSlotSummary[]> {
    const summaries: SaveSlotSummary[] = [];
    const slots = await Promise.all(SAVE_SLOT_IDS.map((id) => this.loadSlot(id)));
    for (const result of slots) {
      const { slotId } = result;
      if (result.ok) {
        summaries.push({ slotId, status: 'valid', meta: result.meta });
      } else if (result.reason === 'corrupt') {
        summaries.push({
          slotId,
          status: 'corrupt',
          meta: null,
          error: result.error ?? 'Corrupted save data',
        });
      } else {
        summaries.push({ slotId, status: 'empty', meta: null });
      }
    }
    return summaries;
  }

  async loadLatestValidSave(): Promise<Extract<LoadSlotResult, { ok: true }> | null> {
    const slots = await Promise.all(SAVE_SLOT_IDS.map((id) => this.loadSlot(id)));
    return latestByWriteTime(slots.filter((slot) => slot.ok));
  }

  async deleteSlot(slotId: SaveSlotId): Promise<void> {
    return this.enqueue(slotId, async () => {
      if (this.idbFactory === null) {
        this.removeFallbackRecord(slotId);
        return;
      }
      const primaryRemoved = await this.deleteIdbRecord(slotId).then(
        () => true,
        () => false,
      );
      if (primaryRemoved && this.removeFallbackRecord(slotId)) return;
      if (!this.fallbackStorage) return;

      const remaining = primaryRemoved ? this.readFallback(slotId) : await this.readPrimary(slotId);
      const primaryAbsent = !primaryRemoved && remaining !== 'unavailable' &&
        'reason' in remaining && remaining.reason === 'empty';
      if (primaryAbsent && this.removeFallbackRecord(slotId)) return;

      const order = primaryRemoved && remaining === 'unavailable'
        ? this.fallbackWrites.get(slotId)
        : orderOf(remaining);
      const marker: DeletedSlotRecord = {
        slotId,
        deleted: true,
        writtenAt: this.nextWriteTime(Date.parse(this.nowIso()) || 0, order),
      };
      try {
        if (primaryRemoved) {
          if (order?.offlineWriteId) marker.offlineWriteId = order.offlineWriteId;
          await this.putIdbRecord(marker);
        } else {
          this.writeFallback(marker, remaining);
        }
      } catch {
        return;
      }
    });
  }

  exportWorldJson(
    world: WorldState,
    slotId: SaveSlotId,
    options: { slotName?: string; savedAtIso?: string } = {},
  ): { json: string; filename: string } {
    const savedAtIso = options.savedAtIso ?? this.nowIso();
    const slotName = options.slotName ?? slotId;
    const serialized = serializeSave(world, slotName, savedAtIso);
    const validated = deserializeSave(serialized);
    return {
      json: JSON.stringify(validated, null, 2),
      filename: buildSaveExportFilename(slotId, validated.world.calendar),
    };
  }

  async exportSlotJson(slotId: SaveSlotId): Promise<ExportSlotJsonResult> {
    const loaded = await this.loadSlot(slotId);
    if (!loaded.ok) {
      return {
        ok: false,
        error:
          loaded.reason === 'empty'
            ? 'Save slot is empty'
            : (loaded.error ?? 'Corrupted save data'),
      };
    }
    return {
      ok: true,
      json: JSON.stringify(loaded.saveData, null, 2),
      filename: buildSaveExportFilename(slotId, loaded.saveData.world.calendar),
    };
  }

  async importSlotJson(slotId: SaveSlotId, rawJson: string): Promise<LoadSlotResult> {
    let saveData: SaveData;
    try {
      saveData = deserializeSave(rawJson);
    } catch (err) {
      const message =
        err instanceof SaveValidationError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Invalid save JSON';
      return { ok: false, slotId, reason: 'corrupt', error: message };
    }

    const writeRes = await this.saveSlot(slotId, saveData.world, {
      slotName: saveData.slotName || slotId,
      savedAtIso: saveData.savedAtIso,
      isMidDay: saveData.world.calendar.minuteOfDay > DAY_START_MINUTE,
    });
    if (!writeRes.ok) {
      return {
        ok: false,
        slotId,
        reason: 'corrupt',
        error: writeRes.error ?? 'Failed to persist imported save',
      };
    }

    return { ok: true, slotId, meta: writeRes.meta, saveData };
  }

  saveAccessibilitySettings(settings: AccessibilitySettings): boolean {
    if (!this.fallbackStorage) {
      return false;
    }
    try {
      this.fallbackStorage.setItem(
        ACCESSIBILITY_STORAGE_KEY,
        serializeAccessibilitySettings(settings),
      );
      return true;
    } catch {
      return false;
    }
  }

  loadAccessibilitySettings(): AccessibilitySettings {
    if (!this.fallbackStorage) {
      return { ...DEFAULT_ACCESSIBILITY_SETTINGS };
    }
    try {
      const raw = this.fallbackStorage.getItem(ACCESSIBILITY_STORAGE_KEY);
      return deserializeAccessibilitySettings(raw);
    } catch {
      return { ...DEFAULT_ACCESSIBILITY_SETTINGS };
    }
  }

  private writeFallback(record: StoredSlotRecord | DeletedSlotRecord, primary: BackendRead): void {
    if (!this.fallbackStorage) throw new Error('localStorage unavailable');
    const offlineWriteId = primary === 'unavailable'
      ? crypto.getRandomValues(new Uint32Array(4)).join('-')
      : undefined;
    const text = JSON.stringify({ ...record, offlineWriteId });
    this.fallbackStorage.setItem(getFallbackSlotKey(record.slotId), text);
    this.fallbackWrites.set(record.slotId, { writtenAt: record.writtenAt, offlineWriteId });
  }

  private removeFallbackRecord(slotId: SaveSlotId): boolean {
    try {
      this.fallbackStorage?.removeItem(getFallbackSlotKey(slotId));
      this.fallbackWrites.delete(slotId);
      return true;
    } catch {
      return false;
    }
  }

  private readSlot(slotId: SaveSlotId): Promise<SlotRead> {
    return this.enqueue(slotId, async () => {
      const primary = await this.readPrimary(slotId);
      const fallback = this.readFallback(slotId);
      const empty = { ok: false, slotId, reason: 'empty' } as const;
      const selected = selectSlot(
        primary === 'unavailable' ? empty : primary,
        fallback === 'unavailable' ? empty : fallback,
      );
      if ('value' in selected) {
        this.lastWrittenAt = Math.max(this.lastWrittenAt, selected.writtenAt);
      }
      return selected;
    });
  }

  private async readPrimary(slotId: SaveSlotId): Promise<BackendRead> {
    if (this.idbFactory === undefined) return 'unavailable';
    if (this.idbFactory === null) return { ok: false, slotId, reason: 'empty' };
    try {
      return this.validateRawRecord(slotId, await this.getIdbRecord(slotId));
    } catch {
      return 'unavailable';
    }
  }

  private readFallback(slotId: SaveSlotId): BackendRead {
    if (this.fallbackStorage === undefined) return 'unavailable';
    try {
      const raw = this.fallbackStorage?.getItem(getFallbackSlotKey(slotId));
      const slot = this.validateRawRecord(slotId, raw);
      const saved = this.fallbackWrites.get(slotId);
      const observed = orderOf(slot);
      if (
        saved &&
        (saved.writtenAt !== observed?.writtenAt || saved.offlineWriteId !== observed?.offlineWriteId)
      ) {
        this.fallbackWrites.delete(slotId);
      }
      return slot;
    } catch {
      return 'unavailable';
    }
  }

  private validateRawRecord(slotId: SaveSlotId, raw: unknown): SlotRead {
    if (raw === undefined || raw === null) {
      return { ok: false, slotId, reason: 'empty' };
    }
    try {
      let parsed: unknown = raw;
      if (typeof raw === 'string') {
        try {
          parsed = JSON.parse(raw);
        } catch (err) {
          return {
            ok: false,
            slotId,
            reason: 'corrupt',
            error: err instanceof Error ? err.message : 'Invalid slot JSON',
          };
        }
      }

      if (!isPlainObject(parsed)) {
        return {
          ok: false,
          slotId,
          reason: 'corrupt',
          error: 'Stored slot payload is not an object',
        };
      }

      const writtenAt =
        typeof parsed.writtenAt === 'number' && Number.isSafeInteger(parsed.writtenAt)
          ? parsed.writtenAt
          : null;
      const offlineWriteId =
        typeof parsed.offlineWriteId === 'string' ? parsed.offlineWriteId : undefined;
      if (parsed.deleted === true && parsed.slotId === slotId && writtenAt !== null) {
        return { writtenAt, offlineWriteId, value: { ok: false, slotId, reason: 'empty' } };
      }

      const rawSave =
        typeof parsed.rawSave === 'string'
          ? parsed.rawSave
          : typeof parsed.schemaVersion === 'number'
            ? JSON.stringify(parsed)
            : null;

      if (rawSave === null) {
        return {
          ok: false,
          slotId,
          reason: 'corrupt',
          error: 'Missing serialized SaveData payload',
        };
      }

      const saveData = deserializeSave(rawSave);
      const rawMeta = isPlainObject(parsed.meta) ? parsed.meta : null;
      const isMidDay =
        rawMeta && typeof rawMeta.isMidDay === 'boolean'
          ? rawMeta.isMidDay
          : saveData.world.calendar.minuteOfDay > DAY_START_MINUTE;

      const meta: SaveSlotMetadata = {
        slotId,
        slotName:
          rawMeta && typeof rawMeta.slotName === 'string' && rawMeta.slotName.length > 0
            ? rawMeta.slotName
            : saveData.slotName || slotId,
        savedAtIso:
          rawMeta && typeof rawMeta.savedAtIso === 'string' && rawMeta.savedAtIso.length > 0
            ? rawMeta.savedAtIso
            : saveData.savedAtIso,
        year: saveData.world.calendar.year,
        season: saveData.world.calendar.season,
        day: saveData.world.calendar.day,
        minuteOfDay: saveData.world.calendar.minuteOfDay,
        gold: saveData.world.player.gold,
        activeZone: saveData.world.activeZone,
        isMidDay,
      };

      if (writtenAt !== null) meta.writtenAt = writtenAt;
      return {
        writtenAt: slotWriteTime(meta),
        offlineWriteId,
        value: { ok: true, slotId, meta, saveData },
      };
    } catch (err) {
      const message =
        err instanceof SaveValidationError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unknown save corruption';
      return { ok: false, slotId, reason: 'corrupt', error: message };
    }
  }

  private openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (!this.idbFactory) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }

      let request: IDBOpenDBRequest;
      try {
        request = this.idbFactory.open(SAVE_DB_NAME, 1);
      } catch (err) {
        reject(err);
        return;
      }

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SAVE_STORE_NAME)) {
          db.createObjectStore(SAVE_STORE_NAME, { keyPath: 'slotId' });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        reject(request.error ?? new Error('Failed to open IndexedDB'));
      };

      request.onblocked = () => {
        reject(new Error('IndexedDB open blocked'));
      };
    });
  }

  private async putIdbRecord(record: StoredSlotRecord | DeletedSlotRecord): Promise<void> {
    const db = await this.openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(SAVE_STORE_NAME, 'readwrite');
        const store = tx.objectStore(SAVE_STORE_NAME);
        store.put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
      });
    } finally {
      db.close();
    }
  }

  private async getIdbRecord(slotId: SaveSlotId): Promise<unknown> {
    const db = await this.openDatabase();
    try {
      return await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(SAVE_STORE_NAME, 'readonly');
        const store = tx.objectStore(SAVE_STORE_NAME);
        const req = store.get(slotId);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB read aborted'));
      });
    } finally {
      db.close();
    }
  }

  private async deleteIdbRecord(slotId: SaveSlotId): Promise<void> {
    const db = await this.openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(SAVE_STORE_NAME, 'readwrite');
        const store = tx.objectStore(SAVE_STORE_NAME);
        store.delete(slotId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB delete aborted'));
      });
    } finally {
      db.close();
    }
  }
}

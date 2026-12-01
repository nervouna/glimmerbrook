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
  year: number;
  season: Season;
  day: number;
  minuteOfDay: number;
  gold: number;
  activeZone: ZoneId;
  isMidDay: boolean;
}

interface StoredSlotRecord {
  slotId: SaveSlotId;
  meta: SaveSlotMetadata;
  rawSave: string;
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

function resolveDefaultIndexedDB(): IDBFactory | null {
  try {
    if (typeof globalThis !== 'undefined' && 'indexedDB' in globalThis && globalThis.indexedDB) {
      return globalThis.indexedDB;
    }
  } catch {
    return null;
  }
  return null;
}

function resolveDefaultLocalStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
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
  private readonly idbFactory: IDBFactory | null;
  private readonly fallbackStorage: Storage | null;
  private readonly nowIso: () => string;

  constructor(options: PersistenceOptions = {}) {
    this.idbFactory =
      options.indexedDB !== undefined ? options.indexedDB : resolveDefaultIndexedDB();
    this.fallbackStorage =
      options.localStorage !== undefined ? options.localStorage : resolveDefaultLocalStorage();
    this.nowIso = options.nowIso ?? (() => new Date().toISOString());
  }

  async saveSlot(
    slotId: SaveSlotId,
    world: WorldState,
    options: SaveSlotOptions = {},
  ): Promise<SaveSlotResult> {
    const savedAtIso = options.savedAtIso ?? this.nowIso();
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

    const rawSave = serializeSave(world, slotName, savedAtIso);
    const record: StoredSlotRecord = { slotId, meta, rawSave };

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
        this.fallbackStorage.setItem(getFallbackSlotKey(slotId), JSON.stringify(record));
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
    const raw = await this.readRawSlot(slotId);
    if (raw === null) {
      return { ok: false, slotId, reason: 'empty' };
    }
    return this.validateRawRecord(slotId, raw);
  }

  async listSlots(): Promise<SaveSlotSummary[]> {
    const summaries: SaveSlotSummary[] = [];
    for (const slotId of SAVE_SLOT_IDS) {
      const result = await this.loadSlot(slotId);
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
    const loaded: Array<Extract<LoadSlotResult, { ok: true }>> = [];
    for (const slotId of SAVE_SLOT_IDS) {
      const res = await this.loadSlot(slotId);
      if (res.ok) {
        loaded.push(res);
      }
    }
    if (loaded.length === 0) {
      return null;
    }

    loaded.sort((a, b) => {
      const timeA = Date.parse(a.meta.savedAtIso);
      const timeB = Date.parse(b.meta.savedAtIso);
      if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
        return timeB - timeA;
      }
      return b.meta.savedAtIso.localeCompare(a.meta.savedAtIso);
    });

    return loaded[0] ?? null;
  }

  async deleteSlot(slotId: SaveSlotId): Promise<void> {
    if (this.idbFactory) {
      try {
        await this.deleteIdbRecord(slotId);
      } catch {
        // Ignore IDB failure and clean fallback
      }
    }
    this.removeFallbackRecord(slotId);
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

  private removeFallbackRecord(slotId: SaveSlotId): void {
    if (!this.fallbackStorage) {
      return;
    }
    try {
      this.fallbackStorage.removeItem(getFallbackSlotKey(slotId));
    } catch {
      // Ignore storage errors on cleanup
    }
  }

  private async readRawSlot(slotId: SaveSlotId): Promise<unknown | null> {
    if (this.idbFactory) {
      try {
        const idbRecord = await this.getIdbRecord(slotId);
        if (idbRecord !== undefined && idbRecord !== null) {
          return idbRecord;
        }
      } catch {
        // Seamless fallback to localStorage below
      }
    }

    if (this.fallbackStorage) {
      try {
        const rawText = this.fallbackStorage.getItem(getFallbackSlotKey(slotId));
        if (rawText !== null) {
          return rawText;
        }
      } catch {
        return null;
      }
    }

    return null;
  }

  private validateRawRecord(slotId: SaveSlotId, raw: unknown): LoadSlotResult {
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

      return { ok: true, slotId, meta, saveData };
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

  private async putIdbRecord(record: StoredSlotRecord): Promise<void> {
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

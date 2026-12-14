import { describe, expect, it } from 'vitest';
import { GUESTS } from '../content/guests';
import { PersistenceDriver } from '../game/Persistence';
import { sleepAndAdvanceDay } from '../sim/economy';
import { GardenEdits } from '../sim/garden';
import {
  composeGarden, editScore, guestAnswer, saveFavorite, type GardenScore,
} from '../sim/gardenScore';
import { createInitialWorldState, getTile } from '../sim/grid';
import { answerGuest } from '../sim/guests';
import { deserializeSave, migrateSaveData, SaveValidationError, serializeSave } from '../sim/save';

const bath = { design: 'birdbath', rotation: 0, tint: 'brook' } as const;

function garden() {
  const world = createInitialWorldState();
  const edits = new GardenEdits(world);
  expect(edits.apply(world, 17, 9, bath).changed).toBe(true);
  return world;
}

describe('Wildsong score', () => {
  it('composes a repeatable phrase from one piece, its surroundings and its position', () => {
    expect(composeGarden(createInitialWorldState()).sites).toHaveLength(0);
    const world = garden();
    const original = structuredClone(world);
    const first = composeGarden(world);
    expect(first.sites).toMatchObject([{ x: 17, y: 9, ...bath }]);
    expect(first.score.notes).toHaveLength(16);
    expect(first.score.notes).toContain(null);
    expect(first.score.notes.filter(Boolean).length).toBeGreaterThanOrEqual(10);
    expect(new Set(first.score.notes).size).toBeGreaterThanOrEqual(5);
    expect(world).toEqual(original);
    expect(composeGarden(deserializeSave(serializeSave(world, 'a')).world)).toEqual(first);
    for (const change of [{ tint: 'rose' }, { rotation: 1 }, { design: 'quilt' }] as const) {
      const edits = new GardenEdits(world);
      edits.apply(world, 17, 9, { ...bath, ...change });
      expect(composeGarden(world).score.notes).not.toEqual(first.score.notes);
      edits.undo(world);
    }
    const crop = { id: 'turnip', growthDays: 0, harvestable: false, regrowCountdown: 0 };
    getTile(world.zones.homestead, 21, 13)!.crop = crop;
    expect(composeGarden(world)).toEqual(first);
    getTile(world.zones.homestead, 17, 8)!.crop = crop;
    const planted = composeGarden(world);
    expect(planted.score.notes).not.toEqual(first.score.notes);
    crop.id = 'tulip';
    expect(composeGarden(world).score.notes).not.toEqual(planted.score.notes);
    crop.id = 'sunburst_melon';
    expect(composeGarden(world).score.notes).not.toEqual(planted.score.notes);
    delete getTile(world.zones.homestead, 17, 8)!.crop;
    const edits = new GardenEdits(world);
    edits.apply(world, 17, 9, null);
    edits.apply(world, 18, 9, bath);
    expect(composeGarden(world).score.notes).not.toEqual(first.score.notes);
    edits.apply(world, 17, 9, bath);
    expect(composeGarden(world).sites.map((site) => site.x)).toEqual([17, 18]);
  });

  it('toggles pitches and rests at both ends, rejects invalid edits and only learns a call through trust', () => {
    const world = garden();
    const { score } = composeGarden(world);
    const high = editScore(world, score, { step: 15, pitch: 5 });
    expect(high.notes[15]).toBe(5);
    expect(editScore(world, high, { step: 15, pitch: 5 }).notes[15]).toBeNull();
    expect(editScore(world, high, { step: 0, pitch: high.notes[0]! }).notes[0]).toBeNull();
    for (const step of [-1, 0.5, 16, NaN]) {
      expect(editScore(world, score, { step, pitch: 1 })).toBe(score);
    }
    for (const bpm of [60, 144]) expect(editScore(world, score, { bpm }).bpm).toBe(bpm);
    for (const bpm of [59, 145, NaN, 90.5]) expect(editScore(world, score, { bpm })).toBe(score);
    sleepAndAdvanceDay(world);
    world.activeZone = 'homestead';
    world.player.x = 17;
    world.player.y = 9;
    expect(editScore(world, score, { voice: 'wren' })).toBe(score);
    expect(saveFavorite(world, { ...score, voice: 'wren' }).changed).toBe(false);
    expect(answerGuest(world, world.guests.today[0]!, 'join').changed).toBe(true);
    const before = structuredClone(world);
    const duet = editScore(world, high, { voice: 'wren' });
    expect(duet.notes.map((_, step) => guestAnswer(duet, step)).filter(Boolean)).toEqual(GUESTS.wren.call);
    expect(saveFavorite(world, duet).events[0]?.type).toBe('GARDEN_SCORE_SAVED');
    expect(world).toEqual({ ...before, gardenScore: duet });
    expect(world.gardenScore?.notes).not.toBe(duet.notes);
    expect(editScore(world, duet, { voice: null }).voice).toBeNull();
    new GardenEdits(world).apply(world, 17, 9, null);
    sleepAndAdvanceDay(world);
    expect(deserializeSave(serializeSave(world, 'morning')).world.gardenScore).toEqual(duet);
  });

  it('bounds the favorite on writes, migrations and imports without replacing a good slot', async () => {
    const world = garden();
    const { score } = composeGarden(world);
    const legacy = JSON.parse(serializeSave(world, 'old'));
    expect(migrateSaveData(legacy).world.gardenScore).toBeUndefined();
    saveFavorite(world, score);
    const storage = new Map<string, string>();
    const driver = new PersistenceDriver({
      indexedDB: null,
      localStorage: {
        length: 0, key: () => null, clear: () => storage.clear(),
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
    });
    expect((await driver.saveSlot('slot-1', world)).ok).toBe(true);
    const { notes } = score;
    const sparse = { ...score, notes: new Array(16) };
    expect(() => serializeSave({ ...world, gardenScore: sparse }, 'sparse')).toThrow(SaveValidationError);
    const invalid = [
      null, [], {}, { ...score, extra: true }, { ...score, voice: 'wren' }, { ...score, voice: 'toString' },
      ...[0, 145, 72.5, '96'].map((bpm) => ({ ...score, bpm })),
      ...[[], notes.slice(1), [...notes, null], '1'.repeat(16)].map((notes) => ({ ...score, notes })),
      ...[-1, 0, 6, 3.5, '1', {}].map((pitch) => ({ ...score, notes: [pitch, ...notes.slice(1)] })),
    ];
    for (const value of invalid) {
      const gardenScore = value as GardenScore;
      expect(saveFavorite(world, gardenScore).changed).toBe(false);
      expect(() => serializeSave({ ...world, gardenScore }, 'bad')).toThrow(SaveValidationError);
      const raw = { ...legacy, world: { ...world, gardenScore } };
      expect(() => migrateSaveData(raw)).toThrow(SaveValidationError);
      expect((await driver.importSlotJson('slot-1', JSON.stringify(raw))).ok).toBe(false);
    }
    expect(await driver.loadSlot('slot-1')).toMatchObject({ ok: true, saveData: { world: { gardenScore: score } } });
    const exported = driver.exportWorldJson(world, 'slot-1');
    expect(await driver.importSlotJson('slot-2', exported.json)).toMatchObject({
      ok: true, saveData: { world: { gardenScore: score } },
    });
  });
});

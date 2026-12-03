import { describe, expect, it } from 'vitest';
import {
  ALMANAC_BY_CATEGORY,
  ALMANAC_CATEGORY_IDS,
  ALMANAC_ENTRIES,
  computeAlmanacProgress,
  getAlmanacCategoryForItem,
} from '../content/almanac';
import { CROP_LIST } from '../content/crops';
import { FISH_LIST } from '../content/fish';
import { ITEM_LIST } from '../content/items';
import { PersistenceDriver, buildSaveExportFilename } from '../game/Persistence';
import { QA_PRESETS, parseQAQueryParams } from '../game/qaConfig';
import { translateKey } from '../i18n';
import { CameraRig, DEFAULT_CAMERA_WORLD_HEIGHT } from '../render/CameraRig';
import { buildCoop, collectNestEggs } from '../sim/animals';
import { interactPlaceableAt } from '../sim/crafting';
import {
  completeFishingCatchNow,
  createFishingState,
} from '../sim/fishing';
import { pickupForageOnTile } from '../sim/foraging';
import { createInitialWorldState, getTile } from '../sim/grid';
import { addItemToInventory, recordItemDiscovery } from '../sim/inventory';
import { collectWindmillOutput } from '../sim/restoration';
import { SaveValidationError, deserializeSave, serializeSave } from '../sim/save';
import { advanceClock } from '../sim/time';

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

describe('Phase 6: Star-quality discovery, arrival letter, and v1 save migration', () => {
  it('initializes discoveredStarItems and arrivalLetterRead and tracks discoveries without duplicates', () => {
    const world = createInitialWorldState(1024);
    expect(world.discoveredItems).toEqual([]);
    expect(world.discoveredStarItems).toEqual([]);
    expect(world.arrivalLetterRead).toBe(false);

    recordItemDiscovery(world, 'turnip', 0);
    recordItemDiscovery(world, 'turnip', 0);
    expect(world.discoveredItems).toEqual(['turnip']);
    expect(world.discoveredStarItems).toEqual([]);

    recordItemDiscovery(world, 'turnip', 1);
    recordItemDiscovery(world, 'turnip', 1);
    expect(world.discoveredItems).toEqual(['turnip']);
    expect(world.discoveredStarItems).toEqual(['turnip']);

    recordItemDiscovery(world, 'raindrop_koi', 1);
    expect(world.discoveredItems).toEqual(['turnip', 'raindrop_koi']);
    expect(world.discoveredStarItems).toEqual(['turnip', 'raindrop_koi']);
  });

  it('records star discoveries through fishing, foraging, coop eggs, machines, and windmill sim actions', () => {
    const world = createInitialWorldState(2048);

    const fishState = createFishingState();
    fishState.phase = 'reeling';
    fishState.hookedFishId = 'rainbow_trout';
    fishState.bobberX = 18.5;
    fishState.bobberZ = 8.5;
    completeFishingCatchNow(fishState, world, true);
    expect(world.discoveredItems).toContain('rainbow_trout');
    expect(world.discoveredStarItems).toContain('rainbow_trout');

    const forageTile = getTile(world.zones.homestead, world.player.x, world.player.y)!;
    forageTile.forage = { itemId: 'wild_daffodil', quality: 1 };
    const forageRes = pickupForageOnTile(world, world.player.x, world.player.y);
    expect(forageRes.changed).toBe(true);
    expect(world.discoveredStarItems).toContain('wild_daffodil');

    buildCoop(world);
    world.coop.nestEggs.push({ itemId: 'golden_egg', count: 1, quality: 1 });
    const eggRes = collectNestEggs(world);
    expect(eggRes.changed).toBe(true);
    expect(world.discoveredStarItems).toContain('golden_egg');

    const jarTile = getTile(world.zones.homestead, world.player.x + 1, world.player.y)!;
    delete jarTile.obstacle;
    delete jarTile.crop;
    delete jarTile.forage;
    jarTile.ground = 'grass';
    jarTile.tilled = false;
    jarTile.placeable = {
      id: 'preserve_jar',
      processing: {
        inputItemId: 'strawberry',
        inputQuality: 1,
        outputItemId: 'strawberry_jam',
        outputCount: 1,
        readyAtTotalMinutes: world.calendar.totalMinutes,
      },
    };
    const machineRes = interactPlaceableAt(world, world.player.x + 1, world.player.y);
    expect(machineRes.changed).toBe(true);
    expect(world.discoveredStarItems).toContain('strawberry_jam');

    world.restorationStage = 3;
    world.windmill.readyFlour = 2;
    world.windmill.readyHay = 2;
    const millRes = collectWindmillOutput(world);
    expect(millRes.changed).toBe(true);
    expect(world.discoveredItems).toContain('artisan_flour');
    expect(world.discoveredItems).toContain('hay');
  });

  it('round-trips discoveredStarItems & arrivalLetterRead and migrates legacy v1 saves cleanly', () => {
    const world = createInitialWorldState(512);
    recordItemDiscovery(world, 'strawberry', 1);
    recordItemDiscovery(world, 'wood', 0);
    world.arrivalLetterRead = false;

    const raw = serializeSave(world, 'slot-1', '2026-12-01T10:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world.discoveredStarItems).toEqual(['strawberry']);
    expect(restored.world.arrivalLetterRead).toBe(false);

    const legacyPayload = JSON.parse(raw) as {
      world: Record<string, unknown>;
    };
    delete legacyPayload.world.discoveredStarItems;
    delete legacyPayload.world.arrivalLetterRead;

    const migrated = deserializeSave(JSON.stringify(legacyPayload));
    expect(migrated.world.discoveredStarItems).toEqual([]);
    expect(migrated.world.arrivalLetterRead).toBe(true);

    const badStars = JSON.parse(raw) as { world: Record<string, unknown> };
    badStars.world.discoveredStarItems = ['turnip', ''];
    expect(() => deserializeSave(JSON.stringify(badStars))).toThrow(SaveValidationError);

    const badLetterFlag = JSON.parse(raw) as { world: Record<string, unknown> };
    badLetterFlag.world.arrivalLetterRead = 'yes';
    expect(() => deserializeSave(JSON.stringify(badLetterFlag))).toThrow(SaveValidationError);
  });
});

describe('Phase 6: Persistence JSON export/import backup', () => {
  it('exports and imports validated JSON losslessly without corrupting existing slots on failure', async () => {
    const storage = createMemoryStorage();
    const driver = new PersistenceDriver({
      indexedDB: null,
      localStorage: storage,
      nowIso: () => '2026-12-01T12:34:56.000Z',
    });

    const emptyExport = await driver.exportSlotJson('slot-1');
    expect(emptyExport.ok).toBe(false);

    const world = createInitialWorldState(777);
    world.calendar = advanceClock(world.calendar, 240).calendar;
    world.player.gold = 1640;
    world.player.x = 18;
    world.player.y = 12;
    world.player.subX = 18.45;
    world.player.subY = 12.62;
    world.arrivalLetterRead = true;
    addItemToInventory(world.player.inventory, 'golden_pumpkin', 2, 1);
    recordItemDiscovery(world, 'golden_pumpkin', 1);
    recordItemDiscovery(world, 'glimmer_sturgeon', 1);

    const worldExport = driver.exportWorldJson(world, 'slot-1');
    expect(worldExport.filename).toBe(buildSaveExportFilename('slot-1', world.calendar));
    expect(worldExport.filename).toBe('glimmerbrook-slot-1-y1-spring-d1.json');

    await driver.saveSlot('slot-1', world, {
      slotName: 'slot-1',
      savedAtIso: '2026-12-01T12:34:56.000Z',
      isMidDay: true,
    });
    const slotExport = await driver.exportSlotJson('slot-1');
    expect(slotExport.ok).toBe(true);
    if (!slotExport.ok) return;

    const imported = await driver.importSlotJson('slot-2', slotExport.json);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.saveData.world).toEqual(world);
      expect(imported.saveData.world.calendar.totalMinutes).toBe(world.calendar.totalMinutes);
      expect(imported.saveData.world.player.subX).toBeCloseTo(18.45, 5);
      expect(imported.saveData.world.player.subY).toBeCloseTo(12.62, 5);
      expect(imported.saveData.world.discoveredStarItems).toEqual([
        'golden_pumpkin',
        'glimmer_sturgeon',
      ]);
      expect(imported.saveData.world.arrivalLetterRead).toBe(true);
    }

    const badSyntax = await driver.importSlotJson('slot-2', '{broken-json');
    expect(badSyntax.ok).toBe(false);
    if (!badSyntax.ok) {
      expect(badSyntax.reason).toBe('corrupt');
    }

    const parsedCorrupt = JSON.parse(slotExport.json) as {
      world: { player: { gold: number } };
    };
    parsedCorrupt.world.player.gold = -500;
    const badSchema = await driver.importSlotJson('slot-2', JSON.stringify(parsedCorrupt));
    expect(badSchema.ok).toBe(false);

    const untouched = await driver.loadSlot('slot-2');
    expect(untouched.ok).toBe(true);
    if (untouched.ok) {
      expect(untouched.saveData.world.player.gold).toBe(1640);
    }
  });
});

describe('Phase 6: 5-Category Almanac completeness, CameraRig swoop, and QA presets', () => {
  it('partitions all 86 collectible items cleanly across 5 categories with zero duplicates and valid i18n hints', () => {
    expect(ALMANAC_CATEGORY_IDS).toEqual([
      'crops',
      'fish',
      'critters',
      'forage_minerals',
      'artisan_farm',
    ]);
    expect(ALMANAC_BY_CATEGORY.crops).toHaveLength(14);
    expect(ALMANAC_BY_CATEGORY.fish).toHaveLength(8);
    expect(ALMANAC_BY_CATEGORY.critters).toHaveLength(8);
    expect(ALMANAC_BY_CATEGORY.forage_minerals).toHaveLength(25);
    expect(ALMANAC_BY_CATEGORY.artisan_farm).toHaveLength(31);
    expect(ALMANAC_ENTRIES).toHaveLength(86);

    const uniqueIds = new Set(ALMANAC_ENTRIES.map((e) => e.id));
    expect(uniqueIds.size).toBe(ALMANAC_ENTRIES.length);

    for (const crop of CROP_LIST) {
      expect(uniqueIds.has(crop.id), `Missing crop ${crop.id} in Almanac`).toBe(true);
    }
    for (const fish of FISH_LIST) {
      expect(uniqueIds.has(fish.id), `Missing fish ${fish.id} in Almanac`).toBe(true);
    }

    for (const item of ITEM_LIST) {
      const cat = getAlmanacCategoryForItem(item);
      if (item.category === 'tool' || item.category === 'seed' || item.category === 'placeable') {
        expect(cat).toBeNull();
      } else {
        expect(cat, `Missing collectible item ${item.id}`).not.toBeNull();
        expect(uniqueIds.has(item.id)).toBe(true);
      }
    }

    for (const entry of ALMANAC_ENTRIES) {
      for (const locale of ['zh-CN', 'en'] as const) {
        const name = translateKey(locale, entry.item.nameKey);
        const hint = translateKey(locale, entry.sourceKey);
        expect(name).not.toBe(entry.item.nameKey);
        expect(hint).not.toBe(entry.sourceKey);
        expect(hint.trim().length).toBeGreaterThan(0);
      }
    }

    const summary = computeAlmanacProgress(
      ['turnip', 'rainbow_trout', 'dusk_firefly', 'wood', 'egg', 'tool_hoe'],
      ['turnip', 'egg'],
    );
    expect(summary.total).toBe(86);
    expect(summary.discovered).toBe(5);
    expect(summary.starCount).toBe(2);
    expect(summary.percent).toBe(Math.round((5 / 86) * 100));
    expect(summary.byCategory.crops.discovered).toBe(1);
    expect(summary.byCategory.fish.discovered).toBe(1);
    expect(summary.byCategory.critters.discovered).toBe(1);
    expect(summary.byCategory.forage_minerals.discovered).toBe(1);
    expect(summary.byCategory.artisan_farm.discovered).toBe(1);
  });

  it('smoothly swoops CameraRig from title diorama framing down to player focus & gameplay zoom', () => {
    const rig = new CameraRig({
      viewportWidth: 1280,
      viewportHeight: 720,
      worldHeight: 17.8,
    });
    rig.snapToTarget(20.2, 0.45, 12.2);
    expect(rig.isSwooping).toBe(false);
    expect(rig.worldHeight).toBeCloseTo(17.8, 5);

    rig.startSwoop(17.5, 0.45, 7.5, DEFAULT_CAMERA_WORLD_HEIGHT, 0.8);
    expect(rig.isSwooping).toBe(true);
    expect(rig.isSnappingActive).toBe(false);

    rig.update(0.4);
    expect(rig.isSwooping).toBe(true);
    expect(rig.worldHeight).toBeCloseTo(16.4, 2);
    const midFocus = rig.getFocusTarget();
    expect(midFocus.x).toBeGreaterThan(17.5);
    expect(midFocus.x).toBeLessThan(20.2);

    rig.update(0.45);
    expect(rig.isSwooping).toBe(false);
    expect(rig.isSnappingActive).toBe(true);
    expect(rig.worldHeight).toBeCloseTo(DEFAULT_CAMERA_WORLD_HEIGHT, 5);
    const endFocus = rig.getFocusTarget();
    expect(endFocus.x).toBeCloseTo(17.5, 5);
    expect(endFocus.z).toBeCloseTo(7.5, 5);
  });

  it('registers and parses all 3 Phase 6 QA presets cleanly', () => {
    expect(QA_PRESETS.title_diorama.minuteOfDay).toBe(570);
    expect(QA_PRESETS.almanac_preview.season).toBe('spring');
    expect(QA_PRESETS.photo_mode_preview.minuteOfDay).toBe(1035);
    expect(QA_PRESETS.photo_mode_preview.weather).toBe('breezy');

    expect(parseQAQueryParams('?qa=1&preset=title_diorama').preset).toBe('title_diorama');
    expect(parseQAQueryParams('?qa=1&preset=almanac_preview').preset).toBe('almanac_preview');
    expect(parseQAQueryParams('?qa=1&preset=photo_mode_preview').preset).toBe('photo_mode_preview');
  });
});

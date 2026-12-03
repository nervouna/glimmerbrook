import { describe, expect, it } from 'vitest';
import { addToShippingBin, sleepAndAdvanceDay } from '../sim/economy';
import { plantSeedOnTile } from '../sim/farming';
import { createInitialWorldState, getTile } from '../sim/grid';
import { addItemToInventory, selectHotbarSlot } from '../sim/inventory';
import { talkToNpc } from '../sim/npc';
import {
  SAVE_SCHEMA_VERSION,
  SaveValidationError,
  deserializeSave,
  serializeSave,
} from '../sim/save';
import { advanceClock } from '../sim/time';
import { useToolOnTile } from '../sim/tools';

describe('save serialization, validation, and round-trips', () => {
  it('round-trips mid-day state identically (position, clock, zone, stamina, tiles, inventory, shipping)', () => {
    const world = createInitialWorldState(2026);
    world.player.x = 16;
    world.player.y = 14;
    world.player.subX = 16.42;
    world.player.subY = 14.78;
    world.player.facing = 'east';

    const stepped = advanceClock(world.calendar, 130);
    world.calendar = stepped.calendar;

    const tile = getTile(world.zones.homestead, 17, 14)!;
    delete tile.obstacle;
    delete tile.placeable;
    tile.ground = 'grass';

    selectHotbarSlot(world.player, 0);
    useToolOnTile(world, 17, 14);
    selectHotbarSlot(world.player, 7);
    plantSeedOnTile(world, 17, 14);
    selectHotbarSlot(world.player, 1);
    useToolOnTile(world, 17, 14);

    addItemToInventory(world.player.inventory, 'sunburst_melon', 2, 1);
    const melonSlot = world.player.inventory.findIndex(
      (s) => s?.itemId === 'sunburst_melon' && s.quality === 1,
    );
    addToShippingBin(world, melonSlot, 1);

    const raw = serializeSave(world, 'slot_1', '2026-12-01T10:15:00.000Z');
    const restored = deserializeSave(raw);

    expect(restored.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(restored.slotName).toBe('slot_1');
    expect(restored.savedAtIso).toBe('2026-12-01T10:15:00.000Z');
    expect(restored.world).toEqual(world);
    expect(restored.world.player.subX).toBeCloseTo(16.42, 6);
    expect(restored.world.player.subY).toBeCloseTo(14.78, 6);
    expect(restored.world.calendar.minuteOfDay).toBe(world.calendar.minuteOfDay);
    expect(getTile(restored.world.zones.homestead, 17, 14)?.watered).toBe(true);
    expect(getTile(restored.world.zones.homestead, 17, 14)?.crop?.id).toBe('turnip');
    expect(restored.world.shippingBin).toEqual([
      { itemId: 'sunburst_melon', count: 1, quality: 1 },
    ]);
  });

  it('round-trips sleep checkpoint saves including farmhouse spawn, summary, and pass-out note', () => {
    const world = createInitialWorldState(404);
    addItemToInventory(world.player.inventory, 'tulip', 1, 1);
    const tulipSlot = world.player.inventory.findIndex((s) => s?.itemId === 'tulip');
    addToShippingBin(world, tulipSlot);

    sleepAndAdvanceDay(world, true);
    const raw = serializeSave(world, 'autosave', '2026-12-01T12:00:00.000Z');
    const restored = deserializeSave(raw);

    expect(restored.world).toEqual(world);
    expect(restored.world.activeZone).toBe('farmhouse');
    expect(restored.world.player.x).toBe(5);
    expect(restored.world.player.y).toBe(4);
    expect(restored.world.player.stamina).toBe(70);
    expect(restored.world.morningNoteKey).toBe('notes.orenPassOut');
    expect(restored.world.lastDaySummary?.totalGold).toBe(143);
  });

  it('rejects corrupt JSON, missing keys, invalid bounds, and unsupported schema versions with SaveValidationError', () => {
    expect(() => deserializeSave('{not valid json')).toThrow(SaveValidationError);
    expect(() => deserializeSave(JSON.stringify({ schemaVersion: 99, world: {} }))).toThrow(
      SaveValidationError,
    );
    expect(() =>
      deserializeSave(
        JSON.stringify({
          schemaVersion: 1,
          savedAtIso: '2026-12-01T00:00:00.000Z',
          slotName: 'broken',
        }),
      ),
    ).toThrow(SaveValidationError);

    const valid = JSON.parse(serializeSave(createInitialWorldState(1), 'slot_1')) as {
      world: { player: { x: number; stamina: number } };
    };
    valid.world.player.x = -5;
    expect(() => deserializeSave(JSON.stringify(valid))).toThrow(SaveValidationError);
  });

  it('round-trips talkCountToday and defaults missing talkCountToday in legacy saves to 0', () => {
    const world = createInitialWorldState(303);
    talkToNpc(world, 'mina');
    talkToNpc(world, 'mina');
    expect(world.npcs.mina.talkCountToday).toBe(2);

    const raw = serializeSave(world, 'slot_1', '2026-12-01T13:30:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world.npcs.mina.talkCountToday).toBe(2);
    expect(restored.world).toEqual(world);

    const legacyParsed = JSON.parse(raw) as {
      world: { npcs: Record<string, Record<string, unknown>> };
    };
    for (const npc of Object.values(legacyParsed.world.npcs)) {
      delete npc.talkCountToday;
    }
    const migrated = deserializeSave(JSON.stringify(legacyParsed));
    expect(migrated.world.npcs.mina.talkCountToday).toBe(0);
    expect(migrated.world.npcs.bram.talkCountToday).toBe(0);
  });

  it('round-trips seenHeartEvents and unlockedRecipes and defaults missing fields in legacy v1.1.0 saves to []', () => {
    const world = createInitialWorldState(515);
    world.seenHeartEvents = ['mina_2', 'bram_2'];
    world.unlockedRecipes = ['sunlit_berry_tart', 'hearth_pumpkin_stew'];

    const raw = serializeSave(world, 'slot_1', '2026-12-01T15:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world.seenHeartEvents).toEqual(['mina_2', 'bram_2']);
    expect(restored.world.unlockedRecipes).toEqual([
      'sunlit_berry_tart',
      'hearth_pumpkin_stew',
    ]);
    expect(restored.world).toEqual(world);

    const legacyParsed = JSON.parse(raw) as {
      world: Record<string, unknown>;
    };
    delete legacyParsed.world.seenHeartEvents;
    delete legacyParsed.world.unlockedRecipes;
    const migrated = deserializeSave(JSON.stringify(legacyParsed));
    expect(migrated.world.seenHeartEvents).toEqual([]);
    expect(migrated.world.unlockedRecipes).toEqual([]);
  });

  it('round-trips activeBuffs and cookedRecipes and defaults missing fields in legacy saves to []', () => {
    const world = createInitialWorldState(616);
    world.cookedRecipes = ['turnip_broth', 'sunlit_berry_tart'];
    world.activeBuffs = [
      {
        kind: 'speed',
        sourceItemId: 'turnip_broth',
        potency: 0.2,
        expiresAtTotalMinutes: world.calendar.totalMinutes + 240,
      },
      {
        kind: 'luck',
        sourceItemId: 'herb_omelette',
        potency: 0.15,
        expiresAtTotalMinutes: world.calendar.totalMinutes + 180,
      },
    ];

    const raw = serializeSave(world, 'slot_1', '2026-12-01T16:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world.cookedRecipes).toEqual(['turnip_broth', 'sunlit_berry_tart']);
    expect(restored.world.activeBuffs).toEqual(world.activeBuffs);
    expect(restored.world).toEqual(world);

    const legacyParsed = JSON.parse(raw) as {
      world: Record<string, unknown>;
    };
    delete legacyParsed.world.activeBuffs;
    delete legacyParsed.world.cookedRecipes;
    const migrated = deserializeSave(JSON.stringify(legacyParsed));
    expect(migrated.world.activeBuffs).toEqual([]);
    expect(migrated.world.cookedRecipes).toEqual([]);
  });

  it('round-trips festivalBestScores and defaults missing festivalBestScores in legacy saves to {}', () => {
    const world = createInitialWorldState(717);
    world.festivalBestScores = {
      blossom_picnic: 260,
      firefly_derby: 245,
      harvest_tasting: 390,
      lantern_night: 280,
    };

    const raw = serializeSave(world, 'slot_1', '2026-12-01T18:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world.festivalBestScores).toEqual(world.festivalBestScores);
    expect(restored.world).toEqual(world);

    const legacyParsed = JSON.parse(raw) as {
      world: Record<string, unknown>;
    };
    delete legacyParsed.world.festivalBestScores;
    const migrated = deserializeSave(JSON.stringify(legacyParsed));
    expect(migrated.world.festivalBestScores).toEqual({});

    legacyParsed.world.festivalBestScores = { blossom_picnic: -10 };
    expect(() => deserializeSave(JSON.stringify(legacyParsed))).toThrow(SaveValidationError);
  });

  it('round-trips cavern state and defaults missing cavern in legacy v1.2.0 saves', () => {
    const world = createInitialWorldState(818);
    world.cavern.currentFloor = 4;
    world.cavern.deepestFloor = 6;
    world.cavern.unlockedElevatorFloors = [1, 4];

    const raw = serializeSave(world, 'slot_1', '2026-12-01T19:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world.cavern).toEqual(world.cavern);

    const legacyParsed = JSON.parse(raw) as { world: Record<string, unknown> };
    delete legacyParsed.world.cavern;
    const migrated = deserializeSave(JSON.stringify(legacyParsed));
    expect(migrated.world.cavern).toEqual({
      currentFloor: 1,
      deepestFloor: 1,
      unlockedElevatorFloors: [1],
      ladderDownRevealed: false,
    });
  });

  it('round-trips barn ranching state and defaults missing barn in legacy saves', () => {
    const world = createInitialWorldState(919);
    world.barn.built = true;
    world.barn.hayInTrough = 6;
    world.barn.collectedGoods = [
      { itemId: 'wool', count: 1, quality: 0 },
      { itemId: 'goat_milk', count: 1, quality: 1 },
    ];
    world.barn.animals = [
      {
        id: 'barn_1',
        species: 'sheep',
        name: 'Bramble',
        hearts: 2,
        friendshipPoints: 240,
        pettedToday: true,
        fedToday: true,
        daysSinceProduce: 1,
        x: 5.1,
        y: 22.3,
      },
      {
        id: 'barn_2',
        species: 'goat',
        name: 'Clover',
        hearts: 4,
        friendshipPoints: 420,
        pettedToday: false,
        fedToday: true,
        daysSinceProduce: 0,
        x: 6.8,
        y: 22.7,
      },
    ];

    const raw = serializeSave(world, 'slot_1', '2026-12-01T20:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world.barn).toEqual(world.barn);

    const legacyParsed = JSON.parse(raw) as { world: Record<string, unknown> };
    delete legacyParsed.world.barn;
    const migrated = deserializeSave(JSON.stringify(legacyParsed));
    expect(migrated.world.barn).toEqual({
      built: false,
      hayInTrough: 0,
      collectedGoods: [],
      animals: [],
    });
  });

  it('round-trips tile.fertilized and auto_collector inventory while staying backward compatible when fertilized is omitted', () => {
    const world = createInitialWorldState(920);
    const tile = getTile(world.zones.homestead, 14, 14)!;
    delete tile.obstacle;
    delete tile.placeable;
    tile.ground = 'grass';
    tile.tilled = true;
    tile.fertilized = true;

    const collectorTile = getTile(world.zones.homestead, 15, 14)!;
    delete collectorTile.obstacle;
    collectorTile.ground = 'grass';
    collectorTile.tilled = false;
    collectorTile.placeable = {
      id: 'auto_collector',
      inventory: [
        { itemId: 'egg', count: 3, quality: 1 },
        { itemId: 'goat_milk', count: 2, quality: 0 },
      ],
    };

    const raw = serializeSave(world, 'slot_1', '2026-12-01T21:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(getTile(restored.world.zones.homestead, 14, 14)?.fertilized).toBe(true);
    expect(getTile(restored.world.zones.homestead, 15, 14)?.placeable).toEqual({
      id: 'auto_collector',
      inventory: [
        { itemId: 'egg', count: 3, quality: 1 },
        { itemId: 'goat_milk', count: 2, quality: 0 },
      ],
    });

    const parsed = JSON.parse(raw) as {
      world: { zones: { homestead: { tiles: Array<Record<string, unknown>> } } };
    };
    const rawTile = parsed.world.zones.homestead.tiles[14 * world.zones.homestead.width + 14]!;
    delete rawTile.fertilized;
    const migrated = deserializeSave(JSON.stringify(parsed));
    expect(getTile(migrated.world.zones.homestead, 14, 14)?.fertilized).toBeUndefined();

    rawTile.fertilized = 'yes';
    expect(() => deserializeSave(JSON.stringify(parsed))).toThrow(SaveValidationError);
  });

  it('round-trips mastery tracking fields and upgrades legacy v1.3.0 saves without mastery fields', () => {
    const world = createInitialWorldState(921);
    world.claimedMasteryPillars = ['farming', 'fishing'];
    world.totalCropsHarvested = 45;
    world.totalFishCaught = 14;
    world.totalGoldEarned = 3250;

    const raw = serializeSave(world, 'slot_1', '2026-12-01T22:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world.claimedMasteryPillars).toEqual(['farming', 'fishing']);
    expect(restored.world.totalCropsHarvested).toBe(45);
    expect(restored.world.totalFishCaught).toBe(14);
    expect(restored.world.totalGoldEarned).toBe(3250);
    expect(restored.world).toEqual(world);

    const legacyParsed = JSON.parse(raw) as { world: Record<string, unknown> };
    delete legacyParsed.world.claimedMasteryPillars;
    delete legacyParsed.world.totalCropsHarvested;
    delete legacyParsed.world.totalFishCaught;
    delete legacyParsed.world.totalGoldEarned;

    const migrated = deserializeSave(JSON.stringify(legacyParsed));
    expect(migrated.world.claimedMasteryPillars).toEqual([]);
    expect(migrated.world.totalCropsHarvested).toBe(0);
    expect(migrated.world.totalFishCaught).toBe(0);
    expect(migrated.world.totalGoldEarned).toBe(0);

    legacyParsed.world.claimedMasteryPillars = ['not_a_pillar'];
    expect(() => deserializeSave(JSON.stringify(legacyParsed))).toThrow(SaveValidationError);

    legacyParsed.world.claimedMasteryPillars = [];
    legacyParsed.world.totalGoldEarned = -1;
    expect(() => deserializeSave(JSON.stringify(legacyParsed))).toThrow(SaveValidationError);
  });
});

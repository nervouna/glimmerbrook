import { describe, expect, it } from 'vitest';
import { GARDEN_DESIGNS, GARDEN_TINTS, type GardenPiece } from '../content/garden';
import { getItemDef, ITEM_LIST } from '../content/items';
import { DICTIONARIES } from '../i18n';
import { interactPlaceableAt, pickupEmptyPlaceable, placeCraftableOnTile } from '../sim/crafting';
import { refreshTimedWorldDiscoveries } from '../sim/curios';
import { sleepAndAdvanceDay } from '../sim/economy';
import { harvestCropOnTile, plantSeedOnTile } from '../sim/farming';
import { GardenEdits, gardenProgress, gardenSiteIssue } from '../sim/garden';
import { createInitialWorldState, ensureZone, getTile, isWalkable } from '../sim/grid';
import { deserializeSave, SaveValidationError, serializeSave } from '../sim/save';
import type { TileState, WorldState } from '../sim/state';
import { estimateToolActionStaminaCost, useToolOnFootprint } from '../sim/tools';

const bath: GardenPiece = { design: 'birdbath', tint: 'brook', rotation: 0 };
const seat: GardenPiece = { design: 'log_seat', tint: 'honey', rotation: 2 };

function at(world: WorldState, x = 17, y = 9) {
  return getTile(world.zones.homestead, x, y)!;
}

function reload(world: WorldState) {
  return deserializeSave(serializeSave(world, 'valley')).world;
}

describe('Wildsong furnishings', () => {
  it('offers every named style on the first morning without an item definition', () => {
    expect(GARDEN_DESIGNS).toEqual([
      'birdbath', 'bell_arch', 'berry_basket', 'trellis', 'moss_lantern', 'log_seat', 'reed_harp', 'quilt',
    ]);
    expect(new Set(GARDEN_TINTS).size).toBe(3);
    const world = createInitialWorldState();
    const edits = new GardenEdits(world);
    for (const design of GARDEN_DESIGNS) {
      expect(getItemDef(design)).toBeUndefined();
      for (const tint of GARDEN_TINTS) {
        for (const rotation of [0, 1, 2, 3] as const) {
          const piece = { design, tint, rotation };
          const result = edits.apply(world, 17, 9, piece);
          expect(result.events).toEqual([{ type: 'GARDEN_CHANGED', zone: 'homestead', x: 17, y: 9, piece }]);
          expect(at(world).placeable?.garden).toEqual(piece);
          expect(isWalkable(world.zones.homestead, 17, 9)).toBe(true);
        }
      }
      for (const locale of ['zh-CN', 'en'] as const) {
        expect(DICTIONARIES[locale].garden.designs[design]).toBeTruthy();
        expect(DICTIONARIES[locale].letter.body2).toContain('B');
      }
    }
    expect(gardenProgress(world)).toMatchObject({ used: 1, capacity: 6 });
    expect(world.player.inventory).toEqual(createInitialWorldState().player.inventory);
    expect(world.worldDrops).toEqual([]);
  });

  it('grows from six to 24 through harvests, unique discoveries and restoration', () => {
    const world = createInitialWorldState();
    expect(gardenProgress(world)).toEqual({
      used: 0, capacity: 6, next: { goal: 'harvest', current: 0, threshold: 1 },
    });
    at(world).crop = { id: 'turnip', growthDays: 3, regrowCountdown: 0, harvestable: true };
    expect(harvestCropOnTile(world, 17, 9).changed).toBe(true);
    world.discoveredItems.push('turnip', 'unknown', 'toString', 'turnip', 'turnip');
    expect(gardenProgress(world)).toMatchObject({
      capacity: 9, next: { goal: 'discover', current: 1, threshold: 5 },
    });
    world.discoveredItems = ['wood', 'turnip', 'stone', 'fiber', 'egg'];
    expect(gardenProgress(world).capacity).toBe(12);
    world.restorationStage = 1;
    expect(gardenProgress(world).capacity).toBe(15);
    world.totalCropsHarvested = 12;
    expect(gardenProgress(world).capacity).toBe(18);
    world.discoveredItems = ITEM_LIST.slice(0, 20).map((item) => item.id);
    expect(gardenProgress(world).capacity).toBe(21);
    world.restorationStage = 4;
    expect(gardenProgress(world)).toEqual({ capacity: 24, used: 0, next: null });
    const edits = new GardenEdits(world);
    let count = 0;
    for (let x = 3; x < 33; x++) {
      for (let y = 8; y < 24; y++) {
        if (edits.apply(world, x, y, bath).changed) count++;
      }
    }
    expect(count).toBe(24);
    expect(reload(world)).toEqual(world);
  });

  it('rejects protected ground, portals and all prop footprints even when walkable', () => {
    const world = createInitialWorldState();
    const edits = new GardenEdits(world);
    for (const [x, y] of [
      [-1, 9], [36, 9], [1.5, 9], [17, 7], [27, 16], [28, 16], [35, 13], [34, 13],
      [7, 8], [6, 7], [25, 16], [28, 19], [16, 28], [4, 21], [7, 21], [7, 13], [5, 14],
    ] as const) {
      expect(gardenSiteIssue(world.zones.homestead, x, y), [x, y].join(',')).toBeTruthy();
      expect(edits.apply(world, x, y, bath).changed).toBe(false);
    }
    world.activeZone = 'riverbank';
    ensureZone(world, 'riverbank');
    expect(edits.apply(world, 17, 9, bath).changed).toBe(false);
    expect(gardenProgress(world).used).toBe(0);
  });

  it('rechecks occupancy on stamp and import, including every non-garden tile layer', () => {
    const conflicts: Partial<TileState>[] = [
      { ground: 'stone' }, { ground: 'water' }, { ground: 'wood' }, { ground: 'bridge' },
      { tilled: true }, { watered: true }, { fertilized: true }, { elevation: 1 },
      { obstacle: { kind: 'weed', hp: 1 } }, { forage: { itemId: 'spring_berry', quality: 0 } },
      { digSpot: { kind: 'sparkle_soil', itemId: 'clay' } },
      { crop: { id: 'turnip', growthDays: 0, harvestable: false, regrowCountdown: 0 } },
    ];
    for (const conflict of conflicts) {
      const world = createInitialWorldState();
      const edits = new GardenEdits(world);
      Object.assign(at(world), conflict);
      expect(edits.apply(world, 17, 9, seat).changed).toBe(false);
      at(world).placeable = { id: 'garden', garden: seat };
      expect(() => reload(world)).toThrow(SaveValidationError);
    }
  });
});

describe('Garden edit isolation', () => {
  it('undoes successive restyles and removals without rolling back farming or another slot', () => {
    const world = createInitialWorldState();
    const history = new GardenEdits(world);
    expect(history.apply(world, 17, 9, bath).changed).toBe(true);
    expect(history.apply(world, 17, 9, bath).changed).toBe(false);
    const other = reload(world);
    const otherEdits = new GardenEdits(other);
    expect(otherEdits.apply(other, 17, 9, seat).changed).toBe(true);
    expect(history.undo(other).changed).toBe(false);
    expect(history.apply(other, 17, 9, bath).changed).toBe(false);
    expect(at(other).placeable?.garden).toEqual(seat);
    expect(history.apply(world, 17, 9, seat).changed).toBe(true);
    expect(useToolOnFootprint(world, 16, 8).changed).toBe(true);
    const player = structuredClone(world.player);
    expect(history.apply(world, 17, 9, null).changed).toBe(true);
    for (const expected of [seat, bath, undefined]) {
      expect(history.undo(world).changed).toBe(true);
      expect(at(world).placeable?.garden).toEqual(expected);
    }
    expect(history.canUndo).toBe(false);
    expect(at(world, 16, 8).tilled).toBe(true);
    expect(world.player).toEqual(player);
    expect(world.worldDrops).toEqual([]);
  });

  it('never stomps a new chest, tilled soil, or a later garden edit on undo', () => {
    for (const replacement of ['chest', 'soil', 'garden']) {
      const world = createInitialWorldState();
      const edits = new GardenEdits(world);
      edits.apply(world, 17, 9, bath);
      edits.apply(world, 17, 9, null);
      if (replacement === 'chest') {
        world.player.inventory[0] = { itemId: 'chest', count: 1, quality: 0 };
        expect(placeCraftableOnTile(world, 17, 9).changed).toBe(true);
      } else if (replacement === 'soil') {
        expect(useToolOnFootprint(world, 17, 9).changed).toBe(true);
      } else {
        expect(new GardenEdits(world).apply(world, 17, 9, seat).changed).toBe(true);
      }
      const before = structuredClone(world);
      expect(edits.undo(world).changed).toBe(false);
      if (replacement !== 'garden') {
        expect(edits.apply(world, 17, 9, bath).changed).toBe(false);
        expect(edits.apply(world, 17, 9, null).changed).toBe(false);
      }
      expect(world).toEqual(before);
    }
  });

  it('permits full-capacity restyles but refuses overflow even via stale undo or import', () => {
    const world = createInitialWorldState();
    const edits = new GardenEdits(world);
    for (let y = 9; y < 15; y++) expect(edits.apply(world, 17, y, bath).changed).toBe(true);
    expect(edits.apply(world, 17, 15, seat).changed).toBe(false);
    expect(edits.apply(world, 17, 9, seat).changed).toBe(true);
    expect(edits.undo(world).changed).toBe(true);
    expect(edits.apply(world, 17, 9, null).changed).toBe(true);
    expect(new GardenEdits(world).apply(world, 17, 15, seat).changed).toBe(true);
    expect(edits.undo(world).changed).toBe(false);
    expect(gardenProgress(reload(world)).used).toBe(6);
    at(world).placeable = { id: 'garden', garden: bath };
    expect(() => reload(world)).toThrow(SaveValidationError);
  });

  it('keeps tools, pickups, seeds, and ordinary construction out of the garden', () => {
    const world = createInitialWorldState();
    expect(new GardenEdits(world).apply(world, 17, 9, bath).changed).toBe(true);
    const hint = { changed: false, events: [], toastKey: 'garden.editHint' };
    world.player.inventory[8] = { itemId: 'fence', count: 1, quality: 0 };
    const before = structuredClone(world);
    for (let i = 0; i < 7; i++) {
      world.player.selectedSlot = i;
      expect(estimateToolActionStaminaCost(world, 17, 9)).toBe(0);
      expect(useToolOnFootprint(world, 17, 9)).toEqual(hint);
    }
    world.player.selectedSlot = 7;
    expect(plantSeedOnTile(world, 17, 9)).toEqual(hint);
    world.player.selectedSlot = 8;
    expect(placeCraftableOnTile(world, 17, 9)).toEqual(hint);
    expect(pickupEmptyPlaceable(world, 17, 9)).toEqual(hint);
    expect(interactPlaceableAt(world, 17, 9)).toEqual(hint);
    world.player.selectedSlot = 0;
    expect(world).toEqual(before);
    world.player.toolTiers.hoe = 2;
    expect(useToolOnFootprint(world, 17, 8).changed).toBe(true);
    expect(at(world).tilled).toBe(false);
  });

  it('survives v1 legacy, mid-day and sleep saves, timed spawns and day changes', () => {
    const world = createInitialWorldState();
    const legacy = deserializeSave(serializeSave(world, 'legacy'));
    expect(legacy.schemaVersion).toBe(1);
    expect(legacy.world).toEqual(world);
    const edits = new GardenEdits(world);
    for (let x = 10; x < 16; x++) {
      const tile = at(world, x, 18);
      delete tile.obstacle;
      delete tile.forage;
      expect(edits.apply(world, x, 18, seat).changed).toBe(true);
    }
    expect(reload(world)).toEqual(world);
    for (let i = 0; i < 15; i++) {
      world.calendar.minuteOfDay = 1250;
      refreshTimedWorldDiscoveries(world);
      sleepAndAdvanceDay(world);
      expect(reload(world)).toEqual(world);
      world.activeZone = 'homestead';
      expect(edits.undo(world).changed).toBe(false);
      for (let x = 10; x < 16; x++) {
        expect(at(world, x, 18).placeable?.garden).toEqual(seat);
        expect(gardenSiteIssue(world.zones.homestead, x, 18)).toBeNull();
      }
    }
  });

  it('rejects malformed styles, mixed records and placements outside safe homestead land', () => {
    const invalid = [
      { id: 'garden' }, { id: 'garden', garden: null },
      { id: 'garden', garden: { ...bath, tint: 'prototype' } },
      { id: 'garden', garden: { ...bath, design: 'furnace' } },
      { id: 'garden', garden: { ...bath, rotation: 4 } },
      { id: 'garden', garden: { ...bath, rotation: 1.1 } },
      { id: 'garden', garden: { ...bath, rotation: '1' } },
      { id: 'garden', garden: { ...bath, inventory: [] } },
      { id: 'garden', garden: bath, inventory: [] },
      { id: 'garden', garden: bath, processing: {} },
      { id: 'chest', garden: bath },
    ];
    for (const bad of invalid) {
      const world = createInitialWorldState();
      Object.assign(at(world), { placeable: bad });
      expect(() => reload(world)).toThrow(SaveValidationError);
    }
    const world = createInitialWorldState();
    const spot = getTile(ensureZone(world, 'riverbank'), 3, 10)!;
    spot.placeable = { id: 'garden', garden: bath };
    expect(() => reload(world)).toThrow(SaveValidationError);
    delete spot.placeable;
    at(world, 28, 16).placeable = { id: 'garden', garden: bath };
    expect(() => reload(world)).toThrow(SaveValidationError);
  });
});

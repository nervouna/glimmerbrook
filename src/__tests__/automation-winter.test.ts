import { describe, expect, it } from 'vitest';
import pkg from '../../package.json';
import { ALMANAC_BY_CATEGORY, ALMANAC_ENTRIES } from '../content/almanac';
import { ITEMS, getItemDef } from '../content/items';
import { CRAFTING_RECIPES, RECIPES_BY_ID } from '../content/recipes';
import { QA_PRESETS, parseQAQueryParams } from '../game/qaConfig';
import { CropBatchRenderer } from '../render/CropMeshes';
import { LightingController } from '../render/LightingController';
import { PixelTextures } from '../render/PixelTextures';
import { PlaceableRenderer } from '../render/PlaceableRenderer';
import { addChickenToCoop, buildCoop } from '../sim/animals';
import { addBarnAnimal, buildBarn } from '../sim/barn';
import {
  CHEST_CAPACITY,
  applyMorningSprinklers,
  craftRecipe,
  depositToChest,
  interactPlaceableAt,
  placeCraftableOnTile,
  runAutoCollectorsDaily,
  withdrawFromChest,
} from '../sim/crafting';
import { sleepAndAdvanceDay } from '../sim/economy';
import {
  advanceCropsForNewDay,
  applyRichCompost,
  harvestCropOnTile,
  isTileWarmedByBrazier,
  plantSeedOnTile,
} from '../sim/farming';
import { createInitialWorldState, getTile } from '../sim/grid';
import { addItemToInventory, selectHotbarSlot } from '../sim/inventory';
import { deserializeSave, serializeSave } from '../sim/save';
import { createCalendarState } from '../sim/time';
import { useToolOnFootprint } from '../sim/tools';

function clearFarmPlot(
  world: ReturnType<typeof createInitialWorldState>,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  tilled = true,
) {
  const zone = world.zones.homestead;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const tile = getTile(zone, x, y)!;
      delete tile.obstacle;
      delete tile.placeable;
      delete tile.crop;
      delete tile.forage;
      delete tile.fertilized;
      tile.ground = 'grass';
      tile.tilled = tilled;
      tile.watered = false;
    }
  }
}

describe('M10-C: Glimmer Automation, Winter Brazier, Rich Compost & v1.3.0', () => {
  it('registers all 4 new craftables and crafts them including 4x Rich Compost', () => {
    expect(getItemDef('sprinkler_glimmer')).toMatchObject({
      category: 'placeable',
      sellPrice: 260,
    });
    expect(getItemDef('auto_collector')).toMatchObject({
      category: 'placeable',
      sellPrice: 420,
    });
    expect(getItemDef('winter_brazier')).toMatchObject({
      category: 'placeable',
      sellPrice: 220,
    });
    expect(getItemDef('rich_compost')).toMatchObject({
      category: 'resource',
      sellPrice: 25,
      stackable: true,
      maxStack: 99,
    });

    expect(CRAFTING_RECIPES).toHaveLength(19);
    expect(RECIPES_BY_ID.rich_compost.outputCount).toBe(4);
    expect(ALMANAC_BY_CATEGORY.forage_minerals).toHaveLength(35);
    expect(ALMANAC_ENTRIES).toHaveLength(96);
    expect(pkg.version).toBe('2.0.0');

    const world = createInitialWorldState(1024);
    addItemToInventory(world.player.inventory, 'glimmer_bar', 10, 0);
    addItemToInventory(world.player.inventory, 'gold_bar', 10, 0);
    addItemToInventory(world.player.inventory, 'hardwood', 30, 0);
    addItemToInventory(world.player.inventory, 'stone', 20, 0);
    addItemToInventory(world.player.inventory, 'coal', 20, 0);
    addItemToInventory(world.player.inventory, 'fiber', 20, 0);
    addItemToInventory(world.player.inventory, 'quartz_crystal', 5, 0);

    expect(craftRecipe(world, 'sprinkler_glimmer').changed).toBe(true);
    expect(craftRecipe(world, 'auto_collector').changed).toBe(true);
    expect(craftRecipe(world, 'winter_brazier').changed).toBe(true);
    expect(craftRecipe(world, 'rich_compost').changed).toBe(true);

    const compostStack = world.player.inventory.find((s) => s?.itemId === 'rich_compost');
    expect(compostStack?.count).toBe(4);
  });

  it('waters all 24 tiles in a 5x5 grid with sprinkler_glimmer and boosts Star chance by +8%', () => {
    const world = createInitialWorldState(4096);
    const zone = world.zones.homestead;
    clearFarmPlot(world, 10, 11, 18, 19, true);

    const center = getTile(zone, 14, 15)!;
    center.tilled = false;
    center.placeable = { id: 'sprinkler_glimmer' };

    applyMorningSprinklers(world);

    let wateredCount = 0;
    for (let y = 11; y <= 19; y += 1) {
      for (let x = 10; x <= 18; x += 1) {
        if (x === 14 && y === 15) continue;
        const dist = Math.max(Math.abs(x - 14), Math.abs(y - 15));
        const tile = getTile(zone, x, y)!;
        if (dist <= 2) {
          expect(tile.watered, `tile (${x},${y}) within 5x5 should be watered`).toBe(true);
          wateredCount += 1;
        } else {
          expect(tile.watered, `tile (${x},${y}) outside 5x5 should stay dry`).toBe(false);
        }
      }
    }
    expect(wateredCount).toBe(24);

    // Measure Star harvest odds with vs without sprinkler_glimmer across 200 trials
    const measureStarHits = (withGlimmer: boolean): number => {
      const testWorld = createInitialWorldState(777);
      const testZone = testWorld.zones.homestead;
      clearFarmPlot(testWorld, 12, 13, 16, 17, true);
      if (withGlimmer) {
        const sTile = getTile(testZone, 14, 15)!;
        sTile.tilled = false;
        sTile.placeable = { id: 'sprinkler_glimmer' };
      }
      testWorld.player.x = 12;
      testWorld.player.y = 13;
      testWorld.player.subX = 12.5;
      testWorld.player.subY = 13.5;

      let stars = 0;
      for (let d = 1; d <= 200; d += 1) {
        testWorld.calendar.totalDay = d;
        const target = getTile(testZone, 12, 13)!;
        target.crop = { id: 'turnip', growthDays: 3, harvestable: true, regrowCountdown: 0 };
        const res = harvestCropOnTile(testWorld, 12, 13);
        const ev = res.events.find((e) => e.type === 'CROP_HARVESTED');
        if (ev?.type === 'CROP_HARVESTED' && ev.quality === 1) {
          stars += 1;
        }
        testWorld.player.inventory = testWorld.player.inventory.map((s, idx) => (idx < 7 ? s : null));
      }
      return stars;
    };

    const baseStars = measureStarHits(false);
    const glimmerStars = measureStarHits(true);
    expect(glimmerStars).toBeGreaterThan(baseStars);
  });

  it('protects 5x5 crops with winter_brazier for out-of-season planting and across winter & season rollover', () => {
    const world = createInitialWorldState(2025);
    const zone = world.zones.homestead;
    clearFarmPlot(world, 10, 11, 18, 19, true);

    const brazierTile = getTile(zone, 14, 15)!;
    brazierTile.tilled = false;
    brazierTile.placeable = { id: 'winter_brazier' };

    expect(isTileWarmedByBrazier(zone, 12, 13)).toBe(true);
    expect(isTileWarmedByBrazier(zone, 16, 17)).toBe(true);
    expect(isTileWarmedByBrazier(zone, 11, 15)).toBe(false);
    expect(isTileWarmedByBrazier(zone, 17, 15)).toBe(false);

    world.calendar = createCalendarState(1, 'winter', 3, 420);
    world.weather = 'sunny';
    world.tomorrowWeather = 'sunny';
    world.player.x = 12;
    world.player.y = 14;
    world.player.subX = 12.5;
    world.player.subY = 14.5;

    addItemToInventory(world.player.inventory, 'seed_sunburst_melon', 4, 0);
    const melonSlot = world.player.inventory.findIndex((s) => s?.itemId === 'seed_sunburst_melon');
    selectHotbarSlot(world.player, melonSlot);

    // Inside 5x5 brazier warmth: out-of-season planting succeeds in Winter
    const insidePlant = plantSeedOnTile(world, 12, 13);
    expect(insidePlant.changed).toBe(true);
    expect(getTile(zone, 12, 13)?.crop?.id).toBe('sunburst_melon');

    // Outside 5x5 brazier warmth: out-of-season planting still fails
    const outsidePlant = plantSeedOnTile(world, 11, 15);
    expect(outsidePlant.changed).toBe(false);
    expect(outsidePlant.toastKey).toBe('toasts.wrongSeason');

    // Place an unprotected summer crop outside the radius to verify withering
    const unprotectedTile = getTile(zone, 11, 15)!;
    unprotectedTile.crop = { id: 'sunburst_melon', growthDays: 2, harvestable: false, regrowCountdown: 0 };
    unprotectedTile.watered = true;

    const protectedTile = getTile(zone, 12, 13)!;
    for (let d = 0; d < 6; d += 1) {
      protectedTile.watered = true;
      sleepAndAdvanceDay(world, false);
    }

    expect(protectedTile.crop?.withered).not.toBe(true);
    expect(protectedTile.crop?.harvestable).toBe(true);
    expect(unprotectedTile.crop?.withered).toBe(true);

    // Season rollover from Winter Day 14 -> Spring Day 1 also preserves warmed summer crop
    world.calendar = createCalendarState(1, 'winter', 14, 600);
    const strawberryTile = getTile(zone, 16, 17)!;
    strawberryTile.crop = { id: 'sunburst_melon', growthDays: 5, harvestable: false, regrowCountdown: 0 };
    strawberryTile.watered = true;

    const outsideRolloverTile = getTile(zone, 17, 17)!;
    outsideRolloverTile.crop = { id: 'starlight_root', growthDays: 3, harvestable: false, regrowCountdown: 0 };
    outsideRolloverTile.watered = true;

    const rolloverEvents = advanceCropsForNewDay(world, 'spring', 'sunny');
    expect(strawberryTile.crop?.withered).not.toBe(true);
    expect(strawberryTile.crop?.harvestable).toBe(true);
    expect(outsideRolloverTile.crop?.withered).toBe(true);
    expect(
      rolloverEvents.some(
        (e) => e.type === 'CROP_WITHERED' && e.x === 17 && e.y === 17 && e.cropId === 'starlight_root',
      ),
    ).toBe(true);
  });

  it('fertilizes tilled soil with rich_compost, boosts Star odds +20%, clears appropriately, and round-trips in save', () => {
    const world = createInitialWorldState(3030);
    const zone = world.zones.homestead;
    clearFarmPlot(world, 14, 13, 17, 16, true);
    getTile(zone, 16, 14)!.tilled = false;

    world.player.x = 15;
    world.player.y = 14;
    world.player.subX = 15.5;
    world.player.subY = 14.5;

    addItemToInventory(world.player.inventory, 'rich_compost', 4, 0);
    const compostSlot = world.player.inventory.findIndex((s) => s?.itemId === 'rich_compost');
    selectHotbarSlot(world.player, compostSlot);

    // Cannot fertilize untilled tile
    const untilledRes = applyRichCompost(world, 16, 14);
    expect(untilledRes.changed).toBe(false);

    // Can fertilize empty tilled tile
    const fertEmpty = applyRichCompost(world, 15, 13);
    expect(fertEmpty.changed).toBe(true);
    expect(getTile(zone, 15, 13)?.fertilized).toBe(true);
    expect(fertEmpty.events).toEqual([{ type: 'TILE_FERTILIZED', zone: 'homestead', x: 15, y: 13 }]);
    expect(world.player.inventory[compostSlot]?.count).toBe(3);

    // Cannot fertilize an already fertilized tile
    const doubleFert = applyRichCompost(world, 15, 13);
    expect(doubleFert.changed).toBe(false);

    // Can fertilize a tilled tile that already has a growing crop
    const growingTile = getTile(zone, 16, 15)!;
    growingTile.crop = { id: 'strawberry', growthDays: 2, harvestable: false, regrowCountdown: 0 };
    const fertCrop = applyRichCompost(world, 16, 15);
    expect(fertCrop.changed).toBe(true);
    expect(growingTile.fertilized).toBe(true);

    // Save round-trip preserves fertilized and keeps omitted fertilized backward-compatible
    const rawSave = serializeSave(world, 'slot-1', '2026-12-01T12:00:00.000Z');
    const restored = deserializeSave(rawSave);
    expect(getTile(restored.world.zones.homestead, 15, 13)?.fertilized).toBe(true);
    expect(getTile(restored.world.zones.homestead, 16, 15)?.fertilized).toBe(true);
    expect(getTile(restored.world.zones.homestead, 14, 13)?.fertilized).toBeUndefined();

    // Regrowing harvest keeps fertilized; non-regrowing harvest clears fertilized
    growingTile.crop.harvestable = true;
    harvestCropOnTile(world, 16, 15);
    expect(growingTile.fertilized).toBe(true);

    getTile(zone, 15, 13)!.crop = { id: 'turnip', growthDays: 3, harvestable: true, regrowCountdown: 0 };
    harvestCropOnTile(world, 15, 13);
    expect(getTile(zone, 15, 13)?.fertilized).toBeUndefined();

    // Untilling with pickaxe clears fertilized
    const untillTile = getTile(zone, 14, 14)!;
    applyRichCompost(world, 14, 14);
    expect(untillTile.fertilized).toBe(true);
    selectHotbarSlot(world.player, 3);
    const pickRes = useToolOnFootprint(world, 14, 14, false);
    expect(pickRes.changed).toBe(true);
    expect(untillTile.tilled).toBe(false);
    expect(untillTile.fertilized).toBeUndefined();

    // +20% Star bonus verification over 200 trials
    const measureFertStars = (fertilized: boolean): number => {
      const w = createInitialWorldState(888);
      clearFarmPlot(w, 14, 14, 16, 16, true);
      w.player.x = 14;
      w.player.y = 14;
      w.player.subX = 14.5;
      w.player.subY = 14.5;
      let stars = 0;
      for (let d = 1; d <= 200; d += 1) {
        w.calendar.totalDay = d;
        const t = getTile(w.zones.homestead, 15, 14)!;
        t.fertilized = fertilized;
        t.crop = { id: 'turnip', growthDays: 3, harvestable: true, regrowCountdown: 0 };
        const res = harvestCropOnTile(w, 15, 14);
        const ev = res.events.find((e) => e.type === 'CROP_HARVESTED');
        if (ev?.type === 'CROP_HARVESTED' && ev.quality === 1) {
          stars += 1;
        }
        w.player.inventory = w.player.inventory.map((s, idx) => (idx < 7 ? s : null));
      }
      return stars;
    };

    const unfertStars = measureFertStars(false);
    const fertStars = measureFertStars(true);
    expect(fertStars - unfertStars).toBeGreaterThanOrEqual(20);
  });

  it('gathers Coop eggs and Barn milk/wool into auto_collector on morning advance and preserves overflow safely', () => {
    const world = createInitialWorldState(5150);
    const zone = world.zones.homestead;
    clearFarmPlot(world, 9, 16, 11, 18, false);

    world.player.x = 9;
    world.player.y = 15;
    world.player.subX = 9.5;
    world.player.subY = 15.5;
    addItemToInventory(world.player.inventory, 'auto_collector', 1, 0);
    const slot = world.player.inventory.findIndex((s) => s?.itemId === 'auto_collector');
    selectHotbarSlot(world.player, slot);

    const placed = placeCraftableOnTile(world, 9, 16);
    expect(placed.changed).toBe(true);
    const collectorTile = getTile(zone, 9, 16)!;
    expect(collectorTile.placeable?.id).toBe('auto_collector');
    expect(collectorTile.placeable?.inventory).toEqual([]);

    const openRes = interactPlaceableAt(world, 9, 16);
    expect(openRes.openChest).toEqual({ zone: 'homestead', x: 9, y: 16 });

    buildCoop(world);
    addChickenToCoop(world, 'golden', 'Buttercup');
    world.coop.chickens[1]!.hearts = 4;
    world.coop.chickens[1]!.friendshipPoints = 420;

    buildBarn(world);
    addBarnAnimal(world, 'goat', 'Clover');

    world.tomorrowWeather = 'sunny';
    const sleepRes = sleepAndAdvanceDay(world, false);
    const autoEv = sleepRes.events.find((e) => e.type === 'AUTO_COLLECTED');
    expect(autoEv).toBeDefined();
    expect(autoEv?.type === 'AUTO_COLLECTED' && autoEv.itemCount).toBeGreaterThanOrEqual(3);
    expect(world.coop.nestEggs).toHaveLength(0);
    expect(world.barn.collectedGoods).toHaveLength(0);
    expect(collectorTile.placeable!.inventory!.length).toBeGreaterThanOrEqual(2);

    // Withdraw and deposit via ChestModal actions cleanly
    const wdr = withdrawFromChest(world, 'homestead', 9, 16, 0, 1);
    expect(wdr.changed).toBe(true);
    const bagSlot = world.player.inventory.findIndex((s, i) => i >= 7 && s !== null);
    expect(bagSlot).toBeGreaterThanOrEqual(7);
    const dep = depositToChest(world, 'homestead', 9, 16, bagSlot, 1);
    expect(dep.changed).toBe(true);

    // Fill all 24 slots of auto_collector with non-matching items to verify overflow safety
    collectorTile.placeable!.inventory = Array.from({ length: CHEST_CAPACITY }, () => ({
      itemId: 'wood',
      count: 99,
      quality: 0 as const,
    }));
    world.coop.nestEggs = [{ itemId: 'egg', count: 2, quality: 0 }];
    world.barn.collectedGoods = [{ itemId: 'goat_milk', count: 1, quality: 1 }];

    const overflowEvents = runAutoCollectorsDaily(world);
    expect(overflowEvents).toHaveLength(0);
    expect(world.coop.nestEggs).toEqual([{ itemId: 'egg', count: 2, quality: 0 }]);
    expect(world.barn.collectedGoods).toEqual([{ itemId: 'goat_milk', count: 1, quality: 1 }]);
  });

  it('renders 3D meshes, winter_brazier point lights, fertilized flecks, and winter_automation preset cleanly', () => {
    expect(QA_PRESETS.winter_automation).toBeDefined();
    expect(QA_PRESETS.winter_automation.season).toBe('winter');
    expect(parseQAQueryParams('?qa=1&preset=winter_automation').preset).toBe('winter_automation');
    expect(ITEMS.sprinkler_glimmer).toBeDefined();

    const world = createInitialWorldState(1024);
    const zone = world.zones.homestead;
    clearFarmPlot(world, 11, 12, 16, 17, true);
    getTile(zone, 12, 13)!.fertilized = true;
    getTile(zone, 13, 13)!.fertilized = true;
    getTile(zone, 13, 14)!.tilled = false;
    getTile(zone, 13, 14)!.placeable = { id: 'sprinkler_glimmer' };
    getTile(zone, 12, 14)!.tilled = false;
    getTile(zone, 12, 14)!.placeable = { id: 'winter_brazier' };
    getTile(zone, 11, 15)!.tilled = false;
    getTile(zone, 11, 15)!.placeable = {
      id: 'auto_collector',
      inventory: [{ itemId: 'goat_milk', count: 2, quality: 1 }],
    };

    const textures = new PixelTextures();
    const lighting = new LightingController();
    const placeableRenderer = new PlaceableRenderer(lighting.sharedUniforms);
    const cropRenderer = new CropBatchRenderer(lighting.sharedUniforms, textures.getSeasonBundle('winter'));

    placeableRenderer.syncFromZone(zone, 'winter', world.calendar.totalMinutes);
    cropRenderer.syncFromZone(zone);

    expect(placeableRenderer.getMeshCount()).toBeLessThanOrEqual(4);
    expect(placeableRenderer.getPointLights().some((l) => l.id?.startsWith('placed_brazier_'))).toBe(
      true,
    );
    expect(cropRenderer.getActiveDrawBucketCount()).toBeGreaterThanOrEqual(2);

    cropRenderer.dispose();
    placeableRenderer.dispose();
    lighting.dispose();
    textures.dispose();
  });
});

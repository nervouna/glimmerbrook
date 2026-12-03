import { describe, expect, it } from 'vitest';
import { CROP_LIST, STAR_PRICE_MULTIPLIER } from '../content/crops';
import { CRITTER_LIST } from '../content/critters';
import { COOKING_RECIPES } from '../content/cooking';
import { CURIO_IDS, NIGHT_FORAGE_ITEMS } from '../content/curios';
import { FISH_LIST } from '../content/fish';
import { ITEMS, getItemDef, getItemSellPrice } from '../content/items';
import { NPC_LIST } from '../content/npcs';
import {
  CHEESE_PRESS_RECIPES,
  CRAFTING_RECIPES,
  FURNACE_RECIPES,
  LOOM_RECIPES,
  MAYO_RECIPES,
  RESTORATION_REQUIREMENTS,
  SMITHY_UPGRADE_COSTS,
  WINDMILL_RECIPES,
  resolvePreserveJarRecipe,
} from '../content/recipes';
import { addChickenToCoop, addHayToTrough, buildCoop, collectNestEggs, petChicken } from '../sim/animals';
import {
  CHEST_CAPACITY,
  craftRecipe,
  depositToChest,
  interactPlaceableAt,
  placeCraftableOnTile,
  setChestColorTag,
  withdrawFromChest,
} from '../sim/crafting';
import { sleepAndAdvanceDay } from '../sim/economy';
import { SEASONAL_FORAGEABLES } from '../sim/foraging';
import { createInitialWorldState, getTile } from '../sim/grid';
import { addItemToInventory, selectHotbarSlot } from '../sim/inventory';
import { deserializeSave, serializeSave } from '../sim/save';
import {
  buyFromMinaStore,
  commissionToolUpgrade,
  getMinaStoreStock,
  getSmithyUpgradeOptions,
  sellInventoryItemToStore,
} from '../sim/shop';
import type { Season } from '../sim/state';
import { useToolOnFootprint } from '../sim/tools';

function buildObtainableItemSet(): Set<string> {
  const obtained = new Set<string>([
    'wood',
    'hardwood',
    'stone',
    'coal',
    'copper_ore',
    'gold_ore',
    'fiber',
    'honey_bun',
    'berry_tart',
    'hay',
    'egg',
    'golden_egg',
    'wool',
    'goat_milk',
    'geode',
    'glimmer_crystal',
    'quartz_crystal',
    'amber_relic',
    'moonstone_gem',
    'glimmer_shard',
  ]);

  for (const crop of CROP_LIST) {
    obtained.add(crop.seedItemId);
    obtained.add(crop.id);
  }
  for (const fish of FISH_LIST) {
    obtained.add(fish.id);
  }
  for (const critter of CRITTER_LIST) {
    obtained.add(critter.id);
  }
  for (const pair of Object.values(SEASONAL_FORAGEABLES)) {
    obtained.add(pair[0]);
    obtained.add(pair[1]);
  }
  for (const curioId of CURIO_IDS) {
    obtained.add(curioId);
  }
  for (const nightItemId of NIGHT_FORAGE_ITEMS) {
    obtained.add(nightItemId);
  }

  let changed = true;
  while (changed) {
    changed = false;

    for (const furnace of FURNACE_RECIPES) {
      if (
        !obtained.has(furnace.outputItemId) &&
        obtained.has(furnace.inputItemId) &&
        obtained.has('coal')
      ) {
        obtained.add(furnace.outputItemId);
        changed = true;
      }
    }

    for (const mayo of MAYO_RECIPES) {
      if (!obtained.has(mayo.outputItemId) && obtained.has(mayo.inputItemId)) {
        obtained.add(mayo.outputItemId);
        changed = true;
      }
    }

    for (const cheese of CHEESE_PRESS_RECIPES) {
      if (!obtained.has(cheese.outputItemId) && obtained.has(cheese.inputItemId)) {
        obtained.add(cheese.outputItemId);
        changed = true;
      }
    }

    for (const loom of LOOM_RECIPES) {
      if (!obtained.has(loom.outputItemId) && obtained.has(loom.inputItemId)) {
        obtained.add(loom.outputItemId);
        changed = true;
      }
    }

    for (const mill of WINDMILL_RECIPES) {
      if (obtained.has(mill.inputItemId)) {
        for (const out of mill.outputs) {
          if (!obtained.has(out.itemId)) {
            obtained.add(out.itemId);
            changed = true;
          }
        }
      }
    }

    for (const itemId of [...obtained]) {
      const preserved = resolvePreserveJarRecipe(itemId);
      if (preserved && !obtained.has(preserved.outputItemId)) {
        obtained.add(preserved.outputItemId);
        changed = true;
      }
    }

    for (const recipe of CRAFTING_RECIPES) {
      const canMake = recipe.ingredients.every((ing) => obtained.has(ing.itemId));
      if (canMake && !obtained.has(recipe.id)) {
        obtained.add(recipe.id);
        changed = true;
      }
    }
  }

  return obtained;
}

describe('economy, recipe, and obtainability integrity', () => {
  it('ensures all 19 craftables, villager loved gifts, Smithy upgrades, and Restoration materials are obtainable', () => {
    expect(CRAFTING_RECIPES).toHaveLength(19);
    const obtainable = buildObtainableItemSet();

    for (const npc of NPC_LIST) {
      for (const giftId of npc.lovedGifts) {
        expect(obtainable.has(giftId), `${npc.id} loved gift ${giftId} unobtainable`).toBe(true);
        expect(getItemDef(giftId), `${giftId} missing item def`).toBeDefined();
      }
      for (const giftId of npc.likedGifts) {
        expect(obtainable.has(giftId), `${npc.id} liked gift ${giftId} unobtainable`).toBe(true);
      }
    }

    for (const recipe of CRAFTING_RECIPES) {
      expect(getItemDef(recipe.id), `craftable ${recipe.id} missing item def`).toBeDefined();
      for (const ing of recipe.ingredients) {
        expect(
          obtainable.has(ing.itemId),
          `recipe ${recipe.id} ingredient ${ing.itemId} unobtainable`,
        ).toBe(true);
      }
    }

    for (const upgrade of SMITHY_UPGRADE_COSTS) {
      expect(
        obtainable.has(upgrade.barItemId),
        `upgrade tier ${upgrade.targetTier} bar ${upgrade.barItemId} unobtainable`,
      ).toBe(true);
    }

    for (const stage of RESTORATION_REQUIREMENTS) {
      for (const itemReq of stage.items) {
        expect(
          obtainable.has(itemReq.itemId),
          `restoration stage ${stage.stage} item ${itemReq.itemId} unobtainable`,
        ).toBe(true);
      }
    }

    expect(ITEMS.artisan_flour).toBeDefined();
    expect(ITEMS.golden_egg).toBeDefined();
    expect(ITEMS.strawberry_jam).toBeDefined();
    expect(ITEMS.starlight_jam).toBeDefined();
    expect(ITEMS.artisan_pickles).toBeDefined();
    expect(obtainable.has('glimmer_bar')).toBe(true);
    expect(ITEMS.glimmer_bar).toBeDefined();
    expect(ITEMS.geode).toBeDefined();
    expect(ITEMS.glimmer_crystal).toBeDefined();
    expect(ITEMS.quartz_crystal).toBeDefined();
    expect(ITEMS.amber_relic).toBeDefined();
    expect(ITEMS.moonstone_gem).toBeDefined();
    expect(ITEMS.glimmer_shard).toBeDefined();

    expect(COOKING_RECIPES).toHaveLength(15);
    for (const recipe of COOKING_RECIPES) {
      expect(getItemDef(recipe.id), `cooked dish ${recipe.id} missing item def`).toBeDefined();
      let rawSum = 0;
      for (const ing of recipe.ingredients) {
        expect(
          obtainable.has(ing.itemId),
          `cooking recipe ${recipe.id} ingredient ${ing.itemId} unobtainable`,
        ).toBe(true);
        rawSum += getItemSellPrice(ing.itemId, 0) * ing.count;
      }
      expect(
        getItemSellPrice(recipe.id, 0),
        `cooking dish ${recipe.id} sellPrice <= raw ingredient sum`,
      ).toBeGreaterThan(rawSum);
    }
  });

  it('guarantees every one of the 14 crops matures in 14 days and profits early & mid-season', () => {
    expect(CROP_LIST).toHaveLength(14);

    for (const crop of CROP_LIST) {
      expect(crop.daysToGrow).toBeLessThanOrEqual(13);

      const computeProfit = (
        plantDay: number,
        horizonDays: number,
      ): { harvests: number; netProfit: number } => {
        const remainingDays = horizonDays - plantDay;
        if (remainingDays < crop.daysToGrow) {
          return { harvests: 0, netProfit: -crop.seedPrice };
        }
        let harvests = 1;
        if (crop.regrowDays && crop.regrowDays > 0) {
          harvests += Math.floor((remainingDays - crop.daysToGrow) / crop.regrowDays);
        }
        const revenue = harvests * crop.yieldCount * crop.sellPrice;
        return { harvests, netProfit: revenue - crop.seedPrice };
      };

      const totalHorizon = crop.seasons.length * 14;
      const early = computeProfit(1, totalHorizon);
      expect(early.harvests, `${crop.id} early harvests`).toBeGreaterThanOrEqual(
        crop.regrowDays ? 2 : 1,
      );
      expect(early.netProfit, `${crop.id} early net profit`).toBeGreaterThan(0);

      // Mid-season planting: Day 6 across full seasonal horizon and Day 5 within any single 14-day season
      const midCarryover = computeProfit(6, totalHorizon);
      expect(midCarryover.harvests, `${crop.id} day-6 horizon harvests`).toBeGreaterThanOrEqual(1);
      expect(midCarryover.netProfit, `${crop.id} day-6 horizon net profit`).toBeGreaterThan(0);

      const midSingleSeason = computeProfit(5, 14);
      expect(midSingleSeason.harvests, `${crop.id} day-5 season harvests`).toBeGreaterThanOrEqual(1);
      expect(midSingleSeason.netProfit, `${crop.id} day-5 season net profit`).toBeGreaterThan(0);

      const preserve = resolvePreserveJarRecipe(crop.id);
      if (preserve) {
        const outValue = getItemSellPrice(preserve.outputItemId, 0) * preserve.outputCount;
        expect(
          outValue,
          `preserve ${crop.id} (${crop.sellPrice}g) -> ${preserve.outputItemId}x${preserve.outputCount} (${outValue}g)`,
        ).toBeGreaterThan(crop.sellPrice);
      }
    }

    expect(getItemSellPrice('artisan_mayo', 0)).toBeGreaterThan(getItemSellPrice('egg', 0));
    expect(getItemSellPrice('golden_mayo', 0)).toBeGreaterThan(getItemSellPrice('golden_egg', 0));
    expect(getItemSellPrice('artisan_cheese', 0)).toBeGreaterThan(getItemSellPrice('goat_milk', 0));
    expect(getItemSellPrice('woven_cloth', 0)).toBeGreaterThan(getItemSellPrice('wool', 0));
    expect(getItemSellPrice('golden_egg', 1)).toBe(Math.round(195 * STAR_PRICE_MULTIPLIER));
  });
});

describe('crafting, machines, sprinklers, chests, and pickaxe pickup', () => {
  it('crafts all 19 recipes, places them, runs machines across monotonic totalMinutes, and picks up empty placeables', () => {
    const world = createInitialWorldState(1024);
    addItemToInventory(world.player.inventory, 'wood', 99, 0);
    addItemToInventory(world.player.inventory, 'wood', 60, 0);
    addItemToInventory(world.player.inventory, 'hardwood', 25, 0);
    addItemToInventory(world.player.inventory, 'stone', 76, 0);
    addItemToInventory(world.player.inventory, 'coal', 20, 0);
    addItemToInventory(world.player.inventory, 'copper_bar', 7, 0);
    addItemToInventory(world.player.inventory, 'gold_bar', 5, 0);
    addItemToInventory(world.player.inventory, 'glimmer_bar', 4, 0);
    addItemToInventory(world.player.inventory, 'quartz_crystal', 1, 0);
    addItemToInventory(world.player.inventory, 'fiber', 25, 0);
    addItemToInventory(world.player.inventory, 'dusk_firefly', 2, 0);

    for (const recipe of CRAFTING_RECIPES) {
      const crafted = craftRecipe(world, recipe.id);
      expect(crafted.changed, `failed crafting ${recipe.id}`).toBe(true);
    }

    const furnaceSlot = world.player.inventory.findIndex((s) => s?.itemId === 'furnace');
    expect(furnaceSlot).toBeGreaterThanOrEqual(0);
    world.player.x = 17;
    world.player.y = 10;
    world.player.subX = 17.5;
    world.player.subY = 10.5;
    world.player.inventory[0] = { itemId: 'tool_hoe', count: 1, quality: 0 };
    selectHotbarSlot(world.player, 0);

    const tile = getTile(world.zones.homestead, 17, 11)!;
    delete tile.obstacle;
    tile.ground = 'grass';
    tile.tilled = false;

    const heldSlot = world.player.inventory[furnaceSlot]!;
    world.player.inventory[furnaceSlot] = world.player.inventory[7] ?? null;
    world.player.inventory[7] = heldSlot;
    selectHotbarSlot(world.player, 7);

    const placed = placeCraftableOnTile(world, 17, 11);
    expect(placed.changed).toBe(true);
    expect(tile.placeable?.id).toBe('furnace');

    addItemToInventory(world.player.inventory, 'copper_ore', 5, 0);
    const oreSlot = world.player.inventory.findIndex((s) => s?.itemId === 'copper_ore');
    expect(oreSlot).toBeGreaterThanOrEqual(0);
    world.player.inventory[8] = world.player.inventory[oreSlot] ?? null;
    world.player.inventory[oreSlot] = null;
    selectHotbarSlot(world.player, 8);

    const startRes = interactPlaceableAt(world, 17, 11);
    expect(startRes.changed).toBe(true);
    expect(tile.placeable?.processing?.outputItemId).toBe('copper_bar');
    const readyAt = tile.placeable!.processing!.readyAtTotalMinutes;
    expect(readyAt).toBe(world.calendar.totalMinutes + 240);

    selectHotbarSlot(world.player, 3);
    const busyPickup = useToolOnFootprint(world, 17, 11, false);
    expect(busyPickup.changed).toBe(false);
    expect(tile.placeable?.id).toBe('furnace');

    world.calendar.totalMinutes = readyAt;
    const collectRes = interactPlaceableAt(world, 17, 11);
    expect(collectRes.changed).toBe(true);
    expect(tile.placeable?.processing).toBeUndefined();
    expect(collectRes.events.some((e) => e.type === 'MACHINE_DONE')).toBe(true);

    const pickRes = useToolOnFootprint(world, 17, 11, false);
    expect(pickRes.changed).toBe(true);
    expect(tile.placeable).toBeUndefined();
  });

  it('runs Preserve Jar (480m same-day) and Mayo Maker (360m) with quality preservation via totalMinutes', () => {
    const world = createInitialWorldState(1024);
    world.player.x = 17;
    world.player.y = 10;
    world.player.subX = 17.5;
    world.player.subY = 10.5;

    const jarTile = getTile(world.zones.homestead, 17, 11)!;
    delete jarTile.obstacle;
    jarTile.placeable = { id: 'preserve_jar' };

    const mayoTile = getTile(world.zones.homestead, 18, 11)!;
    delete mayoTile.obstacle;
    mayoTile.placeable = { id: 'mayo_maker' };

    world.player.inventory[7] = { itemId: 'strawberry', count: 1, quality: 1 };
    world.player.inventory[8] = { itemId: 'golden_egg', count: 1, quality: 1 };

    selectHotbarSlot(world.player, 7);
    const jarStart = interactPlaceableAt(world, 17, 11);
    expect(jarStart.changed).toBe(true);
    expect(jarTile.placeable.processing?.outputItemId).toBe('strawberry_jam');
    expect(jarTile.placeable.processing?.readyAtTotalMinutes).toBe(
      world.calendar.totalMinutes + 480,
    );

    selectHotbarSlot(world.player, 8);
    const mayoStart = interactPlaceableAt(world, 18, 11);
    expect(mayoStart.changed).toBe(true);
    expect(mayoTile.placeable.processing?.outputItemId).toBe('golden_mayo');
    expect(mayoTile.placeable.processing?.readyAtTotalMinutes).toBe(
      world.calendar.totalMinutes + 360,
    );

    sleepAndAdvanceDay(world, false);
    world.activeZone = 'homestead';
    world.player.x = 17;
    world.player.y = 10;
    world.player.subX = 17.5;
    world.player.subY = 10.5;

    // Next morning (totalMinutes advanced across midnight + reset to 06:00 -> +1410 mins total since 06:30)
    const collectJar = interactPlaceableAt(world, 17, 11);
    expect(collectJar.changed).toBe(true);
    expect(collectJar.events.some((e) => e.type === 'MACHINE_DONE')).toBe(true);
    expect(
      world.player.inventory.some((s) => s?.itemId === 'strawberry_jam' && s.quality === 1),
    ).toBe(true);

    const collectMayo = interactPlaceableAt(world, 18, 11);
    expect(collectMayo.changed).toBe(true);
    expect(
      world.player.inventory.some((s) => s?.itemId === 'golden_mayo' && s.quality === 1),
    ).toBe(true);
  });

  it('waters 4 cardinal neighbors for basic sprinkler and 8 neighbors for quality sprinkler overnight', () => {
    const world = createInitialWorldState(2048);
    const zone = world.zones.homestead;

    for (let y = 10; y <= 16; y += 1) {
      for (let x = 12; x <= 22; x += 1) {
        const t = getTile(zone, x, y)!;
        delete t.obstacle;
        delete t.placeable;
        t.ground = 'grass';
        t.tilled = true;
        t.watered = false;
      }
    }

    const basicTile = getTile(zone, 14, 12)!;
    basicTile.tilled = false;
    basicTile.placeable = { id: 'sprinkler_basic' };

    const qualTile = getTile(zone, 19, 12)!;
    qualTile.tilled = false;
    qualTile.placeable = { id: 'sprinkler_quality' };

    world.tomorrowWeather = 'sunny';
    sleepAndAdvanceDay(world, false);

    expect(getTile(zone, 14, 11)!.watered).toBe(true);
    expect(getTile(zone, 14, 13)!.watered).toBe(true);
    expect(getTile(zone, 13, 12)!.watered).toBe(true);
    expect(getTile(zone, 15, 12)!.watered).toBe(true);
    expect(getTile(zone, 13, 11)!.watered).toBe(false);

    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        expect(getTile(zone, 19 + dx, 12 + dy)!.watered).toBe(true);
      }
    }
  });

  it('supports 24-slot chest deposit, withdrawal, color tags, and blocks non-empty pickup', () => {
    const world = createInitialWorldState(1024);
    const tile = getTile(world.zones.homestead, 17, 10)!;
    delete tile.obstacle;
    tile.placeable = { id: 'chest', inventory: [], colorTag: 'cedar' };

    const slotIdx = 6;
    world.player.inventory[slotIdx] = { itemId: 'turnip', count: 12, quality: 1 };
    const dep = depositToChest(world, 'homestead', 17, 10, slotIdx, 5);
    expect(dep.changed).toBe(true);
    expect(tile.placeable.inventory).toHaveLength(1);
    expect(world.player.inventory[slotIdx]?.count).toBe(7);

    const tagRes = setChestColorTag(world, 'homestead', 17, 10, 'azure');
    expect(tagRes.changed).toBe(true);
    expect(tile.placeable.colorTag).toBe('azure');

    world.player.x = 17;
    world.player.y = 9;
    selectHotbarSlot(world.player, 3);
    const blocked = useToolOnFootprint(world, 17, 10, false);
    expect(blocked.changed).toBe(false);
    expect(tile.placeable).toBeDefined();

    const wdr = withdrawFromChest(world, 'homestead', 17, 10, 0, 5);
    expect(wdr.changed).toBe(true);
    expect(tile.placeable.inventory).toHaveLength(0);
    expect(world.player.inventory[slotIdx]?.count).toBe(12);
    expect(CHEST_CAPACITY).toBe(24);
  });
});

describe("Mina's Store, Bram's Smithy 1-day turnaround, and AOE tools", () => {
  it('supports Store seasonal seeds, Artisan Rod, chicks, Direct Sell, and Smithy 1-day tool upgrades', () => {
    const world = createInitialWorldState(1024);
    world.player.gold = 3000;

    const springStock = getMinaStoreStock(world);
    expect(springStock.some((e) => e.id === 'seed_turnip')).toBe(true);
    expect(springStock.some((e) => e.id === 'seed_sunburst_melon')).toBe(false);
    expect(springStock.some((e) => e.id === 'artisan_rod')).toBe(true);

    const chickBeforeCoop = buyFromMinaStore(world, 'new_chick', 1);
    expect(chickBeforeCoop.changed).toBe(false);

    const rodRes = buyFromMinaStore(world, 'artisan_rod', 1);
    expect(rodRes.changed).toBe(true);
    expect(world.player.toolTiers.fishingRod).toBe(1);

    buildCoop(world);
    expect(world.coop.chickens).toHaveLength(1);
    const chickBuy = buyFromMinaStore(world, 'new_chick', 1);
    expect(chickBuy.changed).toBe(true);
    expect(world.coop.chickens).toHaveLength(2);

    world.player.inventory[8] = { itemId: 'turnip', count: 3, quality: 1 };
    const goldBeforeSell = world.player.gold;
    const sellRes = sellInventoryItemToStore(world, 8, 2);
    expect(sellRes.changed).toBe(true);
    expect(world.player.gold).toBe(goldBeforeSell + 2 * 75);

    addItemToInventory(world.player.inventory, 'copper_bar', 10, 0);
    addItemToInventory(world.player.inventory, 'gold_bar', 5, 0);
    const copperReq = commissionToolUpgrade(world, 'hoe');
    expect(copperReq.changed).toBe(true);
    expect(world.pendingUpgrade).toEqual({
      tool: 'hoe',
      targetTier: 1,
      readyAtTotalDay: 2,
    });
    expect(getSmithyUpgradeOptions(world).every((opt) => !opt.canCommission)).toBe(true);

    sleepAndAdvanceDay(world, false);
    expect(world.player.toolTiers.hoe).toBe(1);
    expect(world.pendingUpgrade).toBeUndefined();

    const waterReq = commissionToolUpgrade(world, 'wateringCan');
    expect(waterReq.changed).toBe(true);
    sleepAndAdvanceDay(world, false);
    expect(world.player.toolTiers.wateringCan).toBe(1);
    expect(world.player.wateringCanMax).toBe(40);
    expect(world.player.wateringCanWater).toBe(40);
  });

  it('executes 1x3 Copper and 3x3 Gold AOE tool footprints cleanly', () => {
    const world = createInitialWorldState(1024);
    const zone = world.zones.homestead;
    for (let y = 10; y <= 14; y += 1) {
      for (let x = 13; x <= 17; x += 1) {
        const t = getTile(zone, x, y)!;
        delete t.obstacle;
        delete t.placeable;
        t.ground = 'grass';
        t.tilled = false;
        t.watered = false;
      }
    }

    world.player.x = 15;
    world.player.y = 9;
    world.player.subX = 15.5;
    world.player.subY = 9.5;
    world.player.facing = 'south';
    world.player.toolTiers.hoe = 1;
    selectHotbarSlot(world.player, 0);

    const copperRes = useToolOnFootprint(world, 15, 10, true);
    expect(copperRes.changed).toBe(true);
    expect(getTile(zone, 15, 10)!.tilled).toBe(true);
    expect(getTile(zone, 15, 11)!.tilled).toBe(true);
    expect(getTile(zone, 15, 12)!.tilled).toBe(true);

    world.player.y = 11;
    world.player.subY = 11.5;
    world.player.toolTiers.hoe = 2;
    const goldRes = useToolOnFootprint(world, 15, 12, true);
    expect(goldRes.changed).toBe(true);
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        expect(getTile(zone, 15 + dx, 12 + dy)!.tilled).toBe(true);
      }
    }

    world.player.toolTiers.wateringCan = 2;
    world.player.wateringCanMax = 64;
    world.player.wateringCanWater = 20;
    selectHotbarSlot(world.player, 1);
    const waterRes = useToolOnFootprint(world, 15, 12, true);
    expect(waterRes.changed).toBe(true);
    expect(world.player.wateringCanWater).toBe(11);
  });
});

describe('Chicken Coop livestock loop and lossless save round-trip', () => {
  it('grazes in sunny spring, eats hay in rain/winter, yields Golden Eggs at 4+ hearts, and survives serialization', () => {
    const world = createInitialWorldState(1024);
    buildCoop(world);
    addChickenToCoop(world, 'chestnut', 'Pebble');
    expect(world.coop.chickens).toHaveLength(2);

    const first = world.coop.chickens[0]!;
    const pet = petChicken(world, first.id);
    expect(pet.changed).toBe(true);
    expect(pet.events.some((e) => e.type === 'CHICKEN_PETTED')).toBe(true);

    first.friendshipPoints = 420;
    first.hearts = 4;

    world.tomorrowWeather = 'sunny';
    sleepAndAdvanceDay(world, false);
    expect(world.coop.nestEggs.length).toBeGreaterThanOrEqual(1);
    expect(world.coop.nestEggs.some((s) => s.itemId === 'golden_egg')).toBe(true);
    expect(world.coop.nestEggs.some((s) => s.itemId === 'egg')).toBe(true);

    const collected = collectNestEggs(world);
    expect(collected.changed).toBe(true);
    expect(world.coop.nestEggs).toHaveLength(0);

    addItemToInventory(world.player.inventory, 'hay', 3, 0);
    const addHayRes = addHayToTrough(world);
    expect(addHayRes.changed).toBe(true);
    expect(world.coop.hayInTrough).toBe(1);

    world.tomorrowWeather = 'rainy';
    sleepAndAdvanceDay(world, false);
    expect(world.coop.hayInTrough).toBe(0);
    expect(world.coop.nestEggs).toHaveLength(1);

    const rainyNoHayWeather: Season = 'winter';
    world.calendar.season = rainyNoHayWeather;
    world.tomorrowWeather = 'sunny';
    world.coop.nestEggs = [];
    sleepAndAdvanceDay(world, false);
    expect(world.coop.nestEggs).toHaveLength(0);

    const preserveTile = getTile(world.zones.homestead, 14, 12)!;
    delete preserveTile.obstacle;
    preserveTile.placeable = {
      id: 'preserve_jar',
      processing: {
        inputItemId: 'strawberry',
        inputQuality: 1,
        outputItemId: 'strawberry_jam',
        outputCount: 1,
        readyAtTotalMinutes: world.calendar.totalMinutes + 480,
      },
    };
    const chestTile = getTile(world.zones.homestead, 15, 12)!;
    delete chestTile.obstacle;
    chestTile.placeable = {
      id: 'chest',
      colorTag: 'sage',
      inventory: [{ itemId: 'copper_bar', count: 5, quality: 0 }],
    };
    world.pendingUpgrade = {
      tool: 'pickaxe',
      targetTier: 2,
      readyAtTotalDay: world.calendar.totalDay + 1,
    };

    const json = serializeSave(world, 'slot-1', '2026-12-01T12:00:00.000Z');
    const restored = deserializeSave(json);
    expect(restored.world.coop).toEqual(world.coop);
    expect(restored.world.pendingUpgrade).toEqual(world.pendingUpgrade);
    expect(getTile(restored.world.zones.homestead, 14, 12)?.placeable).toEqual(
      preserveTile.placeable,
    );
    expect(getTile(restored.world.zones.homestead, 15, 12)?.placeable).toEqual(chestTile.placeable);
  });
});

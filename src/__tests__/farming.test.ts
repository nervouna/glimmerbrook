import { describe, expect, it } from 'vitest';
import { CROP_LIST, CROPS, STAR_PRICE_MULTIPLIER, getCropVisualStage } from '../content/crops';
import { ITEMS, getItemSellPrice } from '../content/items';
import { FARMHOUSE_HEIGHT, FARMHOUSE_WIDTH } from '../content/zones/farmhouse';
import { advanceCropsForNewDay, harvestCropOnTile, plantSeedOnTile } from '../sim/farming';
import { createInitialWorldState, getTile, isWalkable, usePortal } from '../sim/grid';
import {
  HOTBAR_SIZE,
  INVENTORY_SIZE,
  addItemToInventory,
  createStarterInventory,
  eatSelectedItem,
  selectHotbarSlot,
} from '../sim/inventory';
import {
  addToShippingBin,
  computeShippingSummary,
  sleepAndAdvanceDay,
  triggerPassOutIfNeeded,
} from '../sim/economy';
import type { Season } from '../sim/state';
import { DAYS_PER_SEASON, createCalendarState } from '../sim/time';
import {
  WATERING_CAN_CAPACITY,
  getToolFootprint,
  isWithinToolReach,
  useToolOnTile,
} from '../sim/tools';

describe('14 seasonal crops & item registry', () => {
  it('defines all 14 seasonal crops with exact PRD economics and positive seasonal profit', () => {
    expect(CROP_LIST).toHaveLength(14);
    expect(STAR_PRICE_MULTIPLIER).toBe(1.5);

    expect(CROPS.turnip).toMatchObject({ seedPrice: 20, daysToGrow: 3, sellPrice: 50, seasons: ['spring'] });
    expect(CROPS.potato).toMatchObject({
      seedPrice: 35,
      daysToGrow: 4,
      sellPrice: 70,
      bonusChance: 0.25,
      seasons: ['spring'],
    });
    expect(CROPS.tulip).toMatchObject({ seedPrice: 35, daysToGrow: 4, sellPrice: 95, seasons: ['spring'] });
    expect(CROPS.strawberry).toMatchObject({
      seedPrice: 80,
      daysToGrow: 5,
      regrowDays: 3,
      sellPrice: 65,
      seasons: ['spring'],
    });

    expect(CROPS.sunburst_melon).toMatchObject({
      seedPrice: 80,
      daysToGrow: 6,
      sellPrice: 240,
      seasons: ['summer'],
    });
    expect(CROPS.blueberry).toMatchObject({
      seedPrice: 80,
      daysToGrow: 6,
      regrowDays: 3,
      yieldCount: 3,
      sellPrice: 30,
      seasons: ['summer'],
    });
    expect(CROPS.sweet_corn).toMatchObject({
      seedPrice: 100,
      daysToGrow: 6,
      regrowDays: 3,
      sellPrice: 55,
      seasons: ['summer', 'autumn'],
    });
    expect(CROPS.golden_wheat).toMatchObject({
      seedPrice: 30,
      daysToGrow: 3,
      sellPrice: 55,
      requiresSickle: true,
      seasons: ['summer', 'autumn'],
    });

    expect(CROPS.sweet_yam).toMatchObject({ seedPrice: 40, daysToGrow: 4, sellPrice: 110, seasons: ['autumn'] });
    expect(CROPS.cranberry).toMatchObject({
      seedPrice: 90,
      daysToGrow: 5,
      regrowDays: 3,
      yieldCount: 2,
      sellPrice: 45,
      seasons: ['autumn'],
    });
    expect(CROPS.golden_pumpkin).toMatchObject({
      seedPrice: 100,
      daysToGrow: 6,
      sellPrice: 290,
      seasons: ['autumn'],
    });

    expect(CROPS.frost_radish).toMatchObject({
      seedPrice: 30,
      daysToGrow: 3,
      sellPrice: 80,
      seasons: ['winter'],
    });
    expect(CROPS.snowdrop_herb).toMatchObject({
      seedPrice: 50,
      daysToGrow: 4,
      sellPrice: 135,
      seasons: ['winter'],
    });
    expect(CROPS.starlight_root).toMatchObject({
      seedPrice: 90,
      daysToGrow: 6,
      sellPrice: 270,
      seasons: ['winter'],
    });

    for (const crop of CROP_LIST) {
      expect([4, 5]).toContain(crop.stages);
      expect(ITEMS[`seed_${crop.id}`]).toBeDefined();
      expect(ITEMS[crop.id]).toBeDefined();
      expect(getItemSellPrice(crop.id, 0)).toBe(crop.sellPrice);
      expect(getItemSellPrice(crop.id, 1)).toBe(Math.round(crop.sellPrice * 1.5));

      const firstHarvestDay = 1 + crop.daysToGrow;
      expect(firstHarvestDay).toBeLessThanOrEqual(DAYS_PER_SEASON);
      let harvests = 1;
      if (crop.regrowDays) {
        harvests += Math.floor((DAYS_PER_SEASON - firstHarvestDay) / crop.regrowDays);
      }
      const totalRevenue = harvests * crop.yieldCount * crop.sellPrice;
      expect(totalRevenue, `${crop.id} should yield positive seasonal profit`).toBeGreaterThan(
        crop.seedPrice,
      );
    }
  });

  it('registers all 7 tools, 9 gathered/smelted resources, and edible stamina restore values', () => {
    const toolIds = [
      'tool_hoe',
      'tool_watering_can',
      'tool_axe',
      'tool_pickaxe',
      'tool_sickle',
      'tool_fishing_rod',
      'tool_bug_net',
    ];
    for (const id of toolIds) {
      expect(ITEMS[id]).toBeDefined();
      expect(ITEMS[id]?.sellable).toBe(false);
    }

    const resourceIds = [
      'wood',
      'hardwood',
      'stone',
      'coal',
      'copper_ore',
      'gold_ore',
      'copper_bar',
      'gold_bar',
      'fiber',
    ];
    for (const id of resourceIds) {
      expect(ITEMS[id]).toBeDefined();
      expect(ITEMS[id]?.sellable).toBe(true);
    }

    expect(ITEMS.turnip?.edibleStamina).toBeGreaterThan(0);
    expect(ITEMS.blueberry?.edibleStamina).toBeGreaterThan(0);
    expect(ITEMS.strawberry?.edibleStamina).toBeGreaterThan(0);
  });

  it('computes 4-stage and 5-stage crop visual stages cleanly', () => {
    const turnip = CROPS.turnip;
    expect(getCropVisualStage({ id: 'turnip', growthDays: 0, harvestable: false, regrowCountdown: 0 }, turnip)).toBe(0);
    expect(getCropVisualStage({ id: 'turnip', growthDays: 1, harvestable: false, regrowCountdown: 0 }, turnip)).toBe(1);
    expect(getCropVisualStage({ id: 'turnip', growthDays: 3, harvestable: true, regrowCountdown: 0 }, turnip)).toBe(3);

    const melon = CROPS.sunburst_melon;
    expect(getCropVisualStage({ id: 'sunburst_melon', growthDays: 6, harvestable: true, regrowCountdown: 0 }, melon)).toBe(4);
  });
});

describe('inventory, farmhouse interior, and eating', () => {
  it('initializes 36-slot starter inventory with 7 tools and 10 turnip seeds', () => {
    const starter = createStarterInventory();
    expect(starter).toHaveLength(INVENTORY_SIZE);
    expect(HOTBAR_SIZE).toBe(9);
    expect(starter.slice(0, 8).map((s) => s?.itemId)).toEqual([
      'tool_hoe',
      'tool_watering_can',
      'tool_axe',
      'tool_pickaxe',
      'tool_sickle',
      'tool_fishing_rod',
      'tool_bug_net',
      'seed_turnip',
    ]);
    expect(starter[7]?.count).toBe(10);
    expect(starter.slice(8).every((s) => s === null)).toBe(true);
  });

  it('provides enterable 12x10 farmhouse interior with walkable bed wake spot and exit portal', () => {
    const world = createInitialWorldState(1024);
    const farmhouse = world.zones.farmhouse;
    expect(farmhouse).toBeDefined();
    expect(farmhouse!.width).toBe(FARMHOUSE_WIDTH);
    expect(farmhouse!.height).toBe(FARMHOUSE_HEIGHT);
    expect(isWalkable(farmhouse!, 5, 4)).toBe(true);
    expect(isWalkable(farmhouse!, 5, 8)).toBe(true);
    expect(isWalkable(farmhouse!, 5, 9)).toBe(true);
    expect(farmhouse!.portals.some((p) => p.targetZone === 'homestead' && p.targetX === 17 && p.targetY === 7)).toBe(
      true,
    );
    expect(
      world.zones.homestead.portals.some(
        (p) => p.targetZone === 'farmhouse' && p.x === 17 && p.y === 6 && p.width === 2,
      ),
    ).toBe(true);
  });

  it('restores stamina and emits PLAYER_ATE when eating edible crops', () => {
    const world = createInitialWorldState(1024);
    world.player.stamina = 40;
    addItemToInventory(world.player.inventory, 'turnip', 2, 0);
    const turnipSlot = world.player.inventory.findIndex((s) => s?.itemId === 'turnip');
    expect(turnipSlot).toBeGreaterThanOrEqual(0);
    selectHotbarSlot(world.player, turnipSlot);

    const res = eatSelectedItem(world);
    expect(res.changed).toBe(true);
    expect(world.player.stamina).toBeGreaterThan(40);
    expect(world.player.inventory[turnipSlot]?.count).toBe(1);
    expect(res.events.some((e) => e.type === 'PLAYER_ATE')).toBe(true);
  });
});

describe('tools, reach, AOE footprints, resource gathering & pass-out', () => {
  it('validates <= 2.25 tile reach and computes 1x1, 1x3, and 3x3 tool footprints', () => {
    const world = createInitialWorldState(1024);
    world.player.x = 17;
    world.player.y = 12;

    expect(isWithinToolReach(world.player, 19, 12)).toBe(true);
    expect(isWithinToolReach(world.player, 19, 13)).toBe(true);
    expect(isWithinToolReach(world.player, 20, 12)).toBe(false);

    expect(getToolFootprint(10, 10, 'south', 'hoe', 0)).toHaveLength(1);
    expect(getToolFootprint(10, 10, 'south', 'hoe', 1)).toEqual([
      { x: 10, y: 10 },
      { x: 10, y: 11 },
      { x: 10, y: 12 },
    ]);
    expect(getToolFootprint(10, 10, 'east', 'watering_can', 1)).toEqual([
      { x: 10, y: 10 },
      { x: 11, y: 10 },
      { x: 12, y: 10 },
    ]);
    expect(getToolFootprint(10, 10, 'north', 'hoe', 2)).toHaveLength(9);
  });

  it('tills, waters, refills watering can at pond/well, and supports charged AOE footprints', () => {
    const world = createInitialWorldState(1024);
    world.player.x = 15;
    world.player.y = 15;
    world.player.facing = 'east';
    world.player.toolTiers.hoe = 1;
    world.player.toolTiers.wateringCan = 1;
    world.player.wateringCanMax = WATERING_CAN_CAPACITY[1];
    world.player.wateringCanWater = 10;

    for (let x = 16; x <= 18; x += 1) {
      const t = getTile(world.zones.homestead, x, 15)!;
      delete t.obstacle;
      delete t.placeable;
      t.ground = 'grass';
    }

    selectHotbarSlot(world.player, 0);
    const tillRes = useToolOnTile(world, 16, 15, true);
    expect(tillRes.changed).toBe(true);
    expect(tillRes.events.filter((e) => e.type === 'TILE_TILLED')).toHaveLength(3);
    expect(getTile(world.zones.homestead, 16, 15)?.tilled).toBe(true);
    expect(getTile(world.zones.homestead, 17, 15)?.tilled).toBe(true);
    expect(getTile(world.zones.homestead, 18, 15)?.tilled).toBe(true);

    selectHotbarSlot(world.player, 1);
    const waterRes = useToolOnTile(world, 16, 15, true);
    expect(waterRes.changed).toBe(true);
    expect(waterRes.events.filter((e) => e.type === 'CROP_WATERED')).toHaveLength(3);
    expect(world.player.wateringCanWater).toBe(7);

    world.player.x = 25;
    world.player.y = 15;
    const refillRes = useToolOnTile(world, 25, 16);
    expect(refillRes.changed).toBe(true);
    expect(world.player.wateringCanWater).toBe(40);
    expect(refillRes.events.some((e) => e.type === 'WATERING_CAN_REFILLED')).toBe(true);
  });

  it('chops trees, mines rocks, and clears weeds with resource drops', () => {
    const world = createInitialWorldState(1024);
    const zone = world.zones.homestead;

    zone.tiles[15 * zone.width + 16] = {
      ground: 'grass',
      elevation: 0,
      tilled: false,
      watered: false,
      obstacle: { kind: 'tree', hp: 4 },
    };
    zone.tiles[15 * zone.width + 14] = {
      ground: 'grass',
      elevation: 0,
      tilled: false,
      watered: false,
      obstacle: { kind: 'copper_ore', hp: 3 },
    };
    zone.tiles[14 * zone.width + 15] = {
      ground: 'grass',
      elevation: 0,
      tilled: false,
      watered: false,
      obstacle: { kind: 'weed', hp: 1 },
    };

    world.player.x = 15;
    world.player.y = 15;

    selectHotbarSlot(world.player, 2);
    for (let i = 0; i < 3; i += 1) {
      const hit = useToolOnTile(world, 16, 15);
      expect(hit.events.some((e) => e.type === 'TREE_HIT')).toBe(true);
    }
    const fell = useToolOnTile(world, 16, 15);
    expect(fell.events.some((e) => e.type === 'TREE_FELL')).toBe(true);
    expect(fell.events.some((e) => e.type === 'ITEM_DROPPED' && e.itemId === 'wood')).toBe(true);
    expect(getTile(zone, 16, 15)?.obstacle).toBeUndefined();
    expect(world.player.inventory.some((s) => s?.itemId === 'wood' && s.count > 0)).toBe(true);

    selectHotbarSlot(world.player, 3);
    for (let i = 0; i < 2; i += 1) {
      useToolOnTile(world, 14, 15);
    }
    const mined = useToolOnTile(world, 14, 15);
    expect(mined.events.some((e) => e.type === 'ROCK_MINED' && e.kind === 'copper_ore')).toBe(true);
    expect(world.player.inventory.some((s) => s?.itemId === 'copper_ore' && s.count > 0)).toBe(true);

    selectHotbarSlot(world.player, 4);
    const staminaBeforeSickle = world.player.stamina;
    const cleared = useToolOnTile(world, 15, 14);
    expect(world.player.stamina).toBe(staminaBeforeSickle);
    expect(cleared.events.some((e) => e.type === 'WEED_CLEARED')).toBe(true);
    expect(world.player.inventory.some((s) => s?.itemId === 'fiber' && s.count > 0)).toBe(true);
  });

  it('triggers gentle pass-out at 0 stamina: 70% stamina, Oren note, zero item loss', () => {
    const world = createInitialWorldState(1024);
    world.player.x = 15;
    world.player.y = 15;
    world.player.stamina = 2;
    const tile = getTile(world.zones.homestead, 16, 15)!;
    delete tile.obstacle;
    delete tile.placeable;
    tile.ground = 'grass';

    selectHotbarSlot(world.player, 0);
    const res = useToolOnTile(world, 16, 15);

    expect(res.changed).toBe(true);
    expect(res.events.some((e) => e.type === 'PLAYER_PASSED_OUT')).toBe(true);
    expect(res.events.some((e) => e.type === 'DAY_ENDED')).toBe(true);
    expect(world.player.stamina).toBe(70);
    expect(world.morningNoteKey).toBe('notes.orenPassOut');
    expect(world.activeZone).toBe('farmhouse');
    expect(world.player.x).toBe(5);
    expect(world.player.y).toBe(4);
    expect(world.player.inventory[7]?.itemId).toBe('seed_turnip');
    expect(world.player.inventory[7]?.count).toBe(10);

    const midnightWorld = createInitialWorldState(1024);
    const midnightRes = triggerPassOutIfNeeded(midnightWorld, 'midnight');
    expect(midnightRes.changed).toBe(true);
    expect(midnightRes.events.some((e) => e.type === 'PLAYER_PASSED_OUT' && e.reason === 'midnight')).toBe(
      true,
    );
    expect(midnightWorld.player.stamina).toBe(70);
    expect(midnightWorld.morningNoteKey).toBe('notes.orenPassOut');
  });

  it('supports Gold 3x3 AOE, pond refill, Pickaxe untilling, and Copper Axe hardwood gate', () => {
    const world = createInitialWorldState(2048);
    const zone = world.zones.homestead;
    world.player.x = 15;
    world.player.y = 15;
    world.player.toolTiers.hoe = 2;
    world.player.toolTiers.wateringCan = 2;
    world.player.wateringCanMax = WATERING_CAN_CAPACITY[2];
    world.player.wateringCanWater = 20;

    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const t = getTile(zone, 17 + dx, 15 + dy)!;
        delete t.obstacle;
        delete t.placeable;
        t.ground = 'grass';
      }
    }

    selectHotbarSlot(world.player, 0);
    const hoe3x3 = useToolOnTile(world, 17, 15, true);
    expect(hoe3x3.events.filter((e) => e.type === 'TILE_TILLED')).toHaveLength(9);

    selectHotbarSlot(world.player, 1);
    const water3x3 = useToolOnTile(world, 17, 15, true);
    expect(water3x3.events.filter((e) => e.type === 'CROP_WATERED')).toHaveLength(9);
    expect(world.player.wateringCanWater).toBe(11);

    world.player.x = 25;
    world.player.y = 19;
    const pondRefill = useToolOnTile(world, 26, 19);
    expect(pondRefill.changed).toBe(true);
    expect(world.player.wateringCanWater).toBe(64);

    world.player.x = 15;
    world.player.y = 15;
    selectHotbarSlot(world.player, 3);
    const untill = useToolOnTile(world, 16, 15);
    expect(untill.changed).toBe(true);
    expect(untill.events.some((e) => e.type === 'TILE_UNTILLED')).toBe(true);
    expect(getTile(zone, 16, 15)?.tilled).toBe(false);

    zone.tiles[15 * zone.width + 16]!.obstacle = { kind: 'hardwood', hp: 4 };
    selectHotbarSlot(world.player, 2);
    const blocked = useToolOnTile(world, 16, 15);
    expect(blocked.changed).toBe(false);
    expect(blocked.toastKey).toBe('toasts.needCopperAxe');
    world.player.toolTiers.axe = 1;
    useToolOnTile(world, 16, 15);
    const felled = useToolOnTile(world, 16, 15);
    expect(felled.events.some((e) => e.type === 'TREE_FELL' && e.kind === 'hardwood')).toBe(true);
    expect(world.player.inventory.some((s) => s?.itemId === 'hardwood' && s.count === 4)).toBe(true);
  });
});

describe('farming growth, regrow, carryover, withering, star quality & shipping', () => {
  it('grows all 14 crops to harvest in their respective seasons', () => {
    for (const crop of CROP_LIST) {
      const world = createInitialWorldState(777);
      const season = crop.seasons[0] as Season;
      world.calendar = createCalendarState(1, season, 1, 390);
      world.weather = 'sunny';
      world.tomorrowWeather = 'sunny';
      world.player.x = 15;
      world.player.y = 15;

      const tile = getTile(world.zones.homestead, 16, 15)!;
      delete tile.obstacle;
      delete tile.placeable;
      tile.ground = 'grass';
      tile.tilled = true;
      tile.watered = false;

      addItemToInventory(world.player.inventory, `seed_${crop.id}`, 1, 0);
      const seedSlot = world.player.inventory.findIndex((s) => s?.itemId === `seed_${crop.id}`);
      selectHotbarSlot(world.player, seedSlot);
      const planted = plantSeedOnTile(world, 16, 15);
      expect(planted.changed, `failed to plant ${crop.id}`).toBe(true);

      for (let d = 0; d < crop.daysToGrow; d += 1) {
        tile.watered = true;
        sleepAndAdvanceDay(world);
      }

      expect(tile.crop?.harvestable, `${crop.id} should be harvestable after ${crop.daysToGrow}d`).toBe(
        true,
      );

      const exitPortal = world.zones.farmhouse!.portals[0]!;
      expect(usePortal(world, exitPortal).changed).toBe(true);
      world.player.x = 15;
      world.player.y = 15;

      if (crop.requiresSickle) {
        selectHotbarSlot(world.player, 4);
        const sickleRes = useToolOnTile(world, 16, 15);
        expect(sickleRes.events.some((e) => e.type === 'CROP_HARVESTED')).toBe(true);
      } else {
        const harvestRes = harvestCropOnTile(world, 16, 15);
        expect(harvestRes.events.some((e) => e.type === 'CROP_HARVESTED')).toBe(true);
      }

      expect(world.player.inventory.some((s) => s?.itemId === crop.id && s.count >= crop.yieldCount)).toBe(
        true,
      );
      expect(world.discoveredItems).toContain(crop.id);
    }
  });

  it('handles regrow cycles, Summer->Autumn carryover, out-of-season withering, and rainy auto-water', () => {
    const world = createInitialWorldState(999);
    world.calendar = createCalendarState(1, 'summer', 10, 390);
    world.player.x = 15;
    world.player.y = 15;

    const coords = [
      { x: 16, y: 15, seed: 'seed_sweet_corn' },
      { x: 16, y: 16, seed: 'seed_golden_wheat' },
      { x: 14, y: 15, seed: 'seed_sunburst_melon' },
    ];

    for (const c of coords) {
      const tile = getTile(world.zones.homestead, c.x, c.y)!;
      delete tile.obstacle;
      delete tile.placeable;
      tile.ground = 'grass';
      tile.tilled = true;
      tile.watered = true;
      addItemToInventory(world.player.inventory, c.seed, 1, 0);
      const slot = world.player.inventory.findIndex((s) => s?.itemId === c.seed);
      selectHotbarSlot(world.player, slot);
      expect(plantSeedOnTile(world, c.x, c.y).changed).toBe(true);
    }

    for (let i = 0; i < 4; i += 1) {
      for (const c of coords) {
        getTile(world.zones.homestead, c.x, c.y)!.watered = true;
      }
      sleepAndAdvanceDay(world);
    }

    const melonTile = getTile(world.zones.homestead, 14, 15)!;
    const cornTile = getTile(world.zones.homestead, 16, 15)!;
    const wheatTile = getTile(world.zones.homestead, 16, 16)!;

    expect(world.calendar.season).toBe('summer');
    expect(world.calendar.day).toBe(14);
    expect(wheatTile.crop?.harvestable).toBe(true);

    cornTile.watered = true;
    melonTile.watered = true;
    const seasonEvents = advanceCropsForNewDay(world, 'autumn', 'rainy');

    expect(cornTile.crop?.withered).not.toBe(true);
    expect(wheatTile.crop?.withered).not.toBe(true);
    expect(melonTile.crop?.withered).toBe(true);
    expect(seasonEvents.some((e) => e.type === 'CROP_WITHERED' && e.cropId === 'sunburst_melon')).toBe(
      true,
    );
    expect(cornTile.watered).toBe(true);
    expect(wheatTile.watered).toBe(true);
  });

  it('handles regrow countdown on strawberry and Star 1.5x shipping tally on sleep', () => {
    const world = createInitialWorldState(555);
    world.player.x = 15;
    world.player.y = 15;
    const tile = getTile(world.zones.homestead, 16, 15)!;
    delete tile.obstacle;
    delete tile.placeable;
    tile.ground = 'grass';
    tile.tilled = true;

    addItemToInventory(world.player.inventory, 'seed_strawberry', 1, 0);
    const seedSlot = world.player.inventory.findIndex((s) => s?.itemId === 'seed_strawberry');
    selectHotbarSlot(world.player, seedSlot);
    plantSeedOnTile(world, 16, 15);

    for (let i = 0; i < 5; i += 1) {
      tile.watered = true;
      sleepAndAdvanceDay(world);
    }
    expect(tile.crop?.harvestable).toBe(true);

    const exitPortal = world.zones.farmhouse!.portals[0]!;
    usePortal(world, exitPortal);
    world.player.x = 15;
    world.player.y = 15;
    harvestCropOnTile(world, 16, 15);
    expect(tile.crop?.harvestable).toBe(false);
    expect(tile.crop?.regrowCountdown).toBe(3);

    for (let i = 0; i < 3; i += 1) {
      tile.watered = true;
      sleepAndAdvanceDay(world);
    }
    expect(tile.crop?.harvestable).toBe(true);

    world.player.inventory = createStarterInventory();
    addItemToInventory(world.player.inventory, 'turnip', 2, 0);
    addItemToInventory(world.player.inventory, 'turnip', 2, 1);

    const normalSlot = world.player.inventory.findIndex((s) => s?.itemId === 'turnip' && s.quality === 0);
    const starSlot = world.player.inventory.findIndex((s) => s?.itemId === 'turnip' && s.quality === 1);

    expect(addToShippingBin(world, normalSlot).changed).toBe(true);
    expect(addToShippingBin(world, starSlot).changed).toBe(true);

    const summary = computeShippingSummary(world.shippingBin, world.calendar.totalDay);
    expect(summary.totalGold).toBe(2 * 50 + 2 * 75);

    const goldBefore = world.player.gold;
    const sleepRes = sleepAndAdvanceDay(world);
    expect(sleepRes.events.some((e) => e.type === 'DAY_ENDED' && e.goldEarned === 250)).toBe(true);
    expect(world.player.gold).toBe(goldBefore + 250);
    expect(world.shippingBin).toHaveLength(0);
    expect(world.lastDaySummary?.totalGold).toBe(250);
  });

  it('produces multi-yield blueberry (3x) and cranberry (2x), plus deterministic Star quality', () => {
    const world = createInitialWorldState(321);
    const zone = world.zones.homestead;
    world.calendar = createCalendarState(1, 'summer', 1, 390);
    world.player.x = 15;
    world.player.y = 15;

    const tile = getTile(zone, 16, 15)!;
    delete tile.obstacle;
    delete tile.placeable;
    tile.ground = 'grass';
    tile.tilled = true;
    tile.crop = { id: 'blueberry', growthDays: 6, harvestable: true, regrowCountdown: 0 };

    const res = harvestCropOnTile(world, 16, 15);
    expect(res.changed).toBe(true);
    expect(res.events.some((e) => e.type === 'CROP_HARVESTED' && e.count === 3)).toBe(true);

    let starCount = 0;
    const scarecrowTile = getTile(zone, 15, 16)!;
    delete scarecrowTile.obstacle;
    scarecrowTile.placeable = { id: 'scarecrow' };
    for (let day = 1; day <= 30; day += 1) {
      world.calendar = createCalendarState(1, 'autumn', ((day - 1) % 14) + 1, 390);
      tile.crop = { id: 'cranberry', growthDays: 5, harvestable: true, regrowCountdown: 0 };
      const cRes = harvestCropOnTile(world, 16, 15);
      const harvested = cRes.events.find((e) => e.type === 'CROP_HARVESTED');
      expect(harvested?.type === 'CROP_HARVESTED' && harvested.count).toBe(2);
      if (harvested?.type === 'CROP_HARVESTED' && harvested.quality === 1) {
        starCount += 1;
      }
    }
    expect(starCount).toBeGreaterThan(0);
    expect(starCount).toBeLessThan(30);
  });
});

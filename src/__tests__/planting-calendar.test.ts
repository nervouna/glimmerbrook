import { describe, expect, it } from 'vitest';
import { CROP_LIST, CROPS, type CropDefinition } from '../content/crops';
import { computeShippingSummary } from '../sim/economy';
import { advanceCropsForNewDay, harvestCropOnTile, plantSeedOnTile } from '../sim/farming';
import { createInitialWorldState, getTile } from '../sim/grid';
import { selectHotbarSlot } from '../sim/inventory';
import { projectPlanting, type PlantingDate } from '../sim/plantingCalendar';
import { getMinaStoreStock } from '../sim/shop';
import { advanceToNextDay, createCalendarState, DAYS_PER_SEASON } from '../sim/time';
import { useToolOnTile } from '../sim/tools';

function growOutdoors(crop: CropDefinition, sow: PlantingDate) {
  const world = createInitialWorldState(777);
  world.calendar = createCalendarState(1, sow.season, sow.day, 360);
  world.player.x = 15;
  world.player.y = 15;
  const tile = getTile(world.zones.homestead, 16, 15)!;
  delete tile.obstacle;
  delete tile.placeable;
  delete tile.forage;
  tile.tilled = true;
  world.player.inventory[0] = { itemId: crop.seedItemId, count: 1, quality: 0 };
  selectHotbarSlot(world.player, 0);
  expect(plantSeedOnTile(world, 16, 15).changed).toBe(true);

  const harvests: PlantingDate[] = [];
  let itemCount = 0;
  while (tile.crop && !tile.crop.withered) {
    tile.watered = true;
    world.calendar = advanceToNextDay(world.calendar);
    const { season, day, year } = world.calendar;
    expect(year).toBeLessThan(3);
    advanceCropsForNewDay(world, season, 'sunny');
    if (!tile.crop.harvestable) continue;

    selectHotbarSlot(world.player, 4);
    const result = crop.requiresSickle
      ? useToolOnTile(world, 16, 15)
      : harvestCropOnTile(world, 16, 15);
    const picked = result.events.find((event) => event.type === 'CROP_HARVESTED');
    expect(picked?.cropId).toBe(crop.id);
    const count = picked!.count;
    if (crop.bonusChance && count > crop.yieldCount) {
      expect(count).toBe(crop.yieldCount + crop.bonusCount!);
      itemCount += count - crop.bonusCount!;
    } else {
      expect(count).toBe(crop.yieldCount);
      itemCount += count;
    }
    harvests.push({ season, day });
  }
  const stock = getMinaStoreStock({ ...world, calendar: sow });
  const seedCost = stock.find((entry) => entry.itemId === crop.seedItemId)!.price;
  const gross = computeShippingSummary([{ itemId: crop.id, count: itemCount, quality: 0 }]).totalGold;
  return { harvests, itemCount, seedCost, gross, net: gross - seedCost };
}

describe('outdoor planting calendar', () => {
  it.each(CROP_LIST)('matches overnight growth, picking and sales for every $id sowing date', (crop) => {
    let lastSow: PlantingDate | undefined;
    for (const season of [...crop.seasons].reverse()) {
      for (let day = DAYS_PER_SEASON; day >= 1; day -= 1) {
        const sow = { season, day };
        const actual = growOutdoors(crop, sow);
        if (actual.harvests.length && !lastSow) lastSow = sow;
        const plan = projectPlanting(crop, sow);
        expect(plan, `${crop.id} on ${season} ${day}`).toMatchObject(actual);
        if (lastSow) expect(plan.lastSow).toEqual(lastSow);
      }
    }
  });

  it('counts festival harvests but never a first morning outside the window', () => {
    const lastSow = { season: 'spring', day: 11 } as const;
    expect(projectPlanting(CROPS.turnip, lastSow).harvests).toEqual([{ season: 'spring', day: 14 }]);
    for (const day of [12, 13, 14]) {
      expect(projectPlanting(CROPS.turnip, { season: 'spring', day })).toMatchObject({
        lastSow, harvests: [], itemCount: 0, gross: 0, net: -20,
      });
    }
  });

  it('carries festival sowings through autumn, including repeat picks and raw wheat', () => {
    const sow = { season: 'summer', day: 14 } as const;
    expect(projectPlanting(CROPS.sweet_corn, sow)).toMatchObject({
      lastSow: { season: 'autumn', day: 8 },
      harvests: [6, 9, 12].map((day) => ({ season: 'autumn', day })),
      itemCount: 3, gross: 165, net: 65,
    });
    expect(projectPlanting(CROPS.golden_wheat, sow)).toMatchObject({
      lastSow: { season: 'autumn', day: 11 },
      harvests: [{ season: 'autumn', day: 3 }],
      itemCount: 1, gross: 55, net: 25,
    });
    expect(projectPlanting(CROPS.blueberry, sow).harvests).toEqual([]);
  });

  it('applies the current selling bonus per item before multiplying fixed yields', () => {
    const plan = projectPlanting(CROPS.blueberry, { season: 'summer', day: 1 }, 1.03);
    expect(plan).toMatchObject({ itemCount: 9, unitPrice: 31, gross: 279, net: 199 });
  });
});

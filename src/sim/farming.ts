import { getCropDef } from '../content/crops';
import { getItemDef } from '../content/items';
import { getBuffStarChanceBonus } from './buffs';
import type { SimActionResult, SimEvent } from './events';
import { getActiveZone, getTile, isWithinTileReach } from './grid';
import { consumeSelectedItem, deliverDropToPlayer, getSelectedItem } from './inventory';
import { createRng, hashSeed } from './rng';
import type { Quality, Season, Weather, WorldState, ZoneState } from './state';

export const BASE_STAR_CHANCE = 0.15;
export const SCARECROW_STAR_BONUS = 0.15;
export const SCARECROW_RADIUS = 5;

function hasNearbyScarecrow(zone: ZoneState, targetX: number, targetY: number): boolean {
  const minX = Math.max(0, targetX - SCARECROW_RADIUS);
  const maxX = Math.min(zone.width - 1, targetX + SCARECROW_RADIUS);
  const minY = Math.max(0, targetY - SCARECROW_RADIUS);
  const maxY = Math.min(zone.height - 1, targetY + SCARECROW_RADIUS);

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const tile = getTile(zone, x, y);
      if (tile?.placeable?.id === 'scarecrow') {
        if (Math.hypot(x - targetX, y - targetY) <= SCARECROW_RADIUS) {
          return true;
        }
      }
    }
  }
  return false;
}

export function plantSeedOnTile(
  world: WorldState,
  targetX: number,
  targetY: number,
): SimActionResult {
  if (!isWithinTileReach(world.player, targetX, targetY)) {
    return { changed: false, events: [], toastKey: 'toasts.outOfReach' };
  }

  const zone = getActiveZone(world);
  if (zone.id === 'farmhouse') {
    return { changed: false, events: [], toastKey: 'toasts.cannotPlantHere' };
  }

  const selected = getSelectedItem(world.player);
  if (!selected) {
    return { changed: false, events: [] };
  }

  const itemDef = getItemDef(selected.itemId);
  if (!itemDef || itemDef.category !== 'seed' || !itemDef.cropId) {
    return { changed: false, events: [] };
  }

  const cropDef = getCropDef(itemDef.cropId);
  if (!cropDef) {
    return { changed: false, events: [] };
  }

  if (!cropDef.seasons.includes(world.calendar.season)) {
    return { changed: false, events: [], toastKey: 'toasts.wrongSeason' };
  }

  const tile = getTile(zone, targetX, targetY);
  if (!tile || !tile.tilled || tile.crop || tile.obstacle || tile.placeable || tile.forage) {
    return { changed: false, events: [], toastKey: 'toasts.needTilledSoil' };
  }

  const consumed = consumeSelectedItem(world, 1);
  if (!consumed.changed) {
    return { changed: false, events: [] };
  }

  tile.crop = {
    id: cropDef.id,
    growthDays: 0,
    harvestable: false,
    regrowCountdown: 0,
  };

  if (world.objectiveStep === 1) {
    world.objectiveStep = 2;
  }

  return {
    changed: true,
    events: [
      {
        type: 'CROP_PLANTED',
        zone: zone.id,
        x: targetX,
        y: targetY,
        cropId: cropDef.id,
      },
    ],
  };
}

export function harvestCropOnTile(
  world: WorldState,
  targetX: number,
  targetY: number,
): SimActionResult {
  if (!isWithinTileReach(world.player, targetX, targetY)) {
    return { changed: false, events: [], toastKey: 'toasts.outOfReach' };
  }

  const zone = getActiveZone(world);
  const tile = getTile(zone, targetX, targetY);
  if (!tile?.crop || tile.crop.withered || !tile.crop.harvestable) {
    return { changed: false, events: [] };
  }

  const cropDef = getCropDef(tile.crop.id);
  if (!cropDef) {
    return { changed: false, events: [] };
  }

  const bonusRng = createRng(
    hashSeed(world.seed, world.calendar.totalDay, targetX, targetY, 0x424f4e55),
  );
  let count = cropDef.yieldCount;
  if (cropDef.bonusChance && bonusRng.chance(cropDef.bonusChance)) {
    count += cropDef.bonusCount ?? 1;
  }

  const starChance =
    BASE_STAR_CHANCE +
    (hasNearbyScarecrow(zone, targetX, targetY) ? SCARECROW_STAR_BONUS : 0) +
    getBuffStarChanceBonus(world);
  const starRng = createRng(
    hashSeed(world.seed, world.calendar.totalDay, targetX, targetY, 0x53544152),
  );
  const quality: Quality = starRng.chance(starChance) ? 1 : 0;

  if (cropDef.regrowDays && cropDef.regrowDays > 0) {
    tile.crop.harvestable = false;
    tile.crop.regrowCountdown = cropDef.regrowDays;
  } else {
    delete tile.crop;
  }

  const dropEvent = deliverDropToPlayer(world, targetX, targetY, cropDef.id, count, quality);

  return {
    changed: true,
    events: [
      {
        type: 'CROP_HARVESTED',
        zone: zone.id,
        x: targetX,
        y: targetY,
        cropId: cropDef.id,
        quality,
        count,
      },
      dropEvent,
    ],
  };
}

export function advanceCropsForNewDay(
  world: WorldState,
  newSeason: Season,
  newWeather: Weather,
): SimEvent[] {
  const events: SimEvent[] = [];
  const rainyMorning = newWeather === 'rainy';

  for (const zone of Object.values(world.zones)) {
    if (!zone || zone.id === 'farmhouse') {
      continue;
    }

    for (let y = 0; y < zone.height; y += 1) {
      for (let x = 0; x < zone.width; x += 1) {
        const tile = zone.tiles[y * zone.width + x];
        if (!tile) {
          continue;
        }

        if (tile.crop) {
          const cropDef = getCropDef(tile.crop.id);
          if (!cropDef || !cropDef.seasons.includes(newSeason)) {
            if (!tile.crop.withered) {
              tile.crop.withered = true;
              tile.crop.harvestable = false;
              events.push({
                type: 'CROP_WITHERED',
                zone: zone.id,
                x,
                y,
                cropId: tile.crop.id,
              });
            }
          } else if (!tile.crop.withered && tile.watered) {
            if (tile.crop.regrowCountdown > 0) {
              tile.crop.regrowCountdown -= 1;
              if (tile.crop.regrowCountdown <= 0) {
                tile.crop.regrowCountdown = 0;
                tile.crop.harvestable = true;
              }
            } else if (!tile.crop.harvestable) {
              tile.crop.growthDays += 1;
              if (tile.crop.growthDays >= cropDef.daysToGrow) {
                tile.crop.harvestable = true;
              }
            }
          }
        }

        if (tile.tilled) {
          tile.watered = rainyMorning;
        }
      }
    }
  }

  return events;
}

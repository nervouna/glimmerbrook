import { getCropDef, type CropDefinition, type CropId } from '../content/crops';
import { GUESTS } from '../content/guests';
import { getItemDef } from '../content/items';
import { canSowOnTile, isTileWarmedByBrazier } from './farming';
import { STARTER_PATCH } from '../content/starterPatch';
import { getActiveZone, getTile, isWithinTileReach } from './grid';
import { getSelectedItem } from './inventory';
import type { CalendarState, CropState, WorldState } from './state';
import { advanceToNextDay } from './time';
import { getFacingTile, isTillableTile } from './tools';

const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export interface FieldHint {
  cropId: CropId | null;
  stage: 'empty' | 'seed' | 'growing' | 'regrowing' | 'ready' | 'withered';
  days: number;
  watered: boolean;
  warmed: boolean;
  tillable: boolean;
  sowable: boolean;
  inRange: boolean;
  basket: boolean;
  arrival: 'visitor' | 'firstDuet' | 'bathReady' | 'away' | null;
  followWren: boolean;
}

function stageOf(crop: CropState | undefined, definition: CropDefinition | undefined) {
  if (!crop) return definition ? 'seed' : 'empty';
  if (crop.withered) return 'withered';
  if (crop.harvestable) return 'ready';
  if (crop.regrowCountdown > 0) return 'regrowing';
  return 'growing';
}

function arrivalStage(world: WorldState): FieldHint['arrival'] {
  const record = world.guests.records.hare;
  if (!record) return null;
  const visiting = world.guests.today.some((visit) => visit.id === 'hare');
  if (visiting && !record.lastGreeting) return 'visitor';
  const hasBath = world.zones.homestead.tiles.some((tile) => tile.placeable?.garden?.design === GUESTS.wren.perch);
  if (hasBath) return 'bathReady';
  return visiting ? 'firstDuet' : 'away';
}

export function fieldTarget(world: WorldState) {
  const zone = getActiveZone(world);
  const facing = getFacingTile(world.player, zone);
  if (zone.id !== 'homestead' || world.calendar.totalDay !== 1 ||
      world.objectiveDismissed || world.objectiveStep > 2) return facing;
  const { x, y } = STARTER_PATCH;
  if (!isWithinTileReach(world.player, x, y)) return facing;
  const patch = getTile(zone, x, y);
  if (world.objectiveStep === 0 && isTillableTile(zone, x, y)) {
    return STARTER_PATCH;
  }
  if (world.objectiveStep === 1 && patch?.tilled) {
    return STARTER_PATCH;
  }
  if (world.objectiveStep === 2 && patch?.crop) {
    return STARTER_PATCH;
  }
  return facing;
}

export function inspectField(
  world: WorldState,
  hover: { x: number; y: number; inRange: boolean } | null,
): FieldHint | null {
  const zone = getActiveZone(world);
  if (zone.id === 'farmhouse') return null;
  const guiding = zone.id === 'homestead' && world.calendar.totalDay === 1 && !world.objectiveDismissed;
  const target = guiding && !hover?.inRange ? null : hover;
  const { x, y } = target ?? fieldTarget(world);
  const tile = getTile(zone, x, y);
  if (!tile) return null;

  const selected = getSelectedItem(world.player);
  const item = selected && getItemDef(selected.itemId);
  const seed = item?.category === 'seed' ? item.cropId : undefined;
  const id = tile.crop?.id ?? seed;
  if (!id && !guiding) return null;

  const def = id ? getCropDef(id) : undefined;
  const stage = stageOf(tile.crop, def);
  const growth = tile.crop?.growthDays ?? 0;
  const days = tile.crop?.regrowCountdown || Math.max(0, (def?.daysToGrow ?? 0) - growth);
  const basket = guiding && tile.watered && !!tile.crop && !tile.crop.withered &&
    NEIGHBORS.some(([dx, dy]) =>
      getTile(zone, x + dx, y + dy)?.placeable?.garden?.design === GUESTS.hare.perch,
    );
  return {
    cropId: def?.id ?? null,
    stage,
    days,
    watered: tile.watered,
    warmed: (!!def || world.objectiveStep === 1) && isTileWarmedByBrazier(zone, x, y),
    tillable: (seed !== undefined || world.objectiveStep === 0) && isTillableTile(zone, x, y),
    sowable: canSowOnTile(tile),
    inRange: target?.inRange ?? true,
    basket,
    arrival: guiding ? arrivalStage(world) : null,
    followWren: guiding && world.objectiveStep === 0 &&
      world.player.x >= 16 && world.player.x <= 19 && world.player.y >= 7 && world.player.y <= 9 &&
      !isWithinTileReach(world.player, STARTER_PATCH.x, STARTER_PATCH.y),
  };
}

export function harvestMorning(today: CalendarState, crop: CropDefinition, days: number, warmed: boolean) {
  let morning = today;
  for (let i = 0; i < days; i++) {
    morning = advanceToNextDay(morning);
    if (!warmed && !crop.seasons.includes(morning.season)) return null;
  }
  return morning;
}

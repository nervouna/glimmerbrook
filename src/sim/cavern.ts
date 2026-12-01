import { CAVERN_SPAWN_X, CAVERN_SPAWN_Y, buildCavernFloorZone } from '../content/zones/cavern';
import { countTotalItem, consumeTotalItem } from './crafting';
import type { SimActionResult, SimEvent } from './events';
import { cloneZoneDefinition } from './grid';
import { deliverDropToPlayer } from './inventory';
import { createRng, hashSeed } from './rng';
import type { WorldState } from './state';

export const CAVERN_MAX_FLOOR = 10;
export const CAVERN_ELEVATOR_FLOORS = [1, 4, 7, 10] as const;
export const GEODE_CRACK_COST = 25;

export type CavernStratum = 'amber_moss' | 'cobalt_crystal' | 'glimmer_heart';

export interface CrackGeodeResult extends SimActionResult {
  rewardItemId?: string;
  rewardCount?: number;
}

export function getCavernStratum(floor: number): CavernStratum {
  if (floor <= 3) return 'amber_moss';
  if (floor <= 7) return 'cobalt_crystal';
  return 'glimmer_heart';
}

export function enterCavernFloor(world: WorldState, floor: number): SimActionResult {
  const clampedFloor = Math.max(1, Math.min(CAVERN_MAX_FLOOR, Math.round(floor)));
  const fromZone = world.activeZone;
  const freshZone = cloneZoneDefinition(buildCavernFloorZone(clampedFloor, world.seed));

  world.zones.cavern = freshZone;
  world.activeZone = 'cavern';
  world.cavern.currentFloor = clampedFloor;
  world.cavern.deepestFloor = Math.max(world.cavern.deepestFloor, clampedFloor);
  world.cavern.ladderDownRevealed = false;
  delete world.cavern.ladderDownTile;

  if (
    (CAVERN_ELEVATOR_FLOORS as readonly number[]).includes(clampedFloor) &&
    !world.cavern.unlockedElevatorFloors.includes(clampedFloor)
  ) {
    world.cavern.unlockedElevatorFloors = [...world.cavern.unlockedElevatorFloors, clampedFloor].sort(
      (a, b) => a - b,
    );
  }

  world.player.x = CAVERN_SPAWN_X;
  world.player.y = CAVERN_SPAWN_Y;
  world.player.subX = CAVERN_SPAWN_X + 0.5;
  world.player.subY = CAVERN_SPAWN_Y + 0.5;
  world.player.facing = 'north';

  return {
    changed: true,
    events: [
      {
        type: 'ZONE_CHANGED',
        fromZone,
        toZone: 'cavern',
        x: CAVERN_SPAWN_X,
        y: CAVERN_SPAWN_Y,
      },
    ],
  };
}

export function tryRevealCavernLadder(
  world: WorldState,
  minedX: number,
  minedY: number,
): SimEvent | null {
  if (
    world.activeZone !== 'cavern' ||
    world.cavern.currentFloor >= CAVERN_MAX_FLOOR ||
    world.cavern.ladderDownRevealed
  ) {
    return null;
  }

  const cavernZone = world.zones.cavern;
  if (!cavernZone) {
    return null;
  }

  let remainingRocks = 0;
  for (const tile of cavernZone.tiles) {
    if (tile.obstacle) {
      remainingRocks += 1;
    }
  }

  let shouldReveal = remainingRocks <= 2;
  if (!shouldReveal) {
    const rng = createRng(
      hashSeed(
        world.seed,
        world.cavern.currentFloor,
        minedX,
        minedY,
        world.calendar.totalDay,
        0x4c414444,
      ),
    );
    const chance = Math.min(0.85, 0.14 + 1.4 / Math.max(1, remainingRocks));
    shouldReveal = rng.chance(chance);
  }

  if (!shouldReveal) {
    return null;
  }

  world.cavern.ladderDownRevealed = true;
  world.cavern.ladderDownTile = { x: minedX, y: minedY };
  cavernZone.props.push({
    id: `cavern_ladder_down_${world.cavern.currentFloor}`,
    kind: 'cavern_ladder_down',
    x: minedX,
    y: minedY,
    width: 1,
    height: 1,
    walkable: false,
    labelKey: 'cavern.ladderDown',
  });

  return {
    type: 'CAVERN_LADDER_FOUND',
    floor: world.cavern.currentFloor,
    x: minedX,
    y: minedY,
  };
}

const GEODE_REWARD_TABLE: ReadonlyArray<{
  weight: number;
  itemId: string;
  count: number;
}> = [
  { weight: 35, itemId: 'quartz_crystal', count: 1 },
  { weight: 25, itemId: 'amber_relic', count: 1 },
  { weight: 20, itemId: 'gold_ore', count: 2 },
  { weight: 13, itemId: 'moonstone_gem', count: 1 },
  { weight: 7, itemId: 'glimmer_shard', count: 1 },
];

export function crackGeode(world: WorldState): CrackGeodeResult {
  const geodeCount = countTotalItem(world.player.inventory, 'geode');
  if (geodeCount < 1) {
    return { changed: false, events: [], toastKey: 'toasts.needGeode' };
  }
  if (world.player.gold < GEODE_CRACK_COST) {
    return { changed: false, events: [], toastKey: 'toasts.notEnoughGold' };
  }

  const rng = createRng(
    hashSeed(
      world.seed,
      world.calendar.totalMinutes,
      world.player.gold,
      geodeCount,
      world.discoveredItems.length,
      0x47454f44,
    ),
  );
  const totalWeight = GEODE_REWARD_TABLE.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = rng.next() * totalWeight;
  let picked = GEODE_REWARD_TABLE[0]!;
  for (const entry of GEODE_REWARD_TABLE) {
    roll -= entry.weight;
    if (roll <= 0) {
      picked = entry;
      break;
    }
  }

  world.player.gold -= GEODE_CRACK_COST;
  consumeTotalItem(world.player.inventory, 'geode', 1);

  const dropEvent = deliverDropToPlayer(
    world,
    world.player.x,
    world.player.y,
    picked.itemId,
    picked.count,
    0,
  );

  const events: SimEvent[] = [
    { type: 'GEODE_CRACKED', rewardItemId: picked.itemId, count: picked.count },
    dropEvent,
  ];

  return {
    changed: true,
    events,
    rewardItemId: picked.itemId,
    rewardCount: picked.count,
  };
}

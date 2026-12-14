import { DEFAULT_APPEARANCE } from '../content/appearance';
import { buildCavernFloorZone } from '../content/zones/cavern';
import { buildFarmhouseZone } from '../content/zones/farmhouse';
import { buildHomesteadZone } from '../content/zones/homestead';
import { buildQuarryZone } from '../content/zones/quarry';
import { buildRiverbankZone } from '../content/zones/riverbank';
import { buildSquareZone } from '../content/zones/square';
import type { SimActionResult } from './events';
import { regenerateZoneForage } from './foraging';
import { createStarterInventory } from './inventory';
import { createInitialNpcStates } from './npc';
import { generateDailyBulletinRequests } from './quests';
import { rollDailySketchCommission } from './sketches';
import {
  type PlayerState,
  type TileState,
  type WorldState,
  type ZoneDefinition,
  type ZoneId,
  type ZonePortal,
  type ZoneState,
  createInitialBarnState,
  createInitialCavernState,
  createInitialCoopState,
  createInitialCurioDisplayState,
  createInitialDuskCompanionshipState,
  createInitialShrineOfferingsState,
  createInitialWindmillState,
} from './state';
import { DAY_START_MINUTE, createCalendarState, forecastWeather } from './time';

export const MAX_TILE_REACH = 2.25;

export function isWithinTileReach(
  player: Pick<PlayerState, 'x' | 'y' | 'subX' | 'subY'>,
  targetX: number,
  targetY: number,
  maxReach = MAX_TILE_REACH,
): boolean {
  const useSubX = player.subX !== undefined && Math.floor(player.subX) === player.x;
  const useSubY = player.subY !== undefined && Math.floor(player.subY) === player.y;
  const px = useSubX ? player.subX! : player.x + 0.5;
  const py = useSubY ? player.subY! : player.y + 0.5;
  return Math.hypot(targetX + 0.5 - px, targetY + 0.5 - py) <= maxReach;
}

export function isInBounds(
  zone: { width: number; height: number },
  x: number,
  y: number,
): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < zone.width && y >= 0 && y < zone.height;
}

export function getTile(zone: ZoneState, x: number, y: number): TileState | undefined {
  if (!isInBounds(zone, x, y)) {
    return undefined;
  }
  return zone.tiles[y * zone.width + x];
}

export function setTile(zone: ZoneState, x: number, y: number, tile: TileState): boolean {
  if (!isInBounds(zone, x, y)) {
    return false;
  }
  zone.tiles[y * zone.width + x] = tile;
  return true;
}

export const WALKABLE_PLACEABLE_IDS = new Set(['path_stone', 'path_wood', 'garden']);

export interface StairRunSpec {
  readonly zoneId: ZoneId;
  readonly xMin: number;
  readonly xMax: number;
  readonly stairY: number;
  readonly landingY: number;
}

export const ZONE_STAIR_RUNS: readonly StairRunSpec[] = [
  { zoneId: 'homestead', xMin: 7, xMax: 8, stairY: 8, landingY: 7 },
  { zoneId: 'quarry', xMin: 8, xMax: 9, stairY: 7, landingY: 6 },
  { zoneId: 'quarry', xMin: 17, xMax: 18, stairY: 8, landingY: 7 },
];

export function findStairRunAt(zone: ZoneState, tx: number, ty: number): StairRunSpec | undefined {
  return ZONE_STAIR_RUNS.find(
    (s) => s.zoneId === zone.id && ty === s.stairY && tx >= s.xMin && tx <= s.xMax,
  );
}

export function isStairTile(zone: ZoneState, tx: number, ty: number): boolean {
  return findStairRunAt(zone, tx, ty) !== undefined;
}

export function isElevationTransitionAllowed(
  zone: ZoneState,
  fromTx: number,
  fromTy: number,
  toTx: number,
  toTy: number,
): boolean {
  const fromTile = getTile(zone, fromTx, fromTy);
  const toTile = getTile(zone, toTx, toTy);
  if (!fromTile || !toTile) {
    return false;
  }
  if (fromTile.elevation === toTile.elevation) {
    return true;
  }

  for (const run of ZONE_STAIR_RUNS) {
    if (run.zoneId !== zone.id) continue;
    const fromIsStair = fromTy === run.stairY && fromTx >= run.xMin && fromTx <= run.xMax;
    const toIsStair = toTy === run.stairY && toTx >= run.xMin && toTx <= run.xMax;
    const fromIsLanding = fromTy === run.landingY && fromTx >= run.xMin && fromTx <= run.xMax;
    const toIsLanding = toTy === run.landingY && toTx >= run.xMin && toTx <= run.xMax;
    if ((fromIsStair && toIsLanding) || (toIsStair && fromIsLanding)) {
      return true;
    }
  }
  return false;
}

export function isBlockedByProp(zone: ZoneState, x: number, y: number): boolean {
  for (const prop of zone.props) {
    if (
      !prop.walkable &&
      x >= prop.x &&
      x < prop.x + prop.width &&
      y >= prop.y &&
      y < prop.y + prop.height
    ) {
      return true;
    }
  }
  return false;
}

export function isStaticTileWalkable(zone: ZoneState, x: number, y: number): boolean {
  const tile = getTile(zone, x, y);
  if (!tile || tile.ground === 'water') {
    return false;
  }
  return !isBlockedByProp(zone, x, y);
}

export function isWalkable(zone: ZoneState, x: number, y: number): boolean {
  const tile = getTile(zone, x, y);
  if (!tile || !isStaticTileWalkable(zone, x, y)) {
    return false;
  }
  if (tile.obstacle) {
    return false;
  }
  if (tile.placeable && !WALKABLE_PLACEABLE_IDS.has(tile.placeable.id)) {
    return false;
  }
  return true;
}

function isPassableWithWalkability(
  zone: ZoneState,
  fromTx: number,
  fromTy: number,
  toTx: number,
  toTy: number,
  walkableCheck: (z: ZoneState, x: number, y: number) => boolean,
): boolean {
  if (!isInBounds(zone, toTx, toTy)) {
    return false;
  }
  if (!walkableCheck(zone, toTx, toTy)) {
    return false;
  }
  return isElevationTransitionAllowed(zone, fromTx, fromTy, toTx, toTy);
}

export function isTilePassableFrom(
  zone: ZoneState,
  fromTx: number,
  fromTy: number,
  toTx: number,
  toTy: number,
): boolean {
  return isPassableWithWalkability(zone, fromTx, fromTy, toTx, toTy, isWalkable);
}

export function isStaticTilePassableFrom(
  zone: ZoneState,
  fromTx: number,
  fromTy: number,
  toTx: number,
  toTy: number,
): boolean {
  return isPassableWithWalkability(zone, fromTx, fromTy, toTx, toTy, isStaticTileWalkable);
}

export function computeAutoTileMask(
  zone: ZoneState,
  x: number,
  y: number,
  predicate: (tile: TileState, nx: number, ny: number) => boolean,
): number {
  let mask = 0;
  const neighbors: ReadonlyArray<{ dx: number; dy: number; bit: number }> = [
    { dx: 0, dy: -1, bit: 1 },
    { dx: 1, dy: 0, bit: 2 },
    { dx: 0, dy: 1, bit: 4 },
    { dx: -1, dy: 0, bit: 8 },
  ];

  for (const { dx, dy, bit } of neighbors) {
    const nx = x + dx;
    const ny = y + dy;
    const neighbor = getTile(zone, nx, ny);
    if (neighbor && predicate(neighbor, nx, ny)) {
      mask |= bit;
    }
  }
  return mask;
}

export function cloneZoneDefinition(definition: ZoneDefinition): ZoneState {
  return {
    id: definition.id,
    width: definition.width,
    height: definition.height,
    tiles: definition.tiles.map((tile) => ({
      ...tile,
      ...(tile.crop ? { crop: { ...tile.crop } } : {}),
      ...(tile.obstacle ? { obstacle: { ...tile.obstacle } } : {}),
      ...(tile.forage ? { forage: { ...tile.forage } } : {}),
      ...(tile.digSpot ? { digSpot: { ...tile.digSpot } } : {}),
      ...(tile.placeable
        ? {
            placeable: {
              ...tile.placeable,
              ...(tile.placeable.garden ? { garden: { ...tile.placeable.garden } } : {}),
              ...(tile.placeable.processing
                ? { processing: { ...tile.placeable.processing } }
                : {}),
              ...(tile.placeable.inventory
                ? { inventory: tile.placeable.inventory.map((s) => ({ ...s })) }
                : {}),
            },
          }
        : {}),
    })),
    props: definition.props.map((prop) => ({ ...prop })),
    portals: definition.portals.map((portal) => ({ ...portal })),
  };
}

export function ensureZone(world: WorldState, zoneId: ZoneId): ZoneState {
  const existing = world.zones[zoneId];
  if (existing) {
    return existing;
  }
  let created: ZoneState;
  switch (zoneId) {
    case 'farmhouse':
      created = cloneZoneDefinition(buildFarmhouseZone());
      break;
    case 'square':
      created = cloneZoneDefinition(buildSquareZone(world.seed));
      break;
    case 'riverbank':
      created = cloneZoneDefinition(buildRiverbankZone(world.seed));
      break;
    case 'quarry':
      created = cloneZoneDefinition(buildQuarryZone(world.seed));
      break;
    case 'cavern':
      created = cloneZoneDefinition(buildCavernFloorZone(world.cavern.currentFloor, world.seed));
      break;
    case 'homestead':
    default:
      created = cloneZoneDefinition(buildHomesteadZone(world.seed));
      break;
  }
  world.zones[zoneId] = created;
  if (zoneId === 'homestead' || zoneId === 'riverbank' || zoneId === 'quarry') {
    regenerateZoneForage(world, created);
  }
  return created;
}

export function getActiveZone(world: WorldState): ZoneState {
  return world.zones[world.activeZone] ?? world.zones.homestead;
}

export function usePortal(world: WorldState, portal: ZonePortal): SimActionResult {
  if (
    portal.gatedByRestorationStage !== undefined &&
    world.restorationStage < portal.gatedByRestorationStage
  ) {
    return { changed: false, events: [], toastKey: 'toasts.bridgeBroken' };
  }
  const fromZone = world.activeZone;
  ensureZone(world, portal.targetZone);
  world.activeZone = portal.targetZone;
  world.player.x = portal.targetX;
  world.player.y = portal.targetY;
  world.player.subX = portal.targetX + 0.5;
  world.player.subY = portal.targetY + 0.5;
  return {
    changed: true,
    events: [
      {
        type: 'ZONE_CHANGED',
        fromZone,
        toZone: portal.targetZone,
        x: portal.targetX,
        y: portal.targetY,
      },
    ],
  };
}

export function createInitialWorldState(seed = 1024): WorldState {
  const homesteadDef = buildHomesteadZone(seed);
  const homestead = cloneZoneDefinition(homesteadDef);
  const farmhouse = cloneZoneDefinition(buildFarmhouseZone());
  const calendar = createCalendarState(1, 'spring', 1, DAY_START_MINUTE + 30);
  const weather = forecastWeather(seed, 1, 'spring');

  const world: WorldState = {
    projects: {},
    ensemblePlayed: false,
    guests: { today: [], records: {} },
    seed,
    calendar,
    weather,
    tomorrowWeather: forecastWeather(seed, 2, 'spring'),
    activeZone: 'homestead',
    zones: {
      homestead,
      farmhouse,
    },
    player: {
      appearance: { ...DEFAULT_APPEARANCE },
      x: homesteadDef.spawnX,
      y: homesteadDef.spawnY,
      facing: 'south',
      stamina: 100,
      maxStamina: 100,
      gold: 150,
      selectedSlot: 0,
      inventory: createStarterInventory(),
      toolTiers: {
        hoe: 0,
        wateringCan: 0,
        axe: 0,
        pickaxe: 0,
        fishingRod: 0,
      },
      wateringCanWater: 24,
      wateringCanMax: 24,
    },
    restorationStage: 0,
    discoveredItems: [],
    discoveredStarItems: [],
    arrivalLetterRead: false,
    shippingBin: [],
    objectiveStep: 0,
    objectiveDismissed: false,
    worldDrops: [],
    npcs: createInitialNpcStates(weather, calendar.minuteOfDay),
    bulletinRequests: generateDailyBulletinRequests(seed, calendar.season, calendar.totalDay),
    coop: createInitialCoopState(),
    barn: createInitialBarnState(),
    windmill: createInitialWindmillState(),
    shrineOfferings: createInitialShrineOfferingsState(),
    participatedFestivals: [],
    festivalBestScores: {},
    seenHeartEvents: [],
    unlockedRecipes: [],
    cookedRecipes: [],
    activeBuffs: [],
    cavern: createInitialCavernState(),
    claimedMasteryPillars: [],
    totalCropsHarvested: 0,
    totalFishCaught: 0,
    totalCrittersCaught: 0,
    totalGoldEarned: 0,
    curioDisplay: createInitialCurioDisplayState(),
    photoAlbum: [],
    duskCompanionshipDoneToday: createInitialDuskCompanionshipState(),
  };

  world.dailySketch = rollDailySketchCommission(world);
  regenerateZoneForage(world, world.zones.homestead);
  return world;
}

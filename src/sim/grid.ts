import { buildHomesteadZone } from '../content/zones/homestead';
import type { TileState, WorldState, ZoneDefinition, ZoneState } from './state';
import { DAY_START_MINUTE, createCalendarState, forecastWeather } from './time';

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

const WALKABLE_PLACEABLE_IDS = new Set(['path_stone', 'path_wood']);

export function isWalkable(zone: ZoneState, x: number, y: number): boolean {
  const tile = getTile(zone, x, y);
  if (!tile) {
    return false;
  }
  if (tile.ground === 'water') {
    return false;
  }
  if (tile.obstacle) {
    return false;
  }
  if (tile.placeable && !WALKABLE_PLACEABLE_IDS.has(tile.placeable.id)) {
    return false;
  }
  for (const prop of zone.props) {
    if (
      !prop.walkable &&
      x >= prop.x &&
      x < prop.x + prop.width &&
      y >= prop.y &&
      y < prop.y + prop.height
    ) {
      return false;
    }
  }
  return true;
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

function cloneZoneDefinition(definition: ZoneDefinition): ZoneState {
  return {
    id: definition.id,
    width: definition.width,
    height: definition.height,
    tiles: definition.tiles.map((tile) => ({
      ...tile,
      ...(tile.crop ? { crop: { ...tile.crop } } : {}),
      ...(tile.obstacle ? { obstacle: { ...tile.obstacle } } : {}),
      ...(tile.placeable ? { placeable: { ...tile.placeable } } : {}),
    })),
    props: definition.props.map((prop) => ({ ...prop })),
    portals: definition.portals.map((portal) => ({ ...portal })),
  };
}

export function createInitialWorldState(seed = 1024): WorldState {
  const homesteadDef = buildHomesteadZone(seed);
  const homestead = cloneZoneDefinition(homesteadDef);
  const calendar = createCalendarState(1, 'spring', 1, DAY_START_MINUTE + 30);

  return {
    seed,
    calendar,
    weather: forecastWeather(seed, 1, 'spring'),
    tomorrowWeather: forecastWeather(seed, 2, 'spring'),
    activeZone: 'homestead',
    zones: {
      homestead,
    },
    player: {
      x: homesteadDef.spawnX,
      y: homesteadDef.spawnY,
      facing: 'south',
      stamina: 100,
      maxStamina: 100,
      gold: 150,
      selectedSlot: 0,
      inventory: [
        { itemId: 'tool_hoe', count: 1, quality: 0 },
        { itemId: 'tool_watering_can', count: 1, quality: 0 },
        { itemId: 'tool_axe', count: 1, quality: 0 },
        { itemId: 'tool_pickaxe', count: 1, quality: 0 },
        { itemId: 'tool_sickle', count: 1, quality: 0 },
        { itemId: 'seed_turnip', count: 10, quality: 0 },
      ],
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
  };
}

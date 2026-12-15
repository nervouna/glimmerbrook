import { STARTER_PATCH } from '../starterPatch';
import { createRng } from '../../sim/rng';
import type {
  ObstacleKind,
  TileGround,
  TileState,
  ZoneDefinition,
  ZoneLayoutProp,
  ZonePortal,
} from '../../sim/state';

export const HOMESTEAD_WIDTH = 36;
export const HOMESTEAD_HEIGHT = 32;
export const HOMESTEAD_SPAWN_X = 17;
export const HOMESTEAD_SPAWN_Y = 7;

function makeTile(
  ground: TileGround = 'grass',
  elevation = 0,
  waterDepth?: number,
): TileState {
  return waterDepth === undefined
    ? { ground, elevation, tilled: false, watered: false }
    : { ground, elevation, waterDepth, tilled: false, watered: false };
}

function setRect(
  tiles: TileState[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  ground: TileGround,
  elevation = 0,
  waterDepth?: number,
): void {
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (x >= 0 && x < HOMESTEAD_WIDTH && y >= 0 && y < HOMESTEAD_HEIGHT) {
        tiles[y * HOMESTEAD_WIDTH + x] = makeTile(ground, elevation, waterDepth);
      }
    }
  }
}

function setObstacle(
  tiles: TileState[],
  x: number,
  y: number,
  kind: ObstacleKind,
  hp: number,
): void {
  const tile = tiles[y * HOMESTEAD_WIDTH + x];
  if (tile && tile.ground !== 'water') {
    tile.obstacle = { kind, hp };
  }
}

function setFence(tiles: TileState[], x: number, y: number): void {
  const tile = tiles[y * HOMESTEAD_WIDTH + x];
  if (tile && tile.ground !== 'water' && !tile.obstacle) {
    tile.placeable = { id: 'fence' };
  }
}

function inStarterPatch(x: number, y: number): boolean {
  const dx = x - STARTER_PATCH.x;
  const dy = y - STARTER_PATCH.y;
  return dx >= -1 && dx <= 2 && dy >= -1 && dy <= 2;
}

function isProtectedFromScatter(x: number, y: number): boolean {
  if (x >= 13 && x <= 25 && y >= 0 && y <= 9) return true;
  if (x >= 2 && x <= 10 && y >= 2 && y <= 9) return true;
  if (x >= 4 && x <= 9 && y >= 10 && y <= 15) return true;
  if (x >= 3 && x <= 9 && y >= 17 && y <= 24) return true;
  if (x >= 16 && x <= 19 && y >= 8 && y <= 31) return true;
  if (x >= 23 && x <= 35 && y >= 12 && y <= 16) return true;
  if (x >= 24 && x <= 32 && y >= 15 && y <= 23) return true;
  if (y >= 25) return true;
  if (x <= 2 || x >= 33 || y <= 1) return true;
  return false;
}

export function buildHomesteadZone(seed = 1024): ZoneDefinition {
  const tiles: TileState[] = Array.from(
    { length: HOMESTEAD_WIDTH * HOMESTEAD_HEIGHT },
    () => makeTile('grass', 0),
  );

  // Northwest elevated bluff for Hilltop Windmill Ruin
  setRect(tiles, 2, 2, 9, 7, 'grass', 1);
  setRect(tiles, 3, 3, 7, 6, 'stone', 1);
  setRect(tiles, 7, 8, 8, 8, 'stone', 0);

  // Farmhouse terrace, porch, and front yard
  setRect(tiles, 13, 2, 22, 7, 'stone', 0);
  setRect(tiles, 15, 6, 20, 6, 'wood', 0);
  setRect(tiles, 16, 7, 18, 8, 'dirt', 0);

  // Main paths connecting yard, north exit, east exit, and south bridge
  setRect(tiles, 23, 0, 24, 8, 'stone', 0);
  setRect(tiles, 17, 8, 24, 8, 'dirt', 0);
  setRect(tiles, 10, 8, 16, 8, 'dirt', 0);
  setRect(tiles, 24, 8, 24, 14, 'dirt', 0);
  setRect(tiles, 24, 13, 35, 14, 'dirt', 0);
  setRect(tiles, 17, 9, 18, 25, 'dirt', 0);
  setRect(tiles, 16, 24, 19, 25, 'stone', 0);

  // West meadow Chicken Coop Pad
  setRect(tiles, 5, 11, 7, 13, 'stone', 0);
  setRect(tiles, 5, 14, 8, 14, 'dirt', 0);

  // Southwest meadow Livestock Barn Pad & dirt threshold
  setRect(tiles, 4, 18, 7, 20, 'stone', 0);
  setRect(tiles, 4, 21, 8, 21, 'dirt', 0);

  // Stone well apron & scenic Homestead Pond (shallow rim 0.35 -> deep center 1.0)
  setRect(tiles, 24, 15, 26, 16, 'stone', 0);
  for (let y = 17; y <= 22; y += 1) {
    for (let x = 26; x <= 31; x += 1) {
      const isCorner =
        (x === 26 || x === 31) && (y === 17 || y === 22);
      if (isCorner) continue;

      const isDeepCore = x >= 28 && x <= 29 && y >= 19 && y <= 20;
      const isMidRing = !isDeepCore && x >= 27 && x <= 30 && y >= 18 && y <= 21;
      const depth = isDeepCore ? 1.0 : isMidRing ? 0.65 : 0.35;
      tiles[y * HOMESTEAD_WIDTH + x] = makeTile('water', 0, depth);
    }
  }

  // Southern rushing ravine creek & broken stone bridge
  for (let y = 26; y <= 29; y += 1) {
    const depth = y === 26 || y === 29 ? 0.45 : 1.0;
    setRect(tiles, 0, y, HOMESTEAD_WIDTH - 1, y, 'water', 0, depth);
  }
  setRect(tiles, 16, 26, 19, 29, 'bridge', 0);
  setRect(tiles, 16, 30, 19, 31, 'stone', 0);

  // Cedar fencing around front yard and coop meadow
  for (const x of [13, 14, 21, 22]) {
    setFence(tiles, x, 8);
  }
  for (const x of [4, 5, 6, 7, 8]) {
    setFence(tiles, x, 10);
  }

  // Layered perimeter tree groves
  for (let x = 0; x < HOMESTEAD_WIDTH; x += 1) {
    for (let y = 0; y < HOMESTEAD_HEIGHT; y += 1) {
      const inNorthExit = x >= 22 && x <= 25 && y <= 2;
      const inEastExit = x >= 33 && y >= 12 && y <= 15;
      const inSouthBridge = x >= 15 && x <= 20 && y >= 25;
      const inBluff = x >= 2 && x <= 9 && y >= 2 && y <= 8;
      if (inNorthExit || inEastExit || inSouthBridge || inBluff) {
        continue;
      }
      const isOuterRing =
        x <= 1 || x >= HOMESTEAD_WIDTH - 2 || y === 0 || y >= HOMESTEAD_HEIGHT - 2;
      if (isOuterRing && (x + y) % 2 === 0) {
        setObstacle(tiles, x, y, 'tree', 4);
      }
    }
  }

  // Deterministic meadow scatter (weeds, twigs, pebbles)
  const rng = createRng(seed ^ 0x484f4d45);
  for (let y = 10; y <= 23; y += 1) {
    for (let x = 10; x <= 23; x += 1) {
      if (isProtectedFromScatter(x, y)) continue;
      const roll = rng.next();
      if (inStarterPatch(x, y)) continue;
      if (roll < 0.08) {
        setObstacle(tiles, x, y, 'weed', 1);
      } else if (roll < 0.13) {
        setObstacle(tiles, x, y, 'twig', 2);
      } else if (roll < 0.17) {
        setObstacle(tiles, x, y, 'stone', 3);
      }
    }
  }

  const nwBluffCoalSpots = [
    { x: 3, y: 8 },
    { x: 4, y: 8 },
    { x: 4, y: 9 },
    { x: 5, y: 9 },
    { x: 10, y: 9 },
    { x: 11, y: 9 },
    { x: 12, y: 9 },
  ];
  for (let i = nwBluffCoalSpots.length - 1; i > 0; i -= 1) {
    const j = rng.nextInt(0, i);
    const tmp = nwBluffCoalSpots[i]!;
    nwBluffCoalSpots[i] = nwBluffCoalSpots[j]!;
    nwBluffCoalSpots[j] = tmp;
  }
  let placedCoal = 0;
  for (const spot of nwBluffCoalSpots) {
    if (placedCoal >= 3) break;
    const tile = tiles[spot.y * HOMESTEAD_WIDTH + spot.x];
    if (tile && tile.ground === 'grass' && tile.elevation === 0 && !tile.obstacle && !tile.placeable) {
      setObstacle(tiles, spot.x, spot.y, 'coal_rock', 3);
      placedCoal += 1;
    }
  }

  let initialStoneCount = 0;
  for (const tile of tiles) {
    if (tile.obstacle?.kind === 'stone') {
      initialStoneCount += 1;
    }
  }

  const stoneCandidates: Array<{ x: number; y: number }> = [];
  for (let y = 9; y <= 24; y += 1) {
    for (let x = 3; x <= 32; x += 1) {
      const tile = tiles[y * HOMESTEAD_WIDTH + x];
      if (!tile || tile.ground !== 'grass' || tile.elevation !== 0 || tile.obstacle || tile.placeable) {
        continue;
      }
      const inProtectedRect =
        (x >= 13 && x <= 25 && y <= 9) ||
        (x >= 2 && x <= 10 && y <= 8) ||
        (x >= 6 && x <= 9 && y === 9) ||
        (x >= 4 && x <= 9 && y >= 10 && y <= 15) ||
        (x >= 3 && x <= 9 && y >= 17 && y <= 24) ||
        (x >= 16 && x <= 19 && y >= 8) ||
        (x >= 23 && x <= 35 && y >= 12 && y <= 16) ||
        (x >= 24 && x <= 32 && y >= 15 && y <= 23);
      if (inProtectedRect) continue;
      if (y === 12 && (x === 29 || x === 32)) continue;
      stoneCandidates.push({ x, y });
    }
  }
  for (let i = stoneCandidates.length - 1; i > 0; i -= 1) {
    const j = rng.nextInt(0, i);
    const tmp = stoneCandidates[i]!;
    stoneCandidates[i] = stoneCandidates[j]!;
    stoneCandidates[j] = tmp;
  }
  for (const spot of stoneCandidates) {
    if (initialStoneCount >= 16) break;
    if (inStarterPatch(spot.x, spot.y)) continue;
    setObstacle(tiles, spot.x, spot.y, 'stone', 3);
    initialStoneCount += 1;
  }

  const props: ZoneLayoutProp[] = [
    {
      id: 'homestead_farmhouse',
      kind: 'farmhouse',
      x: 15,
      y: 2,
      width: 6,
      height: 4,
      walkable: false,
      labelKey: 'landmarks.farmhouse',
    },
    {
      id: 'homestead_porch_bench',
      kind: 'rest_bench',
      x: 19,
      y: 7,
      width: 1,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.restBench',
    },
    {
      id: 'homestead_workbench',
      kind: 'workbench',
      x: 14,
      y: 6,
      width: 1,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.workbench',
    },
    {
      id: 'homestead_shipping_bin',
      kind: 'shipping_bin',
      x: 21,
      y: 6,
      width: 1,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.shippingBin',
    },
    {
      id: 'homestead_stone_well',
      kind: 'stone_well',
      x: 25,
      y: 16,
      width: 1,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.stoneWell',
    },
    {
      id: 'homestead_coop_pad',
      kind: 'coop_pad',
      x: 5,
      y: 11,
      width: 3,
      height: 2,
      walkable: false,
      labelKey: 'landmarks.coopPad',
    },
    {
      id: 'homestead_barn_pad',
      kind: 'barn_pad',
      x: 4,
      y: 18,
      width: 4,
      height: 3,
      walkable: false,
      labelKey: 'landmarks.barnPad',
    },
    {
      id: 'homestead_windmill_ruin',
      kind: 'windmill_ruin',
      x: 4,
      y: 3,
      width: 3,
      height: 3,
      walkable: false,
      labelKey: 'landmarks.windmillRuin',
    },
    {
      id: 'homestead_broken_bridge',
      kind: 'broken_bridge',
      x: 16,
      y: 28,
      width: 4,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.brokenBridge',
    },
    { id: 'lantern_porch_west', kind: 'lantern_post', x: 15, y: 7, width: 1, height: 1, walkable: false },
    { id: 'lantern_porch_east', kind: 'lantern_post', x: 20, y: 7, width: 1, height: 1, walkable: false },
    { id: 'lantern_north_road', kind: 'lantern_post', x: 22, y: 2, width: 1, height: 1, walkable: false },
    { id: 'lantern_east_path', kind: 'lantern_post', x: 29, y: 12, width: 1, height: 1, walkable: false },
    { id: 'lantern_pond', kind: 'lantern_post', x: 24, y: 18, width: 1, height: 1, walkable: false },
    { id: 'lantern_bridge_west', kind: 'lantern_post', x: 15, y: 25, width: 1, height: 1, walkable: false },
    { id: 'lantern_bridge_east', kind: 'lantern_post', x: 20, y: 25, width: 1, height: 1, walkable: false },
    { id: 'flowers_yard_west', kind: 'flower_cluster', x: 13, y: 7, width: 1, height: 1, walkable: true },
    { id: 'flowers_yard_east', kind: 'flower_cluster', x: 22, y: 7, width: 1, height: 1, walkable: true },
    { id: 'flowers_pond_north', kind: 'flower_cluster', x: 27, y: 16, width: 2, height: 1, walkable: true },
    { id: 'flowers_coop_south', kind: 'flower_cluster', x: 4, y: 15, width: 2, height: 1, walkable: true },
    {
      id: 'homestead_signpost_north',
      kind: 'signpost',
      x: 22,
      y: 3,
      width: 1,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.signpostNorth',
    },
    {
      id: 'homestead_signpost_east',
      kind: 'signpost',
      x: 32,
      y: 12,
      width: 1,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.signpostEast',
    },
  ];

  const portals: ZonePortal[] = [
    {
      id: 'portal_homestead_to_farmhouse',
      x: 17,
      y: 6,
      width: 2,
      height: 1,
      targetZone: 'farmhouse',
      targetX: 5,
      targetY: 8,
      labelKey: 'landmarks.farmhouseDoor',
    },
    {
      id: 'portal_homestead_to_square',
      x: 23,
      y: 0,
      width: 2,
      height: 1,
      targetZone: 'square',
      targetX: 15,
      targetY: 26,
      labelKey: 'landmarks.northExit',
    },
    {
      id: 'portal_homestead_to_riverbank',
      x: 35,
      y: 13,
      width: 1,
      height: 2,
      targetZone: 'riverbank',
      targetX: 1,
      targetY: 12,
      labelKey: 'landmarks.eastExit',
    },
    {
      id: 'portal_homestead_to_quarry',
      x: 16,
      y: 31,
      width: 4,
      height: 1,
      targetZone: 'quarry',
      targetX: 14,
      targetY: 1,
      gatedByRestorationStage: 1,
      labelKey: 'landmarks.brokenBridge',
    },
  ];

  return {
    id: 'homestead',
    nameKey: 'zones.homestead',
    width: HOMESTEAD_WIDTH,
    height: HOMESTEAD_HEIGHT,
    spawnX: HOMESTEAD_SPAWN_X,
    spawnY: HOMESTEAD_SPAWN_Y,
    tiles,
    props,
    portals,
  };
}

export const HOMESTEAD_ZONE: ZoneDefinition = buildHomesteadZone(1024);

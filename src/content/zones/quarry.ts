import { createRng } from '../../sim/rng';
import type {
  ObstacleKind,
  TileGround,
  TileState,
  ZoneDefinition,
  ZoneLayoutProp,
  ZonePortal,
} from '../../sim/state';

export const QUARRY_WIDTH = 30;
export const QUARRY_HEIGHT = 26;
export const QUARRY_SPAWN_X = 14;
export const QUARRY_SPAWN_Y = 2;

export const WATERFALL_POOL_CENTER_X = 23.5;
export const WATERFALL_POOL_CENTER_Z = 10.5;
export const WATERFALL_POOL_RADIUS = 3.8;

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
      if (x >= 0 && x < QUARRY_WIDTH && y >= 0 && y < QUARRY_HEIGHT) {
        tiles[y * QUARRY_WIDTH + x] = makeTile(ground, elevation, waterDepth);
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
  const tile = tiles[y * QUARRY_WIDTH + x];
  if (tile && tile.ground !== 'water') {
    tile.obstacle = { kind, hp };
  }
}

export function buildQuarryZone(seed = 1024): ZoneDefinition {
  const tiles: TileState[] = Array.from(
    { length: QUARRY_WIDTH * QUARRY_HEIGHT },
    () => makeTile('grass', 0),
  );

  // Northwest elevated Whispering Woods terrace (elevation 1, stairs at x: 8..9, y: 7)
  setRect(tiles, 2, 1, 11, 6, 'grass', 1);
  setRect(tiles, 8, 7, 9, 7, 'stone', 0);

  // Northeast elevated Waterfall Cliff (elevation 2) & high mountain stream
  setRect(tiles, 22, 0, 29, 6, 'stone', 2);
  setRect(tiles, 23, 0, 24, 6, 'water', 2, 0.7);

  // Sanctuary Plinth for the ancient Glimmer Lantern Shrine (elevation 1, stairs at x: 17..18, y: 8)
  setRect(tiles, 17, 3, 21, 7, 'stone', 1);
  setRect(tiles, 17, 8, 18, 8, 'stone', 0);

  // North entrance trail & central clearing path
  setRect(tiles, 14, 0, 15, 14, 'stone', 0);
  setRect(tiles, 15, 9, 19, 11, 'dirt', 0);
  setRect(tiles, 8, 8, 14, 9, 'dirt', 0);

  // Deep Waterfall Fishing Pool (x: 20..27, y: 8..13)
  for (let y = 8; y <= 13; y += 1) {
    for (let x = 20; x <= 27; x += 1) {
      const isCorner = (x === 20 || x === 27) && (y === 8 || y === 13);
      if (isCorner) continue;
      const dist = Math.hypot(x + 0.5 - WATERFALL_POOL_CENTER_X, y + 0.5 - WATERFALL_POOL_CENTER_Z);
      const depth = dist < 1.35 ? 1.0 : dist < 2.65 ? 0.65 : 0.3;
      tiles[y * QUARRY_WIDTH + x] = makeTile('water', 0, depth);
    }
  }

  // Mossy granite Quarry Floor & mining ledges (south & southeast)
  setRect(tiles, 14, 15, 27, 23, 'stone', 0);
  setRect(tiles, 10, 18, 13, 22, 'dirt', 0);

  const props: ZoneLayoutProp[] = [
    {
      id: 'quarry_glimmer_shrine',
      kind: 'glimmer_shrine',
      x: 19,
      y: 4,
      width: 2,
      height: 2,
      walkable: false,
      labelKey: 'landmarks.glimmerShrine',
    },
    {
      id: 'quarry_waterfall',
      kind: 'waterfall',
      x: 23,
      y: 6,
      width: 2,
      height: 2,
      walkable: false,
      labelKey: 'landmarks.waterfall',
    },
    { id: 'qr_lantern_entry', kind: 'lantern_post', x: 13, y: 2, width: 1, height: 1, walkable: false },
    { id: 'qr_lantern_stairs', kind: 'lantern_post', x: 16, y: 8, width: 1, height: 1, walkable: false },
    { id: 'qr_lantern_shrine_w', kind: 'lantern_post', x: 17, y: 4, width: 1, height: 1, walkable: false },
    { id: 'qr_lantern_quarry', kind: 'lantern_post', x: 14, y: 15, width: 1, height: 1, walkable: false },
    { id: 'qr_flowers_woods', kind: 'flower_cluster', x: 5, y: 11, width: 2, height: 1, walkable: true },
    { id: 'qr_flowers_shrine', kind: 'flower_cluster', x: 18, y: 6, width: 1, height: 1, walkable: true },
    {
      id: 'quarry_cavern_entrance',
      kind: 'cavern_entrance',
      x: 26,
      y: 14,
      width: 2,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.glimmerCavern',
    },
  ];

  // Perimeter forest & cliff-top pine groves
  for (let y = 0; y < QUARRY_HEIGHT; y += 1) {
    for (let x = 0; x < QUARRY_WIDTH; x += 1) {
      const tile = tiles[y * QUARRY_WIDTH + x]!;
      if (tile.ground === 'water') continue;
      const inNorthExit = x >= 13 && x <= 16 && y <= 3;
      if (inNorthExit) continue;

      const isOuter = x <= 1 || x >= QUARRY_WIDTH - 2 || y === 0 || y >= QUARRY_HEIGHT - 2;
      if (isOuter && (x + y) % 2 === 0) {
        setObstacle(tiles, x, y, 'tree', 4);
      }
    }
  }

  // Tall Whispering Woods hardwood pines on west forest & NW plateau
  const hardwoodCoords: ReadonlyArray<readonly [number, number]> = [
    [3, 3],
    [6, 4],
    [4, 9],
    [6, 13],
    [3, 15],
    [8, 15],
    [5, 19],
    [9, 20],
  ];
  for (const [hx, hy] of hardwoodCoords) {
    setObstacle(tiles, hx, hy, 'hardwood', 4);
  }

  // Initial Quarry boulders: stone, coal, copper ore, and gold ore
  const oreNodes: ReadonlyArray<{ x: number; y: number; kind: ObstacleKind; hp: number }> = [
    { x: 16, y: 16, kind: 'stone', hp: 3 },
    { x: 18, y: 16, kind: 'stone', hp: 3 },
    { x: 20, y: 17, kind: 'stone', hp: 3 },
    { x: 22, y: 19, kind: 'stone', hp: 3 },
    { x: 15, y: 20, kind: 'stone', hp: 3 },
    { x: 19, y: 22, kind: 'stone', hp: 3 },
    { x: 24, y: 21, kind: 'stone', hp: 3 },
    { x: 11, y: 19, kind: 'stone', hp: 3 },
    { x: 17, y: 18, kind: 'coal_rock', hp: 3 },
    { x: 21, y: 15, kind: 'coal_rock', hp: 3 },
    { x: 25, y: 18, kind: 'coal_rock', hp: 3 },
    { x: 17, y: 21, kind: 'coal_rock', hp: 3 },
    { x: 19, y: 18, kind: 'copper_ore', hp: 3 },
    { x: 23, y: 16, kind: 'copper_ore', hp: 3 },
    { x: 25, y: 20, kind: 'copper_ore', hp: 3 },
    { x: 21, y: 21, kind: 'copper_ore', hp: 3 },
    { x: 16, y: 22, kind: 'copper_ore', hp: 3 },
    { x: 24, y: 16, kind: 'gold_ore', hp: 4 },
    { x: 26, y: 19, kind: 'gold_ore', hp: 4 },
    { x: 23, y: 22, kind: 'gold_ore', hp: 4 },
  ];
  for (const node of oreNodes) {
    setObstacle(tiles, node.x, node.y, node.kind, node.hp);
  }

  // Light woodland scatter (twigs & weeds) in lower woods
  const rng = createRng(seed ^ 0x51554152);
  for (let y = 10; y <= 22; y += 1) {
    for (let x = 3; x <= 12; x += 1) {
      const tile = tiles[y * QUARRY_WIDTH + x]!;
      if (tile.ground !== 'grass' || tile.obstacle || tile.elevation !== 0) continue;
      if (x >= 7 && x <= 10 && y <= 11) continue;
      const roll = rng.next();
      if (roll < 0.08) {
        setObstacle(tiles, x, y, 'weed', 1);
      } else if (roll < 0.14) {
        setObstacle(tiles, x, y, 'twig', 2);
      }
    }
  }

  for (let x = 25; x <= 27; x += 1) {
    const landing = tiles[15 * QUARRY_WIDTH + x];
    if (landing) {
      landing.ground = 'stone';
      landing.elevation = 0;
      delete landing.obstacle;
    }
  }

  const portals: ZonePortal[] = [
    {
      id: 'portal_quarry_to_homestead',
      x: 14,
      y: 0,
      width: 2,
      height: 1,
      targetZone: 'homestead',
      targetX: 17,
      targetY: 30,
      labelKey: 'landmarks.northToHomestead',
    },
    {
      id: 'portal_quarry_to_cavern',
      x: 26,
      y: 15,
      width: 2,
      height: 1,
      targetZone: 'cavern',
      targetX: 8,
      targetY: 14,
      labelKey: 'landmarks.glimmerCavern',
    },
  ];

  return {
    id: 'quarry',
    nameKey: 'zones.quarry',
    width: QUARRY_WIDTH,
    height: QUARRY_HEIGHT,
    spawnX: QUARRY_SPAWN_X,
    spawnY: QUARRY_SPAWN_Y,
    tiles,
    props,
    portals,
  };
}

export const QUARRY_ZONE: ZoneDefinition = buildQuarryZone(1024);

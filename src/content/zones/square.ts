import { createRng } from '../../sim/rng';
import type {
  ObstacleKind,
  TileGround,
  TileState,
  ZoneDefinition,
  ZoneLayoutProp,
  ZonePortal,
} from '../../sim/state';

export const SQUARE_WIDTH = 32;
export const SQUARE_HEIGHT = 28;
export const SQUARE_SPAWN_X = 15;
export const SQUARE_SPAWN_Y = 20;

function makeTile(ground: TileGround = 'grass', elevation = 0): TileState {
  return { ground, elevation, tilled: false, watered: false };
}

function setRect(
  tiles: TileState[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  ground: TileGround,
  elevation = 0,
): void {
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (x >= 0 && x < SQUARE_WIDTH && y >= 0 && y < SQUARE_HEIGHT) {
        tiles[y * SQUARE_WIDTH + x] = makeTile(ground, elevation);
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
  const tile = tiles[y * SQUARE_WIDTH + x];
  if (tile && tile.ground !== 'water') {
    tile.obstacle = { kind, hp };
  }
}

export function buildSquareZone(seed = 1024): ZoneDefinition {
  const tiles: TileState[] = Array.from(
    { length: SQUARE_WIDTH * SQUARE_HEIGHT },
    () => makeTile('grass', 0),
  );

  // Cobblestone town plaza & festival courtyard
  setRect(tiles, 9, 8, 22, 20, 'stone', 0);
  // North shop & smithy terrace
  setRect(tiles, 7, 3, 26, 8, 'stone', 0);
  // South avenue to Homestead
  setRect(tiles, 15, 20, 16, 27, 'stone', 0);
  // East lane to Breezy Riverbank
  setRect(tiles, 22, 14, 27, 15, 'stone', 0);
  setRect(tiles, 28, 14, 31, 15, 'dirt', 0);
  // Cottage lanes & garden stoops
  setRect(tiles, 3, 13, 8, 15, 'stone', 0);
  setRect(tiles, 23, 13, 29, 15, 'stone', 0);
  setRect(tiles, 8, 16, 8, 22, 'stone', 0);
  setRect(tiles, 4, 23, 8, 23, 'stone', 0);
  setRect(tiles, 22, 16, 22, 22, 'stone', 0);
  setRect(tiles, 22, 23, 26, 23, 'stone', 0);

  const props: ZoneLayoutProp[] = [
    {
      id: 'square_fountain',
      kind: 'stone_fountain',
      x: 14,
      y: 12,
      width: 4,
      height: 4,
      walkable: false,
      labelKey: 'landmarks.stoneFountain',
    },
    {
      id: 'square_fountain_bench',
      kind: 'rest_bench',
      x: 15,
      y: 10,
      width: 2,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.restBench',
    },
    {
      id: 'square_mina_store',
      kind: 'mina_store',
      x: 7,
      y: 3,
      width: 6,
      height: 4,
      walkable: false,
      labelKey: 'landmarks.minaStore',
    },
    {
      id: 'square_bram_smithy',
      kind: 'bram_smithy',
      x: 20,
      y: 3,
      width: 6,
      height: 4,
      walkable: false,
      labelKey: 'landmarks.bramSmithy',
    },
    {
      id: 'square_bulletin_board',
      kind: 'bulletin_board',
      x: 15,
      y: 7,
      width: 2,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.bulletinBoard',
    },
    {
      id: 'square_cottage_mina',
      kind: 'villager_cottage',
      x: 3,
      y: 9,
      width: 4,
      height: 4,
      walkable: false,
      labelKey: 'landmarks.villagerCottage',
    },
    {
      id: 'square_cottage_bram',
      kind: 'villager_cottage',
      x: 26,
      y: 9,
      width: 4,
      height: 4,
      walkable: false,
      labelKey: 'landmarks.villagerCottage',
    },
    {
      id: 'square_cottage_sora',
      kind: 'villager_cottage',
      x: 4,
      y: 19,
      width: 4,
      height: 4,
      walkable: false,
      labelKey: 'landmarks.villagerCottage',
    },
    {
      id: 'square_cottage_oren',
      kind: 'villager_cottage',
      x: 23,
      y: 19,
      width: 4,
      height: 4,
      walkable: false,
      labelKey: 'landmarks.villagerCottage',
    },
    {
      id: 'square_curio_display',
      kind: 'curio_display',
      x: 21,
      y: 19,
      width: 1,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.curioDisplay',
    },
    // Warm street lantern posts
    { id: 'sq_lantern_nw', kind: 'lantern_post', x: 12, y: 10, width: 1, height: 1, walkable: false },
    { id: 'sq_lantern_ne', kind: 'lantern_post', x: 19, y: 10, width: 1, height: 1, walkable: false },
    { id: 'sq_lantern_sw', kind: 'lantern_post', x: 12, y: 17, width: 1, height: 1, walkable: false },
    { id: 'sq_lantern_se', kind: 'lantern_post', x: 19, y: 17, width: 1, height: 1, walkable: false },
    { id: 'sq_lantern_store', kind: 'lantern_post', x: 13, y: 7, width: 1, height: 1, walkable: false },
    { id: 'sq_lantern_smithy', kind: 'lantern_post', x: 19, y: 7, width: 1, height: 1, walkable: false },
    { id: 'sq_lantern_south_a', kind: 'lantern_post', x: 14, y: 21, width: 1, height: 1, walkable: false },
    { id: 'sq_lantern_south_b', kind: 'lantern_post', x: 17, y: 25, width: 1, height: 1, walkable: false },
    { id: 'sq_lantern_east_a', kind: 'lantern_post', x: 24, y: 13, width: 1, height: 1, walkable: false },
    { id: 'sq_lantern_east_b', kind: 'lantern_post', x: 29, y: 13, width: 1, height: 1, walkable: false },
    // Plaza flower planters
    { id: 'sq_planter_nw', kind: 'flower_planter', x: 9, y: 9, width: 1, height: 1, walkable: false },
    { id: 'sq_planter_ne', kind: 'flower_planter', x: 22, y: 9, width: 1, height: 1, walkable: false },
    { id: 'sq_planter_sw', kind: 'flower_planter', x: 9, y: 18, width: 1, height: 1, walkable: false },
    { id: 'sq_planter_se', kind: 'flower_planter', x: 22, y: 18, width: 1, height: 1, walkable: false },
    // Cottage flower beds
    { id: 'sq_flowers_mina', kind: 'flower_cluster', x: 3, y: 16, width: 2, height: 1, walkable: true },
    { id: 'sq_flowers_bram', kind: 'flower_cluster', x: 27, y: 16, width: 2, height: 1, walkable: true },
    { id: 'sq_flowers_sora', kind: 'flower_cluster', x: 9, y: 22, width: 2, height: 1, walkable: true },
    { id: 'sq_flowers_oren', kind: 'flower_cluster', x: 20, y: 22, width: 2, height: 1, walkable: true },
  ];

  // Perimeter tree groves framing the village square cleanly
  const rng = createRng(seed ^ 0x53515541);
  for (let y = 0; y < SQUARE_HEIGHT; y += 1) {
    for (let x = 0; x < SQUARE_WIDTH; x += 1) {
      const inSouthExit = x >= 13 && x <= 18 && y >= 24;
      const inEastExit = x >= 28 && y >= 12 && y <= 17;
      if (inSouthExit || inEastExit) continue;

      const isEdge = x <= 1 || x >= SQUARE_WIDTH - 2 || y <= 1 || y >= SQUARE_HEIGHT - 2;
      if (!isEdge) continue;
      if ((x + y) % 2 === 0 && rng.next() < 0.85) {
        setObstacle(tiles, x, y, 'tree', 4);
      }
    }
  }

  const portals: ZonePortal[] = [
    {
      id: 'portal_square_to_homestead',
      x: 15,
      y: 27,
      width: 2,
      height: 1,
      targetZone: 'homestead',
      targetX: 23,
      targetY: 1,
      labelKey: 'landmarks.southToHomestead',
    },
    {
      id: 'portal_square_to_riverbank',
      x: 31,
      y: 14,
      width: 1,
      height: 2,
      targetZone: 'riverbank',
      targetX: 1,
      targetY: 5,
      labelKey: 'landmarks.eastExit',
    },
  ];

  return {
    id: 'square',
    nameKey: 'zones.square',
    width: SQUARE_WIDTH,
    height: SQUARE_HEIGHT,
    spawnX: SQUARE_SPAWN_X,
    spawnY: SQUARE_SPAWN_Y,
    tiles,
    props,
    portals,
  };
}

export const SQUARE_ZONE: ZoneDefinition = buildSquareZone(1024);

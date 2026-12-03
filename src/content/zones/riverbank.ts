import { createRng } from '../../sim/rng';
import type {
  ObstacleKind,
  TileGround,
  TileState,
  ZoneDefinition,
  ZoneLayoutProp,
  ZonePortal,
} from '../../sim/state';

export const RIVERBANK_WIDTH = 28;
export const RIVERBANK_HEIGHT = 24;
export const RIVERBANK_SPAWN_X = 11;
export const RIVERBANK_SPAWN_Y = 12;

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
      if (x >= 0 && x < RIVERBANK_WIDTH && y >= 0 && y < RIVERBANK_HEIGHT) {
        tiles[y * RIVERBANK_WIDTH + x] = makeTile(ground, elevation, waterDepth);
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
  const tile = tiles[y * RIVERBANK_WIDTH + x];
  if (tile && tile.ground !== 'water') {
    tile.obstacle = { kind, hp };
  }
}

export function riverCenterX(z: number): number {
  return 19.0 + Math.sin(z * 0.24) * 2.1 - Math.max(0, z - 16) * 0.65;
}

export function riverHalfWidth(z: number): number {
  return 2.75 + Math.exp(-Math.pow((z - 12.5) / 3.8, 2)) * 2.05;
}

export function buildRiverbankZone(seed = 1024): ZoneDefinition {
  const tiles: TileState[] = Array.from(
    { length: RIVERBANK_WIDTH * RIVERBANK_HEIGHT },
    () => makeTile('grass', 0),
  );

  // Winding scenic river across the east/south bend with smooth cross-channel & pool depth
  for (let y = 0; y < RIVERBANK_HEIGHT; y += 1) {
    const cx = riverCenterX(y + 0.5);
    const hw = riverHalfWidth(y + 0.5);
    for (let x = 0; x < RIVERBANK_WIDTH; x += 1) {
      const dist = Math.abs(x + 0.5 - cx);
      if (dist <= hw) {
        const norm = dist / hw;
        const depth = norm < 0.35 ? 1.0 : norm < 0.7 ? 0.65 : 0.3;
        tiles[y * RIVERBANK_WIDTH + x] = makeTile('water', 0, depth);
      }
    }
  }

  // Dirt footpaths from West exit (Homestead) and Northwest exit (Square)
  setRect(tiles, 0, 12, 12, 13, 'dirt', 0);
  setRect(tiles, 0, 5, 6, 6, 'dirt', 0);
  setRect(tiles, 5, 6, 6, 12, 'dirt', 0);
  setRect(tiles, 6, 8, 10, 8, 'dirt', 0);

  // Wooden Fishing Pier jutting out into the deep fishing pool (walkable deck over water!)
  setRect(tiles, 13, 12, 17, 13, 'wood', 0);

  // Walkable mossy river stepping stones ford across the southern bend
  for (let x = 11; x <= 20; x += 1) {
    tiles[18 * RIVERBANK_WIDTH + x] = makeTile('bridge', 0);
  }

  const props: ZoneLayoutProp[] = [
    {
      id: 'riverbank_pier',
      kind: 'fishing_pier',
      x: 13,
      y: 12,
      width: 5,
      height: 2,
      walkable: true,
      labelKey: 'landmarks.fishingPier',
    },
    {
      id: 'riverbank_pier_bench',
      kind: 'rest_bench',
      x: 10,
      y: 14,
      width: 1,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.restBench',
    },
    {
      id: 'riverbank_stepping_stones',
      kind: 'stepping_stones',
      x: 11,
      y: 18,
      width: 10,
      height: 1,
      walkable: true,
      labelKey: 'landmarks.steppingStones',
    },
    {
      id: 'riverbank_sora_easel',
      kind: 'sora_easel',
      x: 11,
      y: 7,
      width: 2,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.soraEasel',
    },
    {
      id: 'riverbank_signpost',
      kind: 'signpost',
      x: 7,
      y: 11,
      width: 1,
      height: 1,
      walkable: false,
    },
    { id: 'rb_lantern_west', kind: 'lantern_post', x: 2, y: 11, width: 1, height: 1, walkable: false },
    { id: 'rb_lantern_nw', kind: 'lantern_post', x: 3, y: 4, width: 1, height: 1, walkable: false },
    { id: 'rb_lantern_fork', kind: 'lantern_post', x: 7, y: 7, width: 1, height: 1, walkable: false },
    { id: 'rb_lantern_shore', kind: 'lantern_post', x: 12, y: 11, width: 1, height: 1, walkable: false },
    { id: 'rb_flowers_north', kind: 'flower_cluster', x: 9, y: 5, width: 2, height: 1, walkable: true },
    { id: 'rb_flowers_south', kind: 'flower_cluster', x: 7, y: 16, width: 2, height: 1, walkable: true },
    { id: 'rb_flowers_east', kind: 'flower_cluster', x: 21, y: 18, width: 2, height: 1, walkable: true },
  ];

  // Scenic riverside trees along meadow edges while leaving paths, portals & pier clear
  const rng = createRng(seed ^ 0x52495645);
  for (let y = 0; y < RIVERBANK_HEIGHT; y += 1) {
    for (let x = 0; x < RIVERBANK_WIDTH; x += 1) {
      const tile = tiles[y * RIVERBANK_WIDTH + x]!;
      if (tile.ground !== 'grass') continue;

      const nearWestExit = x <= 3 && y >= 10 && y <= 15;
      const nearNwExit = x <= 3 && y >= 3 && y <= 8;
      const nearProps = props.some(
        (p) => x >= p.x - 1 && x <= p.x + p.width && y >= p.y - 1 && y <= p.y + p.height,
      );
      if (nearWestExit || nearNwExit || nearProps) continue;

      const isBorder = x <= 1 || x >= RIVERBANK_WIDTH - 2 || y <= 1 || y >= RIVERBANK_HEIGHT - 2;
      if (isBorder && (x + y) % 2 === 0 && rng.next() < 0.85) {
        setObstacle(tiles, x, y, 'tree', 4);
      } else if (x >= 3 && x <= 10 && y >= 17 && y <= 20 && (x + y) % 3 === 0 && rng.next() < 0.25) {
        setObstacle(tiles, x, y, 'tree', 4);
      }
    }
  }

  const portals: ZonePortal[] = [
    {
      id: 'portal_riverbank_to_homestead',
      x: 0,
      y: 12,
      width: 1,
      height: 2,
      targetZone: 'homestead',
      targetX: 34,
      targetY: 13,
      labelKey: 'landmarks.westToHomestead',
    },
    {
      id: 'portal_riverbank_to_square',
      x: 0,
      y: 5,
      width: 1,
      height: 2,
      targetZone: 'square',
      targetX: 30,
      targetY: 14,
      labelKey: 'landmarks.nwToSquare',
    },
  ];

  return {
    id: 'riverbank',
    nameKey: 'zones.riverbank',
    width: RIVERBANK_WIDTH,
    height: RIVERBANK_HEIGHT,
    spawnX: RIVERBANK_SPAWN_X,
    spawnY: RIVERBANK_SPAWN_Y,
    tiles,
    props,
    portals,
  };
}

export const RIVERBANK_ZONE: ZoneDefinition = buildRiverbankZone(1024);

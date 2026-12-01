import { createRng, hashSeed } from '../../sim/rng';
import type { ObstacleKind, TileState, ZoneDefinition, ZoneLayoutProp, ZonePortal } from '../../sim/state';

export const CAVERN_WIDTH = 18;
export const CAVERN_HEIGHT = 18;
export const CAVERN_SPAWN_X = 8;
export const CAVERN_SPAWN_Y = 14;

const OBSTACLE_HP: Record<
  Extract<ObstacleKind, 'stone' | 'coal_rock' | 'copper_ore' | 'gold_ore' | 'geode_node' | 'glimmer_crystal_ore'>,
  number
> = {
  stone: 3,
  coal_rock: 3,
  copper_ore: 3,
  gold_ore: 4,
  geode_node: 4,
  glimmer_crystal_ore: 5,
};

type CavernRockKind = keyof typeof OBSTACLE_HP;

function buildFloorRockList(floor: number): CavernRockKind[] {
  const list: CavernRockKind[] = [];
  const pushMany = (kind: CavernRockKind, count: number) => {
    for (let i = 0; i < count; i += 1) {
      list.push(kind);
    }
  };

  if (floor <= 3) {
    pushMany('geode_node', floor === 3 ? 2 : 1);
    pushMany('copper_ore', 4 + (floor - 1));
    pushMany('coal_rock', 4);
    pushMany('stone', 10 - (floor - 1));
  } else if (floor <= 7) {
    pushMany('geode_node', floor >= 6 ? 4 : 3);
    pushMany('gold_ore', floor >= 6 ? 4 : 2);
    pushMany('copper_ore', 5);
    pushMany('coal_rock', 4);
    pushMany('stone', 6);
  } else if (floor < 10) {
    pushMany('glimmer_crystal_ore', floor === 9 ? 6 : 5);
    pushMany('geode_node', floor === 9 ? 6 : 4);
    pushMany('gold_ore', 7);
    pushMany('coal_rock', 6);
  } else {
    pushMany('glimmer_crystal_ore', 10);
    pushMany('geode_node', 8);
    pushMany('gold_ore', 6);
    pushMany('coal_rock', 4);
  }

  return list;
}

export function buildCavernFloorZone(floor: number, seed = 1024): ZoneDefinition {
  const clampedFloor = Math.max(1, Math.min(10, Math.round(floor)));
  const tiles: TileState[] = Array.from(
    { length: CAVERN_WIDTH * CAVERN_HEIGHT },
    (): TileState => ({
      ground: 'stone',
      elevation: 0,
      tilled: false,
      watered: false,
    }),
  );

  const props: ZoneLayoutProp[] = [
    {
      id: 'cavern_wall_north',
      kind: 'interior_wall',
      x: 0,
      y: 0,
      width: CAVERN_WIDTH,
      height: 1,
      walkable: false,
    },
    {
      id: 'cavern_wall_south',
      kind: 'interior_wall',
      x: 0,
      y: CAVERN_HEIGHT - 1,
      width: CAVERN_WIDTH,
      height: 1,
      walkable: false,
    },
    {
      id: 'cavern_wall_west',
      kind: 'interior_wall',
      x: 0,
      y: 1,
      width: 1,
      height: CAVERN_HEIGHT - 2,
      walkable: false,
    },
    {
      id: 'cavern_wall_east',
      kind: 'interior_wall',
      x: CAVERN_WIDTH - 1,
      y: 1,
      width: 1,
      height: CAVERN_HEIGHT - 2,
      walkable: false,
    },
    {
      id: 'cavern_ladder_up',
      kind: 'cavern_ladder_up',
      x: 8,
      y: 15,
      width: 1,
      height: 1,
      walkable: false,
      labelKey: 'cavern.ladderUp',
    },
    {
      id: 'cavern_elevator',
      kind: 'cavern_elevator',
      x: 10,
      y: 15,
      width: 1,
      height: 1,
      walkable: false,
      labelKey: 'cavern.elevator',
    },
    { id: 'cavern_lantern_nw', kind: 'cavern_lantern_pillar', x: 3, y: 3, width: 1, height: 1, walkable: false },
    { id: 'cavern_lantern_ne', kind: 'cavern_lantern_pillar', x: 14, y: 3, width: 1, height: 1, walkable: false },
    { id: 'cavern_lantern_sw', kind: 'cavern_lantern_pillar', x: 3, y: 13, width: 1, height: 1, walkable: false },
    { id: 'cavern_lantern_se', kind: 'cavern_lantern_pillar', x: 14, y: 13, width: 1, height: 1, walkable: false },
  ];

  const isPropTile = (x: number, y: number): boolean =>
    props.some((p) => x >= p.x && x < p.x + p.width && y >= p.y && y < p.y + p.height);

  const candidates: Array<{ x: number; y: number }> = [];
  for (let y = 2; y <= CAVERN_HEIGHT - 3; y += 1) {
    for (let x = 2; x <= CAVERN_WIDTH - 3; x += 1) {
      if (x >= 7 && x <= 11 && y >= 13 && y <= 16) continue;
      if (isPropTile(x, y)) continue;
      candidates.push({ x, y });
    }
  }

  const rng = createRng(hashSeed(seed, clampedFloor, 0x43415645));
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = rng.nextInt(0, i);
    const tmp = candidates[i]!;
    candidates[i] = candidates[j]!;
    candidates[j] = tmp;
  }

  const rockPlan = buildFloorRockList(clampedFloor);
  for (let i = 0; i < rockPlan.length && i < candidates.length; i += 1) {
    const pos = candidates[i]!;
    const kind = rockPlan[i]!;
    const tile = tiles[pos.y * CAVERN_WIDTH + pos.x];
    if (tile) {
      tile.obstacle = { kind, hp: OBSTACLE_HP[kind] };
    }
  }

  const portals: ZonePortal[] = [
    {
      id: 'portal_cavern_to_quarry',
      x: 8,
      y: 15,
      width: 1,
      height: 1,
      targetZone: 'quarry',
      targetX: 26,
      targetY: 16,
      labelKey: 'cavern.ladderUp',
    },
  ];

  return {
    id: 'cavern',
    nameKey: 'zones.cavern',
    width: CAVERN_WIDTH,
    height: CAVERN_HEIGHT,
    spawnX: CAVERN_SPAWN_X,
    spawnY: CAVERN_SPAWN_Y,
    tiles,
    props,
    portals,
  };
}

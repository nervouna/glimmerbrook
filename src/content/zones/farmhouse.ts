import type { TileState, ZoneDefinition, ZoneLayoutProp, ZonePortal } from '../../sim/state';

export const FARMHOUSE_WIDTH = 12;
export const FARMHOUSE_HEIGHT = 10;
export const FARMHOUSE_ENTRY_X = 5;
export const FARMHOUSE_ENTRY_Y = 8;
export const FARMHOUSE_SPAWN_X = FARMHOUSE_ENTRY_X;
export const FARMHOUSE_SPAWN_Y = FARMHOUSE_ENTRY_Y;
export const FARMHOUSE_BED_WAKE_X = 5;
export const FARMHOUSE_BED_WAKE_Y = 4;

export function buildFarmhouseZone(): ZoneDefinition {
  const tiles: TileState[] = Array.from(
    { length: FARMHOUSE_WIDTH * FARMHOUSE_HEIGHT },
    (): TileState => ({
      ground: 'wood',
      elevation: 0,
      tilled: false,
      watered: false,
    }),
  );

  const props: ZoneLayoutProp[] = [
    {
      id: 'farmhouse_wall_north',
      kind: 'interior_wall',
      x: 0,
      y: 0,
      width: FARMHOUSE_WIDTH,
      height: 1,
      walkable: false,
    },
    {
      id: 'farmhouse_wall_west',
      kind: 'interior_wall',
      x: 0,
      y: 1,
      width: 1,
      height: FARMHOUSE_HEIGHT - 1,
      walkable: false,
    },
    {
      id: 'farmhouse_wall_east',
      kind: 'interior_wall',
      x: FARMHOUSE_WIDTH - 1,
      y: 1,
      width: 1,
      height: FARMHOUSE_HEIGHT - 1,
      walkable: false,
    },
    {
      id: 'farmhouse_wall_south_west',
      kind: 'interior_wall',
      x: 1,
      y: 9,
      width: 4,
      height: 1,
      walkable: false,
    },
    {
      id: 'farmhouse_wall_south_east',
      kind: 'interior_wall',
      x: 7,
      y: 9,
      width: 4,
      height: 1,
      walkable: false,
    },
    {
      id: 'farmhouse_kitchen',
      kind: 'farmhouse_kitchen',
      x: 1,
      y: 1,
      width: 2,
      height: 1,
      walkable: false,
      labelKey: 'farmhouse.kitchen',
    },
    {
      id: 'farmhouse_bed',
      kind: 'farmhouse_bed',
      x: 3,
      y: 2,
      width: 2,
      height: 2,
      walkable: false,
      labelKey: 'farmhouse.bed',
    },
    {
      id: 'farmhouse_fireplace',
      kind: 'farmhouse_fireplace',
      x: 6,
      y: 1,
      width: 2,
      height: 1,
      walkable: false,
      labelKey: 'farmhouse.fireplace',
    },
    {
      id: 'farmhouse_trophy_shelf',
      kind: 'farmhouse_trophy_shelf',
      x: 9,
      y: 1,
      width: 2,
      height: 1,
      walkable: false,
      labelKey: 'farmhouse.trophyShelf',
    },
    {
      id: 'farmhouse_desk',
      kind: 'farmhouse_desk',
      x: 9,
      y: 4,
      width: 2,
      height: 2,
      walkable: false,
      labelKey: 'farmhouse.desk',
    },
  ];

  const portals: ZonePortal[] = [
    {
      id: 'portal_farmhouse_to_homestead',
      x: 5,
      y: 9,
      width: 2,
      height: 1,
      targetZone: 'homestead',
      targetX: 17,
      targetY: 7,
      labelKey: 'landmarks.farmhouseExit',
    },
  ];

  return {
    id: 'farmhouse',
    nameKey: 'zones.farmhouse',
    width: FARMHOUSE_WIDTH,
    height: FARMHOUSE_HEIGHT,
    spawnX: FARMHOUSE_ENTRY_X,
    spawnY: FARMHOUSE_ENTRY_Y,
    tiles,
    props,
    portals,
  };
}

export const FARMHOUSE_ZONE: ZoneDefinition = buildFarmhouseZone();

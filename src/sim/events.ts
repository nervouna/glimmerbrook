import type { ObstacleKind, Quality, Season, TileGround, ZoneId } from './state';

export type RockKind = Extract<ObstacleKind, 'stone' | 'coal_rock' | 'copper_ore' | 'gold_ore'>;
export type TreeKind = Extract<ObstacleKind, 'tree' | 'hardwood'>;

export type SimEvent =
  | { type: 'TILE_TILLED'; zone: ZoneId; x: number; y: number }
  | { type: 'CROP_WATERED'; zone: ZoneId; x: number; y: number }
  | {
      type: 'CROP_HARVESTED';
      zone: ZoneId;
      x: number;
      y: number;
      cropId: string;
      quality: Quality;
      count: number;
    }
  | { type: 'TREE_HIT'; zone: ZoneId; x: number; y: number; remainingHp: number }
  | { type: 'TREE_FELL'; zone: ZoneId; x: number; y: number; kind: TreeKind }
  | { type: 'ROCK_MINED'; zone: ZoneId; x: number; y: number; kind: RockKind }
  | {
      type: 'ITEM_DROPPED';
      zone: ZoneId;
      x: number;
      y: number;
      itemId: string;
      count: number;
      quality: Quality;
    }
  | { type: 'FISH_HOOKED'; zone: ZoneId; fishId: string }
  | { type: 'FISH_CAUGHT'; zone: ZoneId; fishId: string; quality: Quality; perfect: boolean }
  | {
      type: 'MACHINE_DONE';
      zone: ZoneId;
      x: number;
      y: number;
      machineId: string;
      outputItemId: string;
      outputCount: number;
    }
  | { type: 'CHICKEN_PETTED'; chickenId: string; hearts: number }
  | {
      type: 'NPC_GIFTED';
      npcId: string;
      itemId: string;
      reaction: 'love' | 'like' | 'neutral';
    }
  | { type: 'RESTORATION_STAGE_COMPLETE'; stage: number }
  | { type: 'FESTIVAL_STARTED'; season: Season; festivalId: string }
  | { type: 'DAY_ENDED'; totalDay: number; goldEarned: number }
  | { type: 'ZONE_CHANGED'; fromZone: ZoneId; toZone: ZoneId; x: number; y: number }
  | { type: 'PLAYER_STEPPED'; zone: ZoneId; x: number; y: number; ground: TileGround };

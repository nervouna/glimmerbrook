import type { Plan } from '../content/projects';
import type { GuestVisit } from './guests';
import type { GardenPiece } from '../content/garden';
import type {
  BarnAnimalSpecies,
  BuffKind,
  DuskRitualId,
  MasteryPillarId,
  NpcId,
  ObstacleKind,
  Quality,
  Season,
  SketchPromptId,
  TileGround,
  ToolTier,
  UpgradeableTool,
  ZoneId,
} from './state';

export type RockKind = Extract<
  ObstacleKind,
  'stone' | 'coal_rock' | 'copper_ore' | 'gold_ore' | 'geode_node' | 'glimmer_crystal_ore'
>;
export type TreeKind = Extract<ObstacleKind, 'tree' | 'hardwood'>;

export type SimEvent =
  | { type: 'APPEARANCE_CHANGED'; totalMinutes: number }
  | { type: 'PROJECT_PLANNED' | 'PROJECT_REMODELED'; npcId: NpcId; plan: Plan; totalMinutes: number }
  | { type: 'PROJECT_BUILT'; npcId: NpcId; plan: Plan; totalMinutes: number }
  | { type: 'PROJECT_REVEALED'; npcId: NpcId; plan: Plan; totalMinutes: number }
  | { type: 'PROJECT_CONTRIBUTED'; npcId: NpcId; itemId: string; quality: Quality;
      count: number; given: number; totalMinutes: number }
  | { type: 'ENSEMBLE_PLAYED'; totalMinutes: number }
  | ({ type: 'GUEST_ARRIVED'; totalDay: number } & GuestVisit)
  | ({ type: 'GUEST_LEFT' } & GuestVisit)
  | ({ type: 'GUEST_ECHOED'; totalDay: number; trust: number; reward: number } & GuestVisit)
  | { type: 'GARDEN_SCORE_SAVED'; totalMinutes: number }
  | { type: 'GARDEN_CHANGED'; zone: 'homestead'; x: number; y: number; piece: GardenPiece | null }
  | { type: 'TILE_TILLED'; zone: ZoneId; x: number; y: number }
  | { type: 'TILE_UNTILLED'; zone: ZoneId; x: number; y: number }
  | { type: 'TILE_FERTILIZED'; zone: ZoneId; x: number; y: number }
  | { type: 'AUTO_COLLECTED'; itemCount: number }
  | { type: 'CROP_PLANTED'; zone: ZoneId; x: number; y: number; cropId: string }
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
  | { type: 'CROP_WITHERED'; zone: ZoneId; x: number; y: number; cropId: string }
  | { type: 'WEED_CLEARED'; zone: ZoneId; x: number; y: number }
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
  | { type: 'TOOL_SWUNG'; toolId: string; zone: ZoneId; x: number; y: number; tier: ToolTier }
  | {
      type: 'WATERING_CAN_REFILLED';
      zone: ZoneId;
      x: number;
      y: number;
      amount: number;
      max: number;
    }
  | { type: 'PLAYER_ATE'; itemId: string; staminaRestored: number; stamina: number }
  | { type: 'PLAYER_RESTED'; zone: ZoneId; minutesAdvanced: number; staminaRestored: number }
  | { type: 'PLAYER_PASSED_OUT'; reason: 'stamina' | 'midnight' }
  | { type: 'SHIPPING_ADDED'; itemId: string; count: number; quality: Quality }
  | { type: 'FISH_CAST'; zone: ZoneId; targetX: number; targetY: number; power: number }
  | { type: 'FISH_BOBBER_LANDED'; zone: ZoneId; x: number; y: number }
  | { type: 'FISH_BITE_ALERT'; zone: ZoneId; fishId: string }
  | { type: 'FISH_HOOKED'; zone: ZoneId; fishId: string }
  | { type: 'FISH_CAUGHT'; zone: ZoneId; fishId: string; quality: Quality; perfect: boolean }
  | { type: 'FISH_ESCAPED'; zone: ZoneId; fishId: string; reason: 'missed_bite' | 'lost_tension' | 'cancelled' }
  | { type: 'CRITTER_CAUGHT'; zone: ZoneId; critterId: string; quality: Quality; x: number; y: number }
  | { type: 'CRITTER_SPOOKED'; zone: ZoneId; critterId: string; x: number; y: number }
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
  | { type: 'BARN_ANIMAL_PETTED'; animalId: string; species: BarnAnimalSpecies; hearts: number }
  | { type: 'BARN_BUILT' }
  | {
      type: 'NPC_GIFTED';
      npcId: string;
      itemId: string;
      reaction: 'love' | 'like' | 'neutral';
    }
  | {
      type: 'HEART_EVENT_COMPLETED';
      eventId: string;
      npcId: NpcId;
      unlockedRecipeId: string;
      friendshipGain: number;
    }
  | { type: 'DISH_COOKED'; recipeId: string; itemId: string }
  | {
      type: 'BUFF_APPLIED';
      kind: BuffKind;
      sourceItemId: string;
      expiresAtTotalMinutes: number;
    }
  | { type: 'RESTORATION_STAGE_COMPLETE'; stage: number }
  | { type: 'TOOL_UPGRADED'; tool: UpgradeableTool; targetTier: ToolTier }
  | { type: 'FESTIVAL_STARTED'; season: Season; festivalId: string }
  | {
      type: 'FESTIVAL_COMPLETED';
      season: Season;
      festivalId: string;
      tier: 'gold' | 'silver' | 'bronze' | 'special';
      goldEarned: number;
    }
  | { type: 'DAY_ENDED'; totalDay: number; goldEarned: number }
  | { type: 'ZONE_CHANGED'; fromZone: ZoneId; toZone: ZoneId; x: number; y: number }
  | { type: 'CAVERN_LADDER_FOUND'; floor: number; x: number; y: number }
  | { type: 'GEODE_CRACKED'; rewardItemId: string; count: number }
  | {
      type: 'MASTERY_PILLAR_CLAIMED';
      pillarId: MasteryPillarId;
      isGrandMaster: boolean;
      newMaxStamina: number;
    }
  | { type: 'AFTERNOON_SPOTS_APPEARED'; zone: ZoneId; count: number; rainyBonus: boolean }
  | { type: 'NIGHT_FORAGE_BLOOMED'; zone: ZoneId; count: number }
  | {
      type: 'DIG_SPOT_FOUND';
      zone: ZoneId;
      x: number;
      y: number;
      kind: 'sparkle_soil' | 'driftwood';
      itemId: string;
    }
  | { type: 'DRIFT_NOTE_FOUND'; noteId: string; totalDiscovered: number }
  | {
      type: 'CURIO_DONATED';
      curioId: string;
      donatedCount: number;
      milestoneThreshold?: number;
    }
  | {
      type: 'SKETCH_COMMISSION_COMPLETED';
      promptId: SketchPromptId;
      stars: 1 | 2 | 3;
      goldAwarded: number;
      friendshipAwarded: number;
    }
  | {
      type: 'PHOTO_SAVED_TO_ALBUM';
      entryId: string;
      zone: ZoneId;
      promptId?: SketchPromptId;
      stars?: 1 | 2 | 3;
    }
  | {
      type: 'DUSK_COMPANIONSHIP_COMPLETED';
      npcId: NpcId;
      zone: ZoneId;
      ritualId: DuskRitualId;
    }
  | { type: 'PLAYER_STEPPED'; zone: ZoneId; x: number; y: number; ground: TileGround };

export interface SimActionResult {
  changed: boolean;
  events: SimEvent[];
  toastKey?: string;
}

import type { Projects } from './projects';
import type { GardenScore } from './gardenScore';
import type { Appearance } from '../content/appearance';
import type { GuestState } from './guests';
import type { GardenPiece } from '../content/garden';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Weather = 'sunny' | 'breezy' | 'rainy';
export type ZoneId = 'homestead' | 'farmhouse' | 'square' | 'riverbank' | 'quarry' | 'cavern';
export type ToolTier = 0 | 1 | 2;
export type Quality = 0 | 1;
export type Direction = 'north' | 'south' | 'east' | 'west';
export type NpcId = 'mina' | 'bram' | 'sora' | 'oren';
export type NpcExpression = 'neutral' | 'happy' | 'surprised';
export type ChickenVariant = 'cream' | 'chestnut' | 'silkie' | 'golden';
export type BarnAnimalSpecies = 'sheep' | 'goat';
export type UpgradeableTool = 'hoe' | 'wateringCan' | 'axe' | 'pickaxe';

export interface BarnAnimalState {
  id: string;
  name: string;
  species: BarnAnimalSpecies;
  hearts: number;
  friendshipPoints: number;
  pettedToday: boolean;
  fedToday: boolean;
  daysSinceProduce: number;
  x: number;
  y: number;
}

export interface BarnState {
  built: boolean;
  hayInTrough: number;
  collectedGoods: ItemStack[];
  animals: BarnAnimalState[];
}

export function createInitialBarnState(): BarnState {
  return {
    built: false,
    hayInTrough: 0,
    collectedGoods: [],
    animals: [],
  };
}

export interface ChickenState {
  id: string;
  name: string;
  variant: ChickenVariant;
  hearts: number;
  friendshipPoints: number;
  pettedToday: boolean;
  fedToday: boolean;
  x: number;
  y: number;
}

export interface CoopState {
  built: boolean;
  hayInTrough: number;
  nestEggs: ItemStack[];
  chickens: ChickenState[];
}

export function createInitialCoopState(): CoopState {
  return {
    built: false,
    hayInTrough: 0,
    nestEggs: [],
    chickens: [],
  };
}

export interface WindmillState {
  queuedWheat: number;
  readyFlour: number;
  readyHay: number;
  readyAtTotalDay: number;
}

export function createInitialWindmillState(): WindmillState {
  return {
    queuedWheat: 0,
    readyFlour: 0,
    readyHay: 0,
    readyAtTotalDay: 0,
  };
}

export type ShrinePillarId = 'artisan' | 'fish' | 'hearth' | 'harvest';
export type MasteryPillarId =
  | 'farming'
  | 'fishing'
  | 'community'
  | 'culinary'
  | 'cavern'
  | 'ranching';

export type ShrineOfferingsState = Record<ShrinePillarId, boolean>;

export function createInitialShrineOfferingsState(): ShrineOfferingsState {
  return {
    artisan: false,
    fish: false,
    hearth: false,
    harvest: false,
  };
}

export interface PendingToolUpgrade {
  tool: UpgradeableTool;
  targetTier: ToolTier;
  readyAtTotalDay: number;
}

export interface NpcRuntimeState {
  id: NpcId;
  zone: ZoneId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facing: Direction;
  friendshipPoints: number;
  talkedToday: boolean;
  talkCountToday?: number;
  giftedToday: boolean;
  activity: string;
}

export interface BulletinRequest {
  id: string;
  requesterNpcId: NpcId;
  itemId: string;
  count: number;
  rewardGold: number;
  rewardFriendship: number;
  accepted: boolean;
  completed: boolean;
  expiresTotalDay: number;
}

export interface ItemStack {
  itemId: string;
  count: number;
  quality: Quality;
}

export type TileGround = 'grass' | 'dirt' | 'stone' | 'water' | 'wood' | 'bridge';

export interface CropState {
  id: string;
  growthDays: number;
  harvestable: boolean;
  regrowCountdown: number;
  withered?: boolean;
}

export type ObstacleKind =
  | 'weed'
  | 'twig'
  | 'stone'
  | 'coal_rock'
  | 'tree'
  | 'hardwood'
  | 'copper_ore'
  | 'gold_ore'
  | 'geode_node'
  | 'glimmer_crystal_ore';

export interface ObstacleState {
  kind: ObstacleKind;
  hp: number;
}

export interface PlaceableProcessing {
  inputItemId: string;
  inputQuality: Quality;
  outputItemId: string;
  outputCount: number;
  readyAtTotalMinutes: number;
}

export interface PlaceableState {
  garden?: GardenPiece;
  id: string;
  colorTag?: string;
  processing?: PlaceableProcessing;
  inventory?: ItemStack[];
}

export interface ForageState {
  itemId: string;
  quality: Quality;
}

export type TileDigSpotKind = 'sparkle_soil' | 'driftwood';

export interface TileDigSpotState {
  kind: TileDigSpotKind;
  itemId: string;
  noteId?: string;
}

export interface CurioDisplayState {
  donatedCurios: string[];
  claimedMilestones: number[];
  discoveredNotes: string[];
}

export function createInitialCurioDisplayState(): CurioDisplayState {
  return {
    donatedCurios: [],
    claimedMilestones: [],
    discoveredNotes: [],
  };
}

export interface TileState {
  ground: TileGround;
  elevation: number;
  waterDepth?: number;
  tilled: boolean;
  watered: boolean;
  fertilized?: boolean;
  crop?: CropState;
  obstacle?: ObstacleState;
  placeable?: PlaceableState;
  forage?: ForageState;
  digSpot?: TileDigSpotState;
}

export type ZoneLayoutPropKind =
  | 'farmhouse'
  | 'shipping_bin'
  | 'workbench'
  | 'stone_well'
  | 'coop_pad'
  | 'barn_pad'
  | 'windmill_ruin'
  | 'broken_bridge'
  | 'lantern_post'
  | 'cedar_fence'
  | 'flower_cluster'
  | 'tree_groves'
  | 'farmhouse_bed'
  | 'farmhouse_fireplace'
  | 'farmhouse_kitchen'
  | 'farmhouse_trophy_shelf'
  | 'farmhouse_desk'
  | 'interior_wall'
  | 'stone_fountain'
  | 'mina_store'
  | 'bram_smithy'
  | 'bulletin_board'
  | 'villager_cottage'
  | 'fishing_pier'
  | 'sora_easel'
  | 'glimmer_shrine'
  | 'waterfall'
  | 'stepping_stones'
  | 'flower_planter'
  | 'rest_bench'
  | 'signpost'
  | 'curio_display'
  | 'cavern_entrance'
  | 'cavern_ladder_up'
  | 'cavern_ladder_down'
  | 'cavern_elevator'
  | 'cavern_lantern_pillar';

export interface CavernState {
  currentFloor: number;
  deepestFloor: number;
  unlockedElevatorFloors: number[];
  ladderDownRevealed: boolean;
  ladderDownTile?: { x: number; y: number };
}

export function createInitialCavernState(): CavernState {
  return {
    currentFloor: 1,
    deepestFloor: 1,
    unlockedElevatorFloors: [1],
    ladderDownRevealed: false,
  };
}

export interface ZoneLayoutProp {
  id: string;
  kind: ZoneLayoutPropKind;
  x: number;
  y: number;
  width: number;
  height: number;
  walkable: boolean;
  labelKey?: string;
}

export interface ZonePortal {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  targetZone: ZoneId;
  targetX: number;
  targetY: number;
  gatedByRestorationStage?: number;
  labelKey?: string;
}

export interface ZoneDefinition {
  id: ZoneId;
  nameKey: string;
  width: number;
  height: number;
  spawnX: number;
  spawnY: number;
  tiles: TileState[];
  props: ZoneLayoutProp[];
  portals: ZonePortal[];
}

export interface ZoneState {
  id: ZoneId;
  width: number;
  height: number;
  tiles: TileState[];
  props: ZoneLayoutProp[];
  portals: ZonePortal[];
}

export interface ToolTiers {
  hoe: ToolTier;
  wateringCan: ToolTier;
  axe: ToolTier;
  pickaxe: ToolTier;
  fishingRod: ToolTier;
}

export const WATERING_CAN_CAPACITY: Record<ToolTier, number> = {
  0: 24,
  1: 40,
  2: 64,
};

export interface PlayerState {
  appearance: Appearance;
  x: number;
  y: number;
  subX?: number;
  subY?: number;
  facing: Direction;
  stamina: number;
  maxStamina: number;
  gold: number;
  selectedSlot: number;
  inventory: Array<ItemStack | null>;
  toolTiers: ToolTiers;
  wateringCanWater: number;
  wateringCanMax: number;
}

export interface CalendarState {
  year: number;
  season: Season;
  day: number;
  minuteOfDay: number;
  totalDay: number;
  totalMinutes: number;
}

export interface ShippingLineItem {
  itemId: string;
  quality: Quality;
  count: number;
  unitPrice: number;
  totalPrice: number;
}

export interface ShippingSummary {
  totalDay: number;
  items: ShippingLineItem[];
  totalGold: number;
}

export interface WorldDrop {
  id: string;
  zone: ZoneId;
  x: number;
  y: number;
  itemId: string;
  count: number;
  quality: Quality;
}

export type BuffKind = 'speed' | 'luck' | 'fishing' | 'stamina_saver' | 'blessing';

export type SketchPromptId =
  | 'morning_homestead_garden'
  | 'farmhouse_porch_golden'
  | 'brookside_fountain_dusk'
  | 'lantern_village_square'
  | 'riverbank_pier_reflection'
  | 'sora_riverside_easel'
  | 'raindrops_cobblestones'
  | 'restored_windmill_silhouette'
  | 'quarry_waterfall_mist'
  | 'homestead_pond_firefly_night'
  | 'cozy_chickens_coop'
  | 'lantern_shrine_twilight';

export interface DailySketchState {
  promptId: SketchPromptId;
  completed: boolean;
  bestStars: 0 | 1 | 2 | 3;
  rewardClaimed: boolean;
}

export interface PhotoAlbumEntry {
  id: string;
  totalDay: number;
  year: number;
  season: Season;
  day: number;
  minuteOfDay: number;
  zone: ZoneId;
  weather: Weather;
  promptId?: SketchPromptId;
  stars?: 1 | 2 | 3;
  captionKey?: string;
  thumbnailDataUrl?: string;
}

export type DuskRitualId =
  | 'tend_flowerbeds'
  | 'bridge_overlook_chat'
  | 'riverbank_twilight'
  | 'light_evening_lanterns';

export type DuskCompanionshipState = Record<NpcId, boolean>;

export function createInitialDuskCompanionshipState(): DuskCompanionshipState {
  return {
    mina: false,
    bram: false,
    sora: false,
    oren: false,
  };
}

export interface ActiveBuff {
  kind: BuffKind;
  sourceItemId: string;
  potency: number;
  expiresAtTotalMinutes: number;
}

export interface WorldState {
  projects: Projects;
  ensemblePlayed: boolean;
  guests: GuestState;
  gardenScore?: GardenScore;
  seed: number;
  calendar: CalendarState;
  weather: Weather;
  tomorrowWeather: Weather;
  activeZone: ZoneId;
  zones: Partial<Record<ZoneId, ZoneState>> & { homestead: ZoneState };
  player: PlayerState;
  restorationStage: number;
  discoveredItems: string[];
  discoveredStarItems: string[];
  arrivalLetterRead: boolean;
  shippingBin: ItemStack[];
  lastDaySummary?: ShippingSummary;
  morningNoteKey?: string;
  objectiveStep: number;
  objectiveDismissed: boolean;
  worldDrops: WorldDrop[];
  npcs: Record<NpcId, NpcRuntimeState>;
  bulletinRequests: BulletinRequest[];
  coop: CoopState;
  barn: BarnState;
  windmill: WindmillState;
  shrineOfferings: ShrineOfferingsState;
  participatedFestivals: string[];
  festivalBestScores: Record<string, number>;
  seenHeartEvents: string[];
  unlockedRecipes: string[];
  cookedRecipes: string[];
  activeBuffs: ActiveBuff[];
  cavern: CavernState;
  claimedMasteryPillars: MasteryPillarId[];
  totalCropsHarvested: number;
  totalFishCaught: number;
  totalCrittersCaught: number;
  totalGoldEarned: number;
  pendingUpgrade?: PendingToolUpgrade;
  curioDisplay?: CurioDisplayState;
  afternoonSpotsSpawnedDay?: number;
  nightForageSpawnedDay?: number;
  dailySketch?: DailySketchState;
  photoAlbum?: PhotoAlbumEntry[];
  duskCompanionshipDoneToday?: Partial<Record<NpcId, boolean>>;
}

export interface SaveData {
  schemaVersion: 1;
  savedAtIso: string;
  slotName: string;
  world: WorldState;
}

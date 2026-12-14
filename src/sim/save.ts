import { DEFAULT_APPEARANCE } from '../content/appearance';
import { canWear } from './appearance';
import { NPC_IDS } from '../content/npcs';
import { PROJECTS } from '../content/projects';
import { builtPlan, type Projects } from './projects';
import { isGardenScore } from './gardenScore';
import { GUEST_IDS, GUESTS, type GuestId } from '../content/guests';
import { GUEST_LIMIT, type GuestState } from './guests';
import { HOMESTEAD_ZONE } from '../content/zones/homestead';
import { RIVERBANK_ZONE } from '../content/zones/riverbank';
import { SQUARE_ZONE } from '../content/zones/square';
import { MASTERY_PILLAR_IDS } from '../content/mastery';
import { SKETCH_PROMPT_IDS } from '../content/sketches';
import { gardenProgress, gardenSiteIssue, isGardenPiece } from './garden';
import { INVENTORY_SIZE } from './inventory';
import { MAX_FRIENDSHIP_POINTS, createInitialNpcStates } from './npc';
import { generateDailyBulletinRequests } from './quests';
import { MAX_PHOTO_ALBUM_ENTRIES, rollDailySketchCommission } from './sketches';
import {
  type ActiveBuff,
  type BarnAnimalSpecies,
  type BarnAnimalState,
  type BarnState,
  type BuffKind,
  type BulletinRequest,
  type CavernState,
  type ChickenState,
  type ChickenVariant,
  type CoopState,
  type CurioDisplayState,
  type DailySketchState,
  type DuskCompanionshipState,
  type ItemStack,
  type MasteryPillarId,
  type NpcId,
  type NpcRuntimeState,
  type ObstacleKind,
  type PendingToolUpgrade,
  type PhotoAlbumEntry,
  type Quality,
  type SaveData,
  type Season,
  type ShrineOfferingsState,
  type SketchPromptId,
  type TileDigSpotKind,
  type TileGround,
  type TileState,
  type ToolTier,
  type UpgradeableTool,
  type Weather,
  type WindmillState,
  type WorldState,
  type ZoneId,
  type ZoneState,
  createInitialBarnState,
  createInitialCavernState,
  createInitialCoopState,
  createInitialCurioDisplayState,
  createInitialDuskCompanionshipState,
  createInitialShrineOfferingsState,
  createInitialWindmillState,
} from './state';
import { DAYS_PER_SEASON, MINUTES_PER_DAY, SEASON_ORDER } from './time';

export const SAVE_SCHEMA_VERSION = 1;

export type SaveValidationErrorCode =
  | 'INVALID_JSON'
  | 'INVALID_SCHEMA'
  | 'UNSUPPORTED_VERSION'
  | 'CORRUPT_WORLD';

export class SaveValidationError extends Error {
  readonly code: SaveValidationErrorCode;

  constructor(code: SaveValidationErrorCode, message: string) {
    super(message);
    this.name = 'SaveValidationError';
    this.code = code;
  }
}

const VALID_GROUNDS = new Set<TileGround>(['grass', 'dirt', 'stone', 'water', 'wood', 'bridge']);
const VALID_WEATHERS = new Set<Weather>(['sunny', 'breezy', 'rainy']);
const VALID_ZONES = new Set<ZoneId>(['homestead', 'farmhouse', 'square', 'riverbank', 'quarry', 'cavern']);
const VALID_DIRECTIONS = new Set(['north', 'south', 'east', 'west']);
const VALID_NPCS = new Set<NpcId>(['mina', 'bram', 'sora', 'oren']);
const VALID_BUFF_KINDS = new Set<BuffKind>(['speed', 'luck', 'fishing', 'stamina_saver', 'blessing']);
const VALID_CHICKEN_VARIANTS = new Set<ChickenVariant>(['cream', 'chestnut', 'silkie', 'golden']);
const VALID_BARN_SPECIES = new Set<BarnAnimalSpecies>(['sheep', 'goat']);
const VALID_MASTERY_PILLARS = new Set<MasteryPillarId>(MASTERY_PILLAR_IDS);
const VALID_SKETCH_PROMPTS = new Set<SketchPromptId>(SKETCH_PROMPT_IDS);
const VALID_UPGRADEABLE_TOOLS = new Set<UpgradeableTool>([
  'hoe',
  'wateringCan',
  'axe',
  'pickaxe',
]);
const VALID_OBSTACLES = new Set<ObstacleKind>([
  'weed',
  'twig',
  'stone',
  'coal_rock',
  'tree',
  'hardwood',
  'copper_ore',
  'gold_ore',
  'geode_node',
  'glimmer_crystal_ore',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertFiniteNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new SaveValidationError('CORRUPT_WORLD', `Expected finite number for ${label}`);
  }
  return value;
}

function assertIntInRange(value: unknown, min: number, max: number, label: string): number {
  const num = assertFiniteNumber(value, label);
  if (!Number.isInteger(num) || num < min || num > max) {
    throw new SaveValidationError(
      'CORRUPT_WORLD',
      `Expected integer in [${min}, ${max}] for ${label}, got ${num}`,
    );
  }
  return num;
}

function assertBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') {
    throw new SaveValidationError('CORRUPT_WORLD', `Expected boolean for ${label}`);
  }
  return value;
}

function assertNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new SaveValidationError('CORRUPT_WORLD', `Expected non-empty string for ${label}`);
  }
  return value;
}

function validateQuality(value: unknown, label: string): Quality {
  if (value !== 0 && value !== 1) {
    throw new SaveValidationError('CORRUPT_WORLD', `Invalid quality at ${label}`);
  }
  return value;
}

function validateToolTier(value: unknown, label: string): ToolTier {
  if (value !== 0 && value !== 1 && value !== 2) {
    throw new SaveValidationError('CORRUPT_WORLD', `Invalid tool tier at ${label}`);
  }
  return value;
}

function validateItemStack(raw: unknown, label: string): ItemStack {
  if (!isPlainObject(raw)) {
    throw new SaveValidationError('CORRUPT_WORLD', `Invalid ItemStack at ${label}`);
  }
  const itemId = assertNonEmptyString(raw.itemId, `${label}.itemId`);
  const count = assertIntInRange(raw.count, 1, 9999, `${label}.count`);
  const quality = validateQuality(raw.quality, `${label}.quality`);
  return { itemId, count, quality };
}

function validateTileState(raw: unknown, label: string): TileState {
  if (!isPlainObject(raw)) {
    throw new SaveValidationError('CORRUPT_WORLD', `Invalid TileState at ${label}`);
  }
  if (typeof raw.ground !== 'string' || !VALID_GROUNDS.has(raw.ground as TileGround)) {
    throw new SaveValidationError('CORRUPT_WORLD', `Invalid ground at ${label}`);
  }
  const elevation = assertFiniteNumber(raw.elevation, `${label}.elevation`);
  const tilled = assertBoolean(raw.tilled, `${label}.tilled`);
  const watered = assertBoolean(raw.watered, `${label}.watered`);

  const tile: TileState = {
    ground: raw.ground as TileGround,
    elevation,
    tilled,
    watered,
  };

  if (raw.waterDepth !== undefined) {
    tile.waterDepth = assertFiniteNumber(raw.waterDepth, `${label}.waterDepth`);
  }

  if (raw.fertilized !== undefined) {
    tile.fertilized = assertBoolean(raw.fertilized, `${label}.fertilized`);
  }

  if (raw.crop !== undefined) {
    if (!isPlainObject(raw.crop)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid crop at ${label}`);
    }
    tile.crop = {
      id: assertNonEmptyString(raw.crop.id, `${label}.crop.id`),
      growthDays: assertIntInRange(raw.crop.growthDays, 0, 1000, `${label}.crop.growthDays`),
      harvestable: assertBoolean(raw.crop.harvestable, `${label}.crop.harvestable`),
      regrowCountdown: assertIntInRange(
        raw.crop.regrowCountdown,
        0,
        1000,
        `${label}.crop.regrowCountdown`,
      ),
      ...(raw.crop.withered !== undefined
        ? { withered: assertBoolean(raw.crop.withered, `${label}.crop.withered`) }
        : {}),
    };
  }

  if (raw.obstacle !== undefined) {
    if (
      !isPlainObject(raw.obstacle) ||
      typeof raw.obstacle.kind !== 'string' ||
      !VALID_OBSTACLES.has(raw.obstacle.kind as ObstacleKind)
    ) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid obstacle at ${label}`);
    }
    tile.obstacle = {
      kind: raw.obstacle.kind as ObstacleKind,
      hp: assertIntInRange(raw.obstacle.hp, 1, 1000, `${label}.obstacle.hp`),
    };
  }

  if (raw.placeable !== undefined) {
    if (!isPlainObject(raw.placeable)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid placeable at ${label}`);
    }
    tile.placeable = {
      id: assertNonEmptyString(raw.placeable.id, `${label}.placeable.id`),
      ...(typeof raw.placeable.colorTag === 'string'
        ? { colorTag: raw.placeable.colorTag }
        : {}),
    };
    if (tile.placeable.id === 'garden' || raw.placeable.garden !== undefined) {
      if (tile.placeable.id !== 'garden' || Object.keys(raw.placeable).length !== 2 ||
          !isGardenPiece(raw.placeable.garden)) {
        throw new SaveValidationError('CORRUPT_WORLD', `Invalid garden furnishing at ${label}`);
      }
      tile.placeable.garden = { ...raw.placeable.garden };
    }
    if (raw.placeable.processing !== undefined) {
      if (!isPlainObject(raw.placeable.processing)) {
        throw new SaveValidationError('CORRUPT_WORLD', `Invalid processing at ${label}`);
      }
      tile.placeable.processing = {
        inputItemId: assertNonEmptyString(
          raw.placeable.processing.inputItemId,
          `${label}.placeable.processing.inputItemId`,
        ),
        inputQuality: validateQuality(
          raw.placeable.processing.inputQuality,
          `${label}.placeable.processing.inputQuality`,
        ),
        outputItemId: assertNonEmptyString(
          raw.placeable.processing.outputItemId,
          `${label}.placeable.processing.outputItemId`,
        ),
        outputCount: assertIntInRange(
          raw.placeable.processing.outputCount,
          1,
          999,
          `${label}.placeable.processing.outputCount`,
        ),
        readyAtTotalMinutes: assertFiniteNumber(
          raw.placeable.processing.readyAtTotalMinutes,
          `${label}.placeable.processing.readyAtTotalMinutes`,
        ),
      };
    }
    if (raw.placeable.inventory !== undefined) {
      if (!Array.isArray(raw.placeable.inventory)) {
        throw new SaveValidationError('CORRUPT_WORLD', `Invalid placeable inventory at ${label}`);
      }
      tile.placeable.inventory = raw.placeable.inventory.map((entry, idx) =>
        validateItemStack(entry, `${label}.placeable.inventory[${idx}]`),
      );
    }
  }

  if (raw.forage !== undefined) {
    if (!isPlainObject(raw.forage)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid forage at ${label}`);
    }
    tile.forage = {
      itemId: assertNonEmptyString(raw.forage.itemId, `${label}.forage.itemId`),
      quality: validateQuality(raw.forage.quality, `${label}.forage.quality`),
    };
  }

  if (raw.digSpot !== undefined) {
    if (
      !isPlainObject(raw.digSpot) ||
      (raw.digSpot.kind !== 'sparkle_soil' && raw.digSpot.kind !== 'driftwood')
    ) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid digSpot at ${label}`);
    }
    tile.digSpot = {
      kind: raw.digSpot.kind as TileDigSpotKind,
      itemId: assertNonEmptyString(raw.digSpot.itemId, `${label}.digSpot.itemId`),
      ...(raw.digSpot.noteId !== undefined
        ? { noteId: assertNonEmptyString(raw.digSpot.noteId, `${label}.digSpot.noteId`) }
        : {}),
    };
  }

  return tile;
}

function validateZoneState(raw: unknown, expectedId: ZoneId): ZoneState {
  if (!isPlainObject(raw)) {
    throw new SaveValidationError('CORRUPT_WORLD', `Missing or invalid zone ${expectedId}`);
  }
  if (raw.id !== expectedId) {
    throw new SaveValidationError('CORRUPT_WORLD', `Zone id mismatch for ${expectedId}`);
  }
  const width = assertIntInRange(raw.width, 1, 256, `zones.${expectedId}.width`);
  const height = assertIntInRange(raw.height, 1, 256, `zones.${expectedId}.height`);
  if (!Array.isArray(raw.tiles) || raw.tiles.length !== width * height) {
    throw new SaveValidationError(
      'CORRUPT_WORLD',
      `zones.${expectedId}.tiles must have length ${width * height}`,
    );
  }
  if (!Array.isArray(raw.props) || !Array.isArray(raw.portals)) {
    throw new SaveValidationError('CORRUPT_WORLD', `Invalid props or portals in ${expectedId}`);
  }

  return {
    id: expectedId,
    width,
    height,
    tiles: raw.tiles.map((t, idx) => validateTileState(t, `zones.${expectedId}.tiles[${idx}]`)),
    props: (raw.props as ZoneState['props']).map((p) => ({ ...p })),
    portals: (raw.portals as ZoneState['portals']).map((p) => ({ ...p })),
  };
}

function validateNpcStates(
  rawNpcs: unknown,
  weather: Weather,
  minuteOfDay: number,
): Record<NpcId, NpcRuntimeState> {
  if (rawNpcs === undefined) {
    return createInitialNpcStates(weather, minuteOfDay);
  }
  if (!isPlainObject(rawNpcs)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.npcs');
  }
  const defaults = createInitialNpcStates(weather, minuteOfDay);
  const result = {} as Record<NpcId, NpcRuntimeState>;
  for (const id of VALID_NPCS) {
    const rawNpc = rawNpcs[id];
    if (rawNpc === undefined) {
      result[id] = defaults[id];
      continue;
    }
    if (!isPlainObject(rawNpc)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid npcs.${id}`);
    }
    if (rawNpc.id !== id) {
      throw new SaveValidationError('CORRUPT_WORLD', `NPC id mismatch for ${id}`);
    }
    if (typeof rawNpc.zone !== 'string' || !VALID_ZONES.has(rawNpc.zone as ZoneId)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid npcs.${id}.zone`);
    }
    if (typeof rawNpc.facing !== 'string' || !VALID_DIRECTIONS.has(rawNpc.facing)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid npcs.${id}.facing`);
    }
    const x = assertFiniteNumber(rawNpc.x, `npcs.${id}.x`);
    const y = assertFiniteNumber(rawNpc.y, `npcs.${id}.y`);
    const targetX = assertFiniteNumber(rawNpc.targetX, `npcs.${id}.targetX`);
    const targetY = assertFiniteNumber(rawNpc.targetY, `npcs.${id}.targetY`);
    if (x < 0 || x > 64 || y < 0 || y > 64 || targetX < 0 || targetX > 64 || targetY < 0 || targetY > 64) {
      throw new SaveValidationError('CORRUPT_WORLD', `npcs.${id} position out of bounds`);
    }
    result[id] = {
      id,
      zone: rawNpc.zone as ZoneId,
      x,
      y,
      targetX,
      targetY,
      facing: rawNpc.facing as NpcRuntimeState['facing'],
      friendshipPoints: assertIntInRange(
        rawNpc.friendshipPoints,
        0,
        MAX_FRIENDSHIP_POINTS,
        `npcs.${id}.friendshipPoints`,
      ),
      talkedToday: assertBoolean(rawNpc.talkedToday, `npcs.${id}.talkedToday`),
      talkCountToday:
        rawNpc.talkCountToday === undefined
          ? 0
          : assertIntInRange(rawNpc.talkCountToday, 0, 10000, `npcs.${id}.talkCountToday`),
      giftedToday: assertBoolean(rawNpc.giftedToday, `npcs.${id}.giftedToday`),
      activity: assertNonEmptyString(rawNpc.activity, `npcs.${id}.activity`),
    };
  }
  return result;
}

function validateCoopState(rawCoop: unknown): CoopState {
  if (rawCoop === undefined) {
    return createInitialCoopState();
  }
  if (!isPlainObject(rawCoop)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.coop');
  }
  const built = assertBoolean(rawCoop.built, 'coop.built');
  const hayInTrough = assertIntInRange(rawCoop.hayInTrough, 0, 16, 'coop.hayInTrough');
  if (!Array.isArray(rawCoop.nestEggs)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid coop.nestEggs');
  }
  const nestEggs = rawCoop.nestEggs.map((entry, idx) =>
    validateItemStack(entry, `coop.nestEggs[${idx}]`),
  );
  if (!Array.isArray(rawCoop.chickens) || rawCoop.chickens.length > 4) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid coop.chickens');
  }
  const chickens: ChickenState[] = rawCoop.chickens.map((entry, idx) => {
    if (!isPlainObject(entry)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid coop.chickens[${idx}]`);
    }
    if (
      typeof entry.variant !== 'string' ||
      !VALID_CHICKEN_VARIANTS.has(entry.variant as ChickenVariant)
    ) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid coop.chickens[${idx}].variant`);
    }
    return {
      id: assertNonEmptyString(entry.id, `coop.chickens[${idx}].id`),
      name: assertNonEmptyString(entry.name, `coop.chickens[${idx}].name`),
      variant: entry.variant as ChickenVariant,
      hearts: assertIntInRange(entry.hearts, 0, 5, `coop.chickens[${idx}].hearts`),
      friendshipPoints: assertIntInRange(
        entry.friendshipPoints,
        0,
        500,
        `coop.chickens[${idx}].friendshipPoints`,
      ),
      pettedToday: assertBoolean(entry.pettedToday, `coop.chickens[${idx}].pettedToday`),
      fedToday: assertBoolean(entry.fedToday, `coop.chickens[${idx}].fedToday`),
      x: assertFiniteNumber(entry.x, `coop.chickens[${idx}].x`),
      y: assertFiniteNumber(entry.y, `coop.chickens[${idx}].y`),
    };
  });

  return { built, hayInTrough, nestEggs, chickens };
}

function validateBarnState(rawBarn: unknown): BarnState {
  if (rawBarn === undefined) {
    return createInitialBarnState();
  }
  if (!isPlainObject(rawBarn)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.barn');
  }
  const built = assertBoolean(rawBarn.built, 'barn.built');
  const hayInTrough = assertIntInRange(rawBarn.hayInTrough, 0, 16, 'barn.hayInTrough');
  if (!Array.isArray(rawBarn.collectedGoods)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid barn.collectedGoods');
  }
  const collectedGoods = rawBarn.collectedGoods.map((entry, idx) =>
    validateItemStack(entry, `barn.collectedGoods[${idx}]`),
  );
  if (!Array.isArray(rawBarn.animals) || rawBarn.animals.length > 4) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid barn.animals');
  }
  const animals: BarnAnimalState[] = rawBarn.animals.map((entry, idx) => {
    if (!isPlainObject(entry)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid barn.animals[${idx}]`);
    }
    if (
      typeof entry.species !== 'string' ||
      !VALID_BARN_SPECIES.has(entry.species as BarnAnimalSpecies)
    ) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid barn.animals[${idx}].species`);
    }
    return {
      id: assertNonEmptyString(entry.id, `barn.animals[${idx}].id`),
      name: assertNonEmptyString(entry.name, `barn.animals[${idx}].name`),
      species: entry.species as BarnAnimalSpecies,
      hearts: assertIntInRange(entry.hearts, 0, 5, `barn.animals[${idx}].hearts`),
      friendshipPoints: assertIntInRange(
        entry.friendshipPoints,
        0,
        500,
        `barn.animals[${idx}].friendshipPoints`,
      ),
      pettedToday: assertBoolean(entry.pettedToday, `barn.animals[${idx}].pettedToday`),
      fedToday: assertBoolean(entry.fedToday, `barn.animals[${idx}].fedToday`),
      daysSinceProduce: assertIntInRange(
        entry.daysSinceProduce,
        0,
        1000,
        `barn.animals[${idx}].daysSinceProduce`,
      ),
      x: assertFiniteNumber(entry.x, `barn.animals[${idx}].x`),
      y: assertFiniteNumber(entry.y, `barn.animals[${idx}].y`),
    };
  });

  return { built, hayInTrough, collectedGoods, animals };
}

function validateWindmillState(rawWindmill: unknown): WindmillState {
  if (rawWindmill === undefined) {
    return createInitialWindmillState();
  }
  if (!isPlainObject(rawWindmill)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.windmill');
  }
  return {
    queuedWheat: assertIntInRange(rawWindmill.queuedWheat, 0, 9999, 'windmill.queuedWheat'),
    readyFlour: assertIntInRange(rawWindmill.readyFlour, 0, 9999, 'windmill.readyFlour'),
    readyHay: assertIntInRange(rawWindmill.readyHay, 0, 9999, 'windmill.readyHay'),
    readyAtTotalDay: assertIntInRange(
      rawWindmill.readyAtTotalDay,
      0,
      1000000,
      'windmill.readyAtTotalDay',
    ),
  };
}

function validateShrineOfferingsState(rawOfferings: unknown): ShrineOfferingsState {
  if (rawOfferings === undefined) {
    return createInitialShrineOfferingsState();
  }
  if (!isPlainObject(rawOfferings)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.shrineOfferings');
  }
  return {
    artisan: assertBoolean(rawOfferings.artisan, 'shrineOfferings.artisan'),
    fish: assertBoolean(rawOfferings.fish, 'shrineOfferings.fish'),
    hearth: assertBoolean(rawOfferings.hearth, 'shrineOfferings.hearth'),
    harvest: assertBoolean(rawOfferings.harvest, 'shrineOfferings.harvest'),
  };
}

function validateStringArray(rawValue: unknown, fieldLabel: string): string[] {
  if (rawValue === undefined) {
    return [];
  }
  if (!Array.isArray(rawValue)) {
    throw new SaveValidationError('CORRUPT_WORLD', `Invalid world.${fieldLabel}`);
  }
  return rawValue.map((entry, idx) =>
    assertNonEmptyString(entry, `${fieldLabel}[${idx}]`),
  );
}

function validateFestivalBestScores(rawValue: unknown): Record<string, number> {
  if (rawValue === undefined) {
    return {};
  }
  if (!isPlainObject(rawValue)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.festivalBestScores');
  }
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(rawValue)) {
    const safeKey = assertNonEmptyString(key, 'festivalBestScores key');
    result[safeKey] = assertIntInRange(value, 0, 1000000, `festivalBestScores.${safeKey}`);
  }
  return result;
}

function validateActiveBuffs(rawBuffs: unknown): ActiveBuff[] {
  if (rawBuffs === undefined) {
    return [];
  }
  if (!Array.isArray(rawBuffs)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.activeBuffs');
  }
  return rawBuffs.map((entry, idx) => {
    if (!isPlainObject(entry)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid activeBuffs[${idx}]`);
    }
    if (typeof entry.kind !== 'string' || !VALID_BUFF_KINDS.has(entry.kind as BuffKind)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid activeBuffs[${idx}].kind`);
    }
    const sourceItemId = assertNonEmptyString(
      entry.sourceItemId,
      `activeBuffs[${idx}].sourceItemId`,
    );
    const potency = assertFiniteNumber(entry.potency, `activeBuffs[${idx}].potency`);
    if (potency < 0 || potency > 10) {
      throw new SaveValidationError('CORRUPT_WORLD', `activeBuffs[${idx}].potency out of bounds`);
    }
    const expiresAtTotalMinutes = assertFiniteNumber(
      entry.expiresAtTotalMinutes,
      `activeBuffs[${idx}].expiresAtTotalMinutes`,
    );
    if (expiresAtTotalMinutes < 0) {
      throw new SaveValidationError(
        'CORRUPT_WORLD',
        `activeBuffs[${idx}].expiresAtTotalMinutes must be >= 0`,
      );
    }
    return {
      kind: entry.kind as BuffKind,
      sourceItemId,
      potency,
      expiresAtTotalMinutes,
    };
  });
}

function validateCavernState(rawCavern: unknown): CavernState {
  if (rawCavern === undefined) {
    return createInitialCavernState();
  }
  if (!isPlainObject(rawCavern)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.cavern');
  }
  const currentFloor = assertIntInRange(rawCavern.currentFloor, 1, 10, 'cavern.currentFloor');
  const deepestFloor = assertIntInRange(rawCavern.deepestFloor, 1, 10, 'cavern.deepestFloor');
  if (!Array.isArray(rawCavern.unlockedElevatorFloors)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid cavern.unlockedElevatorFloors');
  }
  const unlockedElevatorFloors = rawCavern.unlockedElevatorFloors.map((entry, idx) =>
    assertIntInRange(entry, 1, 10, `cavern.unlockedElevatorFloors[${idx}]`),
  );
  const ladderDownRevealed = assertBoolean(
    rawCavern.ladderDownRevealed,
    'cavern.ladderDownRevealed',
  );
  let ladderDownTile: { x: number; y: number } | undefined;
  if (rawCavern.ladderDownTile !== undefined) {
    if (!isPlainObject(rawCavern.ladderDownTile)) {
      throw new SaveValidationError('CORRUPT_WORLD', 'Invalid cavern.ladderDownTile');
    }
    ladderDownTile = {
      x: assertIntInRange(rawCavern.ladderDownTile.x, 0, 255, 'cavern.ladderDownTile.x'),
      y: assertIntInRange(rawCavern.ladderDownTile.y, 0, 255, 'cavern.ladderDownTile.y'),
    };
  }
  return {
    currentFloor,
    deepestFloor,
    unlockedElevatorFloors,
    ladderDownRevealed,
    ...(ladderDownTile ? { ladderDownTile } : {}),
  };
}

function validatePendingUpgrade(rawUpgrade: unknown): PendingToolUpgrade | undefined {
  if (rawUpgrade === undefined) {
    return undefined;
  }
  if (!isPlainObject(rawUpgrade)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.pendingUpgrade');
  }
  if (
    typeof rawUpgrade.tool !== 'string' ||
    !VALID_UPGRADEABLE_TOOLS.has(rawUpgrade.tool as UpgradeableTool)
  ) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid pendingUpgrade.tool');
  }
  const targetTier = validateToolTier(rawUpgrade.targetTier, 'pendingUpgrade.targetTier');
  if (targetTier === 0) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid pendingUpgrade.targetTier');
  }
  return {
    tool: rawUpgrade.tool as UpgradeableTool,
    targetTier,
    readyAtTotalDay: assertIntInRange(
      rawUpgrade.readyAtTotalDay,
      1,
      1000000,
      'pendingUpgrade.readyAtTotalDay',
    ),
  };
}

function validateClaimedMasteryPillars(rawValue: unknown): MasteryPillarId[] {
  if (rawValue === undefined) {
    return [];
  }
  if (!Array.isArray(rawValue)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.claimedMasteryPillars');
  }
  const seen = new Set<MasteryPillarId>();
  const result: MasteryPillarId[] = [];
  for (let i = 0; i < rawValue.length; i += 1) {
    const entry = rawValue[i];
    if (typeof entry !== 'string' || !VALID_MASTERY_PILLARS.has(entry as MasteryPillarId)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid claimedMasteryPillars[${i}]`);
    }
    const pillarId = entry as MasteryPillarId;
    if (!seen.has(pillarId)) {
      seen.add(pillarId);
      result.push(pillarId);
    }
  }
  return result;
}

function validateNonNegativeIntCounter(rawValue: unknown, label: string): number {
  if (rawValue === undefined) {
    return 0;
  }
  return assertIntInRange(rawValue, 0, 1000000000, label);
}

function validateCurioDisplayState(rawValue: unknown): CurioDisplayState {
  if (rawValue === undefined) {
    return createInitialCurioDisplayState();
  }
  if (!isPlainObject(rawValue)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.curioDisplay');
  }
  const donatedCurios = validateStringArray(rawValue.donatedCurios, 'curioDisplay.donatedCurios');
  const discoveredNotes = validateStringArray(
    rawValue.discoveredNotes,
    'curioDisplay.discoveredNotes',
  );
  if (rawValue.claimedMilestones !== undefined && !Array.isArray(rawValue.claimedMilestones)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.curioDisplay.claimedMilestones');
  }
  const claimedMilestones = Array.isArray(rawValue.claimedMilestones)
    ? rawValue.claimedMilestones.map((entry, idx) =>
        assertIntInRange(entry, 1, 100, `curioDisplay.claimedMilestones[${idx}]`),
      )
    : [];
  return {
    donatedCurios,
    claimedMilestones,
    discoveredNotes,
  };
}

function validateDailySketchState(
  rawValue: unknown,
  fallbackWorld: WorldState,
): DailySketchState {
  if (rawValue === undefined) {
    return rollDailySketchCommission(fallbackWorld);
  }
  if (!isPlainObject(rawValue)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.dailySketch');
  }
  if (
    typeof rawValue.promptId !== 'string' ||
    !VALID_SKETCH_PROMPTS.has(rawValue.promptId as SketchPromptId)
  ) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.dailySketch.promptId');
  }
  const bestStars = assertIntInRange(rawValue.bestStars, 0, 3, 'dailySketch.bestStars') as
    | 0
    | 1
    | 2
    | 3;
  return {
    promptId: rawValue.promptId as SketchPromptId,
    completed: assertBoolean(rawValue.completed, 'dailySketch.completed'),
    bestStars,
    rewardClaimed: assertBoolean(rawValue.rewardClaimed, 'dailySketch.rewardClaimed'),
  };
}

function validatePhotoAlbum(rawValue: unknown): PhotoAlbumEntry[] {
  if (rawValue === undefined) {
    return [];
  }
  if (!Array.isArray(rawValue) || rawValue.length > MAX_PHOTO_ALBUM_ENTRIES) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.photoAlbum');
  }
  return rawValue.map((entry, idx) => {
    const label = `photoAlbum[${idx}]`;
    if (!isPlainObject(entry)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid ${label}`);
    }
    if (typeof entry.season !== 'string' || !SEASON_ORDER.includes(entry.season as Season)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid ${label}.season`);
    }
    if (typeof entry.zone !== 'string' || !VALID_ZONES.has(entry.zone as ZoneId)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid ${label}.zone`);
    }
    if (typeof entry.weather !== 'string' || !VALID_WEATHERS.has(entry.weather as Weather)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid ${label}.weather`);
    }
    const minuteOfDay = assertFiniteNumber(entry.minuteOfDay, `${label}.minuteOfDay`);
    if (minuteOfDay < 0 || minuteOfDay > MINUTES_PER_DAY) {
      throw new SaveValidationError('CORRUPT_WORLD', `${label}.minuteOfDay out of bounds`);
    }
    let promptId: SketchPromptId | undefined;
    if (entry.promptId !== undefined) {
      if (
        typeof entry.promptId !== 'string' ||
        !VALID_SKETCH_PROMPTS.has(entry.promptId as SketchPromptId)
      ) {
        throw new SaveValidationError('CORRUPT_WORLD', `Invalid ${label}.promptId`);
      }
      promptId = entry.promptId as SketchPromptId;
    }
    let stars: 1 | 2 | 3 | undefined;
    if (entry.stars !== undefined) {
      stars = assertIntInRange(entry.stars, 1, 3, `${label}.stars`) as 1 | 2 | 3;
    }
    let captionKey: string | undefined;
    if (entry.captionKey !== undefined) {
      captionKey = assertNonEmptyString(entry.captionKey, `${label}.captionKey`);
    }
    let thumbnailDataUrl: string | undefined;
    if (entry.thumbnailDataUrl !== undefined) {
      if (
        typeof entry.thumbnailDataUrl !== 'string' ||
        entry.thumbnailDataUrl.length === 0 ||
        entry.thumbnailDataUrl.length > 350_000
      ) {
        throw new SaveValidationError('CORRUPT_WORLD', `Invalid ${label}.thumbnailDataUrl`);
      }
      thumbnailDataUrl = entry.thumbnailDataUrl;
    }

    return {
      id: assertNonEmptyString(entry.id, `${label}.id`),
      totalDay: assertIntInRange(entry.totalDay, 1, 1000000, `${label}.totalDay`),
      year: assertIntInRange(entry.year, 1, 9999, `${label}.year`),
      season: entry.season as Season,
      day: assertIntInRange(entry.day, 1, DAYS_PER_SEASON, `${label}.day`),
      minuteOfDay,
      zone: entry.zone as ZoneId,
      weather: entry.weather as Weather,
      ...(promptId !== undefined ? { promptId } : {}),
      ...(stars !== undefined ? { stars } : {}),
      ...(captionKey !== undefined ? { captionKey } : {}),
      ...(thumbnailDataUrl !== undefined ? { thumbnailDataUrl } : {}),
    };
  });
}

function validateDuskCompanionshipState(rawValue: unknown): DuskCompanionshipState {
  const result = createInitialDuskCompanionshipState();
  if (rawValue === undefined) {
    return result;
  }
  if (!isPlainObject(rawValue)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.duskCompanionshipDoneToday');
  }
  for (const key of Object.keys(rawValue)) {
    if (!VALID_NPCS.has(key as NpcId)) {
      throw new SaveValidationError(
        'CORRUPT_WORLD',
        `Invalid duskCompanionshipDoneToday.${key}`,
      );
    }
  }
  for (const id of VALID_NPCS) {
    if (rawValue[id] !== undefined) {
      result[id] = assertBoolean(rawValue[id], `duskCompanionshipDoneToday.${id}`);
    }
  }
  return result;
}

function validateBulletinRequests(
  rawRequests: unknown,
  seed: number,
  season: Season,
  totalDay: number,
): BulletinRequest[] {
  if (rawRequests === undefined) {
    return generateDailyBulletinRequests(seed, season, totalDay);
  }
  if (!Array.isArray(rawRequests)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid world.bulletinRequests');
  }
  return rawRequests.map((entry, idx) => {
    if (!isPlainObject(entry)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid bulletinRequests[${idx}]`);
    }
    if (typeof entry.requesterNpcId !== 'string' || !VALID_NPCS.has(entry.requesterNpcId as NpcId)) {
      throw new SaveValidationError(
        'CORRUPT_WORLD',
        `Invalid bulletinRequests[${idx}].requesterNpcId`,
      );
    }
    return {
      id: assertNonEmptyString(entry.id, `bulletinRequests[${idx}].id`),
      requesterNpcId: entry.requesterNpcId as NpcId,
      itemId: assertNonEmptyString(entry.itemId, `bulletinRequests[${idx}].itemId`),
      count: assertIntInRange(entry.count, 1, 999, `bulletinRequests[${idx}].count`),
      rewardGold: assertIntInRange(
        entry.rewardGold,
        0,
        1000000,
        `bulletinRequests[${idx}].rewardGold`,
      ),
      rewardFriendship: assertIntInRange(
        entry.rewardFriendship,
        0,
        MAX_FRIENDSHIP_POINTS,
        `bulletinRequests[${idx}].rewardFriendship`,
      ),
      accepted: assertBoolean(entry.accepted, `bulletinRequests[${idx}].accepted`),
      completed: assertBoolean(entry.completed, `bulletinRequests[${idx}].completed`),
      expiresTotalDay: assertIntInRange(
        entry.expiresTotalDay,
        1,
        1000000,
        `bulletinRequests[${idx}].expiresTotalDay`,
      ),
    };
  });
}

function validateProjects(raw: unknown = {}, played: unknown = false) {
  if (!isPlainObject(raw)) throw new SaveValidationError('CORRUPT_WORLD', 'Invalid project list');
  const projects: Projects = {};
  for (const [key, entry] of Object.entries(raw)) {
    const id = NPC_IDS.find((npc) => npc === key);
    if (!id || !isPlainObject(entry) || Object.keys(entry).length !== 3) {
      throw new SaveValidationError('CORRUPT_WORLD', 'Unknown or invalid project');
    }
    const { plan, stage } = entry;
    const need = PROJECTS[id].need;
    const given = assertIntInRange(entry.given, 0, need, 'project.given');
    if ((plan !== 'a' && plan !== 'b') ||
        (stage !== 'planned' && stage !== 'built' && stage !== 'seen') ||
        (stage !== 'planned' && given !== need)) {
      throw new SaveValidationError('CORRUPT_WORLD', 'Invalid project plan or stage');
    }
    projects[id] = { plan, stage, given };
  }
  const ensemblePlayed = assertBoolean(played, 'world.ensemblePlayed');
  if (ensemblePlayed && !NPC_IDS.every((id) => builtPlan(projects[id]))) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Incomplete ensemble');
  }
  return { projects, ensemblePlayed };
}

function guestId(value: unknown): GuestId {
  const id = GUEST_IDS.find((candidate) => candidate === value);
  if (!id) throw new SaveValidationError('CORRUPT_WORLD', 'Unknown garden guest');
  return id;
}

function validateGuests(raw: unknown, zone: ZoneState, day: number): GuestState {
  const guests: GuestState = { today: [], records: {} };
  if (raw === undefined) return guests;
  if (!isPlainObject(raw) || Object.keys(raw).length !== 2 || !isPlainObject(raw.records) ||
      !Array.isArray(raw.today) || raw.today.length > GUEST_LIMIT) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid guest list');
  }
  const visits = new Map<number, number>();
  for (const [key, record] of Object.entries(raw.records)) {
    const id = guestId(key);
    if (!isPlainObject(record) || Object.keys(record).length !== 4) {
      throw new SaveValidationError('CORRUPT_WORLD', 'Invalid guest record');
    }
    const firstDay = assertIntInRange(record.firstDay, 1, day, 'guest.firstDay');
    const lastVisit = assertIntInRange(record.lastVisit, firstDay, day, 'guest.lastVisit');
    const trust = assertIntInRange(record.trust, 0, 3, 'guest.trust');
    const lastGreeting = record.lastGreeting === null ? null :
      assertIntInRange(record.lastGreeting, firstDay + trust - 1, lastVisit, 'guest.lastGreeting');
    const count = (visits.get(lastVisit) ?? 0) + 1;
    if ((trust === 0) !== (lastGreeting === null) || count > GUEST_LIMIT) {
      throw new SaveValidationError('CORRUPT_WORLD', 'Inconsistent guest history');
    }
    visits.set(lastVisit, count);
    guests.records[id] = { firstDay, lastVisit, lastGreeting, trust };
  }
  for (const visit of raw.today) {
    if (!isPlainObject(visit) || Object.keys(visit).length !== 3) {
      throw new SaveValidationError('CORRUPT_WORLD', 'Invalid guest visit');
    }
    const id = guestId(visit.id);
    const x = assertIntInRange(visit.x, 0, zone.width - 1, 'guest.x');
    const y = assertIntInRange(visit.y, 0, zone.height - 1, 'guest.y');
    const perch = zone.tiles[y * zone.width + x]?.placeable?.garden?.design;
    if (guests.records[id]?.lastVisit !== day || perch !== GUESTS[id].perch ||
        guests.today.some((other) => other.id === id)) {
      throw new SaveValidationError('CORRUPT_WORLD', 'Invalid guest perch or date');
    }
    guests.today.push({ id, x, y });
  }
  return guests;
}

function validateWorldState(raw: unknown): WorldState {
  if (!isPlainObject(raw)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Save world must be an object');
  }

  const seed = assertFiniteNumber(raw.seed, 'world.seed');

  if (!isPlainObject(raw.calendar)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Missing world.calendar');
  }
  const year = assertIntInRange(raw.calendar.year, 1, 9999, 'calendar.year');
  const season = raw.calendar.season;
  if (typeof season !== 'string' || !SEASON_ORDER.includes(season as Season)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid calendar.season');
  }
  const day = assertIntInRange(raw.calendar.day, 1, DAYS_PER_SEASON, 'calendar.day');
  const minuteOfDay = assertFiniteNumber(raw.calendar.minuteOfDay, 'calendar.minuteOfDay');
  if (minuteOfDay < 0 || minuteOfDay > MINUTES_PER_DAY) {
    throw new SaveValidationError('CORRUPT_WORLD', 'calendar.minuteOfDay out of bounds');
  }
  const totalDay = assertIntInRange(raw.calendar.totalDay, 1, 1000000, 'calendar.totalDay');
  const totalMinutes = assertFiniteNumber(raw.calendar.totalMinutes, 'calendar.totalMinutes');
  if (totalMinutes < 0) {
    throw new SaveValidationError('CORRUPT_WORLD', 'calendar.totalMinutes must be >= 0');
  }

  if (typeof raw.weather !== 'string' || !VALID_WEATHERS.has(raw.weather as Weather)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid weather');
  }
  if (
    typeof raw.tomorrowWeather !== 'string' ||
    !VALID_WEATHERS.has(raw.tomorrowWeather as Weather)
  ) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid tomorrowWeather');
  }

  if (typeof raw.activeZone !== 'string' || !VALID_ZONES.has(raw.activeZone as ZoneId)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid activeZone');
  }
  const activeZoneId = raw.activeZone as ZoneId;

  if (!isPlainObject(raw.zones) || !raw.zones.homestead) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Missing zones.homestead');
  }

  const zones: WorldState['zones'] = {
    homestead: validateZoneState(raw.zones.homestead, 'homestead'),
  };
  for (const zoneId of VALID_ZONES) {
    if (zoneId !== 'homestead' && raw.zones[zoneId] !== undefined) {
      zones[zoneId] = validateZoneState(raw.zones[zoneId], zoneId);
    }
  }

  const activeZoneState = zones[activeZoneId];
  if (!activeZoneState) {
    throw new SaveValidationError('CORRUPT_WORLD', `Active zone ${activeZoneId} missing from zones`);
  }

  if (!isPlainObject(raw.player)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Missing world.player');
  }
  const px = assertIntInRange(raw.player.x, 0, activeZoneState.width - 1, 'player.x');
  const py = assertIntInRange(raw.player.y, 0, activeZoneState.height - 1, 'player.y');
  let subX: number | undefined;
  let subY: number | undefined;
  if (raw.player.subX !== undefined) {
    subX = assertFiniteNumber(raw.player.subX, 'player.subX');
    if (subX < 0 || subX > activeZoneState.width) {
      throw new SaveValidationError('CORRUPT_WORLD', 'player.subX out of bounds');
    }
  }
  if (raw.player.subY !== undefined) {
    subY = assertFiniteNumber(raw.player.subY, 'player.subY');
    if (subY < 0 || subY > activeZoneState.height) {
      throw new SaveValidationError('CORRUPT_WORLD', 'player.subY out of bounds');
    }
  }
  if (typeof raw.player.facing !== 'string' || !VALID_DIRECTIONS.has(raw.player.facing)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid player.facing');
  }
  const maxStamina = assertIntInRange(raw.player.maxStamina, 1, 10000, 'player.maxStamina');
  const stamina = assertFiniteNumber(raw.player.stamina, 'player.stamina');
  if (stamina < 0 || stamina > maxStamina) {
    throw new SaveValidationError('CORRUPT_WORLD', 'player.stamina out of bounds');
  }
  const gold = assertIntInRange(raw.player.gold, 0, 1000000000, 'player.gold');
  const selectedSlot = assertIntInRange(
    raw.player.selectedSlot,
    0,
    INVENTORY_SIZE - 1,
    'player.selectedSlot',
  );

  if (!Array.isArray(raw.player.inventory) || raw.player.inventory.length !== INVENTORY_SIZE) {
    throw new SaveValidationError(
      'CORRUPT_WORLD',
      `player.inventory must have length ${INVENTORY_SIZE}`,
    );
  }
  const inventory = raw.player.inventory.map((entry, idx) =>
    entry === null ? null : validateItemStack(entry, `player.inventory[${idx}]`),
  );

  if (!isPlainObject(raw.player.toolTiers)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Missing player.toolTiers');
  }
  const toolTiers = {
    hoe: validateToolTier(raw.player.toolTiers.hoe, 'toolTiers.hoe'),
    wateringCan: validateToolTier(raw.player.toolTiers.wateringCan, 'toolTiers.wateringCan'),
    axe: validateToolTier(raw.player.toolTiers.axe, 'toolTiers.axe'),
    pickaxe: validateToolTier(raw.player.toolTiers.pickaxe, 'toolTiers.pickaxe'),
    fishingRod: validateToolTier(raw.player.toolTiers.fishingRod, 'toolTiers.fishingRod'),
  };

  const wateringCanMax = assertIntInRange(
    raw.player.wateringCanMax,
    1,
    1000,
    'player.wateringCanMax',
  );
  const wateringCanWater = assertIntInRange(
    raw.player.wateringCanWater,
    0,
    wateringCanMax,
    'player.wateringCanWater',
  );

  const restorationStage = assertIntInRange(raw.restorationStage, 0, 4, 'restorationStage');
  if (!Array.isArray(raw.discoveredItems) || !raw.discoveredItems.every((s) => typeof s === 'string')) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid discoveredItems');
  }
  let discoveredStarItems: string[] = [];
  if (raw.discoveredStarItems !== undefined) {
    if (!Array.isArray(raw.discoveredStarItems)) {
      throw new SaveValidationError('CORRUPT_WORLD', 'Invalid discoveredStarItems');
    }
    discoveredStarItems = raw.discoveredStarItems.map((entry, idx) =>
      assertNonEmptyString(entry, `discoveredStarItems[${idx}]`),
    );
  }
  const arrivalLetterRead =
    raw.arrivalLetterRead === undefined
      ? true
      : assertBoolean(raw.arrivalLetterRead, 'arrivalLetterRead');
  if (!Array.isArray(raw.shippingBin)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid shippingBin');
  }
  const shippingBin = raw.shippingBin.map((entry, idx) =>
    validateItemStack(entry, `shippingBin[${idx}]`),
  );

  const objectiveStep = assertIntInRange(raw.objectiveStep, 0, 100, 'objectiveStep');
  const objectiveDismissed = assertBoolean(raw.objectiveDismissed, 'objectiveDismissed');

  if (!Array.isArray(raw.worldDrops)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid worldDrops');
  }
  const worldDrops = raw.worldDrops.map((entry, idx) => {
    if (!isPlainObject(entry)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid worldDrop[${idx}]`);
    }
    if (typeof entry.zone !== 'string' || !VALID_ZONES.has(entry.zone as ZoneId)) {
      throw new SaveValidationError('CORRUPT_WORLD', `Invalid worldDrop[${idx}].zone`);
    }
    return {
      id: assertNonEmptyString(entry.id, `worldDrops[${idx}].id`),
      zone: entry.zone as ZoneId,
      x: assertFiniteNumber(entry.x, `worldDrops[${idx}].x`),
      y: assertFiniteNumber(entry.y, `worldDrops[${idx}].y`),
      itemId: assertNonEmptyString(entry.itemId, `worldDrops[${idx}].itemId`),
      count: assertIntInRange(entry.count, 1, 9999, `worldDrops[${idx}].count`),
      quality: validateQuality(entry.quality, `worldDrops[${idx}].quality`),
    };
  });

  const npcs = validateNpcStates(raw.npcs, raw.weather as Weather, minuteOfDay);
  const bulletinRequests = validateBulletinRequests(
    raw.bulletinRequests,
    seed,
    season as Season,
    totalDay,
  );
  const coop = validateCoopState(raw.coop);
  const barn = validateBarnState(raw.barn);
  const windmill = validateWindmillState(raw.windmill);
  const shrineOfferings = validateShrineOfferingsState(raw.shrineOfferings);
  const participatedFestivals = validateStringArray(
    raw.participatedFestivals,
    'participatedFestivals',
  );
  const festivalBestScores = validateFestivalBestScores(raw.festivalBestScores);
  const seenHeartEvents = validateStringArray(raw.seenHeartEvents, 'seenHeartEvents');
  const unlockedRecipes = validateStringArray(raw.unlockedRecipes, 'unlockedRecipes');
  const cookedRecipes = validateStringArray(raw.cookedRecipes, 'cookedRecipes');
  const activeBuffs = validateActiveBuffs(raw.activeBuffs);
  const cavern = validateCavernState(raw.cavern);
  const claimedMasteryPillars = validateClaimedMasteryPillars(raw.claimedMasteryPillars);
  const totalCropsHarvested = validateNonNegativeIntCounter(
    raw.totalCropsHarvested,
    'world.totalCropsHarvested',
  );
  const totalFishCaught = validateNonNegativeIntCounter(
    raw.totalFishCaught,
    'world.totalFishCaught',
  );
  const totalCrittersCaught = validateNonNegativeIntCounter(
    raw.totalCrittersCaught,
    'world.totalCrittersCaught',
  );
  const totalGoldEarned = validateNonNegativeIntCounter(
    raw.totalGoldEarned,
    'world.totalGoldEarned',
  );
  const pendingUpgrade = validatePendingUpgrade(raw.pendingUpgrade);
  const curioDisplay = validateCurioDisplayState(raw.curioDisplay);
  const photoAlbum = validatePhotoAlbum(raw.photoAlbum);
  const duskCompanionshipDoneToday = validateDuskCompanionshipState(
    raw.duskCompanionshipDoneToday,
  );
  const afternoonSpotsSpawnedDay =
    raw.afternoonSpotsSpawnedDay === undefined
      ? undefined
      : assertIntInRange(raw.afternoonSpotsSpawnedDay, 1, 1000000, 'world.afternoonSpotsSpawnedDay');
  const nightForageSpawnedDay =
    raw.nightForageSpawnedDay === undefined
      ? undefined
      : assertIntInRange(raw.nightForageSpawnedDay, 1, 1000000, 'world.nightForageSpawnedDay');

  const world: WorldState = {
    ...validateProjects(raw.projects, raw.ensemblePlayed),
    guests: validateGuests(raw.guests, zones.homestead, totalDay),
    seed,
    calendar: {
      year,
      season: season as Season,
      day,
      minuteOfDay,
      totalDay,
      totalMinutes,
    },
    weather: raw.weather as Weather,
    tomorrowWeather: raw.tomorrowWeather as Weather,
    activeZone: activeZoneId,
    zones,
    player: {
      appearance: { ...DEFAULT_APPEARANCE },
      x: px,
      y: py,
      ...(subX !== undefined ? { subX } : {}),
      ...(subY !== undefined ? { subY } : {}),
      facing: raw.player.facing as WorldState['player']['facing'],
      stamina,
      maxStamina,
      gold,
      selectedSlot,
      inventory,
      toolTiers,
      wateringCanWater,
      wateringCanMax,
    },
    restorationStage,
    discoveredItems: [...(raw.discoveredItems as string[])],
    discoveredStarItems,
    arrivalLetterRead,
    shippingBin,
    objectiveStep,
    objectiveDismissed,
    worldDrops,
    npcs,
    bulletinRequests,
    coop,
    barn,
    windmill,
    shrineOfferings,
    participatedFestivals,
    festivalBestScores,
    seenHeartEvents,
    unlockedRecipes,
    cookedRecipes,
    activeBuffs,
    cavern,
    claimedMasteryPillars,
    totalCropsHarvested,
    totalFishCaught,
    totalCrittersCaught,
    totalGoldEarned,
    ...(pendingUpgrade ? { pendingUpgrade } : {}),
    curioDisplay,
    photoAlbum,
    duskCompanionshipDoneToday,
    ...(afternoonSpotsSpawnedDay !== undefined ? { afternoonSpotsSpawnedDay } : {}),
    ...(nightForageSpawnedDay !== undefined ? { nightForageSpawnedDay } : {}),
  };

  world.dailySketch = validateDailySketchState(raw.dailySketch, world);

  if (raw.morningNoteKey !== undefined) {
    world.morningNoteKey = assertNonEmptyString(raw.morningNoteKey, 'morningNoteKey');
  }

  if (raw.lastDaySummary !== undefined) {
    if (!isPlainObject(raw.lastDaySummary) || !Array.isArray(raw.lastDaySummary.items)) {
      throw new SaveValidationError('CORRUPT_WORLD', 'Invalid lastDaySummary');
    }
    world.lastDaySummary = {
      totalDay: assertIntInRange(raw.lastDaySummary.totalDay, 1, 1000000, 'lastDaySummary.totalDay'),
      totalGold: assertIntInRange(raw.lastDaySummary.totalGold, 0, 1000000000, 'lastDaySummary.totalGold'),
      items: raw.lastDaySummary.items.map((line, idx) => {
        if (!isPlainObject(line)) {
          throw new SaveValidationError('CORRUPT_WORLD', `Invalid lastDaySummary.items[${idx}]`);
        }
        return {
          itemId: assertNonEmptyString(line.itemId, `lastDaySummary.items[${idx}].itemId`),
          quality: validateQuality(line.quality, `lastDaySummary.items[${idx}].quality`),
          count: assertIntInRange(line.count, 1, 999999, `lastDaySummary.items[${idx}].count`),
          unitPrice: assertIntInRange(
            line.unitPrice,
            0,
            1000000,
            `lastDaySummary.items[${idx}].unitPrice`,
          ),
          totalPrice: assertIntInRange(
            line.totalPrice,
            0,
            1000000000,
            `lastDaySummary.items[${idx}].totalPrice`,
          ),
        };
      }),
    };
  }

  if (Object.hasOwn(raw.player, 'appearance')) {
    if (!canWear(world, raw.player.appearance)) {
      throw new SaveValidationError('CORRUPT_WORLD', 'Invalid or locked player appearance');
    }
    world.player.appearance = { ...raw.player.appearance };
  }

  if (raw.gardenScore !== undefined) {
    world.gardenScore = validateGardenScore(world, raw.gardenScore);
  }

  reconcileMissingRestBenches(world.zones);
  reconcileMissingCurioDisplay(world.zones);
  reconcileMissingBugNet(world);

  for (const zone of Object.values(zones)) {
    zone.tiles.forEach((tile, index) => {
      if (!tile.placeable?.garden) return;
      const x = index % zone.width;
      const y = Math.floor(index / zone.width);
      if (gardenSiteIssue(zone, x, y)) {
        throw new SaveValidationError('CORRUPT_WORLD', `Invalid garden site in ${zone.id} at ${x},${y}`);
      }
    });
  }
  const { used, capacity } = gardenProgress(world);
  if (used > capacity) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Garden exceeds unlocked capacity');
  }

  return world;
}

function reconcileMissingBugNet(world: WorldState): void {
  if (world.player.inventory.some((slot) => slot?.itemId === 'tool_bug_net')) {
    return;
  }
  if (world.worldDrops.some((drop) => drop.itemId === 'tool_bug_net')) {
    return;
  }
  for (const zone of Object.values(world.zones)) {
    if (!zone) continue;
    for (const tile of zone.tiles) {
      if (tile.placeable?.inventory?.some((slot) => slot.itemId === 'tool_bug_net')) {
        return;
      }
    }
  }
  const emptySlot = world.player.inventory.findIndex((slot) => slot === null);
  if (emptySlot >= 0) {
    world.player.inventory[emptySlot] = { itemId: 'tool_bug_net', count: 1, quality: 0 };
  }
}

function reconcileMissingRestBenches(zones: WorldState['zones']): void {
  const canonicalBenchesByZone = {
    homestead: HOMESTEAD_ZONE.props.filter((p) => p.kind === 'rest_bench'),
    square: SQUARE_ZONE.props.filter((p) => p.kind === 'rest_bench'),
    riverbank: RIVERBANK_ZONE.props.filter((p) => p.kind === 'rest_bench'),
  } as const;

  for (const [zoneId, canonicalBenches] of Object.entries(canonicalBenchesByZone)) {
    const zone = zones[zoneId as keyof typeof canonicalBenchesByZone];
    if (!zone) continue;

    for (const bench of canonicalBenches) {
      if (zone.props.some((p) => p.id === bench.id)) {
        continue;
      }
      zone.props.push({ ...bench });
      for (let py = bench.y; py < bench.y + bench.height; py += 1) {
        for (let px = bench.x; px < bench.x + bench.width; px += 1) {
          if (px < 0 || px >= zone.width || py < 0 || py >= zone.height) continue;
          const tile = zone.tiles[py * zone.width + px];
          if (!tile) continue;
          delete tile.obstacle;
          delete tile.forage;
        }
      }
    }
  }
}

function reconcileMissingCurioDisplay(zones: WorldState['zones']): void {
  const square = zones.square;
  if (!square) return;
  const canonical = SQUARE_ZONE.props.filter((p) => p.kind === 'curio_display');
  for (const prop of canonical) {
    if (square.props.some((p) => p.id === prop.id || p.kind === 'curio_display')) {
      continue;
    }
    square.props.push({ ...prop });
    for (let py = prop.y; py < prop.y + prop.height; py += 1) {
      for (let px = prop.x; px < prop.x + prop.width; px += 1) {
        if (px < 0 || px >= square.width || py < 0 || py >= square.height) continue;
        const tile = square.tiles[py * square.width + px];
        if (!tile) continue;
        delete tile.obstacle;
        delete tile.forage;
        delete tile.digSpot;
      }
    }
  }
}

export function migrateSaveData(raw: unknown): SaveData {
  if (!isPlainObject(raw)) {
    throw new SaveValidationError('INVALID_SCHEMA', 'Save payload must be a JSON object');
  }
  if (typeof raw.schemaVersion !== 'number' || !Number.isInteger(raw.schemaVersion)) {
    throw new SaveValidationError('INVALID_SCHEMA', 'Missing integer schemaVersion');
  }
  if (raw.schemaVersion < 1 || raw.schemaVersion > SAVE_SCHEMA_VERSION) {
    throw new SaveValidationError(
      'UNSUPPORTED_VERSION',
      `Unsupported save schemaVersion: ${raw.schemaVersion}`,
    );
  }

  const savedAtIso = assertNonEmptyString(raw.savedAtIso, 'savedAtIso');
  if (typeof raw.slotName !== 'string') {
    throw new SaveValidationError('INVALID_SCHEMA', 'Missing slotName');
  }

  const world = validateWorldState(raw.world);
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAtIso,
    slotName: raw.slotName,
    world,
  };
}

function validateGardenScore(world: WorldState, value: unknown) {
  if (!isGardenScore(world, value)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid garden score');
  }
  return { ...value, notes: [...value.notes] };
}

export function serializeSave(
  world: WorldState,
  slotName: string,
  savedAtIso = new Date().toISOString(),
): string {
  if (!canWear(world, world.player.appearance)) {
    throw new SaveValidationError('CORRUPT_WORLD', 'Invalid or locked player appearance');
  }
  validateProjects(world.projects, world.ensemblePlayed);
  if (world.gardenScore !== undefined) validateGardenScore(world, world.gardenScore);
  const payload: SaveData = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAtIso,
    slotName,
    world,
  };
  return JSON.stringify(payload);
}

export function deserializeSave(rawJson: string): SaveData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    throw new SaveValidationError(
      'INVALID_JSON',
      err instanceof Error ? err.message : 'Invalid save JSON',
    );
  }
  return migrateSaveData(parsed);
}

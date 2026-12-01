import { COOKING_RECIPES } from '../content/cooking';
import { CROP_LIST } from '../content/crops';
import { FISH_LIST } from '../content/fish';
import { HEART_EVENT_LIST } from '../content/heartEvents';
import {
  CAVERN_ARTIFACT_TARGET,
  CAVERN_MASTERY_ARTIFACTS,
  CAVERN_TARGET_FLOOR,
  COMMUNITY_MIN_HEARTS,
  FARMING_HARVEST_TARGET,
  FARMING_STAR_TARGET,
  FISHING_STAR_TARGET,
  MASTERY_PILLAR_IDS,
  RANCH_SIGNATURE_GOODS,
} from '../content/mastery';
import { NPC_IDS } from '../content/npcs';
import type { SimActionResult } from './events';
import { getNpcHearts } from './npc';
import type { MasteryPillarId, NpcId, WorldState } from './state';

export const MASTERY_STAMINA_PER_PILLAR = 10;
export const MASTERY_SELL_BONUS_PER_PILLAR = 0.03;
export const MASTERY_GRANT_GOLD = 500;
export const GRAND_MASTER_BONUS_GOLD = 1500;

export interface MasteryPillarProgress {
  id: MasteryPillarId;
  completed: boolean;
  claimed: boolean;
  current: number;
  target: number;
  percent: number;
  metrics: readonly [number, number][];
}

export interface MasteryProgressSummary {
  pillars: MasteryPillarProgress[];
  completedCount: number;
  claimedCount: number;
  totalPillars: number;
  isGrandMaster: boolean;
  staminaBonus: number;
  sellBonusPercent: number;
  sellMultiplier: number;
}

export interface MasteryEvalInput {
  discoveredItems: readonly string[];
  discoveredStarItems: readonly string[];
  totalCropsHarvested: number;
  seenHeartEvents: readonly string[];
  cookedRecipes: readonly string[];
  claimedMasteryPillars: readonly MasteryPillarId[];
  cavern: { deepestFloor: number };
  coop: { built: boolean };
  barn: { built: boolean };
  npcs: Record<NpcId, { friendshipPoints: number }>;
}

const VALID_PILLAR_SET = new Set<MasteryPillarId>(MASTERY_PILLAR_IDS);

export function getMasterySellMultiplier(
  world: Pick<MasteryEvalInput, 'claimedMasteryPillars'>,
): number {
  const claimedCount = new Set(world.claimedMasteryPillars).size;
  return Number((1 + claimedCount * MASTERY_SELL_BONUS_PER_PILLAR).toFixed(4));
}

function makePercent(current: number, target: number, completed: boolean): number {
  if (completed) {
    return 100;
  }
  if (target <= 0) {
    return 0;
  }
  return Math.min(99, Math.max(0, Math.round((current / target) * 100)));
}

export function evaluateMasteryProgress(world: MasteryEvalInput): MasteryProgressSummary {
  const discovered = new Set(world.discoveredItems);
  const starDiscovered = new Set(world.discoveredStarItems);
  const seenEvents = new Set(world.seenHeartEvents);
  const cooked = new Set(world.cookedRecipes);
  const claimed = new Set(world.claimedMasteryPillars);

  const cropsDiscovered = CROP_LIST.filter((c) => discovered.has(c.id)).length;
  const starCrops = CROP_LIST.filter((c) => starDiscovered.has(c.id)).length;
  const harvested = Math.max(0, Math.floor(world.totalCropsHarvested));
  const farmingCompleted =
    cropsDiscovered >= CROP_LIST.length &&
    starCrops >= FARMING_STAR_TARGET &&
    harvested >= FARMING_HARVEST_TARGET;
  const farmingCurrent =
    cropsDiscovered +
    Math.min(FARMING_STAR_TARGET, starCrops) +
    Math.min(FARMING_HARVEST_TARGET, harvested);
  const farmingTarget = CROP_LIST.length + FARMING_STAR_TARGET + FARMING_HARVEST_TARGET;

  const fishDiscovered = FISH_LIST.filter((f) => discovered.has(f.id)).length;
  const starFish = FISH_LIST.filter((f) => starDiscovered.has(f.id)).length;
  const fishingCompleted =
    fishDiscovered >= FISH_LIST.length && starFish >= FISHING_STAR_TARGET;
  const fishingCurrent = fishDiscovered + Math.min(FISHING_STAR_TARGET, starFish);
  const fishingTarget = FISH_LIST.length + FISHING_STAR_TARGET;

  const highHeartVillagers = NPC_IDS.filter(
    (id) => getNpcHearts(world.npcs[id].friendshipPoints) >= COMMUNITY_MIN_HEARTS,
  ).length;
  const seenHeartEventCount = HEART_EVENT_LIST.filter((evt) => seenEvents.has(evt.id)).length;
  const communityCompleted =
    highHeartVillagers >= NPC_IDS.length && seenHeartEventCount >= HEART_EVENT_LIST.length;
  const communityCurrent = highHeartVillagers + seenHeartEventCount;
  const communityTarget = NPC_IDS.length + HEART_EVENT_LIST.length;

  const cookedCount = COOKING_RECIPES.filter((r) => cooked.has(r.id)).length;
  const culinaryCompleted = cookedCount >= COOKING_RECIPES.length;
  const culinaryCurrent = cookedCount;
  const culinaryTarget = COOKING_RECIPES.length;

  const deepestFloor = Math.max(0, Math.floor(world.cavern.deepestFloor));
  const cavernArtifacts = CAVERN_MASTERY_ARTIFACTS.filter((id) => discovered.has(id)).length;
  const cavernCompleted =
    deepestFloor >= CAVERN_TARGET_FLOOR && cavernArtifacts >= CAVERN_ARTIFACT_TARGET;
  const cavernCurrent =
    Math.min(CAVERN_TARGET_FLOOR, deepestFloor) +
    Math.min(CAVERN_ARTIFACT_TARGET, cavernArtifacts);
  const cavernTarget = CAVERN_TARGET_FLOOR + CAVERN_ARTIFACT_TARGET;

  const ranchBuildings = (world.coop.built ? 1 : 0) + (world.barn.built ? 1 : 0);
  const ranchGoods = RANCH_SIGNATURE_GOODS.filter((id) => discovered.has(id)).length;
  const ranchingCompleted =
    world.coop.built && world.barn.built && ranchGoods >= RANCH_SIGNATURE_GOODS.length;
  const ranchingCurrent = ranchBuildings + ranchGoods;
  const ranchingTarget = 2 + RANCH_SIGNATURE_GOODS.length;

  const pillars: MasteryPillarProgress[] = [
    {
      id: 'farming',
      completed: farmingCompleted,
      claimed: claimed.has('farming'),
      current: farmingCurrent,
      target: farmingTarget,
      percent: makePercent(farmingCurrent, farmingTarget, farmingCompleted),
      metrics: [
        [cropsDiscovered, CROP_LIST.length],
        [Math.min(FARMING_STAR_TARGET, starCrops), FARMING_STAR_TARGET],
        [Math.min(FARMING_HARVEST_TARGET, harvested), FARMING_HARVEST_TARGET],
      ],
    },
    {
      id: 'fishing',
      completed: fishingCompleted,
      claimed: claimed.has('fishing'),
      current: fishingCurrent,
      target: fishingTarget,
      percent: makePercent(fishingCurrent, fishingTarget, fishingCompleted),
      metrics: [
        [fishDiscovered, FISH_LIST.length],
        [Math.min(FISHING_STAR_TARGET, starFish), FISHING_STAR_TARGET],
      ],
    },
    {
      id: 'community',
      completed: communityCompleted,
      claimed: claimed.has('community'),
      current: communityCurrent,
      target: communityTarget,
      percent: makePercent(communityCurrent, communityTarget, communityCompleted),
      metrics: [
        [highHeartVillagers, NPC_IDS.length],
        [seenHeartEventCount, HEART_EVENT_LIST.length],
      ],
    },
    {
      id: 'culinary',
      completed: culinaryCompleted,
      claimed: claimed.has('culinary'),
      current: culinaryCurrent,
      target: culinaryTarget,
      percent: makePercent(culinaryCurrent, culinaryTarget, culinaryCompleted),
      metrics: [[cookedCount, COOKING_RECIPES.length]],
    },
    {
      id: 'cavern',
      completed: cavernCompleted,
      claimed: claimed.has('cavern'),
      current: cavernCurrent,
      target: cavernTarget,
      percent: makePercent(cavernCurrent, cavernTarget, cavernCompleted),
      metrics: [
        [Math.min(CAVERN_TARGET_FLOOR, deepestFloor), CAVERN_TARGET_FLOOR],
        [Math.min(CAVERN_ARTIFACT_TARGET, cavernArtifacts), CAVERN_ARTIFACT_TARGET],
      ],
    },
    {
      id: 'ranching',
      completed: ranchingCompleted,
      claimed: claimed.has('ranching'),
      current: ranchingCurrent,
      target: ranchingTarget,
      percent: makePercent(ranchingCurrent, ranchingTarget, ranchingCompleted),
      metrics: [
        [ranchBuildings, 2],
        [ranchGoods, RANCH_SIGNATURE_GOODS.length],
      ],
    },
  ];

  const completedCount = pillars.filter((p) => p.completed).length;
  const claimedCount = pillars.filter((p) => p.claimed).length;
  const totalPillars = MASTERY_PILLAR_IDS.length;

  return {
    pillars,
    completedCount,
    claimedCount,
    totalPillars,
    isGrandMaster: claimedCount >= totalPillars,
    staminaBonus: claimedCount * MASTERY_STAMINA_PER_PILLAR,
    sellBonusPercent: Math.round(claimedCount * MASTERY_SELL_BONUS_PER_PILLAR * 100),
    sellMultiplier: getMasterySellMultiplier(world),
  };
}

export function claimMasteryPillar(
  world: WorldState,
  pillarId: MasteryPillarId,
): SimActionResult {
  if (!VALID_PILLAR_SET.has(pillarId)) {
    return { changed: false, events: [] };
  }

  if (world.claimedMasteryPillars.includes(pillarId)) {
    return { changed: false, events: [] };
  }

  const progress = evaluateMasteryProgress(world);
  const pillar = progress.pillars.find((p) => p.id === pillarId);
  if (!pillar || !pillar.completed) {
    return { changed: false, events: [], toastKey: 'mastery.notReadyToast' };
  }

  world.claimedMasteryPillars.push(pillarId);
  const isGrandMaster = world.claimedMasteryPillars.length >= MASTERY_PILLAR_IDS.length;

  world.player.maxStamina += MASTERY_STAMINA_PER_PILLAR;
  world.player.stamina = Math.min(
    world.player.maxStamina,
    world.player.stamina + MASTERY_STAMINA_PER_PILLAR,
  );

  const goldGrant = MASTERY_GRANT_GOLD + (isGrandMaster ? GRAND_MASTER_BONUS_GOLD : 0);
  world.player.gold += goldGrant;

  return {
    changed: true,
    events: [
      {
        type: 'MASTERY_PILLAR_CLAIMED',
        pillarId,
        isGrandMaster,
        newMaxStamina: world.player.maxStamina,
      },
    ],
    toastKey: isGrandMaster ? 'mastery.grandMasterClaimedToast' : 'mastery.pillarClaimedToast',
  };
}

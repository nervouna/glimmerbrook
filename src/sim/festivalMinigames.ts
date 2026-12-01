import { getItemDef, getItemSellPrice } from '../content/items';
import { createRng, hashSeed } from './rng';
import type { ItemStack, NpcId, Quality } from './state';

export type FestivalMinigameGrade = 'gold' | 'silver' | 'bronze';

export type PetalLane = 0 | 1 | 2;
export type PetalItemKind = 'pink_petal' | 'golden_blossom' | 'twig';

export const PETAL_CATCHER_DURATION_SEC = 18;
export const PETAL_CATCHER_GOLD_THRESHOLD = 240;
export const PETAL_CATCHER_SILVER_THRESHOLD = 140;
export const PETAL_PINK_POINTS = 15;
export const PETAL_GOLDEN_POINTS = 35;
export const PETAL_TWIG_PENALTY = -15;

const PETAL_BASKET_Y_MIN = 0.78;
const PETAL_BASKET_Y_MAX = 0.95;
const PETAL_DESPAWN_Y = 1.04;
const PETAL_SUBSTEP_MAX = 0.05;

export interface PetalDropItem {
  id: number;
  lane: PetalLane;
  y: number;
  speed: number;
  kind: PetalItemKind;
  points: number;
}

export interface PetalCatchEvent {
  kind: PetalItemKind;
  points: number;
  lane: PetalLane;
  seq: number;
}

export interface PetalCatcherState {
  seed: number;
  durationSec: number;
  remainingSec: number;
  elapsedSec: number;
  basketLane: PetalLane;
  score: number;
  caughtPink: number;
  caughtGold: number;
  hitTwigs: number;
  combo: number;
  spawnIndex: number;
  spawnCooldownSec: number;
  nextItemId: number;
  eventSeq: number;
  lastEvent: PetalCatchEvent | null;
  items: PetalDropItem[];
  finished: boolean;
}

export function createPetalCatcherState(seed = 1024): PetalCatcherState {
  const safeSeed = Number.isFinite(seed) ? Math.floor(seed) >>> 0 : 1024;
  return {
    seed: safeSeed,
    durationSec: PETAL_CATCHER_DURATION_SEC,
    remainingSec: PETAL_CATCHER_DURATION_SEC,
    elapsedSec: 0,
    basketLane: 1,
    score: 0,
    caughtPink: 0,
    caughtGold: 0,
    hitTwigs: 0,
    combo: 0,
    spawnIndex: 0,
    spawnCooldownSec: 0.12,
    nextItemId: 1,
    eventSeq: 0,
    lastEvent: null,
    items: [],
    finished: false,
  };
}

export function movePetalBasket(state: PetalCatcherState, lane: number): PetalCatcherState {
  if (state.finished || !Number.isFinite(lane)) {
    return state;
  }
  const clamped = Math.max(0, Math.min(2, Math.round(lane))) as PetalLane;
  if (clamped === state.basketLane) {
    return state;
  }
  return {
    ...state,
    basketLane: clamped,
  };
}

function createSpawnedPetal(
  seed: number,
  spawnIndex: number,
  itemId: number,
  prevLane: PetalLane | null,
): { item: PetalDropItem; nextDelay: number } {
  const rng = createRng(hashSeed(seed, spawnIndex, 0x5045544c));
  let lane = rng.nextInt(0, 2) as PetalLane;
  if (prevLane !== null && lane === prevLane && rng.chance(0.55)) {
    lane = ((lane + rng.nextInt(1, 2)) % 3) as PetalLane;
  }
  const roll = rng.next();
  let kind: PetalItemKind = 'pink_petal';
  let points = PETAL_PINK_POINTS;
  if (roll >= 0.78) {
    kind = 'twig';
    points = PETAL_TWIG_PENALTY;
  } else if (roll >= 0.54) {
    kind = 'golden_blossom';
    points = PETAL_GOLDEN_POINTS;
  }
  const speed = 0.44 + rng.next() * 0.16;
  const nextDelay = 0.43 + rng.next() * 0.16;
  return {
    item: {
      id: itemId,
      lane,
      y: -0.04,
      speed,
      kind,
      points,
    },
    nextDelay,
  };
}

function stepPetalCatcherSubstep(state: PetalCatcherState, dt: number): PetalCatcherState {
  if (state.finished || dt <= 0) {
    return state;
  }
  const stepDt = Math.min(dt, state.remainingSec);
  const nextRemaining = Math.max(0, state.remainingSec - stepDt);
  const nextElapsed = Math.min(state.durationSec, state.elapsedSec + stepDt);

  let spawnCooldownSec = state.spawnCooldownSec - stepDt;
  let spawnIndex = state.spawnIndex;
  let nextItemId = state.nextItemId;
  const nextItems: PetalDropItem[] = state.items.map((item) => ({
    ...item,
    y: item.y + item.speed * stepDt,
  }));

  if (spawnCooldownSec <= 0 && nextRemaining > 0.75) {
    const prevLane = nextItems.length > 0 ? nextItems[nextItems.length - 1]!.lane : null;
    const spawned = createSpawnedPetal(state.seed, spawnIndex, nextItemId, prevLane);
    nextItems.push(spawned.item);
    spawnIndex += 1;
    nextItemId += 1;
    spawnCooldownSec = spawned.nextDelay;
  }

  let score = state.score;
  let caughtPink = state.caughtPink;
  let caughtGold = state.caughtGold;
  let hitTwigs = state.hitTwigs;
  let combo = state.combo;
  let eventSeq = state.eventSeq;
  let lastEvent = state.lastEvent;

  const remainingItems: PetalDropItem[] = [];
  for (const item of nextItems) {
    const inCatchBand = item.y >= PETAL_BASKET_Y_MIN && item.y <= PETAL_BASKET_Y_MAX;
    if (inCatchBand && item.lane === state.basketLane) {
      score = Math.max(0, score + item.points);
      if (item.kind === 'pink_petal') {
        caughtPink += 1;
        combo += 1;
      } else if (item.kind === 'golden_blossom') {
        caughtGold += 1;
        combo += 1;
      } else {
        hitTwigs += 1;
        combo = 0;
      }
      eventSeq += 1;
      lastEvent = {
        kind: item.kind,
        points: item.points,
        lane: item.lane,
        seq: eventSeq,
      };
      continue;
    }
    if (item.y <= PETAL_DESPAWN_Y) {
      remainingItems.push(item);
    }
  }

  return {
    ...state,
    remainingSec: nextRemaining,
    elapsedSec: nextElapsed,
    score,
    caughtPink,
    caughtGold,
    hitTwigs,
    combo,
    spawnIndex,
    spawnCooldownSec,
    nextItemId,
    eventSeq,
    lastEvent,
    items: remainingItems,
    finished: nextRemaining <= 0,
  };
}

export function stepPetalCatcher(state: PetalCatcherState, dt: number): PetalCatcherState {
  if (state.finished || !Number.isFinite(dt) || dt <= 0) {
    return state;
  }
  let current = state;
  let remaining = Math.min(dt, current.remainingSec + PETAL_SUBSTEP_MAX);
  while (remaining > 1e-6 && !current.finished) {
    const chunk = Math.min(PETAL_SUBSTEP_MAX, remaining);
    current = stepPetalCatcherSubstep(current, chunk);
    remaining -= chunk;
  }
  return current;
}

export function evaluatePetalCatcherGrade(score: number): FestivalMinigameGrade {
  const safe = Number.isFinite(score) ? score : 0;
  if (safe >= PETAL_CATCHER_GOLD_THRESHOLD) {
    return 'gold';
  }
  if (safe >= PETAL_CATCHER_SILVER_THRESHOLD) {
    return 'silver';
  }
  return 'bronze';
}

export const DERBY_TOTAL_ROUNDS = 3;
export const DERBY_ROUND_MAX_SEC = 8.5;
export const DERBY_BAR_HEIGHT = 0.3;
export const DERBY_GOLD_SCORE_THRESHOLD = 240;
export const DERBY_SILVER_SCORE_THRESHOLD = 150;

const DERBY_INITIAL_PROGRESS = 0.32;
const DERBY_GAIN_PER_SEC = 0.44;
const DERBY_DRAIN_PER_SEC = 0.16;
const DERBY_BAR_ACCEL_UP = 2.65;
const DERBY_BAR_GRAVITY = 2.05;
const DERBY_BAR_MAX_SPEED = 1.45;
const DERBY_HITBOX_PAD = 0.025;

export interface DerbyCastResult {
  round: number;
  caught: boolean;
  score: number;
  cleanRatio: number;
  elapsedSec: number;
}

export interface DerbyChallengeState {
  seed: number;
  round: number;
  totalRounds: number;
  roundRemainingSec: number;
  roundElapsedSec: number;
  fishPos: number;
  fishVel: number;
  fishTarget: number;
  fishBehaviorTimer: number;
  fishStepSeq: number;
  barPos: number;
  barVel: number;
  barHeight: number;
  progress: number;
  overlapSec: number;
  totalScore: number;
  castResults: DerbyCastResult[];
  eventSeq: number;
  lastCastResult: DerbyCastResult | null;
  finished: boolean;
}

function createInitialFishDynamics(
  seed: number,
  round: number,
): { fishPos: number; fishTarget: number; fishBehaviorTimer: number } {
  const rng = createRng(hashSeed(seed, round, 0x44524259));
  return {
    fishPos: 0.56 + (rng.next() - 0.5) * 0.14,
    fishTarget: 0.42 + rng.next() * 0.4,
    fishBehaviorTimer: 0.45 + rng.next() * 0.35,
  };
}

export function createDerbyChallengeState(seed = 2048): DerbyChallengeState {
  const safeSeed = Number.isFinite(seed) ? Math.floor(seed) >>> 0 : 2048;
  const initFish = createInitialFishDynamics(safeSeed, 1);
  return {
    seed: safeSeed,
    round: 1,
    totalRounds: DERBY_TOTAL_ROUNDS,
    roundRemainingSec: DERBY_ROUND_MAX_SEC,
    roundElapsedSec: 0,
    fishPos: initFish.fishPos,
    fishVel: 0,
    fishTarget: initFish.fishTarget,
    fishBehaviorTimer: initFish.fishBehaviorTimer,
    fishStepSeq: 1,
    barPos: 0.12,
    barVel: 0,
    barHeight: DERBY_BAR_HEIGHT,
    progress: DERBY_INITIAL_PROGRESS,
    overlapSec: 0,
    totalScore: 0,
    castResults: [],
    eventSeq: 0,
    lastCastResult: null,
    finished: false,
  };
}

function stepDerbySubstep(
  state: DerbyChallengeState,
  dt: number,
  holding: boolean,
): DerbyChallengeState {
  if (state.finished || dt <= 0) {
    return state;
  }

  const stepDt = Math.min(dt, state.roundRemainingSec);
  const roundElapsedSec = state.roundElapsedSec + stepDt;
  const roundRemainingSec = Math.max(0, DERBY_ROUND_MAX_SEC - roundElapsedSec);

  let fishBehaviorTimer = state.fishBehaviorTimer - stepDt;
  let fishTarget = state.fishTarget;
  let fishStepSeq = state.fishStepSeq;
  if (fishBehaviorTimer <= 0) {
    const rng = createRng(hashSeed(state.seed, state.round, fishStepSeq, 0x46495348));
    fishStepSeq += 1;
    const agility = 0.22 + state.round * 0.04;
    const minPos = 0.26;
    const maxPos = 0.88;
    const delta = (rng.next() - 0.5) * (0.48 + state.round * 0.1);
    fishTarget = Math.max(minPos, Math.min(maxPos, fishTarget + delta));
    fishBehaviorTimer = Math.max(0.35, 0.85 - agility * 0.6 + rng.next() * 0.35);
  }

  const springAccel = (fishTarget - state.fishPos) * (6.2 + state.round * 0.9);
  const dampedVel = (state.fishVel + springAccel * stepDt) * Math.exp(-3.4 * stepDt);
  const fishVel = Math.max(-0.95, Math.min(0.95, dampedVel));
  const fishPos = Math.max(0.24, Math.min(0.9, state.fishPos + fishVel * stepDt));

  let barVel = state.barVel + (holding ? DERBY_BAR_ACCEL_UP : -DERBY_BAR_GRAVITY) * stepDt;
  barVel = Math.max(-DERBY_BAR_MAX_SPEED, Math.min(DERBY_BAR_MAX_SPEED, barVel));
  let barPos = state.barPos + barVel * stepDt;
  const maxBarPos = 1 - state.barHeight;
  if (barPos < 0) {
    barPos = 0;
    barVel = Math.abs(barVel) * 0.38;
  } else if (barPos > maxBarPos) {
    barPos = maxBarPos;
    barVel = 0;
  }

  const overlapping =
    fishPos >= barPos - DERBY_HITBOX_PAD &&
    fishPos <= barPos + state.barHeight + DERBY_HITBOX_PAD;
  const overlapSec = state.overlapSec + (overlapping ? stepDt : 0);
  const progress = Math.max(
    0,
    Math.min(
      1,
      state.progress + (overlapping ? DERBY_GAIN_PER_SEC : -DERBY_DRAIN_PER_SEC) * stepDt,
    ),
  );

  const caught = progress >= 1;
  const escaped = progress <= 0 || roundRemainingSec <= 0;

  if (!caught && !escaped) {
    return {
      ...state,
      roundRemainingSec,
      roundElapsedSec,
      fishPos,
      fishVel,
      fishTarget,
      fishBehaviorTimer,
      fishStepSeq,
      barPos,
      barVel,
      progress,
      overlapSec,
    };
  }

  const cleanRatio = roundElapsedSec > 0 ? Math.min(1, overlapSec / roundElapsedSec) : 0;
  const speedRatio = Math.max(0, Math.min(1, roundRemainingSec / DERBY_ROUND_MAX_SEC));
  const roundScore = caught
    ? Math.max(60, Math.min(110, Math.round(60 + speedRatio * 28 + cleanRatio * 22)))
    : 0;
  const castResult: DerbyCastResult = {
    round: state.round,
    caught,
    score: roundScore,
    cleanRatio,
    elapsedSec: roundElapsedSec,
  };
  const castResults = [...state.castResults, castResult];
  const totalScore = state.totalScore + roundScore;
  const eventSeq = state.eventSeq + 1;

  if (state.round >= state.totalRounds) {
    return {
      ...state,
      roundRemainingSec: 0,
      roundElapsedSec,
      fishPos,
      fishVel,
      fishTarget,
      fishBehaviorTimer,
      fishStepSeq,
      barPos,
      barVel,
      progress: caught ? 1 : 0,
      overlapSec,
      totalScore,
      castResults,
      eventSeq,
      lastCastResult: castResult,
      finished: true,
    };
  }

  const nextRound = state.round + 1;
  const nextFish = createInitialFishDynamics(state.seed, nextRound);
  return {
    ...state,
    round: nextRound,
    roundRemainingSec: DERBY_ROUND_MAX_SEC,
    roundElapsedSec: 0,
    fishPos: nextFish.fishPos,
    fishVel: 0,
    fishTarget: nextFish.fishTarget,
    fishBehaviorTimer: nextFish.fishBehaviorTimer,
    fishStepSeq: 1,
    barPos: 0.12,
    barVel: 0,
    progress: DERBY_INITIAL_PROGRESS,
    overlapSec: 0,
    totalScore,
    castResults,
    eventSeq,
    lastCastResult: castResult,
    finished: false,
  };
}

export function stepDerbyChallenge(
  state: DerbyChallengeState,
  dt: number,
  holding: boolean,
): DerbyChallengeState {
  if (state.finished || !Number.isFinite(dt) || dt <= 0) {
    return state;
  }
  let current = state;
  let remaining = Math.min(dt, DERBY_ROUND_MAX_SEC * state.totalRounds + 1);
  while (remaining > 1e-6 && !current.finished) {
    const chunk = Math.min(PETAL_SUBSTEP_MAX, remaining);
    current = stepDerbySubstep(current, chunk, holding);
    remaining -= chunk;
  }
  return current;
}

export function evaluateDerbyChallengeGrade(totalScore: number): FestivalMinigameGrade {
  const safe = Number.isFinite(totalScore) ? totalScore : 0;
  if (safe >= DERBY_GOLD_SCORE_THRESHOLD) {
    return 'gold';
  }
  if (safe >= DERBY_SILVER_SCORE_THRESHOLD) {
    return 'silver';
  }
  return 'bronze';
}

export type HarvestPlatterCategory = 'crop' | 'artisan' | 'consumable';

export const HARVEST_PLATTER_GOLD_THRESHOLD = 320;
export const HARVEST_PLATTER_SILVER_THRESHOLD = 180;
export const HARVEST_PLATTER_TWO_CAT_BONUS = 40;
export const HARVEST_PLATTER_THREE_CAT_BONUS = 95;
export const HARVEST_PLATTER_STAR_BONUS = 25;

export interface HarvestPlatterItemInput {
  itemId: string;
  quality: Quality;
}

export interface HarvestPlatterEvaluation {
  baseScore: number;
  diversityBonus: number;
  starBonus: number;
  starCount: number;
  categories: HarvestPlatterCategory[];
  score: number;
  tier: FestivalMinigameGrade;
  quotes: Record<NpcId, string>;
}

const HARVEST_PLATTER_CATEGORIES: ReadonlySet<string> = new Set([
  'crop',
  'artisan',
  'consumable',
]);

export function isHarvestPlatterCategory(category: string | undefined): category is HarvestPlatterCategory {
  return typeof category === 'string' && HARVEST_PLATTER_CATEGORIES.has(category);
}

export function scoreHarvestPlatter(
  items: ReadonlyArray<Pick<ItemStack, 'itemId' | 'quality'>>,
): HarvestPlatterEvaluation {
  const validEntries: Array<{ itemId: string; quality: Quality; category: HarvestPlatterCategory }> = [];
  for (const entry of items) {
    if (validEntries.length >= 3) break;
    if (!entry || typeof entry.itemId !== 'string') continue;
    const def = getItemDef(entry.itemId);
    if (!def || !isHarvestPlatterCategory(def.category)) continue;
    const quality: Quality = entry.quality === 1 ? 1 : 0;
    validEntries.push({
      itemId: entry.itemId,
      quality,
      category: def.category,
    });
  }

  let baseScore = 0;
  let starCount = 0;
  const categorySet = new Set<HarvestPlatterCategory>();
  for (const entry of validEntries) {
    baseScore += getItemSellPrice(entry.itemId, entry.quality);
    if (entry.quality === 1) {
      starCount += 1;
    }
    categorySet.add(entry.category);
  }

  const orderedCategories: HarvestPlatterCategory[] = (
    ['crop', 'artisan', 'consumable'] as const
  ).filter((cat) => categorySet.has(cat));

  const diversityBonus =
    orderedCategories.length >= 3
      ? HARVEST_PLATTER_THREE_CAT_BONUS
      : orderedCategories.length === 2
        ? HARVEST_PLATTER_TWO_CAT_BONUS
        : 0;
  const starBonus = starCount * HARVEST_PLATTER_STAR_BONUS;
  const score = baseScore + diversityBonus + starBonus;
  const tier: FestivalMinigameGrade =
    score >= HARVEST_PLATTER_GOLD_THRESHOLD
      ? 'gold'
      : score >= HARVEST_PLATTER_SILVER_THRESHOLD
        ? 'silver'
        : 'bronze';

  const quoteVariant = orderedCategories.length >= 3 ? 'synergy' : tier;
  const quotes: Record<NpcId, string> = {
    mina: `festivals.harvest_tasting.quotes.mina.${quoteVariant}`,
    bram: `festivals.harvest_tasting.quotes.bram.${quoteVariant}`,
    sora: `festivals.harvest_tasting.quotes.sora.${quoteVariant}`,
    oren: `festivals.harvest_tasting.quotes.oren.${quoteVariant}`,
  };

  return {
    baseScore,
    diversityBonus,
    starBonus,
    starCount,
    categories: orderedCategories,
    score,
    tier,
    quotes,
  };
}

export type LanternPulseRating = 'perfect' | 'warm' | 'gentle';

export const LANTERN_TOTAL_COUNT = 5;
export const LANTERN_PULSE_SPEED = 0.9;
export const LANTERN_PERFECT_MIN = 0.42;
export const LANTERN_PERFECT_MAX = 0.58;
export const LANTERN_WARM_MIN = 0.3;
export const LANTERN_WARM_MAX = 0.7;
export const LANTERN_PERFECT_POINTS = 60;
export const LANTERN_WARM_POINTS = 35;
export const LANTERN_GENTLE_POINTS = 15;
export const LANTERN_GOLD_THRESHOLD = 240;
export const LANTERN_SILVER_THRESHOLD = 150;

export interface LanternReleaseRecord {
  index: number;
  pulse: number;
  rating: LanternPulseRating;
  points: number;
}

export interface LanternRhythmState {
  phase: number;
  pulse: number;
  speed: number;
  totalLanterns: number;
  releasedCount: number;
  score: number;
  releases: LanternReleaseRecord[];
  eventSeq: number;
  lastRelease: LanternReleaseRecord | null;
  finished: boolean;
}

function pulseFromPhase(phase: number): number {
  const normalized = ((phase % 2) + 2) % 2;
  return normalized <= 1 ? normalized : 2 - normalized;
}

export function createLanternRhythmState(): LanternRhythmState {
  return {
    phase: 0,
    pulse: 0,
    speed: LANTERN_PULSE_SPEED,
    totalLanterns: LANTERN_TOTAL_COUNT,
    releasedCount: 0,
    score: 0,
    releases: [],
    eventSeq: 0,
    lastRelease: null,
    finished: false,
  };
}

export function stepLanternRhythm(state: LanternRhythmState, dt: number): LanternRhythmState {
  if (state.finished || !Number.isFinite(dt) || dt <= 0) {
    return state;
  }
  const safeDt = Math.min(dt, 10);
  const nextPhase = (((state.phase + safeDt * state.speed) % 2) + 2) % 2;
  return {
    ...state,
    phase: nextPhase,
    pulse: pulseFromPhase(nextPhase),
  };
}

export function triggerLanternPulse(state: LanternRhythmState): LanternRhythmState {
  if (state.finished || state.releasedCount >= state.totalLanterns) {
    return state;
  }
  const pulse = state.pulse;
  let rating: LanternPulseRating = 'gentle';
  let points = LANTERN_GENTLE_POINTS;
  if (pulse >= LANTERN_PERFECT_MIN && pulse <= LANTERN_PERFECT_MAX) {
    rating = 'perfect';
    points = LANTERN_PERFECT_POINTS;
  } else if (pulse >= LANTERN_WARM_MIN && pulse <= LANTERN_WARM_MAX) {
    rating = 'warm';
    points = LANTERN_WARM_POINTS;
  }

  const nextReleasedCount = state.releasedCount + 1;
  const record: LanternReleaseRecord = {
    index: nextReleasedCount,
    pulse,
    rating,
    points,
  };
  return {
    ...state,
    releasedCount: nextReleasedCount,
    score: state.score + points,
    releases: [...state.releases, record],
    eventSeq: state.eventSeq + 1,
    lastRelease: record,
    finished: nextReleasedCount >= state.totalLanterns,
  };
}

export function evaluateLanternRhythmGrade(score: number): FestivalMinigameGrade {
  const safe = Number.isFinite(score) ? score : 0;
  if (safe >= LANTERN_GOLD_THRESHOLD) {
    return 'gold';
  }
  if (safe >= LANTERN_SILVER_THRESHOLD) {
    return 'silver';
  }
  return 'bronze';
}

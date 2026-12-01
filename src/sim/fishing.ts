import {
  FISH_LIST,
  type FishBehaviorProfile,
  type FishDefinition,
  type FishId,
  getEligibleFish,
  getFishDef,
} from '../content/fish';
import { getItemSellPrice } from '../content/items';
import {
  FISHING_ASSIST_BAR_BONUS,
  FISHING_ASSIST_BITE_WINDOW_SEC,
  FISHING_ASSIST_DRAIN_SCALE,
  FISHING_ASSIST_MAX_BAR_HEIGHT,
  FISHING_ASSIST_VOLATILITY_SCALE,
} from './accessibility';
import { getBuffFishingBarBonus } from './buffs';
import type { SimActionResult, SimEvent } from './events';
import { getActiveZone, getTile, isBlockedByProp } from './grid';
import { deliverDropToPlayer, getSelectedItem } from './inventory';
import { createRng, hashSeed } from './rng';
import type { Direction, Quality, ToolTier, WorldState, ZoneId } from './state';

export const CAST_CHARGE_SPEED = 1.15;
export const CAST_DURATION_SEC = 0.4;
export const MIN_CAST_DISTANCE = 1.5;
export const MAX_CAST_DISTANCE = 4.5;
export const BITE_MIN_WAIT_SEC = 2.0;
export const BITE_MAX_WAIT_SEC = 4.8;
export const BITE_HOOK_WINDOW_SEC = 1.2;
export const BASIC_CATCH_BAR_HEIGHT = 0.24;
export const ARTISAN_CATCH_BAR_HEIGHT = 0.312;
export const MAX_CATCH_BAR_HEIGHT = 0.52;
export const REEL_INITIAL_PROGRESS = 0.28;
export const REEL_GAIN_PER_SEC = 0.34;
export const REEL_DRAIN_PER_SEC = 0.22;
export const REEL_PERFECT_GRACE_SEC = 0.15;
export const FISHING_STAMINA_COST = 4;
export const DEEP_CAST_POWER_THRESHOLD = 0.7;
export const DEEP_WATER_DEPTH_THRESHOLD = 0.85;

const BAR_ACCEL_UP = 2.65;
const BAR_GRAVITY = 2.05;
const BAR_MAX_SPEED = 1.55;
const BAR_BOTTOM_BOUNCE = 0.42;
const FISH_HITBOX_HALF = 0.02;
const MAX_CAST_RAY_DIST = 4.65;

export type FishingPhase =
  | 'idle'
  | 'charging'
  | 'casting'
  | 'waiting_bite'
  | 'bite_alert'
  | 'reeling'
  | 'caught'
  | 'escaped';

export type FishingEscapeReason = 'missed_bite' | 'lost_tension' | 'cancelled';

export interface FishingSessionState {
  phase: FishingPhase;
  zone: ZoneId | null;
  originX: number;
  originZ: number;
  targetX: number;
  targetY: number;
  bobberX: number;
  bobberZ: number;
  castPower: number;
  chargeDir: 1 | -1;
  phaseElapsed: number;
  biteWaitDuration: number;
  biteWindowRemaining: number;
  isDeepCast: boolean;
  waterDepth: number;
  castSeq: number;

  hookedFishId: FishId | null;
  fishPos: number;
  fishVel: number;
  fishTarget: number;
  fishBehaviorTimer: number;
  fishStepSeq: number;

  barPos: number;
  barVel: number;
  barHeight: number;
  progress: number;
  perfectCatch: boolean;
  outsideGraceRemaining: number;
  reelingHoldActive: boolean;

  caughtFishId: FishId | null;
  caughtQuality: Quality;
  caughtPerfect: boolean;
  caughtSellPrice: number;
  escapeReason: FishingEscapeReason | null;
}

const DIRECTION_DELTAS: Record<Direction, { dx: number; dy: number }> = {
  north: { dx: 0, dy: -1 },
  south: { dx: 0, dy: 1 },
  east: { dx: 1, dy: 0 },
  west: { dx: -1, dy: 0 },
};

interface WaterRaySample {
  d: number;
  wx: number;
  wy: number;
  waterDepth: number;
}

function getPlayerCenter(world: WorldState): { px: number; py: number } {
  const useSubX = world.player.subX !== undefined && Math.floor(world.player.subX) === world.player.x;
  const useSubY = world.player.subY !== undefined && Math.floor(world.player.subY) === world.player.y;
  return {
    px: useSubX ? world.player.subX! : world.player.x + 0.5,
    py: useSubY ? world.player.subY! : world.player.y + 0.5,
  };
}

function vectorToDirection(dx: number, dy: number): Direction {
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? 'east' : 'west';
  }
  return dy >= 0 ? 'south' : 'north';
}

function resolveCastDirection(
  world: WorldState,
  targetX: number,
  targetY: number,
): { dirX: number; dirY: number; facing: Direction } {
  const { px, py } = getPlayerCenter(world);
  const dx = targetX + 0.5 - px;
  const dy = targetY + 0.5 - py;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.2) {
    const delta = DIRECTION_DELTAS[world.player.facing];
    return { dirX: delta.dx, dirY: delta.dy, facing: world.player.facing };
  }
  return {
    dirX: dx / dist,
    dirY: dy / dist,
    facing: vectorToDirection(dx, dy),
  };
}

function traceCastWaterRay(
  world: WorldState,
  targetX: number,
  targetY: number,
): { samples: WaterRaySample[]; facing: Direction } | null {
  const zone = getActiveZone(world);
  if (zone.id === 'farmhouse') {
    return null;
  }

  const { px, py } = getPlayerCenter(world);
  const playerTile = getTile(zone, Math.floor(px), Math.floor(py));
  const playerElevation = playerTile?.elevation ?? 0;
  const { dirX, dirY, facing } = resolveCastDirection(world, targetX, targetY);

  const samples: WaterRaySample[] = [];
  for (let d = 0.5; d <= MAX_CAST_RAY_DIST; d += 0.15) {
    const wx = px + dirX * d;
    const wy = py + dirY * d;
    const tx = Math.floor(wx);
    const ty = Math.floor(wy);
    const tile = getTile(zone, tx, ty);
    if (!tile) {
      break;
    }
    if (tile.elevation > playerElevation) {
      break;
    }
    if (tile.ground === 'water' && tile.elevation === playerElevation) {
      samples.push({ d, wx, wy, waterDepth: tile.waterDepth ?? 0.5 });
      continue;
    }
    if (samples.length > 0) {
      break;
    }
    if (tile.obstacle) {
      break;
    }
    if (tile.placeable && tile.placeable.id !== 'path_stone' && tile.placeable.id !== 'path_wood') {
      break;
    }
    if (isBlockedByProp(zone, tx, ty)) {
      break;
    }
  }

  if (samples.length === 0) {
    return null;
  }
  return { samples, facing };
}

function resolveBobberLanding(
  world: WorldState,
  targetX: number,
  targetY: number,
  castPower: number,
): { bobberX: number; bobberZ: number; waterDepth: number; facing: Direction } | null {
  const ray = traceCastWaterRay(world, targetX, targetY);
  if (!ray || ray.samples.length === 0) {
    return null;
  }

  const desiredDist = MIN_CAST_DISTANCE + Math.max(0, Math.min(1, castPower)) * (MAX_CAST_DISTANCE - MIN_CAST_DISTANCE);
  const first = ray.samples[0]!;
  const last = ray.samples[ray.samples.length - 1]!;
  const minD = Math.min(last.d, first.d + 0.15);
  const maxD = Math.min(MAX_CAST_DISTANCE, last.d);
  const targetD = Math.max(minD, Math.min(maxD, desiredDist));

  let best = first;
  let bestDiff = Math.abs(first.d - targetD);
  for (const sample of ray.samples) {
    const diff = Math.abs(sample.d - targetD);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = sample;
    }
  }

  return {
    bobberX: best.wx,
    bobberZ: best.wy,
    waterDepth: best.waterDepth,
    facing: ray.facing,
  };
}

export function createFishingState(): FishingSessionState {
  return {
    phase: 'idle',
    zone: null,
    originX: 0,
    originZ: 0,
    targetX: 0,
    targetY: 0,
    bobberX: 0,
    bobberZ: 0,
    castPower: 0,
    chargeDir: 1,
    phaseElapsed: 0,
    biteWaitDuration: BITE_MIN_WAIT_SEC,
    biteWindowRemaining: 0,
    isDeepCast: false,
    waterDepth: 0.5,
    castSeq: 0,
    hookedFishId: null,
    fishPos: 0.45,
    fishVel: 0,
    fishTarget: 0.45,
    fishBehaviorTimer: 0.35,
    fishStepSeq: 0,
    barPos: 0.25,
    barVel: 0,
    barHeight: BASIC_CATCH_BAR_HEIGHT,
    progress: REEL_INITIAL_PROGRESS,
    perfectCatch: true,
    outsideGraceRemaining: REEL_PERFECT_GRACE_SEC,
    reelingHoldActive: false,
    caughtFishId: null,
    caughtQuality: 0,
    caughtPerfect: false,
    caughtSellPrice: 0,
    escapeReason: null,
  };
}

export function getFishingCatchBarHeight(
  rodTier: ToolTier,
  buffBonus = 0,
  assist = false,
): number {
  const base = rodTier >= 1 ? ARTISAN_CATCH_BAR_HEIGHT : BASIC_CATCH_BAR_HEIGHT;
  const bonus = Math.max(0, buffBonus) + (assist ? FISHING_ASSIST_BAR_BONUS : 0);
  const maxHeight = assist ? FISHING_ASSIST_MAX_BAR_HEIGHT : MAX_CATCH_BAR_HEIGHT;
  return Math.min(maxHeight, base + bonus);
}

export function canCastFishingRod(world: WorldState, targetX: number, targetY: number): boolean {
  const selected = getSelectedItem(world.player);
  if (selected?.itemId !== 'tool_fishing_rod') {
    return false;
  }
  return traceCastWaterRay(world, targetX, targetY) !== null;
}

export function rollFishForConditions(
  world: WorldState,
  isDeepCast: boolean,
  salt = 0,
): FishDefinition {
  const eligible = getEligibleFish({
    season: world.calendar.season,
    minuteOfDay: world.calendar.minuteOfDay,
    weather: world.weather,
    zone: world.activeZone,
  });
  const pool = eligible.length > 0 ? eligible : [FISH_LIST[0]!];
  const weights = pool.map((fish) =>
    Math.max(0.1, fish.baseWeight * (isDeepCast ? fish.deepWeightMultiplier : 1)),
  );
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  const rng = createRng(
    hashSeed(
      world.seed,
      world.calendar.totalDay,
      Math.floor(world.calendar.minuteOfDay),
      salt,
      isDeepCast ? 1 : 0,
      world.activeZone.charCodeAt(0),
      0x46495348,
    ),
  );
  let roll = rng.next() * totalWeight;
  for (let i = 0; i < pool.length; i += 1) {
    roll -= weights[i]!;
    if (roll <= 0) {
      return pool[i]!;
    }
  }
  return pool[pool.length - 1]!;
}

export function beginFishingCharge(
  state: FishingSessionState,
  world: WorldState,
  targetX: number,
  targetY: number,
): SimActionResult {
  const selected = getSelectedItem(world.player);
  if (selected?.itemId !== 'tool_fishing_rod') {
    return { changed: false, events: [] };
  }
  if (world.activeZone === 'farmhouse') {
    return { changed: false, events: [], toastKey: 'toasts.cannotUseIndoors' };
  }
  const ray = traceCastWaterRay(world, targetX, targetY);
  if (!ray) {
    return { changed: false, events: [], toastKey: 'toasts.useNearWater' };
  }

  const { px, py } = getPlayerCenter(world);
  world.player.facing = ray.facing;

  state.castSeq += 1;
  state.phase = 'charging';
  state.zone = world.activeZone;
  state.originX = px;
  state.originZ = py;
  state.targetX = targetX;
  state.targetY = targetY;
  state.castPower = 0.05;
  state.chargeDir = 1;
  state.phaseElapsed = 0;
  state.hookedFishId = null;
  state.caughtFishId = null;
  state.escapeReason = null;
  state.reelingHoldActive = false;

  return { changed: true, events: [] };
}

export function releaseFishingCast(
  state: FishingSessionState,
  world: WorldState,
): SimActionResult {
  if (state.phase !== 'charging') {
    return { changed: false, events: [] };
  }

  const landing = resolveBobberLanding(world, state.targetX, state.targetY, state.castPower);
  if (!landing) {
    state.phase = 'idle';
    return { changed: false, events: [], toastKey: 'toasts.useNearWater' };
  }

  world.player.facing = landing.facing;
  state.phase = 'casting';
  state.phaseElapsed = 0;
  state.zone = world.activeZone;
  state.bobberX = landing.bobberX;
  state.bobberZ = landing.bobberZ;
  state.waterDepth = landing.waterDepth;
  state.isDeepCast =
    state.castPower >= DEEP_CAST_POWER_THRESHOLD || landing.waterDepth >= DEEP_WATER_DEPTH_THRESHOLD;

  const tileX = Math.floor(landing.bobberX);
  const tileY = Math.floor(landing.bobberZ);
  return {
    changed: true,
    events: [
      {
        type: 'TOOL_SWUNG',
        toolId: 'tool_fishing_rod',
        zone: world.activeZone,
        x: tileX,
        y: tileY,
        tier: world.player.toolTiers.fishingRod,
      },
      {
        type: 'FISH_CAST',
        zone: world.activeZone,
        targetX: landing.bobberX,
        targetY: landing.bobberZ,
        power: state.castPower,
      },
    ],
  };
}

export function hookBitingFish(
  state: FishingSessionState,
  world: WorldState,
  assist = false,
): SimActionResult {
  if (state.phase !== 'bite_alert' || !state.hookedFishId) {
    return { changed: false, events: [] };
  }

  const barHeight = getFishingCatchBarHeight(
    world.player.toolTiers.fishingRod,
    getBuffFishingBarBonus(world),
    assist,
  );
  state.phase = 'reeling';
  state.phaseElapsed = 0;
  state.barHeight = barHeight;
  state.barPos = 0.25;
  state.barVel = 0;
  state.fishPos = Math.max(0.08, Math.min(0.92, state.barPos + barHeight * 0.5));
  state.fishVel = 0;
  state.fishTarget = state.fishPos;
  state.fishBehaviorTimer = 0.32;
  state.fishStepSeq = 0;
  state.progress = REEL_INITIAL_PROGRESS;
  state.perfectCatch = true;
  state.outsideGraceRemaining = REEL_PERFECT_GRACE_SEC;

  return {
    changed: true,
    events: [
      {
        type: 'FISH_HOOKED',
        zone: world.activeZone,
        fishId: state.hookedFishId,
      },
    ],
  };
}

export function setFishingReelInput(state: FishingSessionState, held: boolean): void {
  state.reelingHoldActive = held;
}

interface BehaviorTuning {
  minY: number;
  maxY: number;
  maxSpeed: number;
  accel: number;
  minInterval: number;
  maxInterval: number;
  sinkBias: number;
  surgeChance: number;
}

const BEHAVIOR_TUNING: Record<FishBehaviorProfile, BehaviorTuning> = {
  gentle: {
    minY: 0.14,
    maxY: 0.68,
    maxSpeed: 0.34,
    accel: 1.5,
    minInterval: 0.85,
    maxInterval: 1.45,
    sinkBias: 0,
    surgeChance: 0,
  },
  steady: {
    minY: 0.12,
    maxY: 0.8,
    maxSpeed: 0.52,
    accel: 2.1,
    minInterval: 0.65,
    maxInterval: 1.15,
    sinkBias: 0,
    surgeChance: 0.1,
  },
  brisk: {
    minY: 0.14,
    maxY: 0.86,
    maxSpeed: 0.72,
    accel: 2.8,
    minInterval: 0.45,
    maxInterval: 0.85,
    sinkBias: 0,
    surgeChance: 0.18,
  },
  darting: {
    minY: 0.1,
    maxY: 0.9,
    maxSpeed: 0.96,
    accel: 4.2,
    minInterval: 0.28,
    maxInterval: 0.65,
    sinkBias: 0,
    surgeChance: 0.35,
  },
  surges: {
    minY: 0.1,
    maxY: 0.92,
    maxSpeed: 1.04,
    accel: 3.6,
    minInterval: 0.4,
    maxInterval: 0.9,
    sinkBias: 0,
    surgeChance: 0.55,
  },
  heavy_sinker: {
    minY: 0.06,
    maxY: 0.72,
    maxSpeed: 0.88,
    accel: 3.1,
    minInterval: 0.42,
    maxInterval: 0.95,
    sinkBias: -0.22,
    surgeChance: 0.25,
  },
  graceful: {
    minY: 0.1,
    maxY: 0.9,
    maxSpeed: 0.9,
    accel: 2.75,
    minInterval: 0.5,
    maxInterval: 1.05,
    sinkBias: 0,
    surgeChance: 0.2,
  },
  flagship: {
    minY: 0.08,
    maxY: 0.94,
    maxSpeed: 1.18,
    accel: 4.4,
    minInterval: 0.26,
    maxInterval: 0.58,
    sinkBias: 0,
    surgeChance: 0.6,
  },
};

function stepFishMovement(
  state: FishingSessionState,
  world: WorldState,
  subDt: number,
  assist = false,
): void {
  const fishDef = state.hookedFishId ? getFishDef(state.hookedFishId) : undefined;
  const profile: FishBehaviorProfile = fishDef?.behavior ?? 'gentle';
  const tuning = BEHAVIOR_TUNING[profile];
  const volatilityScale = assist ? FISHING_ASSIST_VOLATILITY_SCALE : 1;
  const maxSpeed = tuning.maxSpeed * volatilityScale;
  const accel = tuning.accel * volatilityScale;
  const surgeChance = tuning.surgeChance * volatilityScale;

  state.fishBehaviorTimer -= subDt;
  if (state.fishBehaviorTimer <= 0) {
    state.fishStepSeq += 1;
    const rng = createRng(
      hashSeed(
        world.seed,
        world.calendar.totalDay,
        state.castSeq,
        state.fishStepSeq,
        profile.charCodeAt(0),
        0x4649534d,
      ),
    );
    state.fishBehaviorTimer =
      tuning.minInterval + rng.next() * (tuning.maxInterval - tuning.minInterval);

    if (profile === 'graceful') {
      const wave = Math.sin(state.phaseElapsed * 2.2 + rng.next() * 1.1) * 0.5 + 0.5;
      state.fishTarget = tuning.minY + wave * (tuning.maxY - tuning.minY);
    } else if (rng.chance(surgeChance)) {
      const jump = (rng.next() < 0.5 ? -1 : 1) * (0.28 + rng.next() * 0.34);
      state.fishTarget = Math.max(tuning.minY, Math.min(tuning.maxY, state.fishPos + jump));
    } else {
      const u = rng.next() + tuning.sinkBias;
      const clampedU = Math.max(0, Math.min(1, u));
      state.fishTarget = tuning.minY + clampedU * (tuning.maxY - tuning.minY);
    }
  }

  const diff = state.fishTarget - state.fishPos;
  const desiredVel = Math.max(-maxSpeed, Math.min(maxSpeed, diff * 3.4));
  const blend = Math.min(1, accel * subDt);
  state.fishVel += (desiredVel - state.fishVel) * blend;
  state.fishPos += state.fishVel * subDt;

  if (state.fishPos < tuning.minY) {
    state.fishPos = tuning.minY;
    state.fishVel = Math.abs(state.fishVel) * 0.45;
  } else if (state.fishPos > tuning.maxY) {
    state.fishPos = tuning.maxY;
    state.fishVel = -Math.abs(state.fishVel) * 0.45;
  }
}

function finalizeFishingCatch(
  state: FishingSessionState,
  world: WorldState,
): SimActionResult {
  const fishId: FishId = state.hookedFishId ?? 'brook_minnow';
  const perfect = state.perfectCatch;

  let quality: Quality = perfect ? 1 : 0;
  if (quality === 0) {
    const rng = createRng(
      hashSeed(
        world.seed,
        world.calendar.totalDay,
        Math.floor(world.calendar.minuteOfDay),
        state.castSeq,
        0x53544152,
      ),
    );
    const starOdds =
      0.15 +
      (state.isDeepCast ? 0.25 : 0) +
      (world.player.toolTiers.fishingRod >= 1 ? 0.25 : 0);
    if (rng.chance(starOdds)) {
      quality = 1;
    }
  }

  const dropX = Math.max(0, Math.round(state.bobberX - 0.5));
  const dropY = Math.max(0, Math.round(state.bobberZ - 0.5));
  const dropEvent = deliverDropToPlayer(world, dropX, dropY, fishId, 1, quality);
  world.totalFishCaught += 1;

  world.player.stamina = Math.max(0, world.player.stamina - FISHING_STAMINA_COST);

  state.phase = 'caught';
  state.phaseElapsed = 0;
  state.progress = 1;
  state.reelingHoldActive = false;
  state.caughtFishId = fishId;
  state.caughtQuality = quality;
  state.caughtPerfect = perfect;
  state.caughtSellPrice = getItemSellPrice(fishId, quality);

  return {
    changed: true,
    events: [
      {
        type: 'FISH_CAUGHT',
        zone: world.activeZone,
        fishId,
        quality,
        perfect,
      },
      dropEvent,
    ],
  };
}

export function completeFishingCatchNow(
  state: FishingSessionState,
  world: WorldState,
  forcePerfect?: boolean,
): SimActionResult {
  if (!state.hookedFishId) {
    state.hookedFishId = rollFishForConditions(world, state.isDeepCast, state.castSeq + 1).id;
  }
  if (state.zone === null) {
    state.zone = world.activeZone;
    const { px, py } = getPlayerCenter(world);
    state.originX = px;
    state.originZ = py;
    state.bobberX = px + 3.0;
    state.bobberZ = py;
  }
  if (forcePerfect !== undefined) {
    state.perfectCatch = forcePerfect;
  }
  return finalizeFishingCatch(state, world);
}

export function stepFishing(
  state: FishingSessionState,
  world: WorldState,
  dt: number,
  assist = false,
): SimActionResult {
  const safeDt = Math.max(0, dt);
  if (safeDt <= 0 || state.phase === 'idle' || state.phase === 'caught') {
    return { changed: false, events: [] };
  }

  const events: SimEvent[] = [];
  let changed = false;

  if (state.phase === 'charging') {
    state.phaseElapsed += safeDt;
    state.castPower += state.chargeDir * CAST_CHARGE_SPEED * safeDt;
    if (state.castPower >= 1) {
      state.castPower = 1;
      state.chargeDir = -1;
    } else if (state.castPower <= 0) {
      state.castPower = 0;
      state.chargeDir = 1;
    }
    return { changed: true, events };
  }

  if (state.phase === 'casting') {
    state.phaseElapsed += safeDt;
    if (state.phaseElapsed >= CAST_DURATION_SEC) {
      state.phase = 'waiting_bite';
      state.phaseElapsed = 0;
      const rng = createRng(
        hashSeed(
          world.seed,
          world.calendar.totalDay,
          Math.floor(world.calendar.minuteOfDay),
          state.castSeq,
          0x42495445,
        ),
      );
      state.biteWaitDuration = BITE_MIN_WAIT_SEC + rng.next() * (BITE_MAX_WAIT_SEC - BITE_MIN_WAIT_SEC);
      events.push({
        type: 'FISH_BOBBER_LANDED',
        zone: world.activeZone,
        x: state.bobberX,
        y: state.bobberZ,
      });
      changed = true;
    }
    return { changed, events };
  }

  if (state.phase === 'waiting_bite') {
    state.phaseElapsed += safeDt;
    if (state.phaseElapsed >= state.biteWaitDuration) {
      const fish = rollFishForConditions(world, state.isDeepCast, state.castSeq);
      state.hookedFishId = fish.id;
      state.phase = 'bite_alert';
      state.phaseElapsed = 0;
      state.biteWindowRemaining = assist ? FISHING_ASSIST_BITE_WINDOW_SEC : BITE_HOOK_WINDOW_SEC;
      events.push({
        type: 'FISH_BITE_ALERT',
        zone: world.activeZone,
        fishId: fish.id,
      });
      return { changed: true, events };
    }
    return { changed: false, events };
  }

  if (state.phase === 'bite_alert') {
    state.phaseElapsed += safeDt;
    state.biteWindowRemaining = Math.max(0, state.biteWindowRemaining - safeDt);
    if (state.biteWindowRemaining <= 0) {
      const missedId = state.hookedFishId ?? 'brook_minnow';
      state.phase = 'escaped';
      state.phaseElapsed = 0;
      state.escapeReason = 'missed_bite';
      events.push({
        type: 'FISH_ESCAPED',
        zone: world.activeZone,
        fishId: missedId,
        reason: 'missed_bite',
      });
      return { changed: true, events };
    }
    return { changed: true, events };
  }

  if (state.phase === 'reeling') {
    const maxSubDt = 0.02;
    let remaining = safeDt;
    while (remaining > 1e-6 && state.phase === 'reeling') {
      const subDt = Math.min(maxSubDt, remaining);
      remaining -= subDt;
      state.phaseElapsed += subDt;

      // Update player catch bar velocity and position
      const accel = state.reelingHoldActive ? BAR_ACCEL_UP : -BAR_GRAVITY;
      state.barVel += accel * subDt;
      state.barVel *= Math.exp(-2.1 * subDt);
      state.barVel = Math.max(-BAR_MAX_SPEED, Math.min(BAR_MAX_SPEED, state.barVel));
      state.barPos += state.barVel * subDt;

      const maxBarPos = 1 - state.barHeight;
      if (state.barPos <= 0) {
        state.barPos = 0;
        if (state.barVel < -0.14) {
          state.barVel = -state.barVel * BAR_BOTTOM_BOUNCE;
        } else {
          state.barVel = 0;
        }
      } else if (state.barPos >= maxBarPos) {
        state.barPos = maxBarPos;
        if (state.barVel > 0) {
          state.barVel = 0;
        }
      }

      // Update hooked fish movement
      stepFishMovement(state, world, subDt, assist);

      // Update tension progress and Perfect Catch status
      const inBar =
        state.fishPos + FISH_HITBOX_HALF >= state.barPos &&
        state.fishPos - FISH_HITBOX_HALF <= state.barPos + state.barHeight;
      if (inBar) {
        state.progress = Math.min(1, state.progress + REEL_GAIN_PER_SEC * subDt);
      } else if (state.outsideGraceRemaining > 0) {
        state.outsideGraceRemaining = Math.max(0, state.outsideGraceRemaining - subDt);
      } else {
        const drainPerSec = REEL_DRAIN_PER_SEC * (assist ? FISHING_ASSIST_DRAIN_SCALE : 1);
        state.progress = Math.max(0, state.progress - drainPerSec * subDt);
        state.perfectCatch = false;
      }

      if (state.progress >= 1) {
        const catchRes = finalizeFishingCatch(state, world);
        events.push(...catchRes.events);
        return { changed: true, events };
      }
      if (state.progress <= 0) {
        const escapedId = state.hookedFishId ?? 'brook_minnow';
        state.phase = 'escaped';
        state.phaseElapsed = 0;
        state.reelingHoldActive = false;
        state.escapeReason = 'lost_tension';
        events.push({
          type: 'FISH_ESCAPED',
          zone: world.activeZone,
          fishId: escapedId,
          reason: 'lost_tension',
        });
        return { changed: true, events };
      }
    }
    return { changed: true, events };
  }

  if (state.phase === 'escaped') {
    state.phaseElapsed += safeDt;
    if (state.phaseElapsed >= 0.9) {
      state.phase = 'idle';
      state.phaseElapsed = 0;
      state.escapeReason = null;
      return { changed: true, events };
    }
  }

  return { changed, events };
}

export function cancelFishing(state: FishingSessionState, world?: WorldState): SimActionResult {
  if (state.phase === 'idle') {
    return { changed: false, events: [] };
  }
  const prevPhase = state.phase;
  const prevFish = state.hookedFishId;
  state.phase = 'idle';
  state.phaseElapsed = 0;
  state.reelingHoldActive = false;
  state.hookedFishId = null;
  state.caughtFishId = null;
  state.escapeReason = null;

  const events: SimEvent[] = [];
  if (
    world &&
    prevFish &&
    (prevPhase === 'bite_alert' || prevPhase === 'reeling')
  ) {
    events.push({
      type: 'FISH_ESCAPED',
      zone: world.activeZone,
      fishId: prevFish,
      reason: 'cancelled',
    });
  }
  return { changed: true, events };
}

export function dismissFishingResult(state: FishingSessionState): void {
  if (state.phase === 'caught' || state.phase === 'escaped') {
    state.phase = 'idle';
    state.phaseElapsed = 0;
    state.hookedFishId = null;
    state.caughtFishId = null;
    state.escapeReason = null;
  }
}

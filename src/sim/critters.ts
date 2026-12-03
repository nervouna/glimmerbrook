import {
  type CritterId,
  getCritterDef,
  getEligibleCritters,
} from '../content/critters';
import { getItemDef } from '../content/items';
import { getBuffStarChanceBonus } from './buffs';
import type { SimActionResult, SimEvent } from './events';
import { BASE_STAR_CHANCE } from './farming';
import { ensureZone, getActiveZone, isBlockedByProp } from './grid';
import { deliverDropToPlayer, getSelectedItem } from './inventory';
import { createRng, hashSeed } from './rng';
import type { Quality, WorldState, ZoneId } from './state';

export type CritterRuntimeState = 'idle' | 'alert' | 'fleeing' | 'caught';
export type CritterTimeWindow = 'morning' | 'afternoon' | 'dusk' | 'night';

export interface WorldCritterInstance {
  id: string;
  critterId: CritterId;
  zone: ZoneId;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  state: CritterRuntimeState;
  phase: number;
  alertProgress: number;
  facingAngle: number;
  fleeElapsed?: number;
}

export const CRITTER_STEALTH_STAR_BONUS = 0.25;
export const CRITTER_STROLL_SPOOK_RADIUS = 0.7;
export const CRITTER_SWEEP_TARGET_RADIUS = 1.75;
export const CRITTER_SWEEP_PLAYER_RADIUS = 2.6;
export const CRITTER_FLEE_DURATION_SEC = 0.8;

const ZONE_HASH_SALT: Record<ZoneId, number> = {
  homestead: 11,
  square: 23,
  riverbank: 37,
  quarry: 53,
  farmhouse: 71,
  cavern: 89,
};

const WINDOW_HASH_SALT: Record<CritterTimeWindow, number> = {
  morning: 101,
  afternoon: 211,
  dusk: 307,
  night: 401,
};

export function getCritterTimeWindow(minuteOfDay: number): CritterTimeWindow {
  if (minuteOfDay < 660) {
    return 'morning';
  }
  if (minuteOfDay < 1110) {
    return 'afternoon';
  }
  if (minuteOfDay < 1170) {
    return 'dusk';
  }
  return 'night';
}

function hashCritterId(id: string): number {
  let acc = 0;
  for (let i = 0; i < id.length; i += 1) {
    acc = (acc * 31 + id.charCodeAt(i)) | 0;
  }
  return acc >>> 0;
}

export function spawnCrittersForZone(
  world: WorldState,
  zoneId: ZoneId,
  maxCount?: number,
): WorldCritterInstance[] {
  if (zoneId === 'farmhouse' || zoneId === 'cavern') {
    return [];
  }

  const eligible = getEligibleCritters({
    season: world.calendar.season,
    minuteOfDay: world.calendar.minuteOfDay,
    weather: world.weather,
    zone: zoneId,
  });
  if (eligible.length === 0) {
    return [];
  }

  const zone = ensureZone(world, zoneId);
  const candidates: Array<{ tx: number; ty: number }> = [];

  for (let ty = 1; ty < zone.height - 1; ty += 1) {
    for (let tx = 1; tx < zone.width - 1; tx += 1) {
      const tile = zone.tiles[ty * zone.width + tx];
      if (!tile) continue;
      if (tile.ground === 'water' || tile.ground === 'bridge') continue;
      const validGround =
        tile.ground === 'grass' ||
        tile.ground === 'dirt' ||
        (zoneId === 'quarry' && tile.ground === 'stone');
      if (!validGround) continue;
      if (tile.obstacle || tile.placeable || tile.crop || tile.tilled) continue;
      if (isBlockedByProp(zone, tx, ty)) continue;
      const onPortal = zone.portals.some(
        (portal) =>
          tx >= portal.x &&
          tx < portal.x + portal.width &&
          ty >= portal.y &&
          ty < portal.y + portal.height,
      );
      if (onPortal) continue;
      candidates.push({ tx, ty });
    }
  }

  if (candidates.length === 0) {
    return [];
  }

  const timeWindow = getCritterTimeWindow(world.calendar.minuteOfDay);
  const rng = createRng(
    hashSeed(
      world.seed,
      world.calendar.totalDay,
      ZONE_HASH_SALT[zoneId],
      WINDOW_HASH_SALT[timeWindow],
      0x43525452,
    ),
  );

  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const swapIdx = rng.nextInt(0, i);
    const tmp = candidates[i]!;
    candidates[i] = candidates[swapIdx]!;
    candidates[swapIdx] = tmp;
  }

  const targetCount =
    maxCount !== undefined ? Math.max(0, Math.floor(maxCount)) : 5 + rng.nextInt(0, 2);
  if (targetCount === 0) {
    return [];
  }

  const chosen: Array<{ tx: number; ty: number }> = [];
  for (const cand of candidates) {
    if (chosen.length >= targetCount) break;
    const tooClose = chosen.some(
      (prev) => Math.hypot(prev.tx - cand.tx, prev.ty - cand.ty) < 2.2,
    );
    if (!tooClose) {
      chosen.push(cand);
    }
  }
  if (chosen.length < targetCount) {
    for (const cand of candidates) {
      if (chosen.length >= targetCount) break;
      if (!chosen.some((prev) => prev.tx === cand.tx && prev.ty === cand.ty)) {
        chosen.push(cand);
      }
    }
  }

  const shuffledSpecies = [...eligible];
  for (let i = shuffledSpecies.length - 1; i > 0; i -= 1) {
    const swapIdx = rng.nextInt(0, i);
    const tmp = shuffledSpecies[i]!;
    shuffledSpecies[i] = shuffledSpecies[swapIdx]!;
    shuffledSpecies[swapIdx] = tmp;
  }

  return chosen.map((spot, idx) => {
    const species =
      idx < shuffledSpecies.length ? shuffledSpecies[idx]! : rng.pick(shuffledSpecies);
    const homeX = spot.tx + 0.5 + (rng.next() - 0.5) * 0.2;
    const homeY = spot.ty + 0.5 + (rng.next() - 0.5) * 0.2;
    return {
      id: `critter_${zoneId}_${timeWindow}_${idx}_${species.id}`,
      critterId: species.id,
      zone: zoneId,
      x: homeX,
      y: homeY,
      homeX,
      homeY,
      state: 'idle',
      phase: rng.next() * Math.PI * 2,
      alertProgress: 0,
      facingAngle: rng.next() * Math.PI * 2,
    };
  });
}

function getMovementWanderParams(movement: string): {
  radiusX: number;
  radiusY: number;
  freq: number;
} {
  switch (movement) {
    case 'flutterer':
      return { radiusX: 0.34, radiusY: 0.26, freq: 1.55 };
    case 'hoverer':
      return { radiusX: 0.28, radiusY: 0.22, freq: 1.2 };
    case 'crawler':
      return { radiusX: 0.2, radiusY: 0.14, freq: 0.65 };
    case 'perched':
    default:
      return { radiusX: 0.04, radiusY: 0.04, freq: 0.45 };
  }
}

export function stepCritters(
  critters: WorldCritterInstance[],
  playerX: number,
  playerY: number,
  playerSpeed: number,
  playerStrolling: boolean,
  dtSec: number,
): SimEvent[] {
  const safeDt = Math.max(0, dtSec);
  const events: SimEvent[] = [];

  for (let i = critters.length - 1; i >= 0; i -= 1) {
    const c = critters[i]!;
    if (c.state === 'caught') {
      continue;
    }

    if (c.state === 'fleeing') {
      c.fleeElapsed = (c.fleeElapsed ?? 0) + safeDt;
      c.phase += safeDt * 16;
      c.x += Math.cos(c.facingAngle) * 2.4 * safeDt;
      c.y += Math.sin(c.facingAngle) * 2.4 * safeDt;
      if (c.fleeElapsed >= CRITTER_FLEE_DURATION_SEC) {
        critters.splice(i, 1);
      }
      continue;
    }

    const def = getCritterDef(c.critterId);
    if (!def) {
      continue;
    }

    const { radiusX, radiusY, freq } = getMovementWanderParams(def.movement);
    const prevX = c.x;
    const prevY = c.y;
    c.phase += safeDt * freq;
    c.x = c.homeX + Math.sin(c.phase) * radiusX;
    c.y = c.homeY + Math.sin(c.phase * 0.72 + 0.8) * radiusY;
    const dx = c.x - prevX;
    const dy = c.y - prevY;
    if (Math.hypot(dx, dy) > 1e-5) {
      c.facingAngle = Math.atan2(dy, dx);
    }

    const dist = Math.hypot(c.x - playerX, c.y - playerY);
    const runningNearby = !playerStrolling && playerSpeed > 1.8 && dist <= def.spookRadius;
    const steppedDirectlyOnTop = playerStrolling && playerSpeed > 0.25 && dist <= CRITTER_STROLL_SPOOK_RADIUS;

    if (runningNearby) {
      const proximity = 1 + Math.max(0, (def.spookRadius - dist) / def.spookRadius);
      c.alertProgress = Math.min(1, c.alertProgress + def.alertRate * proximity * safeDt);
      if (c.alertProgress >= 1) {
        c.state = 'fleeing';
        c.fleeElapsed = 0;
        c.facingAngle = Math.atan2(c.y - playerY, c.x - playerX);
        events.push({
          type: 'CRITTER_SPOOKED',
          zone: c.zone,
          critterId: c.critterId,
          x: Math.floor(c.x),
          y: Math.floor(c.y),
        });
      } else {
        c.state = 'alert';
      }
    } else if (steppedDirectlyOnTop) {
      c.alertProgress = Math.min(1, c.alertProgress + def.alertRate * 0.6 * safeDt);
      if (c.alertProgress >= 1) {
        c.state = 'fleeing';
        c.fleeElapsed = 0;
        c.facingAngle = Math.atan2(c.y - playerY, c.x - playerX);
        events.push({
          type: 'CRITTER_SPOOKED',
          zone: c.zone,
          critterId: c.critterId,
          x: Math.floor(c.x),
          y: Math.floor(c.y),
        });
      } else {
        c.state = 'alert';
      }
    } else {
      c.alertProgress = Math.max(0, c.alertProgress - 0.75 * safeDt);
      c.state = c.alertProgress > 0.1 ? 'alert' : 'idle';
    }
  }

  return events;
}

export function attemptCatchCritter(
  world: WorldState,
  critters: WorldCritterInstance[],
  targetX: number,
  targetY: number,
  playerStrolling: boolean,
): SimActionResult {
  const selected = getSelectedItem(world.player);
  const itemDef = selected ? getItemDef(selected.itemId) : undefined;
  if (!itemDef || itemDef.category !== 'tool' || itemDef.toolKind !== 'bug_net') {
    return { changed: false, events: [] };
  }

  const zone = getActiveZone(world);
  if (zone.id === 'farmhouse') {
    return { changed: false, events: [], toastKey: 'toasts.cannotUseIndoors' };
  }

  const swingEvent: SimEvent = {
    type: 'TOOL_SWUNG',
    toolId: itemDef.id,
    zone: zone.id,
    x: Math.floor(targetX),
    y: Math.floor(targetY),
    tier: 0,
  };

  const px = world.player.subX !== undefined ? world.player.subX : world.player.x + 0.5;
  const py = world.player.subY !== undefined ? world.player.subY : world.player.y + 0.5;

  let bestCritter: WorldCritterInstance | null = null;
  let bestTargetDist = Infinity;
  for (const critter of critters) {
    if (critter.zone !== zone.id) continue;
    if (critter.state === 'fleeing' || critter.state === 'caught') continue;
    const distTarget = Math.hypot(critter.x - targetX, critter.y - targetY);
    if (distTarget > CRITTER_SWEEP_TARGET_RADIUS) continue;
    const distPlayer = Math.hypot(critter.x - px, critter.y - py);
    if (distPlayer > CRITTER_SWEEP_PLAYER_RADIUS) continue;
    if (distTarget < bestTargetDist) {
      bestTargetDist = distTarget;
      bestCritter = critter;
    }
  }

  if (!bestCritter) {
    return {
      changed: false,
      events: [swingEvent],
    };
  }

  bestCritter.state = 'caught';

  const starChance = Math.min(
    1,
    BASE_STAR_CHANCE +
      (playerStrolling ? CRITTER_STEALTH_STAR_BONUS : 0) +
      getBuffStarChanceBonus(world),
  );
  const starRng = createRng(
    hashSeed(
      world.seed,
      world.calendar.totalDay,
      Math.trunc(bestCritter.x * 100),
      Math.trunc(bestCritter.y * 100),
      hashCritterId(bestCritter.id),
      world.totalCrittersCaught,
      0x43524954,
    ),
  );
  const quality: Quality = starRng.chance(starChance) ? 1 : 0;

  world.totalCrittersCaught += 1;
  const catchX = Math.floor(bestCritter.x);
  const catchY = Math.floor(bestCritter.y);
  const dropEvent = deliverDropToPlayer(
    world,
    catchX,
    catchY,
    bestCritter.critterId,
    1,
    quality,
  );

  return {
    changed: true,
    events: [
      swingEvent,
      {
        type: 'CRITTER_CAUGHT',
        zone: zone.id,
        critterId: bestCritter.critterId,
        quality,
        x: catchX,
        y: catchY,
      },
      dropEvent,
    ],
  };
}

import {
  type StairRunSpec,
  ZONE_STAIR_RUNS,
  findStairRunAt,
  getTile,
  isElevationTransitionAllowed,
  isStairTile,
  isTilePassableFrom,
} from '../sim/grid';
import type { ZoneState } from '../sim/state';

export type { StairRunSpec };
export {
  ZONE_STAIR_RUNS,
  findStairRunAt,
  isStairTile,
  isElevationTransitionAllowed,
  isTilePassableFrom,
};

export const ELEVATION_HEIGHT = 0.75;
export const PORCH_HEIGHT = 0.125;
export const PLAYER_COLLISION_RADIUS = 0.26;
export const INTERACTION_RANGE_TILES = 2.2;
export const CORNER_ASSIST_REACH = 0.48;
export const CORNER_ASSIST_STEP = 0.06;
export const CORNER_ASSIST_SLIDE_RATIO = 0.95;

const AXIS_CLAMP_ITERATIONS = 8;
const CORNER_PROBE_MIN_FORWARD = 0.12;
const BLOCKED_AXIS_EPSILON = 1e-4;
const MOVEMENT_EPSILON = 1e-6;

export function canOccupyPosition(
  zone: ZoneState,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  radius = PLAYER_COLLISION_RADIUS,
): boolean {
  if (
    toX - radius < 0 ||
    toX + radius > zone.width ||
    toZ - radius < 0 ||
    toZ + radius > zone.height
  ) {
    return false;
  }

  const fromTx = Math.floor(fromX);
  const fromTy = Math.floor(fromZ);
  const centerTx = Math.floor(toX);
  const centerTy = Math.floor(toZ);

  if (!isTilePassableFrom(zone, fromTx, fromTy, centerTx, centerTy)) {
    return false;
  }

  const minTx = Math.floor(toX - radius);
  const maxTx = Math.floor(toX + radius - 1e-6);
  const minTy = Math.floor(toZ - radius);
  const maxTy = Math.floor(toZ + radius - 1e-6);

  for (let ty = minTy; ty <= maxTy; ty += 1) {
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      const closestX = Math.max(tx, Math.min(toX, tx + 1));
      const closestZ = Math.max(ty, Math.min(toZ, ty + 1));
      const distSq = (toX - closestX) * (toX - closestX) + (toZ - closestZ) * (toZ - closestZ);
      if (distSq < radius * radius) {
        if (!isTilePassableFrom(zone, fromTx, fromTy, tx, ty)) {
          return false;
        }
      }
    }
  }

  return true;
}

function clampAxisStep(
  zone: ZoneState,
  originX: number,
  originZ: number,
  curX: number,
  curZ: number,
  axis: 'x' | 'z',
  delta: number,
  radius: number,
): number {
  if (Math.abs(delta) <= MOVEMENT_EPSILON) {
    return 0;
  }

  const isStepSafe = (fraction: number): boolean => {
    const nx = axis === 'x' ? curX + delta * fraction : curX;
    const nz = axis === 'z' ? curZ + delta * fraction : curZ;
    return (
      canOccupyPosition(zone, curX, curZ, nx, nz, radius) &&
      canOccupyPosition(zone, originX, originZ, nx, nz, radius)
    );
  };

  if (isStepSafe(1)) {
    return delta;
  }

  let lo = 0;
  let hi = 1;
  for (let i = 0; i < AXIS_CLAMP_ITERATIONS; i += 1) {
    const mid = (lo + hi) * 0.5;
    if (isStepSafe(mid)) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return delta * lo;
}

function probeDirectionOffset(
  zone: ZoneState,
  curX: number,
  curZ: number,
  blockedAxis: 'x' | 'z',
  probeForward: number,
  dir: 1 | -1,
  radius: number,
): number | null {
  let prevX = curX;
  let prevZ = curZ;

  for (let step = 1; ; step += 1) {
    const offset = step * CORNER_ASSIST_STEP;
    if (offset > CORNER_ASSIST_REACH + MOVEMENT_EPSILON) {
      break;
    }
    const clampedOffset = Math.min(offset, CORNER_ASSIST_REACH);
    const latX = blockedAxis === 'x' ? curX : curX + dir * clampedOffset;
    const latZ = blockedAxis === 'x' ? curZ + dir * clampedOffset : curZ;

    if (!canOccupyPosition(zone, prevX, prevZ, latX, latZ, radius)) {
      return null;
    }
    prevX = latX;
    prevZ = latZ;

    const fwdX = blockedAxis === 'x' ? latX + probeForward : latX;
    const fwdZ = blockedAxis === 'z' ? latZ + probeForward : latZ;
    if (canOccupyPosition(zone, latX, latZ, fwdX, fwdZ, radius)) {
      return clampedOffset;
    }
  }

  return null;
}

function selectCornerEscape(
  zone: ZoneState,
  curX: number,
  curZ: number,
  blockedAxis: 'x' | 'z',
  intendedAxisStep: number,
  perpInput: number,
  radius: number,
): { dir: 1 | -1; requiredOffset: number } | null {
  const probeForward =
    Math.sign(intendedAxisStep) * Math.max(Math.abs(intendedAxisStep), CORNER_PROBE_MIN_FORWARD);

  const posOffset = probeDirectionOffset(zone, curX, curZ, blockedAxis, probeForward, 1, radius);
  const negOffset = probeDirectionOffset(zone, curX, curZ, blockedAxis, probeForward, -1, radius);

  if (posOffset === null && negOffset === null) {
    return null;
  }
  if (posOffset !== null && negOffset === null) {
    return { dir: 1, requiredOffset: posOffset };
  }
  if (negOffset !== null && posOffset === null) {
    return { dir: -1, requiredOffset: negOffset };
  }

  if (posOffset! + MOVEMENT_EPSILON < negOffset!) {
    return { dir: 1, requiredOffset: posOffset! };
  }
  if (negOffset! + MOVEMENT_EPSILON < posOffset!) {
    return { dir: -1, requiredOffset: negOffset! };
  }

  if (Math.abs(perpInput) > MOVEMENT_EPSILON) {
    const dir: 1 | -1 = perpInput > 0 ? 1 : -1;
    return { dir, requiredOffset: dir > 0 ? posOffset! : negOffset! };
  }
  return null;
}

function applyCornerAssist(
  zone: ZoneState,
  originX: number,
  originZ: number,
  curX: number,
  curZ: number,
  blockedAxis: 'x' | 'z',
  intendedAxisStep: number,
  remainingAxis: number,
  perpInput: number,
  maxDisp: number,
  radius: number,
): { x: number; z: number; assisted: boolean } {
  const escape = selectCornerEscape(
    zone,
    curX,
    curZ,
    blockedAxis,
    intendedAxisStep,
    perpInput,
    radius,
  );
  if (!escape) {
    return { x: curX, z: curZ, assisted: false };
  }

  const perpAxis: 'x' | 'z' = blockedAxis === 'x' ? 'z' : 'x';
  const dispBlocked = blockedAxis === 'x' ? curX - originX : curZ - originZ;
  const dispPerp = perpAxis === 'x' ? curX - originX : curZ - originZ;
  const maxPerpAbs = Math.sqrt(Math.max(0, maxDisp * maxDisp - dispBlocked * dispBlocked));
  const budgetLateral = Math.max(0, maxPerpAbs - escape.dir * dispPerp);
  const desiredLateral = Math.min(
    escape.requiredOffset,
    Math.abs(remainingAxis) * CORNER_ASSIST_SLIDE_RATIO,
    budgetLateral,
  );

  const lateralDelta = clampAxisStep(
    zone,
    originX,
    originZ,
    curX,
    curZ,
    perpAxis,
    escape.dir * desiredLateral,
    radius,
  );
  if (Math.abs(lateralDelta) <= MOVEMENT_EPSILON) {
    return { x: curX, z: curZ, assisted: false };
  }

  let nextX = perpAxis === 'x' ? curX + lateralDelta : curX;
  let nextZ = perpAxis === 'z' ? curZ + lateralDelta : curZ;

  const newDispPerp = perpAxis === 'x' ? nextX - originX : nextZ - originZ;
  const maxBlockedAbs = Math.sqrt(Math.max(0, maxDisp * maxDisp - newDispPerp * newDispPerp));
  const forwardSign = Math.sign(remainingAxis);
  const budgetForward = Math.max(0, maxBlockedAbs - forwardSign * dispBlocked);
  const retryForward = forwardSign * Math.min(Math.abs(remainingAxis), budgetForward);

  const forwardDelta = clampAxisStep(
    zone,
    originX,
    originZ,
    nextX,
    nextZ,
    blockedAxis,
    retryForward,
    radius,
  );
  if (blockedAxis === 'x') {
    nextX += forwardDelta;
  } else {
    nextZ += forwardDelta;
  }

  return { x: nextX, z: nextZ, assisted: true };
}

export function movePlayerWithCollision(
  zone: ZoneState,
  posX: number,
  posZ: number,
  dx: number,
  dz: number,
  radius = PLAYER_COLLISION_RADIUS,
): { x: number; z: number; moved: boolean } {
  if (dx === 0 && dz === 0) {
    return { x: posX, z: posZ, moved: false };
  }

  const fullX = posX + dx;
  const fullZ = posZ + dz;
  if (canOccupyPosition(zone, posX, posZ, fullX, fullZ, radius)) {
    const moved = Math.abs(dx) > MOVEMENT_EPSILON || Math.abs(dz) > MOVEMENT_EPSILON;
    return { x: fullX, z: fullZ, moved };
  }

  let nextX = posX;
  let nextZ = posZ;

  if (Math.abs(dx) >= Math.abs(dz)) {
    nextX += clampAxisStep(zone, posX, posZ, nextX, nextZ, 'x', dx, radius);
    nextZ += clampAxisStep(zone, posX, posZ, nextX, nextZ, 'z', dz, radius);
  } else {
    nextZ += clampAxisStep(zone, posX, posZ, nextX, nextZ, 'z', dz, radius);
    nextX += clampAxisStep(zone, posX, posZ, nextX, nextZ, 'x', dx, radius);
  }

  const remX = dx - (nextX - posX);
  const remZ = dz - (nextZ - posZ);
  const tryAssistX = Math.abs(remX) > BLOCKED_AXIS_EPSILON;
  const tryAssistZ = Math.abs(remZ) > BLOCKED_AXIS_EPSILON;

  if (tryAssistX || tryAssistZ) {
    const maxDisp = Math.hypot(dx, dz);
    const axes: Array<'x' | 'z'> = [];
    if (tryAssistX && tryAssistZ) {
      const firstAxis: 'x' | 'z' = Math.abs(remX) >= Math.abs(remZ) ? 'x' : 'z';
      axes.push(firstAxis, firstAxis === 'x' ? 'z' : 'x');
    } else if (tryAssistX) {
      axes.push('x');
    } else {
      axes.push('z');
    }

    for (const axis of axes) {
      const result = applyCornerAssist(
        zone,
        posX,
        posZ,
        nextX,
        nextZ,
        axis,
        axis === 'x' ? dx : dz,
        axis === 'x' ? remX : remZ,
        axis === 'x' ? dz : dx,
        maxDisp,
        radius,
      );
      if (result.assisted) {
        nextX = result.x;
        nextZ = result.z;
        break;
      }
    }
  }

  const moved =
    Math.abs(nextX - posX) > MOVEMENT_EPSILON || Math.abs(nextZ - posZ) > MOVEMENT_EPSILON;
  return { x: nextX, z: nextZ, moved };
}

export function samplePlayerGroundY(zone: ZoneState, x: number, z: number): number {
  const tx = Math.max(0, Math.min(zone.width - 1, Math.floor(x)));
  const ty = Math.max(0, Math.min(zone.height - 1, Math.floor(z)));
  const tile = getTile(zone, tx, ty);
  if (!tile) {
    return 0;
  }
  const stairRun = findStairRunAt(zone, tx, ty);
  if (stairRun) {
    const progress = Math.max(0, Math.min(1, stairRun.stairY + 1 - z));
    return progress * ELEVATION_HEIGHT;
  }
  if (tile.ground === 'wood' && tile.elevation === 0) {
    return PORCH_HEIGHT;
  }
  return tile.elevation * ELEVATION_HEIGHT;
}

export function computeHoverTileInRange(
  playerX: number,
  playerZ: number,
  tileX: number,
  tileY: number,
  maxRange = INTERACTION_RANGE_TILES,
): boolean {
  const centerX = tileX + 0.5;
  const centerZ = tileY + 0.5;
  return Math.hypot(centerX - playerX, centerZ - playerZ) <= maxRange;
}

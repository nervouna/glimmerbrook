import { getTile, isInBounds, isWalkable } from '../sim/grid';
import type { ZoneState } from '../sim/state';

export const ELEVATION_HEIGHT = 0.75;
export const PORCH_HEIGHT = 0.125;
export const PLAYER_COLLISION_RADIUS = 0.26;
export const INTERACTION_RANGE_TILES = 2.2;

const NW_STAIR_X_MIN = 7;
const NW_STAIR_X_MAX = 8;
const NW_STAIR_TILE_Y = 8;
const NW_BLUFF_LANDING_Y = 7;

export function isStairTile(zone: ZoneState, tx: number, ty: number): boolean {
  return (
    zone.id === 'homestead' &&
    ty === NW_STAIR_TILE_Y &&
    tx >= NW_STAIR_X_MIN &&
    tx <= NW_STAIR_X_MAX
  );
}

export function isElevationTransitionAllowed(
  zone: ZoneState,
  fromTx: number,
  fromTy: number,
  toTx: number,
  toTy: number,
): boolean {
  const fromTile = getTile(zone, fromTx, fromTy);
  const toTile = getTile(zone, toTx, toTy);
  if (!fromTile || !toTile) {
    return false;
  }
  if (fromTile.elevation === toTile.elevation) {
    return true;
  }
  if (zone.id !== 'homestead') {
    return false;
  }
  const fromIsStair = isStairTile(zone, fromTx, fromTy);
  const toIsStair = isStairTile(zone, toTx, toTy);
  const fromIsLanding =
    fromTy === NW_BLUFF_LANDING_Y && fromTx >= NW_STAIR_X_MIN && fromTx <= NW_STAIR_X_MAX;
  const toIsLanding =
    toTy === NW_BLUFF_LANDING_Y && toTx >= NW_STAIR_X_MIN && toTx <= NW_STAIR_X_MAX;

  return (fromIsStair && toIsLanding) || (toIsStair && fromIsLanding);
}

export function isTilePassableFrom(
  zone: ZoneState,
  fromTx: number,
  fromTy: number,
  toTx: number,
  toTy: number,
): boolean {
  if (!isInBounds(zone, toTx, toTy)) {
    return false;
  }
  if (!isWalkable(zone, toTx, toTy)) {
    return false;
  }
  return isElevationTransitionAllowed(zone, fromTx, fromTy, toTx, toTy);
}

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

export function movePlayerWithCollision(
  zone: ZoneState,
  posX: number,
  posZ: number,
  dx: number,
  dz: number,
  radius = PLAYER_COLLISION_RADIUS,
): { x: number; z: number; moved: boolean } {
  let nextX = posX;
  let nextZ = posZ;

  if (dx !== 0 && canOccupyPosition(zone, nextX, nextZ, nextX + dx, nextZ, radius)) {
    nextX += dx;
  }
  if (dz !== 0 && canOccupyPosition(zone, nextX, nextZ, nextX, nextZ + dz, radius)) {
    nextZ += dz;
  }

  const moved = Math.abs(nextX - posX) > 1e-6 || Math.abs(nextZ - posZ) > 1e-6;
  return { x: nextX, z: nextZ, moved };
}

export function samplePlayerGroundY(zone: ZoneState, x: number, z: number): number {
  const tx = Math.max(0, Math.min(zone.width - 1, Math.floor(x)));
  const ty = Math.max(0, Math.min(zone.height - 1, Math.floor(z)));
  const tile = getTile(zone, tx, ty);
  if (!tile) {
    return 0;
  }
  if (isStairTile(zone, tx, ty)) {
    const progress = Math.max(0, Math.min(1, NW_STAIR_TILE_Y + 1 - z));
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

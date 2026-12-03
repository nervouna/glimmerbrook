import { describe, expect, it } from 'vitest';
import {
  CORNER_ASSIST_REACH,
  CORNER_ASSIST_SLIDE_RATIO,
  CORNER_ASSIST_STEP,
  PLAYER_COLLISION_RADIUS,
  canOccupyPosition,
  movePlayerWithCollision,
  samplePlayerGroundY,
} from '../game/collision';
import { createInitialWorldState, ensureZone, getTile } from '../sim/grid';
import type { TileState, ZoneState } from '../sim/state';

interface TraversalStepResult {
  x: number;
  z: number;
  frames: number;
}

function simulateTraversal(
  zone: ZoneState,
  startX: number,
  startZ: number,
  dx: number,
  dz: number,
  maxFrames: number,
  stopWhen?: (x: number, z: number) => boolean,
): TraversalStepResult {
  let x = startX;
  let z = startZ;
  const maxStepDist = Math.hypot(dx, dz) + 1e-6;

  expect(canOccupyPosition(zone, x, z, x, z, PLAYER_COLLISION_RADIUS)).toBe(true);

  let frames = 0;
  for (let i = 0; i < maxFrames; i += 1) {
    frames += 1;
    const prevX = x;
    const prevZ = z;
    const res = movePlayerWithCollision(zone, prevX, prevZ, dx, dz, PLAYER_COLLISION_RADIUS);
    const disp = Math.hypot(res.x - prevX, res.z - prevZ);

    expect(disp).toBeLessThanOrEqual(maxStepDist);
    expect(canOccupyPosition(zone, prevX, prevZ, res.x, res.z, PLAYER_COLLISION_RADIUS)).toBe(
      true,
    );
    expect(canOccupyPosition(zone, res.x, res.z, res.x, res.z, PLAYER_COLLISION_RADIUS)).toBe(
      true,
    );

    const tile = getTile(zone, Math.floor(res.x), Math.floor(res.z));
    expect(tile).toBeDefined();
    expect(tile!.ground).not.toBe('water');

    x = res.x;
    z = res.z;
    if (stopWhen?.(x, z)) {
      break;
    }
  }

  return { x, z, frames };
}

describe('narrow-terrain collision sliding & corner-assist', () => {
  it('exports tuned corner-assist constants', () => {
    expect(CORNER_ASSIST_REACH).toBeCloseTo(0.48, 5);
    expect(CORNER_ASSIST_STEP).toBeCloseTo(0.06, 5);
    expect(CORNER_ASSIST_SLIDE_RATIO).toBeCloseTo(0.95, 5);
  });

  it('clamps partial axis steps cleanly to exact collision margin', () => {
    const world = createInitialWorldState(1024);
    const homestead = world.zones.homestead;

    const res = movePlayerWithCollision(homestead, 28.5, 16.70, 0, 0.12, PLAYER_COLLISION_RADIUS);
    expect(res.moved).toBe(true);
    expect(res.x).toBe(28.5);
    expect(res.z).toBeGreaterThan(16.73);
    expect(res.z).toBeLessThanOrEqual(17 - PLAYER_COLLISION_RADIUS + 1e-6);
  });

  it('crosses Riverbank stepping-stones bridge cleanly from west and east when off-center', () => {
    const world = createInitialWorldState(1024);
    const riverbank = ensureZone(world, 'riverbank');
    const step = 0.08;

    for (const startZ of [18.12, 18.88]) {
      const eastbound = simulateTraversal(
        riverbank,
        10.6,
        startZ,
        step,
        0,
        200,
        (x) => x >= 20.5,
      );
      expect(eastbound.x).toBeGreaterThanOrEqual(20.5);
      expect(eastbound.z).toBeGreaterThanOrEqual(18 + PLAYER_COLLISION_RADIUS - 1e-4);
      expect(eastbound.z).toBeLessThanOrEqual(19 - PLAYER_COLLISION_RADIUS + 1e-4);
    }

    for (const startZ of [18.12, 18.88]) {
      const westbound = simulateTraversal(
        riverbank,
        20.4,
        startZ,
        -step,
        0,
        200,
        (x) => x <= 10.5,
      );
      expect(westbound.x).toBeLessThanOrEqual(10.5);
      expect(westbound.z).toBeGreaterThanOrEqual(18 + PLAYER_COLLISION_RADIUS - 1e-4);
      expect(westbound.z).toBeLessThanOrEqual(19 - PLAYER_COLLISION_RADIUS + 1e-4);
    }
  });

  it('slides smoothly across Riverbank bridge under slightly angled and 45-degree diagonal movement', () => {
    const world = createInitialWorldState(1024);
    const riverbank = ensureZone(world, 'riverbank');

    const slightDx = 0.08;
    for (const startX of [12.6, 15.0]) {
      for (const sign of [-1, 1] as const) {
        const res = simulateTraversal(
          riverbank,
          startX,
          18.5,
          slightDx,
          sign * 0.35 * slightDx,
          180,
          (x) => x >= 19.5,
        );
        expect(res.x).toBeGreaterThanOrEqual(19.5);
      }
    }

    const mouthNorthOutward = simulateTraversal(
      riverbank,
      12.74,
      18.18,
      slightDx,
      -0.35 * slightDx,
      180,
      (x) => x >= 19.5,
    );
    expect(mouthNorthOutward.x).toBeGreaterThanOrEqual(19.5);

    const mouthSouthOutward = simulateTraversal(
      riverbank,
      11.74,
      18.82,
      slightDx,
      0.35 * slightDx,
      180,
      (x) => x >= 19.5,
    );
    expect(mouthSouthOutward.x).toBeGreaterThanOrEqual(19.5);

    const diagStep = 0.06;
    for (const startX of [12.8, 14.5]) {
      const dDir = simulateTraversal(
        riverbank,
        startX,
        18.5,
        diagStep,
        -diagStep,
        180,
        (x) => x >= 19.5,
      );
      expect(dDir.x).toBeGreaterThanOrEqual(19.5);

      const sDir = simulateTraversal(
        riverbank,
        startX,
        18.5,
        diagStep,
        diagStep,
        180,
        (x) => x >= 19.5,
      );
      expect(sDir.x).toBeGreaterThanOrEqual(19.5);
    }
  });

  it('deflects smoothly around an off-center 1x1 obstacle corner and slides along dominant Z axis', () => {
    const tiles: TileState[] = Array.from({ length: 10 * 10 }, () => ({
      ground: 'grass',
      elevation: 0,
      tilled: false,
      watered: false,
    }));
    tiles[5 * 10 + 5] = {
      ground: 'grass',
      elevation: 0,
      tilled: false,
      watered: false,
      obstacle: { kind: 'tree', hp: 4 },
    };
    const arena: ZoneState = {
      id: 'homestead',
      width: 10,
      height: 10,
      tiles,
      props: [],
      portals: [],
    };

    const northGraze = simulateTraversal(arena, 4.5, 5.1, 0.08, 0, 50, (x) => x >= 6.5);
    expect(northGraze.x).toBeGreaterThanOrEqual(6.5);
    expect(northGraze.z).toBeLessThanOrEqual(5 - PLAYER_COLLISION_RADIUS + 1e-4);

    const southGraze = simulateTraversal(arena, 4.5, 5.9, 0.08, 0, 50, (x) => x >= 6.5);
    expect(southGraze.x).toBeGreaterThanOrEqual(6.5);
    expect(southGraze.z).toBeGreaterThanOrEqual(6 + PLAYER_COLLISION_RADIUS - 1e-4);

    const zDominantSlide = movePlayerWithCollision(
      arena,
      5.5,
      4.7,
      0.04,
      0.09,
      PLAYER_COLLISION_RADIUS,
    );
    expect(zDominantSlide.moved).toBe(true);
    expect(zDominantSlide.x).toBeCloseTo(5.54, 5);
    expect(zDominantSlide.z).toBeGreaterThan(4.73);
    expect(zDominantSlide.z).toBeLessThanOrEqual(5 - PLAYER_COLLISION_RADIUS + 1e-6);
  });

  it('nudges off-center approach onto Homestead NW bluff stairs while keeping cliff edges impassable', () => {
    const world = createInitialWorldState(1024);
    const homestead = world.zones.homestead;

    for (const startX of [6.95, 7.12, 8.88, 9.05]) {
      const climb = simulateTraversal(
        homestead,
        startX,
        8.4,
        0,
        -0.08,
        60,
        (_x, z) => z <= 7.5,
      );
      expect(climb.z).toBeLessThanOrEqual(7.6);
      expect(climb.x).toBeGreaterThanOrEqual(7 + PLAYER_COLLISION_RADIUS - 1e-4);
      expect(climb.x).toBeLessThanOrEqual(9 - PLAYER_COLLISION_RADIUS + 1e-4);
      expect(samplePlayerGroundY(homestead, climb.x, climb.z)).toBeGreaterThan(0.5);
    }

    const cliffAttempt = simulateTraversal(homestead, 5.5, 8.4, 0, -0.08, 25);
    expect(cliffAttempt.z).toBeGreaterThanOrEqual(8 + PLAYER_COLLISION_RADIUS - 1e-4);
    expect(cliffAttempt.x).toBe(5.5);
    expect(samplePlayerGroundY(homestead, cliffAttempt.x, cliffAttempt.z)).toBe(0);
  });

  it('clamps flush to a wide flat wall or pond edge with zero sideways drift', () => {
    const world = createInitialWorldState(1024);
    const homestead = world.zones.homestead;

    const pondWall = simulateTraversal(homestead, 28.5, 16.5, 0, 0.08, 20);
    expect(pondWall.x).toBe(28.5);
    expect(pondWall.z).toBeGreaterThan(16.73);
    expect(pondWall.z).toBeLessThanOrEqual(17 - PLAYER_COLLISION_RADIUS + 1e-6);

    const fenceWall = simulateTraversal(homestead, 13.5, 7.5, 0, 0.08, 20);
    expect(fenceWall.x).toBe(13.5);
    expect(fenceWall.z).toBeGreaterThan(7.73);
    expect(fenceWall.z).toBeLessThanOrEqual(8 - PLAYER_COLLISION_RADIUS + 1e-6);
  });
});

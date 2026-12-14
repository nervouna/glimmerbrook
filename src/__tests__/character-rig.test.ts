import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CharacterRig } from '../render/CharacterRig';
import { LightingController } from '../render/LightingController';
import type { Direction } from '../sim/state';

interface CardinalCase {
  direction: Direction;
  targetX: number;
  targetZ: number;
  expectDx: (dx: number) => void;
  expectDz: (dz: number) => void;
}

const CARDINAL_CASES: readonly CardinalCase[] = [
  {
    direction: 'north',
    targetX: 10.5,
    targetZ: 9.5,
    expectDx: (dx) => expect(Math.abs(dx)).toBeLessThan(0.01),
    expectDz: (dz) => expect(dz).toBeLessThan(-0.1),
  },
  {
    direction: 'south',
    targetX: 10.5,
    targetZ: 11.5,
    expectDx: (dx) => expect(Math.abs(dx)).toBeLessThan(0.01),
    expectDz: (dz) => expect(dz).toBeGreaterThan(0.1),
  },
  {
    direction: 'east',
    targetX: 11.5,
    targetZ: 10.5,
    expectDx: (dx) => expect(dx).toBeGreaterThan(0.1),
    expectDz: (dz) => expect(Math.abs(dz)).toBeLessThan(0.01),
  },
  {
    direction: 'west',
    targetX: 9.5,
    targetZ: 10.5,
    expectDx: (dx) => expect(dx).toBeLessThan(-0.1),
    expectDz: (dz) => expect(Math.abs(dz)).toBeLessThan(0.01),
  },
];

function measureUpperBodyDisplacement(rig: CharacterRig, originX: number, originZ: number): { dx: number; dz: number } {
  const bodyPivot = rig.root.children[0] as THREE.Group;
  rig.root.updateMatrixWorld(true);
  const worldTop = new THREE.Vector3(0, 1.0, 0).applyMatrix4(bodyPivot.matrixWorld);
  return {
    dx: worldTop.x - originX,
    dz: worldTop.z - originZ,
  };
}

describe('CharacterRig directional work facing and forward bend', () => {
  it('glances occasionally without shifting the feet or lifting the head off its pivot', () => {
    const lighting = new LightingController();
    const rig = new CharacterRig(lighting.sharedUniforms);
    const body = rig.root.children[0]!;
    const head = body.children[1]!;
    let glance = 0;
    for (let frame = 0; frame < 540; frame++) {
      rig.update(1 / 60);
      expect(body.position.y).toBe(0);
      expect(head.position.y).toBe(0.76);
      glance = Math.max(glance, Math.abs(head.rotation.y));
    }
    expect(glance).toBeGreaterThan(0.08);
    expect(Math.abs(head.rotation.y)).toBeLessThan(0.001);
    rig.dispose();
    lighting.dispose();
  });

  it('keeps the raised hoe and charged rod clear of the straw brim', () => {
    const lighting = new LightingController();
    const rig = new CharacterRig(lighting.sharedUniforms);
    const body = rig.root.children[0]!;
    const head = body.children[1]!;
    const hand = body.children[3]!.children[1]!;
    function checkClearance() {
      rig.root.updateMatrixWorld();
      const local = new THREE.Matrix4().copy(head.matrixWorld).invert().multiply(hand.matrixWorld);
      const shaft = new THREE.Line3(
        new THREE.Vector3().applyMatrix4(local),
        new THREE.Vector3(0, 0, 0.46).applyMatrix4(local),
      );
      const across = shaft.at((0.36 - shaft.start.y) / (shaft.end.y - shaft.start.y), new THREE.Vector3());
      expect(across.x).toBeGreaterThan(0.42);
    }
    rig.triggerToolSwing('tool_hoe');
    rig.update(0.08);
    checkClearance();
    rig.setFishingPose('charging', 1);
    rig.update(0.1);
    checkClearance();
    rig.dispose();
    lighting.dispose();
  });

  it('configures bodyPivot with YXZ Euler order for local pitch after yaw', () => {
    const lighting = new LightingController();
    const rig = new CharacterRig(lighting.sharedUniforms);
    const bodyPivot = rig.root.children[0] as THREE.Group;

    expect(bodyPivot.rotation.order).toBe('YXZ');

    rig.dispose();
    lighting.dispose();
  });

  it.each(['tool_hoe', 'tool_watering_can', 'tool_sickle'] as const)(
    'bends upper body toward the target tile across all 4 cardinal directions for %s',
    (toolId) => {
      const lighting = new LightingController();
      const rig = new CharacterRig(lighting.sharedUniforms);
      const bodyPivot = rig.root.children[0] as THREE.Group;
      const originX = 10.5;
      const originZ = 10.5;

      for (const c of CARDINAL_CASES) {
        rig.setPosition(originX, 0, originZ);
        rig.triggerToolSwing(toolId, c.targetX, c.targetZ, 0);

        expect(rig.getFacingDirection()).toBe(c.direction);
        expect(rig.isSwinging()).toBe(true);
        const immediateForward = new THREE.Vector3(0, 0, 1).applyAxisAngle(
          new THREE.Vector3(0, 1, 0),
          bodyPivot.rotation.y,
        );
        const toTarget = new THREE.Vector3(c.targetX - originX, 0, c.targetZ - originZ).normalize();
        expect(immediateForward.dot(toTarget)).toBeGreaterThan(0.99);

        const peakFrames = toolId === 'tool_watering_can' ? 11 : 8;
        for (let i = 0; i < peakFrames; i += 1) {
          rig.update(0.016);
        }

        const { dx, dz } = measureUpperBodyDisplacement(rig, originX, originZ);
        c.expectDx(dx);
        c.expectDz(dz);

        for (let i = 0; i < 20; i += 1) {
          rig.update(0.016);
        }
        expect(rig.isSwinging()).toBe(false);
      }

      rig.dispose();
      lighting.dispose();
    },
  );

  it('keeps bodyPivot.rotation.x bounded without frame-accumulation and relaxes cleanly after swing', () => {
    const lighting = new LightingController();
    const rig = new CharacterRig(lighting.sharedUniforms);
    const bodyPivot = rig.root.children[0] as THREE.Group;

    rig.setPosition(10.5, 0, 10.5);
    rig.triggerToolSwing('tool_hoe', 10.5, 9.5, 0);

    let maxPitch = 0;
    let midPitch = 0;
    for (let i = 0; i < 65; i += 1) {
      rig.update(0.004);
      const pitch = bodyPivot.rotation.x;
      expect(pitch).toBeGreaterThanOrEqual(0);
      expect(pitch).toBeLessThanOrEqual(0.35);
      maxPitch = Math.max(maxPitch, pitch);
      if (i === 31) {
        midPitch = pitch;
      }
    }

    expect(midPitch).toBeGreaterThan(0.18);
    expect(maxPitch).toBeLessThanOrEqual(0.35);
    expect(rig.isSwinging()).toBe(false);
    expect(Math.abs(bodyPivot.rotation.x)).toBeLessThan(0.001);

    rig.dispose();
    lighting.dispose();
  });

  it('locks facing direction during an active swing against setMovement jitter and resumes after', () => {
    const lighting = new LightingController();
    const rig = new CharacterRig(lighting.sharedUniforms);

    rig.setPosition(10.5, 0, 10.5);
    rig.snapFacingYaw(0);
    expect(rig.getFacingDirection()).toBe('south');

    rig.triggerToolSwing('tool_hoe', 10.5, 9.5, 0);
    expect(rig.getFacingDirection()).toBe('north');
    expect(rig.isSwinging()).toBe(true);

    for (let i = 0; i < 10; i += 1) {
      rig.setMovement(4.0, 0, false);
      rig.update(0.016);
      expect(rig.getFacingDirection()).toBe('north');
    }

    for (let i = 0; i < 15; i += 1) {
      rig.update(0.016);
    }
    expect(rig.isSwinging()).toBe(false);

    rig.setMovement(4.0, 0, false);
    rig.update(0.016);
    expect(rig.getFacingDirection()).toBe('east');

    rig.dispose();
    lighting.dispose();
  });
});

import * as THREE from 'three';
import { getNpcHearts, getNpcScheduleWaypoint } from '../sim/npc';
import type { NpcId, WorldState } from '../sim/state';

export type NpcProp = 'blossom' | 'hammer' | 'brush' | 'rod' | 'stick' | 'lamp';

const gait = {
  mina: { reach: 0.18, lift: 0.105, swing: 0.65, lean: 0.06 },
  bram: { reach: 0.23, lift: 0.065, swing: 0.42, lean: 0.12 },
  sora: { reach: 0.19, lift: 0.085, swing: 0.56, lean: 0.02 },
  oren: { reach: 0.155, lift: 0.045, swing: 0.3, lean: 0.19 },
};

function pulse(time: number, start: number, peak: number, end: number): number {
  if (time <= start || time >= end) return 0;
  if (time < peak) return THREE.MathUtils.smoothstep(time, start, peak);
  return 1 - THREE.MathUtils.smoothstep(time, peak, end);
}

export class NpcPose {
  readonly torso = new THREE.Object3D();
  readonly head = new THREE.Object3D();
  readonly leftArm = new THREE.Object3D();
  readonly rightArm = new THREE.Object3D();
  readonly grip = new THREE.Object3D();
  readonly leftLeg = new THREE.Object3D();
  readonly rightLeg = new THREE.Object3D();
  readonly leftBoot = new THREE.Object3D();
  readonly rightBoot = new THREE.Object3D();
  prop: NpcProp | null = null;
  private activity = '';
  private distance = 0;
  private idle = 0;
  private near = false;
  private greetingTime = Infinity;
  private cooldown = 0;

  constructor(private readonly id: NpcId) {
    const shoulder = id === 'bram' ? 0.35 : 0.3;
    this.torso.add(this.head, this.leftArm, this.rightArm);
    this.head.position.y = 0.44;
    this.leftArm.rotation.order = 'YXZ';
    this.rightArm.rotation.order = 'YXZ';
    this.leftArm.position.set(-shoulder, 0.375, 0);
    this.rightArm.position.set(shoulder, 0.375, 0);
    this.rightArm.add(this.grip);
    this.grip.position.set(0, -0.29, 0.02);
  }

  update(world: WorldState, dt: number, travel: number, yaw: number, reset: boolean): void {
    const npc = world.npcs[this.id];
    if (reset) {
      this.near = false;
      this.distance = 0;
      this.cooldown = 0;
    }
    if (reset || this.activity !== npc.activity) {
      this.idle = 0;
      this.greetingTime = Infinity;
    }
    this.activity = npc.activity;
    this.prop = null;
    this.grip.rotation.set(0, 0, 0);

    const dx = (world.player.subX ?? world.player.x + 0.5) - npc.x - 0.5;
    const dz = (world.player.subY ?? world.player.y + 0.5) - npc.y - 0.5;
    const range = Math.hypot(dx, dz);
    const approaching = !reset && !this.near && range <= 2.4;
    this.near = range <= (this.near ? 3.2 : 2.4);
    this.greetingTime += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    const moving = Math.hypot(npc.targetX - npc.x, npc.targetY - npc.y) > 0.0001;
    if (moving) {
      this.greetingTime = Infinity;
      this.idle = 0;
      if (travel <= 0.8) this.distance += travel;
      this.walk();
    } else {
      this.distance = 0;
      this.idle += dt;
      this.stand();
      const waypoint = getNpcScheduleWaypoint(this.id, world.calendar.minuteOfDay, world.weather, world.calendar);
      if (waypoint.activity === npc.activity && waypoint.zone === npc.zone &&
          waypoint.x === npc.x && waypoint.y === npc.y) {
        this.work(npc.activity);
      }
      if (approaching && this.cooldown === 0) {
        this.greetingTime = 0;
        this.cooldown = 5;
      }
      if (this.greetingTime < 1.2) {
        const angle = Math.atan2(dx, dz) - yaw;
        const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
        this.greet(getNpcHearts(npc.friendshipPoints), turn);
      }
    }
    this.torso.updateMatrixWorld();
  }

  private step(leg: THREE.Object3D, boot: THREE.Object3D, x: number, z: number, lift: number): void {
    boot.position.set(x, lift, z);
    boot.updateMatrixWorld();
    leg.position.set(x, 0.38, 0);
    leg.rotation.x = -Math.atan2(z, 0.3 - lift);
    leg.scale.y = Math.hypot(z, 0.3 - lift) / 0.3;
    leg.updateMatrixWorld();
  }

  private walk(): void {
    const stride = gait[this.id];
    const cycle = 0.25 + this.distance / (4 * stride.reach);
    const phase = cycle - Math.floor(cycle);
    const offset = 1 - 4 * Math.abs(phase - 0.5);
    const lift = Math.sin(phase * Math.PI * 2) * stride.lift;
    this.step(this.leftLeg, this.leftBoot, -0.115, offset * stride.reach, Math.max(0, lift));
    this.step(this.rightLeg, this.rightBoot, 0.115, -offset * stride.reach, Math.max(0, -lift));
    this.torso.position.y = 0.38 - 0.03 * offset * offset;
    this.torso.rotation.set(stride.lean, -offset * 0.1, offset * 0.04);
    this.head.rotation.set(-stride.lean * 0.5, offset * 0.07, 0);
    this.leftArm.rotation.set(offset * stride.swing - stride.lean, 0, -0.08);
    this.rightArm.rotation.set(-offset * stride.swing - stride.lean, 0, 0.08);
  }

  private stand(): void {
    this.step(this.leftLeg, this.leftBoot, -0.115, 0, 0);
    this.step(this.rightLeg, this.rightBoot, 0.115, 0, 0);
    const beat = this.idle * 2.2 + this.id.charCodeAt(0);
    const breath = Math.sin(beat);
    const glance = pulse(this.idle % 6, 2.4, 3.4, 4.8);
    this.torso.position.y = 0.38 + breath * 0.012;
    this.torso.rotation.set(this.id === 'oren' ? 0.1 : 0, 0, 0);
    this.head.rotation.set(0.035 * breath, 0.32 * glance, 0);
    this.leftArm.rotation.set(-0.05, 0, -0.08);
    this.rightArm.rotation.set(-0.05, 0, 0.08);
  }

  private work(activity: string): void {
    const t = this.idle % 4;
    const lift = pulse(t, 0.35, 1.55, 2.85);
    switch (activity) {
      case 'flowers':
        this.prop = 'blossom';
        this.torso.rotation.x = 0.18 * lift;
        this.head.rotation.set(0.3 - 0.2 * lift, 0.45, 0.12 * lift);
        this.rightArm.rotation.set(-0.8 - 1.12 * lift, -0.46 * lift, 0);
        this.grip.rotation.x = 0.8 + 0.83 * lift;
        break;
      case 'forge': {
        this.prop = 'hammer';
        const strike = pulse(t, 0, 0.68, 0.86) + pulse(t, 1, 1.45, 1.61);
        this.torso.rotation.x = 0.17 - 0.16 * strike;
        this.head.rotation.x = 0.25 - 0.24 * strike;
        this.rightArm.rotation.x = -1.12 - 1.18 * strike;
        this.grip.rotation.x = 1.04;
        this.leftArm.rotation.x = -0.58;
        break;
      }
      case 'painting': {
        this.prop = 'brush';
        const stroke = Math.sin(t * 7) * lift;
        this.torso.rotation.x = 0.22 * lift;
        this.rightArm.rotation.set(-0.86 - 1.19 * lift - 0.25 * stroke, -0.28 * lift, 0);
        this.grip.rotation.set(0.8 + 0.86 * lift, -0.32 * lift, 0);
        this.head.rotation.set(0.12 - 0.22 * lift, -0.13, -0.18 * stroke);
        break;
      }
      case 'fishing': {
        this.prop = 'rod';
        const tug = pulse(t, 1.2, 1.47, 2.45);
        this.torso.rotation.x = 0.12 - 0.2 * tug;
        this.rightArm.rotation.x = -1.08 - 0.45 * tug;
        this.grip.rotation.x = 0.72;
        this.head.rotation.x = 0.18 - 0.25 * tug;
        break;
      }
      case 'fountain':
      case 'windmill':
        this.prop = 'stick';
        this.rightArm.rotation.x = -0.58 - 0.36 * lift;
        this.grip.rotation.x = 0.48 + 0.55 * lift;
        this.head.rotation.set(0.1 + 0.28 * lift, 0.42 * lift, 0);
        break;
      case 'lanterns':
        this.prop = 'lamp';
        this.rightArm.rotation.x = -1.12 - 1.44 * lift;
        this.grip.rotation.x = 1.02 + 1.44 * lift;
        this.head.rotation.set(0.23 - 0.48 * lift, 0.46 * lift, 0);
        break;
    }
  }

  private greet(hearts: number, turn: number): void {
    const t = this.greetingTime;
    const welcome = pulse(t, 0, 0.4, 1.2);
    const warmth = hearts / 5;
    const wave = Math.sin(t * Math.PI * 5);
    this.head.rotation.y = THREE.MathUtils.lerp(this.head.rotation.y, THREE.MathUtils.clamp(turn, -0.8, 0.8), welcome);
    this.leftArm.rotation.x -= welcome * (1.32 + warmth);
    switch (this.id) {
      case 'mina':
        this.leftArm.rotation.z -= welcome * (0.42 + wave * 0.35);
        this.head.rotation.z += welcome * 0.2;
        break;
      case 'bram':
        this.leftArm.rotation.y = welcome * 0.55;
        this.head.rotation.x += welcome * 0.35;
        break;
      case 'sora':
        this.leftArm.rotation.x -= welcome * 0.55;
        this.leftArm.rotation.z -= welcome * 0.28;
        this.head.rotation.z -= welcome * 0.28;
        break;
      case 'oren':
        this.leftArm.rotation.z -= welcome * 0.44;
        this.head.rotation.x += welcome * (0.23 + 0.16 * wave);
        break;
    }
  }
}

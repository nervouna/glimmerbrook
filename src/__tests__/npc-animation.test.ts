import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NPC_IDS, type NpcId } from '../content/npcs';
import { PALETTE } from '../content/palette';
import { LightingController } from '../render/LightingController';
import { NpcRenderer } from '../render/NpcRenderer';
import { LAYER_OPAQUE, LAYER_OUTLINE } from '../render/layers';
import { createInitialWorldState, ensureZone } from '../sim/grid';
import { syncNpcsToScheduleImmediate, updateNpcsForTime } from '../sim/npc';
import type { WorldState } from '../sim/state';
import { createCalendarState } from '../sim/time';

const jobs = [
  ['mina', 1080, 'flowers', PALETTE.blossomPink],
  ['bram', 600, 'forge', PALETTE.stone],
  ['sora', 840, 'painting', PALETTE.waterShallow],
  ['sora', 1140, 'fishing', PALETTE.mapleCrimson],
  ['oren', 540, 'fountain', PALETTE.warmBark],
  ['oren', 1140, 'lanterns', PALETTE.warmLantern],
] as const;

let world: WorldState;
let lighting: LightingController;
let renderer: NpcRenderer;
let elapsed: number;

beforeEach(() => {
  world = createInitialWorldState();
  world.weather = 'sunny';
  world.activeZone = 'square';
  world.player.x = 0;
  world.player.y = 0;
  syncNpcsToScheduleImmediate(world);
  lighting = new LightingController();
  renderer = new NpcRenderer(lighting.sharedUniforms);
  elapsed = 0;
  return () => {
    if (renderer.group.children.length) renderer.dispose();
    lighting.dispose();
  };
});

function frame(dt = 0): void {
  elapsed += dt;
  renderer.update(world, dt, elapsed);
}

function visit(id: NpcId, minute: number): void {
  world.calendar = createCalendarState(1, 'spring', 1, minute);
  syncNpcsToScheduleImmediate(world);
  world.activeZone = world.npcs[id].zone;
  ensureZone(world, world.activeZone);
  frame();
}

function resident(id: NpcId): THREE.Mesh {
  const mesh = renderer.group.children[NPC_IDS.indexOf(id)];
  if (!(mesh instanceof THREE.Mesh)) throw new Error(id);
  return mesh;
}

function vertex(g: THREE.BufferGeometry, i: number): THREE.Vector3 {
  return new THREE.Vector3().fromBufferAttribute(g.getAttribute('position'), i);
}

function vertices(g: THREE.BufferGeometry): number[] {
  const { start, count } = g.drawRange;
  const indices = g.getIndex()!.array.slice(start, start + count);
  return [...new Set(indices)];
}

function center(g: THREE.BufferGeometry, indices: number[]): THREE.Vector3 {
  const box = new THREE.Box3();
  for (const i of indices) box.expandByPoint(vertex(g, i));
  return box.getCenter(new THREE.Vector3());
}

function checkSurface(g: THREE.BufferGeometry): void {
  const index = g.getIndex()!;
  const { start, count } = g.drawRange;
  const normals = g.getAttribute('normal');
  let leastAgreement = 1;
  for (let i = start; i < Math.min(index.count, start + count); i += 3) {
    const a = vertex(g, index.getX(i));
    const b = vertex(g, index.getX(i + 1));
    const c = vertex(g, index.getX(i + 2));
    const face = b.sub(a).cross(c.sub(a)).normalize();
    const n = new THREE.Vector3().fromBufferAttribute(normals, index.getX(i));
    leastAgreement = Math.min(leastAgreement, face.dot(n));
  }
  expect(leastAgreement).toBeCloseTo(1, 5);
  for (const attr of Object.values(g.attributes)) expect(attr.array.every(Number.isFinite)).toBe(true);
}

describe('articulated neighbors', () => {
  it.each(NPC_IDS)('plants a boot and swings opposite limbs as %s walks', (id) => {
    visit(id, 390);
    const mesh = resident(id);
    const g = mesh.geometry;
    const rest = vertices(g);
    const legs = rest.filter(i => vertex(g, i).y < 0.16);
    const arms = rest.filter(i => {
      const v = vertex(g, i);
      return Math.abs(v.x) > 0.28 && v.y > 0.38 && v.y < 0.58;
    });
    const sides = (indices: number[]) => [
      indices.filter(i => vertex(g, i).x < 0),
      indices.filter(i => vertex(g, i).x > 0),
    ] as const;
    const [leftBoot, rightBoot] = sides(legs);
    const [leftHand, rightHand] = sides(arms);
    const depth = (indices: number[]) => center(g, indices).z;
    const restBoot = depth(leftBoot);
    const restHand = depth(leftHand);
    const ground = mesh.position.y;
    world.calendar = createCalendarState(1, 'spring', 1, 600);
    updateNpcsForTime(world, 0.05);
    frame(0.05);
    expect(Math.abs(depth(leftBoot) - restBoot)).toBeGreaterThan(0.025);
    expect((depth(leftBoot) - restBoot) * (depth(rightBoot) - restBoot)).toBeLessThan(0);
    expect((depth(leftHand) - restHand) * (depth(rightHand) - restHand)).toBeLessThan(0);
    expect((depth(leftBoot) - restBoot) * (depth(leftHand) - restHand)).toBeLessThan(0);
    for (let i = 0; i < 12; i++) {
      updateNpcsForTime(world, 0.025);
      frame(0.025);
      expect(mesh.position.y).toBeCloseTo(ground);
      expect(Math.min(...legs.map(j => vertex(g, j).y))).toBeCloseTo(0);
    }
    checkSurface(g);
  });

  it.each(jobs)('animates %s at minute %i during %s with a held prop', (id, minute, activity, color) => {
    visit(id, 390);
    const mesh = resident(id);
    const g = mesh.geometry;
    const body = new Set(vertices(g));
    const positions = g.getAttribute('position');
    const normals = g.getAttribute('normal');
    visit(id, minute);
    expect(world.npcs[id].activity).toBe(activity);
    const prop = vertices(g).filter(i => !body.has(i));
    expect(prop.length).toBeGreaterThan(0);
    const colors = g.getAttribute('color');
    const accent = prop.filter(i => new THREE.Color().fromBufferAttribute(colors, i).getHexString() === color.slice(1));
    expect(accent.length).toBeGreaterThan(0);
    const start = center(g, accent);
    let travel = 0;
    for (let i = 0; i < 16; i++) {
      frame(0.2);
      travel = Math.max(travel, center(g, accent).distanceTo(start));
      const grip = center(g, prop.slice(0, 24));
      const handDistance = Math.min(...Array.from(body, j => vertex(g, j).distanceTo(grip)));
      expect(handDistance).toBeLessThan(0.14);
    }
    expect(travel).toBeGreaterThan(0.08);
    checkSurface(g);
    expect(mesh.geometry).toBe(g);
    expect(g.getAttribute('position')).toBe(positions);
    expect(g.getAttribute('normal')).toBe(normals);
    world.npcs[id].targetX += 1;
    frame(0.02);
    expect(vertices(g)).toEqual([...body]);
    world.npcs[id].x += 1;
    frame(0.02);
    expect(vertices(g)).toEqual([...body]);
    visit(id, 390);
    expect(vertices(g)).toEqual([...body]);
  });

  it('switches brush to rod only after arrival and clears work on a rainy reschedule', () => {
    visit('sora', 390);
    const g = resident('sora').geometry;
    const body = vertices(g);
    visit('sora', 1079);
    const painting = vertices(g);
    expect(painting.length).toBeGreaterThan(body.length);
    world.calendar = createCalendarState(1, 'spring', 1, 1080);
    updateNpcsForTime(world, 0.1);
    frame(0.1);
    expect(world.npcs.sora.activity).toBe('fishing');
    expect(vertices(g)).toEqual(body);
    updateNpcsForTime(world, 30);
    frame(0.1);
    expect(vertices(g).length).toBeGreaterThan(body.length);
    expect(vertices(g)).not.toEqual(painting);
    world.weather = 'rainy';
    visit('sora', 840);
    expect(vertices(g)).toEqual(body);
    expect(Math.cos(resident('sora').rotation.y)).toBeCloseTo(1);
  });

  it('greets once per approach, scaling the wave with hearts and respecting cooldown', () => {
    visit('mina', 390);
    const g = resident('mina').geometry;
    const hand = vertices(g).filter(i => {
      const v = vertex(g, i);
      return v.x < -0.28 && v.y > 0.38 && v.y < 0.58;
    });
    const height = () => center(g, hand).y;
    const rest = height();
    const approach = () => {
      world.player.subX = world.npcs.mina.x + 1.5;
      world.player.subY = world.npcs.mina.y + 0.5;
      frame();
      frame(0.4);
      return height() - rest;
    };
    const leave = () => {
      world.player.subX = 0;
      frame(0.1);
    };
    const first = approach();
    expect(first).toBeGreaterThan(0.12);
    frame(1.3);
    leave();
    expect(Math.abs(approach())).toBeLessThan(0.04);
    frame(7);
    expect(Math.abs(approach())).toBeLessThan(0.04);
    leave();
    world.npcs.mina.friendshipPoints = 500;
    expect(approach()).toBeGreaterThan(first + 0.08);
    world.activeZone = 'homestead';
    frame(0.01);
    expect(resident('mina').visible).toBe(false);
    world.activeZone = 'square';
    leave();
    expect(Math.abs(height() - rest)).toBeLessThan(0.04);
    expect(approach()).toBeGreaterThan(first);
    world.npcs.mina.targetX += 1;
    frame();
    expect(Math.abs(height() - rest)).toBeLessThan(0.08);
  });

  it('does not replay a greeting after a time jump while the player stays close', () => {
    visit('mina', 390);
    const g = resident('mina').geometry;
    const sleeve = vertices(g).filter(i => {
      const v = vertex(g, i);
      return v.x < -0.28 && v.y > 0.38 && v.y < 0.58;
    });
    const rest = center(g, sleeve).y;
    world.player.x = world.npcs.mina.x + 1;
    world.player.y = world.npcs.mina.y;
    frame();
    frame(0.4);
    expect(center(g, sleeve).y - rest).toBeGreaterThan(0.12);
    visit('mina', 450);
    frame(0.4);
    expect(Math.abs(center(g, sleeve).y - rest)).toBeLessThan(0.04);
  });

  it('keeps the world read-only, batches quest markers and releases GPU resources', () => {
    world.bulletinRequests = [{
      id: 'delivery', requesterNpcId: 'bram', itemId: 'turnip', count: 1,
      rewardGold: 10, rewardFriendship: 5, accepted: true, completed: false, expiresTotalDay: 2,
    }];
    world.player.inventory[0] = { itemId: 'turnip', count: 1, quality: 0 };
    const before = structuredClone(world);
    frame();
    expect(world.zones.square).toBeUndefined();
    expect(world).toEqual(before);
    const meshes: THREE.Mesh[] = [];
    renderer.group.traverse(node => {
      if (node instanceof THREE.Mesh) meshes.push(node);
    });
    expect(meshes.length).toBeLessThanOrEqual(6);
    expect(renderer.getMeshCount()).toBe(meshes.length);
    for (const id of NPC_IDS) {
      const mesh = resident(id);
      expect(mesh.castShadow && mesh.receiveShadow).toBe(true);
      expect(mesh.layers.isEnabled(LAYER_OUTLINE) && mesh.layers.isEnabled(LAYER_OPAQUE)).toBe(true);
      const height = Math.max(...vertices(mesh.geometry).map(i => vertex(mesh.geometry, i).y));
      expect(height).toBeGreaterThan(1.2);
      expect(height).toBeLessThan(1.45);
    }
    const badge = meshes.find(m => m instanceof THREE.InstancedMesh);
    expect(badge?.count).toBe(1);
    expect(badge?.visible).toBe(true);
    world.bulletinRequests[0]!.completed = true;
    frame(0.2);
    expect(badge?.visible).toBe(false);
    const disposed = vi.fn();
    for (const mesh of meshes) {
      mesh.geometry.addEventListener('dispose', disposed);
      if (Array.isArray(mesh.material)) throw new Error('Expected one material per merged mesh');
      mesh.material.addEventListener('dispose', disposed);
    }
    badge!.addEventListener('dispose', disposed);
    renderer.dispose();
    expect(disposed).toHaveBeenCalledTimes(meshes.length * 2 + 1);
  });
});

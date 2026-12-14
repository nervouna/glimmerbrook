import * as THREE from 'three';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { PALETTE } from '../content/palette';
import { LightingController, MAX_POINT_LIGHTS } from '../render/LightingController';
import { PixelTextures } from '../render/PixelTextures';
import { WaterRenderer } from '../render/WaterRenderer';
import { buildCavernScene } from '../render/ZoneBuilders';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE } from '../render/layers';
import { CAVERN_MAX_FLOOR, enterCavernFloor, tryRevealCavernLadder } from '../sim/cavern';
import { createInitialWorldState } from '../sim/grid';

const lighting = new LightingController();
const textures = new PixelTextures();
const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });

afterAll(() => {
  water.dispose();
  lighting.dispose();
  textures.dispose();
});

function build(floor: number) {
  const world = createInitialWorldState(1024);
  enterCavernFloor(world, floor);
  const zone = world.zones.cavern!;
  const scene = buildCavernScene(zone, textures.getSeasonBundle('spring'), lighting.sharedUniforms, water, floor);
  return { world, zone, scene };
}

function mesh(root: THREE.Group, name: string) {
  const object = root.getObjectByName(name);
  if (!(object instanceof THREE.Mesh)) throw new Error(`Missing ${name}`);
  return object;
}

function hasTint(geometry: THREE.BufferGeometry, tint: string) {
  const colors = geometry.getAttribute('color');
  const expected = new THREE.Color(tint);
  const color = new THREE.Color();
  for (let i = 0; i < colors.count; i++) {
    if (color.fromBufferAttribute(colors, i).getHexString() === expected.getHexString()) return true;
  }
  return false;
}

function selectView(object: THREE.Mesh, x: number, z: number) {
  const camera = new THREE.OrthographicCamera();
  camera.position.set(x, 1, z);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  if (Array.isArray(object.material)) throw new Error('Expected a single batched material');
  object.onBeforeRender(
    {} as THREE.WebGLRenderer, new THREE.Scene(), camera, object.geometry, object.material, new THREE.Group(),
  );
  return object.geometry.drawRange.count > 0;
}

const floors = Array.from({ length: CAVERN_MAX_FLOOR }, (_, i) => i + 1);

describe('Cavern art', () => {
  it('varies the cliff profile and continuous worn floor deterministically on all ten levels', () => {
    const profiles = new Set<string>();
    const paths = new Set<string>();
    for (const floor of floors) {
      const a = build(floor).scene;
      const b = build(floor).scene;
      const cliff = mesh(a.group, 'cavern_north').geometry;
      const ground = mesh(a.group, 'cavern_floor').geometry;
      const heights = cliff.getAttribute('position');
      const colors = ground.getAttribute('color');
      const samples = new Set<number>();
      const shades = new Set<number>();
      for (let i = 0; i < heights.count; i++) samples.add(heights.getY(i));
      for (let i = 0; i < colors.count; i++) shades.add(colors.getX(i));
      expect(samples.size).toBeGreaterThan(20);
      expect(shades.size).toBeGreaterThan(10);
      profiles.add(heights.array.join());
      paths.add(colors.array.join());
      for (const name of ['cavern_floor', 'cavern_north', 'cavern_east', 'cavern_south', 'cavern_west']) {
        for (const attr of ['position', 'color', 'uv']) {
          const original = mesh(a.group, name).geometry.getAttribute(attr).array;
          const rebuilt = mesh(b.group, name).geometry.getAttribute(attr).array;
          expect(original.length).toBe(rebuilt.length);
          expect(original.every((v: number, i: number) => v === rebuilt[i])).toBe(true);
        }
      }
      a.dispose();
      b.dispose();
    }
    expect(profiles.size).toBe(10);
    expect(paths.size).toBe(10);
  });

  it.each(floors)('frames floor %i with its own formations and cuts away the near sides', (floor) => {
    const { scene, zone } = build(floor);
    const sides = ['north', 'east', 'south', 'west'];
    const walls = sides.map(side => mesh(scene.group, 'cavern_' + side));
    const veins = sides.map(side => mesh(scene.group, 'cavern_veins_' + side));
    scene.group.updateMatrixWorld();
    for (const wall of walls) {
      expect(wall.layers.isEnabled(LAYER_OUTLINE)).toBe(true);
      const bounds = new THREE.Box3().setFromObject(wall);
      expect(bounds.max.y).toBeGreaterThan(2);
      const interior = new THREE.Box3(new THREE.Vector3(1.001, 0, 1.001), new THREE.Vector3(zone.width - 1.001, 8, zone.height - 1.001));
      expect(bounds.intersectsBox(interior)).toBe(false);
    }
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        const visible = [z > 0, x < 0, z < 0, x > 0];
        expect(walls.map(wall => selectView(wall, x, z))).toEqual(visible);
        expect(veins.map(vein => selectView(vein, x, z))).toEqual(visible);
      }
    }
    const rim = new THREE.Box3().setFromObject(mesh(scene.group, 'cavern_cutaway_walls'));
    expect(rim.min.y).toBeLessThan(-2);
    expect(rim.max.y).toBeLessThanOrEqual(0.52);
    const north = walls[0]!.geometry;
    if (floor <= 3) {
      expect(hasTint(north, PALETTE.springGrassMid)).toBe(true);
      expect(hasTint(north, PALETTE.warmCedar)).toBe(true);
    } else if (floor <= 7) {
      expect(hasTint(north, PALETTE.waterMid)).toBe(true);
      expect(hasTint(north, PALETTE.iceBlue)).toBe(true);
    } else {
      expect(hasTint(north, PALETTE.duskViolet)).toBe(true);
      expect(hasTint(north, PALETTE.blossomLight)).toBe(true);
    }
    const hearts = scene.group.getObjectsByProperty('name', 'cavern_glimmer_heart');
    expect(hearts.length).toBe(floor === 10 ? 1 : 0);
    if (floor === 10) {
      const heart = mesh(scene.group, 'cavern_glimmer_heart');
      expect(heart.layers.isEnabled(LAYER_EMISSIVE)).toBe(true);
      expect(new THREE.Box3().setFromObject(heart).getSize(new THREE.Vector3()).y).toBeGreaterThan(1);
      expect(selectView(heart, 1, -1)).toBe(false);
      expect(selectView(heart, 1, 1)).toBe(true);
    }
    scene.dispose();
  });

  it.each(floors)('keeps the exact ore and exit markers through mining and re-entry on %i', (floor) => {
    const { scene, world, zone } = build(floor);
    const markers = ['cavern_ladder_down', 'cavern_ladder_glint'].map(name => mesh(scene.group, name));
    expect(markers.every(marker => !marker.visible)).toBe(true);
    expect(markers[0]!.layers.isEnabled(LAYER_OUTLINE)).toBe(true);
    expect(markers[1]!.layers.isEnabled(LAYER_EMISSIVE)).toBe(true);
    const expected: string[] = [];
    const actual: string[] = [];
    const matrix = new THREE.Matrix4();
    zone.tiles.forEach((tile, i) => {
      if (tile.obstacle) expected.push(`${tile.obstacle.kind}:${i}`);
    });
    for (const object of scene.group.children) {
      if (!(object instanceof THREE.InstancedMesh) || !object.layers.isEnabled(LAYER_OUTLINE)) continue;
      expect(object.visible).toBe(object.count > 0);
      expect(object.frustumCulled).toBe(true);
      if (object.count > 0) expect(object.boundingSphere?.radius).toBeGreaterThan(0);
      for (let i = 0; i < object.count; i++) {
        object.getMatrixAt(i, matrix);
        const { x, z } = new THREE.Vector3().setFromMatrixPosition(matrix);
        expect(object.boundingSphere!.containsPoint(new THREE.Vector3(x, 0, z))).toBe(true);
        actual.push(`${object.name}:${(z - 0.5) * zone.width + x - 0.5}`);
      }
    }
    expect(actual.sort()).toEqual(expected.sort());
    const geode = mesh(scene.group, 'geode_node');
    const crystal = mesh(scene.group, 'glimmer_crystal_ore');
    expect(hasTint(geode.geometry, PALETTE.blossomPink)).toBe(true);
    expect(hasTint(crystal.geometry, PALETTE.fireflyGlow)).toBe(true);
    geode.geometry.computeBoundingBox();
    crystal.geometry.computeBoundingBox();
    expect(geode.geometry.boundingBox!.max.y + 0.15).toBeLessThan(crystal.geometry.boundingBox!.max.y);
    const props = mesh(scene.group, 'cavern_props').geometry.getAttribute('position');
    const lampHeights = new Set<number>();
    for (const prop of zone.props.filter(p => p.kind !== 'interior_wall')) {
      let top = 0;
      for (let i = 0; i < props.count; i++) {
        if (Math.floor(props.getX(i)) === prop.x && Math.floor(props.getZ(i)) === prop.y) {
          top = Math.max(top, props.getY(i));
        }
      }
      if (prop.kind === 'cavern_lantern_pillar') lampHeights.add(top);
      else expect(top).toBeGreaterThan(1.5);
    }
    expect(lampHeights.size).toBeGreaterThanOrEqual(3);
    for (const [i, tile] of zone.tiles.entries()) {
      if (!tile.obstacle) continue;
      delete tile.obstacle;
      const x = i % zone.width;
      const y = Math.floor(i / zone.width);
      const revealed = tryRevealCavernLadder(world, x, y);
      expect(scene.syncObstacles(zone)).toBe(true);
      expect(markers.every(marker => marker.visible === Boolean(revealed))).toBe(true);
      if (revealed) {
        for (const marker of markers) expect(marker.position.toArray()).toEqual([x + 0.5, 0, y + 0.5]);
        break;
      }
    }
    expect(markers[0]!.visible).toBe(floor < 10);
    enterCavernFloor(world, floor);
    scene.syncObstacles(world.zones.cavern!);
    expect(markers.every(marker => !marker.visible)).toBe(true);
    scene.dispose();
  });

  it.each(floors)('reuses finite buffers within pass budgets and releases floor %i', (floor) => {
    const { scene } = build(floor);
    const motes = mesh(scene.group, 'cavern_motes');
    if (!(motes instanceof THREE.InstancedMesh)) throw new Error('Expected pooled motes');
    expect(motes.layers.isEnabled(LAYER_OUTLINE)).toBe(false);
    const buffer = motes.instanceMatrix;
    scene.update(0, 0);
    const start = buffer.array.slice();
    scene.update(1 / 60, 1.5);
    expect(motes.instanceMatrix).toBe(buffer);
    expect(start.some((v, i) => v !== buffer.array[i])).toBe(true);
    expect(scene.pointLights.length).toBeLessThanOrEqual(MAX_POINT_LIGHTS);
    scene.group.updateMatrixWorld();
    let meshes = 0;
    let calls = 0;
    let triangles = 0;
    const owned = new Set<THREE.BufferGeometry | THREE.Material | THREE.InstancedMesh>();
    scene.group.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      meshes++;
      owned.add(object.geometry);
      owned.add(object.material);
      expect(object.matrixWorld.elements.every(Number.isFinite)).toBe(true);
      for (const key of ['position', 'normal', 'uv']) {
        expect(object.geometry.getAttribute(key).array.every(Number.isFinite)).toBe(true);
      }
      let count = 1;
      if (object instanceof THREE.InstancedMesh) {
        owned.add(object);
        count = object.count;
        expect(object.instanceMatrix.array.every(Number.isFinite)).toBe(true);
      }
      const layers = [LAYER_OPAQUE, LAYER_OUTLINE, LAYER_EMISSIVE, LAYER_FX];
      const passes = layers.filter(layer => object.layers.isEnabled(layer)).length + Number(object.castShadow);
      calls += passes;
      triangles += passes * count * object.geometry.index.count / 3;
    });
    expect(meshes).toBeLessThanOrEqual(24);
    expect(calls).toBeLessThan(95);
    expect(triangles).toBeLessThan(150_000);
    const disposals = Array.from(owned, (item: { dispose(): void }) => vi.spyOn(item, 'dispose'));
    scene.dispose();
    for (const dispose of disposals) {
      expect(dispose).toHaveBeenCalledTimes(1);
      dispose.mockRestore();
    }
  });
});

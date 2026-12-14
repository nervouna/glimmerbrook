import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { PALETTE } from '../content/palette';
import { riverCenterX, riverHalfWidth } from '../content/zones/riverbank';
import { VALLEY_SKIRT_MARGIN } from '../render/GeometryBuilder';
import { LightingController } from '../render/LightingController';
import {
  ARCH_ATLAS_SPEC, ARCH_SLOTS, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS, PixelTextures, computeAtlasUVRect,
} from '../render/PixelTextures';
import { ValleyHorizon } from '../render/ValleyHorizon';
import { LAYER_OPAQUE, LAYER_WATER } from '../render/layers';
import { createInitialWorldState, ensureZone } from '../sim/grid';
import type { Season, ZoneId } from '../sim/state';

function fixture() {
  const world = createInitialWorldState(1024);
  const lighting = new LightingController();
  const textures = new PixelTextures();
  const horizon = new ValleyHorizon(lighting.sharedUniforms);
  const pond = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  const stream = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  function show(id: ZoneId, season: Season = 'spring') {
    const zone = ensureZone(world, id);
    horizon.sync(zone, textures.getSeasonBundle(season), id === 'homestead' ? [pond, stream] : [stream]);
    return zone;
  }
  function disposeShared() {
    for (const mesh of [pond, stream]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    textures.dispose();
    lighting.dispose();
  }
  function dispose() {
    horizon.dispose();
    disposeShared();
  }
  return { horizon, lighting, textures, stream, show, dispose, disposeShared };
}

const margin = VALLEY_SKIRT_MARGIN;
const outdoors = ['homestead', 'square', 'riverbank', 'quarry'] as const;

function hasColor(mesh: THREE.Mesh, hex: string) {
  const color = mesh.geometry.getAttribute('color');
  const target = new THREE.Color(hex);
  for (let i = 0; i < color.count; i++) {
    if (Math.abs(color.getX(i) - target.r) < 1e-6 &&
        Math.abs(color.getY(i) - target.g) < 1e-6 &&
        Math.abs(color.getZ(i) - target.b) < 1e-6) return true;
  }
  return false;
}

describe('valley horizon', () => {
  it('keeps both shoulders of the north stone road low through the skirt join', () => {
    const { horizon, show, dispose } = fixture();
    show('homestead');
    for (const distance of [margin, margin + 0.5, margin + 1]) {
      for (const x of [22, 22.5, 23.5, 24.5, 25.5, 26]) {
        const ray = new THREE.Raycaster(new THREE.Vector3(x, 30, -distance), new THREE.Vector3(0, -1, 0));
        const hit = ray.intersectObject(horizon.group)[0]!;
        expect(hit.point.y).toBeGreaterThanOrEqual(0);
        expect(hit.point.y).toBeLessThan(0.13);
      }
    }
    dispose();
  });

  it('uses seasonal model UVs, varied roof pitches and clear space around the eaves', () => {
    const { horizon, show, dispose } = fixture();
    show('homestead');
    const land = horizon.group.children[0] as THREE.Mesh;
    const positions = land.geometry.getAttribute('position');
    const modes = land.geometry.getAttribute('aTerrainMode');
    const uv = land.geometry.getAttribute('uv');
    const normals = land.geometry.getAttribute('normal');
    const roof = computeAtlasUVRect(ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta);
    const trim = computeAtlasUVRect(ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
    const bark = computeAtlasUVRect(ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
    const plaster = computeAtlasUVRect(ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber);
    const pine = computeAtlasUVRect(FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles);
    const leaf = computeAtlasUVRect(FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.leafCanopy);
    const pitches = new Set<number>();
    const slots = new Set();
    const trees: THREE.Vector3[] = [];
    const eaves: THREE.Vector3[] = [];
    for (let i = 0; i < positions.count; i++) {
      const mode = modes.getX(i);
      if (mode !== 0 && mode !== 5) continue;
      const u = uv.getX(i);
      const v = uv.getY(i);
      const choices = mode === 5 ? [pine, leaf] : [roof, trim, bark, plaster];
      const slot = choices.find(s => u >= s.u0 - 1e-6 && u <= s.u1 + 1e-6 &&
        v >= s.v0 - 1e-6 && v <= s.v1 + 1e-6);
      if (slot) slots.add(slot);
      if (mode === 5 || slot === bark) trees.push(new THREE.Vector3().fromBufferAttribute(positions, i));
      if (slot === roof) {
        pitches.add(Math.round(normals.getY(i) * 100));
        eaves.push(new THREE.Vector3().fromBufferAttribute(positions, i));
      }
    }
    expect(slots.size).toBe(6);
    expect(pitches.size).toBeGreaterThan(1);
    const intrusion = eaves.some(point => trees.some(tree =>
      Math.abs(tree.x - point.x) < 0.75 && Math.abs(tree.z - point.z) < 0.75));
    expect(intrusion).toBe(false);
    dispose();
  });

  it('shares terrain normals across adjacent faces and keeps detail on distant rock', () => {
    const { horizon, show, dispose } = fixture();
    show('homestead');
    const land = horizon.group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    const pos = land.geometry.getAttribute('position');
    const normal = land.geometry.getAttribute('normal');
    const mode = land.geometry.getAttribute('aTerrainMode');
    const index = land.geometry.getIndex()!;
    const seen = new Map<string, number>();
    const shared = new Set<string>();
    let largestJump = 0;
    for (let corner = 0; corner < index.count; corner++) {
      const i = index.getX(corner);
      if (mode.getX(i) !== 1 || pos.getY(i) < 7) continue;
      const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].join(',');
      const previous = seen.get(key);
      if (previous !== undefined) {
        const a = new THREE.Vector3().fromBufferAttribute(normal, previous);
        const b = new THREE.Vector3().fromBufferAttribute(normal, i);
        largestJump = Math.max(largestJump, a.distanceTo(b));
        if (previous === i) shared.add(key);
      }
      seen.set(key, i);
    }
    expect(largestJump).toBeLessThan(0.001);
    expect(shared.size).toBeGreaterThan(100);
    expect(land.material.fragmentShader).toMatch(/mix\(uRock, uSnow, snow\) \* rockDetail/);
    dispose();
  });

  it.each(outdoors)('frames %s with bounded opaque and channel batches clear of play at every yaw', (id) => {
    const { horizon, show, dispose } = fixture();
    const { width, height } = show(id);
    const meshes = horizon.group.children as THREE.Mesh[];
    expect(meshes.map(mesh => mesh.layers.mask)).toEqual(
      id === 'square' ? [1 << LAYER_OPAQUE] : [1 << LAYER_OPAQUE, 1 << LAYER_WATER],
    );
    const land = meshes[0]!;
    const bounds = new THREE.Box3().setFromObject(land);
    expect(bounds.min.x).toBeLessThan(-75);
    expect(bounds.min.z).toBeLessThan(-75);
    expect(bounds.max.x).toBeGreaterThan(width + 75);
    expect(bounds.max.z).toBeGreaterThan(height + 75);
    expect(bounds.max.y).toBeGreaterThan(10);
    expect(hasColor(land, PALETTE.roofTerracotta)).toBe(true);
    expect(hasColor(land, PALETTE.warmLantern)).toBe(true);
    for (const { geometry, castShadow } of meshes) {
      expect(castShadow).toBe(false);
      expect(geometry.groups).toHaveLength(0);
      const index = geometry.getIndex()!;
      expect(index.count / 3).toBeLessThan(30000);
      const pos = geometry.getAttribute('position');
      let clearance = Infinity;
      for (let i = 0; i < index.count; i += 3) {
        let left = Infinity, right = Infinity, north = Infinity, south = Infinity, top = -Infinity;
        for (let j = i; j < i + 3; j++) {
          const k = index.getX(j);
          left = Math.min(left, -pos.getX(k));
          right = Math.min(right, pos.getX(k) - width);
          north = Math.min(north, -pos.getZ(k));
          south = Math.min(south, pos.getZ(k) - height);
          top = Math.max(top, pos.getY(k));
        }
        const distance = Math.max(left, right, north, south);
        clearance = Math.min(clearance, distance - Math.max(0, top) / Math.tan(38 * Math.PI / 180));
      }
      expect(clearance).toBeGreaterThan(2);
    }
    dispose();
  });

  it('seats every road and creek on the skirt and borrows the matching animated stream', () => {
    const { horizon, show, stream, dispose } = fixture();
    function surface(x: number, z: number, layer: number) {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 30, z), new THREE.Vector3(0, -1, 0));
      ray.layers.set(layer);
      return ray.intersectObject(horizon.group)[0];
    }
    function road(x: number, z: number) {
      const hit = surface(x, z, LAYER_OPAQUE)!;
      expect(hit.point.y).toBeCloseTo(0, 1);
      const mesh = hit.object as THREE.Mesh;
      const mode = mesh.geometry.getAttribute('aTerrainMode').getX(hit.face!.a);
      expect([2, 3]).toContain(mode);
    }
    function channel(x: number, z: number, y: number) {
      const hit = surface(x, z, LAYER_WATER)!;
      expect(hit.point.y).toBeCloseTo(y);
      expect((hit.object as THREE.Mesh).material).toBe(stream.material);
      expect(surface(x, z, LAYER_OPAQUE)!.point.y).toBeLessThan(y);
    }
    const farm = show('homestead');
    const edge = margin + 0.01;
    road(24, -edge);
    road(farm.width + edge, 14);
    road(18, farm.height + edge);
    channel(-edge, 28, -0.1);
    channel(farm.width + edge, 28, -0.1);
    const town = show('square');
    road(16, town.height + edge);
    road(town.width + edge, 15);
    const river = show('riverbank');
    road(-edge, 6);
    road(-edge, 13);
    for (const z of [-edge, river.height + edge]) {
      const sample = z < 0 ? -margin + 0.5 : river.height + margin - 0.5;
      for (let x = -margin + 0.5; x < river.width + margin; x++) {
        if (Math.abs(x - riverCenterX(sample)) <= riverHalfWidth(sample)) channel(x, z, -0.1);
      }
    }
    show('quarry');
    road(15, -edge);
    channel(24, -edge, 1.42);
    dispose();
  });

  it('keeps deterministic landforms through season and zone changes and shares the live lighting', () => {
    const { horizon, show, textures, lighting, dispose } = fixture();
    const land = () => horizon.group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    show('homestead');
    const initial = land().geometry;
    const positions = initial.getAttribute('position').array.slice();
    show('homestead');
    expect(land().geometry).toBe(initial);
    show('riverbank');
    show('homestead');
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      const bundle = textures.getSeasonBundle(season);
      horizon.setSeason(bundle);
      const { geometry, material } = land();
      const next = geometry.getAttribute('position').array;
      expect(next.length).toBe(positions.length);
      expect(next.every((v, i) => v === positions[i])).toBe(true);
      expect(material.uniforms['uMap']!.value).toBe(bundle.terrainAtlas);
      expect(material.uniforms['uArchitecture']!.value).toBe(bundle.archAtlas);
      expect(material.uniforms['uFoliage']!.value).toBe(bundle.foliageAtlas);
      expect(material.uniforms['uSunIntensity']).toBe(lighting.sharedUniforms.uSunIntensity);
      expect(material.uniforms['uLanternEmissiveIntensity']).toBe(lighting.sharedUniforms.uLanternEmissiveIntensity);
      expect(hasColor(land(), PALETTE.snowHighlight)).toBe(season === 'winter');
    }
    dispose();
  });

  it('retires owned buffers, hides both interiors and leaves shared water alive', () => {
    const { horizon, show, stream, disposeShared } = fixture();
    const waterDisposed = vi.fn();
    stream.material.addEventListener('dispose', waterDisposed);
    const released = vi.fn();
    for (const id of ['farmhouse', 'cavern'] as const) {
      show('homestead');
      expect(horizon.group.visible).toBe(true);
      for (const mesh of horizon.group.children as THREE.Mesh[]) {
        mesh.geometry.addEventListener('dispose', released);
      }
      show(id);
      expect(horizon.group.visible).toBe(false);
      expect(horizon.group.children).toHaveLength(0);
    }
    expect(released).toHaveBeenCalledTimes(4);
    show('riverbank');
    const land = horizon.group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    land.geometry.addEventListener('dispose', released);
    land.material.addEventListener('dispose', released);
    horizon.dispose();
    expect(released).toHaveBeenCalledTimes(6);
    expect(waterDisposed).not.toHaveBeenCalled();
    expect(horizon.group.children).toHaveLength(0);
    disposeShared();
  });
});

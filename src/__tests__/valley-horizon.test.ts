import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { PALETTE } from '../content/palette';
import { riverCenterX, riverHalfWidth } from '../content/zones/riverbank';
import { VALLEY_SKIRT_MARGIN } from '../render/GeometryBuilder';
import { LightingController } from '../render/LightingController';
import { PixelTextures } from '../render/PixelTextures';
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

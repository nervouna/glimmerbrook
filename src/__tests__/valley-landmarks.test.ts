import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LightingController } from '../render/LightingController';
import { buildHomesteadScene } from '../render/MeshFactory';
import { ARCH_ATLAS_SPEC, ARCH_SLOTS, FOLIAGE_ATLAS_SPEC, PixelTextures, computeAtlasUVRect } from '../render/PixelTextures';
import { PixelToonMaterial } from '../render/PixelToonMaterial';
import { WaterRenderer } from '../render/WaterRenderer';
import { buildSquareScene } from '../render/ZoneBuilders';
import { LAYER_OPAQUE, LAYER_OUTLINE } from '../render/layers';
import { createInitialWorldState, ensureZone, getTile } from '../sim/grid';

function checkGeometry(geometry: THREE.BufferGeometry) {
  const positions = geometry.getAttribute('position');
  const indices = geometry.getIndex()!;
  expect(indices.count % 3).toBe(0);
  for (const attribute of Object.values(geometry.attributes)) {
    expect(attribute.count).toBe(positions.count);
    expect(attribute.array.every(Number.isFinite)).toBe(true);
  }
  expect(geometry.getAttribute('uv').array.every(value => value >= 0 && value <= 1)).toBe(true);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  let smallest = Infinity;
  for (let i = 0; i < indices.count; i += 3) {
    a.fromBufferAttribute(positions, indices.getX(i));
    b.fromBufferAttribute(positions, indices.getX(i + 1));
    c.fromBufferAttribute(positions, indices.getX(i + 2));
    smallest = Math.min(smallest, b.sub(a).cross(c.sub(a)).lengthSq());
  }
  expect(smallest).toBeGreaterThan(0);
  expect(Number.isFinite(smallest)).toBe(true);
}

function vertices(geometry: THREE.BufferGeometry) {
  const positions = geometry.getAttribute('position');
  return Array.from({ length: positions.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(positions, i));
}

describe('seasonal valley landmarks', () => {
  it.each(['homestead', 'square'] as const)('keeps %s landmarks in the existing static batches across seasons', (id) => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const spring = textures.getSeasonBundle('spring');
    const build = id === 'homestead' ? buildHomesteadScene : buildSquareScene;
    const scene = build(ensureZone(world, id), spring, lighting.sharedUniforms, water);
    const batches = () => {
      const meshes: THREE.Mesh<THREE.BufferGeometry, PixelToonMaterial>[] = [];
      scene.group.traverse(obj => {
        if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return;
        if (obj.layers.isEnabled(LAYER_OPAQUE) && obj.material instanceof PixelToonMaterial) meshes.push(obj);
      });
      return meshes;
    };
    try {
      const meshes = batches();
      expect(meshes.length).toBeLessThanOrEqual(id === 'homestead' ? 19 : 9);
      for (const mesh of meshes) {
        if (mesh.material === scene.terrainMaterial) continue;
        expect(mesh.geometry.groups).toHaveLength(0);
        checkGeometry(mesh.geometry);
      }
      const marks: number[] = [];
      const signs = computeAtlasUVRect(ARCH_ATLAS_SPEC, ARCH_SLOTS.tradeSigns);
      for (const mesh of meshes) {
        if (mesh.material.uniforms.uMap?.value !== spring.archAtlas) continue;
        const uv = mesh.geometry.getAttribute('uv');
        const positions = mesh.geometry.getAttribute('position');
        for (let i = 0; i < uv.count; i += 1) {
          if (uv.getX(i) >= signs.u0 - 1e-6 && uv.getY(i) >= signs.v0 - 1e-6) {
            marks.push(positions.getX(i));
          }
        }
      }
      if (id === 'homestead') {
        expect(marks.some(x => x > 21 && x < 22)).toBe(true);
      } else {
        expect(marks.some(x => x > 7 && x < 13)).toBe(true);
        expect(marks.some(x => x > 20 && x < 26)).toBe(true);
      }

      const glass = meshes.find(mesh => mesh.material.uniforms.uMap!.value === spring.emissiveAtlas)!;
      const panes = vertices(glass.geometry);
      const garden = meshes.find(mesh => mesh.material.uniforms.uMap!.value === spring.foliageAtlas)!;
      expect(garden.layers.isEnabled(LAYER_OUTLINE)).toBe(false);
      expect(garden.material.uniforms.uOcclusionCutout!.value).toBe(1);
      const leaves = vertices(garden.geometry);
      if (id === 'homestead') {
        expect(panes.some(p => p.y > 3 && p.z > 5 && Math.abs(p.x - 18) < 1)).toBe(true);
        expect(leaves.some(p => p.z > 6.5 && p.y > 1.2)).toBe(true);
        expect(leaves.some(p => p.z >= 6 && Math.abs(p.x - 18) < 0.75)).toBe(false);
      } else {
        expect(panes.some(p => p.x > 24 && p.z > 6.75 && p.y < 1)).toBe(true);
        const beds = leaves.filter(p => Math.abs(p.x - 16) < 4 && Math.abs(p.z - 14) < 3);
        expect(beds.length).toBeGreaterThan(0);
        expect(beds.every(p => Math.abs(p.x - 16) <= 2 && Math.abs(p.z - 14) <= 2)).toBe(true);
      }

      const wind = garden.geometry.getAttribute('aWindWeight');
      const uv = garden.geometry.getAttribute('uv');
      const tip = wind.array.findIndex(weight => weight > 0);
      expect(tip).toBeGreaterThanOrEqual(0);
      expect(Math.max(...wind.array)).toBeLessThanOrEqual(0.5);
      const x = Math.round(uv.getX(tip) * FOLIAGE_ATLAS_SPEC.width);
      const y = Math.round(uv.getY(tip) * FOLIAGE_ATLAS_SPEC.height);
      const offset = 4 * (y * FOLIAGE_ATLAS_SPEC.width + x);
      const colors: string[] = [];
      const buffers = meshes.map(mesh => mesh.geometry);
      for (const season of ['spring', 'summer', 'autumn', 'winter', 'spring'] as const) {
        const bundle = textures.getSeasonBundle(season);
        scene.applySeasonBundle(bundle);
        scene.update(0.016, 1);
        const current = batches();
        expect(current).toHaveLength(buffers.length);
        expect(current.every((mesh, i) => mesh.geometry === buffers[i])).toBe(true);
        expect(garden.material.uniforms.uMap!.value).toBe(bundle.foliageAtlas);
        const data = (bundle.foliageAtlas as THREE.DataTexture).image.data;
        if (!data) throw new Error('Missing foliage atlas pixels');
        colors.push(Array.from(data.slice(offset, offset + 3)).join(','));
      }
      expect(new Set(colors).size).toBe(4);
      expect(colors[4]).toBe(colors[0]);
      const freshTextures = new PixelTextures();
      try {
        const fresh = freshTextures.getSeasonBundle('spring').foliageAtlas as THREE.DataTexture;
        const original = spring.foliageAtlas as THREE.DataTexture;
        expect(fresh.image.data).toEqual(original.image.data);
      } finally {
        freshTextures.dispose();
      }
    } finally {
      scene.dispose();
      water.dispose();
      lighting.dispose();
      textures.dispose();
    }
  });

  it('hides the small fence-end grass grouping under tilled soil and planters', () => {
    const zone = createInitialWorldState(1024).zones.homestead;
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const scene = buildHomesteadScene(zone, textures.getSeasonBundle('spring'), lighting.sharedUniforms, water);
    try {
      const grass = scene.group.getObjectByName('clutter_grass') as THREE.InstancedMesh;
      const tile = getTile(zone, 13, 9)!;
      const countTufts = () => {
        let count = 0;
        const matrix = new THREE.Matrix4();
        for (let i = 0; i < grass.count; i += 1) {
          grass.getMatrixAt(i, matrix);
          const [x, , z] = new THREE.Vector3().setFromMatrixPosition(matrix).toArray();
          if (x > 13 && x < 14 && z > 9 && z < 9.5) count += 1;
        }
        return count;
      };
      const initial = countTufts();
      expect(initial).toBeGreaterThanOrEqual(3);
      tile.tilled = true;
      scene.syncTilledTiles!(zone);
      expect(countTufts()).toBe(0);
      tile.tilled = false;
      tile.placeable = { id: 'planter' };
      scene.syncTilledTiles!(zone);
      expect(countTufts()).toBe(0);
      delete tile.placeable;
      scene.syncTilledTiles!(zone);
      expect(countTufts()).toBe(initial);
    } finally {
      scene.dispose();
      water.dispose();
      lighting.dispose();
      textures.dispose();
    }
  });
});

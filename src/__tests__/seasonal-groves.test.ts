import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LightingController } from '../render/LightingController';
import {
  buildBroadleafCanopyGeometry,
  buildHomesteadScene,
  buildPineCanopyGeometry,
  buildTreeTrunkGeometry,
} from '../render/MeshFactory';
import { FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS, PixelTextures, SLOT_STRIDE_PX } from '../render/PixelTextures';
import { PixelToonMaterial, WIND_VERTEX_GLSL } from '../render/PixelToonMaterial';
import { TreeBatch } from '../render/TreeBatch';
import { WaterRenderer } from '../render/WaterRenderer';
import { buildQuarryScene, buildSquareScene } from '../render/ZoneBuilders';
import { createInitialWorldState, ensureZone, getTile } from '../sim/grid';

function points(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position');
  return Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i));
}

function checkClosedCrown(geometry: THREE.BufferGeometry) {
  const vertices = points(geometry);
  const wind = geometry.getAttribute('aWindWeight');
  const indices = geometry.index!.array;
  const edges = new Set<string>();
  const keys = vertices.map((p, i) => [...p.toArray(), wind.getX(i)].join(','));
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]!;
    const b = indices[i + 1]!;
    const c = indices[i + 2]!;
    const triangle = new THREE.Triangle(vertices[a], vertices[b], vertices[c]);
    expect(triangle.getArea()).toBeGreaterThan(0);
    for (const [from, to] of [[a, b], [b, c], [c, a]] as const) {
      const reverse = keys[to] + '/' + keys[from];
      if (!edges.delete(reverse)) edges.add(keys[from] + '/' + keys[to]);
    }
  }
  expect(edges.size).toBe(0);
  expect(Math.max(...wind.array)).toBeGreaterThan(1);
}

function columns(geometry: THREE.BufferGeometry) {
  const uv = geometry.getAttribute('uv');
  const slots = new Set<number>();
  for (let i = 0; i < uv.count; i++) {
    expect(uv.getY(i)).toBeLessThan(0.5);
    slots.add(Math.floor(uv.getX(i) * FOLIAGE_ATLAS_SPEC.width / SLOT_STRIDE_PX));
  }
  return slots;
}

function fixture(id: 'homestead' | 'square' | 'quarry', clearHardwood = false) {
  const zone = ensureZone(createInitialWorldState(1024), id);
  if (clearHardwood) {
    for (const tile of zone.tiles) {
      if (tile.obstacle?.kind === 'hardwood') delete tile.obstacle;
    }
  }
  const textures = new PixelTextures();
  const lighting = new LightingController();
  const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
  const build = { homestead: buildHomesteadScene, square: buildSquareScene, quarry: buildQuarryScene }[id];
  const scene = build(zone, textures.getSeasonBundle('spring'), lighting.sharedUniforms, water);
  function dispose() {
    scene.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  }
  return { zone, scene, textures, dispose };
}

describe('seasonal groves', () => {
  it('sculpts distinct sloping pine tips, vaulted broadleaf and low spreading blossom profiles over flared roots', () => {
    const pine = buildPineCanopyGeometry();
    const leaf = buildBroadleafCanopyGeometry(FOLIAGE_SLOTS.leafCanopy);
    const cherry = buildBroadleafCanopyGeometry(FOLIAGE_SLOTS.accentCanopy);
    const trunk = buildTreeTrunkGeometry();
    try {
      const roots = points(trunk);
      expect(roots.some(p => p.y > 0 && p.y < 0.6)).toBe(true);
      expect(Math.max(...roots.map(p => Math.hypot(p.x, p.z)))).toBeGreaterThan(0.38);
      for (const crown of [pine, leaf, cherry]) {
        const vertices = points(crown);
        const colors = crown.getAttribute('color');
        expect(new Set(colors.array).size).toBeGreaterThanOrEqual(3);
        expect(new Set(vertices.map(p => p.y)).size).toBeGreaterThan(8);
        for (const sign of [-1, 1]) {
          const profile = vertices.map(p => (p.x + sign * p.z) / Math.SQRT2);
          expect(Math.abs(Math.max(...profile) + Math.min(...profile))).toBeGreaterThan(0.025);
        }
      }
      expect(points(pine).some(p => p.y < 1 && Math.hypot(p.x, p.z) > 0.8)).toBe(true);
      const broad = new THREE.Box3().setFromPoints(points(leaf));
      const spray = new THREE.Box3().setFromPoints(points(cherry));
      expect(spray.max.y).toBeLessThan(broad.max.y - 0.25);
      expect(spray.max.x - spray.min.x).toBeGreaterThan(broad.max.x - broad.min.x + 0.25);
      expect(broad.max.z - broad.min.z).toBeGreaterThan(2);
    } finally {
      for (const geometry of [pine, leaf, cherry, trunk]) geometry.dispose();
    }
  });

  it('keeps every crown edge paired with the same wind displacement on both faces', () => {
    for (const crown of [
      buildPineCanopyGeometry(),
      buildBroadleafCanopyGeometry(FOLIAGE_SLOTS.leafCanopy),
      buildBroadleafCanopyGeometry(FOLIAGE_SLOTS.accentCanopy),
    ]) {
      try {
        checkClosedCrown(crown);
      } finally {
        crown.dispose();
      }
    }
  });

  it('swaps seasonal planes and snow caps in place in three wind-matched crown batches plus one trunk batch', () => {
    const { scene, textures, dispose } = fixture('square');
    try {
      const batches = scene.group.children.filter(mesh => mesh instanceof TreeBatch);
      expect(batches).toHaveLength(4);
      const crowns = batches.filter(mesh => mesh.instanceColor);
      expect(crowns).toHaveLength(3);
      const original = crowns.map(mesh => mesh.geometry);
      const transforms = crowns.map(mesh => mesh.instanceMatrix.array.slice());
      const springUvs = original.map(geometry => geometry.getAttribute('uv').array.slice());
      for (const season of ['summer', 'autumn', 'winter', 'winter', 'spring'] as const) {
        const bundle = textures.getSeasonBundle(season);
        scene.applySeasonBundle(bundle);
        for (const [i, mesh] of crowns.entries()) {
          expect(mesh.frustumCulled).toBe(true);
          expect(mesh.geometry).toBe(original[i]);
          expect(mesh.instanceMatrix.array).toEqual(transforms[i]);
          const material = mesh.material as PixelToonMaterial;
          expect(material.uniforms.uMap!.value).toBe(bundle.foliageAtlas);
          expect(material.uniforms.uOcclusionCutout!.value).toBe(1);
          const depth = mesh.customDepthMaterial as THREE.ShaderMaterial;
          expect(depth.vertexShader).toContain(WIND_VERTEX_GLSL);
          expect(depth.uniforms.uWindAmp).toBe(material.uniforms.uWindAmp);
          const slot = [FOLIAGE_SLOTS.pineNeedles, FOLIAGE_SLOTS.leafCanopy, FOLIAGE_SLOTS.accentCanopy][i]!;
          const expected = new Set<number>([slot.col]);
          if (season === 'winter') expected.add(FOLIAGE_SLOTS.accentCanopy.col);
          expect(columns(mesh.geometry)).toEqual(expected);
          if (season === 'spring') expect(mesh.geometry.getAttribute('uv').array).toEqual(springUvs[i]);
        }
      }
    } finally {
      dispose();
    }
  });

  it('removes both halves of a felled square tree from shadow submissions and restores the same pair', () => {
    const { scene, zone, dispose } = fixture('square');
    try {
      const index = zone.tiles.findIndex(tile => tile.obstacle?.kind === 'tree');
      const tile = zone.tiles[index]!;
      const x = index % zone.width;
      const z = Math.floor(index / zone.width);
      const obstacle = tile.obstacle!;
      const atTile = () => {
        const found: THREE.Matrix4[] = [];
        for (const mesh of scene.group.children) {
          if (!(mesh instanceof TreeBatch)) continue;
          mesh.intersectsFrustum(new THREE.Frustum());
          for (let i = 0; i < mesh.count; i++) {
            const matrix = new THREE.Matrix4();
            mesh.getMatrixAt(i, matrix);
            expect(matrix.determinant()).toBeGreaterThan(0);
            if (Math.floor(matrix.elements[12]) === x && Math.floor(matrix.elements[14]) === z) found.push(matrix);
          }
          mesh.onBeforeRender();
          mesh.onAfterRender();
        }
        return found;
      };
      const initial = atTile();
      expect(initial).toHaveLength(2);
      scene.triggerTreeFell(x, z);
      delete tile.obstacle;
      scene.syncObstacles(zone);
      scene.updateObstacles(0.7);
      expect(atTile()).toHaveLength(0);
      tile.obstacle = obstacle;
      scene.syncObstacles(zone);
      expect(atTile()).toEqual(initial);
    } finally {
      dispose();
    }
  });

  it('starts depleted hardwood pools empty and gives regrown hardwood the same sculpted pine tiers', () => {
    const { scene, zone, dispose } = fixture('quarry', true);
    try {
      const pools = scene.group.children.filter((mesh): mesh is THREE.InstancedMesh =>
        mesh instanceof THREE.InstancedMesh && [52, 120].includes(mesh.material.outlineObjectId));
      expect(pools).toHaveLength(2);
      expect(pools.map(mesh => mesh.count)).toEqual([0, 0]);
      const tile = getTile(zone, 3, 3)!;
      tile.obstacle = { kind: 'hardwood', hp: 4 };
      scene.syncObstacles(zone);
      expect(pools.map(mesh => mesh.count)).toEqual([1, 1]);
      checkClosedCrown(pools[1]!.geometry);
      delete tile.obstacle;
      scene.syncObstacles(zone);
      expect(pools.map(mesh => mesh.count)).toEqual([0, 0]);
    } finally {
      dispose();
    }
  });

  it('groups low understory along wooded edges and suppresses the whole group on edited tiles', () => {
    const { scene, zone, dispose } = fixture('homestead');
    try {
      const grass = scene.group.getObjectByName('clutter_grass') as THREE.InstancedMesh;
      const groups = new Map<number, number[]>();
      const matrix = new THREE.Matrix4();
      let field = 0;
      for (let i = 0; i < grass.count; i++) {
        grass.getMatrixAt(i, matrix);
        const x = Math.floor(matrix.elements[12]);
        const z = Math.floor(matrix.elements[14]);
        if (x >= 10 && x <= 22 && z >= 10 && z <= 22) field++;
        if (x !== 2 || z < 10 || z > 23) continue;
        const group = groups.get(z) ?? [];
        group.push(i);
        groups.set(z, group);
      }
      expect(field).toBeLessThan(90);
      const clusters = [...groups].filter(([, indices]) => indices.length >= 4);
      expect(clusters.length).toBeGreaterThan(1);
      const [z, group] = clusters[0]!;
      const tile = getTile(zone, 2, z)!;
      for (const tilled of [true, false]) {
        tile.tilled = tilled;
        scene.syncTilledTiles!(zone);
        for (const i of group) {
          grass.getMatrixAt(i, matrix);
          expect(matrix.determinant() > 0).toBe(!tilled);
        }
      }
    } finally {
      dispose();
    }
  });
});

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ELEVATION_HEIGHT, PORCH_HEIGHT } from '../game/collision';
import { GeometryBuilder, VALLEY_SKIRT_MARGIN } from '../render/GeometryBuilder';
import { addHeadwaters } from '../render/LanternFalls';
import { LightingController } from '../render/LightingController';
import { FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS, PixelTextures, SLOT_STRIDE_PX } from '../render/PixelTextures';
import type { PixelToonMaterial } from '../render/PixelToonMaterial';
import { TerrainGridEncoding, type TerrainSplatMaterial } from '../render/TerrainSplatMaterial';
import { WaterRenderer } from '../render/WaterRenderer';
import { buildQuarryScene, buildRiverbankScene } from '../render/ZoneBuilders';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OUTLINE } from '../render/layers';
import { createInitialWorldState, ensureZone, getTile, isStaticTilePassableFrom } from '../sim/grid';
import type { ZoneLayoutProp } from '../sim/state';

function fixture(id: 'riverbank' | 'quarry') {
  const zone = ensureZone(createInitialWorldState(1024), id);
  const textures = new PixelTextures();
  const lighting = new LightingController();
  const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
  const build = id === 'riverbank' ? buildRiverbankScene : buildQuarryScene;
  const scene = build(zone, textures.getSeasonBundle('spring'), lighting.sharedUniforms, water);
  function mesh(name: string) {
    const object = scene.group.getObjectByName(name);
    expect(object, name).toBeInstanceOf(THREE.Mesh);
    return object as THREE.Mesh<THREE.BufferGeometry, PixelToonMaterial>;
  }
  function prop(kind: ZoneLayoutProp['kind']) {
    return zone.props.find(p => p.kind === kind)!;
  }
  function dispose() {
    scene.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  }
  return { scene, zone, mesh, prop, textures, dispose };
}

function vertices(mesh: THREE.Mesh) {
  const position = mesh.geometry.getAttribute('position');
  return Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i));
}

function inside(p: THREE.Vector3, prop: ZoneLayoutProp) {
  return p.x >= prop.x && p.x <= prop.x + prop.width && p.z >= prop.y && p.z <= prop.y + prop.height;
}

describe('Breezy Riverbank and the lantern falls', () => {
  it('keeps the deck lanes, derby poles, ford, forage and open casting pool clear', () => {
    const { zone, prop, mesh, dispose } = fixture('riverbank');
    try {
      const bank = vertices(mesh('riverbank_craft'));
      const pier = prop('fishing_pier');
      const deck = bank.filter(p => inside(p, pier));
      expect(deck.some(p => p.y < -0.5)).toBe(true);
      expect(new Set(deck.filter(p => p.y === PORCH_HEIGHT).map(p => p.x)).size).toBeGreaterThan(20);
      const raised = deck.filter(p => p.y > PORCH_HEIGHT + 0.05);
      expect(raised.every(p => Math.abs(p.z - 13) >= 0.55)).toBe(true);
      for (const x of [13.7, 15.5, 17.3]) {
        expect(raised.some(p => Math.abs(p.x - x) < 0.1 && Math.abs(p.z - 12.14) < 0.1)).toBe(false);
      }
      const easel = prop('sora_easel');
      const painting = bank.filter(p => inside(p, easel) && p.z > 7.5 && p.y > 0.75);
      expect(new Set(painting.map(p => p.y)).size).toBeGreaterThanOrEqual(9);
      for (const name of ['clutter_lily', 'clutter_reed']) {
        const plants = mesh(name) as THREE.InstancedMesh<THREE.BufferGeometry, PixelToonMaterial>;
        const matrix = new THREE.Matrix4();
        for (let i = 0; i < plants.count; i++) {
          plants.getMatrixAt(i, matrix);
          const z = matrix.elements[14];
          expect(z < 11 || z > 15).toBe(true);
          expect(z < 18 || z > 19).toBe(true);
        }
      }
      const shore = bank.filter(p => !inside(p, pier) && !inside(p, easel));
      expect(shore.some(p => p.y > 1.5)).toBe(true);
      expect(shore.some(p => p.y < -0.1 && p.z > 19)).toBe(true);
      for (const p of [...shore, ...vertices(mesh('riverbank_foliage'))]) {
        expect(getTile(zone, Math.floor(p.x), Math.floor(p.z))?.ground).toBe('water');
        expect(p.z < 11 || p.z > 15).toBe(true);
        expect(inside(p, prop('stepping_stones'))).toBe(false);
      }
    } finally {
      dispose();
    }
  });

  it.each(['riverbank', 'quarry'] as const)('shares seasonal textures in one bounded foliage batch in %s', id => {
    const { scene, textures, mesh, dispose } = fixture(id);
    try {
      const plants = mesh(id + '_foliage');
      const geometry = plants.geometry;
      expect(plants.layers.isEnabled(LAYER_OUTLINE)).toBe(false);
      expect(geometry.index!.count / 3).toBeLessThan(2500);
      expect(Math.max(...geometry.getAttribute('aWindWeight').array)).toBeGreaterThan(0);
      const children = scene.group.children.slice();
      const structures = mesh(id === 'quarry' ? 'quarry_masonry' : 'riverbank_craft');
      expect(structures.geometry.index!.count / 3).toBeLessThan(3500);
      for (const season of ['summer', 'autumn', 'winter', 'spring'] as const) {
        const bundle = textures.getSeasonBundle(season);
        scene.applySeasonBundle(bundle);
        scene.update(1 / 60, 1);
        expect(plants.material.uniforms.uMap!.value).toBe(bundle.foliageAtlas);
        expect(structures.material.uniforms.uMap!.value).toBe(bundle.archAtlas);
        expect(plants.geometry).toBe(geometry);
        expect(scene.group.children).toEqual(children);
      }
    } finally {
      dispose();
    }
  });

  it('frames the raised water without filling the camera spot, stairs, shrine approach or mine landing', () => {
    const { mesh, zone, prop, dispose } = fixture('quarry');
    try {
      const stone = vertices(mesh('quarry_masonry'));
      const shrine = prop('glimmer_shrine');
      expect(stone.some(p => inside(p, shrine) && p.y >= ELEVATION_HEIGHT + 2)).toBe(true);
      const ledge = stone.filter(p => !inside(p, shrine) && p.z < 13);
      expect(ledge.some(p => p.z < 0 && p.x >= 25 && p.y > 3)).toBe(true);
      expect(ledge.some(p => p.x < 24 && p.y > 1.5)).toBe(true);
      const foliage = vertices(mesh('quarry_foliage'));
      const headwaters = addHeadwaters(new GeometryBuilder(), new GeometryBuilder()).build();
      const count = headwaters.getAttribute('position').count;
      expect(mesh('quarry_foliage').geometry.getAttribute('position').array.slice(0, count * 3))
        .toEqual(headwaters.getAttribute('position').array);
      headwaters.dispose();
      const reeds = foliage.slice(count);
      expect(reeds.length).toBeGreaterThan(0);
      for (const p of reeds) {
        expect(getTile(zone, Math.floor(p.x), Math.floor(p.z))?.ground).toBe('water');
        expect(p.z).toBeLessThan(13);
        expect(p.y).toBeLessThan(0.55);
      }
      for (const p of [...ledge, ...foliage.slice(0, count)]) {
        expect(p.x).toBeGreaterThanOrEqual(22);
        expect(p.z).toBeLessThan(8);
        expect(Math.hypot(p.x - 26.5, p.z - 4.5)).toBeGreaterThan(0.5);
        const tile = getTile(zone, Math.floor(p.x), Math.floor(p.z));
        if (tile?.ground === 'stone') expect(p.y).toBeLessThanOrEqual(1.875);
      }
      for (const x of [17, 18]) expect(isStaticTilePassableFrom(zone, x, 8, x, 7)).toBe(true);
      for (const x of [26, 27]) expect(isStaticTilePassableFrom(zone, x, 16, x, 15)).toBe(true);
    } finally {
      dispose();
    }
  });

  it('carries separate currents from the raised lip to the pool, dropping spray and thinning mist in one pool', () => {
    const { scene, mesh, dispose } = fixture('quarry');
    const released = vi.fn();
    try {
      const falls = mesh('quarry_cascades') as THREE.InstancedMesh<THREE.BufferGeometry, PixelToonMaterial>;
      expect(falls).toBeInstanceOf(THREE.InstancedMesh);
      expect(falls.layers.isEnabled(LAYER_FX)).toBe(true);
      expect(falls.count).toBeLessThanOrEqual(96);
      const matrices = falls.instanceMatrix;
      function sample(time: number) {
        scene.update(1 / 60, time);
        return Array.from({ length: falls.count }, (_, i) => {
          const matrix = new THREE.Matrix4();
          falls.getMatrixAt(i, matrix);
          const { x, y, z } = new THREE.Vector3().setFromMatrixPosition(matrix);
          return { x, y, z, size: matrix.determinant() };
        });
      }
      const start = sample(0.15);
      const next = sample(0.2);
      expect(falls.instanceMatrix).toBe(matrices);
      expect(sample(0.15)).toEqual(start);
      expect(start.every(p => p.x > 22 && p.x < 26 && p.size > 0)).toBe(true);
      const lip = start.filter(p => p.z <= 7 && Math.abs(p.y - 1.42) < 0.1);
      expect(new Set(lip.map(p => p.x)).size).toBeGreaterThanOrEqual(3);
      expect(start.some(p => p.z > 8 && p.y < 0)).toBe(true);
      expect(start.filter((p, i) => p.y > 0.3 && next[i]!.y < p.y && next[i]!.z > p.z).length).toBeGreaterThan(4);
      expect(start.some((p, i) => p.z > 8 && next[i]!.y > p.y && next[i]!.size < p.size)).toBe(true);
      falls.addEventListener('dispose', released);
    } finally {
      dispose();
    }
    expect(released).toHaveBeenCalledOnce();
  });

  it('relights the four-sided inlays and floating flame only after the final offering, across stage changes', () => {
    const { scene, prop, mesh, dispose } = fixture('quarry');
    try {
      const core = mesh('shrine_inlays');
      const flame = mesh('shrine_flame');
      const light = scene.pointLights.find(p => p.id === 'quarry_glimmer_shrine_glow')!;
      expect(core.layers.isEnabled(LAYER_EMISSIVE)).toBe(true);
      const glass = vertices(core);
      expect(glass.every(p => inside(p, prop('glimmer_shrine')))).toBe(true);
      for (const side of [-1, 1]) {
        expect(glass.some(p => side * (p.x - 20) > 0.6)).toBe(true);
        expect(glass.some(p => side * (p.z - 5) > 0.6)).toBe(true);
      }
      for (const stage of [0, 3, 4, 1, 4]) {
        scene.setRestorationStage!(stage);
        scene.update(1 / 60, stage);
        expect(flame.visible).toBe(stage === 4);
        if (stage === 4) expect(light.intensity).toBeGreaterThan(1);
        else expect(light.intensity).toBeLessThan(1);
        expect(core.material.uniforms.uEmissiveIntensity!.value > 1).toBe(stage === 4);
      }
    } finally {
      dispose();
    }
  });
});

describe('off-map quarry terrace', () => {
  it('breaks up the paving from the ruins to the outer rim without narrowing the raised stream', () => {
    const { zone, scene, dispose } = fixture('quarry');
    try {
      const terrain = scene.terrainMaterial as TerrainSplatMaterial;
      const { width, data } = terrain.terrainGridTexture.image;
      if (!data) throw new Error('Missing terrain grid');
      const { grass, stone, water } = TerrainGridEncoding.materialIds;
      const cell = (x: number, z: number) => {
        const i = ((z + VALLEY_SKIRT_MARGIN) * width + x + VALLEY_SKIRT_MARGIN) * 4;
        return [data[i], data[i + 1]];
      };
      const profiles = new Set<string>();
      for (let z = -VALLEY_SKIRT_MARGIN; z < 7; z++) {
        expect(cell(22, z)).toEqual([stone, 2]);
        expect(cell(23, z)).toEqual([water, 2]);
        expect(cell(24, z)).toEqual([water, 2]);
        if (z >= 0) {
          for (let x = 25; x < zone.width; x++) expect(cell(x, z)).toEqual([stone, 2]);
          continue;
        }
        const row = [];
        for (let x = 25; x < zone.width + VALLEY_SKIRT_MARGIN; x++) {
          const [ground, tier] = cell(x, z);
          expect(tier).toBe(2);
          expect([stone, grass]).toContain(ground);
          row.push(ground);
        }
        const green = row.filter(id => id === grass).length;
        expect(green, 'green shelf at z=' + z).toBeGreaterThanOrEqual(6);
        expect(row.length - green).toBeGreaterThanOrEqual(2);
        profiles.add(row.join(''));
      }
      expect(profiles.size).toBeGreaterThanOrEqual(12);
      for (let x = 31; x < 34; x++) {
        expect(cell(x, -8)).toEqual([grass, 2]);
        expect(cell(x, -7)).toEqual([grass, 2]);
      }
    } finally {
      dispose();
    }
  });

  it('plants repeatable seasonal groups and fractured rocks at multiple depths with an open glade', () => {
    const first = fixture('quarry');
    const second = fixture('quarry');
    try {
      const crowns = first.mesh('quarry_foliage');
      const rocks = first.mesh('quarry_masonry');
      for (const mesh of [crowns, rocks]) {
        const copy = second.mesh(mesh.name);
        expect(mesh.geometry.getAttribute('position').array).toEqual(copy.geometry.getAttribute('position').array);
      }
      const uv = crowns.geometry.getAttribute('uv');
      const canopy = vertices(crowns).filter((p, i) => {
        const column = Math.floor(uv.getX(i) * FOLIAGE_ATLAS_SPEC.width / SLOT_STRIDE_PX);
        return p.x > 25 && p.z < 0 && p.y > 2.5 && column === FOLIAGE_SLOTS.accentCanopy.col;
      });
      const outcrops = vertices(rocks).filter(p => p.x > 25 && p.z < -3 && p.y > 1.75);
      for (const group of [canopy, outcrops]) {
        expect(group.some(p => p.z < -12)).toBe(true);
        expect(group.some(p => p.z > -11 && p.z < -6)).toBe(true);
        expect(group.some(p => p.z > -6 && p.x > 30)).toBe(true);
        expect(group.some(p => p.x >= 31 && p.x <= 34 && p.z >= -8 && p.z <= -6)).toBe(false);
        expect(group.every(p => p.x < first.zone.width + VALLEY_SKIRT_MARGIN && p.z > -VALLEY_SKIRT_MARGIN)).toBe(true);
      }
    } finally {
      first.dispose();
      second.dispose();
    }
  });
});

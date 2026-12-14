import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleLightingState } from '../content/palette';
import { FARMHOUSE_ZONE } from '../content/zones/farmhouse';
import { PORCH_HEIGHT } from '../game/collision';
import { LightingController, MAX_POINT_LIGHTS } from '../render/LightingController';
import { buildFarmhouseScene, type FarmhouseSceneObjects } from '../render/MeshFactory';
import { PixelTextures } from '../render/PixelTextures';
import { PixelToonMaterial } from '../render/PixelToonMaterial';
import { LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE } from '../render/layers';
import { createInitialWorldState, ensureZone } from '../sim/grid';

describe('farmhouse cutaway', () => {
  let home: FarmhouseSceneObjects;
  let lighting: LightingController;
  let textures: PixelTextures;

  beforeEach(() => {
    lighting = new LightingController();
    textures = new PixelTextures();
    const zone = ensureZone(createInitialWorldState(139), 'farmhouse');
    home = buildFarmhouseScene(zone, textures.getSeasonBundle('spring'), lighting.sharedUniforms, 4, true);
    home.group.updateMatrixWorld();
  });

  afterEach(() => {
    home.dispose();
    textures.dispose();
    lighting.dispose();
  });

  it('covers each real landmark and leaves every walkable tile and both exit cells clear', () => {
    const { width, height, props } = FARMHOUSE_ZONE;
    const ray = new THREE.Raycaster();
    ray.layers.set(LAYER_OPAQUE);
    for (let z = 0; z < height; z++) {
      for (let x = 0; x < width; x++) {
        const prop = props.find(p => x >= p.x && x < p.x + p.width && z >= p.y && z < p.y + p.height);
        for (const dx of [0.25, 0.5, 0.75]) {
          for (const dz of [0.25, 0.5, 0.75]) {
            ray.set(new THREE.Vector3(x + dx, 4, z + dz), new THREE.Vector3(0, -1, 0));
            const hit = ray.intersectObject(home.group)[0]!;
            const rise = hit.point.y - PORCH_HEIGHT;
            if (!prop) {
              expect(rise, `walkable ${x},${z}`).toBeLessThan(0.045);
              expect(rise).toBeGreaterThanOrEqual(-0.0001);
            } else if (dx === 0.5 && dz === 0.5) {
              expect(rise, prop.id).toBeGreaterThan(0.3);
              expect(hit.object.castShadow).toBe(true);
            }
          }
        }
      }
    }
  });

  it('keeps finite, bounded geometry in the indoor draw budget including FX and hidden rewards', () => {
    let batches = 0;
    let triangles = 0;
    home.group.traverse(obj => {
      if (!(obj instanceof THREE.Mesh || obj instanceof THREE.Points)) return;
      const geometry: THREE.BufferGeometry = obj.geometry;
      batches += Math.max(1, geometry.groups.length);
      for (const attr of Object.values(geometry.attributes)) {
        expect(attr.array.every(Number.isFinite), obj.name).toBe(true);
      }
      if (obj instanceof THREE.Mesh) {
        triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
      }
      if (obj.parent === home.hoverReticle) return;
      const bounds = new THREE.Box3().setFromObject(obj);
      expect(bounds.min.x).toBeGreaterThanOrEqual(0);
      expect(bounds.min.z).toBeGreaterThanOrEqual(0);
      expect(bounds.max.x).toBeLessThanOrEqual(FARMHOUSE_ZONE.width);
      expect(bounds.max.z).toBeLessThanOrEqual(FARMHOUSE_ZONE.height);
      expect(bounds.min.y).toBeGreaterThanOrEqual(PORCH_HEIGHT - 0.8);
      expect(bounds.max.y).toBeLessThanOrEqual(PORCH_HEIGHT + 2.5);
    });
    expect(batches).toBeLessThanOrEqual(16);
    expect(triangles).toBeLessThan(6000);
    expect(home.pointLights.length).toBeLessThanOrEqual(MAX_POINT_LIGHTS);
  });

  it('cuts just the near upper walls for each view and restores them for shadows', () => {
    const camera = new THREE.OrthographicCamera();
    const scene = new THREE.Scene();
    const renderer = {} as THREE.WebGLRenderer;
    for (const x of [1, -1]) {
      for (const z of [1, -1]) {
        camera.position.set(x, 1, z);
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld();
        for (const [name, visible] of [
          ['farmhouse_backdrop_walls', z > 0],
          ['farmhouse_west_wall', x > 0],
          ['farmhouse_window', x > 0],
          ['farmhouse_cutaway_walls', true],
        ] as const) {
          const mesh = home.group.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, PixelToonMaterial>;
          mesh.onBeforeRender(renderer, scene, camera, mesh.geometry, mesh.material, new THREE.Group());
          expect(mesh.geometry.drawRange.count > 0, name).toBe(visible);
          if (mesh.castShadow) {
            mesh.onBeforeShadow(renderer, scene, camera, camera, mesh.geometry, mesh.material, new THREE.Group());
            expect(mesh.geometry.drawRange.count).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('retains each earned trophy independently of mastery and seasonal changes', () => {
    const crown = home.group.getObjectByName('farmhouse_mastery_crown')!;
    const trophies = [1, 2, 3, 4].map(n => home.group.getObjectByName(`farmhouse_trophy_${n}`)!);
    expect(home.isMasteryCrownVisible()).toBe(true);
    for (const stage of [4, 0, 3, 1, 2]) {
      home.setRestorationStage(stage);
      home.applySeasonBundle(textures.getSeasonBundle('winter'));
      for (const master of [false, true]) {
        home.setGrandMaster(master);
        expect(crown.visible).toBe(master);
        expect(home.getVisibleTrophyCount()).toBe(stage);
        trophies.forEach((mesh, i) => {
          expect(mesh.visible).toBe(i < stage);
          const box = new THREE.Box3().setFromObject(mesh);
          expect(box.min.x).toBeGreaterThan(9);
          expect(box.max.x).toBeLessThan(11);
          expect(box.min.y).toBeGreaterThan(PORCH_HEIGHT + 0.8);
          expect(box.max.z).toBeLessThan(2);
        });
      }
    }
  });

  it('fades daylight and drifting dust with the clock while local fire and candles brighten', () => {
    const shaft = home.group.getObjectByName('farmhouse_sunlight') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    const dust = home.group.getObjectByName('farmhouse_dust') as THREE.Points;
    const glass = home.group.getObjectByName('farmhouse_window') as THREE.Mesh<THREE.BufferGeometry, PixelToonMaterial>;
    const flame = home.group.getObjectByName('farmhouse_flame')!;
    const lamp = home.pointLights.find(light => light.id === 'farmhouse_bedside_lamp')!;
    const hearth = home.pointLights.find(light => light.id === 'farmhouse_hearth_fire')!;
    const ambient = lighting.sharedUniforms.uAmbientColor.value.clone();
    home.update(0, 1, sampleLightingState(720, 'spring', 'sunny'));
    const day = shaft.material.opacity;
    const lampDay = lamp.intensity!;
    const fireDay = hearth.intensity!;
    const height = flame.scale.y;
    const pane = glass.material.uniforms['uBaseColor']!.value.clone();
    const positions = dust.geometry.getAttribute('position');
    const initial = positions.array.slice();
    expect(day).toBeGreaterThan(0);
    expect(new THREE.Box3().setFromObject(shaft).intersectsBox(new THREE.Box3().setFromObject(glass))).toBe(true);
    expect(dust.layers.isEnabled(LAYER_FX)).toBe(true);
    expect(dust.layers.isEnabled(LAYER_OUTLINE)).toBe(false);
    home.update(0, 2, sampleLightingState(720, 'spring', 'rainy'));
    expect(shaft.material.opacity).toBeLessThan(day);
    expect(positions.array).not.toEqual(initial);
    expect(flame.scale.y).not.toBe(height);
    home.update(0, 1, sampleLightingState(1320, 'spring', 'sunny'));
    expect(shaft.visible).toBe(false);
    expect(dust.visible).toBe(false);
    expect(lamp.intensity).toBeGreaterThan(lampDay);
    expect(hearth.intensity).toBeGreaterThan(fireDay);
    home.applySeasonBundle(textures.getSeasonBundle('winter'));
    home.update(0, 1, sampleLightingState(390, 'winter', 'sunny'));
    expect(glass.material.uniforms['uBaseColor']!.value).not.toEqual(pane);
    expect(shaft.visible && dust.visible).toBe(true);
    expect(dust.geometry.getAttribute('position')).toBe(positions);
    expect(lighting.sharedUniforms.uAmbientColor.value).toEqual(ambient);
  });

  it('releases owned buffers and materials once including the reticle, leaving shared textures alone', () => {
    const disposed = vi.fn();
    const shared = vi.fn();
    const resources = new Set<THREE.BufferGeometry | THREE.Material>();
    home.group.traverse(obj => {
      if (!(obj instanceof THREE.Mesh || obj instanceof THREE.Points)) return;
      resources.add(obj.geometry);
      resources.add(obj.material);
    });
    for (const resource of resources) resource.addEventListener('dispose', disposed);
    textures.getSeasonBundle('spring').terrainAtlas.addEventListener('dispose', shared);
    home.dispose();
    home.dispose();
    expect(disposed).toHaveBeenCalledTimes(resources.size);
    expect(shared).not.toHaveBeenCalled();
  });
});

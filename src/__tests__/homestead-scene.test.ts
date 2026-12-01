import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  PLAYER_COLLISION_RADIUS,
  canOccupyPosition,
  computeHoverTileInRange,
  movePlayerWithCollision,
  samplePlayerGroundY,
} from '../game/collision';
import { QA_PRESETS, type QAPresetName, parseQAQueryParams } from '../game/qaConfig';
import { createGameStore } from '../game/store';
import { t } from '../i18n';
import { CharacterRig } from '../render/CharacterRig';
import { LightingController } from '../render/LightingController';
import { buildHomesteadScene } from '../render/MeshFactory';
import { PixelTextures } from '../render/PixelTextures';
import { PixelToonMaterial } from '../render/PixelToonMaterial';
import { WaterRenderer } from '../render/WaterRenderer';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE, LAYER_WATER } from '../render/layers';
import { createInitialWorldState } from '../sim/grid';
import type { Season } from '../sim/state';

describe('homestead collision & locomotion bounds', () => {
  it('allows walking on spawn yard and blocks farmhouse, pond water, fences, and outer bounds', () => {
    const world = createInitialWorldState(1024);
    const homestead = world.zones.homestead;

    expect(canOccupyPosition(homestead, 17.5, 7.5, 17.5, 7.5)).toBe(true);
    expect(canOccupyPosition(homestead, 17.5, 7.5, 17.5, 4.5)).toBe(false);
    expect(canOccupyPosition(homestead, 25.5, 18.5, 27.5, 18.5)).toBe(false);
    expect(canOccupyPosition(homestead, 13.5, 7.5, 13.5, 8.5)).toBe(false);
    expect(canOccupyPosition(homestead, 23.5, 0.5, 23.5, -0.5)).toBe(false);
    expect(canOccupyPosition(homestead, 17.5, 27.5, 17.5, 28.5)).toBe(false);
  });

  it('slides smoothly along obstacles and climbs the NW bluff stairs while blocking cliff drops', () => {
    const world = createInitialWorldState(1024);
    const homestead = world.zones.homestead;

    const slide = movePlayerWithCollision(homestead, 17.5, 6.4, 0.25, -0.35, PLAYER_COLLISION_RADIUS);
    expect(slide.x).toBeGreaterThan(17.5);
    expect(slide.z).toBeGreaterThanOrEqual(6.0);

    const climb = movePlayerWithCollision(homestead, 7.5, 8.3, 0, -0.5, PLAYER_COLLISION_RADIUS);
    expect(climb.z).toBeLessThan(8.0);
    expect(samplePlayerGroundY(homestead, 7.5, 7.5)).toBeGreaterThan(0.5);

    expect(canOccupyPosition(homestead, 5.5, 8.5, 5.5, 7.5)).toBe(false);
    expect(samplePlayerGroundY(homestead, 7.5, 8.5)).toBeGreaterThan(0);
    expect(samplePlayerGroundY(homestead, 7.5, 8.5)).toBeLessThan(samplePlayerGroundY(homestead, 7.5, 7.5));
  });

  it('computes hover tile interaction range accurately within 2.2 tiles', () => {
    expect(computeHoverTileInRange(17.5, 7.5, 17, 7)).toBe(true);
    expect(computeHoverTileInRange(17.5, 7.5, 19, 7)).toBe(true);
    expect(computeHoverTileInRange(17.5, 7.5, 20, 7)).toBe(false);
  });
});

describe('QA query param and preset parsing', () => {
  it('defines all 7 required visual QA presets with valid parameters', () => {
    const expectedPresets: QAPresetName[] = [
      'dawn',
      'noon',
      'golden',
      'rainy_night',
      'lantern_night',
      'winter_snow',
      'occlusion_test',
    ];
    expect(Object.keys(QA_PRESETS).sort()).toEqual([...expectedPresets].sort());
    expect(QA_PRESETS.occlusion_test.playerPosition.z).toBeLessThan(2);
    expect(QA_PRESETS.winter_snow.season).toBe('winter');
    expect(QA_PRESETS.winter_snow.weather).toBe('rainy');
  });

  it('parses ?qa=1 URL parameters and ignores overrides when qa flag is absent', () => {
    expect(parseQAQueryParams('?season=winter&hud=0')).toEqual({ enabled: false });

    const parsed = parseQAQueryParams(
      '?qa=1&preset=golden&season=autumn&day=11&minute=1050&weather=breezy&yaw=2&hud=0&lang=en',
    );
    expect(parsed).toEqual({
      enabled: true,
      preset: 'golden',
      season: 'autumn',
      day: 11,
      minuteOfDay: 1050,
      weather: 'breezy',
      cameraYawIndex: 2,
      hudVisible: false,
      locale: 'en',
    });

    const zhParsed = parseQAQueryParams('?qa=true&lang=zh&hud=1&day=99');
    expect(zhParsed.enabled).toBe(true);
    expect(zhParsed.locale).toBe('zh-CN');
    expect(zhParsed.hudVisible).toBe(true);
    expect(zhParsed.day).toBe(14);
  });
});

describe('game store seasonal and i18n updates', () => {
  it('updates locale, HUD visibility, pause state, and seasonal/weather snapshots cleanly', () => {
    const store = createGameStore();
    expect(store.getState().locale).toBe('zh-CN');
    expect(store.getState().hudVisible).toBe(true);
    expect(store.getState().season).toBe('spring');

    store.getState().toggleLocale();
    expect(store.getState().locale).toBe('en');
    expect(t(store.getState().locale, 'zones.homestead')).toBe('Glimmer Homestead');

    store.getState().setSeason('winter');
    store.getState().setWeather('rainy');
    store.getState().setHudVisible(false);
    store.getState().setPaused(true);

    const state = store.getState();
    expect(state.season).toBe('winter');
    expect(state.weather).toBe('rainy');
    expect(state.hudVisible).toBe(false);
    expect(state.paused).toBe(true);
    expect(t('zh-CN', 'weather.snowfall')).toBe('降雪');
    expect(t('en', 'weather.snowfall')).toBe('Snowfall');
  });
});

describe('PixelTextures filtering and seasonal palette craft', () => {
  it('enforces SRGBColorSpace, LinearFilter, and generateMipmaps=false for fwidth sharp sampling', () => {
    const textures = new PixelTextures();
    const seasons: Season[] = ['spring', 'summer', 'autumn', 'winter'];
    const terrainIds: string[] = [];

    for (const season of seasons) {
      const bundle = textures.getSeasonBundle(season);
      terrainIds.push(bundle.terrainAtlas.uuid);
      for (const tex of [bundle.terrainAtlas, bundle.archAtlas, bundle.foliageAtlas, bundle.emissiveAtlas]) {
        expect(tex.colorSpace).toBe(THREE.SRGBColorSpace);
        expect(tex.minFilter).toBe(THREE.LinearFilter);
        expect(tex.magFilter).toBe(THREE.LinearFilter);
        expect(tex.generateMipmaps).toBe(false);
      }
    }

    expect(new Set(terrainIds).size).toBe(4);
    textures.dispose();
  });

  it('builds homestead meshes and CharacterRig with selective LAYER_OUTLINE, LAYER_WATER, LAYER_EMISSIVE, and occlusionCutout', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const built = buildHomesteadScene(
      world.zones.homestead,
      textures.getSeasonBundle('spring'),
      lighting.sharedUniforms,
      water,
    );

    expect(built.pointLights.length).toBeGreaterThanOrEqual(8);
    expect(built.waterMeshes).toHaveLength(2);
    for (const wm of built.waterMeshes) {
      expect(wm.layers.isEnabled(LAYER_WATER)).toBe(true);
      expect(wm.layers.isEnabled(LAYER_OPAQUE)).toBe(false);
      expect(wm.layers.isEnabled(LAYER_OUTLINE)).toBe(false);
    }

    let outlineCount = 0;
    let nonOutlineOpaqueCount = 0;
    let emissiveCount = 0;
    let occlusionCount = 0;

    built.group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.layers.isEnabled(LAYER_OPAQUE)) {
        if (obj.layers.isEnabled(LAYER_OUTLINE)) {
          outlineCount += 1;
        } else {
          nonOutlineOpaqueCount += 1;
        }
      }
      if (obj.layers.isEnabled(LAYER_EMISSIVE)) {
        emissiveCount += 1;
      }
      if (obj.material instanceof PixelToonMaterial && obj.material.uniforms['uOcclusionCutout']?.value === 1) {
        occlusionCount += 1;
      }
    });

    expect(outlineCount).toBeGreaterThanOrEqual(15);
    expect(nonOutlineOpaqueCount).toBeGreaterThanOrEqual(4);
    expect(emissiveCount).toBe(2);
    expect(occlusionCount).toBeGreaterThanOrEqual(4);

    built.updateHoverReticle(world.zones.homestead, { x: 17, y: 7, inRange: true }, 0.5);
    expect(built.hoverReticle.visible).toBe(true);
    let reticleFxCount = 0;
    built.hoverReticle.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.layers.isEnabled(LAYER_FX)) {
        reticleFxCount += 1;
      }
    });
    expect(reticleFxCount).toBe(1);

    const rig = new CharacterRig(lighting.sharedUniforms);
    let rigMeshes = 0;
    rig.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        rigMeshes += 1;
        expect(obj.layers.isEnabled(LAYER_OPAQUE)).toBe(true);
        expect(obj.layers.isEnabled(LAYER_OUTLINE)).toBe(true);
      }
    });
    expect(rigMeshes).toBe(6);
    expect(rig.material.outlineObjectId).toBe(200);

    rig.dispose();
    built.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });
});

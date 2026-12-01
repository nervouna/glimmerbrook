import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ITEM_LIST } from '../content/items';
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
import { HUD, QATelemetryBadge } from '../ui/HUD';
import { ItemIcon, hasDedicatedItemIcon } from '../ui/ItemIcon';
import { CharacterRig } from '../render/CharacterRig';
import { AnimalRenderer } from '../render/AnimalRenderer';
import { CropBatchRenderer } from '../render/CropMeshes';
import { LightingController } from '../render/LightingController';
import { buildHomesteadScene, samplePondBasinY } from '../render/MeshFactory';
import { PlaceableRenderer } from '../render/PlaceableRenderer';
import {
  ARCH_ATLAS_SPEC,
  ARCH_SLOTS,
  PixelTextures,
  SLOT_GUTTER_PX,
  SLOT_INNER_SIZE,
  SLOT_STRIDE_PX,
} from '../render/PixelTextures';
import { PixelToonMaterial } from '../render/PixelToonMaterial';
import { WaterRenderer } from '../render/WaterRenderer';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE, LAYER_WATER } from '../render/layers';
import { buildCoop, addChickenToCoop } from '../sim/animals';
import { createInitialWorldState, getTile } from '../sim/grid';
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
  it('defines all visual QA presets with valid parameters', () => {
    const expectedPresets: QAPresetName[] = [
      'dawn',
      'noon',
      'golden',
      'rainy_night',
      'lantern_night',
      'winter_snow',
      'occlusion_test',
      'farming_showcase',
      'farmhouse_interior',
      'ledger_preview',
      'square_dusk',
      'riverbank_golden',
      'quarry_shrine',
      'summer_homestead',
      'autumn_homestead',
      'fishing_demo',
      'fishing_caught',
      'townsfolk_dialogue',
      'craft_coop_showcase',
      'shop_preview',
      'journal_crafting_preview',
      'restoration_windmill',
      'restoration_finale',
      'festival_spring',
      'festival_summer',
      'festival_autumn',
      'festival_winter',
      'title_diorama',
      'almanac_preview',
      'photo_mode_preview',
    ];
    expect(Object.keys(QA_PRESETS).sort()).toEqual([...expectedPresets].sort());
    expect(QA_PRESETS.occlusion_test.playerPosition.z).toBeLessThan(2);
    expect(QA_PRESETS.winter_snow.season).toBe('winter');
    expect(QA_PRESETS.winter_snow.weather).toBe('rainy');
    expect(QA_PRESETS.farming_showcase.minuteOfDay).toBe(570);
    expect(QA_PRESETS.farmhouse_interior.activeZone).toBe('farmhouse');
    expect(QA_PRESETS.ledger_preview.activeZone).toBe('farmhouse');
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
    expect(zhParsed.telemetry).toBeUndefined();

    expect(parseQAQueryParams('?telemetry=1')).toEqual({ enabled: false });
    expect(parseQAQueryParams('?qa=1&telemetry=1')).toEqual({
      enabled: true,
      telemetry: true,
    });
    expect(parseQAQueryParams('?qa=1&telemetry=0')).toEqual({
      enabled: true,
      telemetry: false,
    });

    const world = createInitialWorldState(1024);
    const occPos = QA_PRESETS.occlusion_test.playerPosition;
    expect(canOccupyPosition(world.zones.homestead, occPos.x, occPos.z, occPos.x, occPos.z)).toBe(true);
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
    expect(state.qaTelemetryEnabled).toBe(false);
    expect(state.qaTelemetry).toBeNull();

    store.getState().setQATelemetry(true, {
      drawCalls: 64,
      triangles: 22000,
      jsFrameMs: 1.5,
      webglRenderer: 'TestGL',
      heapMB: 40,
      consoleErrors: 0,
      cameraYawIndex: 0,
      playerTile: { x: 17, y: 7 },
      minuteOfDay: 390,
      season: 'spring',
      weather: 'sunny',
      activeZone: 'homestead',
      gold: 150,
      stamina: 100,
      selectedSlot: 0,
      lowResWidth: 569,
      lowResHeight: 320,
    });
    expect(store.getState().qaTelemetryEnabled).toBe(true);
    expect(store.getState().qaTelemetry?.drawCalls).toBe(64);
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
    expect(nonOutlineOpaqueCount).toBeGreaterThanOrEqual(6);
    expect(emissiveCount).toBe(2);
    expect(occlusionCount).toBeGreaterThanOrEqual(6);

    const archOcclusionMats = built.archMaterials.filter(
      (m) => m.uniforms['uOcclusionCutout']?.value === 1,
    );
    expect(archOcclusionMats.length).toBeGreaterThanOrEqual(5);
    for (const m of archOcclusionMats) {
      expect(m.uniforms['uOcclusionRadius']?.value).toBeCloseTo(0.095, 4);
      expect(m.uniforms['uOcclusionInnerRadius']?.value).toBeCloseTo(0.052, 4);
    }

    let windowEmissiveIntensity: number | null = null;
    built.group.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh &&
        obj.layers.isEnabled(LAYER_EMISSIVE) &&
        !(obj instanceof THREE.InstancedMesh) &&
        obj.material instanceof PixelToonMaterial
      ) {
        windowEmissiveIntensity = obj.material.uniforms['uEmissiveIntensity']?.value as number;
      }
    });
    expect(windowEmissiveIntensity).not.toBeNull();
    expect(windowEmissiveIntensity!).toBeGreaterThanOrEqual(0.78);
    expect(windowEmissiveIntensity!).toBeLessThanOrEqual(0.92);

    let terrainBbox: THREE.Box3 | null = null;
    built.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material === built.terrainMaterial) {
        obj.geometry.computeBoundingBox();
        terrainBbox = obj.geometry.boundingBox?.clone() ?? null;
      }
    });
    expect(terrainBbox).not.toBeNull();
    expect(terrainBbox!.min.x).toBeLessThanOrEqual(-12);
    expect(terrainBbox!.max.x).toBeGreaterThanOrEqual(48);
    expect(terrainBbox!.min.z).toBeLessThanOrEqual(-12);
    expect(terrainBbox!.max.z).toBeGreaterThanOrEqual(44);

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

  it('sculpts Homestead Pond basin smoothly along radial curves without a blocky 2x2 step pit', () => {
    const world = createInitialWorldState(1024);
    const homestead = world.zones.homestead;

    const centerY = samplePondBasinY(homestead, 29.0, 20.0);
    const shoreCardinalY = samplePondBasinY(homestead, 26.0, 20.0);
    const shoreCornerY = samplePondBasinY(homestead, 27.0, 18.0);
    expect(centerY).toBeLessThanOrEqual(-1.1);
    expect(shoreCardinalY).toBeGreaterThanOrEqual(-0.22);
    expect(shoreCornerY).toBeGreaterThanOrEqual(-0.22);

    let prevY = centerY;
    for (let r = 0.25; r <= 3.0; r += 0.25) {
      const y = samplePondBasinY(homestead, 29.0 - r, 20.0);
      expect(y).toBeGreaterThanOrEqual(prevY - 1e-5);
      expect(y - prevY).toBeLessThan(0.18);
      prevY = y;
    }

    const yCard = samplePondBasinY(homestead, 29.0 - 1.4, 20.0);
    const yDiag = samplePondBasinY(homestead, 29.0 - 1.4 * Math.SQRT1_2, 20.0 - 1.4 * Math.SQRT1_2);
    expect(Math.abs(yCard - yDiag)).toBeLessThan(0.08);
  });

  it('paints organic non-striped winter snow drifts on terracotta roof tiles', () => {
    const textures = new PixelTextures();
    const winter = textures.getSeasonBundle('winter');
    const data = (winter.archAtlas.image as { data: Uint8Array }).data;
    const ox = ARCH_SLOTS.roofTerracotta.col * SLOT_STRIDE_PX + SLOT_GUTTER_PX;
    const oy = ARCH_SLOTS.roofTerracotta.row * SLOT_STRIDE_PX + SLOT_GUTTER_PX;

    let fullSnowRows = 0;
    let fullBareRows = 0;
    for (let ly = 0; ly < SLOT_INNER_SIZE; ly += 1) {
      let whiteCount = 0;
      for (let lx = 0; lx < SLOT_INNER_SIZE; lx += 1) {
        const idx = ((oy + ly) * ARCH_ATLAS_SPEC.width + (ox + lx)) * 4;
        const r = data[idx] ?? 0;
        const g = data[idx + 1] ?? 0;
        const b = data[idx + 2] ?? 0;
        if (r > 180 && g > 195 && b > 215) {
          whiteCount += 1;
        }
      }
      if (whiteCount === SLOT_INNER_SIZE) fullSnowRows += 1;
      if (whiteCount === 0) fullBareRows += 1;
    }

    expect(fullSnowRows).toBeLessThan(8);
    expect(fullBareRows).toBeLessThan(8);
    textures.dispose();
  });

  it('renders data-testid="qa-telemetry" in QATelemetryBadge while omitting it from default HUD', () => {
    const cleanHtml = renderToStaticMarkup(createElement(HUD));
    expect(cleanHtml).not.toContain('data-testid="qa-telemetry"');

    const telHtml = renderToStaticMarkup(
      createElement(QATelemetryBadge, {
        telemetry: {
          drawCalls: 72,
          triangles: 31500,
          jsFrameMs: 1.85,
          webglRenderer: 'AngleTest',
          heapMB: 42,
          consoleErrors: 0,
          cameraYawIndex: 1,
          playerTile: { x: 17, y: 1 },
          minuteOfDay: 720,
          season: 'spring',
          weather: 'sunny',
          activeZone: 'homestead',
          gold: 150,
          stamina: 100,
          selectedSlot: 0,
          lowResWidth: 569,
          lowResHeight: 320,
        },
      }),
    );
    expect(telHtml).toContain('data-testid="qa-telemetry"');
    expect(telHtml).toContain('drawCalls: 72');
    expect(telHtml).toContain('triangles: 31500');
    expect(telHtml).toContain('jsFrameMs: 1.85');
    expect(telHtml).toContain('renderer: AngleTest');
    expect(telHtml).toContain('consoleErrors: 0');
    expect(telHtml).toContain('yaw: 1');
    expect(telHtml).toContain('tile: 17,1');
    expect(telHtml).toContain('lowRes: 569x320');
  });

  it('provides dedicated 16x16 pixel icons for all 83 items and syncs DayEndLedger & PauseModal store state', () => {
    expect(ITEM_LIST.length).toBe(83);
    for (const item of ITEM_LIST) {
      expect(hasDedicatedItemIcon(item.id), `missing pixel icon for ${item.id}`).toBe(true);
      const svg = renderToStaticMarkup(createElement(ItemIcon, { itemId: item.id, size: 32 }));
      expect(svg).toContain('shape-rendering="crispEdges"');
    }

    const hudHtml = renderToStaticMarkup(createElement(HUD));
    expect(hudHtml).toContain('data-testid="hotbar"');
    expect(hudHtml).toContain('data-testid="stamina-bar"');
    expect(hudHtml).toContain('data-testid="objective-pill"');

    const store = createGameStore();
    store.getState().setDayEndLedger(
      true,
      {
        totalDay: 4,
        items: [{ itemId: 'tulip', quality: 1, count: 2, unitPrice: 143, totalPrice: 286 }],
        totalGold: 286,
      },
      true,
    );
    expect(store.getState().dayEndLedgerOpen).toBe(true);
    expect(store.getState().dayEndPassedOut).toBe(true);
    expect(store.getState().dayEndSummary?.totalGold).toBe(286);

    store.getState().setPauseModalOpen(true);
    expect(store.getState().pauseModalOpen).toBe(true);
  });

  it('batches all 12 craftables into <= 4 meshes and AnimalRenderer into <= 7 meshes staying under 120 pass-weighted draw calls', () => {
    const world = createInitialWorldState(1024);
    const homestead = world.zones.homestead;
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const built = buildHomesteadScene(
      homestead,
      textures.getSeasonBundle('spring'),
      lighting.sharedUniforms,
      water,
    );
    const cropRenderer = new CropBatchRenderer(lighting.sharedUniforms, textures.getSeasonBundle('spring'));
    const placeableRenderer = new PlaceableRenderer(lighting.sharedUniforms);
    const animalRenderer = new AnimalRenderer(lighting.sharedUniforms);
    const rig = new CharacterRig(lighting.sharedUniforms);

    buildCoop(world);
    addChickenToCoop(world, 'chestnut', 'Pebble');
    addChickenToCoop(world, 'silkie', 'Ash');
    addChickenToCoop(world, 'golden', 'Buttercup');
    world.coop.hayInTrough = 8;
    world.coop.nestEggs = [{ itemId: 'golden_egg', count: 2, quality: 1 }];

    const craftableIds = [
      'furnace',
      'sprinkler_basic',
      'sprinkler_quality',
      'preserve_jar',
      'mayo_maker',
      'lantern',
      'fence',
      'path_stone',
      'path_wood',
      'chest',
      'planter',
      'scarecrow',
    ];
    craftableIds.forEach((id, idx) => {
      const tx = 10 + (idx % 6);
      const ty = 10 + Math.floor(idx / 6);
      const t = getTile(homestead, tx, ty)!;
      delete t.obstacle;
      t.placeable =
        id === 'furnace'
          ? {
              id,
              processing: {
                inputItemId: 'copper_ore',
                inputQuality: 0,
                outputItemId: 'copper_bar',
                outputCount: 1,
                readyAtTotalMinutes: world.calendar.totalMinutes,
              },
            }
          : id === 'chest'
            ? { id, colorTag: 'azure', inventory: [] }
            : { id };
    });

    built.setCoopBuilt?.(true);
    cropRenderer.syncFromZone(homestead);
    placeableRenderer.syncFromZone(homestead, 'spring', world.calendar.totalMinutes);
    animalRenderer.syncFromWorld(world);
    animalRenderer.triggerChickenPet(world.coop.chickens[0]!.id);
    animalRenderer.update(0.05, 0.5);

    expect(placeableRenderer.getMeshCount()).toBeLessThanOrEqual(4);
    expect(placeableRenderer.getPointLights().length).toBeGreaterThanOrEqual(2);
    expect(animalRenderer.getMeshCount()).toBeLessThanOrEqual(7);
    expect(animalRenderer.getChickenWorldPositions()).toHaveLength(4);

    const countPassCalls = (root: THREE.Object3D): number => {
      let calls = 0;
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
        let ancestorsVisible = true;
        let p = obj.parent;
        while (p) {
          if (!p.visible) {
            ancestorsVisible = false;
            break;
          }
          p = p.parent;
        }
        if (!ancestorsVisible) return;
        if (obj.layers.isEnabled(LAYER_OPAQUE)) calls += 1;
        if (obj.layers.isEnabled(LAYER_OUTLINE)) calls += 1;
        if (obj.layers.isEnabled(LAYER_EMISSIVE)) calls += 1;
        if (obj.layers.isEnabled(LAYER_WATER)) calls += 1;
        if (obj.layers.isEnabled(LAYER_FX)) calls += 1;
        if (obj.castShadow) calls += 1;
      });
      return calls;
    };

    const totalPassCalls =
      countPassCalls(built.group) +
      countPassCalls(cropRenderer.group) +
      countPassCalls(placeableRenderer.group) +
      countPassCalls(animalRenderer.group) +
      countPassCalls(rig.root);

    expect(totalPassCalls).toBeLessThan(120);

    rig.dispose();
    animalRenderer.dispose();
    placeableRenderer.dispose();
    cropRenderer.dispose();
    built.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });
});

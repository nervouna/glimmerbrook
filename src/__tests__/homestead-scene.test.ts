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
import {
  GeometryBuilder,
  buildFarmhouseScene,
  buildHomesteadScene,
  buildLowProfileFlowerGeometry,
  buildMeadowGrassTuftGeometry,
  buildTwigClumpGeometry,
  buildWeedClumpGeometry,
  samplePondBasinY,
} from '../render/MeshFactory';
import { PALETTE } from '../content/palette';
import { NpcRenderer } from '../render/NpcRenderer';
import { PlaceableRenderer } from '../render/PlaceableRenderer';
import { buildRiverbankScene, buildSquareScene } from '../render/ZoneBuilders';
import {
  ARCH_ATLAS_SPEC,
  ARCH_SLOTS,
  FOLIAGE_ATLAS_SPEC,
  FOLIAGE_SLOTS,
  PixelTextures,
  SLOT_GUTTER_PX,
  SLOT_INNER_SIZE,
  SLOT_STRIDE_PX,
} from '../render/PixelTextures';
import { PixelToonMaterial } from '../render/PixelToonMaterial';
import { WaterRenderer } from '../render/WaterRenderer';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE, LAYER_WATER } from '../render/layers';
import { buildCoop, addChickenToCoop } from '../sim/animals';
import { buildBarn } from '../sim/barn';
import { createInitialWorldState, ensureZone, getTile } from '../sim/grid';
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
      'heart_event_preview',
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
      'kitchen_preview',
      'cavern_strata',
      'ranch_barn_showcase',
      'brookside_projects',
      'wildsong_garden',
      'wildsong_score',
      'winter_automation',
      'mastery_showcase',
    ];
    expect(Object.keys(QA_PRESETS).sort()).toEqual([...expectedPresets].sort());
    expect(QA_PRESETS.occlusion_test.playerPosition.z).toBeLessThan(2);
    expect(QA_PRESETS.winter_snow.season).toBe('winter');
    expect(QA_PRESETS.winter_snow.weather).toBe('rainy');
    expect(QA_PRESETS.farming_showcase.minuteOfDay).toBe(570);
    expect(QA_PRESETS.farmhouse_interior.activeZone).toBe('farmhouse');
    expect(QA_PRESETS.brookside_projects.activeZone).toBe('square');
    expect(QA_PRESETS.wildsong_score.minuteOfDay).toBe(1170);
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
    expect(built.hoverReticleMaterial.vertexColors).toBe(true);
    expect(built.hoverReticleMaterial.color.getHexString()).toBe('ffd966');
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

    const npc = new NpcRenderer(lighting.sharedUniforms);
    expect(npc.getMeshCount()).toBe(5);
    npc.dispose();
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

  it('provides dedicated 16x16 pixel icons for all 135 items and syncs DayEndLedger & PauseModal store state', () => {
    expect(ITEM_LIST.length).toBe(135);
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
      'firefly_jar',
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

function measurePassTriangles(root: THREE.Object3D): {
  rawMeshTriangles: number;
  opaqueTriangles: number;
  outlineTriangles: number;
  shadowTriangles: number;
  waterFxTriangles: number;
  allPassTriangles: number;
} {
  let rawMeshTriangles = 0;
  let opaqueTriangles = 0;
  let outlineTriangles = 0;
  let shadowTriangles = 0;
  let waterFxTriangles = 0;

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

    const geom = obj.geometry;
    const index = geom.getIndex();
    const pos = geom.getAttribute('position');
    const baseTris = index ? index.count / 3 : pos ? pos.count / 3 : 0;
    const instanceCount = obj instanceof THREE.InstancedMesh ? obj.count : 1;
    const tris = baseTris * instanceCount;
    if (tris <= 0) return;

    rawMeshTriangles += tris;
    if (obj.layers.isEnabled(LAYER_OPAQUE)) opaqueTriangles += tris;
    if (obj.layers.isEnabled(LAYER_OUTLINE)) outlineTriangles += tris;
    if (obj.layers.isEnabled(LAYER_OPAQUE) && obj.castShadow) shadowTriangles += tris;
    if (obj.layers.isEnabled(LAYER_WATER) || obj.layers.isEnabled(LAYER_FX)) {
      waterFxTriangles += tris;
    }
  });

  return {
    rawMeshTriangles,
    opaqueTriangles,
    outlineTriangles,
    shadowTriangles,
    waterFxTriangles,
    allPassTriangles: opaqueTriangles + outlineTriangles + shadowTriangles + waterFxTriangles,
  };
}

function getVisibleInstancedPositionsInTile(
  root: THREE.Object3D,
  meshName: string,
  tx: number,
  ty: number,
): THREE.Vector3[] {
  const results: THREE.Vector3[] = [];
  const mat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.InstancedMesh) || obj.name !== meshName || !obj.visible) return;
    for (let i = 0; i < obj.count; i += 1) {
      obj.getMatrixAt(i, mat);
      mat.decompose(pos, quat, scale);
      if (scale.x <= 0.01 || scale.y <= 0.01 || scale.z <= 0.01) continue;
      if (pos.x >= tx && pos.x < tx + 1 && pos.z >= ty && pos.z < ty + 1) {
        results.push(pos.clone());
      }
    }
  });
  return results;
}

function meshHasVertexInsideBox(
  root: THREE.Object3D,
  meshName: string,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
): boolean {
  let found = false;
  root.traverse((obj) => {
    if (found || !(obj instanceof THREE.Mesh) || obj.name !== meshName || !obj.visible) return;
    const pos = obj.geometry.getAttribute('position');
    if (!pos) return;
    for (let i = 0; i < pos.count; i += 1) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      if (vx >= minX && vx <= maxX && vy >= minY && vy <= maxY && vz >= minZ && vz <= maxZ) {
        found = true;
        return;
      }
    }
  });
  return found;
}

describe('visual craft polish, dynamic props, and GPU triangle budget', () => {
  it('suppresses decorative grass instances on tilled tiles and restores them when untilled', () => {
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

    const occupiedTiles: Array<{ x: number; y: number }> = [];
    for (let y = 10; y <= 22; y += 1) {
      for (let x = 10; x <= 22; x += 1) {
        if (getVisibleInstancedPositionsInTile(built.group, 'clutter_grass', x, y).length > 0) {
          occupiedTiles.push({ x, y });
        }
      }
    }
    expect(occupiedTiles.length).toBeGreaterThan(5);

    const sampleTiles = occupiedTiles.slice(0, 6);
    for (const coord of sampleTiles) {
      getTile(homestead, coord.x, coord.y)!.tilled = true;
    }
    built.syncTilledTiles?.(homestead);

    for (const coord of sampleTiles) {
      expect(
        getVisibleInstancedPositionsInTile(built.group, 'clutter_grass', coord.x, coord.y),
        `expected grass suppressed on tilled tile (${coord.x},${coord.y})`,
      ).toHaveLength(0);
    }

    for (const coord of sampleTiles) {
      getTile(homestead, coord.x, coord.y)!.tilled = false;
    }
    built.syncTilledTiles?.(homestead);

    for (const coord of sampleTiles) {
      expect(
        getVisibleInstancedPositionsInTile(built.group, 'clutter_grass', coord.x, coord.y).length,
        `expected grass restored on untilled tile (${coord.x},${coord.y})`,
      ).toBeGreaterThan(0);
    }

    built.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('builds Homestead signposts, Riverbank stepping stones/signposts, and Square lanterns/planters dynamically from zone.props', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const bundle = textures.getSeasonBundle('spring');

    const customHomestead = structuredClone(world.zones.homestead);
    customHomestead.props.push(
      { id: 'homestead_signpost_north', kind: 'signpost', x: 21, y: 9, width: 1, height: 1, walkable: false },
      { id: 'homestead_signpost_east', kind: 'signpost', x: 26, y: 12, width: 1, height: 1, walkable: false },
    );
    const builtHomestead = buildHomesteadScene(customHomestead, bundle, lighting.sharedUniforms, water);
    expect(meshHasVertexInsideBox(builtHomestead.group, 'prop_signposts', 21.1, 21.9, 0.2, 1.5, 9.1, 9.9)).toBe(true);
    expect(meshHasVertexInsideBox(builtHomestead.group, 'prop_signposts', 26.1, 26.9, 0.2, 1.5, 12.1, 12.9)).toBe(true);

    const customRiverbank = structuredClone(ensureZone(world, 'riverbank'));
    const stonesProp = customRiverbank.props.find((p) => p.kind === 'stepping_stones')!;
    stonesProp.x = 11;
    stonesProp.width = 10;
    const rbSignpost = customRiverbank.props.find((p) => p.kind === 'signpost')!;
    rbSignpost.x = 8;
    rbSignpost.y = 10;
    const builtRiverbank = buildRiverbankScene(customRiverbank, bundle, lighting.sharedUniforms, water);
    for (let x = 11; x <= 20; x += 1) {
      expect(
        meshHasVertexInsideBox(builtRiverbank.group, 'prop_stepping_stones', x + 0.05, x + 0.95, -0.5, 0.2, 18.05, 18.95),
        `missing stepping stone at x=${x}`,
      ).toBe(true);
    }
    expect(meshHasVertexInsideBox(builtRiverbank.group, 'prop_signposts', 8.1, 8.9, 0.2, 1.5, 10.1, 10.9)).toBe(true);
    expect(meshHasVertexInsideBox(builtRiverbank.group, 'prop_signposts', 7.1, 7.9, 0.2, 1.5, 11.1, 11.9)).toBe(false);

    const customSquare = structuredClone(ensureZone(world, 'square'));
    const movedLantern = customSquare.props.find((p) => p.id === 'sq_lantern_nw')!;
    movedLantern.x = 11;
    movedLantern.y = 12;
    const movedPlanter = customSquare.props.find((p) => p.id === 'sq_planter_nw')!;
    movedPlanter.x = 12;
    movedPlanter.y = 12;
    const builtSquare = buildSquareScene(customSquare, bundle, lighting.sharedUniforms, water);
    expect(builtSquare.pointLights.some((l) => l.id === 'sq_lantern_nw' && Math.abs(l.position.x - 11.75) < 0.05 && Math.abs(l.position.z - 12.5) < 0.05)).toBe(true);
    expect(meshHasVertexInsideBox(builtSquare.group, 'square_props', 12.1, 12.9, 0.0, 0.6, 12.1, 12.9)).toBe(true);
    expect(builtSquare.group.getObjectByName('square_buildings')).toBeDefined();
    const roofsObj = builtSquare.group.getObjectByName('square_roofs') as THREE.Mesh;
    expect(roofsObj).toBeDefined();
    const roofColors = roofsObj.geometry.getAttribute('color') as THREE.BufferAttribute;
    const distinctRoofTints = new Set<string>();
    for (let i = 0; i < roofColors.count; i += 1) {
      distinctRoofTints.add(
        `${Math.round(roofColors.getX(i) * 20)},${Math.round(roofColors.getY(i) * 20)},${Math.round(roofColors.getZ(i) * 20)}`,
      );
    }
    expect(distinctRoofTints.size).toBeGreaterThanOrEqual(5);
    expect(builtSquare.group.getObjectByName('prop_lantern_posts')).toBeDefined();

    builtSquare.dispose();
    builtRiverbank.dispose();
    builtHomestead.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('keeps multi-pass GPU triangle counts for Homestead and Brookside Square within the <=150k optimized budget', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const bundle = textures.getSeasonBundle('spring');
    const squareZone = ensureZone(world, 'square');

    const homesteadBuilt = buildHomesteadScene(world.zones.homestead, bundle, lighting.sharedUniforms, water);
    const squareBuilt = buildSquareScene(squareZone, bundle, lighting.sharedUniforms, water);
    const cropRenderer = new CropBatchRenderer(lighting.sharedUniforms, bundle);
    const placeableRenderer = new PlaceableRenderer(lighting.sharedUniforms);
    const animalRenderer = new AnimalRenderer(lighting.sharedUniforms);
    const rig = new CharacterRig(lighting.sharedUniforms);
    const npcRenderer = new NpcRenderer(lighting.sharedUniforms);

    cropRenderer.syncFromZone(world.zones.homestead);
    placeableRenderer.syncFromZone(world.zones.homestead, 'spring', world.calendar.totalMinutes);
    animalRenderer.syncFromWorld(world);
    npcRenderer.update(world, 0.016, 0);

    const hsZoneStats = measurePassTriangles(homesteadBuilt.group);
    const sqZoneStats = measurePassTriangles(squareBuilt.group);
    const sharedCharsAndActors =
      measurePassTriangles(cropRenderer.group).allPassTriangles +
      measurePassTriangles(placeableRenderer.group).allPassTriangles +
      measurePassTriangles(animalRenderer.group).allPassTriangles +
      measurePassTriangles(rig.root).allPassTriangles +
      measurePassTriangles(npcRenderer.group).allPassTriangles;

    const homesteadTotalAllPass = hsZoneStats.allPassTriangles + sharedCharsAndActors;
    const squareTotalAllPass = sqZoneStats.allPassTriangles + measurePassTriangles(npcRenderer.group).allPassTriangles + measurePassTriangles(rig.root).allPassTriangles;

    expect(homesteadTotalAllPass).toBeLessThan(150_000);
    expect(squareTotalAllPass).toBeLessThan(150_000);

    npcRenderer.dispose();
    rig.dispose();
    animalRenderer.dispose();
    placeableRenderer.dispose();
    cropRenderer.dispose();
    squareBuilt.dispose();
    homesteadBuilt.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('disables occlusion cutout dither on farmhouse interior cutaway front walls and softens shoreline foam', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });

    expect(water.material.uniforms['uFoamDepth']?.value as number).toBeLessThanOrEqual(0.14);

    const fhZone = ensureZone(world, 'farmhouse');
    const fh = buildFarmhouseScene(fhZone, textures.getSeasonBundle('spring'), lighting.sharedUniforms);
    const cutawayWall = fh.group.getObjectByName('farmhouse_cutaway_walls') as THREE.Mesh | undefined;
    expect(cutawayWall).toBeDefined();
    expect((cutawayWall!.material as PixelToonMaterial).uniforms['uOcclusionCutout']?.value).toBe(0);

    const rbZone = structuredClone(ensureZone(world, 'riverbank'));
    const forageTile = getTile(rbZone, 9, 10)!;
    forageTile.forage = { itemId: 'wild_daffodil', quality: 0 };
    const rbBuilt = buildRiverbankScene(rbZone, textures.getSeasonBundle('spring'), lighting.sharedUniforms, water);
    const forageSparkles = rbBuilt.group.getObjectByName('forage_sparkles') as THREE.InstancedMesh | undefined;
    expect(forageSparkles).toBeDefined();
    expect(forageSparkles!.layers.isEnabled(LAYER_FX)).toBe(true);
    rbBuilt.update(0.016, 0.4);
    expect(forageSparkles!.visible).toBe(true);
    expect(forageSparkles!.count).toBeGreaterThan(0);

    const forageInst = rbBuilt.group.getObjectByName('clutter_forage') as THREE.InstancedMesh;
    const matA = new THREE.Matrix4();
    const matB = new THREE.Matrix4();
    forageInst.getMatrixAt(0, matA);
    rbBuilt.update(0.016, 1.1);
    forageInst.getMatrixAt(0, matB);
    expect(matA.elements[13]).not.toBeCloseTo(matB.elements[13]!, 4);

    rbBuilt.dispose();
    fh.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('renders Homestead clutter_weed as thick outlined 3D brambles with seasonal swap and sickle-clear sync while keeping grass/flowers un-outlined', () => {
    const weedGeom = buildWeedClumpGeometry();
    weedGeom.computeBoundingBox();
    const bb = weedGeom.boundingBox!;
    const width = bb.max.x - bb.min.x;
    const depth = bb.max.z - bb.min.z;
    const height = bb.max.y - bb.min.y;
    const maxHoriz = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x), Math.abs(bb.min.z), Math.abs(bb.max.z));
    const triCount = weedGeom.getIndex()
      ? weedGeom.getIndex()!.count / 3
      : weedGeom.getAttribute('position').count / 3;

    expect(width).toBeGreaterThanOrEqual(0.65);
    expect(width).toBeCloseTo(0.7091, 3);
    expect(depth).toBeGreaterThanOrEqual(0.65);
    expect(depth).toBeCloseTo(0.73, 4);
    expect(height).toBeGreaterThanOrEqual(0.48);
    expect(height).toBeCloseTo(0.54, 4);
    expect(maxHoriz).toBeLessThanOrEqual(0.42);
    expect(maxHoriz).toBeCloseTo(0.37, 4);
    expect(triCount).toBeLessThanOrEqual(140);
    expect(triCount).toBe(126);
    weedGeom.dispose();

    const twigGeom = buildTwigClumpGeometry();
    expect(twigGeom.getAttribute('position').count).toBeGreaterThan(0);
    twigGeom.dispose();

    const world = createInitialWorldState(1024);
    const homestead = world.zones.homestead;
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const spring = textures.getSeasonBundle('spring');
    const autumn = textures.getSeasonBundle('autumn');
    const built = buildHomesteadScene(homestead, spring, lighting.sharedUniforms, water);

    const weedMesh = built.group.getObjectByName('clutter_weed') as THREE.InstancedMesh | undefined;
    expect(weedMesh).toBeDefined();
    expect(weedMesh!.layers.isEnabled(LAYER_OPAQUE)).toBe(true);
    expect(weedMesh!.layers.isEnabled(LAYER_OUTLINE)).toBe(true);
    expect(weedMesh!.castShadow).toBe(false);
    expect(weedMesh!.receiveShadow).toBe(true);
    expect(weedMesh!.material).toBeInstanceOf(PixelToonMaterial);
    const weedMat = weedMesh!.material as PixelToonMaterial;
    expect(weedMat.outlineObjectId).toBe(201);
    expect(weedMat.instanceIdStride).toBe(1);
    expect(weedMat.side).toBe(THREE.FrontSide);
    expect(weedMat.uniforms['uMap']?.value).toBe(spring.foliageAtlas);

    weedMesh!.geometry.computeBoundingBox();
    const meshBb = weedMesh!.geometry.boundingBox!;
    expect(meshBb.max.x - meshBb.min.x).toBeGreaterThanOrEqual(0.65);
    expect(meshBb.max.z - meshBb.min.z).toBeGreaterThanOrEqual(0.65);
    expect(meshBb.max.y - meshBb.min.y).toBeGreaterThanOrEqual(0.48);
    expect(
      Math.max(Math.abs(meshBb.min.x), Math.abs(meshBb.max.x), Math.abs(meshBb.min.z), Math.abs(meshBb.max.z)),
    ).toBeLessThanOrEqual(0.42);

    built.applySeasonBundle(autumn);
    expect(weedMat.uniforms['uMap']?.value).toBe(autumn.foliageAtlas);

    const grassMesh = built.group.getObjectByName('clutter_grass') as THREE.InstancedMesh | undefined;
    const flowerMesh = built.group.getObjectByName('clutter_flower') as THREE.InstancedMesh | undefined;
    expect(grassMesh).toBeDefined();
    expect(flowerMesh).toBeDefined();
    expect(grassMesh!.layers.isEnabled(LAYER_OPAQUE)).toBe(true);
    expect(grassMesh!.layers.isEnabled(LAYER_OUTLINE)).toBe(false);
    expect(flowerMesh!.layers.isEnabled(LAYER_OPAQUE)).toBe(true);
    expect(flowerMesh!.layers.isEnabled(LAYER_OUTLINE)).toBe(false);

    let weedCoord: { x: number; y: number } | null = null;
    for (let y = 1; y < homestead.height - 1 && !weedCoord; y += 1) {
      for (let x = 1; x < homestead.width - 1; x += 1) {
        if (getTile(homestead, x, y)?.obstacle?.kind === 'weed') {
          weedCoord = { x, y };
          break;
        }
      }
    }
    expect(weedCoord).not.toBeNull();
    expect(getVisibleInstancedPositionsInTile(built.group, 'clutter_weed', weedCoord!.x, weedCoord!.y)).toHaveLength(1);

    delete getTile(homestead, weedCoord!.x, weedCoord!.y)!.obstacle;
    expect(built.syncObstacles(homestead)).toBe(true);
    expect(getVisibleInstancedPositionsInTile(built.group, 'clutter_weed', weedCoord!.x, weedCoord!.y)).toHaveLength(0);

    built.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('emits closed 6-face thick sloped roof slabs with fascia & gable bargeboards in GeometryBuilder, Farmhouse, Coop & Barn', () => {
    const isClosedAndOutward = (geom: THREE.BufferGeometry): boolean => {
      const pos = geom.getAttribute('position');
      const norm = geom.getAttribute('normal');
      const idx = geom.getIndex();
      if (!pos || !norm || !idx) return false;
      const keyOf = (i: number) =>
        `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
      const edgeCounts = new Map<string, number>();
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      const c = new THREE.Vector3();
      const ab = new THREE.Vector3();
      const ac = new THREE.Vector3();
      const faceN = new THREE.Vector3();
      const vN = new THREE.Vector3();

      for (let t = 0; t < idx.count; t += 3) {
        const i0 = idx.getX(t);
        const i1 = idx.getX(t + 1);
        const i2 = idx.getX(t + 2);
        a.set(pos.getX(i0), pos.getY(i0), pos.getZ(i0));
        b.set(pos.getX(i1), pos.getY(i1), pos.getZ(i1));
        c.set(pos.getX(i2), pos.getY(i2), pos.getZ(i2));
        ab.subVectors(b, a);
        ac.subVectors(c, a);
        faceN.crossVectors(ab, ac);
        if (faceN.lengthSq() > 1e-10) {
          faceN.normalize();
          vN.set(norm.getX(i0), norm.getY(i0), norm.getZ(i0)).normalize();
          if (faceN.dot(vN) < 0.99) return false;
        }
        for (const [u, v] of [
          [i0, i1],
          [i1, i2],
          [i2, i0],
        ] as const) {
          const k = `${keyOf(u)}->${keyOf(v)}`;
          edgeCounts.set(k, (edgeCounts.get(k) ?? 0) + 1);
        }
      }

      for (const [k, count] of edgeCounts.entries()) {
        const sep = k.indexOf('->');
        const rev = `${k.slice(sep + 2)}->${k.slice(0, sep)}`;
        if (edgeCounts.get(rev) !== count) return false;
      }
      return true;
    };

    const hasNormalMatching = (
      geom: THREE.BufferGeometry,
      pred: (nx: number, ny: number, nz: number, px: number, py: number, pz: number) => boolean,
    ): boolean => {
      const pos = geom.getAttribute('position');
      const norm = geom.getAttribute('normal');
      for (let i = 0; i < pos.count; i += 1) {
        if (
          pred(
            norm.getX(i),
            norm.getY(i),
            norm.getZ(i),
            pos.getX(i),
            pos.getY(i),
            pos.getZ(i),
          )
        ) {
          return true;
        }
      }
      return false;
    };

    for (const [zLow, zHigh, thickness] of [
      [1.5, 4.0, undefined],
      [7.0, 4.0, 0.28],
    ] as const) {
      const b = new GeometryBuilder();
      b.addSlopedRoofSlab(14.5, 21.5, 2.0, 4.0, zLow, zHigh, thickness, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta);
      const g = b.build();
      const expectedThickness = thickness ?? 0.26;
      expect(expectedThickness).toBeGreaterThanOrEqual(0.24);
      expect(isClosedAndOutward(g), `slab zLow=${zLow} not closed/outward`).toBe(true);
      expect(hasNormalMatching(g, (_nx, ny) => ny > 0.4)).toBe(true);
      expect(hasNormalMatching(g, (_nx, ny) => ny < -0.4)).toBe(true);
      const signLow = Math.sign(zLow - zHigh);
      const signHigh = Math.sign(zHigh - zLow);
      expect(
        hasNormalMatching(
          g,
          (nx, ny, nz, _px, _py, pz) =>
            Math.abs(nx) < 0.05 && Math.abs(ny) < 0.05 && nz * signLow > 0.95 && Math.abs(pz - zLow) < 1e-4,
        ),
      ).toBe(true);
      expect(
        hasNormalMatching(
          g,
          (nx, ny, nz, _px, _py, pz) =>
            Math.abs(nx) < 0.05 && Math.abs(ny) < 0.05 && nz * signHigh > 0.95 && Math.abs(pz - zHigh) < 1e-4,
        ),
      ).toBe(true);
      expect(
        hasNormalMatching(g, (nx, ny, nz, px) => nx < -0.95 && Math.abs(ny) < 0.05 && Math.abs(nz) < 0.05 && Math.abs(px - 14.5) < 1e-4),
      ).toBe(true);
      expect(
        hasNormalMatching(g, (nx, ny, nz, px) => nx > 0.95 && Math.abs(ny) < 0.05 && Math.abs(nz) < 0.05 && Math.abs(px - 21.5) < 1e-4),
      ).toBe(true);

      const pos = g.getAttribute('position');
      let minEaveY = Infinity;
      let maxEaveY = -Infinity;
      for (let i = 0; i < pos.count; i += 1) {
        if (Math.abs(pos.getZ(i) - zLow) < 1e-4) {
          minEaveY = Math.min(minEaveY, pos.getY(i));
          maxEaveY = Math.max(maxEaveY, pos.getY(i));
        }
      }
      expect(maxEaveY - minEaveY).toBeCloseTo(expectedThickness, 4);
      g.dispose();
    }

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

    const fhRoof = built.group.getObjectByName('farmhouse_roof') as THREE.Mesh | undefined;
    expect(fhRoof).toBeDefined();
    const fhGeom = fhRoof!.geometry;
    expect(hasNormalMatching(fhGeom, (_nx, ny) => ny > 0.4)).toBe(true);
    expect(hasNormalMatching(fhGeom, (_nx, ny) => ny < -0.4)).toBe(true);
    expect(hasNormalMatching(fhGeom, (nx, ny) => nx < -0.9 && Math.abs(ny) < 0.1)).toBe(true);
    expect(hasNormalMatching(fhGeom, (nx, ny) => nx > 0.9 && Math.abs(ny) < 0.1)).toBe(true);
    expect(hasNormalMatching(fhGeom, (_nx, ny, nz) => nz < -0.9 && Math.abs(ny) < 0.1)).toBe(true);
    expect(hasNormalMatching(fhGeom, (_nx, ny, nz) => nz > 0.9 && Math.abs(ny) < 0.1)).toBe(true);

    const fhPos = fhGeom.getAttribute('position');
    let southEaveMinY = Infinity;
    let southEaveMaxY = -Infinity;
    for (let i = 0; i < fhPos.count; i += 1) {
      if (Math.abs(fhPos.getZ(i) - 7.0625) < 0.02) {
        southEaveMinY = Math.min(southEaveMinY, fhPos.getY(i));
        southEaveMaxY = Math.max(southEaveMaxY, fhPos.getY(i));
      }
    }
    expect(southEaveMaxY - southEaveMinY).toBeGreaterThanOrEqual(0.24);

    buildCoop(world);
    buildBarn(world);
    const animalRenderer = new AnimalRenderer(lighting.sharedUniforms);
    animalRenderer.syncFromWorld(world);
    const coopMesh = animalRenderer.group.getObjectByName('coop_structure') as THREE.Mesh | undefined;
    const barnMesh = animalRenderer.group.getObjectByName('barn_structure') as THREE.Mesh | undefined;
    expect(coopMesh).toBeDefined();
    expect(barnMesh).toBeDefined();

    const roofColorMatches = (mesh: THREE.Mesh, yMin: number, hexTarget: string): boolean => {
      const pos = mesh.geometry.getAttribute('position');
      const col = mesh.geometry.getAttribute('color');
      const target = new THREE.Color(hexTarget);
      for (let i = 0; i < pos.count; i += 1) {
        if (pos.getY(i) >= yMin) {
          const dr = Math.abs(col.getX(i) - target.r);
          const dg = Math.abs(col.getY(i) - target.g);
          const db = Math.abs(col.getZ(i) - target.b);
          if (dr < 0.03 && dg < 0.03 && db < 0.03) return true;
        }
      }
      return false;
    };
    expect(roofColorMatches(coopMesh!, 1.35, PALETTE.warmBark)).toBe(true);
    expect(roofColorMatches(barnMesh!, 1.8, PALETTE.warmBark)).toBe(true);
    expect(animalRenderer.getMeshCount()).toBeLessThanOrEqual(11);

    animalRenderer.dispose();
    built.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('subdivides all sloped roof, eaveTrim, and vergeTrim faces to <= 2.05 units along X and slope for 7-tile roofs', () => {
    for (const [zLow, zHigh] of [
      [7.0625, 4.0],
      [1.5625, 4.0],
    ] as const) {
      const yLow = 1.9375;
      const yHigh = 4.125;
      const slopeLen = Math.hypot(zHigh - zLow, yHigh - yLow);
      expect(slopeLen).toBeGreaterThan(2.5);

      const builder = new GeometryBuilder();
      builder.addSlopedRoofSlab(14.5, 21.5, yLow, yHigh, zLow, zHigh, 0.28, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta, {
        eaveTrim: true,
        vergeTrim: true,
      });
      const geom = builder.build();
      const pos = geom.getAttribute('position');
      const uv = geom.getAttribute('uv');
      const idx = geom.getIndex();
      expect(idx).not.toBeNull();
      expect(idx!.count).toBeGreaterThan(0);

      for (let t = 0; t < idx!.count; t += 3) {
        const verts = [idx!.getX(t), idx!.getX(t + 1), idx!.getX(t + 2)] as const;
        for (const [a, b] of [
          [verts[0], verts[1]],
          [verts[1], verts[2]],
          [verts[2], verts[0]],
        ] as const) {
          const dx = Math.abs(pos.getX(b) - pos.getX(a));
          const slopeEdge = Math.hypot(pos.getY(b) - pos.getY(a), pos.getZ(b) - pos.getZ(a));
          expect(dx).toBeLessThanOrEqual(2.05);
          expect(slopeEdge).toBeLessThanOrEqual(2.05);

          const texelDu = Math.abs(uv.getX(b) - uv.getX(a)) * ARCH_ATLAS_SPEC.width;
          const texelDv = Math.abs(uv.getY(b) - uv.getY(a)) * ARCH_ATLAS_SPEC.height;
          expect(texelDu).toBeLessThanOrEqual(32 + 1e-4);
          expect(texelDv).toBeLessThanOrEqual(32 + 1e-4);
        }
      }

      geom.dispose();
    }
  });

  it('builds compact upward-normal meadow grass tufts and flower stems while keeping grassTuft opaque', () => {
    const tuftGeom = buildMeadowGrassTuftGeometry();
    tuftGeom.computeBoundingBox();
    const bb = tuftGeom.boundingBox!;
    expect(bb.min.y).toBeGreaterThanOrEqual(-1e-4);
    expect(bb.max.y).toBeGreaterThanOrEqual(0.14);
    expect(bb.max.y).toBeLessThanOrEqual(0.24);
    const tuftTriCount = tuftGeom.getIndex()
      ? tuftGeom.getIndex()!.count / 3
      : tuftGeom.getAttribute('position').count / 3;
    expect(tuftTriCount).toBeGreaterThanOrEqual(4);

    const tuftNormals = tuftGeom.getAttribute('normal');
    for (let i = 0; i < tuftNormals.count; i += 1) {
      expect(tuftNormals.getY(i)).toBeGreaterThanOrEqual(0.94);
    }
    tuftGeom.dispose();

    const flowerGeom = buildLowProfileFlowerGeometry();
    const flowerNormals = flowerGeom.getAttribute('normal');
    for (let i = 0; i < flowerNormals.count; i += 1) {
      expect(flowerNormals.getY(i)).toBeGreaterThanOrEqual(0.94);
    }
    flowerGeom.dispose();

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

    const grassMesh = built.group.getObjectByName('clutter_grass') as THREE.InstancedMesh | undefined;
    expect(grassMesh).toBeDefined();
    expect(grassMesh!.layers.isEnabled(LAYER_OPAQUE)).toBe(true);
    expect(grassMesh!.layers.isEnabled(LAYER_OUTLINE)).toBe(false);
    expect(grassMesh!.castShadow).toBe(false);
    expect(grassMesh!.receiveShadow).toBe(true);
    const grassMat = grassMesh!.material as PixelToonMaterial;
    expect(grassMat.uniforms['uWindAmp']?.value as number).toBeLessThanOrEqual(0.025);

    grassMesh!.geometry.computeBoundingBox();
    const meshBb = grassMesh!.geometry.boundingBox!;
    expect(meshBb.max.y - meshBb.min.y).toBeLessThanOrEqual(0.24);
    const meshNormals = grassMesh!.geometry.getAttribute('normal');
    for (let i = 0; i < meshNormals.count; i += 1) {
      expect(meshNormals.getY(i)).toBeGreaterThanOrEqual(0.9);
    }

    const ox = FOLIAGE_SLOTS.grassTuft.col * SLOT_STRIDE_PX + SLOT_GUTTER_PX;
    const oy = FOLIAGE_SLOTS.grassTuft.row * SLOT_STRIDE_PX + SLOT_GUTTER_PX;
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      const bundle = textures.getSeasonBundle(season);
      const data = (bundle.foliageAtlas.image as { data: Uint8Array }).data;
      for (let ly = 0; ly < SLOT_INNER_SIZE; ly += 1) {
        for (let lx = 0; lx < SLOT_INNER_SIZE; lx += 1) {
          const idx = ((oy + ly) * FOLIAGE_ATLAS_SPEC.width + (ox + lx)) * 4;
          expect(data[idx + 3]).toBe(255);
        }
      }
      if (season === 'spring') {
        const baseIdx = ((oy + SLOT_INNER_SIZE - 1) * FOLIAGE_ATLAS_SPEC.width + ox + 1) * 4;
        const darkLeafGreen = Number.parseInt(PALETTE.springLeafDark.slice(3, 5), 16);
        expect(data[baseIdx + 1]!).toBeGreaterThan(darkLeafGreen + 15);
      }
    }

    built.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });
});

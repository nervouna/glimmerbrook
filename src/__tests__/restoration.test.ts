import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../audio/AudioEngine';
import { FoleySynth } from '../audio/FoleySynth';
import { QA_PRESETS } from '../game/qaConfig';
import { DICTIONARIES } from '../i18n';
import { LightingController } from '../render/LightingController';
import { buildFarmhouseScene, buildHomesteadScene } from '../render/MeshFactory';
import { NpcRenderer } from '../render/NpcRenderer';
import { PixelTextures } from '../render/PixelTextures';
import { SkyLanternFX } from '../render/SkyLanternFX';
import { WaterRenderer } from '../render/WaterRenderer';
import { buildQuarryScene, buildSquareScene } from '../render/ZoneBuilders';
import { LAYER_EMISSIVE, LAYER_OPAQUE } from '../render/layers';
import { sleepAndAdvanceDay } from '../sim/economy';
import { createInitialWorldState, ensureZone, isWalkable, usePortal } from '../sim/grid';
import { addItemToInventory } from '../sim/inventory';
import {
  collectWindmillOutput,
  completeRestorationStage1,
  completeRestorationStage2,
  completeRestorationStage3,
  depositWheatToWindmill,
  doesItemMatchShrinePillar,
  offerToShrine,
} from '../sim/restoration';
import { SaveValidationError, deserializeSave, serializeSave } from '../sim/save';
import { CelebrationOverlay } from '../ui/CelebrationOverlay';
import { RestorationModal } from '../ui/RestorationModal';
import { WindmillModal } from '../ui/WindmillModal';

function countInventoryItem(world: ReturnType<typeof createInitialWorldState>, itemId: string): number {
  return world.player.inventory.reduce(
    (sum, stack) => (stack && stack.itemId === itemId ? sum + stack.count : sum),
    0,
  );
}

describe('4-stage Valley Restoration arc & Windmill milling kernel', () => {
  it('completes Stage 1 Bridge Repair, deducts resources, clears broken_bridge prop, and unlocks Quarry', () => {
    const world = createInitialWorldState(1024);
    expect(world.restorationStage).toBe(0);
    expect(world.windmill).toEqual({
      queuedWheat: 0,
      readyFlour: 0,
      readyHay: 0,
      readyAtTotalDay: 0,
    });
    expect(world.shrineOfferings).toEqual({
      artisan: false,
      fish: false,
      hearth: false,
      harvest: false,
    });
    expect(isWalkable(world.zones.homestead, 17, 28)).toBe(false);

    const quarryPortal = world.zones.homestead.portals.find((p) => p.targetZone === 'quarry')!;
    expect(usePortal(world, quarryPortal).changed).toBe(false);

    const failRes = completeRestorationStage1(world);
    expect(failRes.changed).toBe(false);
    expect(world.restorationStage).toBe(0);
    expect(world.player.gold).toBe(150);

    addItemToInventory(world.player.inventory, 'wood', 40, 0);
    addItemToInventory(world.player.inventory, 'stone', 30, 0);
    world.player.gold = 500;

    const okRes = completeRestorationStage1(world);
    expect(okRes.changed).toBe(true);
    expect(world.restorationStage).toBe(1);
    expect(world.player.gold).toBe(100);
    expect(countInventoryItem(world, 'wood')).toBe(5);
    expect(countInventoryItem(world, 'stone')).toBe(5);
    expect(world.zones.homestead.props.some((p) => p.kind === 'broken_bridge')).toBe(false);
    expect(isWalkable(world.zones.homestead, 17, 28)).toBe(true);
    expect(
      okRes.events.some((e) => e.type === 'RESTORATION_STAGE_COMPLETE' && e.stage === 1),
    ).toBe(true);

    const portalRes = usePortal(world, quarryPortal);
    expect(portalRes.changed).toBe(true);
    expect(world.activeZone).toBe('quarry');
  });

  it('completes Stage 2 Coop commission, builds Coop, and adds starter Cream chick Pip', () => {
    const world = createInitialWorldState(2048);
    expect(completeRestorationStage2(world).changed).toBe(false);

    world.restorationStage = 1;
    addItemToInventory(world.player.inventory, 'wood', 55, 0);
    addItemToInventory(world.player.inventory, 'stone', 30, 0);
    addItemToInventory(world.player.inventory, 'copper_bar', 6, 0);
    world.player.gold = 950;

    const res = completeRestorationStage2(world);
    expect(res.changed).toBe(true);
    expect(world.restorationStage).toBe(2);
    expect(world.player.gold).toBe(150);
    expect(countInventoryItem(world, 'wood')).toBe(5);
    expect(countInventoryItem(world, 'stone')).toBe(5);
    expect(countInventoryItem(world, 'copper_bar')).toBe(1);
    expect(world.coop.built).toBe(true);
    expect(world.coop.chickens).toHaveLength(1);
    expect(world.coop.chickens[0]).toMatchObject({
      id: 'chick_starter',
      name: 'Pip',
      variant: 'cream',
    });
    expect(
      res.events.some((e) => e.type === 'RESTORATION_STAGE_COMPLETE' && e.stage === 2),
    ).toBe(true);
  });

  it('completes Stage 3 Windmill and mills Golden Wheat into Artisan Flour + Hay overnight', () => {
    const world = createInitialWorldState(3072);
    addItemToInventory(world.player.inventory, 'golden_wheat', 4, 0);
    expect(depositWheatToWindmill(world, 2).changed).toBe(false);

    world.restorationStage = 2;
    addItemToInventory(world.player.inventory, 'wood', 65, 0);
    addItemToInventory(world.player.inventory, 'stone', 35, 0);
    addItemToInventory(world.player.inventory, 'copper_bar', 8, 0);
    addItemToInventory(world.player.inventory, 'gold_bar', 5, 0);
    world.player.gold = 1700;

    const stage3Res = completeRestorationStage3(world);
    expect(stage3Res.changed).toBe(true);
    expect(world.restorationStage).toBe(3);
    expect(world.player.gold).toBe(200);
    expect(countInventoryItem(world, 'wood')).toBe(5);
    expect(countInventoryItem(world, 'stone')).toBe(5);
    expect(countInventoryItem(world, 'copper_bar')).toBe(2);
    expect(countInventoryItem(world, 'gold_bar')).toBe(1);
    expect(
      stage3Res.events.some((e) => e.type === 'RESTORATION_STAGE_COMPLETE' && e.stage === 3),
    ).toBe(true);

    const depRes = depositWheatToWindmill(world, 3);
    expect(depRes.changed).toBe(true);
    expect(countInventoryItem(world, 'golden_wheat')).toBe(1);
    expect(world.windmill.queuedWheat).toBe(3);
    expect(world.windmill.readyAtTotalDay).toBe(world.calendar.totalDay + 1);
    expect(collectWindmillOutput(world).changed).toBe(false);

    sleepAndAdvanceDay(world, false);
    expect(world.windmill.queuedWheat).toBe(0);
    expect(world.windmill.readyFlour).toBe(3);
    expect(world.windmill.readyHay).toBe(3);

    const collectRes = collectWindmillOutput(world);
    expect(collectRes.changed).toBe(true);
    expect(world.windmill.readyFlour).toBe(0);
    expect(world.windmill.readyHay).toBe(0);
    expect(countInventoryItem(world, 'artisan_flour')).toBe(3);
    expect(countInventoryItem(world, 'hay')).toBe(3);
    expect(world.discoveredItems).toContain('artisan_flour');
    expect(world.discoveredItems).toContain('hay');
  });

  it('validates all 4 Shrine pillar offerings and triggers Stage 4 Sky-Lantern Finale', () => {
    const world = createInitialWorldState(4096);
    world.restorationStage = 3;

    expect(doesItemMatchShrinePillar('artisan', { itemId: 'artisan_jam', count: 1, quality: 0 })).toBe(true);
    expect(doesItemMatchShrinePillar('artisan', { itemId: 'strawberry_jam', count: 1, quality: 0 })).toBe(true);
    expect(doesItemMatchShrinePillar('artisan', { itemId: 'starlight_jam', count: 1, quality: 0 })).toBe(true);
    expect(doesItemMatchShrinePillar('artisan', { itemId: 'artisan_pickles', count: 1, quality: 0 })).toBe(true);
    expect(doesItemMatchShrinePillar('fish', { itemId: 'raindrop_koi', count: 1, quality: 0 })).toBe(true);
    expect(doesItemMatchShrinePillar('fish', { itemId: 'brook_minnow', count: 1, quality: 1 })).toBe(true);
    expect(doesItemMatchShrinePillar('fish', { itemId: 'brook_minnow', count: 1, quality: 0 })).toBe(false);
    expect(doesItemMatchShrinePillar('hearth', { itemId: 'golden_egg', count: 1, quality: 0 })).toBe(true);
    expect(doesItemMatchShrinePillar('hearth', { itemId: 'gold_bar', count: 1, quality: 0 })).toBe(true);
    expect(doesItemMatchShrinePillar('harvest', { itemId: 'turnip', count: 1, quality: 1 })).toBe(true);
    expect(doesItemMatchShrinePillar('harvest', { itemId: 'turnip', count: 1, quality: 0 })).toBe(false);

    world.player.inventory[10] = { itemId: 'turnip', count: 1, quality: 0 };
    world.player.inventory[11] = { itemId: 'brook_minnow', count: 1, quality: 0 };
    expect(offerToShrine(world, 'harvest', 10).changed).toBe(false);
    expect(offerToShrine(world, 'fish', 11).changed).toBe(false);

    world.player.inventory[12] = { itemId: 'strawberry_jam', count: 1, quality: 0 };
    world.player.inventory[13] = { itemId: 'brook_minnow', count: 1, quality: 1 };
    world.player.inventory[14] = { itemId: 'gold_bar', count: 1, quality: 0 };
    world.player.inventory[15] = { itemId: 'turnip', count: 1, quality: 1 };

    const r1 = offerToShrine(world, 'artisan', 12);
    expect(r1.changed).toBe(true);
    expect(world.shrineOfferings.artisan).toBe(true);
    expect(world.restorationStage).toBe(3);
    expect(world.player.inventory[12]).toBeNull();

    // Duplicate pillar rejected
    world.player.inventory[16] = { itemId: 'artisan_pickles', count: 1, quality: 0 };
    expect(offerToShrine(world, 'artisan', 16).changed).toBe(false);

    expect(offerToShrine(world, 'fish', 13).changed).toBe(true);
    expect(offerToShrine(world, 'hearth', 14).changed).toBe(true);
    expect(world.restorationStage).toBe(3);

    const r4 = offerToShrine(world, 'harvest', 15);
    expect(r4.changed).toBe(true);
    expect(world.restorationStage).toBe(4);
    expect(world.shrineOfferings).toEqual({
      artisan: true,
      fish: true,
      hearth: true,
      harvest: true,
    });
    expect(
      r4.events.some((e) => e.type === 'RESTORATION_STAGE_COMPLETE' && e.stage === 4),
    ).toBe(true);
  });

  it('round-trips world.windmill and world.shrineOfferings losslessly in save.ts', () => {
    const world = createInitialWorldState(999);
    world.restorationStage = 3;
    world.windmill = {
      queuedWheat: 4,
      readyFlour: 2,
      readyHay: 5,
      readyAtTotalDay: 9,
    };
    world.shrineOfferings = {
      artisan: true,
      fish: false,
      hearth: true,
      harvest: false,
    };

    const raw = serializeSave(world, 'slot-2', '2026-12-01T15:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world.windmill).toEqual(world.windmill);
    expect(restored.world.shrineOfferings).toEqual(world.shrineOfferings);

    const corrupted = JSON.parse(raw) as { world: { windmill: { queuedWheat: number } } };
    corrupted.world.windmill.queuedWheat = -3;
    expect(() => deserializeSave(JSON.stringify(corrupted))).toThrow(SaveValidationError);
  });
});

describe('Phase 5 3D Transformations, NpcRenderer batching, SkyLanternFX, Audio, QA & UI', () => {
  it('batches all 4 villagers in NpcRenderer into <= 6 total meshes', () => {
    const world = createInitialWorldState(1024);
    world.activeZone = 'square';
    world.calendar.minuteOfDay = 600;

    const lighting = new LightingController();
    const npcRenderer = new NpcRenderer(lighting.sharedUniforms);
    npcRenderer.update(world, 0.016, 1.0);

    let meshCount = 0;
    npcRenderer.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        meshCount += 1;
      }
    });
    expect(meshCount).toBeLessThanOrEqual(6);
    expect(npcRenderer.getMeshCount()).toBe(meshCount);

    npcRenderer.dispose();
    lighting.dispose();
  });

  it('renders SkyLanternFX in <= 2 draw calls on [LAYER_OPAQUE, LAYER_EMISSIVE] and transforms all 4 stages in 3D', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const spring = textures.getSeasonBundle('spring');

    const skyLanterns = new SkyLanternFX(lighting.sharedUniforms);
    expect(skyLanterns.getMeshCount()).toBeLessThanOrEqual(2);
    let lanternEmissive = false;
    skyLanterns.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        expect(obj.layers.isEnabled(LAYER_OPAQUE)).toBe(true);
        expect(obj.layers.isEnabled(LAYER_EMISSIVE)).toBe(true);
        lanternEmissive = true;
      }
    });
    expect(lanternEmissive).toBe(true);
    skyLanterns.setActive(true);
    skyLanterns.update(0.25, 1.0, 20, 5);
    expect(skyLanterns.getActiveCount()).toBeGreaterThan(10);

    const homestead = buildHomesteadScene(world.zones.homestead, spring, lighting.sharedUniforms, water);
    const square = buildSquareScene(ensureZone(world, 'square'), spring, lighting.sharedUniforms, water);
    const quarry = buildQuarryScene(ensureZone(world, 'quarry'), spring, lighting.sharedUniforms, water);
    const farmhouse = buildFarmhouseScene(ensureZone(world, 'farmhouse'), spring, lighting.sharedUniforms, 0);

    homestead.setRestorationStage?.(0);
    square.setRestorationStage?.(0);
    quarry.setRestorationStage?.(0);
    expect(farmhouse.getVisibleTrophyCount()).toBe(0);

    homestead.setRestorationStage?.(3);
    square.setRestorationStage?.(3);
    quarry.setRestorationStage?.(4);
    farmhouse.setRestorationStage(4);
    expect(farmhouse.getVisibleTrophyCount()).toBe(4);
    homestead.update(0.2, 1.5);

    farmhouse.dispose();
    quarry.dispose();
    square.dispose();
    homestead.dispose();
    skyLanterns.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('plays ascending Restoration fanfare in FoleySynth on RESTORATION_STAGE_COMPLETE', async () => {
    const createParam = (initial = 1) => ({
      value: initial,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn(),
    });
    const makeNode = (extra: Record<string, unknown> = {}) => ({
      connect: vi.fn(),
      disconnect: vi.fn(),
      ...extra,
    });
    const mockCtx = {
      state: 'running',
      sampleRate: 44100,
      currentTime: 2.0,
      destination: makeNode(),
      resume: vi.fn(async () => {}),
      close: vi.fn(async () => {}),
      createGain: vi.fn(() => makeNode({ gain: createParam(1) })),
      createOscillator: vi.fn(() =>
        makeNode({
          type: 'sine',
          frequency: createParam(440),
          start: vi.fn(),
          stop: vi.fn(),
        }),
      ),
      createDynamicsCompressor: vi.fn(() =>
        makeNode({
          threshold: createParam(0),
          knee: createParam(0),
          ratio: createParam(0),
          attack: createParam(0),
          release: createParam(0),
        }),
      ),
      createConvolver: vi.fn(() => makeNode({ buffer: null, normalize: true })),
      createBuffer: vi.fn((_channels: number, length: number) => ({
        getChannelData: () => new Float32Array(length),
      })),
    };
    const engine = new AudioEngine({ contextFactory: () => mockCtx as unknown as AudioContext });
    await engine.unlock();
    const foley = new FoleySynth(engine);
    foley.handleSimEvents([{ type: 'RESTORATION_STAGE_COMPLETE', stage: 4 }]);
    expect(foley.getLastPlayedSound()).toContain('restoration_fanfare');
    expect(mockCtx.createOscillator).toHaveBeenCalled();
    engine.dispose();
  });

  it('defines Phase 5 QA presets and renders RestorationModal, WindmillModal, and CelebrationOverlay in zh-CN and en', () => {
    expect(QA_PRESETS.restoration_windmill).toMatchObject({
      activeZone: 'homestead',
      minuteOfDay: 990,
      restorationStage: 3,
    });
    expect(QA_PRESETS.restoration_finale).toMatchObject({
      activeZone: 'quarry',
      minuteOfDay: 1200,
      restorationStage: 4,
    });

    for (const locale of ['zh-CN', 'en'] as const) {
      const world = createInitialWorldState(1024);
      world.restorationStage = 3;
      const modalHtml = renderToStaticMarkup(
        createElement(RestorationModal, {
          open: true,
          locale,
          stage: 4,
          restorationStage: 3,
          gold: 1500,
          inventory: world.player.inventory,
          shrineOfferings: world.shrineOfferings,
          onCompleteStage: () => {},
          onOfferShrine: () => {},
          onClose: () => {},
        }),
      );
      expect(modalHtml).toContain('data-testid="restoration-modal"');

      const windmillHtml = renderToStaticMarkup(
        createElement(WindmillModal, {
          open: true,
          locale,
          windmill: { queuedWheat: 2, readyFlour: 1, readyHay: 1, readyAtTotalDay: 5 },
          inventory: world.player.inventory,
          onDepositWheat: () => {},
          onCollectOutput: () => {},
          onClose: () => {},
        }),
      );
      expect(windmillHtml).toContain('data-testid="windmill-modal"');

      const celebHtml = renderToStaticMarkup(
        createElement(CelebrationOverlay, {
          open: true,
          locale,
          onContinue: () => {},
        }),
      );
      expect(celebHtml).toContain('data-testid="celebration-overlay"');
      expect(celebHtml).toContain('./assets/portraits/mina_happy.png');
      expect(celebHtml).toContain('./assets/portraits/bram_happy.png');
      expect(celebHtml).toContain('./assets/portraits/sora_happy.png');
      expect(celebHtml).toContain('./assets/portraits/oren_happy.png');
      expect(celebHtml).toContain(DICTIONARIES[locale].celebration.continueBtn);
    }
  });
});

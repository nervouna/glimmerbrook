import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ALMANAC_BY_CATEGORY, ALMANAC_CATEGORY_IDS, ALMANAC_ENTRIES } from '../content/almanac';
import { CRITTER_LIST, CRITTERS, getCritterDef, getEligibleCritters } from '../content/critters';
import { ITEMS, ITEM_LIST } from '../content/items';
import { NPCS } from '../content/npcs';
import { CRAFTING_RECIPES, RECIPES_BY_ID } from '../content/recipes';
import { FoleySynth } from '../audio/FoleySynth';
import { AudioEngine } from '../audio/AudioEngine';
import { DICTIONARIES } from '../i18n';
import { CharacterRig } from '../render/CharacterRig';
import { CritterRenderer } from '../render/CritterRenderer';
import { CropBatchRenderer } from '../render/CropMeshes';
import { LightingController } from '../render/LightingController';
import { PixelTextures } from '../render/PixelTextures';
import { PlaceableRenderer } from '../render/PlaceableRenderer';
import { WaterRenderer } from '../render/WaterRenderer';
import { buildHomesteadScene } from '../render/MeshFactory';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE, LAYER_WATER } from '../render/layers';
import {
  attemptCatchCritter,
  getCritterTimeWindow,
  spawnCrittersForZone,
  stepCritters,
  type WorldCritterInstance,
} from '../sim/critters';
import { craftRecipe, placeCraftableOnTile } from '../sim/crafting';
import { createInitialWorldState, getTile } from '../sim/grid';
import { addItemToInventory, createStarterInventory, selectHotbarSlot } from '../sim/inventory';
import { deserializeSave, serializeSave } from '../sim/save';
import { AnimalRenderer } from '../render/AnimalRenderer';
import { JournalModal } from '../ui/JournalModal';
import { ItemIcon, hasDedicatedItemIcon } from '../ui/ItemIcon';
import { HUD } from '../ui/HUD';
import { gameStore } from '../game/store';
import type { Season, Weather, ZoneId } from '../sim/state';

function countPassCalls(root: THREE.Object3D): number {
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
}

function measureAllPassTriangles(root: THREE.Object3D): number {
  let allPass = 0;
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
    if (obj.layers.isEnabled(LAYER_OPAQUE)) allPass += tris;
    if (obj.layers.isEnabled(LAYER_OUTLINE)) allPass += tris;
    if (obj.layers.isEnabled(LAYER_OPAQUE) && obj.castShadow) allPass += tris;
    if (obj.layers.isEnabled(LAYER_WATER) || obj.layers.isEnabled(LAYER_FX)) allPass += tris;
  });
  return allPass;
}

describe('M15-B: critters registry, items, Almanac, and NPC gift affinities', () => {
  it('defines all 8 critters with exact seasons, hours, weathers, zones, sell prices, and glow flags', () => {
    expect(CRITTER_LIST).toHaveLength(8);
    expect(Object.keys(CRITTERS)).toHaveLength(8);
    expect(getCritterDef('nonexistent')).toBeUndefined();

    expect(CRITTERS.blossom_swallowtail).toMatchObject({
      seasons: ['spring'],
      minMinute: 480,
      maxMinute: 1050,
      weathers: ['sunny', 'breezy'],
      zones: ['homestead', 'square', 'riverbank'],
      sellPrice: 45,
      movement: 'flutterer',
      temperament: 'shy',
      emitsGlow: false,
    });
    expect(CRITTERS.river_damselfly).toMatchObject({
      seasons: ['spring', 'summer'],
      minMinute: 540,
      maxMinute: 1080,
      weathers: ['sunny', 'breezy'],
      zones: ['riverbank', 'homestead'],
      sellPrice: 55,
      movement: 'hoverer',
      temperament: 'alert',
      emitsGlow: false,
    });
    expect(CRITTERS.meadow_ladybug).toMatchObject({
      seasons: ['spring', 'autumn'],
      minMinute: 420,
      maxMinute: 1080,
      zones: ['homestead', 'square'],
      sellPrice: 35,
      movement: 'crawler',
      temperament: 'calm',
      emitsGlow: false,
    });
    expect(CRITTERS.sunburst_cicada).toMatchObject({
      seasons: ['summer'],
      minMinute: 600,
      maxMinute: 1050,
      weathers: ['sunny'],
      zones: ['homestead', 'quarry', 'riverbank'],
      sellPrice: 65,
      movement: 'perched',
      temperament: 'skittish',
      emitsGlow: false,
    });
    expect(CRITTERS.amber_beetle).toMatchObject({
      seasons: ['summer', 'autumn'],
      minMinute: 660,
      maxMinute: 1200,
      weathers: ['sunny', 'breezy'],
      zones: ['quarry', 'homestead'],
      sellPrice: 85,
      movement: 'crawler',
      temperament: 'cautious',
      emitsGlow: false,
    });
    expect(CRITTERS.raindrop_snail).toMatchObject({
      seasons: ['spring', 'summer', 'autumn'],
      minMinute: 360,
      maxMinute: 1320,
      weathers: ['rainy'],
      zones: ['homestead', 'riverbank', 'square'],
      sellPrice: 60,
      movement: 'crawler',
      temperament: 'very_calm',
      emitsGlow: false,
    });
    expect(CRITTERS.dusk_firefly).toMatchObject({
      seasons: ['spring', 'summer', 'autumn'],
      minMinute: 1110,
      maxMinute: 1440,
      zones: ['homestead', 'riverbank', 'square'],
      sellPrice: 55,
      movement: 'hoverer',
      temperament: 'calm',
      emitsGlow: true,
    });
    expect(CRITTERS.moonlit_moth).toMatchObject({
      seasons: ['spring', 'summer', 'autumn', 'winter'],
      minMinute: 1170,
      maxMinute: 1440,
      zones: ['homestead', 'riverbank', 'quarry'],
      sellPrice: 95,
      movement: 'flutterer',
      temperament: 'shy',
      emitsGlow: true,
    });
  });

  it('filters eligible critters accurately across season, weather, zone, and time-of-day windows', () => {
    const idsFor = (season: Season, minuteOfDay: number, weather: Weather, zone: ZoneId) =>
      getEligibleCritters({ season, minuteOfDay, weather, zone }).map((c) => c.id);

    expect(idsFor('spring', 1100, 'sunny', 'homestead')).not.toContain('dusk_firefly');
    expect(idsFor('spring', 1110, 'sunny', 'homestead')).toContain('dusk_firefly');
    expect(idsFor('summer', 1140, 'rainy', 'riverbank')).toContain('dusk_firefly');
    expect(idsFor('winter', 1200, 'sunny', 'homestead')).not.toContain('dusk_firefly');

    expect(idsFor('winter', 1160, 'sunny', 'homestead')).not.toContain('moonlit_moth');
    expect(idsFor('winter', 1170, 'sunny', 'homestead')).toContain('moonlit_moth');
    expect(idsFor('winter', 1300, 'rainy', 'quarry')).toContain('moonlit_moth');
    expect(idsFor('spring', 1200, 'sunny', 'square')).not.toContain('moonlit_moth');

    expect(idsFor('spring', 600, 'sunny', 'homestead')).not.toContain('raindrop_snail');
    expect(idsFor('spring', 600, 'breezy', 'homestead')).not.toContain('raindrop_snail');
    expect(idsFor('spring', 600, 'rainy', 'homestead')).toContain('raindrop_snail');
    expect(idsFor('winter', 600, 'rainy', 'homestead')).not.toContain('raindrop_snail');

    expect(idsFor('spring', 600, 'sunny', 'square')).toEqual(
      expect.arrayContaining(['blossom_swallowtail', 'meadow_ladybug']),
    );
    expect(idsFor('spring', 600, 'sunny', 'riverbank')).toEqual(
      expect.arrayContaining(['blossom_swallowtail', 'river_damselfly']),
    );
    expect(idsFor('summer', 720, 'sunny', 'quarry')).toEqual(
      expect.arrayContaining(['sunburst_cicada', 'amber_beetle']),
    );
    expect(idsFor('summer', 720, 'breezy', 'quarry')).toEqual(['amber_beetle']);

    expect(idsFor('summer', 720, 'sunny', 'farmhouse')).toEqual([]);
    expect(idsFor('summer', 720, 'sunny', 'cavern')).toEqual([]);
  });

  it('registers tool_bug_net in slot 6, critters in Items & Almanac, and villager gift preferences', () => {
    const starter = createStarterInventory();
    expect(starter[6]).toEqual({ itemId: 'tool_bug_net', count: 1, quality: 0 });
    expect(starter[7]).toEqual({ itemId: 'seed_turnip', count: 10, quality: 0 });

    expect(ITEMS.tool_bug_net).toMatchObject({
      category: 'tool',
      toolKind: 'bug_net',
      sellable: false,
      stackable: false,
    });
    expect(ALMANAC_CATEGORY_IDS).toContain('critters');
    expect(ALMANAC_BY_CATEGORY.critters).toHaveLength(8);
    expect(ALMANAC_BY_CATEGORY.critters.every((e) => e.canHaveStar)).toBe(true);

    expect(NPCS.mina.likedGifts).toEqual(
      expect.arrayContaining(['blossom_swallowtail', 'meadow_ladybug']),
    );
    expect(NPCS.sora.lovedGifts).toContain('dusk_firefly');
    expect(NPCS.sora.likedGifts).toEqual(
      expect.arrayContaining(['moonlit_moth', 'river_damselfly']),
    );
    expect(NPCS.oren.likedGifts).toEqual(
      expect.arrayContaining(['amber_beetle', 'raindrop_snail']),
    );

    for (const itemId of ['tool_bug_net', 'firefly_jar', ...CRITTER_LIST.map((c) => c.id)]) {
      expect(hasDedicatedItemIcon(itemId), `missing icon for ${itemId}`).toBe(true);
      const svg = renderToStaticMarkup(createElement(ItemIcon, { itemId, size: 24 }));
      expect(svg).toContain('shape-rendering="crispEdges"');
    }

    expect(ITEM_LIST.length).toBe(135);
    expect(ALMANAC_ENTRIES.length).toBe(96);
  });
});

describe('M15-B: deterministic spawning, stealth spook vs Shift stroll, and bug catching', () => {
  it('deterministically spawns 5-7 valid critters in outdoor zones and none indoors', () => {
    const world = createInitialWorldState(2026);
    world.weather = 'sunny';
    world.calendar.minuteOfDay = 720;

    const first = spawnCrittersForZone(world, 'homestead');
    const second = spawnCrittersForZone(world, 'homestead');
    expect(first).toEqual(second);
    expect(first.length).toBeGreaterThanOrEqual(5);
    expect(first.length).toBeLessThanOrEqual(7);

    const homestead = world.zones.homestead;
    for (const c of first) {
      const tx = Math.floor(c.x);
      const ty = Math.floor(c.y);
      const tile = getTile(homestead, tx, ty);
      expect(tile).toBeDefined();
      expect(tile?.ground).not.toBe('water');
      expect(tile?.obstacle).toBeUndefined();
      expect(c.state).toBe('idle');
    }

    expect(spawnCrittersForZone(world, 'farmhouse')).toEqual([]);
    expect(spawnCrittersForZone(world, 'cavern')).toEqual([]);
    expect(getCritterTimeWindow(360)).toBe('morning');
    expect(getCritterTimeWindow(660)).toBe('afternoon');
    expect(getCritterTimeWindow(1110)).toBe('dusk');
    expect(getCritterTimeWindow(1170)).toBe('night');
  });

  it('spooks shy critters when running nearby, then vanishes after ~0.8s, while Shift stroll lets you approach cleanly', () => {
    const world = createInitialWorldState(1024);
    world.weather = 'sunny';
    world.calendar.minuteOfDay = 720;

    const crittersRunning: WorldCritterInstance[] = [
      {
        id: 'test_shy_run',
        critterId: 'blossom_swallowtail',
        zone: 'homestead',
        x: 15.5,
        y: 12.5,
        homeX: 15.5,
        homeY: 12.5,
        state: 'idle',
        phase: 0,
        alertProgress: 0,
        facingAngle: 0,
      },
    ];

    const collectedSpookEvents = [];
    for (let i = 0; i < 20; i += 1) {
      const evs = stepCritters(crittersRunning, 14.0, 12.5, 4.4, false, 0.1);
      collectedSpookEvents.push(...evs);
      if (crittersRunning[0]?.state === 'fleeing') break;
    }
    expect(crittersRunning[0]?.state).toBe('fleeing');
    expect(
      collectedSpookEvents.some(
        (ev) => ev.type === 'CRITTER_SPOOKED' && ev.critterId === 'blossom_swallowtail',
      ),
    ).toBe(true);

    for (let i = 0; i < 12; i += 1) {
      stepCritters(crittersRunning, 14.0, 12.5, 4.4, false, 0.1);
    }
    expect(crittersRunning).toHaveLength(0);

    const crittersStrolling: WorldCritterInstance[] = [
      {
        id: 'test_shy_stroll',
        critterId: 'blossom_swallowtail',
        zone: 'homestead',
        x: 15.5,
        y: 12.5,
        homeX: 15.5,
        homeY: 12.5,
        state: 'idle',
        phase: 0,
        alertProgress: 0,
        facingAngle: 0,
      },
    ];
    for (let i = 0; i < 20; i += 1) {
      const evs = stepCritters(crittersStrolling, 14.4, 12.5, 2.1, true, 0.1);
      expect(evs).toHaveLength(0);
    }
    expect(crittersStrolling[0]?.state).toBe('idle');
    expect(crittersStrolling[0]?.alertProgress).toBe(0);
  });

  it('catches critters at 0 stamina cost, grants stealth +25% star bonus, records Almanac & counters, and handles misses crisply', () => {
    const world = createInitialWorldState(1024);
    world.player.x = 15;
    world.player.y = 12;
    world.player.subX = 15.5;
    world.player.subY = 12.5;
    world.player.stamina = 1;
    selectHotbarSlot(world.player, 6);

    const active: WorldCritterInstance[] = [
      {
        id: 'catch_me',
        critterId: 'dusk_firefly',
        zone: 'homestead',
        x: 16.4,
        y: 12.5,
        homeX: 16.4,
        homeY: 12.5,
        state: 'idle',
        phase: 0,
        alertProgress: 0,
        facingAngle: 0,
      },
      {
        id: 'fleeing_skip',
        critterId: 'moonlit_moth',
        zone: 'homestead',
        x: 16.2,
        y: 12.5,
        homeX: 16.2,
        homeY: 12.5,
        state: 'fleeing',
        phase: 0,
        alertProgress: 1,
        facingAngle: 0,
      },
    ];

    const missRes = attemptCatchCritter(world, active, 12.0, 12.5, false);
    expect(missRes.changed).toBe(false);
    expect(missRes.events).toEqual([
      expect.objectContaining({ type: 'TOOL_SWUNG', toolId: 'tool_bug_net' }),
    ]);
    expect(world.player.stamina).toBe(1);

    const catchRes = attemptCatchCritter(world, active, 16.5, 12.5, true);
    expect(catchRes.changed).toBe(true);
    expect(world.player.stamina).toBe(1);
    expect(world.totalCrittersCaught).toBe(1);
    expect(active[0]?.state).toBe('caught');
    expect(active[1]?.state).toBe('fleeing');
    expect(catchRes.events.some((ev) => ev.type === 'TOOL_SWUNG' && ev.toolId === 'tool_bug_net')).toBe(true);
    expect(
      catchRes.events.some(
        (ev) => ev.type === 'CRITTER_CAUGHT' && ev.critterId === 'dusk_firefly',
      ),
    ).toBe(true);
    expect(world.discoveredItems).toContain('dusk_firefly');
    expect(world.player.inventory.some((s) => s?.itemId === 'dusk_firefly')).toBe(true);

    let runStars = 0;
    let strollStars = 0;
    for (let trial = 0; trial < 200; trial += 1) {
      const wRun = createInitialWorldState(5000 + trial);
      selectHotbarSlot(wRun.player, 6);
      wRun.player.x = 15;
      wRun.player.y = 12;
      wRun.player.subX = 15.5;
      wRun.player.subY = 12.5;
      const runList: WorldCritterInstance[] = [
        {
          id: 't_run',
          critterId: 'meadow_ladybug',
          zone: 'homestead',
          x: 16.2,
          y: 12.5,
          homeX: 16.2,
          homeY: 12.5,
          state: 'idle',
          phase: 0,
          alertProgress: 0,
          facingAngle: 0,
        },
      ];
      const r1 = attemptCatchCritter(wRun, runList, 16.2, 12.5, false);
      const caughtEv1 = r1.events.find((e) => e.type === 'CRITTER_CAUGHT');
      if (caughtEv1 && caughtEv1.type === 'CRITTER_CAUGHT' && caughtEv1.quality === 1) {
        runStars += 1;
      }

      const wStroll = createInitialWorldState(5000 + trial);
      selectHotbarSlot(wStroll.player, 6);
      wStroll.player.x = 15;
      wStroll.player.y = 12;
      wStroll.player.subX = 15.5;
      wStroll.player.subY = 12.5;
      const strollList: WorldCritterInstance[] = [
        {
          id: 't_stroll',
          critterId: 'meadow_ladybug',
          zone: 'homestead',
          x: 16.2,
          y: 12.5,
          homeX: 16.2,
          homeY: 12.5,
          state: 'idle',
          phase: 0,
          alertProgress: 0,
          facingAngle: 0,
        },
      ];
      const r2 = attemptCatchCritter(wStroll, strollList, 16.2, 12.5, true);
      const caughtEv2 = r2.events.find((e) => e.type === 'CRITTER_CAUGHT');
      if (caughtEv2 && caughtEv2.type === 'CRITTER_CAUGHT' && caughtEv2.quality === 1) {
        strollStars += 1;
      }
    }
    expect(strollStars).toBeGreaterThan(runStars + 20);
  });
});

describe('M15-B: zero-coal firefly_jar craftable, save migration, audio, UI, and 3D render budgets', () => {
  it('crafts zero-coal firefly_jar, places it, emits warm dynamic point light, and migrates legacy saves', () => {
    const recipe = RECIPES_BY_ID.firefly_jar;
    expect(recipe).toBeDefined();
    expect(recipe.category).toBe('decor');
    expect(recipe.ingredients).toEqual([
      { itemId: 'dusk_firefly', count: 2 },
      { itemId: 'wood', count: 4 },
      { itemId: 'stone', count: 2 },
    ]);
    expect(recipe.ingredients.some((i) => i.itemId === 'coal')).toBe(false);
    expect(CRAFTING_RECIPES).toHaveLength(19);

    const world = createInitialWorldState(1024);
    addItemToInventory(world.player.inventory, 'dusk_firefly', 2, 0);
    addItemToInventory(world.player.inventory, 'wood', 4, 0);
    addItemToInventory(world.player.inventory, 'stone', 2, 0);
    const crafted = craftRecipe(world, 'firefly_jar');
    expect(crafted.changed).toBe(true);

    const jarSlot = world.player.inventory.findIndex((s) => s?.itemId === 'firefly_jar');
    expect(jarSlot).toBeGreaterThanOrEqual(0);
    if (jarSlot !== 8) {
      world.player.inventory[8] = world.player.inventory[jarSlot]!;
      world.player.inventory[jarSlot] = null;
    }
    selectHotbarSlot(world.player, 8);
    world.player.x = 17;
    world.player.y = 10;
    world.player.subX = 17.5;
    world.player.subY = 10.5;
    const placeTile = getTile(world.zones.homestead, 17, 11)!;
    delete placeTile.obstacle;
    delete placeTile.placeable;
    delete placeTile.forage;
    placeTile.ground = 'grass';
    placeTile.tilled = false;

    const placed = placeCraftableOnTile(world, 17, 11);
    expect(placed.changed).toBe(true);
    expect(getTile(world.zones.homestead, 17, 11)?.placeable?.id).toBe('firefly_jar');

    const lighting = new LightingController();
    const placeableRenderer = new PlaceableRenderer(lighting.sharedUniforms);
    placeableRenderer.syncFromZone(world.zones.homestead, 'spring', world.calendar.totalMinutes);
    const jarLights = placeableRenderer
      .getPointLights()
      .filter((l) => l.id?.startsWith('placed_firefly_jar_'));
    expect(jarLights).toHaveLength(1);
    expect(jarLights[0]?.radius).toBeCloseTo(4.5, 4);
    expect(jarLights[0]?.emissiveScaled).toBe(true);
    expect(placeableRenderer.getMeshCount()).toBeLessThanOrEqual(4);
    placeableRenderer.dispose();
    lighting.dispose();

    world.totalCrittersCaught = 7;
    const serialized = serializeSave(world, 'slot_1', '2026-12-04T00:00:00.000Z');
    const restored = deserializeSave(serialized);
    expect(restored.world.totalCrittersCaught).toBe(7);

    const legacyObj = JSON.parse(serialized) as { world: Record<string, unknown> };
    delete legacyObj.world.totalCrittersCaught;
    const legacyPlayer = legacyObj.world.player as { inventory: Array<{ itemId: string } | null> };
    legacyPlayer.inventory[6] = null;
    const migrated = deserializeSave(JSON.stringify(legacyObj));
    expect(migrated.world.totalCrittersCaught).toBe(0);
    expect(migrated.world.player.inventory.some((s) => s?.itemId === 'tool_bug_net')).toBe(true);

    const chestWorld = createInitialWorldState(1024);
    chestWorld.player.inventory[6] = null;
    const chestTile = getTile(chestWorld.zones.homestead, 17, 12)!;
    delete chestTile.obstacle;
    chestTile.placeable = {
      id: 'chest',
      colorTag: 'cedar',
      inventory: [{ itemId: 'tool_bug_net', count: 1, quality: 0 }],
    };
    const migratedWithChest = deserializeSave(
      serializeSave(chestWorld, 'slot_1', '2026-12-04T00:00:00.000Z'),
    );
    expect(
      migratedWithChest.world.player.inventory.some((s) => s?.itemId === 'tool_bug_net'),
    ).toBe(false);
  });

  it('keeps CritterRenderer <= 4 draw calls, renders emissive night bugs & alerts, and honors scene budgets', () => {
    const world = createInitialWorldState(1024);
    world.calendar.season = 'summer';
    world.calendar.minuteOfDay = 1200;
    world.weather = 'sunny';

    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const built = buildHomesteadScene(
      world.zones.homestead,
      textures.getSeasonBundle('summer'),
      lighting.sharedUniforms,
      water,
    );
    const cropRenderer = new CropBatchRenderer(lighting.sharedUniforms, textures.getSeasonBundle('summer'));
    const placeableRenderer = new PlaceableRenderer(lighting.sharedUniforms);
    const animalRenderer = new AnimalRenderer(lighting.sharedUniforms);
    const critterRenderer = new CritterRenderer(lighting.sharedUniforms);
    const rig = new CharacterRig(lighting.sharedUniforms);

    const critters = [
      {
        id: 'c_swallowtail',
        critterId: 'blossom_swallowtail' as const,
        zone: 'homestead' as const,
        x: 15.5,
        y: 10.5,
        homeX: 15.5,
        homeY: 10.5,
        state: 'idle' as const,
        phase: 0,
        alertProgress: 0,
        facingAngle: 0,
      },
      {
        id: 'c_ladybug',
        critterId: 'meadow_ladybug' as const,
        zone: 'homestead' as const,
        x: 16.5,
        y: 10.5,
        homeX: 16.5,
        homeY: 10.5,
        state: 'alert' as const,
        phase: 0,
        alertProgress: 0.6,
        facingAngle: 0,
      },
      {
        id: 'c_firefly',
        critterId: 'dusk_firefly' as const,
        zone: 'homestead' as const,
        x: 17.5,
        y: 11.5,
        homeX: 17.5,
        homeY: 11.5,
        state: 'idle' as const,
        phase: 0,
        alertProgress: 0,
        facingAngle: 0,
      },
      {
        id: 'c_moth',
        critterId: 'moonlit_moth' as const,
        zone: 'homestead' as const,
        x: 18.5,
        y: 11.5,
        homeX: 18.5,
        homeY: 11.5,
        state: 'fleeing' as const,
        phase: 0,
        alertProgress: 1,
        facingAngle: 0.5,
        fleeElapsed: 0.25,
      },
    ];

    const jarTile = getTile(world.zones.homestead, 17, 10)!;
    delete jarTile.obstacle;
    jarTile.ground = 'grass';
    jarTile.tilled = false;
    jarTile.placeable = { id: 'firefly_jar' };

    cropRenderer.syncFromZone(world.zones.homestead);
    placeableRenderer.syncFromZone(world.zones.homestead, 'summer', world.calendar.totalMinutes);
    animalRenderer.syncFromWorld(world);
    critterRenderer.update(critters, world.zones.homestead, 0.016, 1.2);
    rig.triggerToolSwing('tool_bug_net', 17.5, 11.5, 0);
    expect(rig.isSwinging()).toBe(true);

    expect(critterRenderer.getMeshCount()).toBeLessThanOrEqual(4);
    expect(critterRenderer.getDrawCallCount()).toBeLessThanOrEqual(4);
    expect(critterRenderer.getGlowingCount()).toBe(2);
    expect(critterRenderer.getAlertCount()).toBe(2);

    let hasEmissiveMesh = false;
    critterRenderer.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.visible && obj.layers.isEnabled(LAYER_EMISSIVE)) {
        hasEmissiveMesh = true;
      }
    });
    expect(hasEmissiveMesh).toBe(true);

    const totalPassCalls =
      countPassCalls(built.group) +
      countPassCalls(cropRenderer.group) +
      countPassCalls(placeableRenderer.group) +
      countPassCalls(animalRenderer.group) +
      countPassCalls(critterRenderer.group) +
      countPassCalls(rig.root);
    expect(totalPassCalls).toBeLessThan(120);

    const totalTriangles =
      measureAllPassTriangles(built.group) +
      measureAllPassTriangles(cropRenderer.group) +
      measureAllPassTriangles(placeableRenderer.group) +
      measureAllPassTriangles(animalRenderer.group) +
      measureAllPassTriangles(critterRenderer.group) +
      measureAllPassTriangles(rig.root);
    expect(totalTriangles).toBeLessThanOrEqual(150_000);

    rig.dispose();
    critterRenderer.dispose();
    animalRenderer.dispose();
    placeableRenderer.dispose();
    cropRenderer.dispose();
    built.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('triggers Bug Net swish + catch chime audio, renders Critters Almanac tab, HUD stealth legend, and bilingual i18n keys', () => {
    const engine = new AudioEngine();
    const foley = new FoleySynth(engine);
    foley.handleSimEvents([
      { type: 'TOOL_SWUNG', toolId: 'tool_bug_net', zone: 'homestead', x: 16, y: 12, tier: 0 },
    ]);
    expect(foley.getLastPlayedSound()).toBe('bug_net_swish');
    foley.handleSimEvents([
      {
        type: 'CRITTER_CAUGHT',
        zone: 'homestead',
        critterId: 'dusk_firefly',
        quality: 1,
        x: 16,
        y: 12,
      },
    ]);
    expect(foley.getLastPlayedSound()).toBe('critter_caught');

    for (const locale of ['zh-CN', 'en'] as const) {
      const dict = DICTIONARIES[locale];
      expect(dict.tools.bug_net.trim().length).toBeGreaterThan(0);
      expect(dict.craftables.firefly_jar.trim().length).toBeGreaterThan(0);
      expect(dict.craftableDesc.firefly_jar.trim().length).toBeGreaterThan(0);
      expect(dict.almanac.categories.critters.trim().length).toBeGreaterThan(0);
      expect(dict.almanac.critterStealthTip.trim().length).toBeGreaterThan(0);
      for (const critter of CRITTER_LIST) {
        expect(dict.critters[critter.id].trim().length).toBeGreaterThan(0);
        expect(dict.critterDesc[critter.id].trim().length).toBeGreaterThan(0);
      }
    }

    const hudHtml = renderToStaticMarkup(createElement(HUD));
    expect(hudHtml).toContain('Shift');
    expect(hudHtml).toMatch(/Sneak|潜行/);

    const initial = gameStore.getInitialState();
    const journalHtml = renderToStaticMarkup(
      createElement(JournalModal, {
        open: true,
        tab: 'almanac',
        initialAlmanacCategory: 'critters',
        locale: 'en',
        gold: 150,
        inventory: createStarterInventory(),
        toolTiers: initial.toolTiers,
        discoveredItems: ['dusk_firefly'],
        discoveredStarItems: ['dusk_firefly'],
        restorationStage: 0,
        coopBuilt: false,
        coopChickens: [],
        coopHayInTrough: 0,
        coopNestEggsCount: 0,
        windmill: initial.windmill,
        shrineOfferings: initial.shrineOfferings,
        seenHeartEvents: [],
        unlockedRecipes: [],
        npcFriendships: initial.npcFriendships,
        onSetTab: () => {},
        onClose: () => {},
        onSwapInventorySlots: () => {},
        onCraftItem: () => {},
        onStartHeartEvent: () => {},
        onPlayUiClick: () => {},
      }),
    );
    expect(journalHtml).toContain('data-testid="almanac-cat-critters"');
    expect(journalHtml).toContain('data-testid="almanac-critters-tip"');
    expect(journalHtml).toContain('data-testid="almanac-entry-dusk_firefly"');
  });
});

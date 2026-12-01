import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../content/items';
import { FURNACE_RECIPES } from '../content/recipes';
import {
  CAVERN_HEIGHT,
  CAVERN_SPAWN_X,
  CAVERN_SPAWN_Y,
  CAVERN_WIDTH,
  buildCavernFloorZone,
} from '../content/zones/cavern';
import { QUARRY_ZONE } from '../content/zones/quarry';
import { QA_PRESETS } from '../game/qaConfig';
import { createGameStore } from '../game/store';
import { DICTIONARIES } from '../i18n';
import { LightingController } from '../render/LightingController';
import { PixelTextures } from '../render/PixelTextures';
import { WaterRenderer } from '../render/WaterRenderer';
import { buildCavernScene, buildQuarryScene } from '../render/ZoneBuilders';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE, LAYER_WATER } from '../render/layers';
import {
  CAVERN_ELEVATOR_FLOORS,
  CAVERN_MAX_FLOOR,
  GEODE_CRACK_COST,
  crackGeode,
  enterCavernFloor,
  getCavernStratum,
  tryRevealCavernLadder,
} from '../sim/cavern';
import { interactPlaceableAt } from '../sim/crafting';
import { createInitialWorldState, ensureZone, getTile, isWalkable, usePortal } from '../sim/grid';
import { addItemToInventory, selectHotbarSlot } from '../sim/inventory';
import { deserializeSave, serializeSave } from '../sim/save';
import { useToolOnFootprint } from '../sim/tools';
import { CavernElevatorModal } from '../ui/CavernElevatorModal';
import { CavernHudBadge } from '../ui/HUD';

describe('Quarry cavern entrance & portal', () => {
  it('places quarry_cavern_entrance and walkable portal_quarry_to_cavern clear of ore nodes', () => {
    const entrance = QUARRY_ZONE.props.find((p) => p.id === 'quarry_cavern_entrance');
    expect(entrance).toMatchObject({
      id: 'quarry_cavern_entrance',
      kind: 'cavern_entrance',
      x: 26,
      y: 14,
      width: 2,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.glimmerCavern',
    });

    const portal = QUARRY_ZONE.portals.find((p) => p.id === 'portal_quarry_to_cavern');
    expect(portal).toMatchObject({
      id: 'portal_quarry_to_cavern',
      x: 26,
      y: 15,
      width: 2,
      height: 1,
      targetZone: 'cavern',
      targetX: 8,
      targetY: 14,
      labelKey: 'landmarks.glimmerCavern',
    });

    for (let x = 25; x <= 27; x += 1) {
      const tile = getTile(QUARRY_ZONE, x, 15)!;
      expect(tile.ground).toBe('stone');
      expect(tile.obstacle).toBeUndefined();
      expect(isWalkable(QUARRY_ZONE, x, 15)).toBe(true);
    }
    expect(isWalkable(QUARRY_ZONE, 26, 16)).toBe(true);
  });
});

describe('10-floor Glimmer Cavern deterministic generation, strata, elevator & ladder discovery', () => {
  it('generates all 10 floors deterministically across 3 strata with required props and minerals', () => {
    expect(CAVERN_WIDTH).toBe(18);
    expect(CAVERN_HEIGHT).toBe(18);
    expect(CAVERN_SPAWN_X).toBe(8);
    expect(CAVERN_SPAWN_Y).toBe(14);
    expect(CAVERN_MAX_FLOOR).toBe(10);
    expect(CAVERN_ELEVATOR_FLOORS).toEqual([1, 4, 7, 10]);

    for (let floor = 1; floor <= CAVERN_MAX_FLOOR; floor += 1) {
      const expectedStratum =
        floor <= 3 ? 'amber_moss' : floor <= 7 ? 'cobalt_crystal' : 'glimmer_heart';
      expect(getCavernStratum(floor)).toBe(expectedStratum);

      const zoneA = buildCavernFloorZone(floor, 1024);
      const zoneB = buildCavernFloorZone(floor, 1024);
      expect(zoneA).toEqual(zoneB);
      expect(zoneA.width).toBe(18);
      expect(zoneA.height).toBe(18);
      expect(zoneA.props.some((p) => p.kind === 'cavern_ladder_up' && p.x === 8 && p.y === 15)).toBe(true);
      expect(zoneA.props.some((p) => p.kind === 'cavern_elevator' && p.x === 10 && p.y === 15)).toBe(true);
      expect(zoneA.props.filter((p) => p.kind === 'cavern_lantern_pillar').length).toBeGreaterThanOrEqual(4);
      expect(zoneA.portals.some((p) => p.targetZone === 'quarry' && p.targetX === 26 && p.targetY === 16)).toBe(true);

      const obstacles = zoneA.tiles.filter((t) => t.obstacle !== undefined).map((t) => t.obstacle!.kind);
      expect(obstacles.length).toBeGreaterThanOrEqual(12);
      if (floor >= 8) {
        expect(obstacles).toContain('glimmer_crystal_ore');
        expect(obstacles).toContain('geode_node');
      }
      if (floor === 10) {
        expect(obstacles.filter((k) => k === 'glimmer_crystal_ore').length).toBeGreaterThanOrEqual(6);
        expect(obstacles.filter((k) => k === 'geode_node').length).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('tracks deepestFloor, unlocks elevator checkpoints (1, 4, 7, 10), and guarantees ladder reveal', () => {
    const world = createInitialWorldState(2048);
    expect(world.cavern).toEqual({
      currentFloor: 1,
      deepestFloor: 1,
      unlockedElevatorFloors: [1],
      ladderDownRevealed: false,
    });

    enterCavernFloor(world, 4);
    expect(world.activeZone).toBe('cavern');
    expect(world.cavern.currentFloor).toBe(4);
    expect(world.cavern.deepestFloor).toBe(4);
    expect(world.cavern.unlockedElevatorFloors).toEqual([1, 4]);
    expect(world.player.x).toBe(8);
    expect(world.player.y).toBe(14);

    enterCavernFloor(world, 7);
    expect(world.cavern.unlockedElevatorFloors).toEqual([1, 4, 7]);

    enterCavernFloor(world, 10);
    expect(world.cavern.unlockedElevatorFloors).toEqual([1, 4, 7, 10]);
    expect(world.cavern.ladderDownRevealed).toBe(false);
    expect(tryRevealCavernLadder(world, 5, 5)).toBeNull();

    enterCavernFloor(world, 2);
    expect(world.cavern.deepestFloor).toBe(10);
    const cavernZone = world.zones.cavern!;
    const rockCoords: Array<{ x: number; y: number }> = [];
    for (let y = 0; y < cavernZone.height; y += 1) {
      for (let x = 0; x < cavernZone.width; x += 1) {
        if (getTile(cavernZone, x, y)?.obstacle) {
          rockCoords.push({ x, y });
        }
      }
    }
    expect(rockCoords.length).toBeGreaterThan(3);

    let foundEvent = null;
    for (const pos of rockCoords) {
      const tile = getTile(cavernZone, pos.x, pos.y)!;
      delete tile.obstacle;
      const ev = tryRevealCavernLadder(world, pos.x, pos.y);
      if (ev) {
        foundEvent = ev;
        break;
      }
    }
    expect(foundEvent).not.toBeNull();
    expect(foundEvent?.type).toBe('CAVERN_LADDER_FOUND');
    expect(world.cavern.ladderDownRevealed).toBe(true);
    expect(cavernZone.props.some((p) => p.kind === 'cavern_ladder_down')).toBe(true);
  });
});

describe('Geode mining, Glimmer Crystal smelting & Bram Geode cracking', () => {
  it('mines geode_node and glimmer_crystal_ore, reveals ladder in cavern, and smelts glimmer_bar in 300m', () => {
    const world = createInitialWorldState(1024);
    enterCavernFloor(world, 8);
    const cavern = world.zones.cavern!;

    world.player.toolTiers.pickaxe = 2;
    selectHotbarSlot(world.player, 3);

    const geodeTile = getTile(cavern, 8, 12)!;
    geodeTile.obstacle = { kind: 'geode_node', hp: 4 };
    const crystalTile = getTile(cavern, 9, 12)!;
    crystalTile.obstacle = { kind: 'glimmer_crystal_ore', hp: 5 };

    world.player.x = 8;
    world.player.y = 13;
    world.player.subX = 8.5;
    world.player.subY = 13.5;

    const mineGeode = useToolOnFootprint(world, 8, 12, false);
    expect(mineGeode.changed).toBe(true);
    expect(geodeTile.obstacle).toBeUndefined();
    expect(mineGeode.events.some((e) => e.type === 'ROCK_MINED' && e.kind === 'geode_node')).toBe(true);
    expect(world.player.inventory.some((s) => s?.itemId === 'geode')).toBe(true);

    useToolOnFootprint(world, 9, 12, false);
    const mineCrystal = useToolOnFootprint(world, 9, 12, false);
    expect(mineCrystal.changed).toBe(true);
    expect(crystalTile.obstacle).toBeUndefined();
    expect(mineCrystal.events.some((e) => e.type === 'ROCK_MINED' && e.kind === 'glimmer_crystal_ore')).toBe(true);
    expect(world.player.inventory.some((s) => s?.itemId === 'glimmer_crystal')).toBe(true);

    const glimmerRecipe = FURNACE_RECIPES.find((r) => r.inputItemId === 'glimmer_crystal');
    expect(glimmerRecipe).toEqual({
      inputItemId: 'glimmer_crystal',
      inputCount: 3,
      coalCount: 1,
      outputItemId: 'glimmer_bar',
      outputCount: 1,
      durationMinutes: 300,
    });

    const quarryPortal = cavern.portals.find((p) => p.targetZone === 'quarry')!;
    usePortal(world, quarryPortal);
    world.activeZone = 'homestead';
    const fTile = getTile(world.zones.homestead, 17, 10)!;
    delete fTile.obstacle;
    fTile.placeable = { id: 'furnace' };
    world.player.x = 17;
    world.player.y = 9;
    world.player.subX = 17.5;
    world.player.subY = 9.5;
    addItemToInventory(world.player.inventory, 'glimmer_crystal', 3, 0);
    addItemToInventory(world.player.inventory, 'coal', 1, 0);
    const rawCrystalSlot = world.player.inventory.findIndex((s) => s?.itemId === 'glimmer_crystal');
    expect(rawCrystalSlot).toBeGreaterThanOrEqual(0);
    world.player.inventory[6] = world.player.inventory[rawCrystalSlot]!;
    if (rawCrystalSlot !== 6) {
      world.player.inventory[rawCrystalSlot] = null;
    }
    selectHotbarSlot(world.player, 6);

    const smeltStart = interactPlaceableAt(world, 17, 10);
    expect(smeltStart.changed).toBe(true);
    expect(fTile.placeable.processing?.outputItemId).toBe('glimmer_bar');
    expect(fTile.placeable.processing?.readyAtTotalMinutes).toBe(world.calendar.totalMinutes + 300);

    world.calendar.totalMinutes += 300;
    const smeltCollect = interactPlaceableAt(world, 17, 10);
    expect(smeltCollect.changed).toBe(true);
    expect(world.player.inventory.some((s) => s?.itemId === 'glimmer_bar')).toBe(true);
  });

  it('crackGeode deducts 25g + 1 geode and grants valid obtainable gems/ore', () => {
    const world = createInitialWorldState(909);
    world.player.gold = 20;
    addItemToInventory(world.player.inventory, 'geode', 1, 0);
    expect(crackGeode(world).changed).toBe(false);

    world.player.gold = 200;
    addItemToInventory(world.player.inventory, 'geode', 4, 0);
    const validRewards = new Set([
      'quartz_crystal',
      'amber_relic',
      'moonstone_gem',
      'glimmer_shard',
      'gold_ore',
    ]);

    for (let i = 0; i < 4; i += 1) {
      const goldBefore = world.player.gold;
      const res = crackGeode(world);
      expect(res.changed).toBe(true);
      expect(world.player.gold).toBe(goldBefore - GEODE_CRACK_COST);
      expect(validRewards.has(res.rewardItemId!)).toBe(true);
      expect(ITEMS[res.rewardItemId!]).toBeDefined();
      expect(res.events.some((e) => e.type === 'GEODE_CRACKED')).toBe(true);
    }
  });
});

describe('Cavern 3D rendering, save round-trip, UI & QA preset', () => {
  it('builds 3D Cavern & Quarry entrance within draw call budgets', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const spring = textures.getSeasonBundle('spring');

    const quarryScene = buildQuarryScene(
      ensureZone(world, 'quarry'),
      spring,
      lighting.sharedUniforms,
      water,
    );
    expect(quarryScene.pointLights.some((l) => Boolean(l.id?.includes('cavern_entrance')))).toBe(true);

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

    for (const floor of [1, 4, 8] as const) {
      enterCavernFloor(world, floor);
      const cavernScene = buildCavernScene(
        world.zones.cavern!,
        spring,
        lighting.sharedUniforms,
        water,
        floor,
      );
      expect(cavernScene.pointLights.length).toBeGreaterThanOrEqual(4);
      expect(countPassCalls(cavernScene.group)).toBeLessThan(95);
      cavernScene.dispose();
    }

    quarryScene.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('round-trips cavern state and active cavern zone and loads legacy v1.2.0 saves missing cavern', () => {
    const world = createInitialWorldState(512);
    enterCavernFloor(world, 7);
    tryRevealCavernLadder(world, 6, 6);

    const raw = serializeSave(world, 'slot-1', '2026-12-01T14:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world.activeZone).toBe('cavern');
    expect(restored.world.cavern).toEqual(world.cavern);

    const legacyWorld = createInitialWorldState(512);
    const legacyParsed = JSON.parse(
      serializeSave(legacyWorld, 'slot-1', '2026-12-01T14:00:00.000Z'),
    ) as { world: Record<string, unknown> };
    delete legacyParsed.world.cavern;
    const migrated = deserializeSave(JSON.stringify(legacyParsed));
    expect(migrated.world.cavern).toEqual({
      currentFloor: 1,
      deepestFloor: 1,
      unlockedElevatorFloors: [1],
      ladderDownRevealed: false,
    });
  });

  it('renders CavernElevatorModal, HUD cavern pill, and cavern_strata QA preset', () => {
    expect(QA_PRESETS.cavern_strata.activeZone).toBe('cavern');

    const world = createInitialWorldState(1024);
    enterCavernFloor(world, 4);
    enterCavernFloor(world, 7);
    enterCavernFloor(world, 8);
    const store = createGameStore();
    store.getState().syncFromWorld(world, 0, null, false, null);
    expect(store.getState().zone).toBe('cavern');
    expect(store.getState().cavernCurrentFloor).toBe(8);
    expect(store.getState().cavernUnlockedElevatorFloors).toEqual([1, 4, 7]);

    const hudHtml = renderToStaticMarkup(
      createElement(CavernHudBadge, { locale: 'zh-CN', floor: store.getState().cavernCurrentFloor }),
    );
    expect(hudHtml).toContain('data-testid="hud-cavern-pill"');
    expect(hudHtml).toContain(DICTIONARIES['zh-CN'].cavern.strata.glimmer_heart);

    const elevHtml = renderToStaticMarkup(
      createElement(CavernElevatorModal, {
        open: true,
        locale: 'en',
        currentFloor: 4,
        unlockedFloors: [1, 4, 7],
        onSelectFloor: () => {},
        onReturnToSurface: () => {},
        onClose: () => {},
      }),
    );
    expect(elevHtml).toContain('data-testid="cavern-elevator-modal"');
    expect(elevHtml).toContain('data-testid="cavern-elevator-surface"');
    expect(elevHtml).toContain(DICTIONARIES.en.cavern.strata.amber_moss);
  });
});

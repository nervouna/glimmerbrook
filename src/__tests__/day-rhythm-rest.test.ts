import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../audio/AudioEngine';
import { FoleySynth } from '../audio/FoleySynth';
import { ALMANAC_BY_CATEGORY, ALMANAC_ENTRIES } from '../content/almanac';
import { COOKING_RECIPES, COOKING_RECIPES_BY_ID, getCookingRecipeById } from '../content/cooking';
import { ITEM_LIST, ITEMS, getItemDef, getItemSellPrice } from '../content/items';
import { PRESERVE_JAR_DURATION_MINUTES } from '../content/recipes';
import { canOccupyPosition } from '../game/collision';
import { DICTIONARIES, translateKey } from '../i18n';
import { LightingController } from '../render/LightingController';
import { buildHomesteadScene } from '../render/MeshFactory';
import { PixelTextures } from '../render/PixelTextures';
import { WaterRenderer } from '../render/WaterRenderer';
import { buildRiverbankScene, buildSquareScene } from '../render/ZoneBuilders';
import { LAYER_OPAQUE, LAYER_OUTLINE } from '../render/layers';
import {
  getBuffMoveSpeedMultiplier,
  getBuffStaminaReduction,
  getBuffStarChanceBonus,
} from '../sim/buffs';
import { cookRecipe } from '../sim/cooking';
import { interactPlaceableAt } from '../sim/crafting';
import {
  HOMESTEAD_DAILY_RESOURCE_CAPS,
  RIVERBANK_DAILY_RESOURCE_CAPS,
  regenerateDailyWorldResources,
  replenishValleyBasicResources,
} from '../sim/foraging';
import { createInitialWorldState, ensureZone, getTile, isWalkable } from '../sim/grid';
import { addItemToInventory, eatSelectedItem, selectHotbarSlot } from '../sim/inventory';
import { getNpcScheduleWaypoint } from '../sim/npc';
import { restOnBench } from '../sim/rest';
import { SAVE_SCHEMA_VERSION, deserializeSave, serializeSave } from '../sim/save';
import {
  DAY_END_MINUTE,
  DAY_START_MINUTE,
  EARLY_SLEEP_CONFIRM_CUTOFF_MINUTE,
  GAME_MINUTES_PER_STEP,
  REAL_SECONDS_PER_10_GAME_MINUTES,
  REST_BENCH_ADVANCE_MINUTES,
  REST_BENCH_MAX_MINUTE,
  REST_BENCH_STAMINA_RECOVERY,
  advanceClock,
  createCalendarState,
  shouldConfirmBedSleep,
} from '../sim/time';
import { hasDedicatedItemIcon } from '../ui/ItemIcon';
import { RestBenchOverlay } from '../ui/RestBenchOverlay';

describe('M15-A: 8-minute day clock & relaxed sleep cutoff', () => {
  it('runs a ~8.1-minute full 18h day at 4.5s per 10 game minutes and relaxes sleep confirmation to noon (720)', () => {
    expect(REAL_SECONDS_PER_10_GAME_MINUTES).toBe(4.5);
    expect(EARLY_SLEEP_CONFIRM_CUTOFF_MINUTE).toBe(720);

    const stepsInFullDay = (DAY_END_MINUTE - DAY_START_MINUTE) / GAME_MINUTES_PER_STEP;
    const totalRealSeconds = stepsInFullDay * REAL_SECONDS_PER_10_GAME_MINUTES;
    expect(totalRealSeconds).toBeCloseTo(486, 5);

    const world = createInitialWorldState(1024);
    world.calendar = createCalendarState(1, 'spring', 1, DAY_START_MINUTE);
    const fullDayStep = advanceClock(world.calendar, 486);
    expect(fullDayStep.passedOut).toBe(true);
    expect(fullDayStep.calendar.minuteOfDay).toBe(DAY_END_MINUTE);

    expect(shouldConfirmBedSleep(360)).toBe(true);
    expect(shouldConfirmBedSleep(719)).toBe(true);
    expect(shouldConfirmBedSleep(720)).toBe(false);
    expect(shouldConfirmBedSleep(1079)).toBe(false);
    expect(shouldConfirmBedSleep(1080)).toBe(false);
  });

  it('restOnBench advances 120m monotonically, restores +20 stamina capped, clamps proportionally near 23:30, refuses at/after 23:30, expires buffs, syncs NPCs, and advances machines', () => {
    expect(REST_BENCH_ADVANCE_MINUTES).toBe(120);
    expect(REST_BENCH_STAMINA_RECOVERY).toBe(20);
    expect(REST_BENCH_MAX_MINUTE).toBe(1410);

    const world = createInitialWorldState(1024);
    world.calendar = createCalendarState(1, 'spring', 2, 480);
    world.player.maxStamina = 100;
    world.player.stamina = 70;
    world.activeBuffs = [
      {
        kind: 'speed',
        sourceItemId: 'wild_berry_tea',
        potency: 0.15,
        expiresAtTotalMinutes: world.calendar.totalMinutes + 90,
      },
      {
        kind: 'luck',
        sourceItemId: 'forager_flower_salad',
        potency: 0.12,
        expiresAtTotalMinutes: world.calendar.totalMinutes + 180,
      },
    ];

    const jarTile = getTile(world.zones.homestead, 14, 12)!;
    delete jarTile.obstacle;
    jarTile.ground = 'grass';
    jarTile.tilled = false;
    jarTile.placeable = { id: 'preserve_jar' };
    addItemToInventory(world.player.inventory, 'spring_berry', 1, 0);
    const berrySlot = world.player.inventory.findIndex((s) => s?.itemId === 'spring_berry');
    selectHotbarSlot(world.player, berrySlot);
    world.player.x = 14;
    world.player.y = 11;
    world.player.subX = 14.5;
    world.player.subY = 11.5;
    const jarLoad = interactPlaceableAt(world, 14, 12);
    expect(jarLoad.changed).toBe(true);
    expect(jarTile.placeable.processing?.readyAtTotalMinutes).toBe(
      world.calendar.totalMinutes + PRESERVE_JAR_DURATION_MINUTES,
    );

    const prevTotalMinutes = world.calendar.totalMinutes;
    const rest1 = restOnBench(world);
    expect(rest1.changed).toBe(true);
    expect(rest1.toastKey).toBe('toasts.restedOnBench');
    expect(world.calendar.minuteOfDay).toBe(600);
    expect(world.calendar.totalMinutes).toBe(prevTotalMinutes + 120);
    expect(world.player.stamina).toBe(90);
    expect(rest1.events).toEqual([
      {
        type: 'PLAYER_RESTED',
        zone: 'homestead',
        minutesAdvanced: 120,
        staminaRestored: 20,
      },
    ]);

    expect(world.activeBuffs.map((b) => b.kind)).toEqual(['luck']);
    const expectedMina = getNpcScheduleWaypoint('mina', 600, world.weather, world.calendar);
    expect(world.npcs.mina.zone).toBe(expectedMina.zone);
    expect(world.npcs.mina.x).toBe(expectedMina.x);
    expect(world.npcs.mina.y).toBe(expectedMina.y);

    // Rest three more times (480 -> 600 -> 720 -> 840 -> 960 = +480m total) to finish Preserve Jar!
    restOnBench(world);
    expect(world.player.stamina).toBe(100);
    restOnBench(world);
    restOnBench(world);
    expect(world.calendar.minuteOfDay).toBe(960);
    expect(world.calendar.totalMinutes).toBeGreaterThanOrEqual(
      jarTile.placeable.processing!.readyAtTotalMinutes,
    );
    const jarCollect = interactPlaceableAt(world, 14, 12);
    expect(jarCollect.changed).toBe(true);
    expect(jarCollect.events.some((e) => e.type === 'MACHINE_DONE' && e.outputItemId === 'artisan_jam')).toBe(
      true,
    );

    // Proportional stamina recovery when clamped at 23:30 (60m out of 120m => +10 stamina)
    world.calendar = createCalendarState(1, 'spring', 2, 1350);
    world.player.stamina = 40;
    const clampedRest = restOnBench(world, 120);
    expect(clampedRest.changed).toBe(true);
    expect(world.calendar.minuteOfDay).toBe(REST_BENCH_MAX_MINUTE);
    expect(world.player.stamina).toBe(50);
    expect(clampedRest.events).toEqual([
      {
        type: 'PLAYER_RESTED',
        zone: 'homestead',
        minutesAdvanced: 60,
        staminaRestored: 10,
      },
    ]);

    // Refuses cleanly at/after 23:30
    const refusedAtClamp = restOnBench(world);
    expect(refusedAtClamp).toEqual({
      changed: false,
      events: [],
      toastKey: 'toasts.tooLateToRest',
    });
    expect(world.calendar.minuteOfDay).toBe(REST_BENCH_MAX_MINUTE);
  });

  it('plays a gentle rest chime in FoleySynth when PLAYER_RESTED fires', () => {
    const engine = new AudioEngine();
    const foley = new FoleySynth(engine);
    const playChimeSpy = vi.spyOn(foley, 'playRestChime');

    foley.handleSimEvents([
      {
        type: 'PLAYER_RESTED',
        zone: 'homestead',
        minutesAdvanced: 120,
        staminaRestored: 20,
      },
    ]);

    expect(playChimeSpy).toHaveBeenCalledTimes(1);
    expect(foley.getLastPlayedSound()).toBe('rest_chime');
  });
});

describe('M15-A: Day-1 Homestead stone & coal sufficiency and valley daily replenishment', () => {
  it('spawns >= 16 surface stone boulders (>= 32 stone > Bridge 25) and 3 coal_rock boulders across seeds without blocking pasture or stairs', () => {
    for (const seed of [1024, 42, 777, 2048]) {
      const world = createInitialWorldState(seed);
      const homestead = world.zones.homestead;

      let stoneBoulders = 0;
      let coalRocks = 0;
      for (let y = 0; y < homestead.height; y += 1) {
        for (let x = 0; x < homestead.width; x += 1) {
          const tile = getTile(homestead, x, y);
          if (tile?.obstacle?.kind === 'stone') stoneBoulders += 1;
          if (tile?.obstacle?.kind === 'coal_rock') coalRocks += 1;
        }
      }

      expect(stoneBoulders, `seed ${seed} stone boulders`).toBeGreaterThanOrEqual(16);
      expect(stoneBoulders * 2, `seed ${seed} harvestable stone`).toBeGreaterThan(25);
      expect(coalRocks, `seed ${seed} coal_rock boulders`).toBe(3);

      // NW bluff stairs & barn pasture remain unobstructed
      expect(canOccupyPosition(homestead, 7.5, 8.5, 7.5, 7.5)).toBe(true);
      for (let y = 17; y <= 24; y += 1) {
        for (let x = 3; x <= 9; x += 1) {
          expect(getTile(homestead, x, y)?.obstacle).toBeUndefined();
        }
      }
    }
  });

  it('replenishes Homestead and Riverbank basic resources daily within caps and never overwrites tilled soil, crops, or placeables', () => {
    const world = createInitialWorldState(1024);
    const homestead = world.zones.homestead;
    const riverbank = ensureZone(world, 'riverbank');

    // Clear Homestead stones/coal/twigs/weeds
    for (const tile of homestead.tiles) {
      const kind = tile.obstacle?.kind;
      if (kind === 'stone' || kind === 'coal_rock' || kind === 'twig' || kind === 'weed') {
        delete tile.obstacle;
      }
    }

    // Reserve tilled soil, crop, and placeable tiles in Homestead
    const protectedCoords = [
      { x: 11, y: 12 },
      { x: 12, y: 12 },
      { x: 13, y: 12 },
      { x: 21, y: 12 },
    ] as const;
    for (const pos of protectedCoords) {
      const t = getTile(homestead, pos.x, pos.y)!;
      delete t.obstacle;
      delete t.forage;
    }
    getTile(homestead, 11, 12)!.tilled = true;
    getTile(homestead, 12, 12)!.tilled = true;
    getTile(homestead, 12, 12)!.crop = {
      id: 'turnip',
      growthDays: 0,
      harvestable: false,
      regrowCountdown: 0,
    };
    getTile(homestead, 13, 12)!.placeable = { id: 'chest' };
    getTile(homestead, 21, 12)!.placeable = { id: 'preserve_jar' };

    const countKind = (zone: typeof homestead, kind: string) =>
      zone.tiles.filter((t) => t.obstacle?.kind === kind).length;

    // One day replenish increments gently within per-day bounds
    world.calendar = createCalendarState(1, 'spring', 2, 360);
    regenerateDailyWorldResources(world, true);

    expect(countKind(homestead, 'stone')).toBeLessThanOrEqual(2);
    expect(countKind(homestead, 'stone')).toBeGreaterThanOrEqual(1);
    expect(countKind(homestead, 'twig')).toBeLessThanOrEqual(2);
    expect(countKind(homestead, 'weed')).toBeLessThanOrEqual(2);
    expect(countKind(homestead, 'coal_rock')).toBe(1);

    expect(countKind(riverbank, 'stone')).toBeLessThanOrEqual(1);
    expect(countKind(riverbank, 'twig')).toBeLessThanOrEqual(1);

    // Advance many days and verify caps are strictly respected and no farm tiles are overwritten
    for (let day = 3; day <= 14; day += 1) {
      world.calendar = createCalendarState(1, 'spring', day, 360);
      replenishValleyBasicResources(world, homestead);
      replenishValleyBasicResources(world, riverbank);
    }

    expect(countKind(homestead, 'stone')).toBeLessThanOrEqual(HOMESTEAD_DAILY_RESOURCE_CAPS.stone);
    expect(countKind(homestead, 'twig')).toBeLessThanOrEqual(HOMESTEAD_DAILY_RESOURCE_CAPS.twig);
    expect(countKind(homestead, 'weed')).toBeLessThanOrEqual(HOMESTEAD_DAILY_RESOURCE_CAPS.weed);
    expect(countKind(homestead, 'coal_rock')).toBeLessThanOrEqual(
      HOMESTEAD_DAILY_RESOURCE_CAPS.coal_rock,
    );

    expect(countKind(riverbank, 'stone')).toBeLessThanOrEqual(RIVERBANK_DAILY_RESOURCE_CAPS.stone);
    expect(countKind(riverbank, 'twig')).toBeLessThanOrEqual(RIVERBANK_DAILY_RESOURCE_CAPS.twig);

    expect(getTile(homestead, 11, 12)?.obstacle).toBeUndefined();
    expect(getTile(homestead, 12, 12)?.crop?.id).toBe('turnip');
    expect(getTile(homestead, 13, 12)?.placeable?.id).toBe('chest');
    expect(getTile(homestead, 21, 12)?.placeable?.id).toBe('preserve_jar');
  });
});

describe('M15-A: 3 cozy Day-1 starter recipes, Preserve Jar 480m rhythm, Almanac & icons', () => {
  it('adds roasted_brook_fish, wild_berry_tea, and forager_flower_salad as Day-1 starters bringing total recipes to 15 (7 starters)', () => {
    expect(COOKING_RECIPES).toHaveLength(15);
    expect(COOKING_RECIPES.filter((r) => r.starter)).toHaveLength(7);
    expect(COOKING_RECIPES.filter((r) => !r.starter)).toHaveLength(8);
    expect(ALMANAC_BY_CATEGORY.artisan_farm).toHaveLength(31);
    expect(ALMANAC_ENTRIES).toHaveLength(86);
    expect(ITEM_LIST).toHaveLength(125);
    expect(PRESERVE_JAR_DURATION_MINUTES).toBe(480);

    const expectedStarters = [
      {
        id: 'roasted_brook_fish',
        ingredients: [{ itemId: 'brook_minnow', count: 1 }],
        stamina: 45,
        buffKind: 'stamina_saver',
        buffPotency: 1,
        buffDurationMinutes: 180,
        sellPrice: 65,
      },
      {
        id: 'wild_berry_tea',
        ingredients: [{ itemId: 'spring_berry', count: 1 }],
        stamina: 35,
        buffKind: 'speed',
        buffPotency: 0.15,
        buffDurationMinutes: 180,
        sellPrice: 50,
      },
      {
        id: 'forager_flower_salad',
        ingredients: [
          { itemId: 'wild_daffodil', count: 1 },
          { itemId: 'spring_berry', count: 1 },
        ],
        stamina: 55,
        buffKind: 'luck',
        buffPotency: 0.12,
        buffDurationMinutes: 240,
        sellPrice: 85,
      },
    ] as const;

    for (const spec of expectedStarters) {
      const recipe = getCookingRecipeById(spec.id);
      expect(recipe).toBeDefined();
      expect(recipe!.starter).toBe(true);
      expect(recipe!.unlockEventId).toBeUndefined();
      expect(recipe).toMatchObject(spec);
      expect(COOKING_RECIPES_BY_ID[spec.id as keyof typeof COOKING_RECIPES_BY_ID]).toEqual(recipe);

      const def = getItemDef(spec.id);
      expect(def).toBeDefined();
      expect(hasDedicatedItemIcon(spec.id)).toBe(true);
      const rawSum = spec.ingredients.reduce(
        (sum, ing) => sum + getItemSellPrice(ing.itemId, 0) * ing.count,
        0,
      );
      expect(ITEMS[spec.id]!.sellPrice).toBeGreaterThan(rawSum);

      const almanacEntry = ALMANAC_BY_CATEGORY.artisan_farm.find((e) => e.id === spec.id);
      expect(almanacEntry).toBeDefined();
      for (const locale of ['zh-CN', 'en'] as const) {
        expect(translateKey(locale, def!.nameKey)).not.toBe(def!.nameKey);
        expect(translateKey(locale, almanacEntry!.sourceKey)).not.toBe(almanacEntry!.sourceKey);
      }
    }

    // Cook and eat all 3 on Day 1 without unlocking any Heart Events
    const world = createInitialWorldState(1024);
    addItemToInventory(world.player.inventory, 'brook_minnow', 1, 0);
    addItemToInventory(world.player.inventory, 'spring_berry', 2, 0);
    addItemToInventory(world.player.inventory, 'wild_daffodil', 1, 0);

    expect(cookRecipe(world, 'roasted_brook_fish').changed).toBe(true);
    expect(cookRecipe(world, 'wild_berry_tea').changed).toBe(true);
    expect(cookRecipe(world, 'forager_flower_salad').changed).toBe(true);

    world.player.stamina = 10;
    const eatOne = (id: string) => {
      const idx = world.player.inventory.findIndex((s) => s?.itemId === id);
      expect(idx).toBeGreaterThanOrEqual(0);
      const hotbarIdx = idx < 9 ? idx : 7;
      if (idx !== hotbarIdx) {
        const tmp = world.player.inventory[hotbarIdx] ?? null;
        world.player.inventory[hotbarIdx] = world.player.inventory[idx] ?? null;
        world.player.inventory[idx] = tmp;
      }
      expect(selectHotbarSlot(world.player, hotbarIdx)).toBe(true);
      const res = eatSelectedItem(world);
      expect(res.changed).toBe(true);
    };

    eatOne('wild_berry_tea');
    expect(world.player.stamina).toBe(45);
    expect(getBuffMoveSpeedMultiplier(world)).toBeCloseTo(1.15, 5);

    eatOne('roasted_brook_fish');
    expect(world.player.stamina).toBe(90);
    expect(getBuffStaminaReduction(world)).toBe(1);

    eatOne('forager_flower_salad');
    expect(world.player.stamina).toBe(100);
    expect(getBuffStarChanceBonus(world)).toBeCloseTo(0.12, 5);
  });
});

describe('M15-A: Cozy Rest Benches, legacy save reconciliation, 3D rendering & RestBenchOverlay UI', () => {
  it('places 3 non-blocking rest_bench props cleanly and reconciles legacy v1 saves without bumping schemaVersion', () => {
    expect(SAVE_SCHEMA_VERSION).toBe(1);

    const world = createInitialWorldState(1024);
    const square = ensureZone(world, 'square');
    const riverbank = ensureZone(world, 'riverbank');

    const hsBench = world.zones.homestead.props.find((p) => p.id === 'homestead_porch_bench');
    const sqBench = square.props.find((p) => p.id === 'square_fountain_bench');
    const rbBench = riverbank.props.find((p) => p.id === 'riverbank_pier_bench');

    expect(hsBench).toEqual({
      id: 'homestead_porch_bench',
      kind: 'rest_bench',
      x: 19,
      y: 7,
      width: 1,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.restBench',
    });
    expect(sqBench).toEqual({
      id: 'square_fountain_bench',
      kind: 'rest_bench',
      x: 15,
      y: 10,
      width: 2,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.restBench',
    });
    expect(rbBench).toEqual({
      id: 'riverbank_pier_bench',
      kind: 'rest_bench',
      x: 10,
      y: 14,
      width: 1,
      height: 1,
      walkable: false,
      labelKey: 'landmarks.restBench',
    });

    expect(isWalkable(world.zones.homestead, 19, 7)).toBe(false);
    expect(isWalkable(world.zones.homestead, 18, 7)).toBe(true);
    expect(isWalkable(square, 15, 10)).toBe(false);
    expect(isWalkable(square, 16, 10)).toBe(false);
    expect(isWalkable(riverbank, 10, 14)).toBe(false);
    expect(isWalkable(riverbank, 10, 13)).toBe(true);
    expect(isWalkable(riverbank, 11, 14)).toBe(true);

    // Simulate legacy v1 save missing all rest_bench props
    const legacy = JSON.parse(serializeSave(world, 'legacy_slot', '2026-12-01T10:00:00.000Z')) as {
      schemaVersion: number;
      world: typeof world;
    };
    legacy.world.zones.homestead.props = legacy.world.zones.homestead.props.filter(
      (p) => p.kind !== 'rest_bench',
    );
    legacy.world.zones.square!.props = legacy.world.zones.square!.props.filter(
      (p) => p.kind !== 'rest_bench',
    );
    legacy.world.zones.riverbank!.props = legacy.world.zones.riverbank!.props.filter(
      (p) => p.kind !== 'rest_bench',
    );

    const migrated = deserializeSave(JSON.stringify(legacy));
    expect(migrated.schemaVersion).toBe(1);
    expect(
      migrated.world.zones.homestead.props.filter((p) => p.id === 'homestead_porch_bench'),
    ).toHaveLength(1);
    expect(
      migrated.world.zones.square!.props.filter((p) => p.id === 'square_fountain_bench'),
    ).toHaveLength(1);
    expect(
      migrated.world.zones.riverbank!.props.filter((p) => p.id === 'riverbank_pier_bench'),
    ).toHaveLength(1);

    // Saving & loading again preserves lossless round-trip without duplicating benches
    const roundTrip = deserializeSave(
      serializeSave(migrated.world, 'legacy_slot', '2026-12-01T10:00:00.000Z'),
    );
    expect(roundTrip.world).toEqual(migrated.world);
  });

  it('builds 3D Cedar-and-Iron Rest Benches cleanly across Homestead, Square, and Riverbank within draw call and triangle budgets', () => {
    const world = createInitialWorldState(1024);
    const squareZone = ensureZone(world, 'square');
    const riverbankZone = ensureZone(world, 'riverbank');
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const spring = textures.getSeasonBundle('spring');

    const hs = buildHomesteadScene(world.zones.homestead, spring, lighting.sharedUniforms, water);
    const sq = buildSquareScene(squareZone, spring, lighting.sharedUniforms, water);
    const rb = buildRiverbankScene(riverbankZone, spring, lighting.sharedUniforms, water);

    for (const [label, built, maxMeshes] of [
      ['homestead', hs, 40],
      ['square', sq, 28],
      ['riverbank', rb, 28],
    ] as const) {
      const benchMesh = built.group.getObjectByName('prop_rest_benches') as THREE.Mesh | undefined;
      expect(benchMesh, `${label} missing prop_rest_benches`).toBeDefined();
      expect(benchMesh!.layers.isEnabled(LAYER_OPAQUE)).toBe(true);
      expect(benchMesh!.layers.isEnabled(LAYER_OUTLINE)).toBe(true);

      let meshCount = 0;
      let totalTriangles = 0;
      built.group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        meshCount += 1;
        const idx = obj.geometry.getIndex();
        const pos = obj.geometry.getAttribute('position');
        totalTriangles += idx ? idx.count / 3 : pos ? pos.count / 3 : 0;
      });
      expect(meshCount, `${label} meshCount`).toBeLessThanOrEqual(maxMeshes);
      expect(totalTriangles, `${label} triangles`).toBeLessThan(120_000);
    }

    // Dynamic coal & replenished stone appear on Homestead & Riverbank when synced
    const coalMesh = hs.group.getObjectByName('clutter_coal_rock') as THREE.InstancedMesh | undefined;
    expect(coalMesh).toBeDefined();
    expect(coalMesh!.count).toBe(3);

    rb.dispose();
    sq.dispose();
    hs.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('renders RestBenchOverlay with rest-bench-overlay, rest-bench-advance-btn, and rest-bench-stand-btn in zh-CN and en', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      expect(DICTIONARIES[locale].landmarks.restBench.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].toasts.tooLateToRest.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].toasts.restedOnBench.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].restBench.advanceBtn.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].restBench.standBtn.trim().length).toBeGreaterThan(0);

      const html = renderToStaticMarkup(
        createElement(RestBenchOverlay, {
          open: true,
          locale,
          benchLabelKey: 'landmarks.restBench',
          zoneId: 'homestead',
          minuteOfDay: 960,
          restFadePulse: 0,
          toast: null,
          onRestAdvance: () => {},
          onStandUp: () => {},
        }),
      );
      expect(html).toContain('data-testid="rest-bench-overlay"');
      expect(html).toContain('data-testid="rest-bench-advance-btn"');
      expect(html).toContain('data-testid="rest-bench-stand-btn"');
      expect(html).toContain('16:00');
    }

    const closedHtml = renderToStaticMarkup(
      createElement(RestBenchOverlay, {
        open: false,
        locale: 'en',
        benchLabelKey: 'landmarks.restBench',
        zoneId: 'homestead',
        minuteOfDay: 960,
        restFadePulse: 0,
        toast: null,
        onRestAdvance: () => {},
        onStandUp: () => {},
      }),
    );
    expect(closedHtml).toBe('');
  });
});

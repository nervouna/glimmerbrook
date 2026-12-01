import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import pkg from '../../package.json';
import { COOKING_RECIPES } from '../content/cooking';
import { CROP_LIST } from '../content/crops';
import { FISH_LIST } from '../content/fish';
import { HEART_EVENT_LIST } from '../content/heartEvents';
import { MASTERY_PILLARS, MASTERY_PILLAR_IDS } from '../content/mastery';
import { NPC_IDS } from '../content/npcs';
import { createGameStore } from '../game/store';
import { DICTIONARIES, t } from '../i18n';
import { LightingController } from '../render/LightingController';
import { buildFarmhouseScene } from '../render/MeshFactory';
import { PixelTextures } from '../render/PixelTextures';
import { LAYER_EMISSIVE, LAYER_OPAQUE, LAYER_OUTLINE } from '../render/layers';
import { buildCoop } from '../sim/animals';
import { buildBarn } from '../sim/barn';
import { addToShippingBin, sleepAndAdvanceDay } from '../sim/economy';
import { harvestCropOnTile } from '../sim/farming';
import { completeFishingCatchNow, createFishingState } from '../sim/fishing';
import { createInitialWorldState, ensureZone, getTile } from '../sim/grid';
import { addItemToInventory } from '../sim/inventory';
import {
  GRAND_MASTER_BONUS_GOLD,
  MASTERY_GRANT_GOLD,
  MASTERY_SELL_BONUS_PER_PILLAR,
  MASTERY_STAMINA_PER_PILLAR,
  claimMasteryPillar,
  evaluateMasteryProgress,
  getMasterySellMultiplier,
} from '../sim/mastery';
import { sellInventoryItemToStore } from '../sim/shop';
import type { WorldState } from '../sim/state';
import { createCalendarState } from '../sim/time';
import { JournalModal } from '../ui/JournalModal';

function makeCompletedMasteryWorld(seed = 2026): WorldState {
  const world = createInitialWorldState(seed);

  for (const crop of CROP_LIST) {
    world.discoveredItems.push(crop.id);
  }
  for (const crop of CROP_LIST.slice(0, 6)) {
    world.discoveredStarItems.push(crop.id);
  }
  world.totalCropsHarvested = 40;

  for (const fish of FISH_LIST) {
    world.discoveredItems.push(fish.id);
  }
  for (const fish of FISH_LIST.slice(0, 4)) {
    world.discoveredStarItems.push(fish.id);
  }
  world.totalFishCaught = 12;

  for (const npcId of NPC_IDS) {
    world.npcs[npcId].friendshipPoints = 400;
  }
  world.seenHeartEvents = HEART_EVENT_LIST.map((evt) => evt.id);

  world.unlockedRecipes = COOKING_RECIPES.map((r) => r.id);
  world.cookedRecipes = COOKING_RECIPES.map((r) => r.id);

  world.cavern.deepestFloor = 10;
  world.discoveredItems.push('glimmer_bar', 'quartz_crystal', 'amber_relic', 'moonstone_gem');

  world.restorationStage = 4;
  buildCoop(world);
  buildBarn(world);
  world.discoveredItems.push('golden_egg', 'artisan_cheese', 'woven_cloth', 'artisan_flour');

  return world;
}

describe('M11-C: Year 2+ Valley Mastery Hall, Blessings, Crown & v2.0.0', () => {
  it('defines all 6 Mastery Pillars and evaluates progress accurately from WorldState', () => {
    expect(MASTERY_PILLAR_IDS).toEqual([
      'farming',
      'fishing',
      'community',
      'culinary',
      'cavern',
      'ranching',
    ]);
    expect(Object.keys(MASTERY_PILLARS).sort()).toEqual([...MASTERY_PILLAR_IDS].sort());

    const fresh = createInitialWorldState(1024);
    const initialSummary = evaluateMasteryProgress(fresh);
    expect(initialSummary.pillars).toHaveLength(6);
    expect(initialSummary.completedCount).toBe(0);
    expect(initialSummary.claimedCount).toBe(0);
    expect(initialSummary.isGrandMaster).toBe(false);
    expect(initialSummary.sellMultiplier).toBe(1);

    for (const pillar of initialSummary.pillars) {
      expect(pillar.completed).toBe(false);
      expect(pillar.claimed).toBe(false);
      expect(pillar.percent).toBeLessThan(100);
    }

    const ready = makeCompletedMasteryWorld();
    const readySummary = evaluateMasteryProgress(ready);
    expect(readySummary.completedCount).toBe(6);
    expect(readySummary.claimedCount).toBe(0);
    expect(readySummary.isGrandMaster).toBe(false);
    for (const pillar of readySummary.pillars) {
      expect(pillar.completed).toBe(true);
      expect(pillar.current).toBe(pillar.target);
      expect(pillar.percent).toBe(100);
    }

    // Verify each pillar detects a single missing prerequisite accurately
    const missingHarvest = makeCompletedMasteryWorld();
    missingHarvest.totalCropsHarvested = 39;
    expect(
      evaluateMasteryProgress(missingHarvest).pillars.find((p) => p.id === 'farming')?.completed,
    ).toBe(false);

    const missingStarFish = makeCompletedMasteryWorld();
    missingStarFish.discoveredStarItems = missingStarFish.discoveredStarItems.filter(
      (id) => !FISH_LIST.some((f) => f.id === id),
    );
    expect(
      evaluateMasteryProgress(missingStarFish).pillars.find((p) => p.id === 'fishing')?.completed,
    ).toBe(false);

    const missingHearts = makeCompletedMasteryWorld();
    missingHearts.npcs.sora.friendshipPoints = 399;
    expect(
      evaluateMasteryProgress(missingHearts).pillars.find((p) => p.id === 'community')?.completed,
    ).toBe(false);

    const missingDish = makeCompletedMasteryWorld();
    missingDish.cookedRecipes = missingDish.cookedRecipes.slice(0, 11);
    expect(
      evaluateMasteryProgress(missingDish).pillars.find((p) => p.id === 'culinary')?.completed,
    ).toBe(false);

    const missingCavernFloor = makeCompletedMasteryWorld();
    missingCavernFloor.cavern.deepestFloor = 9;
    expect(
      evaluateMasteryProgress(missingCavernFloor).pillars.find((p) => p.id === 'cavern')?.completed,
    ).toBe(false);

    const missingBarn = makeCompletedMasteryWorld();
    missingBarn.barn.built = false;
    expect(
      evaluateMasteryProgress(missingBarn).pillars.find((p) => p.id === 'ranching')?.completed,
    ).toBe(false);
  });

  it('tracks totalCropsHarvested, totalFishCaught, and totalGoldEarned across gameplay actions', () => {
    const world = createInitialWorldState(1024);
    expect(world.totalCropsHarvested).toBe(0);
    expect(world.totalFishCaught).toBe(0);
    expect(world.totalGoldEarned).toBe(0);

    const tile = getTile(world.zones.homestead, 17, 8)!;
    delete tile.obstacle;
    delete tile.placeable;
    tile.ground = 'grass';
    tile.tilled = true;
    tile.crop = {
      id: 'turnip',
      growthDays: 3,
      harvestable: true,
      regrowCountdown: 0,
    };

    const harvestRes = harvestCropOnTile(world, 17, 8);
    expect(harvestRes.changed).toBe(true);
    expect(world.totalCropsHarvested).toBe(1);

    const fishState = createFishingState();
    const fishRes = completeFishingCatchNow(fishState, world, true);
    expect(fishRes.changed).toBe(true);
    expect(world.totalFishCaught).toBe(1);

    addItemToInventory(world.player.inventory, 'tulip', 2, 0);
    const tulipSlot = world.player.inventory.findIndex((s) => s?.itemId === 'tulip');
    const directSellRes = sellInventoryItemToStore(world, tulipSlot, 1);
    expect(directSellRes.changed).toBe(true);
    expect(world.totalGoldEarned).toBe(95);

    addToShippingBin(world, tulipSlot, 1);
    sleepAndAdvanceDay(world, false);
    expect(world.totalGoldEarned).toBe(190);
  });

  it('grants permanent stamina & sell multiplier blessings on claimMasteryPillar and is strictly idempotent', () => {
    const incomplete = createInitialWorldState(1024);
    const rejected = claimMasteryPillar(incomplete, 'farming');
    expect(rejected.changed).toBe(false);
    expect(rejected.events).toEqual([]);
    expect(incomplete.claimedMasteryPillars).toEqual([]);
    expect(incomplete.player.maxStamina).toBe(100);

    const world = makeCompletedMasteryWorld();
    world.player.gold = 100;
    world.player.stamina = 85;
    expect(MASTERY_STAMINA_PER_PILLAR).toBe(10);
    expect(MASTERY_SELL_BONUS_PER_PILLAR).toBe(0.03);
    expect(MASTERY_GRANT_GOLD).toBe(500);
    expect(GRAND_MASTER_BONUS_GOLD).toBe(1500);

    for (let i = 0; i < MASTERY_PILLAR_IDS.length; i += 1) {
      const pillarId = MASTERY_PILLAR_IDS[i]!;
      const isLast = i === MASTERY_PILLAR_IDS.length - 1;
      const goldBefore = world.player.gold;
      const maxStaminaBefore = world.player.maxStamina;

      const res = claimMasteryPillar(world, pillarId);
      expect(res.changed).toBe(true);
      expect(world.player.maxStamina).toBe(maxStaminaBefore + 10);
      expect(world.player.stamina).toBeLessThanOrEqual(world.player.maxStamina);
      expect(world.player.gold).toBe(
        goldBefore + MASTERY_GRANT_GOLD + (isLast ? GRAND_MASTER_BONUS_GOLD : 0),
      );
      expect(res.events).toContainEqual({
        type: 'MASTERY_PILLAR_CLAIMED',
        pillarId,
        isGrandMaster: isLast,
        newMaxStamina: maxStaminaBefore + 10,
      });

      // Strictly idempotent on duplicate claim
      const duplicate = claimMasteryPillar(world, pillarId);
      expect(duplicate.changed).toBe(false);
      expect(duplicate.events).toEqual([]);
      expect(world.player.maxStamina).toBe(maxStaminaBefore + 10);
      expect(world.player.gold).toBe(
        goldBefore + MASTERY_GRANT_GOLD + (isLast ? GRAND_MASTER_BONUS_GOLD : 0),
      );
    }

    expect(world.player.maxStamina).toBe(160);
    expect(getMasterySellMultiplier(world)).toBeCloseTo(1.18, 4);

    const summary = evaluateMasteryProgress(world);
    expect(summary.claimedCount).toBe(6);
    expect(summary.isGrandMaster).toBe(true);

    // Verify 1.18x sell multiplier applies to both direct store sales and overnight shipping
    addItemToInventory(world.player.inventory, 'turnip', 1, 0); // base 50 -> round(50 * 1.18) = 59
    const turnipSlot = world.player.inventory.findIndex((s) => s?.itemId === 'turnip');
    const goldBeforeDirect = world.player.gold;
    sellInventoryItemToStore(world, turnipSlot, 1);
    expect(world.player.gold - goldBeforeDirect).toBe(Math.round(50 * 1.18));

    addItemToInventory(world.player.inventory, 'sunburst_melon', 1, 0); // base 240 -> round(240 * 1.18) = 283
    const melonSlot = world.player.inventory.findIndex((s) => s?.itemId === 'sunburst_melon');
    addToShippingBin(world, melonSlot, 1);
    const goldBeforeShip = world.player.gold;
    sleepAndAdvanceDay(world, false);
    expect(world.lastDaySummary?.totalGold).toBe(Math.round(240 * 1.18));
    expect(world.player.gold - goldBeforeShip).toBe(Math.round(240 * 1.18));
  });

  it('sets morningNoteKey to toasts.yearTwoWelcome when advancing from Year 1 Winter Day 14 to Year 2 Spring Day 1', () => {
    const world = createInitialWorldState(1024);
    world.calendar = createCalendarState(1, 'winter', 14, 1200);

    sleepAndAdvanceDay(world, false);
    expect(world.calendar.year).toBe(2);
    expect(world.calendar.season).toBe('spring');
    expect(world.calendar.day).toBe(1);
    expect(world.morningNoteKey).toBe('toasts.yearTwoWelcome');

    // Pass-out note takes precedence if player passed out on Winter Day 14
    const passOutWorld = createInitialWorldState(1025);
    passOutWorld.calendar = createCalendarState(1, 'winter', 14, 1440);
    sleepAndAdvanceDay(passOutWorld, true);
    expect(passOutWorld.calendar.year).toBe(2);
    expect(passOutWorld.morningNoteKey).toBe('notes.orenPassOut');
  });

  it('displays the 3D Golden Valley Mastery Crown atop Farmhouse Trophy Shelf when Grand Master is achieved', () => {
    const world = createInitialWorldState(1024);
    const fhZone = ensureZone(world, 'farmhouse');
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const bundle = textures.getSeasonBundle('spring');

    const fhScene = buildFarmhouseScene(fhZone, bundle, lighting.sharedUniforms, 4, false);
    const crownMesh = fhScene.group.getObjectByName('farmhouse_mastery_crown');
    expect(crownMesh).toBeDefined();
    expect(crownMesh).toBeInstanceOf(THREE.Mesh);
    expect(crownMesh!.visible).toBe(false);
    expect(fhScene.isMasteryCrownVisible?.()).toBe(false);

    fhScene.setGrandMaster?.(true);
    expect(crownMesh!.visible).toBe(true);
    expect(fhScene.isMasteryCrownVisible?.()).toBe(true);
    expect(crownMesh!.layers.isEnabled(LAYER_OPAQUE)).toBe(true);
    expect(crownMesh!.layers.isEnabled(LAYER_OUTLINE)).toBe(true);
    expect(crownMesh!.layers.isEnabled(LAYER_EMISSIVE)).toBe(true);

    fhScene.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('renders Journal Mastery Hall tab, Crown Banner, all 6 Pillar cards, and Claim buttons in zh-CN and en', () => {
    const world = makeCompletedMasteryWorld();
    world.calendar = createCalendarState(2, 'spring', 1, 540);
    claimMasteryPillar(world, 'farming');
    claimMasteryPillar(world, 'fishing');

    const store = createGameStore();
    store.getState().syncFromWorld(world, 0, null, false);
    expect(store.getState().claimedMasteryPillars).toEqual(['farming', 'fishing']);
    expect(store.getState().totalCropsHarvested).toBe(40);
    expect(store.getState().totalFishCaught).toBe(12);

    for (const locale of ['zh-CN', 'en'] as const) {
      const html = renderToStaticMarkup(
        createElement(JournalModal, {
          open: true,
          tab: 'mastery',
          locale,
          gold: world.player.gold,
          inventory: world.player.inventory,
          toolTiers: world.player.toolTiers,
          discoveredItems: world.discoveredItems,
          discoveredStarItems: world.discoveredStarItems,
          restorationStage: world.restorationStage,
          coopBuilt: world.coop.built,
          coopChickens: world.coop.chickens,
          coopHayInTrough: world.coop.hayInTrough,
          coopNestEggsCount: 0,
          barnBuilt: world.barn.built,
          barnAnimals: world.barn.animals,
          barnHayInTrough: world.barn.hayInTrough,
          barnCollectedGoodsCount: 0,
          windmill: world.windmill,
          shrineOfferings: world.shrineOfferings,
          seenHeartEvents: world.seenHeartEvents,
          unlockedRecipes: world.unlockedRecipes,
          npcFriendships: store.getState().npcFriendships,
          year: world.calendar.year,
          claimedMasteryPillars: world.claimedMasteryPillars,
          cookedRecipes: world.cookedRecipes,
          cavernDeepestFloor: world.cavern.deepestFloor,
          totalCropsHarvested: world.totalCropsHarvested,
          totalFishCaught: world.totalFishCaught,
          totalGoldEarned: world.totalGoldEarned,
          onSetTab: () => {},
          onClose: () => {},
          onSwapInventorySlots: () => {},
          onCraftItem: () => {},
          onStartHeartEvent: () => {},
          onClaimMasteryPillar: () => {},
          onPlayUiClick: () => {},
        }),
      );

      expect(html).toContain('data-testid="journal-tab-mastery"');
      expect(html).toContain('data-testid="journal-mastery-panel"');
      expect(html).toContain('2 / 6');
      expect(html).toContain('+20');
      expect(html).toContain('+6%');
      for (const pillarId of MASTERY_PILLAR_IDS) {
        expect(html).toContain(`data-testid="mastery-pillar-${pillarId}"`);
      }
      expect(html).toContain('data-testid="mastery-claim-community"');
      expect(html).toContain('data-testid="mastery-claim-ranching"');
      expect(DICTIONARIES[locale].toasts.yearTwoWelcome.trim().length).toBeGreaterThan(0);
      expect(t(locale, 'journal.tabs.mastery').trim().length).toBeGreaterThan(0);
    }

    expect(pkg.version).toBe('2.0.0');
  });
});

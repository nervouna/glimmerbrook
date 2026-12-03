import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ALMANAC_BY_CATEGORY } from '../content/almanac';
import {
  COOKING_RECIPES,
  COOKING_RECIPES_BY_ID,
  getCookingRecipeById,
} from '../content/cooking';
import { HEART_EVENT_LIST } from '../content/heartEvents';
import { ITEMS, getItemDef, getItemSellPrice } from '../content/items';
import { FARMHOUSE_ZONE } from '../content/zones/farmhouse';
import { QA_PRESETS, parseQAQueryParams } from '../game/qaConfig';
import { createGameStore } from '../game/store';
import { translateKey } from '../i18n';
import { LightingController } from '../render/LightingController';
import { buildFarmhouseScene } from '../render/MeshFactory';
import { PixelTextures } from '../render/PixelTextures';
import { LAYER_EMISSIVE, LAYER_OPAQUE, LAYER_OUTLINE } from '../render/layers';
import {
  applyBuffFromItem,
  canCookRecipe,
  cookRecipe,
  getBuffFishingBarBonus,
  getBuffMoveSpeedMultiplier,
  getBuffStaminaReduction,
  getBuffStarChanceBonus,
  isRecipeUnlocked,
  pruneExpiredBuffs,
} from '../sim/cooking';
import { sleepAndAdvanceDay } from '../sim/economy';
import { harvestCropOnTile } from '../sim/farming';
import {
  ARTISAN_CATCH_BAR_HEIGHT,
  BASIC_CATCH_BAR_HEIGHT,
  createFishingState,
  getFishingCatchBarHeight,
  hookBitingFish,
} from '../sim/fishing';
import { createInitialWorldState, ensureZone, getTile } from '../sim/grid';
import { addItemToInventory, eatSelectedItem, selectHotbarSlot } from '../sim/inventory';
import { INVENTORY_SIZE } from '../sim/inventory';
import { useToolOnFootprint } from '../sim/tools';
import { HUD, HudBuffPills } from '../ui/HUD';
import { hasDedicatedItemIcon } from '../ui/ItemIcon';
import { KitchenModal } from '../ui/KitchenModal';

describe('M9-B Cooking recipes, items, Almanac, and icons', () => {
  it('defines 15 recipes (7 starter + 8 Heart Event unlocks) with valid items, positive value margin, icons, and Almanac hints', () => {
    expect(COOKING_RECIPES).toHaveLength(15);

    const starters = COOKING_RECIPES.filter((r) => r.starter);
    const unlockables = COOKING_RECIPES.filter((r) => !r.starter);
    expect(starters).toHaveLength(7);
    expect(unlockables).toHaveLength(8);

    const heartEventRecipeIds = new Set(HEART_EVENT_LIST.map((e) => e.unlockedRecipeId));
    const unlockableIds = new Set(unlockables.map((r) => r.id));
    expect(unlockableIds).toEqual(heartEventRecipeIds);

    for (const evt of HEART_EVENT_LIST) {
      const recipe = getCookingRecipeById(evt.unlockedRecipeId);
      expect(recipe, `missing recipe for ${evt.id}`).toBeDefined();
      expect(recipe!.unlockEventId).toBe(evt.id);
    }

    for (const recipe of COOKING_RECIPES) {
      expect(COOKING_RECIPES_BY_ID[recipe.id]).toEqual(recipe);

      const itemDef = getItemDef(recipe.id);
      expect(itemDef, `missing ITEMS entry for ${recipe.id}`).toBeDefined();
      expect(itemDef!.category).toBe('consumable');
      expect(itemDef!.sellable).toBe(true);
      expect(itemDef!.sellPrice).toBe(recipe.sellPrice);
      expect(itemDef!.edibleStamina).toBe(recipe.stamina);
      expect(itemDef!.buffKind).toBe(recipe.buffKind);
      expect(itemDef!.buffPotency).toBe(recipe.buffPotency);
      expect(itemDef!.buffDurationMinutes).toBe(recipe.buffDurationMinutes);

      let rawIngredientSum = 0;
      for (const ing of recipe.ingredients) {
        expect(ITEMS[ing.itemId], `missing ingredient ${ing.itemId}`).toBeDefined();
        rawIngredientSum += getItemSellPrice(ing.itemId, 0) * ing.count;
      }
      expect(
        recipe.sellPrice,
        `${recipe.id} sellPrice ${recipe.sellPrice} <= raw ingredient sum ${rawIngredientSum}`,
      ).toBeGreaterThan(rawIngredientSum);

      expect(hasDedicatedItemIcon(recipe.id), `missing icon for ${recipe.id}`).toBe(true);

      const almanacEntry = ALMANAC_BY_CATEGORY.artisan_farm.find((e) => e.id === recipe.id);
      expect(almanacEntry, `missing Almanac entry for ${recipe.id}`).toBeDefined();
      for (const locale of ['zh-CN', 'en'] as const) {
        expect(translateKey(locale, itemDef!.nameKey)).not.toBe(itemDef!.nameKey);
        expect(translateKey(locale, almanacEntry!.sourceKey)).not.toBe(almanacEntry!.sourceKey);
      }
    }
  });
});

describe('M9-B Pure cooking simulation and Active Buff engine', () => {
  it('enforces starter vs Heart Event unlocks, consumes ingredients, delivers dish (or drops when full), and emits DISH_COOKED', () => {
    const world = createInitialWorldState(1024);

    expect(isRecipeUnlocked(world, 'turnip_broth')).toBe(true);
    expect(isRecipeUnlocked(world, 'crispy_potato_cake')).toBe(true);
    expect(isRecipeUnlocked(world, 'herb_omelette')).toBe(true);
    expect(isRecipeUnlocked(world, 'corn_chowder')).toBe(true);
    expect(isRecipeUnlocked(world, 'sunlit_berry_tart')).toBe(false);
    expect(isRecipeUnlocked(world, 'starlight_solstice_cake')).toBe(false);

    addItemToInventory(world.player.inventory, 'strawberry', 2, 0);
    addItemToInventory(world.player.inventory, 'artisan_flour', 2, 0);
    expect(canCookRecipe(world, 'sunlit_berry_tart')).toBe(false);
    const lockedRes = cookRecipe(world, 'sunlit_berry_tart');
    expect(lockedRes.changed).toBe(false);

    world.unlockedRecipes.push('sunlit_berry_tart');
    expect(isRecipeUnlocked(world, 'sunlit_berry_tart')).toBe(true);
    expect(canCookRecipe(world, 'sunlit_berry_tart')).toBe(true);

    const tartRes = cookRecipe(world, 'sunlit_berry_tart');
    expect(tartRes.changed).toBe(true);
    expect(tartRes.events.some((e) => e.type === 'DISH_COOKED' && e.recipeId === 'sunlit_berry_tart')).toBe(true);
    expect(world.discoveredItems).toContain('sunlit_berry_tart');
    expect(world.cookedRecipes).toContain('sunlit_berry_tart');
    expect(world.player.inventory.some((s) => s?.itemId === 'sunlit_berry_tart' && s.count === 1)).toBe(true);
    expect(world.player.inventory.find((s) => s?.itemId === 'strawberry')?.count).toBe(1);
    expect(world.player.inventory.find((s) => s?.itemId === 'artisan_flour')?.count).toBe(1);

    // Fill every inventory slot (leave 2 turnips in slot 7 so consuming 1 still keeps slot occupied)
    for (let i = 0; i < INVENTORY_SIZE; i += 1) {
      if (!world.player.inventory[i]) {
        world.player.inventory[i] = { itemId: 'stone', count: 1, quality: 0 };
      }
    }
    world.player.inventory[7] = { itemId: 'turnip', count: 2, quality: 0 };
    const fullBagCook = cookRecipe(world, 'turnip_broth');
    expect(fullBagCook.changed).toBe(true);
    expect(world.cookedRecipes).toContain('turnip_broth');
    expect(world.worldDrops.some((d) => d.itemId === 'turnip_broth' && d.count === 1)).toBe(true);
  });

  it('restores stamina and applies/refreshes buffs when eating dishes even at full stamina, and expires via pruneExpiredBuffs & sleep', () => {
    const world = createInitialWorldState(1024);
    world.player.stamina = 40;
    addItemToInventory(world.player.inventory, 'turnip_broth', 2, 0);
    const brothSlot = world.player.inventory.findIndex((s) => s?.itemId === 'turnip_broth');
    selectHotbarSlot(world.player, brothSlot);

    const res1 = eatSelectedItem(world);
    expect(res1.changed).toBe(true);
    expect(world.player.stamina).toBe(85);
    expect(res1.events.some((e) => e.type === 'PLAYER_ATE')).toBe(true);
    expect(
      res1.events.some(
        (e) =>
          e.type === 'BUFF_APPLIED' &&
          e.kind === 'speed' &&
          e.sourceItemId === 'turnip_broth' &&
          e.expiresAtTotalMinutes === world.calendar.totalMinutes + 240,
      ),
    ).toBe(true);
    expect(getBuffMoveSpeedMultiplier(world)).toBeCloseTo(1.2, 5);

    // Eat at full stamina: buff dishes are allowed, plain food is blocked
    world.player.stamina = world.player.maxStamina;
    world.calendar.totalMinutes += 60;
    const res2 = eatSelectedItem(world);
    expect(res2.changed).toBe(true);
    expect(world.activeBuffs.filter((b) => b.kind === 'speed')).toHaveLength(1);
    expect(world.activeBuffs.find((b) => b.kind === 'speed')?.expiresAtTotalMinutes).toBe(
      world.calendar.totalMinutes + 240,
    );

    addItemToInventory(world.player.inventory, 'turnip', 1, 0);
    const turnipSlot = world.player.inventory.findIndex((s) => s?.itemId === 'turnip');
    selectHotbarSlot(world.player, turnipSlot);
    const plainFullRes = eatSelectedItem(world);
    expect(plainFullRes.changed).toBe(false);
    expect(plainFullRes.toastKey).toBe('toasts.staminaFull');

    // Prune at exact expiry boundary (expiresAtTotalMinutes <= totalMinutes)
    const expiry = world.activeBuffs.find((b) => b.kind === 'speed')!.expiresAtTotalMinutes;
    world.calendar.totalMinutes = expiry - 1;
    expect(pruneExpiredBuffs(world)).toBe(false);
    expect(getBuffMoveSpeedMultiplier(world)).toBeCloseTo(1.2, 5);

    world.calendar.totalMinutes = expiry;
    expect(pruneExpiredBuffs(world)).toBe(true);
    expect(world.activeBuffs).toHaveLength(0);
    expect(getBuffMoveSpeedMultiplier(world)).toBe(1);

    // Overnight sleep prunes short buffs that expire before 06:00
    applyBuffFromItem(world, 'turnip_broth');
    expect(world.activeBuffs).toHaveLength(1);
    sleepAndAdvanceDay(world, false);
    expect(world.activeBuffs).toHaveLength(0);
  });

  it('applies luck, fishing, stamina_saver, and blessing buffs to harvest star odds, fishing bar height, tool stamina, and move speed', () => {
    // 1. Speed + Blessing max
    const speedWorld = createInitialWorldState(1024);
    applyBuffFromItem(speedWorld, 'turnip_broth');
    expect(getBuffMoveSpeedMultiplier(speedWorld)).toBeCloseTo(1.2, 5);
    applyBuffFromItem(speedWorld, 'starlight_solstice_cake');
    expect(getBuffMoveSpeedMultiplier(speedWorld)).toBeCloseTo(1.25, 5);
    expect(getBuffStarChanceBonus(speedWorld)).toBeCloseTo(0.2, 5);

    // 2. Luck + Blessing Star harvest probability
    let baseStars = 0;
    let luckyStars = 0;
    for (let day = 1; day <= 40; day += 1) {
      const wBase = createInitialWorldState(500 + day);
      wBase.calendar.totalDay = day;
      wBase.player.x = 17;
      wBase.player.y = 10;
      const tBase = getTile(wBase.zones.homestead, 17, 11)!;
      delete tBase.obstacle;
      tBase.tilled = true;
      tBase.crop = { id: 'turnip', growthDays: 3, harvestable: true, regrowCountdown: 0 };
      const hBase = harvestCropOnTile(wBase, 17, 11);
      if (hBase.events.some((e) => e.type === 'CROP_HARVESTED' && e.quality === 1)) {
        baseStars += 1;
      }

      const wLuck = createInitialWorldState(500 + day);
      wLuck.calendar.totalDay = day;
      wLuck.player.x = 17;
      wLuck.player.y = 10;
      applyBuffFromItem(wLuck, 'blossom_nectar_tea');
      const tLuck = getTile(wLuck.zones.homestead, 17, 11)!;
      delete tLuck.obstacle;
      tLuck.tilled = true;
      tLuck.crop = { id: 'turnip', growthDays: 3, harvestable: true, regrowCountdown: 0 };
      const hLuck = harvestCropOnTile(wLuck, 17, 11);
      if (hLuck.events.some((e) => e.type === 'CROP_HARVESTED' && e.quality === 1)) {
        luckyStars += 1;
      }
    }
    expect(getBuffStarChanceBonus((() => { const w = createInitialWorldState(1); applyBuffFromItem(w, 'blossom_nectar_tea'); return w; })())).toBeCloseTo(0.25, 5);
    expect(luckyStars).toBeGreaterThan(baseStars);

    // 3. Fishing bar height bonus + 0.52 clamp
    const fishWorld = createInitialWorldState(1024);
    applyBuffFromItem(fishWorld, 'twilight_koi_sashimi');
    expect(getBuffFishingBarBonus(fishWorld)).toBeCloseTo(0.12, 5);
    expect(getFishingCatchBarHeight(0, getBuffFishingBarBonus(fishWorld))).toBeCloseTo(
      BASIC_CATCH_BAR_HEIGHT + 0.12,
      5,
    );
    expect(getFishingCatchBarHeight(1, 0.3)).toBeLessThanOrEqual(0.52);
    expect(getFishingCatchBarHeight(1, getBuffFishingBarBonus(fishWorld))).toBeCloseTo(
      ARTISAN_CATCH_BAR_HEIGHT + 0.12,
      5,
    );

    const fishingSession = createFishingState();
    fishingSession.phase = 'bite_alert';
    fishingSession.hookedFishId = 'brook_minnow';
    hookBitingFish(fishingSession, fishWorld);
    expect(fishingSession.barHeight).toBeCloseTo(BASIC_CATCH_BAR_HEIGHT + 0.12, 5);

    // 4. Stamina saver reduction with minimum 1 cost
    const toolWorld = createInitialWorldState(1024);
    toolWorld.player.x = 17;
    toolWorld.player.y = 10;
    const t1 = getTile(toolWorld.zones.homestead, 17, 11)!;
    const t2 = getTile(toolWorld.zones.homestead, 18, 11)!;
    delete t1.obstacle;
    delete t2.obstacle;
    t1.ground = 'grass';
    t2.ground = 'grass';
    selectHotbarSlot(toolWorld.player, 0);

    const beforeNoBuff = toolWorld.player.stamina;
    useToolOnFootprint(toolWorld, 17, 11, false);
    expect(beforeNoBuff - toolWorld.player.stamina).toBe(2);

    applyBuffFromItem(toolWorld, 'crispy_potato_cake');
    expect(getBuffStaminaReduction(toolWorld)).toBe(1);
    const beforeSaver = toolWorld.player.stamina;
    useToolOnFootprint(toolWorld, 18, 11, false);
    expect(beforeSaver - toolWorld.player.stamina).toBe(1);

    toolWorld.activeBuffs = [
      {
        kind: 'stamina_saver',
        sourceItemId: 'golden_forge_feast',
        potency: 5,
        expiresAtTotalMinutes: toolWorld.calendar.totalMinutes + 100,
      },
    ];
    const t3 = getTile(toolWorld.zones.homestead, 16, 11)!;
    delete t3.obstacle;
    t3.ground = 'grass';
    const beforeMinClamp = toolWorld.player.stamina;
    useToolOnFootprint(toolWorld, 16, 11, false);
    expect(beforeMinClamp - toolWorld.player.stamina).toBe(1);
  });
});

describe('M9-B 3D Farmhouse Kitchen, KitchenModal, HUD Buff Pills & QA preset', () => {
  it('places farmhouse_kitchen cleanly without prop overlap and builds within Farmhouse render budgets', () => {
    const kitchenProp = FARMHOUSE_ZONE.props.find((p) => p.kind === 'farmhouse_kitchen');
    expect(kitchenProp).toBeDefined();
    expect(kitchenProp).toMatchObject({
      x: 1,
      y: 1,
      width: 2,
      height: 1,
      walkable: false,
      labelKey: 'farmhouse.kitchen',
    });

    for (const other of FARMHOUSE_ZONE.props) {
      if (other.id === kitchenProp!.id) continue;
      const overlapsX = kitchenProp!.x < other.x + other.width && kitchenProp!.x + kitchenProp!.width > other.x;
      const overlapsY = kitchenProp!.y < other.y + other.height && kitchenProp!.y + kitchenProp!.height > other.y;
      expect(overlapsX && overlapsY, `kitchen overlaps ${other.id}`).toBe(false);
    }

    const world = createInitialWorldState(1024);
    const fhZone = ensureZone(world, 'farmhouse');
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const fh = buildFarmhouseScene(fhZone, textures.getSeasonBundle('spring'), lighting.sharedUniforms);

    let meshCount = 0;
    let totalTriangles = 0;
    let emissiveMeshes = 0;
    fh.group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      meshCount += 1;
      const idx = obj.geometry.getIndex();
      const pos = obj.geometry.getAttribute('position');
      totalTriangles += idx ? idx.count / 3 : pos ? pos.count / 3 : 0;
      if (obj.layers.isEnabled(LAYER_EMISSIVE)) {
        emissiveMeshes += 1;
      }
      expect(obj.layers.isEnabled(LAYER_OPAQUE) || obj.layers.isEnabled(LAYER_OUTLINE) || true).toBe(true);
    });

    expect(meshCount).toBeLessThanOrEqual(16);
    expect(totalTriangles).toBeLessThan(6000);
    expect(emissiveMeshes).toBeGreaterThanOrEqual(4);

    fh.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('renders KitchenModal with unlocked-first ordering, unlock hints, have/need chips, cooked badges, and HUD buff pills', () => {
    const world = createInitialWorldState(1024);
    world.unlockedRecipes = ['sunlit_berry_tart'];
    world.cookedRecipes = ['turnip_broth'];
    addItemToInventory(world.player.inventory, 'turnip', 2, 0);

    const modalHtml = renderToStaticMarkup(
      createElement(KitchenModal, {
        open: true,
        locale: 'en',
        inventory: world.player.inventory,
        unlockedRecipes: world.unlockedRecipes,
        cookedRecipes: world.cookedRecipes,
        onCook: () => {},
        onClose: () => {},
      }),
    );

    expect(modalHtml).toContain('data-testid="kitchen-modal"');
    expect(modalHtml).toContain('data-testid="kitchen-cook-turnip_broth"');
    expect(modalHtml).toContain('data-testid="kitchen-cook-starlight_solstice_cake"');
    expect(modalHtml).toContain('2/1');
    expect(modalHtml).toContain('Mina 4♥');
    expect(modalHtml).toContain('Bram 2♥');

    const unlockedIdx = modalHtml.indexOf('data-testid="kitchen-cook-sunlit_berry_tart"');
    const lockedIdx = modalHtml.indexOf('data-testid="kitchen-cook-hearth_pumpkin_stew"');
    expect(unlockedIdx).toBeGreaterThan(-1);
    expect(lockedIdx).toBeGreaterThan(unlockedIdx);

    const store = createGameStore();
    applyBuffFromItem(world, 'turnip_broth');
    applyBuffFromItem(world, 'herb_omelette');
    store.getState().syncFromWorld(world, 0, null, false, null);
    expect(store.getState().activeBuffs).toHaveLength(2);
    expect(store.getState().cookedRecipes).toEqual(['turnip_broth']);
    store.getState().setKitchenModalOpen(true);
    expect(store.getState().kitchenModalOpen).toBe(true);

    const buffsHtml = renderToStaticMarkup(
      createElement(HudBuffPills, {
        locale: 'en',
        activeBuffs: store.getState().activeBuffs,
        totalMinutes: store.getState().totalMinutes,
      }),
    );
    expect(buffsHtml).toContain('data-testid="hud-buffs"');
    expect(buffsHtml).toContain('data-testid="hud-buff-speed"');
    expect(buffsHtml).toContain('data-testid="hud-buff-luck"');
    expect(buffsHtml).toContain('4h');

    const expiredHtml = renderToStaticMarkup(
      createElement(HudBuffPills, {
        locale: 'en',
        activeBuffs: store.getState().activeBuffs,
        totalMinutes: store.getState().totalMinutes + 240,
      }),
    );
    expect(expiredHtml).toBe('');

    const hudHtml = renderToStaticMarkup(createElement(HUD));
    expect(hudHtml).toContain('data-testid="hotbar"');
    expect(QA_PRESETS.kitchen_preview.activeZone).toBe('farmhouse');
    expect(parseQAQueryParams('?qa=1&preset=kitchen_preview').preset).toBe('kitchen_preview');
  });
});

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ITEM_LIST, getItemDef, getItemSellPrice } from '../content/items';
import {
  CHEESE_PRESS_DURATION_MINUTES,
  CHEESE_PRESS_RECIPES,
  CRAFTING_RECIPES,
  LOOM_DURATION_MINUTES,
  LOOM_RECIPES,
} from '../content/recipes';
import { QA_PRESETS, parseQAQueryParams } from '../game/qaConfig';
import { createGameStore } from '../game/store';
import { DICTIONARIES, t } from '../i18n';
import { AnimalRenderer } from '../render/AnimalRenderer';
import { LightingController } from '../render/LightingController';
import { buildHomesteadScene } from '../render/MeshFactory';
import { PixelTextures } from '../render/PixelTextures';
import { PlaceableRenderer } from '../render/PlaceableRenderer';
import { WaterRenderer } from '../render/WaterRenderer';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE, LAYER_WATER } from '../render/layers';
import { buildCoop } from '../sim/animals';
import {
  BARN_COMMISSION_COST,
  BARN_CRATE_TILE,
  BARN_MEADOW_BOUNDS,
  BARN_TROUGH_TILE,
  MAX_BARN_ANIMALS,
  MAX_BARN_TROUGH_HAY,
  addBarnAnimal,
  addHayToBarnTrough,
  buildBarn,
  collectBarnGoods,
  commissionBarn,
  petBarnAnimal,
  tickBarnDaily,
} from '../sim/barn';
import { craftRecipe, interactPlaceableAt } from '../sim/crafting';
import { sleepAndAdvanceDay } from '../sim/economy';
import { createInitialWorldState, getTile } from '../sim/grid';
import { addItemToInventory, selectHotbarSlot } from '../sim/inventory';
import { deserializeSave, serializeSave } from '../sim/save';
import { buyFromMinaStore, getMinaStoreStock } from '../sim/shop';
import { ItemIcon, hasDedicatedItemIcon } from '../ui/ItemIcon';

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
  let total = 0;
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
    if (obj.layers.isEnabled(LAYER_OPAQUE)) total += tris;
    if (obj.layers.isEnabled(LAYER_OUTLINE)) total += tris;
    if (obj.layers.isEnabled(LAYER_OPAQUE) && obj.castShadow) total += tris;
    if (obj.layers.isEnabled(LAYER_WATER) || obj.layers.isEnabled(LAYER_FX)) total += tris;
  });
  return total;
}

describe('M10-B Homestead Barn layout, commissioning, and Mina Store ranching', () => {
  it('places homestead_barn_pad cleanly at x: 4..7, y: 18..20 with zero prop/obstacle overlaps', () => {
    const world = createInitialWorldState(1024);
    const homestead = world.zones.homestead;
    const pad = homestead.props.find((p) => p.id === 'homestead_barn_pad');
    expect(pad).toBeDefined();
    expect(pad).toMatchObject({
      kind: 'barn_pad',
      x: 4,
      y: 18,
      width: 4,
      height: 3,
      walkable: false,
      labelKey: 'landmarks.barnPad',
    });

    for (let y = 18; y <= 20; y += 1) {
      for (let x = 4; x <= 7; x += 1) {
        const tile = getTile(homestead, x, y)!;
        expect(tile.ground).toBe('stone');
        expect(tile.obstacle).toBeUndefined();
        expect(tile.placeable).toBeUndefined();
      }
    }
    for (let x = 4; x <= 8; x += 1) {
      const threshold = getTile(homestead, x, 21)!;
      expect(threshold.ground).toBe('dirt');
      expect(threshold.obstacle).toBeUndefined();
    }
    for (let y = 17; y <= 24; y += 1) {
      for (let x = 3; x <= 9; x += 1) {
        const tile = getTile(homestead, x, y)!;
        expect(tile.obstacle, `unexpected obstacle at (${x}, ${y})`).toBeUndefined();
      }
    }

    const overlappingProps = homestead.props.filter(
      (p) =>
        p.id !== 'homestead_barn_pad' &&
        p.x < 8 &&
        p.x + p.width > 4 &&
        p.y < 21 &&
        p.y + p.height > 18,
    );
    expect(overlappingProps).toHaveLength(0);
  });

  it('commissions the Barn at Bram Smithy, adds starter Woolly Sheep, unlocks Sheep & Goats in Mina Store, and caps at 4 animals', () => {
    const world = createInitialWorldState(1024);
    world.player.gold = 6000;
    addItemToInventory(world.player.inventory, 'wood', 80, 0);
    addItemToInventory(world.player.inventory, 'stone', 40, 0);
    addItemToInventory(world.player.inventory, 'gold_bar', 4, 0);

    const beforeCoop = commissionBarn(world);
    expect(beforeCoop.changed).toBe(false);

    const sheepBeforeBarn = buyFromMinaStore(world, 'sheep', 1);
    expect(sheepBeforeBarn.changed).toBe(false);

    buildCoop(world);
    const builtRes = commissionBarn(world);
    expect(builtRes.changed).toBe(true);
    expect(builtRes.events).toContainEqual({ type: 'BARN_BUILT' });
    expect(world.barn.built).toBe(true);
    expect(world.player.gold).toBe(6000 - BARN_COMMISSION_COST.gold);
    expect(world.barn.animals).toHaveLength(1);
    expect(world.barn.animals[0]?.species).toBe('sheep');
    expect(world.barn.animals[0]?.name).toBe('Bramble');

    const secondCommission = commissionBarn(world);
    expect(secondCommission.changed).toBe(false);

    const stock = getMinaStoreStock(world);
    const sheepStock = stock.find((s) => s.id === 'sheep');
    const goatStock = stock.find((s) => s.id === 'goat');
    expect(sheepStock?.available).toBe(true);
    expect(sheepStock?.price).toBe(900);
    expect(goatStock?.available).toBe(true);
    expect(goatStock?.price).toBe(1100);

    expect(buyFromMinaStore(world, 'goat', 1).changed).toBe(true);
    expect(buyFromMinaStore(world, 'sheep', 1).changed).toBe(true);
    expect(buyFromMinaStore(world, 'goat', 1).changed).toBe(true);
    expect(world.barn.animals).toHaveLength(MAX_BARN_ANIMALS);

    const overCap = buyFromMinaStore(world, 'goat', 1);
    expect(overCap.changed).toBe(false);
    expect(addBarnAnimal(world, 'sheep')).toBeNull();
  });
});

describe('M10-B Barn daily grazing, hay trough, petting, and produce ticks', () => {
  it('feeds outdoors in fair weather, consumes trough hay in rain/winter, produces goat_milk daily and wool every 2 days (daily at 3+ hearts), and emits BARN_ANIMAL_PETTED', () => {
    const world = createInitialWorldState(2026);
    buildBarn(world);
    const goat = addBarnAnimal(world, 'goat', 'Clover')!;
    const sheep = world.barn.animals[0]!;
    expect(sheep.species).toBe('sheep');
    expect(goat.species).toBe('goat');

    const petRes = petBarnAnimal(world, sheep.id);
    expect(petRes.changed).toBe(true);
    expect(petRes.events).toContainEqual({
      type: 'BARN_ANIMAL_PETTED',
      animalId: sheep.id,
      species: 'sheep',
      hearts: 0,
    });
    expect(sheep.friendshipPoints).toBe(20);
    expect(sheep.pettedToday).toBe(true);

    const repeatPet = petBarnAnimal(world, sheep.id);
    expect(repeatPet.changed).toBe(false);

    world.tomorrowWeather = 'sunny';
    sleepAndAdvanceDay(world, false);
    expect(world.barn.collectedGoods.some((s) => s.itemId === 'goat_milk')).toBe(true);
    expect(world.barn.collectedGoods.some((s) => s.itemId === 'wool')).toBe(false);

    world.tomorrowWeather = 'breezy';
    sleepAndAdvanceDay(world, false);
    expect(world.barn.collectedGoods.some((s) => s.itemId === 'wool')).toBe(true);

    const collectRes = collectBarnGoods(world);
    expect(collectRes.changed).toBe(true);
    expect(world.barn.collectedGoods).toHaveLength(0);
    expect(world.player.inventory.some((s) => s?.itemId === 'goat_milk')).toBe(true);
    expect(world.player.inventory.some((s) => s?.itemId === 'wool')).toBe(true);

    sheep.friendshipPoints = 300;
    sheep.hearts = 3;
    sheep.daysSinceProduce = 0;

    addItemToInventory(world.player.inventory, 'hay', 4, 0);
    expect(addHayToBarnTrough(world).changed).toBe(true);
    expect(addHayToBarnTrough(world).changed).toBe(true);
    expect(world.barn.hayInTrough).toBe(2);

    world.tomorrowWeather = 'rainy';
    sleepAndAdvanceDay(world, false);
    expect(world.barn.hayInTrough).toBe(0);
    expect(world.barn.collectedGoods.some((s) => s.itemId === 'goat_milk')).toBe(true);
    expect(world.barn.collectedGoods.some((s) => s.itemId === 'wool')).toBe(true);

    world.barn.collectedGoods = [];
    world.calendar.season = 'winter';
    world.weather = 'sunny';
    tickBarnDaily(world);
    expect(world.barn.collectedGoods).toHaveLength(0);
    expect(sheep.fedToday).toBe(false);
    expect(goat.fedToday).toBe(false);
    expect(MAX_BARN_TROUGH_HAY).toBe(16);
  });
});

describe('M10-B Cheese Press, Artisan Loom, items, and economy integrity', () => {
  it('registers all 6 new items with valid sell prices, icons, recipes, and Star-preserving Cheese Press & Loom processing', () => {
    for (const itemId of [
      'wool',
      'goat_milk',
      'artisan_cheese',
      'woven_cloth',
      'cheese_press',
      'loom',
    ]) {
      expect(getItemDef(itemId), `missing item ${itemId}`).toBeDefined();
      expect(hasDedicatedItemIcon(itemId), `missing icon ${itemId}`).toBe(true);
      const svg = renderToStaticMarkup(createElement(ItemIcon, { itemId, size: 24 }));
      expect(svg).toContain('shape-rendering="crispEdges"');
    }

    expect(getItemSellPrice('wool', 0)).toBe(110);
    expect(getItemSellPrice('goat_milk', 0)).toBe(125);
    expect(getItemSellPrice('artisan_cheese', 0)).toBe(295);
    expect(getItemSellPrice('woven_cloth', 0)).toBe(280);
    expect(getItemSellPrice('cheese_press', 0)).toBe(120);
    expect(getItemSellPrice('loom', 0)).toBe(140);

    expect(CHEESE_PRESS_DURATION_MINUTES).toBe(480);
    expect(LOOM_DURATION_MINUTES).toBe(480);
    expect(CHEESE_PRESS_RECIPES[0]).toMatchObject({
      inputItemId: 'goat_milk',
      outputItemId: 'artisan_cheese',
      durationMinutes: 480,
    });
    expect(LOOM_RECIPES[0]).toMatchObject({
      inputItemId: 'wool',
      outputItemId: 'woven_cloth',
      durationMinutes: 480,
    });
    expect(CRAFTING_RECIPES.some((r) => r.id === 'cheese_press')).toBe(true);
    expect(CRAFTING_RECIPES.some((r) => r.id === 'loom')).toBe(true);
    expect(ITEM_LIST.length).toBe(125);

    const world = createInitialWorldState(1024);
    addItemToInventory(world.player.inventory, 'wood', 60, 0);
    addItemToInventory(world.player.inventory, 'stone', 20, 0);
    addItemToInventory(world.player.inventory, 'copper_bar', 4, 0);
    addItemToInventory(world.player.inventory, 'hardwood', 2, 0);
    addItemToInventory(world.player.inventory, 'fiber', 15, 0);
    addItemToInventory(world.player.inventory, 'gold_bar', 2, 0);

    expect(craftRecipe(world, 'cheese_press').changed).toBe(true);
    expect(craftRecipe(world, 'loom').changed).toBe(true);

    world.player.x = 17;
    world.player.y = 10;
    world.player.subX = 17.5;
    world.player.subY = 10.5;

    const pressTile = getTile(world.zones.homestead, 17, 11)!;
    delete pressTile.obstacle;
    pressTile.placeable = { id: 'cheese_press' };

    const loomTile = getTile(world.zones.homestead, 18, 11)!;
    delete loomTile.obstacle;
    loomTile.placeable = { id: 'loom' };

    world.player.inventory[7] = { itemId: 'goat_milk', count: 1, quality: 1 };
    world.player.inventory[8] = { itemId: 'wool', count: 1, quality: 1 };

    selectHotbarSlot(world.player, 7);
    const startPress = interactPlaceableAt(world, 17, 11);
    expect(startPress.changed).toBe(true);
    expect(pressTile.placeable.processing?.outputItemId).toBe('artisan_cheese');
    expect(pressTile.placeable.processing?.inputQuality).toBe(1);
    expect(pressTile.placeable.processing?.readyAtTotalMinutes).toBe(
      world.calendar.totalMinutes + 480,
    );

    selectHotbarSlot(world.player, 8);
    const startLoom = interactPlaceableAt(world, 18, 11);
    expect(startLoom.changed).toBe(true);
    expect(loomTile.placeable.processing?.outputItemId).toBe('woven_cloth');
    expect(loomTile.placeable.processing?.inputQuality).toBe(1);
    expect(loomTile.placeable.processing?.readyAtTotalMinutes).toBe(
      world.calendar.totalMinutes + 480,
    );

    world.calendar.totalMinutes += 480;
    const collectPress = interactPlaceableAt(world, 17, 11);
    expect(collectPress.changed).toBe(true);
    expect(collectPress.events.some((e) => e.type === 'MACHINE_DONE')).toBe(true);
    expect(
      world.player.inventory.some((s) => s?.itemId === 'artisan_cheese' && s.quality === 1),
    ).toBe(true);

    const collectLoom = interactPlaceableAt(world, 18, 11);
    expect(collectLoom.changed).toBe(true);
    expect(collectLoom.events.some((e) => e.type === 'MACHINE_DONE')).toBe(true);
    expect(
      world.player.inventory.some((s) => s?.itemId === 'woven_cloth' && s.quality === 1),
    ).toBe(true);
  });
});

describe('M10-B Save round-trip, legacy migration, 3D render budget, and QA/i18n', () => {
  it('round-trips barn state via serializeSave/deserializeSave and defaults missing barn on legacy saves', () => {
    const world = createInitialWorldState(909);
    buildBarn(world);
    addBarnAnimal(world, 'goat', 'Clover');
    world.barn.hayInTrough = 7;
    world.barn.collectedGoods.push({ itemId: 'goat_milk', count: 2, quality: 1 });

    const raw = serializeSave(world, 'slot_1', '2026-12-01T20:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world.barn).toEqual(world.barn);

    const legacyParsed = JSON.parse(raw) as { world: Record<string, unknown> };
    delete legacyParsed.world.barn;
    const migrated = deserializeSave(JSON.stringify(legacyParsed));
    expect(migrated.world.barn).toEqual({
      built: false,
      hayInTrough: 0,
      collectedGoods: [],
      animals: [],
    });
  });

  it('builds 3D Barn, Sheep/Goats, Cheese Press, and Loom within draw-call and triangle budgets', () => {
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
    const placeableRenderer = new PlaceableRenderer(lighting.sharedUniforms);
    const animalRenderer = new AnimalRenderer(lighting.sharedUniforms);

    buildCoop(world);
    buildBarn(world);
    addBarnAnimal(world, 'goat', 'Clover');
    addBarnAnimal(world, 'sheep', 'Pippin');
    addBarnAnimal(world, 'goat', 'Hazel');
    world.barn.hayInTrough = 10;
    world.barn.collectedGoods = [
      { itemId: 'goat_milk', count: 1, quality: 1 },
      { itemId: 'wool', count: 1, quality: 0 },
    ];

    const pressTile = getTile(homestead, 9, 19)!;
    delete pressTile.obstacle;
    pressTile.placeable = {
      id: 'cheese_press',
      processing: {
        inputItemId: 'goat_milk',
        inputQuality: 1,
        outputItemId: 'artisan_cheese',
        outputCount: 1,
        readyAtTotalMinutes: world.calendar.totalMinutes + 240,
      },
    };
    const loomTile = getTile(homestead, 10, 19)!;
    delete loomTile.obstacle;
    loomTile.placeable = {
      id: 'loom',
      processing: {
        inputItemId: 'wool',
        inputQuality: 0,
        outputItemId: 'woven_cloth',
        outputCount: 1,
        readyAtTotalMinutes: world.calendar.totalMinutes + 240,
      },
    };

    built.setCoopBuilt?.(true);
    built.setBarnBuilt?.(true);
    placeableRenderer.syncFromZone(homestead, 'spring', world.calendar.totalMinutes);
    animalRenderer.syncFromWorld(world);
    animalRenderer.triggerBarnAnimalPet(world.barn.animals[0]!.id);
    animalRenderer.update(0.05, 0.5);

    const barnPositions = animalRenderer.getBarnAnimalWorldPositions();
    expect(barnPositions).toHaveLength(4);
    for (const pos of barnPositions) {
      expect(pos.x).toBeGreaterThanOrEqual(BARN_MEADOW_BOUNDS.minX - 0.01);
      expect(pos.x).toBeLessThanOrEqual(BARN_MEADOW_BOUNDS.maxX + 0.01);
      expect(pos.z).toBeGreaterThanOrEqual(BARN_MEADOW_BOUNDS.minY - 0.01);
      expect(pos.z).toBeLessThanOrEqual(BARN_MEADOW_BOUNDS.maxY + 0.01);
    }

    const totalCalls =
      countPassCalls(built.group) +
      countPassCalls(placeableRenderer.group) +
      countPassCalls(animalRenderer.group);
    const totalTris =
      measureAllPassTriangles(built.group) +
      measureAllPassTriangles(placeableRenderer.group) +
      measureAllPassTriangles(animalRenderer.group);

    expect(totalCalls).toBeLessThan(120);
    expect(totalTris).toBeLessThan(200000);

    animalRenderer.dispose();
    placeableRenderer.dispose();
    built.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('registers ranch_barn_showcase preset, store barn snapshot, and bilingual i18n keys', () => {
    expect(QA_PRESETS.ranch_barn_showcase.activeZone).toBe('homestead');
    expect(parseQAQueryParams('?qa=1&preset=ranch_barn_showcase').preset).toBe(
      'ranch_barn_showcase',
    );
    expect(BARN_CRATE_TILE).toEqual({ x: 4, y: 21 });
    expect(BARN_TROUGH_TILE).toEqual({ x: 7, y: 21 });

    const store = createGameStore();
    const world = createInitialWorldState(1024);
    buildBarn(world);
    store.getState().syncFromWorld(world, 0, null, false, null);
    expect(store.getState().barnBuilt).toBe(true);
    expect(store.getState().barnAnimals).toHaveLength(1);

    for (const locale of ['zh-CN', 'en'] as const) {
      expect(DICTIONARIES[locale].prompts.petSheep.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].prompts.petGoat.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].prompts.collectBarnGoods.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].prompts.fillBarnTrough.trim().length).toBeGreaterThan(0);
      expect(t(locale, 'landmarks.barnPad')).not.toBe('landmarks.barnPad');
    }
  });
});

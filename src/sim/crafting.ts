import { gardenHint } from './garden';
import { getItemDef } from '../content/items';
import {
  CHEESE_PRESS_RECIPES,
  CHEST_COLOR_TAGS,
  type CraftableId,
  CRAFTING_RECIPES,
  FURNACE_RECIPES,
  LOOM_RECIPES,
  MAYO_RECIPES,
  RECIPES_BY_ID,
  resolvePreserveJarRecipe,
} from '../content/recipes';
import type { SimActionResult, SimEvent } from './events';
import {
  WALKABLE_PLACEABLE_IDS,
  getActiveZone,
  getTile,
  isBlockedByProp,
  isWithinTileReach,
} from './grid';
import {
  INVENTORY_SIZE,
  addItemToInventory,
  consumeSelectedItem,
  deliverDropToPlayer,
  getSelectedItem,
  recordItemDiscovery,
  removeItemFromInventory,
} from './inventory';
import type { ItemStack, Quality, WorldState, ZoneId, ZoneState } from './state';

export const CHEST_CAPACITY = 24;
export const PATH_SPEED_MULTIPLIER = 1.12;

export interface MachineInteractResult extends SimActionResult {
  openChest?: { zone: ZoneId; x: number; y: number };
}

export interface QuickStackResult extends SimActionResult {
  movedCount: number;
  movedStacks: number;
  hadMatchingItems: boolean;
}

export function countTotalItem(
  inventory: ReadonlyArray<ItemStack | null>,
  itemId: string,
): number {
  let total = 0;
  for (const stack of inventory) {
    if (stack && stack.itemId === itemId) {
      total += stack.count;
    }
  }
  return total;
}

export function consumeTotalItem(
  inventory: Array<ItemStack | null>,
  itemId: string,
  count: number,
  preferredSlot?: number,
): boolean {
  const needed = Math.floor(count);
  if (needed <= 0) return true;
  if (countTotalItem(inventory, itemId) < needed) return false;

  let remaining = needed;
  if (preferredSlot !== undefined) {
    const slot = inventory[preferredSlot];
    if (slot && slot.itemId === itemId) {
      const taken = Math.min(remaining, slot.count);
      removeItemFromInventory(inventory, preferredSlot, taken);
      remaining -= taken;
    }
  }

  for (let i = 0; i < inventory.length && remaining > 0; i += 1) {
    const slot = inventory[i];
    if (slot && slot.itemId === itemId) {
      const taken = Math.min(remaining, slot.count);
      removeItemFromInventory(inventory, i, taken);
      remaining -= taken;
    }
  }

  return true;
}

export function canCraftRecipe(world: WorldState, recipeId: string): boolean {
  const recipe = (RECIPES_BY_ID as Record<string, (typeof CRAFTING_RECIPES)[number] | undefined>)[
    recipeId
  ];
  if (!recipe) return false;
  return recipe.ingredients.every(
    (ing) => countTotalItem(world.player.inventory, ing.itemId) >= ing.count,
  );
}

export function craftRecipe(world: WorldState, recipeId: CraftableId | string): SimActionResult {
  const recipe = (RECIPES_BY_ID as Record<string, (typeof CRAFTING_RECIPES)[number] | undefined>)[
    recipeId
  ];
  if (!recipe) {
    return { changed: false, events: [] };
  }

  if (!canCraftRecipe(world, recipe.id)) {
    return { changed: false, events: [], toastKey: 'toasts.missingIngredients' };
  }

  const simulatedInventory = world.player.inventory.map((s) => (s ? { ...s } : null));
  for (const ing of recipe.ingredients) {
    consumeTotalItem(simulatedInventory, ing.itemId, ing.count);
  }
  const spaceCheck = addItemToInventory(simulatedInventory, recipe.id, recipe.outputCount, 0);
  if (spaceCheck.remaining > 0) {
    return { changed: false, events: [], toastKey: 'toasts.inventoryFull' };
  }

  for (const ing of recipe.ingredients) {
    consumeTotalItem(world.player.inventory, ing.itemId, ing.count);
  }
  addItemToInventory(world.player.inventory, recipe.id, recipe.outputCount, 0);
  recordItemDiscovery(world, recipe.id, 0);

  return {
    changed: true,
    events: [
      {
        type: 'ITEM_DROPPED',
        zone: world.activeZone,
        x: world.player.x,
        y: world.player.y,
        itemId: recipe.id,
        count: recipe.outputCount,
        quality: 0,
      },
    ],
  };
}

function isTileOnPortal(zone: ZoneState, x: number, y: number): boolean {
  return zone.portals.some(
    (p) => x >= p.x && x < p.x + p.width && y >= p.y && y < p.y + p.height,
  );
}

export function placeCraftableOnTile(
  world: WorldState,
  targetX: number,
  targetY: number,
): SimActionResult {
  if (!isWithinTileReach(world.player, targetX, targetY)) {
    return { changed: false, events: [], toastKey: 'toasts.outOfReach' };
  }

  const selected = getSelectedItem(world.player);
  if (!selected) {
    return { changed: false, events: [] };
  }
  const itemDef = getItemDef(selected.itemId);
  if (!itemDef || itemDef.category !== 'placeable') {
    return { changed: false, events: [] };
  }

  const zone = getActiveZone(world);
  if (zone.id === 'farmhouse') {
    return { changed: false, events: [], toastKey: 'toasts.cannotUseIndoors' };
  }
  if (zone.id !== 'homestead') {
    return { changed: false, events: [], toastKey: 'toasts.placeHomesteadOnly' };
  }

  const tile = getTile(zone, targetX, targetY);
  if (tile?.placeable?.id === 'garden') return gardenHint();
  if (
    !tile ||
    (tile.ground !== 'grass' && tile.ground !== 'dirt' && tile.ground !== 'stone') ||
    tile.tilled ||
    tile.crop ||
    tile.obstacle ||
    tile.placeable ||
    tile.forage ||
    isBlockedByProp(zone, targetX, targetY) ||
    isTileOnPortal(zone, targetX, targetY)
  ) {
    return { changed: false, events: [], toastKey: 'toasts.cannotPlaceHere' };
  }

  const walkablePlaceable = WALKABLE_PLACEABLE_IDS.has(itemDef.id);
  if (!walkablePlaceable && targetX === world.player.x && targetY === world.player.y) {
    return { changed: false, events: [], toastKey: 'toasts.cannotPlaceHere' };
  }

  const consumed = consumeSelectedItem(world, 1);
  if (!consumed.changed) {
    return { changed: false, events: [] };
  }

  tile.placeable =
    itemDef.id === 'chest'
      ? { id: itemDef.id, colorTag: 'cedar', inventory: [] }
      : itemDef.id === 'auto_collector'
        ? { id: itemDef.id, inventory: [] }
        : { id: itemDef.id };

  return {
    changed: true,
    events: [],
  };
}

export function pickupEmptyPlaceable(
  world: WorldState,
  targetX: number,
  targetY: number,
): SimActionResult {
  const zone = getActiveZone(world);
  const tile = getTile(zone, targetX, targetY);
  if (tile?.placeable?.id === 'garden') return gardenHint();
  if (!tile?.placeable) {
    return { changed: false, events: [] };
  }

  if (tile.placeable.processing) {
    return { changed: false, events: [], toastKey: 'toasts.machineBusy' };
  }
  if (tile.placeable.inventory && tile.placeable.inventory.length > 0) {
    return { changed: false, events: [], toastKey: 'toasts.chestNotEmpty' };
  }

  const pickedId = tile.placeable.id;
  delete tile.placeable;

  const dropEvent = deliverDropToPlayer(world, targetX, targetY, pickedId, 1, 0);
  return {
    changed: true,
    events: [dropEvent],
  };
}

export function isMachinePlaceableId(placeableId: string): boolean {
  return (
    placeableId === 'furnace' ||
    placeableId === 'preserve_jar' ||
    placeableId === 'mayo_maker' ||
    placeableId === 'cheese_press' ||
    placeableId === 'loom'
  );
}

export function interactPlaceableAt(
  world: WorldState,
  targetX: number,
  targetY: number,
): MachineInteractResult {
  if (!isWithinTileReach(world.player, targetX, targetY)) {
    return { changed: false, events: [], toastKey: 'toasts.outOfReach' };
  }

  const zone = getActiveZone(world);
  const tile = getTile(zone, targetX, targetY);
  if (tile?.placeable?.id === 'garden') return gardenHint();
  const placeable = tile?.placeable;
  if (!placeable) {
    return { changed: false, events: [] };
  }

  if (placeable.id === 'chest' || placeable.id === 'auto_collector') {
    return {
      changed: false,
      events: [],
      openChest: { zone: zone.id, x: targetX, y: targetY },
    };
  }

  if (placeable.id === 'winter_brazier') {
    return {
      changed: false,
      events: [],
      toastKey: 'toasts.winterBrazierWarm',
    };
  }

  if (placeable.processing) {
    if (world.calendar.totalMinutes >= placeable.processing.readyAtTotalMinutes) {
      const done = placeable.processing;
      delete placeable.processing;
      const dropEvent = deliverDropToPlayer(
        world,
        targetX,
        targetY,
        done.outputItemId,
        done.outputCount,
        done.inputQuality,
      );
      const events: SimEvent[] = [
        {
          type: 'MACHINE_DONE',
          zone: zone.id,
          x: targetX,
          y: targetY,
          machineId: placeable.id,
          outputItemId: done.outputItemId,
          outputCount: done.outputCount,
        },
        dropEvent,
      ];
      return { changed: true, events, toastKey: 'toasts.machineCollected' };
    }
    return { changed: false, events: [], toastKey: 'toasts.machineProcessing' };
  }

  const selected = getSelectedItem(world.player);

  if (placeable.id === 'furnace') {
    const recipe = FURNACE_RECIPES.find((r) => r.inputItemId === selected?.itemId);
    if (!recipe) {
      return { changed: false, events: [], toastKey: 'toasts.furnaceNeedOre' };
    }
    if (
      countTotalItem(world.player.inventory, recipe.inputItemId) < recipe.inputCount ||
      countTotalItem(world.player.inventory, 'coal') < recipe.coalCount
    ) {
      return { changed: false, events: [], toastKey: 'toasts.furnaceNeedOreCoal' };
    }
    consumeTotalItem(
      world.player.inventory,
      recipe.inputItemId,
      recipe.inputCount,
      world.player.selectedSlot,
    );
    consumeTotalItem(world.player.inventory, 'coal', recipe.coalCount);
    placeable.processing = {
      inputItemId: recipe.inputItemId,
      inputQuality: 0,
      outputItemId: recipe.outputItemId,
      outputCount: recipe.outputCount,
      readyAtTotalMinutes: world.calendar.totalMinutes + recipe.durationMinutes,
    };
    return { changed: true, events: [], toastKey: 'toasts.machineStarted' };
  }

  if (placeable.id === 'preserve_jar') {
    const preserve = selected ? resolvePreserveJarRecipe(selected.itemId) : null;
    if (!selected || !preserve) {
      return { changed: false, events: [], toastKey: 'toasts.preserveNeedProduce' };
    }
    const consumed = consumeSelectedItem(world, 1);
    if (!consumed.changed) {
      return { changed: false, events: [] };
    }
    placeable.processing = {
      inputItemId: selected.itemId,
      inputQuality: selected.quality,
      outputItemId: preserve.outputItemId,
      outputCount: preserve.outputCount,
      readyAtTotalMinutes: world.calendar.totalMinutes + preserve.durationMinutes,
    };
    return { changed: true, events: [], toastKey: 'toasts.machineStarted' };
  }

  if (placeable.id === 'mayo_maker') {
    const recipe = MAYO_RECIPES.find((r) => r.inputItemId === selected?.itemId);
    if (!selected || !recipe) {
      return { changed: false, events: [], toastKey: 'toasts.mayoNeedEgg' };
    }
    const consumed = consumeSelectedItem(world, 1);
    if (!consumed.changed) {
      return { changed: false, events: [] };
    }
    placeable.processing = {
      inputItemId: selected.itemId,
      inputQuality: selected.quality,
      outputItemId: recipe.outputItemId,
      outputCount: recipe.outputCount,
      readyAtTotalMinutes: world.calendar.totalMinutes + recipe.durationMinutes,
    };
    return { changed: true, events: [], toastKey: 'toasts.machineStarted' };
  }

  if (placeable.id === 'cheese_press') {
    const recipe = CHEESE_PRESS_RECIPES.find((r) => r.inputItemId === selected?.itemId);
    if (!selected || !recipe) {
      return { changed: false, events: [], toastKey: 'toasts.cheesePressNeedMilk' };
    }
    const consumed = consumeSelectedItem(world, 1);
    if (!consumed.changed) {
      return { changed: false, events: [] };
    }
    placeable.processing = {
      inputItemId: selected.itemId,
      inputQuality: selected.quality,
      outputItemId: recipe.outputItemId,
      outputCount: recipe.outputCount,
      readyAtTotalMinutes: world.calendar.totalMinutes + recipe.durationMinutes,
    };
    return { changed: true, events: [], toastKey: 'toasts.machineStarted' };
  }

  if (placeable.id === 'loom') {
    const recipe = LOOM_RECIPES.find((r) => r.inputItemId === selected?.itemId);
    if (!selected || !recipe) {
      return { changed: false, events: [], toastKey: 'toasts.loomNeedWool' };
    }
    const consumed = consumeSelectedItem(world, 1);
    if (!consumed.changed) {
      return { changed: false, events: [] };
    }
    placeable.processing = {
      inputItemId: selected.itemId,
      inputQuality: selected.quality,
      outputItemId: recipe.outputItemId,
      outputCount: recipe.outputCount,
      readyAtTotalMinutes: world.calendar.totalMinutes + recipe.durationMinutes,
    };
    return { changed: true, events: [], toastKey: 'toasts.machineStarted' };
  }

  return { changed: false, events: [] };
}

function isChestContainerId(id: string): boolean {
  return id === 'chest' || id === 'auto_collector';
}

function getChestAt(
  world: WorldState,
  zoneId: ZoneId,
  x: number,
  y: number,
): { inventory: ItemStack[]; placeable: NonNullable<ReturnType<typeof getTile>>['placeable'] } | null {
  const zone = world.zones[zoneId];
  if (!zone) return null;
  const tile = getTile(zone, x, y);
  if (!tile?.placeable || !isChestContainerId(tile.placeable.id)) return null;
  if (!tile.placeable.inventory) {
    tile.placeable.inventory = [];
  }
  return { inventory: tile.placeable.inventory, placeable: tile.placeable };
}

function insertStackIntoContainer(
  container: ItemStack[],
  itemId: string,
  count: number,
  quality: Quality,
  capacity = CHEST_CAPACITY,
): number {
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount <= 0) return 0;

  const def = getItemDef(itemId);
  const stackable = def ? def.stackable : true;
  const maxStack = stackable ? (def?.maxStack ?? 99) : 1;

  let remaining = safeCount;
  if (stackable) {
    for (const existing of container) {
      if (
        existing.itemId === itemId &&
        existing.quality === quality &&
        existing.count < maxStack &&
        remaining > 0
      ) {
        const delta = Math.min(maxStack - existing.count, remaining);
        existing.count += delta;
        remaining -= delta;
      }
    }
  }

  while (remaining > 0 && container.length < capacity) {
    const delta = Math.min(maxStack, remaining);
    container.push({
      itemId,
      count: delta,
      quality,
    });
    remaining -= delta;
  }

  return safeCount - remaining;
}

export function depositToChest(
  world: WorldState,
  zoneId: ZoneId,
  x: number,
  y: number,
  playerSlotIndex: number,
  count?: number,
): SimActionResult {
  const chest = getChestAt(world, zoneId, x, y);
  const slot = world.player.inventory[playerSlotIndex];
  if (!chest || !slot) {
    return { changed: false, events: [] };
  }

  const def = getItemDef(slot.itemId);
  const stackable = def ? def.stackable : true;
  const maxStack = stackable ? (def?.maxStack ?? 99) : 1;
  const requested = count === undefined ? slot.count : Math.max(0, Math.floor(count));
  if (requested <= 0) {
    return { changed: false, events: [] };
  }

  let availableSpace = 0;
  if (stackable) {
    for (const existing of chest.inventory) {
      if (existing.itemId === slot.itemId && existing.quality === slot.quality) {
        availableSpace += Math.max(0, maxStack - existing.count);
      }
    }
  }
  const emptyChestSlots = Math.max(0, CHEST_CAPACITY - chest.inventory.length);
  availableSpace += emptyChestSlots * maxStack;

  const movable = Math.min(requested, slot.count, availableSpace);
  if (movable <= 0) {
    return { changed: false, events: [], toastKey: 'toasts.chestFull' };
  }

  const removed = removeItemFromInventory(world.player.inventory, playerSlotIndex, movable);
  if (!removed.changed || !removed.removed) {
    return { changed: false, events: [] };
  }

  insertStackIntoContainer(
    chest.inventory,
    removed.removed.itemId,
    removed.removed.count,
    removed.removed.quality,
  );

  return { changed: true, events: [] };
}

export function withdrawFromChest(
  world: WorldState,
  zoneId: ZoneId,
  x: number,
  y: number,
  chestIndex: number,
  count?: number,
): SimActionResult {
  const chest = getChestAt(world, zoneId, x, y);
  const stack = chest?.inventory[chestIndex];
  if (!chest || !stack) {
    return { changed: false, events: [] };
  }

  const requested = count === undefined ? stack.count : Math.max(0, Math.floor(count));
  const toMove = Math.min(requested, stack.count);
  if (toMove <= 0) {
    return { changed: false, events: [] };
  }

  const addRes = addItemToInventory(world.player.inventory, stack.itemId, toMove, stack.quality);
  if (addRes.added <= 0) {
    return { changed: false, events: [], toastKey: 'toasts.inventoryFull' };
  }
  recordItemDiscovery(world, stack.itemId, stack.quality);

  stack.count -= addRes.added;
  if (stack.count <= 0) {
    chest.inventory.splice(chestIndex, 1);
  }

  return { changed: true, events: [] };
}

export function countQuickStackableItems(
  playerInventory: ReadonlyArray<ItemStack | null>,
  chestInventory: readonly ItemStack[],
): number {
  if (chestInventory.length === 0) {
    return 0;
  }
  const existingItemIds = new Set(chestInventory.map((stack) => stack.itemId));
  let total = 0;
  for (const stack of playerInventory) {
    if (!stack || stack.count <= 0) continue;
    if (!existingItemIds.has(stack.itemId)) continue;
    if (getItemDef(stack.itemId)?.category === 'tool') continue;
    total += stack.count;
  }
  return total;
}

export function quickStackToChest(
  world: WorldState,
  zoneId: ZoneId,
  x: number,
  y: number,
): QuickStackResult {
  const chest = getChestAt(world, zoneId, x, y);
  if (!chest || chest.inventory.length === 0) {
    return {
      changed: false,
      events: [],
      movedCount: 0,
      movedStacks: 0,
      hadMatchingItems: false,
      toastKey: 'chest.quickStackNone',
    };
  }

  const existingItemIds = new Set(chest.inventory.map((stack) => stack.itemId));
  const slotLimit = Math.min(INVENTORY_SIZE, world.player.inventory.length);
  let movedCount = 0;
  let movedStacks = 0;
  let hadMatchingItems = false;

  for (let i = 0; i < slotLimit; i += 1) {
    const slot = world.player.inventory[i];
    if (!slot || slot.count <= 0) continue;
    if (!existingItemIds.has(slot.itemId)) continue;
    if (getItemDef(slot.itemId)?.category === 'tool') continue;

    hadMatchingItems = true;
    const inserted = insertStackIntoContainer(
      chest.inventory,
      slot.itemId,
      slot.count,
      slot.quality,
      CHEST_CAPACITY,
    );
    if (inserted > 0) {
      removeItemFromInventory(world.player.inventory, i, inserted);
      movedCount += inserted;
      movedStacks += 1;
    }
  }

  if (movedCount > 0) {
    return {
      changed: true,
      events: [],
      movedCount,
      movedStacks,
      hadMatchingItems: true,
    };
  }

  if (hadMatchingItems) {
    return {
      changed: false,
      events: [],
      movedCount: 0,
      movedStacks: 0,
      hadMatchingItems: true,
      toastKey: 'toasts.chestFull',
    };
  }

  return {
    changed: false,
    events: [],
    movedCount: 0,
    movedStacks: 0,
    hadMatchingItems: false,
    toastKey: 'chest.quickStackNone',
  };
}

export function setChestColorTag(
  world: WorldState,
  zoneId: ZoneId,
  x: number,
  y: number,
  colorTag: string,
): SimActionResult {
  if (!CHEST_COLOR_TAGS.some((c) => c.id === colorTag)) {
    return { changed: false, events: [] };
  }
  const chest = getChestAt(world, zoneId, x, y);
  if (!chest?.placeable || chest.placeable.id !== 'chest') {
    return { changed: false, events: [] };
  }
  chest.placeable.colorTag = colorTag;
  return { changed: true, events: [] };
}

const CARDINAL_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

const QUALITY_SPRINKLER_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

const GLIMMER_SPRINKLER_OFFSETS: ReadonlyArray<readonly [number, number]> = (() => {
  const offsets: Array<readonly [number, number]> = [];
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      offsets.push([dx, dy]);
    }
  }
  return offsets;
})();

export function applyMorningSprinklers(world: WorldState): void {
  for (const zone of Object.values(world.zones)) {
    if (!zone || zone.id === 'farmhouse') continue;
    for (let y = 0; y < zone.height; y += 1) {
      for (let x = 0; x < zone.width; x += 1) {
        const tile = getTile(zone, x, y);
        const id = tile?.placeable?.id;
        const offsets =
          id === 'sprinkler_basic'
            ? CARDINAL_OFFSETS
            : id === 'sprinkler_quality'
              ? QUALITY_SPRINKLER_OFFSETS
              : id === 'sprinkler_glimmer'
                ? GLIMMER_SPRINKLER_OFFSETS
                : null;
        if (!offsets) {
          continue;
        }
        for (const [dx, dy] of offsets) {
          const neighbor = getTile(zone, x + dx, y + dy);
          if (neighbor?.tilled) {
            neighbor.watered = true;
          }
        }
      }
    }
  }
}

export function runAutoCollectorsDaily(world: WorldState): SimEvent[] {
  const homestead = world.zones.homestead;
  const collectors: ItemStack[][] = [];

  for (let y = 0; y < homestead.height; y += 1) {
    for (let x = 0; x < homestead.width; x += 1) {
      const placeable = getTile(homestead, x, y)?.placeable;
      if (placeable?.id === 'auto_collector') {
        if (!placeable.inventory) {
          placeable.inventory = [];
        }
        collectors.push(placeable.inventory);
      }
    }
  }

  if (collectors.length === 0) {
    return [];
  }

  let totalCollected = 0;

  const gatherStacks = (source: ItemStack[]): ItemStack[] => {
    const leftover: ItemStack[] = [];
    for (const stack of source) {
      let remaining = stack.count;
      for (const inv of collectors) {
        if (remaining <= 0) break;
        const moved = insertStackIntoContainer(inv, stack.itemId, remaining, stack.quality);
        remaining -= moved;
        totalCollected += moved;
      }
      if (remaining > 0) {
        leftover.push({
          itemId: stack.itemId,
          count: remaining,
          quality: stack.quality,
        });
      }
    }
    return leftover;
  };

  world.coop.nestEggs = gatherStacks(world.coop.nestEggs);
  world.barn.collectedGoods = gatherStacks(world.barn.collectedGoods);

  if (totalCollected <= 0) {
    return [];
  }

  return [{ type: 'AUTO_COLLECTED', itemCount: totalCollected }];
}

export function isPlayerOnSpeedPath(world: WorldState): boolean {
  const zone = getActiveZone(world);
  const px = Math.floor(world.player.subX ?? world.player.x + 0.5);
  const py = Math.floor(world.player.subY ?? world.player.y + 0.5);
  const id = getTile(zone, px, py)?.placeable?.id;
  return id === 'path_stone' || id === 'path_wood';
}

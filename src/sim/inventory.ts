import { ITEM_LIST, type ItemCategory, getItemDef } from '../content/items';
import { applyBuffFromItem } from './buffs';
import type { SimActionResult, SimEvent } from './events';
import type { ItemStack, PlayerState, Quality, WorldState } from './state';

export const INVENTORY_SIZE = 36;
export const HOTBAR_SIZE = 9;
export const INVENTORY_ROWS = INVENTORY_SIZE / HOTBAR_SIZE;

export const ITEM_CATEGORY_SORT_ORDER: readonly ItemCategory[] = [
  'tool',
  'seed',
  'crop',
  'forage',
  'fish',
  'critter',
  'animal',
  'artisan',
  'consumable',
  'resource',
  'placeable',
];

const CATEGORY_RANK = new Map<ItemCategory, number>(
  ITEM_CATEGORY_SORT_ORDER.map((category, index) => [category, index]),
);
const CANONICAL_ITEM_INDEX = new Map<string, number>(
  ITEM_LIST.map((item, index) => [item.id, index]),
);

export function createStarterInventory(): Array<ItemStack | null> {
  const slots: Array<ItemStack | null> = Array.from({ length: INVENTORY_SIZE }, () => null);
  slots[0] = { itemId: 'tool_hoe', count: 1, quality: 0 };
  slots[1] = { itemId: 'tool_watering_can', count: 1, quality: 0 };
  slots[2] = { itemId: 'tool_axe', count: 1, quality: 0 };
  slots[3] = { itemId: 'tool_pickaxe', count: 1, quality: 0 };
  slots[4] = { itemId: 'tool_sickle', count: 1, quality: 0 };
  slots[5] = { itemId: 'tool_fishing_rod', count: 1, quality: 0 };
  slots[6] = { itemId: 'tool_bug_net', count: 1, quality: 0 };
  slots[7] = { itemId: 'seed_turnip', count: 10, quality: 0 };
  return slots;
}

export function getSelectedItem(player: PlayerState): ItemStack | null {
  return player.inventory[player.selectedSlot] ?? null;
}

export function selectHotbarSlot(player: PlayerState, slotIndex: number): boolean {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= HOTBAR_SIZE) {
    return false;
  }
  player.selectedSlot = slotIndex;
  return true;
}

export function rotateInventoryRows(
  inventory: Array<ItemStack | null>,
  direction: 1 | -1 = 1,
): boolean {
  if (inventory.length !== INVENTORY_SIZE) {
    return false;
  }
  const snapshot = inventory.slice();
  const rowShift = direction === -1 ? INVENTORY_ROWS - 1 : 1;
  for (let row = 0; row < INVENTORY_ROWS; row += 1) {
    const sourceRow = (row + rowShift) % INVENTORY_ROWS;
    const destOffset = row * HOTBAR_SIZE;
    const sourceOffset = sourceRow * HOTBAR_SIZE;
    for (let col = 0; col < HOTBAR_SIZE; col += 1) {
      inventory[destOffset + col] = snapshot[sourceOffset + col] ?? null;
    }
  }
  return true;
}

function areStacksEqual(a: ItemStack | null, b: ItemStack | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.itemId === b.itemId && a.count === b.count && a.quality === b.quality;
}

export function sortInventoryByCategory(inventory: Array<ItemStack | null>): boolean {
  const stackableTotals = new Map<string, { itemId: string; quality: Quality; count: number }>();
  const consolidated: ItemStack[] = [];

  for (const slot of inventory) {
    if (!slot || slot.count <= 0) continue;
    const def = getItemDef(slot.itemId);
    const stackable = def ? def.stackable : true;
    if (!stackable) {
      for (let i = 0; i < slot.count; i += 1) {
        consolidated.push({ itemId: slot.itemId, count: 1, quality: slot.quality });
      }
      continue;
    }
    const key = `${slot.itemId}\0${slot.quality}`;
    const existing = stackableTotals.get(key);
    if (existing) {
      existing.count += slot.count;
    } else {
      stackableTotals.set(key, {
        itemId: slot.itemId,
        quality: slot.quality,
        count: slot.count,
      });
    }
  }

  for (const entry of stackableTotals.values()) {
    const def = getItemDef(entry.itemId);
    const maxStack = Math.max(1, def?.maxStack ?? 99);
    let remaining = entry.count;
    while (remaining > 0) {
      const chunk = Math.min(maxStack, remaining);
      consolidated.push({
        itemId: entry.itemId,
        count: chunk,
        quality: entry.quality,
      });
      remaining -= chunk;
    }
  }

  consolidated.sort((a, b) => {
    const defA = getItemDef(a.itemId);
    const defB = getItemDef(b.itemId);
    const rankA = defA
      ? (CATEGORY_RANK.get(defA.category) ?? ITEM_CATEGORY_SORT_ORDER.length)
      : ITEM_CATEGORY_SORT_ORDER.length;
    const rankB = defB
      ? (CATEGORY_RANK.get(defB.category) ?? ITEM_CATEGORY_SORT_ORDER.length)
      : ITEM_CATEGORY_SORT_ORDER.length;
    if (rankA !== rankB) {
      return rankA - rankB;
    }

    const idxA = CANONICAL_ITEM_INDEX.get(a.itemId);
    const idxB = CANONICAL_ITEM_INDEX.get(b.itemId);
    if (idxA !== undefined && idxB !== undefined && idxA !== idxB) {
      return idxA - idxB;
    }
    if (idxA !== undefined && idxB === undefined) return -1;
    if (idxA === undefined && idxB !== undefined) return 1;

    if (a.itemId !== b.itemId) {
      return a.itemId < b.itemId ? -1 : 1;
    }
    if (a.quality !== b.quality) {
      return b.quality - a.quality;
    }
    return b.count - a.count;
  });

  let changed = false;
  for (let i = 0; i < inventory.length; i += 1) {
    const next = consolidated[i] ?? null;
    if (!areStacksEqual(inventory[i] ?? null, next)) {
      changed = true;
    }
    inventory[i] = next;
  }
  return changed;
}

export function addItemToInventory(
  inventory: Array<ItemStack | null>,
  itemId: string,
  count = 1,
  quality: Quality = 0,
): { added: number; remaining: number; changed: boolean } {
  const requested = Math.floor(count);
  if (requested <= 0) {
    return { added: 0, remaining: 0, changed: false };
  }

  const def = getItemDef(itemId);
  const stackable = def ? def.stackable : true;
  const maxStack = stackable ? (def?.maxStack ?? 99) : 1;

  let remaining = requested;

  if (stackable) {
    for (let i = 0; i < inventory.length && remaining > 0; i += 1) {
      const slot = inventory[i];
      if (slot && slot.itemId === itemId && slot.quality === quality && slot.count < maxStack) {
        const space = maxStack - slot.count;
        const delta = Math.min(space, remaining);
        slot.count += delta;
        remaining -= delta;
      }
    }
  }

  for (let i = 0; i < inventory.length && remaining > 0; i += 1) {
    if (inventory[i] === null) {
      const delta = Math.min(maxStack, remaining);
      inventory[i] = { itemId, count: delta, quality };
      remaining -= delta;
    }
  }

  const added = requested - remaining;
  return { added, remaining, changed: added > 0 };
}

export function removeItemFromInventory(
  inventory: Array<ItemStack | null>,
  slotIndex: number,
  count = 1,
): { removed: ItemStack | null; changed: boolean } {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= inventory.length) {
    return { removed: null, changed: false };
  }
  const slot = inventory[slotIndex];
  const requested = Math.floor(count);
  if (!slot || requested <= 0) {
    return { removed: null, changed: false };
  }

  const taken = Math.min(slot.count, requested);
  const removed: ItemStack = {
    itemId: slot.itemId,
    count: taken,
    quality: slot.quality,
  };

  if (taken >= slot.count) {
    inventory[slotIndex] = null;
  } else {
    slot.count -= taken;
  }

  return { removed, changed: true };
}

export function consumeSelectedItem(
  world: WorldState,
  count = 1,
): SimActionResult & { consumed?: ItemStack } {
  const res = removeItemFromInventory(world.player.inventory, world.player.selectedSlot, count);
  if (!res.changed || !res.removed) {
    return { changed: false, events: [] };
  }
  return {
    changed: true,
    events: [],
    consumed: res.removed,
  };
}

export function eatSelectedItem(world: WorldState): SimActionResult {
  const selected = getSelectedItem(world.player);
  if (!selected) {
    return { changed: false, events: [] };
  }
  const def = getItemDef(selected.itemId);
  const staminaGain = def?.edibleStamina;
  if (typeof staminaGain !== 'number' || staminaGain <= 0) {
    return { changed: false, events: [], toastKey: 'toasts.cannotEat' };
  }

  const grantsBuff = typeof def?.buffKind === 'string';
  if (world.player.stamina >= world.player.maxStamina && !grantsBuff) {
    return { changed: false, events: [], toastKey: 'toasts.staminaFull' };
  }

  const consumed = consumeSelectedItem(world, 1);
  if (!consumed.changed) {
    return { changed: false, events: [] };
  }

  const prevStamina = world.player.stamina;
  world.player.stamina = Math.min(world.player.maxStamina, prevStamina + staminaGain);
  const actualRestored = world.player.stamina - prevStamina;

  const events: SimEvent[] = [
    {
      type: 'PLAYER_ATE',
      itemId: selected.itemId,
      staminaRestored: actualRestored,
      stamina: world.player.stamina,
    },
  ];
  const buffEvent = applyBuffFromItem(world, selected.itemId);
  if (buffEvent) {
    events.push(buffEvent);
  }

  return {
    changed: true,
    events,
  };
}

export function recordItemDiscovery(
  world: WorldState,
  itemId: string,
  quality: Quality = 0,
): void {
  if (!world.discoveredItems.includes(itemId)) {
    world.discoveredItems.push(itemId);
  }
  if (quality === 1 && !world.discoveredStarItems.includes(itemId)) {
    world.discoveredStarItems.push(itemId);
  }
}

export function recordDiscoveredItem(world: WorldState, itemId: string): void {
  recordItemDiscovery(world, itemId, 0);
}

export function deliverDropToPlayer(
  world: WorldState,
  x: number,
  y: number,
  itemId: string,
  count: number,
  quality: Quality = 0,
): SimEvent {
  recordItemDiscovery(world, itemId, quality);
  const { remaining } = addItemToInventory(world.player.inventory, itemId, count, quality);
  if (remaining > 0) {
    world.worldDrops.push({
      id: `drop_${world.calendar.totalMinutes}_${x}_${y}_${world.worldDrops.length}`,
      zone: world.activeZone,
      x,
      y,
      itemId,
      count: remaining,
      quality,
    });
  }
  return {
    type: 'ITEM_DROPPED',
    zone: world.activeZone,
    x,
    y,
    itemId,
    count,
    quality,
  };
}

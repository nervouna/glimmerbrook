import { CROP_LIST } from '../content/crops';
import { getItemDef, getItemSellPrice } from '../content/items';
import {
  MINA_SHOP_CONSTANTS,
  SMITHY_UPGRADE_COSTS,
} from '../content/recipes';
import { MAX_COOP_CHICKENS, addChickenToCoop } from './animals';
import { MAX_BARN_ANIMALS, addBarnAnimal } from './barn';
import { consumeTotalItem, countTotalItem } from './crafting';
import type { SimActionResult, SimEvent } from './events';
import {
  addItemToInventory,
  recordItemDiscovery,
  removeItemFromInventory,
} from './inventory';
import { getMasterySellMultiplier } from './mastery';
import {
  type ToolTier,
  type UpgradeableTool,
  WATERING_CAN_CAPACITY,
  type WorldState,
} from './state';

export interface MinaStoreStockEntry {
  id: string;
  itemId: string;
  nameKey: string;
  price: number;
  kind: 'item' | 'rod_upgrade' | 'chick' | 'sheep' | 'goat';
  available: boolean;
  reasonKey?: string;
}

export interface SmithyUpgradeOption {
  tool: UpgradeableTool;
  currentTier: ToolTier;
  targetTier: Exclude<ToolTier, 0> | null;
  barItemId: 'copper_bar' | 'gold_bar' | null;
  barCount: number;
  goldCost: number;
  ownedBars: number;
  canCommission: boolean;
  reasonKey?: string;
}

export const UPGRADEABLE_TOOLS: readonly UpgradeableTool[] = [
  'hoe',
  'wateringCan',
  'axe',
  'pickaxe',
];

export function getMinaStoreStock(world: {
  calendar: { season: WorldState['calendar']['season'] };
  player: { toolTiers: { fishingRod: ToolTier } };
  coop: { built: boolean; chickens: { length: number } };
  barn: { built: boolean; animals: { length: number } };
}): MinaStoreStockEntry[] {
  const entries: MinaStoreStockEntry[] = [];
  const activeSeason = world.calendar.season;

  for (const crop of CROP_LIST) {
    if (!crop.seasons.includes(activeSeason)) continue;
    entries.push({
      id: crop.seedItemId,
      itemId: crop.seedItemId,
      nameKey: crop.seedNameKey,
      price: crop.seedPrice,
      kind: 'item',
      available: true,
    });
  }

  entries.push(
    {
      id: 'honey_bun',
      itemId: 'honey_bun',
      nameKey: 'snacks.honey_bun',
      price: MINA_SHOP_CONSTANTS.honeyBunPrice,
      kind: 'item',
      available: true,
    },
    {
      id: 'berry_tart',
      itemId: 'berry_tart',
      nameKey: 'snacks.berry_tart',
      price: MINA_SHOP_CONSTANTS.berryTartPrice,
      kind: 'item',
      available: true,
    },
    {
      id: 'hay',
      itemId: 'hay',
      nameKey: 'animalItems.hay',
      price: MINA_SHOP_CONSTANTS.hayPrice,
      kind: 'item',
      available: true,
    },
  );

  const rodOwned = world.player.toolTiers.fishingRod >= 1;
  entries.push({
    id: 'artisan_rod',
    itemId: 'tool_fishing_rod',
    nameKey: 'shop.artisanRod',
    price: MINA_SHOP_CONSTANTS.artisanRodPrice,
    kind: 'rod_upgrade',
    available: !rodOwned,
    ...(rodOwned ? { reasonKey: 'shop.alreadyOwned' } : {}),
  });

  const coopReady = world.coop.built;
  const coopFull = world.coop.chickens.length >= MAX_COOP_CHICKENS;
  entries.push({
    id: 'new_chick',
    itemId: 'egg',
    nameKey: 'shop.newChick',
    price: MINA_SHOP_CONSTANTS.newChickPrice,
    kind: 'chick',
    available: coopReady && !coopFull,
    ...(!coopReady
      ? { reasonKey: 'shop.needCoop' }
      : coopFull
        ? { reasonKey: 'shop.coopFull' }
        : {}),
  });

  const barnReady = world.barn.built;
  const barnFull = world.barn.animals.length >= MAX_BARN_ANIMALS;
  const barnReason = !barnReady ? 'shop.needBarn' : barnFull ? 'shop.barnFull' : undefined;
  entries.push(
    {
      id: 'sheep',
      itemId: 'wool',
      nameKey: 'shop.newSheep',
      price: MINA_SHOP_CONSTANTS.sheepPrice,
      kind: 'sheep',
      available: barnReady && !barnFull,
      ...(barnReason ? { reasonKey: barnReason } : {}),
    },
    {
      id: 'goat',
      itemId: 'goat_milk',
      nameKey: 'shop.newGoat',
      price: MINA_SHOP_CONSTANTS.goatPrice,
      kind: 'goat',
      available: barnReady && !barnFull,
      ...(barnReason ? { reasonKey: barnReason } : {}),
    },
  );

  return entries;
}

export function buyFromMinaStore(
  world: WorldState,
  entryId: string,
  quantity = 1,
): SimActionResult {
  const qty = Math.max(1, Math.floor(quantity));
  const entry = getMinaStoreStock(world).find((e) => e.id === entryId);
  if (!entry) {
    return { changed: false, events: [] };
  }
  if (!entry.available) {
    return { changed: false, events: [], ...(entry.reasonKey ? { toastKey: entry.reasonKey } : {}) };
  }

  if (entry.kind === 'rod_upgrade') {
    if (world.player.gold < entry.price) {
      return { changed: false, events: [], toastKey: 'toasts.notEnoughGold' };
    }
    world.player.gold -= entry.price;
    world.player.toolTiers.fishingRod = 1;
    return { changed: true, events: [], toastKey: 'shop.purchasedToast' };
  }

  if (entry.kind === 'chick') {
    if (world.player.gold < entry.price) {
      return { changed: false, events: [], toastKey: 'toasts.notEnoughGold' };
    }
    const added = addChickenToCoop(world);
    if (!added) {
      return { changed: false, events: [], toastKey: 'shop.coopFull' };
    }
    world.player.gold -= entry.price;
    return { changed: true, events: [], toastKey: 'shop.chickAdoptedToast' };
  }

  if (entry.kind === 'sheep' || entry.kind === 'goat') {
    if (world.player.gold < entry.price) {
      return { changed: false, events: [], toastKey: 'toasts.notEnoughGold' };
    }
    const added = addBarnAnimal(world, entry.kind);
    if (!added) {
      return { changed: false, events: [], toastKey: 'shop.barnFull' };
    }
    world.player.gold -= entry.price;
    return {
      changed: true,
      events: [],
      toastKey: entry.kind === 'sheep' ? 'shop.sheepAdoptedToast' : 'shop.goatAdoptedToast',
    };
  }

  const totalCost = entry.price * qty;
  if (world.player.gold < totalCost) {
    return { changed: false, events: [], toastKey: 'toasts.notEnoughGold' };
  }

  const simulated = world.player.inventory.map((s) => (s ? { ...s } : null));
  const check = addItemToInventory(simulated, entry.itemId, qty, 0);
  if (check.remaining > 0) {
    return { changed: false, events: [], toastKey: 'toasts.inventoryFull' };
  }

  world.player.gold -= totalCost;
  addItemToInventory(world.player.inventory, entry.itemId, qty, 0);
  recordItemDiscovery(world, entry.itemId, 0);
  return { changed: true, events: [], toastKey: 'shop.purchasedToast' };
}

export function sellInventoryItemToStore(
  world: WorldState,
  slotIndex: number,
  count?: number,
): SimActionResult {
  const slot = world.player.inventory[slotIndex];
  if (!slot) {
    return { changed: false, events: [] };
  }

  const def = getItemDef(slot.itemId);
  if (!def || !def.sellable) {
    return { changed: false, events: [], toastKey: 'toasts.cannotShip' };
  }

  const baseUnitPrice = getItemSellPrice(slot.itemId, slot.quality);
  if (baseUnitPrice <= 0) {
    return { changed: false, events: [], toastKey: 'toasts.cannotShip' };
  }
  const unitPrice = Math.round(baseUnitPrice * getMasterySellMultiplier(world));

  const requested = count === undefined ? slot.count : Math.max(0, Math.floor(count));
  const removed = removeItemFromInventory(world.player.inventory, slotIndex, requested);
  if (!removed.changed || !removed.removed) {
    return { changed: false, events: [] };
  }

  const earned = unitPrice * removed.removed.count;
  world.player.gold += earned;
  world.totalGoldEarned += earned;
  return { changed: true, events: [], toastKey: 'shop.soldToast' };
}

export function getSmithyUpgradeOptions(world: {
  player: {
    gold: number;
    inventory: WorldState['player']['inventory'];
    toolTiers: WorldState['player']['toolTiers'];
  };
  pendingUpgrade?: WorldState['pendingUpgrade'];
}): SmithyUpgradeOption[] {
  return UPGRADEABLE_TOOLS.map((tool) => {
    const currentTier = world.player.toolTiers[tool];
    const targetTier: Exclude<ToolTier, 0> | null =
      currentTier === 0 ? 1 : currentTier === 1 ? 2 : null;
    const costSpec = targetTier
      ? SMITHY_UPGRADE_COSTS.find((c) => c.targetTier === targetTier)
      : undefined;

    if (!targetTier || !costSpec) {
      return {
        tool,
        currentTier,
        targetTier: null,
        barItemId: null,
        barCount: 0,
        goldCost: 0,
        ownedBars: 0,
        canCommission: false,
        reasonKey: 'shop.maxTier',
      };
    }

    const ownedBars = countTotalItem(world.player.inventory, costSpec.barItemId);
    let reasonKey: string | undefined;
    if (world.pendingUpgrade) {
      reasonKey = 'shop.upgradeInProgress';
    } else if (ownedBars < costSpec.barCount) {
      reasonKey = 'shop.needBars';
    } else if (world.player.gold < costSpec.goldCost) {
      reasonKey = 'toasts.notEnoughGold';
    }

    return {
      tool,
      currentTier,
      targetTier,
      barItemId: costSpec.barItemId,
      barCount: costSpec.barCount,
      goldCost: costSpec.goldCost,
      ownedBars,
      canCommission: reasonKey === undefined,
      ...(reasonKey ? { reasonKey } : {}),
    };
  });
}

export function commissionToolUpgrade(
  world: WorldState,
  tool: UpgradeableTool,
): SimActionResult {
  const option = getSmithyUpgradeOptions(world).find((o) => o.tool === tool);
  if (!option || !option.targetTier || !option.barItemId) {
    return { changed: false, events: [] };
  }
  if (!option.canCommission) {
    return {
      changed: false,
      events: [],
      ...(option.reasonKey ? { toastKey: option.reasonKey } : {}),
    };
  }

  consumeTotalItem(world.player.inventory, option.barItemId, option.barCount);
  world.player.gold -= option.goldCost;
  world.pendingUpgrade = {
    tool,
    targetTier: option.targetTier,
    readyAtTotalDay: world.calendar.totalDay + 1,
  };

  return {
    changed: true,
    events: [],
    toastKey: 'shop.upgradeCommissioned',
  };
}

export function applyMorningToolUpgrade(world: WorldState): SimEvent | null {
  const pending = world.pendingUpgrade;
  if (!pending || pending.readyAtTotalDay > world.calendar.totalDay) {
    return null;
  }

  world.player.toolTiers[pending.tool] = pending.targetTier;
  if (pending.tool === 'wateringCan') {
    world.player.wateringCanMax = WATERING_CAN_CAPACITY[pending.targetTier];
    world.player.wateringCanWater = world.player.wateringCanMax;
  }
  delete world.pendingUpgrade;

  return {
    type: 'TOOL_UPGRADED',
    tool: pending.tool,
    targetTier: pending.targetTier,
  };
}

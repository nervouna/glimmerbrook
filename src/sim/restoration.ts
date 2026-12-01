import { getItemDef } from '../content/items';
import {
  RESTORATION_REQUIREMENTS,
  type RestorationStageRequirement,
  WINDMILL_RECIPES,
} from '../content/recipes';
import { buildCoop } from './animals';
import { consumeTotalItem, countTotalItem } from './crafting';
import type { SimActionResult } from './events';
import {
  addItemToInventory,
  recordItemDiscovery,
  removeItemFromInventory,
} from './inventory';
import type { ItemStack, ShrineOfferingsState, ShrinePillarId, WorldState } from './state';

export const SHRINE_PILLARS: readonly ShrinePillarId[] = [
  'artisan',
  'fish',
  'hearth',
  'harvest',
] as const;

const ARTISAN_PILLAR_ITEMS = new Set<string>([
  'artisan_jam',
  'strawberry_jam',
  'starlight_jam',
  'artisan_pickles',
]);

const RARE_FISH_PILLAR_ITEMS = new Set<string>([
  'raindrop_koi',
  'glimmer_sturgeon',
  'moonlit_catfish',
  'autumn_salmon',
]);

const HEARTH_PILLAR_ITEMS = new Set<string>(['golden_egg', 'gold_bar']);

export function getStageRequirement(stage: 1 | 2 | 3 | 4): RestorationStageRequirement {
  return RESTORATION_REQUIREMENTS.find((r) => r.stage === stage) ?? RESTORATION_REQUIREMENTS[0]!;
}

export function canAffordRestorationStage(world: WorldState, stage: 1 | 2 | 3): boolean {
  const req = getStageRequirement(stage);
  if (world.player.gold < req.gold) {
    return false;
  }
  return req.items.every(
    (ing) => countTotalItem(world.player.inventory, ing.itemId) >= ing.count,
  );
}

function tryConsumeStageRequirements(
  world: WorldState,
  stage: 1 | 2 | 3,
): { ok: true } | { ok: false; toastKey: string } {
  const req = getStageRequirement(stage);
  if (world.player.gold < req.gold) {
    return { ok: false, toastKey: 'toasts.notEnoughGold' };
  }
  const hasAllItems = req.items.every(
    (ing) => countTotalItem(world.player.inventory, ing.itemId) >= ing.count,
  );
  if (!hasAllItems) {
    return { ok: false, toastKey: 'toasts.missingIngredients' };
  }
  world.player.gold -= req.gold;
  for (const ing of req.items) {
    consumeTotalItem(world.player.inventory, ing.itemId, ing.count);
  }
  return { ok: true };
}

export function completeRestorationStage1(world: WorldState): SimActionResult {
  if (world.restorationStage >= 1) {
    return { changed: false, events: [] };
  }
  const cost = tryConsumeStageRequirements(world, 1);
  if (!cost.ok) {
    return { changed: false, events: [], toastKey: cost.toastKey };
  }
  world.restorationStage = 1;
  world.zones.homestead.props = world.zones.homestead.props.filter(
    (prop) => prop.kind !== 'broken_bridge',
  );
  return {
    changed: true,
    events: [{ type: 'RESTORATION_STAGE_COMPLETE', stage: 1 }],
    toastKey: 'toasts.stage1Complete',
  };
}

export function completeRestorationStage2(world: WorldState): SimActionResult {
  if (world.restorationStage < 1) {
    return { changed: false, events: [], toastKey: 'toasts.needPreviousStage' };
  }
  if (world.restorationStage >= 2) {
    return { changed: false, events: [] };
  }
  const cost = tryConsumeStageRequirements(world, 2);
  if (!cost.ok) {
    return { changed: false, events: [], toastKey: cost.toastKey };
  }
  buildCoop(world, 'Pip', 'chick_starter');
  world.restorationStage = 2;
  return {
    changed: true,
    events: [{ type: 'RESTORATION_STAGE_COMPLETE', stage: 2 }],
    toastKey: 'toasts.stage2Complete',
  };
}

export function completeRestorationStage3(world: WorldState): SimActionResult {
  if (world.restorationStage < 2) {
    return { changed: false, events: [], toastKey: 'toasts.needPreviousStage' };
  }
  if (world.restorationStage >= 3) {
    return { changed: false, events: [] };
  }
  const cost = tryConsumeStageRequirements(world, 3);
  if (!cost.ok) {
    return { changed: false, events: [], toastKey: cost.toastKey };
  }
  world.restorationStage = 3;
  return {
    changed: true,
    events: [{ type: 'RESTORATION_STAGE_COMPLETE', stage: 3 }],
    toastKey: 'toasts.stage3Complete',
  };
}

export function completeRestorationStage(
  world: WorldState,
  stage: 1 | 2 | 3,
): SimActionResult {
  switch (stage) {
    case 1:
      return completeRestorationStage1(world);
    case 2:
      return completeRestorationStage2(world);
    case 3:
      return completeRestorationStage3(world);
  }
}

export function depositWheatToWindmill(world: WorldState, count = 1): SimActionResult {
  if (world.restorationStage < 3) {
    return { changed: false, events: [], toastKey: 'toasts.windmillLocked' };
  }
  const owned = countTotalItem(world.player.inventory, 'golden_wheat');
  if (owned <= 0) {
    return { changed: false, events: [], toastKey: 'toasts.needWheat' };
  }
  const requested = Math.max(1, Math.floor(count));
  const amount = Math.min(owned, requested);
  consumeTotalItem(world.player.inventory, 'golden_wheat', amount);
  world.windmill.queuedWheat += amount;
  world.windmill.readyAtTotalDay = world.calendar.totalDay + 1;
  return {
    changed: true,
    events: [],
    toastKey: 'toasts.windmillQueued',
  };
}

export function advanceWindmillForNewDay(world: WorldState): void {
  if (
    world.restorationStage < 3 ||
    world.windmill.queuedWheat <= 0 ||
    world.calendar.totalDay < world.windmill.readyAtTotalDay
  ) {
    return;
  }
  const recipe = WINDMILL_RECIPES[0];
  const flourRatio = recipe?.outputs.find((o) => o.itemId === 'artisan_flour')?.count ?? 1;
  const hayRatio = recipe?.outputs.find((o) => o.itemId === 'hay')?.count ?? 1;

  world.windmill.readyFlour += world.windmill.queuedWheat * flourRatio;
  world.windmill.readyHay += world.windmill.queuedWheat * hayRatio;
  world.windmill.queuedWheat = 0;
  world.windmill.readyAtTotalDay = 0;
}

export function collectWindmillOutput(world: WorldState): SimActionResult {
  if (world.restorationStage < 3) {
    return { changed: false, events: [], toastKey: 'toasts.windmillLocked' };
  }
  const { readyFlour, readyHay } = world.windmill;
  if (readyFlour <= 0 && readyHay <= 0) {
    return { changed: false, events: [], toastKey: 'toasts.windmillEmpty' };
  }

  const simulated = world.player.inventory.map((s) => (s ? { ...s } : null));
  if (readyFlour > 0) {
    const res = addItemToInventory(simulated, 'artisan_flour', readyFlour, 0);
    if (res.remaining > 0) {
      return { changed: false, events: [], toastKey: 'toasts.inventoryFull' };
    }
  }
  if (readyHay > 0) {
    const res = addItemToInventory(simulated, 'hay', readyHay, 0);
    if (res.remaining > 0) {
      return { changed: false, events: [], toastKey: 'toasts.inventoryFull' };
    }
  }

  if (readyFlour > 0) {
    addItemToInventory(world.player.inventory, 'artisan_flour', readyFlour, 0);
    recordItemDiscovery(world, 'artisan_flour', 0);
  }
  if (readyHay > 0) {
    addItemToInventory(world.player.inventory, 'hay', readyHay, 0);
    recordItemDiscovery(world, 'hay', 0);
  }

  world.windmill.readyFlour = 0;
  world.windmill.readyHay = 0;
  return {
    changed: true,
    events: [],
    toastKey: 'toasts.windmillCollected',
  };
}

export function doesItemMatchShrinePillar(
  pillar: ShrinePillarId,
  stack: ItemStack | null | undefined,
): boolean {
  if (!stack || stack.count <= 0) {
    return false;
  }
  switch (pillar) {
    case 'artisan':
      return ARTISAN_PILLAR_ITEMS.has(stack.itemId);
    case 'fish': {
      if (RARE_FISH_PILLAR_ITEMS.has(stack.itemId)) {
        return true;
      }
      const def = getItemDef(stack.itemId);
      return def?.category === 'fish' && stack.quality === 1;
    }
    case 'hearth':
      return HEARTH_PILLAR_ITEMS.has(stack.itemId);
    case 'harvest': {
      const def = getItemDef(stack.itemId);
      return def?.category === 'crop' && stack.quality === 1;
    }
  }
}

export interface MatchingShrineSlot {
  slotIndex: number;
  stack: ItemStack;
}

export function getMatchingShrineSlots(
  inventory: ReadonlyArray<ItemStack | null>,
  pillar: ShrinePillarId,
): MatchingShrineSlot[] {
  const matches: MatchingShrineSlot[] = [];
  for (let i = 0; i < inventory.length; i += 1) {
    const stack = inventory[i];
    if (stack && doesItemMatchShrinePillar(pillar, stack)) {
      matches.push({ slotIndex: i, stack });
    }
  }
  return matches;
}

export function areAllShrinePillarsLit(offerings: ShrineOfferingsState): boolean {
  return SHRINE_PILLARS.every((pillar) => offerings[pillar]);
}

export function offerToShrine(
  world: WorldState,
  pillar: ShrinePillarId,
  slotIndex?: number,
): SimActionResult {
  if (world.restorationStage < 3) {
    return { changed: false, events: [], toastKey: 'toasts.needPreviousStage' };
  }
  if (world.shrineOfferings[pillar]) {
    return { changed: false, events: [], toastKey: 'toasts.shrinePillarAlreadyLit' };
  }

  let resolvedSlot: number;
  if (slotIndex !== undefined) {
    const candidate = world.player.inventory[slotIndex];
    if (!doesItemMatchShrinePillar(pillar, candidate)) {
      return { changed: false, events: [], toastKey: 'toasts.invalidShrineOffering' };
    }
    resolvedSlot = slotIndex;
  } else {
    const first = getMatchingShrineSlots(world.player.inventory, pillar)[0];
    if (!first) {
      return { changed: false, events: [], toastKey: 'toasts.invalidShrineOffering' };
    }
    resolvedSlot = first.slotIndex;
  }

  const removal = removeItemFromInventory(world.player.inventory, resolvedSlot, 1);
  if (!removal.changed) {
    return { changed: false, events: [], toastKey: 'toasts.invalidShrineOffering' };
  }

  world.shrineOfferings[pillar] = true;

  if (areAllShrinePillarsLit(world.shrineOfferings) && world.restorationStage < 4) {
    world.restorationStage = 4;
    return {
      changed: true,
      events: [{ type: 'RESTORATION_STAGE_COMPLETE', stage: 4 }],
      toastKey: 'toasts.stage4Complete',
    };
  }

  return {
    changed: true,
    events: [],
    toastKey: 'toasts.shrinePillarLit',
  };
}

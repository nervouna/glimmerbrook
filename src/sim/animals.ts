import { consumeTotalItem, countTotalItem } from './crafting';
import type { SimActionResult, SimEvent } from './events';
import { BASE_STAR_CHANCE } from './farming';
import { deliverDropToPlayer, getSelectedItem, removeItemFromInventory } from './inventory';
import { createRng, hashSeed } from './rng';
import {
  type ChickenState,
  type ChickenVariant,
  type Quality,
  type Season,
  type Weather,
  type WorldState,
  createInitialCoopState,
} from './state';

export { createInitialCoopState };

export const MAX_COOP_CHICKENS = 4;
export const MAX_TROUGH_HAY = 16;
export const MAX_CHICKEN_HEARTS = 5;
export const POINTS_PER_CHICKEN_HEART = 100;
export const PET_FRIENDSHIP_GAIN = 20;

export const COOP_NEST_BOX_TILE = { x: 5, y: 13 } as const;
export const COOP_TROUGH_TILE = { x: 7, y: 13 } as const;
export const COOP_MEADOW_BOUNDS = {
  minX: 4.35,
  maxX: 8.65,
  minY: 13.55,
  maxY: 15.35,
} as const;

export const CHICKEN_VARIANT_ORDER: readonly ChickenVariant[] = [
  'cream',
  'chestnut',
  'silkie',
  'golden',
];

const DEFAULT_CHICKEN_SLOTS: ReadonlyArray<{
  variant: ChickenVariant;
  name: string;
  x: number;
  y: number;
}> = [
  { variant: 'cream', name: 'Clover', x: 5.3, y: 14.2 },
  { variant: 'chestnut', name: 'Pebble', x: 6.7, y: 14.7 },
  { variant: 'silkie', name: 'Ash', x: 7.9, y: 14.0 },
  { variant: 'golden', name: 'Buttercup', x: 6.0, y: 15.0 },
];

export function canChickensGrazeOutdoors(season: Season, weather: Weather): boolean {
  return season !== 'winter' && weather !== 'rainy';
}

export function buildCoop(
  world: WorldState,
  starterName = DEFAULT_CHICKEN_SLOTS[0]!.name,
  starterId?: string,
): void {
  world.coop.built = true;
  if (world.restorationStage < 2) {
    world.restorationStage = 2;
  }
  if (world.coop.chickens.length === 0) {
    addChickenToCoop(world, 'cream', starterName, starterId);
  }
}

export function addChickenToCoop(
  world: WorldState,
  variantOverride?: ChickenVariant,
  nameOverride?: string,
  idOverride?: string,
): ChickenState | null {
  if (!world.coop.built || world.coop.chickens.length >= MAX_COOP_CHICKENS) {
    return null;
  }
  const idx = world.coop.chickens.length;
  const fallback = DEFAULT_CHICKEN_SLOTS[idx] ?? DEFAULT_CHICKEN_SLOTS[0]!;
  const variant = variantOverride ?? fallback.variant;
  const chicken: ChickenState = {
    id: idOverride ?? `chicken_${idx + 1}`,
    name: nameOverride ?? fallback.name,
    variant,
    hearts: 0,
    friendshipPoints: 0,
    pettedToday: false,
    fedToday: canChickensGrazeOutdoors(world.calendar.season, world.weather),
    x: fallback.x,
    y: fallback.y,
  };
  world.coop.chickens.push(chicken);
  return chicken;
}

export function petChicken(world: WorldState, chickenId: string): SimActionResult {
  if (!world.coop.built) {
    return { changed: false, events: [] };
  }
  const chicken = world.coop.chickens.find((c) => c.id === chickenId);
  if (!chicken) {
    return { changed: false, events: [] };
  }

  if (chicken.pettedToday) {
    return {
      changed: false,
      events: [{ type: 'CHICKEN_PETTED', chickenId: chicken.id, hearts: chicken.hearts }],
      toastKey: 'toasts.chickenAlreadyPetted',
    };
  }

  chicken.pettedToday = true;
  chicken.friendshipPoints = Math.min(
    MAX_CHICKEN_HEARTS * POINTS_PER_CHICKEN_HEART,
    chicken.friendshipPoints + PET_FRIENDSHIP_GAIN,
  );
  chicken.hearts = Math.min(
    MAX_CHICKEN_HEARTS,
    Math.floor(chicken.friendshipPoints / POINTS_PER_CHICKEN_HEART),
  );

  return {
    changed: true,
    events: [{ type: 'CHICKEN_PETTED', chickenId: chicken.id, hearts: chicken.hearts }],
    toastKey: 'toasts.chickenPetted',
  };
}

export function addHayToTrough(world: WorldState): SimActionResult {
  if (!world.coop.built) {
    return { changed: false, events: [] };
  }
  if (world.coop.hayInTrough >= MAX_TROUGH_HAY) {
    return { changed: false, events: [], toastKey: 'toasts.troughFull' };
  }

  const selected = getSelectedItem(world.player);
  if (selected?.itemId === 'hay') {
    removeItemFromInventory(world.player.inventory, world.player.selectedSlot, 1);
  } else if (countTotalItem(world.player.inventory, 'hay') > 0) {
    consumeTotalItem(world.player.inventory, 'hay', 1);
  } else {
    return { changed: false, events: [], toastKey: 'toasts.needHay' };
  }

  world.coop.hayInTrough += 1;
  return {
    changed: true,
    events: [],
    toastKey: 'toasts.hayAdded',
  };
}

export function collectNestEggs(world: WorldState): SimActionResult {
  if (!world.coop.built || world.coop.nestEggs.length === 0) {
    return { changed: false, events: [], toastKey: 'toasts.nestEmpty' };
  }

  const events: SimEvent[] = [];
  for (const eggStack of world.coop.nestEggs) {
    if (eggStack.count <= 0) continue;
    events.push(
      deliverDropToPlayer(
        world,
        COOP_NEST_BOX_TILE.x,
        COOP_NEST_BOX_TILE.y,
        eggStack.itemId,
        eggStack.count,
        eggStack.quality,
      ),
    );
  }
  world.coop.nestEggs = [];

  return {
    changed: events.length > 0,
    events,
    toastKey: 'toasts.eggsCollected',
  };
}

export function advanceCoopForNewDay(
  world: WorldState,
  newSeason: Season,
  newWeather: Weather,
): void {
  if (!world.coop.built) {
    return;
  }

  const grazing = canChickensGrazeOutdoors(newSeason, newWeather);
  for (let i = 0; i < world.coop.chickens.length; i += 1) {
    const chicken = world.coop.chickens[i]!;
    chicken.pettedToday = false;

    if (grazing) {
      chicken.fedToday = true;
    } else if (world.coop.hayInTrough > 0) {
      world.coop.hayInTrough -= 1;
      chicken.fedToday = true;
    } else {
      chicken.fedToday = false;
    }

    if (!chicken.fedToday) {
      continue;
    }

    const itemId = chicken.hearts >= 4 ? 'golden_egg' : 'egg';
    const starRng = createRng(hashSeed(world.seed, world.calendar.totalDay, i, 0x45474753));
    const starChance = BASE_STAR_CHANCE + (chicken.hearts >= 3 ? 0.1 : 0);
    const quality: Quality = starRng.chance(starChance) ? 1 : 0;

    const existing = world.coop.nestEggs.find(
      (stack) => stack.itemId === itemId && stack.quality === quality,
    );
    if (existing) {
      existing.count += 1;
    } else {
      world.coop.nestEggs.push({ itemId, count: 1, quality });
    }
  }
}

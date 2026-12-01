import {
  MAX_CHICKEN_HEARTS,
  PET_FRIENDSHIP_GAIN,
  POINTS_PER_CHICKEN_HEART,
  canChickensGrazeOutdoors,
} from './animals';
import { consumeTotalItem, countTotalItem } from './crafting';
import type { SimActionResult, SimEvent } from './events';
import { BASE_STAR_CHANCE } from './farming';
import { deliverDropToPlayer, getSelectedItem, removeItemFromInventory } from './inventory';
import { createRng, hashSeed } from './rng';
import {
  type BarnAnimalSpecies,
  type BarnAnimalState,
  type Quality,
  type Season,
  type Weather,
  type WorldState,
  createInitialBarnState,
} from './state';

export { createInitialBarnState };

export const MAX_BARN_ANIMALS = 4;
export const MAX_BARN_TROUGH_HAY = 16;

export const BARN_CRATE_TILE = { x: 4, y: 21 } as const;
export const BARN_TROUGH_TILE = { x: 7, y: 21 } as const;
export const BARN_MEADOW_BOUNDS = {
  minX: 4.3,
  maxX: 8.7,
  minY: 21.6,
  maxY: 23.6,
} as const;

export const BARN_COMMISSION_COST = {
  gold: 2000,
  ingredients: [
    { itemId: 'wood', count: 80 },
    { itemId: 'stone', count: 40 },
    { itemId: 'gold_bar', count: 4 },
  ],
} as const;

const DEFAULT_BARN_SLOTS: ReadonlyArray<{
  sheepName: string;
  goatName: string;
  x: number;
  y: number;
}> = [
  { sheepName: 'Bramble', goatName: 'Clover', x: 5.1, y: 22.3 },
  { sheepName: 'Woolly', goatName: 'Clover', x: 6.8, y: 22.7 },
  { sheepName: 'Pippin', goatName: 'Nutmeg', x: 7.9, y: 22.1 },
  { sheepName: 'Thistle', goatName: 'Hazel', x: 5.8, y: 23.1 },
];

export function buildBarn(
  world: WorldState,
  starterName = DEFAULT_BARN_SLOTS[0]!.sheepName,
  starterId?: string,
): void {
  world.barn.built = true;
  if (world.barn.animals.length === 0) {
    addBarnAnimal(world, 'sheep', starterName, starterId);
  }
}

export function commissionBarn(world: WorldState): SimActionResult {
  if (world.barn.built) {
    return { changed: false, events: [], toastKey: 'toasts.barnAlreadyBuilt' };
  }
  if (!world.coop.built && world.restorationStage < 2) {
    return { changed: false, events: [], toastKey: 'toasts.barnNeedCoop' };
  }
  const hasIngredients = BARN_COMMISSION_COST.ingredients.every(
    (ing) => countTotalItem(world.player.inventory, ing.itemId) >= ing.count,
  );
  if (!hasIngredients) {
    return { changed: false, events: [], toastKey: 'toasts.missingIngredients' };
  }
  if (world.player.gold < BARN_COMMISSION_COST.gold) {
    return { changed: false, events: [], toastKey: 'toasts.notEnoughGold' };
  }

  for (const ing of BARN_COMMISSION_COST.ingredients) {
    consumeTotalItem(world.player.inventory, ing.itemId, ing.count);
  }
  world.player.gold -= BARN_COMMISSION_COST.gold;
  buildBarn(world);

  return {
    changed: true,
    events: [{ type: 'BARN_BUILT' }],
    toastKey: 'toasts.barnBuilt',
  };
}

export function addBarnAnimal(
  world: WorldState,
  species: BarnAnimalSpecies,
  nameOverride?: string,
  idOverride?: string,
): BarnAnimalState | null {
  if (!world.barn.built || world.barn.animals.length >= MAX_BARN_ANIMALS) {
    return null;
  }
  const idx = world.barn.animals.length;
  const fallback = DEFAULT_BARN_SLOTS[idx] ?? DEFAULT_BARN_SLOTS[0]!;
  const animal: BarnAnimalState = {
    id: idOverride ?? `barn_animal_${idx + 1}`,
    name: nameOverride ?? (species === 'sheep' ? fallback.sheepName : fallback.goatName),
    species,
    hearts: 0,
    friendshipPoints: 0,
    pettedToday: false,
    fedToday: canChickensGrazeOutdoors(world.calendar.season, world.weather),
    daysSinceProduce: 0,
    x: fallback.x,
    y: fallback.y,
  };
  world.barn.animals.push(animal);
  return animal;
}

export function petBarnAnimal(world: WorldState, animalId: string): SimActionResult {
  if (!world.barn.built) {
    return { changed: false, events: [] };
  }
  const animal = world.barn.animals.find((a) => a.id === animalId);
  if (!animal) {
    return { changed: false, events: [] };
  }

  if (animal.pettedToday) {
    return {
      changed: false,
      events: [
        {
          type: 'BARN_ANIMAL_PETTED',
          animalId: animal.id,
          species: animal.species,
          hearts: animal.hearts,
        },
      ],
      toastKey: 'toasts.barnAnimalAlreadyPetted',
    };
  }

  animal.pettedToday = true;
  animal.friendshipPoints = Math.min(
    MAX_CHICKEN_HEARTS * POINTS_PER_CHICKEN_HEART,
    animal.friendshipPoints + PET_FRIENDSHIP_GAIN,
  );
  animal.hearts = Math.min(
    MAX_CHICKEN_HEARTS,
    Math.floor(animal.friendshipPoints / POINTS_PER_CHICKEN_HEART),
  );

  return {
    changed: true,
    events: [
      {
        type: 'BARN_ANIMAL_PETTED',
        animalId: animal.id,
        species: animal.species,
        hearts: animal.hearts,
      },
    ],
    toastKey: 'toasts.barnAnimalPetted',
  };
}

export function addHayToBarnTrough(world: WorldState): SimActionResult {
  if (!world.barn.built) {
    return { changed: false, events: [] };
  }
  if (world.barn.hayInTrough >= MAX_BARN_TROUGH_HAY) {
    return { changed: false, events: [], toastKey: 'toasts.barnTroughFull' };
  }

  const selected = getSelectedItem(world.player);
  if (selected?.itemId === 'hay') {
    removeItemFromInventory(world.player.inventory, world.player.selectedSlot, 1);
  } else if (countTotalItem(world.player.inventory, 'hay') > 0) {
    consumeTotalItem(world.player.inventory, 'hay', 1);
  } else {
    return { changed: false, events: [], toastKey: 'toasts.needHay' };
  }

  world.barn.hayInTrough += 1;
  return {
    changed: true,
    events: [],
    toastKey: 'toasts.barnHayAdded',
  };
}

export function collectBarnGoods(world: WorldState): SimActionResult {
  if (!world.barn.built || world.barn.collectedGoods.length === 0) {
    return { changed: false, events: [], toastKey: 'toasts.barnCrateEmpty' };
  }

  const events: SimEvent[] = [];
  for (const stack of world.barn.collectedGoods) {
    if (stack.count <= 0) continue;
    events.push(
      deliverDropToPlayer(
        world,
        BARN_CRATE_TILE.x,
        BARN_CRATE_TILE.y,
        stack.itemId,
        stack.count,
        stack.quality,
      ),
    );
  }
  world.barn.collectedGoods = [];

  return {
    changed: events.length > 0,
    events,
    toastKey: 'toasts.barnGoodsCollected',
  };
}

export function tickBarnDaily(
  world: WorldState,
  season: Season = world.calendar.season,
  weather: Weather = world.weather,
): void {
  if (!world.barn.built) {
    return;
  }

  const grazing = canChickensGrazeOutdoors(season, weather);
  for (let i = 0; i < world.barn.animals.length; i += 1) {
    const animal = world.barn.animals[i]!;
    animal.pettedToday = false;

    if (grazing) {
      animal.fedToday = true;
    } else if (world.barn.hayInTrough > 0) {
      world.barn.hayInTrough -= 1;
      animal.fedToday = true;
    } else {
      animal.fedToday = false;
    }

    if (!animal.fedToday) {
      continue;
    }

    let itemId: 'goat_milk' | 'wool' | null = null;
    if (animal.species === 'goat') {
      animal.daysSinceProduce = 0;
      itemId = 'goat_milk';
    } else {
      animal.daysSinceProduce += 1;
      const woolInterval = animal.hearts >= 3 ? 1 : 2;
      if (animal.daysSinceProduce >= woolInterval) {
        animal.daysSinceProduce = 0;
        itemId = 'wool';
      }
    }

    if (!itemId) {
      continue;
    }

    const starRng = createRng(hashSeed(world.seed, world.calendar.totalDay, i, 0x4241524e));
    const starChance = BASE_STAR_CHANCE + animal.hearts * 0.04;
    const quality: Quality = starRng.chance(starChance) ? 1 : 0;

    const existing = world.barn.collectedGoods.find(
      (stack) => stack.itemId === itemId && stack.quality === quality,
    );
    if (existing) {
      existing.count += 1;
    } else {
      world.barn.collectedGoods.push({ itemId, count: 1, quality });
    }
  }
}

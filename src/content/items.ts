import type { BuffKind, Quality } from '../sim/state';
import { COOKING_RECIPES } from './cooking';
import { CRITTER_LIST, type CritterId } from './critters';
import { CROP_LIST, type CropId, STAR_PRICE_MULTIPLIER } from './crops';
import { CURIO_LIST } from './curios';
import { FISH_LIST, type FishId } from './fish';

export type ItemCategory =
  | 'tool'
  | 'seed'
  | 'crop'
  | 'resource'
  | 'forage'
  | 'fish'
  | 'critter'
  | 'animal'
  | 'artisan'
  | 'consumable'
  | 'placeable';
export type ToolKind =
  | 'hoe'
  | 'watering_can'
  | 'axe'
  | 'pickaxe'
  | 'sickle'
  | 'fishing_rod'
  | 'bug_net';

export interface ItemDefinition {
  id: string;
  nameKey: string;
  category: ItemCategory;
  sellable: boolean;
  sellPrice: number;
  stackable: boolean;
  maxStack: number;
  edibleStamina?: number;
  buffKind?: BuffKind;
  buffPotency?: number;
  buffDurationMinutes?: number;
  cropId?: CropId;
  fishId?: FishId;
  critterId?: CritterId;
  toolKind?: ToolKind;
}

const TOOL_ITEMS: readonly ItemDefinition[] = [
  {
    id: 'tool_hoe',
    nameKey: 'tools.hoe',
    category: 'tool',
    sellable: false,
    sellPrice: 0,
    stackable: false,
    maxStack: 1,
    toolKind: 'hoe',
  },
  {
    id: 'tool_watering_can',
    nameKey: 'tools.watering_can',
    category: 'tool',
    sellable: false,
    sellPrice: 0,
    stackable: false,
    maxStack: 1,
    toolKind: 'watering_can',
  },
  {
    id: 'tool_axe',
    nameKey: 'tools.axe',
    category: 'tool',
    sellable: false,
    sellPrice: 0,
    stackable: false,
    maxStack: 1,
    toolKind: 'axe',
  },
  {
    id: 'tool_pickaxe',
    nameKey: 'tools.pickaxe',
    category: 'tool',
    sellable: false,
    sellPrice: 0,
    stackable: false,
    maxStack: 1,
    toolKind: 'pickaxe',
  },
  {
    id: 'tool_sickle',
    nameKey: 'tools.sickle',
    category: 'tool',
    sellable: false,
    sellPrice: 0,
    stackable: false,
    maxStack: 1,
    toolKind: 'sickle',
  },
  {
    id: 'tool_fishing_rod',
    nameKey: 'tools.fishing_rod',
    category: 'tool',
    sellable: false,
    sellPrice: 0,
    stackable: false,
    maxStack: 1,
    toolKind: 'fishing_rod',
  },
  {
    id: 'tool_bug_net',
    nameKey: 'tools.bug_net',
    category: 'tool',
    sellable: false,
    sellPrice: 0,
    stackable: false,
    maxStack: 1,
    toolKind: 'bug_net',
  },
];

const RESOURCE_ITEMS: readonly ItemDefinition[] = [
  {
    id: 'wood',
    nameKey: 'resources.wood',
    category: 'resource',
    sellable: true,
    sellPrice: 2,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'hardwood',
    nameKey: 'resources.hardwood',
    category: 'resource',
    sellable: true,
    sellPrice: 15,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'stone',
    nameKey: 'resources.stone',
    category: 'resource',
    sellable: true,
    sellPrice: 2,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'coal',
    nameKey: 'resources.coal',
    category: 'resource',
    sellable: true,
    sellPrice: 15,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'copper_ore',
    nameKey: 'resources.copper_ore',
    category: 'resource',
    sellable: true,
    sellPrice: 10,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'gold_ore',
    nameKey: 'resources.gold_ore',
    category: 'resource',
    sellable: true,
    sellPrice: 35,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'copper_bar',
    nameKey: 'resources.copper_bar',
    category: 'resource',
    sellable: true,
    sellPrice: 60,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'gold_bar',
    nameKey: 'resources.gold_bar',
    category: 'resource',
    sellable: true,
    sellPrice: 180,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'fiber',
    nameKey: 'resources.fiber',
    category: 'resource',
    sellable: true,
    sellPrice: 1,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'geode',
    nameKey: 'resources.geode',
    category: 'resource',
    sellable: true,
    sellPrice: 45,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'glimmer_crystal',
    nameKey: 'resources.glimmer_crystal',
    category: 'resource',
    sellable: true,
    sellPrice: 85,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'glimmer_bar',
    nameKey: 'resources.glimmer_bar',
    category: 'resource',
    sellable: true,
    sellPrice: 320,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'quartz_crystal',
    nameKey: 'resources.quartz_crystal',
    category: 'resource',
    sellable: true,
    sellPrice: 95,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'amber_relic',
    nameKey: 'resources.amber_relic',
    category: 'resource',
    sellable: true,
    sellPrice: 150,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'moonstone_gem',
    nameKey: 'resources.moonstone_gem',
    category: 'resource',
    sellable: true,
    sellPrice: 240,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'glimmer_shard',
    nameKey: 'resources.glimmer_shard',
    category: 'resource',
    sellable: true,
    sellPrice: 360,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'rich_compost',
    nameKey: 'craftables.rich_compost',
    category: 'resource',
    sellable: true,
    sellPrice: 25,
    stackable: true,
    maxStack: 99,
  },
];

const SEED_ITEMS: readonly ItemDefinition[] = CROP_LIST.map((crop) => ({
  id: crop.seedItemId,
  nameKey: crop.seedNameKey,
  category: 'seed' as const,
  sellable: true,
  sellPrice: Math.max(1, Math.floor(crop.seedPrice * 0.5)),
  stackable: true,
  maxStack: 99,
  cropId: crop.id,
}));

const CROP_ITEMS: readonly ItemDefinition[] = CROP_LIST.map((crop) => ({
  id: crop.id,
  nameKey: crop.nameKey,
  category: 'crop' as const,
  sellable: true,
  sellPrice: crop.sellPrice,
  stackable: true,
  maxStack: 99,
  cropId: crop.id,
  ...(crop.edibleStamina !== undefined ? { edibleStamina: crop.edibleStamina } : {}),
}));

const FORAGE_ITEMS: readonly ItemDefinition[] = [
  {
    id: 'wild_daffodil',
    nameKey: 'forage.wild_daffodil',
    category: 'forage',
    sellable: true,
    sellPrice: 30,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'spring_berry',
    nameKey: 'forage.spring_berry',
    category: 'forage',
    sellable: true,
    sellPrice: 25,
    stackable: true,
    maxStack: 99,
    edibleStamina: 15,
  },
  {
    id: 'sweet_mint',
    nameKey: 'forage.sweet_mint',
    category: 'forage',
    sellable: true,
    sellPrice: 35,
    stackable: true,
    maxStack: 99,
    edibleStamina: 18,
  },
  {
    id: 'sun_berry',
    nameKey: 'forage.sun_berry',
    category: 'forage',
    sellable: true,
    sellPrice: 32,
    stackable: true,
    maxStack: 99,
    edibleStamina: 20,
  },
  {
    id: 'chanterelle',
    nameKey: 'forage.chanterelle',
    category: 'forage',
    sellable: true,
    sellPrice: 55,
    stackable: true,
    maxStack: 99,
    edibleStamina: 24,
  },
  {
    id: 'wild_chestnut',
    nameKey: 'forage.wild_chestnut',
    category: 'forage',
    sellable: true,
    sellPrice: 40,
    stackable: true,
    maxStack: 99,
    edibleStamina: 20,
  },
  {
    id: 'frost_truffle',
    nameKey: 'forage.frost_truffle',
    category: 'forage',
    sellable: true,
    sellPrice: 85,
    stackable: true,
    maxStack: 99,
    edibleStamina: 30,
  },
  {
    id: 'winter_holly',
    nameKey: 'forage.winter_holly',
    category: 'forage',
    sellable: true,
    sellPrice: 45,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'mooncap_mushroom',
    nameKey: 'forage.mooncap_mushroom',
    category: 'forage',
    sellable: true,
    sellPrice: 60,
    stackable: true,
    maxStack: 99,
    edibleStamina: 30,
  },
  {
    id: 'star_dew_herb',
    nameKey: 'forage.star_dew_herb',
    category: 'forage',
    sellable: true,
    sellPrice: 70,
    stackable: true,
    maxStack: 99,
    edibleStamina: 25,
  },
];

const CURIO_ITEMS: readonly ItemDefinition[] = CURIO_LIST.map((curio) => ({
  id: curio.id,
  nameKey: curio.nameKey,
  category: 'resource',
  sellable: true,
  sellPrice: curio.sellPrice,
  stackable: true,
  maxStack: 99,
}));

const FISH_ITEMS: readonly ItemDefinition[] = FISH_LIST.map((fish) => ({
  id: fish.id,
  nameKey: fish.nameKey,
  category: 'fish' as const,
  sellable: true,
  sellPrice: fish.sellPrice,
  stackable: true,
  maxStack: 99,
  edibleStamina: fish.edibleStamina,
  fishId: fish.id,
}));

const CRITTER_ITEMS: readonly ItemDefinition[] = CRITTER_LIST.map((critter) => ({
  id: critter.id,
  nameKey: critter.nameKey,
  category: 'critter' as const,
  sellable: true,
  sellPrice: critter.sellPrice,
  stackable: true,
  maxStack: 99,
  critterId: critter.id,
}));

const ANIMAL_ITEMS: readonly ItemDefinition[] = [
  {
    id: 'egg',
    nameKey: 'animalItems.egg',
    category: 'animal',
    sellable: true,
    sellPrice: 65,
    stackable: true,
    maxStack: 99,
    edibleStamina: 15,
  },
  {
    id: 'golden_egg',
    nameKey: 'animalItems.golden_egg',
    category: 'animal',
    sellable: true,
    sellPrice: 195,
    stackable: true,
    maxStack: 99,
    edibleStamina: 35,
  },
  {
    id: 'hay',
    nameKey: 'animalItems.hay',
    category: 'animal',
    sellable: true,
    sellPrice: 10,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'wool',
    nameKey: 'animalItems.wool',
    category: 'animal',
    sellable: true,
    sellPrice: 110,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'goat_milk',
    nameKey: 'animalItems.goat_milk',
    category: 'animal',
    sellable: true,
    sellPrice: 125,
    stackable: true,
    maxStack: 99,
    edibleStamina: 35,
  },
];

const ARTISAN_ITEMS: readonly ItemDefinition[] = [
  {
    id: 'artisan_flour',
    nameKey: 'artisan.artisan_flour',
    category: 'artisan',
    sellable: true,
    sellPrice: 130,
    stackable: true,
    maxStack: 99,
    edibleStamina: 25,
  },
  {
    id: 'artisan_jam',
    nameKey: 'artisan.artisan_jam',
    category: 'artisan',
    sellable: true,
    sellPrice: 165,
    stackable: true,
    maxStack: 99,
    edibleStamina: 35,
  },
  {
    id: 'strawberry_jam',
    nameKey: 'artisan.strawberry_jam',
    category: 'artisan',
    sellable: true,
    sellPrice: 175,
    stackable: true,
    maxStack: 99,
    edibleStamina: 40,
  },
  {
    id: 'starlight_jam',
    nameKey: 'artisan.starlight_jam',
    category: 'artisan',
    sellable: true,
    sellPrice: 590,
    stackable: true,
    maxStack: 99,
    edibleStamina: 60,
  },
  {
    id: 'artisan_pickles',
    nameKey: 'artisan.artisan_pickles',
    category: 'artisan',
    sellable: true,
    sellPrice: 160,
    stackable: true,
    maxStack: 99,
    edibleStamina: 35,
  },
  {
    id: 'artisan_mayo',
    nameKey: 'artisan.artisan_mayo',
    category: 'artisan',
    sellable: true,
    sellPrice: 155,
    stackable: true,
    maxStack: 99,
    edibleStamina: 35,
  },
  {
    id: 'golden_mayo',
    nameKey: 'artisan.golden_mayo',
    category: 'artisan',
    sellable: true,
    sellPrice: 460,
    stackable: true,
    maxStack: 99,
    edibleStamina: 65,
  },
  {
    id: 'artisan_cheese',
    nameKey: 'artisan.artisan_cheese',
    category: 'artisan',
    sellable: true,
    sellPrice: 295,
    stackable: true,
    maxStack: 99,
    edibleStamina: 65,
  },
  {
    id: 'woven_cloth',
    nameKey: 'artisan.woven_cloth',
    category: 'artisan',
    sellable: true,
    sellPrice: 280,
    stackable: true,
    maxStack: 99,
  },
];

const CONSUMABLE_ITEMS: readonly ItemDefinition[] = [
  {
    id: 'honey_bun',
    nameKey: 'snacks.honey_bun',
    category: 'consumable',
    sellable: true,
    sellPrice: 40,
    stackable: true,
    maxStack: 99,
    edibleStamina: 45,
  },
  {
    id: 'berry_tart',
    nameKey: 'snacks.berry_tart',
    category: 'consumable',
    sellable: true,
    sellPrice: 65,
    stackable: true,
    maxStack: 99,
    edibleStamina: 75,
  },
  ...COOKING_RECIPES.map((recipe): ItemDefinition => ({
    id: recipe.id,
    nameKey: recipe.nameKey,
    category: 'consumable',
    sellable: true,
    sellPrice: recipe.sellPrice,
    stackable: true,
    maxStack: 99,
    edibleStamina: recipe.stamina,
    buffKind: recipe.buffKind,
    buffPotency: recipe.buffPotency,
    buffDurationMinutes: recipe.buffDurationMinutes,
  })),
];

const PLACEABLE_ITEMS: readonly ItemDefinition[] = [
  {
    id: 'furnace',
    nameKey: 'craftables.furnace',
    category: 'placeable',
    sellable: true,
    sellPrice: 45,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'sprinkler_basic',
    nameKey: 'craftables.sprinkler_basic',
    category: 'placeable',
    sellable: true,
    sellPrice: 40,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'sprinkler_quality',
    nameKey: 'craftables.sprinkler_quality',
    category: 'placeable',
    sellable: true,
    sellPrice: 120,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'preserve_jar',
    nameKey: 'craftables.preserve_jar',
    category: 'placeable',
    sellable: true,
    sellPrice: 55,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'mayo_maker',
    nameKey: 'craftables.mayo_maker',
    category: 'placeable',
    sellable: true,
    sellPrice: 55,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'lantern',
    nameKey: 'craftables.lantern',
    category: 'placeable',
    sellable: true,
    sellPrice: 16,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'firefly_jar',
    nameKey: 'craftables.firefly_jar',
    category: 'placeable',
    sellable: true,
    sellPrice: 130,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'fence',
    nameKey: 'craftables.fence',
    category: 'placeable',
    sellable: true,
    sellPrice: 2,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'path_stone',
    nameKey: 'craftables.path_stone',
    category: 'placeable',
    sellable: true,
    sellPrice: 2,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'path_wood',
    nameKey: 'craftables.path_wood',
    category: 'placeable',
    sellable: true,
    sellPrice: 2,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'chest',
    nameKey: 'craftables.chest',
    category: 'placeable',
    sellable: true,
    sellPrice: 25,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'planter',
    nameKey: 'craftables.planter',
    category: 'placeable',
    sellable: true,
    sellPrice: 12,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'scarecrow',
    nameKey: 'craftables.scarecrow',
    category: 'placeable',
    sellable: true,
    sellPrice: 35,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'cheese_press',
    nameKey: 'craftables.cheese_press',
    category: 'placeable',
    sellable: true,
    sellPrice: 120,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'loom',
    nameKey: 'craftables.loom',
    category: 'placeable',
    sellable: true,
    sellPrice: 140,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'sprinkler_glimmer',
    nameKey: 'craftables.sprinkler_glimmer',
    category: 'placeable',
    sellable: true,
    sellPrice: 260,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'auto_collector',
    nameKey: 'craftables.auto_collector',
    category: 'placeable',
    sellable: true,
    sellPrice: 420,
    stackable: true,
    maxStack: 99,
  },
  {
    id: 'winter_brazier',
    nameKey: 'craftables.winter_brazier',
    category: 'placeable',
    sellable: true,
    sellPrice: 220,
    stackable: true,
    maxStack: 99,
  },
];

export const ITEM_LIST: readonly ItemDefinition[] = [
  ...TOOL_ITEMS,
  ...SEED_ITEMS,
  ...CROP_ITEMS,
  ...RESOURCE_ITEMS,
  ...CURIO_ITEMS,
  ...FORAGE_ITEMS,
  ...FISH_ITEMS,
  ...CRITTER_ITEMS,
  ...ANIMAL_ITEMS,
  ...ARTISAN_ITEMS,
  ...CONSUMABLE_ITEMS,
  ...PLACEABLE_ITEMS,
];

export const ITEMS: Record<string, ItemDefinition> = Object.fromEntries(
  ITEM_LIST.map((item) => [item.id, item]),
);

export function getItemDef(itemId: string): ItemDefinition | undefined {
  return ITEMS[itemId];
}

export function getItemSellPrice(itemId: string, quality: Quality = 0): number {
  const def = ITEMS[itemId];
  if (!def || !def.sellable) {
    return 0;
  }
  return Math.round(def.sellPrice * (quality === 1 ? STAR_PRICE_MULTIPLIER : 1));
}

export function isToolItem(itemId: string): boolean {
  return ITEMS[itemId]?.category === 'tool';
}

export function isSeedItem(itemId: string): boolean {
  return ITEMS[itemId]?.category === 'seed';
}

export function isEdibleItem(itemId: string): boolean {
  const stamina = ITEMS[itemId]?.edibleStamina;
  return typeof stamina === 'number' && stamina > 0;
}

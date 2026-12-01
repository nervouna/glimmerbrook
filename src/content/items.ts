import type { Quality } from '../sim/state';
import { CROP_LIST, type CropId, STAR_PRICE_MULTIPLIER } from './crops';
import { FISH_LIST, type FishId } from './fish';

export type ItemCategory = 'tool' | 'seed' | 'crop' | 'resource' | 'forage' | 'fish';
export type ToolKind = 'hoe' | 'watering_can' | 'axe' | 'pickaxe' | 'sickle' | 'fishing_rod';

export interface ItemDefinition {
  id: string;
  nameKey: string;
  category: ItemCategory;
  sellable: boolean;
  sellPrice: number;
  stackable: boolean;
  maxStack: number;
  edibleStamina?: number;
  cropId?: CropId;
  fishId?: FishId;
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
];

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

export const ITEM_LIST: readonly ItemDefinition[] = [
  ...TOOL_ITEMS,
  ...SEED_ITEMS,
  ...CROP_ITEMS,
  ...RESOURCE_ITEMS,
  ...FORAGE_ITEMS,
  ...FISH_ITEMS,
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

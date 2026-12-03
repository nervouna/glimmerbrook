import { PALETTE } from './palette';
import type { ToolTier } from '../sim/state';

export type CraftableId =
  | 'furnace'
  | 'sprinkler_basic'
  | 'sprinkler_quality'
  | 'sprinkler_glimmer'
  | 'preserve_jar'
  | 'mayo_maker'
  | 'cheese_press'
  | 'loom'
  | 'auto_collector'
  | 'winter_brazier'
  | 'rich_compost'
  | 'lantern'
  | 'firefly_jar'
  | 'fence'
  | 'path_stone'
  | 'path_wood'
  | 'chest'
  | 'planter'
  | 'scarecrow';

export interface CraftingIngredient {
  itemId: string;
  count: number;
}

export interface CraftingRecipe {
  id: CraftableId;
  nameKey: string;
  descKey: string;
  category: 'machine' | 'sprinkler' | 'decor' | 'storage';
  outputCount: number;
  ingredients: readonly CraftingIngredient[];
}

export const CRAFTING_RECIPES: readonly CraftingRecipe[] = [
  {
    id: 'furnace',
    nameKey: 'craftables.furnace',
    descKey: 'craftableDesc.furnace',
    category: 'machine',
    outputCount: 1,
    ingredients: [
      { itemId: 'stone', count: 20 },
      { itemId: 'coal', count: 5 },
    ],
  },
  {
    id: 'sprinkler_basic',
    nameKey: 'craftables.sprinkler_basic',
    descKey: 'craftableDesc.sprinkler_basic',
    category: 'sprinkler',
    outputCount: 1,
    ingredients: [
      { itemId: 'wood', count: 10 },
      { itemId: 'copper_bar', count: 1 },
    ],
  },
  {
    id: 'sprinkler_quality',
    nameKey: 'craftables.sprinkler_quality',
    descKey: 'craftableDesc.sprinkler_quality',
    category: 'sprinkler',
    outputCount: 1,
    ingredients: [
      { itemId: 'copper_bar', count: 1 },
      { itemId: 'gold_bar', count: 1 },
    ],
  },
  {
    id: 'sprinkler_glimmer',
    nameKey: 'craftables.sprinkler_glimmer',
    descKey: 'craftableDesc.sprinkler_glimmer',
    category: 'sprinkler',
    outputCount: 1,
    ingredients: [
      { itemId: 'glimmer_bar', count: 1 },
      { itemId: 'gold_bar', count: 1 },
      { itemId: 'hardwood', count: 4 },
    ],
  },
  {
    id: 'preserve_jar',
    nameKey: 'craftables.preserve_jar',
    descKey: 'craftableDesc.preserve_jar',
    category: 'machine',
    outputCount: 1,
    ingredients: [
      { itemId: 'wood', count: 25 },
      { itemId: 'stone', count: 15 },
      { itemId: 'coal', count: 4 },
    ],
  },
  {
    id: 'mayo_maker',
    nameKey: 'craftables.mayo_maker',
    descKey: 'craftableDesc.mayo_maker',
    category: 'machine',
    outputCount: 1,
    ingredients: [
      { itemId: 'wood', count: 15 },
      { itemId: 'stone', count: 10 },
      { itemId: 'copper_bar', count: 1 },
    ],
  },
  {
    id: 'cheese_press',
    nameKey: 'craftables.cheese_press',
    descKey: 'craftableDesc.cheese_press',
    category: 'machine',
    outputCount: 1,
    ingredients: [
      { itemId: 'wood', count: 20 },
      { itemId: 'stone', count: 15 },
      { itemId: 'copper_bar', count: 2 },
      { itemId: 'hardwood', count: 1 },
    ],
  },
  {
    id: 'loom',
    nameKey: 'craftables.loom',
    descKey: 'craftableDesc.loom',
    category: 'machine',
    outputCount: 1,
    ingredients: [
      { itemId: 'wood', count: 25 },
      { itemId: 'fiber', count: 10 },
      { itemId: 'copper_bar', count: 2 },
      { itemId: 'gold_bar', count: 1 },
    ],
  },
  {
    id: 'auto_collector',
    nameKey: 'craftables.auto_collector',
    descKey: 'craftableDesc.auto_collector',
    category: 'machine',
    outputCount: 1,
    ingredients: [
      { itemId: 'glimmer_bar', count: 2 },
      { itemId: 'gold_bar', count: 2 },
      { itemId: 'hardwood', count: 20 },
    ],
  },
  {
    id: 'winter_brazier',
    nameKey: 'craftables.winter_brazier',
    descKey: 'craftableDesc.winter_brazier',
    category: 'machine',
    outputCount: 1,
    ingredients: [
      { itemId: 'glimmer_bar', count: 1 },
      { itemId: 'stone', count: 10 },
      { itemId: 'coal', count: 5 },
    ],
  },
  {
    id: 'rich_compost',
    nameKey: 'craftables.rich_compost',
    descKey: 'craftableDesc.rich_compost',
    category: 'decor',
    outputCount: 4,
    ingredients: [
      { itemId: 'fiber', count: 5 },
      { itemId: 'coal', count: 2 },
      { itemId: 'quartz_crystal', count: 1 },
    ],
  },
  {
    id: 'lantern',
    nameKey: 'craftables.lantern',
    descKey: 'craftableDesc.lantern',
    category: 'decor',
    outputCount: 1,
    ingredients: [
      { itemId: 'wood', count: 8 },
      { itemId: 'coal', count: 1 },
    ],
  },
  {
    id: 'firefly_jar',
    nameKey: 'craftables.firefly_jar',
    descKey: 'craftableDesc.firefly_jar',
    category: 'decor',
    outputCount: 1,
    ingredients: [
      { itemId: 'dusk_firefly', count: 2 },
      { itemId: 'wood', count: 4 },
      { itemId: 'stone', count: 2 },
    ],
  },
  {
    id: 'fence',
    nameKey: 'craftables.fence',
    descKey: 'craftableDesc.fence',
    category: 'decor',
    outputCount: 1,
    ingredients: [{ itemId: 'wood', count: 2 }],
  },
  {
    id: 'path_stone',
    nameKey: 'craftables.path_stone',
    descKey: 'craftableDesc.path_stone',
    category: 'decor',
    outputCount: 1,
    ingredients: [{ itemId: 'stone', count: 2 }],
  },
  {
    id: 'path_wood',
    nameKey: 'craftables.path_wood',
    descKey: 'craftableDesc.path_wood',
    category: 'decor',
    outputCount: 1,
    ingredients: [{ itemId: 'wood', count: 2 }],
  },
  {
    id: 'chest',
    nameKey: 'craftables.chest',
    descKey: 'craftableDesc.chest',
    category: 'storage',
    outputCount: 1,
    ingredients: [{ itemId: 'wood', count: 25 }],
  },
  {
    id: 'planter',
    nameKey: 'craftables.planter',
    descKey: 'craftableDesc.planter',
    category: 'decor',
    outputCount: 1,
    ingredients: [
      { itemId: 'wood', count: 8 },
      { itemId: 'stone', count: 2 },
    ],
  },
  {
    id: 'scarecrow',
    nameKey: 'craftables.scarecrow',
    descKey: 'craftableDesc.scarecrow',
    category: 'decor',
    outputCount: 1,
    ingredients: [
      { itemId: 'wood', count: 15 },
      { itemId: 'fiber', count: 10 },
      { itemId: 'coal', count: 2 },
    ],
  },
];

export const RECIPES_BY_ID: Record<CraftableId, CraftingRecipe> = Object.fromEntries(
  CRAFTING_RECIPES.map((r) => [r.id, r]),
) as Record<CraftableId, CraftingRecipe>;

export const FURNACE_DURATION_MINUTES = 240;
export const GLIMMER_FURNACE_DURATION_MINUTES = 300;
export const PRESERVE_JAR_DURATION_MINUTES = 480;
export const MAYO_MAKER_DURATION_MINUTES = 360;
export const CHEESE_PRESS_DURATION_MINUTES = 480;
export const LOOM_DURATION_MINUTES = 480;

export interface FurnaceRecipe {
  inputItemId: 'copper_ore' | 'gold_ore' | 'glimmer_crystal';
  inputCount: number;
  coalCount: number;
  outputItemId: 'copper_bar' | 'gold_bar' | 'glimmer_bar';
  outputCount: number;
  durationMinutes: number;
}

export const FURNACE_RECIPES: readonly FurnaceRecipe[] = [
  {
    inputItemId: 'copper_ore',
    inputCount: 3,
    coalCount: 1,
    outputItemId: 'copper_bar',
    outputCount: 1,
    durationMinutes: FURNACE_DURATION_MINUTES,
  },
  {
    inputItemId: 'gold_ore',
    inputCount: 3,
    coalCount: 1,
    outputItemId: 'gold_bar',
    outputCount: 1,
    durationMinutes: FURNACE_DURATION_MINUTES,
  },
  {
    inputItemId: 'glimmer_crystal',
    inputCount: 3,
    coalCount: 1,
    outputItemId: 'glimmer_bar',
    outputCount: 1,
    durationMinutes: GLIMMER_FURNACE_DURATION_MINUTES,
  },
];

export interface MayoRecipe {
  inputItemId: 'egg' | 'golden_egg';
  outputItemId: 'artisan_mayo' | 'golden_mayo';
  outputCount: number;
  durationMinutes: number;
}

export const MAYO_RECIPES: readonly MayoRecipe[] = [
  {
    inputItemId: 'egg',
    outputItemId: 'artisan_mayo',
    outputCount: 1,
    durationMinutes: MAYO_MAKER_DURATION_MINUTES,
  },
  {
    inputItemId: 'golden_egg',
    outputItemId: 'golden_mayo',
    outputCount: 1,
    durationMinutes: MAYO_MAKER_DURATION_MINUTES,
  },
];

export interface CheesePressRecipe {
  inputItemId: 'goat_milk';
  outputItemId: 'artisan_cheese';
  outputCount: number;
  durationMinutes: number;
}

export const CHEESE_PRESS_RECIPES: readonly CheesePressRecipe[] = [
  {
    inputItemId: 'goat_milk',
    outputItemId: 'artisan_cheese',
    outputCount: 1,
    durationMinutes: CHEESE_PRESS_DURATION_MINUTES,
  },
];

export interface LoomRecipe {
  inputItemId: 'wool';
  outputItemId: 'woven_cloth';
  outputCount: number;
  durationMinutes: number;
}

export const LOOM_RECIPES: readonly LoomRecipe[] = [
  {
    inputItemId: 'wool',
    outputItemId: 'woven_cloth',
    outputCount: 1,
    durationMinutes: LOOM_DURATION_MINUTES,
  },
];

export interface PreserveRecipeResult {
  outputItemId: 'artisan_jam' | 'strawberry_jam' | 'starlight_jam' | 'artisan_pickles';
  outputCount: number;
  durationMinutes: number;
}

const FRUIT_BERRY_PRESERVE_INPUTS = new Set<string>([
  'blueberry',
  'cranberry',
  'spring_berry',
  'sun_berry',
  'winter_holly',
]);

const PICKLE_PRESERVE_INPUTS = new Set<string>([
  'turnip',
  'potato',
  'tulip',
  'sweet_corn',
  'golden_wheat',
  'sweet_yam',
  'frost_radish',
  'snowdrop_herb',
  'wild_daffodil',
  'sweet_mint',
  'chanterelle',
  'wild_chestnut',
  'frost_truffle',
  'mooncap_mushroom',
  'star_dew_herb',
]);

export function resolvePreserveJarRecipe(itemId: string): PreserveRecipeResult | null {
  if (itemId === 'strawberry') {
    return {
      outputItemId: 'strawberry_jam',
      outputCount: 1,
      durationMinutes: PRESERVE_JAR_DURATION_MINUTES,
    };
  }
  if (itemId === 'starlight_root') {
    return {
      outputItemId: 'starlight_jam',
      outputCount: 1,
      durationMinutes: PRESERVE_JAR_DURATION_MINUTES,
    };
  }
  if (itemId === 'sunburst_melon') {
    return {
      outputItemId: 'artisan_jam',
      outputCount: 2,
      durationMinutes: PRESERVE_JAR_DURATION_MINUTES,
    };
  }
  if (itemId === 'golden_pumpkin') {
    return {
      outputItemId: 'artisan_pickles',
      outputCount: 2,
      durationMinutes: PRESERVE_JAR_DURATION_MINUTES,
    };
  }
  if (FRUIT_BERRY_PRESERVE_INPUTS.has(itemId)) {
    return {
      outputItemId: 'artisan_jam',
      outputCount: 1,
      durationMinutes: PRESERVE_JAR_DURATION_MINUTES,
    };
  }
  if (PICKLE_PRESERVE_INPUTS.has(itemId)) {
    return {
      outputItemId: 'artisan_pickles',
      outputCount: 1,
      durationMinutes: PRESERVE_JAR_DURATION_MINUTES,
    };
  }
  return null;
}

export interface WindmillRecipe {
  inputItemId: 'golden_wheat';
  outputs: readonly CraftingIngredient[];
}

export const WINDMILL_RECIPES: readonly WindmillRecipe[] = [
  {
    inputItemId: 'golden_wheat',
    outputs: [
      { itemId: 'artisan_flour', count: 1 },
      { itemId: 'hay', count: 1 },
    ],
  },
];

export interface SmithyUpgradeCost {
  targetTier: Exclude<ToolTier, 0>;
  barItemId: 'copper_bar' | 'gold_bar';
  barCount: number;
  goldCost: number;
}

export const SMITHY_UPGRADE_COSTS: readonly SmithyUpgradeCost[] = [
  { targetTier: 1, barItemId: 'copper_bar', barCount: 5, goldCost: 500 },
  { targetTier: 2, barItemId: 'gold_bar', barCount: 5, goldCost: 1200 },
];

export interface RestorationStageRequirement {
  stage: 1 | 2 | 3 | 4;
  titleKey: string;
  descKey: string;
  gold: number;
  items: readonly CraftingIngredient[];
}

export const RESTORATION_REQUIREMENTS: readonly RestorationStageRequirement[] = [
  {
    stage: 1,
    titleKey: 'restoration.stage1Title',
    descKey: 'restoration.stage1Desc',
    gold: 400,
    items: [
      { itemId: 'wood', count: 35 },
      { itemId: 'stone', count: 25 },
    ],
  },
  {
    stage: 2,
    titleKey: 'restoration.stage2Title',
    descKey: 'restoration.stage2Desc',
    gold: 800,
    items: [
      { itemId: 'wood', count: 50 },
      { itemId: 'stone', count: 25 },
      { itemId: 'copper_bar', count: 5 },
    ],
  },
  {
    stage: 3,
    titleKey: 'restoration.stage3Title',
    descKey: 'restoration.stage3Desc',
    gold: 1500,
    items: [
      { itemId: 'wood', count: 60 },
      { itemId: 'stone', count: 30 },
      { itemId: 'copper_bar', count: 6 },
      { itemId: 'gold_bar', count: 4 },
    ],
  },
  {
    stage: 4,
    titleKey: 'restoration.stage4Title',
    descKey: 'restoration.stage4Desc',
    gold: 0,
    items: [
      { itemId: 'strawberry_jam', count: 1 },
      { itemId: 'glimmer_sturgeon', count: 1 },
      { itemId: 'golden_egg', count: 1 },
      { itemId: 'starlight_root', count: 1 },
    ],
  },
];

export interface ChestColorTagSpec {
  id: string;
  hex: string;
  nameKey: string;
}

export const CHEST_COLOR_TAGS: readonly ChestColorTagSpec[] = [
  { id: 'cedar', hex: PALETTE.warmCedar, nameKey: 'chest.colors.cedar' },
  { id: 'terracotta', hex: PALETTE.roofTerracotta, nameKey: 'chest.colors.terracotta' },
  { id: 'sage', hex: PALETTE.springGrassMid, nameKey: 'chest.colors.sage' },
  { id: 'azure', hex: PALETTE.waterMid, nameKey: 'chest.colors.azure' },
  { id: 'ochre', hex: PALETTE.sunflowerGold, nameKey: 'chest.colors.ochre' },
  { id: 'violet', hex: PALETTE.duskViolet, nameKey: 'chest.colors.violet' },
];

export function resolveChestColorHex(colorTag?: string): string {
  return CHEST_COLOR_TAGS.find((c) => c.id === colorTag)?.hex ?? PALETTE.warmCedar;
}

export const MINA_SHOP_CONSTANTS = {
  honeyBunPrice: 80,
  berryTartPrice: 130,
  hayPrice: 30,
  artisanRodPrice: 600,
  newChickPrice: 400,
  sheepPrice: 900,
  goatPrice: 1100,
} as const;

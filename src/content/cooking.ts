import type { BuffKind } from '../sim/state';
import type { HeartEventId } from './heartEvents';

export type CookingRecipeId =
  | 'turnip_broth'
  | 'crispy_potato_cake'
  | 'herb_omelette'
  | 'corn_chowder'
  | 'roasted_brook_fish'
  | 'wild_berry_tea'
  | 'forager_flower_salad'
  | 'sunlit_berry_tart'
  | 'hearth_pumpkin_stew'
  | 'river_trout_medley'
  | 'windmill_honey_loaf'
  | 'blossom_nectar_tea'
  | 'golden_forge_feast'
  | 'twilight_koi_sashimi'
  | 'starlight_solstice_cake';

export interface CookingIngredient {
  readonly itemId: string;
  readonly count: number;
}

export interface CookingRecipe {
  readonly id: CookingRecipeId;
  readonly nameKey: string;
  readonly starter: boolean;
  readonly unlockEventId?: HeartEventId;
  readonly ingredients: readonly CookingIngredient[];
  readonly stamina: number;
  readonly buffKind: BuffKind;
  readonly buffPotency: number;
  readonly buffDurationMinutes: number;
  readonly sellPrice: number;
}

export const COOKING_RECIPES: readonly CookingRecipe[] = [
  {
    id: 'turnip_broth',
    nameKey: 'dishes.turnip_broth',
    starter: true,
    ingredients: [{ itemId: 'turnip', count: 1 }],
    stamina: 45,
    buffKind: 'speed',
    buffPotency: 0.2,
    buffDurationMinutes: 240,
    sellPrice: 75,
  },
  {
    id: 'crispy_potato_cake',
    nameKey: 'dishes.crispy_potato_cake',
    starter: true,
    ingredients: [
      { itemId: 'potato', count: 1 },
      { itemId: 'egg', count: 1 },
    ],
    stamina: 60,
    buffKind: 'stamina_saver',
    buffPotency: 1,
    buffDurationMinutes: 240,
    sellPrice: 145,
  },
  {
    id: 'herb_omelette',
    nameKey: 'dishes.herb_omelette',
    starter: true,
    ingredients: [
      { itemId: 'egg', count: 1 },
      { itemId: 'spring_berry', count: 1 },
    ],
    stamina: 55,
    buffKind: 'luck',
    buffPotency: 0.15,
    buffDurationMinutes: 240,
    sellPrice: 125,
  },
  {
    id: 'corn_chowder',
    nameKey: 'dishes.corn_chowder',
    starter: true,
    ingredients: [
      { itemId: 'sweet_corn', count: 1 },
      { itemId: 'artisan_flour', count: 1 },
    ],
    stamina: 75,
    buffKind: 'fishing',
    buffPotency: 0.08,
    buffDurationMinutes: 300,
    sellPrice: 225,
  },
  {
    id: 'roasted_brook_fish',
    nameKey: 'dishes.roasted_brook_fish',
    starter: true,
    ingredients: [{ itemId: 'brook_minnow', count: 1 }],
    stamina: 45,
    buffKind: 'stamina_saver',
    buffPotency: 1,
    buffDurationMinutes: 180,
    sellPrice: 65,
  },
  {
    id: 'wild_berry_tea',
    nameKey: 'dishes.wild_berry_tea',
    starter: true,
    ingredients: [{ itemId: 'spring_berry', count: 1 }],
    stamina: 35,
    buffKind: 'speed',
    buffPotency: 0.15,
    buffDurationMinutes: 180,
    sellPrice: 50,
  },
  {
    id: 'forager_flower_salad',
    nameKey: 'dishes.forager_flower_salad',
    starter: true,
    ingredients: [
      { itemId: 'wild_daffodil', count: 1 },
      { itemId: 'spring_berry', count: 1 },
    ],
    stamina: 55,
    buffKind: 'luck',
    buffPotency: 0.12,
    buffDurationMinutes: 240,
    sellPrice: 85,
  },
  {
    id: 'sunlit_berry_tart',
    nameKey: 'dishes.sunlit_berry_tart',
    starter: false,
    unlockEventId: 'mina_2',
    ingredients: [
      { itemId: 'strawberry', count: 1 },
      { itemId: 'artisan_flour', count: 1 },
    ],
    stamina: 80,
    buffKind: 'luck',
    buffPotency: 0.2,
    buffDurationMinutes: 360,
    sellPrice: 235,
  },
  {
    id: 'hearth_pumpkin_stew',
    nameKey: 'dishes.hearth_pumpkin_stew',
    starter: false,
    unlockEventId: 'bram_2',
    ingredients: [
      { itemId: 'golden_pumpkin', count: 1 },
      { itemId: 'sweet_yam', count: 1 },
    ],
    stamina: 95,
    buffKind: 'stamina_saver',
    buffPotency: 1,
    buffDurationMinutes: 360,
    sellPrice: 460,
  },
  {
    id: 'river_trout_medley',
    nameKey: 'dishes.river_trout_medley',
    starter: false,
    unlockEventId: 'sora_2',
    ingredients: [
      { itemId: 'rainbow_trout', count: 1 },
      { itemId: 'sweet_mint', count: 1 },
    ],
    stamina: 85,
    buffKind: 'fishing',
    buffPotency: 0.1,
    buffDurationMinutes: 360,
    sellPrice: 210,
  },
  {
    id: 'windmill_honey_loaf',
    nameKey: 'dishes.windmill_honey_loaf',
    starter: false,
    unlockEventId: 'oren_2',
    ingredients: [
      { itemId: 'artisan_flour', count: 1 },
      { itemId: 'egg', count: 1 },
    ],
    stamina: 85,
    buffKind: 'speed',
    buffPotency: 0.25,
    buffDurationMinutes: 360,
    sellPrice: 215,
  },
  {
    id: 'blossom_nectar_tea',
    nameKey: 'dishes.blossom_nectar_tea',
    starter: false,
    unlockEventId: 'mina_4',
    ingredients: [
      { itemId: 'tulip', count: 1 },
      { itemId: 'snowdrop_herb', count: 1 },
    ],
    stamina: 90,
    buffKind: 'luck',
    buffPotency: 0.25,
    buffDurationMinutes: 480,
    sellPrice: 285,
  },
  {
    id: 'golden_forge_feast',
    nameKey: 'dishes.golden_forge_feast',
    starter: false,
    unlockEventId: 'bram_4',
    ingredients: [
      { itemId: 'golden_pumpkin', count: 1 },
      { itemId: 'sunburst_melon', count: 1 },
      { itemId: 'artisan_mayo', count: 1 },
    ],
    stamina: 100,
    buffKind: 'stamina_saver',
    buffPotency: 1,
    buffDurationMinutes: 480,
    sellPrice: 720,
  },
  {
    id: 'twilight_koi_sashimi',
    nameKey: 'dishes.twilight_koi_sashimi',
    starter: false,
    unlockEventId: 'sora_4',
    ingredients: [
      { itemId: 'raindrop_koi', count: 1 },
      { itemId: 'frost_radish', count: 1 },
    ],
    stamina: 95,
    buffKind: 'fishing',
    buffPotency: 0.12,
    buffDurationMinutes: 480,
    sellPrice: 310,
  },
  {
    id: 'starlight_solstice_cake',
    nameKey: 'dishes.starlight_solstice_cake',
    starter: false,
    unlockEventId: 'oren_4',
    ingredients: [
      { itemId: 'starlight_root', count: 1 },
      { itemId: 'golden_egg', count: 1 },
      { itemId: 'artisan_flour', count: 1 },
    ],
    stamina: 100,
    buffKind: 'blessing',
    buffPotency: 0.25,
    buffDurationMinutes: 480,
    sellPrice: 690,
  },
];

export const COOKING_RECIPES_BY_ID: Record<CookingRecipeId, CookingRecipe> = Object.fromEntries(
  COOKING_RECIPES.map((recipe) => [recipe.id, recipe]),
) as Record<CookingRecipeId, CookingRecipe>;

export function getCookingRecipeById(recipeId: string): CookingRecipe | undefined {
  return (COOKING_RECIPES_BY_ID as Record<string, CookingRecipe | undefined>)[recipeId];
}

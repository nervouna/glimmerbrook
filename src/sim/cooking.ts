import { getCookingRecipeById } from '../content/cooking';
import { consumeTotalItem, countTotalItem } from './crafting';
import type { SimActionResult } from './events';
import { deliverDropToPlayer } from './inventory';
import type { WorldState } from './state';

export {
  BLESSING_STAR_CHANCE_BONUS,
  applyBuffFromItem,
  getBuffFishingBarBonus,
  getBuffMoveSpeedMultiplier,
  getBuffStaminaReduction,
  getBuffStarChanceBonus,
  pruneExpiredBuffs,
} from './buffs';

export function isRecipeUnlocked(world: WorldState, recipeId: string): boolean {
  const recipe = getCookingRecipeById(recipeId);
  if (!recipe) {
    return false;
  }
  return recipe.starter || world.unlockedRecipes.includes(recipe.id);
}

export function canCookRecipe(world: WorldState, recipeId: string): boolean {
  const recipe = getCookingRecipeById(recipeId);
  if (!recipe || !isRecipeUnlocked(world, recipe.id)) {
    return false;
  }
  return recipe.ingredients.every(
    (ing) => countTotalItem(world.player.inventory, ing.itemId) >= ing.count,
  );
}

export function cookRecipe(world: WorldState, recipeId: string): SimActionResult {
  const recipe = getCookingRecipeById(recipeId);
  if (!recipe) {
    return { changed: false, events: [] };
  }

  if (!isRecipeUnlocked(world, recipe.id)) {
    return { changed: false, events: [], toastKey: 'toasts.recipeLocked' };
  }

  if (!canCookRecipe(world, recipe.id)) {
    return { changed: false, events: [], toastKey: 'toasts.missingIngredients' };
  }

  for (const ing of recipe.ingredients) {
    consumeTotalItem(world.player.inventory, ing.itemId, ing.count);
  }

  const dropEvent = deliverDropToPlayer(
    world,
    world.player.x,
    world.player.y,
    recipe.id,
    1,
    0,
  );

  if (!world.cookedRecipes.includes(recipe.id)) {
    world.cookedRecipes.push(recipe.id);
  }

  return {
    changed: true,
    events: [
      dropEvent,
      {
        type: 'DISH_COOKED',
        recipeId: recipe.id,
        itemId: recipe.id,
      },
    ],
  };
}

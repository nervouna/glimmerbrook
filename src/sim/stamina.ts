import { getItemDef } from '../content/items';
import { getBuffStaminaReduction } from './buffs';
import type { ItemStack, WorldState } from './state';

export const TOOL_STAMINA_COST = 2;
export const STAMINA_LOW_RATIO = 0.25;
export const STAMINA_CRITICAL_RATIO = 0.1;
export const EXHAUSTION_OVERRIDE_WINDOW_MS = 4000;

export type StaminaWarningTier = 'normal' | 'low' | 'critical';

export function getStaminaWarningTier(stamina: number, maxStamina: number): StaminaWarningTier {
  if (maxStamina <= 0) {
    return 'normal';
  }
  const ratio = stamina / maxStamina;
  if (ratio <= STAMINA_CRITICAL_RATIO) {
    return 'critical';
  }
  if (ratio <= STAMINA_LOW_RATIO) {
    return 'low';
  }
  return 'normal';
}

export function getCrossedStaminaWarning(
  prevStamina: number,
  nextStamina: number,
  maxStamina: number,
): 'low' | 'critical' | null {
  if (maxStamina <= 0 || nextStamina >= prevStamina || nextStamina <= 0) {
    return null;
  }
  const prevRatio = prevStamina / maxStamina;
  const nextRatio = nextStamina / maxStamina;
  if (prevRatio > STAMINA_CRITICAL_RATIO && nextRatio <= STAMINA_CRITICAL_RATIO) {
    return 'critical';
  }
  if (prevRatio > STAMINA_LOW_RATIO && nextRatio <= STAMINA_LOW_RATIO) {
    return 'low';
  }
  return null;
}

export function getEffectiveToolStaminaCost(world: WorldState, baseCost: number): number {
  if (baseCost <= 0) {
    return 0;
  }
  return Math.max(1, baseCost - getBuffStaminaReduction(world));
}

export function findBestHotbarEdible(
  hotbar: ReadonlyArray<ItemStack | null>,
): { slotIndex: number; itemId: string; staminaGain: number } | null {
  const lastIndex = Math.min(8, hotbar.length - 1);
  for (let slotIndex = 0; slotIndex <= lastIndex; slotIndex += 1) {
    const stack = hotbar[slotIndex];
    if (!stack || stack.count <= 0) {
      continue;
    }
    const def = getItemDef(stack.itemId);
    if (typeof def?.edibleStamina === 'number' && def.edibleStamina > 0) {
      return {
        slotIndex,
        itemId: stack.itemId,
        staminaGain: def.edibleStamina,
      };
    }
  }
  return null;
}

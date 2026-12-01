import { getItemDef } from '../content/items';
import type { SimEvent } from './events';
import type { ActiveBuff, WorldState } from './state';

export const BLESSING_STAR_CHANCE_BONUS = 0.2;

export function pruneExpiredBuffs(world: WorldState): boolean {
  const before = world.activeBuffs.length;
  if (before === 0) {
    return false;
  }
  world.activeBuffs = world.activeBuffs.filter(
    (buff) => buff.expiresAtTotalMinutes > world.calendar.totalMinutes,
  );
  return world.activeBuffs.length !== before;
}

export function applyBuffFromItem(world: WorldState, itemId: string): SimEvent | null {
  const def = getItemDef(itemId);
  if (
    !def ||
    !def.buffKind ||
    typeof def.buffPotency !== 'number' ||
    typeof def.buffDurationMinutes !== 'number' ||
    def.buffDurationMinutes <= 0
  ) {
    return null;
  }

  const expiresAtTotalMinutes = world.calendar.totalMinutes + def.buffDurationMinutes;
  const existing = world.activeBuffs.find((buff) => buff.kind === def.buffKind);
  if (existing) {
    existing.sourceItemId = itemId;
    existing.potency = def.buffPotency;
    existing.expiresAtTotalMinutes = expiresAtTotalMinutes;
  } else {
    const nextBuff: ActiveBuff = {
      kind: def.buffKind,
      sourceItemId: itemId,
      potency: def.buffPotency,
      expiresAtTotalMinutes,
    };
    world.activeBuffs.push(nextBuff);
  }

  return {
    type: 'BUFF_APPLIED',
    kind: def.buffKind,
    sourceItemId: itemId,
    expiresAtTotalMinutes,
  };
}

export function getBuffMoveSpeedMultiplier(world: WorldState): number {
  let maxBonus = 0;
  for (const buff of world.activeBuffs) {
    if (buff.expiresAtTotalMinutes <= world.calendar.totalMinutes) {
      continue;
    }
    if (buff.kind === 'speed' || buff.kind === 'blessing') {
      if (buff.potency > maxBonus) {
        maxBonus = buff.potency;
      }
    }
  }
  return 1 + maxBonus;
}

export function getBuffStarChanceBonus(world: WorldState): number {
  let maxBonus = 0;
  for (const buff of world.activeBuffs) {
    if (buff.expiresAtTotalMinutes <= world.calendar.totalMinutes) {
      continue;
    }
    if (buff.kind === 'luck' && buff.potency > maxBonus) {
      maxBonus = buff.potency;
    } else if (buff.kind === 'blessing' && BLESSING_STAR_CHANCE_BONUS > maxBonus) {
      maxBonus = BLESSING_STAR_CHANCE_BONUS;
    }
  }
  return maxBonus;
}

export function getBuffFishingBarBonus(world: WorldState): number {
  let maxBonus = 0;
  for (const buff of world.activeBuffs) {
    if (buff.expiresAtTotalMinutes <= world.calendar.totalMinutes) {
      continue;
    }
    if (buff.kind === 'fishing' && buff.potency > maxBonus) {
      maxBonus = buff.potency;
    }
  }
  return maxBonus;
}

export function getBuffStaminaReduction(world: WorldState): number {
  let maxReduction = 0;
  for (const buff of world.activeBuffs) {
    if (buff.expiresAtTotalMinutes <= world.calendar.totalMinutes) {
      continue;
    }
    if (buff.kind === 'stamina_saver' && buff.potency > maxReduction) {
      maxReduction = buff.potency;
    }
  }
  return maxReduction;
}

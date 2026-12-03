import { getItemDef } from '../content/items';
import type { SimEvent } from './events';
import type { ActiveBuff, BuffKind, WorldState } from './state';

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

export function applyTimedBuff(
  world: WorldState,
  kind: BuffKind,
  sourceItemId: string,
  potency: number,
  durationMinutes: number,
  options: { preserveHigherPotency?: boolean } = {},
): SimEvent | null {
  if (durationMinutes <= 0 || !Number.isFinite(potency) || potency < 0) {
    return null;
  }

  const expiresAtTotalMinutes = world.calendar.totalMinutes + durationMinutes;
  const existing = world.activeBuffs.find((buff) => buff.kind === kind);
  if (existing) {
    const keepExisting =
      options.preserveHigherPotency === true &&
      existing.expiresAtTotalMinutes > world.calendar.totalMinutes &&
      existing.potency > potency;
    if (keepExisting) {
      existing.expiresAtTotalMinutes = Math.max(
        existing.expiresAtTotalMinutes,
        expiresAtTotalMinutes,
      );
    } else {
      existing.sourceItemId = sourceItemId;
      existing.potency = potency;
      existing.expiresAtTotalMinutes = expiresAtTotalMinutes;
    }
  } else {
    const nextBuff: ActiveBuff = {
      kind,
      sourceItemId,
      potency,
      expiresAtTotalMinutes,
    };
    world.activeBuffs.push(nextBuff);
  }

  return {
    type: 'BUFF_APPLIED',
    kind,
    sourceItemId: existing?.sourceItemId ?? sourceItemId,
    expiresAtTotalMinutes: existing?.expiresAtTotalMinutes ?? expiresAtTotalMinutes,
  };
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

  return applyTimedBuff(
    world,
    def.buffKind,
    itemId,
    def.buffPotency,
    def.buffDurationMinutes,
  );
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

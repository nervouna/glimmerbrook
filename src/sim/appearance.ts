import { APPEARANCE_CHOICES, type Appearance } from '../content/appearance';
import { GUEST_IDS } from '../content/guests';
import type { SimActionResult } from './events';
import type { WorldState } from './state';

export function hasGuestBond(world: WorldState): boolean {
  return GUEST_IDS.some(id => world.guests.records[id]?.trust === 3);
}

export function canWear(world: WorldState, value: unknown): value is Appearance {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (Object.getPrototypeOf(value) !== Object.prototype) return false;
  if (Object.keys(value).length !== Object.keys(APPEARANCE_CHOICES).length) return false;
  const look = value as Appearance;
  for (const [key, choices] of Object.entries(APPEARANCE_CHOICES)) {
    if (!Object.hasOwn(value, key) || !choices.some(id => id === look[key as keyof Appearance])) return false;
  }
  if (look.hat === 'songbird' && !hasGuestBond(world)) return false;
  return look.outfit !== 'harvest' || world.totalCropsHarvested > 0;
}

export function applyAppearance(world: WorldState, value: unknown): SimActionResult {
  if (!canWear(world, value)) return { changed: false, events: [] };
  const current = world.player.appearance;
  if (current.skin === value.skin && current.hair === value.hair && current.tint === value.tint &&
      current.hat === value.hat && current.outfit === value.outfit) {
    return { changed: false, events: [] };
  }
  world.player.appearance = { ...value };
  return {
    changed: true,
    events: [{ type: 'APPEARANCE_CHANGED', totalMinutes: world.calendar.totalMinutes }],
  };
}

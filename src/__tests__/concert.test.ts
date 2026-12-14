import { expect, it } from 'vitest';
import { setupGuestGarden } from '../game/guestPreset';
import { ConcertRenderer } from '../render/ConcertRenderer';
import { composeGarden } from '../sim/gardenScore';
import { createInitialWorldState } from '../sim/grid';
import { createCalendarState } from '../sim/time';

it('batches the farm pulse, anchors guest replies, settles in reduced motion and clears on stop', () => {
  const world = createInitialWorldState();
  world.calendar = createCalendarState(1, 'spring', 6, 1170);
  setupGuestGarden(world);
  const { sites, score } = composeGarden(world);
  const performance = new ConcertRenderer();
  const draft = { ...score, voice: 'hare' as const };
  const update = (step: number, phase: number, reduced: boolean) => {
    performance.update({ sites, draft }, { step, phase }, 'spring', reduced, Math.PI / 4);
    return performance.lights.instanceMatrix.array.slice();
  };
  const still = update(0, 0.1, true);
  expect(performance.lights.count).toBeGreaterThan(0);
  expect(update(0, 0.7, true)).toEqual(still);
  expect(update(1, 0.1, true)).not.toEqual(still);
  expect(update(1, 0.1, false)).not.toEqual(update(1, 0.8, false));
  update(5, 0.4, false);
  expect(performance.reply(world.guests.today.find((visit) => visit.id === 'hare')!)).toBeGreaterThan(0);
  update(16, 0.4, false);
  expect(performance.lights.count).toBeLessThanOrEqual(performance.lights.instanceMatrix.count);
  performance.update(null, null, 'spring', false, 0);
  expect(performance.lights.visible).toBe(false);
  expect(performance.reply(world.guests.today[0]!)).toBe(0);
  performance.dispose();
});

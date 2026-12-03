import { pruneExpiredBuffs } from './buffs';
import {
  AFTERNOON_DIG_SPOT_MINUTE,
  NIGHT_FORAGE_MINUTE,
  refreshTimedWorldDiscoveries,
} from './curios';
import type { SimActionResult } from './events';
import { syncNpcsToScheduleImmediate } from './npc';
import type { WorldState } from './state';
import {
  REST_BENCH_ADVANCE_MINUTES,
  REST_BENCH_MAX_MINUTE,
  REST_BENCH_STAMINA_RECOVERY,
  createCalendarState,
} from './time';

export { REST_BENCH_ADVANCE_MINUTES, REST_BENCH_MAX_MINUTE, REST_BENCH_STAMINA_RECOVERY };

export function restOnBench(
  world: WorldState,
  advanceMinutes = REST_BENCH_ADVANCE_MINUTES,
): SimActionResult {
  const { year, season, day, minuteOfDay } = world.calendar;
  if (minuteOfDay >= REST_BENCH_MAX_MINUTE) {
    return { changed: false, events: [], toastKey: 'toasts.tooLateToRest' };
  }

  const requestedDelta = Math.max(10, Math.round(advanceMinutes));
  const targetMinute = Math.min(REST_BENCH_MAX_MINUTE, minuteOfDay + requestedDelta);
  const actualDeltaMinutes = targetMinute - minuteOfDay;
  if (actualDeltaMinutes <= 0) {
    return { changed: false, events: [], toastKey: 'toasts.tooLateToRest' };
  }

  world.calendar = createCalendarState(year, season, day, targetMinute);
  pruneExpiredBuffs(world);
  syncNpcsToScheduleImmediate(world);
  const crossedSpawnThreshold =
    (minuteOfDay < AFTERNOON_DIG_SPOT_MINUTE && targetMinute >= AFTERNOON_DIG_SPOT_MINUTE) ||
    (minuteOfDay < NIGHT_FORAGE_MINUTE && targetMinute >= NIGHT_FORAGE_MINUTE);
  const discoveryEvents = crossedSpawnThreshold ? refreshTimedWorldDiscoveries(world) : [];

  const desiredGain = Math.round(
    REST_BENCH_STAMINA_RECOVERY * (actualDeltaMinutes / REST_BENCH_ADVANCE_MINUTES),
  );
  const prevStamina = world.player.stamina;
  const nextStamina = Math.min(world.player.maxStamina, prevStamina + desiredGain);
  world.player.stamina = nextStamina;
  const actualStaminaGain = nextStamina - prevStamina;

  return {
    changed: true,
    events: [
      {
        type: 'PLAYER_RESTED',
        zone: world.activeZone,
        minutesAdvanced: actualDeltaMinutes,
        staminaRestored: actualStaminaGain,
      },
      ...discoveryEvents,
    ],
    toastKey: 'toasts.restedOnBench',
  };
}

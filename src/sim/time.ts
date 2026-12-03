import type { SimEvent } from './events';
import { createRng, hashSeed } from './rng';
import type { CalendarState, Season, Weather } from './state';

export const DAYS_PER_SEASON = 14;
export const SEASONS_PER_YEAR = 4;
export const DAYS_PER_YEAR = DAYS_PER_SEASON * SEASONS_PER_YEAR;
export const MINUTES_PER_DAY = 1440;
export const DAY_START_MINUTE = 360;
export const DAY_END_MINUTE = 1440;
export const LATE_NIGHT_WARN_MINUTE = 1320;
export const LATE_NIGHT_URGENT_MINUTE = 1410;
export const EARLY_SLEEP_CONFIRM_CUTOFF_MINUTE = 720;
export const REST_BENCH_ADVANCE_MINUTES = 120;
export const REST_BENCH_STAMINA_RECOVERY = 20;
export const REST_BENCH_MAX_MINUTE = 1410;
export const GAME_MINUTES_PER_STEP = 10;
export const REAL_SECONDS_PER_10_GAME_MINUTES = 4.5;

export function shouldConfirmBedSleep(minuteOfDay: number): boolean {
  return minuteOfDay < EARLY_SLEEP_CONFIRM_CUTOFF_MINUTE;
}

export type LateNightWarningLevel = 'warn' | 'urgent';

export function getCrossedLateNightWarning(
  prevMinuteOfDay: number,
  nextMinuteOfDay: number,
): LateNightWarningLevel | null {
  if (
    prevMinuteOfDay < LATE_NIGHT_URGENT_MINUTE &&
    nextMinuteOfDay >= LATE_NIGHT_URGENT_MINUTE &&
    nextMinuteOfDay < DAY_END_MINUTE
  ) {
    return 'urgent';
  }
  if (
    prevMinuteOfDay < LATE_NIGHT_WARN_MINUTE &&
    nextMinuteOfDay >= LATE_NIGHT_WARN_MINUTE &&
    nextMinuteOfDay < DAY_END_MINUTE
  ) {
    return 'warn';
  }
  return null;
}

export const SEASON_ORDER: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];

export function getSeasonIndex(season: Season): number {
  return SEASON_ORDER.indexOf(season);
}

export function computeTotalDay(year: number, season: Season, day: number): number {
  const seasonIndex = getSeasonIndex(season);
  return ((year - 1) * SEASONS_PER_YEAR + seasonIndex) * DAYS_PER_SEASON + day;
}

export function computeTotalMinutes(
  year: number,
  season: Season,
  day: number,
  minuteOfDay: number,
): number {
  const seasonIndex = getSeasonIndex(season);
  return (((year - 1) * SEASONS_PER_YEAR + seasonIndex) * DAYS_PER_SEASON + (day - 1)) * MINUTES_PER_DAY + minuteOfDay;
}

export function createCalendarState(
  year: number,
  season: Season,
  day: number,
  minuteOfDay: number,
): CalendarState {
  return {
    year,
    season,
    day,
    minuteOfDay,
    totalDay: computeTotalDay(year, season, day),
    totalMinutes: computeTotalMinutes(year, season, day, minuteOfDay),
  };
}

export interface ClockAdvanceResult {
  calendar: CalendarState;
  passedOut: boolean;
  events: SimEvent[];
}

export function advanceClock(
  calendar: CalendarState,
  deltaRealSeconds: number,
  paused = false,
): ClockAdvanceResult {
  if (paused || deltaRealSeconds <= 0 || calendar.minuteOfDay >= DAY_END_MINUTE) {
    return {
      calendar,
      passedOut: calendar.minuteOfDay >= DAY_END_MINUTE,
      events: [],
    };
  }

  const deltaGameMinutes = (deltaRealSeconds / REAL_SECONDS_PER_10_GAME_MINUTES) * GAME_MINUTES_PER_STEP;
  const rawMinute = calendar.minuteOfDay + deltaGameMinutes;
  const clampedMinute = Math.min(DAY_END_MINUTE, rawMinute);
  const passedOut = clampedMinute >= DAY_END_MINUTE;

  const updated = createCalendarState(
    calendar.year,
    calendar.season,
    calendar.day,
    clampedMinute,
  );

  return {
    calendar: updated,
    passedOut,
    events: [],
  };
}

export function advanceToNextDay(calendar: CalendarState): CalendarState {
  let nextYear = calendar.year;
  let nextSeasonIndex = getSeasonIndex(calendar.season);
  let nextDay = calendar.day + 1;

  if (nextDay > DAYS_PER_SEASON) {
    nextDay = 1;
    nextSeasonIndex += 1;
    if (nextSeasonIndex >= SEASONS_PER_YEAR) {
      nextSeasonIndex = 0;
      nextYear += 1;
    }
  }

  const nextSeason = SEASON_ORDER[nextSeasonIndex] ?? 'spring';
  return createCalendarState(nextYear, nextSeason, nextDay, DAY_START_MINUTE);
}

export function formatClock(minuteOfDay: number): string {
  const clamped = Math.max(0, Math.min(MINUTES_PER_DAY, Math.floor(minuteOfDay)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

interface WeatherWeights {
  sunny: number;
  breezy: number;
}

const SEASONAL_WEATHER_WEIGHTS: Record<Season, WeatherWeights> = {
  spring: { sunny: 0.56, breezy: 0.24 },
  summer: { sunny: 0.68, breezy: 0.18 },
  autumn: { sunny: 0.46, breezy: 0.34 },
  winter: { sunny: 0.44, breezy: 0.28 },
};

export function forecastWeather(seed: number, totalDay: number, season: Season): Weather {
  if (totalDay === 1 && season === 'spring') {
    return 'sunny';
  }
  const dayInSeason = ((totalDay - 1) % DAYS_PER_SEASON) + 1;
  if (dayInSeason === DAYS_PER_SEASON) {
    return 'sunny';
  }

  const rng = createRng(hashSeed(seed, totalDay, getSeasonIndex(season), 0x57454154));
  const weights = SEASONAL_WEATHER_WEIGHTS[season];
  const roll = rng.next();
  if (roll < weights.sunny) {
    return 'sunny';
  }
  if (roll < weights.sunny + weights.breezy) {
    return 'breezy';
  }
  return 'rainy';
}

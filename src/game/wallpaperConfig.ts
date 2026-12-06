import { FESTIVAL_DAY } from '../content/festivals';
import { DEFAULT_CAMERA_WORLD_HEIGHT, DEFAULT_LOGICAL_HEIGHT } from '../render/CameraRig';
import type { CalendarState, Season, Weather } from '../sim/state';
import { DAYS_PER_SEASON, MINUTES_PER_DAY } from '../sim/time';
import { parseQAQueryParams } from './qaConfig';

export const WALLPAPER_DEFAULT_WORLD_HEIGHT = 24;
export const WALLPAPER_MIN_WORLD_HEIGHT = 12;
export const WALLPAPER_MAX_WORLD_HEIGHT = 40;
export const WALLPAPER_DEFAULT_FPS = 30;
export const WALLPAPER_MIN_FPS = 5;
export const WALLPAPER_MAX_FPS = 60;
export const MAX_SIM_DT_SEC = 0.05;
export const WALLPAPER_FOCUS = { x: 14.5, y: 0.45, z: 12.5 } as const;

export type WallpaperSeasonMode = Season | 'auto';
export type WallpaperWeatherMode = Weather | 'auto';
export type WallpaperClockMode = { kind: 'real' } | { kind: 'fixed'; minuteOfDay: number };

export interface WallpaperConfig {
  worldHeight: number;
  logicalHeight: number;
  fps: number;
  season: WallpaperSeasonMode;
  weather: WallpaperWeatherMode;
  clock: WallpaperClockMode;
  drift: boolean;
}

export interface WallpaperScene {
  season: Season;
  day: number;
  minuteOfDay: number;
  weather: Weather;
}

const SEASONS = new Set<Season>(['spring', 'summer', 'autumn', 'winter']);
const WEATHERS = new Set<Weather>(['sunny', 'breezy', 'rainy']);

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function parseClock(raw: string | null): WallpaperClockMode {
  if (!raw || raw === 'real') {
    return { kind: 'real' };
  }
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw);
  if (!match) {
    return { kind: 'real' };
  }
  const hours = Number.parseInt(match[1]!, 10);
  const minutes = Number.parseInt(match[2]!, 10);
  if (hours > 23 || minutes > 59) {
    return { kind: 'real' };
  }
  return { kind: 'fixed', minuteOfDay: hours * 60 + minutes };
}

export function logicalHeightForWorldHeight(worldHeight: number): number {
  return Math.round((DEFAULT_LOGICAL_HEIGHT * worldHeight) / DEFAULT_CAMERA_WORLD_HEIGHT);
}

export function parseWallpaperParams(search: string): WallpaperConfig | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const flag = params.get('wallpaper');
  if (flag !== '1' && flag !== 'true') {
    return null;
  }

  const zoomRaw = Number.parseFloat(params.get('zoom') ?? '');
  const worldHeight = Number.isFinite(zoomRaw)
    ? clamp(zoomRaw, WALLPAPER_MIN_WORLD_HEIGHT, WALLPAPER_MAX_WORLD_HEIGHT)
    : WALLPAPER_DEFAULT_WORLD_HEIGHT;

  const fpsRaw = Number.parseInt(params.get('fps') ?? '', 10);
  const fps = Number.isFinite(fpsRaw)
    ? clamp(fpsRaw, WALLPAPER_MIN_FPS, WALLPAPER_MAX_FPS)
    : WALLPAPER_DEFAULT_FPS;

  const seasonRaw = params.get('season');
  const season: WallpaperSeasonMode =
    seasonRaw && SEASONS.has(seasonRaw as Season) ? (seasonRaw as Season) : 'auto';

  const weatherRaw = params.get('weather');
  const weather: WallpaperWeatherMode =
    weatherRaw && WEATHERS.has(weatherRaw as Weather) ? (weatherRaw as Weather) : 'auto';

  const driftRaw = params.get('drift');

  return {
    worldHeight,
    logicalHeight: logicalHeightForWorldHeight(worldHeight),
    fps,
    season,
    weather,
    clock: parseClock(params.get('clock')),
    drift: driftRaw !== '0' && driftRaw !== 'false',
  };
}

export function resolveWallpaperConfig(search: string): WallpaperConfig | null {
  return parseQAQueryParams(search).enabled ? null : parseWallpaperParams(search);
}

export function seasonForDate(date: Date): Season {
  const month = date.getMonth();
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  if (month >= 8 && month <= 10) return 'autumn';
  return 'winter';
}

export function dayForDate(date: Date): number {
  const nonFestivalDays = DAYS_PER_SEASON - 1;
  const day = 1 + ((date.getDate() - 1) % nonFestivalDays);
  return day >= FESTIVAL_DAY ? day + 1 : day;
}

function hashDateKey(date: Date): number {
  const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function weatherForDate(date: Date): Weather {
  const roll = hashDateKey(date) % 100;
  if (roll < 20) return 'rainy';
  if (roll < 50) return 'breezy';
  return 'sunny';
}

export function resolveWallpaperScene(config: WallpaperConfig, now: Date): WallpaperScene {
  return {
    season: config.season === 'auto' ? seasonForDate(now) : config.season,
    day: dayForDate(now),
    minuteOfDay:
      config.clock.kind === 'fixed'
        ? config.clock.minuteOfDay
        : now.getHours() * 60 + now.getMinutes(),
    weather: config.weather === 'auto' ? weatherForDate(now) : config.weather,
  };
}

export function advanceWallpaperCalendar(
  current: CalendarState,
  next: WallpaperScene,
): CalendarState {
  const dayChanged = next.day !== current.day;
  const totalDay = dayChanged ? current.totalDay + 1 : current.totalDay;
  const minuteDelta = dayChanged
    ? MINUTES_PER_DAY - current.minuteOfDay + next.minuteOfDay
    : Math.max(0, next.minuteOfDay - current.minuteOfDay);

  return {
    year: current.year,
    season: next.season,
    day: next.day,
    minuteOfDay: next.minuteOfDay,
    totalDay,
    totalMinutes: current.totalMinutes + minuteDelta,
  };
}

export function computeWallpaperFrameDelta(
  rawDeltaSec: number,
  fps: number,
): { simDt: number; renderDt: number } {
  const clampedRaw = Math.max(0, rawDeltaSec);
  const maxRenderDt = Math.max(MAX_SIM_DT_SEC, 2 / Math.max(1, fps));
  return {
    simDt: Math.min(MAX_SIM_DT_SEC, clampedRaw),
    renderDt: Math.min(maxRenderDt, clampedRaw),
  };
}

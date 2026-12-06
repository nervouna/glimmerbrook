import { describe, expect, it } from 'vitest';
import { FESTIVAL_DAY } from '../content/festivals';
import {
  MAX_SIM_DT_SEC,
  WALLPAPER_DEFAULT_FPS,
  WALLPAPER_DEFAULT_WORLD_HEIGHT,
  WALLPAPER_MAX_WORLD_HEIGHT,
  advanceWallpaperCalendar,
  computeWallpaperFrameDelta,
  dayForDate,
  logicalHeightForWorldHeight,
  parseWallpaperParams,
  resolveWallpaperConfig,
  resolveWallpaperScene,
  seasonForDate,
  weatherForDate,
} from '../game/wallpaperConfig';
import { DEFAULT_CAMERA_WORLD_HEIGHT, DEFAULT_LOGICAL_HEIGHT } from '../render/CameraRig';
import { createCalendarState } from '../sim/time';

describe('wallpaper mode URL parsing', () => {
  it('stays off unless ?wallpaper=1 is present', () => {
    expect(parseWallpaperParams('')).toBeNull();
    expect(parseWallpaperParams('?wallpaper=0')).toBeNull();
    expect(parseWallpaperParams('?zoom=20')).toBeNull();
  });

  it('applies defaults that keep gameplay texel density', () => {
    const config = parseWallpaperParams('?wallpaper=1');
    expect(config).toEqual({
      worldHeight: WALLPAPER_DEFAULT_WORLD_HEIGHT,
      logicalHeight: logicalHeightForWorldHeight(WALLPAPER_DEFAULT_WORLD_HEIGHT),
      fps: WALLPAPER_DEFAULT_FPS,
      season: 'auto',
      weather: 'auto',
      clock: { kind: 'real' },
      drift: true,
    });
    expect(logicalHeightForWorldHeight(DEFAULT_CAMERA_WORLD_HEIGHT)).toBe(DEFAULT_LOGICAL_HEIGHT);
  });

  it('clamps zoom and fps and parses explicit overrides', () => {
    const config = parseWallpaperParams(
      '?wallpaper=true&zoom=99&fps=500&season=autumn&weather=rainy&clock=21:45&drift=0',
    );
    expect(config?.worldHeight).toBe(WALLPAPER_MAX_WORLD_HEIGHT);
    expect(config?.fps).toBe(60);
    expect(config?.season).toBe('autumn');
    expect(config?.weather).toBe('rainy');
    expect(config?.clock).toEqual({ kind: 'fixed', minuteOfDay: 21 * 60 + 45 });
    expect(config?.drift).toBe(false);
  });

  it('falls back to the real clock for malformed clock values', () => {
    expect(parseWallpaperParams('?wallpaper=1&clock=25:00')?.clock).toEqual({ kind: 'real' });
    expect(parseWallpaperParams('?wallpaper=1&clock=noon')?.clock).toEqual({ kind: 'real' });
  });

  it('lets the QA harness take precedence over wallpaper mode', () => {
    expect(resolveWallpaperConfig('?qa=1&wallpaper=1')).toBeNull();
    expect(resolveWallpaperConfig('?wallpaper=1')).not.toBeNull();
  });
});

describe('wallpaper real-world calendar mapping', () => {
  it('maps months to northern-hemisphere seasons', () => {
    expect(seasonForDate(new Date(2026, 0, 10))).toBe('winter');
    expect(seasonForDate(new Date(2026, 3, 10))).toBe('spring');
    expect(seasonForDate(new Date(2026, 6, 10))).toBe('summer');
    expect(seasonForDate(new Date(2026, 9, 10))).toBe('autumn');
    expect(seasonForDate(new Date(2026, 11, 6))).toBe('winter');
  });

  it('never lands on the festival day', () => {
    for (let dayOfMonth = 1; dayOfMonth <= 31; dayOfMonth += 1) {
      const day = dayForDate(new Date(2026, 4, dayOfMonth));
      expect(day).toBeGreaterThanOrEqual(1);
      expect(day).not.toBe(FESTIVAL_DAY);
    }
  });

  it('keeps weather stable within a day and varied across a season', () => {
    expect(weatherForDate(new Date(2026, 11, 6, 8))).toBe(weatherForDate(new Date(2026, 11, 6, 23)));
    const seen = new Set<string>();
    for (let d = 1; d <= 60; d += 1) {
      seen.add(weatherForDate(new Date(2026, 5, d)));
    }
    expect(seen.size).toBe(3);
  });

  it('resolves the scene from the local clock or a fixed override', () => {
    const now = new Date(2026, 11, 6, 22, 57);
    const live = resolveWallpaperScene(parseWallpaperParams('?wallpaper=1&weather=sunny')!, now);
    expect(live).toEqual({ season: 'winter', day: 6, minuteOfDay: 22 * 60 + 57, weather: 'sunny' });
    const fixed = resolveWallpaperScene(
      parseWallpaperParams('?wallpaper=1&clock=06:30&season=summer')!,
      now,
    );
    expect(fixed.minuteOfDay).toBe(390);
    expect(fixed.season).toBe('summer');
  });

  it('keeps totalDay and totalMinutes monotonic when the cyclic day wraps from 13 to 1', () => {
    const start = createCalendarState(2, 'spring', 13, 23 * 60 + 59);
    const wrapped = advanceWallpaperCalendar(start, {
      season: 'spring',
      day: 1,
      minuteOfDay: 0,
      weather: 'sunny',
    });
    expect(wrapped.day).toBe(1);
    expect(wrapped.minuteOfDay).toBe(0);
    expect(wrapped.totalDay).toBe(start.totalDay + 1);
    expect(wrapped.totalMinutes).toBe(start.totalMinutes + 1);

    const sameDayForward = advanceWallpaperCalendar(wrapped, {
      season: 'spring',
      day: 1,
      minuteOfDay: 45,
      weather: 'sunny',
    });
    expect(sameDayForward.totalDay).toBe(wrapped.totalDay);
    expect(sameDayForward.totalMinutes).toBe(wrapped.totalMinutes + 45);

    const sameDayDstBack = advanceWallpaperCalendar(sameDayForward, {
      season: 'spring',
      day: 1,
      minuteOfDay: 15,
      weather: 'sunny',
    });
    expect(sameDayDstBack.totalMinutes).toBe(sameDayForward.totalMinutes);
  });

  it('preserves elapsed render time at low wallpaper FPS while clamping simulation dt', () => {
    const lowFps = computeWallpaperFrameDelta(0.2, 5);
    expect(lowFps.simDt).toBe(MAX_SIM_DT_SEC);
    expect(lowFps.renderDt).toBeCloseTo(0.2);

    const resumedAfterSleep = computeWallpaperFrameDelta(10, 5);
    expect(resumedAfterSleep.simDt).toBe(MAX_SIM_DT_SEC);
    expect(resumedAfterSleep.renderDt).toBeCloseTo(0.4);
  });
});

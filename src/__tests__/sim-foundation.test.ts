import { describe, expect, it } from 'vitest';
import {
  LIGHTING_KEYFRAMES,
  MASTER_PALETTE_32,
  PALETTE,
  SEASONAL_PRESETS,
  sampleLightingState,
} from '../content/palette';
import { HOMESTEAD_HEIGHT, HOMESTEAD_WIDTH, HOMESTEAD_ZONE } from '../content/zones/homestead';
import {
  computeAutoTileMask,
  createInitialWorldState,
  getTile,
  isInBounds,
  isWalkable,
  setTile,
} from '../sim/grid';
import { createRng } from '../sim/rng';
import type { Season } from '../sim/state';
import {
  DAY_END_MINUTE,
  DAY_START_MINUTE,
  DAYS_PER_SEASON,
  advanceClock,
  advanceToNextDay,
  computeTotalDay,
  computeTotalMinutes,
  forecastWeather,
  formatClock,
} from '../sim/time';

describe('palette & atmospheric lighting', () => {
  it('defines unique valid hex colors for the master palette', () => {
    expect(MASTER_PALETTE_32.length).toBeGreaterThanOrEqual(32);
    const unique = new Set(MASTER_PALETTE_32);
    expect(unique.size).toBe(MASTER_PALETTE_32.length);
    for (const hex of MASTER_PALETTE_32) {
      expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(PALETTE.creamPlaster).toBe('#efe4cf');
  });

  it('defines presets for all 4 seasons and 6 lighting keyframes', () => {
    expect(Object.keys(SEASONAL_PRESETS).sort()).toEqual(['autumn', 'spring', 'summer', 'winter']);
    expect(LIGHTING_KEYFRAMES.map((k) => k.minuteOfDay)).toEqual([
      360, 540, 720, 1020, 1170, 1290,
    ]);
  });

  it('samples continuous lighting without pure black outline ink', () => {
    const times = [360, 480, 720, 1020, 1170, 1290, 1440];
    const seasons: Season[] = ['spring', 'summer', 'autumn', 'winter'];
    for (const season of seasons) {
      for (const minute of times) {
        const sunny = sampleLightingState(minute, season, 'sunny');
        const rainy = sampleLightingState(minute, season, 'rainy');
        expect(sunny.outlineInkColor.toLowerCase()).not.toBe('#000000');
        expect(rainy.outlineInkColor.toLowerCase()).not.toBe('#000000');
        expect(rainy.sunIntensity).toBeLessThanOrEqual(sunny.sunIntensity);
      }
    }
    const noon = sampleLightingState(720, 'spring', 'sunny');
    const night = sampleLightingState(1290, 'spring', 'sunny');
    expect(night.lanternEmissiveIntensity).toBeGreaterThan(noon.lanternEmissiveIntensity);

    const dawnKf = LIGHTING_KEYFRAMES.find((k) => k.name === 'dawn')!;
    const goldenKf = LIGHTING_KEYFRAMES.find((k) => k.name === 'goldenHour')!;
    expect(dawnKf.sunElevationDeg).toBe(20);
    expect(dawnKf.sunIntensity).toBe(1.15);
    expect(goldenKf.sunElevationDeg).toBe(22);
    expect(goldenKf.sunIntensity).toBe(1.38);
    expect(goldenKf.shadowTint.toLowerCase()).toBe('#56487a');

    const dawnSample = sampleLightingState(390, 'spring', 'sunny');
    expect(dawnSample.sunElevationDeg).toBeGreaterThanOrEqual(20);
    expect(dawnSample.sunIntensity).toBeGreaterThanOrEqual(1.15);

    const goldenSample = sampleLightingState(1050, 'spring', 'breezy');
    expect(goldenSample.sunIntensity).toBeGreaterThan(1.1);
  });
});

describe('time & calendar monotonicity', () => {
  it('computes strictly monotonic totalDay and totalMinutes across days, seasons, and years', () => {
    expect(DAYS_PER_SEASON).toBe(14);
    expect(DAY_START_MINUTE).toBe(360);
    expect(DAY_END_MINUTE).toBe(1440);

    let prevDay = 0;
    let prevMinutes = -1;
    const seasons: Season[] = ['spring', 'summer', 'autumn', 'winter'];
    for (let year = 1; year <= 2; year += 1) {
      for (const season of seasons) {
        for (let day = 1; day <= DAYS_PER_SEASON; day += 1) {
          const totalDay = computeTotalDay(year, season, day);
          expect(totalDay).toBe(prevDay + 1);
          prevDay = totalDay;

          for (const minute of [DAY_START_MINUTE, 720, DAY_END_MINUTE]) {
            const totalMinutes = computeTotalMinutes(year, season, day, minute);
            expect(totalMinutes).toBeGreaterThan(prevMinutes);
            prevMinutes = totalMinutes;
          }
        }
      }
    }
  });

  it('advances clock at 10 in-game minutes per 4.5 real seconds and clamps at 24:00', () => {
    const world = createInitialWorldState(42);
    expect(formatClock(world.calendar.minuteOfDay)).toBe('06:30');

    const step = advanceClock(world.calendar, 4.5);
    expect(step.passedOut).toBe(false);
    expect(step.calendar.minuteOfDay).toBeCloseTo(400, 6);
    expect(step.calendar.totalMinutes).toBeCloseTo(400, 6);
    expect(formatClock(step.calendar.minuteOfDay)).toBe('06:40');

    const pausedStep = advanceClock(step.calendar, 65, true);
    expect(pausedStep.calendar.minuteOfDay).toBe(step.calendar.minuteOfDay);

    const late = advanceClock(step.calendar, 2000);
    expect(late.passedOut).toBe(true);
    expect(late.calendar.minuteOfDay).toBe(DAY_END_MINUTE);
    expect(formatClock(late.calendar.minuteOfDay)).toBe('24:00');

    const nextDay = advanceToNextDay(late.calendar);
    expect(nextDay.day).toBe(2);
    expect(nextDay.minuteOfDay).toBe(DAY_START_MINUTE);
    expect(nextDay.totalMinutes).toBeGreaterThan(late.calendar.totalMinutes);
  });

  it('rolls over season after day 14 and year after winter day 14', () => {
    const springEnd = {
      year: 1,
      season: 'spring' as Season,
      day: 14,
      minuteOfDay: DAY_END_MINUTE,
      totalDay: computeTotalDay(1, 'spring', 14),
      totalMinutes: computeTotalMinutes(1, 'spring', 14, DAY_END_MINUTE),
    };
    const summerStart = advanceToNextDay(springEnd);
    expect(summerStart.season).toBe('summer');
    expect(summerStart.day).toBe(1);
    expect(summerStart.year).toBe(1);
    expect(summerStart.totalMinutes).toBeGreaterThan(springEnd.totalMinutes);

    const winterEnd = {
      year: 1,
      season: 'winter' as Season,
      day: 14,
      minuteOfDay: DAY_END_MINUTE,
      totalDay: computeTotalDay(1, 'winter', 14),
      totalMinutes: computeTotalMinutes(1, 'winter', 14, DAY_END_MINUTE),
    };
    const year2Start = advanceToNextDay(winterEnd);
    expect(year2Start.year).toBe(2);
    expect(year2Start.season).toBe('spring');
    expect(year2Start.day).toBe(1);
    expect(year2Start.totalMinutes).toBeGreaterThan(winterEnd.totalMinutes);
  });
});

describe('deterministic RNG & weather forecasting', () => {
  it('produces reproducible sequences from Mulberry32 createRng', () => {
    const a = createRng(98765);
    const b = createRng(98765);
    const seqA = Array.from({ length: 12 }, () => a.next());
    const seqB = Array.from({ length: 12 }, () => b.next());
    expect(seqA).toEqual(seqB);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('forecasts deterministic weather across all 4 seasons', () => {
    const seasons: Season[] = ['spring', 'summer', 'autumn', 'winter'];
    expect(forecastWeather(123, 1, 'spring')).toBe('sunny');
    for (const season of seasons) {
      const seen = new Set<string>();
      for (let day = 1; day <= DAYS_PER_SEASON; day += 1) {
        const totalDay = computeTotalDay(1, season, day);
        const w1 = forecastWeather(123, totalDay, season);
        const w2 = forecastWeather(123, totalDay, season);
        expect(w1).toBe(w2);
        expect(['sunny', 'breezy', 'rainy']).toContain(w1);
        seen.add(w1);
      }
      expect(seen.size).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('Glimmer Homestead 36x32 grid & initial world state', () => {
  it('has exact 36x32 bounds and valid tile grid', () => {
    expect(HOMESTEAD_WIDTH).toBe(36);
    expect(HOMESTEAD_HEIGHT).toBe(32);
    expect(HOMESTEAD_ZONE.width).toBe(36);
    expect(HOMESTEAD_ZONE.height).toBe(32);
    expect(HOMESTEAD_ZONE.tiles).toHaveLength(36 * 32);

    expect(isInBounds(HOMESTEAD_ZONE, 0, 0)).toBe(true);
    expect(isInBounds(HOMESTEAD_ZONE, 35, 31)).toBe(true);
    expect(isInBounds(HOMESTEAD_ZONE, -1, 0)).toBe(false);
    expect(isInBounds(HOMESTEAD_ZONE, 36, 0)).toBe(false);
    expect(isInBounds(HOMESTEAD_ZONE, 0, 32)).toBe(false);
  });

  it('initializes Spring Day 1 06:30 Sunny with walkable porch-path spawn', () => {
    const world = createInitialWorldState(2026);
    expect(world.activeZone).toBe('homestead');
    expect(world.calendar.year).toBe(1);
    expect(world.calendar.season).toBe('spring');
    expect(world.calendar.day).toBe(1);
    expect(world.calendar.minuteOfDay).toBe(390);
    expect(world.weather).toBe('sunny');

    const homestead = world.zones.homestead;
    expect(isInBounds(homestead, world.player.x, world.player.y)).toBe(true);
    expect(isWalkable(homestead, world.player.x, world.player.y)).toBe(true);
  });

  it('contains pond depth gradient, elevated NW bluff, key landmarks, and 4 portals (3 exits + farmhouse)', () => {
    const world = createInitialWorldState(2026);
    const homestead = world.zones.homestead;

    const shallowPondTiles = homestead.tiles.filter(
      (tile) => tile.ground === 'water' && tile.waterDepth === 0.35,
    );
    const deepPondTiles = homestead.tiles.filter(
      (tile) => tile.ground === 'water' && tile.waterDepth === 1.0,
    );
    expect(shallowPondTiles.length).toBeGreaterThan(0);
    expect(deepPondTiles.length).toBeGreaterThan(0);

    const elevatedTiles = homestead.tiles.filter((tile) => tile.elevation === 1);
    expect(elevatedTiles.length).toBeGreaterThan(0);

    const propKinds = new Set(homestead.props.map((p) => p.kind));
    expect(propKinds.has('farmhouse')).toBe(true);
    expect(propKinds.has('shipping_bin')).toBe(true);
    expect(propKinds.has('workbench')).toBe(true);
    expect(propKinds.has('stone_well')).toBe(true);
    expect(propKinds.has('coop_pad')).toBe(true);
    expect(propKinds.has('windmill_ruin')).toBe(true);
    expect(propKinds.has('broken_bridge')).toBe(true);
    expect(propKinds.has('lantern_post')).toBe(true);

    const portalTargets = new Set(homestead.portals.map((p) => p.targetZone));
    expect(portalTargets).toEqual(new Set(['farmhouse', 'square', 'riverbank', 'quarry']));
  });

  it('supports getTile, setTile, and 4-bit cardinal computeAutoTileMask', () => {
    const world = createInitialWorldState(7);
    const homestead = world.zones.homestead;
    const sample = getTile(homestead, 17, 15);
    expect(sample).toBeDefined();

    const ok = setTile(homestead, 17, 15, {
      ground: 'stone',
      elevation: 0,
      tilled: false,
      watered: false,
    });
    expect(ok).toBe(true);
    expect(getTile(homestead, 17, 15)?.ground).toBe('stone');

    setTile(homestead, 17, 14, { ground: 'stone', elevation: 0, tilled: false, watered: false });
    setTile(homestead, 18, 15, { ground: 'stone', elevation: 0, tilled: false, watered: false });
    const mask = computeAutoTileMask(homestead, 17, 15, (tile) => tile.ground === 'stone');
    expect(mask & 1).toBe(1);
    expect(mask & 2).toBe(2);
    expect(mask & 4).toBe(0);
    expect(mask & 8).toBe(0);
  });
});

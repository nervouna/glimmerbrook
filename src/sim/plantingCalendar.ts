import type { CropDefinition } from '../content/crops';
import { getItemSellPrice } from '../content/items';
import type { CalendarState } from './state';
import { advanceToNextDay, createCalendarState, DAYS_PER_YEAR, DAY_START_MINUTE } from './time';

export type PlantingDate = Pick<CalendarState, 'season' | 'day'>;

export function projectPlanting(crop: CropDefinition, sow: PlantingDate, sellMultiplier = 1) {
  const dates: PlantingDate[] = [];
  let cursor = createCalendarState(1, sow.season, 1, DAY_START_MINUTE);
  while (crop.seasons.includes(cursor.season) && dates.length < DAYS_PER_YEAR) {
    dates.push({ season: cursor.season, day: cursor.day });
    cursor = advanceToNextDay(cursor);
  }

  const lastSow = dates.at(-1 - crop.daysToGrow);
  if (!lastSow || !Number.isInteger(sow.day) || dates[sow.day - 1]?.season !== sow.season) {
    throw new RangeError('Expected a valid in-season planting date');
  }

  const harvests: PlantingDate[] = [];
  let index = sow.day - 1 + crop.daysToGrow;
  while (index < dates.length) {
    harvests.push(dates[index]!);
    if (!crop.regrowDays) break;
    index += crop.regrowDays;
  }

  const itemCount = harvests.length * crop.yieldCount;
  const unitPrice = Math.round(getItemSellPrice(crop.id, 0) * sellMultiplier);
  const gross = itemCount * unitPrice;
  const seedCost = crop.seedPrice;
  return { crop, lastSow, harvests, itemCount, unitPrice, seedCost, gross, net: gross - seedCost };
}

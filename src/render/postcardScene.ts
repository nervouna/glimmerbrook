import { CROPS, type CropId } from '../content/crops';
import { EXAMPLE_POSTCARD, type Postcard } from '../content/postcard';
import { gardenSiteIssue } from '../sim/garden';
import { getTile } from '../sim/grid';
import type { Season, WorldState } from '../sim/state';
import { createCalendarState } from '../sim/time';

const BEDS: Record<Season, readonly CropId[]> = {
  spring: ['tulip', 'strawberry', 'turnip', 'potato'],
  summer: ['golden_wheat', 'blueberry', 'sunburst_melon', 'sweet_corn'],
  autumn: ['cranberry', 'golden_pumpkin', 'sweet_yam', 'golden_wheat'],
  winter: ['snowdrop_herb', 'frost_radish', 'starlight_root', 'snowdrop_herb'],
};

export function stagePostcard(world: WorldState, card: Postcard = EXAMPLE_POSTCARD): void {
  world.calendar = createCalendarState(1, card.season, 1, card.minuteOfDay);
  world.weather = 'sunny';
  const zone = world.zones.homestead;
  for (const { x, y, design, tint, rotation } of card.sites) {
    const tile = getTile(zone, x, y)!;
    delete tile.obstacle;
    delete tile.forage;
    delete tile.digSpot;
    tile.placeable = { id: 'garden', garden: { design, tint, rotation } };
  }
  world.guests.today = card.guests.map(({ id, x, y }) => ({ id, x, y }));
  const day = world.calendar.totalDay;
  for (const { id } of card.guests) {
    world.guests.records[id] = { firstDay: day, lastVisit: day, lastGreeting: null, trust: 0 };
  }

  function bed(left: number, top: number, width: number, rows: number[]) {
    for (const [row, variety] of rows.entries()) {
      const y = top + row;
      const id = BEDS[card.season][variety]!;
      for (let x = left; x < left + width; x++) {
        const tile = getTile(zone, x, y);
        if (!tile || tile.placeable || tile.ground !== 'grass' || tile.obstacle?.kind === 'tree') continue;
        delete tile.forage;
        delete tile.digSpot;
        delete tile.obstacle;
        if (gardenSiteIssue(zone, x, y)) continue;
        tile.tilled = true;
        tile.watered = true;
        tile.crop = { id, growthDays: CROPS[id].daysToGrow, harvestable: true, regrowCountdown: 0 };
      }
    }
  }

  bed(12, 10, 5, [0, 1, 1, 2]);
  bed(11, 15, 6, [3, 3, 0]);
  bed(19, 10, 2, [0, 1, 1]);
  bed(22, 9, 2, [2, 0]);
  bed(25, 9, 4, [0, 3, 3, 0]);
  bed(19, 15, 5, [0, 2, 1]);
  bed(20, 19, 4, [3, 1, 0]);
  if (card.sites.length <= 3) {
    for (const { x, y } of card.sites) {
      bed(x - 2, y - 2, 4, [0]);
      bed(x - 1, y + 2, 4, [1]);
    }
  }
}

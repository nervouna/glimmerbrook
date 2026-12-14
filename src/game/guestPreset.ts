import { DUSK_DUET } from '../content/gardenScore';
import { saveFavorite } from '../sim/gardenScore';
import type { GardenDesign, GardenTint } from '../content/garden';
import { GardenEdits } from '../sim/garden';
import { getTile } from '../sim/grid';
import { welcomeGuests } from '../sim/guests';
import type { WorldState } from '../sim/state';

export function setupGuestGarden(world: WorldState): void {
  const edits = new GardenEdits(world);
  function place(design: GardenDesign, tint: GardenTint, x: number, y: number) {
    edits.apply(world, x, y, { design, tint, rotation: 0 });
  }
  place('birdbath', 'brook', 17, 10);
  place('berry_basket', 'rose', 19, 11);
  place('quilt', 'honey', 18, 12);
  place('log_seat', 'brook', 16, 13);
  place('moss_lantern', 'rose', 15, 9);
  place('bell_arch', 'honey', 20, 9);
  for (const [x, y, id] of [[19, 10, 'turnip'], [18, 10, 'tulip'], [16, 11, 'strawberry']] as const) {
    const tile = getTile(world.zones.homestead, x, y)!;
    tile.tilled = true;
    tile.watered = true;
    tile.crop = { id, growthDays: 2, harvestable: false, regrowCountdown: 0 };
  }
  welcomeGuests(world);
  world.guests.records.hare = { firstDay: 3, lastVisit: 6, lastGreeting: 4, trust: 2 };
  world.guests.records.mouse = { firstDay: 2, lastVisit: 6, lastGreeting: 5, trust: 3 };
}

export function setupScoreGarden(world: WorldState): void {
  setupGuestGarden(world);
  const wren = world.guests.records.wren!;
  wren.trust = 1;
  wren.lastGreeting = world.calendar.totalDay;
  saveFavorite(world, { notes: DUSK_DUET, bpm: 96, voice: 'hare' });
}

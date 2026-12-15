import { GUEST_IDS, GUESTS, type GuestId, type GuestNote } from '../content/guests';
import type { SimActionResult, SimEvent } from './events';
import { getTile, isWithinTileReach } from './grid';
import type { TileState, WorldState, ZoneState } from './state';

export interface GuestVisit {
  id: GuestId;
  x: number;
  y: number;
}

export interface GuestRecord {
  firstDay: number;
  lastVisit: number;
  lastGreeting: number | null;
  trust: number;
}

export interface GuestState {
  today: GuestVisit[];
  records: Partial<Record<GuestId, GuestRecord>>;
}

export const GUEST_LIMIT = 3;
export const GUEST_GIFT = 5;

function matches(tile: TileState, need: string): boolean {
  if (need === 'water') return tile.ground === 'water';
  if (need === 'watered') return Boolean(tile.crop && !tile.crop.withered && tile.watered);
  if (need === 'ripe') return Boolean(tile.crop?.harvestable && !tile.crop.withered);
  return tile.placeable?.id === need || tile.placeable?.garden?.design === need;
}

function nearby(zone: ZoneState, x: number, y: number, need: string, radius: number): boolean {
  for (let dy = -radius; dy <= radius; dy++) {
    const span = radius - Math.abs(dy);
    for (let dx = -span; dx <= span; dx++) {
      const tile = getTile(zone, x + dx, y + dy);
      if (tile && matches(tile, need)) return true;
    }
  }
  return false;
}

export function guestForecast(world: WorldState): GuestVisit[] {
  const zone = world.zones.homestead;
  const candidates: GuestVisit[] = [];
  for (const id of GUEST_IDS) {
    const { perch, needs } = GUESTS[id];
    const index = zone.tiles.findIndex((tile, i) => {
      if (tile.placeable?.garden?.design !== perch) return false;
      const x = i % zone.width;
      const y = Math.floor(i / zone.width);
      return needs.every(([need, radius]) => nearby(zone, x, y, need, radius));
    });
    if (index >= 0) candidates.push({ id, x: index % zone.width, y: Math.floor(index / zone.width) });
  }

  function priority(visit: GuestVisit) {
    const record = world.guests.records[visit.id];
    if (!record) return 0;
    return record.lastVisit + (record.trust === 3 ? 2 : 0);
  }
  return candidates.sort((a, b) => priority(a) - priority(b));
}

export function inviteFirstHare(world: WorldState, x: number, y: number): SimEvent[] {
  if (world.calendar.totalDay !== 1 || world.guests.records.hare ||
      world.guests.today.length >= GUEST_LIMIT || world.activeZone !== 'homestead') return [];
  const zone = world.zones.homestead;
  if (getTile(zone, x, y)?.placeable?.garden?.design !== GUESTS.hare.perch ||
      !nearby(zone, x, y, 'watered', 1)) return [];
  const visit: GuestVisit = { id: 'hare', x, y };
  world.guests.today = [...world.guests.today, visit];
  world.guests.records.hare = { firstDay: 1, lastVisit: 1, lastGreeting: null, trust: 0 };
  return [{ type: 'GUEST_ARRIVED', ...visit, totalDay: 1 }];
}

export function welcomeGuests(world: WorldState): SimEvent[] {
  const { totalDay } = world.calendar;
  const { records } = world.guests;
  world.guests.today = guestForecast(world).slice(0, GUEST_LIMIT);
  return world.guests.today.map((visit) => {
    const record = records[visit.id];
    if (record) record.lastVisit = totalDay;
    else records[visit.id] = { firstDay: totalDay, lastVisit: totalDay, lastGreeting: null, trust: 0 };
    return { type: 'GUEST_ARRIVED', ...visit, totalDay };
  });
}

export function canGreet(world: WorldState, visit: GuestVisit): boolean {
  const { id, x, y } = visit;
  return world.activeZone === 'homestead' && world.guests.today.includes(visit) &&
    world.guests.records[id]?.lastVisit === world.calendar.totalDay &&
    getTile(world.zones.homestead, x, y)?.placeable?.garden?.design === GUESTS[id].perch &&
    isWithinTileReach(world.player, x, y);
}

export function answerGuest(
  world: WorldState, visit: GuestVisit, answer: readonly GuestNote[] | 'join',
): SimActionResult {
  const { id } = visit;
  const { totalDay } = world.calendar;
  const record = world.guests.records[id];
  if (!record || !canGreet(world, visit)) return { changed: false, events: [] };
  const call = GUESTS[id].call;
  if (answer !== 'join' && (answer.length !== call.length || !call.every((n, i) => n === answer[i]))) {
    return { changed: false, events: [] };
  }
  const reward = record.lastGreeting === totalDay ? 0 : GUEST_GIFT;
  if (reward) {
    record.trust = Math.min(3, record.trust + 1);
    record.lastGreeting = totalDay;
    world.player.gold += reward;
    world.totalGoldEarned += reward;
  }
  return {
    changed: reward > 0,
    events: [{ type: 'GUEST_ECHOED', ...visit, totalDay, trust: record.trust, reward }],
  };
}

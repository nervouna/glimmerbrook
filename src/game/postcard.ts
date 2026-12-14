import { GARDEN_DESIGNS, GARDEN_TINTS, type GardenPiece } from '../content/garden';
import { MAX_BPM, MIN_BPM, PITCHES, STEPS } from '../content/gardenScore';
import { GUEST_IDS, GUESTS, type GuestNote } from '../content/guests';
import { NPC_IDS } from '../content/npcs';
import type { Postcard } from '../content/postcard';
import { HOMESTEAD_ZONE } from '../content/zones/homestead';
import { gardenSiteIssue, MAX_GARDEN_PIECES } from '../sim/garden';
import { cloneZoneDefinition } from '../sim/grid';
import { GUEST_LIMIT } from '../sim/guests';
import type { WorldState } from '../sim/state';
import { DAY_END_MINUTE, DAY_START_MINUTE, SEASON_ORDER } from '../sim/time';
import { parseQAQueryParams } from './qaConfig';
import type { ScoreView } from './ScoreStudio';
import { resolveWallpaperConfig } from './wallpaperConfig';

const PREFIX = '#wildsong=1.';
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
const HEADER = 6 + STEPS + 3;
export const MAX_FRAGMENT = PREFIX.length + HEADER + 4 * MAX_GARDEN_PIECES + 2 * GUEST_LIMIT + NPC_IDS.length;
const MAX_URL = 1024;

const cleared = cloneZoneDefinition(HOMESTEAD_ZONE);
for (const tile of cleared.tiles) {
  delete tile.obstacle;
  delete tile.placeable;
}

export function capturePostcard(world: WorldState, view: ScoreView): Postcard {
  const { notes, bpm, voice } = view.draft;
  return {
    season: world.calendar.season,
    minuteOfDay: Math.floor(world.calendar.minuteOfDay),
    sites: view.sites.map(({ x, y, design, tint, rotation }) => ({ x, y, design, tint, rotation })),
    guests: world.guests.today.map(({ id, x, y }) => ({ id, x, y })),
    parts: [...view.parts],
    score: { notes: [...notes], bpm, voice },
  };
}

function valid(card: Postcard): boolean {
  const { season, minuteOfDay, sites, guests, parts, score } = card;
  if (!SEASON_ORDER.includes(season) || !Number.isInteger(minuteOfDay) ||
      minuteOfDay < DAY_START_MINUTE || minuteOfDay >= DAY_END_MINUTE) return false;
  if (!sites.length || sites.length > MAX_GARDEN_PIECES || guests.length > GUEST_LIMIT ||
      parts.length > NPC_IDS.length || new Set(parts).size !== parts.length) return false;
  for (const part of parts) if (!NPC_IDS.includes(part)) return false;
  if (!Number.isInteger(score.bpm) || score.bpm < MIN_BPM || score.bpm > MAX_BPM ||
      score.notes.length !== STEPS || (score.voice !== null && !GUEST_IDS.includes(score.voice))) return false;
  for (const pitch of score.notes) if (pitch !== null && !PITCHES.includes(pitch)) return false;
  if (!score.voice && !parts.length && !score.notes.some(Boolean)) return false;

  const occupied = new Set<number>();
  for (const { x, y, design, tint, rotation } of sites) {
    const index = y * cleared.width + x;
    if (occupied.has(index) || gardenSiteIssue(cleared, x, y) ||
        !GARDEN_DESIGNS.includes(design) || !GARDEN_TINTS.includes(tint) ||
        !Number.isInteger(rotation) || rotation < 0 || rotation > 3) return false;
    occupied.add(index);
  }
  if (new Set(guests.map((guest) => guest.id)).size !== guests.length) return false;
  for (const { x, y, id } of guests) {
    const site = sites.find((piece) => piece.x === x && piece.y === y);
    if (!site || !GUEST_IDS.includes(id) || site.design !== GUESTS[id].perch) return false;
  }
  return true;
}

export function encodePostcard(card: Postcard): string {
  if (!valid(card)) throw new RangeError('Invalid Wildsong postcard');
  const { season, minuteOfDay, sites, guests, parts, score } = card;
  const values = [
    SEASON_ORDER.indexOf(season), Math.floor(minuteOfDay / 64), minuteOfDay % 64,
    Math.floor(score.bpm / 64), score.bpm % 64, score.voice ? GUEST_IDS.indexOf(score.voice) + 1 : 0,
    ...score.notes.map((pitch) => pitch ?? 0), sites.length, guests.length, parts.length,
  ];
  for (const { x, y, design, tint, rotation } of sites) {
    values.push(x, y, GARDEN_DESIGNS.indexOf(design), GARDEN_TINTS.indexOf(tint) * 4 + rotation);
  }
  for (const { id, x, y } of guests) {
    values.push(GUEST_IDS.indexOf(id), sites.findIndex((site) => site.x === x && site.y === y));
  }
  for (const part of parts) values.push(NPC_IDS.indexOf(part));
  return PREFIX + values.map((value) => DIGITS[value]).join('');
}

export function decodePostcard(hash: string): Postcard | null {
  if (!hash.startsWith(PREFIX) || hash.length > MAX_FRAGMENT || hash.length < PREFIX.length + HEADER) return null;
  const digits = Array.from(hash.slice(PREFIX.length), (symbol) => DIGITS.indexOf(symbol));
  if (digits.length < HEADER || digits.includes(-1)) return null;
  let offset = 0;
  const read = () => digits[offset++]!;
  const season = SEASON_ORDER[read()]!;
  const minuteOfDay = read() * 64 + read();
  const bpm = read() * 64 + read();
  const singer = read();
  const voice = singer === 0 ? null : GUEST_IDS[singer - 1]!;
  const notes = Array.from({ length: STEPS }, () => (read() || null) as GuestNote | null);
  const siteCount = read();
  const guestCount = read();
  const partCount = read();
  if (digits.length !== HEADER + 4 * siteCount + 2 * guestCount + partCount) return null;

  const sites = Array.from({ length: siteCount }, () => {
    const x = read();
    const y = read();
    const design = GARDEN_DESIGNS[read()]!;
    const style = read();
    const tint = GARDEN_TINTS[Math.floor(style / 4)]!;
    return { x, y, design, tint, rotation: (style % 4) as GardenPiece['rotation'] };
  });
  const guests = [];
  for (let i = 0; i < guestCount; i++) {
    const id = GUEST_IDS[read()]!;
    const site = sites[read()];
    if (!site) return null;
    guests.push({ id, x: site.x, y: site.y });
  }
  const parts = Array.from({ length: partCount }, () => NPC_IDS[read()]!);
  const card = { season, minuteOfDay, sites, guests, parts, score: { notes, bpm, voice } };
  return valid(card) ? card : null;
}

export function resolvePostcard(search: string, hash: string, href = search + hash): Postcard | 'invalid' | null {
  if (!hash.startsWith('#wildsong') || parseQAQueryParams(search).enabled || resolveWallpaperConfig(search)) return null;
  if (href.length > MAX_URL) return 'invalid';
  return decodePostcard(hash) ?? 'invalid';
}

export function postcardUrl(location: string, card: Postcard): string | null {
  if (!valid(card)) return null;
  const url = new URL('.', location);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  url.username = '';
  url.password = '';
  url.hash = encodePostcard(card);
  return url.href.length <= MAX_URL ? url.href : null;
}

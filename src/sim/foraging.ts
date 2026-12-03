import { NIGHT_FORAGE_ITEMS, NIGHT_FORAGE_MINUTE } from '../content/curios';
import type { SimActionResult } from './events';
import { getActiveZone, getTile, isBlockedByProp, isWithinTileReach } from './grid';
import { deliverDropToPlayer } from './inventory';
import { createRng, hashSeed } from './rng';
import type { ObstacleKind, Quality, Season, WorldState, ZoneId, ZoneState } from './state';

const NIGHT_FORAGE_ITEM_SET = new Set<string>(NIGHT_FORAGE_ITEMS);

export const SEASONAL_FORAGEABLES: Record<Season, readonly [string, string]> = {
  spring: ['wild_daffodil', 'spring_berry'],
  summer: ['sweet_mint', 'sun_berry'],
  autumn: ['chanterelle', 'wild_chestnut'],
  winter: ['frost_truffle', 'winter_holly'],
};

export const QUARRY_RESOURCE_CAPS = {
  stone: 12,
  coal_rock: 6,
  copper_ore: 7,
  gold_ore: 4,
  hardwood: 10,
} as const satisfies Partial<Record<ObstacleKind, number>>;

export const HOMESTEAD_DAILY_RESOURCE_CAPS = {
  stone: 10,
  twig: 8,
  weed: 12,
  coal_rock: 3,
} as const satisfies Partial<Record<ObstacleKind, number>>;

export const RIVERBANK_DAILY_RESOURCE_CAPS = {
  stone: 5,
  twig: 4,
} as const satisfies Partial<Record<ObstacleKind, number>>;

function isNearPortal(zone: ZoneState, x: number, y: number, pad = 1): boolean {
  for (const p of zone.portals) {
    if (
      x >= p.x - pad &&
      x < p.x + p.width + pad &&
      y >= p.y - pad &&
      y < p.y + p.height + pad
    ) {
      return true;
    }
  }
  return false;
}

function isValidForageCandidate(zone: ZoneState, x: number, y: number): boolean {
  const tile = getTile(zone, x, y);
  if (!tile) return false;
  if (tile.tilled || tile.crop || tile.obstacle || tile.placeable || tile.forage || tile.digSpot) {
    return false;
  }
  if (isBlockedByProp(zone, x, y) || isNearPortal(zone, x, y, 1)) {
    return false;
  }

  if (zone.id === 'homestead') {
    if (tile.ground !== 'grass' || tile.elevation !== 0) return false;
    const isOuterEdge = (x >= 2 && x <= 11) || (x >= 24 && x <= 33);
    if (!isOuterEdge || y < 9 || y > 24) return false;
    if (x >= 4 && x <= 9 && y >= 10 && y <= 15) return false;
    return true;
  }

  if (zone.id === 'riverbank') {
    if (tile.ground !== 'grass' || tile.elevation !== 0) return false;
    return x >= 2 && x <= zone.width - 3 && y >= 2 && y <= zone.height - 3;
  }

  if (zone.id === 'quarry') {
    if (tile.ground !== 'grass' && tile.ground !== 'dirt') return false;
    if (x === 8 || x === 9 || x === 17 || x === 18) {
      if (y >= 6 && y <= 9) return false;
    }
    return x >= 2 && x <= zone.width - 3 && y >= 3 && y <= zone.height - 3;
  }

  return false;
}

function getZoneForageTargetRange(zoneId: ZoneId): { min: number; max: number } | null {
  if (zoneId === 'homestead') return { min: 1, max: 2 };
  if (zoneId === 'riverbank') return { min: 4, max: 6 };
  if (zoneId === 'quarry') return { min: 4, max: 6 };
  return null;
}

export function regenerateZoneForage(world: WorldState, zone: ZoneState): void {
  const range = getZoneForageTargetRange(zone.id);
  if (!range) return;

  const seasonItems = SEASONAL_FORAGEABLES[world.calendar.season];
  const allowedSet = new Set<string>(seasonItems);
  const preserveNight = world.calendar.minuteOfDay >= NIGHT_FORAGE_MINUTE;

  let existingCount = 0;
  for (const tile of zone.tiles) {
    if (!tile.forage) continue;
    if (preserveNight && NIGHT_FORAGE_ITEM_SET.has(tile.forage.itemId)) {
      continue;
    }
    if (!allowedSet.has(tile.forage.itemId)) {
      delete tile.forage;
    } else {
      existingCount += 1;
    }
  }

  if (existingCount > range.max) {
    let toTrim = existingCount - range.max;
    for (let i = zone.tiles.length - 1; i >= 0 && toTrim > 0; i -= 1) {
      const f = zone.tiles[i]?.forage;
      if (f && !(preserveNight && NIGHT_FORAGE_ITEM_SET.has(f.itemId))) {
        delete zone.tiles[i]!.forage;
        toTrim -= 1;
        existingCount -= 1;
      }
    }
  }

  const rng = createRng(
    hashSeed(
      world.seed,
      world.calendar.totalDay,
      zone.id.charCodeAt(0) * 97 + zone.id.charCodeAt(1),
      0x464f5241,
    ),
  );
  const desiredCount = rng.nextInt(range.min, range.max);
  if (existingCount >= desiredCount) {
    return;
  }

  const candidates: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < zone.height; y += 1) {
    for (let x = 0; x < zone.width; x += 1) {
      if (isValidForageCandidate(zone, x, y)) {
        candidates.push({ x, y });
      }
    }
  }

  // Fisher-Yates deterministic shuffle of candidates
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = rng.nextInt(0, i);
    const tmp = candidates[i]!;
    candidates[i] = candidates[j]!;
    candidates[j] = tmp;
  }

  const needed = Math.min(desiredCount - existingCount, candidates.length);
  for (let i = 0; i < needed; i += 1) {
    const pos = candidates[i]!;
    const tile = getTile(zone, pos.x, pos.y);
    if (!tile) continue;
    const itemId = rng.pick(seasonItems);
    const quality: Quality = rng.chance(0.15) ? 1 : 0;
    tile.forage = { itemId, quality };
  }
}

function isValidQuarryOreCandidate(zone: ZoneState, x: number, y: number): boolean {
  const tile = getTile(zone, x, y);
  if (!tile || tile.elevation !== 0) return false;
  if (tile.ground !== 'stone' && tile.ground !== 'dirt') return false;
  if (tile.obstacle || tile.placeable || tile.forage || tile.digSpot || tile.tilled || tile.crop) return false;
  if (isBlockedByProp(zone, x, y) || isNearPortal(zone, x, y, 2)) return false;
  return x >= 15 && x <= 26 && y >= 15 && y <= 23;
}

function isValidQuarryHardwoodCandidate(zone: ZoneState, x: number, y: number): boolean {
  const tile = getTile(zone, x, y);
  if (!tile || tile.ground !== 'grass') return false;
  if (tile.obstacle || tile.placeable || tile.forage || tile.digSpot || tile.tilled || tile.crop) return false;
  if (isBlockedByProp(zone, x, y) || isNearPortal(zone, x, y, 2)) return false;
  if (x >= 7 && x <= 10 && y >= 6 && y <= 10) return false;
  return x >= 2 && x <= 11 && y >= 3 && y <= 22;
}

export function replenishQuarryResources(world: WorldState, quarry: ZoneState): void {
  if (quarry.id !== 'quarry') return;

  const counts: Record<keyof typeof QUARRY_RESOURCE_CAPS, number> = {
    stone: 0,
    coal_rock: 0,
    copper_ore: 0,
    gold_ore: 0,
    hardwood: 0,
  };

  for (const tile of quarry.tiles) {
    const kind = tile.obstacle?.kind;
    if (kind && kind in counts) {
      counts[kind as keyof typeof QUARRY_RESOURCE_CAPS] += 1;
    }
  }

  const rng = createRng(hashSeed(world.seed, world.calendar.totalDay, 0x51524547));

  const oreCandidates: Array<{ x: number; y: number }> = [];
  const woodCandidates: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < quarry.height; y += 1) {
    for (let x = 0; x < quarry.width; x += 1) {
      if (isValidQuarryOreCandidate(quarry, x, y)) {
        oreCandidates.push({ x, y });
      } else if (isValidQuarryHardwoodCandidate(quarry, x, y)) {
        woodCandidates.push({ x, y });
      }
    }
  }

  const shuffle = (list: Array<{ x: number; y: number }>) => {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = rng.nextInt(0, i);
      const tmp = list[i]!;
      list[i] = list[j]!;
      list[j] = tmp;
    }
  };
  shuffle(oreCandidates);
  shuffle(woodCandidates);

  let oreCursor = 0;
  const spawnOre = (kind: 'stone' | 'coal_rock' | 'copper_ore' | 'gold_ore', maxPerDay: number, hp: number) => {
    const cap = QUARRY_RESOURCE_CAPS[kind];
    const deficit = Math.max(0, cap - counts[kind]);
    const toSpawn = Math.min(deficit, maxPerDay);
    for (let i = 0; i < toSpawn && oreCursor < oreCandidates.length; i += 1) {
      const pos = oreCandidates[oreCursor]!;
      oreCursor += 1;
      const tile = getTile(quarry, pos.x, pos.y);
      if (tile && !tile.obstacle) {
        tile.obstacle = { kind, hp };
        counts[kind] += 1;
      }
    }
  };

  spawnOre('stone', 2, 3);
  spawnOre('coal_rock', 1, 3);
  spawnOre('copper_ore', 1, 3);
  spawnOre('gold_ore', 1, 4);

  const woodDeficit = Math.max(0, QUARRY_RESOURCE_CAPS.hardwood - counts.hardwood);
  const woodToSpawn = Math.min(woodDeficit, 1);
  for (let i = 0; i < woodToSpawn && i < woodCandidates.length; i += 1) {
    const pos = woodCandidates[i]!;
    const tile = getTile(quarry, pos.x, pos.y);
    if (tile && !tile.obstacle) {
      tile.obstacle = { kind: 'hardwood', hp: 4 };
    }
  }
}

function isValidHomesteadBasicCandidate(zone: ZoneState, x: number, y: number): boolean {
  const tile = getTile(zone, x, y);
  if (!tile || tile.ground !== 'grass' || tile.elevation !== 0) return false;
  if (tile.tilled || tile.crop || tile.obstacle || tile.placeable || tile.forage || tile.digSpot) return false;
  if (isBlockedByProp(zone, x, y) || isNearPortal(zone, x, y, 1)) return false;

  if (x <= 1 || x >= zone.width - 2 || y <= 1 || y >= 25) return false;
  if (x >= 13 && x <= 25 && y <= 9) return false;
  if (x >= 2 && x <= 10 && y <= 8) return false;
  if (x >= 6 && x <= 9 && y === 9) return false;
  if (x >= 4 && x <= 9 && y >= 10 && y <= 15) return false;
  if (x >= 3 && x <= 9 && y >= 17 && y <= 24) return false;
  if (x >= 16 && x <= 19 && y >= 8) return false;
  if (x >= 23 && x <= 35 && y >= 12 && y <= 16) return false;
  if (x >= 24 && x <= 32 && y >= 15 && y <= 23) return false;

  const isOuterRim = x <= 12 || x >= 20 || y >= 18 || y <= 10;
  return isOuterRim;
}

function isValidRiverbankBasicCandidate(zone: ZoneState, x: number, y: number): boolean {
  const tile = getTile(zone, x, y);
  if (!tile || tile.ground !== 'grass' || tile.elevation !== 0) return false;
  if (tile.tilled || tile.crop || tile.obstacle || tile.placeable || tile.forage || tile.digSpot) return false;
  if (isBlockedByProp(zone, x, y) || isNearPortal(zone, x, y, 1)) return false;
  if ((x === 10 || x === 21) && y === 18) return false;
  return x >= 2 && x <= zone.width - 3 && y >= 2 && y <= zone.height - 3;
}

export function replenishValleyBasicResources(world: WorldState, zone: ZoneState): void {
  if (zone.id !== 'homestead' && zone.id !== 'riverbank') {
    return;
  }

  const isHomestead = zone.id === 'homestead';
  const rng = createRng(
    hashSeed(world.seed, world.calendar.totalDay, isHomestead ? 0x484d5247 : 0x52425247),
  );
  const candidates: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < zone.height; y += 1) {
    for (let x = 0; x < zone.width; x += 1) {
      const valid = isHomestead
        ? isValidHomesteadBasicCandidate(zone, x, y)
        : isValidRiverbankBasicCandidate(zone, x, y);
      if (valid) {
        candidates.push({ x, y });
      }
    }
  }
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = rng.nextInt(0, i);
    const tmp = candidates[i]!;
    candidates[i] = candidates[j]!;
    candidates[j] = tmp;
  }

  if (isHomestead) {
    const counts: Record<keyof typeof HOMESTEAD_DAILY_RESOURCE_CAPS, number> = {
      stone: 0,
      twig: 0,
      weed: 0,
      coal_rock: 0,
    };
    for (const tile of zone.tiles) {
      const kind = tile.obstacle?.kind;
      if (kind && kind in counts) {
        counts[kind as keyof typeof HOMESTEAD_DAILY_RESOURCE_CAPS] += 1;
      }
    }

    const coalCandidates = [
      ...candidates.filter((pos) => pos.y <= 11),
      ...candidates.filter((pos) => pos.y > 11),
    ];
    let coalSpawned = 0;
    const coalTarget = Math.min(1, Math.max(0, HOMESTEAD_DAILY_RESOURCE_CAPS.coal_rock - counts.coal_rock));
    for (const pos of coalCandidates) {
      if (coalSpawned >= coalTarget) break;
      const tile = getTile(zone, pos.x, pos.y);
      if (tile && !tile.obstacle) {
        tile.obstacle = { kind: 'coal_rock', hp: 3 };
        counts.coal_rock += 1;
        coalSpawned += 1;
      }
    }

    let cursor = 0;
    const spawnHomestead = (
      kind: 'stone' | 'twig' | 'weed',
      maxPerDay: number,
      hp: number,
    ) => {
      const cap = HOMESTEAD_DAILY_RESOURCE_CAPS[kind];
      const toSpawn = Math.min(maxPerDay, Math.max(0, cap - counts[kind]));
      let placed = 0;
      while (placed < toSpawn && cursor < candidates.length) {
        const pos = candidates[cursor]!;
        cursor += 1;
        const tile = getTile(zone, pos.x, pos.y);
        if (tile && !tile.obstacle) {
          tile.obstacle = { kind, hp };
          counts[kind] += 1;
          placed += 1;
        }
      }
    };

    spawnHomestead('stone', 2, 3);
    spawnHomestead('twig', 2, 2);
    spawnHomestead('weed', 2, 1);
    return;
  }

  const counts: Record<keyof typeof RIVERBANK_DAILY_RESOURCE_CAPS, number> = {
    stone: 0,
    twig: 0,
  };
  for (const tile of zone.tiles) {
    const kind = tile.obstacle?.kind;
    if (kind && kind in counts) {
      counts[kind as keyof typeof RIVERBANK_DAILY_RESOURCE_CAPS] += 1;
    }
  }

  let cursor = 0;
  const spawnRiverbank = (kind: 'stone' | 'twig', maxPerDay: number, hp: number) => {
    const cap = RIVERBANK_DAILY_RESOURCE_CAPS[kind];
    const toSpawn = Math.min(maxPerDay, Math.max(0, cap - counts[kind]));
    let placed = 0;
    while (placed < toSpawn && cursor < candidates.length) {
      const pos = candidates[cursor]!;
      cursor += 1;
      const tile = getTile(zone, pos.x, pos.y);
      if (tile && !tile.obstacle) {
        tile.obstacle = { kind, hp };
        counts[kind] += 1;
        placed += 1;
      }
    }
  };

  spawnRiverbank('stone', 1, 3);
  spawnRiverbank('twig', 1, 2);
}

export function regenerateDailyWorldResources(world: WorldState, isNewDay = true): void {
  for (const zone of Object.values(world.zones)) {
    if (!zone || zone.id === 'farmhouse' || zone.id === 'square') {
      continue;
    }
    regenerateZoneForage(world, zone);
    if (isNewDay && zone.id === 'quarry') {
      replenishQuarryResources(world, zone);
    } else if (isNewDay && (zone.id === 'homestead' || zone.id === 'riverbank')) {
      replenishValleyBasicResources(world, zone);
    }
  }
}

export function pickupForageOnTile(
  world: WorldState,
  targetX: number,
  targetY: number,
): SimActionResult {
  const zone = getActiveZone(world);
  const tile = getTile(zone, targetX, targetY);
  if (!tile?.forage) {
    return { changed: false, events: [] };
  }

  if (!isWithinTileReach(world.player, targetX, targetY)) {
    return { changed: false, events: [], toastKey: 'toasts.outOfReach' };
  }

  const { itemId, quality } = tile.forage;
  delete tile.forage;

  const dropEvent = deliverDropToPlayer(world, targetX, targetY, itemId, 1, quality);
  return {
    changed: true,
    events: [dropEvent],
  };
}

import {
  AFTERNOON_DIG_SPOT_MINUTE,
  CURIO_LIST,
  CURIO_MILESTONES,
  type CurioId,
  type CurioMilestoneDefinition,
  DRIFT_NOTE_LIST,
  NIGHT_FORAGE_ITEMS,
  NIGHT_FORAGE_MINUTE,
  VALLEY_ARCHIVIST_THRESHOLD,
  getCurioDef,
  getDriftNoteDef,
} from '../content/curios';
import { countTotalItem } from './crafting';
import type { SimActionResult, SimEvent } from './events';
import {
  ensureZone,
  getActiveZone,
  getTile,
  isBlockedByProp,
  isWithinTileReach,
} from './grid';
import { deliverDropToPlayer, removeItemFromInventory } from './inventory';
import { createRng, hashSeed } from './rng';
import {
  type CurioDisplayState,
  type Quality,
  type TileDigSpotKind,
  type TileDigSpotState,
  type WorldState,
  type ZoneId,
  type ZoneState,
  createInitialCurioDisplayState,
} from './state';

export { AFTERNOON_DIG_SPOT_MINUTE, NIGHT_FORAGE_ITEMS, NIGHT_FORAGE_MINUTE };

const NIGHT_FORAGE_SET = new Set<string>(NIGHT_FORAGE_ITEMS);
const MAX_STAMINA_HARD_CAP = 500;

export function isNightGlowForageItemId(itemId: string): boolean {
  return NIGHT_FORAGE_SET.has(itemId);
}

export function ensureCurioDisplayState(world: WorldState): CurioDisplayState {
  if (!world.curioDisplay) {
    world.curioDisplay = createInitialCurioDisplayState();
  }
  return world.curioDisplay;
}

export function isValleyArchivist(world: Pick<WorldState, 'curioDisplay'>): boolean {
  return (world.curioDisplay?.donatedCurios.length ?? 0) >= VALLEY_ARCHIVIST_THRESHOLD;
}

function isNearPortal(zone: ZoneState, x: number, y: number, pad = 1): boolean {
  for (const portal of zone.portals) {
    if (
      x >= portal.x - pad &&
      x < portal.x + portal.width + pad &&
      y >= portal.y - pad &&
      y < portal.y + portal.height + pad
    ) {
      return true;
    }
  }
  return false;
}

function isNearWater(zone: ZoneState, x: number, y: number, radius = 2): boolean {
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const neighbor = getTile(zone, x + dx, y + dy);
      if (neighbor?.ground === 'water') {
        return true;
      }
    }
  }
  return false;
}

function isValidZoneDiscoveryCandidate(zone: ZoneState, x: number, y: number): boolean {
  const tile = getTile(zone, x, y);
  if (!tile || tile.elevation !== 0) {
    return false;
  }
  if (tile.ground !== 'grass' && tile.ground !== 'dirt') {
    return false;
  }
  if (tile.tilled || tile.crop || tile.obstacle || tile.placeable || tile.forage || tile.digSpot) {
    return false;
  }
  if (isBlockedByProp(zone, x, y) || isNearPortal(zone, x, y, 1)) {
    return false;
  }

  if (zone.id === 'homestead') {
    if (x < 2 || x > zone.width - 3 || y < 8 || y > 24) {
      return false;
    }
    if (x >= 13 && x <= 25 && y <= 9) {
      return false;
    }
    if (x >= 4 && x <= 9 && y >= 10 && y <= 23) {
      return false;
    }
    if (x >= 16 && x <= 19 && y >= 24) {
      return false;
    }
    return true;
  }

  if (zone.id === 'riverbank') {
    return x >= 2 && x <= zone.width - 3 && y >= 2 && y <= zone.height - 3;
  }

  if (zone.id === 'quarry') {
    if ((x === 8 || x === 9 || x === 17 || x === 18) && y >= 6 && y <= 9) {
      return false;
    }
    if (x >= 25 && x <= 27 && y >= 14 && y <= 16) {
      return false;
    }
    return x >= 2 && x <= zone.width - 3 && y >= 3 && y <= zone.height - 3;
  }

  return false;
}

function collectShuffledCandidates(
  zone: ZoneState,
  rng: ReturnType<typeof createRng>,
): Array<{ x: number; y: number }> {
  const candidates: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < zone.height; y += 1) {
    for (let x = 0; x < zone.width; x += 1) {
      if (isValidZoneDiscoveryCandidate(zone, x, y)) {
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
  return candidates;
}

function pickCurioForZone(
  zoneId: ZoneId,
  weather: WorldState['weather'],
  rng: ReturnType<typeof createRng>,
): string {
  const pool = CURIO_LIST.filter((c) => c.zones.includes(zoneId));
  const candidates = pool.length > 0 ? pool : CURIO_LIST;
  const isRainy = weather === 'rainy';

  let totalWeight = 0;
  const weights = candidates.map((curio) => {
    const weight = isRainy && curio.rainBoosted ? 3.2 : 1;
    totalWeight += weight;
    return weight;
  });

  let roll = rng.next() * totalWeight;
  for (let i = 0; i < candidates.length; i += 1) {
    roll -= weights[i]!;
    if (roll <= 0) {
      return candidates[i]!.id;
    }
  }
  return candidates[candidates.length - 1]!.id;
}

function spawnDigSpotsForZone(
  world: WorldState,
  zone: ZoneState,
  rng: ReturnType<typeof createRng>,
  assignedNotes: Set<string>,
  targetCount: number,
): number {
  const candidates = collectShuffledCandidates(zone, rng);
  if (candidates.length === 0) {
    return 0;
  }

  const display = ensureCurioDisplayState(world);
  const discoveredNotes = new Set(display.discoveredNotes);
  const remainingNotes = () =>
    DRIFT_NOTE_LIST.filter((n) => !discoveredNotes.has(n.id) && !assignedNotes.has(n.id));

  let orderedSpots: Array<{ x: number; y: number; kind: TileDigSpotKind }> = [];
  if (zone.id === 'riverbank') {
    const shore = candidates.filter((pos) => isNearWater(zone, pos.x, pos.y, 2));
    const meadow = candidates.filter((pos) => !isNearWater(zone, pos.x, pos.y, 2));
    const desiredDriftwood = Math.min(shore.length, Math.max(2, Math.ceil(targetCount * 0.55)));
    for (let i = 0; i < desiredDriftwood; i += 1) {
      orderedSpots.push({ ...shore[i]!, kind: 'driftwood' });
    }
    let meadowIdx = 0;
    while (orderedSpots.length < targetCount && meadowIdx < meadow.length) {
      orderedSpots.push({ ...meadow[meadowIdx]!, kind: 'sparkle_soil' });
      meadowIdx += 1;
    }
    let shoreIdx = desiredDriftwood;
    while (orderedSpots.length < targetCount && shoreIdx < shore.length) {
      orderedSpots.push({ ...shore[shoreIdx]!, kind: 'driftwood' });
      shoreIdx += 1;
    }
  } else {
    orderedSpots = candidates
      .slice(0, targetCount)
      .map((pos) => ({ ...pos, kind: 'sparkle_soil' as const }));
  }

  let spawned = 0;
  for (let i = 0; i < orderedSpots.length; i += 1) {
    const spot = orderedSpots[i]!;
    const tile = getTile(zone, spot.x, spot.y);
    if (!tile || tile.digSpot) {
      continue;
    }
    const itemId = pickCurioForZone(zone.id, world.weather, rng);
    const digSpot: TileDigSpotState = { kind: spot.kind, itemId };

    const undiscovered = remainingNotes();
    if (undiscovered.length > 0) {
      const noteChance = spot.kind === 'driftwood' ? 0.6 : 0.35;
      const forceNote = i === 0 && assignedNotes.size === 0;
      if (forceNote || rng.chance(noteChance)) {
        const pickedNote = rng.pick(undiscovered);
        digSpot.noteId = pickedNote.id;
        assignedNotes.add(pickedNote.id);
      }
    }

    tile.digSpot = digSpot;
    spawned += 1;
  }

  return spawned;
}

function spawnNightForageForZone(
  zone: ZoneState,
  rng: ReturnType<typeof createRng>,
  targetCount: number,
): number {
  const candidates = collectShuffledCandidates(zone, rng);
  let spawned = 0;
  for (let i = 0; i < candidates.length && spawned < targetCount; i += 1) {
    const pos = candidates[i]!;
    const tile = getTile(zone, pos.x, pos.y);
    if (!tile || tile.forage || tile.digSpot) {
      continue;
    }
    const itemId = rng.pick(NIGHT_FORAGE_ITEMS);
    const quality: Quality = rng.chance(0.2) ? 1 : 0;
    tile.forage = { itemId, quality };
    spawned += 1;
  }
  return spawned;
}

export function refreshTimedWorldDiscoveries(world: WorldState): SimEvent[] {
  const events: SimEvent[] = [];
  const totalDay = world.calendar.totalDay;
  const minuteOfDay = world.calendar.minuteOfDay;

  if (minuteOfDay >= AFTERNOON_DIG_SPOT_MINUTE && world.afternoonSpotsSpawnedDay !== totalDay) {
    const rng = createRng(hashSeed(world.seed, totalDay, 0x44494731));
    const hsTarget = rng.nextInt(2, 3);
    const rbBaseTarget = rng.nextInt(3, 4);
    const qrTarget = rng.nextInt(2, 3);
    const rainyBonus = world.weather === 'rainy';
    const rbTarget = rbBaseTarget + (rainyBonus ? 1 : 0);

    const assignedNotes = new Set<string>();
    const riverbank = ensureZone(world, 'riverbank');
    let totalCount = 0;
    totalCount += spawnDigSpotsForZone(world, world.zones.homestead, rng, assignedNotes, hsTarget);
    totalCount += spawnDigSpotsForZone(world, riverbank, rng, assignedNotes, rbTarget);
    if (world.restorationStage >= 1) {
      const quarry = ensureZone(world, 'quarry');
      totalCount += spawnDigSpotsForZone(world, quarry, rng, assignedNotes, qrTarget);
    }

    world.afternoonSpotsSpawnedDay = totalDay;
    if (totalCount > 0) {
      events.push({
        type: 'AFTERNOON_SPOTS_APPEARED',
        zone: world.activeZone,
        count: totalCount,
        rainyBonus,
      });
    }
  } else if (
    minuteOfDay >= AFTERNOON_DIG_SPOT_MINUTE &&
    world.afternoonSpotsSpawnedDay === totalDay &&
    world.restorationStage >= 1 &&
    !world.zones.quarry
  ) {
    const rng = createRng(hashSeed(world.seed, totalDay, 0x44494751));
    const qrTarget = rng.nextInt(2, 3);
    const quarry = ensureZone(world, 'quarry');
    const spawned = spawnDigSpotsForZone(world, quarry, rng, new Set(), qrTarget);
    if (spawned > 0) {
      events.push({
        type: 'AFTERNOON_SPOTS_APPEARED',
        zone: 'quarry',
        count: spawned,
        rainyBonus: world.weather === 'rainy',
      });
    }
  }

  if (minuteOfDay >= NIGHT_FORAGE_MINUTE && world.nightForageSpawnedDay !== totalDay) {
    const rng = createRng(hashSeed(world.seed, totalDay, 0x4e494748));
    const hsTarget = rng.nextInt(2, 3);
    const rbTarget = rng.nextInt(2, 3);
    const qrTarget = rng.nextInt(2, 3);

    const riverbank = ensureZone(world, 'riverbank');
    let totalCount = 0;
    totalCount += spawnNightForageForZone(world.zones.homestead, rng, hsTarget);
    totalCount += spawnNightForageForZone(riverbank, rng, rbTarget);
    if (world.restorationStage >= 1) {
      const quarry = ensureZone(world, 'quarry');
      totalCount += spawnNightForageForZone(quarry, rng, qrTarget);
    }

    world.nightForageSpawnedDay = totalDay;
    if (totalCount > 0) {
      events.push({
        type: 'NIGHT_FORAGE_BLOOMED',
        zone: world.activeZone,
        count: totalCount,
      });
    }
  } else if (
    minuteOfDay >= NIGHT_FORAGE_MINUTE &&
    world.nightForageSpawnedDay === totalDay &&
    world.restorationStage >= 1 &&
    !world.zones.quarry
  ) {
    const rng = createRng(hashSeed(world.seed, totalDay, 0x4e494751));
    const qrTarget = rng.nextInt(2, 3);
    const quarry = ensureZone(world, 'quarry');
    const spawned = spawnNightForageForZone(quarry, rng, qrTarget);
    if (spawned > 0) {
      events.push({
        type: 'NIGHT_FORAGE_BLOOMED',
        zone: 'quarry',
        count: spawned,
      });
    }
  }

  return events;
}

export function clearUncollectedTimedDiscoveries(world: WorldState): void {
  for (const zone of Object.values(world.zones)) {
    if (!zone) continue;
    for (const tile of zone.tiles) {
      if (tile.digSpot) {
        delete tile.digSpot;
      }
      if (tile.forage && isNightGlowForageItemId(tile.forage.itemId)) {
        delete tile.forage;
      }
    }
  }
  delete world.afternoonSpotsSpawnedDay;
  delete world.nightForageSpawnedDay;
}

export function excavateDigSpot(
  world: WorldState,
  targetX: number,
  targetY: number,
  mode: 'hoe' | 'interact' = 'hoe',
): SimActionResult {
  const zone = getActiveZone(world);
  const tile = getTile(zone, targetX, targetY);
  if (!tile?.digSpot) {
    return { changed: false, events: [] };
  }

  if (!isWithinTileReach(world.player, targetX, targetY)) {
    return { changed: false, events: [], toastKey: 'toasts.outOfReach' };
  }

  const spot = tile.digSpot;
  const staminaCost = mode === 'interact' ? 0 : spot.kind === 'sparkle_soil' ? 1 : 0;
  if (staminaCost > 0) {
    world.player.stamina = Math.max(0, world.player.stamina - staminaCost);
  }

  delete tile.digSpot;

  const events: SimEvent[] = [];
  const dropEvent = deliverDropToPlayer(world, targetX, targetY, spot.itemId, 1, 0);
  events.push(dropEvent);
  events.push({
    type: 'DIG_SPOT_FOUND',
    zone: zone.id,
    x: targetX,
    y: targetY,
    kind: spot.kind,
    itemId: spot.itemId,
  });

  if (spot.noteId && getDriftNoteDef(spot.noteId)) {
    const display = ensureCurioDisplayState(world);
    if (!display.discoveredNotes.includes(spot.noteId)) {
      display.discoveredNotes.push(spot.noteId);
      events.push({
        type: 'DRIFT_NOTE_FOUND',
        noteId: spot.noteId,
        totalDiscovered: display.discoveredNotes.length,
      });
    }
  }

  return {
    changed: true,
    events,
  };
}

function grantMilestoneReward(
  world: WorldState,
  display: CurioDisplayState,
  milestone: CurioMilestoneDefinition,
): SimEvent[] {
  const rewardEvents: SimEvent[] = [];
  display.claimedMilestones.push(milestone.threshold);
  world.player.gold += milestone.rewardGold;
  world.totalGoldEarned += milestone.rewardGold;

  if (milestone.bonusMaxStamina > 0) {
    world.player.maxStamina = Math.min(
      MAX_STAMINA_HARD_CAP,
      world.player.maxStamina + milestone.bonusMaxStamina,
    );
    world.player.stamina = Math.min(
      world.player.maxStamina,
      world.player.stamina + milestone.bonusMaxStamina,
    );
  }

  for (const reward of milestone.rewardItems) {
    const drop = deliverDropToPlayer(
      world,
      world.player.x,
      world.player.y,
      reward.itemId,
      reward.count,
      0,
    );
    rewardEvents.push(drop);
  }

  return rewardEvents;
}

export function donateCurioToDisplay(world: WorldState, curioId: CurioId): SimActionResult {
  const def = getCurioDef(curioId);
  if (!def) {
    return { changed: false, events: [] };
  }

  const display = ensureCurioDisplayState(world);
  if (display.donatedCurios.includes(curioId)) {
    return { changed: false, events: [], toastKey: 'toasts.curioAlreadyDonated' };
  }

  if (countTotalItem(world.player.inventory, curioId) < 1) {
    return { changed: false, events: [], toastKey: 'toasts.curioMissingItem' };
  }

  const slotIndex = world.player.inventory.findIndex((s) => s?.itemId === curioId && s.count > 0);
  if (slotIndex < 0) {
    return { changed: false, events: [], toastKey: 'toasts.curioMissingItem' };
  }
  const removed = removeItemFromInventory(world.player.inventory, slotIndex, 1);
  if (!removed.changed) {
    return { changed: false, events: [] };
  }

  display.donatedCurios.push(curioId);
  const donatedCount = display.donatedCurios.length;

  const events: SimEvent[] = [];
  let reachedThreshold: number | undefined;
  for (const milestone of CURIO_MILESTONES) {
    if (donatedCount >= milestone.threshold && !display.claimedMilestones.includes(milestone.threshold)) {
      reachedThreshold = milestone.threshold;
      events.push(...grantMilestoneReward(world, display, milestone));
    }
  }

  events.unshift({
    type: 'CURIO_DONATED',
    curioId,
    donatedCount,
    ...(reachedThreshold !== undefined ? { milestoneThreshold: reachedThreshold } : {}),
  });

  return {
    changed: true,
    events,
    toastKey: reachedThreshold ? 'toasts.curioMilestoneReached' : 'toasts.curioDonated',
  };
}

export function claimCurioMilestone(world: WorldState, threshold: number): SimActionResult {
  const milestone = CURIO_MILESTONES.find((m) => m.threshold === threshold);
  if (!milestone) {
    return { changed: false, events: [] };
  }
  const display = ensureCurioDisplayState(world);
  if (
    display.donatedCurios.length < milestone.threshold ||
    display.claimedMilestones.includes(milestone.threshold)
  ) {
    return { changed: false, events: [] };
  }

  const events = grantMilestoneReward(world, display, milestone);
  return {
    changed: true,
    events,
    toastKey: 'toasts.curioMilestoneReached',
  };
}

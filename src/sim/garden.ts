import { GARDEN_DESIGNS, GARDEN_TINTS, type GardenPiece } from '../content/garden';
import { ITEMS } from '../content/items';
import { HOMESTEAD_ZONE } from '../content/zones/homestead';
import { GUESTS } from '../content/guests';
import type { SimActionResult, SimEvent } from './events';
import { getTile, isStairTile } from './grid';
import type { PlaceableState, WorldState, ZoneState } from './state';

const MILESTONES = [
  { goal: 'harvest', threshold: 1 },
  { goal: 'discover', threshold: 5 },
  { goal: 'restore', threshold: 1 },
  { goal: 'harvest', threshold: 12 },
  { goal: 'discover', threshold: 20 },
  { goal: 'restore', threshold: 3 },
] as const;

export const MAX_GARDEN_PIECES = 6 + 3 * MILESTONES.length;

export function gardenProgress(world: WorldState) {
  const discoveries = new Set(world.discoveredItems.filter((id) => Object.hasOwn(ITEMS, id)));
  const counts = {
    harvest: world.totalCropsHarvested,
    discover: discoveries.size,
    restore: world.restorationStage,
  };
  let capacity = 6;
  let next = null;
  for (const { goal, threshold } of MILESTONES) {
    const current = counts[goal];
    if (current >= threshold) capacity += 3;
    else if (!next) next = { goal, current, threshold };
  }
  const used = world.zones.homestead.tiles.filter((tile) => tile.placeable?.id === 'garden').length;
  return { used, capacity, next };
}

export function isGardenPiece(value: unknown): value is GardenPiece {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const piece = value as Partial<GardenPiece>;
  return Object.keys(value).length === 3 &&
    GARDEN_DESIGNS.some((id) => id === piece.design) &&
    GARDEN_TINTS.some((id) => id === piece.tint) &&
    (piece.rotation === 0 || piece.rotation === 1 || piece.rotation === 2 || piece.rotation === 3);
}

export function gardenHint(): SimActionResult {
  return { changed: false, events: [], toastKey: 'garden.editHint' };
}

export type GardenIssue = 'ground' | 'protected' | 'occupied' | 'soil' | 'full';

export function gardenSiteIssue(zone: ZoneState, x: number, y: number): GardenIssue | null {
  const tile = getTile(zone, x, y);
  if (!tile || zone.id !== 'homestead' || zone.width !== HOMESTEAD_ZONE.width ||
      zone.height !== HOMESTEAD_ZONE.height) return 'ground';
  const original = HOMESTEAD_ZONE.tiles[y * zone.width + x]!;
  if (tile.elevation !== 0 || original.elevation !== 0 || tile.waterDepth !== undefined ||
      (tile.ground !== 'grass' && tile.ground !== 'dirt') ||
      (original.ground !== 'grass' && original.ground !== 'dirt')) return 'ground';

  const covers = (rect: { x: number; y: number; width: number; height: number }) =>
    x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
  if (zone.props.some(covers) || zone.portals.some(covers) ||
      HOMESTEAD_ZONE.props.some(covers) || HOMESTEAD_ZONE.portals.some(covers) ||
      x < 2 || x >= zone.width - 2 || y < 2 || y >= 26 || isStairTile(zone, x, y) ||
      (x >= 16 && x <= 18 && y === 7) ||
      (x >= 4 && x <= 9 && y >= 10 && y <= 15) ||
      (x >= 3 && x <= 9 && y >= 17 && y <= 24)) return 'protected';

  if (tile.tilled || tile.crop || tile.watered || tile.fertilized) return 'soil';
  if (tile.obstacle || tile.forage || tile.digSpot ||
      (tile.placeable && tile.placeable.id !== 'garden')) return 'occupied';
  return null;
}

export function gardenPlacementIssue(world: WorldState, x: number, y: number): GardenIssue | null {
  if (world.activeZone !== 'homestead') return 'ground';
  const zone = world.zones.homestead;
  const issue = gardenSiteIssue(zone, x, y);
  if (issue || getTile(zone, x, y)?.placeable) return issue;
  const { used, capacity } = gardenProgress(world);
  return used >= capacity ? 'full' : null;
}

interface GardenEdit {
  x: number;
  y: number;
  before: PlaceableState | undefined;
  after: PlaceableState | undefined;
}

function writeGarden(world: WorldState, x: number, y: number, value?: PlaceableState): SimActionResult {
  const tile = getTile(world.zones.homestead, x, y)!;
  if (value) tile.placeable = value;
  else delete tile.placeable;
  const piece = value?.garden ?? null;
  const events: SimEvent[] = [{ type: 'GARDEN_CHANGED', zone: 'homestead', x, y, piece }];
  const visit = world.guests.today.find((v) => v.x === x && v.y === y);
  if (visit && GUESTS[visit.id].perch !== piece?.design) {
    world.guests.today = world.guests.today.filter((v) => v !== visit);
    events.push({ type: 'GUEST_LEFT', ...visit });
  }
  return { changed: true, events };
}

export class GardenEdits {
  private readonly history: GardenEdit[] = [];
  private readonly world: WorldState;
  private readonly zone: ZoneState;
  private readonly day: number;

  constructor(world: WorldState) {
    this.world = world;
    this.zone = world.zones.homestead;
    this.day = world.calendar.totalDay;
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  private current(world: WorldState): boolean {
    return world === this.world && world.activeZone === 'homestead' &&
      world.zones.homestead === this.zone && world.calendar.totalDay === this.day;
  }

  apply(world: WorldState, x: number, y: number, piece: GardenPiece | null): SimActionResult {
    if (!this.current(world) || gardenPlacementIssue(world, x, y) ||
        (piece !== null && !isGardenPiece(piece))) return { changed: false, events: [] };
    const before = getTile(this.zone, x, y)?.placeable;
    const old = before?.garden;
    if (!piece && !old) return { changed: false, events: [] };
    if (piece && old && old.design === piece.design && old.tint === piece.tint &&
        old.rotation === piece.rotation) return { changed: false, events: [] };
    const after = piece ? { id: 'garden', garden: { ...piece } } : undefined;
    this.history.push({ x, y, before, after });
    return writeGarden(world, x, y, after);
  }

  undo(world: WorldState): SimActionResult {
    const edit = this.history.at(-1);
    if (!edit || !this.current(world)) return { changed: false, events: [] };
    const { x, y, before, after } = edit;
    if (getTile(this.zone, x, y)?.placeable !== after || gardenPlacementIssue(world, x, y)) {
      return { changed: false, events: [] };
    }
    this.history.pop();
    return writeGarden(world, x, y, before);
  }
}

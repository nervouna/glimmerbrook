import type { ScoreView } from './ScoreStudio';
import type { GuestId } from '../content/guests';
import { guestForecast, inviteFirstHare } from '../sim/guests';
import {
  GARDEN_DESIGNS, GARDEN_TINTS, type GardenDesign, type GardenPiece, type GardenTint,
} from '../content/garden';
import type { SimActionResult } from '../sim/events';
import { GardenEdits, gardenPlacementIssue, gardenProgress } from '../sim/garden';
import { getTile } from '../sim/grid';
import type { WorldState } from '../sim/state';

type Tile = { x: number; y: number };

const STEPS = {
  up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0],
} as const;

function basketSite(world: WorldState): Tile | undefined {
  if (world.calendar.totalDay !== 1 || world.objectiveDismissed ||
      world.guests.records.hare || world.objectiveStep !== 3) return;
  const zone = world.zones.homestead;
  let closest: Tile | undefined;
  let distance = Infinity;
  const px = world.player.subX ?? world.player.x + 0.5;
  const py = world.player.subY ?? world.player.y + 0.5;
  for (const [index, tile] of zone.tiles.entries()) {
    if (!tile.watered || !tile.crop || tile.crop.withered) continue;
    for (const [dx, dy] of Object.values(STEPS)) {
      const x = index % zone.width + dx;
      const y = Math.floor(index / zone.width) + dy;
      const d = Math.abs(Math.hypot(x + 0.5 - px, y + 0.5 - py) - 1.2);
      if (d >= distance || getTile(zone, x, y)?.placeable || gardenPlacementIssue(world, x, y)) continue;
      closest = { x, y };
      distance = d;
    }
  }
  return closest;
}

export type GardenCommand =
  | 'customize'
  | 'score' | 'guide' | { locate: GuestId } | { listen: GuestId }
  | 'toggle' | 'place' | 'remove' | 'undo' | 'rotate' | 'tint' | 'sample' | 'view'
  | 'ccw' | 'cw' | keyof typeof STEPS
  | { design: GardenDesign } | { tint: GardenTint } | (Tile & { hover?: boolean });

const KEYS: Record<string, GardenCommand> = {
  KeyL: 'score', KeyH: 'guide', Escape: 'toggle', KeyB: 'toggle', KeyR: 'rotate', KeyT: 'tint', KeyZ: 'undo',
  KeyQ: 'ccw', KeyE: 'cw', KeyV: 'view', KeyF: 'sample',
  Delete: 'remove', Backspace: 'remove', KeyX: 'remove', Enter: 'place', Space: 'place',
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};

export function gardenKey(code: string, repeat: boolean): GardenCommand | undefined {
  const command = KEYS[code];
  if (repeat && (typeof command !== 'string' || !(command in STEPS))) return;
  if (code.startsWith('Digit')) {
    const design = GARDEN_DESIGNS[Number(code.slice(5)) - 1];
    if (design) return { design };
  }
  return command;
}

export class GardenStudio {
  private readonly edits: GardenEdits;
  private piece: GardenPiece = { design: 'birdbath', tint: 'brook', rotation: 0 };
  private selection: Tile;
  private hover: Tile | null = null;
  private focus: Tile;
  private overview = false;
  invitation = false;
  openingConcert = false;
  guide = false;
  score: ScoreView | null = null;
  private feedback: 'placed' | 'removed' | 'undone' | null = null;
  readonly savedYaw: number;
  readonly savedZoom: number;

  constructor(world: WorldState, yaw: number, zoom: number) {
    this.edits = new GardenEdits(world);
    this.savedYaw = yaw;
    this.savedZoom = zoom;
    const { x, y } = world.player;
    this.selection = { x, y: Math.min(y + 2, world.zones.homestead.height - 1) };
    const site = basketSite(world);
    if (site) {
      this.invitation = true;
      this.selection = site;
      this.piece = { design: 'berry_basket', tint: 'rose', rotation: 0 };
    }
    this.focus = this.selection;
  }

  private focusOn(tile: Tile) {
    this.hover = null;
    this.selection = tile;
    this.focus = tile;
  }

  snapshot(world: WorldState) {
    const { x, y } = this.hover ?? this.selection;
    const existing = getTile(world.zones.homestead, x, y)?.placeable?.garden;
    return {
      invitation: this.invitation, score: this.score,
      guests: world.guests, forecast: guestForecast(world), guide: this.guide, day: world.calendar.totalDay,
      x, y, existing, selection: this.selection, focus: this.focus, overview: this.overview, piece: this.piece,
      issue: gardenPlacementIssue(world, x, y),
      progress: gardenProgress(world),
      feedback: this.feedback,
      canUndo: this.edits.canUndo,
    };
  }

  run(world: WorldState, command: GardenCommand, yaw: number): SimActionResult | undefined {
    if (this.invitation && typeof command === 'object' && 'x' in command) return;
    this.invitation = false;
    if (command === 'customize') return;
    this.feedback = null;
    const target = this.hover ?? this.selection;
    const { x, y } = target;
    const { tint, rotation } = this.piece;
    if (command === 'guide') {
      this.guide = !this.guide;
      return;
    }
    if (typeof command === 'object') {
      if ('locate' in command) {
        const visit = world.guests.today.find((v) => v.id === command.locate);
        if (visit) {
          this.focusOn({ x: visit.x, y: visit.y });
          this.overview = false;
        }
        return;
      }
      if ('listen' in command) return;
      if ('x' in command) {
        const tile = { x: command.x, y: command.y };
        this.hover = command.hover ? tile : null;
        if (!command.hover) this.selection = tile;
        return;
      }
      this.piece = { ...this.piece, ...command };
      return;
    }
    switch (command) {
      case 'rotate':
        this.piece = { ...this.piece, rotation: ((rotation + 1) % 4) as GardenPiece['rotation'] };
        break;
      case 'tint': {
        const index = (GARDEN_TINTS.indexOf(tint) + 1) % GARDEN_TINTS.length;
        this.piece = { ...this.piece, tint: GARDEN_TINTS[index]! };
        break;
      }
      case 'sample':
        this.piece = getTile(world.zones.homestead, x, y)?.placeable?.garden ?? this.piece;
        break;
      case 'view':
        this.overview = !this.overview;
        this.focusOn(target);
        break;
      case 'cw':
      case 'ccw':
        this.focusOn(target);
        break;
      case 'up':
      case 'down':
      case 'left':
      case 'right': {
        const [dx, dy] = STEPS[command];
        const directions = [[dx, dy], [dy, -dx], [-dx, -dy], [-dy, dx]] as const;
        const [sx, sy] = directions[yaw]!;
        const { width, height } = world.zones.homestead;
        this.focusOn({
          x: Math.max(0, Math.min(width - 1, x + sx)),
          y: Math.max(0, Math.min(height - 1, y + sy)),
        });
        break;
      }
      case 'place':
      case 'remove': {
        const result = this.edits.apply(world, x, y, command === 'remove' ? null : this.piece);
        if (result.changed && command === 'place' && this.piece.design === 'berry_basket') {
          result.events.push(...inviteFirstHare(world, x, y));
        }
        if (result.changed) this.feedback = command === 'remove' ? 'removed' : 'placed';
        return result;
      }
      case 'undo': {
        const result = this.edits.undo(world);
        const event = result.events[0];
        if (event?.type === 'GARDEN_CHANGED') {
          this.focusOn({ x: event.x, y: event.y });
          this.feedback = 'undone';
        }
        return result;
      }
    }
  }
}

export type GardenSnapshot = ReturnType<GardenStudio['snapshot']>;

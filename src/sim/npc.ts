import { isToolItem } from '../content/items';
import {
  NPCS,
  NPC_IDS,
  type NpcScheduleWaypoint,
  getNpcScheduleForWeather,
} from '../content/npcs';
import type { SimActionResult, SimEvent } from './events';
import { getActiveFestival, getFestivalNpcWaypoint } from './festivals';
import {
  ensureZone,
  getTile,
  isElevationTransitionAllowed,
  isInBounds,
  isStaticTilePassableFrom,
  isStaticTileWalkable,
  isTilePassableFrom,
  isWalkable,
} from './grid';
import { consumeSelectedItem, getSelectedItem } from './inventory';
import {
  type CalendarState,
  type Direction,
  type NpcExpression,
  type NpcId,
  type NpcRuntimeState,
  type Quality,
  type Weather,
  type WorldState,
  type ZoneId,
  type ZonePortal,
  type ZoneState,
  createInitialDuskCompanionshipState,
} from './state';
import { builtPlan, projectStory } from './projects';
import { DAY_START_MINUTE } from './time';

export const DAILY_TALK_FRIENDSHIP = 15;
export const GIFT_LOVE_POINTS = 80;
export const GIFT_LIKE_POINTS = 45;
export const GIFT_NEUTRAL_POINTS = 20;
export const STAR_GIFT_MULTIPLIER = 1.25;
export const POINTS_PER_HEART = 100;
export const MAX_HEARTS = 5;
export const MAX_FRIENDSHIP_POINTS = POINTS_PER_HEART * MAX_HEARTS;
export const NPC_WALK_SPEED_TILES_PER_SEC = 2.4;

export type GiftReaction = 'love' | 'like' | 'neutral';

export interface NpcTalkResult extends SimActionResult {
  npcId: NpcId;
  dialogueKey: string;
  expression: NpcExpression;
  friendshipPoints: number;
  pointsAwarded: number;
}

export interface NpcGiftResult extends SimActionResult {
  npcId: NpcId;
  itemId?: string;
  reaction?: GiftReaction;
  expression?: NpcExpression;
  dialogueKey?: string;
  pointsAwarded: number;
  friendshipPoints: number;
}

export function getNpcHearts(friendshipPoints: number): number {
  return Math.max(0, Math.min(MAX_HEARTS, Math.floor(friendshipPoints / POINTS_PER_HEART)));
}

export function getNpcScheduleWaypoint(
  npcId: NpcId,
  minuteOfDay: number,
  weather: Weather,
  calendar?: Pick<CalendarState, 'season' | 'day'>,
): NpcScheduleWaypoint {
  if (calendar) {
    const festivalWp = getFestivalNpcWaypoint(npcId, calendar, minuteOfDay);
    if (festivalWp) {
      return festivalWp;
    }
  }
  const schedule = getNpcScheduleForWeather(npcId, weather);
  for (const wp of schedule) {
    if (minuteOfDay >= wp.startMinute && minuteOfDay < wp.endMinute) {
      return wp;
    }
  }
  if (minuteOfDay < (schedule[0]?.startMinute ?? DAY_START_MINUTE)) {
    return schedule[0]!;
  }
  return schedule[schedule.length - 1]!;
}

export function createInitialNpcStates(
  weather: Weather = 'sunny',
  minuteOfDay = DAY_START_MINUTE + 30,
  calendar?: Pick<CalendarState, 'season' | 'day'>,
): Record<NpcId, NpcRuntimeState> {
  const record = {} as Record<NpcId, NpcRuntimeState>;
  for (const id of NPC_IDS) {
    const wp = getNpcScheduleWaypoint(id, minuteOfDay, weather, calendar);
    record[id] = {
      id,
      zone: wp.zone,
      x: wp.x,
      y: wp.y,
      targetX: wp.x,
      targetY: wp.y,
      facing: wp.facing,
      friendshipPoints: 0,
      talkedToday: false,
      talkCountToday: 0,
      giftedToday: false,
      activity: wp.activity,
    };
  }
  return record;
}

interface TilePoint {
  x: number;
  y: number;
}

type PathMode = 'dynamic' | 'static';
type WalkableFn = (zone: ZoneState, x: number, y: number) => boolean;
type PassableFromFn = (
  zone: ZoneState,
  fromTx: number,
  fromTy: number,
  toTx: number,
  toTy: number,
) => boolean;

interface CachedNpcPath {
  zone: ZoneId;
  goalX: number;
  goalY: number;
  mode: PathMode;
  startTile: TilePoint;
  waypoints: TilePoint[];
  index: number;
  lastPosX: number;
  lastPosY: number;
}

interface AStarHeapNode {
  idx: number;
  f: number;
  h: number;
}

const ASTAR_NEIGHBORS: ReadonlyArray<{ dx: number; dy: number; cost: number }> = [
  { dx: 0, dy: -1, cost: 1 },
  { dx: 1, dy: 0, cost: 1 },
  { dx: 0, dy: 1, cost: 1 },
  { dx: -1, dy: 0, cost: 1 },
  { dx: 1, dy: -1, cost: Math.SQRT2 },
  { dx: 1, dy: 1, cost: Math.SQRT2 },
  { dx: -1, dy: 1, cost: Math.SQRT2 },
  { dx: -1, dy: -1, cost: Math.SQRT2 },
];

const npcPathCache = new WeakMap<WorldState, Map<NpcId, CachedNpcPath>>();

function clearWorldNpcPaths(world: WorldState): void {
  npcPathCache.delete(world);
}

function getWorldPathMap(world: WorldState): Map<NpcId, CachedNpcPath> {
  let map = npcPathCache.get(world);
  if (!map) {
    map = new Map<NpcId, CachedNpcPath>();
    npcPathCache.set(world, map);
  }
  return map;
}

function clearCachedNpcPath(world: WorldState, npcId: NpcId): void {
  npcPathCache.get(world)?.delete(npcId);
}

export function syncNpcsToScheduleImmediate(world: WorldState): void {
  clearWorldNpcPaths(world);
  for (const id of NPC_IDS) {
    const npc = world.npcs[id];
    const wp = getNpcScheduleWaypoint(id, world.calendar.minuteOfDay, world.weather, world.calendar);
    npc.zone = wp.zone;
    npc.x = wp.x;
    npc.y = wp.y;
    npc.targetX = wp.x;
    npc.targetY = wp.y;
    npc.facing = wp.facing;
    npc.activity = wp.activity;
  }
}

export function resetNpcsForNewDay(world: WorldState): void {
  clearWorldNpcPaths(world);
  for (const id of NPC_IDS) {
    const npc = world.npcs[id];
    npc.talkedToday = false;
    npc.talkCountToday = 0;
    npc.giftedToday = false;
  }
  world.duskCompanionshipDoneToday = createInitialDuskCompanionshipState();
  syncNpcsToScheduleImmediate(world);
}

function directionFromDelta(dx: number, dy: number, fallback: Direction): Direction {
  if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) {
    return fallback;
  }
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? 'east' : 'west';
  }
  return dy > 0 ? 'south' : 'north';
}

function clampTileCoord(value: number, limit: number): number {
  return Math.max(0, Math.min(limit - 1, Math.round(value)));
}

function octileDistance(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
}

function compareHeapNodes(a: AStarHeapNode, b: AStarHeapNode): number {
  const df = a.f - b.f;
  if (Math.abs(df) > 1e-9) {
    return df;
  }
  const dh = a.h - b.h;
  if (Math.abs(dh) > 1e-9) {
    return dh;
  }
  return a.idx - b.idx;
}

function pushHeapNode(heap: AStarHeapNode[], node: AStarHeapNode): void {
  heap.push(node);
  let i = heap.length - 1;
  while (i > 0) {
    const parentIdx = (i - 1) >> 1;
    if (compareHeapNodes(heap[i]!, heap[parentIdx]!) >= 0) {
      break;
    }
    const tmp = heap[i]!;
    heap[i] = heap[parentIdx]!;
    heap[parentIdx] = tmp;
    i = parentIdx;
  }
}

function popHeapNode(heap: AStarHeapNode[]): AStarHeapNode | undefined {
  if (heap.length === 0) {
    return undefined;
  }
  const top = heap[0]!;
  const last = heap.pop()!;
  if (heap.length > 0) {
    heap[0] = last;
    let i = 0;
    const len = heap.length;
    while (true) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      if (left < len && compareHeapNodes(heap[left]!, heap[smallest]!) < 0) {
        smallest = left;
      }
      if (right < len && compareHeapNodes(heap[right]!, heap[smallest]!) < 0) {
        smallest = right;
      }
      if (smallest === i) {
        break;
      }
      const tmp = heap[i]!;
      heap[i] = heap[smallest]!;
      heap[smallest] = tmp;
      i = smallest;
    }
  }
  return top;
}

function canStepBetweenTiles(
  zone: ZoneState,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  passableFrom: PassableFromFn,
): boolean {
  const dx = toX - fromX;
  const dy = toY - fromY;
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (dx === 0 && dy === 0)) {
    return false;
  }
  if (dx === 0 || dy === 0) {
    return passableFrom(zone, fromX, fromY, toX, toY);
  }
  const t00 = getTile(zone, fromX, fromY);
  const t10 = getTile(zone, fromX + dx, fromY);
  const t01 = getTile(zone, fromX, fromY + dy);
  const t11 = getTile(zone, toX, toY);
  if (!t00 || !t10 || !t01 || !t11) {
    return false;
  }
  if (
    t10.elevation !== t00.elevation ||
    t01.elevation !== t00.elevation ||
    t11.elevation !== t00.elevation
  ) {
    return false;
  }
  return (
    passableFrom(zone, fromX, fromY, fromX + dx, fromY) &&
    passableFrom(zone, fromX, fromY, fromX, fromY + dy) &&
    passableFrom(zone, fromX + dx, fromY, toX, toY) &&
    passableFrom(zone, fromX, fromY + dy, toX, toY)
  );
}

function findEscapePathToWalkable(
  zone: ZoneState,
  startX: number,
  startY: number,
  walkable: WalkableFn,
  requireElevationAllowed: boolean,
): TilePoint[] | null {
  if (walkable(zone, startX, startY)) {
    return [];
  }
  const width = zone.width;
  const total = width * zone.height;
  const visited = new Uint8Array(total);
  const parent = new Int32Array(total).fill(-1);
  const startIdx = startY * width + startX;
  const queue: TilePoint[] = [{ x: startX, y: startY }];
  visited[startIdx] = 1;

  const cardinalNeighbors = ASTAR_NEIGHBORS.slice(0, 4);
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head]!;
    head += 1;
    const curIdx = cur.y * width + cur.x;
    for (const { dx, dy } of cardinalNeighbors) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!isInBounds(zone, nx, ny)) {
        continue;
      }
      const nIdx = ny * width + nx;
      if (visited[nIdx]) {
        continue;
      }
      if (requireElevationAllowed && !isElevationTransitionAllowed(zone, cur.x, cur.y, nx, ny)) {
        continue;
      }
      parent[nIdx] = curIdx;
      if (walkable(zone, nx, ny)) {
        return reconstructTilePath(parent, startIdx, nIdx, width);
      }
      visited[nIdx] = 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

function reconstructTilePath(
  parent: Int32Array,
  startIdx: number,
  endIdx: number,
  width: number,
): TilePoint[] {
  const path: TilePoint[] = [];
  let cur = endIdx;
  while (cur !== -1 && cur !== startIdx) {
    path.push({ x: cur % width, y: Math.floor(cur / width) });
    cur = parent[cur]!;
  }
  path.reverse();
  return path;
}

function runGridAStar(
  zone: ZoneState,
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
  passableFrom: PassableFromFn,
  allowClosestFallback: boolean,
): { reachedGoal: boolean; path: TilePoint[] } {
  const width = zone.width;
  const total = width * zone.height;
  const gScore = new Float64Array(total).fill(Infinity);
  const parent = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const heap: AStarHeapNode[] = [];

  const startIdx = startY * width + startX;
  const startH = octileDistance(startX, startY, goalX, goalY);
  gScore[startIdx] = 0;
  pushHeapNode(heap, { idx: startIdx, f: startH, h: startH });

  let bestFallbackIdx = startIdx;
  let bestFallbackDistSq = (startX - goalX) ** 2 + (startY - goalY) ** 2;
  let bestFallbackG = 0;

  while (heap.length > 0) {
    const cur = popHeapNode(heap)!;
    if (closed[cur.idx]) {
      continue;
    }
    closed[cur.idx] = 1;

    const cx = cur.idx % width;
    const cy = Math.floor(cur.idx / width);
    if (cx === goalX && cy === goalY) {
      return {
        reachedGoal: true,
        path: reconstructTilePath(parent, startIdx, cur.idx, width),
      };
    }

    const curG = gScore[cur.idx]!;
    const distSq = (cx - goalX) ** 2 + (cy - goalY) ** 2;
    if (
      distSq < bestFallbackDistSq ||
      (distSq === bestFallbackDistSq &&
        (curG < bestFallbackG - 1e-9 ||
          (Math.abs(curG - bestFallbackG) <= 1e-9 && cur.idx < bestFallbackIdx)))
    ) {
      bestFallbackIdx = cur.idx;
      bestFallbackDistSq = distSq;
      bestFallbackG = curG;
    }

    for (const { dx, dy, cost } of ASTAR_NEIGHBORS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isInBounds(zone, nx, ny)) {
        continue;
      }
      const nIdx = ny * width + nx;
      if (closed[nIdx]) {
        continue;
      }
      if (!canStepBetweenTiles(zone, cx, cy, nx, ny, passableFrom)) {
        continue;
      }
      const tentativeG = curG + cost;
      if (tentativeG + 1e-9 < gScore[nIdx]!) {
        gScore[nIdx] = tentativeG;
        parent[nIdx] = cur.idx;
        const nh = octileDistance(nx, ny, goalX, goalY);
        pushHeapNode(heap, { idx: nIdx, f: tentativeG + nh, h: nh });
      }
    }
  }

  if (!allowClosestFallback) {
    return { reachedGoal: false, path: [] };
  }
  return {
    reachedGoal: false,
    path: reconstructTilePath(parent, startIdx, bestFallbackIdx, width),
  };
}

function planNpcPathWithMode(
  zone: ZoneState,
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
): { path: TilePoint[]; mode: PathMode } {
  const sx = clampTileCoord(startX, zone.width);
  const sy = clampTileCoord(startY, zone.height);
  const gx = clampTileCoord(goalX, zone.width);
  const gy = clampTileCoord(goalY, zone.height);

  if (sx === gx && sy === gy) {
    return { path: [], mode: isWalkable(zone, sx, sy) ? 'dynamic' : 'static' };
  }

  const startStaticWalkable = isStaticTileWalkable(zone, sx, sy);

  if (isWalkable(zone, gx, gy)) {
    if (startStaticWalkable) {
      const dynRes = runGridAStar(zone, sx, sy, gx, gy, isTilePassableFrom, false);
      if (dynRes.reachedGoal) {
        return { path: dynRes.path, mode: 'dynamic' };
      }
    } else {
      const dynEscape = findEscapePathToWalkable(zone, sx, sy, isWalkable, true);
      if (dynEscape && dynEscape.length > 0) {
        const dynStart = dynEscape[dynEscape.length - 1]!;
        const dynRes = runGridAStar(zone, dynStart.x, dynStart.y, gx, gy, isTilePassableFrom, false);
        if (dynRes.reachedGoal) {
          return { path: [...dynEscape, ...dynRes.path], mode: 'dynamic' };
        }
      }
    }
  }

  if (startStaticWalkable) {
    const staticRes = runGridAStar(zone, sx, sy, gx, gy, isStaticTilePassableFrom, true);
    return { path: staticRes.path, mode: 'static' };
  }

  const staticEscape =
    findEscapePathToWalkable(zone, sx, sy, isStaticTileWalkable, true) ??
    findEscapePathToWalkable(zone, sx, sy, isStaticTileWalkable, false);
  if (!staticEscape || staticEscape.length === 0) {
    return { path: [], mode: 'static' };
  }
  const staticStart = staticEscape[staticEscape.length - 1]!;
  const staticRes = runGridAStar(
    zone,
    staticStart.x,
    staticStart.y,
    gx,
    gy,
    isStaticTilePassableFrom,
    true,
  );
  return { path: [...staticEscape, ...staticRes.path], mode: 'static' };
}

export function findNpcPath(
  zone: ZoneState,
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
): Array<{ x: number; y: number }> {
  return planNpcPathWithMode(zone, startX, startY, goalX, goalY).path;
}

function findNextPortalToward(
  world: WorldState,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
): ZonePortal | undefined {
  const fromZone = ensureZone(world, fromZoneId);
  const direct = fromZone.portals.find((p) => p.targetZone === toZoneId);
  if (direct) {
    return direct;
  }
  // Multi-hop via Homestead (e.g. riverbank <-> quarry or square <-> quarry)
  return fromZone.portals.find((p) => p.targetZone === 'homestead');
}

function pickPortalGoalTile(
  zone: ZoneState,
  portal: ZonePortal,
  npcX: number,
  npcY: number,
  cached: CachedNpcPath | undefined,
): TilePoint {
  if (
    cached &&
    cached.zone === zone.id &&
    cached.goalX >= portal.x &&
    cached.goalX < portal.x + portal.width &&
    cached.goalY >= portal.y &&
    cached.goalY < portal.y + portal.height &&
    isWalkable(zone, cached.goalX, cached.goalY)
  ) {
    return { x: cached.goalX, y: cached.goalY };
  }

  let bestWalkable: TilePoint | null = null;
  let bestWalkableDist = Infinity;
  let bestStatic: TilePoint | null = null;
  let bestStaticDist = Infinity;

  for (let py = portal.y; py < portal.y + portal.height; py += 1) {
    for (let px = portal.x; px < portal.x + portal.width; px += 1) {
      const dist = Math.hypot(px - npcX, py - npcY);
      if (isWalkable(zone, px, py)) {
        if (dist < bestWalkableDist - 1e-9) {
          bestWalkableDist = dist;
          bestWalkable = { x: px, y: py };
        }
      } else if (isStaticTileWalkable(zone, px, py)) {
        if (dist < bestStaticDist - 1e-9) {
          bestStaticDist = dist;
          bestStatic = { x: px, y: py };
        }
      }
    }
  }

  return bestWalkable ?? bestStatic ?? { x: portal.x, y: portal.y };
}

function distanceToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-12) {
    return Math.hypot(px - ax, py - ay);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function isCachedPathValid(
  zone: ZoneState,
  npc: NpcRuntimeState,
  goalX: number,
  goalY: number,
  cached: CachedNpcPath | undefined,
): cached is CachedNpcPath {
  if (!cached) {
    return false;
  }
  if (cached.zone !== zone.id || cached.goalX !== goalX || cached.goalY !== goalY) {
    return false;
  }
  if (Math.hypot(npc.x - cached.lastPosX, npc.y - cached.lastPosY) > 1e-4) {
    return false;
  }
  const curTx = clampTileCoord(npc.x, zone.width);
  const curTy = clampTileCoord(npc.y, zone.height);
  if (cached.index < cached.waypoints.length) {
    const prev = cached.index === 0 ? cached.startTile : cached.waypoints[cached.index - 1]!;
    const next = cached.waypoints[cached.index]!;
    if (distanceToSegment(npc.x, npc.y, prev.x, prev.y, next.x, next.y) > 0.25) {
      return false;
    }
    const walkable = cached.mode === 'dynamic' ? isWalkable : isStaticTileWalkable;
    const passableFrom = cached.mode === 'dynamic' ? isTilePassableFrom : isStaticTilePassableFrom;
    if (cached.index > 0 && !walkable(zone, prev.x, prev.y)) {
      return false;
    }
    if (
      !isElevationTransitionAllowed(zone, curTx, curTy, prev.x, prev.y) ||
      !isElevationTransitionAllowed(zone, curTx, curTy, next.x, next.y)
    ) {
      return false;
    }
    if (!canStepBetweenTiles(zone, prev.x, prev.y, next.x, next.y, passableFrom)) {
      return false;
    }
  } else {
    const last = cached.waypoints[cached.waypoints.length - 1];
    if (!last && (curTx !== goalX || curTy !== goalY)) {
      return false;
    }
  }
  return true;
}

export function updateNpcsForTime(world: WorldState, dt: number): void {
  const safeDt = Math.max(0, dt);

  for (const id of NPC_IDS) {
    const npc = world.npcs[id];
    const wp = getNpcScheduleWaypoint(id, world.calendar.minuteOfDay, world.weather, world.calendar);
    npc.activity = wp.activity;

    if (safeDt <= 0) {
      continue;
    }

    const pathMap = getWorldPathMap(world);
    let remainingDist = NPC_WALK_SPEED_TILES_PER_SEC * safeDt;
    for (let hop = 0; hop < 3 && remainingDist > 1e-5; hop += 1) {
      const zone = ensureZone(world, npc.zone);
      const isFinalZone = npc.zone === wp.zone;
      let portal: ZonePortal | undefined;
      let goalX: number;
      let goalY: number;

      if (isFinalZone) {
        goalX = wp.x;
        goalY = wp.y;
        npc.targetX = wp.x;
        npc.targetY = wp.y;
      } else {
        portal = findNextPortalToward(world, npc.zone, wp.zone);
        if (!portal) {
          npc.zone = wp.zone;
          npc.x = wp.x;
          npc.y = wp.y;
          npc.targetX = wp.x;
          npc.targetY = wp.y;
          npc.facing = wp.facing;
          clearCachedNpcPath(world, id);
          break;
        }
        const portalGoal = pickPortalGoalTile(zone, portal, npc.x, npc.y, pathMap.get(id));
        goalX = portalGoal.x;
        goalY = portalGoal.y;
        npc.targetX = goalX;
        npc.targetY = goalY;
      }

      if (Math.hypot(goalX - npc.x, goalY - npc.y) < 1e-4) {
        if (isFinalZone) {
          npc.x = wp.x;
          npc.y = wp.y;
          npc.facing = wp.facing;
          clearCachedNpcPath(world, id);
          break;
        }
        npc.zone = portal!.targetZone;
        npc.x = portal!.targetX;
        npc.y = portal!.targetY;
        npc.targetX = wp.x;
        npc.targetY = wp.y;
        clearCachedNpcPath(world, id);
        continue;
      }

      let cached = pathMap.get(id);
      if (!isCachedPathValid(zone, npc, goalX, goalY, cached)) {
        const planned = planNpcPathWithMode(zone, npc.x, npc.y, goalX, goalY);
        cached = {
          zone: zone.id,
          goalX,
          goalY,
          mode: planned.mode,
          startTile: {
            x: clampTileCoord(npc.x, zone.width),
            y: clampTileCoord(npc.y, zone.height),
          },
          waypoints: planned.path,
          index: 0,
          lastPosX: npc.x,
          lastPosY: npc.y,
        };
        pathMap.set(id, cached);
      }

      let transitionedPortal = false;
      while (remainingDist > 1e-5) {
        if (cached.index >= cached.waypoints.length && cached.waypoints.length > 0) {
          const atGoal = Math.hypot(goalX - npc.x, goalY - npc.y) < 1e-4;
          if (!atGoal) {
            npc.facing = directionFromDelta(goalX - npc.x, goalY - npc.y, wp.facing);
            cached.lastPosX = npc.x;
            cached.lastPosY = npc.y;
            remainingDist = 0;
            break;
          }
        }

        const stepTarget =
          cached.index < cached.waypoints.length
            ? cached.waypoints[cached.index]!
            : { x: goalX, y: goalY };
        const dx = stepTarget.x - npc.x;
        const dy = stepTarget.y - npc.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= remainingDist || dist < 1e-4) {
          remainingDist -= dist;
          npc.x = stepTarget.x;
          npc.y = stepTarget.y;
          if (dist >= 1e-4) {
            npc.facing = directionFromDelta(dx, dy, npc.facing);
          }
          if (cached.index < cached.waypoints.length) {
            cached.index += 1;
          }
          cached.lastPosX = npc.x;
          cached.lastPosY = npc.y;

          const reachedGoal =
            cached.index >= cached.waypoints.length &&
            Math.hypot(goalX - npc.x, goalY - npc.y) < 1e-4;
          if (reachedGoal) {
            if (isFinalZone) {
              npc.x = wp.x;
              npc.y = wp.y;
              npc.facing = wp.facing;
              clearCachedNpcPath(world, id);
              remainingDist = 0;
            } else {
              npc.zone = portal!.targetZone;
              npc.x = portal!.targetX;
              npc.y = portal!.targetY;
              npc.targetX = wp.x;
              npc.targetY = wp.y;
              clearCachedNpcPath(world, id);
              transitionedPortal = true;
            }
            break;
          }
        } else {
          npc.x += (dx / dist) * remainingDist;
          npc.y += (dy / dist) * remainingDist;
          npc.facing = directionFromDelta(dx, dy, npc.facing);
          cached.lastPosX = npc.x;
          cached.lastPosY = npc.y;
          remainingDist = 0;
        }
      }

      if (!transitionedPortal) {
        break;
      }
    }
  }
}

export function faceNpcTowardPlayer(world: WorldState, npc: NpcRuntimeState): void {
  if (npc.zone !== world.activeZone) {
    return;
  }
  const px = world.player.subX ?? world.player.x + 0.5;
  const pz = world.player.subY ?? world.player.y + 0.5;
  const dx = px - (npc.x + 0.5);
  const dy = pz - (npc.y + 0.5);
  npc.facing = directionFromDelta(dx, dy, npc.facing);
}

export function resolveNpcDialogue(
  world: WorldState,
  npcId: NpcId,
): { dialogueKey: string; expression: NpcExpression } {
  const activeFestival = getActiveFestival(world);
  if (activeFestival) {
    return {
      dialogueKey: `festivals.dialogue.${activeFestival.id}.${npcId}`,
      expression: activeFestival.id === 'lantern_night' && npcId === 'sora' ? 'surprised' : 'happy',
    };
  }

  const npc = world.npcs[npcId];
  const talkCountToday = npc.talkCountToday ?? 0;
  const project = world.projects[npcId];
  const plan = builtPlan(project);
  if (project?.stage === 'built') {
    return { dialogueKey: projectStory(npcId, project), expression: 'surprised' };
  }
  if (plan && world.ensemblePlayed && talkCountToday % 3 === 0) {
    return { dialogueKey: `projects.${npcId}.ensemble`, expression: 'happy' };
  }
  if (project?.stage === 'planned' && talkCountToday === 1) {
    return { dialogueKey: projectStory(npcId, project), expression: 'happy' };
  }
  if (plan && talkCountToday % 3 === 1) {
    return { dialogueKey: `projects.${npcId}.${plan}.callback`, expression: 'happy' };
  }
  if (talkCountToday >= 1) {
    const followupVariant = talkCountToday % 2 === 1 ? 1 : 2;
    return {
      dialogueKey: `npcs.dialogue.${npcId}.followup_${followupVariant}`,
      expression: followupVariant === 1 && npcId !== 'sora' ? 'happy' : 'neutral',
    };
  }

  const hearts = getNpcHearts(npc.friendshipPoints);
  const { season, day, minuteOfDay } = world.calendar;
  const { weather, restorationStage } = world;

  if (weather === 'rainy') {
    const key =
      season === 'winter'
        ? `npcs.dialogue.${npcId}.snowfall`
        : `npcs.dialogue.${npcId}.rainy`;
    return {
      dialogueKey: key,
      expression: npcId === 'sora' ? 'happy' : 'neutral',
    };
  }

  if (restorationStage > 0 && day % 3 === 0) {
    const stageKey = Math.min(4, restorationStage);
    return {
      dialogueKey: `npcs.dialogue.${npcId}.restoration_${stageKey}`,
      expression: stageKey >= 3 ? 'surprised' : 'happy',
    };
  }

  if (hearts >= 3 && day % 2 === 0) {
    return {
      dialogueKey: `npcs.dialogue.${npcId}.hearts_high`,
      expression: 'happy',
    };
  }

  if (hearts >= 1 && hearts < 3 && day % 2 === 0) {
    return {
      dialogueKey: `npcs.dialogue.${npcId}.hearts_mid`,
      expression: 'happy',
    };
  }

  if (weather === 'breezy' && day % 3 === 1) {
    return {
      dialogueKey: `npcs.dialogue.${npcId}.breezy`,
      expression: 'happy',
    };
  }

  if (minuteOfDay >= 1080) {
    return {
      dialogueKey: `npcs.dialogue.${npcId}.evening`,
      expression: npcId === 'sora' ? 'neutral' : 'happy',
    };
  }

  if (minuteOfDay >= 720 && day % 2 === 1) {
    return {
      dialogueKey: `npcs.dialogue.${npcId}.afternoon`,
      expression: npcId === 'sora' ? 'neutral' : 'happy',
    };
  }

  const variant = day % 2 === 0 ? 2 : 1;
  return {
    dialogueKey: `npcs.dialogue.${npcId}.${season}_${variant}`,
    expression: variant === 1 && npcId !== 'sora' ? 'happy' : 'neutral',
  };
}

export function talkToNpc(world: WorldState, npcId: NpcId): NpcTalkResult {
  const npc = world.npcs[npcId];
  faceNpcTowardPlayer(world, npc);

  let pointsAwarded = 0;
  if (!npc.talkedToday) {
    npc.talkedToday = true;
    const prev = npc.friendshipPoints;
    npc.friendshipPoints = Math.min(MAX_FRIENDSHIP_POINTS, prev + DAILY_TALK_FRIENDSHIP);
    pointsAwarded = npc.friendshipPoints - prev;
  }

  const { dialogueKey, expression } = resolveNpcDialogue(world, npcId);
  npc.talkCountToday = (npc.talkCountToday ?? 0) + 1;
  const events: SimEvent[] = [];
  const project = world.projects[npcId];
  if (project?.stage === 'built' && dialogueKey === projectStory(npcId, project)) {
    world.projects = { ...world.projects, [npcId]: { ...project, stage: 'seen' } };
    events.push({ type: 'PROJECT_REVEALED', npcId, plan: project.plan, totalMinutes: world.calendar.totalMinutes });
  }
  return {
    changed: true,
    events,
    npcId,
    dialogueKey,
    expression,
    friendshipPoints: npc.friendshipPoints,
    pointsAwarded,
  };
}

export function evaluateNpcGift(
  npcId: NpcId,
  itemId: string,
  quality: Quality,
): { reaction: GiftReaction; points: number; expression: NpcExpression } {
  const def = NPCS[npcId];
  const mult = quality === 1 ? STAR_GIFT_MULTIPLIER : 1;

  if (def.lovedGifts.includes(itemId)) {
    return {
      reaction: 'love',
      points: Math.round(GIFT_LOVE_POINTS * mult),
      expression: 'surprised',
    };
  }
  if (def.likedGifts.includes(itemId)) {
    return {
      reaction: 'like',
      points: Math.round(GIFT_LIKE_POINTS * mult),
      expression: 'happy',
    };
  }
  return {
    reaction: 'neutral',
    points: Math.round(GIFT_NEUTRAL_POINTS * mult),
    expression: 'neutral',
  };
}

export function giftSelectedItemToNpc(world: WorldState, npcId: NpcId): NpcGiftResult {
  const npc = world.npcs[npcId];
  const selected = getSelectedItem(world.player);

  if (!selected) {
    return {
      changed: false,
      events: [],
      npcId,
      toastKey: 'toasts.giftEmptyHand',
      pointsAwarded: 0,
      friendshipPoints: npc.friendshipPoints,
    };
  }

  if (isToolItem(selected.itemId)) {
    return {
      changed: false,
      events: [],
      npcId,
      toastKey: 'toasts.cannotGiftTool',
      pointsAwarded: 0,
      friendshipPoints: npc.friendshipPoints,
    };
  }

  if (npc.giftedToday) {
    return {
      changed: false,
      events: [],
      npcId,
      toastKey: 'toasts.alreadyGiftedToday',
      pointsAwarded: 0,
      friendshipPoints: npc.friendshipPoints,
    };
  }

  const consumed = consumeSelectedItem(world, 1);
  if (!consumed.changed || !consumed.consumed) {
    return {
      changed: false,
      events: [],
      npcId,
      pointsAwarded: 0,
      friendshipPoints: npc.friendshipPoints,
    };
  }

  const giftedItem = consumed.consumed;
  const evaluation = evaluateNpcGift(npcId, giftedItem.itemId, giftedItem.quality);
  npc.giftedToday = true;
  npc.friendshipPoints = Math.min(MAX_FRIENDSHIP_POINTS, npc.friendshipPoints + evaluation.points);
  faceNpcTowardPlayer(world, npc);

  const event: SimEvent = {
    type: 'NPC_GIFTED',
    npcId,
    itemId: giftedItem.itemId,
    reaction: evaluation.reaction,
  };

  return {
    changed: true,
    events: [event],
    npcId,
    itemId: giftedItem.itemId,
    reaction: evaluation.reaction,
    expression: evaluation.expression,
    dialogueKey: `npcs.giftReactions.${npcId}.${evaluation.reaction}`,
    pointsAwarded: evaluation.points,
    friendshipPoints: npc.friendshipPoints,
  };
}

import { isToolItem } from '../content/items';
import {
  NPCS,
  NPC_IDS,
  type NpcScheduleWaypoint,
  getNpcScheduleForWeather,
} from '../content/npcs';
import type { SimActionResult, SimEvent } from './events';
import { getActiveFestival, getFestivalNpcWaypoint } from './festivals';
import { ensureZone } from './grid';
import { consumeSelectedItem, getSelectedItem } from './inventory';
import type {
  CalendarState,
  Direction,
  NpcExpression,
  NpcId,
  NpcRuntimeState,
  Quality,
  Weather,
  WorldState,
  ZoneId,
  ZonePortal,
} from './state';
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

export function syncNpcsToScheduleImmediate(world: WorldState): void {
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
  for (const id of NPC_IDS) {
    const npc = world.npcs[id];
    npc.talkedToday = false;
    npc.talkCountToday = 0;
    npc.giftedToday = false;
  }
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

export function updateNpcsForTime(world: WorldState, dt: number): void {
  const safeDt = Math.max(0, dt);

  for (const id of NPC_IDS) {
    const npc = world.npcs[id];
    const wp = getNpcScheduleWaypoint(id, world.calendar.minuteOfDay, world.weather, world.calendar);
    npc.activity = wp.activity;

    if (safeDt <= 0) {
      continue;
    }

    let remainingDist = NPC_WALK_SPEED_TILES_PER_SEC * safeDt;
    for (let hop = 0; hop < 3 && remainingDist > 1e-5; hop += 1) {
      if (npc.zone === wp.zone) {
        npc.targetX = wp.x;
        npc.targetY = wp.y;
        const dx = wp.x - npc.x;
        const dy = wp.y - npc.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= remainingDist || dist < 1e-4) {
          npc.x = wp.x;
          npc.y = wp.y;
          npc.facing = wp.facing;
        } else {
          npc.x += (dx / dist) * remainingDist;
          npc.y += (dy / dist) * remainingDist;
          npc.facing = directionFromDelta(dx, dy, npc.facing);
        }
        break;
      }

      const portal = findNextPortalToward(world, npc.zone, wp.zone);
      if (!portal) {
        npc.zone = wp.zone;
        npc.x = wp.x;
        npc.y = wp.y;
        npc.targetX = wp.x;
        npc.targetY = wp.y;
        npc.facing = wp.facing;
        break;
      }

      const px = portal.x + (portal.width - 1) * 0.5;
      const py = portal.y + (portal.height - 1) * 0.5;
      npc.targetX = px;
      npc.targetY = py;
      const dx = px - npc.x;
      const dy = py - npc.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= remainingDist) {
        remainingDist -= dist;
        npc.zone = portal.targetZone;
        npc.x = portal.targetX;
        npc.y = portal.targetY;
        npc.targetX = wp.x;
        npc.targetY = wp.y;
      } else {
        npc.x += (dx / dist) * remainingDist;
        npc.y += (dy / dist) * remainingDist;
        npc.facing = directionFromDelta(dx, dy, npc.facing);
        remainingDist = 0;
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
  return {
    changed: true,
    events: [],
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

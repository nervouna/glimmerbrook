import { applyTimedBuff } from './buffs';
import type { SimActionResult, SimEvent } from './events';
import { MAX_FRIENDSHIP_POINTS, faceNpcTowardPlayer, getNpcScheduleWaypoint } from './npc';
import { ensureDailySketch } from './sketches';
import type {
  BuffKind,
  DuskRitualId,
  NpcExpression,
  NpcId,
  SketchPromptId,
  Weather,
  WorldState,
} from './state';
import { DAYS_PER_SEASON, SEASON_ORDER } from './time';

export const DUSK_COMPANIONSHIP_START_MINUTE = 990;
export const DUSK_COMPANIONSHIP_END_MINUTE = 1230;
export const COMPANIONSHIP_FRIENDSHIP_BONUS = 15;
export const COMPANIONSHIP_STAMINA_BONUS = 10;
export const COMPANIONSHIP_BUFF_DURATION_MINUTES = 240;

interface DuskRitualConfig {
  readonly ritualId: DuskRitualId;
  readonly buffKind: BuffKind;
  readonly buffPotency: number;
  readonly buffSourceItemId: string;
}

const DUSK_RITUAL_BY_NPC: Record<NpcId, DuskRitualConfig> = {
  mina: {
    ritualId: 'tend_flowerbeds',
    buffKind: 'luck',
    buffPotency: 0.1,
    buffSourceItemId: 'tulip',
  },
  bram: {
    ritualId: 'bridge_overlook_chat',
    buffKind: 'stamina_saver',
    buffPotency: 1,
    buffSourceItemId: 'copper_bar',
  },
  sora: {
    ritualId: 'riverbank_twilight',
    buffKind: 'fishing',
    buffPotency: 0.06,
    buffSourceItemId: 'rainbow_trout',
  },
  oren: {
    ritualId: 'light_evening_lanterns',
    buffKind: 'speed',
    buffPotency: 0.12,
    buffSourceItemId: 'firefly_jar',
  },
};

export interface DuskCompanionshipResult extends SimActionResult {
  npcId: NpcId;
  ritualId: DuskRitualId;
  dialogueKey: string;
  expression: NpcExpression;
  friendshipPoints: number;
  pointsAwarded: number;
  staminaRestored: number;
  buffKind: BuffKind;
  buffPotency: number;
  buffDurationMinutes: number;
  tomorrowWeather?: Weather;
  sketchPromptId?: SketchPromptId;
}

export function getDuskRitualId(npcId: NpcId): DuskRitualId {
  return DUSK_RITUAL_BY_NPC[npcId].ritualId;
}

export function isDuskCompanionshipAvailable(world: WorldState, npcId: NpcId): boolean {
  const minute = world.calendar.minuteOfDay;
  if (minute < DUSK_COMPANIONSHIP_START_MINUTE || minute > DUSK_COMPANIONSHIP_END_MINUTE) {
    return false;
  }
  if (world.duskCompanionshipDoneToday?.[npcId]) {
    return false;
  }
  const npc = world.npcs[npcId];
  if (!npc) {
    return false;
  }
  const wp = getNpcScheduleWaypoint(npcId, minute, world.weather, world.calendar);
  return Boolean(wp);
}

function resolveBramWeatherDialogueKey(world: WorldState): string {
  const nextSeason =
    world.calendar.day >= DAYS_PER_SEASON
      ? SEASON_ORDER[(SEASON_ORDER.indexOf(world.calendar.season) + 1) % SEASON_ORDER.length]!
      : world.calendar.season;
  if (world.tomorrowWeather === 'rainy' && nextSeason === 'winter') {
    return 'companionship.dialogue.bram_snowfall';
  }
  return `companionship.dialogue.bram_${world.tomorrowWeather}`;
}

export function performDuskCompanionship(
  world: WorldState,
  npcId: NpcId,
): DuskCompanionshipResult {
  const config = DUSK_RITUAL_BY_NPC[npcId];
  const npc = world.npcs[npcId];

  if (!isDuskCompanionshipAvailable(world, npcId)) {
    const alreadyDone = Boolean(world.duskCompanionshipDoneToday?.[npcId]);
    return {
      changed: false,
      events: [],
      toastKey: alreadyDone
        ? 'toasts.companionshipAlreadyDone'
        : 'toasts.companionshipUnavailable',
      npcId,
      ritualId: config.ritualId,
      dialogueKey: `companionship.dialogue.${npcId}`,
      expression: 'neutral',
      friendshipPoints: npc.friendshipPoints,
      pointsAwarded: 0,
      staminaRestored: 0,
      buffKind: config.buffKind,
      buffPotency: config.buffPotency,
      buffDurationMinutes: COMPANIONSHIP_BUFF_DURATION_MINUTES,
    };
  }

  if (!world.duskCompanionshipDoneToday) {
    world.duskCompanionshipDoneToday = {};
  }
  world.duskCompanionshipDoneToday[npcId] = true;
  faceNpcTowardPlayer(world, npc);

  const prevFriendship = npc.friendshipPoints;
  npc.friendshipPoints = Math.min(
    MAX_FRIENDSHIP_POINTS,
    prevFriendship + COMPANIONSHIP_FRIENDSHIP_BONUS,
  );
  const pointsAwarded = npc.friendshipPoints - prevFriendship;

  const prevStamina = world.player.stamina;
  world.player.stamina = Math.min(
    world.player.maxStamina,
    prevStamina + COMPANIONSHIP_STAMINA_BONUS,
  );
  const staminaRestored = world.player.stamina - prevStamina;

  const buffEvent = applyTimedBuff(
    world,
    config.buffKind,
    config.buffSourceItemId,
    config.buffPotency,
    COMPANIONSHIP_BUFF_DURATION_MINUTES,
    { preserveHigherPotency: true },
  );

  let dialogueKey = `companionship.dialogue.${npcId}`;
  let tomorrowWeather: Weather | undefined;
  let sketchPromptId: SketchPromptId | undefined;

  if (npcId === 'bram') {
    tomorrowWeather = world.tomorrowWeather;
    dialogueKey = resolveBramWeatherDialogueKey(world);
  } else if (npcId === 'sora') {
    const dailySketch = ensureDailySketch(world);
    if (!dailySketch.completed) {
      sketchPromptId = dailySketch.promptId;
      dialogueKey = 'companionship.dialogue.sora_sketch_hint';
    } else {
      dialogueKey = 'companionship.dialogue.sora_sketch_done';
    }
  }

  const events: SimEvent[] = [];
  if (buffEvent) {
    events.push(buffEvent);
  }
  events.push({
    type: 'DUSK_COMPANIONSHIP_COMPLETED',
    npcId,
    zone: npc.zone,
    ritualId: config.ritualId,
  });

  return {
    changed: true,
    events,
    npcId,
    ritualId: config.ritualId,
    dialogueKey,
    expression: 'happy',
    friendshipPoints: npc.friendshipPoints,
    pointsAwarded,
    staminaRestored,
    buffKind: config.buffKind,
    buffPotency: config.buffPotency,
    buffDurationMinutes: COMPANIONSHIP_BUFF_DURATION_MINUTES,
    ...(tomorrowWeather !== undefined ? { tomorrowWeather } : {}),
    ...(sketchPromptId !== undefined ? { sketchPromptId } : {}),
  };
}

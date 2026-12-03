import {
  SKETCH_PROMPT_LIST,
  type SketchPromptDefinition,
  getSketchPromptDef,
} from '../content/sketches';
import type { SimActionResult, SimEvent } from './events';
import { MAX_FRIENDSHIP_POINTS } from './npc';
import { createRng, hashSeed } from './rng';
import type {
  DailySketchState,
  PhotoAlbumEntry,
  SketchPromptId,
  Weather,
  WorldState,
  ZoneId,
} from './state';

export const MAX_PHOTO_ALBUM_ENTRIES = 18;
export const SKETCH_COMMISSION_FRIENDSHIP_BONUS = 25;
export const COZY_FRAMED_MAX_ZOOM = 16;

export interface PhotoCaptureContext {
  zone: ZoneId;
  focusX: number;
  focusY: number;
  minuteOfDay: number;
  weather: Weather;
  cameraZoom: number;
  thumbnailDataUrl?: string;
  captionKey?: string;
}

export interface SketchChecklistEvaluation {
  prompt: SketchPromptDefinition;
  zoneMatched: boolean;
  moodMatched: boolean;
  framingMatched: boolean;
  potentialStars: 0 | 1 | 2 | 3;
  completed: boolean;
  bestStars: 0 | 1 | 2 | 3;
}

export interface PhotoEvaluationResult extends SimActionResult {
  entry: PhotoAlbumEntry;
  promptId: SketchPromptId;
  commissionMatched: boolean;
  zoneMatched: boolean;
  moodMatched: boolean;
  framingMatched: boolean;
  stars: 0 | 1 | 2 | 3;
  goldAwarded: number;
  friendshipAwarded: number;
  isFirstCompletionToday: boolean;
  isStarUpgrade: boolean;
}

export function computeSketchRewardGold(baseRewardGold: number, stars: 0 | 1 | 2 | 3): number {
  if (stars === 0) {
    return 0;
  }
  return Math.round(baseRewardGold * (0.75 + 0.25 * stars));
}

function getOrderedPromptsForSeed(seed: number): SketchPromptDefinition[] {
  const ordered = [...SKETCH_PROMPT_LIST];
  const rng = createRng(hashSeed(seed, 0x534b4554));
  for (let i = ordered.length - 1; i > 0; i -= 1) {
    const j = rng.nextInt(0, i);
    const tmp = ordered[i]!;
    ordered[i] = ordered[j]!;
    ordered[j] = tmp;
  }
  return ordered;
}

export function getEligibleSketchPrompts(
  seed: number,
  restorationStage: number,
  weather: Weather,
): SketchPromptDefinition[] {
  const ordered = getOrderedPromptsForSeed(seed);
  const stageAndWeatherCompatible = ordered.filter((prompt) => {
    if ((prompt.requiredRestorationStage ?? 0) > restorationStage) {
      return false;
    }
    if (prompt.preferredWeathers && prompt.preferredWeathers.length > 0) {
      return prompt.preferredWeathers.includes(weather);
    }
    return true;
  });

  const weatherSpecific = stageAndWeatherCompatible.filter(
    (prompt) => prompt.preferredWeathers !== undefined && prompt.preferredWeathers.includes(weather),
  );
  if (weatherSpecific.length > 0) {
    return weatherSpecific;
  }
  return stageAndWeatherCompatible;
}

export function rollDailySketchCommission(world: WorldState): DailySketchState {
  const pool = getEligibleSketchPrompts(world.seed, world.restorationStage, world.weather);
  const safePool = pool.length > 0 ? pool : SKETCH_PROMPT_LIST;
  const dayOffset = Math.max(0, Math.floor(world.calendar.totalDay) - 1);
  const chosen = safePool[dayOffset % safePool.length]!;
  return {
    promptId: chosen.id,
    completed: false,
    bestStars: 0,
    rewardClaimed: false,
  };
}

export function ensureDailySketch(world: WorldState): DailySketchState {
  if (!world.dailySketch) {
    world.dailySketch = rollDailySketchCommission(world);
  }
  return world.dailySketch;
}

export function evaluateSketchChecklist(
  sketch: DailySketchState,
  ctx: Pick<
    PhotoCaptureContext,
    'zone' | 'focusX' | 'focusY' | 'minuteOfDay' | 'weather' | 'cameraZoom'
  >,
): SketchChecklistEvaluation {
  const prompt = getSketchPromptDef(sketch.promptId);

  const zoneMatched = ctx.zone === prompt.targetZone;
  const inTimeRange =
    ctx.minuteOfDay >= prompt.preferredTimeRange.minMinute &&
    ctx.minuteOfDay <= prompt.preferredTimeRange.maxMinute;
  const weatherMatched =
    prompt.preferredWeathers !== undefined && prompt.preferredWeathers.length > 0
      ? prompt.preferredWeathers.includes(ctx.weather)
      : true;
  const moodMatched = inTimeRange && weatherMatched;

  const framingMatched = prompt.targetPoint
    ? Math.hypot(ctx.focusX - prompt.targetPoint.x, ctx.focusY - prompt.targetPoint.y) <=
      prompt.targetPoint.radius
    : ctx.cameraZoom <= COZY_FRAMED_MAX_ZOOM;

  const potentialStars: 0 | 1 | 2 | 3 = zoneMatched
    ? ((1 + (moodMatched ? 1 : 0) + (framingMatched ? 1 : 0)) as 1 | 2 | 3)
    : 0;

  return {
    prompt,
    zoneMatched,
    moodMatched,
    framingMatched,
    potentialStars,
    completed: sketch.completed,
    bestStars: sketch.bestStars,
  };
}

export function evaluateSketchPreviewChecklist(
  world: WorldState,
  ctx: Pick<PhotoCaptureContext, 'zone' | 'focusX' | 'focusY' | 'minuteOfDay' | 'weather' | 'cameraZoom'>,
): SketchChecklistEvaluation {
  const sketch = ensureDailySketch(world);
  return evaluateSketchChecklist(sketch, ctx);
}

function buildNextPhotoEntryId(
  album: readonly PhotoAlbumEntry[],
  totalDay: number,
  minuteOfDay: number,
): string {
  const existingIds = new Set(album.map((entry) => entry.id));
  const roundedMinute = Math.max(0, Math.round(minuteOfDay));
  let seq = 1;
  while (existingIds.has(`photo_d${totalDay}_m${roundedMinute}_${seq}`)) {
    seq += 1;
  }
  return `photo_d${totalDay}_m${roundedMinute}_${seq}`;
}

function prunePhotoAlbumToCap(album: PhotoAlbumEntry[]): void {
  while (album.length > MAX_PHOTO_ALBUM_ENTRIES) {
    const oldestNonCommissionIdx = album.findIndex((entry) => !entry.promptId);
    if (oldestNonCommissionIdx >= 0) {
      album.splice(oldestNonCommissionIdx, 1);
    } else {
      album.shift();
    }
  }
}

export function evaluatePhotoCapture(
  world: WorldState,
  ctx: PhotoCaptureContext,
): PhotoEvaluationResult {
  const sketch = ensureDailySketch(world);
  if (!world.photoAlbum) {
    world.photoAlbum = [];
  }
  const album = world.photoAlbum;
  const preview = evaluateSketchPreviewChecklist(world, ctx);
  const { prompt, zoneMatched, moodMatched, framingMatched, potentialStars } = preview;

  const wasCompleted = sketch.completed;
  const prevBestStars = sketch.bestStars;
  let goldAwarded = 0;
  let friendshipAwarded = 0;
  let isFirstCompletionToday = false;
  let isStarUpgrade = false;

  if (zoneMatched && potentialStars > 0) {
    if (!wasCompleted) {
      isFirstCompletionToday = true;
      goldAwarded = computeSketchRewardGold(prompt.baseRewardGold, potentialStars);
      sketch.completed = true;
      sketch.bestStars = potentialStars;
      sketch.rewardClaimed = true;

      const sora = world.npcs.sora;
      const prevFriendship = sora.friendshipPoints;
      sora.friendshipPoints = Math.min(
        MAX_FRIENDSHIP_POINTS,
        prevFriendship + SKETCH_COMMISSION_FRIENDSHIP_BONUS,
      );
      friendshipAwarded = sora.friendshipPoints - prevFriendship;
    } else if (potentialStars > prevBestStars) {
      isStarUpgrade = true;
      const prevGold = computeSketchRewardGold(prompt.baseRewardGold, prevBestStars);
      const nextGold = computeSketchRewardGold(prompt.baseRewardGold, potentialStars);
      goldAwarded = Math.max(0, nextGold - prevGold);
      sketch.bestStars = potentialStars;
    }

    if (goldAwarded > 0) {
      world.player.gold += goldAwarded;
      world.totalGoldEarned += goldAwarded;
    }
  }

  const existingCommissionEntry = zoneMatched
    ? album.find(
        (item) =>
          item.totalDay === world.calendar.totalDay && item.promptId === prompt.id,
      )
    : undefined;

  let savedEntry: PhotoAlbumEntry;
  if (existingCommissionEntry && potentialStars > (existingCommissionEntry.stars ?? 0)) {
    existingCommissionEntry.minuteOfDay = Math.round(ctx.minuteOfDay);
    existingCommissionEntry.weather = ctx.weather;
    existingCommissionEntry.stars = potentialStars as 1 | 2 | 3;
    if (ctx.captionKey !== undefined) {
      existingCommissionEntry.captionKey = ctx.captionKey;
    }
    if (ctx.thumbnailDataUrl !== undefined) {
      existingCommissionEntry.thumbnailDataUrl = ctx.thumbnailDataUrl;
    }
    savedEntry = existingCommissionEntry;
  } else {
    const isFreshCommissionEntry =
      zoneMatched && potentialStars > 0 && !existingCommissionEntry;
    savedEntry = {
      id: buildNextPhotoEntryId(album, world.calendar.totalDay, ctx.minuteOfDay),
      totalDay: world.calendar.totalDay,
      year: world.calendar.year,
      season: world.calendar.season,
      day: world.calendar.day,
      minuteOfDay: Math.round(ctx.minuteOfDay),
      zone: ctx.zone,
      weather: ctx.weather,
      ...(isFreshCommissionEntry
        ? { promptId: prompt.id, stars: potentialStars as 1 | 2 | 3 }
        : {}),
      ...(ctx.captionKey !== undefined ? { captionKey: ctx.captionKey } : {}),
      ...(ctx.thumbnailDataUrl !== undefined ? { thumbnailDataUrl: ctx.thumbnailDataUrl } : {}),
    };
    album.push(savedEntry);
    prunePhotoAlbumToCap(album);
  }

  const events: SimEvent[] = [
    {
      type: 'PHOTO_SAVED_TO_ALBUM',
      entryId: savedEntry.id,
      zone: ctx.zone,
      ...(savedEntry.promptId ? { promptId: savedEntry.promptId } : {}),
      ...(savedEntry.stars ? { stars: savedEntry.stars } : {}),
    },
  ];

  if (zoneMatched && potentialStars > 0 && (isFirstCompletionToday || isStarUpgrade)) {
    events.push({
      type: 'SKETCH_COMMISSION_COMPLETED',
      promptId: prompt.id,
      stars: potentialStars as 1 | 2 | 3,
      goldAwarded,
      friendshipAwarded,
    });
  }

  return {
    changed: true,
    events,
    entry: savedEntry,
    promptId: prompt.id,
    commissionMatched: zoneMatched && potentialStars > 0,
    zoneMatched,
    moodMatched,
    framingMatched,
    stars: potentialStars,
    goldAwarded,
    friendshipAwarded,
    isFirstCompletionToday,
    isStarUpgrade,
  };
}

export function deletePhotoAlbumEntry(world: WorldState, entryId: string): SimActionResult {
  if (!world.photoAlbum || world.photoAlbum.length === 0) {
    return { changed: false, events: [] };
  }
  const index = world.photoAlbum.findIndex((entry) => entry.id === entryId);
  if (index < 0) {
    return { changed: false, events: [] };
  }
  world.photoAlbum.splice(index, 1);
  return {
    changed: true,
    events: [],
    toastKey: 'photo.deletedToast',
  };
}

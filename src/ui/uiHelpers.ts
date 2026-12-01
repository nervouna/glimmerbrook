import { RESTORATION_REQUIREMENTS } from '../content/recipes';
import type { SaveSlotSummary } from '../game/Persistence';
import { countTotalItem } from '../sim/crafting';
import { areAllShrinePillarsLit } from '../sim/restoration';
import type { ItemStack, Season, ShrineOfferingsState, ZoneId } from '../sim/state';
import { computeTotalDay } from '../sim/time';

export const DAYTIME_SLEEP_CONFIRM_CUTOFF_MINUTE = 1080;

export function shouldConfirmBedSleep(minuteOfDay: number): boolean {
  return minuteOfDay < DAYTIME_SLEEP_CONFIRM_CUTOFF_MINUTE;
}

export type RestorationBadgeStatus = 'completed' | 'ready_to_build' | 'in_progress' | 'locked';

export type RestorationBadgeLabelKey =
  | 'restoration.doneBadge'
  | 'restoration.activeBadge'
  | 'restoration.inProgressBadge'
  | 'restoration.lockedBadge'
  | 'restoration.pendingBadge';

export interface RestorationStageBadge {
  status: RestorationBadgeStatus;
  className: string;
  labelKey: RestorationBadgeLabelKey;
}

export function getRestorationStageBadge(params: {
  stage: 1 | 2 | 3 | 4;
  restorationStage: number;
  gold: number;
  inventory: ReadonlyArray<ItemStack | null>;
  shrineOfferings: ShrineOfferingsState;
  lockedLabelKey?: 'restoration.lockedBadge' | 'restoration.pendingBadge';
}): RestorationStageBadge {
  const {
    stage,
    restorationStage,
    gold,
    inventory,
    shrineOfferings,
    lockedLabelKey = 'restoration.lockedBadge',
  } = params;

  if (restorationStage >= stage) {
    return {
      status: 'completed',
      className: 'glimmer-tag-gold',
      labelKey: 'restoration.doneBadge',
    };
  }

  if (restorationStage < stage - 1) {
    return {
      status: 'locked',
      className: 'glimmer-tag-neutral',
      labelKey: lockedLabelKey,
    };
  }

  if (stage === 4) {
    if (areAllShrinePillarsLit(shrineOfferings)) {
      return {
        status: 'ready_to_build',
        className: 'glimmer-tag-active',
        labelKey: 'restoration.activeBadge',
      };
    }
    return {
      status: 'in_progress',
      className: 'glimmer-tag-neutral',
      labelKey: 'restoration.inProgressBadge',
    };
  }

  const req = RESTORATION_REQUIREMENTS.find((r) => r.stage === stage);
  const canAfford = Boolean(
    req &&
      gold >= req.gold &&
      req.items.every((ing) => countTotalItem(inventory, ing.itemId) >= ing.count),
  );

  if (canAfford) {
    return {
      status: 'ready_to_build',
      className: 'glimmer-tag-active',
      labelKey: 'restoration.activeBadge',
    };
  }

  return {
    status: 'in_progress',
    className: 'glimmer-tag-neutral',
    labelKey: 'restoration.inProgressBadge',
  };
}

export function shouldShowOnboardingPill(params: {
  objectiveDismissed: boolean;
  objectiveStep: number;
  year: number;
  season: Season;
  day: number;
  zone: ZoneId;
}): boolean {
  if (params.objectiveDismissed) {
    return false;
  }
  const totalDay = computeTotalDay(params.year, params.season, params.day);
  if (params.objectiveStep >= 4 && totalDay > 1) {
    return false;
  }
  if (
    params.year > 1 ||
    params.day > 1 ||
    params.season !== 'spring' ||
    params.zone !== 'homestead'
  ) {
    return false;
  }
  return true;
}

export function hasAnyValidSave(slots: readonly SaveSlotSummary[]): boolean {
  return slots.some((slot) => slot.status === 'valid');
}

export function isTitleLoadButtonDisabled(
  slots: readonly SaveSlotSummary[],
  slotsOpen = false,
): boolean {
  return !hasAnyValidSave(slots) && !slotsOpen;
}

export function getPauseAudioLabelKey(
  audioMuted: boolean,
): 'pause.audioMutedLabel' | 'pause.audioOnLabel' {
  return audioMuted ? 'pause.audioMutedLabel' : 'pause.audioOnLabel';
}

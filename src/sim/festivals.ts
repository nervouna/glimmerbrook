import {
  FESTIVAL_DAY,
  FESTIVAL_END_MINUTE,
  FESTIVAL_START_MINUTE,
  FESTIVAL_WISH_IDS,
  type FestivalDefinition,
  type FestivalId,
  type FestivalPrizeTier,
  type FestivalWishId,
  getFestivalForSeason,
} from '../content/festivals';
import { getItemDef, getItemSellPrice } from '../content/items';
import { NPC_IDS, type NpcScheduleWaypoint } from '../content/npcs';
import type { SimActionResult, SimEvent } from './events';
import {
  addItemToInventory,
  recordItemDiscovery,
  removeItemFromInventory,
} from './inventory';
import type { CalendarState, ItemStack, NpcId, Quality, Season, WorldState } from './state';

const MAX_VILLAGER_FRIENDSHIP = 500;

export const PICNIC_FRIENDSHIP_BONUS = 40;
export const PICNIC_GOLD_BONUS = 150;
export const PICNIC_SNACK_ITEM_ID = 'honey_bun';
export const PICNIC_SNACK_COUNT = 2;

export const DERBY_GOLD_THRESHOLD = 180;
export const DERBY_SILVER_THRESHOLD = 90;
export const DERBY_PRIZES: Record<'gold' | 'silver' | 'bronze', { gold: number; friendship: number }> = {
  gold: { gold: 500, friendship: 50 },
  silver: { gold: 250, friendship: 35 },
  bronze: { gold: 100, friendship: 20 },
};

export const HARVEST_GOLD_THRESHOLD = 240;
export const HARVEST_SILVER_THRESHOLD = 110;
export const HARVEST_PRIZES: Record<'gold' | 'silver' | 'bronze', { gold: number; friendship: number }> = {
  gold: { gold: 600, friendship: 50 },
  silver: { gold: 300, friendship: 35 },
  bronze: { gold: 120, friendship: 20 },
};

export const LANTERN_FRIENDSHIP_BONUS = 60;
export const LANTERN_GOLD_BONUS = 300;
export const LANTERN_KEEPSAKE_ITEM_ID = 'starlight_jam';
export const LANTERN_KEEPSAKE_COUNT = 1;

export interface FestivalEligibleEntry {
  slotIndex: number;
  stack: ItemStack;
  score: number;
}

export interface FestivalScoreEvaluation {
  score: number;
  tier: 'gold' | 'silver' | 'bronze';
  goldReward: number;
  friendshipBonus: number;
}

export interface FestivalParticipationResult extends SimActionResult {
  festivalId: FestivalId;
  tier?: FestivalPrizeTier;
  score?: number;
  submittedItemId?: string;
  submittedQuality?: Quality;
  wishId?: FestivalWishId;
  goldReward: number;
  friendshipBonus: number;
  staminaRestored?: number;
  rewardItemId?: string;
  rewardItemCount?: number;
}

export function getFestivalParticipationKey(year: number, season: Season): string {
  return `${year}-${season}`;
}

export function isFestivalDay(calendar: Pick<CalendarState, 'day'>): boolean {
  return calendar.day === FESTIVAL_DAY;
}

export function isFestivalActiveTime(minuteOfDay: number): boolean {
  return minuteOfDay >= FESTIVAL_START_MINUTE && minuteOfDay <= FESTIVAL_END_MINUTE;
}

export function getActiveFestival(
  world: Pick<WorldState, 'calendar'>,
): FestivalDefinition | null {
  if (!isFestivalDay(world.calendar) || !isFestivalActiveTime(world.calendar.minuteOfDay)) {
    return null;
  }
  return getFestivalForSeason(world.calendar.season);
}

export function getActiveFestivalInZone(
  world: Pick<WorldState, 'calendar' | 'activeZone'>,
): FestivalDefinition | null {
  const fest = getActiveFestival(world);
  if (!fest || fest.venue !== world.activeZone) {
    return null;
  }
  return fest;
}

export function hasParticipatedInFestival(
  world: Pick<WorldState, 'calendar' | 'participatedFestivals'>,
): boolean {
  const key = getFestivalParticipationKey(world.calendar.year, world.calendar.season);
  return world.participatedFestivals.includes(key);
}

export function getFestivalNpcWaypoint(
  npcId: NpcId,
  calendar: Pick<CalendarState, 'season' | 'day'>,
  minuteOfDay: number,
): NpcScheduleWaypoint | null {
  if (calendar.day !== FESTIVAL_DAY || !isFestivalActiveTime(minuteOfDay)) {
    return null;
  }
  const fest = getFestivalForSeason(calendar.season);
  const spot = fest.npcSpots[npcId];
  return {
    startMinute: fest.startMinute,
    endMinute: fest.endMinute + 1,
    zone: fest.venue,
    x: spot.x,
    y: spot.y,
    facing: spot.facing,
    activity: spot.activity,
  };
}

export function scoreDerbyFish(itemId: string, quality: Quality): FestivalScoreEvaluation {
  const score = getItemSellPrice(itemId, quality);
  const tier: 'gold' | 'silver' | 'bronze' =
    score >= DERBY_GOLD_THRESHOLD
      ? 'gold'
      : score >= DERBY_SILVER_THRESHOLD
        ? 'silver'
        : 'bronze';
  const prize = DERBY_PRIZES[tier];
  return {
    score,
    tier,
    goldReward: prize.gold,
    friendshipBonus: prize.friendship,
  };
}

export function scoreHarvestEntry(itemId: string, quality: Quality): FestivalScoreEvaluation {
  const score = getItemSellPrice(itemId, quality);
  const tier: 'gold' | 'silver' | 'bronze' =
    score >= HARVEST_GOLD_THRESHOLD
      ? 'gold'
      : score >= HARVEST_SILVER_THRESHOLD
        ? 'silver'
        : 'bronze';
  const prize = HARVEST_PRIZES[tier];
  return {
    score,
    tier,
    goldReward: prize.gold,
    friendshipBonus: prize.friendship,
  };
}

export function getEligibleFishEntrySlots(
  inventory: ReadonlyArray<ItemStack | null>,
): FestivalEligibleEntry[] {
  const entries: FestivalEligibleEntry[] = [];
  for (let i = 0; i < inventory.length; i += 1) {
    const stack = inventory[i];
    if (!stack || stack.count <= 0) continue;
    const def = getItemDef(stack.itemId);
    if (def?.category !== 'fish') continue;
    entries.push({
      slotIndex: i,
      stack,
      score: getItemSellPrice(stack.itemId, stack.quality),
    });
  }
  entries.sort((a, b) => b.score - a.score || a.slotIndex - b.slotIndex);
  return entries;
}

export function getEligibleHarvestEntrySlots(
  inventory: ReadonlyArray<ItemStack | null>,
): FestivalEligibleEntry[] {
  const entries: FestivalEligibleEntry[] = [];
  for (let i = 0; i < inventory.length; i += 1) {
    const stack = inventory[i];
    if (!stack || stack.count <= 0) continue;
    const def = getItemDef(stack.itemId);
    if (!def || (def.category !== 'crop' && def.category !== 'artisan')) continue;
    entries.push({
      slotIndex: i,
      stack,
      score: getItemSellPrice(stack.itemId, stack.quality),
    });
  }
  entries.sort((a, b) => b.score - a.score || a.slotIndex - b.slotIndex);
  return entries;
}

function awardAllVillagersFriendship(world: WorldState, points: number): void {
  for (const npcId of NPC_IDS) {
    const npc = world.npcs[npcId];
    npc.friendshipPoints = Math.min(MAX_VILLAGER_FRIENDSHIP, npc.friendshipPoints + points);
  }
}

function grantItemReward(
  world: WorldState,
  itemId: string,
  count: number,
  events: SimEvent[],
): void {
  recordItemDiscovery(world, itemId, 0);
  const res = addItemToInventory(world.player.inventory, itemId, count, 0);
  if (res.remaining > 0) {
    const x = world.player.x;
    const y = world.player.y;
    world.worldDrops.push({
      id: `drop_${world.calendar.totalMinutes}_${x}_${y}_${world.worldDrops.length}`,
      zone: world.activeZone,
      x,
      y,
      itemId,
      count: res.remaining,
      quality: 0,
    });
    events.push({
      type: 'ITEM_DROPPED',
      zone: world.activeZone,
      x,
      y,
      itemId,
      count: res.remaining,
      quality: 0,
    });
  }
}

function markFestivalParticipated(world: WorldState): void {
  const key = getFestivalParticipationKey(world.calendar.year, world.calendar.season);
  if (!world.participatedFestivals.includes(key)) {
    world.participatedFestivals.push(key);
  }
}

function validateFestivalAvailability(
  world: WorldState,
  expectedId: FestivalId,
): string | null {
  const active = getActiveFestival(world);
  if (!active || active.id !== expectedId) {
    return 'festivals.notActiveNow';
  }
  if (hasParticipatedInFestival(world)) {
    return 'festivals.alreadyParticipated';
  }
  return null;
}

export function participateBlossomPicnic(world: WorldState): FestivalParticipationResult {
  const blockToast = validateFestivalAvailability(world, 'blossom_picnic');
  if (blockToast) {
    return {
      changed: false,
      events: [],
      festivalId: 'blossom_picnic',
      goldReward: 0,
      friendshipBonus: 0,
      toastKey: blockToast,
    };
  }

  const prevStamina = world.player.stamina;
  world.player.stamina = world.player.maxStamina;
  const staminaRestored = Math.max(0, world.player.stamina - prevStamina);

  awardAllVillagersFriendship(world, PICNIC_FRIENDSHIP_BONUS);
  world.player.gold += PICNIC_GOLD_BONUS;

  const events: SimEvent[] = [];
  grantItemReward(world, PICNIC_SNACK_ITEM_ID, PICNIC_SNACK_COUNT, events);
  markFestivalParticipated(world);
  events.push({
    type: 'FESTIVAL_COMPLETED',
    season: 'spring',
    festivalId: 'blossom_picnic',
    tier: 'special',
    goldEarned: PICNIC_GOLD_BONUS,
  });

  return {
    changed: true,
    events,
    festivalId: 'blossom_picnic',
    tier: 'special',
    goldReward: PICNIC_GOLD_BONUS,
    friendshipBonus: PICNIC_FRIENDSHIP_BONUS,
    staminaRestored,
    rewardItemId: PICNIC_SNACK_ITEM_ID,
    rewardItemCount: PICNIC_SNACK_COUNT,
    toastKey: 'festivals.blossom_picnic.completedToast',
  };
}

export function submitFireflyDerbyFish(
  world: WorldState,
  slotIndex: number,
): FestivalParticipationResult {
  const blockToast = validateFestivalAvailability(world, 'firefly_derby');
  if (blockToast) {
    return {
      changed: false,
      events: [],
      festivalId: 'firefly_derby',
      goldReward: 0,
      friendshipBonus: 0,
      toastKey: blockToast,
    };
  }

  const stack = world.player.inventory[slotIndex];
  const def = stack ? getItemDef(stack.itemId) : undefined;
  if (!stack || !def || def.category !== 'fish') {
    return {
      changed: false,
      events: [],
      festivalId: 'firefly_derby',
      goldReward: 0,
      friendshipBonus: 0,
      toastKey: 'festivals.invalidFishEntry',
    };
  }

  const evalRes = scoreDerbyFish(stack.itemId, stack.quality);
  const removed = removeItemFromInventory(world.player.inventory, slotIndex, 1);
  if (!removed.changed || !removed.removed) {
    return {
      changed: false,
      events: [],
      festivalId: 'firefly_derby',
      goldReward: 0,
      friendshipBonus: 0,
      toastKey: 'festivals.invalidFishEntry',
    };
  }

  world.player.gold += evalRes.goldReward;
  awardAllVillagersFriendship(world, evalRes.friendshipBonus);
  markFestivalParticipated(world);

  return {
    changed: true,
    events: [
      {
        type: 'FESTIVAL_COMPLETED',
        season: 'summer',
        festivalId: 'firefly_derby',
        tier: evalRes.tier,
        goldEarned: evalRes.goldReward,
      },
    ],
    festivalId: 'firefly_derby',
    tier: evalRes.tier,
    score: evalRes.score,
    submittedItemId: removed.removed.itemId,
    submittedQuality: removed.removed.quality,
    goldReward: evalRes.goldReward,
    friendshipBonus: evalRes.friendshipBonus,
    toastKey: 'festivals.firefly_derby.completedToast',
  };
}

export function submitHarvestTastingEntry(
  world: WorldState,
  slotIndex: number,
): FestivalParticipationResult {
  const blockToast = validateFestivalAvailability(world, 'harvest_tasting');
  if (blockToast) {
    return {
      changed: false,
      events: [],
      festivalId: 'harvest_tasting',
      goldReward: 0,
      friendshipBonus: 0,
      toastKey: blockToast,
    };
  }

  const stack = world.player.inventory[slotIndex];
  const def = stack ? getItemDef(stack.itemId) : undefined;
  if (!stack || !def || (def.category !== 'crop' && def.category !== 'artisan')) {
    return {
      changed: false,
      events: [],
      festivalId: 'harvest_tasting',
      goldReward: 0,
      friendshipBonus: 0,
      toastKey: 'festivals.invalidHarvestEntry',
    };
  }

  const evalRes = scoreHarvestEntry(stack.itemId, stack.quality);
  const removed = removeItemFromInventory(world.player.inventory, slotIndex, 1);
  if (!removed.changed || !removed.removed) {
    return {
      changed: false,
      events: [],
      festivalId: 'harvest_tasting',
      goldReward: 0,
      friendshipBonus: 0,
      toastKey: 'festivals.invalidHarvestEntry',
    };
  }

  world.player.gold += evalRes.goldReward;
  awardAllVillagersFriendship(world, evalRes.friendshipBonus);
  markFestivalParticipated(world);

  return {
    changed: true,
    events: [
      {
        type: 'FESTIVAL_COMPLETED',
        season: 'autumn',
        festivalId: 'harvest_tasting',
        tier: evalRes.tier,
        goldEarned: evalRes.goldReward,
      },
    ],
    festivalId: 'harvest_tasting',
    tier: evalRes.tier,
    score: evalRes.score,
    submittedItemId: removed.removed.itemId,
    submittedQuality: removed.removed.quality,
    goldReward: evalRes.goldReward,
    friendshipBonus: evalRes.friendshipBonus,
    toastKey: 'festivals.harvest_tasting.completedToast',
  };
}

export function releaseWinterWishLantern(
  world: WorldState,
  wishId: FestivalWishId,
): FestivalParticipationResult {
  const blockToast = validateFestivalAvailability(world, 'lantern_night');
  if (blockToast) {
    return {
      changed: false,
      events: [],
      festivalId: 'lantern_night',
      goldReward: 0,
      friendshipBonus: 0,
      toastKey: blockToast,
    };
  }

  if (!FESTIVAL_WISH_IDS.includes(wishId)) {
    return {
      changed: false,
      events: [],
      festivalId: 'lantern_night',
      goldReward: 0,
      friendshipBonus: 0,
      toastKey: 'festivals.notActiveNow',
    };
  }

  awardAllVillagersFriendship(world, LANTERN_FRIENDSHIP_BONUS);
  world.player.gold += LANTERN_GOLD_BONUS;

  const events: SimEvent[] = [];
  grantItemReward(world, LANTERN_KEEPSAKE_ITEM_ID, LANTERN_KEEPSAKE_COUNT, events);
  markFestivalParticipated(world);
  events.push({
    type: 'FESTIVAL_COMPLETED',
    season: 'winter',
    festivalId: 'lantern_night',
    tier: 'special',
    goldEarned: LANTERN_GOLD_BONUS,
  });

  return {
    changed: true,
    events,
    festivalId: 'lantern_night',
    tier: 'special',
    wishId,
    goldReward: LANTERN_GOLD_BONUS,
    friendshipBonus: LANTERN_FRIENDSHIP_BONUS,
    rewardItemId: LANTERN_KEEPSAKE_ITEM_ID,
    rewardItemCount: LANTERN_KEEPSAKE_COUNT,
    toastKey: 'festivals.lantern_night.completedToast',
  };
}

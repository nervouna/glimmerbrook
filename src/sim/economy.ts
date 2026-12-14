import { getFestivalForSeason } from '../content/festivals';
import { getItemDef, getItemSellPrice } from '../content/items';
import { FARMHOUSE_BED_WAKE_X, FARMHOUSE_BED_WAKE_Y } from '../content/zones/farmhouse';
import { advanceCoopForNewDay } from './animals';
import { tickBarnDaily } from './barn';
import { pruneExpiredBuffs } from './buffs';
import { applyMorningSprinklers, runAutoCollectorsDaily } from './crafting';
import { clearUncollectedTimedDiscoveries } from './curios';
import type { SimActionResult, SimEvent } from './events';
import { buildProjects } from './projects';
import { welcomeGuests } from './guests';
import { advanceCropsForNewDay } from './farming';
import { isFestivalDay } from './festivals';
import { regenerateDailyWorldResources } from './foraging';
import { ensureZone } from './grid';
import { removeItemFromInventory } from './inventory';
import { getMasterySellMultiplier } from './mastery';
import { resetNpcsForNewDay } from './npc';
import { refreshDailyBulletinRequests } from './quests';
import { advanceWindmillForNewDay } from './restoration';
import { applyMorningToolUpgrade } from './shop';
import { rollDailySketchCommission } from './sketches';
import type { ItemStack, ShippingLineItem, ShippingSummary, WorldState } from './state';
import { advanceToNextDay, forecastWeather } from './time';

export function addToShippingBin(
  world: WorldState,
  slotIndex: number,
  count?: number,
): SimActionResult {
  const slot = world.player.inventory[slotIndex];
  if (!slot) {
    return { changed: false, events: [] };
  }

  const def = getItemDef(slot.itemId);
  if (!def || !def.sellable) {
    return { changed: false, events: [], toastKey: 'toasts.cannotShip' };
  }

  const requested = count === undefined ? slot.count : Math.floor(count);
  if (requested <= 0) {
    return { changed: false, events: [] };
  }

  const removed = removeItemFromInventory(world.player.inventory, slotIndex, requested);
  if (!removed.changed || !removed.removed) {
    return { changed: false, events: [] };
  }

  const shipped = removed.removed;
  const existing = world.shippingBin.find(
    (entry) => entry.itemId === shipped.itemId && entry.quality === shipped.quality,
  );
  if (existing) {
    existing.count += shipped.count;
  } else {
    world.shippingBin.push({
      itemId: shipped.itemId,
      count: shipped.count,
      quality: shipped.quality,
    });
  }

  return {
    changed: true,
    events: [
      {
        type: 'SHIPPING_ADDED',
        itemId: shipped.itemId,
        count: shipped.count,
        quality: shipped.quality,
      },
    ],
  };
}

export function computeShippingSummary(
  shippingBin: readonly ItemStack[],
  totalDay = 0,
  sellMultiplier = 1,
): ShippingSummary {
  const grouped = new Map<string, ShippingLineItem>();

  for (const stack of shippingBin) {
    if (stack.count <= 0) {
      continue;
    }
    const baseUnitPrice = getItemSellPrice(stack.itemId, stack.quality);
    if (baseUnitPrice <= 0) {
      continue;
    }
    const unitPrice = Math.round(baseUnitPrice * sellMultiplier);
    const key = `${stack.itemId}::${stack.quality}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.count += stack.count;
      existing.totalPrice = existing.count * existing.unitPrice;
    } else {
      grouped.set(key, {
        itemId: stack.itemId,
        quality: stack.quality,
        count: stack.count,
        unitPrice,
        totalPrice: stack.count * unitPrice,
      });
    }
  }

  const items = Array.from(grouped.values());
  const totalGold = items.reduce((sum, item) => sum + item.totalPrice, 0);

  return {
    totalDay,
    items,
    totalGold,
  };
}

export function sleepAndAdvanceDay(world: WorldState, passedOut = false): SimActionResult {
  const endedTotalDay = world.calendar.totalDay;
  const summary = computeShippingSummary(
    world.shippingBin,
    endedTotalDay,
    getMasterySellMultiplier(world),
  );
  world.player.gold += summary.totalGold;
  world.totalGoldEarned += summary.totalGold;
  world.lastDaySummary = summary;
  world.shippingBin = [];

  const nextCalendar = advanceToNextDay(world.calendar);
  world.calendar = nextCalendar;
  pruneExpiredBuffs(world);
  world.weather = world.tomorrowWeather;

  const afterNextCalendar = advanceToNextDay(nextCalendar);
  world.tomorrowWeather = forecastWeather(
    world.seed,
    afterNextCalendar.totalDay,
    afterNextCalendar.season,
  );

  const guestEvents = welcomeGuests(world);
  const cropEvents = advanceCropsForNewDay(world, nextCalendar.season, world.weather);
  applyMorningSprinklers(world);
  advanceCoopForNewDay(world, nextCalendar.season, world.weather);
  tickBarnDaily(world);
  const autoCollectEvents = runAutoCollectorsDaily(world);
  advanceWindmillForNewDay(world);
  const upgradeEvent = applyMorningToolUpgrade(world);
  clearUncollectedTimedDiscoveries(world);
  regenerateDailyWorldResources(world, true);
  resetNpcsForNewDay(world);
  refreshDailyBulletinRequests(world);
  world.dailySketch = rollDailySketchCommission(world);

  ensureZone(world, 'farmhouse');
  world.activeZone = 'farmhouse';
  world.player.x = FARMHOUSE_BED_WAKE_X;
  world.player.y = FARMHOUSE_BED_WAKE_Y;
  world.player.subX = FARMHOUSE_BED_WAKE_X + 0.5;
  world.player.subY = FARMHOUSE_BED_WAKE_Y + 0.5;
  world.player.facing = 'south';

  if (passedOut) {
    world.player.stamina = Math.round(world.player.maxStamina * 0.7);
    world.morningNoteKey = 'notes.orenPassOut';
  } else {
    world.player.stamina = world.player.maxStamina;
    if (nextCalendar.year >= 2 && nextCalendar.season === 'spring' && nextCalendar.day === 1) {
      world.morningNoteKey = 'toasts.yearTwoWelcome';
    } else {
      delete world.morningNoteKey;
    }
  }

  if (world.objectiveStep === 3) {
    world.objectiveStep = 4;
  }

  const festivalEvents: SimEvent[] = [];
  if (isFestivalDay(nextCalendar)) {
    const festival = getFestivalForSeason(nextCalendar.season);
    festivalEvents.push({
      type: 'FESTIVAL_STARTED',
      season: nextCalendar.season,
      festivalId: festival.id,
    });
  }

  const events: SimEvent[] = [
    ...buildProjects(world),
    ...guestEvents,
    ...cropEvents,
    ...autoCollectEvents,
    ...(upgradeEvent ? [upgradeEvent] : []),
    ...festivalEvents,
    {
      type: 'DAY_ENDED',
      totalDay: endedTotalDay,
      goldEarned: summary.totalGold,
    },
  ];

  return {
    changed: true,
    events,
    ...(festivalEvents.length > 0 ? { toastKey: 'festivals.morningInviteToast' } : {}),
  };
}

export function triggerPassOutIfNeeded(
  world: WorldState,
  reason: 'stamina' | 'midnight',
): SimActionResult {
  if (reason === 'stamina' && world.player.stamina > 0) {
    return { changed: false, events: [] };
  }
  const passOutEvent: SimEvent = { type: 'PLAYER_PASSED_OUT', reason };
  const sleepRes = sleepAndAdvanceDay(world, true);
  return {
    changed: true,
    events: [passOutEvent, ...sleepRes.events],
  };
}

import { ITEMS } from '../content/items';
import { NPC_IDS, SEASONAL_BULLETIN_POOLS } from '../content/npcs';
import type { SimActionResult } from './events';
import { removeItemFromInventory } from './inventory';
import { MAX_FRIENDSHIP_POINTS } from './npc';
import { createRng, hashSeed } from './rng';
import type { BulletinRequest, ItemStack, NpcId, Season, WorldState } from './state';

export const BULLETIN_REQUEST_COUNT = 2;
export const BULLETIN_FRIENDSHIP_REWARD = 60;
export const BULLETIN_EXPIRY_DAYS = 2;

function computeRequestCount(itemId: string, roll: number): number {
  if (itemId === 'wood' || itemId === 'stone') {
    return 4 + Math.floor(roll * 3);
  }
  if (
    itemId === 'copper_ore' ||
    itemId === 'coal' ||
    itemId === 'blueberry' ||
    itemId === 'cranberry'
  ) {
    return 2 + Math.floor(roll * 2);
  }
  return roll < 0.6 ? 1 : 2;
}

export function generateDailyBulletinRequests(
  seed: number,
  season: Season,
  totalDay: number,
  excludeNpcIds: readonly NpcId[] = [],
  targetCount = BULLETIN_REQUEST_COUNT,
): BulletinRequest[] {
  const pool = SEASONAL_BULLETIN_POOLS[season].filter((id) => Boolean(ITEMS[id]));
  if (pool.length === 0 || targetCount <= 0) {
    return [];
  }

  const rng = createRng(hashSeed(seed, totalDay, 0x42554c4c));
  const availableNpcs = NPC_IDS.filter((id) => !excludeNpcIds.includes(id));
  const shuffledNpcs = [...availableNpcs];
  for (let i = shuffledNpcs.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng.next() * (i + 1));
    const tmp = shuffledNpcs[i]!;
    shuffledNpcs[i] = shuffledNpcs[j]!;
    shuffledNpcs[j] = tmp;
  }

  const usedItems = new Set<string>();
  const requests: BulletinRequest[] = [];
  const countToCreate = Math.min(targetCount, shuffledNpcs.length);

  for (let i = 0; i < countToCreate; i += 1) {
    const requesterNpcId = shuffledNpcs[i]!;
    const candidates = pool.filter((id) => !usedItems.has(id));
    const pickPool = candidates.length > 0 ? candidates : pool;
    const itemId = pickPool[Math.floor(rng.next() * pickPool.length)]!;
    usedItems.add(itemId);

    const def = ITEMS[itemId]!;
    const count = computeRequestCount(itemId, rng.next());
    const rewardGold = Math.round(def.sellPrice * count * 1.75) + 25;

    requests.push({
      id: `req_d${totalDay}_${i}_${requesterNpcId}`,
      requesterNpcId,
      itemId,
      count,
      rewardGold,
      rewardFriendship: BULLETIN_FRIENDSHIP_REWARD,
      accepted: false,
      completed: false,
      expiresTotalDay: totalDay + BULLETIN_EXPIRY_DAYS,
    });
  }

  return requests;
}

export function refreshDailyBulletinRequests(world: WorldState): void {
  const retained = world.bulletinRequests.filter(
    (req) => req.accepted && !req.completed && req.expiresTotalDay >= world.calendar.totalDay,
  );
  const needed = Math.max(0, BULLETIN_REQUEST_COUNT - retained.length);
  const excludeNpcs = retained.map((r) => r.requesterNpcId);
  const fresh = generateDailyBulletinRequests(
    world.seed,
    world.calendar.season,
    world.calendar.totalDay,
    excludeNpcs,
    needed,
  );
  world.bulletinRequests = [...retained, ...fresh];
}

export function countItemInInventory(
  inventory: ReadonlyArray<ItemStack | null>,
  itemId: string,
): number {
  let total = 0;
  for (const stack of inventory) {
    if (stack && stack.itemId === itemId) {
      total += stack.count;
    }
  }
  return total;
}

export function hasItemsForRequest(world: WorldState, request: BulletinRequest): boolean {
  return countItemInInventory(world.player.inventory, request.itemId) >= request.count;
}

export function getCompletableRequestForNpc(
  world: WorldState,
  npcId: NpcId,
): BulletinRequest | null {
  for (const req of world.bulletinRequests) {
    if (req.requesterNpcId === npcId && req.accepted && !req.completed && hasItemsForRequest(world, req)) {
      return req;
    }
  }
  return null;
}

export function acceptBulletinRequest(world: WorldState, requestId: string): SimActionResult {
  const req = world.bulletinRequests.find((entry) => entry.id === requestId);
  if (!req || req.completed || req.accepted) {
    return { changed: false, events: [] };
  }
  req.accepted = true;
  return {
    changed: true,
    events: [],
    toastKey: 'bulletin.acceptedToast',
  };
}

export function completeBulletinRequest(world: WorldState, requestId: string): SimActionResult {
  const req = world.bulletinRequests.find((entry) => entry.id === requestId);
  if (!req || req.completed) {
    return { changed: false, events: [] };
  }

  if (!hasItemsForRequest(world, req)) {
    return {
      changed: false,
      events: [],
      toastKey: 'bulletin.missingItems',
    };
  }

  let remaining = req.count;
  // Consume normal quality stacks first, then star quality if needed
  for (const targetQuality of [0, 1] as const) {
    for (let slotIndex = 0; slotIndex < world.player.inventory.length && remaining > 0; slotIndex += 1) {
      const stack = world.player.inventory[slotIndex];
      if (stack && stack.itemId === req.itemId && stack.quality === targetQuality) {
        const take = Math.min(remaining, stack.count);
        const res = removeItemFromInventory(world.player.inventory, slotIndex, take);
        if (res.changed && res.removed) {
          remaining -= res.removed.count;
        }
      }
    }
  }

  req.accepted = true;
  req.completed = true;
  world.player.gold += req.rewardGold;

  const npc = world.npcs[req.requesterNpcId];
  npc.friendshipPoints = Math.min(
    MAX_FRIENDSHIP_POINTS,
    npc.friendshipPoints + req.rewardFriendship,
  );

  return {
    changed: true,
    events: [
      {
        type: 'SHIPPING_ADDED',
        itemId: req.itemId,
        count: req.count,
        quality: 0,
      },
    ],
    toastKey: 'bulletin.completedToast',
  };
}

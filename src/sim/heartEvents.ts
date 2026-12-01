import {
  type HeartEventDefinition,
  getHeartEventById,
  getHeartEventsForNpc,
} from '../content/heartEvents';
import { NPC_IDS } from '../content/npcs';
import type { SimActionResult, SimEvent } from './events';
import { deliverDropToPlayer, recordItemDiscovery } from './inventory';
import { MAX_FRIENDSHIP_POINTS, getNpcHearts } from './npc';
import type { NpcId, WorldState } from './state';

export interface CompleteHeartEventResult extends SimActionResult {
  replayed?: boolean;
}

export function getNextAvailableHeartEvent(
  world: WorldState,
  npcId: NpcId,
): HeartEventDefinition | null {
  const npc = world.npcs[npcId];
  const hearts = getNpcHearts(npc.friendshipPoints);
  const npcEvents = getHeartEventsForNpc(npcId);

  for (const evt of npcEvents) {
    if (!world.seenHeartEvents.includes(evt.id) && hearts >= evt.requiredHearts) {
      return evt;
    }
  }
  return null;
}

export function getAllAvailableHeartEvents(world: WorldState): HeartEventDefinition[] {
  const available: HeartEventDefinition[] = [];
  for (const npcId of NPC_IDS) {
    const next = getNextAvailableHeartEvent(world, npcId);
    if (next) {
      available.push(next);
    }
  }
  return available;
}

export function completeHeartEvent(
  world: WorldState,
  eventId: string,
  choiceIndex: number,
  isReplay = false,
): CompleteHeartEventResult {
  const event = getHeartEventById(eventId);
  if (!event) {
    return { changed: false, events: [] };
  }

  if (!Number.isInteger(choiceIndex) || choiceIndex < 0 || choiceIndex >= event.choices.length) {
    return { changed: false, events: [] };
  }
  const choice = event.choices[choiceIndex];
  if (!choice) {
    return { changed: false, events: [] };
  }

  const alreadySeen = world.seenHeartEvents.includes(event.id);
  if (isReplay || alreadySeen) {
    return { changed: false, events: [], replayed: true };
  }

  const npc = world.npcs[event.npcId];
  const hearts = getNpcHearts(npc.friendshipPoints);
  if (hearts < event.requiredHearts) {
    return { changed: false, events: [] };
  }

  world.seenHeartEvents.push(event.id);
  if (!world.unlockedRecipes.includes(event.unlockedRecipeId)) {
    world.unlockedRecipes.push(event.unlockedRecipeId);
  }

  const prevPoints = npc.friendshipPoints;
  npc.friendshipPoints = Math.min(MAX_FRIENDSHIP_POINTS, prevPoints + choice.friendshipBonus);
  const friendshipGain = npc.friendshipPoints - prevPoints;

  const events: SimEvent[] = [];
  const dropEvent = deliverDropToPlayer(
    world,
    world.player.x,
    world.player.y,
    event.rewardItem.itemId,
    event.rewardItem.count,
    event.rewardItem.quality,
  );
  recordItemDiscovery(world, event.rewardItem.itemId, event.rewardItem.quality);
  events.push(dropEvent);
  events.push({
    type: 'HEART_EVENT_COMPLETED',
    eventId: event.id,
    npcId: event.npcId,
    unlockedRecipeId: event.unlockedRecipeId,
    friendshipGain,
  });

  return {
    changed: true,
    events,
  };
}

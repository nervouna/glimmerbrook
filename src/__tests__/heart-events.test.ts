import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  HEART_EVENTS,
  HEART_EVENT_LIST,
  getHeartEventById,
  getHeartEventsForNpc,
} from '../content/heartEvents';
import { ITEMS } from '../content/items';
import { NPC_IDS } from '../content/npcs';
import { QA_PRESETS, parseQAQueryParams } from '../game/qaConfig';
import { createGameStore } from '../game/store';
import { translateKey } from '../i18n';
import { createInitialWorldState } from '../sim/grid';
import {
  completeHeartEvent,
  getAllAvailableHeartEvents,
  getNextAvailableHeartEvent,
} from '../sim/heartEvents';
import { MAX_FRIENDSHIP_POINTS } from '../sim/npc';
import { DialogueBox } from '../ui/DialogueBox';
import { HeartEventModal } from '../ui/HeartEventModal';
import { hasDedicatedItemIcon } from '../ui/ItemIcon';
import { JournalModal } from '../ui/JournalModal';

const EXPECTED_EVENTS: ReadonlyArray<{
  id: string;
  npcId: string;
  requiredHearts: 2 | 4;
  unlockedRecipeId: string;
  rewardItem: { itemId: string; count: number; quality: 0 | 1 };
}> = [
  {
    id: 'mina_2',
    npcId: 'mina',
    requiredHearts: 2,
    unlockedRecipeId: 'sunlit_berry_tart',
    rewardItem: { itemId: 'seed_tulip', count: 2, quality: 0 },
  },
  {
    id: 'mina_4',
    npcId: 'mina',
    requiredHearts: 4,
    unlockedRecipeId: 'blossom_nectar_tea',
    rewardItem: { itemId: 'strawberry_jam', count: 1, quality: 1 },
  },
  {
    id: 'bram_2',
    npcId: 'bram',
    requiredHearts: 2,
    unlockedRecipeId: 'hearth_pumpkin_stew',
    rewardItem: { itemId: 'coal', count: 3, quality: 0 },
  },
  {
    id: 'bram_4',
    npcId: 'bram',
    requiredHearts: 4,
    unlockedRecipeId: 'golden_forge_feast',
    rewardItem: { itemId: 'gold_bar', count: 1, quality: 0 },
  },
  {
    id: 'sora_2',
    npcId: 'sora',
    requiredHearts: 2,
    unlockedRecipeId: 'river_trout_medley',
    rewardItem: { itemId: 'blueberry', count: 2, quality: 0 },
  },
  {
    id: 'sora_4',
    npcId: 'sora',
    requiredHearts: 4,
    unlockedRecipeId: 'twilight_koi_sashimi',
    rewardItem: { itemId: 'raindrop_koi', count: 1, quality: 1 },
  },
  {
    id: 'oren_2',
    npcId: 'oren',
    requiredHearts: 2,
    unlockedRecipeId: 'windmill_honey_loaf',
    rewardItem: { itemId: 'artisan_flour', count: 2, quality: 0 },
  },
  {
    id: 'oren_4',
    npcId: 'oren',
    requiredHearts: 4,
    unlockedRecipeId: 'starlight_solstice_cake',
    rewardItem: { itemId: 'golden_egg', count: 1, quality: 1 },
  },
];

describe('Heart Events content definitions', () => {
  it('defines all 8 Heart Events (4 NPCs x 2 tiers) with valid reward items, unique recipes, and bilingual keys', () => {
    expect(HEART_EVENT_LIST).toHaveLength(8);

    const recipeIds = new Set<string>();
    for (const expected of EXPECTED_EVENTS) {
      const def = getHeartEventById(expected.id);
      expect(def, `missing Heart Event ${expected.id}`).toBeDefined();
      expect(HEART_EVENTS[expected.id as keyof typeof HEART_EVENTS]).toEqual(def);
      expect(def!.npcId).toBe(expected.npcId);
      expect(def!.requiredHearts).toBe(expected.requiredHearts);
      expect(def!.unlockedRecipeId).toBe(expected.unlockedRecipeId);
      expect(def!.rewardItem).toEqual(expected.rewardItem);

      expect(ITEMS[def!.rewardItem.itemId], `invalid reward item ${def!.rewardItem.itemId}`).toBeDefined();
      expect(hasDedicatedItemIcon(def!.rewardItem.itemId)).toBe(true);
      recipeIds.add(def!.unlockedRecipeId);

      expect(def!.beats.length).toBeGreaterThanOrEqual(3);
      expect(def!.beats.length).toBeLessThanOrEqual(4);
      expect(def!.choices).toHaveLength(2);
      const bonuses = def!.choices.map((c) => c.friendshipBonus).sort((a, b) => a - b);
      expect(bonuses).toEqual([15, 25]);

      for (const locale of ['zh-CN', 'en'] as const) {
        const keys = [
          def!.titleKey,
          def!.locationKey,
          def!.summaryKey,
          def!.choicePromptKey,
          def!.closingBeat.textKey,
          `heartEvents.recipes.${def!.unlockedRecipeId}`,
          ...def!.beats.map((b) => b.textKey),
          ...def!.choices.flatMap((c) => [c.labelKey, c.responseTextKey]),
        ];
        for (const key of keys) {
          const resolved = translateKey(locale, key);
          expect(resolved, `missing translation ${locale}.${key}`).not.toBe(key);
          expect(resolved.trim().length, `empty translation ${locale}.${key}`).toBeGreaterThan(0);
        }
      }
    }

    expect(recipeIds.size).toBe(8);

    for (const npcId of NPC_IDS) {
      const npcEvents = getHeartEventsForNpc(npcId);
      expect(npcEvents).toHaveLength(2);
      expect(npcEvents[0]!.requiredHearts).toBe(2);
      expect(npcEvents[1]!.requiredHearts).toBe(4);
    }
  });
});

describe('Heart Event simulation & rewards', () => {
  it('unlocks tier 2 at 200 pts, tier 4 at 400 pts after tier 2 is seen, and returns null when all tiers are seen', () => {
    const world = createInitialWorldState(1024);
    expect(world.seenHeartEvents).toEqual([]);
    expect(world.unlockedRecipes).toEqual([]);

    world.npcs.mina.friendshipPoints = 199;
    expect(getNextAvailableHeartEvent(world, 'mina')).toBeNull();

    world.npcs.mina.friendshipPoints = 200;
    expect(getNextAvailableHeartEvent(world, 'mina')?.id).toBe('mina_2');

    // Even at 450 pts, tier 2 comes before tier 4 while unseen
    world.npcs.mina.friendshipPoints = 450;
    expect(getNextAvailableHeartEvent(world, 'mina')?.id).toBe('mina_2');

    // Once tier 2 is seen, tier 4 unlocks at 400+ pts
    world.seenHeartEvents.push('mina_2');
    expect(getNextAvailableHeartEvent(world, 'mina')?.id).toBe('mina_4');

    world.npcs.mina.friendshipPoints = 399;
    expect(getNextAvailableHeartEvent(world, 'mina')).toBeNull();

    world.npcs.mina.friendshipPoints = 400;
    world.npcs.bram.friendshipPoints = 220;
    const allAvailable = getAllAvailableHeartEvents(world);
    expect(allAvailable.map((e) => e.id)).toEqual(['mina_4', 'bram_2']);

    world.seenHeartEvents.push('mina_4');
    expect(getNextAvailableHeartEvent(world, 'mina')).toBeNull();
  });

  it('awards choice friendship (clamped at 500), records seen & recipe, delivers item, emits event, and blocks duplicate replay rewards', () => {
    const world = createInitialWorldState(2026);
    world.npcs.mina.friendshipPoints = 190;

    // Unmet requiredHearts -> no-op
    expect(completeHeartEvent(world, 'mina_2', 0)).toEqual({
      changed: false,
      events: [],
    });

    // Invalid choiceIndex -> no-op
    world.npcs.mina.friendshipPoints = 220;
    expect(completeHeartEvent(world, 'mina_2', 2)).toEqual({
      changed: false,
      events: [],
    });
    expect(completeHeartEvent(world, 'mina_2', -1)).toEqual({
      changed: false,
      events: [],
    });

    // Complete tier 2 with resonant choice (+25 or +15 depending on order)
    const mina2 = getHeartEventById('mina_2')!;
    const expectedBonus = mina2.choices[0].friendshipBonus;
    const res1 = completeHeartEvent(world, 'mina_2', 0, false);

    expect(res1.changed).toBe(true);
    expect(world.npcs.mina.friendshipPoints).toBe(220 + expectedBonus);
    expect(world.seenHeartEvents).toEqual(['mina_2']);
    expect(world.unlockedRecipes).toEqual(['sunlit_berry_tart']);
    expect(world.discoveredItems).toContain('seed_tulip');

    const tulipCountAfterFirst = world.player.inventory.reduce(
      (sum, s) => (s && s.itemId === 'seed_tulip' && s.quality === 0 ? sum + s.count : sum),
      0,
    );
    expect(tulipCountAfterFirst).toBe(2);

    expect(res1.events).toContainEqual({
      type: 'HEART_EVENT_COMPLETED',
      eventId: 'mina_2',
      npcId: 'mina',
      unlockedRecipeId: 'sunlit_berry_tart',
      friendshipGain: expectedBonus,
    });

    // Replay returns replayed: true and grants zero duplicate items/friendship
    const pointsBeforeReplay = world.npcs.mina.friendshipPoints;
    const replayRes = completeHeartEvent(world, 'mina_2', 0, true);
    expect(replayRes).toEqual({
      changed: false,
      events: [],
      replayed: true,
    });
    expect(world.npcs.mina.friendshipPoints).toBe(pointsBeforeReplay);
    expect(world.seenHeartEvents).toEqual(['mina_2']);
    expect(world.unlockedRecipes).toEqual(['sunlit_berry_tart']);
    const tulipCountAfterReplay = world.player.inventory.reduce(
      (sum, s) => (s && s.itemId === 'seed_tulip' && s.quality === 0 ? sum + s.count : sum),
      0,
    );
    expect(tulipCountAfterReplay).toBe(2);

    // Clamps friendship at MAX_FRIENDSHIP_POINTS (500)
    world.npcs.mina.friendshipPoints = 490;
    const res2 = completeHeartEvent(world, 'mina_4', 0, false);
    expect(res2.changed).toBe(true);
    expect(world.npcs.mina.friendshipPoints).toBe(MAX_FRIENDSHIP_POINTS);
    expect(world.discoveredStarItems).toContain('strawberry_jam');
    expect(res2.events).toContainEqual({
      type: 'HEART_EVENT_COMPLETED',
      eventId: 'mina_4',
      npcId: 'mina',
      unlockedRecipeId: 'blossom_nectar_tea',
      friendshipGain: 10,
    });
  });
});

describe('Heart Event QA preset, store, and UI rendering', () => {
  it('recognizes preset=heart_event_preview in parseQAQueryParams and QA_PRESETS', () => {
    const parsed = parseQAQueryParams('?qa=1&preset=heart_event_preview');
    expect(parsed.enabled).toBe(true);
    expect(parsed.preset).toBe('heart_event_preview');
    expect(QA_PRESETS.heart_event_preview).toBeDefined();
    expect(QA_PRESETS.heart_event_preview.activeZone).toBe('square');
  });

  it('tracks seenHeartEvents, unlockedRecipes, npcFriendships, and activeHeartEvent in Zustand store', () => {
    const store = createGameStore();
    expect(store.getState().seenHeartEvents).toEqual([]);
    expect(store.getState().unlockedRecipes).toEqual([]);
    expect(store.getState().activeHeartEvent).toBeNull();

    const world = createInitialWorldState(1024);
    world.npcs.mina.friendshipPoints = 220;
    completeHeartEvent(world, 'mina_2', 0, false);
    store.getState().syncFromWorld(world, 0, null, false, null);

    expect(store.getState().seenHeartEvents).toEqual(['mina_2']);
    expect(store.getState().unlockedRecipes).toEqual(['sunlit_berry_tart']);
    expect(store.getState().npcFriendships.mina.hearts).toBe(2);
    expect(store.getState().npcFriendships.mina.friendshipPoints).toBe(
      world.npcs.mina.friendshipPoints,
    );

    store.getState().setActiveHeartEvent({ eventId: 'mina_2', isReplay: true });
    expect(store.getState().activeHeartEvent).toEqual({ eventId: 'mina_2', isReplay: true });
  });

  it('renders HeartEventModal, DialogueBox Heart Event trigger, and JournalModal Villagers tab in both locales', () => {
    const world = createInitialWorldState(1024);
    world.npcs.mina.friendshipPoints = 220;
    world.npcs.bram.friendshipPoints = 250;
    completeHeartEvent(world, 'bram_2', 0, false);

    for (const locale of ['zh-CN', 'en'] as const) {
      const theaterHtml = renderToStaticMarkup(
        createElement(HeartEventModal, {
          open: true,
          locale,
          eventId: 'mina_2',
          isReplay: true,
          instantReveal: true,
          onCompleteChoice: () => {},
          onClose: () => {},
        }),
      );
      expect(theaterHtml).toContain('data-testid="heart-event-modal"');
      expect(theaterHtml).toContain('data-testid="heart-event-replay-badge"');
      expect(theaterHtml).toContain('./assets/portraits/mina_');

      const dialogueHtml = renderToStaticMarkup(
        createElement(DialogueBox, {
          open: true,
          locale,
          npcId: 'mina',
          expression: 'happy',
          text: translateKey(locale, 'npcs.dialogue.mina.spring_1'),
          friendshipPoints: 220,
          giftableItem: null,
          giftedToday: false,
          availableHeartEventId: 'mina_2',
          onStartHeartEvent: () => {},
          onAdvanceOrClose: () => {},
          onGiftHeldItem: () => {},
          onDeliverQuest: () => {},
          onClose: () => {},
        }),
      );
      expect(dialogueHtml).toContain('data-testid="dialogue-heart-event-btn"');

      const journalHtml = renderToStaticMarkup(
        createElement(JournalModal, {
          open: true,
          tab: 'villagers',
          locale,
          gold: 150,
          inventory: world.player.inventory,
          toolTiers: world.player.toolTiers,
          discoveredItems: world.discoveredItems,
          discoveredStarItems: world.discoveredStarItems,
          restorationStage: world.restorationStage,
          coopBuilt: false,
          coopChickens: [],
          coopHayInTrough: 0,
          coopNestEggsCount: 0,
          windmill: world.windmill,
          shrineOfferings: world.shrineOfferings,
          seenHeartEvents: world.seenHeartEvents,
          unlockedRecipes: world.unlockedRecipes,
          npcFriendships: {
            mina: {
              id: 'mina',
              friendshipPoints: 220,
              hearts: 2,
              talkedToday: false,
              giftedToday: false,
            },
            bram: {
              id: 'bram',
              friendshipPoints: world.npcs.bram.friendshipPoints,
              hearts: 2,
              talkedToday: false,
              giftedToday: false,
            },
            sora: {
              id: 'sora',
              friendshipPoints: 0,
              hearts: 0,
              talkedToday: false,
              giftedToday: false,
            },
            oren: {
              id: 'oren',
              friendshipPoints: 0,
              hearts: 0,
              talkedToday: false,
              giftedToday: false,
            },
          },
          onSetTab: () => {},
          onClose: () => {},
          onSwapInventorySlots: () => {},
          onCraftItem: () => {},
          onStartHeartEvent: () => {},
          onPlayUiClick: () => {},
        }),
      );
      expect(journalHtml).toContain('data-testid="journal-tab-villagers"');
      expect(journalHtml).toContain('data-testid="journal-villagers-panel"');
      expect(journalHtml).toContain('data-testid="villager-heart-play-mina_2"');
      expect(journalHtml).toContain('data-testid="villager-heart-replay-bram_2"');
    }
  });
});

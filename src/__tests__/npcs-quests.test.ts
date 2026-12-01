import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../content/items';
import { NPCS, NPC_IDS, NPC_LIST, type NpcExpression, type NpcId } from '../content/npcs';
import { QA_PRESETS } from '../game/qaConfig';
import { DICTIONARIES, translateKey } from '../i18n';
import { LightingController } from '../render/LightingController';
import { NpcRenderer } from '../render/NpcRenderer';
import { sleepAndAdvanceDay } from '../sim/economy';
import { createInitialWorldState, ensureZone, isInBounds, isWalkable } from '../sim/grid';
import { addItemToInventory, selectHotbarSlot } from '../sim/inventory';
import {
  DAILY_TALK_FRIENDSHIP,
  MAX_FRIENDSHIP_POINTS,
  evaluateNpcGift,
  getNpcHearts,
  getNpcScheduleWaypoint,
  giftSelectedItemToNpc,
  resolveNpcDialogue,
  talkToNpc,
  updateNpcsForTime,
} from '../sim/npc';
import {
  BULLETIN_FRIENDSHIP_REWARD,
  acceptBulletinRequest,
  completeBulletinRequest,
  generateDailyBulletinRequests,
} from '../sim/quests';
import { deserializeSave, serializeSave } from '../sim/save';
import type { Weather } from '../sim/state';
import { createCalendarState } from '../sim/time';
import { BulletinModal } from '../ui/BulletinModal';
import { DialogueBox } from '../ui/DialogueBox';
import { hasDedicatedItemIcon } from '../ui/ItemIcon';
import { WorldMapModal } from '../ui/WorldMapModal';

interface NodeFsSubset {
  existsSync: (path: string) => boolean;
  readFileSync: (path: string) => Uint8Array;
}

interface NodeUrlSubset {
  fileURLToPath: (url: URL | string) => string;
}

async function loadNodeFs(): Promise<NodeFsSubset> {
  const spec = `${'node:'}fs`;
  return (await import(/* @vite-ignore */ spec)) as NodeFsSubset;
}

async function loadNodeUrl(): Promise<NodeUrlSubset> {
  const spec = `${'node:'}url`;
  return (await import(/* @vite-ignore */ spec)) as NodeUrlSubset;
}

const PORTRAIT_EXPRESSIONS: readonly NpcExpression[] = ['neutral', 'happy', 'surprised'];
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe('static quantized 64x64 studio PNG portraits', () => {
  it('commits all 12 static 64x64 valid PNG portraits on disk with local paths', async () => {
    const fs = await loadNodeFs();
    const { fileURLToPath } = await loadNodeUrl();
    const decoder = new TextDecoder('ascii');
    for (const npcId of NPC_IDS) {
      for (const expr of PORTRAIT_EXPRESSIONS) {
        const filePath = fileURLToPath(
          new URL(`../../public/assets/portraits/${npcId}_${expr}.png`, import.meta.url),
        );
        expect(fs.existsSync(filePath), `missing portrait file: ${filePath}`).toBe(true);

        const buf = fs.readFileSync(filePath);
        expect(buf.length).toBeGreaterThan(200);
        for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
          expect(buf[i], `invalid PNG signature byte ${i} for ${npcId}_${expr}.png`).toBe(
            PNG_SIGNATURE[i],
          );
        }

        const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
        expect(decoder.decode(buf.subarray(12, 16))).toBe('IHDR');
        const width = view.getUint32(16, false);
        const height = view.getUint32(20, false);
        expect(width, `${npcId}_${expr}.png width`).toBe(64);
        expect(height, `${npcId}_${expr}.png height`).toBe(64);

        expect(NPCS[npcId].portraits[expr]).toBe(`./assets/portraits/${npcId}_${expr}.png`);
        expect(NPCS[npcId].portraits[expr]).not.toMatch(/^https?:\/\//i);
      }
    }
  });
});

describe('villager definitions, sunny & rainy schedules, talk & explicit gifting', () => {
  it('defines Mina, Bram, Sora, and Elder Oren with exact loved gifts and walkable schedules', () => {
    expect(NPC_LIST).toHaveLength(4);
    expect(NPCS.mina.lovedGifts).toEqual(['tulip', 'strawberry_jam', 'snowdrop_herb']);
    expect(NPCS.bram.lovedGifts).toEqual(['copper_bar', 'golden_pumpkin', 'artisan_pickles']);
    expect(NPCS.sora.lovedGifts).toEqual(['raindrop_koi', 'blueberry', 'tulip']);
    expect(NPCS.oren.lovedGifts).toEqual(['artisan_flour', 'golden_egg', 'starlight_jam']);

    const world = createInitialWorldState(1024);
    const checkTimes = [390, 540, 600, 840, 1020, 1110, 1200, 1320];
    const checkWeathers: readonly Weather[] = ['sunny', 'breezy', 'rainy'];

    for (const npcId of NPC_IDS) {
      for (const weather of checkWeathers) {
        for (const minute of checkTimes) {
          const wp = getNpcScheduleWaypoint(npcId, minute, weather);
          const zone = ensureZone(world, wp.zone);
          expect(
            isInBounds(zone, wp.x, wp.y),
            `${npcId} @ ${minute} (${weather}) out of bounds in ${wp.zone}`,
          ).toBe(true);
          expect(
            isWalkable(zone, wp.x, wp.y),
            `${npcId} @ ${minute} (${weather}) blocked at (${wp.x},${wp.y}) in ${wp.zone}`,
          ).toBe(true);
        }
      }
    }

    // Specific PRD Section 4.7 schedule spots & rainy shelters
    expect(getNpcScheduleWaypoint('mina', 600, 'sunny').zone).toBe('square');
    expect(getNpcScheduleWaypoint('mina', 1110, 'sunny').activity).toBe('flowers');
    expect(getNpcScheduleWaypoint('mina', 1110, 'rainy').activity).toBe('shelter_rain');

    expect(getNpcScheduleWaypoint('bram', 600, 'sunny').zone).toBe('square');
    expect(getNpcScheduleWaypoint('bram', 1050, 'sunny').zone).toBe('homestead');
    expect(getNpcScheduleWaypoint('bram', 1050, 'rainy').zone).toBe('square');

    expect(getNpcScheduleWaypoint('sora', 840, 'sunny').zone).toBe('riverbank');
    expect(getNpcScheduleWaypoint('sora', 840, 'rainy').zone).toBe('square');
    expect(getNpcScheduleWaypoint('sora', 1140, 'sunny').zone).toBe('riverbank');

    expect(getNpcScheduleWaypoint('oren', 540, 'sunny').zone).toBe('square');
    expect(getNpcScheduleWaypoint('oren', 840, 'sunny').zone).toBe('homestead');
    expect(getNpcScheduleWaypoint('oren', 1140, 'sunny').zone).toBe('square');
  });

  it('smoothly interpolates villagers toward active schedule waypoints across zones', () => {
    const world = createInitialWorldState(1024);
    world.weather = 'sunny';
    world.calendar = createCalendarState(1, 'spring', 2, 840); // 14:00
    // Start Sora in Square and simulate time stepping toward Riverbank easel
    world.npcs.sora.zone = 'square';
    world.npcs.sora.x = 12;
    world.npcs.sora.y = 14;

    updateNpcsForTime(world, 2.0);
    expect(world.npcs.sora.x).toBeGreaterThan(12);

    // Advance enough seconds to complete portal transition to Riverbank
    for (let i = 0; i < 40; i += 1) {
      updateNpcsForTime(world, 0.5);
    }
    const target = getNpcScheduleWaypoint('sora', 840, 'sunny');
    expect(world.npcs.sora.zone).toBe('riverbank');
    expect(world.npcs.sora.x).toBeCloseTo(target.x, 1);
    expect(world.npcs.sora.y).toBeCloseTo(target.y, 1);
  });

  it('awards +15 talk friendship once per day, adapts dialogue to context, and never accidentally gifts on talk', () => {
    const world = createInitialWorldState(1024);
    addItemToInventory(world.player.inventory, 'tulip', 2, 0);
    const tulipSlot = world.player.inventory.findIndex((s) => s?.itemId === 'tulip');
    selectHotbarSlot(world.player, tulipSlot);

    const talk1 = talkToNpc(world, 'mina');
    expect(talk1.changed).toBe(true);
    expect(world.npcs.mina.talkedToday).toBe(true);
    expect(world.npcs.mina.friendshipPoints).toBe(DAILY_TALK_FRIENDSHIP);
    // Talking MUST NEVER consume the held gift item or mark giftedToday
    expect(world.player.inventory[tulipSlot]?.count).toBe(2);
    expect(world.npcs.mina.giftedToday).toBe(false);
    expect(translateKey('zh-CN', talk1.dialogueKey).trim().length).toBeGreaterThan(0);
    expect(translateKey('en', talk1.dialogueKey).trim().length).toBeGreaterThan(0);

    const talk2 = talkToNpc(world, 'mina');
    expect(world.npcs.mina.friendshipPoints).toBe(DAILY_TALK_FRIENDSHIP);
    expect(talk2.dialogueKey).toBeTruthy();
    expect(talk2.dialogueKey).not.toBe(talk1.dialogueKey);
    expect(world.npcs.mina.talkCountToday).toBe(2);

    // Context reactivity across weather, season, friendship hearts, and restorationStage
    const keys = new Set<string>();
    world.weather = 'rainy';
    keys.add(talkToNpc(world, 'sora').dialogueKey);
    world.weather = 'sunny';
    world.calendar = createCalendarState(1, 'winter', 5, 600);
    keys.add(talkToNpc(world, 'sora').dialogueKey);
    world.npcs.sora.friendshipPoints = 350;
    world.calendar = createCalendarState(1, 'summer', 6, 600);
    keys.add(talkToNpc(world, 'sora').dialogueKey);
    world.restorationStage = 3;
    world.calendar = createCalendarState(1, 'autumn', 9, 600);
    keys.add(talkToNpc(world, 'sora').dialogueKey);
    expect(keys.size).toBeGreaterThanOrEqual(3);
  });

  it('handles explicit gifting: loved (+80), liked (+45), neutral (+20), Star 1.25x, tool rejection, and daily reset', () => {
    const world = createInitialWorldState(2048);

    // Tool rejection
    selectHotbarSlot(world.player, 0); // tool_hoe
    const toolRes = giftSelectedItemToNpc(world, 'mina');
    expect(toolRes.changed).toBe(false);
    expect(toolRes.toastKey).toBe('toasts.cannotGiftTool');
    expect(world.npcs.mina.giftedToday).toBe(false);
    expect(world.player.inventory[0]?.itemId).toBe('tool_hoe');

    // Star Quality loved gift to Mina (+80 * 1.25 = +100 -> 1 heart!)
    addItemToInventory(world.player.inventory, 'tulip', 1, 1);
    const starTulipSlot = world.player.inventory.findIndex((s) => s?.itemId === 'tulip' && s.quality === 1);
    selectHotbarSlot(world.player, starTulipSlot);

    const lovedRes = giftSelectedItemToNpc(world, 'mina');
    expect(lovedRes.changed).toBe(true);
    expect(lovedRes.reaction).toBe('love');
    expect(lovedRes.pointsAwarded).toBe(100);
    expect(world.npcs.mina.friendshipPoints).toBe(100);
    expect(getNpcHearts(world.npcs.mina.friendshipPoints)).toBe(1);
    expect(world.npcs.mina.giftedToday).toBe(true);
    expect(world.player.inventory[starTulipSlot]).toBeNull();
    expect(
      lovedRes.events.some(
        (e) => e.type === 'NPC_GIFTED' && e.npcId === 'mina' && e.itemId === 'tulip' && e.reaction === 'love',
      ),
    ).toBe(true);

    // Second gift same day blocked
    addItemToInventory(world.player.inventory, 'turnip', 1, 0);
    const turnipSlot = world.player.inventory.findIndex((s) => s?.itemId === 'turnip');
    selectHotbarSlot(world.player, turnipSlot);
    const secondRes = giftSelectedItemToNpc(world, 'mina');
    expect(secondRes.changed).toBe(false);
    expect(world.player.inventory[turnipSlot]?.count).toBe(1);

    // Liked gift to Bram (+45 normal, +56 Star) & Neutral (+20 normal, +25 Star)
    expect(evaluateNpcGift('bram', 'copper_bar', 0)).toMatchObject({ reaction: 'love', points: 80 });
    expect(evaluateNpcGift('bram', 'copper_bar', 1)).toMatchObject({ reaction: 'love', points: 100 });
    expect(evaluateNpcGift('bram', 'coal', 0)).toMatchObject({ reaction: 'like', points: 45 });
    expect(evaluateNpcGift('bram', 'coal', 1)).toMatchObject({ reaction: 'like', points: 56 });
    expect(evaluateNpcGift('bram', 'wood', 0)).toMatchObject({ reaction: 'neutral', points: 20 });
    expect(evaluateNpcGift('bram', 'wood', 1)).toMatchObject({ reaction: 'neutral', points: 25 });

    // Sleep resets talkedToday & giftedToday and clamps hearts <= 5
    world.npcs.oren.talkedToday = true;
    world.npcs.oren.giftedToday = true;
    world.npcs.oren.friendshipPoints = MAX_FRIENDSHIP_POINTS;
    expect(getNpcHearts(world.npcs.oren.friendshipPoints)).toBe(5);
    sleepAndAdvanceDay(world, false);
    expect(world.npcs.mina.talkedToday).toBe(false);
    expect(world.npcs.mina.giftedToday).toBe(false);
    expect(world.npcs.oren.talkedToday).toBe(false);
    expect(world.npcs.oren.giftedToday).toBe(false);
  });

  it('respects time of day, returns distinct same-day follow-ups, and resets talkCountToday on new day', () => {
    const world = createInitialWorldState(1024);
    world.weather = 'sunny';

    // Spring Day 1 morning: Mina uses morning greeting
    world.calendar = createCalendarState(1, 'spring', 1, 480);
    const morningMina = resolveNpcDialogue(world, 'mina');
    expect(morningMina.dialogueKey).toBe('npcs.dialogue.mina.spring_1');

    // Spring Day 1 afternoon (13:30): no morning greeting!
    world.calendar = createCalendarState(1, 'spring', 1, 810);
    const afternoonMina = resolveNpcDialogue(world, 'mina');
    expect(afternoonMina.dialogueKey).not.toBe('npcs.dialogue.mina.spring_1');
    expect(translateKey('zh-CN', afternoonMina.dialogueKey)).not.toContain('早安');
    expect(translateKey('en', afternoonMina.dialogueKey).toLowerCase()).not.toContain('good morning');

    // Evening (19:00): dedicated evening line
    world.calendar = createCalendarState(1, 'spring', 1, 1140);
    const eveningMina = resolveNpcDialogue(world, 'mina');
    expect(eveningMina.dialogueKey).toBe('npcs.dialogue.mina.evening');
    expect(eveningMina.dialogueKey).not.toBe(afternoonMina.dialogueKey);

    // Every villager has distinct same-day follow-up lines and valid afternoon/evening lines
    for (const npcId of NPC_IDS) {
      world.calendar = createCalendarState(1, 'spring', 1, 810);
      world.npcs[npcId].talkCountToday = 0;
      const first = talkToNpc(world, npcId);
      expect(world.npcs[npcId].talkCountToday).toBe(1);

      const second = talkToNpc(world, npcId);
      expect(world.npcs[npcId].talkCountToday).toBe(2);
      expect(second.dialogueKey).not.toBe(first.dialogueKey);
      expect(translateKey('zh-CN', second.dialogueKey).trim().length).toBeGreaterThan(0);
      expect(translateKey('en', second.dialogueKey).trim().length).toBeGreaterThan(0);

      const third = talkToNpc(world, npcId);
      expect(third.dialogueKey).not.toBe(second.dialogueKey);
    }

    sleepAndAdvanceDay(world, false);
    for (const npcId of NPC_IDS) {
      expect(world.npcs[npcId].talkCountToday).toBe(0);
    }
  });
});

describe('Community Bulletin Board requests, save round-trip, i18n, 3D rigs & UI', () => {
  it('generates 2 deterministic obtainable seasonal requests and handles accept/complete rewards', () => {
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      const requests = generateDailyBulletinRequests(1024, season, 5);
      expect(requests).toHaveLength(2);
      expect(requests[0]!.requesterNpcId).not.toBe(requests[1]!.requesterNpcId);
      for (const req of requests) {
        expect(ITEMS[req.itemId], `bulletin item ${req.itemId} missing in ITEMS`).toBeDefined();
        expect(hasDedicatedItemIcon(req.itemId), `missing icon for ${req.itemId}`).toBe(true);
        expect(req.count).toBeGreaterThanOrEqual(1);
        expect(req.rewardGold).toBeGreaterThan(0);
        expect(req.rewardFriendship).toBe(BULLETIN_FRIENDSHIP_REWARD);
      }
      // Deterministic repeat check
      expect(generateDailyBulletinRequests(1024, season, 5)).toEqual(requests);
    }

    const world = createInitialWorldState(512);
    expect(world.bulletinRequests).toHaveLength(2);
    const req = world.bulletinRequests[0]!;
    const requester: NpcId = req.requesterNpcId;
    const goldBefore = world.player.gold;
    const friendBefore = world.npcs[requester].friendshipPoints;

    const acceptRes = acceptBulletinRequest(world, req.id);
    expect(acceptRes.changed).toBe(true);
    expect(world.bulletinRequests[0]!.accepted).toBe(true);

    // Fails when player lacks items
    expect(completeBulletinRequest(world, req.id).changed).toBe(false);

    // Give player required items & complete
    addItemToInventory(world.player.inventory, req.itemId, req.count, 0);
    const completeRes = completeBulletinRequest(world, req.id);
    expect(completeRes.changed).toBe(true);
    expect(world.bulletinRequests[0]!.completed).toBe(true);
    expect(world.player.gold).toBe(goldBefore + req.rewardGold);
    expect(world.npcs[requester].friendshipPoints).toBe(friendBefore + req.rewardFriendship);
    expect(completeRes.events.some((e) => e.type === 'SHIPPING_ADDED')).toBe(true);
  });

  it('round-trips world.npcs and world.bulletinRequests losslessly in save.ts', () => {
    const world = createInitialWorldState(777);
    talkToNpc(world, 'mina');
    addItemToInventory(world.player.inventory, 'tulip', 1, 1);
    const slot = world.player.inventory.findIndex((s) => s?.itemId === 'tulip' && s.quality === 1);
    selectHotbarSlot(world.player, slot);
    giftSelectedItemToNpc(world, 'mina');
    acceptBulletinRequest(world, world.bulletinRequests[0]!.id);

    const raw = serializeSave(world, 'slot-1', '2026-12-01T10:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world).toEqual(world);
    expect(restored.world.npcs.mina.friendshipPoints).toBe(115);
    expect(restored.world.npcs.mina.talkedToday).toBe(true);
    expect(restored.world.npcs.mina.giftedToday).toBe(true);
    expect(restored.world.bulletinRequests[0]?.accepted).toBe(true);
  });

  it('renders DialogueBox, BulletinModal, WorldMapModal villager pins, NpcRenderer, and QA preset', () => {
    expect(QA_PRESETS.townsfolk_dialogue).toBeDefined();
    expect(QA_PRESETS.townsfolk_dialogue.activeZone).toBe('square');
    expect(QA_PRESETS.townsfolk_dialogue.minuteOfDay).toBe(600);

    const world = createInitialWorldState(1024);
    world.activeZone = 'square';
    updateNpcsForTime(world, 60);

    const lighting = new LightingController();
    const npcRenderer = new NpcRenderer(lighting.sharedUniforms);
    npcRenderer.update(world, 0.016, 1.0);
    expect(npcRenderer.getVisibleVillagerCount('square', world)).toBeGreaterThanOrEqual(2);
    expect(npcRenderer.getVisibleVillagerCount('farmhouse', world)).toBe(0);
    npcRenderer.dispose();
    lighting.dispose();

    for (const locale of ['zh-CN', 'en'] as const) {
      const dialogueHtml = renderToStaticMarkup(
        createElement(DialogueBox, {
          open: true,
          locale,
          npcId: 'mina',
          expression: 'happy',
          text: translateKey(locale, 'npcs.dialogue.mina.spring_1'),
          friendshipPoints: 240,
          giftableItem: { itemId: 'tulip', count: 2, quality: 1 },
          giftedToday: false,
          completableQuest: null,
          onAdvanceOrClose: () => {},
          onGiftHeldItem: () => {},
          onDeliverQuest: () => {},
          onClose: () => {},
        }),
      );
      expect(dialogueHtml).toContain('data-testid="dialogue-box"');
      expect(dialogueHtml).toContain('./assets/portraits/mina_happy.png');
      expect(dialogueHtml).toContain('data-testid="dialogue-hearts"');
      expect(dialogueHtml).toContain('data-testid="dialogue-affection-points"');
      expect(dialogueHtml).toContain('240 / 500');
      expect(dialogueHtml).toContain(DICTIONARIES[locale].npcs.names.mina);

      const bulletinHtml = renderToStaticMarkup(
        createElement(BulletinModal, {
          open: true,
          locale,
          season: 'spring',
          day: 4,
          requests: world.bulletinRequests,
          inventory: world.player.inventory,
          onAccept: () => {},
          onDeliver: () => {},
          onClose: () => {},
        }),
      );
      expect(bulletinHtml).toContain('data-testid="bulletin-modal"');
      expect(bulletinHtml).toContain(DICTIONARIES[locale].bulletin.title);

      const mapHtml = renderToStaticMarkup(
        createElement(WorldMapModal, {
          open: true,
          locale,
          activeZone: 'square',
          playerTile: { x: 10, y: 8 },
          season: 'spring',
          day: 4,
          weather: 'sunny',
          tomorrowWeather: 'sunny',
          restorationStage: 0,
          villagerPins: NPC_IDS.map((id) => ({
            id,
            nameKey: NPCS[id].nameKey,
            zone: world.npcs[id].zone,
            x: world.npcs[id].x,
            y: world.npcs[id].y,
            color: NPCS[id].mapPinColor,
          })),
          onClose: () => {},
        }),
      );
      expect(mapHtml).toContain('data-testid="map-villager-pin-mina"');
      expect(mapHtml).toContain('data-testid="map-villager-pin-bram"');
      expect(mapHtml).toContain('data-testid="map-villager-pin-sora"');
      expect(mapHtml).toContain('data-testid="map-villager-pin-oren"');
    }
  });
});

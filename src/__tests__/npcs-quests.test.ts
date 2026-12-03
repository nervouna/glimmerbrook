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
import {
  createInitialWorldState,
  ensureZone,
  getTile,
  isBlockedByProp,
  isElevationTransitionAllowed,
  isInBounds,
  isStaticTilePassableFrom,
  isStaticTileWalkable,
  isTilePassableFrom,
  isWalkable,
} from '../sim/grid';
import { addItemToInventory, selectHotbarSlot } from '../sim/inventory';
import {
  DAILY_TALK_FRIENDSHIP,
  MAX_FRIENDSHIP_POINTS,
  evaluateNpcGift,
  findNpcPath,
  getNpcHearts,
  getNpcScheduleWaypoint,
  giftSelectedItemToNpc,
  resetNpcsForNewDay,
  resolveNpcDialogue,
  syncNpcsToScheduleImmediate,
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
    expect(NPCS.sora.lovedGifts).toEqual(['raindrop_koi', 'blueberry', 'tulip', 'dusk_firefly']);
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

describe('collision-aware grid A* NPC pathfinding', () => {
  function assertCornerSafePath(
    zone: ReturnType<typeof ensureZone>,
    startX: number,
    startY: number,
    path: ReadonlyArray<{ x: number; y: number }>,
    useStatic = false,
  ): void {
    const passableFrom = useStatic ? isStaticTilePassableFrom : isTilePassableFrom;
    const walkable = useStatic ? isStaticTileWalkable : isWalkable;
    let prev = { x: startX, y: startY };
    for (const step of path) {
      expect(isInBounds(zone, step.x, step.y)).toBe(true);
      expect(walkable(zone, step.x, step.y)).toBe(true);
      const dx = step.x - prev.x;
      const dy = step.y - prev.y;
      expect(Math.abs(dx)).toBeLessThanOrEqual(1);
      expect(Math.abs(dy)).toBeLessThanOrEqual(1);
      expect(dx !== 0 || dy !== 0).toBe(true);

      if (dx !== 0 && dy !== 0) {
        const t00 = getTile(zone, prev.x, prev.y);
        const t10 = getTile(zone, prev.x + dx, prev.y);
        const t01 = getTile(zone, prev.x, prev.y + dy);
        const t11 = getTile(zone, step.x, step.y);
        expect(t00 && t10 && t01 && t11).toBeTruthy();
        expect(t10!.elevation).toBe(t00!.elevation);
        expect(t01!.elevation).toBe(t00!.elevation);
        expect(t11!.elevation).toBe(t00!.elevation);
        expect(passableFrom(zone, prev.x, prev.y, prev.x + dx, prev.y)).toBe(true);
        expect(passableFrom(zone, prev.x, prev.y, prev.x, prev.y + dy)).toBe(true);
        expect(passableFrom(zone, prev.x + dx, prev.y, step.x, step.y)).toBe(true);
        expect(passableFrom(zone, prev.x, prev.y + dy, step.x, step.y)).toBe(true);
      } else {
        expect(passableFrom(zone, prev.x, prev.y, step.x, step.y)).toBe(true);
      }
      prev = step;
    }
  }

  it('routes around cottages, fountains, and props in Brookside Square without corner clips', () => {
    const world = createInitialWorldState(1024);
    const square = ensureZone(world, 'square');

    const minaPath = findNpcPath(square, 5, 13, 10, 7);
    expect(minaPath.length).toBeGreaterThan(0);
    expect(minaPath[minaPath.length - 1]).toEqual({ x: 10, y: 7 });
    assertCornerSafePath(square, 5, 13, minaPath);

    const bramPath = findNpcPath(square, 27, 13, 23, 7);
    expect(bramPath.length).toBeGreaterThan(0);
    expect(bramPath[bramPath.length - 1]).toEqual({ x: 23, y: 7 });
    assertCornerSafePath(square, 27, 13, bramPath);

    // Cross-plaza path across the central fountain (14..17, 12..15)
    const plazaPath = findNpcPath(square, 11, 14, 20, 14);
    expect(plazaPath.length).toBeGreaterThan(0);
    expect(plazaPath[plazaPath.length - 1]).toEqual({ x: 20, y: 14 });
    assertCornerSafePath(square, 11, 14, plazaPath);
  });

  it('routes Oren around Farmhouse and up Homestead stone stairs to the Windmill', () => {
    const world = createInitialWorldState(1024);
    const homestead = ensureZone(world, 'homestead');

    const path = findNpcPath(homestead, 23, 1, 7, 5);
    expect(path.length).toBeGreaterThan(0);
    expect(path[path.length - 1]).toEqual({ x: 7, y: 5 });
    assertCornerSafePath(homestead, 23, 1, path);

    const climbedViaStairs = path.some((step, idx) => {
      const prev = idx === 0 ? { x: 23, y: 1 } : path[idx - 1]!;
      return (
        (prev.x === 7 || prev.x === 8) &&
        prev.y === 8 &&
        step.x === prev.x &&
        step.y === 7
      );
    });
    expect(climbedViaStairs).toBe(true);

    // Verify incremental stepping with updateNpcsForTime never clips Farmhouse or cliff
    world.weather = 'sunny';
    world.calendar = createCalendarState(1, 'spring', 2, 720);
    world.npcs.oren.zone = 'homestead';
    world.npcs.oren.x = 23;
    world.npcs.oren.y = 1;
    syncNpcsToScheduleImmediate(world);
    // Reposition Oren after clearing cache to test actual travel to (7, 5)
    world.npcs.oren.zone = 'homestead';
    world.npcs.oren.x = 23;
    world.npcs.oren.y = 1;

    let steppedOntoStair = false;
    let prevTile = { x: 23, y: 1 };
    for (let i = 0; i < 160; i += 1) {
      updateNpcsForTime(world, 0.25);
      const tx = Math.round(world.npcs.oren.x);
      const ty = Math.round(world.npcs.oren.y);
      expect(isStaticTileWalkable(homestead, tx, ty)).toBe(true);
      expect(isBlockedByProp(homestead, tx, ty)).toBe(false);
      if (tx !== prevTile.x || ty !== prevTile.y) {
        expect(isElevationTransitionAllowed(homestead, prevTile.x, prevTile.y, tx, ty)).toBe(true);
        if ((tx === 7 || tx === 8) && ty === 7 && prevTile.y === 8) {
          steppedOntoStair = true;
        }
        prevTile = { x: tx, y: ty };
      }
      if (Math.hypot(world.npcs.oren.x - 7, world.npcs.oren.y - 5) < 1e-3) {
        break;
      }
    }
    expect(steppedOntoStair).toBe(true);
    expect(world.npcs.oren.x).toBeCloseTo(7, 2);
    expect(world.npcs.oren.y).toBeCloseTo(5, 2);
  });

  it('steps all 4 NPCs across every sunny and rainy schedule transition without clipping or static fallback', () => {
    const verificationWorld = createInitialWorldState(1024);
    for (const zoneId of ['square', 'homestead', 'riverbank'] as const) {
      const zone = ensureZone(verificationWorld, zoneId);
      for (const portal of zone.portals) {
        if (portal.gatedByRestorationStage !== undefined) {
          continue;
        }
        let hasWalkablePortalTile = false;
        for (let py = portal.y; py < portal.y + portal.height; py += 1) {
          for (let px = portal.x; px < portal.x + portal.width; px += 1) {
            if (isWalkable(zone, px, py)) {
              hasWalkablePortalTile = true;
            }
          }
        }
        expect(hasWalkablePortalTile, `portal ${portal.id} in ${zoneId} has no walkable tile`).toBe(
          true,
        );
        const destZone = ensureZone(verificationWorld, portal.targetZone);
        expect(
          isWalkable(destZone, portal.targetX, portal.targetY),
          `portal ${portal.id} destination (${portal.targetX},${portal.targetY}) in ${portal.targetZone} not walkable`,
        ).toBe(true);
      }
    }

    for (const weather of ['sunny', 'rainy'] as const) {
      const world = createInitialWorldState(1024);
      world.weather = weather;
      // Ensure all zones are instantiated cleanly
      ensureZone(world, 'square');
      ensureZone(world, 'homestead');
      ensureZone(world, 'riverbank');

      for (const npcId of NPC_IDS) {
        const schedule =
          weather === 'rainy' ? NPCS[npcId].rainySchedule : NPCS[npcId].sunnySchedule;

        // Place NPC at first schedule slot
        const firstWp = schedule[0]!;
        world.calendar = createCalendarState(1, 'spring', 2, firstWp.startMinute + 1);
        syncNpcsToScheduleImmediate(world);

        for (let idx = 1; idx < schedule.length; idx += 1) {
          const wp = schedule[idx]!;
          world.calendar = createCalendarState(1, 'spring', 2, wp.startMinute + 1);

          let prevZone = world.npcs[npcId].zone;
          let prevTile = {
            x: Math.round(world.npcs[npcId].x),
            y: Math.round(world.npcs[npcId].y),
          };
          let arrived = false;

          for (let step = 0; step < 320; step += 1) {
            updateNpcsForTime(world, 0.25);
            const npc = world.npcs[npcId];
            const zone = ensureZone(world, npc.zone);
            const tx = Math.round(npc.x);
            const ty = Math.round(npc.y);

            expect(
              isInBounds(zone, tx, ty),
              `${npcId} (${weather}) out of bounds at (${tx},${ty}) in ${npc.zone}`,
            ).toBe(true);
            expect(
              isWalkable(zone, tx, ty),
              `${npcId} (${weather}) hit non-walkable tile (${tx},${ty}) in ${npc.zone}`,
            ).toBe(true);
            const tile = getTile(zone, tx, ty)!;
            expect(tile.ground).not.toBe('water');
            expect(isBlockedByProp(zone, tx, ty)).toBe(false);

            if (npc.zone === prevZone && (tx !== prevTile.x || ty !== prevTile.y)) {
              expect(
                isElevationTransitionAllowed(zone, prevTile.x, prevTile.y, tx, ty),
                `${npcId} (${weather}) invalid elevation step (${prevTile.x},${prevTile.y})->(${tx},${ty}) in ${npc.zone}`,
              ).toBe(true);
            }

            prevZone = npc.zone;
            prevTile = { x: tx, y: ty };

            if (npc.zone === wp.zone && Math.hypot(npc.x - wp.x, npc.y - wp.y) < 1e-3) {
              arrived = true;
              break;
            }
          }

          expect(
            arrived,
            `${npcId} (${weather}) failed to reach (${wp.x},${wp.y}) in ${wp.zone}`,
          ).toBe(true);
          expect(world.npcs[npcId].facing).toBe(wp.facing);
        }
      }
    }
  });

  it('replans around dynamic obstacles and falls back cleanly to static walkability when goal is walled off', () => {
    const world = createInitialWorldState(1024);
    world.weather = 'sunny';
    world.calendar = createCalendarState(1, 'spring', 2, 480); // Mina -> (10, 7)
    const square = ensureZone(world, 'square');

    // Compute initial path and block the 3rd step with a wooden_chest
    const initialPath = findNpcPath(square, 5, 13, 10, 7);
    expect(initialPath.length).toBeGreaterThan(3);
    const blockedTile = initialPath[2]!;

    world.npcs.mina.zone = 'square';
    world.npcs.mina.x = 5;
    world.npcs.mina.y = 13;
    updateNpcsForTime(world, 0.25);

    const tileToBlock = getTile(square, blockedTile.x, blockedTile.y)!;
    tileToBlock.placeable = { id: 'wooden_chest' };

    for (let i = 0; i < 120; i += 1) {
      updateNpcsForTime(world, 0.25);
      const tx = Math.round(world.npcs.mina.x);
      const ty = Math.round(world.npcs.mina.y);
      expect(tx === blockedTile.x && ty === blockedTile.y).toBe(false);
      expect(isWalkable(square, tx, ty)).toBe(true);
      if (Math.hypot(world.npcs.mina.x - 10, world.npcs.mina.y - 7) < 1e-3) {
        break;
      }
    }
    expect(world.npcs.mina.x).toBeCloseTo(10, 2);
    expect(world.npcs.mina.y).toBeCloseTo(7, 2);

    // Enclose Bram's shop goal (23, 7) completely with fences
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        const t = getTile(square, 23 + dx, 7 + dy);
        if (t && isStaticTileWalkable(square, 23 + dx, 7 + dy)) {
          t.placeable = { id: 'fence' };
        }
      }
    }
    const fallbackPath = findNpcPath(square, 27, 13, 23, 7);
    expect(fallbackPath.length).toBeGreaterThan(0);
    expect(fallbackPath[fallbackPath.length - 1]).toEqual({ x: 23, y: 7 });
    assertCornerSafePath(square, 27, 13, fallbackPath, true);

    world.npcs.bram.zone = 'square';
    world.npcs.bram.x = 27;
    world.npcs.bram.y = 13;
    for (let i = 0; i < 120; i += 1) {
      updateNpcsForTime(world, 0.25);
      const tx = Math.round(world.npcs.bram.x);
      const ty = Math.round(world.npcs.bram.y);
      expect(isStaticTileWalkable(square, tx, ty)).toBe(true);
      expect(isBlockedByProp(square, tx, ty)).toBe(false);
    }
    expect(world.npcs.bram.x).toBeCloseTo(23, 2);
    expect(world.npcs.bram.y).toBeCloseTo(7, 2);

    // Mutating npc position mid-path & resetting day invalidates cached paths cleanly
    world.npcs.mina.x = 8;
    world.npcs.mina.y = 15;
    updateNpcsForTime(world, 0.25);
    expect(isWalkable(square, Math.round(world.npcs.mina.x), Math.round(world.npcs.mina.y))).toBe(true);
    resetNpcsForNewDay(world);
    expect(world.npcs.mina.x).toBe(10);
    expect(world.npcs.mina.y).toBe(7);
  });

  it('never crosses a disallowed cliff boundary when escaping a fence placed on an NPC tile', () => {
    const world = createInitialWorldState(1024);
    world.weather = 'sunny';
    world.calendar = createCalendarState(1, 'spring', 2, 720);
    const homestead = ensureZone(world, 'homestead');

    expect(isElevationTransitionAllowed(homestead, 9, 8, 9, 7)).toBe(false);
    getTile(homestead, 9, 8)!.placeable = { id: 'fence' };

    const escapePath = findNpcPath(homestead, 9, 8, 7, 5);
    expect(escapePath.length).toBeGreaterThan(0);
    expect(escapePath[0]).not.toEqual({ x: 9, y: 7 });
    expect(
      isElevationTransitionAllowed(homestead, 9, 8, escapePath[0]!.x, escapePath[0]!.y),
    ).toBe(true);
    expect(escapePath[escapePath.length - 1]).toEqual({ x: 7, y: 5 });
    assertCornerSafePath(homestead, 9, 8, escapePath);
    const pathUsedStairs = escapePath.some((step, idx) => {
      const prev = idx === 0 ? { x: 9, y: 8 } : escapePath[idx - 1]!;
      return (prev.x === 7 || prev.x === 8) && prev.y === 8 && step.x === prev.x && step.y === 7;
    });
    expect(pathUsedStairs).toBe(true);

    syncNpcsToScheduleImmediate(world);
    world.npcs.oren.zone = 'homestead';
    world.npcs.oren.x = 9;
    world.npcs.oren.y = 8;

    let firstStepChecked = false;
    let climbedViaStairs = false;
    let prevTile = { x: 9, y: 8 };
    for (let i = 0; i < 80; i += 1) {
      updateNpcsForTime(world, 0.25);
      const tx = Math.round(world.npcs.oren.x);
      const ty = Math.round(world.npcs.oren.y);
      expect(tx === 9 && ty === 7).toBe(false);
      expect(isStaticTileWalkable(homestead, tx, ty)).toBe(true);
      if (tx !== prevTile.x || ty !== prevTile.y) {
        if (!firstStepChecked) {
          expect(isElevationTransitionAllowed(homestead, 9, 8, tx, ty)).toBe(true);
          firstStepChecked = true;
        }
        expect(isElevationTransitionAllowed(homestead, prevTile.x, prevTile.y, tx, ty)).toBe(true);
        expect(isWalkable(homestead, tx, ty)).toBe(true);
        if ((tx === 7 || tx === 8) && ty === 7 && prevTile.y === 8 && prevTile.x === tx) {
          climbedViaStairs = true;
        }
        prevTile = { x: tx, y: ty };
      }
      if (Math.hypot(world.npcs.oren.x - 7, world.npcs.oren.y - 5) < 1e-3) {
        break;
      }
    }
    expect(firstStepChecked).toBe(true);
    expect(climbedViaStairs).toBe(true);
    expect(world.npcs.oren.x).toBeCloseTo(7, 2);
    expect(world.npcs.oren.y).toBeCloseTo(5, 2);

    // Mid-walk replanning when a fence is placed on (9, 8) just as Oren approaches it
    const replanWorld = createInitialWorldState(1024);
    replanWorld.weather = 'sunny';
    replanWorld.calendar = createCalendarState(1, 'spring', 2, 720);
    const replanHomestead = ensureZone(replanWorld, 'homestead');
    syncNpcsToScheduleImmediate(replanWorld);
    replanWorld.npcs.oren.zone = 'homestead';
    replanWorld.npcs.oren.x = 10;
    replanWorld.npcs.oren.y = 8;
    updateNpcsForTime(replanWorld, 0.25);
    replanWorld.npcs.oren.x = 9.1;
    replanWorld.npcs.oren.y = 8;
    updateNpcsForTime(replanWorld, 0.01);
    getTile(replanHomestead, 9, 8)!.placeable = { id: 'fence' };

    let replanClimbedViaStairs = false;
    let replanPrevTile = {
      x: Math.round(replanWorld.npcs.oren.x),
      y: Math.round(replanWorld.npcs.oren.y),
    };
    for (let i = 0; i < 80; i += 1) {
      updateNpcsForTime(replanWorld, 0.25);
      const tx = Math.round(replanWorld.npcs.oren.x);
      const ty = Math.round(replanWorld.npcs.oren.y);
      expect(tx === 9 && ty === 7).toBe(false);
      if (tx !== replanPrevTile.x || ty !== replanPrevTile.y) {
        expect(
          isElevationTransitionAllowed(
            replanHomestead,
            replanPrevTile.x,
            replanPrevTile.y,
            tx,
            ty,
          ),
        ).toBe(true);
        if (
          (tx === 7 || tx === 8) &&
          ty === 7 &&
          replanPrevTile.y === 8 &&
          replanPrevTile.x === tx
        ) {
          replanClimbedViaStairs = true;
        }
        replanPrevTile = { x: tx, y: ty };
      }
      if (Math.hypot(replanWorld.npcs.oren.x - 7, replanWorld.npcs.oren.y - 5) < 1e-3) {
        break;
      }
    }
    expect(replanClimbedViaStairs).toBe(true);
    expect(replanWorld.npcs.oren.x).toBeCloseTo(7, 2);
    expect(replanWorld.npcs.oren.y).toBeCloseTo(5, 2);

    // Non-static-walkable start tile (e.g., legacy save inside water/prop) still preserves elevation boundaries
    const waterWorld = createInitialWorldState(1024);
    const waterHomestead = ensureZone(waterWorld, 'homestead');
    getTile(waterHomestead, 9, 8)!.ground = 'water';
    const waterEscapePath = findNpcPath(waterHomestead, 9, 8, 7, 5);
    expect(waterEscapePath.length).toBeGreaterThan(0);
    expect(waterEscapePath[0]).not.toEqual({ x: 9, y: 7 });
    expect(
      isElevationTransitionAllowed(waterHomestead, 9, 8, waterEscapePath[0]!.x, waterEscapePath[0]!.y),
    ).toBe(true);
    expect(waterEscapePath[waterEscapePath.length - 1]).toEqual({ x: 7, y: 5 });
    let waterPrev = { x: 9, y: 8 };
    for (const step of waterEscapePath) {
      expect(
        isElevationTransitionAllowed(waterHomestead, waterPrev.x, waterPrev.y, step.x, step.y),
      ).toBe(true);
      expect(isWalkable(waterHomestead, step.x, step.y)).toBe(true);
      waterPrev = step;
    }
  });

  it('preserves exact save round-trip equality after updateNpcsForTime', () => {
    const world = createInitialWorldState(1024);
    world.weather = 'sunny';
    world.calendar = createCalendarState(1, 'spring', 2, 720);
    world.npcs.oren.zone = 'homestead';
    world.npcs.oren.x = 23;
    world.npcs.oren.y = 1;

    for (let i = 0; i < 10; i += 1) {
      updateNpcsForTime(world, 0.25);
    }

    const raw = serializeSave(world, 'slot-path', '2026-12-02T12:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world).toEqual(world);
  });
});

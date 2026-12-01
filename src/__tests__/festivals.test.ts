import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../audio/AudioEngine';
import { FoleySynth } from '../audio/FoleySynth';
import {
  FESTIVALS,
  FESTIVAL_END_MINUTE,
  FESTIVAL_LIST,
  FESTIVAL_START_MINUTE,
  FESTIVAL_WISH_IDS,
} from '../content/festivals';
import { NPC_IDS } from '../content/npcs';
import { QA_PRESETS } from '../game/qaConfig';
import { DICTIONARIES, translateKey } from '../i18n';
import { CharacterRig } from '../render/CharacterRig';
import { FestivalRenderer } from '../render/FestivalRenderer';
import { LightingController } from '../render/LightingController';
import { NpcRenderer } from '../render/NpcRenderer';
import { PixelTextures } from '../render/PixelTextures';
import { SkyLanternFX } from '../render/SkyLanternFX';
import { WaterRenderer } from '../render/WaterRenderer';
import { buildRiverbankScene, buildSquareScene } from '../render/ZoneBuilders';
import {
  LAYER_EMISSIVE,
  LAYER_FX,
  LAYER_OPAQUE,
  LAYER_OUTLINE,
  LAYER_WATER,
} from '../render/layers';
import { sleepAndAdvanceDay } from '../sim/economy';
import {
  getActiveFestival,
  getActiveFestivalInZone,
  participateBlossomPicnic,
  releaseWinterWishLantern,
  scoreDerbyFish,
  scoreHarvestEntry,
  submitFireflyDerbyFish,
  submitHarvestTastingEntry,
} from '../sim/festivals';
import { createInitialWorldState, ensureZone, isInBounds, isWalkable } from '../sim/grid';
import { addItemToInventory } from '../sim/inventory';
import {
  getNpcScheduleWaypoint,
  syncNpcsToScheduleImmediate,
  talkToNpc,
  updateNpcsForTime,
} from '../sim/npc';
import { SaveValidationError, deserializeSave, serializeSave } from '../sim/save';
import type { Season } from '../sim/state';
import { createCalendarState } from '../sim/time';
import { DialogueBox } from '../ui/DialogueBox';
import { FestivalModal } from '../ui/FestivalModal';
import { FestivalHudBadge } from '../ui/HUD';

function countPassCalls(root: THREE.Object3D): number {
  let calls = 0;
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    let ancestorsVisible = true;
    let p = obj.parent;
    while (p) {
      if (!p.visible) {
        ancestorsVisible = false;
        break;
      }
      p = p.parent;
    }
    if (!ancestorsVisible) return;
    if (obj.layers.isEnabled(LAYER_OPAQUE)) calls += 1;
    if (obj.layers.isEnabled(LAYER_OUTLINE)) calls += 1;
    if (obj.layers.isEnabled(LAYER_EMISSIVE)) calls += 1;
    if (obj.layers.isEnabled(LAYER_WATER)) calls += 1;
    if (obj.layers.isEnabled(LAYER_FX)) calls += 1;
    if (obj.castShadow) calls += 1;
  });
  return calls;
}

describe('Day 14 seasonal festivals activation, calendar & NPC gathering', () => {
  it('defines all 4 seasonal festivals and activates strictly on Day 14 from 10:00 to 18:00', () => {
    expect(FESTIVAL_LIST).toHaveLength(4);
    expect(FESTIVALS.spring.id).toBe('blossom_picnic');
    expect(FESTIVALS.spring.venue).toBe('square');
    expect(FESTIVALS.summer.id).toBe('firefly_derby');
    expect(FESTIVALS.summer.venue).toBe('riverbank');
    expect(FESTIVALS.autumn.id).toBe('harvest_tasting');
    expect(FESTIVALS.autumn.venue).toBe('square');
    expect(FESTIVALS.winter.id).toBe('lantern_night');
    expect(FESTIVALS.winter.venue).toBe('square');
    expect(FESTIVAL_START_MINUTE).toBe(600);
    expect(FESTIVAL_END_MINUTE).toBe(1080);

    const world = createInitialWorldState(1024);
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      const expected = FESTIVALS[season];

      world.calendar = createCalendarState(1, season, 13, 720);
      expect(getActiveFestival(world)).toBeNull();

      world.calendar = createCalendarState(1, season, 14, 599);
      expect(getActiveFestival(world)).toBeNull();

      world.calendar = createCalendarState(1, season, 14, 600);
      expect(getActiveFestival(world)?.id).toBe(expected.id);

      world.calendar = createCalendarState(1, season, 14, 1080);
      expect(getActiveFestival(world)?.id).toBe(expected.id);

      world.calendar = createCalendarState(1, season, 14, 1081);
      expect(getActiveFestival(world)).toBeNull();

      world.activeZone = expected.venue;
      world.calendar = createCalendarState(1, season, 14, 780);
      expect(getActiveFestivalInZone(world)?.id).toBe(expected.id);

      world.activeZone = 'homestead';
      expect(getActiveFestivalInZone(world)).toBeNull();
    }
  });

  it('emits FESTIVAL_STARTED on Day 14 morning in sleepAndAdvanceDay across all 4 seasons', () => {
    const world = createInitialWorldState(2026);
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      world.calendar = createCalendarState(1, season, 12, 1200);
      const day13Res = sleepAndAdvanceDay(world, false);
      expect(day13Res.events.some((e) => e.type === 'FESTIVAL_STARTED')).toBe(false);

      const day14Res = sleepAndAdvanceDay(world, false);
      expect(world.calendar.day).toBe(14);
      expect(world.calendar.season).toBe(season);
      const festEv = day14Res.events.find((e) => e.type === 'FESTIVAL_STARTED');
      expect(festEv).toEqual({
        type: 'FESTIVAL_STARTED',
        season,
        festivalId: FESTIVALS[season].id,
      });
    }
  });

  it('gathers all 4 villagers to walkable festival spots and switches dialogue during active hours', () => {
    const world = createInitialWorldState(1024);

    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      const fest = FESTIVALS[season];
      const zone = ensureZone(world, fest.venue);

      world.calendar = createCalendarState(1, season, 14, 780);
      world.weather = season === 'winter' ? 'rainy' : 'sunny';
      syncNpcsToScheduleImmediate(world);

      for (const npcId of NPC_IDS) {
        const wp = getNpcScheduleWaypoint(npcId, 780, world.weather, world.calendar);
        expect(wp.zone).toBe(fest.venue);
        expect(isInBounds(zone, wp.x, wp.y)).toBe(true);
        expect(isWalkable(zone, wp.x, wp.y)).toBe(true);
        expect(world.npcs[npcId].zone).toBe(fest.venue);
        expect(world.npcs[npcId].x).toBe(wp.x);
        expect(world.npcs[npcId].y).toBe(wp.y);

        const talkRes = talkToNpc(world, npcId);
        expect(talkRes.dialogueKey).toBe(`festivals.dialogue.${fest.id}.${npcId}`);
        expect(translateKey('zh-CN', talkRes.dialogueKey).trim().length).toBeGreaterThan(0);
        expect(translateKey('en', talkRes.dialogueKey).trim().length).toBeGreaterThan(0);
      }

      // Smooth time stepping also walks NPCs toward venue during festival hours
      world.npcs.mina.zone = 'homestead';
      world.npcs.mina.x = 17;
      world.npcs.mina.y = 7;
      for (let i = 0; i < 60; i += 1) {
        updateNpcsForTime(world, 0.5);
      }
      expect(world.npcs.mina.zone).toBe(fest.venue);
    }

    // Outside festival hours returns to normal schedule
    const normalWp = getNpcScheduleWaypoint('sora', 599, 'sunny', { season: 'summer', day: 14 });
    expect(normalWp.zone).toBe('square');
  });
});

describe('All 4 festival activities, scoring tiers, once-per-year guard & save round-trip', () => {
  it('executes Spring Blossom Picnic: 100% stamina, +40 all friendship, 2 honey_bun, +150g, once per year', () => {
    const world = createInitialWorldState(1024);
    world.calendar = createCalendarState(1, 'spring', 13, 780);
    expect(participateBlossomPicnic(world).changed).toBe(false);

    world.calendar = createCalendarState(1, 'spring', 14, 780);
    world.activeZone = 'square';
    world.player.stamina = 35;
    const goldBefore = world.player.gold;

    const res = participateBlossomPicnic(world);
    expect(res.changed).toBe(true);
    expect(world.player.stamina).toBe(world.player.maxStamina);
    expect(world.player.gold).toBe(goldBefore + 150);
    expect(world.participatedFestivals).toContain('1-spring');
    for (const npcId of NPC_IDS) {
      expect(world.npcs[npcId].friendshipPoints).toBe(40);
    }
    const honeyCount = world.player.inventory.reduce(
      (sum, s) => (s && s.itemId === 'honey_bun' ? sum + s.count : sum),
      0,
    );
    expect(honeyCount).toBe(2);
    expect(res.events.some((e) => e.type === 'FESTIVAL_COMPLETED' && e.festivalId === 'blossom_picnic')).toBe(
      true,
    );

    // Once-per-year guard
    const repeatRes = participateBlossomPicnic(world);
    expect(repeatRes.changed).toBe(false);
    expect(repeatRes.toastKey).toBe('festivals.alreadyParticipated');

    // Allowed again in Year 2 Spring
    world.calendar = createCalendarState(2, 'spring', 14, 780);
    const y2Res = participateBlossomPicnic(world);
    expect(y2Res.changed).toBe(true);
    expect(world.participatedFestivals).toContain('2-spring');
  });

  it('scores Summer Firefly Fishing Derby tiers accurately and rejects non-fish entries', () => {
    expect(scoreDerbyFish('brook_minnow', 0)).toMatchObject({ tier: 'bronze', goldReward: 100, friendshipBonus: 20 });
    expect(scoreDerbyFish('sun_perch', 0)).toMatchObject({ tier: 'silver', goldReward: 250, friendshipBonus: 35 });
    expect(scoreDerbyFish('raindrop_koi', 0)).toMatchObject({ tier: 'gold', goldReward: 500, friendshipBonus: 50 });
    expect(scoreDerbyFish('autumn_salmon', 1)).toMatchObject({ tier: 'gold', goldReward: 500, friendshipBonus: 50 });

    const world = createInitialWorldState(2048);
    world.calendar = createCalendarState(1, 'summer', 14, 960);
    world.activeZone = 'riverbank';
    world.player.inventory[7] = { itemId: 'turnip', count: 1, quality: 1 };
    world.player.inventory[8] = { itemId: 'glimmer_sturgeon', count: 1, quality: 1 };

    expect(submitFireflyDerbyFish(world, 7).changed).toBe(false);

    const goldBefore = world.player.gold;
    const res = submitFireflyDerbyFish(world, 8);
    expect(res.changed).toBe(true);
    expect(res.tier).toBe('gold');
    expect(res.goldReward).toBe(500);
    expect(world.player.gold).toBe(goldBefore + 500);
    expect(world.player.inventory[8]).toBeNull();
    expect(world.participatedFestivals).toContain('1-summer');
    for (const npcId of NPC_IDS) {
      expect(world.npcs[npcId].friendshipPoints).toBe(50);
    }

    world.player.inventory[8] = { itemId: 'sun_perch', count: 1, quality: 0 };
    expect(submitFireflyDerbyFish(world, 8).changed).toBe(false);
  });

  it('scores Autumn Harvest Tasting tiers accurately for crops & artisan goods', () => {
    expect(scoreHarvestEntry('turnip', 0)).toMatchObject({ tier: 'bronze', goldReward: 120, friendshipBonus: 20 });
    expect(scoreHarvestEntry('sweet_yam', 0)).toMatchObject({ tier: 'silver', goldReward: 300, friendshipBonus: 35 });
    expect(scoreHarvestEntry('artisan_jam', 0)).toMatchObject({ tier: 'silver', goldReward: 300, friendshipBonus: 35 });
    expect(scoreHarvestEntry('golden_pumpkin', 0)).toMatchObject({ tier: 'gold', goldReward: 600, friendshipBonus: 50 });
    expect(scoreHarvestEntry('artisan_pickles', 1)).toMatchObject({ tier: 'gold', goldReward: 600, friendshipBonus: 50 });

    const world = createInitialWorldState(3072);
    world.calendar = createCalendarState(1, 'autumn', 14, 840);
    world.activeZone = 'square';
    world.player.inventory[7] = { itemId: 'brook_minnow', count: 1, quality: 0 };
    world.player.inventory[8] = { itemId: 'sweet_yam', count: 2, quality: 0 };

    expect(submitHarvestTastingEntry(world, 7).changed).toBe(false);

    const goldBefore = world.player.gold;
    const res = submitHarvestTastingEntry(world, 8);
    expect(res.changed).toBe(true);
    expect(res.tier).toBe('silver');
    expect(res.goldReward).toBe(300);
    expect(world.player.gold).toBe(goldBefore + 300);
    expect(world.player.inventory[8]?.count).toBe(1);
    expect(world.participatedFestivals).toContain('1-autumn');
    for (const npcId of NPC_IDS) {
      expect(world.npcs[npcId].friendshipPoints).toBe(35);
    }
    expect(submitHarvestTastingEntry(world, 8).changed).toBe(false);
  });

  it('executes Winter Glimmer Lantern Night: wish choice, +60 all friendship, starlight_jam + 300g', () => {
    expect(FESTIVAL_WISH_IDS).toEqual(['abundant_harvest', 'warm_friendships', 'peaceful_skies']);
    const world = createInitialWorldState(4096);
    world.calendar = createCalendarState(1, 'winter', 14, 1050);
    world.activeZone = 'square';
    const goldBefore = world.player.gold;

    const res = releaseWinterWishLantern(world, 'warm_friendships');
    expect(res.changed).toBe(true);
    expect(res.wishId).toBe('warm_friendships');
    expect(world.player.gold).toBe(goldBefore + 300);
    expect(world.participatedFestivals).toContain('1-winter');
    expect(world.discoveredItems).toContain('starlight_jam');
    const jamCount = world.player.inventory.reduce(
      (sum, s) => (s && s.itemId === 'starlight_jam' ? sum + s.count : sum),
      0,
    );
    expect(jamCount).toBe(1);
    for (const npcId of NPC_IDS) {
      expect(world.npcs[npcId].friendshipPoints).toBe(60);
    }
    expect(releaseWinterWishLantern(world, 'peaceful_skies').changed).toBe(false);
  });

  it('persists participatedFestivals in save.ts and defaults legacy saves cleanly to []', () => {
    const world = createInitialWorldState(512);
    world.participatedFestivals = ['1-spring', '1-autumn'];
    const raw = serializeSave(world, 'slot-1', '2026-12-01T16:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.world.participatedFestivals).toEqual(['1-spring', '1-autumn']);

    // Legacy save without participatedFestivals defaults to []
    const legacyParsed = JSON.parse(raw) as { world: Record<string, unknown> };
    delete legacyParsed.world.participatedFestivals;
    const migrated = deserializeSave(JSON.stringify(legacyParsed));
    expect(migrated.world.participatedFestivals).toEqual([]);

    // Corrupt participatedFestivals rejected
    legacyParsed.world.participatedFestivals = [123];
    expect(() => deserializeSave(JSON.stringify(legacyParsed))).toThrow(SaveValidationError);
  });
});

describe('3D FestivalRenderer draw-call budget, SkyLanternFX, Audio, QA presets & UI', () => {
  it('mounts 0 meshes on normal days and <= 4 meshes when active, staying strictly < 120 pass draw calls', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const festivalRenderer = new FestivalRenderer(lighting.sharedUniforms);
    const npcRenderer = new NpcRenderer(lighting.sharedUniforms);
    const skyLanterns = new SkyLanternFX(lighting.sharedUniforms);
    const rig = new CharacterRig(lighting.sharedUniforms);

    // Normal day: 0 draw calls
    world.activeZone = 'square';
    world.calendar = createCalendarState(1, 'spring', 5, 780);
    festivalRenderer.sync(world);
    expect(festivalRenderer.getMeshCount()).toBe(0);
    expect(festivalRenderer.getPointLights()).toHaveLength(0);
    expect(countPassCalls(festivalRenderer.group)).toBe(0);

    const square = buildSquareScene(ensureZone(world, 'square'), textures.getSeasonBundle('spring'), lighting.sharedUniforms, water);
    const riverbank = buildRiverbankScene(
      ensureZone(world, 'riverbank'),
      textures.getSeasonBundle('summer'),
      lighting.sharedUniforms,
      water,
    );

    const cases: Array<{ season: Season; minute: number; zone: 'square' | 'riverbank' }> = [
      { season: 'spring', minute: 780, zone: 'square' },
      { season: 'summer', minute: 960, zone: 'riverbank' },
      { season: 'autumn', minute: 840, zone: 'square' },
      { season: 'winter', minute: 1050, zone: 'square' },
    ];

    for (const c of cases) {
      world.calendar = createCalendarState(1, c.season, 14, c.minute);
      world.activeZone = c.zone;
      syncNpcsToScheduleImmediate(world);
      festivalRenderer.sync(world);
      npcRenderer.update(world, 0.016, 1.0);
      skyLanterns.setActive(c.season === 'winter');
      if (c.season === 'winter') {
        skyLanterns.update(0.1, 1.0, 16, 14);
      }

      expect(festivalRenderer.getMeshCount(), `${c.season} festival mesh budget`).toBeGreaterThan(0);
      expect(festivalRenderer.getMeshCount(), `${c.season} festival mesh budget`).toBeLessThanOrEqual(4);

      const zoneObj = c.zone === 'square' ? square : riverbank;
      const totalCalls =
        countPassCalls(zoneObj.group) +
        countPassCalls(festivalRenderer.group) +
        countPassCalls(npcRenderer.group) +
        countPassCalls(skyLanterns.group) +
        countPassCalls(rig.root);
      expect(totalCalls, `${c.season} total pass draw calls`).toBeLessThan(120);
    }

    expect(festivalRenderer.getPointLights().length).toBeGreaterThan(0);

    rig.dispose();
    skyLanterns.dispose();
    npcRenderer.dispose();
    festivalRenderer.dispose();
    riverbank.dispose();
    square.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('plays celebration fanfare in FoleySynth on FESTIVAL_COMPLETED', async () => {
    const createParam = (initial = 1) => ({
      value: initial,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn(),
    });
    const makeNode = (extra: Record<string, unknown> = {}) => ({
      connect: vi.fn(),
      disconnect: vi.fn(),
      ...extra,
    });
    const mockCtx = {
      state: 'running',
      sampleRate: 44100,
      currentTime: 2.0,
      destination: makeNode(),
      resume: vi.fn(async () => {}),
      close: vi.fn(async () => {}),
      createGain: vi.fn(() => makeNode({ gain: createParam(1) })),
      createOscillator: vi.fn(() =>
        makeNode({
          type: 'sine',
          frequency: createParam(440),
          start: vi.fn(),
          stop: vi.fn(),
        }),
      ),
      createDynamicsCompressor: vi.fn(() =>
        makeNode({
          threshold: createParam(0),
          knee: createParam(0),
          ratio: createParam(0),
          attack: createParam(0),
          release: createParam(0),
        }),
      ),
      createConvolver: vi.fn(() => makeNode({ buffer: null, normalize: true })),
      createBuffer: vi.fn((_channels: number, length: number) => ({
        getChannelData: () => new Float32Array(length),
      })),
    };
    const engine = new AudioEngine({ contextFactory: () => mockCtx as unknown as AudioContext });
    await engine.unlock();
    const foley = new FoleySynth(engine);
    foley.handleSimEvents([
      {
        type: 'FESTIVAL_COMPLETED',
        season: 'winter',
        festivalId: 'lantern_night',
        tier: 'special',
        goldEarned: 300,
      },
    ]);
    expect(foley.getLastPlayedSound()).toContain('festival_fanfare');
    expect(mockCtx.createOscillator).toHaveBeenCalled();
    engine.dispose();
  });

  it('defines all 4 festival QA presets and renders FestivalModal & HUD festival badge cleanly in zh-CN and en', () => {
    expect(QA_PRESETS.festival_spring).toMatchObject({
      season: 'spring',
      day: 14,
      minuteOfDay: 780,
      activeZone: 'square',
    });
    expect(QA_PRESETS.festival_summer).toMatchObject({
      season: 'summer',
      day: 14,
      minuteOfDay: 960,
      activeZone: 'riverbank',
    });
    expect(QA_PRESETS.festival_autumn).toMatchObject({
      season: 'autumn',
      day: 14,
      minuteOfDay: 840,
      weather: 'breezy',
      activeZone: 'square',
    });
    expect(QA_PRESETS.festival_winter).toMatchObject({
      season: 'winter',
      day: 14,
      minuteOfDay: 1050,
      weather: 'rainy',
      activeZone: 'square',
    });

    const normalHudHtml = renderToStaticMarkup(
      createElement(FestivalHudBadge, {
        locale: 'zh-CN',
        year: 1,
        season: 'spring',
        day: 5,
        minuteOfDay: 780,
        participatedFestivals: [],
      }),
    );
    expect(normalHudHtml).toBe('');

    const activeHudHtml = renderToStaticMarkup(
      createElement(FestivalHudBadge, {
        locale: 'zh-CN',
        year: 1,
        season: 'spring',
        day: 14,
        minuteOfDay: 780,
        participatedFestivals: [],
      }),
    );
    expect(activeHudHtml).toContain('data-testid="hud-festival-pill"');
    expect(activeHudHtml).toContain('is-live');

    const doneHudHtml = renderToStaticMarkup(
      createElement(FestivalHudBadge, {
        locale: 'en',
        year: 1,
        season: 'spring',
        day: 14,
        minuteOfDay: 780,
        participatedFestivals: ['1-spring'],
      }),
    );
    expect(doneHudHtml).toContain('is-done');

    const dialogueHtml = renderToStaticMarkup(
      createElement(DialogueBox, {
        open: true,
        locale: 'zh-CN',
        npcId: 'sora',
        expression: 'happy',
        text: translateKey('zh-CN', 'festivals.dialogue.firefly_derby.sora'),
        friendshipPoints: 100,
        giftableItem: null,
        giftedToday: false,
        festivalShortcut: {
          festivalId: 'firefly_derby',
          labelKey: 'festivals.firefly_derby.openBtn',
        },
        onOpenFestival: () => {},
        onAdvanceOrClose: () => {},
        onGiftHeldItem: () => {},
        onDeliverQuest: () => {},
        onClose: () => {},
      }),
    );
    expect(dialogueHtml).toContain('data-testid="dialogue-open-festival-btn"');

    const world = createInitialWorldState(1024);
    addItemToInventory(world.player.inventory, 'sun_perch', 1, 1);
    addItemToInventory(world.player.inventory, 'golden_pumpkin', 1, 1);

    for (const locale of ['zh-CN', 'en'] as const) {
      for (const fest of FESTIVAL_LIST) {
        const html = renderToStaticMarkup(
          createElement(FestivalModal, {
            open: true,
            locale,
            festival: fest,
            year: 1,
            gold: 500,
            stamina: 65,
            maxStamina: 100,
            inventory: world.player.inventory,
            alreadyParticipated: false,
            result: null,
            onParticipatePicnic: () => {},
            onSubmitFish: () => {},
            onSubmitHarvest: () => {},
            onReleaseLantern: () => {},
            onClose: () => {},
          }),
        );
        expect(html).toContain('data-testid="festival-modal"');
        expect(html).toContain('./assets/portraits/mina_happy.png');
        expect(html).toContain('./assets/portraits/bram_happy.png');
        expect(html).toContain('./assets/portraits/sora_happy.png');
        expect(html).toContain('./assets/portraits/oren_happy.png');
        expect(html).toContain(translateKey(locale, fest.nameKey));
      }

      const resultHtml = renderToStaticMarkup(
        createElement(FestivalModal, {
          open: true,
          locale,
          festival: FESTIVALS.winter,
          year: 1,
          gold: 800,
          stamina: 100,
          maxStamina: 100,
          inventory: world.player.inventory,
          alreadyParticipated: true,
          result: {
            changed: true,
            events: [],
            festivalId: 'lantern_night',
            tier: 'special',
            goldReward: 300,
            friendshipBonus: 60,
            wishId: 'warm_friendships',
          },
          onParticipatePicnic: () => {},
          onSubmitFish: () => {},
          onSubmitHarvest: () => {},
          onReleaseLantern: () => {},
          onClose: () => {},
        }),
      );
      expect(resultHtml).toContain('data-testid="festival-result-banner"');
      expect(DICTIONARIES[locale].festivals).toBeDefined();
    }
  });
});

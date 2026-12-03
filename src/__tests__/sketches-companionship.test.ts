import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AudioEngine } from '../audio/AudioEngine';
import { FoleySynth } from '../audio/FoleySynth';
import { SKETCH_PROMPTS, SKETCH_PROMPT_LIST, getSketchPromptDef } from '../content/sketches';
import { translateKey } from '../i18n';
import { JuiceFX } from '../render/JuiceFX';
import { LightingController } from '../render/LightingController';
import { getBuffFishingBarBonus, getBuffMoveSpeedMultiplier, getBuffStaminaReduction, getBuffStarChanceBonus } from '../sim/buffs';
import {
  COMPANIONSHIP_FRIENDSHIP_BONUS,
  DUSK_COMPANIONSHIP_END_MINUTE,
  DUSK_COMPANIONSHIP_START_MINUTE,
  isDuskCompanionshipAvailable,
  performDuskCompanionship,
} from '../sim/companionship';
import { sleepAndAdvanceDay } from '../sim/economy';
import { createInitialWorldState } from '../sim/grid';
import { MAX_FRIENDSHIP_POINTS, syncNpcsToScheduleImmediate } from '../sim/npc';
import { SAVE_SCHEMA_VERSION, SaveValidationError, deserializeSave, serializeSave } from '../sim/save';
import {
  MAX_PHOTO_ALBUM_ENTRIES,
  SKETCH_COMMISSION_FRIENDSHIP_BONUS,
  deletePhotoAlbumEntry,
  evaluatePhotoCapture,
  rollDailySketchCommission,
} from '../sim/sketches';
import type { NpcId, PhotoAlbumEntry, SketchPromptId } from '../sim/state';
import { createCalendarState } from '../sim/time';
import { DialogueBox } from '../ui/DialogueBox';
import { JournalModal } from '../ui/JournalModal';
import { PhotoModeOverlay } from '../ui/PhotoModeOverlay';

describe('M15-D: Sora Sketch Prompts Content & Commission Roll', () => {
  it('defines 12 curated bilingual prompts spanning all zones, lighting moods, and restoration gates', () => {
    expect(SKETCH_PROMPT_LIST).toHaveLength(12);
    const ids = new Set(SKETCH_PROMPT_LIST.map((p) => p.id));
    expect(ids.size).toBe(12);

    const zones = new Set(SKETCH_PROMPT_LIST.map((p) => p.targetZone));
    expect(zones).toEqual(new Set(['homestead', 'square', 'riverbank', 'quarry']));

    const stageRequirements = new Set(
      SKETCH_PROMPT_LIST.map((p) => p.requiredRestorationStage ?? 0),
    );
    expect(stageRequirements.has(0)).toBe(true);
    expect(stageRequirements.has(1)).toBe(true);
    expect(stageRequirements.has(2)).toBe(true);
    expect(stageRequirements.has(3)).toBe(true);

    for (const prompt of SKETCH_PROMPT_LIST) {
      expect(SKETCH_PROMPTS[prompt.id]).toEqual(prompt);
      expect(getSketchPromptDef(prompt.id)).toEqual(prompt);
      expect(prompt.baseRewardGold).toBeGreaterThanOrEqual(60);
      expect(prompt.baseRewardGold).toBeLessThanOrEqual(110);
      expect(prompt.preferredTimeRange.minMinute).toBeLessThan(prompt.preferredTimeRange.maxMinute);
      for (const locale of ['zh-CN', 'en'] as const) {
        expect(translateKey(locale, prompt.titleKey)).not.toBe(prompt.titleKey);
        expect(translateKey(locale, prompt.hintKey)).not.toBe(prompt.hintKey);
      }
    }
  });

  it('rolls commissions deterministically, respects restorationStage gating, prefers weather prompts, and rotates on sleep', () => {
    const world = createInitialWorldState(1024);
    world.restorationStage = 0;
    world.weather = 'sunny';
    const rollA = rollDailySketchCommission(world);
    const rollB = rollDailySketchCommission(world);
    expect(rollA).toEqual(rollB);
    expect(rollA.completed).toBe(false);
    expect(rollA.bestStars).toBe(0);
    expect(rollA.rewardClaimed).toBe(false);

    // Stage 0 must never assign Quarry (stage 1), Coop (stage 2), or Windmill (stage 3) prompts
    for (let day = 1; day <= 14; day += 1) {
      world.calendar = createCalendarState(1, 'spring', day, 420);
      for (const weather of ['sunny', 'breezy', 'rainy'] as const) {
        world.weather = weather;
        const rolled = rollDailySketchCommission(world);
        const def = getSketchPromptDef(rolled.promptId);
        expect(def.requiredRestorationStage ?? 0).toBe(0);
      }
    }

    // Weather-specific preference on rainy & breezy days
    world.calendar = createCalendarState(1, 'spring', 3, 420);
    world.weather = 'rainy';
    expect(getSketchPromptDef(rollDailySketchCommission(world).promptId).preferredWeathers).toContain(
      'rainy',
    );
    world.weather = 'breezy';
    expect(getSketchPromptDef(rollDailySketchCommission(world).promptId).preferredWeathers).toContain(
      'breezy',
    );

    // Stage 3 unlocks higher-stage prompts over a full season rotation
    world.restorationStage = 3;
    world.weather = 'sunny';
    const seenAtStage3 = new Set<SketchPromptId>();
    for (let day = 1; day <= 14; day += 1) {
      world.calendar = createCalendarState(1, 'summer', day, 420);
      seenAtStage3.add(rollDailySketchCommission(world).promptId);
    }
    expect(seenAtStage3.size).toBeGreaterThanOrEqual(5);

    // Sleep refreshes dailySketch and rotates away from Day 1's sunny prompt
    const sleepWorld = createInitialWorldState(2026);
    sleepWorld.weather = 'sunny';
    sleepWorld.tomorrowWeather = 'sunny';
    sleepWorld.dailySketch = rollDailySketchCommission(sleepWorld);
    const day1Prompt = sleepWorld.dailySketch.promptId;
    sleepWorld.dailySketch.completed = true;
    sleepWorld.dailySketch.bestStars = 3;
    sleepWorld.dailySketch.rewardClaimed = true;

    sleepAndAdvanceDay(sleepWorld, false);
    expect(sleepWorld.dailySketch).toBeDefined();
    expect(sleepWorld.dailySketch!.completed).toBe(false);
    expect(sleepWorld.dailySketch!.bestStars).toBe(0);
    expect(sleepWorld.dailySketch!.rewardClaimed).toBe(false);
    expect(sleepWorld.dailySketch!.promptId).not.toBe(day1Prompt);
  });
});

describe('M15-D: Photo Capture Grading (1-3 Stars), Upgrade Delta, and Album Cap Pruning', () => {
  it('grades 1-star, 2-star, and 3-star captures accurately with upgrade delta gold and once-per-day Sora friendship', () => {
    const world = createInitialWorldState(1024);
    world.player.gold = 100;
    world.npcs.sora.friendshipPoints = 20;
    world.dailySketch = {
      promptId: 'brookside_fountain_dusk',
      completed: false,
      bestStars: 0,
      rewardClaimed: false,
    };
    const prompt = getSketchPromptDef('brookside_fountain_dusk');
    const targetPoint = prompt.targetPoint!;

    // Wrong zone: scenic snap saved to album, 0 stars, 0 gold, 0 friendship
    const wrongZone = evaluatePhotoCapture(world, {
      zone: 'homestead',
      focusX: targetPoint.x,
      focusY: targetPoint.y,
      minuteOfDay: 1050,
      weather: 'sunny',
      cameraZoom: 12,
      thumbnailDataUrl: 'data:image/jpeg;base64,wrongzone',
    });
    expect(wrongZone.changed).toBe(true);
    expect(wrongZone.commissionMatched).toBe(false);
    expect(wrongZone.stars).toBe(0);
    expect(wrongZone.goldAwarded).toBe(0);
    expect(wrongZone.friendshipAwarded).toBe(0);
    expect(world.photoAlbum).toHaveLength(1);
    expect(world.photoAlbum![0]!.promptId).toBeUndefined();
    expect(wrongZone.events.some((e) => e.type === 'PHOTO_SAVED_TO_ALBUM')).toBe(true);
    expect(wrongZone.events.some((e) => e.type === 'SKETCH_COMMISSION_COMPLETED')).toBe(false);

    // 1-star: right zone only (wrong time, far focus)
    const star1 = evaluatePhotoCapture(world, {
      zone: 'square',
      focusX: 1,
      focusY: 1,
      minuteOfDay: 420,
      weather: 'sunny',
      cameraZoom: 15,
      thumbnailDataUrl: 'data:image/jpeg;base64,star1',
    });
    const gold1 = Math.round(prompt.baseRewardGold * 1.0);
    expect(star1.commissionMatched).toBe(true);
    expect(star1.stars).toBe(1);
    expect(star1.goldAwarded).toBe(gold1);
    expect(star1.friendshipAwarded).toBe(SKETCH_COMMISSION_FRIENDSHIP_BONUS);
    expect(world.player.gold).toBe(100 + gold1);
    expect(world.npcs.sora.friendshipPoints).toBe(20 + SKETCH_COMMISSION_FRIENDSHIP_BONUS);
    expect(world.dailySketch).toEqual({
      promptId: 'brookside_fountain_dusk',
      completed: true,
      bestStars: 1,
      rewardClaimed: true,
    });
    expect(star1.events.some((e) => e.type === 'SKETCH_COMMISSION_COMPLETED' && e.stars === 1)).toBe(
      true,
    );

    // Repeat 1-star same day: 0 extra gold, 0 extra friendship
    const repeat1 = evaluatePhotoCapture(world, {
      zone: 'square',
      focusX: 1,
      focusY: 1,
      minuteOfDay: 430,
      weather: 'sunny',
      cameraZoom: 15,
    });
    expect(repeat1.goldAwarded).toBe(0);
    expect(repeat1.friendshipAwarded).toBe(0);

    // Upgrade to 2-star (right zone + right golden hour time, far focus): awards gold delta only
    const star2 = evaluatePhotoCapture(world, {
      zone: 'square',
      focusX: 1,
      focusY: 1,
      minuteOfDay: 1050,
      weather: 'sunny',
      cameraZoom: 15,
      thumbnailDataUrl: 'data:image/jpeg;base64,star2',
    });
    const gold2 = Math.round(prompt.baseRewardGold * 1.25);
    expect(star2.stars).toBe(2);
    expect(star2.isStarUpgrade).toBe(true);
    expect(star2.goldAwarded).toBe(gold2 - gold1);
    expect(star2.friendshipAwarded).toBe(0);
    expect(world.player.gold).toBe(100 + gold2);
    expect(world.dailySketch.bestStars).toBe(2);

    // Upgrade to 3-star (right zone + time + targetPoint framing): awards gold delta gold3 - gold2
    const star3 = evaluatePhotoCapture(world, {
      zone: 'square',
      focusX: targetPoint.x,
      focusY: targetPoint.y,
      minuteOfDay: 1050,
      weather: 'sunny',
      cameraZoom: 14,
      thumbnailDataUrl: 'data:image/jpeg;base64,star3',
    });
    const gold3 = Math.round(prompt.baseRewardGold * 1.5);
    expect(star3.stars).toBe(3);
    expect(star3.goldAwarded).toBe(gold3 - gold2);
    expect(star3.friendshipAwarded).toBe(0);
    expect(world.player.gold).toBe(100 + gold3);
    expect(world.dailySketch.bestStars).toBe(3);
    expect(world.npcs.sora.friendshipPoints).toBe(20 + SKETCH_COMMISSION_FRIENDSHIP_BONUS);
  });

  it('grades cozy zoom <= 16 when prompt has no targetPoint and prunes oldest non-commission snapshots at MAX_PHOTO_ALBUM_ENTRIES = 18', () => {
    expect(MAX_PHOTO_ALBUM_ENTRIES).toBe(18);
    const world = createInitialWorldState(1024);
    world.dailySketch = {
      promptId: 'lantern_village_square',
      completed: false,
      bestStars: 0,
      rewardClaimed: false,
    };

    // Commission capture first (must survive pruning of later non-commission scenic snaps)
    const commRes = evaluatePhotoCapture(world, {
      zone: 'square',
      focusX: 16,
      focusY: 14,
      minuteOfDay: 1230,
      weather: 'sunny',
      cameraZoom: 14,
      thumbnailDataUrl: 'data:image/jpeg;base64,comm',
    });
    expect(commRes.stars).toBe(3);
    const commEntryId = commRes.entry.id;

    // Add 20 non-commission scenic snapshots across zones
    for (let i = 0; i < 20; i += 1) {
      evaluatePhotoCapture(world, {
        zone: 'homestead',
        focusX: 17,
        focusY: 10,
        minuteOfDay: 720 + i,
        weather: 'sunny',
        cameraZoom: 15,
        thumbnailDataUrl: `data:image/jpeg;base64,scenic_${i}`,
      });
    }

    expect(world.photoAlbum).toHaveLength(MAX_PHOTO_ALBUM_ENTRIES);
    // Commission entry was preserved while oldest non-commission snapshots were pruned
    expect(world.photoAlbum!.some((e) => e.id === commEntryId)).toBe(true);
    expect(world.photoAlbum!.some((e) => e.thumbnailDataUrl === 'data:image/jpeg;base64,scenic_0')).toBe(
      false,
    );
    expect(
      world.photoAlbum!.some((e) => e.thumbnailDataUrl === 'data:image/jpeg;base64,scenic_19'),
    ).toBe(true);

    // Delete entry cleanly
    const targetDeleteId = world.photoAlbum![1]!.id;
    const delRes = deletePhotoAlbumEntry(world, targetDeleteId);
    expect(delRes.changed).toBe(true);
    expect(world.photoAlbum).toHaveLength(MAX_PHOTO_ALBUM_ENTRIES - 1);
    expect(world.photoAlbum!.some((e) => e.id === targetDeleteId)).toBe(false);
  });
});

describe('M15-D: Dusk Villager Companionship Rituals (16:30-20:30)', () => {
  it('enforces 16:30-20:30 window, once-per-day guard, rainy-day availability, and daily reset on sleep', () => {
    expect(DUSK_COMPANIONSHIP_START_MINUTE).toBe(990);
    expect(DUSK_COMPANIONSHIP_END_MINUTE).toBe(1230);
    expect(COMPANIONSHIP_FRIENDSHIP_BONUS).toBe(15);

    const world = createInitialWorldState(1024);

    // Outside dusk window
    world.calendar = createCalendarState(1, 'spring', 2, 989);
    expect(isDuskCompanionshipAvailable(world, 'mina')).toBe(false);
    expect(performDuskCompanionship(world, 'mina').changed).toBe(false);

    world.calendar = createCalendarState(1, 'spring', 2, 1231);
    expect(isDuskCompanionshipAvailable(world, 'mina')).toBe(false);
    expect(performDuskCompanionship(world, 'mina').changed).toBe(false);

    // Inside dusk window on a rainy day (never soft-locked by rain)
    world.calendar = createCalendarState(1, 'spring', 2, 1050);
    world.weather = 'rainy';
    syncNpcsToScheduleImmediate(world);

    for (const npcId of ['mina', 'bram', 'sora', 'oren'] as const) {
      expect(isDuskCompanionshipAvailable(world, npcId)).toBe(true);
      const res = performDuskCompanionship(world, npcId);
      expect(res.changed).toBe(true);
      expect(isDuskCompanionshipAvailable(world, npcId)).toBe(false);
      expect(performDuskCompanionship(world, npcId).changed).toBe(false);
    }

    // Sleep resets daily companionship flags
    sleepAndAdvanceDay(world, false);
    world.calendar = createCalendarState(1, 'spring', 3, 990);
    for (const npcId of ['mina', 'bram', 'sora', 'oren'] as const) {
      expect(isDuskCompanionshipAvailable(world, npcId)).toBe(true);
    }
  });

  it('grants +15 friendship (capped), +10 stamina, themed buffs, weather/sketch hints, and events for all 4 villagers', () => {
    const world = createInitialWorldState(1024);
    world.calendar = createCalendarState(1, 'spring', 2, 1020);
    world.tomorrowWeather = 'rainy';
    world.dailySketch = {
      promptId: 'farmhouse_porch_golden',
      completed: false,
      bestStars: 0,
      rewardClaimed: false,
    };
    world.player.stamina = 40;
    world.npcs.mina.friendshipPoints = 10;
    world.npcs.bram.friendshipPoints = MAX_FRIENDSHIP_POINTS - 5;
    world.npcs.sora.friendshipPoints = 50;
    world.npcs.oren.friendshipPoints = 0;

    // Mina: +15 friendship, +10 stamina, luck +0.10 for 240m
    const minaRes = performDuskCompanionship(world, 'mina');
    expect(minaRes.changed).toBe(true);
    expect(minaRes.pointsAwarded).toBe(15);
    expect(world.npcs.mina.friendshipPoints).toBe(25);
    expect(world.player.stamina).toBe(50);
    expect(getBuffStarChanceBonus(world)).toBeCloseTo(0.1, 5);
    expect(
      minaRes.events.some(
        (e) => e.type === 'DUSK_COMPANIONSHIP_COMPLETED' && e.npcId === 'mina',
      ),
    ).toBe(true);

    // Bram: friendship capped at 500, +10 stamina, stamina_saver 1 for 240m + tomorrowWeather hint
    const bramRes = performDuskCompanionship(world, 'bram');
    expect(bramRes.changed).toBe(true);
    expect(bramRes.pointsAwarded).toBe(5);
    expect(world.npcs.bram.friendshipPoints).toBe(MAX_FRIENDSHIP_POINTS);
    expect(world.player.stamina).toBe(60);
    expect(getBuffStaminaReduction(world)).toBe(1);
    expect(bramRes.tomorrowWeather).toBe('rainy');
    expect(
      bramRes.events.some(
        (e) => e.type === 'DUSK_COMPANIONSHIP_COMPLETED' && e.npcId === 'bram',
      ),
    ).toBe(true);

    // Sora: fishing +0.06 for 240m + today's sketch commission hint when incomplete
    const soraRes = performDuskCompanionship(world, 'sora');
    expect(soraRes.changed).toBe(true);
    expect(soraRes.pointsAwarded).toBe(15);
    expect(world.npcs.sora.friendshipPoints).toBe(65);
    expect(world.player.stamina).toBe(70);
    expect(getBuffFishingBarBonus(world)).toBeCloseTo(0.06, 5);
    expect(soraRes.sketchPromptId).toBe('farmhouse_porch_golden');
    expect(
      soraRes.events.some(
        (e) => e.type === 'DUSK_COMPANIONSHIP_COMPLETED' && e.npcId === 'sora',
      ),
    ).toBe(true);

    // Oren: speed +0.12 for 240m
    const orenRes = performDuskCompanionship(world, 'oren');
    expect(orenRes.changed).toBe(true);
    expect(orenRes.pointsAwarded).toBe(15);
    expect(world.npcs.oren.friendshipPoints).toBe(15);
    expect(world.player.stamina).toBe(80);
    expect(getBuffMoveSpeedMultiplier(world)).toBeCloseTo(1.12, 5);
    expect(
      orenRes.events.some(
        (e) => e.type === 'DUSK_COMPANIONSHIP_COMPLETED' && e.npcId === 'oren',
      ),
    ).toBe(true);

    // Every applied buff expires after 240 minutes
    for (const buff of world.activeBuffs) {
      expect(buff.expiresAtTotalMinutes).toBe(world.calendar.totalMinutes + 240);
    }
  });
});

describe('M15-D: Save Round-Trip, Legacy Save Compatibility & Validation', () => {
  it('round-trips dailySketch, photoAlbum, and duskCompanionshipDoneToday losslessly at SAVE_SCHEMA_VERSION = 1', () => {
    expect(SAVE_SCHEMA_VERSION).toBe(1);
    const world = createInitialWorldState(1024);
    world.calendar = createCalendarState(1, 'autumn', 5, 1080);
    world.dailySketch = {
      promptId: 'sora_riverside_easel',
      completed: true,
      bestStars: 3,
      rewardClaimed: true,
    };
    const entry: PhotoAlbumEntry = {
      id: 'photo_test_1',
      totalDay: world.calendar.totalDay,
      year: 1,
      season: 'autumn',
      day: 5,
      minuteOfDay: 1080,
      zone: 'riverbank',
      weather: 'breezy',
      promptId: 'sora_riverside_easel',
      stars: 3,
      captionKey: 'photo.postcardStamp',
      thumbnailDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
    };
    world.photoAlbum = [entry];
    performDuskCompanionship(world, 'mina');

    const raw = serializeSave(world, 'slot-1', '2026-12-03T18:00:00.000Z');
    const restored = deserializeSave(raw);
    expect(restored.schemaVersion).toBe(1);
    expect(restored.world).toEqual(world);

    // Legacy v1 save omitting dailySketch, photoAlbum, duskCompanionshipDoneToday
    const legacy = JSON.parse(raw) as { world: Record<string, unknown> };
    delete legacy.world.dailySketch;
    delete legacy.world.photoAlbum;
    delete legacy.world.duskCompanionshipDoneToday;
    const migrated = deserializeSave(JSON.stringify(legacy));
    expect(migrated.schemaVersion).toBe(1);
    expect(migrated.world.dailySketch).toBeDefined();
    expect(migrated.world.photoAlbum).toEqual([]);
    expect(migrated.world.duskCompanionshipDoneToday).toEqual({
      mina: false,
      bram: false,
      sora: false,
      oren: false,
    });

    // Reject invalid photoAlbum star count
    const badAlbum = JSON.parse(raw) as {
      world: { photoAlbum: Array<Record<string, unknown>> };
    };
    badAlbum.world.photoAlbum[0]!.stars = 9;
    expect(() => deserializeSave(JSON.stringify(badAlbum))).toThrow(SaveValidationError);

    // Reject oversized photoAlbum (> MAX_PHOTO_ALBUM_ENTRIES)
    const tooMany = JSON.parse(raw) as {
      world: { photoAlbum: PhotoAlbumEntry[] };
    };
    tooMany.world.photoAlbum = Array.from({ length: MAX_PHOTO_ALBUM_ENTRIES + 1 }, (_, i) => ({
      ...entry,
      id: `p_${i}`,
    }));
    expect(() => deserializeSave(JSON.stringify(tooMany))).toThrow(SaveValidationError);
  });
});

describe('M15-D: Bilingual UI SSR & Audio/FX Feedback', () => {
  it('renders PhotoModeOverlay sketch prompt banner, DialogueBox dusk ritual button, and JournalModal Photo Album in zh-CN and en', () => {
    const world = createInitialWorldState(1024);
    world.dailySketch = {
      promptId: 'farmhouse_porch_golden',
      completed: true,
      bestStars: 3,
      rewardClaimed: true,
    };
    world.photoAlbum = [
      {
        id: 'snap_1',
        totalDay: 4,
        year: 1,
        season: 'spring',
        day: 4,
        minuteOfDay: 1050,
        zone: 'homestead',
        weather: 'sunny',
        promptId: 'farmhouse_porch_golden',
        stars: 3,
        thumbnailDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
      },
    ];

    for (const locale of ['zh-CN', 'en'] as const) {
      const photoHtml = renderToStaticMarkup(
        createElement(PhotoModeOverlay, {
          open: true,
          locale,
          season: 'spring',
          day: 4,
          minuteOfDay: 1050,
          weather: 'sunny',
          zone: 'homestead',
          photoZoom: 14,
          frameEnabled: true,
          shutterPulse: 0,
          toast: null,
          dailySketch: world.dailySketch,
          focusX: 17.5,
          focusY: 6.0,
        }),
      );
      expect(photoHtml).toContain('data-testid="photo-sketch-prompt"');
      expect(photoHtml).toContain('data-testid="photo-check-zone"');
      expect(photoHtml).toContain('data-testid="photo-check-lighting"');
      expect(photoHtml).toContain('data-testid="photo-check-framing"');
      expect(photoHtml).toContain('data-testid="photo-sketch-stars"');
      expect(photoHtml).toContain('data-testid="photo-capture-btn"');
      expect(photoHtml).toContain('data-testid="photo-save-album-btn"');

      for (const npcId of ['mina', 'bram', 'sora', 'oren'] as NpcId[]) {
        const ritualDialogueHtml = renderToStaticMarkup(
          createElement(DialogueBox, {
            open: true,
            locale,
            npcId,
            expression: 'happy',
            text: 'Golden hour chat',
            friendshipPoints: 100,
            giftableItem: null,
            giftedToday: false,
            duskRitualAvailable: true,
            onAdvanceOrClose: () => {},
            onGiftHeldItem: () => {},
            onDeliverQuest: () => {},
            onClose: () => {},
          }),
        );
        expect(ritualDialogueHtml).toContain('data-testid="npc-dusk-ritual-btn"');
      }

      const plainDialogueHtml = renderToStaticMarkup(
        createElement(DialogueBox, {
          open: true,
          locale,
          npcId: 'mina',
          expression: 'neutral',
          text: 'Morning chat',
          friendshipPoints: 100,
          giftableItem: null,
          giftedToday: false,
          onAdvanceOrClose: () => {},
          onGiftHeldItem: () => {},
          onDeliverQuest: () => {},
          onClose: () => {},
        }),
      );
      expect(plainDialogueHtml).not.toContain('data-testid="npc-dusk-ritual-btn"');

      const journalHtml = renderToStaticMarkup(
        createElement(JournalModal, {
          open: true,
          tab: 'album',
          locale,
          gold: 300,
          inventory: world.player.inventory,
          toolTiers: world.player.toolTiers,
          discoveredItems: [],
          discoveredStarItems: [],
          restorationStage: 0,
          coopBuilt: false,
          coopChickens: [],
          coopHayInTrough: 0,
          coopNestEggsCount: 0,
          windmill: world.windmill,
          shrineOfferings: world.shrineOfferings,
          seenHeartEvents: [],
          unlockedRecipes: [],
          npcFriendships: {
            mina: { id: 'mina', friendshipPoints: 0, hearts: 0, talkedToday: false, giftedToday: false },
            bram: { id: 'bram', friendshipPoints: 0, hearts: 0, talkedToday: false, giftedToday: false },
            sora: { id: 'sora', friendshipPoints: 0, hearts: 0, talkedToday: false, giftedToday: false },
            oren: { id: 'oren', friendshipPoints: 0, hearts: 0, talkedToday: false, giftedToday: false },
          },
          dailySketch: world.dailySketch,
          photoAlbum: world.photoAlbum,
          onSetTab: () => {},
          onClose: () => {},
          onSwapInventorySlots: () => {},
          onCraftItem: () => {},
          onStartHeartEvent: () => {},
          onPlayUiClick: () => {},
        }),
      );
      expect(journalHtml).toContain('data-testid="journal-tab-album"');
      expect(journalHtml).toContain('data-testid="journal-album-panel"');
      expect(journalHtml).toContain('data-testid="album-sketch-card"');
      expect(journalHtml).toContain('data-testid="album-photo-card-snap_1"');
      expect(journalHtml).toContain('data-testid="album-photo-stars-snap_1"');
      expect(journalHtml).toContain('data-testid="album-photo-delete-snap_1"');
    }
  });

  it('triggers JuiceFX sparkles and FoleySynth chimes for DUSK_COMPANIONSHIP_COMPLETED and SKETCH_COMMISSION_COMPLETED', () => {
    const world = createInitialWorldState(1024);
    const lighting = new LightingController();
    const juice = new JuiceFX(lighting.sharedUniforms);
    const audio = new AudioEngine();
    const foley = new FoleySynth(audio);

    const duskEvents = [
      {
        type: 'DUSK_COMPANIONSHIP_COMPLETED' as const,
        npcId: 'oren' as const,
        zone: 'square' as const,
        ritualId: 'light_evening_lanterns' as const,
      },
    ];
    juice.handleSimEvents(duskEvents, world);
    expect(juice.getActiveParticleCount()).toBeGreaterThan(0);
    foley.handleSimEvents(duskEvents);
    expect(foley.getLastPlayedSound()).toBe('dusk_companionship');

    juice.clear();
    const sketchEvents = [
      {
        type: 'SKETCH_COMMISSION_COMPLETED' as const,
        promptId: 'morning_homestead_garden' as const,
        stars: 3 as const,
        goldAwarded: 90,
        friendshipAwarded: 25,
      },
    ];
    juice.handleSimEvents(sketchEvents, world);
    expect(juice.getActiveParticleCount()).toBeGreaterThan(0);
    foley.handleSimEvents(sketchEvents);
    expect(foley.getLastPlayedSound()).toBe('sketch_commission_3');

    audio.dispose();
    juice.dispose();
    lighting.dispose();
  });
});

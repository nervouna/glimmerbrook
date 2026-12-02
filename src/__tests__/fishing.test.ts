import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../audio/AudioEngine';
import { FoleySynth } from '../audio/FoleySynth';
import { FISH, FISH_LIST, type FishId, getEligibleFish } from '../content/fish';
import { ITEMS, getItemSellPrice } from '../content/items';
import { QA_PRESETS } from '../game/qaConfig';
import { DICTIONARIES, translateKey } from '../i18n';
import { CameraRig } from '../render/CameraRig';
import { CharacterRig } from '../render/CharacterRig';
import { FishingFX } from '../render/FishingFX';
import { LightingController } from '../render/LightingController';
import type { SimEvent } from '../sim/events';
import {
  ARTISAN_CATCH_BAR_HEIGHT,
  BASIC_CATCH_BAR_HEIGHT,
  BITE_HOOK_WINDOW_SEC,
  CAST_DURATION_SEC,
  FISHING_STAMINA_COST,
  REEL_DRAIN_PER_SEC,
  REEL_INITIAL_PROGRESS,
  REEL_PERFECT_GRACE_SEC,
  beginFishingCharge,
  canCastFishingRod,
  cancelFishing,
  completeFishingCatchNow,
  createFishingState,
  dismissFishingResult,
  getFishingCatchBarHeight,
  hookBitingFish,
  releaseFishingCast,
  rollFishForConditions,
  setFishingReelInput,
  stepFishing,
} from '../sim/fishing';
import {
  FISHING_ASSIST_BAR_BONUS,
  FISHING_ASSIST_BITE_WINDOW_SEC,
  FISHING_ASSIST_DRAIN_SCALE,
  FISHING_ASSIST_MAX_BAR_HEIGHT,
} from '../sim/accessibility';
import { createInitialWorldState, ensureZone } from '../sim/grid';
import { selectHotbarSlot } from '../sim/inventory';
import type { Season, Weather, ZoneId } from '../sim/state';
import { createCalendarState } from '../sim/time';
import { FishingOverlay } from '../ui/FishingOverlay';
import { ItemIcon, hasDedicatedItemIcon } from '../ui/ItemIcon';

function createMockAudioContext() {
  const createAudioParam = (initial = 1) => ({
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
  const createdOscillators: Array<ReturnType<typeof makeNode>> = [];
  const createdSources: Array<ReturnType<typeof makeNode>> = [];
  const ctx = {
    state: 'running' as const,
    sampleRate: 44100,
    currentTime: 2.0,
    destination: makeNode(),
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    createGain: vi.fn(() => makeNode({ gain: createAudioParam(1) })),
    createDynamicsCompressor: vi.fn(() =>
      makeNode({
        threshold: createAudioParam(-14),
        knee: createAudioParam(12),
        ratio: createAudioParam(6),
        attack: createAudioParam(0.003),
        release: createAudioParam(0.16),
      }),
    ),
    createConvolver: vi.fn(() => makeNode({ buffer: null, normalize: true })),
    createBiquadFilter: vi.fn(() =>
      makeNode({
        type: 'lowpass' as BiquadFilterType,
        frequency: createAudioParam(1000),
        Q: createAudioParam(1),
      }),
    ),
    createOscillator: vi.fn(() => {
      const node = makeNode({
        type: 'sine' as OscillatorType,
        frequency: createAudioParam(440),
        start: vi.fn(),
        stop: vi.fn(),
      });
      createdOscillators.push(node);
      return node;
    }),
    createBufferSource: vi.fn(() => {
      const node = makeNode({
        buffer: null,
        loop: false,
        playbackRate: createAudioParam(1),
        start: vi.fn(),
        stop: vi.fn(),
      });
      createdSources.push(node);
      return node;
    }),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: (ch: number) => data[ch]!,
      } as unknown as AudioBuffer;
    }),
  };
  return { ctx, createdOscillators, createdSources };
}

function advanceFishingSeconds(
  state: ReturnType<typeof createFishingState>,
  world: ReturnType<typeof createInitialWorldState>,
  seconds: number,
  stepSec = 0.05,
): SimEvent[] {
  const events: SimEvent[] = [];
  let remaining = seconds;
  while (remaining > 1e-6) {
    const dt = Math.min(stepSec, remaining);
    const res = stepFishing(state, world, dt);
    events.push(...res.events);
    remaining -= dt;
  }
  return events;
}

describe('8 fish species registry, items, icons & seasonal/time/weather/zone eligibility', () => {
  it('defines all 8 PRD fish species with sell prices, edible stamina, icons, and bilingual i18n keys', () => {
    const expectedPrices: Record<FishId, number> = {
      brook_minnow: 35,
      silver_carp: 65,
      rainbow_trout: 95,
      sun_perch: 110,
      autumn_salmon: 145,
      moonlit_catfish: 160,
      raindrop_koi: 185,
      glimmer_sturgeon: 280,
    };

    expect(FISH_LIST).toHaveLength(8);
    expect(Object.keys(FISH).sort()).toEqual(Object.keys(expectedPrices).sort());

    for (const fish of FISH_LIST) {
      expect(fish.sellPrice).toBe(expectedPrices[fish.id]);
      expect(fish.edibleStamina).toBeGreaterThan(0);

      const item = ITEMS[fish.id];
      expect(item, `missing ITEMS entry for ${fish.id}`).toBeDefined();
      expect(item?.category).toBe('fish');
      expect(item?.sellable).toBe(true);
      expect(item?.sellPrice).toBe(expectedPrices[fish.id]);
      expect(item?.edibleStamina).toBe(fish.edibleStamina);
      expect(getItemSellPrice(fish.id, 1)).toBe(Math.round(fish.sellPrice * 1.5));

      expect(hasDedicatedItemIcon(fish.id), `missing SVG icon for ${fish.id}`).toBe(true);
      const svg = renderToStaticMarkup(createElement(ItemIcon, { itemId: fish.id, size: 32 }));
      expect(svg).toContain('shape-rendering="crispEdges"');

      expect(translateKey('zh-CN', fish.nameKey).trim().length).toBeGreaterThan(0);
      expect(translateKey('en', fish.nameKey).trim().length).toBeGreaterThan(0);
      expect(translateKey('zh-CN', fish.descKey).trim().length).toBeGreaterThan(0);
      expect(translateKey('en', fish.descKey).trim().length).toBeGreaterThan(0);
    }
  });

  it('enforces exact season, time-of-day, weather, and zone availability for all 8 fish', () => {
    const eligibleIds = (
      season: Season,
      minuteOfDay: number,
      weather: Weather,
      zone: ZoneId,
    ): Set<FishId> => new Set(getEligibleFish({ season, minuteOfDay, weather, zone }).map((f) => f.id));

    // brook_minnow: all seasons, all times, all weathers in fishable zones
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      for (const zone of ['homestead', 'riverbank', 'quarry'] as const) {
        expect(eligibleIds(season, 720, 'sunny', zone).has('brook_minnow')).toBe(true);
      }
    }
    expect(eligibleIds('spring', 720, 'sunny', 'square').size).toBe(0);
    expect(eligibleIds('spring', 720, 'sunny', 'farmhouse').size).toBe(0);

    // silver_carp: Spring/Summer only
    expect(eligibleIds('spring', 720, 'breezy', 'riverbank').has('silver_carp')).toBe(true);
    expect(eligibleIds('summer', 720, 'breezy', 'homestead').has('silver_carp')).toBe(true);
    expect(eligibleIds('autumn', 720, 'sunny', 'riverbank').has('silver_carp')).toBe(false);
    expect(eligibleIds('winter', 720, 'sunny', 'riverbank').has('silver_carp')).toBe(false);

    // rainbow_trout: Spring/Autumn sunny only
    expect(eligibleIds('spring', 600, 'sunny', 'riverbank').has('rainbow_trout')).toBe(true);
    expect(eligibleIds('autumn', 600, 'sunny', 'quarry').has('rainbow_trout')).toBe(true);
    expect(eligibleIds('spring', 600, 'breezy', 'riverbank').has('rainbow_trout')).toBe(false);
    expect(eligibleIds('spring', 600, 'rainy', 'riverbank').has('rainbow_trout')).toBe(false);
    expect(eligibleIds('summer', 600, 'sunny', 'riverbank').has('rainbow_trout')).toBe(false);

    // sun_perch: Summer daytime 06:00-19:00
    expect(eligibleIds('summer', 360, 'sunny', 'riverbank').has('sun_perch')).toBe(true);
    expect(eligibleIds('summer', 1139, 'breezy', 'homestead').has('sun_perch')).toBe(true);
    expect(eligibleIds('summer', 1140, 'sunny', 'riverbank').has('sun_perch')).toBe(false);
    expect(eligibleIds('spring', 720, 'sunny', 'riverbank').has('sun_perch')).toBe(false);

    // autumn_salmon: Autumn riverbank/homestead only (not quarry)
    expect(eligibleIds('autumn', 720, 'sunny', 'riverbank').has('autumn_salmon')).toBe(true);
    expect(eligibleIds('autumn', 720, 'rainy', 'homestead').has('autumn_salmon')).toBe(true);
    expect(eligibleIds('autumn', 720, 'sunny', 'quarry').has('autumn_salmon')).toBe(false);
    expect(eligibleIds('spring', 720, 'sunny', 'riverbank').has('autumn_salmon')).toBe(false);

    // moonlit_catfish: any season after 19:00
    expect(eligibleIds('spring', 1139, 'sunny', 'riverbank').has('moonlit_catfish')).toBe(false);
    expect(eligibleIds('spring', 1140, 'sunny', 'riverbank').has('moonlit_catfish')).toBe(true);
    expect(eligibleIds('winter', 1320, 'breezy', 'homestead').has('moonlit_catfish')).toBe(true);

    // raindrop_koi: rainy days only
    expect(eligibleIds('spring', 720, 'rainy', 'riverbank').has('raindrop_koi')).toBe(true);
    expect(eligibleIds('autumn', 900, 'rainy', 'homestead').has('raindrop_koi')).toBe(true);
    expect(eligibleIds('spring', 720, 'sunny', 'riverbank').has('raindrop_koi')).toBe(false);
    expect(eligibleIds('summer', 720, 'breezy', 'riverbank').has('raindrop_koi')).toBe(false);

    // glimmer_sturgeon: Quarry waterfall pool OR Winter
    expect(eligibleIds('spring', 720, 'sunny', 'quarry').has('glimmer_sturgeon')).toBe(true);
    expect(eligibleIds('summer', 720, 'sunny', 'quarry').has('glimmer_sturgeon')).toBe(true);
    expect(eligibleIds('winter', 720, 'sunny', 'riverbank').has('glimmer_sturgeon')).toBe(true);
    expect(eligibleIds('winter', 720, 'sunny', 'homestead').has('glimmer_sturgeon')).toBe(true);
    expect(eligibleIds('spring', 720, 'sunny', 'riverbank').has('glimmer_sturgeon')).toBe(false);
    expect(eligibleIds('summer', 720, 'sunny', 'homestead').has('glimmer_sturgeon')).toBe(false);
  });

  it('boosts rare species probability on deep casts', () => {
    const world = createInitialWorldState(1024);
    ensureZone(world, 'riverbank');
    world.activeZone = 'riverbank';
    world.calendar = createCalendarState(1, 'spring', 4, 720);
    world.weather = 'sunny';

    let shallowRare = 0;
    let deepRare = 0;
    const samples = 120;
    for (let i = 0; i < samples; i += 1) {
      if (rollFishForConditions(world, false, i).id !== 'brook_minnow') shallowRare += 1;
      if (rollFishForConditions(world, true, i).id !== 'brook_minnow') deepRare += 1;
    }
    expect(deepRare).toBeGreaterThan(shallowRare);
  });
});

describe('pure fishing state machine, cast validation, tension physics & Star quality', () => {
  it('validates casting from Homestead pond, Riverbank pier & edge, and Quarry waterfall pool', () => {
    const world = createInitialWorldState(1024);
    selectHotbarSlot(world.player, 5); // tool_fishing_rod

    // Homestead pond bank
    world.activeZone = 'homestead';
    world.player.x = 25;
    world.player.y = 19;
    world.player.subX = 25.5;
    world.player.subY = 19.5;
    expect(canCastFishingRod(world, 26, 19)).toBe(true);

    // Rejects land tile away from water
    world.player.x = 15;
    world.player.y = 15;
    world.player.subX = 15.5;
    world.player.subY = 15.5;
    expect(canCastFishingRod(world, 16, 15)).toBe(false);

    // Breezy Riverbank wooden pier & shore edge
    ensureZone(world, 'riverbank');
    world.activeZone = 'riverbank';
    world.player.x = 16;
    world.player.y = 12;
    world.player.subX = 16.5;
    world.player.subY = 12.5;
    world.player.facing = 'east';
    expect(canCastFishingRod(world, 17, 12)).toBe(true);
    expect(canCastFishingRod(world, 19, 12)).toBe(true);
    expect(canCastFishingRod(world, 10, 12)).toBe(false);

    // Quarry waterfall pool
    ensureZone(world, 'quarry');
    world.activeZone = 'quarry';
    world.player.x = 19;
    world.player.y = 10;
    world.player.subX = 19.5;
    world.player.subY = 10.5;
    expect(canCastFishingRod(world, 21, 10)).toBe(true);

    // Rejects non-rod tool
    selectHotbarSlot(world.player, 0);
    expect(canCastFishingRod(world, 21, 10)).toBe(false);
  });

  it('gives Artisan Rod +30% wider catch bar (0.312 vs 0.24)', () => {
    expect(getFishingCatchBarHeight(0)).toBeCloseTo(BASIC_CATCH_BAR_HEIGHT, 6);
    expect(getFishingCatchBarHeight(1)).toBeCloseTo(ARTISAN_CATCH_BAR_HEIGHT, 6);
    expect(getFishingCatchBarHeight(1)).toBeCloseTo(BASIC_CATCH_BAR_HEIGHT * 1.3, 6);
  });

  it('expands catch bar, lengthens bite window to 2.0s, slows drain, and calms fish volatility when Fishing Assist is enabled', () => {
    expect(getFishingCatchBarHeight(0, 0, false)).toBeCloseTo(BASIC_CATCH_BAR_HEIGHT, 6);
    expect(getFishingCatchBarHeight(0, 0, true)).toBeCloseTo(
      BASIC_CATCH_BAR_HEIGHT + FISHING_ASSIST_BAR_BONUS,
      6,
    );
    expect(getFishingCatchBarHeight(1, 0.3, true)).toBeCloseTo(FISHING_ASSIST_MAX_BAR_HEIGHT, 6);

    const world = createInitialWorldState(2026);
    ensureZone(world, 'riverbank');
    world.activeZone = 'riverbank';
    world.player.x = 16;
    world.player.y = 12;
    world.player.subX = 16.5;
    world.player.subY = 12.5;
    world.player.facing = 'east';
    selectHotbarSlot(world.player, 5);

    // Bite window expands to 2.0s with assist=true while default stays 1.2s
    const normalState = createFishingState();
    beginFishingCharge(normalState, world, 17, 12);
    releaseFishingCast(normalState, world);
    advanceFishingSeconds(normalState, world, CAST_DURATION_SEC + 0.02);
    for (let i = 0; i < 120 && normalState.phase === 'waiting_bite'; i += 1) {
      stepFishing(normalState, world, 0.05, false);
    }
    expect(normalState.phase).toBe('bite_alert');
    expect(normalState.biteWindowRemaining).toBeCloseTo(BITE_HOOK_WINDOW_SEC, 4);

    const assistState = createFishingState();
    beginFishingCharge(assistState, world, 17, 12);
    releaseFishingCast(assistState, world);
    advanceFishingSeconds(assistState, world, CAST_DURATION_SEC + 0.02);
    for (let i = 0; i < 120 && assistState.phase === 'waiting_bite'; i += 1) {
      stepFishing(assistState, world, 0.05, true);
    }
    expect(assistState.phase).toBe('bite_alert');
    expect(assistState.biteWindowRemaining).toBeCloseTo(FISHING_ASSIST_BITE_WINDOW_SEC, 4);

    // At 1.5s into bite_alert, normal misses while assist is still hookable
    stepFishing(normalState, world, 1.5, false);
    stepFishing(assistState, world, 1.5, true);
    expect(normalState.phase).toBe('escaped');
    expect(assistState.phase).toBe('bite_alert');

    // Hook with assist -> wider bar, slower drain, calmer fish movement
    hookBitingFish(assistState, world, true);
    expect(assistState.barHeight).toBeCloseTo(BASIC_CATCH_BAR_HEIGHT + FISHING_ASSIST_BAR_BONUS, 6);

    // Compare drain rate over 0.2s past perfect grace buffer
    const drainNormal = createFishingState();
    drainNormal.phase = 'reeling';
    drainNormal.hookedFishId = 'glimmer_sturgeon';
    drainNormal.barPos = 0;
    drainNormal.barHeight = BASIC_CATCH_BAR_HEIGHT;
    drainNormal.fishPos = 0.95;
    drainNormal.outsideGraceRemaining = 0;
    drainNormal.progress = 0.5;
    stepFishing(drainNormal, world, 0.2, false);

    const drainAssist = createFishingState();
    drainAssist.phase = 'reeling';
    drainAssist.hookedFishId = 'glimmer_sturgeon';
    drainAssist.barPos = 0;
    drainAssist.barHeight = BASIC_CATCH_BAR_HEIGHT;
    drainAssist.fishPos = 0.95;
    drainAssist.outsideGraceRemaining = 0;
    drainAssist.progress = 0.5;
    stepFishing(drainAssist, world, 0.2, true);

    const normalLoss = 0.5 - drainNormal.progress;
    const assistLoss = 0.5 - drainAssist.progress;
    expect(normalLoss).toBeCloseTo(REEL_DRAIN_PER_SEC * 0.2, 4);
    expect(assistLoss).toBeCloseTo(REEL_DRAIN_PER_SEC * FISHING_ASSIST_DRAIN_SCALE * 0.2, 4);
    expect(assistLoss).toBeLessThan(normalLoss);

    // Compare fish volatility (total path traveled over 3 seconds for flagship fish)
    const volNormal = createFishingState();
    volNormal.phase = 'reeling';
    volNormal.hookedFishId = 'glimmer_sturgeon';
    volNormal.outsideGraceRemaining = REEL_PERFECT_GRACE_SEC;
    volNormal.progress = 0.5;

    const volAssist = createFishingState();
    volAssist.phase = 'reeling';
    volAssist.hookedFishId = 'glimmer_sturgeon';
    volAssist.outsideGraceRemaining = REEL_PERFECT_GRACE_SEC;
    volAssist.progress = 0.5;

    let normalTravel = 0;
    let assistTravel = 0;
    for (let i = 0; i < 60; i += 1) {
      volNormal.progress = 0.5;
      volAssist.progress = 0.5;
      const prevN = volNormal.fishPos;
      const prevA = volAssist.fishPos;
      stepFishing(volNormal, world, 0.05, false);
      stepFishing(volAssist, world, 0.05, true);
      normalTravel += Math.abs(volNormal.fishPos - prevN);
      assistTravel += Math.abs(volAssist.fishPos - prevA);
    }
    expect(assistTravel).toBeLessThan(normalTravel);
  });

  it('transitions cast -> waiting_bite -> bite_alert -> reeling -> caught (Perfect Catch Star upgrade)', () => {
    const world = createInitialWorldState(2026);
    ensureZone(world, 'riverbank');
    world.activeZone = 'riverbank';
    world.calendar = createCalendarState(1, 'spring', 5, 720);
    world.weather = 'sunny';
    world.player.x = 16;
    world.player.y = 12;
    world.player.subX = 16.5;
    world.player.subY = 12.5;
    world.player.facing = 'east';
    world.player.stamina = 10;
    selectHotbarSlot(world.player, 5);

    const state = createFishingState();
    const chargeRes = beginFishingCharge(state, world, 17, 12);
    expect(chargeRes.changed).toBe(true);
    expect(state.phase).toBe('charging');

    advanceFishingSeconds(state, world, 0.72);
    expect(state.castPower).toBeGreaterThanOrEqual(0.7);

    const castRes = releaseFishingCast(state, world);
    expect(castRes.changed).toBe(true);
    expect(state.phase).toBe('casting');
    expect(state.isDeepCast).toBe(true);
    expect(state.bobberX).toBeGreaterThanOrEqual(18);

    const landEvents = advanceFishingSeconds(state, world, CAST_DURATION_SEC + 0.02);
    expect(state.phase).toBe('waiting_bite');
    expect(landEvents.some((e) => e.type === 'FISH_BOBBER_LANDED')).toBe(true);
    expect(state.biteWaitDuration).toBeGreaterThanOrEqual(2.0);
    expect(state.biteWaitDuration).toBeLessThanOrEqual(4.8);

    const biteEvents = advanceFishingSeconds(state, world, state.biteWaitDuration + 0.02);
    expect(state.phase).toBe('bite_alert');
    expect(biteEvents.some((e) => e.type === 'FISH_BITE_ALERT')).toBe(true);
    expect(state.hookedFishId).not.toBeNull();

    const hookRes = hookBitingFish(state, world);
    expect(hookRes.changed).toBe(true);
    expect(hookRes.events.some((e) => e.type === 'FISH_HOOKED')).toBe(true);
    expect(state.phase).toBe('reeling');
    expect(state.barHeight).toBeCloseTo(BASIC_CATCH_BAR_HEIGHT, 6);
    expect(state.progress).toBeCloseTo(REEL_INITIAL_PROGRESS, 6);
    expect(state.perfectCatch).toBe(true);

    // Keep the catch bar aligned on the fish so perfectCatch remains true
    const caughtEvents: SimEvent[] = [];
    for (let i = 0; i < 120 && state.phase === 'reeling'; i += 1) {
      state.barPos = Math.max(0, Math.min(1 - state.barHeight, state.fishPos - state.barHeight * 0.5));
      const stepRes = stepFishing(state, world, 0.05);
      caughtEvents.push(...stepRes.events);
    }

    expect(state.phase).toBe('caught');
    const fishId = state.caughtFishId!;
    expect(fishId).toBeTruthy();
    expect(state.caughtPerfect).toBe(true);
    expect(state.caughtQuality).toBe(1);
    expect(world.player.stamina).toBe(10 - FISHING_STAMINA_COST);
    expect(world.discoveredItems).toContain(fishId);
    expect(world.player.inventory.some((s) => s?.itemId === fishId && s.quality === 1)).toBe(true);
    expect(
      caughtEvents.some((e) => e.type === 'FISH_CAUGHT' && e.fishId === fishId && e.quality === 1 && e.perfect),
    ).toBe(true);
    expect(caughtEvents.some((e) => e.type === 'ITEM_DROPPED' && e.itemId === fishId && e.quality === 1)).toBe(
      true,
    );

    dismissFishingResult(state);
    expect(state.phase).toBe('idle');
  });

  it('escapes cleanly when missing the 1.2s bite window or losing tension, and clamps stamina safely at 0', () => {
    const world = createInitialWorldState(99);
    ensureZone(world, 'riverbank');
    world.activeZone = 'riverbank';
    world.player.x = 16;
    world.player.y = 12;
    world.player.subX = 16.5;
    world.player.subY = 12.5;
    world.player.stamina = 2;
    selectHotbarSlot(world.player, 5);

    const state = createFishingState();
    beginFishingCharge(state, world, 17, 12);
    releaseFishingCast(state, world);
    advanceFishingSeconds(state, world, CAST_DURATION_SEC + 0.02);
    advanceFishingSeconds(state, world, state.biteWaitDuration + 0.02);
    expect(state.phase).toBe('bite_alert');

    const missEvents = advanceFishingSeconds(state, world, BITE_HOOK_WINDOW_SEC + 0.05);
    expect(state.phase).toBe('escaped');
    expect(state.escapeReason).toBe('missed_bite');
    expect(missEvents.some((e) => e.type === 'FISH_ESCAPED' && e.reason === 'missed_bite')).toBe(true);

    // Cancelling resets cleanly
    cancelFishing(state, world);
    expect(state.phase).toBe('idle');

    // Also test non-perfect catch + safe stamina clamp to 0
    beginFishingCharge(state, world, 17, 12);
    releaseFishingCast(state, world);
    advanceFishingSeconds(state, world, CAST_DURATION_SEC + 0.02);
    advanceFishingSeconds(state, world, state.biteWaitDuration + 0.02);
    hookBitingFish(state, world);
    setFishingReelInput(state, false);
    // Force fish outside bar past 0.15s grace buffer so perfectCatch turns false
    state.fishPos = 0.95;
    state.barPos = 0.0;
    advanceFishingSeconds(state, world, 0.3);
    expect(state.perfectCatch).toBe(false);

    const forceRes = completeFishingCatchNow(state, world, false);
    expect(forceRes.changed).toBe(true);
    expect(state.phase).toBe('caught');
    expect(state.caughtPerfect).toBe(false);
    expect(world.player.stamina).toBe(0);
  });
});

describe('3D FishingFX draw call discipline, FoleySynth fishing SFX, FishingOverlay & QA preset', () => {
  it('keeps FishingFX at 0 draw calls when idle and <= 4 when active', () => {
    const lighting = new LightingController();
    const rig = new CharacterRig(lighting.sharedUniforms);
    const fx = new FishingFX(lighting.sharedUniforms);
    const world = createInitialWorldState(1024);
    ensureZone(world, 'riverbank');
    world.activeZone = 'riverbank';

    const state = createFishingState();
    const rodTip = new THREE.Vector3(16.8, 0.85, 12.5);
    fx.update(state, rodTip, 16.5, 0.125, 12.5, 1 / 60, 1.0);
    expect(fx.getActiveDrawCallCount()).toBe(0);

    state.phase = 'bite_alert';
    state.zone = 'riverbank';
    state.bobberX = 19.5;
    state.bobberZ = 12.5;
    state.hookedFishId = 'rainbow_trout';
    fx.handleSimEvents([{ type: 'FISH_BITE_ALERT', zone: 'riverbank', fishId: 'rainbow_trout' }]);
    fx.update(state, rodTip, 16.5, 0.125, 12.5, 1 / 60, 1.5);
    const biteCalls = fx.getActiveDrawCallCount();
    expect(biteCalls).toBeGreaterThan(0);
    expect(biteCalls).toBeLessThanOrEqual(4);

    state.phase = 'idle';
    fx.update(state, rodTip, 16.5, 0.125, 12.5, 1 / 60, 2.0);
    expect(fx.getActiveDrawCallCount()).toBe(0);

    fx.dispose();
    rig.dispose();
    lighting.dispose();
  });

  it('synthesizes all fishing Foley sounds via SimEvents and direct methods', async () => {
    const mock = createMockAudioContext();
    const engine = new AudioEngine({
      contextFactory: () => mock.ctx as unknown as AudioContext,
    });
    await engine.unlock();
    const foley = new FoleySynth(engine);

    foley.handleSimEvents([
      { type: 'FISH_CAST', zone: 'riverbank', targetX: 19.5, targetY: 12.5, power: 0.8 },
      { type: 'FISH_BOBBER_LANDED', zone: 'riverbank', x: 19.5, y: 12.5 },
      { type: 'FISH_BITE_ALERT', zone: 'riverbank', fishId: 'raindrop_koi' },
      { type: 'FISH_HOOKED', zone: 'riverbank', fishId: 'raindrop_koi' },
      { type: 'FISH_CAUGHT', zone: 'riverbank', fishId: 'raindrop_koi', quality: 1, perfect: true },
      { type: 'FISH_ESCAPED', zone: 'riverbank', fishId: 'brook_minnow', reason: 'missed_bite' },
    ]);
    foley.playFishingReelTick();
    expect(foley.getLastPlayedSound()).toBe('fishing_reel_tick');
    expect(mock.createdOscillators.length).toBeGreaterThan(8);
    expect(mock.createdSources.length).toBeGreaterThan(2);

    engine.dispose();
  });

  it('renders FishingOverlay cleanly across phases in zh-CN & en and configures fishing_demo QA preset', () => {
    expect(QA_PRESETS.fishing_demo).toBeDefined();
    expect(QA_PRESETS.fishing_demo.activeZone).toBe('riverbank');
    expect(QA_PRESETS.fishing_demo.playerPosition.x).toBeCloseTo(16.5, 2);
    expect(QA_PRESETS.fishing_demo.playerPosition.z).toBeCloseTo(12.5, 2);

    const reelingState = createFishingState();
    reelingState.phase = 'reeling';
    reelingState.hookedFishId = 'raindrop_koi';
    reelingState.barHeight = 0.24;
    reelingState.barPos = 0.35;
    reelingState.fishPos = 0.44;
    reelingState.progress = 0.56;
    reelingState.perfectCatch = true;

    for (const locale of ['zh-CN', 'en'] as const) {
      const chargeState = createFishingState();
      chargeState.phase = 'charging';
      chargeState.castPower = 0.8;
      const chargeHtml = renderToStaticMarkup(
        createElement(FishingOverlay, {
          locale,
          fishing: chargeState,
          playerScreenPos: { x: 0.5, y: 0.5 },
          onDismissCatch: () => {},
        }),
      );
      expect(chargeHtml).toContain('data-testid="fishing-charge-bar"');
      expect(chargeHtml).toContain(DICTIONARIES[locale].fishing.sweetSpot);

      const alertState = createFishingState();
      alertState.phase = 'bite_alert';
      const alertHtml = renderToStaticMarkup(
        createElement(FishingOverlay, {
          locale,
          fishing: alertState,
          playerScreenPos: { x: 0.5, y: 0.5 },
          onDismissCatch: () => {},
        }),
      );
      expect(alertHtml).toContain('data-testid="fishing-bite-alert"');
      expect(alertHtml).toContain(DICTIONARIES[locale].fishing.hookAlert);

      const reelHtml = renderToStaticMarkup(
        createElement(FishingOverlay, {
          locale,
          fishing: reelingState,
          playerScreenPos: { x: 0.5, y: 0.5 },
          onDismissCatch: () => {},
        }),
      );
      expect(reelHtml).toContain('data-testid="fishing-reeling-ui"');
      expect(reelHtml).toContain(DICTIONARIES[locale].fishing.perfectBadge);

      const caughtState = createFishingState();
      caughtState.phase = 'caught';
      caughtState.caughtFishId = 'raindrop_koi';
      caughtState.caughtQuality = 1;
      caughtState.caughtPerfect = true;
      caughtState.caughtSellPrice = 278;

      const caughtHtml = renderToStaticMarkup(
        createElement(FishingOverlay, {
          locale,
          fishing: caughtState,
          playerScreenPos: { x: 0.5, y: 0.5 },
          onDismissCatch: () => {},
        }),
      );
      expect(caughtHtml).toContain('data-testid="fishing-caught-banner"');
      expect(caughtHtml).toContain(DICTIONARIES[locale].fish.raindrop_koi);
      expect(caughtHtml).toContain(DICTIONARIES[locale].fishing.perfectCatch);
    }
  });

  it('projects world positions stably across CameraRig shake and renders enlarged, layout-stable reeling UI', async () => {
    const rig = new CameraRig({
      viewportWidth: 1280,
      viewportHeight: 720,
      overscanPx: 2,
    });
    rig.snapToTarget(16.5, 0.25, 12.5);
    rig.update(0);

    const focusProj = rig.projectWorldToViewportStable(new THREE.Vector3(16.5, 0.25, 12.5));
    expect(focusProj.x).toBeCloseTo(0.5, 6);
    expect(focusProj.y).toBeCloseTo(0.5, 6);

    const playerPos = new THREE.Vector3(16.82, 0.85, 12.37);
    const beforeShake = rig.projectWorldToViewportStable(playerPos, new THREE.Vector2());
    const unshakenCameraProj = playerPos.clone().project(rig.camera);

    rig.triggerShake(0.08, 0.08, 0.06, 0.11);
    rig.update(0.03);
    expect(rig.isShaking).toBe(true);

    const shakenCameraProj = playerPos.clone().project(rig.camera);
    expect(
      Math.hypot(shakenCameraProj.x - unshakenCameraProj.x, shakenCameraProj.y - unshakenCameraProj.y),
    ).toBeGreaterThan(1e-4);

    const duringShake = rig.projectWorldToViewportStable(playerPos, new THREE.Vector2());
    expect(duringShake.x).toBeCloseTo(beforeShake.x, 10);
    expect(duringShake.y).toBeCloseTo(beforeShake.y, 10);

    const reelingState = createFishingState();
    reelingState.phase = 'reeling';
    reelingState.hookedFishId = 'raindrop_koi';
    reelingState.barHeight = 0.24;
    reelingState.barPos = 0.35;
    reelingState.fishPos = 0.44;
    reelingState.progress = 0.56;
    reelingState.perfectCatch = true;

    const perfectHtml = renderToStaticMarkup(
      createElement(FishingOverlay, {
        locale: 'en',
        fishing: reelingState,
        playerScreenPos: { x: 0.5, y: 0.5 },
        onDismissCatch: () => {},
      }),
    );
    expect(perfectHtml).toContain('data-testid="fishing-perfect-badge"');
    expect(perfectHtml).toMatch(/data-testid="fishing-fish-marker"[^>]*><svg[^>]*width="30"[^>]*height="30"/);

    reelingState.perfectCatch = false;
    const nonPerfectHtml = renderToStaticMarkup(
      createElement(FishingOverlay, {
        locale: 'en',
        fishing: reelingState,
        playerScreenPos: { x: 0.5, y: 0.5 },
        onDismissCatch: () => {},
      }),
    );
    expect(nonPerfectHtml).not.toContain('data-testid="fishing-perfect-badge"');

    const fs = await import(/* @vite-ignore */ `${'node:'}fs`);
    const css = (fs as { readFileSync: (path: URL, enc: 'utf8') => string }).readFileSync(
      new URL('../index.css', import.meta.url),
      'utf8',
    );
    const extractBlock = (selector: string): string => {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
    };

    const ribbonBlock = extractBlock('.glimmer-fishing-perfect-ribbon');
    expect(ribbonBlock).toMatch(/position:\s*absolute\s*;/);
    expect(ribbonBlock).toMatch(/bottom:\s*calc\(100%\s*\+\s*8px\)\s*;/);

    const waterTrackBlock = extractBlock('.glimmer-fishing-water-track');
    const waterWidth = Number(waterTrackBlock.match(/width:\s*(\d+)px\s*;/)?.[1] ?? 0);
    expect(waterWidth).toBeGreaterThanOrEqual(44);
    const waterClampMin = Number(
      waterTrackBlock.match(/height:\s*clamp\(\s*(\d+)px\s*,/)?.[1] ?? 0,
    );
    expect(waterClampMin).toBeGreaterThanOrEqual(220);

    const progressTrackBlock = extractBlock('.glimmer-fishing-progress-track');
    const progressWidth = Number(progressTrackBlock.match(/width:\s*(\d+)px\s*;/)?.[1] ?? 0);
    expect(progressWidth).toBeGreaterThanOrEqual(16);

    const markerBlock = extractBlock('.glimmer-fishing-fish-marker');
    const markerWidth = Number(markerBlock.match(/width:\s*(\d+)px\s*;/)?.[1] ?? 0);
    expect(markerWidth).toBeGreaterThanOrEqual(34);
  });
});

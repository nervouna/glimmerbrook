import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../audio/AudioEngine';
import { FoleySynth } from '../audio/FoleySynth';
import { evaluateExhaustionGuard, createExhaustionGuardState, resetExhaustionGuard } from '../game/staminaGuard';
import { gameStore } from '../game/store';
import { DICTIONARIES, t } from '../i18n';
import { JuiceFX } from '../render/JuiceFX';
import { applyTimedBuff } from '../sim/buffs';
import { createInitialWorldState, ensureZone, getTile } from '../sim/grid';
import { createStarterInventory, selectHotbarSlot } from '../sim/inventory';
import {
  EXHAUSTION_OVERRIDE_WINDOW_MS,
  STAMINA_CRITICAL_RATIO,
  STAMINA_LOW_RATIO,
  TOOL_STAMINA_COST,
  findBestHotbarEdible,
  getCrossedStaminaWarning,
  getEffectiveToolStaminaCost,
  getStaminaWarningTier,
} from '../sim/stamina';
import {
  TOOL_STAMINA_COST as REEXPORTED_TOOL_STAMINA_COST,
  estimateToolActionStaminaCost,
  useToolOnFootprint,
} from '../sim/tools';
import { HUD } from '../ui/HUD';

function createMockAudioContext(initialState: 'suspended' | 'running' = 'running') {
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
  const ctx = {
    state: initialState as 'suspended' | 'running' | 'closed',
    sampleRate: 44100,
    currentTime: 2.0,
    destination: makeNode(),
    resume: vi.fn(async () => {
      if (initialState === 'running') {
        ctx.state = 'running';
      }
    }),
    close: vi.fn(async () => {
      ctx.state = 'closed';
    }),
    createGain: vi.fn(() => makeNode({ gain: createAudioParam(1) })),
    createDynamicsCompressor: vi.fn(() =>
      makeNode({
        threshold: createAudioParam(-14),
        knee: createAudioParam(12),
        ratio: createAudioParam(3),
        attack: createAudioParam(0.008),
        release: createAudioParam(0.18),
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
    createBufferSource: vi.fn(() =>
      makeNode({
        buffer: null,
        loop: false,
        playbackRate: createAudioParam(1),
        start: vi.fn(),
        stop: vi.fn(),
      }),
    ),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => {
      const channelData = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: (ch: number) => channelData[ch]!,
      } as unknown as AudioBuffer;
    }),
  };

  return { ctx, createdOscillators };
}

describe('stamina warnings, tool cost estimation, exhaustion guard & cues', () => {
  const initialStoreState = gameStore.getInitialState();

  afterEach(() => {
    vi.restoreAllMocks();
    gameStore.setState(initialStoreState, true);
  });

  describe('pure stamina helpers (src/sim/stamina.ts)', () => {
    it('exports expected threshold constants and re-exports TOOL_STAMINA_COST from tools.ts', () => {
      expect(TOOL_STAMINA_COST).toBe(2);
      expect(REEXPORTED_TOOL_STAMINA_COST).toBe(2);
      expect(STAMINA_LOW_RATIO).toBe(0.25);
      expect(STAMINA_CRITICAL_RATIO).toBe(0.1);
      expect(EXHAUSTION_OVERRIDE_WINDOW_MS).toBe(4000);
    });

    it('computes warning tiers accurately including zero maxStamina and boosted maxStamina', () => {
      expect(getStaminaWarningTier(0, 0)).toBe('normal');
      expect(getStaminaWarningTier(10, -5)).toBe('normal');

      expect(getStaminaWarningTier(100, 100)).toBe('normal');
      expect(getStaminaWarningTier(26, 100)).toBe('normal');
      expect(getStaminaWarningTier(25, 100)).toBe('low');
      expect(getStaminaWarningTier(22, 100)).toBe('low');
      expect(getStaminaWarningTier(11, 100)).toBe('low');
      expect(getStaminaWarningTier(10, 100)).toBe('critical');
      expect(getStaminaWarningTier(8, 100)).toBe('critical');
      expect(getStaminaWarningTier(0, 100)).toBe('critical');
      expect(getStaminaWarningTier(-2, 100)).toBe('critical');

      expect(getStaminaWarningTier(41, 160)).toBe('normal');
      expect(getStaminaWarningTier(40, 160)).toBe('low');
      expect(getStaminaWarningTier(17, 160)).toBe('low');
      expect(getStaminaWarningTier(16, 160)).toBe('critical');
    });

    it('detects one-shot threshold crossings without spamming, ignores drops to 0, and re-arms after recovery', () => {
      expect(getCrossedStaminaWarning(27, 25, 100)).toBe('low');
      expect(getCrossedStaminaWarning(26, 24, 100)).toBe('low');
      expect(getCrossedStaminaWarning(24, 22, 100)).toBeNull();
      expect(getCrossedStaminaWarning(22, 18, 100)).toBeNull();

      expect(getCrossedStaminaWarning(12, 10, 100)).toBe('critical');
      expect(getCrossedStaminaWarning(11, 9, 100)).toBe('critical');
      expect(getCrossedStaminaWarning(9, 7, 100)).toBeNull();

      expect(getCrossedStaminaWarning(28, 8, 100)).toBe('critical');

      expect(getCrossedStaminaWarning(2, 0, 100)).toBeNull();
      expect(getCrossedStaminaWarning(12, 0, 100)).toBeNull();
      expect(getCrossedStaminaWarning(10, 20, 100)).toBeNull();
      expect(getCrossedStaminaWarning(10, 5, 0)).toBeNull();

      expect(getCrossedStaminaWarning(52, 50, 200)).toBe('low');
      expect(getCrossedStaminaWarning(22, 20, 200)).toBe('critical');

      expect(getCrossedStaminaWarning(22, 30, 100)).toBeNull();
      expect(getCrossedStaminaWarning(30, 24, 100)).toBe('low');
      expect(getCrossedStaminaWarning(8, 15, 100)).toBeNull();
      expect(getCrossedStaminaWarning(15, 9, 100)).toBe('critical');
    });

    it('computes effective tool stamina cost respecting stamina_saver buff and minimum 1', () => {
      const world = createInitialWorldState(1024);
      expect(getEffectiveToolStaminaCost(world, 0)).toBe(0);
      expect(getEffectiveToolStaminaCost(world, -2)).toBe(0);
      expect(getEffectiveToolStaminaCost(world, TOOL_STAMINA_COST)).toBe(2);

      applyTimedBuff(world, 'stamina_saver', 'roasted_brook_fish', 1, 120);
      expect(getEffectiveToolStaminaCost(world, TOOL_STAMINA_COST)).toBe(1);

      applyTimedBuff(world, 'stamina_saver', 'high_tier_dish', 5, 120);
      expect(getEffectiveToolStaminaCost(world, TOOL_STAMINA_COST)).toBe(1);

      world.calendar.totalMinutes += 200;
      expect(getEffectiveToolStaminaCost(world, TOOL_STAMINA_COST)).toBe(2);
    });

    it('finds the first edible item within hotbar indices 0..8 and ignores backpack slots', () => {
      const inv = createStarterInventory();
      expect(findBestHotbarEdible(inv)).toBeNull();

      inv[10] = { itemId: 'turnip', count: 2, quality: 0 };
      expect(findBestHotbarEdible(inv)).toBeNull();

      inv[8] = { itemId: 'potato', count: 1, quality: 0 };
      expect(findBestHotbarEdible(inv)).toEqual({
        slotIndex: 8,
        itemId: 'potato',
        staminaGain: 18,
      });

      inv[7] = { itemId: 'turnip', count: 3, quality: 0 };
      expect(findBestHotbarEdible(inv)).toEqual({
        slotIndex: 7,
        itemId: 'turnip',
        staminaGain: 15,
      });
    });
  });

  describe('pure tool stamina dry-run estimator (estimateToolActionStaminaCost)', () => {
    it('estimates hoe costs across grass, farmhouse, sparkle_soil, driftwood, and charge footprints without mutating', () => {
      const world = createInitialWorldState(1024);
      const zone = world.zones.homestead;
      world.player.x = 15;
      world.player.y = 15;
      selectHotbarSlot(world.player, 0);

      expect(estimateToolActionStaminaCost(world, 25, 25, false)).toBe(0);

      const grassTile = getTile(zone, 16, 15)!;
      delete grassTile.obstacle;
      delete grassTile.placeable;
      delete grassTile.forage;
      delete grassTile.digSpot;
      grassTile.tilled = false;
      grassTile.ground = 'grass';

      const staminaBefore = world.player.stamina;
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(2);
      expect(world.player.stamina).toBe(staminaBefore);
      expect(grassTile.tilled).toBe(false);

      grassTile.digSpot = { kind: 'sparkle_soil', itemId: 'old_brass_coin' };
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(1);
      expect(grassTile.digSpot).toBeDefined();

      grassTile.digSpot = { kind: 'driftwood', itemId: 'old_brass_coin' };
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(0);
      delete grassTile.digSpot;

      grassTile.tilled = true;
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(0);

      world.player.toolTiers.hoe = 1;
      world.player.facing = 'east';
      const nextTile = getTile(zone, 17, 15)!;
      delete nextTile.obstacle;
      delete nextTile.placeable;
      nextTile.tilled = false;
      nextTile.ground = 'grass';
      expect(estimateToolActionStaminaCost(world, 16, 15, 1)).toBe(2);
      expect(estimateToolActionStaminaCost(world, 16, 15, 0)).toBe(0);

      applyTimedBuff(world, 'stamina_saver', 'roasted_brook_fish', 1, 120);
      expect(estimateToolActionStaminaCost(world, 16, 15, 1)).toBe(1);
      const actualRes = useToolOnFootprint(world, 16, 15, 1);
      expect(actualRes.changed).toBe(true);
      expect(world.player.stamina).toBe(staminaBefore - 1);

      ensureZone(world, 'farmhouse');
      world.activeZone = 'farmhouse';
      world.player.x = 5;
      world.player.y = 5;
      expect(estimateToolActionStaminaCost(world, 5, 6, false)).toBe(0);
    });

    it('estimates watering_can, axe, pickaxe, sickle, bug_net, and fishing_rod costs accurately', () => {
      const world = createInitialWorldState(1024);
      const zone = world.zones.homestead;
      world.player.x = 15;
      world.player.y = 15;

      const t1 = getTile(zone, 16, 15)!;
      delete t1.obstacle;
      delete t1.placeable;
      delete t1.forage;
      t1.ground = 'grass';
      t1.tilled = true;
      t1.watered = false;

      selectHotbarSlot(world.player, 1);
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(2);

      t1.watered = true;
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(0);

      t1.watered = false;
      world.player.wateringCanWater = 0;
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(0);
      world.player.wateringCanWater = 10;

      t1.tilled = false;
      t1.ground = 'water';
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(0);

      const well = zone.props.find((p) => p.kind === 'stone_well');
      if (well) {
        world.player.x = well.x;
        world.player.y = Math.max(0, well.y - 1);
        expect(estimateToolActionStaminaCost(world, well.x, well.y, false)).toBe(0);
      }

      world.player.x = 15;
      world.player.y = 15;
      t1.ground = 'grass';
      selectHotbarSlot(world.player, 2);
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(0);
      t1.obstacle = { kind: 'tree', hp: 3 };
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(2);
      t1.obstacle = { kind: 'hardwood', hp: 5 };
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(0);
      world.player.toolTiers.axe = 1;
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(2);

      selectHotbarSlot(world.player, 3);
      delete t1.obstacle;
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(0);
      t1.obstacle = { kind: 'copper_ore', hp: 3 };
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(2);

      delete t1.obstacle;
      t1.placeable = { id: 'chest', colorTag: 'cedar', inventory: [] };
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(2);
      t1.placeable = {
        id: 'chest',
        colorTag: 'cedar',
        inventory: [{ itemId: 'wood', count: 2, quality: 0 }],
      };
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(0);
      t1.placeable = {
        id: 'furnace',
        processing: {
          inputItemId: 'copper_ore',
          inputQuality: 0,
          outputItemId: 'copper_bar',
          outputCount: 1,
          readyAtTotalMinutes: 99999,
        },
      };
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(0);

      delete t1.placeable;
      t1.tilled = true;
      delete t1.crop;
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(2);
      t1.crop = { id: 'turnip', growthDays: 0, harvestable: false, regrowCountdown: 0 };
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(0);

      selectHotbarSlot(world.player, 4);
      t1.obstacle = { kind: 'weed', hp: 1 };
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(0);
      selectHotbarSlot(world.player, 5);
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(0);
      selectHotbarSlot(world.player, 6);
      expect(estimateToolActionStaminaCost(world, 16, 15, false)).toBe(0);
    });
  });

  describe('two-step exhaustion safety guard (src/game/staminaGuard.ts)', () => {
    it('allows non-fatal swings and 0-cost actions without arming override', () => {
      const state = createExhaustionGuardState();
      expect(
        evaluateExhaustionGuard({
          currentStamina: 4,
          actionStaminaCost: 2,
          isRepeat: false,
          nowMs: 1000,
          state,
        }),
      ).toEqual({ allow: true, blockedByGuard: false, stopHoldRepeat: false });
      expect(state).toEqual({ overrideUntilMs: 0, lastBlockedMs: 0 });

      expect(
        evaluateExhaustionGuard({
          currentStamina: 0,
          actionStaminaCost: 0,
          isRepeat: false,
          nowMs: 1200,
          state,
        }),
      ).toEqual({ allow: true, blockedByGuard: false, stopHoldRepeat: false });

      expect(
        evaluateExhaustionGuard({
          currentStamina: 1,
          actionStaminaCost: 0,
          isRepeat: true,
          nowMs: 1300,
          state,
        }),
      ).toEqual({ allow: true, blockedByGuard: false, stopHoldRepeat: false });
    });

    it('blocks first fatal click, allows second click within 4s, re-blocks after 4s, and always halts hold-repeat', () => {
      const state = createExhaustionGuardState();

      const first = evaluateExhaustionGuard({
        currentStamina: 2,
        actionStaminaCost: 2,
        isRepeat: false,
        nowMs: 1000,
        state,
      });
      expect(first).toEqual({ allow: false, blockedByGuard: true, stopHoldRepeat: true });
      expect(state.overrideUntilMs).toBe(5000);
      expect(state.lastBlockedMs).toBe(1000);

      const repeatWhileArmed = evaluateExhaustionGuard({
        currentStamina: 2,
        actionStaminaCost: 2,
        isRepeat: true,
        nowMs: 1500,
        state,
      });
      expect(repeatWhileArmed).toEqual({ allow: false, blockedByGuard: true, stopHoldRepeat: true });
      expect(state.overrideUntilMs).toBe(5500);

      const confirmed = evaluateExhaustionGuard({
        currentStamina: 2,
        actionStaminaCost: 2,
        isRepeat: false,
        nowMs: 4000,
        state,
      });
      expect(confirmed).toEqual({ allow: true, blockedByGuard: false, stopHoldRepeat: true });
      expect(state.overrideUntilMs).toBe(0);

      const expired = evaluateExhaustionGuard({
        currentStamina: 2,
        actionStaminaCost: 2,
        isRepeat: false,
        nowMs: 6000,
        state,
      });
      expect(expired).toEqual({ allow: false, blockedByGuard: true, stopHoldRepeat: true });
      expect(state.overrideUntilMs).toBe(10000);

      const pastWindow = evaluateExhaustionGuard({
        currentStamina: 1,
        actionStaminaCost: 2,
        isRepeat: false,
        nowMs: 10001,
        state,
      });
      expect(pastWindow).toEqual({ allow: false, blockedByGuard: true, stopHoldRepeat: true });
      expect(state.overrideUntilMs).toBe(14001);

      resetExhaustionGuard(state);
      expect(state).toEqual({ overrideUntilMs: 0, lastBlockedMs: 0 });
    });
  });

  describe('FoleySynth fatigue cues & JuiceFX sweat particles', () => {
    it('safely tracks lastPlayedSound when headless or suspended and synthesizes cues when running', async () => {
      const headlessEngine = new AudioEngine({ contextFactory: () => null });
      const headlessFoley = new FoleySynth(headlessEngine);
      headlessFoley.playStaminaLowWarn();
      expect(headlessFoley.getLastPlayedSound()).toBe('stamina_low_warn');
      headlessFoley.playStaminaCriticalWarn();
      expect(headlessFoley.getLastPlayedSound()).toBe('stamina_critical_warn');
      headlessEngine.dispose();

      const suspendedMock = createMockAudioContext('suspended');
      const suspendedEngine = new AudioEngine({
        contextFactory: () => suspendedMock.ctx as unknown as AudioContext,
      });
      await suspendedEngine.unlock();
      const suspendedFoley = new FoleySynth(suspendedEngine);
      suspendedFoley.playStaminaLowWarn();
      expect(suspendedFoley.getLastPlayedSound()).toBe('stamina_low_warn');
      suspendedFoley.playStaminaCriticalWarn();
      expect(suspendedFoley.getLastPlayedSound()).toBe('stamina_critical_warn');
      expect(suspendedMock.createdOscillators).toHaveLength(0);
      suspendedEngine.dispose();

      const runningMock = createMockAudioContext('running');
      const runningEngine = new AudioEngine({
        contextFactory: () => runningMock.ctx as unknown as AudioContext,
      });
      await runningEngine.unlock();
      const runningFoley = new FoleySynth(runningEngine);

      runningFoley.playStaminaLowWarn();
      expect(runningFoley.getLastPlayedSound()).toBe('stamina_low_warn');
      const oscAfterLow = runningMock.createdOscillators.length;
      expect(oscAfterLow).toBeGreaterThanOrEqual(2);

      runningFoley.playStaminaCriticalWarn();
      expect(runningFoley.getLastPlayedSound()).toBe('stamina_critical_warn');
      expect(runningMock.createdOscillators.length).toBeGreaterThan(oscAfterLow);

      runningEngine.dispose();
    });

    it('emits 6 fatigue sweat droplet particles in JuiceFX with zero draw-call growth', () => {
      const fx = new JuiceFX();
      const initialMeshCount = fx.group.children.length;

      fx.spawnFatigueSweat(16.5, 0, 15.5);
      expect(fx.getActiveParticleCount()).toBe(6);
      expect(fx.group.children.length).toBe(initialMeshCount);

      for (let i = 0; i < 60; i += 1) {
        fx.update(1 / 60, 16.5, 0, 15.5);
      }
      expect(fx.getActiveParticleCount()).toBe(0);
      fx.dispose();
    });
  });

  describe('HUD SSR states, fatigue vignette, edible hints, toast tones & i18n keys', () => {
    it('renders normal, low, and critical stamina HUD states with/without edible items and modal hiding', () => {
      vi.spyOn(gameStore, 'getInitialState').mockImplementation(() => gameStore.getState());
      const noEdibleHotbar = createStarterInventory().slice(0, 9);
      const withEdibleHotbar = createStarterInventory().slice(0, 9);
      withEdibleHotbar[7] = { itemId: 'turnip', count: 3, quality: 0 };

      gameStore.setState({
        locale: 'zh-CN',
        stamina: 80,
        maxStamina: 100,
        hotbar: withEdibleHotbar,
        staminaGuardPulse: 2,
      });
      const normalHtml = renderToStaticMarkup(createElement(HUD));
      expect(normalHtml).toContain('data-stamina-tier="normal"');
      expect(normalHtml).toContain('glimmer-stamina-fill is-high');
      expect(normalHtml).not.toContain('is-guard-shake');
      expect(normalHtml).not.toContain('stamina-fatigue-vignette');
      expect(normalHtml).not.toContain('stamina-warning-chip');
      expect(normalHtml).not.toContain('is-edible-hint');

      gameStore.setState({
        stamina: 22,
        maxStamina: 100,
        hotbar: withEdibleHotbar,
      });
      const lowHtml = renderToStaticMarkup(createElement(HUD));
      expect(lowHtml).toContain('data-stamina-tier="low"');
      expect(lowHtml).toContain('glimmer-stamina-fill is-low');
      expect(lowHtml).toContain('glimmer-stamina-frame is-low');
      expect(lowHtml).toContain('is-edible-hint');
      expect(lowHtml).not.toContain('stamina-fatigue-vignette');
      expect(lowHtml).not.toContain('stamina-warning-chip');

      gameStore.setState({
        stamina: 8,
        maxStamina: 100,
        hotbar: withEdibleHotbar,
        staminaGuardPulse: 1,
      });
      const criticalWithFoodZh = renderToStaticMarkup(createElement(HUD));
      expect(criticalWithFoodZh).toContain('data-stamina-tier="critical"');
      expect(criticalWithFoodZh).toContain('glimmer-stamina-fill is-critical');
      expect(criticalWithFoodZh).toContain('glimmer-stamina-frame is-critical is-guard-shake');
      expect(criticalWithFoodZh).toContain('data-testid="stamina-fatigue-vignette"');
      expect(criticalWithFoodZh).toContain('data-testid="stamina-warning-chip"');
      expect(criticalWithFoodZh).toContain(t('zh-CN', 'hud.staminaCritical'));
      expect(criticalWithFoodZh).toContain('按 8 吃白萝卜');
      expect(criticalWithFoodZh).toContain('is-edible-hint');

      gameStore.setState({
        locale: 'en',
        stamina: 8,
        maxStamina: 100,
        hotbar: withEdibleHotbar,
      });
      const criticalWithFoodEn = renderToStaticMarkup(createElement(HUD));
      expect(criticalWithFoodEn).toContain(t('en', 'hud.staminaCritical'));
      expect(criticalWithFoodEn).toContain('Key 8: Turnip');

      gameStore.setState({
        locale: 'en',
        stamina: 8,
        maxStamina: 100,
        hotbar: noEdibleHotbar,
      });
      const criticalNoFoodEn = renderToStaticMarkup(createElement(HUD));
      expect(criticalNoFoodEn).toContain('data-testid="stamina-warning-chip"');
      expect(criticalNoFoodEn).toContain(t('en', 'hud.staminaRestHint'));
      expect(criticalNoFoodEn).not.toContain('is-edible-hint');

      gameStore.setState({ journalOpen: true });
      const modalOpenHtml = renderToStaticMarkup(createElement(HUD));
      expect(modalOpenHtml).not.toContain('stamina-fatigue-vignette');
      expect(modalOpenHtml).not.toContain('stamina-warning-chip');
    });

    it('applies warn and danger classes to toast pills and exposes bilingual stamina strings', () => {
      vi.spyOn(gameStore, 'getInitialState').mockImplementation(() => gameStore.getState());
      gameStore.setState({
        toast: { id: 1, messageKey: 'toasts.lowStaminaWarn', tone: 'warn' },
      });
      const warnHtml = renderToStaticMarkup(createElement(HUD));
      expect(warnHtml).toContain('glimmer-toast-pill is-warn');
      expect(warnHtml).toContain(DICTIONARIES['zh-CN'].toasts.lowStaminaWarn);

      gameStore.setState({
        locale: 'en',
        toast: { id: 2, messageKey: 'toasts.staminaExhaustionGuard', tone: 'danger' },
      });
      const dangerHtml = renderToStaticMarkup(createElement(HUD));
      expect(dangerHtml).toContain('glimmer-toast-pill is-danger');
      expect(dangerHtml).toContain(DICTIONARIES.en.toasts.staminaExhaustionGuard);
    });
  });
});

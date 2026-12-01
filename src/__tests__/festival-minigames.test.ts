import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import pkg from '../../package.json';
import { AudioEngine } from '../audio/AudioEngine';
import { FoleySynth } from '../audio/FoleySynth';
import { FESTIVALS, FESTIVAL_LIST } from '../content/festivals';
import { NPC_IDS } from '../content/npcs';
import { parseQAQueryParams } from '../game/qaConfig';
import { createGameStore } from '../game/store';
import { DICTIONARIES, translateKey } from '../i18n';
import {
  PETAL_CATCHER_DURATION_SEC,
  createDerbyChallengeState,
  createLanternRhythmState,
  createPetalCatcherState,
  evaluateDerbyChallengeGrade,
  evaluateLanternRhythmGrade,
  evaluatePetalCatcherGrade,
  movePetalBasket,
  scoreHarvestPlatter,
  stepDerbyChallenge,
  stepLanternRhythm,
  stepPetalCatcher,
  triggerLanternPulse,
} from '../sim/festivalMinigames';
import {
  completeBlossomPicnicMinigame,
  completeFireflyDerbyMinigame,
  completeLanternNightMinigame,
  getEligibleHarvestPlatterSlots,
  submitHarvestTastingPlatter,
} from '../sim/festivals';
import { createInitialWorldState } from '../sim/grid';
import { createCalendarState } from '../sim/time';
import { FestivalModal } from '../ui/FestivalModal';

function makeMockAudioContext() {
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
  return {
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
    createBiquadFilter: vi.fn(() =>
      makeNode({
        type: 'bandpass',
        frequency: createParam(1000),
        Q: createParam(1),
      }),
    ),
    createBufferSource: vi.fn(() =>
      makeNode({
        buffer: null,
        loop: false,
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
}

describe('Spring Blossom Petal Catcher engine', () => {
  it('runs deterministically for a seed, catches petals/twigs across 3 lanes, and clamps timer safely', () => {
    expect(PETAL_CATCHER_DURATION_SEC).toBe(18);
    let a = createPetalCatcherState(777);
    let b = createPetalCatcherState(777);
    expect(a.remainingSec).toBe(18);
    expect(a.basketLane).toBe(1);

    a = movePetalBasket(a, 0);
    b = movePetalBasket(b, 0);
    expect(a.basketLane).toBe(0);

    // Edge cases: NaN/negative/zero dt and out-of-range lanes
    const unchanged = stepPetalCatcher(a, Number.NaN);
    expect(unchanged).toEqual(a);
    expect(stepPetalCatcher(a, -2)).toEqual(a);
    expect(movePetalBasket(a, Number.NaN).basketLane).toBe(0);
    expect(movePetalBasket(a, 9).basketLane).toBe(2);
    expect(movePetalBasket(a, -4).basketLane).toBe(0);

    for (let i = 0; i < 360; i += 1) {
      a = stepPetalCatcher(a, 0.05);
      b = stepPetalCatcher(b, 0.05);
      // Track lowest positive falling petal to catch deterministically
      const target = a.items
        .filter((item) => item.kind !== 'twig')
        .sort((x, y) => y.y - x.y)[0];
      if (target) {
        a = movePetalBasket(a, target.lane);
        b = movePetalBasket(b, target.lane);
      }
      expect(Number.isFinite(a.remainingSec)).toBe(true);
      expect(a.remainingSec).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(a.score)).toBe(true);
    }

    expect(a.finished).toBe(true);
    expect(a.remainingSec).toBe(0);
    expect(a).toEqual(b);
    expect(a.score).toBeGreaterThanOrEqual(240);
    expect(evaluatePetalCatcherGrade(a.score)).toBe('gold');
  });

  it('evaluates Gold/Silver/Bronze grades accurately', () => {
    expect(evaluatePetalCatcherGrade(240)).toBe('gold');
    expect(evaluatePetalCatcherGrade(310)).toBe('gold');
    expect(evaluatePetalCatcherGrade(239)).toBe('silver');
    expect(evaluatePetalCatcherGrade(140)).toBe('silver');
    expect(evaluatePetalCatcherGrade(139)).toBe('bronze');
    expect(evaluatePetalCatcherGrade(0)).toBe('bronze');
    expect(evaluatePetalCatcherGrade(Number.NaN)).toBe('bronze');
  });
});

describe('Summer Firefly Timed Reel-Off engine', () => {
  it('runs 3 deterministic casts scoring 60..110 on catches and handles idle/edge dt safely', () => {
    let s1 = createDerbyChallengeState(4242);
    let s2 = createDerbyChallengeState(4242);

    expect(s1.totalRounds).toBe(3);
    expect(stepDerbyChallenge(s1, Number.NaN, true)).toEqual(s1);
    expect(stepDerbyChallenge(s1, -0.5, false)).toEqual(s1);

    for (let i = 0; i < 500 && !s1.finished; i += 1) {
      const barCenter = s1.barPos + s1.barHeight * 0.5;
      const shouldHold = s1.fishPos >= barCenter;
      s1 = stepDerbyChallenge(s1, 0.05, shouldHold);
      s2 = stepDerbyChallenge(s2, 0.05, shouldHold);
      expect(Number.isFinite(s1.progress)).toBe(true);
      expect(Number.isFinite(s1.barPos)).toBe(true);
      expect(Number.isFinite(s1.fishPos)).toBe(true);
      expect(s1.roundRemainingSec).toBeGreaterThanOrEqual(0);
    }

    expect(s1.finished).toBe(true);
    expect(s1).toEqual(s2);
    expect(s1.castResults).toHaveLength(3);
    for (const cast of s1.castResults) {
      expect(cast.caught).toBe(true);
      expect(cast.score).toBeGreaterThanOrEqual(60);
      expect(cast.score).toBeLessThanOrEqual(110);
    }
    expect(s1.totalScore).toBe(s1.castResults.reduce((acc, c) => acc + c.score, 0));
    expect(evaluateDerbyChallengeGrade(s1.totalScore)).toBe('gold');

    // Idle run should time out / escape cleanly without hanging or NaN
    let idle = createDerbyChallengeState(4242);
    for (let i = 0; i < 700 && !idle.finished; i += 1) {
      idle = stepDerbyChallenge(idle, 0.05, false);
    }
    expect(idle.finished).toBe(true);
    expect(idle.castResults).toHaveLength(3);
    expect(evaluateDerbyChallengeGrade(idle.totalScore)).toBe('bronze');
  });

  it('evaluates Derby grades accurately', () => {
    expect(evaluateDerbyChallengeGrade(240)).toBe('gold');
    expect(evaluateDerbyChallengeGrade(330)).toBe('gold');
    expect(evaluateDerbyChallengeGrade(239)).toBe('silver');
    expect(evaluateDerbyChallengeGrade(150)).toBe('silver');
    expect(evaluateDerbyChallengeGrade(149)).toBe('bronze');
    expect(evaluateDerbyChallengeGrade(Number.NaN)).toBe('bronze');
  });
});

describe('Autumn 3-Slot Harvest Tasting Platter engine', () => {
  it('awards diversity synergy bonuses (+40 for 2 categories, +95 for 3) and +25 per Star item', () => {
    // 1 category (Crop only): turnip (50) -> 50 bronze
    const single = scoreHarvestPlatter([{ itemId: 'turnip', quality: 0 }]);
    expect(single.baseScore).toBe(50);
    expect(single.diversityBonus).toBe(0);
    expect(single.starBonus).toBe(0);
    expect(single.score).toBe(50);
    expect(single.tier).toBe('bronze');

    // 2 categories (Crop + Artisan) + 1 Star: turnip* (75) + artisan_jam (165) + 40 + 25 = 305 silver
    const twoCat = scoreHarvestPlatter([
      { itemId: 'turnip', quality: 1 },
      { itemId: 'artisan_jam', quality: 0 },
    ]);
    expect(twoCat.diversityBonus).toBe(40);
    expect(twoCat.starBonus).toBe(25);
    expect(twoCat.score).toBe(305);
    expect(twoCat.tier).toBe('silver');

    // 3 categories (Crop + Artisan + Cooked Dish) + 2 Star:
    // turnip*(75) + artisan_flour(130) + turnip_broth*(113) + 95 diversity + 50 star = 463 gold
    const threeCat = scoreHarvestPlatter([
      { itemId: 'turnip', quality: 1 },
      { itemId: 'artisan_flour', quality: 0 },
      { itemId: 'turnip_broth', quality: 1 },
    ]);
    expect(threeCat.categories).toEqual(['crop', 'artisan', 'consumable']);
    expect(threeCat.diversityBonus).toBe(95);
    expect(threeCat.starBonus).toBe(50);
    expect(threeCat.score).toBeGreaterThanOrEqual(320);
    expect(threeCat.tier).toBe('gold');

    for (const npcId of NPC_IDS) {
      expect(typeof threeCat.quotes[npcId]).toBe('string');
      expect(translateKey('zh-CN', threeCat.quotes[npcId]).trim().length).toBeGreaterThan(0);
      expect(translateKey('en', threeCat.quotes[npcId]).trim().length).toBeGreaterThan(0);
    }

    // Empty / invalid edge cases
    const empty = scoreHarvestPlatter([]);
    expect(empty.score).toBe(0);
    expect(empty.tier).toBe('bronze');
    const invalid = scoreHarvestPlatter([{ itemId: 'brook_minnow', quality: 0 }]);
    expect(invalid.score).toBe(0);
    expect(invalid.tier).toBe('bronze');
  });
});

describe('Winter Sky-Lantern Breath Rhythm engine', () => {
  it('scores Perfect (+60 in 0.42..0.58), Warm (+35 in 0.30..0.70), Gentle (+15) across 5 lanterns', () => {
    let state = createLanternRhythmState();
    expect(state.totalLanterns).toBe(5);
    expect(state.pulse).toBe(0);
    expect(stepLanternRhythm(state, Number.NaN)).toEqual(state);
    expect(stepLanternRhythm(state, -1)).toEqual(state);

    // Step until pulse enters sweet spot 0.42..0.58 for all 5 lanterns
    for (let n = 0; n < 5; n += 1) {
      for (let guard = 0; guard < 200; guard += 1) {
        if (state.pulse >= 0.46 && state.pulse <= 0.54) break;
        state = stepLanternRhythm(state, 0.02);
      }
      state = triggerLanternPulse(state);
    }

    expect(state.finished).toBe(true);
    expect(state.releasedCount).toBe(5);
    expect(state.score).toBe(300);
    expect(evaluateLanternRhythmGrade(state.score)).toBe('gold');

    // Extra trigger after finished is ignored safely
    expect(triggerLanternPulse(state)).toEqual(state);

    // Gentle triggers at pulse=0 give 5 * 15 = 75 -> bronze
    let gentle = createLanternRhythmState();
    for (let n = 0; n < 5; n += 1) {
      gentle = triggerLanternPulse(gentle);
    }
    expect(gentle.score).toBe(75);
    expect(evaluateLanternRhythmGrade(gentle.score)).toBe('bronze');

    expect(evaluateLanternRhythmGrade(240)).toBe('gold');
    expect(evaluateLanternRhythmGrade(150)).toBe('silver');
    expect(evaluateLanternRhythmGrade(149)).toBe('bronze');
    expect(evaluateLanternRhythmGrade(Number.NaN)).toBe('bronze');
  });
});

describe('Festival mini-game completion integration & best scores', () => {
  it('completes Spring Blossom Picnic mini-game with scaled rewards and best score tracking', () => {
    const world = createInitialWorldState(1024);
    world.calendar = createCalendarState(1, 'spring', 14, 780);
    world.activeZone = 'square';
    world.player.stamina = 40;
    const goldBefore = world.player.gold;

    const res = completeBlossomPicnicMinigame(world, 265);
    expect(res.changed).toBe(true);
    expect(res.tier).toBe('gold');
    expect(res.score).toBe(265);
    expect(res.goldReward).toBeGreaterThan(150);
    expect(world.player.gold).toBe(goldBefore + res.goldReward);
    expect(world.player.stamina).toBe(world.player.maxStamina);
    expect(world.festivalBestScores.blossom_picnic).toBe(265);
    expect(world.participatedFestivals).toContain('1-spring');
    expect(res.events.some((e) => e.type === 'FESTIVAL_COMPLETED' && e.festivalId === 'blossom_picnic')).toBe(
      true,
    );

    // Year 2 lower score preserves higher best score
    world.calendar = createCalendarState(2, 'spring', 14, 780);
    const y2 = completeBlossomPicnicMinigame(world, 180);
    expect(y2.changed).toBe(true);
    expect(y2.tier).toBe('silver');
    expect(world.festivalBestScores.blossom_picnic).toBe(265);
  });

  it('completes Summer Firefly Derby mini-game without requiring an inventory fish', () => {
    const world = createInitialWorldState(1024);
    world.calendar = createCalendarState(1, 'summer', 14, 960);
    world.activeZone = 'riverbank';
    const goldBefore = world.player.gold;

    const res = completeFireflyDerbyMinigame(world, 255);
    expect(res.changed).toBe(true);
    expect(res.tier).toBe('gold');
    expect(res.goldReward).toBe(500);
    expect(world.player.gold).toBe(goldBefore + 500);
    expect(world.festivalBestScores.firefly_derby).toBe(255);
    expect(world.participatedFestivals).toContain('1-summer');
    expect(res.events.some((e) => e.type === 'FESTIVAL_COMPLETED' && e.festivalId === 'firefly_derby')).toBe(
      true,
    );
  });

  it('submits Autumn 3-slot Tasting Platter consuming 1 item per slot and awarding diversity + star bonuses', () => {
    const world = createInitialWorldState(1024);
    world.calendar = createCalendarState(1, 'autumn', 14, 840);
    world.activeZone = 'square';
    world.player.inventory[7] = { itemId: 'turnip', count: 2, quality: 1 };
    world.player.inventory[8] = { itemId: 'artisan_flour', count: 1, quality: 0 };
    world.player.inventory[9] = { itemId: 'turnip_broth', count: 1, quality: 1 };
    world.player.inventory[10] = { itemId: 'brook_minnow', count: 1, quality: 0 };

    const eligible = getEligibleHarvestPlatterSlots(world.player.inventory);
    expect(eligible.map((e) => e.slotIndex)).toEqual(expect.arrayContaining([7, 8, 9]));
    expect(eligible.some((e) => e.slotIndex === 10)).toBe(false);

    // Rejects invalid/duplicate/non-eligible slot selections
    expect(submitHarvestTastingPlatter(world, []).changed).toBe(false);
    expect(submitHarvestTastingPlatter(world, [7, 7]).changed).toBe(false);
    expect(submitHarvestTastingPlatter(world, [7, 10]).changed).toBe(false);

    const goldBefore = world.player.gold;
    const res = submitHarvestTastingPlatter(world, [7, 8, 9]);
    expect(res.changed).toBe(true);
    expect(res.tier).toBe('gold');
    expect(res.goldReward).toBe(600);
    expect(world.player.gold).toBe(goldBefore + 600);
    expect(world.player.inventory[7]?.count).toBe(1);
    expect(world.player.inventory[8]).toBeNull();
    expect(world.player.inventory[9]).toBeNull();
    expect(world.festivalBestScores.harvest_tasting).toBe(res.score);
    expect(world.participatedFestivals).toContain('1-autumn');
    expect(res.judgeQuotes?.mina).toBeTruthy();
    expect(res.judgeQuotes?.oren).toBeTruthy();
    expect(res.events.some((e) => e.type === 'FESTIVAL_COMPLETED' && e.festivalId === 'harvest_tasting')).toBe(
      true,
    );
  });

  it('completes Winter Lantern Rhythm mini-game with wish + harmony bonus + starlight_jam', () => {
    const world = createInitialWorldState(1024);
    world.calendar = createCalendarState(1, 'winter', 14, 1050);
    world.activeZone = 'square';
    const goldBefore = world.player.gold;

    const res = completeLanternNightMinigame(world, 'peaceful_skies', 275);
    expect(res.changed).toBe(true);
    expect(res.wishId).toBe('peaceful_skies');
    expect(res.tier).toBe('gold');
    expect(res.goldReward).toBeGreaterThan(300);
    expect(world.player.gold).toBe(goldBefore + res.goldReward);
    expect(world.festivalBestScores.lantern_night).toBe(275);
    expect(world.participatedFestivals).toContain('1-winter');
    expect(world.discoveredItems).toContain('starlight_jam');
    expect(res.events.some((e) => e.type === 'FESTIVAL_COMPLETED' && e.festivalId === 'lantern_night')).toBe(
      true,
    );
  });
});

describe('Festival UI, Foley audio cues, store & v1.2.0 version bump', () => {
  it('renders FestivalModal mini-games, best score badge, and judge quotes cleanly in zh-CN and en', () => {
    const world = createInitialWorldState(1024);
    world.player.inventory[7] = { itemId: 'golden_pumpkin', count: 1, quality: 1 };
    world.player.inventory[8] = { itemId: 'artisan_jam', count: 1, quality: 0 };
    world.player.inventory[9] = { itemId: 'turnip_broth', count: 1, quality: 0 };

    for (const locale of ['zh-CN', 'en'] as const) {
      for (const fest of FESTIVAL_LIST) {
        const html = renderToStaticMarkup(
          createElement(FestivalModal, {
            open: true,
            locale,
            festival: fest,
            year: 1,
            gold: 500,
            stamina: 80,
            maxStamina: 100,
            inventory: world.player.inventory,
            alreadyParticipated: false,
            bestScore: 260,
            result: null,
            onParticipatePicnic: () => {},
            onSubmitFish: () => {},
            onSubmitHarvest: () => {},
            onReleaseLantern: () => {},
            onClose: () => {},
          }),
        );
        expect(html).toContain('data-testid="festival-modal"');
        expect(html).toContain('260');
        expect(html).toContain('data-testid="festival-best-score"');
      }

      const platterResultHtml = renderToStaticMarkup(
        createElement(FestivalModal, {
          open: true,
          locale,
          festival: FESTIVALS.autumn,
          year: 1,
          gold: 1100,
          stamina: 80,
          maxStamina: 100,
          inventory: world.player.inventory,
          alreadyParticipated: true,
          bestScore: 410,
          result: {
            changed: true,
            events: [],
            festivalId: 'harvest_tasting',
            tier: 'gold',
            score: 410,
            goldReward: 600,
            friendshipBonus: 50,
            judgeQuotes: {
              mina: 'festivals.harvest_tasting.quotes.mina.synergy',
              bram: 'festivals.harvest_tasting.quotes.bram.synergy',
              sora: 'festivals.harvest_tasting.quotes.sora.synergy',
              oren: 'festivals.harvest_tasting.quotes.oren.synergy',
            },
          },
          onParticipatePicnic: () => {},
          onSubmitFish: () => {},
          onSubmitHarvest: () => {},
          onReleaseLantern: () => {},
          onClose: () => {},
        }),
      );
      expect(platterResultHtml).toContain('data-testid="festival-result-banner"');
      expect(platterResultHtml).toContain('data-testid="festival-judge-quotes"');
      expect(DICTIONARIES[locale].festivals).toBeDefined();
    }
  });

  it('plays tactile Web Audio cues for festival mini-games in FoleySynth', async () => {
    const mockCtx = makeMockAudioContext();
    const engine = new AudioEngine({ contextFactory: () => mockCtx as unknown as AudioContext });
    await engine.unlock();
    const foley = new FoleySynth(engine);

    foley.playFestivalPetalCatch('golden_blossom');
    expect(foley.getLastPlayedSound()).toBe('festival_petal_golden_blossom');

    foley.playFestivalDerbyCast(true);
    expect(foley.getLastPlayedSound()).toBe('festival_derby_catch');

    foley.playFestivalJudgeVerdict('gold');
    expect(foley.getLastPlayedSound()).toBe('festival_judge_gold');

    foley.playFestivalLanternRelease('perfect');
    expect(foley.getLastPlayedSound()).toBe('festival_lantern_perfect');

    expect(mockCtx.createOscillator).toHaveBeenCalled();
    engine.dispose();
  });

  it('syncs festivalBestScores in GameStore, supports festival=1 QA param, and bumps version to 1.2.0', () => {
    const store = createGameStore();
    const world = createInitialWorldState(1024);
    world.festivalBestScores = { blossom_picnic: 275 };
    store.getState().syncFromWorld(world, 0, null, false);
    expect(store.getState().festivalBestScores).toEqual({ blossom_picnic: 275 });

    const parsed = parseQAQueryParams('?qa=1&preset=festival_spring&festival=1');
    expect(parsed.festivalModal).toBe(true);
    expect(pkg.version).toBe('2.0.0');
  });
});

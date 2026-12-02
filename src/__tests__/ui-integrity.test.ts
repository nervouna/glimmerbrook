import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SaveSlotSummary } from '../game/Persistence';
import { createGameStore, gameStore } from '../game/store';
import { DICTIONARIES, t } from '../i18n';
import { createStarterInventory } from '../sim/inventory';
import { createInitialShrineOfferingsState } from '../sim/state';
import {
  EARLY_SLEEP_CONFIRM_CUTOFF_MINUTE,
  shouldConfirmBedSleep as simShouldConfirmBedSleep,
} from '../sim/time';
import {
  EARLY_SLEEP_CONFIRM_CUTOFF_MINUTE as UI_EARLY_SLEEP_CONFIRM_CUTOFF_MINUTE,
  getPauseAudioLabelKey,
  getRestorationStageBadge,
  hasAnyValidSave,
  isTitleLoadButtonDisabled,
  shouldConfirmBedSleep,
  shouldShowOnboardingPill,
} from '../ui/uiHelpers';
import { HUD } from '../ui/HUD';

interface NodeFsSubset {
  readFileSync: (path: URL, encoding: 'utf8') => string;
}

async function loadNodeFs(): Promise<NodeFsSubset> {
  const spec = `${'node:'}fs`;
  return (await import(/* @vite-ignore */ spec)) as NodeFsSubset;
}

function extractCssRuleBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  return match?.[1] ?? '';
}

describe('M8-C UI/UX integrity', () => {
  describe('daytime bed sleep confirmation', () => {
    it('requests confirmation before 18:00 (minuteOfDay < 1080) and sleeps directly at or after 18:00', () => {
      expect(shouldConfirmBedSleep(360)).toBe(true);
      expect(shouldConfirmBedSleep(769)).toBe(true);
      expect(shouldConfirmBedSleep(1079)).toBe(true);

      expect(shouldConfirmBedSleep(1080)).toBe(false);
      expect(shouldConfirmBedSleep(1140)).toBe(false);
      expect(shouldConfirmBedSleep(1439)).toBe(false);
    });

    it('initializes sleepConfirmOpen as false and toggles via store setter', () => {
      const store = createGameStore();
      expect(store.getState().sleepConfirmOpen).toBe(false);
      store.getState().setSleepConfirmOpen(true);
      expect(store.getState().sleepConfirmOpen).toBe(true);
      store.getState().setSleepConfirmOpen(false);
      expect(store.getState().sleepConfirmOpen).toBe(false);
    });
  });

  describe('restoration badge logic', () => {
    it('returns neutral in_progress for active Stages 1-3 when materials or gold are missing', () => {
      const emptyInv = createStarterInventory();
      const offerings = createInitialShrineOfferingsState();

      const stage1Unmet = getRestorationStageBadge({
        stage: 1,
        restorationStage: 0,
        gold: 150,
        inventory: emptyInv,
        shrineOfferings: offerings,
      });
      expect(stage1Unmet).toEqual({
        status: 'in_progress',
        className: 'glimmer-tag-neutral',
        labelKey: 'restoration.inProgressBadge',
      });

      const stage2Unmet = getRestorationStageBadge({
        stage: 2,
        restorationStage: 1,
        gold: 0,
        inventory: emptyInv,
        shrineOfferings: offerings,
      });
      expect(stage2Unmet.status).toBe('in_progress');
      expect(stage2Unmet.className).toBe('glimmer-tag-neutral');

      const stage3Unmet = getRestorationStageBadge({
        stage: 3,
        restorationStage: 2,
        gold: 200,
        inventory: emptyInv,
        shrineOfferings: offerings,
      });
      expect(stage3Unmet.status).toBe('in_progress');
      expect(stage3Unmet.className).toBe('glimmer-tag-neutral');
    });

    it('returns green ready_to_build for active Stages 1-3 only when all materials and gold are met', () => {
      const offerings = createInitialShrineOfferingsState();
      const inv1 = createStarterInventory();
      inv1[10] = { itemId: 'wood', count: 35, quality: 0 };
      inv1[11] = { itemId: 'stone', count: 25, quality: 0 };

      const stage1Ready = getRestorationStageBadge({
        stage: 1,
        restorationStage: 0,
        gold: 400,
        inventory: inv1,
        shrineOfferings: offerings,
      });
      expect(stage1Ready).toEqual({
        status: 'ready_to_build',
        className: 'glimmer-tag-active',
        labelKey: 'restoration.activeBadge',
      });

      const inv2 = createStarterInventory();
      inv2[10] = { itemId: 'wood', count: 50, quality: 0 };
      inv2[11] = { itemId: 'stone', count: 25, quality: 0 };
      inv2[12] = { itemId: 'copper_bar', count: 5, quality: 0 };

      const stage2Ready = getRestorationStageBadge({
        stage: 2,
        restorationStage: 1,
        gold: 800,
        inventory: inv2,
        shrineOfferings: offerings,
      });
      expect(stage2Ready.status).toBe('ready_to_build');
      expect(stage2Ready.className).toBe('glimmer-tag-active');

      const inv3 = createStarterInventory();
      inv3[10] = { itemId: 'wood', count: 60, quality: 0 };
      inv3[11] = { itemId: 'stone', count: 30, quality: 0 };
      inv3[12] = { itemId: 'copper_bar', count: 6, quality: 0 };
      inv3[13] = { itemId: 'gold_bar', count: 4, quality: 0 };

      const stage3Ready = getRestorationStageBadge({
        stage: 3,
        restorationStage: 2,
        gold: 1500,
        inventory: inv3,
        shrineOfferings: offerings,
      });
      expect(stage3Ready.status).toBe('ready_to_build');
      expect(stage3Ready.className).toBe('glimmer-tag-active');
    });

    it('distinguishes Stage 4 shrine offerings: partial pillars = in_progress, all 4 lit = ready_to_build', () => {
      const inv = createStarterInventory();

      const unlitStage4 = getRestorationStageBadge({
        stage: 4,
        restorationStage: 3,
        gold: 0,
        inventory: inv,
        shrineOfferings: { artisan: true, fish: false, hearth: true, harvest: false },
      });
      expect(unlitStage4).toEqual({
        status: 'in_progress',
        className: 'glimmer-tag-neutral',
        labelKey: 'restoration.inProgressBadge',
      });

      const allLitStage4 = getRestorationStageBadge({
        stage: 4,
        restorationStage: 3,
        gold: 0,
        inventory: inv,
        shrineOfferings: { artisan: true, fish: true, hearth: true, harvest: true },
      });
      expect(allLitStage4).toEqual({
        status: 'ready_to_build',
        className: 'glimmer-tag-active',
        labelKey: 'restoration.activeBadge',
      });

      const completedStage4 = getRestorationStageBadge({
        stage: 4,
        restorationStage: 4,
        gold: 0,
        inventory: inv,
        shrineOfferings: { artisan: true, fish: true, hearth: true, harvest: true },
      });
      expect(completedStage4).toEqual({
        status: 'completed',
        className: 'glimmer-tag-gold',
        labelKey: 'restoration.doneBadge',
      });
    });

    it('marks future stages as locked with neutral badge', () => {
      const inv = createStarterInventory();
      const offerings = createInitialShrineOfferingsState();
      const locked = getRestorationStageBadge({
        stage: 3,
        restorationStage: 0,
        gold: 5000,
        inventory: inv,
        shrineOfferings: offerings,
      });
      expect(locked).toEqual({
        status: 'locked',
        className: 'glimmer-tag-neutral',
        labelKey: 'restoration.lockedBadge',
      });
    });
  });

  describe('onboarding pill visibility', () => {
    it('shows on Spring Day 1 Homestead when not dismissed', () => {
      expect(
        shouldShowOnboardingPill({
          objectiveDismissed: false,
          objectiveStep: 0,
          year: 1,
          season: 'spring',
          day: 1,
          zone: 'homestead',
        }),
      ).toBe(true);
    });

    it('hides completed Day 2+ and non-Day-1 / QA showcase states', () => {
      expect(
        shouldShowOnboardingPill({
          objectiveDismissed: false,
          objectiveStep: 4,
          year: 1,
          season: 'spring',
          day: 2,
          zone: 'homestead',
        }),
      ).toBe(false);

      expect(
        shouldShowOnboardingPill({
          objectiveDismissed: false,
          objectiveStep: 0,
          year: 1,
          season: 'spring',
          day: 2,
          zone: 'homestead',
        }),
      ).toBe(false);

      expect(
        shouldShowOnboardingPill({
          objectiveDismissed: false,
          objectiveStep: 0,
          year: 1,
          season: 'winter',
          day: 14,
          zone: 'square',
        }),
      ).toBe(false);

      expect(
        shouldShowOnboardingPill({
          objectiveDismissed: false,
          objectiveStep: 2,
          year: 1,
          season: 'spring',
          day: 1,
          zone: 'square',
        }),
      ).toBe(false);

      expect(
        shouldShowOnboardingPill({
          objectiveDismissed: false,
          objectiveStep: 1,
          year: 2,
          season: 'spring',
          day: 1,
          zone: 'homestead',
        }),
      ).toBe(false);

      expect(
        shouldShowOnboardingPill({
          objectiveDismissed: true,
          objectiveStep: 0,
          year: 1,
          season: 'spring',
          day: 1,
          zone: 'homestead',
        }),
      ).toBe(false);
    });
  });

  describe('pause audio label copy', () => {
    it('maps unmuted and muted states to unambiguous labels in both zh-CN and en', () => {
      expect(getPauseAudioLabelKey(false)).toBe('pause.audioOnLabel');
      expect(getPauseAudioLabelKey(true)).toBe('pause.audioMutedLabel');

      expect(t('zh-CN', 'pause.audioOnLabel')).toContain('已开启');
      expect(t('zh-CN', 'pause.audioOnLabel')).not.toContain('静音开关');
      expect(t('zh-CN', 'pause.audioMutedLabel')).toContain('已静音');

      expect(t('en', 'pause.audioOnLabel')).toBe('Audio: On');
      expect(t('en', 'pause.audioMutedLabel')).toBe('Audio: Muted');
      expect(DICTIONARIES['zh-CN'].pause.audioOnLabel).not.toBe(
        DICTIONARIES['zh-CN'].pause.audioMutedLabel,
      );
    });
  });

  describe('title load button state', () => {
    it('disables Load Save when all 3 slots are empty or corrupt and enables when any valid save exists', () => {
      const emptySlots: SaveSlotSummary[] = [
        { slotId: 'slot-1', status: 'empty', meta: null },
        { slotId: 'slot-2', status: 'empty', meta: null },
        { slotId: 'slot-3', status: 'empty', meta: null },
      ];
      expect(hasAnyValidSave(emptySlots)).toBe(false);
      expect(isTitleLoadButtonDisabled(emptySlots)).toBe(true);

      const corruptOnlySlots: SaveSlotSummary[] = [
        { slotId: 'slot-1', status: 'corrupt', error: 'corrupt', meta: null },
        { slotId: 'slot-2', status: 'empty', meta: null },
        { slotId: 'slot-3', status: 'empty', meta: null },
      ];
      expect(hasAnyValidSave(corruptOnlySlots)).toBe(false);
      expect(isTitleLoadButtonDisabled(corruptOnlySlots)).toBe(true);

      const populatedSlots: SaveSlotSummary[] = [
        { slotId: 'slot-1', status: 'empty', meta: null },
        {
          slotId: 'slot-2',
          status: 'valid',
          meta: {
            slotId: 'slot-2',
            slotName: 'slot-2',
            savedAtIso: '2026-12-01T10:00:00.000Z',
            year: 1,
            season: 'spring',
            day: 3,
            minuteOfDay: 420,
            gold: 210,
            activeZone: 'homestead',
            isMidDay: false,
          },
        },
        { slotId: 'slot-3', status: 'empty', meta: null },
      ];
      expect(hasAnyValidSave(populatedSlots)).toBe(true);
      expect(isTitleLoadButtonDisabled(populatedSlots)).toBe(false);

      const store = createGameStore();
      expect(store.getState().hasValidSave).toBe(false);
      store.getState().setSaveSlots(populatedSlots, 'slot-2');
      expect(store.getState().hasValidSave).toBe(true);
      store.getState().setSaveSlots(emptySlots);
      expect(store.getState().hasValidSave).toBe(false);
    });
  });

  describe('pointer-events and architecture boundary regressions', () => {
    it('ensures interactive overlay controls and modal backdrops explicitly set pointer-events: auto', async () => {
      const fs = await loadNodeFs();
      const css = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');

      expect(extractCssRuleBlock(css, '.glimmer-modal-backdrop')).toMatch(
        /pointer-events:\s*auto\s*;/,
      );
      expect(extractCssRuleBlock(css, '.glimmer-morning-note')).toMatch(
        /pointer-events:\s*auto\s*;/,
      );
      expect(extractCssRuleBlock(css, '.glimmer-controls-toggle-btn')).toMatch(
        /pointer-events:\s*auto\s*;/,
      );
    });

    it('lifts .glimmer-hud-bottom-left above the hotbar on narrow viewports (max-width: 1180px)', async () => {
      const fs = await loadNodeFs();
      const css = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
      const mediaMatch = css.match(
        /@media\s*\(\s*max-width:\s*1180px\s*\)\s*\{([\s\S]*?\})\s*\}/,
      );
      expect(mediaMatch).not.toBeNull();
      const innerBlock = extractCssRuleBlock(mediaMatch?.[1] ?? '', '.glimmer-hud-bottom-left');
      expect(innerBlock).toMatch(/bottom:\s*88px\s*;/);
      expect(innerBlock).toMatch(/left:\s*16px\s*;/);
    });

    it('keeps src/game free of imports from src/ui and sources sleep cutoff in src/sim/time', async () => {
      expect(EARLY_SLEEP_CONFIRM_CUTOFF_MINUTE).toBe(1080);
      expect(UI_EARLY_SLEEP_CONFIRM_CUTOFF_MINUTE).toBe(EARLY_SLEEP_CONFIRM_CUTOFF_MINUTE);
      expect(simShouldConfirmBedSleep).toBe(shouldConfirmBedSleep);

      const fs = await loadNodeFs();
      const gameFiles = ['GameApp.ts', 'store.ts', 'InputController.ts', 'GamepadController.ts', 'Persistence.ts', 'QAHarness.ts'];
      for (const fileName of gameFiles) {
        const source = fs.readFileSync(new URL(`../game/${fileName}`, import.meta.url), 'utf8');
        expect(source, `${fileName} must not import from ui/`).not.toMatch(
          /from\s+['"][^'"]*\/ui\//,
        );
      }
    });
  });

  describe('M11-B Smithy alignment, accessibility CSS & root attributes', () => {
    it('keeps Smithy header and Valley Commission badges cleanly right-aligned on desktop', async () => {
      const fs = await loadNodeFs();
      const css = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');

      expect(extractCssRuleBlock(css, '.glimmer-shop-keeper')).toMatch(/flex:\s*1\b/);
      expect(extractCssRuleBlock(css, '.glimmer-shop-header-right')).toMatch(/margin-left:\s*auto/);
      expect(extractCssRuleBlock(css, '.glimmer-shop-header-right')).toMatch(/flex-shrink:\s*0/);
      expect(extractCssRuleBlock(css, '.glimmer-shop-item-info')).toMatch(/flex:\s*1\b/);
      expect(extractCssRuleBlock(css, '.glimmer-shop-row-actions')).toMatch(/margin-left:\s*auto/);
      expect(extractCssRuleBlock(css, '.glimmer-shop-row-actions')).toMatch(/flex-shrink:\s*0/);
    });

    it('defines --glimmer-font-scale, high-contrast, and reduced-motion rules in index.css', async () => {
      const fs = await loadNodeFs();
      const css = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');

      expect(css).toContain('--glimmer-font-scale');
      expect(css).toContain('[data-font-scale=\'large\']');
      expect(css).toContain('[data-font-scale=\'xlarge\']');
      expect(css).toContain('[data-high-contrast=\'true\']');
      expect(css).toContain('[data-reduced-motion=\'true\']');
    });
  });

  describe('M13-C HUD default-collapsed controls & compact top-right panel', () => {
    it('collapses bottom-left controls legend by default and compacts top-right HUD without lang toggle or shortcut badges', () => {
      const initial = gameStore.getInitialState();
      expect(initial.hudVisible).toBe(true);
      expect(initial.titleScreenOpen).toBe(false);
      expect(initial.photoModeOpen).toBe(false);

      const html = renderToStaticMarkup(createElement(HUD));

      expect(html).toContain('data-testid="controls-legend-toggle"');
      expect(html).toMatch(/<button[^>]*data-testid="controls-legend-toggle"[^>]*aria-expanded="false"/);
      expect(html).not.toContain('data-testid="controls-legend"');

      expect(html).not.toContain('data-testid="hud-lang-toggle"');

      const actionsMatch = html.match(
        /<div class="glimmer-hud-row glimmer-hud-actions-row">([\s\S]*?)<\/div>/,
      );
      expect(actionsMatch).not.toBeNull();
      const actionsHtml = actionsMatch?.[1] ?? '';

      for (const testId of [
        'hud-mute-btn',
        'hud-journal-btn',
        'hud-map-btn',
        'hud-photo-btn',
        'hud-pause-btn',
      ]) {
        expect(actionsHtml).toContain(`data-testid="${testId}"`);
      }

      expect(actionsHtml).not.toContain('glimmer-kbd-mini');
      expect(actionsHtml).not.toContain('<kbd');
      expect(actionsHtml).not.toContain('<span>N</span>');
      expect(actionsHtml).not.toContain('<span>Tab</span>');
      expect(actionsHtml).not.toContain('<span>M</span>');
      expect(actionsHtml).not.toContain('<span>P</span>');

      const pauseBtnMatch = actionsHtml.match(
        /<button[^>]*data-testid="hud-pause-btn"[^>]*>([\s\S]*?)<\/button>/,
      );
      expect(pauseBtnMatch).not.toBeNull();
      expect(pauseBtnMatch?.[1]).toBe(`<span>${t(initial.locale, 'hud.pauseBtn')}</span>`);
    });
  });
});

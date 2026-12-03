import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, DICTIONARIES, t } from '../i18n';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const key of Object.keys(obj).sort()) {
    const path = prefix ? `${prefix}.${key}` : key;
    const value = obj[key];
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...collectKeys(value as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys;
}

function collectLeaves(obj: Record<string, unknown>, prefix = ''): Array<[string, unknown]> {
  const leaves: Array<[string, unknown]> = [];
  for (const key of Object.keys(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const value = obj[key];
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      leaves.push(...collectLeaves(value as Record<string, unknown>, path));
    } else {
      leaves.push([path, value]);
    }
  }
  return leaves;
}

describe('i18n parity', () => {
  it('uses zh-CN as default locale', () => {
    expect(DEFAULT_LOCALE).toBe('zh-CN');
  });

  it('keeps zh-CN and en dictionaries structurally identical', () => {
    const zhKeys = collectKeys(DICTIONARIES['zh-CN'] as unknown as Record<string, unknown>);
    const enKeys = collectKeys(DICTIONARIES.en as unknown as Record<string, unknown>);
    expect(zhKeys.length).toBeGreaterThan(0);
    expect(zhKeys).toEqual(enKeys);
  });

  it('contains zero empty or whitespace-only strings in either dictionary', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      const leaves = collectLeaves(DICTIONARIES[locale] as unknown as Record<string, unknown>);
      for (const [key, value] of leaves) {
        expect(typeof value, `${locale}.${key} should be a string`).toBe('string');
        expect((value as string).trim().length, `${locale}.${key} should be non-empty`).toBeGreaterThan(
          0,
        );
      }
    }
  });

  it('resolves localized strings via t()', () => {
    expect(t('zh-CN', 'zones.homestead')).toBe('微光农庄');
    expect(t('en', 'zones.homestead')).toBe('Glimmer Homestead');
  });

  it('distinguishes prompts.refillWell from prompts.refillWater and provides all M8-A keys in both locales', () => {
    expect(t('zh-CN', 'prompts.refillWell')).toBe('水井装水');
    expect(t('zh-CN', 'prompts.refillWater')).toBe('水边装水');
    expect(t('en', 'prompts.refillWell')).toBe('Fill at Well');
    expect(t('en', 'prompts.refillWater')).toBe('Fill from Water');
    expect(DICTIONARIES['zh-CN'].prompts.refillWell).not.toBe(
      DICTIONARIES['zh-CN'].prompts.refillWater,
    );
    expect(DICTIONARIES.en.prompts.refillWell).not.toBe(DICTIONARIES.en.prompts.refillWater);

    for (const locale of ['zh-CN', 'en'] as const) {
      expect(DICTIONARIES[locale].landmarks.signpostNorth.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].landmarks.signpostEast.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].toasts.homesteadNorthSign.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].toasts.homesteadEastSign.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].toasts.lateNightWarn.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].toasts.lateNightUrgent.trim().length).toBeGreaterThan(0);
    }
  });

  it('provides all M8-C UI/UX polish keys in both locales with unambiguous audio copy', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      expect(DICTIONARIES[locale].farmhouse.earlySleepTitle.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].farmhouse.earlySleepBody.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].farmhouse.earlySleepConfirm.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].farmhouse.earlySleepCancel.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].restoration.inProgressBadge.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].restoration.activeBadge.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].pause.audioOnLabel.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].pause.audioMutedLabel.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].title.noSaveTooltip.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].hud.controlsShow.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].hud.controlsHide.trim().length).toBeGreaterThan(0);
    }
    expect(DICTIONARIES['zh-CN'].restoration.inProgressBadge).toBe('筹备中');
    expect(DICTIONARIES['zh-CN'].restoration.activeBadge).toBe('可动工');
    expect(DICTIONARIES.en.restoration.inProgressBadge).toBe('In Progress');
    expect(DICTIONARIES.en.restoration.activeBadge).toBe('Ready to Build');
  });

  it('provides all M9-A Heart Events and Villagers tab keys in both zh-CN and en', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      expect(DICTIONARIES[locale].journal.tabs.villagers.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].dialogue.heartEventBtn.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].heartEvents.memoryReplayBadge.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].heartEvents.completedToast.trim().length).toBeGreaterThan(0);
    }
  });

  it('provides all M9-B Farmhouse Kitchen, Buff, and 12-dish keys in both zh-CN and en', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      expect(DICTIONARIES[locale].farmhouse.kitchen.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].prompts.cookKitchen.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].kitchen.title.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].kitchen.cookBtn.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].kitchen.cookedBadge.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].kitchen.buffs.speed.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].kitchen.buffs.luck.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].kitchen.buffs.fishing.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].kitchen.buffs.stamina_saver.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].kitchen.buffs.blessing.trim().length).toBeGreaterThan(0);
    }
  });

  it('provides all M9-C playable festival mini-game keys in both zh-CN and en', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      expect(DICTIONARIES[locale].festivals.bestScoreBadge.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].festivals.newBestBadge.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].festivals.minigames.petalStartBtn.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].festivals.minigames.derbyStartBtn.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].festivals.minigames.platterSubmitBtn.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].festivals.minigames.lanternStartBtn.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].festivals.harvest_tasting.quotes.mina.synergy.trim().length).toBeGreaterThan(0);
    }
  });

  it('provides all M10-A Glimmer Cavern, Geode, and Elevator keys in both zh-CN and en', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      expect(DICTIONARIES[locale].zones.cavern.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].cavern.strata.amber_moss.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].cavern.strata.cobalt_crystal.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].cavern.strata.glimmer_heart.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].cavern.elevatorSurfaceBtn.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].shop.crackGeodeBtn.trim().length).toBeGreaterThan(0);
    }
  });

  it('provides all M10-B Livestock Barn, Sheep/Goat, Cheese Press & Loom keys in both zh-CN and en', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      expect(DICTIONARIES[locale].landmarks.barnPad.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].prompts.petSheep.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].prompts.petGoat.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].prompts.collectBarnGoods.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].prompts.fillBarnTrough.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].animalItems.wool.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].animalItems.goat_milk.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].artisan.artisan_cheese.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].artisan.woven_cloth.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].craftables.cheese_press.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].craftables.loom.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].shop.barnCommissionTitle.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].shop.newSheep.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].shop.newGoat.trim().length).toBeGreaterThan(0);
    }
  });

  it('provides all M10-C farm automation and winter brazier keys in both zh-CN and en', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      expect(DICTIONARIES[locale].craftables.sprinkler_glimmer.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].craftables.auto_collector.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].craftables.winter_brazier.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].craftables.rich_compost.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].craftableDesc.sprinkler_glimmer.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].craftableDesc.auto_collector.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].craftableDesc.winter_brazier.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].craftableDesc.rich_compost.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].prompts.openAutoCollector.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].prompts.inspectBrazier.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].toasts.alreadyFertilized.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].toasts.winterBrazierWarm.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].almanac.sources.rich_compost.trim().length).toBeGreaterThan(0);
    }
  });

  it('provides all M11-B accessibility, gamepad, and touch control keys in both zh-CN and en', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      expect(DICTIONARIES[locale].pause.accessibilitySection.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].pause.fontScaleLabel.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].pause.highContrastLabel.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].pause.fishingAssistLabel.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].pause.reducedMotionLabel.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].pause.touchControlsLabel.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].pause.gamepadLabel.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].touch.padLabel.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].touch.primary.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].touch.interact.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].touch.gift.trim().length).toBeGreaterThan(0);
    }
  });

  it('provides all M11-C Mastery Hall and Year 2 Dawn keys in both zh-CN and en', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      expect(DICTIONARIES[locale].journal.tabs.mastery.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].toasts.yearTwoWelcome.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].mastery.hallTitle.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].mastery.grandMasterTitle.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].mastery.claimBtn.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].mastery.claimedBadge.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].mastery.pillars.farming.title.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].mastery.pillars.fishing.title.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].mastery.pillars.community.title.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].mastery.pillars.culinary.title.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].mastery.pillars.cavern.title.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].mastery.pillars.ranching.title.trim().length).toBeGreaterThan(0);
    }
  });

  it('provides all M15-A day rhythm, 15-dish starter, and rest bench keys in both zh-CN and en', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      expect(DICTIONARIES[locale].landmarks.restBench.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].prompts.sitRestBench.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].dishes.roasted_brook_fish.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].dishes.wild_berry_tea.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].dishes.forager_flower_salad.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].almanac.sources.roasted_brook_fish.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].almanac.sources.wild_berry_tea.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].almanac.sources.forager_flower_salad.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].toasts.tooLateToRest.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].toasts.restedOnBench.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].restBench.advanceBtn.trim().length).toBeGreaterThan(0);
      expect(DICTIONARIES[locale].restBench.standBtn.trim().length).toBeGreaterThan(0);
    }
  });
});

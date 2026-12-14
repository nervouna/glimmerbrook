import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CROP_LIST } from '../content/crops';
import { gameStore } from '../game/store';
import { t, type Locale } from '../i18n';
import { plantingCopy } from '../i18n/planting';
import { SEASON_ORDER } from '../sim/time';
import { ConnectedJournalModal } from '../ui/JournalModal';
import { PlantingPlanner } from '../ui/PlantingPlanner';
import { ConnectedShopModal } from '../ui/ShopModal';

const initial = gameStore.getInitialState();

afterEach(() => {
  vi.restoreAllMocks();
});

it('has the same nonempty planting vocabulary in both languages', () => {
  expect(Object.keys(plantingCopy.en).sort()).toEqual(Object.keys(plantingCopy['zh-CN']).sort());
  for (const copy of Object.values(plantingCopy)) {
    for (const value of Object.values(copy)) expect(value.trim()).not.toBe('');
  }
});

function shop(locale: Locale, season: 'spring' | 'summer', day: number) {
  vi.spyOn(gameStore, 'getInitialState').mockReturnValue({
    ...initial, shopModal: 'mina', locale, season, day, gold: 1000,
  });
  return renderToStaticMarkup(<ConnectedShopModal />);
}

describe.each(['en', 'zh-CN'] as const)('planting UI in %s', (locale) => {
  it('previews every spring seed and keeps the other stock and purchase buttons', () => {
    const html = shop(locale, 'spring', 1);
    expect(html.match(/data-testid="seed-preview-/g)).toHaveLength(4);
    expect(html).toContain(locale === 'en' ? 'Spring 4' : '春季4日');
    expect(html).toContain(locale === 'en' ? 'every 3 days' : '每3天');
    for (const id of ['honey_bun', 'berry_tart', 'hay', 'artisan_rod']) {
      expect(html).toContain(`data-testid="shop-buy-${id}"`);
    }
    expect(html).toContain('shop-tab-sell');
  });

  it('warns about late sowing without disabling either quantity', () => {
    const html = shop(locale, 'spring', 13);
    expect(html.split(plantingCopy[locale].tooLate)).toHaveLength(5);
    expect(html).toContain(plantingCopy[locale].advice);
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*data-testid="shop-buy5?-seed_/);
    expect(html.match(/data-testid="shop-buy5?-seed_/g)).toHaveLength(8);
  });

  it('distinguishes the two summer carryovers from expired seeds', () => {
    const html = shop(locale, 'summer', 14);
    expect(html.split(plantingCopy[locale].tooLate)).toHaveLength(3);
    expect(html).toContain(locale === 'en' ? 'Autumn 6' : '秋季6日');
    expect(html).toContain(locale === 'en' ? 'Autumn 3' : '秋季3日');
    expect(html).toContain(t(locale, 'tools.sickle'));
  });

  it('keeps the planner inside the Almanac without revealing locked entries', () => {
    vi.spyOn(gameStore, 'getInitialState').mockReturnValue({
      ...initial, locale, journalOpen: true, journalTab: 'almanac',
      season: 'summer', day: 14, discoveredItems: [], discoveredStarItems: [],
    });
    const html = renderToStaticMarkup(<ConnectedJournalModal />);
    expect(html).toContain('journal-almanac-panel');
    expect(html).toContain(plantingCopy[locale].title);
    expect(html).toContain(locale === 'en' ? 'Summer 14' : '夏季14日');
    expect(html).toContain('almanac-discovery-hint');
    expect(html).not.toContain(t(locale, 'crops.sweet_corn'));
    expect(html.match(/data-testid="journal-tab-/g)).toHaveLength(7);
  });

  it.each(SEASON_ORDER)('compares only seasonal packets and marks today and festival in %s', (season) => {
    const html = renderToStaticMarkup(
      <PlantingPlanner locale={locale} today={{ season, day: 1 }} sellMultiplier={1} onPlayUiClick={vi.fn()} />,
    );
    for (const crop of CROP_LIST) {
      expect(html.includes(`data-testid="packet-${crop.id}"`)).toBe(crop.seasons.includes(season));
    }
    for (const name of SEASON_ORDER) expect(html).toContain(t(locale, `seasons.${name}`));
    expect(html).toContain('aria-current="date"');
    expect(html).toContain(plantingCopy[locale].festival);
    expect(html).toContain(plantingCopy[locale].lastSow);
    expect(html).toContain(plantingCopy[locale].assumptions);
    expect(html).toContain(plantingCopy[locale].net);
    expect(html).toContain(plantingCopy[locale].gross);
  });

  it('marks autumn harvests for a viable packet by default on summer day 14', () => {
    const html = renderToStaticMarkup(
      <PlantingPlanner locale={locale} today={{ season: 'summer', day: 14 }} sellMultiplier={1} onPlayUiClick={vi.fn()} />,
    );
    expect(html).toContain('data-testid="sow-summer-14"');
    for (const day of [6, 9, 12]) expect(html).toContain(`data-testid="harvest-autumn-${day}"`);
    expect(html).toContain('165 g');
    expect(html).toContain('+65 g');
  });
});

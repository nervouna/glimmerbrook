import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NPCS } from '../content/npcs';
import type { SaveSlotSummary } from '../game/Persistence';
import { gameStore, type GameUIState } from '../game/store';
import { t } from '../i18n';
import { ConnectedArrivalLetterModal } from '../ui/ArrivalLetterModal';
import { ConnectedTitleDiorama, TitleSlotsDrawer } from '../ui/TitleDiorama';

const latest = {
  slotId: 'slot-2',
  status: 'valid',
  meta: {
    slotId: 'slot-2',
    slotName: 'Orchard',
    savedAtIso: '2026-02-18T12:00:00Z',
    year: 2,
    season: 'autumn',
    day: 14,
    minuteOfDay: 785,
    gold: 123456,
    activeZone: 'homestead',
    isMidDay: true,
  },
} satisfies SaveSlotSummary;

const older = {
  slotId: 'slot-1',
  status: 'valid',
  meta: {
    ...latest.meta,
    slotId: 'slot-1',
    savedAtIso: '2026-02-17T12:00:00Z',
    minuteOfDay: 360,
    gold: 400,
    isMidDay: false,
  },
} satisfies SaveSlotSummary;

function useSnapshot(state: Partial<GameUIState>) {
  const snapshot = { ...gameStore.getInitialState(), ...state };
  vi.spyOn(gameStore, 'getInitialState').mockReturnValue(snapshot);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe.each(['zh-CN', 'en'] as const)('woodland opening in %s', (locale) => {
  it('pairs a readable heading with pixel lettering and keeps the first valley one action away', () => {
    useSnapshot({ locale, titleScreenOpen: true, audioMuted: true });
    const html = renderToStaticMarkup(<ConnectedTitleDiorama />);
    const heading = html.match(/<h1[^>]*><span>[^<]+<\/span><svg.*?<\/svg><\/h1>/s)?.[0] ?? '';
    expect(heading).toContain(t(locale, 'app.title'));
    expect(heading).toContain('<path');
    expect(heading).toContain('shape-rendering="crispEdges"');
    expect(heading).toContain('aria-hidden="true"');
    expect(html).toContain(t(locale, 'hud.langToggle'));
    expect(html).toContain(`aria-label="${t(locale, 'hud.unmute')}"`);
    expect(html).toContain(t(locale, 'title.newValleyBtn'));
    expect(html).not.toContain('title-continue-btn');
    expect(html).toMatch(/data-testid="title-load-slot-btn"[^>]*disabled=""/);
    expect(html).toContain(t(locale, 'title.noSaveTooltip'));
    expect(html).not.toContain('title-slots-drawer');
  });

  it('shows the latest save and enables the collapsed drawer', () => {
    useSnapshot({
      locale,
      titleScreenOpen: true,
      hasValidSave: true,
      saveSlots: [older, latest, { slotId: 'slot-3', status: 'empty', meta: null }],
    });
    const html = renderToStaticMarkup(<ConnectedTitleDiorama />);
    expect(html).toContain(t(locale, 'title.continueBtn'));
    expect(html).toContain(t(locale, 'seasons.autumn'));
    expect(html).toContain('13:05 · 123456 g');
    expect(html).not.toContain('400 g');
    expect(html).toMatch(/data-testid="title-load-slot-btn"[^>]*aria-expanded="false"/);
    expect(html).not.toContain('disabled=""');
    expect(html).toContain(t(locale, 'title.newValleyBtn'));
  });

  it('offers load, start and clear only where applicable across three slots', () => {
    useSnapshot({
      locale,
      saveSlots: [
        { slotId: 'slot-1', status: 'empty', meta: null },
        latest,
        { slotId: 'slot-3', status: 'corrupt', meta: null, error: 'Invalid data' },
      ],
    });
    const html = renderToStaticMarkup(<TitleSlotsDrawer newValleySlotMode={false} onClose={vi.fn()} />);
    expect(html.match(/title-(?:new|load|delete)-slot-\d/g)).toEqual([
      'title-new-slot-1',
      'title-load-slot-2',
      'title-delete-slot-2',
      'title-new-slot-3',
      'title-delete-slot-3',
    ]);
    expect(html).toContain(t(locale, 'pause.emptySlot'));
    expect(html).toContain(t(locale, 'pause.midDayBadge'));
    expect(html).toContain(t(locale, 'pause.corruptSlot'));
    expect(html).toContain('Invalid data');
  });

  it('keeps the choice of destination explicit when all slots are occupied', () => {
    useSnapshot({
      locale,
      saveSlots: [
        older,
        latest,
        { slotId: 'slot-3', status: 'corrupt', meta: null, error: 'Invalid data' },
      ],
    });
    const html = renderToStaticMarkup(<TitleSlotsDrawer newValleySlotMode onClose={vi.fn()} />);
    expect(html).toContain(t(locale, 'title.chooseNewSlotHint'));
    expect(html).toContain(t(locale, 'pause.morningBadge'));
    expect(html.match(/title-new-slot-\d/g)).toHaveLength(3);
    expect(html).not.toContain('title-load-slot-');
  });

  it.each([false, true])('keeps Oren’s letter and context-specific actions (desk = %s)', (fromDesk) => {
    useSnapshot({
      locale,
      arrivalLetterOpen: true,
      arrivalLetterFromDesk: fromDesk,
      season: 'autumn',
      day: 14,
      tomorrowWeather: 'rainy',
    });
    const html = renderToStaticMarkup(<ConnectedArrivalLetterModal />);
    expect(html).toContain('role="dialog" aria-modal="true" aria-labelledby="glimmer-letter-title"');
    expect(html).toContain(t(locale, 'letter.title'));
    expect(html).toContain(`src="${NPCS.oren.portraits.happy}"`);
    expect(html).toContain(t(locale, 'letter.starterSeedsItem'));
    expect(html).toContain(t(locale, 'letter.starterToolsItem'));
    expect(html).toContain(t(locale, 'letter.keyboardHint'));
    expect(html).toContain(t(locale, fromDesk ? 'letter.ctaClose' : 'letter.ctaBegin'));
    expect(html.includes('arrival-letter-forecast')).toBe(fromDesk);
    expect(html.includes(t(locale, 'weathervane.snowfallForecast'))).toBe(fromDesk);
    expect(html.includes('arrival-letter-open-album')).toBe(fromDesk);
    expect(html).toContain('glimmer-letter-stamp');
    expect(html).toContain('glimmer-letter-seed-packet');
  });
});

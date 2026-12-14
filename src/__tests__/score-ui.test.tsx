import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PITCHES } from '../content/gardenScore';
import { setupScoreGarden } from '../game/guestPreset';
import { openScore, type ScoreView } from '../game/ScoreStudio';
import { gameStore, type GameUIActions } from '../game/store';
import { DICTIONARIES, translateKey, type Locale } from '../i18n';
import { postcardText } from '../i18n/postcard';
import { editScore, guestAnswer } from '../sim/gardenScore';
import { createInitialWorldState } from '../sim/grid';
import { ComposePostcard } from '../ui/PostcardViewer';
import { ScoreBox } from '../ui/ScoreBox';
import { ScoreRoll, scoreKey, type ScoreCursor } from '../ui/ScoreRoll';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const world = createInitialWorldState();
setupScoreGarden(world);
const score = openScore(world);
const tones = ['Do', 'Re', 'Mi', 'Sol', 'La'];

function localeState(locale: Locale) {
  vi.spyOn(gameStore, 'getInitialState').mockReturnValue({
    ...gameStore.getState(), locale, actions: {} as GameUIActions,
  });
}

function renderBox(view: ScoreView, compact: boolean) {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: compact }) });
  return renderToStaticMarkup(
    <ComposePostcard.Provider value={() => null}><ScoreBox view={view} /></ComposePostcard.Provider>,
  );
}

function roll(view: ScoreView, cursor: ScoreCursor, compact = true, arranging = false) {
  return renderToStaticMarkup(
    <ScoreRoll view={view} cursor={cursor} compact={compact} arranging={arranging} move={vi.fn()} send={vi.fn()} />,
  );
}

function cells(html: string) {
  return html.match(/<button[^>]*class="score-cell"[^>]*>/g) ?? [];
}

describe('Music Box navigation', () => {
  it('moves through every bar in both directions, keeping the pitch and column on page jumps', () => {
    const cursor = { step: 3, pitch: 3 } as const;
    for (const step of [3, 7, 11]) {
      expect(scoreKey({ ...cursor, step }, 'ArrowRight')).toEqual({ move: { ...cursor, step: step + 1 } });
      expect(scoreKey({ ...cursor, step: step + 1 }, 'ArrowLeft')).toEqual({ move: { ...cursor, step } });
      expect(scoreKey({ ...cursor, step }, 'PageDown')).toEqual({ move: { ...cursor, step: step + 4 } });
      expect(scoreKey({ ...cursor, step: step + 4 }, 'PageUp')).toEqual({ move: { ...cursor, step } });
    }
    expect(scoreKey(cursor, 'ArrowUp')).toEqual({ move: { step: 3, pitch: 4 } });
    expect(scoreKey(cursor, 'ArrowDown')).toEqual({ move: { step: 3, pitch: 2 } });
    expect(scoreKey(cursor, 'Tab')).toBeNull();
    for (const code of ['ArrowLeft', 'ArrowDown', 'PageUp']) {
      expect(scoreKey({ step: 0, pitch: 1 }, code)).toEqual({ move: { step: 0, pitch: 1 } });
    }
    for (const code of ['ArrowRight', 'ArrowUp', 'PageDown']) {
      expect(scoreKey({ step: 15, pitch: 5 }, code)).toEqual({ move: { step: 15, pitch: 5 } });
    }
  });

  it('maps all 80 compact keys to absolute steps, changes pitch and toggles back to rest', () => {
    localeState('en');
    for (let step = 0; step < 16; step++) {
      for (const pitch of PITCHES) {
        const cursor = { step, pitch };
        const edit = scoreKey(cursor, 'Space');
        expect(edit).toEqual({ edit: cursor });
        expect(scoreKey(cursor, 'Enter')).toEqual(edit);
        expect(scoreKey(cursor, 'Space', true)).toEqual({ edit: null });
        if (!edit || !('edit' in edit) || !edit.edit) throw new Error('Missing edit');
        const initial = { ...score.draft, notes: score.draft.notes.map(() => null) };
        const other = editScore(world, initial, { step, pitch: pitch === 1 ? 2 : 1 });
        const draft = editScore(world, other, edit.edit);
        const buttons = cells(roll({ ...score, draft }, cursor));
        expect(buttons).toHaveLength(20);
        const focused = buttons.filter((button) => button.includes('tabindex="0"'));
        expect(focused).toHaveLength(1);
        expect(focused[0]).toContain(`aria-label="Step ${step + 1} ${tones[pitch - 1]}`);
        expect(focused[0]).toContain('aria-pressed="true"');
        expect(editScore(world, draft, edit.edit)).toEqual(initial);
      }
    }
  });

  it('keeps the selected bar, guest, instruments and draft independent of the playhead and layout', () => {
    localeState('en');
    const cursor = { step: 7, pitch: 2 } as const;
    const draft = editScore(world, score.draft, cursor);
    const view: ScoreView = { ...score, draft, mode: 'preview', step: 15, source: 'draft' };
    const small = roll(view, cursor);
    expect(small).toMatch(/aria-label="Steps 5–8" aria-pressed="true"/);
    expect(small).toContain('Playing step 16');
    expect(small.match(/class="garden-icon"/g)).toHaveLength(4);
    expect(small).toContain(DICTIONARIES.en.garden.designs[view.sites[7 % view.sites.length]!.design]);
    expect(cells(small).filter((button) => button.includes('data-current="true"'))).toHaveLength(0);
    for (const step of [5, 7]) {
      const label = `Step ${step + 1} ${tones[guestAnswer(draft, step)! - 1]}`;
      expect(cells(small).find((button) => button.includes(label))).toContain('data-response="true"');
    }
    const full = cells(roll(view, cursor, false));
    expect(full).toHaveLength(80);
    expect(full.filter((button) => button.includes('data-current="true"'))).toHaveLength(5);
    expect(full.find((button) => button.includes('tabindex="0"'))).toContain('Step 8 Re Rest');
    const arranging = roll(view, cursor, true, true);
    expect(cells(arranging)).toHaveLength(0);
    expect(arranging).toMatch(/aria-label="Steps 5–8" aria-pressed="true"/);
    expect(arranging).toContain('Playing step 16');
    expect(roll(view, cursor)).toBe(small);
  });
});

describe.each(['en', 'zh-CN'] as const)('Music Box controls in %s', (locale) => {
  it('keeps transport, arrangement, favorite and postcard actions localized', () => {
    localeState(locale);
    const { score: copy, guests, projects } = DICTIONARIES[locale];
    const view: ScoreView = { ...score, musicians: ['mina'], parts: ['mina'], source: 'draft' };
    const small = renderBox(view, true);
    const full = renderBox(view, false);
    expect(cells(small)).toHaveLength(20);
    expect(cells(full)).toHaveLength(80);
    expect(small).toContain(copy.arrange);
    expect(small).toContain(translateKey(locale, 'score.bar', { first: 13, last: 16 }));
    expect(small).not.toContain('{first}');
    for (const html of [small, full]) {
      for (const name of [copy.back, copy.play, copy.replace, copy.concert, copy.draft,
        guests.mute, postcardText[locale].compose, copy.audition]) {
        expect(html).toContain(name);
      }
    }
    for (const name of [copy.loop, copy.slower, copy.faster, copy.reset, copy.recall,
      copy.solo, guests.species.hare.name, projects.mina.instrument]) {
      expect(full).toContain(name);
    }
    expect(renderBox({ ...view, mode: 'preview', step: 1 }, true)).toContain(copy.stop);
  });

  it('retains the empty sheet, silent postcard guard and concert exit', () => {
    localeState(locale);
    const copy = DICTIONARIES[locale].score;
    const empty = renderBox(openScore(createInitialWorldState()), true);
    expect(empty).toContain(copy.empty);
    expect(empty).toContain(copy.back);
    expect(cells(empty)).toHaveLength(0);
    const draft = { ...score.draft, notes: score.draft.notes.map(() => null), voice: null };
    expect(renderBox({ ...score, draft }, true)).toMatch(/data-testid="score-postcard"[^>]*disabled/);
    const concert = renderBox({ ...score, mode: 'concert', step: 15 }, true);
    expect(concert).toContain('16/16');
    expect(concert).toContain(copy.stop);
    expect(cells(concert)).toHaveLength(0);
  });
});

import type { KeyboardEvent } from 'react';
import { PITCHES, STEPS } from '../content/gardenScore';
import type { GuestNote } from '../content/guests';
import type { ScoreCommand, ScoreView } from '../game/ScoreStudio';
import { useGameStore } from '../game/store';
import { DICTIONARIES, translateKey } from '../i18n';
import { guestAnswer } from '../sim/gardenScore';
import { GardenIcon } from './GardenIcon';

const ROWS = [...PITCHES].reverse();
const TONES = ['Do', 'Re', 'Mi', 'Sol', 'La'];
const BAR = 4;
const STARTS = Array.from({ length: STEPS / BAR }, (_, i) => i * BAR);

export interface ScoreCursor {
  step: number;
  pitch: GuestNote;
}

export function scoreKey(cursor: ScoreCursor, code: string, repeat = false) {
  const { step, pitch } = cursor;
  const row = ROWS.indexOf(pitch);
  switch (code) {
    case 'ArrowLeft': return { move: { step: Math.max(0, step - 1), pitch } };
    case 'ArrowRight': return { move: { step: Math.min(STEPS - 1, step + 1), pitch } };
    case 'ArrowUp': return { move: { step, pitch: ROWS[row - 1] ?? pitch } };
    case 'ArrowDown': return { move: { step, pitch: ROWS[row + 1] ?? pitch } };
    case 'PageUp': return { move: { step: step >= BAR ? step - BAR : step, pitch } };
    case 'PageDown': return { move: { step: step + BAR < STEPS ? step + BAR : step, pitch } };
    case 'Space':
    case 'Enter': return { edit: repeat ? null : cursor };
    default: return null;
  }
}

interface RollProps {
  view: ScoreView;
  cursor: ScoreCursor;
  compact: boolean;
  arranging: boolean;
  move: (cursor: ScoreCursor) => void;
  send: (command: ScoreCommand) => void;
}

export function ScoreRoll({ view, cursor, compact, arranging, move, send }: RollProps) {
  const locale = useGameStore((s) => s.locale);
  const { score: copy, garden } = DICTIONARIES[locale];
  const { notes } = view.draft;
  const first = compact ? cursor.step - cursor.step % BAR : 0;
  const columns = notes.slice(first, first + (compact ? BAR : STEPS)).map((note, offset) => {
    const step = first + offset;
    const site = view.sites.length ? view.sites[step % view.sites.length] : null;
    const instrument = site ? garden.designs[site.design] : copy.title;
    const name = translateKey(locale, 'score.step', { step: step + 1 });
    return { step, note, site, instrument, name, response: guestAnswer(view.draft, step) };
  });

  function navigate(event: KeyboardEvent, position: ScoreCursor) {
    if (event.altKey || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing) return;
    const action = scoreKey(position, event.code, event.repeat);
    if (!action) return;
    event.preventDefault();
    if (action.move) move(action.move);
    if (action.edit) send(action.edit);
  }

  return (
    <>
      {compact && (
        <div className="score-bars" role="group" aria-label={copy.bars}>
          {STARTS.map((start) => {
            const range = translateKey(locale, 'score.bar', { first: start + 1, last: start + BAR });
            const playing = view.step >= start && view.step < start + BAR;
            let label = range;
            if (playing) label += ', ' + translateKey(locale, 'score.playing', { step: view.step + 1 });
            return (
              <button type="button" key={start} aria-label={label} aria-pressed={first === start}
                onClick={() => move({ step: start + cursor.step % BAR, pitch: cursor.pitch })}>
                {start + 1}–{start + BAR}
                <span className="score-mini" aria-hidden="true">
                  {notes.slice(start, start + BAR).map((pitch, offset) => (
                    <i key={offset} data-current={view.step === start + offset}
                      style={{ height: 2 + (pitch ?? 0) * 3 }} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {!arranging && (
        <div className="score-grid" role="group" aria-label={copy.grid}>
          <div className="score-row score-time">
            <span aria-hidden="true">♪</span>
            {columns.map(({ step, note, site, instrument }) => (
              <span key={step} data-current={view.step === step} title={instrument}>
                {site && <GardenIcon design={site.design} tint={site.tint} />}
                {compact || note ? step + 1 : '–'}
                {compact && !note && '–'}
              </span>
            ))}
          </div>
          {ROWS.map((pitch) => {
            const tone = TONES[pitch - 1]!;
            return (
              <div key={pitch} className="score-row">
                <button type="button" onClick={() => send({ audition: pitch })} aria-label={copy.audition + ' ' + tone}>
                  {tone}
                </button>
                {columns.map(({ step, note, name, response, instrument }) => {
                  const active = note === pitch;
                  const focused = cursor.step === step && cursor.pitch === pitch;
                  const position = { step, pitch };
                  let label = name + ' ' + tone;
                  if (!note) label += ' ' + copy.rest;
                  if (response === pitch) label += ', ' + copy.response;
                  if (compact) label += ', ' + instrument;
                  return (
                    <button type="button" className="score-cell" key={step} aria-label={label} title={label}
                      aria-pressed={active} tabIndex={focused ? 0 : -1}
                      data-current={view.step === step} data-response={response === pitch}
                      onFocus={() => { if (!focused) move(position); }}
                      onKeyDown={(event) => navigate(event, position)}
                      onClick={() => {
                        if (!focused) move(position);
                        send(position);
                      }}>
                      {active && <i aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

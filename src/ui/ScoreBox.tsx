import { useContext, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { MAX_BPM, MIN_BPM, PITCHES, STEPS } from '../content/gardenScore';
import { NPCS, NPC_IDS } from '../content/npcs';
import type { GuestNote } from '../content/guests';
import type { ScoreCommand, ScoreView } from '../game/ScoreStudio';
import { useGameStore } from '../game/store';
import { DICTIONARIES, translateKey } from '../i18n';
import { postcardText } from '../i18n/postcard';
import { guestAnswer } from '../sim/gardenScore';
import { GardenIcon } from './GardenIcon';
import { GuestPortrait } from './GuestPortrait';
import { ComposePostcard, PostcardViewer, type PostcardPreview } from './PostcardViewer';
import './score.css';

const ROWS = [...PITCHES].reverse();
const TONES = ['Do', 'Re', 'Mi', 'Sol', 'La'];

interface GridProps {
  view: ScoreView;
  send: (command: ScoreCommand) => void;
}

function ScoreGrid({ view, send }: GridProps) {
  const locale = useGameStore((s) => s.locale);
  const { score: copy, garden } = DICTIONARIES[locale];
  const { notes } = view.draft;
  const [cursor, setCursor] = useState(0);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const stepName = (i: number) => translateKey(locale, 'score.step', { step: i + 1 });

  useEffect(() => {
    cells.current[0]?.focus({ preventScroll: true });
  }, []);

  function navigate(event: KeyboardEvent, step: number, pitch: GuestNote) {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    let index = (pitch - 1) * STEPS + step;
    switch (event.code) {
      case 'ArrowLeft': if (step > 0) index--; break;
      case 'ArrowRight': if (step < STEPS - 1) index++; break;
      case 'ArrowDown': if (pitch > 1) index -= STEPS; break;
      case 'ArrowUp': if (pitch < PITCHES.length) index += STEPS; break;
      case 'Space':
      case 'Enter':
        if (!event.repeat) send({ step, pitch });
        break;
      default: return;
    }
    event.preventDefault();
    cells.current[index]?.focus();
  }

  return (
    <div className="score-grid" role="group" aria-label={copy.grid}>
      <div className="score-row score-time">
        <span aria-hidden="true">♪</span>
        {notes.map((note, i) => {
          const site = view.sites.length ? view.sites[i % view.sites.length] : null;
          const label = site ? garden.designs[site.design] : copy.title;
          return (
            <span key={i} data-current={view.step === i} title={label}>
              {site && <GardenIcon design={site.design} tint={site.tint} />}
              {note ? i + 1 : '–'}
            </span>
          );
        })}
      </div>
      {ROWS.map((pitch) => {
        const tone = TONES[pitch - 1]!;
        return (
          <div key={pitch} className="score-row">
            <button type="button" onClick={() => send({ audition: pitch })} aria-label={copy.audition + ' ' + tone}>
              {tone}
            </button>
            {notes.map((note, step) => {
              const index = (pitch - 1) * STEPS + step;
              const active = note === pitch;
              const label = stepName(step) + ' ' + tone + (note ? '' : ' ' + copy.rest);
              return (
                <button type="button" className="score-cell" key={step} aria-label={label} title={label}
                  ref={(node) => { cells.current[index] = node; }}
                  aria-pressed={active} tabIndex={cursor === index ? 0 : -1}
                  data-current={view.step === step} data-response={guestAnswer(view.draft, step) === pitch}
                  onFocus={() => setCursor(index)} onKeyDown={(event) => navigate(event, step, pitch)}
                  onClick={() => send({ step, pitch })}>
                  {active && <i aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

export function ScoreBox({ view }: { view: ScoreView }) {
  const compose = useContext(ComposePostcard);
  const [preview, setPreview] = useState<PostcardPreview | null>(null);
  const locale = useGameStore((s) => s.locale);
  const muted = useGameStore((s) => s.audioMuted);
  const slot = useGameStore((s) => s.activeSaveSlot);
  const actions = useGameStore((s) => s.actions);
  if (!actions) return null;
  const { score: copy, guests, projects, npcs } = DICTIONARIES[locale];
  const send = (command: ScoreCommand) => void actions.scoreCommand(view, command);
  const { bpm, voice } = view.draft;
  const empty = view.sites.length === 0;
  const silent = !voice && !view.parts.length && !view.draft.notes.some(Boolean);
  const mute = (
    <button type="button" onClick={actions.toggleMute} aria-pressed={muted}>
      {muted ? guests.unmute : guests.mute} <kbd>N</kbd>
    </button>
  );

  const quartet = view.parts.length === NPC_IDS.length;
  if (view.mode === 'concert') {
    const ending = quartet ? projects.finale : copy.coda;
    return (
      <section className="concert-strip glimmer-wood-frame" aria-label={copy.concert} data-testid="garden-concert">
        {mute}
        <div className="score-beats" aria-label={copy.grid}>
          {view.draft.notes.map((pitch, step) => (
            <i key={step} data-current={view.step === step} style={{ height: 4 + (pitch ?? 0) * 3 }} />
          ))}
        </div>
        {view.step === STEPS && quartet && NPC_IDS.map((id) => (
          <img key={id} src={NPCS[id].portraits.happy} alt={npcs.names[id]} width={32} height={32} />
        ))}
        <strong>{view.step === STEPS ? ending : (view.step + 1) + '/16'}</strong>
        <button type="button" autoFocus onClick={() => send('stop')}>{copy.stop} <kbd>Esc</kbd></button>
      </section>
    );
  }

  let status = copy[view.source];
  if (view.saving) status = copy.saving;
  if (view.failed) status = copy.failed;

  const editor = (
    <section className="score-box glimmer-wood-frame" role="dialog" aria-label={copy.title} data-testid="score-box">
      <header>
        <GardenIcon design="reed_harp" tint="honey" />
        <h2>{copy.title}</h2>
        {mute}
        <button type="button" onClick={() => actions.gardenCommand('score')}>
          {copy.back} <kbd>Esc</kbd>
        </button>
      </header>
      <p>{empty ? copy.empty : copy.hint}</p>
      {(!empty || view.hasFavorite) && (
        <>
          <div className="score-toolbar">
            <strong role="status" data-source={view.source}>{status}</strong>
            <button type="button" disabled={empty} onClick={() => send('reset')}>{copy.reset}</button>
            <button type="button" disabled={!view.hasFavorite} onClick={() => send('recall')}>{copy.recall}</button>
          </div>
          <ScoreGrid view={view} send={send} />
          <p className="score-help">{copy.controls}</p>
          <div className="score-voices" role="group" aria-label={copy.counterpoint}>
            <strong>{copy.counterpoint}</strong>
            <button type="button" aria-pressed={!voice} onClick={() => send({ voice: null })}>{copy.solo}</button>
            {view.voices.map((id) => (
              <button type="button" key={id} aria-pressed={voice === id} onClick={() => send({ voice: id })}>
                <GuestPortrait id={id} />{guests.species[id].name}
              </button>
            ))}
            {!view.voices.length && <span>{copy.learn}</span>}
          </div>
          {view.musicians.length > 0 && (
            <div className="score-voices" role="group" aria-label={projects.band}>
              <strong>{projects.band}</strong>
              {view.musicians.map((id) => (
                <button key={id} type="button" aria-pressed={view.parts.includes(id)} onClick={() => send({ part: id })}>
                  <img src={NPCS[id].portraits.happy} alt={npcs.names[id]} width={24} height={24} />
                  {projects[id].instrument}
                </button>
              ))}
              {view.curtainCall && <p role="status">{projects.encore}</p>}
            </div>
          )}
          <div className="score-toolbar">
            <button type="button" className="score-play" onClick={() => send(view.mode ? 'stop' : 'play')}>
              {view.mode ? copy.stop : copy.play}
            </button>
            <button type="button" aria-pressed={view.loop} onClick={() => send('loop')}>↻ {copy.loop}</button>
            <div className="score-tempo">
              <button type="button" aria-label={copy.slower} disabled={bpm <= MIN_BPM}
                onClick={() => send({ bpm: Math.max(MIN_BPM, bpm - 6) })}>−</button>
              <output>{bpm} BPM</output>
              <button type="button" aria-label={copy.faster} disabled={bpm >= MAX_BPM}
                onClick={() => send({ bpm: Math.min(MAX_BPM, bpm + 6) })}>+</button>
            </div>
          </div>
          <footer>
            <button type="button" disabled={view.saving || view.source === 'favorite'} onClick={() => send('save')}>
              {view.hasFavorite ? copy.replace : copy.save} {slot.slice(-1)}
            </button>
            {compose && !empty && (
              <button type="button" className="score-postcard" data-testid="score-postcard"
                disabled={view.saving || silent} onClick={() => setPreview(compose())}>
                {postcardText[locale].compose}
              </button>
            )}
            <button type="button" className="score-primary" disabled={empty} onClick={() => send('concert')}>
              ♫ {quartet ? projects.finale : copy.concert}
            </button>
          </footer>
          {!empty && silent && <p>{postcardText[locale].silent}</p>}
        </>
      )}
    </section>
  );

  return (
    <>
      {editor}
      {preview && <PostcardViewer card={preview.card} sourceAudio={preview.audio} onLeave={() => setPreview(null)} />}
    </>
  );
}

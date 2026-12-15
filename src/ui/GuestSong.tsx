import { NOTE_SECONDS } from '../audio/GuestVoice';
import { GUEST_IDS, GUESTS, type GuestId } from '../content/guests';
import type { GardenCommand, GardenSnapshot } from '../game/GardenStudio';
import type { GuestCommand } from '../game/GuestCall';
import { useGameStore } from '../game/store';
import { DICTIONARIES, translateKey, type Dictionary } from '../i18n';
import { GUEST_LIMIT } from '../sim/guests';
import { GuestPortrait } from './GuestPortrait';
import './guests.css';

function fieldNote(copy: Dictionary['guests'], id: GuestId, trust: number) {
  const entry = copy.species[id];
  return [entry.note, entry.shy, entry.familiar, entry.bond][trust];
}

function Trust({ copy, trust }: { copy: Dictionary['guests']; trust: number }) {
  return (
    <span className="guest-trust" aria-label={`${copy.trust} ${trust}/3`}>
      {'♥'.repeat(trust)}{'♡'.repeat(3 - trust)} {trust === 3 && copy.friend}
    </span>
  );
}

const pads = [1, 2, 3, 4, 5] as const;
const tones = ['Do', 'Re', 'Mi', 'Sol', 'La'];

export function GuestSong() {
  const locale = useGameStore((s) => s.locale);
  const view = useGameStore((s) => s.guest);
  const actions = useGameStore((s) => s.actions);
  const muted = useGameStore((s) => s.audioMuted);
  if (!view || !actions) return null;
  const { matched, success, wrong, reward, trust, visit } = view;
  const copy = DICTIONARIES[locale].guests;
  const { id } = visit;
  const { call } = GUESTS[id];
  const name = copy.species[id].name;
  const send = (command: GuestCommand) => actions.guestCommand(view, command);
  let feedback = view.greeted ? copy.again : copy.tap;
  if (wrong) feedback = copy.wrong;
  if (success) feedback = copy.good;
  if (reward) feedback += ' ' + translateKey(locale, 'guests.bonus', { gold: reward });

  return (
    <div className="guest-stage">
      <section className="guest-song glimmer-wood-frame" role="dialog" aria-modal="true" aria-label={name}>
        <header>
          <GuestPortrait id={id} />
          <div>
            <h2>{name}</h2>
            <Trust trust={trust} copy={copy} />
          </div>
          <button type="button" onClick={actions.toggleMute} aria-pressed={muted}>
            {muted ? copy.unmute : copy.mute} <kbd>N</kbd>
          </button>
        </header>
        <p className="guest-note">{fieldNote(copy, id, trust)}</p>
        <ol className="guest-phrase" data-playing={view.playback > 0} key={view.playback} aria-label={copy.call}>
          {call.map((note, i) => (
            <li key={i} data-pad={note} data-matched={i < matched}
              data-next={i === matched} style={{ animationDelay: `${i * NOTE_SECONDS}s` }}>
              {i < matched && <span>✓</span>}{note}
            </li>
          ))}
        </ol>
        <p role="status" className="guest-feedback" data-success={success}>{feedback}</p>
        <div className="guest-pads">
          {pads.map((note) => (
            <button key={note} type="button" data-pad={note} aria-keyshortcuts={String(note)}
              onClick={() => send(note)} data-next={wrong && call[matched] === note}>
              <strong>{note}</strong>{tones[note - 1]}
            </button>
          ))}
        </div>
        {view.opening && view.greeted && (
          <button type="button" className="guest-join" onClick={() => send('concert')}>
            ♪ {DICTIONARIES[locale].field.duet} <kbd>Enter</kbd>
          </button>
        )}
        <footer>
          <button type="button" onClick={() => send('replay')}>{copy.replay} <kbd>R</kbd></button>
          <button type="button" onClick={() => send('undo')} disabled={!matched || success}>
            {copy.undo} <kbd>⌫</kbd>
          </button>
          <button type="button" className="guest-join" onClick={() => send('join')}>
            {copy.join} <kbd>J</kbd>
          </button>
          <button type="button" onClick={() => send('close')}>{copy.done} <kbd>Esc</kbd></button>
        </footer>
      </section>
    </div>
  );
}

interface GuideProps {
  view: GardenSnapshot;
  send: (command: GardenCommand) => void;
  copy: Dictionary['guests'];
}

export function GuestGuide({ view, send, copy }: GuideProps) {
  const { today, records } = view.guests;
  const ids = new Set([...today.map((v) => v.id), ...view.forecast.map((v) => v.id), ...GUEST_IDS]);
  return (
    <aside className="garden-palette guest-guide glimmer-wood-frame" aria-label={copy.guide}>
      <header>
        <h2>{copy.guide}</h2>
        <button type="button" onClick={() => send('guide')}>{copy.edit} <kbd>H</kbd></button>
      </header>
      <div className="guest-page">
        <p>{copy.tip}</p>
        <p>{copy.leave}</p>
        {Array.from(ids, (id) => {
          const entry = copy.species[id];
          const record = records[id];
          const trust = record?.trust ?? 0;
          const visit = today.find((v) => v.id === id);
          const index = view.forecast.findIndex((v) => v.id === id);
          const focused = visit && visit.x === view.focus.x && visit.y === view.focus.y;
          return (
            <article key={id} data-ready={index >= 0}>
              <header>
                <GuestPortrait id={id} />
                <div>
                  <h3>{entry.name}</h3>
                  <Trust copy={copy} trust={trust} />
                </div>
              </header>
              <div className="guest-tags">
                {visit && (
                  <button type="button" aria-pressed={focused} onClick={() => send({ locate: id })}>
                    {copy.today} {copy.find} ({visit.x}, {visit.y})
                  </button>
                )}
                {record?.firstDay === view.day && visit && <strong>{copy.new}</strong>}
                {index >= 0 && <strong>{index < GUEST_LIMIT ? copy.next : copy.waiting}</strong>}
              </div>
              <p>{entry.clue}</p>
              {record && <p className="guest-observation">{fieldNote(copy, id, trust)}</p>}
              {trust > 0 && (
                <button type="button" onClick={() => send({ listen: id })}>
                  ♪ {trust === 3 ? copy.known : copy.call} {GUESTS[id].call.join(' ')}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </aside>
  );
}

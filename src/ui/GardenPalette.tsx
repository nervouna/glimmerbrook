import { ScoreBox } from './ScoreBox';
import { GuestGuide } from './GuestSong';
import { GUEST_LIMIT } from '../sim/guests';
import { GARDEN_COLORS, GARDEN_DESIGNS, GARDEN_TINTS } from '../content/garden';
import { useGameStore } from '../game/store';
import { DICTIONARIES, translateKey } from '../i18n';
import { GardenIcon } from './GardenIcon';
import './garden.css';

export function GardenPalette() {
  const view = useGameStore((s) => s.garden);
  const send = useGameStore((s) => s.actions?.gardenCommand);
  const locale = useGameStore((s) => s.locale);
  if (!view || !send) return null;
  const guests = DICTIONARIES[locale].guests;
  if (view.score) return <ScoreBox view={view.score} />;
  if (view.guide) return <GuestGuide view={view} send={send} copy={guests} />;
  const tomorrow = view.forecast.slice(0, GUEST_LIMIT);
  const names = tomorrow.map(({ id }) => guests.species[id].name);
  const copy = DICTIONARIES[locale].garden;
  const { piece, issue, existing, feedback, canUndo, progress } = view;
  const { used, capacity, next } = progress;
  const hint = next ? translateKey(locale, `garden.${next.goal}`, next) : copy.complete;
  let status = copy.ready;
  if (existing) status = copy.designs[existing.design];
  if (issue) status = copy[issue];
  if (feedback) status = copy[feedback];

  return (
    <aside
      className="glimmer-wood-frame garden-palette"
      aria-label={copy.title}
      data-testid="garden-studio"
      onClick={(event) => {
        if (event.target instanceof Element) event.target.closest('button')?.blur();
      }}
    >
      <header>
        <h2>{copy.title}</h2>
        <button type="button" onClick={() => send('toggle')} data-testid="garden-exit">
          {copy.done} <kbd>B</kbd>
        </button>
      </header>
      <button
        className="garden-guide-toggle" type="button" onClick={() => send('guide')}
        title={names.join(locale === 'en' ? ', ' : '、')}
      >
        <span>♪ {guests.guide} <kbd>H</kbd></span>
        <span>{guests.next} {tomorrow.length}/{GUEST_LIMIT}</span>
      </button>
      <button type="button" className="garden-music" onClick={() => send('score')} data-testid="garden-score">
        <GardenIcon design="reed_harp" tint="honey" />
        {DICTIONARIES[locale].score.title} <kbd>L</kbd>
      </button>
      <section className="garden-progress">
        <strong>{copy.capacity} {used}/{capacity}</strong>
        <span>{hint}</span>
        <progress value={used} max={capacity} aria-label={copy.capacity} />
      </section>
      <div className="garden-patterns">
        {GARDEN_DESIGNS.map((design, i) => (
          <button
            type="button" key={design}
            data-testid={`garden-${design}`}
            aria-pressed={piece.design === design}
            aria-label={copy.designs[design]}
            title={`${copy.designs[design]} (${i + 1})`}
            onClick={() => send({ design })}
          >
            <GardenIcon design={design} tint={piece.tint} />
            <span>{i + 1}</span>
          </button>
        ))}
      </div>
      <div className="garden-choice">
        <strong>{copy.designs[piece.design]}</strong>
        <button type="button" onClick={() => send('rotate')} data-testid="garden-rotate">
          ↻ {piece.rotation * 90}° <kbd>R</kbd>
        </button>
      </div>
      <div className="garden-tints">
        {GARDEN_TINTS.map((tint) => {
          const colors = GARDEN_COLORS[tint];
          return (
            <button
              key={tint} type="button"
              aria-pressed={piece.tint === tint}
              data-testid={`garden-tint-${tint}`}
              onClick={() => send({ tint })}
            >
              <i style={{ backgroundColor: colors.base, borderColor: colors.shade, color: colors.trim }} />
              {copy.tints[tint]}
            </button>
          );
        })}
        <kbd>T</kbd>
      </div>
      <div className="garden-status" role="status" data-invalid={Boolean(issue)}>
        <span>{issue ? '×' : '✓'} {status}</span>
        {existing && (
          <button type="button" onClick={() => send('sample')}>{copy.sample} <kbd>F</kbd></button>
        )}
      </div>
      <button
        type="button" className="garden-primary" data-testid="garden-place"
        disabled={Boolean(issue)} onClick={() => send('place')}
      >
        {existing ? copy.replace : copy.place} <kbd>Space</kbd>
      </button>
      <div className="garden-tools">
        <button type="button" disabled={!existing} onClick={() => send('remove')} data-testid="garden-remove">
          {copy.remove} <kbd>X</kbd>
        </button>
        <button type="button" disabled={!canUndo} onClick={() => send('undo')} data-testid="garden-undo">
          {copy.undo} <kbd>Z</kbd>
        </button>
      </div>
      <div className="garden-camera">
        <button type="button" aria-label={copy.ccw} onClick={() => send('ccw')}>↶ Q</button>
        <button type="button" onClick={() => send('view')} aria-pressed={view.overview}>
          {view.overview ? copy.near : copy.overview} <kbd>V</kbd>
        </button>
        <button type="button" aria-label={copy.cw} onClick={() => send('cw')}>E ↷</button>
      </div>
      <footer>{copy.controls}</footer>
    </aside>
  );
}

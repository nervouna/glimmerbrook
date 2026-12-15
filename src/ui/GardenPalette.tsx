import { ScoreBox } from './ScoreBox';
import { GuestGuide } from './GuestSong';
import { GUEST_LIMIT } from '../sim/guests';
import { GARDEN_COLORS, GARDEN_DESIGNS, GARDEN_TINTS } from '../content/garden';
import { gardenLayout } from '../game/gardenLayout';
import { useGameStore } from '../game/store';
import { DICTIONARIES, translateKey } from '../i18n';
import { gardenTouch } from '../i18n/gardenTouch';
import { GardenIcon } from './GardenIcon';
import './garden.css';

const steps = ['left', 'up', 'down', 'right'] as const;

function focusWorkbench(node: HTMLDivElement | null) {
  node?.focus({ preventScroll: true });
}

export function GardenPalette() {
  const view = useGameStore((s) => s.garden);
  const send = useGameStore((s) => s.actions?.gardenCommand);
  const locale = useGameStore((s) => s.locale);
  if (!view || !send) return null;
  if (view.score) return <ScoreBox view={view.score} />;

  const { guests, garden: copy, score, field } = DICTIONARIES[locale];
  const touch = gardenTouch[locale];
  const { compact, right, bottom } = gardenLayout(window.innerWidth, window.innerHeight);
  const size = { width: right || '100%', height: bottom || '100%' };
  if (view.invitation) {
    return (
      <div className={compact ? 'garden-workbench garden-compact' : 'garden-workbench'}
        ref={focusWorkbench} tabIndex={-1} style={compact ? size : undefined}
        onKeyDown={(event) => {
          if (event.target instanceof HTMLButtonElement && ['Enter', ' '].includes(event.key)) {
            event.stopPropagation();
          }
        }}>
        <aside className="glimmer-wood-frame garden-palette garden-invite" aria-label={copy.title}>
          <header>
            <GardenIcon design="berry_basket" tint="rose" />
            <h2>{copy.designs.berry_basket}</h2>
            <button type="button" onClick={() => send('toggle')}>{copy.done} <kbd>B</kbd></button>
          </header>
          <button type="button" className="garden-primary" onClick={() => send('place')}>
            {field.placeNow} <kbd>Space</kbd>
          </button>
          <button type="button" onClick={() => send('customize')}>{field.arrange}</button>
        </aside>
      </div>
    );
  }
  const tomorrow = view.forecast.slice(0, GUEST_LIMIT);
  const names = tomorrow.map(({ id }) => guests.species[id].name);
  const { piece, issue, existing, feedback, canUndo, progress } = view;
  const { used, capacity, next } = progress;
  const hint = next ? translateKey(locale, `garden.${next.goal}`, next) : copy.complete;
  const messages = compact ? touch : copy;
  let status = messages.ready;
  if (existing) status = copy.designs[existing.design];
  if (issue) status = messages[issue];
  if (feedback) status = copy[feedback];

  return (
    <div
      className={compact ? 'garden-workbench garden-compact' : 'garden-workbench'}
      key={view.guide ? 'guide' : 'editor'}
      ref={focusWorkbench}
      tabIndex={-1}
      style={compact ? size : undefined}
      onKeyDown={(event) => {
        const button = event.target instanceof HTMLButtonElement;
        if (event.key === 'Tab' || (button && (event.key === 'Enter' || event.key === ' '))) {
          event.stopPropagation();
        }
      }}
      onClick={(event) => {
        if (event.detail) focusWorkbench(event.currentTarget);
      }}
    >
      {view.guide ? <GuestGuide view={view} send={send} copy={guests} /> : (
        <aside
          className="glimmer-wood-frame garden-palette garden-editor"
          aria-label={copy.title}
          data-testid="garden-studio"
        >
          <header>
            <h2>{copy.title}</h2>
            <button
              className="garden-guide-toggle" type="button" onClick={() => send('guide')}
              title={names.join(locale === 'en' ? ', ' : '、')}
            >
              <span>{compact ? touch.guide : guests.guide} <kbd>H</kbd></span>
              <span>{guests.next} {tomorrow.length}/{GUEST_LIMIT}</span>
            </button>
            <button type="button" className="garden-music" onClick={() => send('score')} data-testid="garden-score">
              <GardenIcon design="reed_harp" tint="honey" />
              {compact ? touch.music : score.title} <kbd>L</kbd>
            </button>
            <button type="button" className="garden-done" onClick={() => send('toggle')} data-testid="garden-exit">
              {copy.done} <kbd>B</kbd>
            </button>
          </header>
          <div className="garden-design">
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
              <button
                type="button" onClick={() => send('rotate')} data-testid="garden-rotate"
                aria-label={`${touch.rotate} ${piece.rotation * 90}°`}
              >
                ↻ {piece.rotation * 90}° <kbd>R</kbd>
              </button>
              <div className="garden-tints">
                {GARDEN_TINTS.map((tint) => {
                  const colors = GARDEN_COLORS[tint];
                  return (
                    <button
                      key={tint} type="button" aria-label={copy.tints[tint]}
                      aria-pressed={piece.tint === tint}
                      data-testid={`garden-tint-${tint}`}
                      onClick={() => send({ tint })}
                    >
                      <i style={{ backgroundColor: colors.base, borderColor: colors.shade, color: colors.trim }} />
                      <span>{copy.tints[tint]}</span>
                    </button>
                  );
                })}
                <kbd>T</kbd>
              </div>
            </div>
            <div className="garden-status" role="status" data-invalid={Boolean(issue)}>
              <span>{issue ? '×' : '✓'} {status}</span>
              {existing && (
                <button type="button" onClick={() => send('sample')}>{copy.sample} <kbd>F</kbd></button>
              )}
            </div>
          </div>
          <div className="garden-actions">
            <div className="garden-steps" role="group" aria-label={touch.move}>
              {steps.map((step) => (
                <button
                  type="button" key={step} aria-label={touch[step]} data-testid={`garden-${step}`}
                  onClick={() => send(step)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M3 3h14v4H10l11 11-3 3L7 10v7H3z" fill="currentColor" />
                  </svg>
                </button>
              ))}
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
              <button type="button" aria-label={copy.ccw} onClick={() => send('ccw')}>↶ <kbd>Q</kbd></button>
              <button type="button" onClick={() => send('view')} aria-pressed={view.overview}>
                {view.overview ? copy.near : copy.overview} <kbd>V</kbd>
              </button>
              <button type="button" aria-label={copy.cw} onClick={() => send('cw')}><kbd>E</kbd> ↷</button>
            </div>
          </div>
          <footer>{copy.controls}</footer>
        </aside>
      )}
    </div>
  );
}

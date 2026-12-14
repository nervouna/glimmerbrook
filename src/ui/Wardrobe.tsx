import { useState, type Ref } from 'react';
import { APPEARANCE_CHOICES, DEFAULT_APPEARANCE, HAIR, SKIN, type Appearance } from '../content/appearance';
import { useGameStore } from '../game/store';
import { DICTIONARIES, type Locale } from '../i18n';
import { FarmerPortrait } from './FarmerPortrait';
import './wardrobe.css';

const views = ['front', 'profileRight', 'back', 'profileLeft'] as const;
const groups: (keyof Appearance)[] = ['skin', 'hair', 'tint', 'hat', 'outfit'];

function Swatch({ group, look }: { group: keyof Appearance; look: Appearance }) {
  if (group === 'hair') return <FarmerPortrait look={{ ...look, hat: 'bare' }} detail="head" />;
  if (group === 'hat') return <FarmerPortrait look={look} detail="head" />;
  if (group === 'outfit') return <FarmerPortrait look={look} detail="coat" />;
  if (group === 'skin') {
    const [tone, shade, blush] = SKIN[look.skin];
    return (
      <svg viewBox="0 0 20 12" shapeRendering="crispEdges" aria-hidden="true">
        <path fill={shade} d="M2 1h16v1h1v8h-1v1H2v-1H1V2h1z" />
        <path fill={tone} d="M3 1h14v1h1v6h-1v1H3V8H2V2h1z" />
        <path fill={blush} d="M12 6h2v1h-2zM15 5h1v1h-1z" />
      </svg>
    );
  }
  const [root, tint, shine] = HAIR[look.tint];
  return (
    <svg viewBox="0 0 20 12" shapeRendering="crispEdges" aria-hidden="true">
      <path fill={root} d="M3 1h14v6h-2v2h-4v2H3V9H1V4h2z" />
      <path fill={tint} d="M4 1h12v5h-2v2h-4v2H3V8H2V4h2z" />
      <path fill={shine} d="M4 4h4v2H4zM9 3h4v1H9z" />
    </svg>
  );
}

function StitchIcon({ kind }: { kind: 'lock' | 'check' | 'hanger' }) {
  const paths = {
    lock: 'M3 6V3h1V2h1V1h4v1h1v1h1v3h1v7H2V6zM5 6h4V3H5zM6 8v3h2V8z',
    check: 'M1 6h2v2h2V6h2V4h2V2h3v3h-2v2H8v2H6v2H3V9H1z',
    hanger: 'M5 1h4v1h1v3H9v1H8v1h2v1h2v1h2v4H0V9h2V8h2V7h2V5h2V3H6v1H4V2h1zM2 11h10v-1H9V9H5v1H2z',
  };
  return (
    <svg viewBox="0 0 14 14" aria-hidden="true" shapeRendering="crispEdges">
      <path fill="currentColor" fillRule="evenodd" d={paths[kind]} />
    </svg>
  );
}

interface EntryProps {
  ref: Ref<HTMLButtonElement>;
  locale: Locale;
  onOpen: () => void;
}

export function WardrobeEntry({ ref, locale, onOpen }: EntryProps) {
  const look = useGameStore(s => s.appearance);
  const actions = useGameStore(s => s.actions);
  const copy = DICTIONARIES[locale].wardrobe;
  return (
    <button
      ref={ref} type="button" className="wardrobe-entry" data-testid="wardrobe-open"
      onClick={() => {
        onOpen();
        actions?.previewAppearance(look);
      }}
    >
      <FarmerPortrait look={look} />
      <span>{copy.title}<small>{copy.options[look.hat]} / {copy.options[look.outfit]}</small></span>
      <StitchIcon kind="hanger" />
    </button>
  );
}

export function Wardrobe({ locale }: { locale: Locale }) {
  const [turn, setTurn] = useState(0);
  const draft = useGameStore(s => s.wardrobeDraft);
  const actions = useGameStore(s => s.actions);
  const worn = useGameStore(s => s.appearance);
  const bonded = useGameStore(s => s.guestBond);
  const harvested = useGameStore(s => s.totalCropsHarvested > 0);
  if (!draft) return null;
  const copy = DICTIONARIES[locale].wardrobe;
  const view = copy[views[turn]!];
  const description = groups.map(key => copy.options[draft[key]]).join(', ');
  const changed = groups.some(key => draft[key] !== worn[key]);

  function rotate(step: number) {
    actions?.playUiClick();
    setTurn((turn + step + views.length) % views.length);
  }

  return (
    <section className="wardrobe" aria-label={copy.title} data-testid="wardrobe">
      <div className="wardrobe-mirror">
        <h3><StitchIcon kind="hanger" />{copy.title}</h3>
        <figure role="img" aria-label={`${view}, ${description}`}>
          <FarmerPortrait look={draft} turn={turn} />
        </figure>
        <div className="wardrobe-turn">
          <button type="button" aria-label={copy.left} data-testid="wardrobe-left" onClick={() => rotate(-1)}>↶</button>
          <span aria-live="polite">{view}</span>
          <button type="button" aria-label={copy.right} data-testid="wardrobe-right" onClick={() => rotate(1)}>↷</button>
        </div>
      </div>
      <div className="wardrobe-samples">
        {groups.map(group => {
          let hint = '';
          if (group === 'hat' && !bonded) hint = copy.bondHint;
          if (group === 'outfit' && !harvested) hint = copy.harvestHint;
          return (
            <fieldset key={group}>
              <legend>
                {copy.groups[group]}
                <span>{copy.worn} {copy.options[worn[group]]}</span>
              </legend>
              <div className="wardrobe-options">
                {APPEARANCE_CHOICES[group].map(option => {
                  const selected = option === draft[group];
                  const locked = (option === 'songbird' && !bonded) || (option === 'harvest' && !harvested);
                  const next = { ...draft, [group]: option };
                  const label = copy.options[option];
                  return (
                    <button
                      key={option} type="button" data-testid={`wardrobe-${group}-${option}`}
                      aria-pressed={selected} aria-disabled={locked}
                      aria-label={locked ? `${label}, ${copy.locked}` : label}
                      aria-describedby={locked ? `wardrobe-${group}-hint` : undefined}
                      autoFocus={group === 'skin' && selected}
                      title={locked ? hint : label}
                      onClick={() => {
                        if (!locked) actions?.previewAppearance(next);
                      }}
                    >
                      <Swatch look={next} group={group} />
                      <span>{label}</span>
                      {selected && <b><StitchIcon kind="check" /></b>}
                      {locked && <b><StitchIcon kind="lock" /></b>}
                    </button>
                  );
                })}
              </div>
              {hint && <p id={`wardrobe-${group}-hint`}><StitchIcon kind="lock" />{hint}</p>}
            </fieldset>
          );
        })}
      </div>
      <footer>
        <button type="button" data-testid="wardrobe-reset" onClick={() => actions?.previewAppearance(DEFAULT_APPEARANCE)}>
          {copy.reset}
        </button>
        <span role="status">{changed ? copy.preview : copy.worn}</span>
        <button type="button" data-testid="wardrobe-cancel" onClick={() => actions?.previewAppearance(null)}>
          {copy.cancel}
        </button>
        <button type="button" data-testid="wardrobe-apply" onClick={() => actions?.applyAppearance()}>
          <StitchIcon kind="check" />{copy.apply}
        </button>
      </footer>
    </section>
  );
}

import { useState } from 'react';
import { CROP_LIST, type CropDefinition, type CropId } from '../content/crops';
import { FESTIVAL_DAY, FESTIVALS } from '../content/festivals';
import { t, translateKey, type Locale } from '../i18n';
import { plantingCopy } from '../i18n/planting';
import { projectPlanting, type PlantingDate } from '../sim/plantingCalendar';
import type { Season } from '../sim/state';
import { DAYS_PER_SEASON, SEASON_ORDER } from '../sim/time';
import { ItemIcon } from './ItemIcon';
import './planting.css';

type Plan = ReturnType<typeof projectPlanting>;

interface PlannerProps {
  locale: Locale;
  today: PlantingDate;
  sellMultiplier: number;
  onPlayUiClick: () => void;
}

function dateLabel(locale: Locale, date: PlantingDate) {
  const season = t(locale, `seasons.${date.season}`);
  return locale === 'en' ? `${season} ${date.day}` : `${season}${date.day}日`;
}

function yieldLabel(locale: Locale, crop: CropDefinition) {
  const copy = plantingCopy[locale];
  const amount = copy.yield.replace('{count}', String(crop.yieldCount));
  const repeat = crop.regrowDays
    ? copy.regrowth.replace('{days}', String(crop.regrowDays))
    : copy.once;
  const tool = crop.requiresSickle ? ` (${t(locale, 'tools.sickle')})` : '';
  return [amount, repeat].join(locale === 'en' ? ', ' : '，') + tool;
}

function netLabel(net: number) {
  return `${net > 0 ? '+' : ''}${net} g`;
}

function LateNotice({ locale }: { locale: Locale }) {
  const copy = plantingCopy[locale];
  return <strong className="planting-late">{copy.tooLate}{locale === 'en' ? '. ' : '。'}{copy.advice}</strong>;
}

export function SeedPreview({ locale, plan }: { locale: Locale; plan: Plan }) {
  const copy = plantingCopy[locale];
  const first = plan.harvests[0];
  return (
    <span className="seed-preview" data-testid={`seed-preview-${plan.crop.id}`}>
      {first ? (
        <b>{copy.first} {dateLabel(locale, first)}</b>
      ) : (
        <LateNotice locale={locale} />
      )}
      <span>{yieldLabel(locale, plan.crop)} / {copy.net} {netLabel(plan.net)}</span>
    </span>
  );
}

export function AlmanacPlanner(props: PlannerProps) {
  const [open, setOpen] = useState(false);
  const copy = plantingCopy[props.locale];
  return (
    <section className="planting" data-season={props.today.season}>
      <button
        type="button"
        className="planting-toggle"
        data-testid="planting-toggle"
        aria-expanded={open}
        onClick={() => {
          props.onPlayUiClick();
          setOpen(!open);
        }}
      >
        <ItemIcon itemId="seed_turnip" size={26} />
        <strong>{copy.title}</strong>
        <span>{copy.today} {dateLabel(props.locale, props.today)}</span>
        <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {open && <PlantingPlanner {...props} />}
    </section>
  );
}

export function PlantingPlanner({ locale, today, sellMultiplier, onPlayUiClick }: PlannerProps) {
  const [sow, setSow] = useState(today);
  const [choice, setChoice] = useState<CropId | null>(null);
  const copy = plantingCopy[locale];
  const plans = CROP_LIST.filter((crop) => crop.seasons.includes(sow.season))
    .map((crop) => projectPlanting(crop, sow, sellMultiplier));
  const selected = plans.find((plan) => plan.crop.id === choice)
    ?? plans.find((plan) => plan.harvests.length > 0)
    ?? plans[0]!;

  function chooseDate(date: PlantingDate) {
    onPlayUiClick();
    setSow(date);
    if (date.season !== sow.season && !selected.crop.seasons.includes(date.season)) {
      setChoice(null);
    }
  }

  return (
    <div className="planting-sheet" data-season={sow.season} data-testid="planting-planner">
      <div className="planting-seasons">
        {SEASON_ORDER.map((season) => (
          <button
            key={season}
            type="button"
            data-season={season}
            aria-pressed={season === sow.season}
            onClick={() => chooseDate({ season, day: sow.day })}
          >
            {t(locale, `seasons.${season}`)}
          </button>
        ))}
        <button type="button" onClick={() => chooseDate(today)}>{copy.today}</button>
      </div>

      <div className="planting-layout">
        <div>
          <SeasonGrid locale={locale} season={sow.season} sow={sow} today={today} plan={selected} onPick={chooseDate} />
          {selected.lastSow.season !== sow.season && (
            <SeasonGrid
              locale={locale}
              season={selected.lastSow.season}
              sow={sow}
              today={today}
              plan={selected}
              onPick={chooseDate}
            />
          )}
          <div className="planting-legend">
            <span><ItemIcon itemId={selected.crop.seedItemId} size={18} /> {copy.sow}</span>
            <span><ItemIcon itemId={selected.crop.id} size={18} /> {copy.harvest}</span>
            <span><i className="planting-flag" /> {copy.festival}</span>
          </div>
        </div>
        <SeedPacket locale={locale} plan={selected} />
      </div>

      <div className="planting-options" role="group" aria-label={copy.compare}>
        {plans.map((plan) => (
          <button
            key={plan.crop.id}
            type="button"
            data-testid={`packet-${plan.crop.id}`}
            aria-pressed={selected === plan}
            onClick={() => {
              onPlayUiClick();
              setChoice(plan.crop.id);
            }}
          >
            <ItemIcon itemId={plan.crop.id} size={24} />
            <strong>{translateKey(locale, plan.crop.nameKey)}</strong>
            {plan.harvests[0] ? (
              <span>{copy.harvest} {dateLabel(locale, plan.harvests[0])}</span>
            ) : (
              <span className="planting-late">{copy.tooLate}</span>
            )}
            <b>{copy.net} {netLabel(plan.net)}</b>
          </button>
        ))}
      </div>
      <p>{copy.assumptions} {copy.risk}</p>
    </div>
  );
}

interface GridProps {
  locale: Locale;
  season: Season;
  sow: PlantingDate;
  today: PlantingDate;
  plan: Plan;
  onPick: (date: PlantingDate) => void;
}

function SeasonGrid({ locale, season, sow, today, plan, onPick }: GridProps) {
  const copy = plantingCopy[locale];
  const festival = translateKey(locale, FESTIVALS[season].nameKey);
  return (
    <div className="planting-month" data-season={season}>
      <strong>{t(locale, `seasons.${season}`)}</strong>
      <span><i className="planting-flag" /> {festival}</span>
      <div className="planting-days">
        {Array.from({ length: DAYS_PER_SEASON }, (_, index) => {
          const day = index + 1;
          const date = { season, day };
          const current = today.season === season && today.day === day;
          const planting = sow.season === season && sow.day === day;
          const harvest = plan.harvests.some((pick) => pick.season === season && pick.day === day);
          const labels = [dateLabel(locale, date)];
          if (current) labels.push(copy.today);
          if (planting) labels.push(copy.sow);
          if (harvest) labels.push(copy.harvest);
          if (day === FESTIVAL_DAY) labels.push(festival);
          return (
            <button
              type="button"
              key={day}
              aria-label={labels.join(', ')}
              aria-current={current ? 'date' : undefined}
              aria-pressed={planting}
              className={harvest ? 'planting-ripe' : undefined}
              data-testid={`sow-${season}-${day}`}
              onClick={() => onPick(date)}
            >
              {day}
              {day === FESTIVAL_DAY && <i className="planting-flag" />}
              {planting && <ItemIcon itemId={plan.crop.seedItemId} size={18} />}
              {harvest && (
                <span data-testid={`harvest-${season}-${day}`}>
                  <ItemIcon itemId={plan.crop.id} size={18} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SeedPacket({ locale, plan }: { locale: Locale; plan: Plan }) {
  const copy = plantingCopy[locale];
  const { crop, harvests, seedCost, unitPrice, itemCount, gross, net } = plan;
  return (
    <article className="planting-packet" aria-live="polite" aria-atomic="true">
      <div className="planting-portrait">
        <ItemIcon itemId={crop.id} size={48} />
        <div>
          <h3>{translateKey(locale, crop.nameKey)}</h3>
          {crop.seasons.map((season) => t(locale, `seasons.${season}`)).join(' / ')}
        </div>
      </div>
      <div>
        {copy.grow.replace('{days}', String(crop.daysToGrow))} / {yieldLabel(locale, crop)}
      </div>
      <strong>{copy.lastSow} {dateLabel(locale, plan.lastSow)}</strong>
      {harvests.length ? (
        <div>{copy.harvest} {harvests.map((date) => dateLabel(locale, date)).join(locale === 'en' ? ', ' : '、')}</div>
      ) : (
        <LateNotice locale={locale} />
      )}
      <dl>
        <div><dt>{copy.seedCost}</dt><dd>{seedCost} g</dd></div>
        <div><dt>{copy.gross} ({itemCount} × {unitPrice} g)</dt><dd>{gross} g</dd></div>
        <div><dt>{copy.net}</dt><dd>{netLabel(net)}</dd></div>
      </dl>
    </article>
  );
}

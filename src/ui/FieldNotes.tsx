import { CROPS, type CropDefinition } from '../content/crops';
import { getItemDef } from '../content/items';
import { useGameStore } from '../game/store';
import { t, translateKey, type Locale } from '../i18n';
import { harvestMorning, type FieldHint } from '../sim/fieldHint';
import { HOTBAR_SIZE } from '../sim/inventory';
import type { CalendarState, ItemStack } from '../sim/state';
import { createCalendarState, LATE_NIGHT_WARN_MINUTE } from '../sim/time';
import { GardenIcon } from './GardenIcon';
import { ItemIcon } from './ItemIcon';
import './fieldNotes.css';

type Input = 'touch' | 'gamepad' | 'pointer' | 'keyboard';

function primaryKey(locale: Locale, input: Input) {
  if (input === 'touch') return `● ${t(locale, 'touch.primary')}`;
  if (input === 'gamepad') return 'A';
  if (input === 'pointer') return t(locale, 'field.click');
  return 'Space';
}

function firstSeed(inventory: Array<ItemStack | null>, selected: number, warmed: boolean) {
  const usable = (stack: ItemStack | null) => {
    const item = stack && getItemDef(stack.itemId);
    if (item?.category !== 'seed' || !item.cropId) return false;
    return warmed || CROPS[item.cropId].seasons.includes('spring');
  };
  if (usable(inventory[selected] ?? null)) return selected;
  return inventory.findIndex(usable);
}

function Invitation({ locale, input, hint }: { locale: Locale; input: Input; hint: FieldHint | null }) {
  const basket = hint?.basket;
  const minute = useGameStore((s) => s.minuteOfDay);
  let key = 'F';
  if (input === 'touch') key = t(locale, 'touch.interact');
  if (input === 'gamepad') key = 'X';
  if (hint?.arrival === 'bathReady') return <>{t(locale, 'field.morningVisit')}</>;
  if (hint?.arrival === 'away') return <>{t(locale, 'field.returnVisit')}</>;
  if (hint?.arrival === 'firstDuet') return <>{t(locale, 'field.encore')}</>;
  if (hint?.arrival === 'visitor') {
    return <strong>{translateKey(locale, 'field.reply', { key })}</strong>;
  }
  const evening = minute >= 16 * 60;
  const late = minute >= LATE_NIGHT_WARN_MINUTE;
  const garden = input !== 'touch' && input !== 'gamepad' ? t(locale, 'field.gardenKey') : t(locale, 'garden.title');
  let idea = translateKey(locale, 'field.basket', { garden });
  if (evening || basket) idea = t(locale, 'field.fishing');
  if (late) idea = '';
  let title = t(locale, 'field.after');
  if (basket) title = t(locale, 'field.invited');
  if (late) title = t(locale, 'field.late');
  const brief = evening ? t(locale, 'field.fishing') : t(locale, 'field.invite');
  return (
    <>
      <strong className="field-outlook">{title}</strong>
      {idea && <div className="field-idea">
        {evening || basket
          ? <ItemIcon itemId="tool_fishing_rod" size={24} />
          : <GardenIcon design="berry_basket" tint="rose" />}
        <span>{idea}</span>
      </div>}
      <span className="field-bed">{translateKey(locale, 'field.bed', { key })}</span>
      <div className="field-brief">
        <span>{late || basket ? title : brief}</span>
        <div className="field-bed"><span className="field-side-trip">{translateKey(locale, 'field.rest', { key })}</span></div>
      </div>
    </>
  );
}

function NextAction({ input, step, hint }: { input: Input; step: number; hint: FieldHint | null }) {
  const locale = useGameStore((s) => s.locale);
  const inventory = useGameStore((s) => s.inventory);
  const selected = useGameStore((s) => s.selectedSlot);
  const water = useGameStore((s) => s.wateringCanWater);
  if (step >= 4) return <>{t(locale, 'objectives.completed')}</>;
  const alreadyWatered = step === 2 && hint?.watered && hint.stage === 'growing';
  if (step === 3 || alreadyWatered) {
    return <Invitation locale={locale} input={input} hint={hint} />;
  }

  const tool = step === 0 ? 'tool_hoe' : 'tool_watering_can';
  const slot = step === 1
    ? firstSeed(inventory, selected, !!hint?.warmed)
    : inventory.findIndex((stack) => stack?.itemId === tool);
  const stack = inventory[slot];
  if (!stack) {
    if (step === 1) return <>{t(locale, 'field.noSeed')}</>;
    const item = t(locale, step === 0 ? 'tools.hoe' : 'tools.watering_can');
    return <>{translateKey(locale, 'field.missing', { item })}</>;
  }
  const item = translateKey(locale, getItemDef(stack.itemId)!.nameKey);
  if (slot >= HOTBAR_SIZE) {
    const row = input === 'touch' ? t(locale, 'field.rows') : 'R';
    return <><kbd>{row}</kbd> {translateKey(locale, 'field.row', { item })}</>;
  }

  if (hint && !hint.inRange) return <>{t(locale, 'field.closer')}</>;
  if (step === 0 && hint && !hint.tillable) return <>{t(locale, 'field.faceGrass')}</>;
  if (step === 1 && !hint?.sowable) return <>{t(locale, 'field.faceSoil')}</>;
  if (step === 2) {
    if (!water) return <>{t(locale, 'field.refill')}</>;
    if (!hint || hint.stage !== 'growing' || hint.watered) return <>{t(locale, 'field.faceCrop')}</>;
  }

  let action = t(locale, 'field.till');
  if (step === 1) action = translateKey(locale, 'field.sow', { seed: item });
  if (step === 2) action = t(locale, 'field.water');
  let select = String(slot + 1);
  if (input === 'gamepad') select = 'LB/RB';
  if (input === 'touch') select = translateKey(locale, 'field.tap', { slot: slot + 1 });
  return (
    <>
      {hint?.followWren && <strong className="field-follow">
        {input === 'touch' || input === 'gamepad' ? t(locale, 'field.follow') : t(locale, 'field.walk')}
      </strong>}
      <div className="field-action">
        <ItemIcon itemId={stack.itemId} size={28} />
        <span>{action}</span>
        <span className="field-steps">
          {slot !== selected && <><kbd>{select}</kbd> → </>}
          <kbd>{primaryKey(locale, input)}</kbd>
        </span>
      </div>
    </>
  );
}

export function FirstMorning({ touch }: { touch: boolean }) {
  const locale = useGameStore((s) => s.locale);
  const step = useGameStore((s) => s.objectiveStep);
  const hint = useGameStore((s) => s.fieldHint);
  const pointer = useGameStore((s) => s.hoveredTile?.inRange === true);
  const gamepad = useGameStore((s) => s.gamepadConnected);
  const actions = useGameStore((s) => s.actions);
  let input: Input = 'keyboard';
  if (pointer) input = 'pointer';
  if (gamepad) input = 'gamepad';
  if (touch) input = 'touch';
  const headlines = ['field.begin', 'field.tilled', 'field.planted', 'field.watered'] as const;
  const title = hint?.arrival ? t(locale, `field.${hint.arrival}`) : t(locale, headlines[step] ?? 'objectives.title');
  const complete = hint?.arrival === 'bathReady' || hint?.arrival === 'away';
  return (
    <aside className={complete ? 'glimmer-hud-top-left' : 'glimmer-hud-top-left field-morning'} data-testid="objective-pill">
      <div className="glimmer-objective-pill">
        <div className="glimmer-objective-header">
          <span className="glimmer-objective-title">
            {title}
          </span>
          <div className="glimmer-objective-meta">
            <span className="glimmer-objective-step-badge">{Math.min(4, step + 1)}/4</span>
            <button
              type="button"
              className="glimmer-icon-close-btn"
              aria-label={t(locale, 'objectives.dismiss')}
              title={t(locale, 'objectives.dismiss')}
              onClick={() => actions?.dismissObjective()}
            >×</button>
          </div>
        </div>
        <div className="glimmer-objective-desc" aria-live="polite">
          <NextAction step={step} hint={hint} input={input} />
        </div>
      </div>
    </aside>
  );
}

function status(locale: Locale, hint: FieldHint, crop: CropDefinition) {
  if (hint.stage === 'withered') return t(locale, 'field.clear');
  if (hint.stage === 'ready') return t(locale, crop.requiresSickle ? 'field.sickle' : 'field.ripe');
  if (hint.stage === 'seed') {
    if (!hint.inRange) return t(locale, 'field.closer');
    if (hint.sowable) return t(locale, 'field.sowHere');
    return t(locale, hint.tillable ? 'field.tillHere' : 'field.soil');
  }
  if (hint.stage === 'regrowing') return t(locale, 'field.regrowing');
  return '';
}

function outlook(locale: Locale, hint: FieldHint, crop: CropDefinition, today: CalendarState) {
  if (hint.stage === 'withered') return '';
  const ready = hint.stage === 'ready';
  if (ready && !harvestMorning(today, crop, 1, hint.warmed)) return t(locale, 'field.last');
  const days = ready ? crop.regrowDays : hint.days;
  if (days === null) return '';
  const morning = harvestMorning(today, crop, days, hint.warmed);
  if (!morning) return t(locale, 'field.loss');
  let date = translateKey(locale, 'field.date', {
    season: t(locale, `seasons.${morning.season}`), day: morning.day,
  });
  if (today.year !== morning.year) date = translateKey(locale, 'field.year', { year: morning.year, date });
  if (ready) return translateKey(locale, 'field.pick', { date });
  const details = [translateKey(locale, 'field.daily', { date })];
  if (crop.regrowDays) details.push(translateKey(locale, 'field.again', { days: crop.regrowDays }));
  return details.join(locale === 'en' ? ', ' : '，');
}

export function CropCue() {
  const locale = useGameStore((s) => s.locale);
  const hint = useGameStore((s) => s.fieldHint);
  const year = useGameStore((s) => s.year);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  if (!hint?.cropId) return null;
  const crop = CROPS[hint.cropId];
  const today = createCalendarState(year, season, day, 0);
  const seed = hint.stage === 'seed';
  const alive = hint.stage !== 'withered';
  const wrongSeason = seed && !hint.warmed && !crop.seasons.includes(season);
  const forecast = wrongSeason ? t(locale, 'field.wrongSeason') : outlook(locale, hint, crop, today);
  const moisture = alive && (!seed || hint.sowable);
  const dry = hint.stage === 'ready' ? 'field.dry' : 'field.thirsty';
  return (
    <aside className="field-cue" data-testid="crop-cue">
      <ItemIcon itemId={seed ? crop.seedItemId : crop.id} size={32} />
      <div>
        <div className="field-state">
          <strong>{translateKey(locale, seed ? crop.seedNameKey : crop.nameKey)}</strong>
          {!wrongSeason && status(locale, hint, crop)}
          {moisture && <span className={hint.watered ? 'is-wet' : 'is-dry'}>
            {t(locale, hint.watered ? 'field.wet' : dry)}
          </span>}
          {alive && hint.warmed && <span>{t(locale, 'field.heat')}</span>}
        </div>
        {forecast && <div>{forecast}</div>}
      </div>
    </aside>
  );
}

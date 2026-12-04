import { type ToastTone, useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import type { ZoneId } from '../sim/state';
import { REST_BENCH_MAX_MINUTE, formatClock } from '../sim/time';

export type RestLightingMoodKey =
  | 'restBench.moodDawn'
  | 'restBench.moodMorning'
  | 'restBench.moodAfternoon'
  | 'restBench.moodGoldenHour'
  | 'restBench.moodDusk'
  | 'restBench.moodNight';

export function resolveRestLightingMoodKey(minuteOfDay: number): RestLightingMoodKey {
  if (minuteOfDay < 480) {
    return 'restBench.moodDawn';
  }
  if (minuteOfDay < 690) {
    return 'restBench.moodMorning';
  }
  if (minuteOfDay < 960) {
    return 'restBench.moodAfternoon';
  }
  if (minuteOfDay < 1140) {
    return 'restBench.moodGoldenHour';
  }
  if (minuteOfDay < 1260) {
    return 'restBench.moodDusk';
  }
  return 'restBench.moodNight';
}

export interface RestBenchOverlayProps {
  open: boolean;
  locale: Locale;
  benchLabelKey: string;
  zoneId: ZoneId;
  minuteOfDay: number;
  restFadePulse: number;
  toast: {
    messageKey: string;
    params?: Record<string, string | number>;
    titleKey?: string;
    tone?: ToastTone;
  } | null;
  onRestAdvance: () => void;
  onStandUp: () => void;
}

export function RestBenchOverlay({
  open,
  locale,
  benchLabelKey,
  zoneId,
  minuteOfDay,
  restFadePulse,
  toast,
  onRestAdvance,
  onStandUp,
}: RestBenchOverlayProps) {
  if (!open) {
    return null;
  }

  const moodKey = resolveRestLightingMoodKey(minuteOfDay);
  const tooLate = minuteOfDay >= REST_BENCH_MAX_MINUTE;
  const locationText = `${translateKey(locale, benchLabelKey)} · ${translateKey(locale, `zones.${zoneId}`)}`;

  return (
    <div className="glimmer-rest-layer" data-testid="rest-bench-layer">
      {restFadePulse > 0 && (
        <div key={restFadePulse} className="glimmer-rest-warm-fade" aria-hidden="true" />
      )}

      {toast && (
        <div className="glimmer-hud-top-center">
          <div
            className={`glimmer-toast-pill${toast.tone === 'warn' ? ' is-warn' : toast.tone === 'danger' ? ' is-danger' : ''}`}
            role="status"
            data-testid="rest-bench-toast"
          >
            {toast.titleKey && (
              <div className="glimmer-toast-title">{translateKey(locale, toast.titleKey)}</div>
            )}
            <div className="glimmer-toast-body">
              {translateKey(locale, toast.messageKey, toast.params)}
            </div>
          </div>
        </div>
      )}

      <div
        className="glimmer-rest-bench-bar"
        role="region"
        aria-label={translateKey(locale, benchLabelKey)}
        data-testid="rest-bench-overlay"
      >
        <div className="glimmer-rest-bench-info">
          <span className="glimmer-rest-bench-location">{locationText}</span>
          <span className="glimmer-rest-bench-clock">{formatClock(minuteOfDay)}</span>
          <span className="glimmer-rest-bench-mood">{t(locale, moodKey)}</span>
        </div>

        <div className="glimmer-rest-bench-actions">
          <button
            type="button"
            className="glimmer-primary-btn glimmer-btn-compact"
            data-testid="rest-bench-advance-btn"
            disabled={tooLate}
            onClick={(e) => {
              e.currentTarget.blur();
              onRestAdvance();
            }}
          >
            {t(locale, tooLate ? 'restBench.tooLateBtn' : 'restBench.advanceBtn')}
          </button>
          <button
            type="button"
            className="glimmer-secondary-btn glimmer-btn-xs"
            data-testid="rest-bench-stand-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onStandUp();
            }}
          >
            {t(locale, 'restBench.standBtn')} (Esc)
          </button>
        </div>

        <span className="glimmer-rest-bench-hint">{t(locale, 'restBench.hint')}</span>
      </div>
    </div>
  );
}

export function ConnectedRestBenchOverlay() {
  const open = useGameStore((s) => s.restBenchOpen);
  const locale = useGameStore((s) => s.locale);
  const benchLabelKey = useGameStore((s) => s.restBenchLabelKey);
  const zoneId = useGameStore((s) => s.zone);
  const minuteOfDay = useGameStore((s) => s.minuteOfDay);
  const restFadePulse = useGameStore((s) => s.restFadePulse);
  const actions = useGameStore((s) => s.actions);

  return (
    <RestBenchOverlay
      open={open}
      locale={locale}
      benchLabelKey={benchLabelKey}
      zoneId={zoneId}
      minuteOfDay={minuteOfDay}
      restFadePulse={restFadePulse}
      toast={null}
      onRestAdvance={() => actions?.restOnBench()}
      onStandUp={() => actions?.standUpFromBench()}
    />
  );
}

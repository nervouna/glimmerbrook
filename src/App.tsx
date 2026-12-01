import { useMemo, useState } from 'react';
import { PALETTE, sampleLightingState } from './content/palette';
import { DEFAULT_LOCALE, t, type Locale } from './i18n';
import { createInitialWorldState } from './sim/grid';
import { formatClock } from './sim/time';

export function App() {
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);
  const world = useMemo(() => createInitialWorldState(1024), []);
  const lighting = useMemo(
    () => sampleLightingState(world.calendar.minuteOfDay, world.calendar.season, world.weather),
    [world.calendar.minuteOfDay, world.calendar.season, world.weather],
  );

  const toggleLocale = () => {
    setLocale((prev) => (prev === 'zh-CN' ? 'en' : 'zh-CN'));
  };

  return (
    <div className="glimmer-viewport" style={{ backgroundColor: PALETTE.creamPlaster }}>
      <div
        id="glimmer-canvas-mount"
        className="glimmer-canvas-mount"
        style={{
          background: `linear-gradient(160deg, ${lighting.skyColor} 0%, ${PALETTE.springGrassLight} 55%, ${PALETTE.springGrassMid} 100%)`,
        }}
      />
      <div className="glimmer-ui-overlay">
        <header className="glimmer-shell-card">
          <div>
            <h1>{t(locale, 'app.title')}</h1>
            <p>{t(locale, 'app.subtitle')}</p>
          </div>
          <div className="glimmer-shell-meta">
            <span>{t(locale, 'zones.homestead')}</span>
            <span>
              {t(locale, `seasons.${world.calendar.season}`)} ·{' '}
              {t(locale, 'hud.dayLabel').replace('{day}', String(world.calendar.day))} ·{' '}
              {formatClock(world.calendar.minuteOfDay)}
            </span>
            <span>{t(locale, `weather.${world.weather}`)}</span>
            <button type="button" className="glimmer-locale-btn" onClick={toggleLocale}>
              {t(locale, 'app.languageLabel')}: {t(locale, 'app.localeName')}
            </button>
          </div>
        </header>
      </div>
    </div>
  );
}

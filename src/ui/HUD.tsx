import type { QATelemetry } from '../game/QAHarness';
import { useGameStore } from '../game/store';
import { t } from '../i18n';
import type { Season, Weather } from '../sim/state';
import { formatClock } from '../sim/time';

export function QATelemetryBadge({ telemetry }: { telemetry: QATelemetry }) {
  return (
    <aside className="glimmer-qa-telemetry" data-testid="qa-telemetry">
      <div>drawCalls: {telemetry.drawCalls}</div>
      <div>triangles: {telemetry.triangles}</div>
      <div>jsFrameMs: {telemetry.jsFrameMs.toFixed(2)}</div>
      <div>renderer: {telemetry.webglRenderer}</div>
      <div>consoleErrors: {telemetry.consoleErrors}</div>
      <div>yaw: {telemetry.cameraYawIndex}</div>
      <div>
        tile: {telemetry.playerTile.x},{telemetry.playerTile.y}
      </div>
      <div>
        lowRes: {telemetry.lowResWidth}x{telemetry.lowResHeight}
      </div>
    </aside>
  );
}

function SeasonGlyph({ season }: { season: Season }) {
  const colors: Record<Season, string> = {
    spring: '#f4a8b8',
    summer: '#4e9644',
    autumn: '#c44d34',
    winter: '#8cc6dc',
  };
  return (
    <span
      className="glimmer-season-dot"
      style={{ backgroundColor: colors[season] }}
      aria-hidden="true"
    />
  );
}

function WeatherGlyph({ season, weather }: { season: Season; weather: Weather }) {
  const isSnow = season === 'winter' && weather === 'rainy';
  if (isSnow) {
    return (
      <svg className="glimmer-hud-icon" viewBox="0 0 16 16" aria-hidden="true">
        <path
          fill="#368ba8"
          d="M7 1h2v5h5v2H9v5H7V8H2V6h5V1zm-3.2 2.2l1.4-1.4L8 4.6l2.8-2.8 1.4 1.4L9.4 6l2.8 2.8-1.4 1.4L8 7.4l-2.8 2.8-1.4-1.4L6.6 6 3.8 3.2z"
        />
      </svg>
    );
  }
  if (weather === 'rainy') {
    return (
      <svg className="glimmer-hud-icon" viewBox="0 0 16 16" aria-hidden="true">
        <path
          fill="#485468"
          d="M4 9h8a3 3 0 0 0 .4-5.97A4 4 0 0 0 4.6 4.2 2.5 2.5 0 0 0 4 9z"
        />
        <path fill="#368ba8" d="M4 11h2v3H4zm3 1h2v3H7zm3-1h2v3h-2z" />
      </svg>
    );
  }
  if (weather === 'breezy') {
    return (
      <svg className="glimmer-hud-icon" viewBox="0 0 16 16" aria-hidden="true">
        <path
          fill="#629c44"
          d="M2 5h8a2 2 0 1 0-2-2h1.5a.5.5 0 1 1 .5.5H2V5zm0 4h10.5a1.5 1.5 0 1 1-1.5 1.5H9.5A3 3 0 1 0 12.5 7.5H2V9zm0 3h6v1.5H2V12z"
        />
      </svg>
    );
  }
  return (
    <svg className="glimmer-hud-icon" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="3.5" fill="#ffb84d" />
      <path
        fill="#d8943a"
        d="M7 1h2v2H7zm0 12h2v2H7zM1 7h2v2H1zm12 0h2v2h-2zM2.8 2.8l1.4-1.4L5.6 2.8 4.2 4.2zm7.6 7.6l1.4-1.4 1.4 1.4-1.4 1.4zM11.8 2.8l1.4 1.4-1.4 1.4-1.4-1.4zM4.2 10.4l1.4 1.4-1.4 1.4-1.4-1.4z"
      />
    </svg>
  );
}

export function HUD() {
  const locale = useGameStore((s) => s.locale);
  const hudVisible = useGameStore((s) => s.hudVisible);
  const paused = useGameStore((s) => s.paused);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  const minuteOfDay = useGameStore((s) => s.minuteOfDay);
  const weather = useGameStore((s) => s.weather);
  const zone = useGameStore((s) => s.zone);
  const toggleLocale = useGameStore((s) => s.toggleLocale);
  const qaTelemetryEnabled = useGameStore((s) => s.qaTelemetryEnabled);
  const qaTelemetry = useGameStore((s) => s.qaTelemetry);

  const showTelemetryBadge = qaTelemetryEnabled && qaTelemetry !== null;
  if (!hudVisible && !showTelemetryBadge) {
    return null;
  }

  const weatherKey =
    season === 'winter' && weather === 'rainy'
      ? ('weather.snowfall' as const)
      : (`weather.${weather}` as const);
  const dayText = t(locale, 'hud.dayLabel').replace('{day}', String(day));

  return (
    <div className="glimmer-ui-overlay">
      {hudVisible && (
        <>
          <aside className="glimmer-hud-top-right" aria-label={t(locale, 'zones.homestead')}>
            <div className="glimmer-hud-pill">
              <div className="glimmer-hud-row">
                <span className="glimmer-zone-badge">{t(locale, `zones.${zone}`)}</span>
                <span className="glimmer-season-chip">
                  <SeasonGlyph season={season} />
                  <span>{t(locale, `seasons.${season}`)}</span>
                  <span>{dayText}</span>
                </span>
              </div>

              <div className="glimmer-hud-row glimmer-hud-row-bottom">
                <span className="glimmer-clock-readout">{formatClock(minuteOfDay)}</span>
                <span className="glimmer-weather-chip">
                  <WeatherGlyph season={season} weather={weather} />
                  <span>{t(locale, weatherKey)}</span>
                </span>
                {paused && <span className="glimmer-paused-tag">{t(locale, 'hud.paused')}</span>}
                <button
                  type="button"
                  className="glimmer-locale-btn"
                  onClick={toggleLocale}
                  title={t(locale, 'app.languageLabel')}
                >
                  {t(locale, 'hud.langToggle')}
                </button>
              </div>
            </div>
          </aside>

          <div className="glimmer-hud-bottom-left" aria-label={t(locale, 'hud.controlsHint')}>
            <div className="glimmer-controls-pill">
              <span className="glimmer-control-item">
                <kbd className="glimmer-kbd">WASD</kbd>
                <span>{t(locale, 'hud.move')}</span>
              </span>
              <span className="glimmer-control-item">
                <kbd className="glimmer-kbd">Q / E</kbd>
                <span>{t(locale, 'hud.rotate')}</span>
              </span>
              <span className="glimmer-control-item">
                <kbd className="glimmer-kbd">Shift</kbd>
                <span>{t(locale, 'hud.stroll')}</span>
              </span>
            </div>
          </div>
        </>
      )}

      {showTelemetryBadge && <QATelemetryBadge telemetry={qaTelemetry} />}
    </div>
  );
}

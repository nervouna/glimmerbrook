import { useState } from 'react';
import { NPCS } from '../content/npcs';
import { type ActiveToast, useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import { evaluateSketchChecklist } from '../sim/sketches';
import type { DailySketchState, Season, Weather, ZoneId } from '../sim/state';
import { formatClock } from '../sim/time';

function CameraMiniGlyph() {
  return (
    <svg className="glimmer-hud-icon" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#4f3222" d="M5 3h6v1h3v9H2V4h3V3z" />
      <path fill="#efe4cf" d="M3 5h10v7H3V5z" />
      <path fill="#4f3222" d="M6 6h4v5H6V6z" />
      <path fill="#5ec2c6" d="M7 7h2v3H7V7z" />
      <path fill="#ffb84d" d="M11 6h1v1h-1V6z" />
    </svg>
  );
}

export interface PhotoModeOverlayProps {
  open: boolean;
  locale: Locale;
  season: Season;
  day: number;
  photoZoom: number;
  frameEnabled: boolean;
  shutterPulse: number;
  toast: ActiveToast | null;
  minuteOfDay?: number;
  weather?: Weather;
  zone?: ZoneId;
  focusX?: number;
  focusY?: number;
  dailySketch?: DailySketchState;
  onSetZoom?: (zoom: number) => void;
  onRotateCCW?: () => void;
  onRotateCW?: () => void;
  onToggleFrame?: () => void;
  onSaveToAlbum?: () => void;
  onCapturePng?: () => void;
  onExit?: () => void;
}

export function PhotoModeOverlay({
  open,
  locale,
  season,
  day,
  photoZoom,
  frameEnabled,
  shutterPulse,
  toast,
  minuteOfDay = 720,
  weather = 'sunny',
  zone = 'homestead',
  focusX = 17.5,
  focusY = 7.5,
  dailySketch,
  onSetZoom,
  onRotateCCW,
  onRotateCW,
  onToggleFrame,
  onSaveToAlbum,
  onCapturePng,
  onExit,
}: PhotoModeOverlayProps) {
  const [promptHidden, setPromptHidden] = useState(false);

  if (!open) {
    return null;
  }

  const seasonName = translateKey(locale, `seasons.${season}`);
  const stampLabel = translateKey(locale, 'photo.postcardStamp', {
    season: seasonName,
    day,
  });

  const checklist = dailySketch
    ? evaluateSketchChecklist(dailySketch, {
        zone,
        focusX,
        focusY,
        minuteOfDay,
        weather,
        cameraZoom: photoZoom,
      })
    : null;

  const formatTimeOrWeatherWindow = () => {
    if (!checklist) return '';
    const p = checklist.prompt;
    const isAllDay = p.preferredTimeRange.minMinute <= 360 && p.preferredTimeRange.maxMinute >= 1440;
    const baseWindow = isAllDay
      ? t(locale, 'sketches.allDayRain')
      : `${formatClock(p.preferredTimeRange.minMinute)}–${formatClock(p.preferredTimeRange.maxMinute)}`;
    if (p.preferredWeathers && p.preferredWeathers.length > 0) {
      const weatherNames = p.preferredWeathers.map((w) => translateKey(locale, `weather.${w}`)).join('/');
      return isAllDay ? weatherNames : `${weatherNames} ${baseWindow}`;
    }
    return baseWindow;
  };

  return (
    <div className="glimmer-photo-layer" data-testid="photo-mode-layer">
      {frameEnabled && (
        <div className="glimmer-photo-postcard-frame" data-testid="photo-postcard-frame" aria-hidden="true">
          <div className="glimmer-photo-postcard-inner" />
          <span className="glimmer-photo-postcard-stamp">{stampLabel}</span>
        </div>
      )}

      {shutterPulse > 0 && (
        <div key={shutterPulse} className="glimmer-photo-shutter-flash" aria-hidden="true" />
      )}

      {checklist && (
        <aside className="glimmer-hud-top-left glimmer-photo-sketch-anchor">
          {promptHidden ? (
            <button
              type="button"
              className="glimmer-secondary-btn glimmer-btn-xs glimmer-photo-prompt-restore"
              data-testid="photo-sketch-restore"
              onClick={(e) => {
                e.currentTarget.blur();
                setPromptHidden(false);
              }}
            >
              ✦ {t(locale, 'photo.showPrompt')}
            </button>
          ) : (
            <div className="glimmer-photo-sketch-pill" data-testid="photo-sketch-prompt">
              <div className="glimmer-photo-sketch-head">
                <img
                  src={NPCS.sora.portraits.happy}
                  alt={t(locale, 'npcs.names.sora')}
                  width={26}
                  height={26}
                  className="glimmer-photo-sketch-avatar"
                />
                <div className="glimmer-photo-sketch-titles">
                  <span className="glimmer-photo-sketch-eyebrow">
                    {t(locale, 'photo.sketchCommissionTag')}
                  </span>
                  <strong className="glimmer-photo-sketch-title">
                    {translateKey(locale, checklist.prompt.titleKey)}
                  </strong>
                </div>
                <div className="glimmer-photo-sketch-head-actions">
                  {checklist.completed && (
                    <span className="glimmer-tag-gold glimmer-photo-star-badge" data-testid="photo-sketch-stars">
                      {'★'.repeat(checklist.bestStars)}{' '}
                      {translateKey(locale, 'photo.completedStarsBadge', {
                        stars: checklist.bestStars,
                      })}
                    </span>
                  )}
                  <button
                    type="button"
                    className="glimmer-icon-close-btn"
                    aria-label={t(locale, 'photo.hidePrompt')}
                    title={t(locale, 'photo.hidePrompt')}
                    data-testid="photo-sketch-dismiss"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setPromptHidden(true);
                    }}
                  >
                    ×
                  </button>
                </div>
              </div>

              <p className="glimmer-photo-sketch-hint">
                {translateKey(locale, checklist.prompt.hintKey)}
              </p>

              <div className="glimmer-photo-checklist">
                <span
                  className={`glimmer-photo-check-chip${checklist.zoneMatched ? ' is-met' : ''}`}
                  data-testid="photo-check-zone"
                >
                  {checklist.zoneMatched ? '✓' : '○'}{' '}
                  {translateKey(locale, 'photo.checkZone', {
                    zone: translateKey(locale, `zones.${checklist.prompt.targetZone}`),
                  })}
                </span>
                <span
                  className={`glimmer-photo-check-chip${checklist.moodMatched ? ' is-met' : ''}`}
                  data-testid="photo-check-lighting"
                >
                  {checklist.moodMatched ? '✓' : '○'}{' '}
                  {translateKey(locale, 'photo.checkLighting', {
                    window: formatTimeOrWeatherWindow(),
                  })}
                </span>
                <span
                  className={`glimmer-photo-check-chip${checklist.framingMatched ? ' is-met' : ''}`}
                  data-testid="photo-check-framing"
                >
                  {checklist.framingMatched ? '✓' : '○'}{' '}
                  {t(
                    locale,
                    checklist.prompt.targetPoint
                      ? 'photo.checkFramingPoint'
                      : 'photo.checkFramingZoom',
                  )}
                </span>
              </div>
            </div>
          )}
        </aside>
      )}

      {toast && (
        <div className="glimmer-hud-top-center">
          <div
            className={`glimmer-toast-pill${toast.tone === 'warn' ? ' is-warn' : toast.tone === 'danger' ? ' is-danger' : ''}`}
            role="status"
            data-testid="photo-toast"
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
        className="glimmer-photo-bar"
        role="toolbar"
        aria-label={t(locale, 'photo.badge')}
        data-testid="photo-mode-overlay"
      >
        <span className="glimmer-photo-badge">
          <CameraMiniGlyph />
          <span>{t(locale, 'photo.badge')}</span>
        </span>

        <label className="glimmer-photo-zoom-group">
          <span className="glimmer-photo-zoom-label">{t(locale, 'photo.zoomLabel')}</span>
          <input
            type="range"
            min={9}
            max={22}
            step={0.5}
            value={photoZoom}
            data-testid="photo-zoom-slider"
            onChange={(e) => onSetZoom?.(Number(e.target.value))}
          />
          <span className="glimmer-photo-zoom-val">{photoZoom.toFixed(1)}</span>
        </label>

        <div className="glimmer-photo-btn-group">
          <button
            type="button"
            className="glimmer-secondary-btn glimmer-btn-xs"
            data-testid="photo-rotate-ccw"
            onClick={(e) => {
              e.currentTarget.blur();
              onRotateCCW?.();
            }}
          >
            {t(locale, 'photo.rotateLeft')}
          </button>
          <button
            type="button"
            className="glimmer-secondary-btn glimmer-btn-xs"
            data-testid="photo-rotate-cw"
            onClick={(e) => {
              e.currentTarget.blur();
              onRotateCW?.();
            }}
          >
            {t(locale, 'photo.rotateRight')}
          </button>
          <button
            type="button"
            className={`glimmer-secondary-btn glimmer-btn-xs${frameEnabled ? ' is-frame-on' : ''}`}
            aria-pressed={frameEnabled}
            data-testid="photo-frame-toggle"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFrame?.();
            }}
          >
            {t(locale, 'photo.frameToggle')}
          </button>
          <button
            type="button"
            className="glimmer-primary-btn glimmer-btn-compact"
            data-testid="photo-save-album-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onSaveToAlbum?.();
            }}
          >
            {t(locale, 'photo.saveAlbumBtn')}
          </button>
          <button
            type="button"
            className="glimmer-secondary-btn glimmer-btn-xs"
            data-testid="photo-capture-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onCapturePng?.();
            }}
          >
            {t(locale, 'photo.captureBtn')}
          </button>
          <button
            type="button"
            className="glimmer-secondary-btn glimmer-btn-xs"
            data-testid="photo-exit-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onExit?.();
            }}
          >
            {t(locale, 'photo.exitBtn')} (P / Esc)
          </button>
        </div>
      </div>
    </div>
  );
}

export function ConnectedPhotoModeOverlay() {
  const open = useGameStore((s) => s.photoModeOpen);
  const locale = useGameStore((s) => s.locale);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  const minuteOfDay = useGameStore((s) => s.minuteOfDay);
  const weather = useGameStore((s) => s.weather);
  const zone = useGameStore((s) => s.zone);
  const photoZoom = useGameStore((s) => s.photoZoom);
  const photoFocus = useGameStore((s) => s.photoFocus);
  const frameEnabled = useGameStore((s) => s.photoFrameEnabled);
  const shutterPulse = useGameStore((s) => s.photoShutterPulse);
  const dailySketch = useGameStore((s) => s.dailySketch);
  const toast = useGameStore((s) => s.toast);
  const actions = useGameStore((s) => s.actions);

  return (
    <PhotoModeOverlay
      open={open}
      locale={locale}
      season={season}
      day={day}
      minuteOfDay={minuteOfDay}
      weather={weather}
      zone={zone}
      photoZoom={photoZoom}
      focusX={photoFocus.x}
      focusY={photoFocus.y}
      frameEnabled={frameEnabled}
      shutterPulse={shutterPulse}
      dailySketch={dailySketch}
      toast={toast}
      onSetZoom={(zoom) => actions?.setPhotoZoom(zoom)}
      onRotateCCW={() => actions?.rotateCameraCCW()}
      onRotateCW={() => actions?.rotateCameraCW()}
      onToggleFrame={() => actions?.togglePhotoFrame()}
      onSaveToAlbum={() => actions?.capturePhoto(false)}
      onCapturePng={() => actions?.capturePhoto(true)}
      onExit={() => actions?.exitPhotoMode()}
    />
  );
}

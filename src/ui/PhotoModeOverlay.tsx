import { useGameStore } from '../game/store';
import { t, translateKey } from '../i18n';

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

export function ConnectedPhotoModeOverlay() {
  const open = useGameStore((s) => s.photoModeOpen);
  const locale = useGameStore((s) => s.locale);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  const photoZoom = useGameStore((s) => s.photoZoom);
  const frameEnabled = useGameStore((s) => s.photoFrameEnabled);
  const shutterPulse = useGameStore((s) => s.photoShutterPulse);
  const toast = useGameStore((s) => s.toast);
  const actions = useGameStore((s) => s.actions);

  if (!open) {
    return null;
  }

  const seasonName = translateKey(locale, `seasons.${season}`);
  const stampLabel = translateKey(locale, 'photo.postcardStamp', {
    season: seasonName,
    day,
  });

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

      {toast && (
        <div className="glimmer-hud-top-center">
          <div className="glimmer-toast-pill" role="status" data-testid="photo-toast">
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
            onChange={(e) => actions?.setPhotoZoom(Number(e.target.value))}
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
              actions?.rotateCameraCCW();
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
              actions?.rotateCameraCW();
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
              actions?.togglePhotoFrame();
            }}
          >
            {t(locale, 'photo.frameToggle')}
          </button>
          <button
            type="button"
            className="glimmer-primary-btn glimmer-btn-compact"
            data-testid="photo-capture-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              actions?.capturePhoto();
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
              actions?.exitPhotoMode();
            }}
          >
            {t(locale, 'photo.exitBtn')} (P / Esc)
          </button>
        </div>
      </div>
    </div>
  );
}

import { getFishDef } from '../content/fish';
import { useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import type { FishingSessionState } from '../sim/fishing';
import { ItemIcon } from './ItemIcon';

export type FishingOverlayData = Pick<
  FishingSessionState,
  | 'phase'
  | 'castPower'
  | 'hookedFishId'
  | 'fishPos'
  | 'barPos'
  | 'barHeight'
  | 'progress'
  | 'perfectCatch'
  | 'caughtFishId'
  | 'caughtQuality'
  | 'caughtPerfect'
  | 'caughtSellPrice'
  | 'escapeReason'
>;

export interface FishingOverlayProps {
  locale: Locale;
  fishing: FishingOverlayData;
  playerScreenPos: { x: number; y: number };
  onDismissCatch: () => void;
}

export function FishingOverlay({
  locale,
  fishing,
  playerScreenPos,
  onDismissCatch,
}: FishingOverlayProps) {
  if (fishing.phase === 'idle') {
    return null;
  }

  const clampedX = Math.max(0.14, Math.min(0.86, playerScreenPos.x));
  const clampedY = Math.max(0.2, Math.min(0.76, playerScreenPos.y));

  if (fishing.phase === 'charging') {
    const pct = Math.max(0, Math.min(100, fishing.castPower * 100));
    const inSweetSpot = fishing.castPower >= 0.7;
    return (
      <div className="glimmer-fishing-layer">
        <div
          className="glimmer-fishing-charge-box"
          style={{
            left: `${(clampedX * 100).toFixed(1)}%`,
            top: `${(Math.max(10, clampedY * 100 - 11)).toFixed(1)}%`,
          }}
          data-testid="fishing-charge-bar"
        >
          <div className="glimmer-fishing-charge-header">
            <span>{t(locale, 'fishing.castPower')}</span>
            {inSweetSpot && (
              <span className="glimmer-tag-gold">{t(locale, 'fishing.sweetSpot')}</span>
            )}
          </div>
          <div className="glimmer-fishing-charge-track">
            <div className="glimmer-fishing-charge-sweet" />
            <div
              className={`glimmer-fishing-charge-fill${inSweetSpot ? ' is-deep' : ''}`}
              style={{ width: `${pct.toFixed(1)}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  if (fishing.phase === 'waiting_bite') {
    return (
      <div className="glimmer-fishing-layer">
        <div
          className="glimmer-fishing-waiting-pill"
          style={{
            left: `${(clampedX * 100).toFixed(1)}%`,
            top: `${(Math.max(10, clampedY * 100 - 11)).toFixed(1)}%`,
          }}
          data-testid="fishing-waiting-pill"
        >
          <span className="glimmer-fishing-bobber-dot" aria-hidden="true" />
          <span>{t(locale, 'fishing.waiting')}</span>
        </div>
      </div>
    );
  }

  if (fishing.phase === 'bite_alert') {
    return (
      <div className="glimmer-fishing-layer">
        <div
          className="glimmer-fishing-alert-badge"
          style={{
            left: `${(clampedX * 100).toFixed(1)}%`,
            top: `${(Math.max(10, clampedY * 100 - 13)).toFixed(1)}%`,
          }}
          data-testid="fishing-bite-alert"
        >
          <span className="glimmer-fishing-bang" aria-hidden="true">
            !
          </span>
          <span>{t(locale, 'fishing.hookAlert')}</span>
        </div>
      </div>
    );
  }

  if (fishing.phase === 'reeling') {
    const placeLeft = clampedX > 0.7;
    const trackLeftPct = placeLeft
      ? Math.max(12, clampedX * 100 - 8)
      : Math.min(88, clampedX * 100 + 7);
    const trackTopPct = Math.max(30, Math.min(60, clampedY * 100));
    const barBottomPct = Math.max(0, Math.min(100 - fishing.barHeight * 100, fishing.barPos * 100));
    const barHeightPct = Math.max(10, Math.min(100, fishing.barHeight * 100));
    const fishBottomPct = Math.max(4, Math.min(96, fishing.fishPos * 100));
    const progressPct = Math.max(0, Math.min(100, fishing.progress * 100));
    const fishInBar =
      fishing.fishPos + 0.02 >= fishing.barPos &&
      fishing.fishPos - 0.02 <= fishing.barPos + fishing.barHeight;
    const fishItemId = fishing.hookedFishId ?? 'brook_minnow';

    return (
      <div className="glimmer-fishing-layer">
        <aside
          className={`glimmer-fishing-reel-card${placeLeft ? ' is-left' : ''}`}
          style={{
            left: `${trackLeftPct.toFixed(1)}%`,
            top: `${trackTopPct.toFixed(1)}%`,
          }}
          data-testid="fishing-reeling-ui"
        >
          {fishing.perfectCatch && (
            <div className="glimmer-fishing-perfect-ribbon" data-testid="fishing-perfect-badge">
              {t(locale, 'fishing.perfectBadge')}
            </div>
          )}

          <div className="glimmer-fishing-reel-body">
            <div className="glimmer-fishing-water-track">
              <div
                className={`glimmer-fishing-catch-bar${fishInBar ? ' is-catching' : ''}`}
                style={{
                  bottom: `${barBottomPct.toFixed(1)}%`,
                  height: `${barHeightPct.toFixed(1)}%`,
                }}
                data-testid="fishing-catch-bar"
              />
              <div
                className="glimmer-fishing-fish-marker"
                style={{ bottom: `${fishBottomPct.toFixed(1)}%` }}
                data-testid="fishing-fish-marker"
              >
                <ItemIcon itemId={fishItemId} size={30} />
              </div>
            </div>

            <div className="glimmer-fishing-progress-track">
              <div
                className="glimmer-fishing-progress-fill"
                style={{ height: `${progressPct.toFixed(1)}%` }}
                data-testid="fishing-progress-fill"
              />
            </div>
          </div>

          <div className="glimmer-fishing-reel-hint">{t(locale, 'fishing.reelingHint')}</div>
        </aside>
      </div>
    );
  }

  if (fishing.phase === 'caught' && fishing.caughtFishId) {
    const fishDef = getFishDef(fishing.caughtFishId);
    const fishName = fishDef ? translateKey(locale, fishDef.nameKey) : fishing.caughtFishId;
    const fishDesc = fishDef ? translateKey(locale, fishDef.descKey) : '';

    return (
      <div className="glimmer-fishing-layer is-interactive" onClick={onDismissCatch}>
        <div
          className="glimmer-wood-frame glimmer-fishing-caught-card"
          role="dialog"
          aria-label={t(locale, 'fishing.caughtTitle')}
          data-testid="fishing-caught-banner"
          onClick={(e) => {
            e.stopPropagation();
            onDismissCatch();
          }}
        >
          <div className="glimmer-fishing-caught-header">
            <span className="glimmer-fishing-caught-title">
              {t(locale, 'fishing.caughtTitle')}
            </span>
            <div className="glimmer-fishing-caught-badges">
              {fishing.caughtQuality === 1 && (
                <span className="glimmer-star-badge">★ {t(locale, 'hud.starQuality')}</span>
              )}
              {fishing.caughtPerfect && (
                <span className="glimmer-fishing-perfect-tag" data-testid="fishing-perfect-catch-tag">
                  {t(locale, 'fishing.perfectCatch')}
                </span>
              )}
            </div>
          </div>

          <div className="glimmer-fishing-caught-main">
            <div className="glimmer-fishing-caught-icon-box">
              <ItemIcon
                itemId={fishing.caughtFishId}
                size={52}
                quality={fishing.caughtQuality}
              />
            </div>
            <div className="glimmer-fishing-caught-info">
              <div className="glimmer-fishing-caught-name">{fishName}</div>
              {fishDesc && <p className="glimmer-fishing-caught-desc">{fishDesc}</p>}
              <div className="glimmer-fishing-caught-value">
                <span>{t(locale, 'fishing.sellValue')}:</span>
                <span className="glimmer-gold-pill">
                  <span className="glimmer-coin-dot" aria-hidden="true" />
                  <span>{fishing.caughtSellPrice} g</span>
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="glimmer-primary-btn glimmer-btn-compact"
            onClick={(e) => {
              e.stopPropagation();
              onDismissCatch();
            }}
          >
            {t(locale, 'fishing.dismissHint')}
          </button>
        </div>
      </div>
    );
  }

  return null;
}

export function ConnectedFishingOverlay() {
  const locale = useGameStore((s) => s.locale);
  const hudVisible = useGameStore((s) => s.hudVisible);
  const fishing = useGameStore((s) => s.fishing);
  const playerScreenPos = useGameStore((s) => s.playerScreenPos);
  const actions = useGameStore((s) => s.actions);

  if (!hudVisible && fishing.phase === 'idle') {
    return null;
  }
  if (!hudVisible) {
    return null;
  }

  return (
    <FishingOverlay
      locale={locale}
      fishing={fishing}
      playerScreenPos={playerScreenPos}
      onDismissCatch={() => actions?.dismissFishingCatch()}
    />
  );
}

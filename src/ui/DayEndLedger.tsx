import { useEffect, useState } from 'react';
import { getItemDef } from '../content/items';
import { type FirstNight, useGameStore } from '../game/store';
import { DICTIONARIES, type Locale, t, translateKey } from '../i18n';
import { ItemIcon } from './ItemIcon';
import { GardenIcon } from './GardenIcon';
import { GuestPortrait } from './GuestPortrait';
import { PostcardStamp } from './PostcardStamp';

function Keepsake({ night, locale }: { night: FirstNight; locale: Locale }) {
  const { crops, pieces, guests } = night;
  const crop = crops[0];
  const piece = pieces[0];
  const copy = DICTIONARIES[locale];
  return (
    <section className="first-night">
      {!crop && !piece && !guests.length && <p>{copy.shipping.goodnight}</p>}
      {crop && (
        <div>
          <ItemIcon itemId={crop} size={32} />
          {copy.shipping.cropsPlanted} ×{crops.length}
        </div>
      )}
      {piece && (
        <div>
          <GardenIcon design={piece.design} tint={piece.tint} />
          {copy.shipping.gardenPieces} ×{pieces.length}
        </div>
      )}
      {guests.length > 0 && (
        <div className="first-night-guests">
          <strong>{copy.shipping.morningGuests}</strong>
          {guests.map((id) => (
            <span key={id}>
              <GuestPortrait id={id} />
              {copy.guests.species[id].name}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

export function DayEndLedger() {
  const open = useGameStore((s) => s.dayEndLedgerOpen);
  const summary = useGameStore((s) => s.dayEndSummary);
  const passedOut = useGameStore((s) => s.dayEndPassedOut);
  const locale = useGameStore((s) => s.locale);
  const actions = useGameStore((s) => s.actions);

  const targetGold = summary?.totalGold ?? 0;
  const [displayedGold, setDisplayedGold] = useState(targetGold);

  useEffect(() => {
    if (!open) {
      setDisplayedGold(targetGold);
      return;
    }
    if (targetGold <= 0 || typeof requestAnimationFrame !== 'function') {
      setDisplayedGold(targetGold);
      return;
    }

    let frameId = 0;
    const durationMs = 850;
    const startMs = performance.now();
    setDisplayedGold(0);

    const step = (nowMs: number) => {
      const progress = Math.min(1, (nowMs - startMs) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayedGold(Math.round(targetGold * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      }
    };

    frameId = requestAnimationFrame(step);
    return () => {
      if (frameId) {
        cancelAnimationFrame(frameId);
      }
    };
  }, [open, targetGold]);

  if (!open || !summary) {
    return null;
  }

  const night = summary.firstNight;
  const showSales = !night || summary.items.length > 0;

  return (
    <div
      className="glimmer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-ledger-title"
      data-testid="day-end-ledger"
    >
      <div className="glimmer-wood-frame glimmer-ledger-card" data-first-night={!!night}>
        <header className="glimmer-ledger-header">
          <div className="glimmer-ledger-title-group">
            <h2 id="glimmer-ledger-title" className="glimmer-ledger-title">
              {t(locale, night ? 'shipping.firstNight' : 'shipping.title')}
            </h2>
            <span className="glimmer-ledger-subtitle">
              {translateKey(locale, 'shipping.daySummary', { day: summary.totalDay })}
            </span>
          </div>
          {night && !passedOut && <PostcardStamp season="spring" />}
          {passedOut && (
            <span className="glimmer-badge-alert">{t(locale, 'shipping.passedOutBadge')}</span>
          )}
        </header>

        {passedOut && (
          <div className="glimmer-oren-note" data-testid="oren-passout-note">
            <div className="glimmer-oren-note-title">{t(locale, 'notes.orenTitle')}</div>
            <p className="glimmer-oren-note-body">{t(locale, 'notes.orenPassOut')}</p>
          </div>
        )}

        <div className="glimmer-ledger-body">
          {night && <Keepsake night={night} locale={locale} />}
          {!night && summary.items.length === 0 && (
            <div className="glimmer-ledger-empty">{t(locale, 'shipping.emptyBin')}</div>
          )}
          {summary.items.length > 0 && (
            <div className="glimmer-ledger-table" role="table">
              <div className="glimmer-ledger-row glimmer-ledger-row-head" role="row">
                <span role="columnheader">{t(locale, 'shipping.itemHeader')}</span>
                <span role="columnheader" className="glimmer-num">
                  {t(locale, 'shipping.qtyHeader')}
                </span>
                <span role="columnheader" className="glimmer-num">
                  {t(locale, 'shipping.unitHeader')}
                </span>
                <span role="columnheader" className="glimmer-num">
                  {t(locale, 'shipping.totalHeader')}
                </span>
              </div>

              {summary.items.map((line) => {
                const def = getItemDef(line.itemId);
                const label = def ? translateKey(locale, def.nameKey) : line.itemId;
                return (
                  <div
                    key={`${line.itemId}_${line.quality}`}
                    className="glimmer-ledger-row"
                    role="row"
                  >
                    <span className="glimmer-ledger-item-cell" role="cell">
                      <span className="glimmer-ledger-icon-box">
                        <ItemIcon itemId={line.itemId} size={24} quality={line.quality} />
                      </span>
                      <span className="glimmer-ledger-item-name">{label}</span>
                      {line.quality === 1 && (
                        <span
                          className="glimmer-star-badge"
                          title={t(locale, 'hud.starQuality')}
                        >
                          ★
                        </span>
                      )}
                    </span>
                    <span className="glimmer-num" role="cell">
                      ×{line.count}
                    </span>
                    <span className="glimmer-num glimmer-muted-ink" role="cell">
                      {line.unitPrice} g
                    </span>
                    <span className="glimmer-num glimmer-gold-value" role="cell">
                      +{line.totalPrice} g
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <footer className="glimmer-ledger-footer">
          {showSales && (
            <div className="glimmer-ledger-total-row">
              <span className="glimmer-ledger-total-label">{t(locale, 'shipping.totalEarned')}</span>
              <span className="glimmer-ledger-total-amount" data-testid="ledger-total-gold">
                <span className="glimmer-coin-dot" aria-hidden="true" />
                <span>+{displayedGold} g</span>
              </span>
            </div>
          )}

          <button
            type="button"
            className="glimmer-primary-btn"
            data-testid="ledger-begin-new-day"
            onClick={(e) => {
              e.currentTarget.blur();
              void actions?.beginNewDay();
            }}
          >
            {t(locale, 'shipping.continueBtn')}
          </button>
        </footer>
      </div>
    </div>
  );
}

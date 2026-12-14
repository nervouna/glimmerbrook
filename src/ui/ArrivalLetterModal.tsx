import { NPCS } from '../content/npcs';
import { useGameStore } from '../game/store';
import { t, translateKey } from '../i18n';
import { DAYS_PER_SEASON, SEASON_ORDER } from '../sim/time';
import { BirdStamp, SeedPacket } from './WoodlandArt';
import './ArrivalLetterModal.css';

export function ConnectedArrivalLetterModal() {
  const open = useGameStore((s) => s.arrivalLetterOpen);
  const fromDesk = useGameStore((s) => s.arrivalLetterFromDesk);
  const locale = useGameStore((s) => s.locale);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  const tomorrowWeather = useGameStore((s) => s.tomorrowWeather);
  const actions = useGameStore((s) => s.actions);

  if (!open) {
    return null;
  }

  const nextSeason =
    day >= DAYS_PER_SEASON
      ? SEASON_ORDER[(SEASON_ORDER.indexOf(season) + 1) % SEASON_ORDER.length]!
      : season;
  const forecastKey =
    tomorrowWeather === 'rainy' && nextSeason === 'winter'
      ? 'weathervane.snowfallForecast'
      : `weathervane.${tomorrowWeather}Forecast`;

  return (
    <div
      className="glimmer-letter-backdrop"
      lang={locale}
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-letter-title"
      data-testid="arrival-letter-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          actions?.dismissArrivalLetter();
        }
      }}
    >
      <article className="glimmer-letter-card">
        <header className="glimmer-letter-header">
          <div className="glimmer-letter-portrait-frame">
            <img
              src={NPCS.oren.portraits.happy}
              alt={t(locale, 'npcs.names.oren')}
              width={72}
              height={72}
              className="glimmer-letter-portrait"
              data-testid="arrival-letter-portrait"
            />
          </div>
          <div className="glimmer-letter-heading-col">
            <span className="glimmer-letter-eyebrow">{t(locale, 'letter.eyebrow')}</span>
            <h2 id="glimmer-letter-title" className="glimmer-letter-title">
              {t(locale, 'letter.title')}
            </h2>
          </div>
          <BirdStamp />
        </header>

        <div className="glimmer-letter-parchment">
          <p className="glimmer-letter-salutation">{t(locale, 'letter.salutation')}</p>
          <p className="glimmer-letter-paragraph">{t(locale, 'letter.body1')}</p>
          <p className="glimmer-letter-paragraph">{t(locale, 'letter.body2')}</p>
        </div>

        <div className="glimmer-letter-signoff">
          <div className="glimmer-letter-gift-strip">
            <SeedPacket />
            <div>
              <strong>{t(locale, 'letter.starterPackLabel')}</strong>
              <span>{t(locale, 'letter.starterSeedsItem')}</span>
              <span>{t(locale, 'letter.starterToolsItem')}</span>
            </div>
          </div>
          <div className="glimmer-letter-signature-row">
            <strong>{t(locale, 'letter.signature')}</strong>
            <span>{t(locale, 'letter.signatureRole')}</span>
          </div>
        </div>

        {fromDesk && (
          <div className="glimmer-letter-forecast-box" data-testid="arrival-letter-forecast">
            <strong>{t(locale, 'weathervane.title')}:</strong>{' '}
            <span>{translateKey(locale, forecastKey)}</span>
          </div>
        )}

        <footer className="glimmer-letter-footer">
          <span className="glimmer-letter-kbd-hint">{t(locale, 'letter.keyboardHint')}</span>
          <div className="glimmer-letter-footer-actions">
            {fromDesk && (
              <button
                type="button"
                className="glimmer-secondary-btn"
                data-testid="arrival-letter-open-album"
                onClick={(e) => {
                  e.currentTarget.blur();
                  actions?.dismissArrivalLetter();
                  actions?.openJournal('album');
                }}
              >
                {t(locale, 'letter.openAlbumBtn')}
              </button>
            )}
            <button
              type="button"
              className="glimmer-primary-btn"
              data-testid="arrival-letter-confirm"
              onClick={(e) => {
                e.currentTarget.blur();
                actions?.dismissArrivalLetter();
              }}
            >
              {t(locale, fromDesk ? 'letter.ctaClose' : 'letter.ctaBegin')}
            </button>
          </div>
        </footer>
      </article>
    </div>
  );
}

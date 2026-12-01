import { NPC_IDS, NPCS } from '../content/npcs';
import { useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';

export interface CelebrationOverlayProps {
  open: boolean;
  locale: Locale;
  onContinue: () => void;
}

export function CelebrationOverlay({ open, locale, onContinue }: CelebrationOverlayProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="glimmer-celebration-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-celebration-title"
      data-testid="celebration-overlay"
    >
      <div className="glimmer-wood-frame glimmer-celebration-card">
        <header className="glimmer-celebration-header">
          <span className="glimmer-tag-gold glimmer-celebration-badge">
            ★ {t(locale, 'celebration.trophiesLabel')} ★
          </span>
          <h2 id="glimmer-celebration-title" className="glimmer-celebration-title">
            {t(locale, 'celebration.title')}
          </h2>
          <p className="glimmer-celebration-subtitle">{t(locale, 'celebration.subtitle')}</p>
        </header>

        <div className="glimmer-celebration-villagers">
          {NPC_IDS.map((npcId) => {
            const npcDef = NPCS[npcId];
            const npcName = translateKey(locale, npcDef.nameKey);
            const npcRole = translateKey(locale, npcDef.roleKey);
            const noteText = translateKey(locale, `celebration.notes.${npcId}`);
            return (
              <article
                key={npcId}
                className="glimmer-celebration-note-card"
                data-testid={`celebration-note-${npcId}`}
              >
                <div className="glimmer-celebration-portrait-frame">
                  <img
                    src={npcDef.portraits.happy}
                    alt={npcName}
                    width={64}
                    height={64}
                    className="glimmer-celebration-portrait"
                  />
                </div>
                <div className="glimmer-celebration-note-copy">
                  <div className="glimmer-celebration-note-meta">
                    <strong>{npcName}</strong>
                    <span className="glimmer-shop-item-sub">{npcRole}</span>
                  </div>
                  <p className="glimmer-celebration-quote">{noteText}</p>
                </div>
              </article>
            );
          })}
        </div>

        <footer className="glimmer-celebration-footer">
          <button
            type="button"
            className="glimmer-primary-btn glimmer-celebration-cta"
            data-testid="celebration-continue"
            onClick={(e) => {
              e.currentTarget.blur();
              onContinue();
            }}
          >
            {t(locale, 'celebration.continueBtn')}
          </button>
        </footer>
      </div>
    </div>
  );
}

export function ConnectedCelebrationOverlay() {
  const open = useGameStore((s) => s.celebrationOpen);
  const locale = useGameStore((s) => s.locale);
  const actions = useGameStore((s) => s.actions);

  return (
    <CelebrationOverlay
      open={open}
      locale={locale}
      onContinue={() => actions?.closeCelebration()}
    />
  );
}

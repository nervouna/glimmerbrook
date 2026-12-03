import {
  CURIO_LIST,
  CURIO_MILESTONES,
  type CurioId,
  DRIFT_NOTE_LIST,
  VALLEY_ARCHIVIST_THRESHOLD,
} from '../content/curios';
import { NPCS } from '../content/npcs';
import { useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import { countTotalItem } from '../sim/crafting';
import type { CurioDisplayState, ItemStack } from '../sim/state';
import { ItemIcon } from './ItemIcon';

export interface CurioDisplayModalProps {
  open: boolean;
  locale: Locale;
  inventory: ReadonlyArray<ItemStack | null>;
  curioDisplay: CurioDisplayState;
  onDonateCurio: (curioId: CurioId) => void;
  onClose: () => void;
}

export function CurioDisplayModal({
  open,
  locale,
  inventory,
  curioDisplay,
  onDonateCurio,
  onClose,
}: CurioDisplayModalProps) {
  if (!open) {
    return null;
  }

  const donatedSet = new Set(curioDisplay.donatedCurios);
  const claimedSet = new Set(curioDisplay.claimedMilestones);
  const noteSet = new Set(curioDisplay.discoveredNotes);
  const donatedCount = donatedSet.size;
  const totalCurios = CURIO_LIST.length;
  const isArchivist = donatedCount >= VALLEY_ARCHIVIST_THRESHOLD;
  const orenName = translateKey(locale, NPCS.oren.nameKey);

  return (
    <div
      className="glimmer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-curio-display-title"
      data-testid="curio-display-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="glimmer-wood-frame glimmer-curio-card">
        <header className="glimmer-pause-header">
          <div className="glimmer-curio-header-lead">
            <div className="glimmer-curio-portrait-frame">
              <img
                src={NPCS.oren.portraits[isArchivist ? 'happy' : 'neutral']}
                alt={orenName}
                width={52}
                height={52}
                className="glimmer-curio-portrait"
              />
            </div>
            <div className="glimmer-ledger-title-group">
              <h2 id="glimmer-curio-display-title" className="glimmer-pause-title">
                {t(locale, 'curioDisplay.title')}
              </h2>
              <span className="glimmer-ledger-subtitle">{t(locale, 'curioDisplay.subtitle')}</span>
            </div>
          </div>

          <div className="glimmer-shop-header-right">
            {isArchivist && (
              <span className="glimmer-tag-gold" data-testid="curio-archivist-badge">
                ✦ {t(locale, 'curioDisplay.archivistBadge')}
              </span>
            )}
            <span className="glimmer-tag-neutral" data-testid="curio-progress-pill">
              {donatedCount}/{totalCurios}
            </span>
            <button
              type="button"
              className="glimmer-secondary-btn glimmer-btn-compact"
              data-testid="curio-display-close"
              onClick={(e) => {
                e.currentTarget.blur();
                onClose();
              }}
            >
              {t(locale, 'bulletin.closeBtn')} (Esc)
            </button>
          </div>
        </header>

        <div className="glimmer-curio-scroll">
          <section className="glimmer-curio-section">
            <h3 className="glimmer-section-heading">{t(locale, 'curioDisplay.shelvesHeading')}</h3>
            <div className="glimmer-curio-grid">
              {CURIO_LIST.map((curio) => {
                const donated = donatedSet.has(curio.id);
                const owned = countTotalItem(inventory, curio.id);
                const revealed = donated || owned > 0;
                const zonesText = curio.zones.map((z) => translateKey(locale, `zones.${z}`)).join(' · ');

                return (
                  <article
                    key={curio.id}
                    className={`glimmer-curio-slot${donated ? ' is-donated' : ''}`}
                    data-testid={`curio-card-${curio.id}`}
                  >
                    <div className="glimmer-curio-slot-head">
                      <span
                        className={`glimmer-ledger-icon-box${revealed ? '' : ' glimmer-curio-silhouette'}`}
                      >
                        <ItemIcon itemId={curio.id} size={28} />
                      </span>
                      <div className="glimmer-curio-slot-meta">
                        <strong>
                          {revealed
                            ? translateKey(locale, curio.nameKey)
                            : t(locale, 'curioDisplay.unknownName')}
                        </strong>
                        <span className="glimmer-shop-item-sub">{zonesText}</span>
                      </div>
                    </div>

                    <p className="glimmer-curio-lore">
                      {revealed
                        ? translateKey(locale, curio.loreKey)
                        : t(locale, 'curioDisplay.unknownHint')}
                    </p>

                    <div className="glimmer-curio-slot-foot">
                      {donated ? (
                        <span
                          className="glimmer-tag-gold"
                          data-testid={`curio-donated-badge-${curio.id}`}
                        >
                          ✓ {t(locale, 'curioDisplay.donatedBadge')}
                        </span>
                      ) : owned > 0 ? (
                        <button
                          type="button"
                          className="glimmer-primary-btn glimmer-btn-compact"
                          data-testid={`curio-donate-${curio.id}`}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onDonateCurio(curio.id);
                          }}
                        >
                          {t(locale, 'curioDisplay.donateBtn')}
                        </button>
                      ) : (
                        <span className="glimmer-tag-neutral">
                          {t(locale, 'curioDisplay.needSpecimen')}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="glimmer-curio-section">
            <h3 className="glimmer-section-heading">
              {t(locale, 'curioDisplay.milestonesHeading')} ({donatedCount}/{totalCurios})
            </h3>
            <div className="glimmer-almanac-progress-track" aria-hidden="true">
              <div
                className="glimmer-almanac-progress-fill"
                style={{ width: `${Math.round((donatedCount / totalCurios) * 100)}%` }}
              />
            </div>
            <div className="glimmer-curio-milestone-row">
              {CURIO_MILESTONES.map((milestone) => {
                const claimed = claimedSet.has(milestone.threshold);
                return (
                  <div
                    key={milestone.threshold}
                    className={`glimmer-curio-milestone-card${claimed ? ' is-claimed' : ''}`}
                    data-testid={`curio-milestone-${milestone.threshold}`}
                  >
                    <div className="glimmer-curio-milestone-head">
                      <strong>{translateKey(locale, milestone.titleKey)}</strong>
                      <span className={claimed ? 'glimmer-tag-gold' : 'glimmer-tag-neutral'}>
                        {claimed
                          ? `✓ ${t(locale, 'curioDisplay.milestoneClaimed')}`
                          : `${donatedCount}/${milestone.threshold}`}
                      </span>
                    </div>
                    <span className="glimmer-shop-item-sub">
                      {translateKey(locale, milestone.rewardSummaryKey)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="glimmer-curio-section">
            <h3 className="glimmer-section-heading">
              {t(locale, 'curioDisplay.notesHeading')} ({noteSet.size}/{DRIFT_NOTE_LIST.length})
            </h3>
            <div className="glimmer-curio-notes-grid">
              {DRIFT_NOTE_LIST.map((note) => {
                const found = noteSet.has(note.id);
                return (
                  <article
                    key={note.id}
                    className={`glimmer-curio-note-card${found ? ' is-discovered' : ''}`}
                    data-testid={`curio-note-${note.id}`}
                  >
                    <div className="glimmer-curio-note-head">
                      <strong>
                        {found
                          ? translateKey(locale, note.titleKey)
                          : t(locale, 'curioDisplay.unknownNoteTitle')}
                      </strong>
                      <span className="glimmer-curio-note-author">
                        {found ? translateKey(locale, note.authorKey) : '???'}
                      </span>
                    </div>
                    <p className="glimmer-curio-note-body">
                      {found
                        ? translateKey(locale, note.bodyKey)
                        : t(locale, 'curioDisplay.unknownNoteHint')}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export function ConnectedCurioDisplayModal() {
  const open = useGameStore((s) => s.curioDisplayModalOpen);
  const locale = useGameStore((s) => s.locale);
  const inventory = useGameStore((s) => s.inventory);
  const curioDisplay = useGameStore((s) => s.curioDisplay);
  const actions = useGameStore((s) => s.actions);

  return (
    <CurioDisplayModal
      open={open}
      locale={locale}
      inventory={inventory}
      curioDisplay={curioDisplay}
      onDonateCurio={(curioId) => actions?.donateCurio(curioId)}
      onClose={() => actions?.closeCurioDisplay()}
    />
  );
}

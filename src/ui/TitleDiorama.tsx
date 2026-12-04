import { useState } from 'react';
import type { SaveSlotId, SaveSlotSummary } from '../game/Persistence';
import { useGameStore } from '../game/store';
import { type Locale, t, translateKey } from '../i18n';
import { formatClock } from '../sim/time';
import { isTitleLoadButtonDisabled } from './uiHelpers';

function SpeakerGlyph({ muted }: { muted: boolean }) {
  return (
    <svg className="glimmer-hud-icon" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#4f3222" d="M2 6h3l4-3v10L5 10H2V6z" />
      {muted ? (
        <path
          fill="#b84a39"
          d="M11 5h1v1h1v1h1v2h-1v1h-1v1h-1V9h1V7h-1V5zm2 0h1v1h-1V5zm0 5h1v1h-1v-1z"
        />
      ) : (
        <path fill="#629c44" d="M11 6h1v4h-1V6zm2-2h1v8h-1V4z" />
      )}
    </svg>
  );
}

function LanternCrestGlyph() {
  return (
    <svg
      width={34}
      height={34}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="glimmer-title-crest-icon"
      aria-hidden="true"
    >
      <path fill="#6e442c" d="M6 1h4v1H6V1zm-1 2h6v1H5V3zm-1 1h8v8H4V4zm2 8h4v2H6v-2z" />
      <path fill="#ffb84d" d="M5 5h6v6H5V5z" />
      <path fill="#fff6de" d="M6 6h4v4H6V6z" />
      <path fill="#a86a3d" d="M5 4h6v1H5V4zm0 7h6v1H5v-1z" />
      <path fill="#629c44" d="M2 12h3v2H2v-2zm9 0h3v2h-3v-2z" />
      <path fill="#8ec05a" d="M1 11h2v1H1v-1zm12 0h2v1h-2v-1z" />
    </svg>
  );
}

function findLatestValidSlot(
  slots: readonly SaveSlotSummary[],
): Extract<SaveSlotSummary, { status: 'valid' }> | null {
  const valid = slots.filter(
    (slot): slot is Extract<SaveSlotSummary, { status: 'valid' }> => slot.status === 'valid',
  );
  if (valid.length === 0) {
    return null;
  }
  valid.sort((a, b) => {
    const tA = Date.parse(a.meta.savedAtIso);
    const tB = Date.parse(b.meta.savedAtIso);
    if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
      return tB - tA;
    }
    return b.meta.savedAtIso.localeCompare(a.meta.savedAtIso);
  });
  return valid[0] ?? null;
}

function slotNumber(slotId: SaveSlotId): string {
  return slotId.replace('slot-', '');
}

function formatSlotSummaryLine(
  locale: Locale,
  meta: Extract<SaveSlotSummary, { status: 'valid' }>['meta'],
): string {
  const seasonName = translateKey(locale, `seasons.${meta.season}`);
  const dayLine = translateKey(locale, 'title.yearDayMeta', {
    year: meta.year,
    season: seasonName,
    day: meta.day,
  });
  return `${dayLine} · ${formatClock(meta.minuteOfDay)} · ${meta.gold} g`;
}

export function ConnectedTitleDiorama() {
  const open = useGameStore((s) => s.titleScreenOpen);
  const locale = useGameStore((s) => s.locale);
  const toggleLocale = useGameStore((s) => s.toggleLocale);
  const audioMuted = useGameStore((s) => s.audioMuted);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const hasValidSave = useGameStore((s) => s.hasValidSave);
  const toast = useGameStore((s) => s.toast);
  const actions = useGameStore((s) => s.actions);

  const [slotsOpen, setSlotsOpen] = useState(false);
  const [newValleySlotMode, setNewValleySlotMode] = useState(false);

  if (!open) {
    return null;
  }

  const latestValid = findLatestValidSlot(saveSlots);
  const hasEmptySlot = saveSlots.some((slot) => slot.status === 'empty');

  const handleNewValleyClick = () => {
    if (hasEmptySlot) {
      setSlotsOpen(false);
      setNewValleySlotMode(false);
      void actions?.startNewValley();
      return;
    }
    actions?.playUiClick();
    setNewValleySlotMode(true);
    setSlotsOpen(true);
  };

  const handleToggleSlots = () => {
    actions?.playUiClick();
    setNewValleySlotMode(false);
    setSlotsOpen((prev) => !prev);
  };

  return (
    <div className="glimmer-title-layer" data-testid="title-diorama">
      <div className="glimmer-title-vignette" aria-hidden="true" />

      {toast && (
        <div className="glimmer-hud-top-center">
          <div
            className={`glimmer-toast-pill${toast.tone === 'warn' ? ' is-warn' : toast.tone === 'danger' ? ' is-danger' : ''}`}
            role="status"
            data-testid="title-toast"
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

      <div className="glimmer-title-top-right">
        <button
          type="button"
          className="glimmer-locale-btn glimmer-title-top-btn"
          data-testid="title-lang-toggle"
          title={t(locale, 'app.languageLabel')}
          onClick={(e) => {
            e.currentTarget.blur();
            actions?.playUiClick();
            toggleLocale();
          }}
        >
          {t(locale, 'hud.langToggle')}
        </button>
        <button
          type="button"
          className={`glimmer-hud-icon-btn glimmer-title-top-btn${audioMuted ? ' is-muted' : ''}`}
          data-testid="title-mute-btn"
          title={`${t(locale, audioMuted ? 'hud.unmute' : 'hud.mute')} (N)`}
          aria-label={t(locale, audioMuted ? 'hud.unmute' : 'hud.mute')}
          onClick={(e) => {
            e.currentTarget.blur();
            actions?.toggleMute();
          }}
        >
          <SpeakerGlyph muted={audioMuted} />
          <span>N</span>
        </button>
      </div>

      <section className="glimmer-title-column" aria-label={t(locale, 'app.title')}>
        <header className="glimmer-wood-frame glimmer-title-crest" data-testid="title-crest">
          <div className="glimmer-title-crest-top">
            <LanternCrestGlyph />
            <div className="glimmer-title-crest-headings">
              <h1 className="glimmer-title-wordmark">{t(locale, 'app.title')}</h1>
              <p className="glimmer-title-subtitle">{t(locale, 'title.crestSubtitle')}</p>
            </div>
          </div>
        </header>

        <div className="glimmer-title-actions">
          {latestValid && (
            <button
              type="button"
              className="glimmer-primary-btn glimmer-title-cta glimmer-title-continue-btn"
              data-testid="title-continue-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                void actions?.continueFromTitle();
              }}
            >
              <span className="glimmer-title-cta-label">{t(locale, 'title.continueBtn')}</span>
              <span className="glimmer-title-cta-meta">
                {formatSlotSummaryLine(locale, latestValid.meta)}
              </span>
            </button>
          )}

          <button
            type="button"
            className={`${latestValid ? 'glimmer-secondary-btn' : 'glimmer-primary-btn'} glimmer-title-cta`}
            data-testid="title-new-valley-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              handleNewValleyClick();
            }}
          >
            {t(locale, 'title.newValleyBtn')}
          </button>

          <button
            type="button"
            className="glimmer-secondary-btn glimmer-title-cta"
            data-testid="title-load-slot-btn"
            disabled={isTitleLoadButtonDisabled(saveSlots, slotsOpen)}
            title={!hasValidSave ? t(locale, 'title.noSaveTooltip') : undefined}
            aria-expanded={slotsOpen}
            onClick={(e) => {
              e.currentTarget.blur();
              handleToggleSlots();
            }}
          >
            {t(locale, slotsOpen ? 'title.hideSlotsBtn' : 'title.loadSlotBtn')}
          </button>
        </div>

        {slotsOpen && (
          <div className="glimmer-wood-frame glimmer-title-slots-drawer" data-testid="title-slots-drawer">
            {newValleySlotMode && (
              <p className="glimmer-title-slot-prompt">{t(locale, 'title.chooseNewSlotHint')}</p>
            )}
            <div className="glimmer-title-slots-list">
              {saveSlots.map((slot) => {
                const label = translateKey(locale, 'pause.slotLabel', {
                  slot: slotNumber(slot.slotId),
                });
                return (
                  <div
                    key={slot.slotId}
                    className="glimmer-title-slot-row"
                    data-testid={`title-slot-${slot.slotId}`}
                  >
                    <div className="glimmer-title-slot-info">
                      <div className="glimmer-slot-title-row">
                        <strong className="glimmer-slot-name">{label}</strong>
                        {slot.status === 'valid' && (
                          <span className="glimmer-tag-neutral">
                            {t(locale, slot.meta.isMidDay ? 'pause.midDayBadge' : 'pause.morningBadge')}
                          </span>
                        )}
                        {slot.status === 'corrupt' && (
                          <span className="glimmer-badge-alert">{t(locale, 'pause.corruptSlot')}</span>
                        )}
                      </div>
                      {slot.status === 'valid' ? (
                        <div className="glimmer-title-slot-meta">
                          {formatSlotSummaryLine(locale, slot.meta)}
                        </div>
                      ) : (
                        <div className="glimmer-title-slot-meta">
                          {slot.status === 'empty' ? t(locale, 'pause.emptySlot') : slot.error}
                        </div>
                      )}
                    </div>

                    <div className="glimmer-title-slot-btns">
                      {slot.status === 'valid' && !newValleySlotMode && (
                        <button
                          type="button"
                          className="glimmer-primary-btn glimmer-btn-xs"
                          data-testid={`title-load-${slot.slotId}`}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            setSlotsOpen(false);
                            void actions?.loadSlotFromTitle(slot.slotId);
                          }}
                        >
                          {t(locale, 'pause.loadSlot')}
                        </button>
                      )}
                      {(slot.status !== 'valid' || newValleySlotMode) && (
                        <button
                          type="button"
                          className="glimmer-primary-btn glimmer-btn-xs"
                          data-testid={`title-new-${slot.slotId}`}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            setSlotsOpen(false);
                            setNewValleySlotMode(false);
                            void actions?.startNewValley(slot.slotId);
                          }}
                        >
                          {t(locale, 'title.newInSlotBtn')}
                        </button>
                      )}
                      {slot.status !== 'empty' && (
                        <button
                          type="button"
                          className="glimmer-secondary-btn glimmer-btn-xs"
                          data-testid={`title-delete-${slot.slotId}`}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            void actions?.deleteSaveSlot(slot.slotId);
                          }}
                        >
                          {t(locale, 'title.deleteSlotBtn')}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

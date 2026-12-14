import { useState } from 'react';
import { latestByWriteTime } from '../game/Persistence';
import { gameStore, useGameStore } from '../game/store';
import { t, translateKey } from '../i18n';
import { postcardText } from '../i18n/postcard';
import { PostcardStamp } from './PostcardStamp';
import { SaveConfirmation } from './SaveConfirmation';
import { TitleActionArt, WoodlandWordmark } from './WoodlandArt';
import { useSaveFlow } from './saveSafety';
import { formatSlotSummaryLine, saveText, slotLabel } from './saveText';
import { isTitleLoadButtonDisabled } from './uiHelpers';
import './TitleDiorama.css';

function SpeakerGlyph({ muted }: { muted: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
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

interface TitleProps {
  onExample?: () => void;
  returning?: boolean;
}

export function ConnectedTitleDiorama({ onExample, returning }: TitleProps) {
  const open = useGameStore((s) => s.titleScreenOpen);
  return open ? <TitleMenu onExample={onExample} returning={returning} /> : null;
}

function TitleMenu({ onExample, returning }: TitleProps) {
  const locale = useGameStore((s) => s.locale);
  const toggleLocale = useGameStore((s) => s.toggleLocale);
  const audioMuted = useGameStore((s) => s.audioMuted);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const hasValidSave = useGameStore((s) => s.hasValidSave);
  const toast = useGameStore((s) => s.toast);
  const actions = useGameStore((s) => s.actions);

  const [slotsOpen, setSlotsOpen] = useState(false);
  const [newValleySlotMode, setNewValleySlotMode] = useState(false);
  const [focusExample, setFocusExample] = useState(returning);

  const slotsLoading = actions !== null && saveSlots === gameStore.getInitialState().saveSlots;
  const emptySlot = saveSlots.find((slot) => slot.status === 'empty');
  const latestValid = latestByWriteTime(saveSlots.filter((slot) => slot.status === 'valid'));

  const handleNewValleyClick = () => {
    if (slotsLoading || saveSlots !== gameStore.getState().saveSlots) return;
    if (emptySlot) {
      setSlotsOpen(false);
      setNewValleySlotMode(false);
      void actions?.startNewValley(emptySlot.slotId);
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
    <div className="glimmer-title-layer" lang={locale} data-testid="title-diorama">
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
          className="glimmer-title-top-btn"
          data-testid="title-lang-toggle"
          title={t(locale, 'app.languageLabel')}
          onClick={() => {
            actions?.playUiClick();
            toggleLocale();
          }}
        >
          {t(locale, 'hud.langToggle')}
        </button>
        <button
          type="button"
          className="glimmer-title-top-btn"
          data-testid="title-mute-btn"
          title={`${t(locale, audioMuted ? 'hud.unmute' : 'hud.mute')} (N)`}
          aria-label={t(locale, audioMuted ? 'hud.unmute' : 'hud.mute')}
          onClick={() => actions?.toggleMute()}
        >
          <SpeakerGlyph muted={audioMuted} />
          <span>N</span>
        </button>
      </div>

      <section className="glimmer-title-column" aria-label={t(locale, 'app.title')}>
        <header className="glimmer-title-crest" data-testid="title-crest">
          <h1 className="glimmer-title-wordmark">
            <span>{t(locale, 'app.title')}</span>
            <WoodlandWordmark locale={locale} />
          </h1>
        </header>

        <div className="glimmer-title-actions">
          {latestValid && (
            <button
              type="button"
              className="glimmer-title-cta is-primary"
              data-testid="title-continue-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                void actions?.continueFromTitle();
              }}
            >
              <TitleActionArt action="continue" />
              <span>{t(locale, 'title.continueBtn')}</span>
              <span className="glimmer-title-cta-meta">
                {formatSlotSummaryLine(locale, latestValid.meta)}
              </span>
            </button>
          )}

          <button
            type="button"
            className={`glimmer-title-cta${latestValid ? '' : ' is-primary'}`}
            data-testid="title-new-valley-btn"
            disabled={slotsLoading}
            onClick={handleNewValleyClick}
          >
            <TitleActionArt action="new" />
            <span>{t(locale, 'title.newValleyBtn')}</span>
          </button>

          <button
            type="button"
            className="glimmer-title-cta"
            data-testid="title-load-slot-btn"
            disabled={isTitleLoadButtonDisabled(saveSlots, slotsOpen)}
            title={!hasValidSave ? t(locale, 'title.noSaveTooltip') : undefined}
            aria-expanded={slotsOpen}
            onClick={handleToggleSlots}
          >
            <TitleActionArt action="slots" />
            <span>{t(locale, slotsOpen ? 'title.hideSlotsBtn' : 'title.loadSlotBtn')}</span>
          </button>
          {!slotsOpen && (
            <button type="button" className="title-postcard" data-testid="title-postcard"
              autoFocus={focusExample} onFocus={() => setFocusExample(false)} onClick={onExample}>
              <PostcardStamp season="spring" />
              {postcardText[locale].example}
            </button>
          )}
        </div>

        {slotsOpen && (
          <TitleSlotsDrawer
            key={newValleySlotMode ? 'new' : 'load'}
            newValleySlotMode={newValleySlotMode}
            onClose={() => {
              setSlotsOpen(false);
              setNewValleySlotMode(false);
            }}
          />
        )}
      </section>
    </div>
  );
}

interface TitleSlotsDrawerProps {
  newValleySlotMode: boolean;
  onClose: () => void;
}

export function TitleSlotsDrawer({ newValleySlotMode, onClose }: TitleSlotsDrawerProps) {
  const locale = useGameStore((s) => s.locale);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const failure = useGameStore((s) => s.saveFailure);
  const { flow, prompt, busy, failed } = useSaveFlow('title');

  return (
    <div className="glimmer-title-slots-drawer" data-testid="title-slots-drawer">
      {failure?.kind === 'delete' ? (
        <p className="save-warning" role="alert">
          {slotLabel(locale, failure.slotId)} {saveText[locale].deleteFailed}
        </p>
      ) : failed && <p className="glimmer-import-error" role="alert">{saveText[locale].failed}</p>}
      {prompt && (
        <SaveConfirmation locale={locale} prompt={prompt} busy={busy}
          onCancel={flow.cancel} onConfirm={flow.confirm} />
      )}
      {newValleySlotMode && saveSlots.every((slot) => slot.status !== 'empty') && (
        <p className="glimmer-title-slot-prompt">{t(locale, 'title.chooseNewSlotHint')}</p>
      )}
      {saveSlots.map((slot) => {
        const label = slotLabel(locale, slot.slotId);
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
                  onClick={() => {
                    void flow.request('load', slot);
                    onClose();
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
                  aria-haspopup={slot.status !== 'empty' ? 'dialog' : undefined}
                  onClick={() => {
                    void flow.request('new', slot);
                    if (slot.status === 'empty') onClose();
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
                  aria-haspopup="dialog"
                  onClick={() => flow.request('delete', slot)}
                >
                  {t(locale, 'title.deleteSlotBtn')}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

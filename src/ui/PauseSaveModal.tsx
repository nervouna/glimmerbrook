import { useCallback, useRef } from 'react';
import type { Locale } from '../i18n';
import { t, translateKey } from '../i18n';
import { gameStore, useGameStore } from '../game/store';
import type {
  AccessibilitySettings,
  FontScaleLevel,
  TouchControlsMode,
} from '../sim/accessibility';
import { formatClock } from '../sim/time';
import { bindBackupInput } from './backupInput';
import { SaveConfirmation } from './SaveConfirmation';
import { useSaveFlow } from './saveSafety';
import { formatSlotSummaryLine, saveText, slotLabel } from './saveText';
import { getPauseAudioLabelKey } from './uiHelpers';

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

function formatSavedTime(savedAtIso: string, locale: Locale): string {
  const date = new Date(savedAtIso);
  if (Number.isNaN(date.getTime())) {
    return savedAtIso;
  }
  return date.toLocaleString(locale === 'zh-CN' ? 'zh-CN' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const FONT_SCALE_OPTIONS: ReadonlyArray<{ value: FontScaleLevel; labelKey: 'pause.fontScaleNormal' | 'pause.fontScaleLarge' | 'pause.fontScaleXlarge' }> = [
  { value: 'normal', labelKey: 'pause.fontScaleNormal' },
  { value: 'large', labelKey: 'pause.fontScaleLarge' },
  { value: 'xlarge', labelKey: 'pause.fontScaleXlarge' },
];

const TOUCH_MODE_OPTIONS: ReadonlyArray<{ value: TouchControlsMode; labelKey: 'pause.touchModeAuto' | 'pause.touchModeOn' | 'pause.touchModeOff' }> = [
  { value: 'auto', labelKey: 'pause.touchModeAuto' },
  { value: 'on', labelKey: 'pause.touchModeOn' },
  { value: 'off', labelKey: 'pause.touchModeOff' },
];

export interface PauseAccessibilitySectionProps {
  locale: Locale;
  accessibility: AccessibilitySettings;
  gamepadConnected: boolean;
  gamepadName: string | null;
  onChange: (patch: Partial<AccessibilitySettings>) => void;
}

export function PauseAccessibilitySection({
  locale,
  accessibility,
  gamepadConnected,
  gamepadName,
  onChange,
}: PauseAccessibilitySectionProps) {
  return (
    <section className="glimmer-pause-section" data-testid="pause-accessibility-section">
      <div className="glimmer-section-header-row">
        <h3 className="glimmer-section-heading">{t(locale, 'pause.accessibilitySection')}</h3>
        <span
          className={`glimmer-gamepad-status${gamepadConnected ? ' is-connected' : ''}`}
          data-testid="a11y-gamepad-status"
        >
          <span className="glimmer-gamepad-dot" aria-hidden="true" />
          <span>
            {gamepadConnected
              ? translateKey(locale, 'pause.gamepadConnected', {
                  name: gamepadName || 'Gamepad',
                })
              : t(locale, 'pause.gamepadDisconnected')}
          </span>
        </span>
      </div>

      <div className="glimmer-a11y-grid">
        <div className="glimmer-a11y-row">
          <div className="glimmer-a11y-label-col">
            <span className="glimmer-a11y-label">{t(locale, 'pause.fontScaleLabel')}</span>
          </div>
          <div className="glimmer-a11y-segmented" role="group" aria-label={t(locale, 'pause.fontScaleLabel')}>
            {FONT_SCALE_OPTIONS.map((opt) => {
              const active = accessibility.fontScale === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  className={`glimmer-a11y-seg-btn${active ? ' is-selected' : ''}`}
                  data-testid={`a11y-font-${opt.value}`}
                  aria-pressed={active}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onChange({ fontScale: opt.value });
                  }}
                >
                  {t(locale, opt.labelKey)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="glimmer-a11y-row">
          <div className="glimmer-a11y-label-col">
            <span className="glimmer-a11y-label">{t(locale, 'pause.touchControlsLabel')}</span>
          </div>
          <div className="glimmer-a11y-segmented" role="group" aria-label={t(locale, 'pause.touchControlsLabel')}>
            {TOUCH_MODE_OPTIONS.map((opt) => {
              const active = accessibility.touchControlsMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  className={`glimmer-a11y-seg-btn${active ? ' is-selected' : ''}`}
                  data-testid={`a11y-touch-${opt.value}`}
                  aria-pressed={active}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onChange({ touchControlsMode: opt.value });
                  }}
                >
                  {t(locale, opt.labelKey)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="glimmer-a11y-toggles">
          <button
            type="button"
            className={`glimmer-a11y-toggle-card${accessibility.highContrast ? ' is-active' : ''}`}
            data-testid="a11y-high-contrast"
            aria-pressed={accessibility.highContrast}
            onClick={(e) => {
              e.currentTarget.blur();
              onChange({ highContrast: !accessibility.highContrast });
            }}
          >
            <div className="glimmer-a11y-toggle-head">
              <span className="glimmer-a11y-label">{t(locale, 'pause.highContrastLabel')}</span>
              <span className={`glimmer-a11y-pill${accessibility.highContrast ? ' is-on' : ''}`}>
                {t(locale, accessibility.highContrast ? 'pause.toggleOn' : 'pause.toggleOff')}
              </span>
            </div>
            <span className="glimmer-a11y-desc">{t(locale, 'pause.highContrastDesc')}</span>
          </button>

          <button
            type="button"
            className={`glimmer-a11y-toggle-card${accessibility.fishingAssist ? ' is-active' : ''}`}
            data-testid="a11y-fishing-assist"
            aria-pressed={accessibility.fishingAssist}
            onClick={(e) => {
              e.currentTarget.blur();
              onChange({ fishingAssist: !accessibility.fishingAssist });
            }}
          >
            <div className="glimmer-a11y-toggle-head">
              <span className="glimmer-a11y-label">{t(locale, 'pause.fishingAssistLabel')}</span>
              <span className={`glimmer-a11y-pill${accessibility.fishingAssist ? ' is-on' : ''}`}>
                {t(locale, accessibility.fishingAssist ? 'pause.toggleOn' : 'pause.toggleOff')}
              </span>
            </div>
            <span className="glimmer-a11y-desc">{t(locale, 'pause.fishingAssistDesc')}</span>
          </button>

          <button
            type="button"
            className={`glimmer-a11y-toggle-card${accessibility.reducedMotion ? ' is-active' : ''}`}
            data-testid="a11y-reduced-motion"
            aria-pressed={accessibility.reducedMotion}
            onClick={(e) => {
              e.currentTarget.blur();
              onChange({ reducedMotion: !accessibility.reducedMotion });
            }}
          >
            <div className="glimmer-a11y-toggle-head">
              <span className="glimmer-a11y-label">{t(locale, 'pause.reducedMotionLabel')}</span>
              <span className={`glimmer-a11y-pill${accessibility.reducedMotion ? ' is-on' : ''}`}>
                {t(locale, accessibility.reducedMotion ? 'pause.toggleOn' : 'pause.toggleOff')}
              </span>
            </div>
            <span className="glimmer-a11y-desc">{t(locale, 'pause.reducedMotionDesc')}</span>
          </button>
        </div>
      </div>
    </section>
  );
}

export function PauseSaveModal() {
  const open = useGameStore((s) => s.pauseModalOpen);
  const dayEndOpen = useGameStore((s) => s.dayEndLedgerOpen);
  const titleOpen = useGameStore((s) => s.titleScreenOpen);
  const failure = useGameStore((s) => s.saveFailure);
  const locale = useGameStore((s) => s.locale);
  const setLocale = useGameStore((s) => s.setLocale);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const activeSaveSlot = useGameStore((s) => s.activeSaveSlot);
  const audioMuted = useGameStore((s) => s.audioMuted);
  const masterVolume = useGameStore((s) => s.masterVolume);
  const musicVolume = useGameStore((s) => s.musicVolume);
  const sfxVolume = useGameStore((s) => s.sfxVolume);
  const accessibility = useGameStore((s) => s.accessibility);
  const gamepadConnected = useGameStore((s) => s.gamepadConnected);
  const gamepadName = useGameStore((s) => s.gamepadName);
  const actions = useGameStore((s) => s.actions);

  const { flow, draft, prompt, busy, failed } = useSaveFlow('pause');
  const backupInput = useCallback((field: HTMLTextAreaElement | null) => {
    if (field) return bindBackupInput(field, flow.edit);
  }, [flow]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importButton = useRef<HTMLButtonElement>(null);

  const copy = saveText[locale];
  const warning = failure && failure.kind !== 'delete' && !titleOpen && (
    <p role="alert" className="save-warning" data-testid="save-warning">
      {slotLabel(locale, failure.slotId)}{' '}
      {failure.kind === 'overnight' ? copy.overnightFailed : copy.manualFailed}{' '}
      {copy.saveRecovery}
    </p>
  );
  if (dayEndOpen) return null;
  if (!open) return warning || null;

  const active = saveSlots.find((slot) => slot.slotId === activeSaveSlot);
  const slotsLoading = saveSlots === gameStore.getInitialState().saveSlots;
  const errors = {
    empty: t(locale, 'pause.importEmpty'),
    invalid: t(locale, 'pause.importInvalid'),
    unreadable: copy.unreadable,
  };

  function closeImport() {
    flow.dismiss();
    importButton.current?.focus();
  }

  return (
    <div
      className="glimmer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-pause-title"
      data-testid="pause-save-modal"
      onKeyDown={(event) => {
        if (event.key === 'Tab') event.stopPropagation();
        if (event.key === 'Escape' && draft) {
          event.stopPropagation();
          event.preventDefault();
          if (!event.repeat) closeImport();
        }
      }}
    >
      {prompt && (
        <SaveConfirmation locale={locale} prompt={prompt} busy={busy}
          onCancel={flow.cancel} onConfirm={flow.confirm} />
      )}
      <div className="glimmer-wood-frame glimmer-pause-card">
        <header className="glimmer-pause-header">
          <h2 id="glimmer-pause-title" className="glimmer-pause-title">
            {t(locale, 'pause.title')}
          </h2>
          <div className="glimmer-pause-top-actions">
            <button
              type="button"
              className="glimmer-primary-btn glimmer-btn-compact"
              data-testid="pause-save-now"
              disabled={busy || slotsLoading || !active}
              onClick={(e) => {
                e.currentTarget.blur();
                if (active) void flow.request('saveNow', active);
              }}
            >
              {t(locale, 'pause.saveNow')}
            </button>
            <button
              type="button"
              className="glimmer-secondary-btn glimmer-btn-compact"
              data-testid="pause-return-title"
              disabled={busy}
              onClick={(e) => {
                e.currentTarget.blur();
                flow.dismiss();
                actions?.returnToTitle();
              }}
            >
              {t(locale, 'pause.returnTitle')}
            </button>
            <button
              type="button"
              className="glimmer-secondary-btn glimmer-btn-compact"
              data-testid="pause-resume"
              autoFocus
              onClick={(e) => {
                e.currentTarget.blur();
                actions?.resumeGame();
              }}
            >
              {t(locale, 'pause.resume')}
            </button>
          </div>
        </header>

        {warning}
        {failed && !warning && !draft && <p className="glimmer-import-error" role="alert">{copy.failed}</p>}
        <div className="glimmer-pause-body">
          <section className="glimmer-pause-section">
            <h3 className="glimmer-section-heading">{t(locale, 'pause.slotsSection')}</h3>
            <div className="glimmer-slots-list">
              {saveSlots.map((slot) => {
                const isActive = slot.slotId === activeSaveSlot;
                const title = slotLabel(locale, slot.slotId);

                return (
                  <div
                    key={slot.slotId}
                    className={`glimmer-slot-card${isActive ? ' is-active' : ''}`}
                    data-testid={`save-slot-${slot.slotId}`}
                  >
                    <div className="glimmer-slot-info">
                      <div className="glimmer-slot-title-row">
                        <span className="glimmer-slot-name">{title}</span>
                        {isActive && (
                          <span className="glimmer-tag-gold">{t(locale, 'pause.activeBadge')}</span>
                        )}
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
                        <div className="glimmer-slot-meta">
                          <span>
                            {translateKey(locale, `seasons.${slot.meta.season}`)}{' '}
                            {translateKey(locale, 'hud.dayLabel', { day: slot.meta.day })}
                          </span>
                          <span>{formatClock(slot.meta.minuteOfDay)}</span>
                          <span className="glimmer-gold-text">{slot.meta.gold} g</span>
                          <span>{translateKey(locale, `zones.${slot.meta.activeZone}`)}</span>
                          <span className="glimmer-slot-time">
                            {formatSavedTime(slot.meta.savedAtIso, locale)}
                          </span>
                        </div>
                      ) : slot.status === 'empty' ? (
                        <div className="glimmer-slot-empty">{t(locale, 'pause.emptySlot')}</div>
                      ) : (
                        <div className="glimmer-slot-empty">{slot.error}</div>
                      )}
                    </div>

                    <div className="glimmer-slot-actions">
                      <button
                        type="button"
                        className="glimmer-secondary-btn glimmer-btn-xs"
                        disabled={busy || slotsLoading}
                        aria-haspopup={!isActive && slot.status !== 'empty' ? 'dialog' : undefined}
                        onClick={() => flow.request('save', slot)}
                      >
                        {t(locale, 'pause.saveToSlot')}
                      </button>
                      <button
                        type="button"
                        className="glimmer-secondary-btn glimmer-btn-xs"
                        disabled={busy || slot.status !== 'valid'}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          void flow.request('load', slot);
                        }}
                      >
                        {t(locale, 'pause.loadSlot')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="glimmer-pause-section" data-testid="pause-backup-section">
            <div className="glimmer-section-header-row">
              <h3 className="glimmer-section-heading">{t(locale, 'pause.backupSection')}</h3>
              <div className="glimmer-backup-btn-row">
                <button
                  type="button"
                  className="glimmer-secondary-btn glimmer-btn-xs"
                  data-testid="pause-export-json"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    actions?.exportActiveSaveJson();
                  }}
                >
                  {t(locale, 'pause.exportJson')}
                </button>
                <button
                  type="button"
                  className="glimmer-secondary-btn glimmer-btn-xs"
                  data-testid="pause-import-json"
                  ref={importButton}
                  aria-expanded={!!draft}
                  disabled={busy || slotsLoading}
                  onClick={() => {
                    actions?.playUiClick();
                    if (draft) flow.dismiss();
                    else flow.openImport();
                  }}
                >
                  {t(locale, 'pause.importJson')}
                </button>
              </div>
            </div>

            {draft && (
              <div className="glimmer-import-drawer" data-testid="pause-import-drawer">
                <p className="glimmer-shop-item-sub">{t(locale, 'pause.importDrawerHint')}</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="glimmer-file-input-hidden"
                  data-testid="pause-import-file"
                  tabIndex={-1}
                  aria-label={t(locale, 'pause.importChooseFile')}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void flow.read(file);
                  }}
                />
                <textarea
                  ref={backupInput}
                  className="glimmer-import-textarea"
                  rows={3}
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="off"
                  value={draft.text}
                  aria-label={t(locale, 'pause.importPlaceholder')}
                  aria-invalid={!!draft.error}
                  placeholder={t(locale, 'pause.importPlaceholder')}
                  data-testid="pause-import-textarea"
                  onChange={(e) => flow.edit(e.target.value)}
                />
                {draft.reading && <p role="status">{copy.reading}</p>}
                {draft.summary && (
                  <p className="save-summary is-backup" role="status" data-testid="pause-import-preview">
                    <strong>
                      {copy.backup} → {slotLabel(locale, activeSaveSlot)}
                    </strong>
                    {formatSlotSummaryLine(locale, draft.summary)}
                  </p>
                )}
                {(draft.error || failed) && (
                  <div className="glimmer-import-error" role="alert" data-testid="pause-import-error">
                    {draft.error ? errors[draft.error] : copy.failed}
                  </div>
                )}
                <div className="glimmer-import-actions">
                  <button
                    type="button"
                    className="glimmer-secondary-btn glimmer-btn-xs"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {t(locale, 'pause.importChooseFile')}
                  </button>
                  <div className="glimmer-import-actions-right">
                    <button
                      type="button"
                      className="glimmer-secondary-btn glimmer-btn-xs"
                      onClick={closeImport}
                    >
                      {t(locale, 'pause.importCancel')}
                    </button>
                    <button
                      type="button"
                      className="glimmer-primary-btn glimmer-btn-compact"
                      data-testid="pause-import-submit"
                      disabled={draft.reading || !!draft.error || busy || !active}
                      aria-haspopup="dialog"
                      onClick={() => flow.review(draft)}
                    >
                      {copy.review}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          <div className="glimmer-pause-bottom-grid">
            <section className="glimmer-pause-section">
              <div className="glimmer-section-header-row">
                <h3 className="glimmer-section-heading">{t(locale, 'pause.audioSection')}</h3>
                <button
                  type="button"
                  className={`glimmer-pill-toggle${audioMuted ? ' is-muted' : ''}`}
                  data-testid="pause-mute-toggle"
                  aria-pressed={audioMuted}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    actions?.toggleMute();
                  }}
                >
                  <SpeakerGlyph muted={audioMuted} />
                  <span>{t(locale, getPauseAudioLabelKey(audioMuted))}</span>
                </button>
              </div>

              <div className="glimmer-slider-list">
                <label className="glimmer-slider-row">
                  <span>{t(locale, 'pause.masterVolume')}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={masterVolume}
                    onChange={(e) => actions?.setMasterVolume(Number(e.target.value))}
                  />
                  <span className="glimmer-slider-val">{Math.round(masterVolume * 100)}%</span>
                </label>

                <label className="glimmer-slider-row">
                  <span>{t(locale, 'pause.musicVolume')}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={musicVolume}
                    onChange={(e) => actions?.setMusicVolume(Number(e.target.value))}
                  />
                  <span className="glimmer-slider-val">{Math.round(musicVolume * 100)}%</span>
                </label>

                <label className="glimmer-slider-row">
                  <span>{t(locale, 'pause.sfxVolume')}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={sfxVolume}
                    onChange={(e) => actions?.setSfxVolume(Number(e.target.value))}
                  />
                  <span className="glimmer-slider-val">{Math.round(sfxVolume * 100)}%</span>
                </label>
              </div>
            </section>

            <section className="glimmer-pause-section">
              <h3 className="glimmer-section-heading">{t(locale, 'pause.languageSection')}</h3>
              <div className="glimmer-lang-grid">
                <button
                  type="button"
                  className={`glimmer-lang-option${locale === 'zh-CN' ? ' is-selected' : ''}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    actions?.playUiClick();
                    setLocale('zh-CN');
                  }}
                >
                  简体中文
                </button>
                <button
                  type="button"
                  className={`glimmer-lang-option${locale === 'en' ? ' is-selected' : ''}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    actions?.playUiClick();
                    setLocale('en');
                  }}
                >
                  English
                </button>
              </div>
            </section>
          </div>

          <PauseAccessibilitySection
            locale={locale}
            accessibility={accessibility}
            gamepadConnected={gamepadConnected}
            gamepadName={gamepadName}
            onChange={(patch) => actions?.setAccessibilitySettings(patch)}
          />
        </div>
      </div>
    </div>
  );
}

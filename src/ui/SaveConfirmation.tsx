import { useLayoutEffect, useRef, useState } from 'react';
import { type Locale, t } from '../i18n';
import type { SavePrompt } from './saveSafety';
import { formatSlotSummaryLine, saveText, slotLabel } from './saveText';
import './SaveConfirmation.css';

interface Props {
  locale: Locale;
  prompt: SavePrompt;
  busy: boolean;
  onCancel: (prompt: SavePrompt) => void;
  onConfirm: (prompt: SavePrompt, clickCount: number) => void;
}

export function SaveConfirmation({ locale, prompt, busy, onCancel, onConfirm }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [ready, setReady] = useState(false);
  const { slot, kind } = prompt;
  const copy = saveText[locale];
  const effect = kind === 'import' && slot.status === 'empty' ? copy.emptyEffect : copy[`${kind}Effect`];
  const confirm = {
    delete: copy.clear,
    new: copy.start,
    save: copy.overwrite,
    import: t(locale, 'pause.importSubmit'),
  };

  useLayoutEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    modal.showModal();
    setReady(false);
    const timer = window.setTimeout(() => setReady(true), 500);
    return () => {
      window.clearTimeout(timer);
      modal.close();
    };
  }, [prompt]);

  return (
    <dialog
      ref={dialog}
      className="glimmer-wood-frame save-confirmation"
      lang={locale}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="save-confirm-title"
      aria-describedby="save-confirm-details"
      aria-busy={busy}
      data-testid="save-confirmation"
      onCancel={(event) => {
        event.preventDefault();
        onCancel(prompt);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          onCancel(prompt);
        }
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
      }}
    >
      <h2 id="save-confirm-title">{copy[kind]}</h2>
      <div id="save-confirm-details">
        <p className="save-summary">
          <strong>{slotLabel(locale, slot.slotId)}</strong>
          {slot.status === 'valid'
            ? formatSlotSummaryLine(locale, slot.meta)
            : t(locale, slot.status === 'empty' ? 'pause.emptySlot' : 'pause.corruptSlot')}
        </p>
        {prompt.kind === 'import' && (
          <p className="save-summary is-backup">
            <strong>{copy.backup}</strong>
            {formatSlotSummaryLine(locale, prompt.summary)}
          </p>
        )}
        <p>{effect}</p>
      </div>
      <div className="save-confirm-actions">
        <button type="button" className="glimmer-secondary-btn" autoFocus disabled={busy}
          data-testid="save-cancel" onClick={() => onCancel(prompt)}>
          {t(locale, 'pause.importCancel')}
        </button>
        <button type="button" className="glimmer-primary-btn" disabled={busy || !ready}
          data-testid="save-confirm" onClick={(event) => onConfirm(prompt, event.detail)}>
          {confirm[kind]}
        </button>
      </div>
    </dialog>
  );
}

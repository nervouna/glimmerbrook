const BULK_TEXT_LENGTH = 16_384;

export function bindBackupInput(field: HTMLTextAreaElement, edit: (text: string) => void) {
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let composing = false;

  function insert(event: Event, text: string | null | undefined) {
    if (composing || !event.cancelable || event.defaultPrevented) return;
    if (typeof text !== 'string' || text.length < BULK_TEXT_LENGTH) return;

    const { value, selectionStart: start, selectionEnd: end } = field;
    if (!Number.isInteger(start) || !Number.isInteger(end)) return;
    if (start < 0 || end < start || end > value.length) return;

    event.preventDefault();
    const inserted = text.replace(/\r\n?/g, '\n');
    field.value = value.slice(0, start) + inserted + value.slice(end);
    const caret = start + inserted.length;
    field.setSelectionRange(caret, caret);
    edit(field.value);
  }

  field.addEventListener('compositionstart', () => { composing = true; }, options);
  field.addEventListener('compositionend', () => { composing = false; }, options);
  field.addEventListener('beforeinput', (event) => {
    if (event.isComposing) return;
    if (event.inputType === 'insertText' || event.inputType === 'insertFromPaste') {
      insert(event, event.data);
    }
  }, options);
  field.addEventListener('paste', (event) => {
    insert(event, event.clipboardData?.getData('text/plain'));
  }, options);

  return () => controller.abort();
}

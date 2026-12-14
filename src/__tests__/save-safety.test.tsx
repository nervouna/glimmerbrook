import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SaveSlotSummary } from '../game/Persistence';
import { createGameStore, gameStore, type GameUIActions } from '../game/store';
import { t } from '../i18n';
import { createInitialWorldState } from '../sim/grid';
import { serializeSave } from '../sim/save';
import { createCalendarState } from '../sim/time';
import { bindBackupInput } from '../ui/backupInput';
import { PauseSaveModal } from '../ui/PauseSaveModal';
import { SaveConfirmation } from '../ui/SaveConfirmation';
import { createSaveFlow } from '../ui/saveSafety';
import { saveText } from '../ui/saveText';

const empty = { slotId: 'slot-1', status: 'empty', meta: null } satisfies SaveSlotSummary;
const occupied = {
  slotId: 'slot-2',
  status: 'valid',
  meta: {
    slotId: 'slot-2',
    slotName: 'Orchard',
    year: 2,
    season: 'autumn',
    day: 8,
    minuteOfDay: 785,
    gold: 4200,
    activeZone: 'homestead',
    savedAtIso: '2026-12-01T10:00:00Z',
    isMidDay: true,
  },
} satisfies SaveSlotSummary;
const damaged = {
  slotId: 'slot-3', status: 'corrupt', meta: null, error: 'Broken data',
} satisfies SaveSlotSummary;
const slots = [empty, occupied, damaged];

it.each(['zh-CN', 'en'] as const)('keeps all slot states and backup controls in the %s pause menu', locale => {
  const snapshot = {
    ...gameStore.getInitialState(), locale, pauseModalOpen: true, titleScreenOpen: false,
    saveSlots: slots, activeSaveSlot: occupied.slotId,
  };
  const spy = vi.spyOn(gameStore, 'getInitialState').mockReturnValue(snapshot);
  try {
    const html = renderToStaticMarkup(<PauseSaveModal />);
    const cards = html.split('data-testid="save-slot-').slice(1);
    expect(cards).toHaveLength(3);
    expect(cards[0]).toContain(t(locale, 'pause.emptySlot'));
    expect(cards[1]).toContain(t(locale, 'pause.activeBadge'));
    expect(cards[1]).toContain(t(locale, 'pause.midDayBadge'));
    expect(cards[1]).toContain('4200 g');
    expect(cards[2]).toContain(t(locale, 'pause.corruptSlot'));
    for (const card of cards) {
      expect(card).toContain(t(locale, 'pause.saveToSlot'));
      expect(card).toContain(t(locale, 'pause.loadSlot'));
    }
    expect(html).toContain(t(locale, 'pause.exportJson'));
    expect(html).toContain(t(locale, 'pause.importJson'));
    expect(html.match(/type="range"/g)).toHaveLength(3);
  } finally {
    spy.mockRestore();
  }
});

function backup(gold: number) {
  const world = createInitialWorldState(42);
  world.calendar = createCalendarState(1, 'spring', 5, 650);
  world.player.gold = gold;
  return serializeSave(world, 'Backup');
}

const first = backup(123);
const second = backup(789);

function pendingFile() {
  let resolve!: (text: string) => void;
  let reject!: () => void;
  const promise = new Promise<string>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { text: () => promise, resolve, reject };
}

function setup(screen: 'title' | 'pause' = 'pause') {
  const store = createGameStore();
  const actions = {
    startNewValley: vi.fn().mockResolvedValue(undefined),
    deleteSaveSlot: vi.fn().mockResolvedValue(undefined),
    loadSlotFromTitle: vi.fn().mockResolvedValue(undefined),
    loadFromSlot: vi.fn().mockResolvedValue(undefined),
    saveToSlot: vi.fn().mockResolvedValue(undefined),
    saveNow: vi.fn().mockResolvedValue(undefined),
    importSaveJsonToActiveSlot: vi.fn().mockResolvedValue({ ok: true }),
  };
  store.setState({
    actions: actions as unknown as GameUIActions,
    titleScreenOpen: screen === 'title',
    pauseModalOpen: screen === 'pause',
  });
  store.getState().setSaveSlots(slots, 'slot-2');
  const flow = createSaveFlow(screen, store);
  const disconnect = flow.connect();
  const state = flow.view.getState;
  function prompt() {
    const current = state().prompt;
    if (!current) throw new Error('Expected a confirmation');
    return current;
  }
  function draft() {
    const current = state().draft;
    if (!current) throw new Error('Expected an open import drawer');
    return current;
  }
  return { store, actions, flow, state, disconnect, prompt, draft };
}

describe('valley actions', () => {
  it('starts empty valleys and loads valid slots directly, without clearing empty slots', async () => {
    const { actions, flow, state } = setup('title');
    await flow.request('delete', empty);
    await flow.request('load', damaged);
    expect(actions.deleteSaveSlot).not.toHaveBeenCalled();
    expect(actions.loadSlotFromTitle).not.toHaveBeenCalled();
    await flow.request('new', empty);
    await flow.request('load', occupied);
    expect(actions.startNewValley).toHaveBeenCalledExactlyOnceWith('slot-1');
    expect(actions.loadSlotFromTitle).toHaveBeenCalledExactlyOnceWith('slot-2');
    expect(state().prompt).toBeNull();
  });

  it('keeps Save Now, same-slot and empty saves and normal pause loads direct', async () => {
    const { actions, flow, state } = setup();
    await flow.request('saveNow', occupied);
    await flow.request('save', occupied);
    await flow.request('save', empty);
    await flow.request('load', occupied);
    expect(actions.saveNow).toHaveBeenCalledOnce();
    expect(actions.saveToSlot.mock.calls).toEqual([['slot-2'], ['slot-1']]);
    expect(actions.loadFromSlot).toHaveBeenCalledExactlyOnceWith('slot-2');
    expect(state().prompt).toBeNull();
  });

  it.each([
    ['delete', 'deleteSaveSlot'],
    ['new', 'startNewValley'],
    ['save', 'saveToSlot'],
  ] as const)('requires a fresh %s confirmation for each occupied or damaged slot', async (kind, method) => {
    for (const slot of [occupied, damaged]) {
      const { actions, flow, store, prompt, state } = setup(kind === 'save' ? 'pause' : 'title');
      store.getState().setSaveSlots(slots, 'slot-1');
      flow.request(kind, slot);
      const cancelled = prompt();
      expect(cancelled.slot).toBe(slot);
      flow.cancel(cancelled);
      expect(state().prompt).toBeNull();
      flow.request(kind, slot);
      const current = prompt();
      await flow.confirm(cancelled, 0);
      await flow.confirm(current, 2);
      expect(actions[method]).not.toHaveBeenCalled();
      actions[method].mockImplementationOnce(async () => {
        await flow.request(kind, slot);
        await flow.confirm(current, 0);
      });
      await Promise.all([flow.confirm(current, 1), flow.confirm(current, 0)]);
      await flow.confirm(current, 1);
      expect(actions[method]).toHaveBeenCalledExactlyOnceWith(slot.slotId);
      expect(state().prompt).toBeNull();
    }
  });

  it('rejects a different action, a refreshed target and stale empty-slot shortcuts', async () => {
    const { store, flow, actions, prompt, state } = setup('title');
    flow.request('delete', occupied);
    const old = prompt();
    flow.cancel(old);
    flow.request('new', damaged);
    await flow.confirm(old, 1);
    const current = prompt();
    store.getState().setSaveSlots([occupied, { ...damaged }]);
    await flow.confirm(current, 0);
    await flow.request('new', empty);
    expect(actions.startNewValley).not.toHaveBeenCalled();
    expect(actions.deleteSaveSlot).not.toHaveBeenCalled();
    expect(state().prompt).toBeNull();
  });

  it('never treats the initial placeholder list as verified empty slots', async () => {
    const { store, flow, actions } = setup();
    const placeholders = store.getInitialState().saveSlots;
    store.getState().setSaveSlots(placeholders);
    for (const slot of placeholders) await flow.request('save', slot);
    expect(actions.saveToSlot).not.toHaveBeenCalled();
  });

  it('consumes a rejected attempt and allows a new review', async () => {
    const { actions, flow, state, prompt } = setup('title');
    actions.deleteSaveSlot.mockRejectedValueOnce(new Error('write failed'));
    flow.request('delete', damaged);
    const old = prompt();
    await flow.confirm(old, 0);
    expect(state().failed).toBe(true);
    await flow.confirm(old, 1);
    expect(actions.deleteSaveSlot).toHaveBeenCalledOnce();
    flow.request('delete', damaged);
    await flow.confirm(prompt(), 1);
    expect(actions.deleteSaveSlot).toHaveBeenCalledTimes(2);
    expect(state().failed).toBe(false);
  });
});

function backupField(edit: (text: string) => void, value = '', start = 0, end = start) {
  const listeners = new Map<string, (event: object) => void>();
  const field = {
    value,
    selectionStart: start,
    selectionEnd: end,
    setSelectionRange: vi.fn(),
    addEventListener(type: string, listener: (event: object) => void, options: AddEventListenerOptions) {
      listeners.set(type, listener);
      options.signal?.addEventListener('abort', () => listeners.delete(type));
    },
  };
  const detach = bindBackupInput(field as unknown as HTMLTextAreaElement, edit);
  function handle(type: string, props: object = {}) {
    const preventDefault = vi.fn();
    listeners.get(type)?.({ cancelable: true, preventDefault, ...props });
    return preventDefault;
  }
  function paste(text: string) {
    const getData = (format: string) => format === 'text/plain' ? text : '';
    return handle('paste', { clipboardData: { getData } });
  }
  return { field, handle, paste, detach };
}

describe('bulk backup input', () => {
  const large = '溪'.repeat(217_098);

  it.each([
    ['insertText', 0, 0, '', 'a\nbc'],
    ['insertFromPaste', 1, 3, 'a', 'c'],
    ['paste', 4, 4, 'a\nbc', ''],
  ] as const)('places %s at the selected range and collapses the caret', (type, start, end, left, right) => {
    const edit = vi.fn();
    const { field, handle, paste } = backupField(edit, 'a\nbc', start, end);
    const data = large + '\r\n🌱\r';
    const inserted = large + '\n🌱\n';
    const prevent = type === 'paste' ? paste(data) : handle('beforeinput', { inputType: type, data });
    expect(prevent).toHaveBeenCalledOnce();
    expect(field.value).toBe(left + inserted + right);
    const caret = left.length + inserted.length;
    expect(field.setSelectionRange).toHaveBeenCalledExactlyOnceWith(caret, caret);
    expect(edit).toHaveBeenCalledExactlyOnceWith(field.value);
  });

  it('leaves small, missing, non-text, composing and opted-out edits to the browser', () => {
    const edit = vi.fn();
    const { field, handle, paste } = backupField(edit, 'keep', 1, 3);
    const bulk = { inputType: 'insertText', data: large };
    for (const change of [
      { data: 'x' }, { data: null }, { data: undefined }, { inputType: 'insertFromDrop' },
      { inputType: 'insertCompositionText' }, { isComposing: true },
      { cancelable: false }, { defaultPrevented: true },
    ]) {
      expect(handle('beforeinput', { ...bulk, ...change })).not.toHaveBeenCalled();
    }
    expect(paste('{}')).not.toHaveBeenCalled();
    expect(handle('paste', { clipboardData: null })).not.toHaveBeenCalled();
    expect(handle('paste', { clipboardData: { getData: () => '' } })).not.toHaveBeenCalled();
    expect(field.value).toBe('keep');
    expect(edit).not.toHaveBeenCalled();
  });

  it('resumes plain paste after composition and stops listening on detach', () => {
    const edit = vi.fn();
    const { handle, paste, detach } = backupField(edit, 'keep', 1, 3);
    handle('compositionstart');
    expect(paste(large)).not.toHaveBeenCalled();
    expect(edit).not.toHaveBeenCalled();
    handle('compositionend');
    expect(paste(large)).toHaveBeenCalledOnce();
    detach();
    expect(handle('beforeinput', { inputType: 'insertText', data: large })).not.toHaveBeenCalled();
    expect(paste(large)).not.toHaveBeenCalled();
    expect(edit).toHaveBeenCalledExactlyOnceWith('k' + large + 'p');
  });

  it.each([[null, 2], [1, undefined], [-1, 2], [3, 1], [0, 5]])(
    'keeps native paste when selection %s to %s is unusable',
    (selectionStart, selectionEnd) => {
      const edit = vi.fn();
      const { field, paste } = backupField(edit, 'keep');
      Object.assign(field, { selectionStart, selectionEnd });
      expect(paste(large)).not.toHaveBeenCalled();
      expect(field.value).toBe('keep');
      expect(edit).not.toHaveBeenCalled();
    },
  );

  it('stages incomplete and malformed edits without accepting the previous review', async () => {
    const { flow, draft, prompt, state, actions } = setup();
    flow.openImport();
    flow.edit(first);
    flow.review(draft());
    const stale = prompt();
    for (const text of [second.slice(0, -1), large]) {
      const { paste } = backupField(flow.edit, draft().text, 0, draft().text.length);
      expect(paste(text)).toHaveBeenCalledOnce();
      expect(draft().error).toBe('invalid');
      expect(draft().text).toBe(text);
      flow.review(draft());
      expect(state().prompt).toBeNull();
    }
    await flow.confirm(stale, 1);
    expect(actions.importSaveJsonToActiveSlot).not.toHaveBeenCalled();
  });

  it.each(['paste', 'insertText', 'typing'])(
    'keeps %s after a late file read and requires a fresh confirmation after cancellation',
    async (source) => {
      const { flow, actions, draft, prompt, state } = setup();
      flow.openImport();
      const file = pendingFile();
      const pending = flow.read(file);
      const { handle, paste } = backupField(flow.edit);
      if (source === 'paste') {
        paste(second);
      } else if (source === 'insertText') {
        handle('beforeinput', { inputType: 'insertText', data: second });
      } else {
        expect(handle('beforeinput', { inputType: 'insertText', data: '{' })).not.toHaveBeenCalled();
        flow.edit('{');
        expect(draft().reading).toBeUndefined();
        flow.edit(second);
      }
      expect(draft().summary?.gold).toBe(789);
      flow.review(draft());
      const cancelled = prompt();
      flow.cancel(cancelled);
      const edited = draft();
      file.resolve(first);
      await pending;
      expect(draft()).toBe(edited);
      expect(state().prompt).toBeNull();
      flow.review(draft());
      const active = prompt();
      await flow.confirm(cancelled, 1);
      expect(actions.importSaveJsonToActiveSlot).not.toHaveBeenCalled();
      await flow.confirm(active, 1);
      expect(actions.importSaveJsonToActiveSlot).toHaveBeenCalledExactlyOnceWith(second);
    },
  );
});

describe('backup staging', () => {
  it.each(['file', 'paste'])('validates %s details before a cancellable, single import', async (source) => {
    const { flow, actions, draft, prompt, state } = setup();
    flow.openImport();
    if (source === 'file') await flow.read({ text: async () => first });
    else flow.edit('  ' + first + '\n');
    expect(draft().summary).toMatchObject({ season: 'spring', day: 5, gold: 123 });
    flow.review(draft());
    const old = prompt();
    expect(old.slot).toBe(occupied);
    flow.cancel(old);
    flow.review(draft());
    const current = prompt();
    await flow.confirm(old, 1);
    expect(actions.importSaveJsonToActiveSlot).not.toHaveBeenCalled();
    await Promise.all([flow.confirm(current, 0), flow.confirm(current, 1)]);
    expect(actions.importSaveJsonToActiveSlot).toHaveBeenCalledExactlyOnceWith(first);
    expect(state().draft).toBeNull();
  });

  it('requires review even on empty slots and invalidates a preview on edit or file change', async () => {
    const { store, flow, actions, draft, prompt, state } = setup();
    store.getState().setSaveSlots(slots, 'slot-1');
    flow.openImport();
    flow.edit(first);
    const stale = draft();
    flow.review(stale);
    const beforeEdit = prompt();
    expect(beforeEdit.slot).toBe(empty);
    flow.edit(second);
    flow.review(stale);
    await flow.confirm(beforeEdit, 0);
    expect(state().prompt).toBeNull();
    flow.review(draft());
    const beforeFile = prompt();
    await flow.read({ text: async () => first });
    await flow.confirm(beforeFile, 0);
    expect(actions.importSaveJsonToActiveSlot).not.toHaveBeenCalled();
  });

  it('keeps invalid, unreadable, empty and rejected imports out of the world', async () => {
    const { flow, actions, draft, state, prompt } = setup();
    flow.openImport();
    flow.review(draft());
    expect(draft().error).toBe('empty');
    flow.edit('{}');
    expect(draft().error).toBe('invalid');
    await flow.read({ text: async () => '{' });
    expect(draft().error).toBe('invalid');
    await flow.read({ text: async () => { throw new Error('read failed'); } });
    expect(draft().error).toBe('unreadable');
    flow.review(draft());
    expect(state().prompt).toBeNull();
    expect(actions.importSaveJsonToActiveSlot).not.toHaveBeenCalled();
    flow.edit(first);
    flow.review(draft());
    const old = prompt();
    actions.importSaveJsonToActiveSlot.mockResolvedValueOnce({ ok: false });
    await flow.confirm(old, 1);
    await flow.confirm(old, 1);
    expect(actions.importSaveJsonToActiveSlot).toHaveBeenCalledOnce();
    expect(state().failed).toBe(true);
    expect(draft().text).toBe(first);
  });

  it.each([true, false])('only stages the last file when newer finishes first = %s', async (newerFirst) => {
    const { flow, actions, draft, prompt } = setup();
    const older = pendingFile();
    const newer = pendingFile();
    flow.openImport();
    const a = flow.read(older);
    const b = flow.read(newer);
    if (newerFirst) {
      newer.resolve(second);
      await b;
      flow.review(draft());
      older.resolve(first);
      await a;
    } else {
      older.resolve(first);
      await a;
      expect(draft().text).toBe('');
      newer.resolve(second);
      await b;
      flow.review(draft());
    }
    expect(draft().text).toBe(second);
    expect(actions.importSaveJsonToActiveSlot).not.toHaveBeenCalled();
    await flow.confirm(prompt(), 1);
    expect(actions.importSaveJsonToActiveSlot).toHaveBeenCalledExactlyOnceWith(second);
  });

  it.each(['edit', 'drawer', 'pause', 'slot', 'ledger', 'unmount'])(
    'discards late reads and stale approvals across %s changes',
    async (change) => {
      const { store, flow, actions, draft, prompt, disconnect } = setup();
      const file = pendingFile();
      const failure = pendingFile();
      flow.openImport();
      flow.edit(second);
      flow.review(draft());
      const old = prompt();
      const rejected = flow.read(failure);
      const pending = flow.read(file);
      switch (change) {
        case 'edit': flow.edit(second); break;
        case 'drawer': flow.dismiss(); break;
        case 'pause':
          store.getState().setPauseModalOpen(false);
          store.getState().setPauseModalOpen(true);
          break;
        case 'slot':
          store.getState().setSaveSlots(slots, 'slot-1');
          store.getState().setSaveSlots(slots, 'slot-2');
          break;
        case 'ledger':
          store.setState({ dayEndLedgerOpen: true });
          store.setState({ dayEndLedgerOpen: false });
          break;
        case 'unmount':
          disconnect();
          flow.connect();
          break;
      }
      if (change !== 'edit') flow.openImport();
      const fresh = draft();
      file.resolve(first);
      failure.reject();
      await Promise.all([pending, rejected]);
      expect(draft()).toBe(fresh);
      await flow.confirm(old, 1);
      expect(actions.importSaveJsonToActiveSlot).not.toHaveBeenCalled();
    },
  );

  it('invalidates the displayed import when a controller closes pause or changes the active slot', async () => {
    const { store, flow, actions, draft, prompt } = setup();
    flow.openImport();
    flow.edit(first);
    flow.review(draft());
    const closed = prompt();
    store.getState().setPauseModalOpen(false);
    store.getState().setPauseModalOpen(true);
    flow.openImport();
    flow.edit(second);
    flow.review(draft());
    await flow.confirm(closed, 0);
    const changed = prompt();
    store.getState().setSaveSlots(slots, 'slot-3');
    await flow.confirm(changed, 1);
    expect(actions.importSaveJsonToActiveSlot).not.toHaveBeenCalled();
  });

  it('keeps an in-flight rejection from reopening an old review or submitting twice', async () => {
    const { flow, actions, store, state, draft, prompt } = setup();
    const pending = pendingFile();
    actions.importSaveJsonToActiveSlot.mockReturnValueOnce(pending.text());
    flow.openImport();
    flow.edit(first);
    flow.review(draft());
    const old = prompt();
    const attempt = flow.confirm(old, 1);
    store.getState().setPauseModalOpen(false);
    store.getState().setPauseModalOpen(true);
    await flow.confirm(old, 1);
    pending.reject();
    await attempt;
    expect(actions.importSaveJsonToActiveSlot).toHaveBeenCalledOnce();
    expect(state()).toMatchObject({ prompt: null, draft: null, failed: false, busy: false });
  });
});

describe('save review copy', () => {
  it('keeps complete bilingual keys', () => {
    expect(Object.keys(saveText.en).sort()).toEqual(Object.keys(saveText['zh-CN']).sort());
    for (const dictionary of Object.values(saveText)) {
      for (const value of Object.values(dictionary)) expect(value.trim()).not.toBe('');
    }
  });

  it.each(['zh-CN', 'en'] as const)('shows both calendars and a safe default in %s', (locale) => {
    const { flow, draft, prompt } = setup();
    flow.openImport();
    flow.edit(first);
    flow.review(draft());
    const html = renderToStaticMarkup(
      <SaveConfirmation locale={locale} prompt={prompt()} busy={false} onCancel={vi.fn()} onConfirm={vi.fn()} />,
    );
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain(locale === 'en' ? 'Slot 2' : '存档槽 2');
    expect(html).toContain(locale === 'en' ? 'Year 2 Autumn Day 8' : '第 2 年 秋季 第 8 天');
    expect(html).toContain(t(locale, 'seasons.spring'));
    for (const value of ['13:05', '4200 g', '10:50', '123 g']) expect(html).toContain(value);
    const buttons = html.match(/<button[^>]*>.*?<\/button>/g) ?? [];
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toMatch(/autoFocus=""/i);
    expect(buttons[0]).toContain(t(locale, 'pause.importCancel'));
    expect(buttons[1]).toContain(renderToStaticMarkup(t(locale, 'pause.importSubmit')));
    expect(buttons[1]).toContain('disabled=""');
  });
});

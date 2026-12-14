import { useLayoutEffect, useState } from 'react';
import { createStore, useStore } from 'zustand';
import type { SaveSlotMetadata, SaveSlotSummary } from '../game/Persistence';
import { gameStore } from '../game/store';
import { deserializeSave } from '../sim/save';

type Screen = 'title' | 'pause';
type SlotAction = 'delete' | 'new' | 'save';
export type ValleySummary = Pick<SaveSlotMetadata, 'year' | 'season' | 'day' | 'minuteOfDay' | 'gold'>;

export type SavePrompt = { slot: SaveSlotSummary } & (
  | { kind: SlotAction }
  | { kind: 'import'; text: string; summary: ValleySummary }
);

interface Draft {
  text: string;
  reading?: boolean;
  summary?: ValleySummary;
  error?: 'empty' | 'invalid' | 'unreadable';
}

interface SaveView {
  draft: Draft | null;
  prompt: SavePrompt | null;
  busy: boolean;
  failed: boolean;
}

const idle: SaveView = { draft: null, prompt: null, busy: false, failed: false };

function validate(text: string): Draft {
  const raw = text.trim();
  if (!raw) return { text, error: 'empty' };
  try {
    const { world } = deserializeSave(raw);
    return { text, summary: { ...world.calendar, gold: world.player.gold } };
  } catch {
    return { text, error: 'invalid' };
  }
}

export function createSaveFlow(screen: Screen, game = gameStore) {
  const view = createStore<SaveView>(() => idle);
  const { getState: current, setState: update } = view;

  function dismiss() {
    update({ ...idle, busy: current().busy });
  }

  function connect() {
    const unsubscribe = game.subscribe((next, prev) => {
      if (
        next.saveSlots !== prev.saveSlots ||
        next.activeSaveSlot !== prev.activeSaveSlot ||
        next.pauseModalOpen !== prev.pauseModalOpen ||
        next.titleScreenOpen !== prev.titleScreenOpen ||
        next.dayEndLedgerOpen !== prev.dayEndLedgerOpen ||
        next.actions !== prev.actions
      ) dismiss();
    });
    return () => {
      unsubscribe();
      dismiss();
    };
  }

  function available() {
    const state = game.getState();
    if (state.saveSlots === game.getInitialState().saveSlots) return false;
    if (current().busy || state.dayEndLedgerOpen) return false;
    if (screen === 'title') return state.titleScreenOpen && !state.pauseModalOpen;
    return state.pauseModalOpen && !state.titleScreenOpen;
  }

  async function submit(action: () => Promise<void | boolean | { ok: boolean }>) {
    update({ busy: true, failed: false });
    const pending = current();
    let failed: boolean;
    try {
      const result = await action();
      failed = result === false || (typeof result === 'object' && !result.ok);
    } catch {
      failed = true;
    }
    if (pending !== current()) {
      update({ busy: false });
    } else if (failed) {
      update({ busy: false, failed: true, prompt: null });
    } else {
      update(idle);
    }
  }

  function request(kind: SlotAction | 'load' | 'saveNow', slot: SaveSlotSummary) {
    const { actions, activeSaveSlot, saveSlots } = game.getState();
    if (!actions || !available() || current().prompt || !saveSlots.includes(slot)) return;
    const id = slot.slotId;
    const active = id === activeSaveSlot;
    if (kind === 'delete' && slot.status === 'empty') return;
    if (kind === 'load' && slot.status !== 'valid') return;
    if (kind === 'saveNow' && !active) return;
    dismiss();
    if (kind === 'load') {
      if (screen === 'title') return submit(() => actions.loadSlotFromTitle(id));
      return submit(() => actions.loadFromSlot(id));
    }
    if (kind === 'saveNow') return submit(actions.saveNow);
    if (kind === 'new' && slot.status === 'empty') return submit(() => actions.startNewValley(id));
    if (kind === 'save' && (active || slot.status === 'empty')) {
      return submit(() => actions.saveToSlot(id));
    }
    update({ prompt: { kind, slot } });
  }

  function openImport() {
    if (screen !== 'pause' || !available() || current().prompt) return;
    update({ draft: { text: '' }, failed: false });
  }

  function edit(text: string) {
    if (!available() || !current().draft) return;
    update({ draft: validate(text), prompt: null, failed: false });
  }

  async function read(file: Pick<File, 'text'>) {
    if (!available() || !current().draft) return;
    const reading = { text: '', reading: true };
    update({ draft: reading, prompt: null, failed: false });
    try {
      const text = await file.text();
      if (current().draft === reading) edit(text);
    } catch {
      if (current().draft === reading) update({ draft: { text: '', error: 'unreadable' } });
    }
  }

  function review(draft: Draft) {
    if (!available() || current().prompt || draft !== current().draft || draft.reading) return;
    if (!draft.summary) {
      if (!draft.error) edit(draft.text);
      return;
    }
    const { activeSaveSlot, saveSlots } = game.getState();
    const slot = saveSlots.find((item) => item.slotId === activeSaveSlot);
    if (!slot) return;
    update({
      prompt: { kind: 'import', slot, text: draft.text.trim(), summary: draft.summary },
      failed: false,
    });
  }

  function cancel(prompt: SavePrompt) {
    if (current().prompt === prompt && !current().busy) update({ prompt: null });
  }

  function confirm(prompt: SavePrompt, clickCount: number) {
    if (clickCount > 1 || !available() || prompt !== current().prompt) return;
    const { actions, activeSaveSlot, saveSlots } = game.getState();
    if (!actions || !saveSlots.includes(prompt.slot)) return;
    const id = prompt.slot.slotId;
    switch (prompt.kind) {
      case 'delete': return submit(() => actions.deleteSaveSlot(id));
      case 'new': return submit(() => actions.startNewValley(id));
      case 'save': return submit(() => actions.saveToSlot(id));
      case 'import':
        if (id !== activeSaveSlot) return;
        return submit(() => actions.importSaveJsonToActiveSlot(prompt.text));
    }
  }

  return { view, connect, request, openImport, edit, read, review, dismiss, cancel, confirm };
}

export function useSaveFlow(screen: Screen) {
  const [flow] = useState(() => createSaveFlow(screen));
  useLayoutEffect(flow.connect, [flow]);
  return { flow, ...useStore(flow.view) };
}

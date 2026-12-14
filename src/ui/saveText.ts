import type { SaveSlotId } from '../game/Persistence';
import { type Locale, translateKey } from '../i18n';
import { formatClock } from '../sim/time';
import type { ValleySummary } from './saveSafety';

const en = {
  delete: 'Clear this slot?',
  new: 'Start a new valley here?',
  save: 'Overwrite this valley?',
  import: 'Load this backup?',
  deleteEffect: 'Clearing this slot permanently deletes its save.',
  newEffect: 'The next save or overnight checkpoint will replace this valley.',
  saveEffect: 'Saving here will replace this valley with your current progress.',
  importEffect: 'This backup will overwrite the slot and replace your current progress, including unsaved changes.',
  emptyEffect: 'This backup will fill the slot and replace your current progress, including unsaved changes.',
  clear: 'Delete save',
  start: 'Start new valley',
  overwrite: 'Overwrite save',
  backup: 'Incoming backup',
  review: 'Review backup',
  reading: 'Reading backup…',
  unreadable: 'Could not read this file. Choose another backup or paste its JSON.',
  manualFailed: 'save failed.',
  overnightFailed: 'overnight save failed.',
  saveRecovery: 'Free up space and retry, or use Pause (Esc) to export a JSON backup before leaving.',
  deleteFailed: 'deletion was not confirmed. Check the slot and try again.',
  failed: 'Could not complete the action. Check the slot and try again.',
};

export const saveText: Record<Locale, typeof en> = {
  en,
  'zh-CN': {
    delete: '清空这个存档槽？',
    new: '在这里开启新溪谷？',
    save: '覆盖这个溪谷？',
    import: '载入这份备份？',
    deleteEffect: '清空后，此处的存档会被永久删除。',
    newEffect: '下次手动保存或过夜自动保存时，新溪谷会覆盖这里的存档。',
    saveEffect: '保存后，当前进度会覆盖这里的存档。',
    importEffect: '这份备份会覆盖这里的存档并取代当前进度，未保存的更改也会丢失。',
    emptyEffect: '这份备份会写入空槽并取代当前进度，未保存的更改也会丢失。',
    clear: '删除存档',
    start: '开启新溪谷',
    overwrite: '覆盖存档',
    backup: '即将载入的备份',
    review: '核对备份',
    reading: '正在读取备份…',
    unreadable: '无法读取文件，请另选备份或粘贴 JSON。',
    manualFailed: '保存失败。',
    overnightFailed: '过夜自动保存失败。',
    saveRecovery: '请腾出空间后重试，或在离开前从暂停菜单（Esc）导出 JSON 备份。',
    deleteFailed: '删除未确认，请检查存档后重试。',
    failed: '操作未完成，请核对存档槽后重试。',
  },
};

export function slotLabel(locale: Locale, slotId: SaveSlotId) {
  return translateKey(locale, 'pause.slotLabel', { slot: slotId.replace('slot-', '') });
}

export function formatSlotSummaryLine(locale: Locale, meta: ValleySummary) {
  const day = translateKey(locale, 'title.yearDayMeta', {
    year: meta.year,
    season: translateKey(locale, `seasons.${meta.season}`),
    day: meta.day,
  });
  return `${day} · ${formatClock(meta.minuteOfDay)} · ${meta.gold} g`;
}

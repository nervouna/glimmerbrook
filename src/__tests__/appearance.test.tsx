import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { APPEARANCE_CHOICES, DEFAULT_APPEARANCE, type Appearance } from '../content/appearance';
import { MASTER_PALETTE_32 } from '../content/palette';
import { gameStore } from '../game/store';
import { DICTIONARIES } from '../i18n';
import { applyAppearance, canWear } from '../sim/appearance';
import { sleepAndAdvanceDay } from '../sim/economy';
import { GardenEdits } from '../sim/garden';
import { createInitialWorldState } from '../sim/grid';
import { answerGuest } from '../sim/guests';
import { deserializeSave, SaveValidationError, serializeSave } from '../sim/save';
import { FarmerPortrait } from '../ui/FarmerPortrait';
import { ConnectedJournalModal } from '../ui/JournalModal';

const special: Appearance = {
  skin: 'umber', hair: 'braids', tint: 'silver', hat: 'songbird', outfit: 'harvest',
};

function reload(world: ReturnType<typeof createInitialWorldState>) {
  return deserializeSave(serializeSave(world, 'slot-1')).world;
}

describe('farmer appearance ownership', () => {
  it('starts with the straw hat and migrates only absent data without sharing a mutable look', () => {
    const world = createInitialWorldState();
    expect(world.player.appearance).toEqual(DEFAULT_APPEARANCE);
    expect(world.player.appearance.hat).toBe('straw');
    const old = JSON.parse(serializeSave(world, 'slot-1'));
    delete old.world.player.appearance;
    const restored = deserializeSave(JSON.stringify(old)).world;
    expect(restored).toEqual(world);
    expect(restored.player.appearance).not.toBe(world.player.appearance);
    expect(applyAppearance(restored, DEFAULT_APPEARANCE)).toEqual({ changed: false, events: [] });
  });

  it('accepts every combination independently of gender or season once earned', () => {
    const world = createInitialWorldState();
    world.totalCropsHarvested = 1;
    world.guests.records.owl = { firstDay: 1, lastVisit: 3, lastGreeting: 3, trust: 3 };
    const options = APPEARANCE_CHOICES;
    expect(options.skin.length).toBeGreaterThanOrEqual(4);
    expect(options.hair.length).toBeGreaterThanOrEqual(4);
    expect(options.tint.length).toBeGreaterThan(1);
    expect(options.hat).toEqual(expect.arrayContaining(['straw', 'bare', 'knit', 'bloom', 'ranger']));
    expect(options.outfit.length).toBeGreaterThanOrEqual(6);
    for (const skin of options.skin) {
      for (const hair of options.hair) {
        for (const tint of options.tint) {
          for (const hat of options.hat) {
            for (const outfit of options.outfit) {
              expect(canWear(world, { skin, hair, tint, hat, outfit })).toBe(true);
            }
          }
        }
      }
    }
  });

  it('requires a harvest and a full bond separately and preserves both across sleep and a mid-day save', () => {
    const world = createInitialWorldState();
    const coat = { ...DEFAULT_APPEARANCE, outfit: 'harvest' };
    const wings = { ...DEFAULT_APPEARANCE, hat: 'songbird' };
    expect(canWear(world, coat)).toBe(false);
    world.totalCropsHarvested = 1;
    expect(canWear(world, coat)).toBe(true);
    const edits = new GardenEdits(world);
    expect(edits.apply(world, 17, 9, { design: 'birdbath', tint: 'brook', rotation: 0 }).changed).toBe(true);
    for (let day = 1; day <= 3; day++) {
      sleepAndAdvanceDay(world);
      world.activeZone = 'homestead';
      world.player.x = 17;
      world.player.y = 8;
      expect(canWear(world, wings)).toBe(false);
      const visit = world.guests.today[0]!;
      expect(answerGuest(world, visit, 'join').changed).toBe(true);
      expect(answerGuest(world, visit, 'join').changed).toBe(false);
      expect(canWear(world, wings)).toBe(day === 3);
    }
    const draft = { ...special };
    const result = applyAppearance(world, draft);
    expect(result).toEqual({
      changed: true,
      events: [{ type: 'APPEARANCE_CHANGED', totalMinutes: world.calendar.totalMinutes }],
    });
    draft.hat = 'bare';
    expect(reload(world).player.appearance).toEqual(special);
    expect(new GardenEdits(world).apply(world, 17, 9, null).changed).toBe(true);
    sleepAndAdvanceDay(world);
    expect(world.guests.today).toEqual([]);
    expect(reload(world).player.appearance).toEqual(special);
    expect(canWear(createInitialWorldState(), special)).toBe(false);
  });

  it('rejects malformed, extra, inherited and unearned choices on apply and save boundaries', () => {
    const world = createInitialWorldState();
    const payload = JSON.parse(serializeSave(world, 'slot-1'));
    const invalid = [
      null, false, 1, 'straw', [], {}, { ...DEFAULT_APPEARANCE, name: 'F' },
      { ...DEFAULT_APPEARANCE, hair: 'toString' }, { ...DEFAULT_APPEARANCE, tint: ['ink'] },
      { ...DEFAULT_APPEARANCE, skin: '__proto__' }, { ...DEFAULT_APPEARANCE, hat: 'constructor' },
      { ...DEFAULT_APPEARANCE, outfit: 2 }, { ...DEFAULT_APPEARANCE, hat: 'songbird' },
      { ...DEFAULT_APPEARANCE, outfit: 'harvest' },
    ];
    expect(canWear(world, Object.create(DEFAULT_APPEARANCE))).toBe(false);
    for (const value of invalid) {
      expect(applyAppearance(world, value)).toEqual({ changed: false, events: [] });
      expect(world.player.appearance).toEqual(DEFAULT_APPEARANCE);
      payload.world.player.appearance = value;
      expect(() => deserializeSave(JSON.stringify(payload))).toThrow(SaveValidationError);
      const player = { ...world.player, appearance: value as Appearance };
      expect(() => serializeSave({ ...world, player }, 'slot-1')).toThrow(SaveValidationError);
    }
  });
});

describe('illustrated fitting mirror', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  function portrait(look: Appearance, turn = 0) {
    return renderToStaticMarkup(<FarmerPortrait look={look} turn={turn} />);
  }

  it('shows every tint, outfit and head combination and four distinct angles in palette', () => {
    const choices = APPEARANCE_CHOICES;
    const views = [0, 1, 2, 3].map(turn => portrait(special, turn));
    expect(new Set(views).size).toBe(4);
    const faces = new Set<string>();
    for (const hat of choices.hat) {
      for (const hair of choices.hair) {
        for (const tint of choices.tint) {
          const art = portrait({ ...DEFAULT_APPEARANCE, hat, hair, tint });
          for (const color of new Set(art.match(/#[a-f0-9]{6}/gi))) {
            expect(MASTER_PALETTE_32).toContain(color);
          }
          faces.add(art);
        }
      }
    }
    expect(faces.size).toBe(choices.hat.length * choices.hair.length * choices.tint.length);
    for (const key of ['skin', 'outfit'] as const) {
      const variants = choices[key].map(value => portrait({ ...DEFAULT_APPEARANCE, [key]: value }));
      expect(new Set(variants).size).toBe(choices[key].length);
    }
  });

  it.each(['zh-CN', 'en'] as const)('keeps the mirror, labels and lock hints inside inventory in %s', locale => {
    const initial = { ...gameStore.getInitialState(), locale, journalOpen: true };
    const store = vi.spyOn(gameStore, 'getInitialState').mockReturnValue(initial);
    const copy = DICTIONARIES[locale].wardrobe;
    const inventory = renderToStaticMarkup(<ConnectedJournalModal />);
    expect(inventory).toContain(copy.title);
    expect(inventory).toContain('inventory-sort-btn');
    store.mockReturnValue({ ...initial, wardrobeDraft: DEFAULT_APPEARANCE });
    const html = renderToStaticMarkup(<ConnectedJournalModal />);
    expect(html.match(/data-testid="journal-tab-/g)).toHaveLength(7);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(5);
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(2);
    for (const label of [copy.apply, copy.cancel, copy.reset, copy.bondHint, copy.harvestHint]) {
      expect(html).toContain(label);
    }
    for (const category of Object.values(APPEARANCE_CHOICES)) {
      for (const choice of category) expect(html).toContain(copy.options[choice]);
    }
  });
});

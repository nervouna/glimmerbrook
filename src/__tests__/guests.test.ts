import { describe, expect, it } from 'vitest';
import type { GardenDesign } from '../content/garden';
import { GUEST_IDS, GUESTS, type GuestId } from '../content/guests';
import { MASTER_PALETTE_32 } from '../content/palette';
import { DICTIONARIES } from '../i18n';
import { GuestRenderer, guestModel } from '../render/GuestRenderer';
import { LightingController } from '../render/LightingController';
import { sleepAndAdvanceDay, triggerPassOutIfNeeded } from '../sim/economy';
import { harvestCropOnTile, plantSeedOnTile } from '../sim/farming';
import { GardenEdits } from '../sim/garden';
import { createInitialWorldState, getTile, isWalkable, usePortal } from '../sim/grid';
import { answerGuest, guestForecast } from '../sim/guests';
import { deserializeSave, SaveValidationError, serializeSave } from '../sim/save';
import type { WorldState } from '../sim/state';
import { createCalendarState } from '../sim/time';
import { useToolOnFootprint } from '../sim/tools';

function reload(world: WorldState) {
  return deserializeSave(serializeSave(world, 'garden')).world;
}

function tile(world: WorldState, x: number, y: number) {
  return getTile(world.zones.homestead, x, y)!;
}

function place(world: WorldState, design: GardenDesign, x: number, y: number) {
  const piece = { design, tint: 'brook', rotation: 0 } as const;
  expect(new GardenEdits(world).apply(world, x, y, piece).changed, design).toBe(true);
}

function plant(world: WorldState, x: number, y: number, ripe = false) {
  const t = tile(world, x, y);
  t.tilled = true;
  t.watered = true;
  t.crop = { id: 'turnip', growthDays: ripe ? 3 : 0, harvestable: ripe, regrowCountdown: 0 };
}

function allHabitats() {
  const world = createInitialWorldState();
  world.totalCropsHarvested = 1;
  place(world, 'birdbath', 16, 13);
  place(world, 'berry_basket', 17, 14);
  place(world, 'reed_harp', 27, 15);
  place(world, 'moss_lantern', 25, 14);
  place(world, 'bell_arch', 24, 14);
  place(world, 'log_seat', 17, 16);
  place(world, 'trellis', 17, 17);
  place(world, 'quilt', 16, 15);
  tile(world, 25, 13).placeable = { id: 'path_stone' };
  tile(world, 24, 13).placeable = { id: 'fence' };
  tile(world, 16, 17).placeable = { id: 'planter' };
  plant(world, 18, 14);
  plant(world, 18, 16, true);
  plant(world, 18, 17);
  return world;
}

function eligible(world: WorldState) {
  return guestForecast(world).map((visit) => visit.id);
}

describe('Wildsong habitat forecast and arrivals', () => {
  it('welcomes a lone wren and a root hare from starter tools and a single watered seed', () => {
    const world = createInitialWorldState();
    place(world, 'birdbath', 17, 9);
    place(world, 'berry_basket', 18, 8);
    expect(eligible(world)).toEqual(['wren']);
    expect(useToolOnFootprint(world, 17, 8).changed).toBe(true);
    world.player.selectedSlot = 7;
    expect(plantSeedOnTile(world, 17, 8).changed).toBe(true);
    expect(eligible(world)).toEqual(['wren']);
    world.player.selectedSlot = 1;
    expect(useToolOnFootprint(world, 17, 8).changed).toBe(true);
    const forecast = guestForecast(world);
    expect(forecast).toEqual([{ id: 'wren', x: 17, y: 9 }, { id: 'hare', x: 18, y: 8 }]);
    expect(world.guests.today).toEqual([]);
    world.tomorrowWeather = 'sunny';
    const morning = sleepAndAdvanceDay(world);
    expect(morning.events.filter((event) => event.type === 'GUEST_ARRIVED')).toHaveLength(2);
    expect(world.guests.today).toEqual(forecast);
    expect(tile(world, 17, 8).crop?.growthDays).toBe(1);
    expect(eligible(world)).toEqual(['wren']);
    expect(reload(world).guests).toEqual(world.guests);
    expect(isWalkable(world.zones.homestead, 17, 9)).toBe(true);
  });

  it.each<[GuestId, number, number]>([
    ['wren', 16, 13], ['hare', 18, 14], ['owl', 24, 13], ['owl', 25, 14],
    ['frog', 27, 15], ['frog', 25, 14], ['gecko', 25, 13], ['gecko', 27, 15],
    ['squirrel', 18, 16], ['squirrel', 17, 17], ['mouse', 17, 14], ['mouse', 17, 16],
    ['bat', 16, 17], ['bat', 18, 17],
  ])('requires a local %s habitat even with the same objects elsewhere (%i,%i)', (id, x, y) => {
    const world = allHabitats();
    expect(eligible(world)).toContain(id);
    const source = tile(world, x, y);
    Object.assign(tile(world, 17, 9), source);
    delete source.placeable;
    delete source.crop;
    if (id === 'wren') delete tile(world, 17, 9).placeable;
    if (id === 'bat') {
      tile(world, 18, 16).watered = false;
      tile(world, 18, 14).watered = false;
    }
    expect(eligible(world)).not.toContain(id);
  });

  it('needs actual nearby water and resolves the correct perch even after harvest', () => {
    const world = allHabitats();
    const edits = new GardenEdits(world);
    edits.apply(world, 27, 15, null);
    place(world, 'reed_harp', 27, 14);
    expect(eligible(world)).not.toContain('frog');
    place(world, 'log_seat', 17, 9);
    const forecast = guestForecast(world);
    expect(forecast.find((visit) => visit.id === 'squirrel')).toEqual({ id: 'squirrel', x: 17, y: 16 });
    for (let i = 0; i < 3 && !world.guests.today.some((visit) => visit.id === 'squirrel'); i++) {
      sleepAndAdvanceDay(world);
    }
    world.activeZone = 'homestead';
    world.player.x = 18;
    world.player.y = 16;
    expect(harvestCropOnTile(world, 18, 16).changed).toBe(true);
    expect(reload(world).guests.today.some((visit) => visit.id === 'squirrel')).toBe(true);
  });

  it('rotates eight local habitats fairly before and after bonding, preferring new faces', () => {
    const world = allHabitats();
    const seen = new Set<GuestId>();
    const bonded = new Set<GuestId>();
    for (let day = 0; day < 13; day++) {
      plant(world, 18, 14);
      plant(world, 18, 16, true);
      plant(world, 18, 17);
      const forecast = guestForecast(world);
      expect(new Set(eligible(world))).toEqual(new Set(GUEST_IDS));
      sleepAndAdvanceDay(world);
      expect(world.guests.today).toEqual(forecast.slice(0, 3));
      expect(new Set(world.guests.today.map((v) => v.id)).size).toBe(3);
      world.activeZone = 'homestead';
      for (const visit of world.guests.today) {
        if (day < 2) expect(seen.has(visit.id)).toBe(false);
        if (day >= 10) {
          expect(world.guests.records[visit.id]?.trust).toBe(3);
          bonded.add(visit.id);
        }
        seen.add(visit.id);
        world.player.x = visit.x;
        world.player.y = visit.y;
        expect(answerGuest(world, visit, 'join').changed).toBe(true);
      }
      if (day === 2) expect(seen.size).toBe(8);
    }
    expect(bonded.size).toBe(8);
  });
});

describe('Guest memory', () => {
  it('awards once per species and totalDay across echo, join, reload, travel, edits, sleep and pass-out', () => {
    let world = createInitialWorldState();
    world.calendar = createCalendarState(1, 'winter', 14, 960);
    place(world, 'birdbath', 17, 9);
    place(world, 'birdbath', 18, 9);
    const gold = world.player.gold;
    for (let day = 1; day <= 5; day++) {
      if (day === 2) {
        triggerPassOutIfNeeded(world, 'midnight');
      } else if (day === 4) {
        world.player.stamina = 0;
        triggerPassOutIfNeeded(world, 'stamina');
      } else {
        sleepAndAdvanceDay(world);
      }
      if (day === 1) expect(world.morningNoteKey).toBe('toasts.yearTwoWelcome');
      if (day % 2 === 0) expect(world.morningNoteKey).toBe('notes.orenPassOut');
      expect(world.guests.today).toHaveLength(1);
      const stale = world.guests.today[0]!;
      world = reload(world);
      world.activeZone = 'homestead';
      world.player.x = stale.x;
      world.player.y = stale.y;
      expect(answerGuest(world, stale, 'join').changed).toBe(false);
      const visit = world.guests.today[0]!;
      expect(answerGuest(world, visit, [1, 1]).changed).toBe(false);
      const route = day % 2 ? GUESTS.wren.call : 'join';
      expect(answerGuest(world, visit, route).events).toContainEqual(expect.objectContaining({
        type: 'GUEST_ECHOED', reward: 5, trust: Math.min(3, day),
      }));
      const door = world.zones.homestead.portals.find((p) => p.targetZone === 'farmhouse')!;
      expect(usePortal(world, door).changed).toBe(true);
      expect(answerGuest(world, visit, 'join').changed).toBe(false);
      world = reload(world);
      expect(usePortal(world, world.zones.farmhouse!.portals[0]!).changed).toBe(true);
      world.player.x = stale.x;
      world.player.y = stale.y;
      const current = world.guests.today[0]!;
      const edits = new GardenEdits(world);
      edits.apply(world, current.x, current.y, { design: 'birdbath', tint: 'rose', rotation: 1 });
      expect(world.guests.today).toEqual([current]);
      expect(answerGuest(world, current, 'join').changed).toBe(false);
      expect(answerGuest(world, current, GUESTS.wren.call).changed).toBe(false);
      expect(world.player.gold).toBe(gold + 5 * day);
      expect(world.guests.records.wren).toEqual({
        firstDay: 57, lastVisit: 56 + day, lastGreeting: 56 + day, trust: Math.min(day, 3),
      });
      const replacement = day % 2 ? null : { design: 'quilt', tint: 'rose', rotation: 0 } as const;
      const removal = edits.apply(world, current.x, current.y, replacement);
      expect(removal.events.map((e) => e.type)).toContain('GUEST_LEFT');
      edits.undo(world);
      expect(answerGuest(world, current, 'join').changed).toBe(false);
      expect(reload(world).guests.today).toEqual([]);
    }
  });

  it('accepts legacy gardens without rerolling and rejects invalid visits and histories', () => {
    const world = createInitialWorldState();
    place(world, 'birdbath', 17, 9);
    const legacy = JSON.parse(serializeSave(world, 'old'));
    delete legacy.world.guests;
    expect(deserializeSave(JSON.stringify(legacy)).world).toEqual(world);
    sleepAndAdvanceDay(world);
    const visit = world.guests.today[0]!;
    const record = world.guests.records.wren!;
    const invalid = [
      null, [], { today: [], records: { owl: null } }, { today: [], records: { unknown: record } },
      { today: [], records: {}, extra: 1 },
      { today: [visit], records: { wren: {} } },
      ...[{ trust: 4 }, { trust: -1 }, { trust: 0.5 }, { trust: 2, lastGreeting: 2 },
        { lastGreeting: 3 }, { firstDay: 0 }, { firstDay: 3 }, { lastVisit: 1 }, { lastVisit: 3 },
        { lastGreeting: 2 }, { reward: 5 }].map((change) => ({
          today: [visit], records: { wren: { ...record, ...change } },
        })),
      ...[[visit, visit], [visit, visit, visit, visit], [null], [{ ...visit, x: 17.5 }],
        [{ ...visit, id: 'hare' }], [{ ...visit, y: 8 }], [{ ...visit, y: -1 }],
        [{ ...visit, id: 'toString' }]].map((today) => ({ today, records: { wren: record } })),
    ];
    for (const guests of invalid) {
      expect(() => reload(Object.assign(structuredClone(world), { guests }))).toThrow(SaveValidationError);
    }
  });
});

describe('Guest craft', () => {
  it('gives each visitor distinct localized stages, notes and palette-locked moving parts', () => {
    const calls = new Set<string>();
    expect(GUEST_IDS).toHaveLength(8);
    for (const id of GUEST_IDS) {
      const call = GUESTS[id].call;
      expect(call.length).toBeGreaterThanOrEqual(3);
      expect(call.every((n) => [1, 2, 3, 4, 5].includes(n))).toBe(true);
      calls.add(call.join(''));
      for (const dict of Object.values(DICTIONARIES)) {
        const entry = dict.guests.species[id];
        expect(entry.name).toBeTruthy();
        expect(entry.clue).toMatch(/[1-3]/);
        expect(new Set([entry.note, entry.shy, entry.familiar, entry.bond]).size).toBe(4);
      }
      const blocks = guestModel(id);
      expect(new Set(blocks.map((b) => b.part)).size).toBeGreaterThanOrEqual(5);
      expect(blocks.length).toBeLessThanOrEqual(64);
      for (const block of blocks) expect(MASTER_PALETTE_32).toContain(block.color);
    }
    expect(calls.size).toBe(8);
  });

  it('batches all three guests and signs, holds still for reduced motion and clears on departure', () => {
    const lighting = new LightingController();
    const renderer = new GuestRenderer(lighting.sharedUniforms);
    const world = allHabitats();
    sleepAndAdvanceDay(world);
    world.activeZone = 'homestead';
    renderer.update(world, 0, true, false);
    const still = renderer.animals.instanceMatrix.array.slice();
    renderer.update(world, 1, true, false);
    expect(renderer.animals.instanceMatrix.array).toEqual(still);
    renderer.update(world, 2, false, true);
    expect(renderer.animals.instanceMatrix.array).not.toEqual(still);
    expect(renderer.animals.count).toBeLessThanOrEqual(3 * 64);
    expect(renderer.animals.count).toBeGreaterThan(45);
    expect(renderer.signs.visible).toBe(false);
    renderer.update(world, 3, false, false);
    expect(renderer.signs.visible).toBe(true);
    expect(renderer.group.children).toHaveLength(2);
    world.activeZone = 'square';
    renderer.update(world, 4, false, false);
    expect(renderer.group.visible).toBe(false);
    renderer.dispose();
    lighting.dispose();
  });
});

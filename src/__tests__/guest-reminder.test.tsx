import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GUESTS } from '../content/guests';
import { createGameStore, gameStore } from '../game/store';
import { sleepAndAdvanceDay } from '../sim/economy';
import { GardenEdits } from '../sim/garden';
import { createInitialWorldState, getTile } from '../sim/grid';
import { answerGuest, GUEST_GIFT, welcomeGuests } from '../sim/guests';
import { deserializeSave, serializeSave } from '../sim/save';
import { createCalendarState } from '../sim/time';
import { HUD } from '../ui/HUD';

afterEach(() => vi.restoreAllMocks());

function morning() {
  const world = createInitialWorldState();
  world.calendar = createCalendarState(1, 'spring', 2, 360);
  const edits = new GardenEdits(world);
  edits.apply(world, 17, 9, { design: 'birdbath', tint: 'brook', rotation: 0 });
  edits.apply(world, 18, 8, { design: 'berry_basket', tint: 'rose', rotation: 0 });
  const soil = getTile(world.zones.homestead, 17, 8)!;
  soil.tilled = true;
  soil.watered = true;
  soil.crop = { id: 'turnip', growthDays: 1, harvestable: false, regrowCountdown: 0 };
  welcomeGuests(world);
  expect(world.guests.today.map(visit => visit.id)).toEqual(['wren', 'hare']);
  const store = createGameStore();
  store.setState({ locale: 'en' });
  vi.spyOn(gameStore, 'getInitialState').mockImplementation(store.getState);
  const sync = (current = world) => store.getState().syncFromWorld(current, 0, null, false);
  sync();
  return { world, store, sync };
}

function hud() {
  return renderToStaticMarkup(<HUD />);
}

describe('garden arrival reminders', () => {
  it('advances on a greeting, pays once and keeps the garden total even after loading', () => {
    const { world, store, sync } = morning();
    const visits = world.guests.today;
    const gold = world.player.gold;
    expect(hud()).toContain('Scarf-tailed Wren at the Finch Bath');
    expect(answerGuest(world, visits[0]!, GUESTS.wren.call).changed).toBe(true);
    sync();
    expect(store.getState().guestVisits).toBe(visits);
    expect(hud()).toContain('Root Hare at the Berry Basket');
    expect(answerGuest(world, visits[0]!, 'join').changed).toBe(false);
    sync();
    expect(world.player.gold).toBe(gold + GUEST_GIFT);
    const loaded = deserializeSave(serializeSave(world, 'morning')).world;
    sync(loaded);
    expect(hud()).toContain('Root Hare at the Berry Basket');
    expect(answerGuest(loaded, loaded.guests.today[1]!, 'join').changed).toBe(true);
    sync(loaded);
    expect(hud()).not.toContain('guest-arrival');
    sync(deserializeSave(serializeSave(loaded, 'afternoon')).world);
    expect(hud()).not.toContain('guest-arrival');
    expect(hud()).toMatch(/data-testid="hud-garden-btn".*?♪ 2<\/span><\/button>/);
  });

  it('notices only a changed greeting date even with the same list, gold and trust', () => {
    const { world, store, sync } = morning();
    const before = store.getState();
    sync();
    expect(store.getState()).toBe(before);
    world.guests.records.wren!.lastGreeting = world.calendar.totalDay;
    sync();
    const after = store.getState();
    expect(after.guestReminder?.id).toBe('hare');
    sync();
    expect(store.getState()).toBe(after);
  });

  it('defers blocked arrivals and does not replay a completed one after interruptions', () => {
    const { world, store, sync } = morning();
    const { setToast, setWorldMapOpen, finishGuestReminder } = store.getState();
    const toast = { id: 1, messageKey: 'pause.savedSuccess' };
    setToast(toast);
    expect(hud()).toContain('hud-toast');
    expect(hud()).not.toContain('guest-arrival');
    setWorldMapOpen(true);
    setToast(null);
    expect(hud()).not.toContain('guest-arrival');
    setWorldMapOpen(false);
    store.setState({ curioDisplayModalOpen: true });
    expect(hud()).not.toContain('guest-arrival');
    store.setState({ curioDisplayModalOpen: false, locale: 'zh-CN' });
    world.activeZone = 'square';
    sync();
    expect(hud()).not.toContain('guest-arrival');
    world.activeZone = 'farmhouse';
    sync();
    expect(hud()).toContain('class="guest-arrival" role="status"');
    expect(hud()).toContain('围巾尾鹪鹩在小雀浴池等你');
    finishGuestReminder(store.getState().guestReminder!);
    setWorldMapOpen(true);
    setWorldMapOpen(false);
    setToast(toast);
    setToast(null);
    world.activeZone = 'homestead';
    sync();
    expect(hud()).not.toContain('guest-arrival');
    expect(answerGuest(world, world.guests.today[0]!, 'join').changed).toBe(true);
    sync();
    expect(hud()).toContain('萝根兔在满篮野莓等你');
  });

  it('isolates completed reminders by world and absolute day across the new year', () => {
    const { world, store, sync } = morning();
    const { finishGuestReminder } = store.getState();
    const first = store.getState().guestReminder!;
    finishGuestReminder(first);
    sync();
    expect(hud()).not.toContain('guest-arrival');
    const loaded = deserializeSave(serializeSave(world, 'morning')).world;
    sync(loaded);
    finishGuestReminder(first);
    expect(hud()).toContain('Scarf-tailed Wren');
    loaded.calendar = createCalendarState(1, 'winter', 14, 960);
    welcomeGuests(loaded);
    sync(loaded);
    finishGuestReminder(store.getState().guestReminder!);
    expect(answerGuest(loaded, loaded.guests.today[0]!, 'join').changed).toBe(true);
    sync(loaded);
    expect(hud()).toContain('Root Hare');
    sleepAndAdvanceDay(loaded);
    sync(loaded);
    expect(loaded.calendar.totalDay).toBe(57);
    expect(hud()).toContain('Scarf-tailed Wren');
  });
});

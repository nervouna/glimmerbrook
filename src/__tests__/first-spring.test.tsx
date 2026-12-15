import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { createGameStore, gameStore, type GameUIState } from '../game/store';
import { GardenStudio } from '../game/GardenStudio';
import { advanceCropsForNewDay, harvestCropOnTile, plantSeedOnTile } from '../sim/farming';
import { answerGuest } from '../sim/guests';
import { GardenEdits } from '../sim/garden';
import { createInitialWorldState, getTile } from '../sim/grid';
import { rotateInventoryRows } from '../sim/inventory';
import type { WorldState } from '../sim/state';
import { createCalendarState } from '../sim/time';
import { useToolOnFootprint } from '../sim/tools';
import { HUD } from '../ui/HUD';

afterEach(() => vi.restoreAllMocks());

const plot = { x: 17, y: 8, inRange: true };

function farm() {
  const world = createInitialWorldState();
  world.weather = 'sunny';
  return world;
}

function soil(world: WorldState) {
  return getTile(world.zones.homestead, plot.x, plot.y)!;
}

function hud(world: WorldState, patch: Partial<GameUIState> = {}, target: typeof plot | null = null) {
  const store = createGameStore();
  store.getState().syncFromWorld(world, 0, target, false);
  vi.spyOn(gameStore, 'getInitialState').mockReturnValue({
    ...store.getState(), locale: 'en', ...patch,
  });
  return renderToStaticMarkup(<HUD />);
}

function guide(world: WorldState, patch: Partial<GameUIState> = {}) {
  return hud(world, patch).match(/data-testid="objective-pill"[\s\S]*?<\/aside>/)?.[0] ?? '';
}

function till(world: WorldState) {
  world.player.selectedSlot = 0;
  expect(useToolOnFootprint(world, 17, 8, 0).changed).toBe(true);
}

function sow(world: WorldState) {
  world.player.selectedSlot = 7;
  expect(plantSeedOnTile(world, 17, 8).changed).toBe(true);
}

function water(world: WorldState, x = 17) {
  world.player.selectedSlot = 1;
  expect(useToolOnFootprint(world, x, 8, 0).changed).toBe(true);
}

describe('first morning', () => {
  it('follows the actual tool and seed slots, row rotation and target', () => {
    const world = farm();
    expect(guide(world)).toContain('Space');
    world.player.selectedSlot = 2;
    expect(guide(world)).toContain('>1</kbd>');
    till(world);
    expect(guide(world)).toContain('>8</kbd>');
    const bag = world.player.inventory;
    bag[8] = bag[7]!;
    bag[7] = null;
    expect(guide(world)).toContain('>9</kbd>');
    rotateInventoryRows(bag);
    expect(guide(world)).toContain('>R</kbd>');
    expect(guide(world)).not.toContain('>9</kbd>');
    rotateInventoryRows(bag, -1);
    world.player.selectedSlot = 8;
    expect(plantSeedOnTile(world, 17, 8).changed).toBe(true);
    expect(guide(world)).toContain('>2</kbd>');
    bag[3] = bag[1]!;
    bag[1] = null;
    expect(guide(world)).toContain('>4</kbd>');
    world.player.y += 4;
    expect(guide(world)).not.toContain('Space');
    expect(guide(world)).toContain('Face');
  });

  it('gives touch and controller hints without keyboard-only instructions', () => {
    const world = farm();
    const accessibility = { ...gameStore.getState().accessibility, touchControlsMode: 'on' as const };
    expect(guide(world, { accessibility })).toContain('●');
    expect(guide(world, { gamepadConnected: true })).toContain('>A</kbd>');
    till(world);
    expect(guide(world, { gamepadConnected: true })).toContain('LB/RB');
    expect(hud(world, {}, plot)).toContain('Left click');
  });

  it.each(['rain', 'can'])('skips a second watering after %s and offers a reason to return', (source) => {
    const world = farm();
    if (source === 'rain') world.weather = 'rainy';
    till(world);
    if (source === 'can') water(world);
    expect(world.objectiveStep).toBe(1);
    sow(world);
    expect(soil(world).watered).toBe(true);
    expect(world.objectiveStep).toBe(3);
    expect(guide(world)).toContain('Berry Basket');
    expect(guide(world)).toContain('confirm the Berry Basket');
    expect(guide(world)).toContain('Root Hare');
    expect(guide(world)).toContain('tomorrow');
    expect(guide(world)).toContain('bed');
    const garden = new GardenEdits(world);
    garden.apply(world, 17, 9, { design: 'berry_basket', tint: 'rose', rotation: 0 });
    expect(guide(world)).toContain('Basket in place');
    garden.apply(world, 17, 9, null);
    world.calendar.minuteOfDay = 1020;
    expect(guide(world)).toContain('pond');
    world.calendar.minuteOfDay = 1360;
    expect(guide(world)).not.toContain('pond');
    expect(guide(world)).toContain('midnight');
    world.objectiveDismissed = true;
    expect(guide(world)).toBe('');
    expect(hud(world)).toContain('crop-cue');
    world.objectiveDismissed = false;
    world.calendar = createCalendarState(1, 'spring', 2, 360);
    expect(guide(world)).toBe('');
  });

  it('updates the opening cue on the first call, bath placement, undo and departure', () => {
    const world = farm();
    till(world);
    sow(world);
    water(world);
    const studio = new GardenStudio(world, 0, 15);
    studio.run(world, 'place', 0);
    expect(guide(world)).toContain('A visitor');
    answerGuest(world, world.guests.today[0]!, 'join');
    expect(guide(world)).toContain('First duet');
    expect(guide(world)).toContain('Set out a Finch Bath');
    const garden = new GardenEdits(world);
    const bath = { design: 'birdbath', tint: 'brook', rotation: 0 } as const;
    expect(garden.apply(world, 16, 13, bath).changed).toBe(true);
    expect(guide(world)).toContain('Bath ready');
    expect(hud(world)).not.toContain('glimmer-hud-top-left field-morning');
    garden.undo(world);
    expect(guide(world)).toContain('Set out a Finch Bath');
    studio.run(world, 'undo', 0);
    expect(guide(world)).not.toContain('right away');
    expect(guide(world)).toContain('tomorrow');
  });

  it('does not complete watering on an empty neighboring patch', () => {
    const world = farm();
    till(world);
    sow(world);
    getTile(world.zones.homestead, 18, 8)!.tilled = true;
    water(world, 18);
    expect(world.objectiveStep).toBe(2);
    water(world);
    expect(world.objectiveStep).toBe(3);
  });
});

describe('field cue', () => {
  it('updates the same facing tile, keeps actions and skips identical store writes', () => {
    const world = farm();
    till(world);
    world.player.selectedSlot = 7;
    expect(hud(world)).toContain('Sow here');
    sow(world);
    const store = createGameStore();
    const sync = () => store.getState().syncFromWorld(world, 0, null, false);
    sync();
    const before = store.getState();
    expect(before.fieldHint).toMatchObject({ cropId: 'turnip', watered: false });
    sync();
    expect(store.getState()).toBe(before);
    expect(hud(world)).toContain('Thirsty');
    expect(hud(world)).toContain('Spring 4');
    soil(world).watered = true;
    sync();
    expect(store.getState().fieldHint?.watered).toBe(true);
    expect(hud(world)).toContain('Watered');
    advanceCropsForNewDay(world, 'spring', 'rainy');
    world.calendar = createCalendarState(1, 'spring', 2, 360);
    world.player.y += 5;
    expect(hud(world, {}, { ...plot, inRange: false })).toContain('Spring 4');
    expect(hud(world)).not.toContain('Watered');
  });

  it('shows a repeat harvest from the countdown, ready wheat and withered cleanup', () => {
    const world = farm();
    till(world);
    const tile = soil(world);
    tile.crop = { id: 'strawberry', growthDays: 5, regrowCountdown: 0, harvestable: true };
    expect(hud(world)).toContain('Ripe');
    harvestCropOnTile(world, 17, 8);
    expect(hud(world)).toContain('Regrowing');
    expect(hud(world)).toContain('Spring 4');
    tile.crop = { id: 'golden_wheat', growthDays: 3, regrowCountdown: 0, harvestable: true };
    world.calendar = createCalendarState(1, 'autumn', 14, 360);
    expect(hud(world)).toContain('Sickle');
    expect(hud(world)).toContain('today');
    advanceCropsForNewDay(world, 'winter', 'sunny');
    expect(hud(world)).toContain('Withered');
    expect(hud(world)).toContain('Sickle');
  });

  it('warns before loss and respects carryover, heat and the new year', () => {
    const world = farm();
    till(world);
    world.calendar = createCalendarState(1, 'summer', 14, 360);
    world.player.selectedSlot = 7;
    world.player.inventory[7] = { itemId: 'seed_sweet_corn', count: 2, quality: 0 };
    expect(hud(world)).toContain('Autumn 6');
    sow(world);
    expect(hud(world)).toContain('Autumn 6');
    world.calendar = createCalendarState(1, 'autumn', 13, 360);
    expect(hud(world)).toContain('wither');
    world.calendar = createCalendarState(1, 'winter', 14, 360);
    getTile(world.zones.homestead, 19, 10)!.placeable = { id: 'winter_brazier' };
    expect(hud(world)).toContain('Year 2');
    expect(hud(world)).toContain('Spring 6');
    expect(hud(world)).toContain('Brazier');
    delete soil(world).crop;
    expect(hud(world)).toContain('Spring 6');
    delete getTile(world.zones.homestead, 19, 10)!.placeable;
    expect(hud(world)).toContain('Out of season');
    expect(hud(world)).not.toContain('Sow here');
  });

  it('renders bilingual high-contrast cues alongside prompts and hides them under overlays', () => {
    const world = farm();
    till(world);
    sow(world);
    const accessibility = { ...gameStore.getState().accessibility, highContrast: true, fontScale: 'xlarge' as const };
    const html = hud(world, { locale: 'zh-CN', accessibility, contextualPrompt: { actionKey: 'prompts.enterFarmhouse' } });
    const app = renderToStaticMarkup(<App />);
    expect(app).toContain('data-high-contrast="true"');
    expect(app).toContain('data-font-scale="xlarge"');
    expect(app).toContain('data-testid="crop-cue"');
    expect(html).toContain('春季4日');
    expect(html).toContain('缺水');
    expect(html).toContain('contextual-prompt');
    expect(html).toContain('hud-view-btn');
    for (const patch of [
      { hudVisible: false }, { titleScreenOpen: true }, { photoModeOpen: true },
      { arrivalLetterOpen: true }, { journalOpen: true }, { worldMapOpen: true },
      { shopModal: 'mina' as const }, { restBenchOpen: true }, { curioDisplayModalOpen: true },
      { dialogue: {
        npcId: 'mina' as const, expression: 'neutral' as const, textKey: 'dialogue',
        friendshipPoints: 0, giftedToday: false, giftGainPoints: null, completableQuest: null,
      } },
      { garden: new GardenStudio(world, 0, 15).snapshot(world) },
    ]) {
      expect(hud(world, patch)).not.toContain('crop-cue');
    }
  });
});

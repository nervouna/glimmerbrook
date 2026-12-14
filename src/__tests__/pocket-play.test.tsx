import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGameStore, gameStore, type GameUIState } from '../game/store';
import { t, translateKey, type Locale } from '../i18n';
import { plantSeedOnTile } from '../sim/farming';
import { GardenEdits } from '../sim/garden';
import { createInitialWorldState, getTile } from '../sim/grid';
import { welcomeGuests } from '../sim/guests';
import { rotateInventoryRows } from '../sim/inventory';
import { createCalendarState } from '../sim/time';
import { useToolOnFootprint } from '../sim/tools';
import { HUD } from '../ui/HUD';
import { ConnectedTouchControls, releaseTouchInputs } from '../ui/TouchControls';

afterEach(() => vi.restoreAllMocks());

async function readCompactHud() {
  const moduleName = 'node:fs';
  const fs: { readFileSync(path: URL, encoding: 'utf8'): string } = await import(moduleName);
  return fs.readFileSync(new URL('../ui/compactHud.css', import.meta.url), 'utf8');
}

it('uses explicit tracks for every compact grid template with named areas', async () => {
  const compactHud = await readCompactHud();
  const templates = compactHud.match(/\bgrid-template\s*:[^;{}]*["'][^;{}]*;/g) ?? [];
  expect(templates).toEqual(expect.arrayContaining([
    expect.stringMatching(/["']header header["']/),
    expect.stringMatching(/["']header header header["']/),
  ]));
  for (const template of templates) {
    expect(template).not.toMatch(/\brepeat\s*\(/i);
  }
});

it('lets updates scroll while the portrait controls stay anchored below the farmer', async () => {
  const css = await readCompactHud();
  const portrait = css.slice(css.indexOf('@media (max-width: 619px)'));
  expect(portrait).toContain('flex-direction: row');
  expect(portrait).toContain('"guide guide" minmax(0, max-content)');
  expect(portrait).toContain('"world world" minmax(var(--world-height), 1fr)');
  expect(portrait).toContain('"held prompt" var(--feedback-height)');
  expect(portrait).toContain('"energy energy" var(--controls)');
  expect(portrait).toContain('"tools tools" var(--tool-height)');
  expect(portrait).toMatch(/\.hud-updates\s*\{[^}]*overflow-y: auto/);
  expect(portrait).toContain('50dvh + var(--farmer-radius) - var(--dock-height)');
  expect(portrait).toContain('var(--safe-bottom) + var(--tool-height) + var(--controls) + var(--feedback-height)');
  expect(portrait).toMatch(/:has\(\.field-cue\) \.field-side-trip\s*\{\s*display: none/);
});

it.each([
  [360, 640, 8, 10],
  [375, 667, 8, 10],
  [390, 844, 47, 34],
  [414, 896, 44, 34],
])('reserves the center and dock at %i × %i with portrait insets', async (width, height, top, bottom) => {
  const portrait = await readCompactHud();
  const feedback = Number(portrait.match(/--feedback-height: (\d+)px/)?.[1]);
  const clearance = Number(portrait.match(/--farmer-radius: (\d+)px/)?.[1]);
  expect(clearance).toBeGreaterThanOrEqual(45);
  expect(feedback).toBeGreaterThanOrEqual(40);
  expect(7 * 44 + 6 * 5).toBeLessThanOrEqual(width - 16);
  const slot = Math.min(52, Math.max(44, height * 0.06));
  const action = Math.max(46, Math.min(width * 0.128, height * 0.065, 56));
  const tools = 2 * (slot + 6) + 10;
  const controls = 2 * action + 6 + 10;
  const feedbackTop = height - bottom - tools - controls - feedback;
  expect(feedbackTop).toBeGreaterThanOrEqual(height / 2 + clearance);
  const header = 40 + 6 + 44 + 10;
  const crop = 59 + 9;
  const guideBudget = height / 2 - clearance - top - header - crop;
  expect(guideBudget).toBeGreaterThanOrEqual(96);
});

function morning(locale: Locale) {
  const world = createInitialWorldState();
  world.weather = 'sunny';
  const store = createGameStore();
  store.getState().setAccessibility({
    ...store.getState().accessibility,
    touchControlsMode: 'on',
    fontScale: 'xlarge',
    highContrast: true,
    reducedMotion: true,
  });
  function render(patch: Partial<GameUIState> = {}) {
    store.getState().syncFromWorld(world, 0, null, false);
    vi.spyOn(gameStore, 'getInitialState').mockReturnValue({ ...store.getState(), locale, ...patch });
    return renderToStaticMarkup(<><HUD /><ConnectedTouchControls /></>);
  }
  return { world, render };
}

function button(html: string, id: string) {
  const match = html.match(new RegExp(`<button[^>]*data-testid="${id}"[^>]*>[\\s\\S]*?</button>`));
  expect(match, id).not.toBeNull();
  return match![0];
}

describe.each(['en', 'zh-CN'] as const)('pocket play in %s', (locale) => {
  it('keeps named controls, the full tool row and the active target together', () => {
    const { world, render } = morning(locale);
    const start = render();
    expect(start).toContain('data-touch="true"');
    expect(start).toContain(t(locale, 'objectives.dismiss'));
    expect(start).toContain(t(locale, 'field.till'));
    expect(start).toContain(`● ${t(locale, 'touch.primary')}`);
    expect(start).not.toContain('controls-legend-toggle');
    for (const id of ['map', 'journal', 'mute', 'photo', 'pause', 'view', 'garden']) {
      button(start, `hud-${id}-btn`);
    }
    expect(start.match(/data-testid="hotbar-slot-\d"/g)).toHaveLength(9);
    expect(button(start, 'hotbar-slot-0')).toContain('aria-pressed="true"');
    expect(button(start, 'hotbar-slot-7')).toContain(t(locale, 'seeds.turnip'));
    expect(button(start, 'hotbar-slot-7')).toContain('>10</span>');
    expect(button(start, 'hotbar-cycle-row-btn')).toContain(t(locale, 'hud.cycleHotbarRow'));

    useToolOnFootprint(world, 17, 8, 0);
    expect(render()).toContain(translateKey(locale, 'field.tap', { slot: 8 }));
    rotateInventoryRows(world.player.inventory);
    const otherRow = render();
    expect(otherRow).toContain(translateKey(locale, 'field.row', { item: t(locale, 'seeds.turnip') }));
    expect(otherRow).not.toMatch(/>(R|V|B)<\//);
    rotateInventoryRows(world.player.inventory, -1);
    world.player.selectedSlot = 7;
    plantSeedOnTile(world, 17, 8);
    const planted = render();
    expect(planted).toContain(t(locale, 'field.thirsty'));
    expect(planted).toContain(translateKey(locale, 'field.tap', { slot: 2 }));
    expect(button(planted, 'hotbar-slot-7')).toContain('>9</span>');
    world.player.selectedSlot = 1;
    useToolOnFootprint(world, 17, 8, 0);
    const watered = render({ contextualPrompt: { actionKey: 'prompts.enterFarmhouse' } });
    expect(watered).toContain('class="field-side-trip"');
    expect(watered).toContain(translateKey(locale, 'field.rest', { key: t(locale, 'touch.interact') }));
    expect(watered).toContain('class="hud-water-count"');
    expect(watered).toContain('23/24');
    expect(watered).toContain(t(locale, 'field.wet'));
    expect(watered).toContain(t(locale, 'prompts.enterFarmhouse'));
    expect(watered).toContain(t(locale, 'touch.interact'));
    expect(watered).not.toContain('R-Click');
    expect(button(watered, 'hotbar-slot-1')).toContain('aria-pressed="true"');
    expect(render({ objectiveDismissed: true })).not.toContain('objective-pill');
  });

  it('contains morning letters and changing toasts separately from the controls', () => {
    const { world, render } = morning(locale);
    world.calendar = createCalendarState(1, 'spring', 2, 360);
    for (const messageKey of [null, 'toasts.yearTwoWelcome', 'toasts.lateNightUrgent'] as const) {
      const html = render({
        morningNoteKey: 'notes.orenPassOut',
        toast: messageKey && { id: 1, messageKey },
      });
      const updates = html.indexOf('class="hud-updates"');
      const note = html.indexOf('data-testid="morning-note-banner"');
      expect(updates).toBeGreaterThan(-1);
      expect(note).toBeGreaterThan(updates);
      if (messageKey) expect(html.slice(updates, note)).toContain(t(locale, messageKey));
      expect(html.slice(note)).toContain(t(locale, 'notes.orenPassOut'));
      expect(html.slice(note)).toContain('data-testid="touch-action-primary"');
      expect(html.slice(note)).toContain('data-testid="hotbar-cycle-row-btn"');
    }
  });

  it('uses illustrated virtual actions and preserves the keyboard layout when disabled', () => {
    const { render } = morning(locale);
    const html = render();
    for (const [id, key] of [
      ['cam-ccw', 'rotateLeft'], ['cam-cw', 'rotateRight'], ['action-gift', 'gift'],
      ['action-interact', 'interact'], ['action-primary', 'primary'],
    ] as const) {
      const action = button(html, `touch-${id}`);
      expect(action).toContain(`aria-label="${t(locale, `touch.${key}`)}"`);
      expect(action).toContain('<svg');
      expect(action).not.toMatch(/>\s*[QEFG]\s*</);
    }
    const keyboard = render({
      accessibility: { ...gameStore.getState().accessibility, touchControlsMode: 'off' },
    });
    expect(keyboard).not.toContain('touch-controls');
    expect(keyboard).toContain('controls-legend-toggle');
    expect(keyboard).toContain('Space');
    expect(keyboard).toContain('>R</span>');
    expect(keyboard).toContain('aria-keyshortcuts="V"');
    expect(keyboard).toContain('aria-keyshortcuts="B"');
  });

  it('keeps the food action usable alongside a late warning and guest feedback', () => {
    const { world, render } = morning(locale);
    world.calendar = createCalendarState(1, 'spring', 2, 360);
    const garden = new GardenEdits(world);
    garden.apply(world, 17, 9, { design: 'berry_basket', tint: 'rose', rotation: 0 });
    const soil = getTile(world.zones.homestead, 17, 8)!;
    soil.tilled = true;
    soil.watered = true;
    soil.crop = { id: 'turnip', growthDays: 1, harvestable: false, regrowCountdown: 0 };
    welcomeGuests(world);
    world.player.stamina = 7;
    world.player.inventory[8] = { itemId: 'turnip', count: 1, quality: 0 };
    const arrival = render();
    expect(arrival).toContain(t(locale, 'guests.species.hare.name'));
    expect(button(arrival, 'hud-garden-btn')).toContain('♪ 1');
    const urgent = render({ toast: { id: 1, tone: 'danger', messageKey: 'toasts.lateNightUrgent' } });
    expect(urgent).toContain(t(locale, 'toasts.lateNightUrgent'));
    expect(urgent).toContain(t(locale, 'hud.staminaCritical'));
    const food = button(urgent, 'stamina-eat-hint-btn');
    expect(food).toContain(t(locale, 'crops.turnip'));
    expect(food).not.toContain(translateKey(locale, 'hud.staminaEatHint', {
      key: 9, item: t(locale, 'crops.turnip'),
    }));
  });
});

it('withdraws the stick and field targets together through blocking overlays only', () => {
  const { render } = morning('en');
  const { fishing } = gameStore.getInitialState();
  for (const patch of [
    { restBenchOpen: true }, { curioDisplayModalOpen: true }, { pauseModalOpen: true },
    { worldMapOpen: true }, { journalOpen: true }, { sleepConfirmOpen: true },
    { activeHeartEvent: { eventId: 'intro', isReplay: false } },
    { fishing: { ...fishing, phase: 'caught' as const } },
    { dialogue: {
      npcId: 'mina' as const, expression: 'neutral' as const, textKey: 'dialogue',
      friendshipPoints: 0, giftedToday: false, giftGainPoints: null, completableQuest: null,
    } },
  ]) {
    const overlay = render(patch);
    expect(overlay.includes('touch-pad')).toBe(false);
    expect(overlay.includes('objective-pill')).toBe(false);
    expect(render()).toContain('touch-pad');
  }
  const reeling = render({ fishing: { ...fishing, phase: 'reeling' } });
  expect(reeling).toContain('touch-action-primary');
  expect(reeling).not.toContain('objective-pill');
});

it('neutralizes both held pointers just once when the control surface disappears', () => {
  const held = { stick: 0, primary: 4 };
  const move = vi.fn();
  const up = vi.fn();
  releaseTouchInputs(held, move, up);
  releaseTouchInputs(held, move, up);
  expect(held).toEqual({ stick: null, primary: null });
  expect(move).toHaveBeenCalledExactlyOnceWith(0, 0, false);
  expect(up).toHaveBeenCalledTimes(1);
});

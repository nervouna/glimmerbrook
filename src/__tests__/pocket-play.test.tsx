import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGameStore, gameStore, type GameUIState } from '../game/store';
import { t, translateKey, type Locale } from '../i18n';
import { plantSeedOnTile } from '../sim/farming';
import { createInitialWorldState } from '../sim/grid';
import { rotateInventoryRows } from '../sim/inventory';
import { useToolOnFootprint } from '../sim/tools';
import { HUD } from '../ui/HUD';
import { ConnectedTouchControls, releaseTouchInputs } from '../ui/TouchControls';

afterEach(() => vi.restoreAllMocks());

it('uses explicit tracks for every compact grid template with named areas', async () => {
  const moduleName = 'node:fs';
  const fs: { readFileSync(path: URL, encoding: 'utf8'): string } = await import(moduleName);
  const compactHud = fs.readFileSync(new URL('../ui/compactHud.css', import.meta.url), 'utf8');
  const templates = compactHud.match(/\bgrid-template\s*:[^;{}]*["'][^;{}]*;/g) ?? [];
  expect(templates).toEqual(expect.arrayContaining([
    expect.stringMatching(/["']header header["']/),
    expect.stringMatching(/["']header header header["']/),
  ]));
  for (const template of templates) {
    expect(template).not.toMatch(/\brepeat\s*\(/i);
  }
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
    expect(watered).toContain('23/24');
    expect(watered).toContain(t(locale, 'field.wet'));
    expect(watered).toContain(t(locale, 'prompts.enterFarmhouse'));
    expect(watered).toContain(t(locale, 'touch.interact'));
    expect(watered).not.toContain('R-Click');
    expect(button(watered, 'hotbar-slot-1')).toContain('aria-pressed="true"');
    expect(render({ objectiveDismissed: true })).not.toContain('objective-pill');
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
    world.player.stamina = 7;
    world.player.inventory[8] = { itemId: 'turnip', count: 1, quality: 0 };
    world.guests.today = [{ id: 'hare', x: 17, y: 9 }];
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

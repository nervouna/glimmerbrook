import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ITEMS } from '../content/items';
import type { CameraRig } from '../render/CameraRig';
import { InputController } from '../game/InputController';
import {
  PLANT_HOLD_REPEAT_INTERVAL_SEC,
  TOOL_HOLD_REPEAT_INTERVAL_SEC,
  WATERING_HOLD_REPEAT_INTERVAL_SEC,
  getPrimaryHoldRepeatInterval,
} from '../game/holdRepeat';
import { createInitialWorldState, getActiveZone, getTile } from '../sim/grid';
import { selectHotbarSlot } from '../sim/inventory';
import type { ToolTiers } from '../sim/state';
import { TOOL_STAMINA_COST, useToolOnFootprint } from '../sim/tools';

type ListenerEntry = {
  listener: EventListenerOrEventListenerObject;
  capture: boolean;
};

class MockHTMLElement {
  tagName: string;
  isContentEditable: boolean;

  constructor(tagName = 'DIV', isContentEditable = false) {
    this.tagName = tagName;
    this.isContentEditable = isContentEditable;
  }
}

class MockHTMLTextAreaElement extends MockHTMLElement {
  constructor() {
    super('TEXTAREA', false);
  }
}

class MockHTMLInputElement extends MockHTMLElement {
  type: string;

  constructor(type = 'text') {
    super('INPUT', false);
    this.type = type;
  }
}

function createEventTargetMock() {
  const listeners = new Map<string, ListenerEntry[]>();

  const toCapture = (options?: boolean | AddEventListenerOptions): boolean =>
    typeof options === 'boolean' ? options : Boolean(options?.capture);

  const target = {
    listeners,
    addEventListener(
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ) {
      const capture = toCapture(options);
      const list = listeners.get(type) ?? [];
      list.push({ listener, capture });
      listeners.set(type, list);
    },
    removeEventListener(
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | EventListenerOptions,
    ) {
      const capture = toCapture(options);
      const list = listeners.get(type) ?? [];
      listeners.set(
        type,
        list.filter((entry) => entry.listener !== listener || entry.capture !== capture),
      );
    },
    dispatch(type: string, event: Record<string, unknown>) {
      const list = [...(listeners.get(type) ?? [])];
      for (const entry of list) {
        if (typeof entry.listener === 'function') {
          entry.listener(event as unknown as Event);
        } else {
          entry.listener.handleEvent(event as unknown as Event);
        }
      }
    },
  };

  return target;
}

describe('InputController contextmenu suppression & primary hold tracking', () => {
  let mockWindow: ReturnType<typeof createEventTargetMock>;
  let mockDomElement: ReturnType<typeof createEventTargetMock>;

  beforeEach(() => {
    mockWindow = createEventTargetMock();
    mockDomElement = createEventTargetMock();
    vi.stubGlobal('window', mockWindow);
    vi.stubGlobal('HTMLElement', MockHTMLElement);
    vi.stubGlobal('HTMLTextAreaElement', MockHTMLTextAreaElement);
    vi.stubGlobal('HTMLInputElement', MockHTMLInputElement);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function createController(paused = false) {
    const callbacks = {
      isPaused: () => paused,
      onPrimaryAction: vi.fn(),
      onPrimaryRelease: vi.fn(),
    };
    const controller = new InputController(
      mockDomElement as unknown as HTMLElement,
      {} as CameraRig,
      callbacks,
    );
    return { controller, callbacks };
  }

  it('suppresses contextmenu globally in capture phase on canvas and overlays, but allows editable inputs', () => {
    const { controller } = createController();

    expect(mockDomElement.listeners.get('contextmenu') ?? []).toHaveLength(0);
    const windowCtxListeners = mockWindow.listeners.get('contextmenu') ?? [];
    expect(windowCtxListeners).toHaveLength(1);
    expect(windowCtxListeners[0]?.capture).toBe(true);

    const dispatchCtx = (target: EventTarget | null) => {
      const event = {
        target,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
      };
      mockWindow.dispatch('contextmenu', event);
      return event.defaultPrevented;
    };

    expect(dispatchCtx(new MockHTMLElement('CANVAS') as unknown as EventTarget)).toBe(true);
    expect(dispatchCtx(new MockHTMLElement('DIV') as unknown as EventTarget)).toBe(true);
    expect(dispatchCtx(null)).toBe(true);

    expect(dispatchCtx(new MockHTMLTextAreaElement() as unknown as EventTarget)).toBe(false);
    expect(dispatchCtx(new MockHTMLInputElement('text') as unknown as EventTarget)).toBe(false);
    expect(dispatchCtx(new MockHTMLInputElement('search') as unknown as EventTarget)).toBe(false);
    expect(dispatchCtx(new MockHTMLElement('DIV', true) as unknown as EventTarget)).toBe(false);

    for (const nonTextType of ['range', 'checkbox', 'radio', 'button', 'submit', 'reset']) {
      expect(dispatchCtx(new MockHTMLInputElement(nonTextType) as unknown as EventTarget)).toBe(
        true,
      );
    }

    controller.dispose();
    expect(mockWindow.listeners.get('contextmenu') ?? []).toHaveLength(0);
    expect(dispatchCtx(new MockHTMLElement('DIV') as unknown as EventTarget)).toBe(false);
  });

  it('consumes mouse clicks on direct targets before tool holds and nearby doors', () => {
    const callbacks = {
      onPointerInteract: vi.fn(() => true),
      onPrimaryAction: vi.fn(),
      onSecondaryInteract: vi.fn(),
    };
    const controller = new InputController(mockDomElement as unknown as HTMLElement, {} as CameraRig, callbacks);
    for (const button of [0, 2]) {
      mockDomElement.dispatch('pointerdown', { button, pointerType: 'mouse', preventDefault: vi.fn() });
    }
    expect(controller.getHeldPrimarySource()).toBeNull();
    expect(callbacks.onPrimaryAction).not.toHaveBeenCalled();
    expect(callbacks.onSecondaryInteract).not.toHaveBeenCalled();
    callbacks.onPointerInteract.mockReturnValue(false);
    mockDomElement.dispatch('pointerdown', { button: 2, pointerType: 'mouse', preventDefault: vi.fn() });
    expect(callbacks.onSecondaryInteract).toHaveBeenCalledOnce();
    mockDomElement.dispatch('pointerdown', { button: 0, pointerType: 'touch' });
    expect(callbacks.onPrimaryAction).toHaveBeenCalledOnce();
    expect(callbacks.onPointerInteract).toHaveBeenCalledTimes(3);
    controller.dispose();
  });

  it('tracks getHeldPrimarySource across pointer, keyboard, virtual input, blur, and clearHeldKeys', () => {
    const { controller, callbacks } = createController(false);

    expect(controller.getHeldPrimarySource()).toBeNull();

    mockDomElement.dispatch('pointerdown', {
      button: 0,
      clientX: 10,
      clientY: 20,
      shiftKey: false,
    });
    expect(controller.getHeldPrimarySource()).toBe('pointer');
    expect(callbacks.onPrimaryAction).toHaveBeenCalledWith(false, 'pointer');

    mockWindow.dispatch('pointerup', { button: 0, type: 'pointerup' });
    expect(controller.getHeldPrimarySource()).toBeNull();
    expect(callbacks.onPrimaryRelease).toHaveBeenCalledWith('pointer');

    mockDomElement.dispatch('pointerdown', {
      button: 0,
      clientX: 10,
      clientY: 20,
      shiftKey: false,
    });
    expect(controller.getHeldPrimarySource()).toBe('pointer');
    mockWindow.dispatch('pointercancel', { button: -1, type: 'pointercancel' });
    expect(controller.getHeldPrimarySource()).toBeNull();

    mockWindow.dispatch('keydown', {
      code: 'Space',
      repeat: false,
      shiftKey: false,
      target: null,
      preventDefault: vi.fn(),
    });
    expect(controller.getHeldPrimarySource()).toBe('keyboard');

    mockWindow.dispatch('keyup', { code: 'Space' });
    expect(controller.getHeldPrimarySource()).toBeNull();

    controller.triggerVirtualPrimaryDown();
    expect(controller.getHeldPrimarySource()).toBe('keyboard');
    controller.triggerVirtualPrimaryUp();
    expect(controller.getHeldPrimarySource()).toBeNull();

    mockDomElement.dispatch('pointerdown', {
      button: 0,
      clientX: 10,
      clientY: 20,
      shiftKey: false,
    });
    expect(controller.getHeldPrimarySource()).toBe('pointer');
    mockWindow.dispatch('blur', {});
    expect(controller.getHeldPrimarySource()).toBeNull();

    controller.triggerVirtualPrimaryDown();
    expect(controller.getHeldPrimarySource()).toBe('keyboard');
    controller.clearHeldKeys();
    expect(controller.getHeldPrimarySource()).toBeNull();

    controller.dispose();
  });

  it('does not start held primary state while paused', () => {
    const { controller } = createController(true);

    mockDomElement.dispatch('pointerdown', {
      button: 0,
      clientX: 10,
      clientY: 20,
      shiftKey: false,
    });
    expect(controller.getHeldPrimarySource()).toBeNull();

    mockWindow.dispatch('keydown', {
      code: 'Space',
      repeat: false,
      shiftKey: false,
      target: null,
      preventDefault: vi.fn(),
    });
    expect(controller.getHeldPrimarySource()).toBeNull();

    controller.triggerVirtualPrimaryDown();
    expect(controller.getHeldPrimarySource()).toBeNull();

    controller.dispose();
  });
});

describe('holdRepeat eligibility & intervals', () => {
  const tiers = (override: Partial<ToolTiers> = {}): ToolTiers => ({
    hoe: 0,
    wateringCan: 0,
    axe: 0,
    pickaxe: 0,
    fishingRod: 0,
    ...override,
  });

  it('returns 0.28s for axe, pickaxe, and sickle across all tiers', () => {
    expect(TOOL_HOLD_REPEAT_INTERVAL_SEC).toBe(0.28);
    expect(WATERING_HOLD_REPEAT_INTERVAL_SEC).toBe(0.36);
    expect(PLANT_HOLD_REPEAT_INTERVAL_SEC).toBe(0.24);

    for (const tier of [0, 1, 2] as const) {
      const currentTiers = tiers({ axe: tier, pickaxe: tier, hoe: tier, wateringCan: tier });
      expect(getPrimaryHoldRepeatInterval(ITEMS.tool_axe, currentTiers)).toBe(0.28);
      expect(getPrimaryHoldRepeatInterval(ITEMS.tool_pickaxe, currentTiers)).toBe(0.28);
      expect(getPrimaryHoldRepeatInterval(ITEMS.tool_sickle, currentTiers)).toBe(0.28);
    }
  });

  it('auto-repeats Tier-0 hoe and watering can, but returns null for Tier 1 and Tier 2 AoE charging', () => {
    expect(getPrimaryHoldRepeatInterval(ITEMS.tool_hoe, tiers({ hoe: 0 }))).toBe(0.28);
    expect(getPrimaryHoldRepeatInterval(ITEMS.tool_hoe, tiers({ hoe: 1 }))).toBeNull();
    expect(getPrimaryHoldRepeatInterval(ITEMS.tool_hoe, tiers({ hoe: 2 }))).toBeNull();

    expect(
      getPrimaryHoldRepeatInterval(ITEMS.tool_watering_can, tiers({ wateringCan: 0 })),
    ).toBe(0.36);
    expect(
      getPrimaryHoldRepeatInterval(ITEMS.tool_watering_can, tiers({ wateringCan: 1 })),
    ).toBeNull();
    expect(
      getPrimaryHoldRepeatInterval(ITEMS.tool_watering_can, tiers({ wateringCan: 2 })),
    ).toBeNull();
  });

  it('returns 0.24s for seeds and rich_compost', () => {
    expect(getPrimaryHoldRepeatInterval(ITEMS.seed_turnip, tiers())).toBe(0.24);
    expect(getPrimaryHoldRepeatInterval(ITEMS.seed_potato, tiers())).toBe(0.24);
    expect(getPrimaryHoldRepeatInterval(ITEMS.rich_compost, tiers())).toBe(0.24);
  });

  it('returns null for fishing rod, bug net, edible items, placeables, and non-repeatable items', () => {
    expect(getPrimaryHoldRepeatInterval(ITEMS.tool_fishing_rod, tiers())).toBeNull();
    expect(getPrimaryHoldRepeatInterval(ITEMS.tool_bug_net, tiers())).toBeNull();
    expect(getPrimaryHoldRepeatInterval(ITEMS.turnip, tiers())).toBeNull();
    expect(getPrimaryHoldRepeatInterval(ITEMS.turnip_broth, tiers())).toBeNull();
    expect(getPrimaryHoldRepeatInterval(ITEMS.chest, tiers())).toBeNull();
    expect(getPrimaryHoldRepeatInterval(ITEMS.sprinkler_basic, tiers())).toBeNull();
    expect(getPrimaryHoldRepeatInterval(ITEMS.wood, tiers())).toBeNull();
    expect(getPrimaryHoldRepeatInterval(undefined, tiers())).toBeNull();
  });
});

describe('continuous chopping and mining repeat sequence', () => {
  it('fells a 4-HP tree in 4 tier-0 swings and makes subsequent repeat ticks no-op with zero extra stamina drain', () => {
    const world = createInitialWorldState(1024);
    const zone = getActiveZone(world);
    const tx = world.player.x + 1;
    const ty = world.player.y;
    const tile = getTile(zone, tx, ty);
    expect(tile).toBeDefined();
    if (!tile) return;

    tile.obstacle = { kind: 'tree', hp: 4 };
    delete tile.placeable;
    delete tile.forage;
    delete tile.crop;
    world.player.stamina = 100;
    selectHotbarSlot(world.player, 2); // tool_axe

    for (let swing = 1; swing <= 3; swing += 1) {
      const res = useToolOnFootprint(world, tx, ty, 0);
      expect(res.changed).toBe(true);
      expect(res.events.some((ev) => ev.type === 'TOOL_SWUNG')).toBe(true);
      expect(res.events.some((ev) => ev.type === 'TREE_FELL')).toBe(false);
      expect(world.player.stamina).toBe(100 - swing * TOOL_STAMINA_COST);
    }

    const fourth = useToolOnFootprint(world, tx, ty, 0);
    expect(fourth.changed).toBe(true);
    expect(fourth.events.some((ev) => ev.type === 'TREE_FELL')).toBe(true);
    expect(tile.obstacle).toBeUndefined();
    expect(world.player.stamina).toBe(100 - 4 * TOOL_STAMINA_COST);

    const staminaAfterFell = world.player.stamina;
    for (let repeat = 0; repeat < 3; repeat += 1) {
      const extra = useToolOnFootprint(world, tx, ty, 0);
      expect(extra.changed).toBe(false);
      expect(extra.events).toHaveLength(0);
      expect(world.player.stamina).toBe(staminaAfterFell);
    }
  });

  it('mines a stone obstacle to completion and makes subsequent repeat ticks no-op with zero extra stamina drain', () => {
    const world = createInitialWorldState(1024);
    const zone = getActiveZone(world);
    const tx = world.player.x + 1;
    const ty = world.player.y;
    const tile = getTile(zone, tx, ty);
    expect(tile).toBeDefined();
    if (!tile) return;

    tile.obstacle = { kind: 'stone', hp: 3 };
    delete tile.placeable;
    delete tile.forage;
    delete tile.crop;
    tile.tilled = false;
    world.player.stamina = 80;
    selectHotbarSlot(world.player, 3); // tool_pickaxe

    for (let swing = 1; swing <= 2; swing += 1) {
      const res = useToolOnFootprint(world, tx, ty, 0);
      expect(res.changed).toBe(true);
      expect(res.events.some((ev) => ev.type === 'ROCK_MINED')).toBe(false);
      expect(world.player.stamina).toBe(80 - swing * TOOL_STAMINA_COST);
    }

    const third = useToolOnFootprint(world, tx, ty, 0);
    expect(third.changed).toBe(true);
    expect(third.events.some((ev) => ev.type === 'ROCK_MINED')).toBe(true);
    expect(tile.obstacle).toBeUndefined();
    expect(world.player.stamina).toBe(80 - 3 * TOOL_STAMINA_COST);

    const staminaAfterMined = world.player.stamina;
    for (let repeat = 0; repeat < 3; repeat += 1) {
      const extra = useToolOnFootprint(world, tx, ty, 0);
      expect(extra.changed).toBe(false);
      expect(extra.events).toHaveLength(0);
      expect(world.player.stamina).toBe(staminaAfterMined);
    }
  });
});

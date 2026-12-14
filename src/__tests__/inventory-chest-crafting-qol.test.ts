import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CRAFTING_RECIPES } from '../content/recipes';
import { InputController } from '../game/InputController';
import { createGameStore, gameStore } from '../game/store';
import { DICTIONARIES } from '../i18n';
import type { CameraRig } from '../render/CameraRig';
import {
  CHEST_CAPACITY,
  countQuickStackableItems,
  quickStackToChest,
} from '../sim/crafting';
import { createInitialWorldState, getActiveZone, getTile } from '../sim/grid';
import {
  HOTBAR_SIZE,
  INVENTORY_ROWS,
  INVENTORY_SIZE,
  ITEM_CATEGORY_SORT_ORDER,
  createStarterInventory,
  rotateInventoryRows,
  sortInventoryByCategory,
} from '../sim/inventory';
import type { ItemStack, Quality } from '../sim/state';
import { ConnectedChestModal } from '../ui/ChestModal';
import { HUD } from '../ui/HUD';
import { ConnectedJournalModal, JournalModal, filterCraftingRecipes } from '../ui/JournalModal';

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

  return {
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
}

function summarizeTotals(inventory: ReadonlyArray<ItemStack | null>): Map<string, number> {
  const totals = new Map<string, number>();
  for (const stack of inventory) {
    if (!stack) continue;
    const key = `${stack.itemId}:${stack.quality}`;
    totals.set(key, (totals.get(key) ?? 0) + stack.count);
  }
  return totals;
}

describe('M14-C Inventory, Chest & Crafting QoL', () => {
  describe('rotateInventoryRows', () => {
    it('rotates the 4 rows of 9 slots forward (+1), backward (-1), and returns to identity after 4 cycles', () => {
      expect(INVENTORY_ROWS).toBe(4);
      expect(INVENTORY_ROWS * HOTBAR_SIZE).toBe(INVENTORY_SIZE);

      const inv: Array<ItemStack | null> = Array.from({ length: INVENTORY_SIZE }, () => null);
      inv[0] = { itemId: 'tool_hoe', count: 1, quality: 0 };
      inv[9] = { itemId: 'seed_turnip', count: 5, quality: 0 };
      inv[18] = { itemId: 'wood', count: 12, quality: 0 };
      inv[27] = { itemId: 'stone', count: 8, quality: 0 };
      inv[35] = { itemId: 'coal', count: 3, quality: 0 };

      const initialSnapshot = inv.map((s) => (s ? { ...s } : null));
      const initialTotals = summarizeTotals(inv);

      expect(rotateInventoryRows(inv, 1)).toBe(true);
      expect(inv[0]?.itemId).toBe('seed_turnip');
      expect(inv[9]?.itemId).toBe('wood');
      expect(inv[18]?.itemId).toBe('stone');
      expect(inv[26]?.itemId).toBe('coal');
      expect(inv[27]?.itemId).toBe('tool_hoe');
      expect(summarizeTotals(inv)).toEqual(initialTotals);

      expect(rotateInventoryRows(inv, -1)).toBe(true);
      expect(inv).toEqual(initialSnapshot);

      expect(rotateInventoryRows(inv, -1)).toBe(true);
      expect(inv[0]?.itemId).toBe('stone');
      expect(inv[8]?.itemId).toBe('coal');
      expect(inv[9]?.itemId).toBe('tool_hoe');
      expect(inv[18]?.itemId).toBe('seed_turnip');
      expect(inv[27]?.itemId).toBe('wood');

      expect(rotateInventoryRows(inv, 1)).toBe(true);
      expect(inv).toEqual(initialSnapshot);

      for (let i = 0; i < 4; i += 1) {
        expect(rotateInventoryRows(inv, 1)).toBe(true);
      }
      expect(inv).toEqual(initialSnapshot);

      for (let i = 0; i < 4; i += 1) {
        expect(rotateInventoryRows(inv, -1)).toBe(true);
      }
      expect(inv).toEqual(initialSnapshot);
    });

    it('guards against wrong inventory lengths without mutating', () => {
      const shortInv: Array<ItemStack | null> = [{ itemId: 'wood', count: 4, quality: 0 }, null];
      expect(rotateInventoryRows(shortInv, 1)).toBe(false);
      expect(shortInv[0]?.itemId).toBe('wood');
      expect(shortInv[1]).toBeNull();
    });
  });

  describe('sortInventoryByCategory', () => {
    it('exports canonical category sort order and consolidates, sorts, and preserves totals', () => {
      expect(ITEM_CATEGORY_SORT_ORDER).toEqual([
        'tool',
        'seed',
        'crop',
        'forage',
        'fish',
        'critter',
        'animal',
        'artisan',
        'consumable',
        'resource',
        'placeable',
      ]);

      const inv: Array<ItemStack | null> = Array.from({ length: INVENTORY_SIZE }, () => null);
      inv[0] = { itemId: 'wood', count: 60, quality: 0 };
      inv[2] = { itemId: 'tool_bug_net', count: 1, quality: 0 };
      inv[3] = { itemId: 'chest', count: 2, quality: 0 };
      inv[5] = { itemId: 'tool_fishing_rod', count: 1, quality: 0 };
      inv[8] = { itemId: 'turnip', count: 3, quality: 0 };
      inv[10] = { itemId: 'wood', count: 60, quality: 0 };
      inv[12] = { itemId: 'tool_hoe', count: 1, quality: 0 };
      inv[13] = { itemId: 'tool_watering_can', count: 1, quality: 0 };
      inv[14] = { itemId: 'tool_axe', count: 1, quality: 0 };
      inv[15] = { itemId: 'tool_pickaxe', count: 1, quality: 0 };
      inv[16] = { itemId: 'tool_sickle', count: 1, quality: 0 };
      inv[19] = { itemId: 'turnip', count: 4, quality: 1 };
      inv[22] = { itemId: 'seed_turnip', count: 10, quality: 0 };
      inv[25] = { itemId: 'wood', count: 15, quality: 0 };
      inv[30] = { itemId: 'egg', count: 2, quality: 0 };
      inv[31] = { itemId: 'blossom_swallowtail', count: 2, quality: 0 };
      inv[33] = { itemId: 'artisan_jam', count: 1, quality: 1 };
      inv[34] = { itemId: 'honey_bun', count: 2, quality: 0 };
      inv[35] = { itemId: 'brook_minnow', count: 3, quality: 0 };

      const beforeTotals = summarizeTotals(inv);

      expect(sortInventoryByCategory(inv)).toBe(true);
      expect(summarizeTotals(inv)).toEqual(beforeTotals);

      expect(inv.slice(0, 7).map((s) => s?.itemId)).toEqual([
        'tool_hoe',
        'tool_watering_can',
        'tool_axe',
        'tool_pickaxe',
        'tool_sickle',
        'tool_fishing_rod',
        'tool_bug_net',
      ]);

      expect(inv[7]).toEqual({ itemId: 'seed_turnip', count: 10, quality: 0 });
      expect(inv[8]).toEqual({ itemId: 'turnip', count: 4, quality: 1 });
      expect(inv[9]).toEqual({ itemId: 'turnip', count: 3, quality: 0 });
      expect(inv[10]).toEqual({ itemId: 'brook_minnow', count: 3, quality: 0 });
      expect(inv[11]).toEqual({ itemId: 'blossom_swallowtail', count: 2, quality: 0 });
      expect(inv[12]).toEqual({ itemId: 'egg', count: 2, quality: 0 });
      expect(inv[13]).toEqual({ itemId: 'artisan_jam', count: 1, quality: 1 });
      expect(inv[14]).toEqual({ itemId: 'honey_bun', count: 2, quality: 0 });
      expect(inv[15]).toEqual({ itemId: 'wood', count: 99, quality: 0 });
      expect(inv[16]).toEqual({ itemId: 'wood', count: 36, quality: 0 });
      expect(inv[17]).toEqual({ itemId: 'chest', count: 2, quality: 0 });
      for (let i = 18; i < INVENTORY_SIZE; i += 1) {
        expect(inv[i]).toBeNull();
      }

      expect(sortInventoryByCategory(inv)).toBe(false);
    });
  });

  describe('quickStackToChest & countQuickStackableItems', () => {
    function placeWoodenChest(chestInventory: ItemStack[]) {
      const world = createInitialWorldState(1024);
      const zone = getActiveZone(world);
      const tx = 16;
      const ty = 7;
      const tile = getTile(zone, tx, ty)!;
      tile.placeable = {
        id: 'chest',
        colorTag: 'cedar',
        inventory: chestInventory,
      };
      return { world, zoneId: zone.id, tx, ty, chestInventory };
    }

    it('counts and stows matching normal and star-quality items while leaving tools and non-matching items untouched', () => {
      const { world, zoneId, tx, ty, chestInventory } = placeWoodenChest([
        { itemId: 'wood', count: 10, quality: 0 },
        { itemId: 'turnip', count: 2, quality: 1 },
      ]);
      world.player.inventory = createStarterInventory();
      world.player.inventory[8] = { itemId: 'wood', count: 15, quality: 0 };
      world.player.inventory[9] = { itemId: 'turnip', count: 3, quality: 0 };
      world.player.inventory[10] = { itemId: 'turnip', count: 4, quality: 1 };
      world.player.inventory[11] = { itemId: 'stone', count: 20, quality: 0 };

      expect(countQuickStackableItems(world.player.inventory, chestInventory)).toBe(22);

      const res = quickStackToChest(world, zoneId, tx, ty);
      expect(res.changed).toBe(true);
      expect(res.movedCount).toBe(22);
      expect(res.movedStacks).toBe(3);
      expect(res.hadMatchingItems).toBe(true);
      expect(res.toastKey).toBeUndefined();

      expect(world.player.inventory[0]?.itemId).toBe('tool_hoe');
      expect(world.player.inventory[6]?.itemId).toBe('tool_bug_net');
      expect(world.player.inventory[7]?.itemId).toBe('seed_turnip');
      expect(world.player.inventory[8]).toBeNull();
      expect(world.player.inventory[9]).toBeNull();
      expect(world.player.inventory[10]).toBeNull();
      expect(world.player.inventory[11]).toEqual({ itemId: 'stone', count: 20, quality: 0 });

      expect(chestInventory).toEqual([
        { itemId: 'wood', count: 25, quality: 0 },
        { itemId: 'turnip', count: 6, quality: 1 },
        { itemId: 'turnip', count: 3, quality: 0 },
      ]);
      expect(countQuickStackableItems(world.player.inventory, chestInventory)).toBe(0);
    });

    it('excludes tools even if a tool exists in chestInventory', () => {
      const { world, zoneId, tx, ty } = placeWoodenChest([
        { itemId: 'tool_hoe', count: 1, quality: 0 },
      ]);
      world.player.inventory = createStarterInventory();

      expect(countQuickStackableItems(world.player.inventory, [{ itemId: 'tool_hoe', count: 1, quality: 0 }])).toBe(0);

      const res = quickStackToChest(world, zoneId, tx, ty);
      expect(res).toEqual({
        changed: false,
        events: [],
        movedCount: 0,
        movedStacks: 0,
        hadMatchingItems: false,
        toastKey: 'chest.quickStackNone',
      });
      expect(world.player.inventory[0]?.itemId).toBe('tool_hoe');
    });

    it('tops up partial stacks in a full chest and supports partial transfer when chest fills mid-stack', () => {
      const fullChest: ItemStack[] = Array.from({ length: CHEST_CAPACITY - 1 }, () => ({
        itemId: 'stone',
        count: 99,
        quality: 0 as Quality,
      }));
      fullChest.push({ itemId: 'wood', count: 90, quality: 0 });

      const { world, zoneId, tx, ty } = placeWoodenChest(fullChest);
      world.player.inventory = Array.from({ length: INVENTORY_SIZE }, () => null);
      world.player.inventory[0] = { itemId: 'wood', count: 25, quality: 0 };

      const partialRes = quickStackToChest(world, zoneId, tx, ty);
      expect(partialRes.changed).toBe(true);
      expect(partialRes.movedCount).toBe(9);
      expect(partialRes.movedStacks).toBe(1);
      expect(partialRes.hadMatchingItems).toBe(true);
      expect(world.player.inventory[0]).toEqual({ itemId: 'wood', count: 16, quality: 0 });
      expect(fullChest[CHEST_CAPACITY - 1]).toEqual({ itemId: 'wood', count: 99, quality: 0 });

      const fullRes = quickStackToChest(world, zoneId, tx, ty);
      expect(fullRes).toEqual({
        changed: false,
        events: [],
        movedCount: 0,
        movedStacks: 0,
        hadMatchingItems: true,
        toastKey: 'toasts.chestFull',
      });
    });

    it('returns chest.quickStackNone when chest is missing, empty, or has no matching items', () => {
      const world = createInitialWorldState(1024);
      const missingRes = quickStackToChest(world, 'homestead', 0, 0);
      expect(missingRes.toastKey).toBe('chest.quickStackNone');
      expect(missingRes.changed).toBe(false);

      const { world: w2, zoneId, tx, ty } = placeWoodenChest([]);
      const emptyRes = quickStackToChest(w2, zoneId, tx, ty);
      expect(emptyRes.toastKey).toBe('chest.quickStackNone');
      expect(emptyRes.hadMatchingItems).toBe(false);

      const { world: w3, zoneId: z3, tx: x3, ty: y3 } = placeWoodenChest([
        { itemId: 'gold_bar', count: 2, quality: 0 },
      ]);
      w3.player.inventory = createStarterInventory();
      const noneRes = quickStackToChest(w3, z3, x3, y3);
      expect(noneRes.toastKey).toBe('chest.quickStackNone');
      expect(noneRes.hadMatchingItems).toBe(false);
    });
  });

  describe('InputController KeyR / Shift+KeyR row cycling', () => {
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

    it('dispatches onCycleHotbarRow(1) on R and (-1) on Shift+R, and suppresses on repeat, pause, or typing', () => {
      let paused = false;
      let dialogueOpen = false;
      const onCycleHotbarRow = vi.fn();
      const controller = new InputController(
        mockDomElement as unknown as HTMLElement,
        {} as CameraRig,
        {
          isPaused: () => paused,
          isDialogueOpen: () => dialogueOpen,
          onCycleHotbarRow,
        },
      );

      const keyEvent = (
        code: string,
        opts: { shiftKey?: boolean; repeat?: boolean; target?: unknown } = {},
      ) => {
        const ev = {
          code,
          shiftKey: opts.shiftKey ?? false,
          repeat: opts.repeat ?? false,
          target: opts.target ?? null,
          defaultPrevented: false,
          preventDefault() {
            this.defaultPrevented = true;
          },
        };
        mockWindow.dispatch('keydown', ev);
        return ev;
      };

      const rEv = keyEvent('KeyR');
      expect(rEv.defaultPrevented).toBe(true);
      expect(onCycleHotbarRow).toHaveBeenLastCalledWith(1);

      const shiftREv = keyEvent('KeyR', { shiftKey: true });
      expect(shiftREv.defaultPrevented).toBe(true);
      expect(onCycleHotbarRow).toHaveBeenLastCalledWith(-1);
      expect(onCycleHotbarRow).toHaveBeenCalledTimes(2);

      keyEvent('KeyR', { repeat: true });
      expect(onCycleHotbarRow).toHaveBeenCalledTimes(2);

      paused = true;
      keyEvent('KeyR');
      expect(onCycleHotbarRow).toHaveBeenCalledTimes(2);
      paused = false;

      dialogueOpen = true;
      keyEvent('KeyR');
      expect(onCycleHotbarRow).toHaveBeenCalledTimes(2);
      dialogueOpen = false;

      keyEvent('KeyR', { target: new MockHTMLInputElement('text') });
      keyEvent('KeyR', { target: new MockHTMLTextAreaElement() });
      keyEvent('KeyR', { target: new MockHTMLElement('DIV', true) });
      expect(onCycleHotbarRow).toHaveBeenCalledTimes(2);

      controller.dispose();
    });
  });

  describe('filterCraftingRecipes & UI SSR checks', () => {
    it.each(['en', 'zh-CN'] as const)('keeps the satchel in order with nine numbered keys in %s', locale => {
      const snapshot = { ...gameStore.getInitialState(), locale, journalOpen: true };
      const spy = vi.spyOn(gameStore, 'getInitialState').mockReturnValue(snapshot);
      try {
        const html = renderToStaticMarkup(createElement(ConnectedJournalModal));
        const copy = DICTIONARIES[locale];
        for (const tab of Object.values(copy.journal.tabs)) expect(html).toContain(tab);
        expect(html).toContain(copy.wardrobe.title);
        expect(html).toContain(copy.journal.sortByTypeBtn);
        const slots = html.match(/<button [^>]*data-testid="journal-slot-\d+"[^>]*>.*?<\/button>/gs) ?? [];
        expect(slots).toHaveLength(36);
        slots.forEach((slot, index) => {
          expect(slot).toContain(`data-testid="journal-slot-${index}"`);
          const key = slot.match(/class="glimmer-slot-key">(\d+)</)?.[1];
          expect(key).toBe(index < 9 ? String(index + 1) : undefined);
        });
      } finally {
        spy.mockRestore();
      }
    });

    it('filters craftable recipes cleanly', () => {
      const emptyInv = createStarterInventory();
      expect(filterCraftingRecipes(CRAFTING_RECIPES, emptyInv, false)).toHaveLength(
        CRAFTING_RECIPES.length,
      );
      expect(filterCraftingRecipes(CRAFTING_RECIPES, emptyInv, true)).toHaveLength(0);

      const woodInv = createStarterInventory();
      woodInv[7] = { itemId: 'wood', count: 30, quality: 0 };
      const craftable = filterCraftingRecipes(CRAFTING_RECIPES, woodInv, true);
      expect(craftable.some((r) => r.id === 'chest')).toBe(true);
      expect(craftable.some((r) => r.id === 'furnace')).toBe(false);
    });

    it('renders hotbar-cycle-row-btn in HUD, sort & craftable filter in JournalModal, and quick-stack in wooden ChestModal only', () => {
      const initial = gameStore.getInitialState();
      const hudHtml = renderToStaticMarkup(createElement(HUD));
      expect(hudHtml).toContain('data-testid="hotbar-cycle-row-btn"');

      const baseJournalProps = {
        open: true,
        locale: initial.locale,
        gold: 150,
        inventory: createStarterInventory(),
        toolTiers: initial.toolTiers,
        discoveredItems: [] as string[],
        discoveredStarItems: [] as string[],
        restorationStage: 0,
        coopBuilt: false,
        coopChickens: [],
        coopHayInTrough: 0,
        coopNestEggsCount: 0,
        windmill: initial.windmill,
        shrineOfferings: initial.shrineOfferings,
        seenHeartEvents: [] as string[],
        unlockedRecipes: [] as string[],
        npcFriendships: initial.npcFriendships,
        onSetTab: () => {},
        onClose: () => {},
        onSwapInventorySlots: () => {},
        onCraftItem: () => {},
        onStartHeartEvent: () => {},
        onPlayUiClick: () => {},
      };

      const invJournalHtml = renderToStaticMarkup(
        createElement(JournalModal, { ...baseJournalProps, tab: 'inventory' }),
      );
      expect(invJournalHtml).toContain('data-testid="inventory-sort-btn"');

      const craftJournalHtml = renderToStaticMarkup(
        createElement(JournalModal, {
          ...baseJournalProps,
          tab: 'crafting',
          initialCraftableOnly: true,
        }),
      );
      expect(craftJournalHtml).toContain('data-testid="crafting-filter-bar"');
      expect(craftJournalHtml).toContain('data-testid="crafting-filter-craftable"');
      expect(craftJournalHtml).toContain('aria-pressed="true"');
      expect(craftJournalHtml).toContain(`(0/${CRAFTING_RECIPES.length})`);
      expect(craftJournalHtml).toContain('data-testid="crafting-empty-state"');
      expect(craftJournalHtml).toContain('data-testid="crafting-show-all-btn"');

      const prevState = gameStore.getState();
      const initialStateSpy = vi
        .spyOn(gameStore, 'getInitialState')
        .mockImplementation(() => gameStore.getState());
      try {
        const testStore = createGameStore();
        expect(testStore.getState().chestPlaceableId).toBe('chest');

        gameStore.setState({
          chestModal: { zone: 'homestead', x: 16, y: 7 },
          chestPlaceableId: 'chest',
          chestInventory: [{ itemId: 'wood', count: 5, quality: 0 }],
          inventory: [
            ...createStarterInventory().slice(0, 8),
            { itemId: 'wood', count: 12, quality: 0 },
            ...Array.from({ length: INVENTORY_SIZE - 9 }, () => null),
          ],
        });
        const woodenChestHtml = renderToStaticMarkup(createElement(ConnectedChestModal));
        expect(woodenChestHtml).toContain('data-testid="chest-quick-stack-btn"');
        expect(woodenChestHtml).toContain('(12)');

        gameStore.setState({
          chestModal: { zone: 'homestead', x: 16, y: 7 },
          chestPlaceableId: 'chest',
          chestInventory: [],
        });
        const emptyChestHtml = renderToStaticMarkup(createElement(ConnectedChestModal));
        expect(emptyChestHtml).toContain('data-testid="chest-quick-stack-btn"');
        expect(emptyChestHtml).toMatch(/<button[^>]*data-testid="chest-quick-stack-btn"[^>]*disabled/);

        gameStore.setState({
          chestModal: { zone: 'homestead', x: 16, y: 7 },
          chestPlaceableId: 'auto_collector',
          chestInventory: [{ itemId: 'egg', count: 3, quality: 0 }],
        });
        const autoCollectorHtml = renderToStaticMarkup(createElement(ConnectedChestModal));
        expect(autoCollectorHtml).not.toContain('data-testid="chest-quick-stack-btn"');
      } finally {
        initialStateSpy.mockRestore();
        gameStore.setState({
          chestModal: prevState.chestModal,
          chestPlaceableId: prevState.chestPlaceableId,
          chestInventory: prevState.chestInventory,
          inventory: prevState.inventory,
        });
      }
    });
  });
});

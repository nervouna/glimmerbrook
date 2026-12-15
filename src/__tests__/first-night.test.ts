import { describe, expect, it } from 'vitest';
import { ledgerSummary } from '../game/store';
import { sleepAndAdvanceDay } from '../sim/economy';
import { GardenEdits } from '../sim/garden';
import { createInitialWorldState, getTile } from '../sim/grid';
import { deserializeSave, serializeSave } from '../sim/save';

describe('first night keepsake', () => {
  it('leaves the page quiet after early sleep and resumes ordinary ledgers later', () => {
    const world = createInitialWorldState();
    sleepAndAdvanceDay(world);
    const first = ledgerSummary(world, world.lastDaySummary!);
    expect(first.firstNight).toEqual({ crops: [], pieces: [], guests: [] });
    expect(first.totalGold).toBe(0);
    sleepAndAdvanceDay(world);
    expect(ledgerSummary(world, world.lastDaySummary!).firstNight).toBeUndefined();
  });

  it('shows a planted seed without promising visitors', () => {
    const world = createInitialWorldState();
    const tile = getTile(world.zones.homestead, 18, 14)!;
    tile.tilled = true;
    tile.crop = { id: 'turnip', growthDays: 0, harvestable: false, regrowCountdown: 0 };
    sleepAndAdvanceDay(world);
    const first = ledgerSummary(world, world.lastDaySummary!);
    expect(first.firstNight).toEqual({ crops: ['turnip'], pieces: [], guests: [] });
  });

  it('records actual morning visitors alongside sales without changing a pass-out save', () => {
    const world = createInitialWorldState();
    const bath = { design: 'birdbath', tint: 'brook', rotation: 0 } as const;
    new GardenEdits(world).apply(world, 16, 13, bath);
    world.shippingBin.push({ itemId: 'turnip', count: 2, quality: 0 });
    const before = world.player.gold;
    sleepAndAdvanceDay(world, true);
    const first = ledgerSummary(world, world.lastDaySummary!);
    expect(first.firstNight).toEqual({ crops: [], pieces: [bath], guests: ['wren'] });
    expect(first.totalGold).toBeGreaterThan(0);
    expect(world.player.gold).toBe(before + first.totalGold);
    expect(first.items[0]?.count).toBe(2);
    const saved = deserializeSave(serializeSave(world, 'first night')).world;
    expect(saved.lastDaySummary).toEqual(world.lastDaySummary);
    expect(saved.lastDaySummary).not.toHaveProperty('firstNight');
  });
});

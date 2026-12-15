import { describe, expect, it } from 'vitest';
import { HOMESTEAD_SPAWN_X, HOMESTEAD_SPAWN_Y } from '../content/zones/homestead';
import { STARTER_PATCH } from '../content/starterPatch';
import { sleepAndAdvanceDay } from '../sim/economy';
import { GardenEdits } from '../sim/garden';
import { createInitialWorldState, getTile } from '../sim/grid';
import { LightingController } from '../render/LightingController';
import { MeadowGuide } from '../render/MeadowGuide';

describe('first morning meadow', () => {
  it.each([1024, 5, 31, 55])('keeps the walk and plot clear for seed %i', (seed) => {
    const zone = createInitialWorldState(seed).zones.homestead;
    expect(STARTER_PATCH).toEqual({ x: HOMESTEAD_SPAWN_X + 3, y: HOMESTEAD_SPAWN_Y + 3 });
    for (let x = 19; x <= 22; x++) {
      for (let y = 9; y <= 12; y++) {
        const tile = getTile(zone, x, y)!;
        expect(tile.ground).toBe('grass');
        expect(tile.obstacle ?? tile.placeable ?? tile.forage).toBeUndefined();
      }
    }
  });

  it('holds the guide still for reduced motion and retires it without adding a visit', () => {
    const lighting = new LightingController();
    const guide = new MeadowGuide(lighting.sharedUniforms);
    const world = createInitialWorldState();
    guide.update(world, 0, true, 0, null);
    const still = guide.mesh.instanceMatrix.array.slice();
    expect(guide.mesh.count).toBeGreaterThan(20);
    guide.update(world, 1, true, 0, null);
    expect(guide.mesh.instanceMatrix.array).toEqual(still);
    guide.update(world, 1, false, 0, null);
    expect(guide.mesh.instanceMatrix.array).not.toEqual(still);
    expect(world.guests.today).toEqual([]);
    const tile = getTile(world.zones.homestead, STARTER_PATCH.x, STARTER_PATCH.y)!;
    tile.crop = { id: 'turnip', growthDays: 0, harvestable: false, regrowCountdown: 0 };
    guide.update(world, 3, false, 0, null);
    const singing = guide.mesh.count;
    tile.watered = true;
    guide.update(world, 4, false, 0, null);
    expect(guide.mesh.count).toBeGreaterThan(singing);
    world.guests.records.hare = { firstDay: 1, lastVisit: 1, lastGreeting: null, trust: 0 };
    world.guests.today.push({ id: 'hare', x: 20, y: 11 });
    guide.update(world, 5, false, 0, null);
    const resting = guide.mesh.count;
    expect(resting).toBeLessThan(singing);
    guide.update(world, 6, false, 0, { step: 1, phase: 0.5 });
    expect(guide.mesh.count).toBeGreaterThan(resting);
    guide.update(world, 7, false, 0, null);
    expect(guide.mesh.count).toBe(resting);
    world.activeZone = 'square';
    guide.update(world, 1, false, 0, null);
    expect(guide.mesh.visible).toBe(false);
    world.activeZone = 'homestead';
    world.calendar.totalDay++;
    guide.update(world, 1, false, 0, null);
    expect(guide.mesh.visible).toBe(false);
    guide.dispose();
    lighting.dispose();
  });

  it.each([true, false])('joins a first overnight hare concert without duplicating a resident wren (%s)', (bath) => {
    const world = createInitialWorldState();
    const garden = new GardenEdits(world);
    const style = { tint: 'brook', rotation: 0 } as const;
    if (bath) garden.apply(world, 17, 9, { ...style, design: 'birdbath' });
    garden.apply(world, 18, 8, { ...style, design: 'berry_basket' });
    const tile = getTile(world.zones.homestead, 17, 8)!;
    tile.tilled = true;
    tile.watered = true;
    tile.crop = { id: 'turnip', growthDays: 0, harvestable: false, regrowCountdown: 0 };
    sleepAndAdvanceDay(world);
    world.activeZone = 'homestead';
    expect(world.guests.records.hare?.firstDay).toBe(2);
    expect(world.guests.today.some((guest) => guest.id === 'wren')).toBe(bath);

    const lighting = new LightingController();
    const guide = new MeadowGuide(lighting.sharedUniforms);
    const beat = { step: 1, phase: 0.5 };
    guide.update(world, 0, false, 0, null);
    expect(guide.mesh.visible).toBe(false);
    guide.update(world, 1, false, 0, beat);
    expect(guide.mesh.visible).toBe(!bath);
    guide.update(world, 2, false, 0, null);
    expect(guide.mesh.visible).toBe(false);
    tile.watered = true;
    sleepAndAdvanceDay(world);
    world.activeZone = 'homestead';
    expect(world.guests.today.some((guest) => guest.id === 'hare')).toBe(true);
    guide.update(world, 3, false, 0, beat);
    expect(guide.mesh.visible).toBe(false);
    guide.dispose();
    lighting.dispose();
  });
});

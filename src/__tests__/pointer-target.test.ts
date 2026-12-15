import { Ray, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { pickFieldTarget } from '../game/pointerTarget';
import { GuestRenderer } from '../render/GuestRenderer';
import { LightingController } from '../render/LightingController';
import { GardenEdits } from '../sim/garden';
import { createInitialWorldState, getTile } from '../sim/grid';
import { welcomeGuests } from '../sim/guests';

function above(x: number, z: number) {
  return new Ray(new Vector3(x, 8, z), new Vector3(0, -1, 0));
}

describe('Field pointer targets', () => {
  it('hits the raised headboard, rechecks bed reach and leaves the exit alone', () => {
    const world = createInitialWorldState();
    world.activeZone = 'farmhouse';
    const ray = new Ray(new Vector3(4, 3, 5), new Vector3(0, -2, -3).normalize());
    expect(pickFieldTarget(world, ray, null)).toMatchObject({ kind: 'prop', inRange: false });
    world.player.x = 4;
    world.player.y = 4;
    expect(pickFieldTarget(world, ray, null)).toMatchObject({ kind: 'prop', inRange: true });
    expect(pickFieldTarget(world, above(5, 8), null)).toBeNull();
  });

  it('picks the visible guest at the front door and rejects old hits after moving or leaving', () => {
    const world = createInitialWorldState();
    const edits = new GardenEdits(world);
    edits.apply(world, 17, 9, { design: 'birdbath', tint: 'brook', rotation: 0 });
    edits.apply(world, 18, 8, { design: 'berry_basket', tint: 'brook', rotation: 0 });
    const tile = getTile(world.zones.homestead, 17, 8)!;
    tile.crop = { id: 'turnip', growthDays: 0, harvestable: false, regrowCountdown: 0 };
    tile.watered = true;
    welcomeGuests(world);
    const lighting = new LightingController();
    const renderer = new GuestRenderer(lighting.sharedUniforms);
    renderer.update(world, 0, true, false);
    const hare = new Ray(new Vector3(21.5, 4.5, 11.8), new Vector3(-1, -1, -1).normalize());
    expect(pickFieldTarget(world, hare, renderer)).toMatchObject({
      kind: 'guest', visit: { id: 'hare' }, inRange: true,
    });
    expect(pickFieldTarget(world, above(17.75, 9.625), renderer)).toMatchObject({
      kind: 'guest', visit: { id: 'wren' }, inRange: true,
    });
    expect(pickFieldTarget(world, above(17.5, 8.5), renderer)).toBeNull();
    world.player.y = 12;
    expect(pickFieldTarget(world, hare, renderer)).toMatchObject({ inRange: false });
    world.activeZone = 'farmhouse';
    expect(pickFieldTarget(world, hare, renderer)).toBeNull();
    world.activeZone = 'homestead';
    world.guests.today = [];
    expect(pickFieldTarget(world, hare, renderer)).toBeNull();
    renderer.dispose();
    lighting.dispose();
  });
});

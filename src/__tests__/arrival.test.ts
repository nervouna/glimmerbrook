import { expect, it } from 'vitest';
import { STARTER_PATCH } from '../content/starterPatch';
import { fieldTarget, inspectField } from '../sim/fieldHint';
import { plantSeedOnTile } from '../sim/farming';
import { useToolOnFootprint } from '../sim/tools';
import { GardenStudio } from '../game/GardenStudio';
import { sleepAndAdvanceDay } from '../sim/economy';
import { gardenPlacementIssue } from '../sim/garden';
import { createInitialWorldState, getTile } from '../sim/grid';
import { answerGuest } from '../sim/guests';
import { deserializeSave, serializeSave } from '../sim/save';

function watered() {
  const world = createInitialWorldState();
  world.objectiveStep = 3;
  const tile = getTile(world.zones.homestead, 17, 8)!;
  tile.tilled = true;
  tile.watered = true;
  tile.crop = { id: 'turnip', growthDays: 0, harvestable: false, regrowCountdown: 0 };
  return world;
}

it('invites a real hare once, persists its gift and keeps the morning forecast', () => {
  const world = watered();
  const studio = new GardenStudio(world, 0, 15);
  const { x, y, piece, invitation } = studio.snapshot(world);
  expect(invitation).toBe(true);
  expect(piece.design).toBe('berry_basket');
  expect(Math.abs(x - 17) + Math.abs(y - 8)).toBe(1);
  expect(gardenPlacementIssue(world, x, y)).toBeNull();
  expect(studio.run(world, 'place', 0)?.events.at(-1)?.type).toBe('GUEST_ARRIVED');
  const visit = world.guests.today[0]!;
  expect(answerGuest(world, visit, 'join').changed).toBe(true);
  const restored = deserializeSave(serializeSave(world, 'arrival')).world;
  expect(answerGuest(restored, restored.guests.today[0]!, 'join').changed).toBe(false);
  expect(new GardenStudio(restored, 0, 15).snapshot(restored).invitation).toBe(false);
  sleepAndAdvanceDay(restored);
  expect(restored.guests.today).toEqual([visit]);
  restored.activeZone = 'homestead';
  restored.player.x = visit.x;
  restored.player.y = visit.y;
  expect(answerGuest(restored, restored.guests.today[0]!, 'join').changed).toBe(true);
  expect(restored.guests.records.hare?.trust).toBe(2);
  studio.run(world, 'undo', 0);
  studio.run(world, 'place', 0);
  expect(world.guests.today).toHaveLength(0);
});

it('keeps the full palette available when skipping, choosing another design or sleeping', () => {
  const world = watered();
  const studio = new GardenStudio(world, 0, 15);
  studio.run(world, { design: 'birdbath' }, 0);
  expect(studio.snapshot(world).invitation).toBe(false);
  studio.run(world, 'place', 0);
  expect(world.guests.today).toEqual([]);
  world.objectiveDismissed = true;
  expect(new GardenStudio(world, 0, 15).snapshot(world).invitation).toBe(false);
  world.objectiveDismissed = false;
  sleepAndAdvanceDay(world);
  expect(new GardenStudio(world, 0, 15).snapshot(world).invitation).toBe(false);
});

it('keeps the seed and watering hint on the same patch after a diagonal walk', () => {
  const world = createInitialWorldState();
  const { x, y } = STARTER_PATCH;
  const tile = getTile(world.zones.homestead, x, y)!;
  delete tile.obstacle;
  world.weather = 'sunny';
  expect(inspectField(world, null)?.followWren).toBe(true);
  world.player.x = x - 1;
  world.player.y = y - 1;
  expect(fieldTarget(world)).toEqual(STARTER_PATCH);
  expect(useToolOnFootprint(world, x, y).changed).toBe(true);
  expect(inspectField(world, null)?.sowable).toBe(true);
  world.player.selectedSlot = 7;
  expect(plantSeedOnTile(world, x, y).changed).toBe(true);
  expect(inspectField(world, null)?.stage).toBe('growing');
  world.player.selectedSlot = 1;
  expect(fieldTarget(world)).toEqual(STARTER_PATCH);
  expect(useToolOnFootprint(world, x, y).changed).toBe(true);
  expect(new GardenStudio(world, 0, 15).snapshot(world).invitation).toBe(true);
});

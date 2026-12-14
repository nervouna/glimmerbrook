import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { GardenStudio } from '../game/GardenStudio';
import { gardenLayout } from '../game/gardenLayout';
import { setupGuestGarden } from '../game/guestPreset';
import { gardenTouch } from '../i18n/gardenTouch';
import { CameraRig } from '../render/CameraRig';
import { frameGarden } from '../render/gardenFraming';
import { createInitialWorldState, getTile } from '../sim/grid';

const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };
const desktop = { width: 1280, height: 720 };

function editor(yaw = 0) {
  const world = createInitialWorldState();
  const studio = new GardenStudio(world, yaw, 15);
  const rig = new CameraRig({ azimuthIndex: yaw, maxWorldHeight: 64 });

  function frame({ width, height }: typeof portrait) {
    rig.setViewport(width, height);
    const view = studio.snapshot(world);
    frameGarden(rig, world, view, width, height, false);
    const { right, bottom } = gardenLayout(width, height);
    const project = (x: number, y: number, z: number) => {
      const point = rig.projectWorldToViewportStable(new Vector3(x, y, z));
      return { x: point.x * width, y: point.y * height };
    };
    for (const x of [view.x, view.x + 1]) {
      for (const z of [view.y, view.y + 1]) {
        for (const y of [0, 2]) {
          const point = project(x, y, z);
          expect(point.x).toBeGreaterThan(0);
          expect(point.x).toBeLessThan(width - right);
          expect(point.y).toBeGreaterThan(0);
          expect(point.y).toBeLessThan(height - bottom);
        }
      }
    }
    return project;
  }

  return { world, studio, rig, frame };
}

describe('Wildsong workbench', () => {
  it('leaves over half of each phone viewport clear and retains the desktop rail', () => {
    const tall = gardenLayout(390, 844);
    expect(tall.right).toBe(0);
    expect(tall.bottom).toBeGreaterThan(300);
    expect(tall.bottom).toBeLessThan(422);
    const wide = gardenLayout(844, 390);
    expect(wide.bottom).toBe(0);
    expect(wide.right).toBeGreaterThan(300);
    expect(wide.right).toBeLessThan(422);
    expect(gardenLayout(1280, 720)).toMatchObject({ right: 316, bottom: 0 });
  });

  it('retains desktop player and focus framing without chasing mouse hover', () => {
    const { world, studio, rig } = editor();
    const { width, height } = desktop;
    rig.setViewport(width, height);
    for (const x of [17, 19]) {
      studio.run(world, { x, y: 10 }, 0);
      frameGarden(rig, world, studio.snapshot(world), width, height, false);
      rig.update(3);
      expect(rig.worldHeight).toBe(11);
      const center = new Vector3(world.player.x + 0.5, 0.6, world.player.y + 1.5);
      const projected = rig.projectWorldToViewportStable(center);
      expect(projected.x * width).toBeCloseTo((width - 316) / 2, 0);
      expect(projected.y).toBeCloseTo(0.5);
    }
  });

  it.each([0, 1, 2, 3])('moves by one screen-relative edge beside a wet seed at yaw %i', (yaw) => {
    const { world, studio, frame } = editor(yaw);
    const seed = getTile(world.zones.homestead, 17, 8)!;
    seed.tilled = true;
    seed.watered = true;
    seed.crop = { id: 'turnip', growthDays: 0, harvestable: false, regrowCountdown: 0 };
    const before = structuredClone(world);
    studio.run(world, { design: 'berry_basket' }, yaw);
    for (const [command, horizontal, vertical] of [
      ['left', -1, -1], ['up', 1, -1], ['down', -1, 1], ['right', 1, 1],
    ] as const) {
      studio.run(world, { x: 17, y: 8 }, yaw);
      expect(studio.snapshot(world).issue).toBe('soil');
      expect(studio.run(world, 'place', yaw)?.changed).toBe(false);
      const project = frame(portrait);
      const origin = project(17.5, 0, 8.5);
      studio.run(world, command, yaw);
      const { x, y } = studio.snapshot(world);
      expect(Math.abs(x - 17) + Math.abs(y - 8)).toBe(1);
      const destination = project(x + 0.5, 0, y + 0.5);
      expect(Math.sign(destination.x - origin.x)).toBe(horizontal);
      expect(Math.sign(destination.y - origin.y)).toBe(vertical);
    }
    expect(world).toEqual(before);
    studio.run(world, { x: 17, y: 8 }, yaw);
    studio.run(world, (['down', 'left', 'up', 'right'] as const)[yaw]!, yaw);
    expect(studio.snapshot(world)).toMatchObject({ x: 17, y: 9, issue: null });
    expect(studio.run(world, 'place', yaw)?.changed).toBe(true);
    expect(studio.snapshot(world).forecast).toContainEqual({ id: 'hare', x: 17, y: 9 });
    studio.run(world, 'rotate', yaw);
    studio.run(world, { tint: 'rose' }, yaw);
    studio.run(world, 'place', yaw);
    studio.run(world, 'remove', yaw);
    expect(studio.snapshot(world).forecast).toEqual([]);
    studio.run(world, 'undo', yaw);
    expect(studio.snapshot(world).existing).toEqual({ design: 'berry_basket', rotation: 1, tint: 'rose' });
    expect(seed).toEqual(getTile(before.zones.homestead, 17, 8));
    expect(world.player).toEqual(before.player);
  });

  it.each([0, 1, 2, 3])('frames distant aims, nudges, zoom, turns and guide return at yaw %i', (yaw) => {
    const { world, studio, rig, frame } = editor(yaw);
    studio.run(world, { x: 31, y: 23 }, yaw);
    frame(landscape);
    frame(portrait);
    studio.run(world, 'left', yaw);
    frame(portrait);
    const near = rig.worldHeight;
    studio.run(world, 'view', yaw);
    frame(portrait);
    expect(rig.worldHeight).toBeGreaterThan(near);
    frame(landscape);
    studio.run(world, 'view', yaw);
    rig.rotateCCW();
    studio.run(world, 'ccw', rig.azimuthIndex);
    for (const dt of [0, 0.175, 0.175]) {
      rig.update(dt);
      frame(landscape);
      frame(portrait);
    }
    setupGuestGarden(world);
    studio.run(world, 'guide', rig.azimuthIndex);
    studio.run(world, { locate: 'hare' }, rig.azimuthIndex);
    expect(studio.snapshot(world)).toMatchObject({ x: 19, y: 11, guide: true });
    frame(portrait);
    frame(landscape);
    studio.run(world, 'guide', rig.azimuthIndex);
    frame(landscape);
    expect(studio.savedYaw).toBe(yaw);
    expect(studio.savedZoom).toBe(15);
  });

  it('names the four distinct nudges and touch controls in both languages', () => {
    const zh = gardenTouch['zh-CN'];
    expect(Object.keys(zh).sort()).toEqual(Object.keys(gardenTouch.en).sort());
    for (const copy of Object.values(gardenTouch)) {
      expect(new Set([copy.left, copy.up, copy.down, copy.right]).size).toBe(4);
      for (const label of Object.values(copy)) expect(label.trim()).not.toBe('');
    }
  });
});

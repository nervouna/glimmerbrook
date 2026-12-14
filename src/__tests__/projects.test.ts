import { describe, expect, it } from 'vitest';
import { NPC_IDS, type NpcId } from '../content/npcs';
import { MASTER_PALETTE_32 } from '../content/palette';
import { PROJECTS, type Plan } from '../content/projects';
import { projectBlocks } from '../content/projectBlocks';
import { DICTIONARIES, translateKey } from '../i18n';
import { BrooksideProjects } from '../render/BrooksideProjects';
import { createSharedLightingUniforms } from '../render/LightingController';
import { sleepAndAdvanceDay, triggerPassOutIfNeeded } from '../sim/economy';
import { createInitialWorldState, ensureZone, getTile, isWalkable } from '../sim/grid';
import { talkToNpc } from '../sim/npc';
import {
  acceptsItem, builtPlan, changePlan, contribute, finishEnsemble, nearbyProject, projectAvailable,
} from '../sim/projects';
import { deserializeSave, migrateSaveData, SaveValidationError, serializeSave } from '../sim/save';
import type { WorldState } from '../sim/state';
import { createCalendarState } from '../sim/time';

const supplies = { mina: 'spring_berry', bram: 'wood', sora: 'brook_minnow', oren: 'turnip_broth' };

function restore(world: WorldState) {
  return deserializeSave(serializeSave(world, 'square')).world;
}

function prepare(plan: Plan) {
  const world = createInitialWorldState();
  world.calendar = createCalendarState(1, 'winter', 14, 480);
  world.guests.records.wren = { trust: 1, firstDay: 2, lastGreeting: 2, lastVisit: 2 };
  world.guests.records.hare = { trust: 1, firstDay: 3, lastGreeting: 3, lastVisit: 3 };
  for (const id of NPC_IDS) {
    world.npcs[id].friendshipPoints = 200;
    expect(changePlan(world, id, plan).events[0]?.type).toBe('PROJECT_PLANNED');
    const count = PROJECTS[id].need;
    const stack = { itemId: supplies[id], count, quality: 0 as const };
    world.player.inventory[9] = { ...stack };
    const payment = { ...stack, slot: 9, project: world.projects[id]! };
    expect(contribute(world, id, payment).changed).toBe(true);
    expect(builtPlan(world.projects[id])).toBeNull();
  }
  return world;
}

describe('Brookside projects', () => {
  it('offers a first-day invitation and opens the others as hearts and distinct calls accumulate', () => {
    const world = createInitialWorldState();
    const available = () => NPC_IDS.filter((id) => projectAvailable(world, id));
    expect(available()).toEqual(['mina']);
    expect(changePlan(world, 'bram', 'a').changed).toBe(false);
    world.npcs.bram.friendshipPoints = 99;
    talkToNpc(world, 'bram');
    world.npcs.sora.friendshipPoints = 100;
    world.npcs.oren.friendshipPoints = 200;
    world.guests.records.hare = { trust: 0, firstDay: 1, lastVisit: 1, lastGreeting: null };
    expect(available()).toEqual(['mina', 'bram']);
    world.guests.records.wren = { trust: 3, firstDay: 1, lastVisit: 3, lastGreeting: 3 };
    expect(available()).toEqual(['mina', 'bram', 'sora']);
    world.guests.records.hare.trust = 1;
    expect(available()).toEqual(NPC_IDS);
    for (const [id, alternative] of Object.entries({
      mina: 'winter_holly', bram: 'stone', sora: 'silver_carp', oren: 'artisan_jam',
    })) {
      expect(acceptsItem(id as NpcId, alternative)).toBe(true);
      expect(acceptsItem(id as NpcId, 'woven_cloth')).toBe(false);
    }
  });

  it('charges the approved stack once across stale offers, new plans, mixed qualities and a reload', () => {
    let world = createInitialWorldState();
    const berry = { itemId: 'spring_berry', quality: 0 as const, count: 5 };
    const star = { itemId: 'turnip', quality: 1 as const, count: 4 };
    world.player.inventory[9] = { ...berry };
    world.player.inventory[10] = { ...star };
    changePlan(world, 'mina', 'a');
    const offer = { ...berry, count: 1, slot: 9, project: world.projects.mina! };
    for (const invalid of [{ count: 0 }, { count: 1.5 }, { count: 4 }, { slot: 10 }, { slot: -1 },
      { quality: 1 as const }, { itemId: 'turnip' }]) {
      expect(contribute(world, 'mina', { ...offer, ...invalid }).changed).toBe(false);
    }
    expect(world.player.inventory[9]).toEqual(berry);
    expect(contribute(world, 'mina', offer).events[0]).toMatchObject({
      type: 'PROJECT_CONTRIBUTED', itemId: berry.itemId, quality: 0, count: 1,
    });
    expect(contribute(world, 'mina', offer).changed).toBe(false);
    const second = { ...star, slot: 10, count: 2, project: world.projects.mina! };
    changePlan(world, 'mina', 'b');
    expect(contribute(world, 'mina', second).changed).toBe(false);
    world = restore(world);
    expect(world.projects.mina).toMatchObject({ plan: 'b', given: 1 });
    const fresh = { ...second, project: world.projects.mina! };
    expect(contribute(world, 'mina', { ...fresh, count: 3 }).changed).toBe(false);
    world.player.inventory[10] = { ...star, count: 1 };
    expect(contribute(world, 'mina', fresh).changed).toBe(false);
    expect(world.player.inventory[10]?.count).toBe(1);
    world.player.inventory[10] = { ...star };
    expect(contribute(world, 'mina', fresh).changed).toBe(true);
    expect(contribute(world, 'mina', { ...fresh, count: 1, project: world.projects.mina! }).changed).toBe(false);
    expect(world.player.inventory[9]).toEqual({ ...berry, count: 4 });
    expect(world.player.inventory[10]).toEqual({ ...star, count: 2 });
    expect(world.npcs.mina.giftedToday).toBe(false);
  });

  it.each(['a', 'b'] as const)('builds plan %s once across either overnight, New Year, replay and remodel', (plan) => {
    const funded = prepare(plan);
    expect(finishEnsemble(funded, NPC_IDS).changed).toBe(false);
    for (const passOut of [false, true]) {
      let world = restore(funded);
      world.player.stamina = 0;
      const night = passOut ? triggerPassOutIfNeeded(world, 'stamina') : sleepAndAdvanceDay(world);
      expect(night.events.filter((e) => e.type === 'PROJECT_BUILT').map((e) => e.npcId)).toEqual(NPC_IDS);
      world = restore(world);
      expect(world.calendar.year).toBe(2);
      for (const id of NPC_IDS) {
        expect(builtPlan(world.projects[id])).toBe(plan);
        expect(talkToNpc(world, id).dialogueKey).toBe(`projects.${id}.${plan}.reveal`);
        expect(talkToNpc(world, id).dialogueKey).toBe(`projects.${id}.${plan}.callback`);
        const alternate = plan === 'a' ? 'b' : 'a';
        expect(changePlan(world, id, alternate).events[0]?.type).toBe('PROJECT_REMODELED');
        expect(world.projects[id]?.given).toBe(PROJECTS[id].need);
        const stack = { itemId: supplies[id], count: 1, quality: 0 as const };
        world.player.inventory[9] = { ...stack };
        expect(contribute(world, id, { ...stack, slot: 9, project: world.projects[id]! }).changed).toBe(false);
        expect(world.player.inventory[9]).toEqual(stack);
        expect(builtPlan(world.projects[id])).toBe(alternate);
      }
      expect(finishEnsemble(world, ['mina', 'bram', 'oren', 'oren']).changed).toBe(false);
      expect(finishEnsemble(world, NPC_IDS).events[0]?.type).toBe('ENSEMBLE_PLAYED');
      world = restore(world);
      expect(finishEnsemble(world, NPC_IDS).changed).toBe(false);
      const next = sleepAndAdvanceDay(world, !passOut);
      expect(next.events.some((e) => e.type === 'PROJECT_BUILT')).toBe(false);
      for (const id of NPC_IDS) {
        expect(talkToNpc(world, id).dialogueKey).toBe(`projects.${id}.ensemble`);
      }
      world.calendar = createCalendarState(2, 'spring', 14, 720);
      expect(talkToNpc(world, 'mina').dialogueKey).toContain('festivals.dialogue.');
    }
  });

  it('defaults legacy saves and rejects excess, unknown and inconsistent records on read and write', () => {
    const world = createInitialWorldState();
    const raw = JSON.parse(serializeSave(world, 'old'));
    delete raw.world.projects;
    delete raw.world.ensemblePlayed;
    expect(migrateSaveData(raw).world).toMatchObject({ projects: {}, ensemblePlayed: false });
    const good = { plan: 'a', given: 1, stage: 'planned' };
    const bad: unknown[] = [null, [], { tom: good }, { constructor: good }, { mina: null }, { mina: { ...good, extra: 1 } },
      ...[-1, 1.5, '1', 4].map((given) => ({ mina: { ...good, given } })),
      ...['seen', 'built', 'missing'].map((stage) => ({ mina: { ...good, stage } })),
      { mina: { ...good, plan: 1 } },
    ];
    const invalid = [...bad.map((projects) => ({ projects })), { ensemblePlayed: true }, { ensemblePlayed: 'yes' }];
    for (const patch of invalid) {
      const broken = { ...world, ...patch } as WorldState;
      expect(() => migrateSaveData({ ...raw, world: broken })).toThrow(SaveValidationError);
      expect(() => serializeSave(broken, 'bad')).toThrow(SaveValidationError);
    }
  });

  it('fits eight distinct seasonal silhouettes onto blocked planters with bilingual stories and location moments', () => {
    const world = prepare('a');
    sleepAndAdvanceDay(world);
    world.activeZone = 'square';
    const square = ensureZone(world, 'square');
    const shapes = new Set<string>();
    for (const id of NPC_IDS) {
      const { x, y } = PROJECTS[id];
      expect(square.props.find((p) => p.x === x && p.y === y)?.kind).toBe('flower_planter');
      expect(isWalkable(square, x, y)).toBe(false);
      expect(getTile(square, x, y)?.forage).toBeUndefined();
      world.player.x = x;
      world.player.y = y + 1;
      for (const plan of ['a', 'b'] as const) {
        changePlan(world, id, plan);
        expect(nearbyProject(world)).toBe(`projects.${id}.${plan}`);
        const blocks = projectBlocks(id, plan, 'spring');
        expect(blocks).not.toEqual(projectBlocks(id, plan, 'winter'));
        shapes.add(JSON.stringify(blocks.map((block) => block.slice(0, 6))));
        for (const [x, y, z, w, h, d, color] of blocks) {
          expect(Math.min(x, z)).toBeGreaterThanOrEqual(0);
          expect(Math.max(x + w, z + d)).toBeLessThanOrEqual(16);
          expect(y).toBeGreaterThanOrEqual(7);
          expect(Math.min(w, h, d)).toBeGreaterThan(0);
          expect(MASTER_PALETTE_32).toContain(color);
        }
        for (const locale of ['zh-CN', 'en'] as const) {
          const copy = DICTIONARIES[locale].projects[id];
          expect(copy.a.name).not.toEqual(copy.b.name);
          for (const line of ['name', 'progress', 'reveal', 'callback', 'moment']) {
            const key = `projects.${id}.${plan}.${line}`;
            expect(translateKey(locale, key)).not.toBe(key);
          }
        }
      }
    }
    expect(shapes.size).toBe(8);
  });

  it('replaces geometry and dialogue together on same-zone slot switches, changes and reset', () => {
    const renderer = new BrooksideProjects(createSharedLightingUniforms());
    const world = prepare('a');
    sleepAndAdvanceDay(world);
    world.activeZone = 'square';
    ensureZone(world, 'square');
    const first = serializeSave(world, 'first');
    renderer.sync(world);
    const original = renderer.mesh.geometry.getAttribute('position').array.slice();
    expect(renderer.mesh.visible).toBe(true);
    changePlan(world, 'mina', 'b');
    renderer.sync(world);
    const second = serializeSave(world, 'second');
    const revised = renderer.mesh.geometry.getAttribute('position').array.slice();
    expect(revised).not.toEqual(original);
    for (const slot of [first, second, first]) {
      const loaded = deserializeSave(slot).world;
      renderer.sync(loaded);
      const plan = slot === first ? 'a' : 'b';
      expect(renderer.mesh.geometry.getAttribute('position').array).toEqual(plan === 'a' ? original : revised);
      expect(talkToNpc(loaded, 'mina').dialogueKey).toContain(`projects.mina.${plan}.`);
      loaded.activeZone = 'homestead';
      renderer.sync(loaded);
      expect(renderer.mesh.visible).toBe(false);
    }
    const fresh = createInitialWorldState();
    fresh.activeZone = 'square';
    ensureZone(fresh, 'square');
    renderer.sync(fresh);
    expect(renderer.mesh.visible).toBe(false);
    expect(talkToNpc(fresh, 'mina').dialogueKey).not.toContain('projects.');
    renderer.dispose();
  });
});

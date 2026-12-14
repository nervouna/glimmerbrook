import { getItemDef, isEdibleItem } from '../content/items';
import { NPC_IDS } from '../content/npcs';
import { PROJECTS, type Plan } from '../content/projects';
import type { SimActionResult, SimEvent } from './events';
import { knownVoices } from './gardenScore';
import { isWithinTileReach } from './grid';
import { removeItemFromInventory } from './inventory';
import { getNpcHearts } from './npc';
import type { ItemStack, NpcId, WorldState } from './state';

export interface Project {
  readonly plan: Plan;
  readonly given: number;
  readonly stage: 'planned' | 'built' | 'seen';
}

export type Projects = Partial<Record<NpcId, Project>>;

export interface Contribution extends ItemStack {
  slot: number;
  project: Project;
}

export function builtPlan(project?: Project): Plan | null {
  if (!project || project.stage === 'planned') return null;
  return project.plan;
}

export function meetsProjectRequirements(id: NpcId, hearts: number, calls: number): boolean {
  const def = PROJECTS[id];
  return hearts >= def.hearts && calls >= def.calls;
}

export function projectAvailable(world: WorldState, id: NpcId): boolean {
  const hearts = getNpcHearts(world.npcs[id].friendshipPoints);
  return !!world.projects[id] || meetsProjectRequirements(id, hearts, knownVoices(world).length);
}

export function acceptsItem(id: NpcId, itemId: string): boolean {
  const category = getItemDef(itemId)?.category;
  switch (id) {
    case 'mina': return category === 'crop' || category === 'forage';
    case 'bram': return itemId === 'wood' || itemId === 'stone';
    case 'sora': return category === 'fish';
    case 'oren': return category === 'consumable' || (category === 'artisan' && isEdibleItem(itemId));
  }
}

export function changePlan(world: WorldState, npcId: NpcId, plan: Plan): SimActionResult {
  const current = world.projects[npcId];
  if (!projectAvailable(world, npcId) || current?.plan === plan || (plan !== 'a' && plan !== 'b')) {
    return { changed: false, events: [] };
  }
  const project: Project = { stage: 'planned', given: 0, ...current, plan };
  world.projects = { ...world.projects, [npcId]: project };
  const type = builtPlan(project) ? 'PROJECT_REMODELED' : 'PROJECT_PLANNED';
  return { changed: true, events: [{ type, npcId, plan, totalMinutes: world.calendar.totalMinutes }] };
}

export function contribute(world: WorldState, npcId: NpcId, offer: Contribution): SimActionResult {
  const project = world.projects[npcId];
  const { slot, itemId, quality, count } = offer;
  const stack = world.player.inventory[slot];
  if (!project || project !== offer.project || project.stage !== 'planned' ||
      !Number.isInteger(slot) || !stack || stack.itemId !== itemId || stack.quality !== quality ||
      !acceptsItem(npcId, itemId) || !Number.isInteger(count) || count < 1 ||
      count > stack.count || count > PROJECTS[npcId].need - project.given) {
    return { changed: false, events: [] };
  }
  removeItemFromInventory(world.player.inventory, slot, count);
  const given = project.given + count;
  world.projects = { ...world.projects, [npcId]: { ...project, given } };
  return {
    changed: true,
    events: [{ type: 'PROJECT_CONTRIBUTED', npcId, itemId, quality, count, given, totalMinutes: world.calendar.totalMinutes }],
  };
}

export function buildProjects(world: WorldState): SimEvent[] {
  const events: SimEvent[] = [];
  for (const npcId of NPC_IDS) {
    const project = world.projects[npcId];
    if (project?.stage !== 'planned' || project.given !== PROJECTS[npcId].need) continue;
    world.projects = { ...world.projects, [npcId]: { ...project, stage: 'built' } };
    events.push({ type: 'PROJECT_BUILT', npcId, plan: project.plan, totalMinutes: world.calendar.totalMinutes });
  }
  return events;
}

export function projectStory(id: NpcId, project?: Project): string {
  if (!project) return `projects.${id}.invite`;
  if (builtPlan(project)) return `projects.${id}.${project.plan}.reveal`;
  if (project.given === PROJECTS[id].need) return `projects.${id}.tonight`;
  return `projects.${id}.${project.plan}.progress`;
}

export function nearbyProject(world: WorldState): string | null {
  if (world.activeZone !== 'square') return null;
  for (const id of NPC_IDS) {
    const plan = builtPlan(world.projects[id]);
    const { x, y } = PROJECTS[id];
    if (plan && isWithinTileReach(world.player, x, y)) return `projects.${id}.${plan}`;
  }
  return null;
}

export function finishEnsemble(world: WorldState, parts: readonly NpcId[]): SimActionResult {
  if (world.ensemblePlayed || !NPC_IDS.every((id) => parts.includes(id) && builtPlan(world.projects[id]))) {
    return { changed: false, events: [] };
  }
  world.ensemblePlayed = true;
  return { changed: true, events: [{ type: 'ENSEMBLE_PLAYED', totalMinutes: world.calendar.totalMinutes }] };
}

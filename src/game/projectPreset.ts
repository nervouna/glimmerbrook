import { NPC_IDS } from '../content/npcs';
import { PROJECTS } from '../content/projects';
import { addItemToInventory } from '../sim/inventory';
import type { WorldState } from '../sim/state';
import { setupScoreGarden } from './guestPreset';

export function setupBrookside(world: WorldState): void {
  setupScoreGarden(world);
  for (const id of NPC_IDS) world.npcs[id].friendshipPoints = 220;
  world.projects = {
    bram: { plan: 'b', given: PROJECTS.bram.need, stage: 'built' },
    sora: { plan: 'a', given: PROJECTS.sora.need, stage: 'built' },
    oren: { plan: 'b', given: PROJECTS.oren.need, stage: 'built' },
  };
  addItemToInventory(world.player.inventory, 'turnip', 2, 1);
  addItemToInventory(world.player.inventory, 'turnip', 2);
  addItemToInventory(world.player.inventory, 'wild_daffodil', 1);
}

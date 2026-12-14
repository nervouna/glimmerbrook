import type { NpcId } from './npcs';

export type Plan = 'a' | 'b';

interface ProjectDefinition {
  x: number;
  y: number;
  hearts: number;
  calls: number;
  need: number;
}

export const PROJECTS: Record<NpcId, ProjectDefinition> = {
  mina: { x: 9, y: 9, hearts: 0, calls: 0, need: 3 },
  bram: { x: 22, y: 9, hearts: 1, calls: 0, need: 4 },
  sora: { x: 9, y: 18, hearts: 1, calls: 1, need: 2 },
  oren: { x: 22, y: 18, hearts: 2, calls: 2, need: 2 },
};

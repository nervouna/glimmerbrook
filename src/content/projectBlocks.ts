import type { Season } from '../sim/state';
import type { NpcId } from './npcs';
import { PALETTE as p, SEASONAL_PRESETS } from './palette';
import type { Plan } from './projects';

type Block = [x: number, y: number, z: number, w: number, h: number, d: number, color: string];

export function projectBlocks(id: NpcId, plan: Plan, season: Season): Block[] {
  const blocks: Block[] = [];
  const { accent, foliageDark, grassLight, particleAccent } = SEASONAL_PRESETS[season];
  function box(...block: Block) {
    blocks.push(block);
  }

  function pot(x: number, y: number, z: number) {
    box(x - 2, y, z - 2, 4, 3, 4, p.roofTerracotta);
    box(x - 3, y + 3, z - 3, 6, 1, 6, p.autumnOchre);
    box(x - 1, y + 4, z - 1, 2, 4, 2, foliageDark);
    box(x - 3, y + 5, z, 3, 2, 2, grassLight);
    box(x + 1, y + 6, z - 1, 2, 1, 3, p.summerEmerald);
    box(x - 1, y + 7, z + 1, 3, 2, 2, accent);
    box(x + 1, y + 8, z + 2, 1, 1, 1, p.creamPlaster);
  }

  if (id === 'mina' && plan === 'a') {
    for (const [i, x] of [4, 12, 6].entries()) {
      const z = 12 - i * 4;
      const y = 15 + i * 6;
      box(x - 1, 7, z - 2, 2, y - 7, 2, p.warmBark);
      box(x - 4, y, z - 3, 8, 1, 6, p.warmCedar);
      pot(x, y + 1, z);
      box(x + 2, y + 2, z + 2, 2, 2, 1, p.creamPlaster);
    }
  } else if (id === 'mina') {
    box(7, 7, 6, 2, 28, 3, p.warmBark);
    box(0, 31, 5, 16, 2, 4, p.winterPine);
    box(5, 34, 5, 6, 2, 5, grassLight);
    for (const [x, y] of [[3, 17], [13, 21]] as const) {
      box(x, y + 4, 5, 1, 27 - y, 1, p.sand);
      box(x - 2, y, 4, 5, 1, 7, p.darkStone);
      pot(x, y + 1, 8);
    }
    box(7, 14, 8, 2, 1, 6, p.warmCedar);
    pot(8, 15, 13);
  } else if (id === 'bram' && plan === 'a') {
    for (const x of [1, 13]) {
      box(x, 7, 6, 2, 23, 4, p.slate);
      box(x - 1, 27, 5, 4, 2, 6, p.autumnOchre);
    }
    box(0, 30, 5, 16, 2, 6, p.mapleCrimson);
    box(3, 32, 6, 10, 2, 4, p.roofTerracotta);
    box(7, 28, 7, 2, 2, 2, p.stone);
    box(5, 26, 5, 6, 2, 6, p.autumnOchre);
    box(4, 21, 4, 8, 5, 8, p.sunflowerGold);
    box(5, 23, 12, 2, 3, 1, p.creamPlaster);
    box(3, 19, 3, 10, 2, 10, p.autumnOchre);
    box(7, 16, 7, 2, 3, 2, p.darkStone);
    box(8, 16, 9, 1, 1, 6, p.sand);
    box(7, 11, 14, 3, 5, 2, accent);
  } else if (id === 'bram') {
    box(1, 7, 6, 3, 25, 3, p.darkStone);
    box(0, 30, 5, 5, 2, 5, p.sunflowerGold);
    box(3, 28, 6, 12, 2, 3, p.warmCedar);
    box(12, 30, 6, 3, 4, 2, accent);
    for (const [i, x] of [5, 9, 13].entries()) {
      const y = 15 + i * 3;
      const metal = [p.autumnOchre, p.snowShadow, p.sunflowerGold][i]!;
      box(x, y + 4, 8, 1, 24 - y, 1, metal);
      box(x - 1, y, 7, 3, 4, 3, metal);
      box(x, y + 1, 10, 1, 2, 1, p.slate);
    }
    box(1, 12, 9, 2, 2, 6, p.sand);
    box(0, 12, 14, 4, 3, 2, p.mapleCrimson);
  } else if (id === 'sora' && plan === 'a') {
    for (const x of [1, 13]) box(x, 7, 5, 2, 22, 4, p.waterDeep);
    box(0, 15, 4, 16, 2, 6, p.creamPlaster);
    for (const [i, tint] of [p.waterMid, p.waterShallow, p.warmLantern, p.blossomPink, p.duskViolet].entries()) {
      box(3, 17 + i * 2, 6, 10, 2, 2, tint);
    }
    for (const z of [5, 8]) {
      box(7, 20, z, 5, 4, 1, p.sunflowerGold);
      box(3, 18, z, 5, 1, 1, p.waterFoam);
    }
    box(0, 27, 4, 16, 2, 6, p.waterDeep);
    box(2, 29, 5, 12, 2, 4, accent);
    box(4, 31, 5, 8, 2, 4, p.waterMid);
    box(6, 33, 5, 4, 2, 4, p.waterDeep);
  } else if (id === 'sora') {
    box(7, 7, 1, 2, 26, 2, p.waterDeep);
    box(7, 32, 3, 2, 1, 10, p.sand);
    box(1, 30, 7, 14, 2, 2, p.warmCedar);
    for (const [x, y, z, color] of [[2, 16, 7, p.waterShallow], [6, 25, 11, accent], [10, 20, 7, p.warmLantern]] as const) {
      box(x + 2, y + 3, z, 1, 29 - y, 1, p.creamPlaster);
      box(x, y, z - 1, 5, 3, 3, color);
      box(x - 2, y, z, 2, 4, 1, p.waterMid);
      box(x + 3, y + 1, z + 2, 1, 1, 1, p.nightAmbient);
      box(x + 1, y + 2, z + 2, 2, 1, 1, p.waterFoam);
    }
  } else if (plan === 'a') {
    box(6, 7, 3, 4, 18, 4, p.warmBark);
    box(7, 21, 7, 2, 2, 7, p.autumnOchre);
    for (const [x, y, w, h] of [[4, 14, 8, 2], [4, 28, 8, 2], [0, 18, 2, 8], [14, 18, 2, 8]] as const) {
      box(x, y, 8, w, h, 4, p.warmCedar);
    }
    for (const x of [2, 11]) {
      for (const y of [16, 25]) box(x, y, 7, 3, 3, 6, p.roofTerracotta);
    }
    box(2, 21, 9, 12, 2, 2, p.sand);
    box(7, 16, 9, 2, 12, 2, p.sand);
    box(6, 20, 12, 4, 4, 2, p.sunflowerGold);
    box(2, 27, 13, 3, 2, 1, accent);
  } else {
    for (const x of [2, 12]) box(x, 7, 6, 2, 9, 4, p.warmCedar);
    box(0, 15, 3, 16, 4, 10, p.warmBark);
    box(1, 16, 13, 14, 1, 2, p.creamPlaster);
    for (const [i, h] of [8, 13, 17, 11, 6].entries()) {
      const x = 1 + 3 * i;
      box(x, 19, 6, 2, h, 4, i % 2 ? p.goldenGrass : p.sand);
      box(x, 16 + h, 10, 2, 1, 1, p.darkStone);
      box(x, 19 + h, 5, 2, 1, 6, p.autumnOchre);
    }
    box(0, 21, 10, 16, 2, 2, accent);
    box(7, 20, 12, 2, 4, 1, particleAccent);
  }
  return blocks;
}

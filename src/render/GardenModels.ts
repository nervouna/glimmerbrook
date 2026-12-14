import { GARDEN_COLORS, type GardenPiece } from '../content/garden';
import { PALETTE as p, SEASONAL_PRESETS } from '../content/palette';
import type { Season } from '../sim/state';

export type GardenBlock = [
  x: number, y: number, z: number, width: number, height: number, depth: number, color: string,
  lit?: boolean,
];

export function gardenModel(piece: GardenPiece, season: Season): GardenBlock[] {
  const { base, shade, trim, light } = GARDEN_COLORS[piece.tint];
  const { foliageDark, grassLight, accent, particleAccent } = SEASONAL_PRESETS[season];
  const blocks: GardenBlock[] = [];
  function box(...block: GardenBlock) {
    blocks.push(block);
  }
  function bloom(x: number, y: number, z: number) {
    box(x - 1, y, z, 3, 1, 1, accent);
    box(x, y - 1, z, 1, 3, 1, particleAccent);
    box(x, y, z + 1, 1, 1, 1, p.sunflowerGold);
  }
  function sprig(x: number, y: number, z: number) {
    box(x, y, z, 1, 3, 1, foliageDark);
    box(x - 2, y + 1, z, 2, 1, 1, grassLight);
    box(x + 1, y + 2, z, 2, 1, 1, foliageDark);
    bloom(x, y + 4, z);
  }

  switch (piece.design) {
    case 'birdbath':
      box(3, 0, 3, 10, 2, 10, shade);
      box(4, 2, 4, 8, 1, 8, light);
      box(6, 3, 6, 4, 6, 4, base);
      box(5, 7, 5, 6, 2, 6, trim);
      box(3, 9, 3, 10, 2, 10, base);
      box(1, 11, 4, 14, 2, 8, light);
      box(4, 11, 1, 8, 2, 3, light);
      box(4, 11, 12, 8, 2, 3, light);
      box(3, 13, 5, 10, 1, 6, p.waterShallow);
      box(5, 13, 3, 6, 1, 2, p.waterMid);
      box(5, 13, 11, 6, 1, 2, p.waterMid);
      box(5, 14, 9, 4, 0.5, 1, p.waterFoam);
      box(10, 14, 6, 1, 0.5, 1, p.waterFoam);
      box(2, 13, 5, 4, 3, 4, trim);
      box(3, 14, 4, 3, 2, 3, base);
      box(1, 15, 3, 2, 2, 2, shade);
      box(4, 16, 7, 3, 3, 3, light);
      box(6, 17, 9, 1, 1, 1, p.nightAmbient);
      box(5, 16, 10, 1, 1, 2, p.autumnOchre);
      sprig(11, 0, 13);
      break;
    case 'bell_arch':
      for (const x of [1, 12]) {
        box(x - 1, 0, 5, 5, 3, 6, shade);
        box(x, 3, 6, 3, 17, 3, base);
        box(x, 5, 9, 1, 12, 1, trim);
        box(x - 1, 17, 5, 5, 2, 5, light);
        box(x, 20, 6, 3, 2, 4, shade);
      }
      box(2, 21, 6, 12, 2, 4, base);
      box(4, 23, 6, 8, 2, 4, trim);
      box(6, 25, 7, 4, 1, 2, light);
      box(7, 17, 7, 2, 4, 2, p.warmBark);
      box(6, 14, 6, 4, 4, 4, p.autumnOchre);
      box(5, 13, 5, 6, 2, 6, p.sunflowerGold);
      box(7, 11, 7, 2, 2, 2, p.warmLantern, true);
      box(6, 16, 10, 1, 2, 1, light);
      box(1, 15, 10, 2, 6, 1, foliageDark);
      box(3, 20, 10, 4, 2, 1, grassLight);
      bloom(3, 19, 11);
      bloom(6, 22, 11);
      sprig(12, 0, 11);
      break;
    case 'berry_basket':
      box(3, 0, 3, 10, 2, 10, shade);
      box(2, 2, 2, 12, 6, 12, p.warmCedar);
      for (const y of [2, 4, 6]) {
        box(1, y, 1, 14, 1, 14, y === 4 ? trim : p.sand);
      }
      box(1, 7, 1, 14, 1, 14, base);
      for (const x of [1, 13]) {
        box(x, 7, 7, 2, 6, 2, shade);
        box(x === 1 ? 2 : 11, 13, 7, 3, 2, 2, base);
      }
      box(4, 15, 7, 8, 2, 2, trim);
      box(6, 3, 14, 5, 4, 1, base);
      box(7, 4, 15, 3, 2, 1, light);
      for (const [x, y, z] of [[3, 8, 3], [8, 8, 2], [10, 8, 8], [3, 8, 9], [6, 10, 6], [7, 8, 10]] as const) {
        box(x, y, z, 3, 3, 3, z < 6 ? p.duskViolet : p.mapleCrimson);
        box(x, y + 2, z + 2, 1, 1, 1, p.blossomLight);
        box(x + 1, y + 3, z, 2, 1, 2, grassLight);
      }
      bloom(12, 9, 12);
      break;
    case 'trellis':
      box(1, 0, 4, 14, 5, 9, shade);
      box(1, 1, 13, 14, 3, 1, base);
      box(0, 5, 3, 16, 2, 11, trim);
      box(2, 7, 5, 12, 1, 7, p.wetTilled);
      for (const x of [2, 7, 12]) {
        box(x, 7, 5, 2, 16, 2, base);
        box(x, 23, 5, 2, 1, 2, light);
      }
      for (const y of [10, 15, 20]) box(1, y, 4, 14, 2, 1, trim);
      for (const [x, y] of [[2, 8], [4, 11], [3, 14], [5, 17], [8, 19], [10, 17], [12, 13], [11, 9]] as const) {
        box(x, y, 7, 2, 4, 2, foliageDark);
        box(x - 1, y + 1, 9, 3, 2, 1, grassLight);
      }
      bloom(3, 15, 10);
      bloom(6, 19, 10);
      bloom(10, 21, 10);
      bloom(12, 13, 10);
      sprig(7, 7, 11);
      break;
    case 'moss_lantern':
      box(2, 0, 2, 12, 2, 12, p.darkStone);
      box(4, 2, 4, 8, 2, 8, p.stone);
      box(5, 4, 5, 6, 4, 6, shade);
      box(2, 8, 2, 12, 2, 12, base);
      box(4, 10, 4, 8, 7, 8, p.warmLantern, true);
      for (const x of [3, 11]) {
        for (const z of [3, 11]) box(x, 10, z, 2, 7, 2, shade);
      }
      box(3, 12, 3, 10, 1, 10, trim);
      box(0, 17, 0, 16, 2, 16, shade);
      box(1, 19, 1, 14, 2, 14, base);
      box(3, 21, 3, 10, 2, 10, trim);
      box(6, 23, 6, 4, 2, 4, shade);
      box(7, 25, 7, 2, 2, 2, light);
      box(1, 21, 8, 4, 1, 7, foliageDark);
      box(0, 18, 10, 3, 4, 4, grassLight);
      box(2, 16, 14, 2, 5, 1, grassLight);
      bloom(4, 21, 13);
      sprig(12, 0, 13);
      break;
    case 'log_seat':
      for (const x of [2, 11]) {
        box(x, 0, 4, 3, 5, 8, p.warmBark);
        box(x, 5, 3, 2, 8, 2, shade);
      }
      box(1, 9, 2, 14, 4, 3, base);
      box(1, 13, 2, 14, 1, 3, trim);
      box(0, 4, 5, 16, 4, 7, p.warmCedar);
      box(0, 5, 4, 16, 2, 9, p.warmBark);
      for (const x of [0, 15]) {
        box(x, 5, 6, 1, 2, 5, p.sand);
        box(x, 5, 8, 1, 1, 2, p.dryTilled);
      }
      box(8, 8, 5, 6, 2, 7, base);
      box(8, 7, 12, 6, 3, 1, trim);
      box(9, 10, 6, 4, 1, 5, light);
      box(10, 11, 7, 2, 1, 3, trim);
      box(1, 0, 12, 4, 2, 3, foliageDark);
      sprig(3, 1, 13);
      break;
    case 'reed_harp':
      box(1, 0, 4, 14, 2, 8, shade);
      box(2, 2, 5, 12, 2, 6, base);
      box(1, 4, 6, 3, 20, 3, base);
      box(1, 24, 6, 3, 2, 3, trim);
      for (let i = 0; i < 5; i++) {
        const x = 4 + i * 2;
        const height = 16 - 2 * i;
        box(x, 4, 7, 1, height, 1, light);
        box(x - 1, 4 + height, 6, 4, 2, 3, trim);
        box(x, 5, 8, 1, 2, 1, p.sunflowerGold);
      }
      box(13, 4, 6, 2, 8, 3, shade);
      box(0, 19, 6, 1, 3, 2, p.sunflowerGold);
      box(2, 17, 9, 1, 3, 1, p.warmLantern, true);
      for (const x of [2, 5, 11]) {
        box(x, 1, 12, 1, x + 1, 1, foliageDark);
        box(x, x + 2, 12, 1, 3, 1, accent);
      }
      bloom(3, 6, 11);
      break;
    case 'quilt':
      box(1, 0, 1, 14, 1, 14, shade);
      box(1, 1, 1, 14, 1, 14, base);
      for (const z of [0, 15]) {
        for (let x = 1; x < 15; x += 2) box(x, 1, z, 1, 1, 1, trim);
      }
      for (const x of [2, 6, 10]) {
        for (const z of [2, 6, 10]) {
          const color = (x + z) % 8 === 0 ? trim : light;
          box(x, 2, z, 4, 0.5, 4, color);
          box(x + 1, 2.5, z + 1, 2, 0.5, 2, base);
        }
      }
      box(2, 3, 2, 5, 1, 4, p.sand);
      box(3, 4, 3, 2, 2, 2, accent);
      box(5, 4, 3, 1, 1, 1, foliageDark);
      box(10, 3, 11, 3, 2, 2, shade);
      box(10, 5, 11, 3, 1, 2, light);
      break;
  }
  return blocks;
}

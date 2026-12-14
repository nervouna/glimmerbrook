import type { GuestId } from '../content/guests';
import { PALETTE as p } from '../content/palette';

export type Part = 'body' | 'head' | 'eyes' | 'nose' | 'ears' | 'tail' | 'wingL' | 'wingR';

interface Block {
  part: Part;
  color: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  trust: number;
}

export const PERCH: Record<GuestId, [number, number, number]> = {
  wren: [4, 14, 2],
  hare: [0, 13, 5],
  frog: [-1, 0, 6],
  owl: [0, 26, 0],
  squirrel: [-3, 8, 1],
  mouse: [0, 3, 0],
  gecko: [3, 21, 5],
  bat: [0, 24, -2],
};

export function guestModel(id: GuestId): Block[] {
  const blocks: Block[] = [];
  function box(part: Part, color: string, x: number, y: number, z: number,
    w: number, h: number, d: number, trust = 0) {
    blocks.push({ part, color, x, y: y + h / 2, z, w, h, d, trust });
  }
  const ink = p.nightAmbient;
  const cream = p.creamPlaster;
  const pink = p.blossomPink;
  const gold = p.sunflowerGold;
  const sides = [-1, 1];
  function eyes(spread: number, y: number, z: number, size = 2) {
    for (const side of sides) {
      box('eyes', ink, spread * side, y, z, size, size + 0.5, 1.5);
      box('eyes', p.snowHighlight, spread * side + 0.4, y + size - 0.5, z + 0.8, 0.8, 1, 0.5);
      box('head', pink, spread * side, y - 1, z - 0.3, 2, 1, 1);
    }
  }
  function feet(color: string, spread: number) {
    for (const s of sides) box('body', color, spread * s, 0, 1, 2, 2, 4);
  }
  function wings(color: string, edge: string, span: number, length: number) {
    for (const s of sides) {
      const part = s < 0 ? 'wingL' : 'wingR';
      box(part, color, s * span, 4, -1, 3, 4, length);
      box(part, edge, s * (span + 1), 5, -2, 2, 1, length - 1);
      box(part, color, s * span, 3, -length / 2, 2, 2, 3);
    }
  }
  switch (id) {
    case 'wren':
      feet(p.autumnOchre, 2);
      box('body', p.waterDeep, 0, 2, -1, 8, 6, 9);
      box('body', p.waterFoam, 0, 2, 2, 6, 5, 5);
      wings(p.waterMid, p.waterShallow, 4, 7);
      box('tail', p.mapleCrimson, 0, 5, -6, 5, 2, 6);
      box('tail', p.hearthOrange, 0, 7, -9, 5, 2, 5);
      box('tail', cream, 0, 9, -11, 5, 2, 2);
      for (const s of sides) box('tail', p.mapleCrimson, 1.5 * s, 10, -13, 2, 2, 3);
      box('head', p.mapleCrimson, 0, 6, 2, 9, 2, 7);
      box('head', p.waterMid, 0, 8, 2, 9, 6, 7);
      box('head', p.iceBlue, 0, 14, 1, 6, 1, 5);
      box('ears', p.waterDeep, -1, 14, -1, 2, 2, 5);
      box('head', p.waterFoam, 0, 8, 5, 8, 3, 2);
      box('nose', gold, 0, 9, 7, 2, 2, 3);
      eyes(3, 10, 5.5);
      break;
    case 'hare':
      feet(cream, 2);
      box('body', p.warmCedar, 0, 1, -1, 10, 7, 8);
      box('body', cream, 0, 1, 3, 7, 6, 2);
      box('tail', p.snowHighlight, 0, 4, -6, 4, 4, 4);
      box('head', p.sand, 0, 6, 2, 11, 7, 8);
      box('head', p.sand, 0, 13, 1, 8, 1, 6);
      for (const s of sides) {
        box('ears', p.sand, 3 * s, 12, 1, 3, 8 + s, 3);
        box('ears', pink, 3 * s, 14, 2.5, 1.5, 5 + s, 1);
        box('ears', p.warmCedar, 3 * s, 20 + s, 1, 3, 2, 3);
        box('head', cream, 1.5 * s, 6, 6, 3, 3, 2);
      }
      box('nose', p.mapleCrimson, 0, 8, 7, 2, 1.5, 1);
      box('ears', p.springGrassLight, 3, 22, 1, 5, 1, 2);
      eyes(3, 9, 6);
      break;
    case 'frog':
      feet(p.autumnOchre, 4);
      box('body', p.springLeafDark, 0, 1, -1, 10, 5, 8);
      box('body', p.fireflyGlow, 0, 1, 3, 8, 4, 3);
      box('head', p.springGrassLight, 0, 5, 1, 13, 4, 8);
      for (const s of sides) {
        box('body', p.summerEmerald, s * 5, 1, -2, 4, 4, 6);
        box('head', p.springGrassLight, s * 4, 8, 2, 5, 5, 5);
        box('head', gold, s * 4, 9, 5, 4, 3, 2);
        box('body', gold, s * 2, 0, 5, 2, 1, 2);
      }
      eyes(4, 9, 6);
      box('nose', p.springForestDeep, 0, 6, 5, 6, 1, 1);
      box('ears', p.waterShallow, 0, 9, -1, 5, 1, 4);
      box('ears', pink, 0, 10, -1, 3, 2, 2);
      break;
    case 'owl':
      feet(gold, 3);
      box('body', p.slate, 0, 2, 0, 11, 10, 9);
      box('body', cream, 0, 2, 4, 8, 7, 2);
      for (const s of sides) {
        box('body', p.warmCedar, 2 * s, 4, 5, 2, 1, 1);
        box('ears', p.duskViolet, 5 * s, 15, 1, 3, 4, 3);
        box('ears', gold, 6 * s, 18, 1, 1, 2, 2);
        box('head', p.sand, 3 * s, 8, 4, 6, 7, 3);
        box('head', gold, 3 * s, 9, 5, 5, 5, 2);
      }
      wings(p.duskViolet, p.snowShadow, 5, 7);
      box('head', p.slate, 0, 9, 0, 13, 7, 9);
      box('head', p.duskViolet, 0, 15, 1, 9, 2, 7);
      box('nose', p.hearthOrange, 0, 8, 6, 2, 3, 2);
      eyes(3, 10, 6, 3);
      break;
    case 'squirrel':
      feet(p.warmBark, 2);
      box('body', p.mapleCrimson, 0, 1, -1, 9, 8, 8);
      box('body', p.sand, 0, 2, 3, 6, 5, 2);
      box('tail', p.roofTerracotta, 1, 2, -6, 6, 7, 5);
      box('tail', p.hearthOrange, 2, 7, -8, 8, 8, 6);
      box('tail', p.autumnOchre, 2, 15, -7, 7, 3, 6);
      box('tail', cream, 2, 15, -4, 6, 3, 3);
      box('tail', p.sand, 3, 12, -4, 4, 3, 2);
      box('head', p.autumnOchre, 0, 6, 2, 10, 7, 8);
      for (const s of sides) {
        box('ears', p.mapleCrimson, 3.5 * s, 12, 0, 3, 4, 3);
        box('ears', p.warmBark, 4 * s, 16, 0, 2, 2, 2);
        box('body', p.warmCedar, s * 3, 3, 5, 2, 3, 2);
      }
      box('head', cream, 0, 6, 6, 7, 3, 2);
      box('nose', ink, 0, 8, 7, 2, 1, 1);
      eyes(3, 9, 6);
      break;
    case 'mouse':
      feet(pink, 2);
      box('body', p.stone, 0, 1, -2, 8, 6, 9);
      box('body', p.blossomLight, 0, 1, 2, 6, 4, 3);
      box('tail', pink, 0, 2, -7, 1, 1, 5);
      box('tail', pink, 3, 2, -9, 6, 1, 1);
      box('tail', pink, 6, 2, -6, 1, 1, 6);
      box('head', p.snowShadow, 0, 5, 2, 9, 6, 7);
      for (const s of sides) {
        box('ears', p.stone, 5 * s, 8, 1, 6, 6, 3);
        box('ears', p.stone, 5 * s, 14, 1, 4, 1, 3);
        box('ears', pink, 5 * s, 9, 2.5, 4, 4, 1);
        box('nose', p.waterFoam, 4 * s, 6, 6, 5, 0.6, 1);
      }
      box('head', p.waterFoam, 0, 5, 6, 4, 3, 2);
      box('nose', p.mapleCrimson, 0, 6, 7, 2, 1.5, 2);
      eyes(2.5, 7, 5.5);
      break;
    case 'gecko':
      feet(p.warmLantern, 4);
      box('body', p.waterShallow, 0, 1, -2, 6, 4, 10);
      box('tail', p.waterMid, 0, 1, -8, 4, 3, 6);
      box('tail', p.waterShallow, 3, 1, -11, 7, 2, 3);
      box('tail', gold, 6, 1, -9, 2, 2, 4);
      box('head', p.waterShallow, 0, 3, 3, 11, 5, 7);
      box('head', p.fireflyGlow, 0, 2, 5, 9, 2, 5);
      box('nose', p.waterDeep, 0, 4, 6.5, 4, 1, 1);
      for (const s of sides) {
        box('body', gold, s * 2, 5, -3, 2, 1, 2);
        box('body', p.hearthOrange, s * 4, 0, -5, 3, 1, 3);
        box('ears', p.hearthOrange, s * 5, 6, 0, 3, 3, 2);
        box('head', gold, s * 4, 6, 5, 4, 4, 3);
      }
      eyes(4, 6, 6.5);
      break;
    case 'bat':
      feet(p.duskViolet, 2);
      box('body', p.duskViolet, 0, 1, 0, 8, 7, 6);
      box('body', p.blossomLight, 0, 2, 3, 5, 4, 2);
      box('head', p.nightAmbient, 0, 6, 1, 10, 7, 7);
      for (const s of sides) {
        const wing = s < 0 ? 'wingL' : 'wingR';
        box(wing, ink, s * 7, 4, -1, 7, 5, 2);
        box(wing, p.duskViolet, s * 9, 7, -1, 6, 5, 2);
        box(wing, p.blossomPink, s * 10, 11, -1, 5, 1, 3);
        box(wing, p.duskViolet, s * 6, 3, 0, 2, 5, 2);
        box('ears', p.duskViolet, s * 4, 12, 1, 4, 4, 3);
        box('ears', pink, s * 4, 13, 2.5, 2, 3, 1);
        box('ears', ink, s * 5, 16, 1, 2, 2, 3);
        box('head', p.warmLantern, s * 3, 8, 4.5, 4, 4, 1);
      }
      box('nose', pink, 0, 7, 5, 3, 2, 2);
      eyes(3, 9, 5);
      break;
  }
  const y = id === 'gecko' ? 3 : 5;
  const z = id === 'gecko' ? 8 : 5;
  box('body', p.blossomLight, 1, y, z, 2, 2, 2, 1);
  box('body', p.mapleCrimson, 0, y - 1, z - 0.5, 7, 2, 2, 2);
  box('body', p.sunflowerGold, 0, y - 2, z + 1, 3, 3, 1, 3);
  box('body', p.fireflyGlow, 0, y, z + 2, 1, 1, 1, 3);
  return blocks;
}

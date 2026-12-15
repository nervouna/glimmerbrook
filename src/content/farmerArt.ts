import { HAIR, OUTFITS, SKIN, type Appearance } from './appearance';
import { PALETTE as p } from './palette';

export const FARMER_SCALE = 40;

export type Block = [
  color: typeof p[keyof typeof p],
  x: number, bottom: number, z: number,
  width: number, height: number, depth?: number,
];

export function coat({ outfit }: Appearance): Block[] {
  const [cloth, shade, scarf, trim] = OUTFITS[outfit];
  const blocks: Block[] = [
    [shade, 0, 13, 0, 16, 15, 10],
    [cloth, 0, 15, 0.5, 15, 14, 10],
    [trim, 0, 17, 5.6, 2, 10],
    [p.warmBark, 0, 15, 0, 17, 3, 12],
    [p.sunflowerGold, 0, 15, 6.1, 4, 3],
    [p.wetTilled, 0, 16, 6.2, 2, 1],
    [p.warmBark, 0, 16, -7, 14, 11, 5],
    [p.warmCedar, 0, 17, -9.6, 12, 8],
    [p.wetTilled, 0, 21, -9.7, 12, 1],
    [p.warmBark, 0, 19, -9.8, 4, 5],
    [p.sunflowerGold, 0, 20, -9.9, 2, 2],
    [p.sand, 0, 26, -7, 15, 3, 5.5],
    [p.creamPlaster, 0, 28, -9.85, 13, 1],
    [scarf, 0, 28, 0.5, 16, 3.5, 13],
    [scarf, -2, 26, 7.1, 8, 2],
    [scarf, -4, 23, 7.2, 3, 4],
    [trim, -4, 24, 7.3, 3, 1],
    [scarf, -6, 27, 7, 4, 4, 2],
  ];
  for (const side of [-1, 1]) {
    blocks.push(
      [p.warmBark, side * 5, 18, 5.9, 2, 10],
      [p.sunflowerGold, side * 5, 21, 6.1, 2, 2],
      [p.warmBark, side * 4, 26, -7, 2, 3.4, 6],
      [trim, side * 5, 14, 5.1, 4, 1],
    );
  }
  if (outfit === 'harvest') {
    blocks.push(
      [p.sunflowerGold, 2, 19, 6.3, 1, 6],
      [p.creamPlaster, 3, 22, 6.4, 1, 2],
      [p.creamPlaster, 1, 21, 6.4, 1, 2],
    );
  }
  return blocks;
}

export function sleeve({ skin, outfit }: Appearance): Block[] {
  const [cloth, shade, scarf, trim] = OUTFITS[outfit];
  const [tone, shadow] = SKIN[skin];
  return [
    [shade, 0, -7, 0, 5.5, 8, 6],
    [cloth, 0, -5, 0, 6, 6, 6.5],
    [trim, 0, -8, 0, 6.5, 3, 7],
    [scarf, 0, -7, 3.6, 5, 1],
    [shadow, 0, -11, 0, 4, 3, 4],
    [tone, 0, -12, 0.6, 4.5, 3.5, 5],
  ];
}

export const BOOT: Block[] = [
  [p.slate, 0, -9, 0, 6, 10, 6.5],
  [p.wetTilled, 0, -13.5, 1, 7, 5, 9],
  [p.warmBark, 0, -12, 1.5, 7.1, 3, 9],
  [p.warmCedar, 0, -9, 0, 7.5, 2, 8],
  [p.sand, -1, -11, 6.1, 3, 1],
  [p.goldenGrass, 0, -8.5, 4.1, 2, 1],
];

export function face(look: Appearance): Block[] {
  const [tone, shadow, blush] = SKIN[look.skin];
  const [root, hair, glint] = HAIR[look.tint];
  const blocks: Block[] = [
    [shadow, 0, 0, 0, 7, 2, 7],
    [shadow, 0, 1, 1, 12, 3, 12],
    [tone, 0, 2, 1, 16, 12, 14],
    [p.wetTilled, 0, 4, 8.2, 2, 1],
    [root, 0, 5, -5, 18, 9, 7],
    [hair, 0, 12, 0, 18, 3, 16],
  ];
  for (const side of [-1, 1]) {
    blocks.push(
      [shadow, side * 8, 5, 1, 3, 4, 4],
      [tone, side * 9, 6, 1, 1.8, 3, 3],
      [p.nightAmbient, side * 4, 6, 8.15, 2, 3],
      [p.snowHighlight, side * 4 - 0.5, 8, 8.3, 1, 1],
      [blush, side * 6, 5, 8.2, 2, 1],
      [root, side * 8, 8, 2, 2, 5, 9],
    );
  }
  if (look.hair === 'crop') {
    blocks.push(
      [hair, -3, 11, 8, 10, 3, 2],
      [hair, -1, 10, 8, 3, 2, 2.1],
      [hair, 6, 10, 7, 4, 4, 4.5],
      [glint, -5, 12, 9.15, 4, 1],
      [hair, 1, 6, -8, 12, 7, 3],
      [hair, -5, 4, -7, 4, 4, 4],
      [glint, -2, 10, -9.6, 5, 1],
    );
  } else if (look.hair === 'bob') {
    blocks.push(
      [hair, 0, 2, -6, 19, 11, 8],
      [hair, 0, 10, 8, 16, 4, 2],
      [glint, -3, 12, 9.2, 6, 1],
      [glint, 1, 9, -10.1, 12, 1],
    );
    for (const side of [-1, 1]) {
      blocks.push(
        [hair, side * 8.5, 3, 3, 3, 10, 12],
        [root, side * 9, 2, 3, 3.5, 2, 12.5],
        [glint, side * 8.5, 8, 9.2, 3, 1],
      );
    }
  } else if (look.hair === 'curls') {
    blocks.push([hair, 0, 10, 8, 5, 4, 4], [glint, -1, 12, 10.1, 2, 1]);
    for (const side of [-1, 1]) {
      blocks.push(
        [hair, side * 6, 11, 7, 6, 3, 5],
        [hair, side * 9, 7, 4, 5, 5, 9],
        [hair, side * 9, 4, -3, 6, 8, 8],
        [hair, side * 5, 3, -8, 8, 8, 5],
        [root, side * 8, 2, -6, 5, 4, 7],
        [glint, side * 9, 10, 8.6, 3, 1],
        [glint, side * 6, 8, -10.6, 3, 1],
      );
    }
  } else {
    blocks.push([hair, 0, 6, -8, 15, 7, 3]);
    for (const side of [-1, 1]) {
      blocks.push(
        [hair, side * 4.5, 11, 8, 7, 3, 2],
        [hair, side * 7, 9, 7, 3, 3, 4.5],
        [hair, side * 9, 5, -5, 4, 8, 7],
        [root, side * 10, 2, -7, 4, 4, 5],
        [hair, side * 10.5, -1, -8.5, 4, 4, 5],
        [p.sunflowerGold, side * 10.5, -2, -9, 4.5, 2, 5],
        [hair, side * 11, -5, -10.5, 4, 3.5, 4],
        [glint, side * 4, 12, 9.1, 3, 1],
        [glint, side * 10, 3, -9.6, 2, 1],
      );
    }
  }
  blocks.push(...headwear(look));
  return blocks;
}

function headwear({ hat, tint, hair }: Appearance): Block[] {
  const [root, locks, shine] = HAIR[tint];
  if (hat === 'bare' || hat === 'bloom') {
    const crown: Block[] = [
      [locks, 0, 14, -1, 16, 3, 14],
      [locks, -1, 16, -1, 12, 2, 11],
      [shine, -4, 17, 2, 4, 1.2, 4],
      [shine, -2, 16, 6.1, 6, 1],
    ];
    if (hair === 'crop') crown.push([locks, 3, 17, 0, 3, 3, 4]);
    if (hair === 'curls') {
      crown.push([locks, 5, 15, 4, 6, 4, 6], [root, -7, 14, -2, 5, 4, 7]);
    }
    if (hat === 'bare') return crown;
    crown.push([p.winterPine, 0, 13.5, -0.5, 20, 2.5, 18]);
    for (const side of [-1, 1]) {
      crown.push(
        [p.springGrassLight, side * 9, 15, 5, 4, 3, 4],
        [p.blossomPink, side * 7, 12, 9, 4, 6, 3],
        [p.blossomLight, side * 7, 13, 9, 6, 4, 3.5],
        [p.sunflowerGold, side * 7, 14, 10, 2, 2, 2.5],
        [p.blossomPink, side * 5, 13, -9, 5, 4, 3],
        [p.creamPlaster, side * 5, 14, -10.6, 2, 2],
      );
    }
    crown.push([p.creamPlaster, 0, 14, 9, 4, 4, 3], [p.autumnOchre, 0, 15, 10.6, 2, 2]);
    return crown;
  }
  if (hat === 'knit') {
    const cap: Block[] = [
      [p.waterDeep, 0, 12.5, -0.5, 22, 4, 20],
      [p.iceBlue, 0, 16, -1, 19, 3, 17],
      [p.waterMid, 0, 19, -2, 15, 2, 13],
      [p.waterDeep, 0, 21, -3, 9, 1, 8],
      [p.snowHighlight, -1, 22, -3, 5, 4, 5],
      [p.snowShadow, -1, 23, -3, 7, 2, 4],
    ];
    for (let x = -9; x <= 9; x += 3) {
      cap.push([p.iceBlue, x, 14, 9.6, 1, 2], [p.iceBlue, x, 14, -10.6, 1, 2]);
    }
    return cap;
  }
  if (hat === 'songbird') {
    const hood: Block[] = [
      [p.waterDeep, 0, 13, -1, 21, 4, 19],
      [p.waterMid, 0, 17, -1, 17, 3, 16],
      [p.waterShallow, -1, 20, -1, 12, 1, 12],
      [p.autumnOchre, 0, 13, 10, 5, 2, 5],
      [p.sunflowerGold, 0, 14, 10, 3, 2, 6],
    ];
    for (const side of [-1, 1]) {
      hood.push(
        [p.creamPlaster, side * 5, 14, 8.6, 4, 3],
        [p.nightAmbient, side * 5, 15, 8.7, 2, 2],
        [p.waterShallow, side * 10, 14, -3, 5, 5, 9],
        [p.iceBlue, side * 12, 17, -6, 4, 4, 7],
        [p.waterFoam, side * 13, 20, -8, 3, 3, 5],
        [p.creamPlaster, side * 4, 14, -10.6, 3, 1],
      );
    }
    return hood;
  }
  if (hat === 'ranger') {
    return [
      [p.springForestDeep, 0, 13.5, -1, 24, 2, 22],
      [p.winterPine, 0, 15.5, -2, 20, 3, 18],
      [p.summerEmerald, 0, 18.5, -3, 15, 3, 15],
      [p.winterPine, 0, 21.5, -6, 8, 2, 10],
      [p.warmBark, 0, 16, -2, 20.5, 2, 18.5],
      [p.sunflowerGold, 6, 15, 7.5, 4, 4, 2],
      [p.mapleCrimson, 8, 18, 6, 3, 5, 3],
      [p.hearthOrange, 10, 21, 5, 3, 5, 3],
      [p.warmLantern, 11, 24, 4, 2, 3, 3],
    ];
  }
  const straw: Block[] = [
    [p.warmCedar, 0, 13, -1, 24, 1, 25],
    [p.autumnOchre, 0, 14, -1, 28, 1, 23],
    [p.sunflowerGold, 0, 15, -1, 24, 1, 22],
    [p.waterDeep, 0, 16, -1, 19, 2.5, 18],
    [p.waterShallow, 0, 18, -1, 19, 1, 18],
    [p.waterMid, -6, 14, -11, 4, 5, 3],
    [p.waterFoam, -6, 14, -11, 4, 1, 3],
    [p.sand, 0, 18.5, -1, 18, 3.5, 17],
    [p.goldenGrass, 0, 22, -1, 15, 1, 14],
    [p.creamPlaster, 0, 23, -1, 11, 1, 10],
    [p.creamPlaster, -2, 24.1, 2, 6, 0, 1],
    [p.waterShallow, -6, 16, -10, 6, 3, 3],
    [p.creamPlaster, -6, 16, 8.2, 4, 3, 2],
    [p.autumnOchre, -6, 17, 9.3, 2, 1],
  ];
  for (const side of [-1, 1]) {
    straw.push(
      [p.autumnOchre, side * 13, 13, -1, 5, 1.9, 17],
      [p.sunflowerGold, side * 13, 14.9, -1, 4, 1, 16],
      [p.creamPlaster, side * 11, 16.1, 1, 1, 0, 4],
    );
    for (let x = -9; x <= 9; x += 3) {
      straw.push([p.creamPlaster, x, 14, -1 + side * 11.6, 1, 1]);
      straw.push([p.goldenGrass, x, 16.1, -1 + side * 10, 2, 0, 1]);
    }
  }
  return straw;
}

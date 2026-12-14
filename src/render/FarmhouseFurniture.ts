import { PALETTE as p } from '../content/palette';
import { InteriorArt } from './FarmhouseArt';
import { v3 } from './GeometryBuilder';
import { TEXELS_PER_TILE as px } from './PixelTextures';

function addRunner(art: InteriorArt) {
  art.patch(84, 0.15, 43, 44, 74, p.wetTilled);
  art.patch(85, 0.2, 44, 42, 72, p.roofTerracotta);
  for (const x of [87, 124]) {
    art.patch(x, 0.3, 44, 1, 72, p.sand);
    for (let z = 47; z < 116; z += 6) art.patch(x - 1, 0.4, z, 3, 2, p.autumnOchre);
  }
  for (const z of [45, 113]) art.patch(89, 0.3, z, 34, 2, p.goldenGrass);
  for (let x = 85; x < 127; x += 3) {
    art.patch(x, 0.15, 41, 2, 2, p.sand);
    art.patch(x, 0.15, 117, 2, 2, p.sand);
  }
  for (const center of [58, 80, 102]) {
    for (let row = -4; row <= 4; row++) {
      const half = 3 * (5 - Math.abs(row));
      const z = center + 2 * row - 1;
      art.patch(106 - half, 0.3, z, 2 * half, 2, p.sand);
      if (half > 3) art.patch(109 - half, 0.4, z, 2 * half - 6, 2, p.winterPine);
      if (half > 9) art.patch(115 - half, 0.5, z, 2 * half - 18, 2, p.goldenGrass);
    }
  }
}

function addBed(art: InteriorArt) {
  art.box(50, 3, 34, 28, 3, 28, p.warmBark);
  art.box(51, 6, 35, 26, 3, 26, p.sand);
  art.box(52, 5, 32, 24, 11, 3, p.warmCedar);
  art.box(54, 16, 32, 20, 2, 3, p.warmBark);
  art.box(52, 4, 61, 24, 4, 3, p.warmCedar);
  for (const x of [48, 76]) {
    for (const z of [32, 60]) {
      const h = z === 32 ? 18 : 9;
      art.box(x, 0, z, 4, h, 4, p.warmBark);
      art.box(x, h, z, 4, 1, 4, p.autumnOchre);
      art.box(x + 1, h + 1, z + 1, 2, 2, 2, p.warmCedar);
      art.box(x, h + 3, z, 4, 1, 4, p.dryTilled);
    }
  }
  for (const x of [53, 65]) {
    art.box(x, 9, 36, 11, 2, 7, p.creamPlaster);
    art.box(x + 1, 11, 37, 9, 1, 5, p.snowHighlight);
    art.patch(x + 2, 12.1, 37, 1, 5, p.blossomPink);
  }
  art.box(51, 9, 43, 26, 1, 17, p.roofTerracotta);
  art.box(51, 9, 60, 26, 2, 1, p.sand);
  art.box(58, 11, 60, 12, 1, 1, p.roofTerracotta);
  const seams = [[49, 7], [50, 10], [52, 11], [58, 12], [64, 12], [70, 12], [76, 11], [78, 10], [79, 7]] as const;
  const patches = [p.roofTerracotta, p.sand, p.waterDeep, p.autumnOchre, p.winterPine, p.creamPlaster];
  for (let i = 1; i < seams.length; i++) {
    const [x, y] = seams[i - 1]!;
    const [end, top] = seams[i]!;
    const length = Math.hypot(end - x, top - y);
    const normal = v3((y - top) / length, (end - x) / length, 0);
    for (let j = 0; j < 3; j++) {
      const z = 45 + j * 5;
      const color = patches[(i + j * 2) % patches.length]!;
      art.geometry.addQuad(
        v3(x / px, y / px, z / px), v3(end / px, top / px, z / px),
        v3(end / px, top / px, (z + 5) / px), v3(x / px, y / px, (z + 5) / px),
        normal, 0, 0, 1, 1, color,
      );
      if (i === 4 || i === 5) {
        art.patch(x + 2, 12.1, z + 1, 2, 3, p.blossomPink);
        art.patch(x + 1, 12.2, z + 2, 4, 1, p.mapleCrimson);
      }
    }
  }
  art.box(50, 10, 42, 28, 3, 4, p.creamPlaster);
  art.patch(50, 13.1, 45, 28, 1, p.mapleCrimson);
  art.box(49, 6, 45, 1, 1, 15, p.creamPlaster);
  art.box(78, 6, 45, 1, 1, 15, p.creamPlaster);
  art.box(52, 16, 32, 2, 3, 3, p.autumnOchre);
  art.box(52, 19, 32, 2, 4, 3, p.creamPlaster);
}

function addKitchen(art: InteriorArt) {
  art.box(16, 0, 16, 15, 2, 15, p.darkStone);
  art.box(17, 2, 17, 13, 10, 13, p.slate);
  art.box(19, 3, 30, 9, 7, 1, p.nightAmbient);
  art.box(19, 10, 30, 9, 1, 2, p.autumnOchre);
  art.box(16, 12, 16, 15, 1, 15, p.darkStone);
  art.box(17, 13, 17, 4, 19, 4, p.slate);
  for (const y of [16, 28]) art.box(16, y, 16, 6, 2, 6, p.warmBark);
  art.pot(24, 13, 25, 4, 5, 5, p.roofTerracotta);
  art.box(17, 16, 24, 14, 1, 2, p.warmBark);
  art.pot(24, 18, 25, 5, 4, 1, p.autumnOchre);
  art.pot(24, 19, 25, 4, 2, 1, p.hearthOrange);
  art.box(23, 20, 24, 2, 1, 2, p.wetTilled);
  art.box(31, 0, 17, 16, 12, 13, p.warmBark);
  art.box(31, 12, 16, 17, 2, 15, p.warmCedar);
  for (const x of [32, 40]) {
    art.box(x, 2, 30, 6, 9, 1, p.roofTerracotta);
    art.box(x + 2, 8, 31, 2, 1, 1, p.sunflowerGold);
  }
  art.pot(36, 14, 21, 2, 3, 4, p.waterMid);
  art.pot(36, 18, 21, 3, 2, 2, p.iceBlue);
  art.pot(36, 20, 21, 2, 2, 1, p.creamPlaster);
  art.pot(43, 14, 25, 2, 4, 3, p.winterPine);
  art.pot(43, 17, 25, 4, 4, 1, p.snowShadow);
  art.pot(43, 18, 25, 3, 3, 0.5, p.autumnOchre);
  art.patch(33, 14.1, 26, 6, 3, p.sand);
}

function addHearth(art: InteriorArt) {
  art.box(96, 0, 16, 32, 3, 16, p.slate);
  for (let row = 0; row < 5; row++) {
    const width = row % 2 === 0 ? 7 : 6;
    const depth = 12 + row % 3;
    const y = 3 + row * 3;
    art.box(96, y, 16, width, 3, depth, row % 2 ? p.darkStone : p.stone);
    art.box(128 - width, y, 16, width, 3, 26 - depth, row % 2 ? p.stone : p.darkStone);
  }
  art.box(96, 18, 16, 13, 3, 12, p.stone);
  art.box(115, 18, 16, 13, 3, 12, p.stone);
  art.box(109, 16, 16, 6, 5, 13, p.sand);
  art.box(96, 21, 16, 32, 2, 16, p.warmCedar);
  for (let row = 0; row < 4; row++) {
    const w = 12 - row * 2;
    const split = row % 2 === 0 ? 3 : -2;
    art.box(112 - w, 23 + row * 4, 16, w + split, 4, 8, p.stone);
    art.box(112 + split, 23 + row * 4, 16, w - split, 4, 8, p.darkStone);
  }
  art.box(104, 3, 21, 16, 1, 10, p.wetTilled);
  for (const x of [105, 110, 115]) {
    art.box(x, 4, 21, 4, 3, 9, p.warmBark);
    art.box(x + 1, 4, 30, 2, 3, 1, p.dryTilled);
  }
  art.box(106, 7, 22, 12, 2, 3, p.wetTilled);
  for (const [x, y] of [[118, 23], [122, 23], [120, 26]] as const) {
    art.box(x, y, 25, 4, 3, 6, p.warmBark);
    art.box(x + 1, y, 31, 2, 3, 1, p.sand);
  }
  art.pot(101, 23, 28, 3, 3, 1, p.autumnOchre);
  art.box(100, 24, 27, 2, 4, 2, p.creamPlaster);
}

function addDesk(art: InteriorArt) {
  for (const x of [147, 169]) {
    for (const z of [68, 88]) {
      art.box(x, 0, z, 4, 9, 4, p.warmBark);
      art.box(x - 1, 2, z - 1, 6, 1, 6, p.autumnOchre);
    }
  }
  art.box(147, 9, 68, 26, 3, 24, p.wetTilled);
  art.box(145, 12, 66, 30, 2, 28, p.warmCedar);
  art.box(148, 14, 72, 18, 1, 13, p.winterPine);
  art.box(149, 15, 73, 7, 1, 11, p.creamPlaster);
  art.box(157, 15, 73, 8, 1, 11, p.sand);
  art.patch(156, 15.1, 73, 1, 14, p.mapleCrimson);
  for (const z of [75, 77, 79, 81]) art.patch(150, 16.1, z, 4, 1, p.warmBark);
  art.patch(161, 16.1, 77, 1, 6, p.springLeafDark);
  art.patch(159, 16.1, 80, 2, 1, p.winterPine);
  art.patch(159, 16.2, 76, 5, 2, p.blossomPink);
  art.patch(160, 16.3, 75, 3, 4, p.mapleCrimson);
  art.patch(161, 16.4, 76, 1, 2, p.sunflowerGold);
  art.pot(170, 14, 80, 3, 2, 4, p.nightAmbient);
  art.box(170, 18, 80, 1, 5, 1, p.sand);
  art.box(171, 21, 80, 2, 5, 1, p.creamPlaster);
  art.patch(150, 14.1, 87, 9, 5, p.creamPlaster);
  art.patch(153, 14.2, 88, 2, 2, p.mapleCrimson);
  art.pot(170, 14, 70, 3, 3, 1, p.autumnOchre);
  art.box(169, 15, 69, 2, 6, 2, p.creamPlaster);
  art.box(168, 14, 88, 2, 7, 2, p.autumnOchre);
  art.box(166, 21, 88, 8, 1, 1, p.sunflowerGold);
  art.box(164, 20, 88, 2, 3, 1, p.roofTerracotta);
}

function addShelf(art: InteriorArt) {
  art.box(145, 0, 17, 30, 8, 12, p.warmBark);
  for (const x of [146, 160]) {
    art.box(x, 1, 29, 13, 6, 1, p.warmCedar);
    art.box(x + 5, 4, 30, 3, 1, 1, p.autumnOchre);
  }
  for (const x of [145, 172]) {
    art.box(x, 8, 17, 3, 18, 12, p.warmCedar);
    art.box(x, 26, 17, 3, 3, 13, p.warmBark);
  }
  art.box(148, 8, 17, 24, 7, 2, p.winterPine);
  art.box(148, 15, 17, 24, 2, 13, p.warmCedar);
  art.box(144, 29, 20, 32, 2, 8, p.warmBark);
  art.box(146, 31, 20, 28, 1, 8, p.warmCedar);
  for (const x of [149, 155, 161, 167]) {
    art.box(x, 17, 21, 4, 1, 6, p.sand);
    art.box(x, 15, 30, 4, 2, 1, p.goldenGrass);
  }
}

export function buildFurniture() {
  const art = new InteriorArt();
  addRunner(art);
  addBed(art);
  addKitchen(art);
  addHearth(art);
  addDesk(art);
  addShelf(art);
  return art.geometry.build();
}

export function buildTrophy(stage: number) {
  const art = new InteriorArt();
  art.box(-2, 0, -2, 4, 1, 4, p.warmBark);
  switch (stage) {
    case 1:
      art.box(-2, 1, -1, 1, 3, 2, p.stone);
      art.box(1, 1, -1, 1, 3, 2, p.stone);
      art.box(-2, 4, -1, 4, 1, 2, p.snowShadow);
      break;
    case 2:
      art.pot(0, 1, 0, 1, 2, 2, p.autumnOchre);
      art.pot(0, 3, 0, 2, 1, 3, p.sunflowerGold);
      break;
    case 3:
      art.box(-1, 1, -1, 2, 5, 2, p.autumnOchre);
      art.box(-2, 4, 1, 4, 1, 1, p.creamPlaster);
      art.box(0, 2, 1, 1, 5, 1, p.creamPlaster);
      break;
    case 4:
      art.box(-2, 1, -2, 4, 1, 4, p.sunflowerGold);
      art.box(-1, 2, -1, 2, 3, 2, p.fireflyGlow);
      art.box(-2, 5, -2, 4, 1, 4, p.autumnOchre);
      break;
  }
  return art.geometry.build();
}

export function buildCrown() {
  const art = new InteriorArt();
  art.box(-6, 0, -4, 12, 1, 8, p.mapleCrimson);
  art.box(-5, 1, -3, 10, 2, 6, p.sunflowerGold);
  art.box(-3, 3, -2, 6, 2, 4, p.roofTerracotta);
  for (const z of [-3, 2]) {
    for (const x of [-5, -1, 3]) {
      const height = x === -1 ? 4 : 3;
      art.box(x, 3, z, 2, height, 1, p.sunflowerGold);
      art.box(x, 3 + height, z, 2, 1, 1, p.fireflyGlow);
    }
  }
  return art.geometry.build();
}

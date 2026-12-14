import { PALETTE as p } from '../content/palette';
import { GeometryBuilder, v3 } from './GeometryBuilder';
import { ARCH_ATLAS_SPEC, ARCH_SLOTS, TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS, TEXELS_PER_TILE } from './PixelTextures';

const px = TEXELS_PER_TILE;

export class InteriorArt {
  readonly geometry = new GeometryBuilder();

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string) {
    this.geometry.addTiledBox(
      (x + w / 2) / px, (y + h / 2) / px, (z + d / 2) / px,
      w / px, h / px, d / px, ARCH_ATLAS_SPEC, ARCH_SLOTS.canvas, color,
    );
  }

  pot(x: number, y: number, z: number, bottom: number, top: number, h: number, color: string) {
    this.geometry.addOctagonPrism(
      x / px, y / px, (y + h) / px, z / px, bottom / px, top / px,
      ARCH_ATLAS_SPEC, ARCH_SLOTS.canvas, color,
    );
  }

  patch(x: number, y: number, z: number, w: number, d: number, color: string) {
    this.geometry.addQuad(
      v3(x / px, y / px, z / px), v3((x + w) / px, y / px, z / px),
      v3((x + w) / px, y / px, (z + d) / px), v3(x / px, y / px, (z + d) / px),
      v3(0, 1, 0), 0, 0, 1, 1, color,
    );
  }
}

export function buildFloor(width: number, depth: number) {
  const floor = new GeometryBuilder();
  floor.addTiledBox(
    width / 2, -0.5 / px, depth / 2, width, 1 / px, depth,
    TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.wood,
  );
  floor.addTiledBox(
    width / 2, -7 / px, depth / 2, width - 0.25, 6 / px, depth - 0.25,
    TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.wood, '#342938', { bottom: true },
  );
  return floor.build();
}

export function buildCutaway() {
  const art = new InteriorArt();
  art.box(1, -4, 1, 190, 3, 158, p.warmBark);
  art.box(1, -8, 1, 190, 2, 158, p.dryTilled);
  for (const x of [0, 176]) {
    art.box(x, 0, 16, 16, 2, 144, p.wetTilled);
    art.box(x + 1, 2, 16, 14, 5, 144, p.sand);
    art.box(x, 7, 16, 16, 2, 144, p.warmCedar);
    for (const z of [16, 48, 80, 112, 144]) {
      art.box(x, 2, z, 16, 5, 3, p.warmBark);
      art.box(x, -5, z, 16, 4, 4, p.dryTilled);
    }
  }
  for (const [x, z, w] of [[0, 0, 192], [16, 144, 64], [112, 144, 64]] as const) {
    art.box(x, 0, z, w, 2, 16, p.wetTilled);
    art.box(x, 2, z + 1, w, 5, 14, p.sand);
    art.box(x, 7, z, w, 2, 16, p.warmCedar);
    for (let i = x + 14; i < x + w; i += 32) {
      art.box(i, 2, z, 3, 5, 16, p.warmBark);
      art.box(i, -5, z, 4, 4, 16, p.dryTilled);
    }
  }
  for (const x of [75, 112]) {
    art.box(x, 9, 144, 5, 2, 16, p.warmBark);
    art.box(x + 1, 11, 145, 3, 1, 14, p.autumnOchre);
  }
  art.patch(80, 0.2, 144, 32, 16, p.stone);
  art.patch(82, 0.3, 145, 28, 11, p.winterPine);
  for (const x of [84, 106]) art.patch(x, 0.45, 145, 2, 11, p.sand);
  for (let x = 89; x <= 101; x += 6) {
    art.patch(x, 0.45, 149, 2, 4, p.goldenGrass);
  }
  return art.geometry.build();
}

export function buildNorthWall() {
  const art = new InteriorArt();
  art.box(1, 9, 2, 190, 25, 11, p.creamPlaster);
  art.box(0, 9, 13, 192, 2, 2, p.warmBark);
  art.box(0, 34, 0, 192, 3, 16, p.warmBark);
  art.box(1, 37, 1, 190, 1, 14, p.warmCedar);
  for (const x of [1, 45, 90, 130, 174, 187]) {
    art.box(x, 9, 13, 4, 21, 3, p.warmCedar);
    art.box(x - 1, 30, 12, 6, 4, 3, p.warmBark);
    art.box(x + 1, 31, 15, 2, 2, 1, p.sand);
  }
  art.box(97, 9, 13, 30, 22, 3, p.darkStone);
  art.box(103, 9, 16, 18, 7, 5, '#221a24');
  art.box(22, 30, 13, 21, 2, 3, p.autumnOchre);
  for (const x of [26, 32, 39]) {
    const bottom = x === 32 ? 21 : 23;
    art.box(x, bottom, 14, 1, 30 - bottom, 1, p.goldenGrass);
    art.box(x - 1, bottom, 13, 3, 4, 2, p.winterPine);
    art.box(x - 2, bottom - 1, 14, 2, 3, 2, p.springLeafDark);
    art.box(x + 1, bottom - 2, 14, 1, 3, 2, p.springGrassMid);
    art.box(x - 1, bottom + 4, 14, 3, 1, 2, p.autumnOchre);
  }
  return art.geometry.build();
}

export function buildWestWall() {
  const art = new InteriorArt();
  for (const [z, depth] of [[16, 64], [112, 48]] as const) {
    art.box(2, 9, z, 11, 25, depth, p.creamPlaster);
    art.box(13, 9, z, 2, 2, depth, p.warmBark);
  }
  art.box(0, 34, 16, 16, 3, 144, p.warmBark);
  art.box(1, 37, 16, 14, 1, 143, p.warmCedar);
  for (const z of [17, 50, 76, 112, 151]) {
    art.box(13, 9, z, 3, 21, 4, p.warmCedar);
    art.box(12, 30, z - 1, 4, 4, 6, p.warmBark);
  }
  art.box(2, 9, 80, 11, 4, 32, p.sand);
  art.box(2, 13, 80, 14, 2, 32, p.warmCedar);
  art.box(2, 32, 80, 14, 2, 32, p.warmBark);
  art.box(11, 15, 95, 3, 17, 2, p.warmBark);
  art.box(11, 23, 80, 3, 1, 32, p.warmBark);
  for (const z of [64, 116]) {
    art.box(13, 14, z, 2, 18, 12, p.winterPine);
    for (const y of [16, 28]) art.box(15, y, z, 1, 2, 12, p.springLeafDark);
    art.box(15, 21, z + 5, 1, 3, 2, p.autumnOchre);
  }
  return art.geometry.build();
}

export function buildWindow() {
  const art = new InteriorArt();
  art.box(10, 15, 80, 1, 17, 32, p.snowHighlight);
  return art.geometry.build();
}

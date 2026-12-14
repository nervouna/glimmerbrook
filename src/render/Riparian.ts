import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import { PORCH_HEIGHT } from '../game/collision';
import { getTile } from '../sim/grid';
import type { ZoneLayoutProp, ZoneState } from '../sim/state';
import { GeometryBuilder, v3 } from './GeometryBuilder';
import type { SharedLightingUniforms } from './LightingController';
import { makeToonMaterial } from './MeshFactory';
import {
  ARCH_ATLAS_SPEC as arch, ARCH_SLOTS as wood, FOLIAGE_ATLAS_SPEC as foliage, FOLIAGE_SLOTS as leaves,
  type SeasonalTextureBundle, computeAtlasUVRect,
} from './PixelTextures';
import { addFlowerSpray } from './ValleyPlantings';
import { LAYER_OPAQUE, assignRenderLayers } from './layers';

export function riparianFoliage(
  name: string,
  builder: GeometryBuilder,
  bundle: SeasonalTextureBundle,
  shared: SharedLightingUniforms,
) {
  const material = makeToonMaterial(shared, bundle.foliageAtlas, foliage, {
    windAmp: 0.04,
    windFreq: 1.75,
    useWindAttribute: true,
    occlusionCutout: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(builder.build(), material);
  mesh.name = name;
  mesh.receiveShadow = true;
  assignRenderLayers(mesh, [LAYER_OPAQUE]);
  return mesh;
}

function addWillow(b: GeometryBuilder, plants: GeometryBuilder, snow: GeometryBuilder) {
  const x = 18.625;
  const z = 5.5;
  for (const [dx, dy, dz, width, height] of [
    [0, 0, 0, 11, 20], [1, 11, 0, 8, 12], [4, 19, 1, 7, 10], [8, 25, 1, 6, 9],
    [14, 28, 2, 7, 5], [20, 30, 2, 7, 5], [26, 33, 1, 7, 4],
    [6, 29, -3, 5, 8], [5, 35, -6, 5, 9], [4, 39, -10, 5, 6],
    [6, 23, 5, 5, 6], [8, 26, 9, 5, 8], [10, 31, 12, 5, 6],
  ] as const) {
    b.addTiledBox(x + dx / 16, dy / 16, z + dz / 16, width / 16, height / 16, width / 16, arch, wood.treeBark);
  }
  for (const [dx, dz] of [[-4, 4], [4, -5], [6, 3]] as const) {
    b.addHexPrism(x + dx / 16, -0.4, 0.32, z + dz / 16, 0.31, 0.08, arch, wood.treeBark, 0xffffff, { capTop: true });
  }

  const uv = computeAtlasUVRect(foliage, leaves.leafCanopy, 0, 0, 3, 20);
  for (const [dx, dy, dz, radius] of [
    [6, 42, -10, 12], [13, 46, -2, 14], [4, 39, 2, 10], [11, 35, 13, 12],
    [22, 39, 5, 13], [23, 36, -9, 10], [31, 34, 1, 9],
  ] as const) {
    const cx = x + dx / 16;
    const cy = dy / 16;
    const cz = z + dz / 16;
    const r = radius / 16;
    plants.addVoxelPuff(cx, cy, cz, r, r * 0.65, foliage, leaves.leafCanopy, 0xffffff, cy - 0.5);
    snow.addHexPrism(cx, cy + r * 0.42, cy + r * 0.72, cz, r * 0.74, r * 0.5, arch, wood.canvas,
      PALETTE.snowHighlight, { capTop: true });
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + dx;
      const sx = Math.sin(a);
      const sz = Math.cos(a);
      const bx = cx + sx * r * 0.88;
      const bz = cz + sz * r * 0.88;
      const tip = cy - (10 + (i * 7 + dy) % 19) / 16;
      const width = (2 + i % 2) / 16;
      plants.addQuad(
        v3(bx - sz * width, cy, bz + sx * width), v3(bx + sz * width, cy, bz - sx * width),
        v3(bx + sx * 0.125 + sz / 16, tip, bz + sz * 0.125 - sx / 16),
        v3(bx + sx * 0.125 - sz / 16, tip, bz + sz * 0.125 + sx / 16),
        v3(sx, 0.3, sz), uv.u0, uv.v0, uv.u1, uv.v1, 0xffffff, 0, 0, 1.5, 1.5,
      );
      if (i % 2 === 0) {
        plants.addTiledBox(bx + sx * 0.125, tip, bz + sz * 0.125, 0.125, 0.25, 0.125,
          foliage, leaves.grassTuft, 0xffffff, { windBaseY: tip - 1.5 });
      }
    }
  }
}

export function addRiverMargins(zone: ZoneState, b: GeometryBuilder, snow: GeometryBuilder) {
  const plants = new GeometryBuilder();
  const reeds = [];
  const uv = computeAtlasUVRect(foliage, leaves.grassTuft, 0, 0, 2, 6);
  for (const [row, inward] of [
    [3, 1], [4, 1], [6, 1], [7, 1], [7, -1], [8, -1], [9, -1],
    [10, 1], [15, 1], [16, 1], [16, -1], [20, -1], [21, -1], [22, 1],
  ] as const) {
    let edge = inward === 1 ? 0 : zone.width - 1;
    while (edge >= 0 && edge < zone.width && getTile(zone, edge, row)?.ground !== 'water') {
      edge += inward;
    }
    if (edge < 0 || edge >= zone.width) continue;
    const x = edge + 0.5 - inward / 8;
    const z = row + 0.5;
    const top = (row % 3) / 16;
    b.addHexPrism(x, -0.45, top, z, 0.375, 0.25, arch, wood.bridgeStone, 0xffffff, { capTop: true });
    b.addHexPrism(x + inward * 0.44, -0.56, -0.14, z + 0.1875, 0.25, 0.1875, arch, wood.dressedStone,
      PALETTE.snowShadow, { capTop: true });
    if (row % 3 !== 0) addFlowerSpray(plants, x, top, z, 0.875);
    for (let i = -2; i <= 2; i++) {
      const bx = x + inward * 0.125;
      const bz = z - 0.25;
      const tx = bx + i / 8;
      const ty = (6 - Math.abs(i)) / 16;
      const tz = bz + ((i * row) % 3) / 16;
      plants.addQuad(v3(bx - 0.0625, -0.2, bz), v3(bx + 0.0625, -0.2, bz),
        v3(tx + 0.03125, ty, tz), v3(tx - 0.03125, ty, tz),
        v3(0, 0.6, 1), uv.u0, uv.v1, uv.u1, uv.v0, 0xffffff, 0, 0, 0.8, 0.8);
    }
    for (const offset of [-0.25, 0.25]) {
      reeds.push({ x: x + inward * 0.3125, y: -0.2, z: z + offset, scale: 0.85 + offset, rot: row + offset });
    }
  }
  addWillow(b, plants, snow);
  return { plants, reeds };
}

export function addDock(b: GeometryBuilder, pier: Pick<ZoneLayoutProp, 'x' | 'y' | 'width' | 'height'>) {
  const z = pier.y + pier.height / 2;
  const y = PORCH_HEIGHT;
  const count = pier.width * 4;
  for (let i = 0; i < count; i++) {
    const x = pier.x + (i + 0.5) / 4;
    const depth = pier.height - (1 + i % 3) / 32;
    b.addTiledBox(x, y - 0.0625, z, 0.23, 0.125, depth, arch, wood.cedarPlanks,
      i % 4 === 0 ? PALETTE.sand : 0xffffff, { texelOffsetY: (i % 4) * 6 });
    if (i % 3 === 1) {
      b.addTiledBox(x, y, z + (i % 5 - 2) / 8, 0.0625, 0.016, (4 + i % 5) / 16, arch, wood.canvas, PALETTE.sand);
    }
    for (const side of [-1, 1]) {
      b.addTiledBox(x, y, z + side * 0.75, 0.0625, 0.02, 0.0625, arch, wood.canvas, PALETTE.slate);
    }
  }
  for (const side of [-1, 1]) {
    const edge = z + side * (pier.height / 2 - 0.15625);
    b.addTiledBox(pier.x + pier.width / 2, y - 0.1875, edge, pier.width, 0.1875, 0.1875, arch, wood.treeBark);
    for (const offset of [0.25, 1.875, 3.5, pier.width - 0.25]) {
      const px = pier.x + offset;
      b.addOctagonPrism(px, -1.125, y + 0.25, edge, 0.15625, 0.125, arch, wood.treeBark, 0xffffff, { capTop: true });
      b.addOctagonPrism(px, y + 0.125, y + 0.1875, edge, 0.15625, 0.15625, arch, wood.canvas, PALETTE.sand, { capTop: true });
    }
  }
  const cx = pier.x + pier.width - 1.125;
  const cz = pier.y + 0.21875;
  for (const r of [0.15625, 0.09375]) {
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      b.addTiledBox(cx + Math.sin(a) * r, y + 0.04, cz + Math.cos(a) * r, 0.0875, 0.0625, 0.0875,
        arch, wood.canvas, i % 2 ? PALETTE.sand : PALETTE.creamPlaster);
    }
  }
  const box = pier.x + 2.9375;
  b.addTiledBox(box, y + 0.09375, cz, 0.5, 0.1875, 0.3125, arch, wood.slateTrim);
  b.addTiledBox(box, y + 0.1875, cz, 0.4375, 0.0625, 0.25, arch, wood.canvas, PALETTE.sand);
  for (const dx of [-0.125, 0, 0.125]) {
    b.addTiledBox(box + dx, y + 0.25, cz, 0.0625, 0.0625, 0.1875, arch, wood.canvas);
    b.addTiledBox(box + dx, y + 0.25, cz + 0.0625, 0.0625, 0.07, 0.075, arch, wood.canvas, PALETTE.mapleCrimson);
  }
}

export function addEasel(b: GeometryBuilder, prop: Pick<ZoneLayoutProp, 'x' | 'y'>) {
  const x = prop.x + 0.625;
  const z = prop.y + 0.5625;
  for (const side of [-1, 1]) {
    b.addTiledBox(x + side * 0.375, 0.625, z, 0.125, 1.25, 0.125, arch, wood.cedarPlanks);
  }
  b.addTiledBox(x, 0.8125, z - 0.1875, 0.125, 1.625, 0.125, arch, wood.treeBark);
  b.addTiledBox(x, 0.625, z, 1.125, 0.125, 0.375, arch, wood.cedarPlanks);
  b.addTiledBox(x, 1.0625, z, 1, 0.75, 0.125, arch, wood.canvas);
  const paint: Record<string, string> = {
    s: PALETTE.iceBlue, o: PALETTE.sunflowerGold, f: PALETTE.winterPine, m: PALETTE.duskViolet,
    r: PALETTE.waterMid, w: PALETTE.waterFoam, g: PALETTE.springGrassMid,
  };
  const landscape = [
    'ssssssssssssss', 'sssssssssoosss', 'ssfssmsssoooss', 'sfffmmmssmooss', 'ssfmmsmmmmmmss',
    'sfffmmmmmmmmmm', 'ggfgggrrrrrggg', 'ggggrrrrwwrrgg', 'ggrrrrrrrwwrrr', 'grrrwrrrrrrrrr',
  ];
  for (const [row, line] of landscape.entries()) {
    let start = 0;
    while (start < line.length) {
      const color = line[start]!;
      let end = start + 1;
      while (line[end] === color) end++;
      b.addTiledFace(v3(x + (start - 7) / 16, 1.375 - row / 16, z + 0.07),
        v3(1, 0, 0), v3(0, -1, 0), (end - start) / 16, 1 / 16, v3(0, 0, 1), arch, wood.canvas, paint[color]);
      start = end;
    }
  }
  const kit = prop.x + 1.5625;
  b.addTiledBox(kit, 0.25, z, 0.6875, 0.5, 0.5, arch, wood.cedarPlanks);
  b.addTiledBox(kit, 0.5625, z - 0.1875, 0.6875, 0.25, 0.0625, arch, wood.treeBark);
  b.addTiledBox(kit, 0.53125, z + 0.0625, 0.625, 0.0625, 0.25, arch, wood.canvas);
  for (const [i, color] of Object.values(paint).entries()) {
    b.addTiledBox(kit + (i % 4 - 1.5) / 8, 0.59375, z + Math.floor(i / 4) / 8, 0.09375, 0.0625, 0.09375,
      arch, wood.canvas, color);
  }
  b.addTiledBox(kit, 0.875, z - 0.1875, 0.25, 0.375, 0.1875, arch, wood.canvas, PALETTE.waterMid);
  for (const i of [-1, 0, 1]) {
    const h = 1.25 + i / 16;
    b.addTiledBox(kit + i / 16, h - 0.125, z - 0.1875, 0.0625, 0.25, 0.0625, arch, wood.cedarPlanks);
    b.addTiledBox(kit + i / 16, h, z - 0.1875, 0.0625, 0.125, 0.0625, arch, wood.canvas, PALETTE.warmBark);
  }
}

import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import { ELEVATION_HEIGHT } from '../game/collision';
import type { ZoneLayoutProp } from '../sim/state';
import { GeometryBuilder, VALLEY_SKIRT_MARGIN, v3 } from './GeometryBuilder';
import type { SharedLightingUniforms } from './LightingController';
import {
  ARCH_ATLAS_SPEC as arch, ARCH_SLOTS as stone, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS,
  FOLIAGE_ATLAS_SPEC as foliage, FOLIAGE_SLOTS as leaves, computeAtlasUVRect,
} from './PixelTextures';
import { PixelToonMaterial } from './PixelToonMaterial';
import { ScatteredInstances } from './ScatteredInstances';
import { addTrailingVine } from './ValleyPlantings';
import { LAYER_FX, assignRenderLayers } from './layers';

const shelf = 2 * ELEVATION_HEIGHT;

const eastShelf = [
  'mmm...mmmmmm..mmmmmm',
  'mm...mmmmmmm...mmmmm',
  'mm..mmmpppmmm....mmm',
  'mm.mmmpppppmmmm..mmm',
  '.mmmmpppppmmmmm...mm',
  '..mmmmppmm...mmm...m',
  '...mmmmmmm...mmmmm..',
  'm..mmmmmmm..mppmmmm.',
  'mm...mmmmmm.mpppmmmm',
  'mmm..mmmmm..mmpppmmm',
  '.mmm...mmmm...mmm..m',
  '..mmm..mmmm....m...m',
  '....mmmmmm..mmmm..mm',
  '.....mmmm..mmppmmmmm',
  '......mm...mpppmm..m',
];

function shelfCover(x: number, z: number) {
  return eastShelf[z + VALLEY_SKIRT_MARGIN]?.[x - 25];
}

export function headwaterGround(x: number, z: number) {
  const cover = shelfCover(x, z);
  return cover === 'm' || cover === 'p' ? 'grass' : 'stone';
}

export function allowsHeadwaterPine(x: number, z: number) {
  return shelfCover(x, z) === 'p';
}

function addShelfWoods(b: GeometryBuilder, plants: GeometryBuilder) {
  for (const [x, z, scale, lean] of [
    [30.125, -13.5, 1, -1], [31.625, -13.125, 0.75, 1],
    [27.5, -9.75, 1.125, 1], [28.875, -9.125, 0.6875, -1],
    [38.75, -11.5, 0.9375, 1], [40.25, -10.625, 0.6875, 1],
    [33.875, -3.5, 1.0625, -1], [32.25, -2.625, 0.8125, 1],
    [42.625, -6.5, 0.875, -1],
  ] as const) {
    const y = shelf + scale * 1.625;
    b.addHexPrism(x, shelf - 0.125, y, z, scale * 0.25, scale * 0.125, arch, stone.treeBark);
    const crown = scale > 0.875 ? leaves.accentCanopy : leaves.leafCanopy;
    const spread = lean * scale;
    plants.addVoxelPuff(x, y, z, scale, scale * 0.8125, foliage, crown, 0xffffff, shelf);
    plants.addVoxelPuff(x + spread * 0.625, y + scale * 0.4375, z - 0.25,
      scale * 0.75, scale * 0.6875, foliage, crown, 0xffffff, shelf);
    if (scale < 0.875) continue;
    plants.addVoxelPuff(x - spread * 0.5625, y - scale * 0.1875, z + 0.375,
      scale * 0.625, scale * 0.5, foliage, leaves.leafCanopy, 0xffffff, shelf);
  }
}

function addFern(b: GeometryBuilder, x: number, y: number, z: number) {
  const uv = computeAtlasUVRect(foliage, leaves.grassTuft, 0, 0, 3, 6);
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.4 + z;
    const dx = Math.sin(angle);
    const dz = Math.cos(angle);
    const reach = (4 + i % 3) / 16;
    const h = (5 - i % 3) / 16;
    const leaf = (t: number, height: number, side: number) =>
      v3(x + dx * reach * t + dz * side, y + height, z + dz * reach * t - dx * side);
    const left = leaf(0.6, h, -0.09375);
    const right = leaf(0.6, h, 0.09375);
    b.addQuad(leaf(0, -0.0625, -0.03), leaf(0, -0.0625, 0.03), right, left,
      v3(-dx, 1, -dz), uv.u0, uv.v1, uv.u1, uv.v0, 0xffffff, 0, 0, 0.5, 0.5);
    b.addQuad(left, right, leaf(1, h - 0.125, 0.03), leaf(1, h - 0.125, -0.03),
      v3(dx, 1, dz), uv.u0, uv.v1, uv.u1, uv.v0, 0xffffff, 0.5, 0.5, 1, 1);
  }
}

export function addPoolReeds(plants: GeometryBuilder) {
  const uv = computeAtlasUVRect(foliage, leaves.grassTuft, 0, 0, 2, 14);
  for (const [x, z] of [[20.5, 11.2], [21.4, 12.6], [26.2, 12.2], [26.6, 9.8]] as const) {
    for (const side of [-1, 0, 1]) {
      const tip = x + side * 0.15625;
      const height = 0.375 + side / 16;
      const depth = z - side * 0.09375;
      plants.addQuad(v3(x - 0.0625, -0.75, z), v3(x + 0.0625, -0.75, z),
        v3(tip + 0.03125, height, depth), v3(tip - 0.03125, height, depth),
        v3(0, 0.25, 1), uv.u0, uv.v1, uv.u1, uv.v0, 0xffffff, 0, 0, 1, 1);
      if (side !== -1) {
        plants.addTiledBox(tip, height, depth, 0.0625, 0.1875, 0.0625, foliage, leaves.grassTuft,
          PALETTE.warmBark, { windBaseY: height - 1 });
      }
    }
  }
}

export function addHeadwaters(b: GeometryBuilder, snow: GeometryBuilder) {
  const plants = new GeometryBuilder();
  addShelfWoods(b, plants);
  for (const [x, z, radius, height] of [
    [28.125, -13.375, 1.25, 0.9375], [28.875, -12.4375, 0.625, 0.4375],
    [37.5, -13.75, 0.9375, 0.625], [36.625, -13.25, 0.5, 0.3125],
    [35.625, -9.375, 1.125, 1.25], [36.5, -8.5625, 0.8125, 0.6875],
    [26.875, -6.625, 0.75, 0.625], [27.5625, -6.375, 0.4375, 0.3125],
    [36.75, -4.3125, 1, 0.8125], [37.625, -4.25, 0.5625, 0.4375],
    [42.625, -3.375, 1.125, 0.6875],
    [22.75, -2.5, 0.81, 2.125], [25.75, -2.125, 0.875, 1.625],
    [27.125, -1.625, 1.5, 2.5], [28.5, -1.5, 1.25, 1.5], [29.25, -2.5, 1.5, 2.875],
    [31.5, 0.75, 1.625, 1.75], [31.125, 2.25, 1.25, 1.125], [30.75, 3.375, 0.75, 0.75],
    [23.25, 2.25, 0.25, 0.75], [23.25, 2.8125, 0.25, 0.4375],
    [24.6875, 4, 0.3125, 0.5], [24.75, 4.5, 0.25, 0.3125],
    [23.1875, 6.5625, 0.1875, 0.3125], [24.8125, 6.375, 0.1875, 0.25],
  ] as const) {
    const top = shelf + height;
    const base = x > 30 && z > 0 ? -0.5 : shelf - 0.625;
    const ledge = shelf + height * 0.56;
    b.addHexPrism(x, base, ledge, z, radius, radius * 0.85, arch, stone.dressedStone, PALETTE.snowShadow, { capTop: true });
    b.addHexPrism(x, ledge, top, z - radius / 8, radius * 0.81, radius * 0.56, arch, stone.bridgeStone, 0xffffff, { capTop: true });
    plants.addHexPrism(x, top - 0.0625, top + 0.0625, z - radius / 8, radius * 0.62, radius * 0.5,
      foliage, leaves.leafCanopy, 0xffffff, { capTop: true });
    snow.addHexPrism(x, top + 0.05, top + 0.125, z - radius / 8, radius * 0.56, radius * 0.4,
      arch, stone.canvas, PALETTE.snowHighlight, { capTop: true });
    if (radius > 0.5) addFern(plants, x, top, z);
  }

  for (const [x, z, radius] of [[27.875, -0.6875, 0.625], [24.625, 1.5, 0.375]] as const) {
    for (const side of [-1, 1]) {
      const cx = x + side * radius * 0.5;
      const top = shelf + radius * (side === 1 ? 1.25 : 1.75);
      b.addHexPrism(cx, shelf - 0.625, top, z, radius * 0.5625, radius * 0.4375,
        arch, stone.bridgeStone, 0xffffff, { capTop: true });
      plants.addTiledBox(cx, top, z, radius / 2, 0.0625, radius / 2, foliage, leaves.leafCanopy);
    }
  }

  const ruinZ = -0.625;
  for (const side of [-1, 1]) {
    const x = 24 + side * 1.375;
    for (let i = 0; i < 5; i++) {
      b.addTiledBox(x, shelf + i * 0.3125 + 0.125, ruinZ, i % 2 ? 0.5625 : 0.625, 0.3125, 0.75,
        arch, stone.bridgeStone);
    }
    for (let i = 0; i < 3; i++) {
      b.addTiledBox(x - side * (i + 1) * 0.1875, shelf + 1.375 + i * 0.1875, ruinZ, 0.75, 0.25, 0.8125,
        arch, stone.dressedStone);
    }
    addTrailingVine(plants, x, shelf + 1.9375, ruinZ + 0.4375, side);
  }
  b.addTiledBox(24, shelf + 1.9375, ruinZ, 3.6875, 0.25, 0.875, arch, stone.bridgeStone);
  b.addTiledBox(24, shelf + 1.75, ruinZ, 0.5, 0.5625, 0.9375, arch, stone.dressedStone);
  b.addTiledBox(24, shelf + 1.75, ruinZ + 0.5, 0.1875, 0.25, 0.0625, arch, stone.canvas, PALETTE.sand);
  for (const [x, length] of [[22.9375, 1.5], [24.1875, 0.75], [25.5, 0.5]] as const) {
    b.addTiledBox(x, shelf + 2.1875, ruinZ + 0.25, length, 0.25, 0.25, arch, stone.bridgeStone);
    snow.addTiledBox(x, shelf + 2.34375, ruinZ + 0.25, length, 0.0625, 0.25, arch, stone.canvas, PALETTE.snowHighlight);
  }

  for (const [x, z, width] of [
    [25.875, 0.75, 0.75], [26.375, 1.125, 1.125], [26.75, 1.5, 1],
    [26.875, 1.875, 0.875], [27, 2.25, 1.125], [26.875, 3, 0.6875], [27.125, 3.375, 0.875],
  ] as const) {
    b.addTiledFace(v3(x - width / 2, shelf + 0.015625, z), v3(1, 0, 0), v3(0, 0, 1),
      width, 0.3125, v3(0, 1, 0), arch, stone.bridgeStone, PALETTE.snowShadow);
  }

  for (const [x, z, width] of [
    [22.5625, 1.5, 0.625], [22.625, 3.1875, 0.625], [22.625, 5.75, 0.625],
    [25.5, 1.25, 0.875], [26.25, 1.75, 1.375], [25.625, 3.875, 0.9375], [25.5, 5.625, 0.875],
    [27.8125, 2.5, 1.3125], [28.6875, 3.5, 1.375], [28, 5.125, 1.5], [27.5, 5.875, 0.875],
  ] as const) {
    plants.addTiledBox(x, shelf, z, width, 0.0625, 0.625, foliage, leaves.leafCanopy);
    plants.addTiledBox(x - 0.125, shelf, z + 0.375, width * 0.625, 0.09375, 0.375, foliage, leaves.grassTuft);
    addFern(plants, x, shelf + 0.03125, z);
  }
  return plants;
}

export function addLanternShrine(b: GeometryBuilder, glass: GeometryBuilder, snow: GeometryBuilder, prop: Pick<ZoneLayoutProp, 'x' | 'y' | 'width' | 'height'>) {
  const x = prop.x + prop.width / 2;
  const z = prop.y + prop.height / 2;
  const y = ELEVATION_HEIGHT;
  const light = (dx: number, dy: number, dz: number, width: number, height: number, depth: number, tint: string) =>
    glass.addTiledBox(x + dx, y + dy, z + dz, width, height, depth, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, tint);
  b.addOctagonPrism(x, y, y + 0.25, z, 1, 0.9375, arch, stone.bridgeStone, 0xffffff, { capTop: true });
  b.addOctagonPrism(x, y + 0.25, y + 0.375, z, 0.8125, 0.875, arch, stone.slateTrim, 0xffffff, { capTop: true });
  b.addOctagonPrism(x, y + 0.375, y + 0.5625, z, 0.3125, 0.4375, arch, stone.dressedStone, 0xffffff, { capTop: true });
  light(0, 0.9375, 0, 0.625, 0.75, 0.625, PALETTE.warmLantern);
  for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
    const px = x + dx * 0.6875;
    const pz = z + dz * 0.6875;
    b.addTiledBox(px, y + 0.875, pz, 0.1875, 1.125, 0.1875, arch, stone.dressedStone);
    for (const h of [0.4375, 1.3125]) {
      b.addTiledBox(px, y + h, pz, 0.3125, 0.125, 0.3125, arch, stone.slateTrim);
      b.addTiledBox(px, y + h + 0.09375, pz, 0.25, 0.0625, 0.25, arch, stone.canvas, PALETTE.sand);
    }
    for (const [h, size] of [[0.75, 0.0625], [0.875, 0.1875], [1, 0.0625]] as const) {
      b.addTiledBox(px + dx * 0.09375, y + h, pz + dz * 0.09375, size, 0.125, size, arch, stone.slateTrim);
    }
    light(dx * 0.875, 0.875, dz * 0.875, 0.09375, 0.125, 0.09375, PALETTE.sunflowerGold);
    const cornerX = (dx - dz) * 0.6875;
    const cornerZ = (dx + dz) * 0.6875;
    b.addTiledBox(x + cornerX, y + 1.5625, z + cornerZ, 0.3125, 0.1875, 0.3125, arch, stone.slateTrim);
    b.addTiledBox(x + cornerX, y + 1.75, z + cornerZ, 0.1875, 0.1875, 0.1875, arch, stone.canvas, PALETTE.sand);
    light(cornerX, 1.375, cornerZ, 0.125, 0.1875, 0.125, PALETTE.hearthOrange);
  }
  b.addOctagonPrism(x, y + 1.375, y + 1.5, z, 0.8125, 1.0625, arch, stone.slateTrim, 0xffffff, { capBottom: true });
  b.addOctagonPrism(x, y + 1.5, y + 1.875, z, 1.0625, 0.4375, arch, stone.slateTrim, 0xffffff, { capTop: true });
  snow.addOctagonPrism(x, y + 1.5625, y + 1.9375, z, 1, 0.4375, arch, stone.canvas, PALETTE.snowHighlight, { capTop: true });
  b.addOctagonPrism(x, y + 1.875, y + 2.0625, z, 0.3125, 0.4375, arch, stone.dressedStone, 0xffffff, { capTop: true });
  light(0, 2.0625, 0, 0.375, 0.125, 0.375, PALETTE.sunflowerGold);
}

export function createCascades(prop: Pick<ZoneLayoutProp, 'x' | 'y'>, sharedUniforms: SharedLightingUniforms) {
  const currents = [
    { offset: 0.3125, width: 0.375, run: 1.3125, speed: 1.45 },
    { offset: 0.9375, width: 0.75, run: 1.5625, speed: 1.65 },
    { offset: 1.625, width: 0.4375, run: 1.1875, speed: 1.35 },
  ];
  const lip = prop.y + 1;
  const high = shelf - 0.08;
  const low = -0.1;
  const steps = 9;
  const streaks = 5;
  const drops = 4;
  const mist = 8;
  const count = currents.length * (steps + streaks + drops + mist);
  const material = new PixelToonMaterial({ sharedUniforms, occlusionCutout: true });
  const mesh = new ScatteredInstances(new THREE.BoxGeometry(), material, count);
  mesh.name = 'quarry_cascades';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  assignRenderLayers(mesh, [LAYER_FX]);

  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  let index = 0;
  let initializing = true;
  function box(x: number, y: number, z: number, w: number, h: number, d: number, tint: string) {
    matrix.makeScale(w, h, d).setPosition(x, y, z);
    mesh.setMatrixAt(index, matrix);
    if (initializing) mesh.setColorAt(index, color.set(tint));
    index++;
  }
  for (const { offset, width, run } of currents) {
    const x = prop.x + offset;
    box(x, high, lip - 0.1875, width, 0.0625, 0.5, PALETTE.waterShallow);
    for (let i = 1; i < steps; i++) {
      const t = i / (steps - 1);
      const prev = (i - 1) / (steps - 1);
      const top = high - (high - low) * prev * prev;
      const bottom = high - (high - low) * t * t;
      box(x, (top + bottom) / 2, lip + run * (prev + t) / 2,
        width, top - bottom + 0.0625, run / (steps - 1) + 0.0625, PALETTE.waterMid);
    }
  }
  const fixed = index;
  function update(elapsed: number) {
    index = fixed;
    for (const { offset, width, run, speed } of currents) {
      const x = prop.x + offset;
      const impact = lip + run;
      const phase = elapsed * speed + offset;
      for (let i = 0; i < streaks; i++) {
        const t = (phase + i / streaks) % 1;
        const dx = (i % 3 - 1) * width * 0.3125;
        box(x + dx, high - (high - low) * t * t + 0.0625, lip + run * t + 0.0625,
          width * 0.4375, 0.125 + t * 0.25, 0.25, i % 2 ? PALETTE.waterFoam : PALETTE.waterShallow);
      }
      for (let i = 0; i < drops; i++) {
        const t = (phase + i / drops) % 1;
        const side = i % 2 ? 1 : -1;
        box(x + side * (width / 2 + t * 0.125), high - (high - low) * t * t,
          lip + run * t + 0.125, 0.0625, 0.125, 0.0625, PALETTE.waterFoam);
      }
      for (let i = 0; i < mist; i++) {
        const t = (phase * 0.625 + i / mist) % 1;
        const size = 0.3125 * (1 - t) + 0.03125;
        const drift = Math.cos(i * 2.4) * (0.125 + t * 0.5);
        box(x + drift, low + t * t * 0.5, impact + t * 0.625, size, size * 0.625, size, PALETTE.waterFoam);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  update(0);
  initializing = false;
  mesh.instanceColor!.needsUpdate = true;
  return { mesh, material, update };
}

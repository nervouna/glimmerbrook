import * as THREE from 'three';
import { PALETTE as P } from '../content/palette';
import { CAVERN_MAX_FLOOR, getCavernStratum } from '../sim/cavern';
import { createRng, hashSeed, type SeededRng } from '../sim/rng';
import { GeometryBuilder, v3, type Vec3Tuple } from './GeometryBuilder';
import {
  ARCH_ATLAS_SPEC as arch,
  ARCH_SLOTS,
  TERRAIN_ATLAS_SPEC,
  TERRAIN_SLOTS,
  TEXELS_PER_TILE,
  computeAtlasUVRect,
} from './PixelTextures';

const palettes = {
  amber_moss: {
    floor: P.stone, trail: P.sand, rock: P.dryTilled, seam: P.warmBark, rim: P.warmCedar,
    vein: P.autumnOchre, light: P.warmLantern,
  },
  cobalt_crystal: {
    floor: P.waterMid, trail: P.iceBlue, rock: P.slate, seam: P.waterDeep, rim: P.stone,
    vein: P.waterMid, light: P.iceBlue,
  },
  glimmer_heart: {
    floor: P.duskViolet, trail: P.snowShadow, rock: P.duskViolet, seam: P.nightAmbient, rim: P.stone,
    vein: P.blossomPink, light: P.blossomLight,
  },
};

export function cavernPalette(floor: number) {
  return palettes[getCavernStratum(floor)];
}

const up = v3(0, 1, 0);
const pixel = 1 / TEXELS_PER_TILE;

export function buildCavernFloor(width: number, depth: number, floor: number) {
  const b = new GeometryBuilder();
  const palette = cavernPalette(floor);
  const rng = createRng(hashSeed(floor, 903));
  const rock = new THREE.Color(palette.floor);
  const trail = new THREE.Color(palette.trail);
  const shade = (x: number, z: number) => {
    const bend = Math.sin((depth - z) * 0.52) * (floor % 2 ? 1 : -1);
    const path = Math.abs(x - width / 2 - bend * 1.8);
    const wear = Math.max(0, 1 - path / 2.4) * Math.min(1, z / 8);
    const grain = Math.sin(x * 1.3 + z * 0.6 + floor) * Math.cos(z * 0.9 - floor);
    return rock.clone().lerp(trail, 0.22 + grain * 0.12 + wear * 0.42).getHex();
  };

  for (let z = 0; z < depth; z++) {
    for (let x = 0; x < width; x++) {
      const uv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.dirt, rng.nextInt(0, 16), rng.nextInt(0, 16), 16, 16);
      b.addShadedQuad(
        v3(x, 0, z), v3(x + 1, 0, z), v3(x + 1, 0, z + 1), v3(x, 0, z + 1),
        up, uv.u0, uv.v0, uv.u1, uv.v1,
        shade(x, z), shade(x + 1, z), shade(x + 1, z + 1), shade(x, z + 1),
      );
    }
  }

  function fleck(x: number, z: number, w: number, h: number, color: string, y: number) {
    const uv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.dirt, 0, 0, w, h);
    const right = x + w * pixel;
    const end = z + h * pixel;
    b.addQuad(v3(x, y, z), v3(right, y, z), v3(right, y, end), v3(x, y, end), up,
      uv.u0, uv.v0, uv.u1, uv.v1, color);
  }

  for (let i = 0; i < 32; i++) {
    let x = rng.nextInt(16, (width - 2) * 16) * pixel;
    let z = rng.nextInt(16, (depth - 2) * 16) * pixel;
    const edge = Math.min(x, z, width - x, depth - z) < 4;
    const direction = rng.chance(0.5) ? 1 : -1;
    const steps = edge ? 6 : 2;
    for (let j = 0; j < steps; j++) {
      const length = rng.nextInt(2, 5);
      fleck(x, z, length, 1, P.nightAmbient, 0.004);
      if (rng.chance(0.55)) fleck(x, z - direction * pixel, 2, 1, palette.trail, 0.006);
      x += (length - 1) * pixel;
      z += direction * pixel;
    }
    fleck(x, z, 2, 2, palette.vein, 0.008);
  }
  return b.build();
}

function face(builder: GeometryBuilder, a: Vec3Tuple, b: Vec3Tuple, c: Vec3Tuple, d: Vec3Tuple, color: string) {
  const along = new THREE.Vector3().subVectors(b, a);
  const across = new THREE.Vector3().subVectors(d, a);
  const normal = new THREE.Vector3().crossVectors(along, across).normalize();
  const w = Math.min(32, along.length() * TEXELS_PER_TILE);
  const h = Math.min(32, across.length() * TEXELS_PER_TILE);
  const uv = computeAtlasUVRect(arch, ARCH_SLOTS.canvas, 0, 0, w, h);
  builder.addQuad(a, b, c, d, normal, uv.u0, uv.v0, uv.u1, uv.v1, color);
}

export const cavernSides = ['north', 'east', 'south', 'west'] as const;

export function buildCavernRim(width: number, depth: number, floor: number) {
  const b = new GeometryBuilder();
  const rng = createRng(hashSeed(floor, 906));
  const palette = cavernPalette(floor);
  const corners = [[0, 0], [width, 0], [width, depth], [0, depth]] as const;
  const bands = [P.nightAmbient, palette.seam, palette.rock, palette.rim, palette.rock];
  for (const [side, [x, z]] of corners.entries()) {
    const [ex, ez] = corners[(side + 1) % 4]!;
    const length = Math.abs(ex - x) + Math.abs(ez - z);
    const dx = (ex - x) / length;
    const dz = (ez - z) / length;
    let prev: Vec3Tuple[] = [];
    for (let i = 0; i <= length * 2; i++) {
      const end = i === 0 || i === length * 2;
      const section = (y: number, inset: number) => {
        const along = i / 2 + (end ? 1 - i / length : 0) * inset;
        return v3(x + dx * along - dz * inset, y, z + dz * along + dx * inset);
      };
      const y = end ? 0.25 : rng.nextInt(2, 7) * pixel;
      const profile = [
        section(end ? -3 : -2.8 - rng.next(), 0.25),
        section(-1.6, end ? 0 : -rng.next() * 0.3),
        section(-0.72, end ? -0.25 : -rng.next() * 0.5),
        section(y * 0.5, end ? -0.125 : -rng.next() * 0.25),
        section(y, end ? 0.5 : 0.35 + rng.next() * 0.3),
        section(0, end ? 1 : 0.8 + rng.next() * 0.2),
      ];
      if (prev.length) {
        for (const [j, color] of bands.entries()) {
          face(b, prev[j]!, prev[j + 1]!, profile[j + 1]!, profile[j]!, color);
        }
      }
      prev = profile;
    }
  }
  return b.build();
}

function addShard(b: GeometryBuilder, x: number, y: number, z: number, radius: number,
  height: number, lean: number, base: string, tip: string) {
  const ring = (i: number, t: number, r: number) => {
    const angle = i * Math.PI * 0.4;
    return v3(x + t * lean + r * Math.cos(angle), y + height * t, z + r * Math.sin(angle));
  };
  const peak = ring(0, 1, 0);
  for (let i = 0; i < 5; i++) {
    const left = ring(i, 0.72, radius);
    const right = ring(i + 1, 0.72, radius);
    const segments = Math.ceil(Math.hypot(height, lean) * 0.72 / 2);
    for (let j = 0; j < segments; j++) {
      const t0 = j / segments;
      const t1 = (j + 1) / segments;
      const r0 = radius * (0.65 + 0.35 * t0);
      const r1 = radius * (0.65 + 0.35 * t1);
      face(b, ring(i, t0 * 0.72, r0), ring(i, t1 * 0.72, r1),
        ring(i + 1, t1 * 0.72, r1), ring(i + 1, t0 * 0.72, r0), i === 1 ? tip : base);
    }
    const a = new THREE.Vector3().subVectors(peak, left);
    const c = new THREE.Vector3().subVectors(right, left);
    const n = new THREE.Vector3().crossVectors(a, c).normalize();
    const uv = computeAtlasUVRect(arch, ARCH_SLOTS.canvas, 0, 0, c.length() * 16, a.length() * 16);
    b.addOrientedTriangle(left, peak, right, n, n, n, uv.u0, uv.v1, (uv.u0 + uv.u1) / 2, uv.v0,
      uv.u1, uv.v1, base, P.snowHighlight, tip);
  }
}

function addHoist(b: GeometryBuilder, x: number, floor: number) {
  const beam = (cx: number, y: number, w: number, h: number, d: number) => {
    b.addTiledBox(cx, y, 0.61, w, h, d, arch, ARCH_SLOTS.cedarPlanks, P.creamPlaster);
  };
  const top = 2.5 - floor * 0.125;
  for (const sign of [-1, 1]) {
    const post = x + sign * 1.1;
    beam(post, top / 2, 0.25, top, 0.25);
    b.addTiledBox(post, top - 0.25, 0.61, 0.32, 0.25, 0.32, arch, ARCH_SLOTS.slateTrim);
    b.addTiledBox(post, top - 0.25, 0.8, 0.1, 0.1, 0.1, arch, ARCH_SLOTS.canvas, P.sunflowerGold);
  }
  beam(x, top, 2.9, 0.25, 0.32);
  b.addHexPrism(x, top - 0.22, top + 0.25, 0.61, 0.27, 0.27, arch, ARCH_SLOTS.canvas, P.warmCedar, { capTop: true });
  const drop = floor * 0.375;
  beam(x, top - drop / 2, pixel, drop, pixel);
  const bucket = top - drop - 0.32;
  b.addHexPrism(x, bucket, bucket + 0.35, 0.61, 0.18, 0.26, arch, ARCH_SLOTS.cedarPlanks, P.sand);
  b.addHexPrism(x, bucket + 0.25, bucket + 0.32, 0.61, 0.27, 0.27, arch, ARCH_SLOTS.slateTrim);
}

function addRoots(b: GeometryBuilder, x: number, y: number, rng: SeededRng) {
  b.addTiledBox(x, y, 0.45, 1.25, 0.25, 0.75, arch, ARCH_SLOTS.canvas, P.springLeafDark, { bottom: true });
  for (let i = -2; i <= 2; i++) {
    const length = rng.nextInt(4, 14) * pixel;
    const cx = x + i * 0.25;
    b.addTiledBox(cx, y - length / 2, 0.78, 0.125, length, 0.125, arch, ARCH_SLOTS.canvas, P.warmBark);
    b.addTiledBox(cx + pixel, y - length, 0.78, pixel, length * 0.5, pixel, arch, ARCH_SLOTS.canvas, P.warmCedar);
    b.addTiledBox(cx, y, 0.83, 0.25, rng.nextInt(3, 9) * pixel, 0.18, arch, ARCH_SLOTS.canvas, P.springGrassMid);
  }
}

function addGeode(b: GeometryBuilder, x: number, size: number, ribs: number) {
  for (const sign of [-1, 1]) {
    const rim = (i: number, offset: number, z: number) => {
      const angle = i * 0.42 - 1;
      const radius = size + offset;
      return v3(x + sign * Math.cos(angle) * radius, 0.15 + size + Math.sin(angle) * radius, z);
    };
    for (let i = 0; i < ribs; i++) {
      const j = i + (sign > 0 ? 0 : 1);
      const k = j + sign;
      face(b, rim(j, 0.4, 0), rim(k, 0.4, 0), rim(k, 0.1, 0.6), rim(j, 0.1, 0.6), P.duskViolet);
      face(b, rim(j, 0.1, 0.6), rim(k, 0.1, 0.6), rim(k, -0.2, 0.4), rim(j, -0.2, 0.4), P.blossomPink);
      const root = rim(i, 0.1, 0.38);
      addShard(b, root.x, root.y, root.z, 0.32, size * (0.96 - 0.12 * i), -sign * i * 0.14, P.duskViolet, P.blossomLight);
      addShard(b, root.x - sign * 0.2, root.y, 0.68, 0.14, 0.58, -sign * 0.27, P.blossomPink, P.snowHighlight);
    }
  }
}

function addCobaltVein(b: GeometryBuilder, luminous: GeometryBuilder, x: number, floor: number, rng: SeededRng) {
  const direction = rng.chance(0.5) ? 1 : -1;
  const spread = rng.nextInt(1, 2);
  const peak = 2.9 + (floor - 4) * 0.42 + rng.next();
  for (let i = -spread; i <= spread; i++) {
    const height = (1 - Math.abs(i) * 0.34) * peak;
    const lean = direction * (0.15 + rng.next() * 0.3) + i * 0.32;
    addShard(b, x + i * 0.33, 0.2, 0.53, 0.32, height, lean, P.waterMid, P.iceBlue);
  }
  for (let i = 0; i < floor; i++) {
    const builder = i % 3 === 1 ? luminous : b;
    const cx = x + direction * (i * 0.23 - 0.8);
    addShard(builder, cx, 0.32 + i * 0.14, 0.78, 0.13, 0.38, direction * 0.2, P.waterDeep, P.waterFoam);
  }
}

export function buildGlimmerHeart() {
  const b = new GeometryBuilder();
  const outline = [[0, -1], [0.76, 0.04], [0.64, 0.55], [0.3, 0.71], [0, 0.45],
    [-0.3, 0.71], [-0.64, 0.55], [-0.76, 0.04]] as const;
  const front = v3(0, 0, 0.35);
  const back = v3(0, 0, -0.35);
  for (const [i, [x, y]] of outline.entries()) {
    const [nx, ny] = outline[(i + 1) % outline.length]!;
    const a = v3(x, y, 0);
    const c = v3(nx, ny, 0);
    const n = new THREE.Vector3(ny - y, x - nx, 0.6).normalize();
    const rear = v3(n.x, n.y, -n.z);
    b.addOrientedTriangle(a, c, front, n, n, n, 0, 0, 1, 0, 0.5, 1, P.blossomPink, P.warmLantern, P.snowHighlight);
    b.addOrientedTriangle(a, c, back, rear, rear, rear, 0, 0, 1, 0, 0.5, 1, P.blossomPink, P.blossomLight, P.duskViolet);
  }
  return b.build();
}

export function buildCavernWall(length: number, floor: number, side: number) {
  const b = new GeometryBuilder();
  const luminous = new GeometryBuilder();
  const rng = createRng(hashSeed(floor, side, 904));
  const palette = cavernPalette(floor);
  const stratum = getCavernStratum(floor);
  const finalArch = floor === CAVERN_MAX_FLOOR && side === 0;
  let prev: Vec3Tuple[] = [];
  const bands = [palette.seam, palette.rock, palette.rim, palette.rock, palette.seam, palette.rim, palette.rock];
  for (let i = 0; i <= length * 2; i++) {
    const x = i / 2;
    const ridge = Math.sin(x * 1.3 + side + floor);
    const height = 2.25 + ridge * 0.45 + rng.next() * 0.65;
    const lip = 0.28 + rng.next() * 0.25;
    const profile = [
      v3(x, 0, 0.2), v3(x, 0.65 + ridge * 0.18, lip), v3(x, 0.79 + ridge * 0.18, 0.15),
      v3(x, 1.23 + ridge * 0.22, 0.05), v3(x, height - 0.55, 0.08),
      v3(x, height - 0.32, lip + 0.12), v3(x, height, lip), v3(x, height + 0.18, -0.9),
    ];
    if (prev.length) {
      for (const [j, color] of bands.entries()) {
        face(b, prev[j]!, profile[j]!, profile[j + 1]!, prev[j + 1]!, color);
      }
    }
    prev = profile;
  }

  const center = length / 2;
  const hoist = center + (floor - 2) * 2;
  const hasHoist = stratum === 'amber_moss' && side % 2 === 0;
  if (hasHoist) addHoist(b, hoist, floor);
  if (finalArch) addGeode(b, center, 1.8, 6);
  const anchors = stratum === 'glimmer_heart' ? [2.5, center, length - 2.5] : [2, 5, center, 13, 16];
  for (const anchor of anchors) {
    const x = anchor + rng.next() - 0.5;
    const h = 2.2 + 0.42 * Math.sin(x * 1.3 + side + floor);
    if (stratum === 'amber_moss') {
      if (hasHoist && Math.abs(x - hoist) <= 1.5) continue;
      addRoots(b, x, h, rng);
      luminous.addHexPrism(x, h - 0.48, h - 0.24, 0.89, 0.04, 0.09, arch, ARCH_SLOTS.canvas, P.warmLantern, { capTop: true });
    } else if (stratum === 'cobalt_crystal') {
      addCobaltVein(b, luminous, x, floor, rng);
    } else if (!finalArch || anchor !== center) {
      addShard(luminous, x, 0.2, 0.61, 0.23, 0.92, 0, P.duskViolet, P.blossomLight);
      addGeode(b, x, 0.85 + rng.next() * 0.32 + (floor - 8) * 0.14, floor - 5);
    }
  }
  return { rock: b.build(), luminous: luminous.build() };
}

import * as THREE from 'three';
import { GeometryBuilder } from './GeometryBuilder';
import {
  ARCH_ATLAS_SPEC,
  ARCH_SLOTS,
  type AtlasSlot,
  FOLIAGE_ATLAS_SPEC,
  FOLIAGE_SLOTS,
  TEXELS_PER_TILE,
  computeAtlasUVRect,
} from './PixelTextures';

const light = 0xffffff;
const middle = 0xededed;
const shade = 0xd6d6d6;
const up = new THREE.Vector3(0, 1, 0);

function point(x: number, y: number, z: number) {
  return new THREE.Vector3(x, y, z).divideScalar(TEXELS_PER_TILE);
}

class TreeSurface extends GeometryBuilder {
  private readonly atlas;
  private readonly uv;

  constructor(slot: AtlasSlot, private readonly windBase?: number) {
    super();
    this.atlas = windBase === undefined ? ARCH_ATLAS_SPEC : FOLIAGE_ATLAS_SPEC;
    this.uv = computeAtlasUVRect(this.atlas, slot);
  }

  face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, tone: number) {
    const edge = b.clone().sub(a);
    const across = c.clone().sub(a);
    const normal = edge.clone().cross(across).normalize();
    const width = edge.length();
    const offset = across.dot(edge.divideScalar(width));
    const height = across.cross(edge).length();
    const start = Math.max(0, -offset);
    if (this.windBase !== undefined && normal.y > 0) normal.lerp(up, 0.28).normalize();

    const vertex = (p: THREE.Vector3, x: number, y: number) => {
      const u = this.uv.u0 + (start + x) * TEXELS_PER_TILE / this.atlas.width;
      const v = this.uv.v0 + y * TEXELS_PER_TILE / this.atlas.height;
      let weight = 0;
      if (this.windBase !== undefined) {
        weight = Math.abs(p.y - this.windBase);
        if (p.y < this.windBase) weight *= 2;
      }
      return this.addVertex(p, normal, u, v, tone, weight);
    };
    this.addTriangle(vertex(a, 0, height), vertex(b, width, height), vertex(c, offset, 0));
  }
}

export function buildTreeTrunkGeometry() {
  const trunk = new TreeSurface(ARCH_SLOTS.treeBark);
  const roots = [point(7, -1, 1), point(0, -1, 6), point(-6, -1, 0), point(1, -1, -7)];
  const waist = [point(3, 6, 1), point(-1, 5, 4), point(-5, 7, 1), point(-1, 5, -3)];
  const fork = [point(4, 32, -1), point(1, 31, 2), point(-2, 30, -1), point(1, 31, -4)];
  for (const [lower, upper] of [[roots, waist], [waist, fork]] as const) {
    for (let i = 0; i < lower.length; i++) {
      const next = (i + 1) % lower.length;
      trunk.face(lower[next]!, lower[i]!, upper[i]!, lower === roots ? shade : middle);
      trunk.face(upper[i]!, upper[next]!, lower[next]!, lower === roots ? middle : light);
    }
  }
  return trunk.build();
}

type Offset = readonly [number, number, number];

function pineTier(
  surface: TreeSurface,
  base: number,
  peak: THREE.Vector3,
  rim: readonly (readonly [number, number])[],
  tips: Partial<Record<number, readonly [Offset, Offset]>>,
  tone: number,
) {
  const ring = rim.map(([x, z]) => new THREE.Vector3(x / 16, base, z / 16));
  const uv = computeAtlasUVRect(FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles);
  const underside = ring.map(p => surface.addVertex(
    p, { x: 0, y: -1, z: 0 },
    uv.u0 + (p.x + 1) * 16 / FOLIAGE_ATLAS_SPEC.width,
    uv.v0 + (p.z + 1) * 16 / FOLIAGE_ATLAS_SPEC.height,
    shade, base - 1.05,
  ));
  for (let i = 1; i < ring.length - 1; i++) {
    surface.addTriangle(underside[0]!, underside[i]!, underside[i + 1]!);
  }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    const tip = tips[i];
    if (!tip) {
      surface.face(b, a, peak, tone);
      continue;
    }
    const left = point(...tip[0]);
    const right = point(...tip[1]);
    left.y += base;
    right.y += base;
    surface.face(a, left, right, shade);
    surface.face(right, b, a, shade);
    const shoulder = left.clone().lerp(right, 0.4).lerp(peak, 0.22);
    shoulder.y += 0.1875;
    surface.face(left, a, shoulder, middle);
    surface.face(right, left, shoulder, tone);
    surface.face(b, right, shoulder, middle);
    surface.face(a, peak, shoulder, light);
    surface.face(peak, b, shoulder, light);
  }
}

export function buildPineCanopyGeometry() {
  const pine = new TreeSurface(FOLIAGE_SLOTS.pineNeedles, 1.05);
  pineTier(pine, 1.05, point(1, 36, -1),
    [[13, 2], [5, 11], [-8, 10], [-11, -2], [-5, -11], [9, -9]], {
      0: [[18, -3, 6], [11, -2, 15]],
      2: [[-12, -1, 12], [-17, -4, 4]],
      4: [[-3, -3, -16], [5, -2, -15]],
    }, shade);
  pineTier(pine, 1.65, point(-1, 45, 1),
    [[11, 0], [7, 8], [-3, 9], [-9, 1], [-5, -10], [6, -9]], {
      1: [[6, -2, 13], [-2, -4, 15]],
      3: [[-14, -2, -2], [-10, -3, -10]],
      5: [[11, -1, -12], [15, -3, -5]],
    }, middle);
  pineTier(pine, 2.25, point(3, 56, 1),
    [[7, 1], [3, 7], [-5, 6], [-8, -1], [-3, -6], [5, -5]], {
      0: [[10, -2, 4], [7, -3, 10]],
      3: [[-11, -3, -3], [-7, -2, -8]],
    }, light);
  return pine.build();
}

function lobe(surface: TreeSurface, center: Offset, radii: Offset, turn: number, tone: number) {
  const [rx, ry, rz] = radii;
  const origin = point(...center);
  const at = (x: number, y: number, z: number) =>
    point(x * rx, y * ry, z * rz).applyAxisAngle(up, turn).add(origin);
  const rim = [
    at(1, -0.18, 0.1), at(0.48, 0.14, 0.91), at(-0.55, -0.16, 1),
    at(-1, 0.12, -0.12), at(-0.42, -0.3, -0.9), at(0.64, 0.08, -0.85),
  ];
  const crest = [at(0.54, 0.84, 0.36), at(-0.55, 1, 0.32), at(0.02, 0.92, -0.56)];
  const base = at(-0.1, -1, 0.08);
  for (let i = 0; i < 3; i++) {
    const a = rim[i * 2]!;
    const b = rim[i * 2 + 1]!;
    const c = rim[(i * 2 + 2) % 6]!;
    const top = crest[i]!;
    const next = crest[(i + 1) % 3]!;
    surface.face(a, b, base, shade);
    surface.face(b, c, base, shade);
    surface.face(b, a, top, tone);
    surface.face(c, b, next, tone);
    surface.face(top, next, b, light);
  }
  surface.face(crest[2]!, crest[1]!, crest[0]!, light);
}

export function buildBroadleafCanopyGeometry(slot: AtlasSlot) {
  const surface = new TreeSurface(slot, 1.25);
  if (slot.col === FOLIAGE_SLOTS.accentCanopy.col) {
    lobe(surface, [1, 34, -1], [12, 11, 10], 0, middle);
    lobe(surface, [-9, 31, 2], [10, 7, 9], 0.4, middle);
    lobe(surface, [-17, 26, 5], [7, 6, 6], -0.3, light);
    lobe(surface, [11, 36, -5], [10, 8, 8], -0.5, light);
    lobe(surface, [19, 32, -2], [7, 5, 7], 0.2, middle);
    lobe(surface, [6, 29, 8], [9, 6, 7], 0.8, middle);
  } else {
    lobe(surface, [1, 36, -1], [14, 13, 13], 0.2, middle);
    lobe(surface, [-9, 34, -6], [10, 9, 10], 1.1, middle);
    lobe(surface, [10, 32, -4], [10, 8, 9], -0.2, middle);
    lobe(surface, [-6, 31, 11], [11, 9, 9], -0.5, middle);
    lobe(surface, [4, 45, 3], [10, 10, 10], 0.65, light);
  }
  return surface.build();
}

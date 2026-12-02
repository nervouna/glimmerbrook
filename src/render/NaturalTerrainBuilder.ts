import * as THREE from 'three';
import {
  ELEVATION_HEIGHT,
  PORCH_HEIGHT,
  ZONE_STAIR_RUNS,
  findStairRunAt,
} from '../game/collision';
import type { TileGround, ZoneState } from '../sim/state';
import {
  GeometryBuilder,
  VALLEY_SKIRT_MARGIN,
  BASIN_DEEP_Y,
  BASIN_SHALLOW_Y,
  type Vec3Tuple,
  buildZoneStairGeometry,
  clamp01,
  groundSlotFor,
  lerpRgbHex,
  smoothstep,
  v3,
} from './GeometryBuilder';
import {
  type AtlasSlot,
  TERRAIN_ATLAS_SPEC,
  TERRAIN_SLOTS,
  TEXELS_PER_TILE,
  computeAtlasUVRect,
} from './PixelTextures';

export type TerrainPinKind = 'shore_flat' | 'cliff_crisp' | 'stair_landing' | 'waterfall_spout';

export interface TerrainStructuralPin {
  readonly xMin: number;
  readonly xMax: number;
  readonly zMin: number;
  readonly zMax: number;
  readonly kind: TerrainPinKind;
  readonly margin?: number;
}

export interface NaturalTerrainCell {
  readonly ground: TileGround;
  readonly elevation: number;
  readonly waterDepth?: number;
}

export interface NaturalTerrainOptions {
  readonly getCell: (tx: number, ty: number) => NaturalTerrainCell | undefined;
  readonly isChannel: (tx: number, ty: number, cell: NaturalTerrainCell) => boolean;
  readonly getSurfaceY: (tx: number, ty: number, cell: NaturalTerrainCell) => number;
  readonly sampleBasinY: (wx: number, wz: number) => number;
  readonly getWallSlot?: (
    cell: NaturalTerrainCell,
    neighbor: NaturalTerrainCell,
    nx: number,
    ny: number,
  ) => AtlasSlot;
  readonly pins?: readonly TerrainStructuralPin[];
  readonly minGridX?: number;
  readonly maxGridX?: number;
  readonly minGridY?: number;
  readonly maxGridY?: number;
}

export interface ExpandedWaterOptions {
  readonly getCell: (tx: number, ty: number) => NaturalTerrainCell | undefined;
  readonly isChannel: (tx: number, ty: number, cell: NaturalTerrainCell) => boolean;
  readonly tilePredicate?: (tx: number, ty: number, cell: NaturalTerrainCell) => boolean;
  readonly minGridX?: number;
  readonly maxGridX?: number;
  readonly minGridY?: number;
  readonly maxGridY?: number;
}

export interface NaturalTerrainField {
  sampleWaterField(wx: number, wz: number): number;
  sampleShorelineY(wx: number, wz: number): number;
  sampleShorelineNormal(wx: number, wz: number): Vec3Tuple;
  sampleTierField(tier: 1 | 2 | 3, wx: number, wz: number): number;
  sampleTerrainY(wx: number, wz: number): number;
  seatShorelineSpot(
    x: number,
    z: number,
    targetY: number,
    yOffset?: number,
  ): { x: number; y: number; z: number };
}

const IGNORED_PROP_PIN_KINDS = new Set<string>([
  'lantern_post',
  'signpost',
  'flower_planter',
  'sora_easel',
  'broken_bridge',
  'waterfall',
]);

export function createZoneStructuralPins(zone: ZoneState): TerrainStructuralPin[] {
  const pins: TerrainStructuralPin[] = [];

  for (const run of ZONE_STAIR_RUNS) {
    if (run.zoneId !== zone.id) continue;
    pins.push({
      xMin: run.xMin,
      xMax: run.xMax + 1,
      zMin: run.landingY,
      zMax: run.stairY + 1,
      kind: 'stair_landing',
      margin: 0.65,
    });
  }

  for (const prop of zone.props) {
    if (prop.walkable || IGNORED_PROP_PIN_KINDS.has(prop.kind)) continue;
    pins.push({
      xMin: prop.x,
      xMax: prop.x + prop.width,
      zMin: prop.y,
      zMax: prop.y + prop.height,
      kind: 'cliff_crisp',
      margin: 0.65,
    });
  }

  if (zone.id === 'homestead') {
    pins.push(
      { xMin: 16, xMax: 20, zMin: 25, zMax: 26, kind: 'shore_flat', margin: 0.75 },
      { xMin: 16, xMax: 20, zMin: 30, zMax: 31, kind: 'shore_flat', margin: 0.75 },
      { xMin: 15.8, xMax: 20.2, zMin: 25.5, zMax: 30.5, kind: 'cliff_crisp', margin: 0.75 },
      { xMin: 24.5, xMax: 26.8, zMin: 15.2, zMax: 17.0, kind: 'shore_flat', margin: 0.55 },
    );
  } else if (zone.id === 'riverbank') {
    const pier = zone.props.find((p) => p.kind === 'fishing_pier');
    const pierX = pier?.x ?? 13;
    const pierY = pier?.y ?? 12;
    const pierH = pier?.height ?? 2;
    pins.push(
      { xMin: pierX - 1, xMax: pierX + 0.05, zMin: pierY, zMax: pierY + pierH, kind: 'shore_flat', margin: 0.75 },
      { xMin: 10, xMax: 11, zMin: 18, zMax: 19, kind: 'shore_flat', margin: 0.75 },
      { xMin: 21, xMax: 22, zMin: 18, zMax: 19, kind: 'shore_flat', margin: 0.75 },
      { xMin: 11, xMax: 21, zMin: 18, zMax: 19, kind: 'cliff_crisp', margin: 0.65 },
    );
  } else if (zone.id === 'quarry') {
    pins.push({
      xMin: 22,
      xMax: 26,
      zMin: 5,
      zMax: 7.05,
      kind: 'waterfall_spout',
      margin: 0.65,
    });
    const cav = zone.props.find((p) => p.kind === 'cavern_entrance');
    if (cav) {
      pins.push({
        xMin: cav.x - 0.15,
        xMax: cav.x + cav.width + 0.15,
        zMin: cav.y - 0.08,
        zMax: cav.y + cav.height + 0.05,
        kind: 'shore_flat',
        margin: 0.45,
      });
    }
  }

  return pins;
}

function rectDistance(x: number, z: number, pin: TerrainStructuralPin): number {
  const dx = Math.max(pin.xMin - x, 0, x - pin.xMax);
  const dz = Math.max(pin.zMin - z, 0, z - pin.zMax);
  return Math.hypot(dx, dz);
}

function tileDistance(x: number, z: number, tx: number, ty: number): number {
  const dx = Math.max(tx - x, 0, x - (tx + 1));
  const dz = Math.max(ty - z, 0, z - (ty + 1));
  return Math.hypot(dx, dz);
}

function normalize3(x: number, y: number, z: number): Vec3Tuple {
  const len = Math.hypot(x, y, z);
  if (len < 1e-6) {
    return v3(0, 1, 0);
  }
  return v3(x / len, y / len, z / len);
}

function normalize2(x: number, z: number): { x: number; z: number } {
  const len = Math.hypot(x, z);
  if (len < 1e-6) {
    return { x: 0, z: 1 };
  }
  return { x: x / len, z: z / len };
}

export function createNaturalTerrainField(
  zone: ZoneState,
  options: NaturalTerrainOptions,
): NaturalTerrainField {
  const pins = options.pins ?? createZoneStructuralPins(zone);
  const stairRuns = ZONE_STAIR_RUNS.filter((r) => r.zoneId === zone.id);
  const shorePins = pins.filter((p) => p.kind === 'shore_flat');
  const spoutPins = pins.filter((p) => p.kind === 'waterfall_spout');

  const computeGeneralPinDamp = (wx: number, wz: number): number => {
    let damp = 1;
    for (const pin of pins) {
      const margin = pin.margin ?? 0.7;
      const dist = rectDistance(wx, wz, pin);
      if (dist <= 0) return 0;
      if (dist < margin) {
        damp = Math.min(damp, smoothstep(0, margin, dist));
      }
    }
    return damp;
  };

  const computeShoreEdgeDist = (wx: number, wz: number): number => {
    let minDist = Infinity;
    for (const pin of shorePins) {
      const dist = rectDistance(wx, wz, pin);
      if (dist < minDist) minDist = dist;
    }
    const bx = Math.floor(wx);
    const bz = Math.floor(wz);
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const c = options.getCell(bx + dx, bz + dz);
        if (c && c.elevation > 0) {
          const dist = tileDistance(wx, wz, bx + dx, bz + dz);
          if (dist < minDist) minDist = dist;
        }
      }
    }
    return minDist;
  };

  const computeSpoutPinFactor = (wx: number, wz: number): number => {
    let factor = 0;
    for (const pin of spoutPins) {
      const margin = pin.margin ?? 0.65;
      const dist = rectDistance(wx, wz, pin);
      if (dist <= 0) return 1;
      if (dist < margin) {
        factor = Math.max(factor, 1 - smoothstep(0, margin, dist));
      }
    }
    return factor;
  };

  const sampleWaterField = (wx: number, wz: number): number => {
    const pinDamp = computeGeneralPinDamp(wx, wz);
    const shoreEdgeDist = computeShoreEdgeDist(wx, wz);
    const elevDamp = Number.isFinite(shoreEdgeDist) ? smoothstep(0, 0.85, shoreEdgeDist) : 1;
    const damp = Math.min(pinDamp, elevDamp);

    const shiftX =
      (Math.sin(wz * 0.82 + wx * 0.21) * 0.085 +
        Math.cos(wz * 1.47 - wx * 0.37) * 0.055) *
      damp;
    const shiftZ =
      (Math.sin(wx * 0.78 - wz * 0.19) * 0.085 +
        Math.cos(wx * 1.41 + wz * 0.33) * 0.055) *
      damp;

    const sx = wx + shiftX;
    const sz = wz + shiftZ;
    const baseTx = Math.floor(sx);
    const baseTz = Math.floor(sz);
    const R = 1.16;

    let wWater = 0;
    let wTotal = 0;
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const nx = baseTx + dx;
        const nz = baseTz + dz;
        const cell = options.getCell(nx, nz);
        if (!cell) continue;
        const dist = Math.hypot(sx - (nx + 0.5), sz - (nz + 0.5));
        if (dist >= R) continue;
        const t = 1 - dist / R;
        const w = t * t;
        wTotal += w;
        if (cell.elevation === 0 && options.isChannel(nx, nz, cell)) {
          wWater += w;
        }
      }
    }

    let ratio = wTotal > 1e-6 ? wWater / wTotal : 0;
    if (shoreEdgeDist < 0.28) {
      ratio *= smoothstep(0, 0.28, shoreEdgeDist);
    }
    return clamp01(ratio);
  };

  const sampleShorelineY = (wx: number, wz: number): number => {
    const w = sampleWaterField(wx, wz);
    if (w <= 0.34) return 0;
    const basinY = options.sampleBasinY(wx, wz);
    const shelfY = Math.max(basinY, BASIN_SHALLOW_Y);
    if (w < 0.72) return shelfY * smoothstep(0.34, 0.72, w);
    if (w >= 0.92 || basinY >= shelfY) return basinY;
    return shelfY + (basinY - shelfY) * smoothstep(0.72, 0.92, w);
  };

  const sampleShorelineNormal = (wx: number, wz: number): Vec3Tuple => {
    const eps = 0.125;
    const hL = sampleShorelineY(wx - eps, wz);
    const hR = sampleShorelineY(wx + eps, wz);
    const hD = sampleShorelineY(wx, wz - eps);
    const hU = sampleShorelineY(wx, wz + eps);
    const dx = (hR - hL) / (2 * eps);
    const dz = (hU - hD) / (2 * eps);
    return normalize3(-dx, 1, -dz);
  };

  const sampleTierFields = (wx: number, wz: number): [number, number, number] => {
    for (const run of stairRuns) {
      if (
        wx >= run.xMin &&
        wx <= run.xMax + 1 &&
        wz >= run.stairY + 0.02 &&
        wz <= run.stairY + 1
      ) {
        return [0, 0, 0];
      }
    }

    const damp = computeGeneralPinDamp(wx, wz);
    const shiftX =
      (Math.sin(wz * 1.15 + wx * 0.43) * 0.06 +
        Math.cos(wz * 2.05 - wx * 0.61) * 0.04) *
      damp;
    const shiftZ =
      (Math.sin(wx * 1.12 - wz * 0.39) * 0.06 +
        Math.cos(wx * 1.98 + wz * 0.57) * 0.04) *
      damp;

    const sx = wx + shiftX;
    const sz = wz + shiftZ;
    const baseTx = Math.floor(sx);
    const baseTz = Math.floor(sz);
    const R = 1.12;

    let wTotal = 0;
    let w1 = 0;
    let w2 = 0;
    let w3 = 0;

    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const nx = baseTx + dx;
        const nz = baseTz + dz;
        const cell = options.getCell(nx, nz);
        if (!cell) continue;
        const dist = Math.hypot(sx - (nx + 0.5), sz - (nz + 0.5));
        if (dist >= R) continue;
        const t = 1 - dist / R;
        const w = t * t;
        wTotal += w;
        if (cell.elevation >= 1) w1 += w;
        if (cell.elevation >= 2) w2 += w;
        if (cell.elevation >= 3) w3 += w;
      }
    }

    const bias = 0.025;
    let f1 = clamp01((wTotal > 1e-6 ? w1 / wTotal : 0) - bias);
    let f2 = clamp01((wTotal > 1e-6 ? w2 / wTotal : 0) - bias);
    let f3 = clamp01((wTotal > 1e-6 ? w3 / wTotal : 0) - bias);

    const spoutFactor = computeSpoutPinFactor(wx, wz);
    const shelfInset = 0.3 * (1 - spoutFactor);
    f2 = Math.min(f2, Math.max(0, f1 - shelfInset));
    f3 = Math.min(f3, Math.max(0, f2 - shelfInset));

    for (const run of stairRuns) {
      if (wx >= run.xMin && wx <= run.xMax + 1 && wz >= run.landingY && wz <= run.stairY) {
        f1 = Math.max(f1, 0.62);
      }
    }

    return [f1, f2, f3];
  };

  const sampleTierField = (tier: 1 | 2 | 3, wx: number, wz: number): number => {
    const fields = sampleTierFields(wx, wz);
    return fields[tier - 1]!;
  };

  const sampleTerrainY = (wx: number, wz: number): number => {
    const tx = Math.floor(wx);
    const ty = Math.floor(wz);
    if (tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height) {
      const stairRun = findStairRunAt(zone, tx, ty);
      if (stairRun) {
        const progress = clamp01(stairRun.stairY + 1 - wz);
        return progress * ELEVATION_HEIGHT;
      }
    }
    const cell = options.getCell(tx, ty);
    if (cell) {
      if (cell.ground === 'water' && cell.elevation > 0) {
        return options.getSurfaceY(tx, ty, cell);
      }
      if (cell.ground === 'wood' && cell.elevation === 0) {
        const surfY = options.getSurfaceY(tx, ty, cell);
        if (surfY > 0.01) return surfY;
      }
    }

    const [f1, f2, f3] = sampleTierFields(wx, wz);
    if (f3 >= 0.5) return 3 * ELEVATION_HEIGHT;
    if (f2 >= 0.5) return 2 * ELEVATION_HEIGHT;
    if (f1 >= 0.5) return ELEVATION_HEIGHT;
    return sampleShorelineY(wx, wz);
  };

  const seatShorelineSpot = (
    x: number,
    z: number,
    targetY: number,
    yOffset = -0.03,
  ): { x: number; y: number; z: number } => {
    let cx = x;
    let cz = z;
    let cy = sampleShorelineY(cx, cz);
    const eps = 0.1;

    for (let iter = 0; iter < 6; iter += 1) {
      const diff = targetY - cy;
      if (Math.abs(diff) <= 0.02) break;
      const gx = (sampleShorelineY(cx + eps, cz) - sampleShorelineY(cx - eps, cz)) / (2 * eps);
      const gz = (sampleShorelineY(cx, cz + eps) - sampleShorelineY(cx, cz - eps)) / (2 * eps);
      const gLenSq = gx * gx + gz * gz;
      if (gLenSq < 1e-4) break;
      const stepScale = Math.max(-0.18, Math.min(0.18, diff / Math.max(gLenSq, 0.25)));
      const nx = cx + gx * stepScale;
      const nz = cz + gz * stepScale;
      if (Math.hypot(nx - x, nz - z) > 0.55) break;
      cx = nx;
      cz = nz;
      cy = sampleShorelineY(cx, cz);
    }

    return { x: cx, y: cy + yOffset, z: cz };
  };

  return {
    sampleWaterField,
    sampleShorelineY,
    sampleShorelineNormal,
    sampleTierField,
    sampleTerrainY,
    seatShorelineSpot,
  };
}

interface Pt2 {
  readonly x: number;
  readonly z: number;
}

interface ContourSegment {
  readonly tier: 1 | 2 | 3;
  readonly a: Pt2;
  readonly b: Pt2;
  readonly keyA: string;
  readonly keyB: string;
  readonly normal: { x: number; z: number };
  readonly len: number;
  readonly insideGround: TileGround;
  readonly insideElevWater: boolean;
  readonly insideTopY: number;
  readonly dropToZero: boolean;
}

function quantKey(p: Pt2): string {
  return `${Math.round(p.x * 4096)},${Math.round(p.z * 4096)}`;
}

function lerpEdgePoint(a: Pt2, va: number, b: Pt2, vb: number): Pt2 {
  const denom = vb - va;
  const rawT = Math.abs(denom) < 1e-6 ? 0.5 : (0.5 - va) / denom;
  const t = Math.max(0.06, Math.min(0.94, rawT));
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
  };
}

function canonicalEdgeCross(a: Pt2, va: number, b: Pt2, vb: number): Pt2 {
  if (a.x < b.x || (a.x === b.x && a.z < b.z)) {
    return lerpEdgePoint(a, va, b, vb);
  }
  return lerpEdgePoint(b, vb, a, va);
}

function emitConvexFan(
  builder: GeometryBuilder,
  poly: readonly Pt2[],
  y: number,
  ground: TileGround,
): void {
  if (poly.length < 3) return;
  const slot = groundSlotFor(ground);
  const mode = ground === 'grass' || ground === 'dirt' || ground === 'stone' ? 1 : 0;
  const uv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, slot, 0, 0, 16, 16);
  const n = v3(0, 1, 0);

  if (poly.length <= 5) {
    const p0 = poly[0]!;
    const v0 = v3(p0.x, y, p0.z);
    for (let i = 1; i < poly.length - 1; i += 1) {
      const pA = poly[i]!;
      const pB = poly[i + 1]!;
      const area = Math.abs(
        (pA.x - p0.x) * (pB.z - p0.z) - (pB.x - p0.x) * (pA.z - p0.z),
      );
      if (area < 1e-7) continue;
      builder.addOrientedTriangle(
        v0,
        v3(pA.x, y, pA.z),
        v3(pB.x, y, pB.z),
        n,
        n,
        n,
        uv.u0,
        uv.v0,
        uv.u1,
        uv.v0,
        uv.u1,
        uv.v1,
        0xffffff,
        0xffffff,
        0xffffff,
        mode,
      );
    }
    return;
  }

  let cx = 0;
  let cz = 0;
  for (const p of poly) {
    cx += p.x;
    cz += p.z;
  }
  cx /= poly.length;
  cz /= poly.length;
  const cCenter = v3(cx, y, cz);

  for (let i = 0; i < poly.length; i += 1) {
    const pA = poly[i]!;
    const pB = poly[(i + 1) % poly.length]!;
    const area = Math.abs(
      (pA.x - cx) * (pB.z - cz) - (pB.x - cx) * (pA.z - cz),
    );
    if (area < 1e-7) continue;
    builder.addOrientedTriangle(
      cCenter,
      v3(pA.x, y, pA.z),
      v3(pB.x, y, pB.z),
      n,
      n,
      n,
      (uv.u0 + uv.u1) * 0.5,
      (uv.v0 + uv.v1) * 0.5,
      uv.u0,
      uv.v0,
      uv.u1,
      uv.v1,
      0xffffff,
      0xffffff,
      0xffffff,
      mode,
    );
  }
}

interface SubCellMarchResult {
  readonly insidePolys: Pt2[][];
  readonly outsidePolys: Pt2[][];
  readonly segments: Array<{ a: Pt2; b: Pt2 }>;
  readonly fullyCovered: boolean;
}

function marchSubCell(
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  v0: number,
  v1: number,
  v2: number,
  v3Val: number,
  evalCenter: () => number,
): SubCellMarchResult {
  const c0: Pt2 = { x: x0, z: z0 };
  const c1: Pt2 = { x: x1, z: z0 };
  const c2: Pt2 = { x: x1, z: z1 };
  const c3: Pt2 = { x: x0, z: z1 };

  const b0 = v0 >= 0.5 ? 1 : 0;
  const b1 = v1 >= 0.5 ? 1 : 0;
  const b2 = v2 >= 0.5 ? 1 : 0;
  const b3 = v3Val >= 0.5 ? 1 : 0;
  const mask = (b0 << 3) | (b1 << 2) | (b2 << 1) | b3;

  if (mask === 0) {
    return {
      insidePolys: [],
      outsidePolys: [[c0, c1, c2, c3]],
      segments: [],
      fullyCovered: false,
    };
  }
  if (mask === 15) {
    return {
      insidePolys: [[c0, c1, c2, c3]],
      outsidePolys: [],
      segments: [],
      fullyCovered: true,
    };
  }

  const eT = () => canonicalEdgeCross(c0, v0, c1, v1);
  const eR = () => canonicalEdgeCross(c1, v1, c2, v2);
  const eB = () => canonicalEdgeCross(c2, v2, c3, v3Val);
  const eL = () => canonicalEdgeCross(c3, v3Val, c0, v0);

  switch (mask) {
    case 8: {
      const t = eT();
      const l = eL();
      return { insidePolys: [[c0, t, l]], outsidePolys: [[t, c1, c2, c3, l]], segments: [{ a: l, b: t }], fullyCovered: false };
    }
    case 4: {
      const t = eT();
      const r = eR();
      return { insidePolys: [[t, c1, r]], outsidePolys: [[c0, t, r, c2, c3]], segments: [{ a: t, b: r }], fullyCovered: false };
    }
    case 2: {
      const r = eR();
      const b = eB();
      return { insidePolys: [[r, c2, b]], outsidePolys: [[c0, c1, r, b, c3]], segments: [{ a: r, b: b }], fullyCovered: false };
    }
    case 1: {
      const b = eB();
      const l = eL();
      return { insidePolys: [[b, c3, l]], outsidePolys: [[c0, c1, c2, b, l]], segments: [{ a: b, b: l }], fullyCovered: false };
    }
    case 12: {
      const r = eR();
      const l = eL();
      return { insidePolys: [[c0, c1, r, l]], outsidePolys: [[l, r, c2, c3]], segments: [{ a: l, b: r }], fullyCovered: false };
    }
    case 6: {
      const t = eT();
      const b = eB();
      return { insidePolys: [[t, c1, c2, b]], outsidePolys: [[c0, t, b, c3]], segments: [{ a: t, b: b }], fullyCovered: false };
    }
    case 3: {
      const l = eL();
      const r = eR();
      return { insidePolys: [[l, r, c2, c3]], outsidePolys: [[c0, c1, r, l]], segments: [{ a: r, b: l }], fullyCovered: false };
    }
    case 9: {
      const t = eT();
      const b = eB();
      return { insidePolys: [[c0, t, b, c3]], outsidePolys: [[t, c1, c2, b]], segments: [{ a: b, b: t }], fullyCovered: false };
    }
    case 14: {
      const b = eB();
      const l = eL();
      return { insidePolys: [[c0, c1, c2, b, l]], outsidePolys: [[b, c3, l]], segments: [{ a: l, b: b }], fullyCovered: false };
    }
    case 13: {
      const r = eR();
      const b = eB();
      return { insidePolys: [[c0, c1, r, b, c3]], outsidePolys: [[r, c2, b]], segments: [{ a: b, b: r }], fullyCovered: false };
    }
    case 11: {
      const t = eT();
      const r = eR();
      return { insidePolys: [[c0, t, r, c2, c3]], outsidePolys: [[t, c1, r]], segments: [{ a: r, b: t }], fullyCovered: false };
    }
    case 7: {
      const t = eT();
      const l = eL();
      return { insidePolys: [[t, c1, c2, c3, l]], outsidePolys: [[c0, t, l]], segments: [{ a: t, b: l }], fullyCovered: false };
    }
    case 10: {
      const t = eT();
      const r = eR();
      const b = eB();
      const l = eL();
      if (evalCenter() >= 0.5) {
        return {
          insidePolys: [[c0, t, r, c2, b, l]],
          outsidePolys: [[t, c1, r], [b, c3, l]],
          segments: [{ a: r, b: t }, { a: l, b: b }],
          fullyCovered: false,
        };
      }
      return {
        insidePolys: [[c0, t, l], [r, c2, b]],
        outsidePolys: [[t, c1, r, b, c3, l]],
        segments: [{ a: l, b: t }, { a: r, b: b }],
        fullyCovered: false,
      };
    }
    case 5: {
      const t = eT();
      const r = eR();
      const b = eB();
      const l = eL();
      if (evalCenter() >= 0.5) {
        return {
          insidePolys: [[t, c1, r, b, c3, l]],
          outsidePolys: [[c0, t, l], [r, c2, b]],
          segments: [{ a: t, b: l }, { a: b, b: r }],
          fullyCovered: false,
        };
      }
      return {
        insidePolys: [[t, c1, r], [b, c3, l]],
        outsidePolys: [[c0, t, l, b, c2, r]],
        segments: [{ a: t, b: r }, { a: b, b: l }],
        fullyCovered: false,
      };
    }
    default:
      return { insidePolys: [], outsidePolys: [[c0, c1, c2, c3]], segments: [], fullyCovered: false };
  }
}

export function buildNaturalZoneTerrainGeometry(
  zone: ZoneState,
  options: NaturalTerrainOptions,
): THREE.BufferGeometry {
  const terrainBuilder = new GeometryBuilder();
  const pins = options.pins ?? createZoneStructuralPins(zone);
  const field = createNaturalTerrainField(zone, { ...options, pins });

  const minGridX = options.minGridX ?? -VALLEY_SKIRT_MARGIN;
  const maxGridX = options.maxGridX ?? zone.width + VALLEY_SKIRT_MARGIN;
  const minGridY = options.minGridY ?? -VALLEY_SKIRT_MARGIN;
  const maxGridY = options.maxGridY ?? zone.height + VALLEY_SKIRT_MARGIN;
  const gridW = maxGridX - minGridX;
  const gridH = maxGridY - minGridY;
  const tileCount = gridW * gridH;

  const isStairFlag = new Uint8Array(tileCount);
  const isElev0ChannelFlag = new Uint8Array(tileCount);
  const isShorelineFlag = new Uint8Array(tileCount);
  const isElevWaterFlag = new Uint8Array(tileCount);
  const isCliffBoundaryFlag = new Uint8Array(tileCount);
  const isWoodPorchFlag = new Uint8Array(tileCount);
  const emitted = new Uint8Array(tileCount);

  const idxOf = (tx: number, ty: number) => (ty - minGridY) * gridW + (tx - minGridX);

  for (let ty = minGridY; ty < maxGridY; ty += 1) {
    for (let tx = minGridX; tx < maxGridX; tx += 1) {
      const idx = idxOf(tx, ty);
      const cell = options.getCell(tx, ty);
      if (!cell) continue;
      if (
        tx >= 0 &&
        tx < zone.width &&
        ty >= 0 &&
        ty < zone.height &&
        findStairRunAt(zone, tx, ty) !== undefined
      ) {
        isStairFlag[idx] = 1;
        continue;
      }
      if (cell.ground === 'water' && cell.elevation > 0) {
        isElevWaterFlag[idx] = 1;
        continue;
      }
      if (cell.ground === 'wood' && cell.elevation === 0 && options.getSurfaceY(tx, ty, cell) > 0.01) {
        isWoodPorchFlag[idx] = 1;
        continue;
      }
      if (cell.elevation === 0 && options.isChannel(tx, ty, cell)) {
        isElev0ChannelFlag[idx] = 1;
      }
    }
  }

  for (let ty = minGridY; ty < maxGridY; ty += 1) {
    for (let tx = minGridX; tx < maxGridX; tx += 1) {
      const idx = idxOf(tx, ty);
      const cell = options.getCell(tx, ty);
      if (!cell) continue;
      if (isStairFlag[idx] || isElevWaterFlag[idx] || isWoodPorchFlag[idx]) continue;

      if (cell.elevation === 0) {
        let nearChan = isElev0ChannelFlag[idx] === 1;
        for (let dz = -1; dz <= 1 && !nearChan; dz += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const nx = tx + dx;
            const nz = ty + dz;
            if (nx < minGridX || nx >= maxGridX || nz < minGridY || nz >= maxGridY) continue;
            if (isElev0ChannelFlag[idxOf(nx, nz)] === 1) {
              nearChan = true;
              break;
            }
          }
        }
        if (nearChan) isShorelineFlag[idx] = 1;
      }

      let hasDiffElev = false;
      for (let dz = -1; dz <= 1 && !hasDiffElev; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dz === 0) continue;
          const n = options.getCell(tx + dx, ty + dz);
          if (n && n.elevation !== cell.elevation) {
            hasDiffElev = true;
          }
        }
      }
      if (hasDiffElev) {
        isCliffBoundaryFlag[idx] = 1;
      }
    }
  }

  const stairCheeks: Array<{ x: number; z: number }> = [];
  for (const run of ZONE_STAIR_RUNS) {
    if (run.zoneId !== zone.id) continue;
    stairCheeks.push({ x: run.xMin, z: run.stairY }, { x: run.xMax + 1, z: run.stairY });
  }
  const spoutPins = pins.filter((p) => p.kind === 'waterfall_spout');

  const getSpoutDamp = (px: number, pz: number): number => {
    let damp = 1;
    for (const sp of spoutPins) {
      const margin = sp.margin ?? 0.65;
      const d = rectDistance(px, pz, sp);
      if (d <= margin) return 0;
      damp = Math.min(damp, smoothstep(margin, margin + 0.45, d));
    }
    return damp;
  };

  const getStairCheekDamp = (px: number, pz: number): number => {
    let damp = 1;
    for (const c of stairCheeks) {
      const d = Math.hypot(px - c.x, pz - c.z);
      if (d < 0.45) {
        damp = Math.min(damp, smoothstep(0, 0.45, d));
      }
    }
    return damp;
  };

  const emitOuterSkirtWalls = (tx: number, ty: number, yTop: number) => {
    const skirtUv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.cliff, 0, 0, 16, 16);
    if (tx === minGridX) {
      terrainBuilder.addQuad(
        v3(tx, yTop, ty),
        v3(tx, yTop, ty + 1),
        v3(tx, -2.0, ty + 1),
        v3(tx, -2.0, ty),
        v3(-1, 0, 0),
        skirtUv.u0,
        skirtUv.v0,
        skirtUv.u1,
        skirtUv.v1,
      );
    }
    if (tx === maxGridX - 1) {
      terrainBuilder.addQuad(
        v3(tx + 1, yTop, ty + 1),
        v3(tx + 1, yTop, ty),
        v3(tx + 1, -2.0, ty),
        v3(tx + 1, -2.0, ty + 1),
        v3(1, 0, 0),
        skirtUv.u0,
        skirtUv.v0,
        skirtUv.u1,
        skirtUv.v1,
      );
    }
    if (ty === minGridY) {
      terrainBuilder.addQuad(
        v3(tx + 1, yTop, ty),
        v3(tx, yTop, ty),
        v3(tx, -2.0, ty),
        v3(tx + 1, -2.0, ty),
        v3(0, 0, -1),
        skirtUv.u0,
        skirtUv.v0,
        skirtUv.u1,
        skirtUv.v1,
      );
    }
    if (ty === maxGridY - 1) {
      terrainBuilder.addQuad(
        v3(tx, yTop, ty + 1),
        v3(tx + 1, yTop, ty + 1),
        v3(tx + 1, -2.0, ty + 1),
        v3(tx, -2.0, ty + 1),
        v3(0, 0, 1),
        skirtUv.u0,
        skirtUv.v0,
        skirtUv.u1,
        skirtUv.v1,
      );
    }
  };

  const emitVerticalEdgeWall = (
    tx: number,
    ty: number,
    cell: NaturalTerrainCell,
    yTop: number,
    dx: number,
    dy: number,
    p0: Vec3Tuple,
    p1: Vec3Tuple,
    normal: Vec3Tuple,
  ) => {
    const nx = tx + dx;
    const ny = ty + dy;
    const neighbor = options.getCell(nx, ny);
    if (!neighbor) return;
    const nY = options.getSurfaceY(nx, ny, neighbor);
    if (yTop > nY + 0.01) {
      const drop = yTop - nY;
      const wallSlot = options.getWallSlot
        ? options.getWallSlot(cell, neighbor, nx, ny)
        : cell.ground === 'wood' && cell.elevation === 0
          ? TERRAIN_SLOTS.wood
          : TERRAIN_SLOTS.cliff;
      const wallUv = computeAtlasUVRect(
        TERRAIN_ATLAS_SPEC,
        wallSlot,
        0,
        0,
        16,
        Math.max(2, Math.min(32, drop * TEXELS_PER_TILE)),
      );
      terrainBuilder.addQuad(
        p0,
        p1,
        v3(p1.x, nY, p1.z),
        v3(p0.x, nY, p0.z),
        normal,
        wallUv.u0,
        wallUv.v0,
        wallUv.u1,
        wallUv.v1,
      );
    }
  };

  const contourSegmentsByTier: Record<1 | 2 | 3, ContourSegment[]> = { 1: [], 2: [], 3: [] };
  const tierCache = new Map<string, [number, number, number]>();
  const getCachedTiers = (vx: number, vz: number): [number, number, number] => {
    const key = `${Math.round(vx * 4)},${Math.round(vz * 4)}`;
    let cached = tierCache.get(key);
    if (!cached) {
      cached = [
        field.sampleTierField(1, vx, vz),
        field.sampleTierField(2, vx, vz),
        field.sampleTierField(3, vx, vz),
      ];
      tierCache.set(key, cached);
    }
    return cached;
  };

  const tierAt = (t: readonly [number, number, number]): number =>
    t[2] >= 0.5 ? 3 : t[1] >= 0.5 ? 2 : t[0] >= 0.5 ? 1 : 0;

  for (let ty = minGridY; ty < maxGridY; ty += 1) {
    for (let tx = minGridX; tx < maxGridX; tx += 1) {
      const idx = idxOf(tx, ty);
      if (!isCliffBoundaryFlag[idx] || isShorelineFlag[idx]) continue;
      const cell = options.getCell(tx, ty);
      if (!cell) continue;
      let touchesElevWater = false;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nCell = options.getCell(tx + dx, ty + dz);
        if (nCell && nCell.ground === 'water' && nCell.elevation > 0 && nCell.elevation === cell.elevation) {
          touchesElevWater = true;
          break;
        }
      }
      if (touchesElevWater) continue;
      let allMatchCell = true;
      for (let gz = 0; gz <= 2 && allMatchCell; gz += 1) {
        for (let gx = 0; gx <= 2; gx += 1) {
          if (tierAt(getCachedTiers(tx + gx * 0.5, ty + gz * 0.5)) !== cell.elevation) {
            allMatchCell = false;
            break;
          }
        }
      }
      if (allMatchCell) {
        isCliffBoundaryFlag[idx] = 0;
      }
    }
  }

  const shoreYCache = new Map<string, number>();
  const shoreNormCache = new Map<string, Vec3Tuple>();
  const getCachedShoreY = (vx: number, vz: number): number => {
    const key = `${Math.round(vx * 8)},${Math.round(vz * 8)}`;
    let y = shoreYCache.get(key);
    if (y === undefined) {
      y = field.sampleShorelineY(vx, vz);
      shoreYCache.set(key, y);
    }
    return y;
  };
  const getCachedShoreNorm = (vx: number, vz: number): Vec3Tuple => {
    const key = `${Math.round(vx * 8)},${Math.round(vz * 8)}`;
    let n = shoreNormCache.get(key);
    if (!n) {
      n = field.sampleShorelineNormal(vx, vz);
      shoreNormCache.set(key, n);
    }
    return n;
  };

  for (let ty = minGridY; ty < maxGridY; ty += 1) {
    for (let tx = minGridX; tx < maxGridX; tx += 1) {
      const idx = idxOf(tx, ty);
      if (emitted[idx]) continue;

      const cell = options.getCell(tx, ty);
      if (!cell) continue;

      if (isStairFlag[idx]) {
        buildZoneStairGeometry(terrainBuilder, zone, tx, ty);
        emitted[idx] = 1;
        continue;
      }

      if (isWoodPorchFlag[idx]) {
        const yTop = options.getSurfaceY(tx, ty, cell);
        const uv = computeAtlasUVRect(
          TERRAIN_ATLAS_SPEC,
          TERRAIN_SLOTS.wood,
          (tx & 1) * 16,
          (ty & 1) * 16,
          16,
          16,
        );
        terrainBuilder.addQuad(
          v3(tx, yTop, ty),
          v3(tx + 1, yTop, ty),
          v3(tx + 1, yTop, ty + 1),
          v3(tx, yTop, ty + 1),
          v3(0, 1, 0),
          uv.u0,
          uv.v0,
          uv.u1,
          uv.v1,
        );
        emitVerticalEdgeWall(tx, ty, cell, yTop, 0, -1, v3(tx + 1, yTop, ty), v3(tx, yTop, ty), v3(0, 0, -1));
        emitVerticalEdgeWall(tx, ty, cell, yTop, 0, 1, v3(tx, yTop, ty + 1), v3(tx + 1, yTop, ty + 1), v3(0, 0, 1));
        emitVerticalEdgeWall(tx, ty, cell, yTop, 1, 0, v3(tx + 1, yTop, ty + 1), v3(tx + 1, yTop, ty), v3(1, 0, 0));
        emitVerticalEdgeWall(tx, ty, cell, yTop, -1, 0, v3(tx, yTop, ty), v3(tx, yTop, ty + 1), v3(-1, 0, 0));
        emitOuterSkirtWalls(tx, ty, yTop);
        emitted[idx] = 1;
        continue;
      }

      if (isElevWaterFlag[idx]) {
        const yTop = options.getSurfaceY(tx, ty, cell);
        const nS = options.getCell(tx, ty + 1);
        const isSpoutLip = Boolean(nS && nS.elevation === 0 && getSpoutDamp(tx + 0.5, ty + 1) < 0.5);
        const zEnd = isSpoutLip ? ty + 0.97 : ty + 1;
        const uv = computeAtlasUVRect(
          TERRAIN_ATLAS_SPEC,
          TERRAIN_SLOTS.basin,
          (tx & 1) * 16,
          (ty & 1) * 16,
          16,
          16,
        );
        terrainBuilder.addQuad(
          v3(tx, yTop, ty),
          v3(tx + 1, yTop, ty),
          v3(tx + 1, yTop, zEnd),
          v3(tx, yTop, zEnd),
          v3(0, 1, 0),
          uv.u0,
          uv.v0,
          uv.u1,
          uv.v1,
          lerpRgbHex(0.75),
        );
        if (isSpoutLip) {
          const dropUv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.basin, 0, 0, 16, 16);
          terrainBuilder.addQuad(
            v3(tx, yTop, zEnd),
            v3(tx + 1, yTop, zEnd),
            v3(tx + 1, 0, zEnd),
            v3(tx, 0, zEnd),
            v3(0, 0, 1),
            dropUv.u0,
            dropUv.v0,
            dropUv.u1,
            dropUv.v1,
          );
          const lipGrassUv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.grass, 0, 0, 16, 4);
          terrainBuilder.addQuad(
            v3(tx, 0, zEnd),
            v3(tx + 1, 0, zEnd),
            v3(tx + 1, 0, ty + 1),
            v3(tx, 0, ty + 1),
            v3(0, 1, 0),
            lipGrassUv.u0,
            lipGrassUv.v0,
            lipGrassUv.u1,
            lipGrassUv.v1,
            0xffffff,
            0,
            0,
            0,
            0,
            1,
          );
        }
        emitOuterSkirtWalls(tx, ty, yTop);
        emitted[idx] = 1;
        continue;
      }

      if (isShorelineFlag[idx]) {
        const dxOut = tx < 0 ? -tx : tx >= zone.width ? tx - (zone.width - 1) : 0;
        const dzOut = ty < 0 ? -ty : ty >= zone.height ? ty - (zone.height - 1) : 0;
        const distOut = Math.hypot(dxOut, dzOut);
        const sub = distOut <= 1.2 ? 4 : distOut <= 4.5 ? 2 : 1;
        const step = 1 / sub;
        const depthSpan = BASIN_SHALLOW_Y - BASIN_DEEP_Y;
        const basinUv = computeAtlasUVRect(
          TERRAIN_ATLAS_SPEC,
          TERRAIN_SLOTS.basin,
          (tx & 1) * 16,
          (ty & 1) * 16,
          16,
          16,
        );
        const groundUv = computeAtlasUVRect(
          TERRAIN_ATLAS_SPEC,
          groundSlotFor(cell.ground),
          (tx & 1) * 16,
          (ty & 1) * 16,
          16,
          16,
        );
        const uSpanB = basinUv.u1 - basinUv.u0;
        const vSpanB = basinUv.v1 - basinUv.v0;
        const uSpanG = groundUv.u1 - groundUv.u0;
        const vSpanG = groundUv.v1 - groundUv.v0;

        let tileAllDry = true;
        let tileAllDeep = true;
        for (let gz = 0; gz <= sub; gz += 1) {
          for (let gx = 0; gx <= sub; gx += 1) {
            const wx = tx + gx * step;
            const wz = ty + gz * step;
            const w = field.sampleWaterField(wx, wz);
            if (w > 0.34) tileAllDry = false;
            if (w < 0.72 && getCachedShoreY(wx, wz) >= -0.18) tileAllDeep = false;
          }
        }

        const groundMode =
          cell.ground === 'grass' || cell.ground === 'dirt' || cell.ground === 'stone' ? 1 : 0;

        if (tileAllDry) {
          terrainBuilder.addQuad(
            v3(tx, 0, ty),
            v3(tx + 1, 0, ty),
            v3(tx + 1, 0, ty + 1),
            v3(tx, 0, ty + 1),
            v3(0, 1, 0),
            groundUv.u0,
            groundUv.v0,
            groundUv.u1,
            groundUv.v1,
            0xffffff,
            0,
            0,
            0,
            0,
            groundMode,
          );
          emitOuterSkirtWalls(tx, ty, 0);
          emitted[idx] = 1;
          continue;
        }

        const emitShoreSubQuad = (x0: number, z0: number, qStep: number, canSplit: boolean) => {
          const x1 = x0 + qStep;
          const z1 = z0 + qStep;
          const relX0 = x0 - tx;
          const relZ0 = z0 - ty;
          const relX1 = x1 - tx;
          const relZ1 = z1 - ty;

          const w00 = field.sampleWaterField(x0, z0);
          const w10 = field.sampleWaterField(x1, z0);
          const w11 = field.sampleWaterField(x1, z1);
          const w01 = field.sampleWaterField(x0, z1);

          const y00 = getCachedShoreY(x0, z0);
          const y10 = getCachedShoreY(x1, z0);
          const y11 = getCachedShoreY(x1, z1);
          const y01 = getCachedShoreY(x0, z1);

          const maxY = Math.max(y00, y10, y11, y01);
          const minY = Math.min(y00, y10, y11, y01);

          if (canSplit && maxY >= -0.18 && minY < -0.58) {
            const half = qStep * 0.5;
            for (let sz = 0; sz < 2; sz += 1) {
              for (let sx = 0; sx < 2; sx += 1) {
                emitShoreSubQuad(x0 + sx * half, z0 + sz * half, half, false);
              }
            }
            return;
          }

          const allDry = w00 <= 0.34 && w10 <= 0.34 && w11 <= 0.34 && w01 <= 0.34;
          const allDeep = (w00 >= 0.72 && w10 >= 0.72 && w11 >= 0.72 && w01 >= 0.72) || maxY < -0.18;

          if (allDry) {
            terrainBuilder.addQuad(
              v3(x0, 0, z0),
              v3(x1, 0, z0),
              v3(x1, 0, z1),
              v3(x0, 0, z1),
              v3(0, 1, 0),
              groundUv.u0 + relX0 * uSpanG,
              groundUv.v0 + relZ0 * vSpanG,
              groundUv.u0 + relX1 * uSpanG,
              groundUv.v0 + relZ1 * vSpanG,
              0xffffff,
              0,
              0,
              0,
              0,
              groundMode,
            );
            return;
          }

          const n00 = getCachedShoreNorm(x0, z0);
          const n10 = getCachedShoreNorm(x1, z0);
          const n11 = getCachedShoreNorm(x1, z1);
          const n01 = getCachedShoreNorm(x0, z1);

          if (allDeep) {
            terrainBuilder.addSmoothShadedQuad(
              v3(x0, y00, z0),
              v3(x1, y10, z0),
              v3(x1, y11, z1),
              v3(x0, y01, z1),
              n00,
              n10,
              n11,
              n01,
              basinUv.u0 + relX0 * uSpanB,
              basinUv.v0 + relZ0 * vSpanB,
              basinUv.u0 + relX1 * uSpanB,
              basinUv.v0 + relZ1 * vSpanB,
              lerpRgbHex((BASIN_SHALLOW_Y - y00) / depthSpan),
              lerpRgbHex((BASIN_SHALLOW_Y - y10) / depthSpan),
              lerpRgbHex((BASIN_SHALLOW_Y - y11) / depthSpan),
              lerpRgbHex((BASIN_SHALLOW_Y - y01) / depthSpan),
              0,
            );
            return;
          }

          const c00 = w00 >= 0.72 ? lerpRgbHex((BASIN_SHALLOW_Y - y00) / depthSpan) : 0xffffff;
          const c10 = w10 >= 0.72 ? lerpRgbHex((BASIN_SHALLOW_Y - y10) / depthSpan) : 0xffffff;
          const c11 = w11 >= 0.72 ? lerpRgbHex((BASIN_SHALLOW_Y - y11) / depthSpan) : 0xffffff;
          const c01 = w01 >= 0.72 ? lerpRgbHex((BASIN_SHALLOW_Y - y01) / depthSpan) : 0xffffff;
          terrainBuilder.addSmoothShadedQuad(
            v3(x0, y00, z0),
            v3(x1, y10, z0),
            v3(x1, y11, z1),
            v3(x0, y01, z1),
            n00,
            n10,
            n11,
            n01,
            groundUv.u0 + relX0 * uSpanG,
            groundUv.v0 + relZ0 * vSpanG,
            groundUv.u0 + relX1 * uSpanG,
            groundUv.v0 + relZ1 * vSpanG,
            c00,
            c10,
            c11,
            c01,
            2,
          );
        };

        if (tileAllDeep) {
          const deepSub = distOut === 0 && sub >= 4 ? 2 : 1;
          const deepStep = 1 / deepSub;
          for (let sz = 0; sz < deepSub; sz += 1) {
            for (let sx = 0; sx < deepSub; sx += 1) {
              emitShoreSubQuad(tx + sx * deepStep, ty + sz * deepStep, deepStep, false);
            }
          }
          emitOuterSkirtWalls(tx, ty, getCachedShoreY(tx + 0.5, ty + 0.5));
          emitted[idx] = 1;
          continue;
        }

        if (sub === 1) {
          emitShoreSubQuad(tx, ty, 1, true);
          emitOuterSkirtWalls(tx, ty, getCachedShoreY(tx + 0.5, ty + 0.5));
          emitted[idx] = 1;
          continue;
        }

        const quadStep = 0.5;
        const subPerQuad = sub / 2;
        const qDryMask: boolean[] = [false, false, false, false];
        const qDeepMask: boolean[] = [false, false, false, false];
        if (subPerQuad > 1) {
          for (let qz = 0; qz < 2; qz += 1) {
            for (let qx = 0; qx < 2; qx += 1) {
              const qx0 = tx + qx * quadStep;
              const qz0 = ty + qz * quadStep;
              let qAllDry = true;
              let qAllDeep = true;
              for (let gz = 0; gz <= subPerQuad && (qAllDry || qAllDeep); gz += 1) {
                for (let gx = 0; gx <= subPerQuad; gx += 1) {
                  const sx = qx0 + gx * step;
                  const sz = qz0 + gz * step;
                  const w = field.sampleWaterField(sx, sz);
                  if (w > 0.34) qAllDry = false;
                  if (w < 0.72 && getCachedShoreY(sx, sz) >= -0.18) qAllDeep = false;
                }
              }
              const qIdx = qz * 2 + qx;
              qDryMask[qIdx] = qAllDry;
              qDeepMask[qIdx] = qAllDeep;
            }
          }
        }

        for (let qz = 0; qz < 2; qz += 1) {
          const qz0 = ty + qz * quadStep;
          const rowDry = qDryMask[qz * 2] && qDryMask[qz * 2 + 1];
          if (rowDry) {
            terrainBuilder.addQuad(
              v3(tx, 0, qz0),
              v3(tx + 1, 0, qz0),
              v3(tx + 1, 0, qz0 + quadStep),
              v3(tx, 0, qz0 + quadStep),
              v3(0, 1, 0),
              groundUv.u0,
              groundUv.v0 + qz * quadStep * vSpanG,
              groundUv.u1,
              groundUv.v0 + (qz + 1) * quadStep * vSpanG,
              0xffffff,
              0,
              0,
              0,
              0,
              groundMode,
            );
            continue;
          }

          const rowDeep =
            qDeepMask[qz * 2] &&
            qDeepMask[qz * 2 + 1] &&
            Math.abs(
              getCachedShoreY(tx + 0.5, qz0) -
                0.5 * (getCachedShoreY(tx, qz0) + getCachedShoreY(tx + 1, qz0)),
            ) < 0.008 &&
            Math.abs(
              getCachedShoreY(tx + 0.5, qz0 + quadStep) -
                0.5 * (getCachedShoreY(tx, qz0 + quadStep) + getCachedShoreY(tx + 1, qz0 + quadStep)),
            ) < 0.008;
          if (rowDeep) {
            const y00 = getCachedShoreY(tx, qz0);
            const y10 = getCachedShoreY(tx + 1, qz0);
            const y11 = getCachedShoreY(tx + 1, qz0 + quadStep);
            const y01 = getCachedShoreY(tx, qz0 + quadStep);
            terrainBuilder.addSmoothShadedQuad(
              v3(tx, y00, qz0),
              v3(tx + 1, y10, qz0),
              v3(tx + 1, y11, qz0 + quadStep),
              v3(tx, y01, qz0 + quadStep),
              getCachedShoreNorm(tx, qz0),
              getCachedShoreNorm(tx + 1, qz0),
              getCachedShoreNorm(tx + 1, qz0 + quadStep),
              getCachedShoreNorm(tx, qz0 + quadStep),
              basinUv.u0,
              basinUv.v0 + qz * quadStep * vSpanB,
              basinUv.u1,
              basinUv.v0 + (qz + 1) * quadStep * vSpanB,
              lerpRgbHex((BASIN_SHALLOW_Y - y00) / depthSpan),
              lerpRgbHex((BASIN_SHALLOW_Y - y10) / depthSpan),
              lerpRgbHex((BASIN_SHALLOW_Y - y11) / depthSpan),
              lerpRgbHex((BASIN_SHALLOW_Y - y01) / depthSpan),
              0,
            );
            continue;
          }

          for (let qx = 0; qx < 2; qx += 1) {
            const qx0 = tx + qx * quadStep;
            const qIdx = qz * 2 + qx;
            if (qDryMask[qIdx] || qDeepMask[qIdx]) {
              emitShoreSubQuad(qx0, qz0, quadStep, false);
              continue;
            }

            for (let sz = 0; sz < subPerQuad; sz += 1) {
              const rz0 = qz0 + sz * step;
              const rz1 = rz0 + step;
              if (
                subPerQuad === 2 &&
                field.sampleWaterField(qx0, rz0) <= 0.34 &&
                field.sampleWaterField(qx0 + step, rz0) <= 0.34 &&
                field.sampleWaterField(qx0 + quadStep, rz0) <= 0.34 &&
                field.sampleWaterField(qx0, rz1) <= 0.34 &&
                field.sampleWaterField(qx0 + step, rz1) <= 0.34 &&
                field.sampleWaterField(qx0 + quadStep, rz1) <= 0.34
              ) {
                const relX0 = qx0 - tx;
                const relZ0 = rz0 - ty;
                terrainBuilder.addQuad(
                  v3(qx0, 0, rz0),
                  v3(qx0 + quadStep, 0, rz0),
                  v3(qx0 + quadStep, 0, rz1),
                  v3(qx0, 0, rz1),
                  v3(0, 1, 0),
                  groundUv.u0 + relX0 * uSpanG,
                  groundUv.v0 + relZ0 * vSpanG,
                  groundUv.u0 + (relX0 + quadStep) * uSpanG,
                  groundUv.v0 + (relZ0 + step) * vSpanG,
                  0xffffff,
                  0,
                  0,
                  0,
                  0,
                  groundMode,
                );
                continue;
              }
              if (
                subPerQuad === 2 &&
                Math.max(
                  getCachedShoreY(qx0, rz0),
                  getCachedShoreY(qx0 + step, rz0),
                  getCachedShoreY(qx0 + quadStep, rz0),
                  getCachedShoreY(qx0, rz1),
                  getCachedShoreY(qx0 + step, rz1),
                  getCachedShoreY(qx0 + quadStep, rz1),
                ) < -0.18 &&
                Math.abs(
                  getCachedShoreY(qx0 + step, rz0) -
                    0.5 * (getCachedShoreY(qx0, rz0) + getCachedShoreY(qx0 + quadStep, rz0)),
                ) < 0.008 &&
                Math.abs(
                  getCachedShoreY(qx0 + step, rz1) -
                    0.5 * (getCachedShoreY(qx0, rz1) + getCachedShoreY(qx0 + quadStep, rz1)),
                ) < 0.008
              ) {
                const y00 = getCachedShoreY(qx0, rz0);
                const y10 = getCachedShoreY(qx0 + quadStep, rz0);
                const y11 = getCachedShoreY(qx0 + quadStep, rz1);
                const y01 = getCachedShoreY(qx0, rz1);
                const relX0 = qx0 - tx;
                const relZ0 = rz0 - ty;
                terrainBuilder.addSmoothShadedQuad(
                  v3(qx0, y00, rz0),
                  v3(qx0 + quadStep, y10, rz0),
                  v3(qx0 + quadStep, y11, rz1),
                  v3(qx0, y01, rz1),
                  getCachedShoreNorm(qx0, rz0),
                  getCachedShoreNorm(qx0 + quadStep, rz0),
                  getCachedShoreNorm(qx0 + quadStep, rz1),
                  getCachedShoreNorm(qx0, rz1),
                  basinUv.u0 + relX0 * uSpanB,
                  basinUv.v0 + relZ0 * vSpanB,
                  basinUv.u0 + (relX0 + quadStep) * uSpanB,
                  basinUv.v0 + (relZ0 + step) * vSpanB,
                  lerpRgbHex((BASIN_SHALLOW_Y - y00) / depthSpan),
                  lerpRgbHex((BASIN_SHALLOW_Y - y10) / depthSpan),
                  lerpRgbHex((BASIN_SHALLOW_Y - y11) / depthSpan),
                  lerpRgbHex((BASIN_SHALLOW_Y - y01) / depthSpan),
                  0,
                );
                continue;
              }
              for (let sx = 0; sx < subPerQuad; sx += 1) {
                emitShoreSubQuad(qx0 + sx * step, rz0, step, sub < 4);
              }
            }
          }
        }
        emitOuterSkirtWalls(tx, ty, getCachedShoreY(tx + 0.5, ty + 0.5));
        emitted[idx] = 1;
        continue;
      }

      if (isCliffBoundaryFlag[idx]) {
        const dxOut = tx < 0 ? -tx : tx >= zone.width ? tx - (zone.width - 1) : 0;
        const dzOut = ty < 0 ? -ty : ty >= zone.height ? ty - (zone.height - 1) : 0;
        const distOut = Math.hypot(dxOut, dzOut);
        const subCount = distOut <= 1.2 ? 2 : 1;
        const subStep = 1 / subCount;

        const pickGroundAt = (gx: number, gz: number): TileGround => {
          const gCell = options.getCell(Math.floor(gx), Math.floor(gz));
          return gCell && gCell.ground !== 'water' ? gCell.ground : cell.ground === 'water' ? 'stone' : cell.ground;
        };

        let uniformTier = -1;
        {
          const firstTier = tierAt(getCachedTiers(tx, ty));
          let same = true;
          for (let gz = 0; gz <= subCount && same; gz += 1) {
            for (let gx = 0; gx <= subCount; gx += 1) {
              if (tierAt(getCachedTiers(tx + gx * subStep, ty + gz * subStep)) !== firstTier) {
                same = false;
                break;
              }
            }
          }
          if (same) uniformTier = firstTier;
        }

        if (uniformTier >= 0) {
          const g = pickGroundAt(tx + 0.5, ty + 0.5);
          const uv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, groundSlotFor(g), 0, 0, 16, 16);
          const mode = g === 'grass' || g === 'dirt' || g === 'stone' ? 1 : 0;
          const uY = uniformTier * ELEVATION_HEIGHT;
          terrainBuilder.addQuad(
            v3(tx, uY, ty),
            v3(tx + 1, uY, ty),
            v3(tx + 1, uY, ty + 1),
            v3(tx, uY, ty + 1),
            v3(0, 1, 0),
            uv.u0,
            uv.v0,
            uv.u1,
            uv.v1,
            0xffffff,
            0,
            0,
            0,
            0,
            mode,
          );
        } else {
          for (let sz = 0; sz < subCount; sz += 1) {
            for (let sx = 0; sx < subCount; sx += 1) {
              const x0 = tx + sx * subStep;
              const z0 = ty + sz * subStep;
              const x1 = x0 + subStep;
              const z1 = z0 + subStep;

              const t00 = getCachedTiers(x0, z0);
              const t10 = getCachedTiers(x1, z0);
              const t11 = getCachedTiers(x1, z1);
              const t01 = getCachedTiers(x0, z1);

              const m1 = marchSubCell(x0, x1, z0, z1, t00[0], t10[0], t11[0], t01[0], () =>
                field.sampleTierField(1, (x0 + x1) * 0.5, (z0 + z1) * 0.5),
              );
              const m2 = marchSubCell(x0, x1, z0, z1, t00[1], t10[1], t11[1], t01[1], () =>
                field.sampleTierField(2, (x0 + x1) * 0.5, (z0 + z1) * 0.5),
              );
              const m3 = marchSubCell(x0, x1, z0, z1, t00[2], t10[2], t11[2], t01[2], () =>
                field.sampleTierField(3, (x0 + x1) * 0.5, (z0 + z1) * 0.5),
              );

              if (!m2.fullyCovered) {
                if (m1.outsidePolys.length > 0) {
                  for (const poly of m1.outsidePolys) {
                    emitConvexFan(terrainBuilder, poly, 0, pickGroundAt((x0 + x1) * 0.5, (z0 + z1) * 0.5));
                  }
                }
                for (const poly of m1.insidePolys) {
                  emitConvexFan(
                    terrainBuilder,
                    poly,
                    ELEVATION_HEIGHT,
                    pickGroundAt((x0 + x1) * 0.5, (z0 + z1) * 0.5),
                  );
                }
              }
              if (!m3.fullyCovered) {
                for (const poly of m2.insidePolys) {
                  emitConvexFan(
                    terrainBuilder,
                    poly,
                    2 * ELEVATION_HEIGHT,
                    pickGroundAt((x0 + x1) * 0.5, (z0 + z1) * 0.5),
                  );
                }
              }
              for (const poly of m3.insidePolys) {
                emitConvexFan(
                  terrainBuilder,
                  poly,
                  3 * ELEVATION_HEIGHT,
                  pickGroundAt((x0 + x1) * 0.5, (z0 + z1) * 0.5),
                );
              }

              const pushSegments = (tier: 1 | 2 | 3, segs: ReadonlyArray<{ a: Pt2; b: Pt2 }>) => {
                for (const seg of segs) {
                  const dx = seg.b.x - seg.a.x;
                  const dz = seg.b.z - seg.a.z;
                  const len = Math.hypot(dx, dz);
                  if (len < 1e-4) continue;
                  const nOut = normalize2(-dz, dx);
                  const mx = (seg.a.x + seg.b.x) * 0.5;
                  const mz = (seg.a.z + seg.b.z) * 0.5;

                  if (tier < 3 && field.sampleTierField((tier + 1) as 2 | 3, mx - 0.04 * nOut.x, mz - 0.04 * nOut.z) >= 0.5) {
                    continue;
                  }

                  const dropToZero =
                    tier === 1 ||
                    field.sampleTierField((tier - 1) as 1 | 2, mx + 0.08 * nOut.x, mz + 0.08 * nOut.z) < 0.5;

                  const inCell = options.getCell(Math.floor(mx - 0.22 * nOut.x), Math.floor(mz - 0.22 * nOut.z));
                  const insideElevWater = Boolean(inCell && inCell.ground === 'water' && inCell.elevation > 0);
                  const insideGround: TileGround =
                    inCell && inCell.ground !== 'water' ? inCell.ground : cell.ground === 'water' ? 'stone' : cell.ground;
                  const insideTopY =
                    insideElevWater && inCell
                      ? options.getSurfaceY(Math.floor(mx - 0.22 * nOut.x), Math.floor(mz - 0.22 * nOut.z), inCell)
                      : tier * ELEVATION_HEIGHT;

                  contourSegmentsByTier[tier].push({
                    tier,
                    a: seg.a,
                    b: seg.b,
                    keyA: quantKey(seg.a),
                    keyB: quantKey(seg.b),
                    normal: nOut,
                    len,
                    insideGround,
                    insideElevWater,
                    insideTopY,
                    dropToZero,
                  });
                }
              };

              pushSegments(1, m1.segments);
              pushSegments(2, m2.segments);
              pushSegments(3, m3.segments);
            }
          }
        }

        for (const [dx, dy, p0, p1, n] of [
          [1, 0, v3(tx + 1, cell.elevation * ELEVATION_HEIGHT, ty + 1), v3(tx + 1, cell.elevation * ELEVATION_HEIGHT, ty), v3(1, 0, 0)],
          [-1, 0, v3(tx, cell.elevation * ELEVATION_HEIGHT, ty), v3(tx, cell.elevation * ELEVATION_HEIGHT, ty + 1), v3(-1, 0, 0)],
          [0, -1, v3(tx + 1, cell.elevation * ELEVATION_HEIGHT, ty), v3(tx, cell.elevation * ELEVATION_HEIGHT, ty), v3(0, 0, -1)],
          [0, 1, v3(tx, cell.elevation * ELEVATION_HEIGHT, ty + 1), v3(tx + 1, cell.elevation * ELEVATION_HEIGHT, ty + 1), v3(0, 0, 1)],
        ] as const) {
          const nCell = options.getCell(tx + dx, ty + dy);
          if (nCell && nCell.ground === 'water' && nCell.elevation > 0 && nCell.elevation === cell.elevation) {
            emitVerticalEdgeWall(tx, ty, cell, cell.elevation * ELEVATION_HEIGHT, dx, dy, p0, p1, n);
          }
        }

        emitOuterSkirtWalls(tx, ty, options.getSurfaceY(tx, ty, cell));
        emitted[idx] = 1;
        continue;
      }

      const isCoalesceableGround =
        cell.ground === 'grass' || cell.ground === 'dirt' || cell.ground === 'stone';
      const y00 = options.getSurfaceY(tx, ty, cell);

      const canCoalesceAt = (cx: number, cy: number): boolean => {
        if (cx < minGridX || cx >= maxGridX || cy < minGridY || cy >= maxGridY) return false;
        const cIdx = idxOf(cx, cy);
        if (
          emitted[cIdx] ||
          isStairFlag[cIdx] ||
          isElevWaterFlag[cIdx] ||
          isWoodPorchFlag[cIdx] ||
          isShorelineFlag[cIdx] ||
          isCliffBoundaryFlag[cIdx]
        ) {
          return false;
        }
        const c = options.getCell(cx, cy);
        if (!c || c.ground !== cell.ground || c.elevation !== cell.elevation) return false;
        return Math.abs(options.getSurfaceY(cx, cy, c) - y00) < 1e-4;
      };

      if (isCoalesceableGround && canCoalesceAt(tx, ty)) {
        let rectW = 1;
        while (rectW < 16 && canCoalesceAt(tx + rectW, ty)) {
          rectW += 1;
        }
        let rectH = 1;
        while (rectH < 16 && ty + rectH < maxGridY) {
          let rowOk = true;
          for (let rx = 0; rx < rectW; rx += 1) {
            if (!canCoalesceAt(tx + rx, ty + rectH)) {
              rowOk = false;
              break;
            }
          }
          if (!rowOk) break;
          rectH += 1;
        }

        if (rectW > 1 || rectH > 1) {
          for (let ry = 0; ry < rectH; ry += 1) {
            for (let rx = 0; rx < rectW; rx += 1) {
              const rxPos = tx + rx;
              const ryPos = ty + ry;
              emitted[idxOf(rxPos, ryPos)] = 1;
              if (
                rxPos === minGridX ||
                rxPos === maxGridX - 1 ||
                ryPos === minGridY ||
                ryPos === maxGridY - 1
              ) {
                emitOuterSkirtWalls(rxPos, ryPos, y00);
              }
            }
          }
          const uv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, groundSlotFor(cell.ground), 0, 0, 16, 16);
          terrainBuilder.addQuad(
            v3(tx, y00, ty),
            v3(tx + rectW, y00, ty),
            v3(tx + rectW, y00, ty + rectH),
            v3(tx, y00, ty + rectH),
            v3(0, 1, 0),
            uv.u0,
            uv.v0,
            uv.u1,
            uv.v1,
            0xffffff,
            0,
            0,
            0,
            0,
            1,
          );
          continue;
        }
      }

      const yTop = options.getSurfaceY(tx, ty, cell);
      const slot = cell.ground === 'water' ? TERRAIN_SLOTS.basin : groundSlotFor(cell.ground);
      const uv = computeAtlasUVRect(
        TERRAIN_ATLAS_SPEC,
        slot,
        (tx & 1) * 16,
        (ty & 1) * 16,
        16,
        16,
      );
      const flatMode =
        cell.ground === 'grass' || cell.ground === 'dirt' || cell.ground === 'stone' ? 1 : 0;
      terrainBuilder.addQuad(
        v3(tx, yTop, ty),
        v3(tx + 1, yTop, ty),
        v3(tx + 1, yTop, ty + 1),
        v3(tx, yTop, ty + 1),
        v3(0, 1, 0),
        uv.u0,
        uv.v0,
        uv.u1,
        uv.v1,
        0xffffff,
        0,
        0,
        0,
        0,
        flatMode,
      );
      emitVerticalEdgeWall(tx, ty, cell, yTop, 0, -1, v3(tx + 1, yTop, ty), v3(tx, yTop, ty), v3(0, 0, -1));
      emitVerticalEdgeWall(tx, ty, cell, yTop, 0, 1, v3(tx, yTop, ty + 1), v3(tx + 1, yTop, ty + 1), v3(0, 0, 1));
      emitVerticalEdgeWall(tx, ty, cell, yTop, 1, 0, v3(tx + 1, yTop, ty + 1), v3(tx + 1, yTop, ty), v3(1, 0, 0));
      emitVerticalEdgeWall(tx, ty, cell, yTop, -1, 0, v3(tx, yTop, ty), v3(tx, yTop, ty + 1), v3(-1, 0, 0));
      emitOuterSkirtWalls(tx, ty, yTop);
      emitted[idx] = 1;
    }
  }

  for (const tier of [1, 2, 3] as const) {
    const segs = contourSegmentsByTier[tier];
    if (segs.length === 0) continue;

    const accumNormals = new Map<string, { x: number; z: number }>();
    const byStart = new Map<string, ContourSegment[]>();
    const hasIncoming = new Set<string>();

    for (const seg of segs) {
      const aAcc = accumNormals.get(seg.keyA) ?? { x: 0, z: 0 };
      aAcc.x += seg.normal.x;
      aAcc.z += seg.normal.z;
      accumNormals.set(seg.keyA, aAcc);

      const bAcc = accumNormals.get(seg.keyB) ?? { x: 0, z: 0 };
      bAcc.x += seg.normal.x;
      bAcc.z += seg.normal.z;
      accumNormals.set(seg.keyB, bAcc);

      const list = byStart.get(seg.keyA);
      if (list) {
        list.push(seg);
      } else {
        byStart.set(seg.keyA, [seg]);
      }
      hasIncoming.add(seg.keyB);
    }

    const vertexNorm = new Map<string, { x: number; z: number }>();
    for (const [k, acc] of accumNormals) {
      vertexNorm.set(k, normalize2(acc.x, acc.z));
    }

    const segArcStart = new Map<ContourSegment, number>();
    const visited = new Set<ContourSegment>();

    const walkChain = (startSeg: ContourSegment) => {
      let cur: ContourSegment | undefined = startSeg;
      let arc = 0;
      while (cur && !visited.has(cur)) {
        visited.add(cur);
        segArcStart.set(cur, arc);
        arc += cur.len;
        const candidates = byStart.get(cur.keyB);
        cur = candidates?.find((s) => !visited.has(s));
      }
    };

    for (const seg of segs) {
      if (!hasIncoming.has(seg.keyA) && !visited.has(seg)) {
        walkChain(seg);
      }
    }
    for (const seg of segs) {
      if (!visited.has(seg)) {
        walkChain(seg);
      }
    }

    for (const seg of segs) {
      const nA = vertexNorm.get(seg.keyA) ?? seg.normal;
      const nB = vertexNorm.get(seg.keyB) ?? seg.normal;

      const dampA = getStairCheekDamp(seg.a.x, seg.a.z) * getSpoutDamp(seg.a.x, seg.a.z);
      const dampB = getStairCheekDamp(seg.b.x, seg.b.z) * getSpoutDamp(seg.b.x, seg.b.z);
      const batterA = (seg.dropToZero && tier > 1 ? 0 : 0.15) * dampA;
      const batterB = (seg.dropToZero && tier > 1 ? 0 : 0.15) * dampB;

      const yTop = seg.insideTopY;
      const baseFloor = seg.dropToZero ? 0 : (tier - 1) * ELEVATION_HEIGHT;
      const yLowA =
        baseFloor === 0
          ? Math.min(0, getCachedShoreY(seg.a.x + nA.x * batterA, seg.a.z + nA.z * batterA) - 0.04)
          : baseFloor;
      const yLowB =
        baseFloor === 0
          ? Math.min(0, getCachedShoreY(seg.b.x + nB.x * batterB, seg.b.z + nB.z * batterB) - 0.04)
          : baseFloor;
      const effectiveLowA = yLowA < -0.045 ? yLowA : baseFloor;
      const effectiveLowB = yLowB < -0.045 ? yLowB : baseFloor;

      const rockNoiseA =
        Math.sin(seg.a.x * 7.3 + seg.a.z * 5.9 + tier * 2.1) * 0.55 +
        Math.cos(seg.a.x * 11.7 - seg.a.z * 8.3) * 0.45;
      const rockNoiseB =
        Math.sin(seg.b.x * 7.3 + seg.b.z * 5.9 + tier * 2.1) * 0.55 +
        Math.cos(seg.b.x * 11.7 - seg.b.z * 8.3) * 0.45;

      const midOutA = batterA * 0.48 + (0.015 + 0.015 * rockNoiseA) * (batterA / 0.15);
      const midOutB = batterB * 0.48 + (0.015 + 0.015 * rockNoiseB) * (batterB / 0.15);

      const yMidA = effectiveLowA + 0.52 * (yTop - effectiveLowA);
      const yMidB = effectiveLowB + 0.52 * (yTop - effectiveLowB);

      const pTopA = v3(seg.a.x, yTop, seg.a.z);
      const pTopB = v3(seg.b.x, yTop, seg.b.z);
      const pMidA = v3(seg.a.x + nA.x * midOutA, yMidA, seg.a.z + nA.z * midOutA);
      const pMidB = v3(seg.b.x + nB.x * midOutB, yMidB, seg.b.z + nB.z * midOutB);
      const pBaseA = v3(seg.a.x + nA.x * batterA, effectiveLowA, seg.a.z + nA.z * batterA);
      const pBaseB = v3(seg.b.x + nB.x * batterB, effectiveLowB, seg.b.z + nB.z * batterB);

      const computeFaceNormal = (a: Vec3Tuple, b: Vec3Tuple, c: Vec3Tuple): Vec3Tuple => {
        const ux = b.x - a.x;
        const uy = b.y - a.y;
        const uz = b.z - a.z;
        const vx = c.x - a.x;
        const vy = c.y - a.y;
        const vz = c.z - a.z;
        return normalize3(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      };

      let nUpper = computeFaceNormal(pTopA, pTopB, pMidA);
      if (nUpper.x * seg.normal.x + nUpper.z * seg.normal.z < 0) {
        nUpper = v3(-nUpper.x, -nUpper.y, -nUpper.z);
      }
      let nLower = computeFaceNormal(pMidA, pMidB, pBaseA);
      if (nLower.x * seg.normal.x + nLower.z * seg.normal.z < 0) {
        nLower = v3(-nLower.x, -nLower.y, -nLower.z);
      }

      const mx = (seg.a.x + seg.b.x) * 0.5;
      const mz = (seg.a.z + seg.b.z) * 0.5;
      const dxOutSeg = mx < 0 ? -mx : mx >= zone.width ? mx - zone.width : 0;
      const dzOutSeg = mz < 0 ? -mz : mz >= zone.height ? mz - zone.height : 0;
      const farSkirtSeg = Math.hypot(dxOutSeg, dzOutSeg) > 2.0;

      const arcA = segArcStart.get(seg) ?? 0;
      const texX0 = (arcA % 1.0) * TEXELS_PER_TILE;
      const texW = Math.max(0.5, seg.len * TEXELS_PER_TILE);
      const wallSlot = seg.insideElevWater ? TERRAIN_SLOTS.basin : TERRAIN_SLOTS.cliff;

      if (farSkirtSeg) {
        const nSingle = computeFaceNormal(pTopA, pTopB, pBaseA);
        const fixedNormal =
          nSingle.x * seg.normal.x + nSingle.z * seg.normal.z < 0
            ? v3(-nSingle.x, -nSingle.y, -nSingle.z)
            : nSingle;
        const totalTexH = Math.max(
          4,
          Math.min(28, (yTop - (effectiveLowA + effectiveLowB) * 0.5) * TEXELS_PER_TILE),
        );
        const uvSingle = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, wallSlot, texX0, 4, texW, totalTexH);
        terrainBuilder.addShadedQuad(
          pTopA,
          pTopB,
          pBaseB,
          pBaseA,
          fixedNormal,
          uvSingle.u0,
          uvSingle.v0,
          uvSingle.u1,
          uvSingle.v1,
          0xffffff,
          0xffffff,
          0xc7c7c7,
          0xc7c7c7,
          0,
        );
      } else {
        const upperTexH = Math.max(2, Math.min(14, (yTop - (yMidA + yMidB) * 0.5) * TEXELS_PER_TILE));
        const lowerTexH = Math.max(
          2,
          Math.min(14, ((yMidA + yMidB) * 0.5 - (effectiveLowA + effectiveLowB) * 0.5) * TEXELS_PER_TILE),
        );
        const uvUpper = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, wallSlot, texX0, 4, texW, upperTexH);
        const uvLower = computeAtlasUVRect(
          TERRAIN_ATLAS_SPEC,
          wallSlot,
          texX0,
          4 + upperTexH,
          texW,
          lowerTexH,
        );

        terrainBuilder.addShadedQuad(
          pTopA,
          pTopB,
          pMidB,
          pMidA,
          nUpper,
          uvUpper.u0,
          uvUpper.v0,
          uvUpper.u1,
          uvUpper.v1,
          0xffffff,
          0xffffff,
          0xf2f2f2,
          0xf2f2f2,
          0,
        );
        terrainBuilder.addShadedQuad(
          pMidA,
          pMidB,
          pBaseB,
          pBaseA,
          nLower,
          uvLower.u0,
          uvLower.v0,
          uvLower.u1,
          uvLower.v1,
          0xf2f2f2,
          0xf2f2f2,
          0xc7c7c7,
          0xc7c7c7,
          0,
        );
      }

      if (baseFloor === 0 && !farSkirtSeg) {
        const apronUv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.grass, 0, 0, 16, 16);
        terrainBuilder.addQuad(
          v3(seg.a.x - nA.x * 0.24, baseFloor, seg.a.z - nA.z * 0.24),
          v3(seg.b.x - nB.x * 0.24, baseFloor, seg.b.z - nB.z * 0.24),
          v3(seg.b.x, baseFloor, seg.b.z),
          v3(seg.a.x, baseFloor, seg.a.z),
          v3(0, 1, 0),
          apronUv.u0,
          apronUv.v0,
          apronUv.u1,
          apronUv.v1,
          0xffffff,
          0,
          0,
          0,
          0,
          1,
        );
      }

      if (!seg.insideElevWater && !farSkirtSeg) {
        if (seg.insideGround === 'stone') {
          const projA = 0.04 * dampA;
          const projB = 0.04 * dampB;
          if (projA > 0.004 || projB > 0.004) {
            const cDrop = 0.055;
            const cTopA = v3(seg.a.x + nA.x * projA, yTop - 0.015, seg.a.z + nA.z * projA);
            const cTopB = v3(seg.b.x + nB.x * projB, yTop - 0.015, seg.b.z + nB.z * projB);
            const cBotA = v3(seg.a.x + nA.x * projA, yTop - cDrop, seg.a.z + nA.z * projA);
            const cBotB = v3(seg.b.x + nB.x * projB, yTop - cDrop, seg.b.z + nB.z * projB);
            const stoneUv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.stone, texX0, 0, texW, 4);
            const faceNorm = v3(seg.normal.x, 0, seg.normal.z);
            terrainBuilder.addQuad(
              pTopA,
              pTopB,
              cTopB,
              cTopA,
              normalize3(seg.normal.x * 0.35, 0.94, seg.normal.z * 0.35),
              stoneUv.u0,
              stoneUv.v0,
              stoneUv.u1,
              stoneUv.v1,
              0xffffff,
            );
            terrainBuilder.addShadedQuad(
              cTopA,
              cTopB,
              cBotB,
              cBotA,
              faceNorm,
              stoneUv.u0,
              stoneUv.v0,
              stoneUv.u1,
              stoneUv.v1,
              0xffffff,
              0xffffff,
              0xdcdcdc,
              0xdcdcdc,
            );
          }
        } else {
          const projA = 0.06 * dampA;
          const projB = 0.06 * dampB;
          if (projA > 0.005 || projB > 0.005) {
            const dropA = 0.115 + 0.015 * Math.sin(seg.a.x * 6.4 - seg.a.z * 5.7);
            const dropB = 0.115 + 0.015 * Math.sin(seg.b.x * 6.4 - seg.b.z * 5.7);
            const lTopA = v3(seg.a.x + nA.x * projA, yTop - 0.015, seg.a.z + nA.z * projA);
            const lTopB = v3(seg.b.x + nB.x * projB, yTop - 0.015, seg.b.z + nB.z * projB);
            const lBotA = v3(seg.a.x + nA.x * projA, yTop - dropA, seg.a.z + nA.z * projA);
            const lBotB = v3(seg.b.x + nB.x * projB, yTop - dropB, seg.b.z + nB.z * projB);
            const turfUvTop = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.grass, texX0, 0, texW, 4);
            const turfUvSide = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.grass, texX0, 4, texW, 3);
            const faceNorm = v3(seg.normal.x, 0, seg.normal.z);

            terrainBuilder.addQuad(
              pTopA,
              pTopB,
              lTopB,
              lTopA,
              normalize3(seg.normal.x * 0.25, 0.96, seg.normal.z * 0.25),
              turfUvTop.u0,
              turfUvTop.v0,
              turfUvTop.u1,
              turfUvTop.v1,
              0xffffff,
            );
            terrainBuilder.addShadedQuad(
              lTopA,
              lTopB,
              lBotB,
              lBotA,
              faceNorm,
              turfUvSide.u0,
              turfUvSide.v0,
              turfUvSide.u1,
              turfUvSide.v1,
              0xffffff,
              0xffffff,
              0xe4e4e4,
              0xe4e4e4,
            );
          }
        }
      }
    }
  }

  return terrainBuilder.build();
}

export function buildExpandedZoneWaterGeometry(
  zone: ZoneState,
  options: ExpandedWaterOptions,
): THREE.BufferGeometry {
  const wb = new GeometryBuilder();
  const minGridX = options.minGridX ?? -VALLEY_SKIRT_MARGIN;
  const maxGridX = options.maxGridX ?? zone.width + VALLEY_SKIRT_MARGIN;
  const minGridY = options.minGridY ?? -VALLEY_SKIRT_MARGIN;
  const maxGridY = options.maxGridY ?? zone.height + VALLEY_SKIRT_MARGIN;
  const gridW = maxGridX - minGridX;
  const gridH = maxGridY - minGridY;
  const waterYAt = new Float32Array(gridW * gridH);
  const hasWater = new Uint8Array(gridW * gridH);
  const emitted = new Uint8Array(gridW * gridH);
  const idxOf = (tx: number, ty: number) => (ty - minGridY) * gridW + (tx - minGridX);

  for (let ty = minGridY; ty < maxGridY; ty += 1) {
    for (let tx = minGridX; tx < maxGridX; tx += 1) {
      const cell = options.getCell(tx, ty);
      if (!cell) continue;
      if (options.tilePredicate && !options.tilePredicate(tx, ty, cell)) continue;

      if (cell.ground === 'water' && cell.elevation > 0) {
        const idx = idxOf(tx, ty);
        hasWater[idx] = 1;
        waterYAt[idx] = cell.elevation * ELEVATION_HEIGHT - 0.08;
        continue;
      }

      if (cell.elevation !== 0) continue;

      let emitElev0Water = options.isChannel(tx, ty, cell);
      for (let dz = -1; dz <= 1 && !emitElev0Water; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dz === 0) continue;
          const neighbor = options.getCell(tx + dx, ty + dz);
          if (neighbor && neighbor.elevation === 0 && options.isChannel(tx + dx, ty + dz, neighbor)) {
            emitElev0Water = true;
            break;
          }
        }
      }
      if (!emitElev0Water) continue;

      const idx = idxOf(tx, ty);
      hasWater[idx] = 1;
      waterYAt[idx] = -0.1;
    }
  }

  for (let ty = minGridY; ty < maxGridY; ty += 1) {
    for (let tx = minGridX; tx < maxGridX; tx += 1) {
      const idx = idxOf(tx, ty);
      if (!hasWater[idx] || emitted[idx]) continue;

      const waterY = waterYAt[idx]!;
      const inPlayable = tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height;
      let rectW = 1;
      let rectH = 1;

      if (!inPlayable) {
        const canMerge = (cx: number, cy: number) => {
          if (cx < minGridX || cx >= maxGridX || cy < minGridY || cy >= maxGridY) return false;
          if (cx >= 0 && cx < zone.width && cy >= 0 && cy < zone.height) return false;
          const cIdx = idxOf(cx, cy);
          return hasWater[cIdx] === 1 && !emitted[cIdx] && Math.abs(waterYAt[cIdx]! - waterY) < 1e-4;
        };
        while (rectW < 16 && canMerge(tx + rectW, ty)) {
          rectW += 1;
        }
        while (rectH < 16 && ty + rectH < maxGridY) {
          let rowOk = true;
          for (let rx = 0; rx < rectW; rx += 1) {
            if (!canMerge(tx + rx, ty + rectH)) {
              rowOk = false;
              break;
            }
          }
          if (!rowOk) break;
          rectH += 1;
        }
      }

      for (let ry = 0; ry < rectH; ry += 1) {
        for (let rx = 0; rx < rectW; rx += 1) {
          emitted[idxOf(tx + rx, ty + ry)] = 1;
        }
      }

      wb.addQuad(
        v3(tx, waterY, ty),
        v3(tx + rectW, waterY, ty),
        v3(tx + rectW, waterY, ty + rectH),
        v3(tx, waterY, ty + rectH),
        v3(0, 1, 0),
        0,
        0,
        1,
        1,
      );
    }
  }

  return wb.build();
}

export { BASIN_DEEP_Y, BASIN_SHALLOW_Y, PORCH_HEIGHT };

import * as THREE from 'three';
import { ELEVATION_HEIGHT } from '../game/collision';
import { getTile } from '../sim/grid';
import { hashSeed } from '../sim/rng';
import type { TileState, ZoneState } from '../sim/state';
import {
  type AtlasSlot,
  TERRAIN_ATLAS_SPEC,
  TERRAIN_SLOTS,
  computeAtlasUVRect,
} from './PixelTextures';

const TOP_HEIGHT_DRY = 0.022;
const TOP_HEIGHT_WET = 0.026;
const BASE_HEIGHT = -0.004;
const SEAM_BEVEL_BASE_HEIGHT = 0.02;
const EDGE_TOP_INSET = 0.41;
const EDGE_TOE_OUTSET = 0.49;
const WOBBLE_AMPLITUDE = 0.024;
const CORNER_RADIUS_BASE = 0.24;
const SEAM_WAVE_AMPLITUDE = 0.038;
const SEAM_BEVEL_WIDTH = 0.032;
const DRY_UNDERLAP = 0.045;
const SQRT1_2 = Math.SQRT1_2;

type RgbTuple = readonly [number, number, number];

const TOP_COLOR: RgbTuple = [1, 1, 1];
const DRY_BASE_COLOR: RgbTuple = [0.74, 0.66, 0.59];
const WET_BASE_COLOR: RgbTuple = [0.68, 0.61, 0.57];
const WET_SEAM_BASE_COLOR: RgbTuple = [0.88, 0.84, 0.8];

interface UVRect {
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
}

interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface TilledSoilGeometries {
  readonly dry: THREE.BufferGeometry | null;
  readonly wet: THREE.BufferGeometry | null;
  readonly dryTileCount: number;
  readonly wetTileCount: number;
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function isSameBed(zone: ZoneState, tx: number, ty: number, elevation: number): boolean {
  const tile = getTile(zone, tx, ty);
  return Boolean(tile && tile.tilled && tile.elevation === elevation);
}

function isConcaveGridVertex(zone: ZoneState, gx: number, gz: number): boolean {
  const t00 = getTile(zone, gx - 1, gz - 1);
  const t10 = getTile(zone, gx, gz - 1);
  const t01 = getTile(zone, gx - 1, gz);
  const t11 = getTile(zone, gx, gz);
  const candidates = [t00, t10, t01, t11];
  const tilled = candidates.filter((t): t is TileState => Boolean(t && t.tilled));
  if (tilled.length !== 3) {
    return false;
  }
  const elev = tilled[0]!.elevation;
  return tilled.every((t) => t.elevation === elev);
}

function edgeWobbleAt(zone: ZoneState, wx: number, wz: number): number {
  const qx = Math.round(wx * 2);
  const qz = Math.round(wz * 2);
  const raw = ((hashSeed(qx, qz, 7717) & 0xffff) / 65535) * 2 - 1;
  const wobble = raw * WOBBLE_AMPLITUDE;
  if ((qx & 1) === 0 && (qz & 1) === 0 && isConcaveGridVertex(zone, qx >> 1, qz >> 1)) {
    return Math.min(wobble, 0.005);
  }
  return wobble;
}

function wetSeamWave(wx: number, wz: number): number {
  const raw = Math.sin(wx * 5.1 + wz * 5.4) * 0.65 + Math.cos(wx * 7.3 - wz * 6.9) * 0.35;
  return raw * SEAM_WAVE_AMPLITUDE;
}

class SoilMeshBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];
  private readonly windWeights: number[] = [];
  private readonly indices: number[] = [];

  private addVertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    color: RgbTuple,
  ): number {
    const idx = this.positions.length / 3;
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.uvs.push(u, v);
    this.colors.push(color[0], color[1], color[2]);
    this.windWeights.push(0);
    return idx;
  }

  private mapUV(tx: number, ty: number, wx: number, wz: number, rect: UVRect): [number, number] {
    const fx = clamp01(wx - tx);
    const fz = clamp01(wz - ty);
    return [
      rect.u0 + fx * (rect.u1 - rect.u0),
      rect.v0 + fz * (rect.v1 - rect.v0),
    ];
  }

  private pushOrientedTri(i0: number, i1: number, i2: number, expNx: number, expNy: number, expNz: number): void {
    const p0x = this.positions[i0 * 3]!;
    const p0y = this.positions[i0 * 3 + 1]!;
    const p0z = this.positions[i0 * 3 + 2]!;
    const e1x = this.positions[i1 * 3]! - p0x;
    const e1y = this.positions[i1 * 3 + 1]! - p0y;
    const e1z = this.positions[i1 * 3 + 2]! - p0z;
    const e2x = this.positions[i2 * 3]! - p0x;
    const e2y = this.positions[i2 * 3 + 1]! - p0y;
    const e2z = this.positions[i2 * 3 + 2]! - p0z;
    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    const dot = cx * expNx + cy * expNy + cz * expNz;
    if (dot >= 0) {
      this.indices.push(i0, i1, i2);
    } else {
      this.indices.push(i0, i2, i1);
    }
  }

  addTopTri(
    tx: number,
    ty: number,
    rect: UVRect,
    p0: Vec3,
    p1: Vec3,
    p2: Vec3,
    color: RgbTuple = TOP_COLOR,
  ): void {
    const [u0, v0] = this.mapUV(tx, ty, p0.x, p0.z, rect);
    const [u1, v1] = this.mapUV(tx, ty, p1.x, p1.z, rect);
    const [u2, v2] = this.mapUV(tx, ty, p2.x, p2.z, rect);
    const i0 = this.addVertex(p0.x, p0.y, p0.z, 0, 1, 0, u0, v0, color);
    const i1 = this.addVertex(p1.x, p1.y, p1.z, 0, 1, 0, u1, v1, color);
    const i2 = this.addVertex(p2.x, p2.y, p2.z, 0, 1, 0, u2, v2, color);
    this.pushOrientedTri(i0, i1, i2, 0, 1, 0);
  }

  addTopQuad(
    tx: number,
    ty: number,
    rect: UVRect,
    p0: Vec3,
    p1: Vec3,
    p2: Vec3,
    p3: Vec3,
    color: RgbTuple = TOP_COLOR,
  ): void {
    this.addTopTri(tx, ty, rect, p0, p1, p2, color);
    this.addTopTri(tx, ty, rect, p0, p2, p3, color);
  }

  private computeUpwardNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 | null {
    const e1x = b.x - a.x;
    const e1y = b.y - a.y;
    const e1z = b.z - a.z;
    const e2x = c.x - a.x;
    const e2y = c.y - a.y;
    const e2z = c.z - a.z;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-6) {
      return null;
    }
    return { x: nx / len, y: ny / len, z: nz / len };
  }

  addSlopeTri(
    tx: number,
    ty: number,
    rect: UVRect,
    t0: Vec3,
    b0: Vec3,
    b1: Vec3,
    topColor: RgbTuple,
    baseColor: RgbTuple,
  ): void {
    const n = this.computeUpwardNormal(t0, b0, b1);
    if (!n) {
      return;
    }
    const [ut0, vt0] = this.mapUV(tx, ty, t0.x, t0.z, rect);
    const [ub0, vb0] = this.mapUV(tx, ty, b0.x, b0.z, rect);
    const [ub1, vb1] = this.mapUV(tx, ty, b1.x, b1.z, rect);
    const i0 = this.addVertex(t0.x, t0.y, t0.z, n.x, n.y, n.z, ut0, vt0, topColor);
    const i1 = this.addVertex(b0.x, b0.y, b0.z, n.x, n.y, n.z, ub0, vb0, baseColor);
    const i2 = this.addVertex(b1.x, b1.y, b1.z, n.x, n.y, n.z, ub1, vb1, baseColor);
    this.pushOrientedTri(i0, i1, i2, n.x, n.y, n.z);
  }

  addSlopeQuad(
    tx: number,
    ty: number,
    rect: UVRect,
    t0: Vec3,
    t1: Vec3,
    b1: Vec3,
    b0: Vec3,
    topColor: RgbTuple,
    baseColor: RgbTuple,
  ): void {
    const n = this.computeUpwardNormal(t0, t1, b0);
    if (!n) {
      return;
    }

    const [ut0, vt0] = this.mapUV(tx, ty, t0.x, t0.z, rect);
    const [ut1, vt1] = this.mapUV(tx, ty, t1.x, t1.z, rect);
    const [ub1, vb1] = this.mapUV(tx, ty, b1.x, b1.z, rect);
    const [ub0, vb0] = this.mapUV(tx, ty, b0.x, b0.z, rect);

    const i0 = this.addVertex(t0.x, t0.y, t0.z, n.x, n.y, n.z, ut0, vt0, topColor);
    const i1 = this.addVertex(t1.x, t1.y, t1.z, n.x, n.y, n.z, ut1, vt1, topColor);
    const i2 = this.addVertex(b1.x, b1.y, b1.z, n.x, n.y, n.z, ub1, vb1, baseColor);
    const i3 = this.addVertex(b0.x, b0.y, b0.z, n.x, n.y, n.z, ub0, vb0, baseColor);

    this.pushOrientedTri(i0, i1, i2, n.x, n.y, n.z);
    this.pushOrientedTri(i0, i2, i3, n.x, n.y, n.z);
  }

  addClodPrism(
    tx: number,
    ty: number,
    rect: UVRect,
    cx: number,
    cz: number,
    yBase: number,
    yTop: number,
    rx: number,
    rz: number,
    rotY: number,
    topColor: RgbTuple,
    baseColor: RgbTuple,
  ): void {
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const corner = (dx: number, dz: number, y: number): Vec3 => ({
      x: cx + dx * cos - dz * sin,
      y,
      z: cz + dx * sin + dz * cos,
    });

    const b0 = corner(-rx, -rz, yBase);
    const b1 = corner(rx, -rz, yBase);
    const b2 = corner(rx, rz, yBase);
    const b3 = corner(-rx, rz, yBase);

    const trx = rx * 0.68;
    const trz = rz * 0.68;
    const t0 = corner(-trx, -trz, yTop);
    const t1 = corner(trx, -trz, yTop);
    const t2 = corner(trx, trz, yTop);
    const t3 = corner(-trx, trz, yTop);

    this.addTopQuad(tx, ty, rect, t0, t1, t2, t3, topColor);
    this.addSlopeQuad(tx, ty, rect, t0, t1, b1, b0, topColor, baseColor);
    this.addSlopeQuad(tx, ty, rect, t1, t2, b2, b1, topColor, baseColor);
    this.addSlopeQuad(tx, ty, rect, t2, t3, b3, b2, topColor, baseColor);
    this.addSlopeQuad(tx, ty, rect, t3, t0, b0, b3, topColor, baseColor);
  }

  build(): THREE.BufferGeometry | null {
    if (this.positions.length === 0) {
      return null;
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geom.setAttribute('aWindWeight', new THREE.Float32BufferAttribute(this.windWeights, 1));
    geom.setIndex(this.indices);
    geom.computeBoundingSphere();
    return geom;
  }
}

interface QuadrantContext {
  readonly zone: ZoneState;
  readonly builder: SoilMeshBuilder;
  readonly tx: number;
  readonly ty: number;
  readonly cx: number;
  readonly cz: number;
  readonly sx: -1 | 1;
  readonly sz: -1 | 1;
  readonly isWet: boolean;
  readonly yTop: number;
  readonly yBase: number;
  readonly ySeamBase: number;
  readonly baseColor: RgbTuple;
  readonly rect: UVRect;
  readonly sameH: boolean;
  readonly sameV: boolean;
  readonly sameD: boolean;
  readonly seamH: boolean;
  readonly seamV: boolean;
}

function toWorld(ctx: QuadrantContext, u: number, v: number, y: number): Vec3 {
  return {
    x: ctx.cx + ctx.sx * u,
    y,
    z: ctx.cz + ctx.sz * v,
  };
}

function emitWetEdgeBevel(
  ctx: QuadrantContext,
  pts: ReadonlyArray<Vec3>,
  outX: number,
  outZ: number,
): void {
  for (let i = 0; i < pts.length - 1; i += 1) {
    const t0 = pts[i]!;
    const t1 = pts[i + 1]!;
    const b0: Vec3 = {
      x: t0.x + outX * SEAM_BEVEL_WIDTH,
      y: ctx.ySeamBase,
      z: t0.z + outZ * SEAM_BEVEL_WIDTH,
    };
    const b1: Vec3 = {
      x: t1.x + outX * SEAM_BEVEL_WIDTH,
      y: ctx.ySeamBase,
      z: t1.z + outZ * SEAM_BEVEL_WIDTH,
    };
    ctx.builder.addSlopeQuad(
      ctx.tx,
      ctx.ty,
      ctx.rect,
      t0,
      t1,
      b1,
      b0,
      TOP_COLOR,
      WET_SEAM_BASE_COLOR,
    );
  }
}

function computeWetOffsetH(ctx: QuadrantContext, v: number, maxV: number, taperAtEnd: boolean): number {
  if (!ctx.seamH) {
    return 0;
  }
  if (taperAtEnd && v >= maxV - 1e-6) {
    return 0;
  }
  const wxBound = ctx.cx + ctx.sx * 0.5;
  const wz = ctx.cz + ctx.sz * v;
  return ctx.sx * wetSeamWave(wxBound, wz);
}

function computeWetOffsetV(ctx: QuadrantContext, u: number, maxU: number, taperAtEnd: boolean): number {
  if (!ctx.seamV) {
    return 0;
  }
  if (taperAtEnd && u >= maxU - 1e-6) {
    return 0;
  }
  const wzBound = ctx.cz + ctx.sz * 0.5;
  const wx = ctx.cx + ctx.sx * u;
  return ctx.sz * wetSeamWave(wx, wzBound);
}

function emitFullInteriorQuadrant(ctx: QuadrantContext): void {
  if (!ctx.seamH && !ctx.seamV) {
    const p00 = toWorld(ctx, 0, 0, ctx.yTop);
    const p10 = toWorld(ctx, 0.5, 0, ctx.yTop);
    const p11 = toWorld(ctx, 0.5, 0.5, ctx.yTop);
    const p01 = toWorld(ctx, 0, 0.5, ctx.yTop);
    ctx.builder.addTopQuad(ctx.tx, ctx.ty, ctx.rect, p00, p10, p11, p01);
    return;
  }

  const neighborH = getTile(ctx.zone, ctx.tx + ctx.sx, ctx.ty);
  const neighborV = getTile(ctx.zone, ctx.tx, ctx.ty + ctx.sz);
  const neighborD = getTile(ctx.zone, ctx.tx + ctx.sx, ctx.ty + ctx.sz);

  if (!ctx.isWet) {
    const taperH = !(neighborV && !neighborV.watered && neighborD && neighborD.watered);
    const taperV = !(neighborH && !neighborH.watered && neighborD && neighborD.watered);
    const uEdge0 = ctx.seamH ? 0.5 + DRY_UNDERLAP : 0.5;
    const vEdge0 = ctx.seamV ? 0.5 + DRY_UNDERLAP : 0.5;
    const uCorner = ctx.seamH && !taperH ? 0.5 + DRY_UNDERLAP : 0.5;
    const vCorner = ctx.seamV && !taperV ? 0.5 + DRY_UNDERLAP : 0.5;

    const p00 = toWorld(ctx, 0, 0, ctx.yTop);
    const p10 = toWorld(ctx, uEdge0, 0, ctx.yTop);
    const p11 = toWorld(ctx, uCorner, vCorner, ctx.yTop);
    const p01 = toWorld(ctx, 0, vEdge0, ctx.yTop);
    ctx.builder.addTopQuad(ctx.tx, ctx.ty, ctx.rect, p00, p10, p11, p01);
    return;
  }

  const taperHAtCorner = !(neighborV && neighborV.watered && neighborD && !neighborD.watered);
  const taperVAtCorner = !(neighborH && neighborH.watered && neighborD && !neighborD.watered);
  const steps = [0, 0.25, 0.5] as const;

  const grid: Vec3[][] = [];
  for (let iv = 0; iv < steps.length; iv += 1) {
    const v = steps[iv]!;
    const row: Vec3[] = [];
    for (let iu = 0; iu < steps.length; iu += 1) {
      const u = steps[iu]!;
      const wxBase = ctx.cx + ctx.sx * u;
      const wzBase = ctx.cz + ctx.sz * v;
      const dx = iu === 2 ? computeWetOffsetH(ctx, v, 0.5, taperHAtCorner) : 0;
      const dz = iv === 2 ? computeWetOffsetV(ctx, u, 0.5, taperVAtCorner) : 0;
      row.push({ x: wxBase + dx, y: ctx.yTop, z: wzBase + dz });
    }
    grid.push(row);
  }

  for (let iv = 0; iv < 2; iv += 1) {
    for (let iu = 0; iu < 2; iu += 1) {
      ctx.builder.addTopQuad(
        ctx.tx,
        ctx.ty,
        ctx.rect,
        grid[iv]![iu]!,
        grid[iv]![iu + 1]!,
        grid[iv + 1]![iu + 1]!,
        grid[iv + 1]![iu]!,
      );
    }
  }

  if (ctx.seamH) {
    emitWetEdgeBevel(ctx, [grid[0]![2]!, grid[1]![2]!, grid[2]![2]!], ctx.sx, 0);
  }
  if (ctx.seamV) {
    emitWetEdgeBevel(ctx, [grid[2]![0]!, grid[2]![1]!, grid[2]![2]!], 0, ctx.sz);
  }
  if (ctx.seamH && ctx.seamV) {
    const corner = grid[2]![2]!;
    const bH: Vec3 = {
      x: corner.x + ctx.sx * SEAM_BEVEL_WIDTH,
      y: ctx.ySeamBase,
      z: corner.z,
    };
    const bV: Vec3 = {
      x: corner.x,
      y: ctx.ySeamBase,
      z: corner.z + ctx.sz * SEAM_BEVEL_WIDTH,
    };
    ctx.builder.addSlopeTri(
      ctx.tx,
      ctx.ty,
      ctx.rect,
      corner,
      bH,
      bV,
      TOP_COLOR,
      WET_SEAM_BASE_COLOR,
    );
  }
}

function emitStraightExposedEdge(ctx: QuadrantContext): void {
  const exposedV = ctx.sameH && !ctx.sameV;
  const seamConn = exposedV ? ctx.seamH : ctx.seamV;
  const edgeCoord = exposedV ? ctx.cz + ctx.sz * 0.5 : ctx.cx + ctx.sx * 0.5;
  const w0 = exposedV
    ? edgeWobbleAt(ctx.zone, ctx.cx, edgeCoord)
    : edgeWobbleAt(ctx.zone, edgeCoord, ctx.cz);
  const w1 = exposedV
    ? edgeWobbleAt(ctx.zone, ctx.cx + ctx.sx * 0.5, edgeCoord)
    : edgeWobbleAt(ctx.zone, edgeCoord, ctx.cz + ctx.sz * 0.5);

  const expTop0 = EDGE_TOP_INSET + w0;
  const expToe0 = EDGE_TOE_OUTSET + w0;
  const expTop1 = EDGE_TOP_INSET + w1;
  const expToe1 = EDGE_TOE_OUTSET + w1;

  const pt = (conn: number, exp: number, y: number): Vec3 =>
    exposedV ? toWorld(ctx, conn, exp, y) : toWorld(ctx, exp, conn, y);

  const p00 = pt(0, 0, ctx.yTop);
  const p0Top = pt(0, expTop0, ctx.yTop);
  const p1Top = pt(0.5, expTop1, ctx.yTop);
  const b0 = pt(0, expToe0, ctx.yBase);
  const b1 = pt(0.5, expToe1, ctx.yBase);

  if (!seamConn) {
    const p10 = pt(0.5, 0, ctx.yTop);
    ctx.builder.addTopQuad(ctx.tx, ctx.ty, ctx.rect, p00, p10, p1Top, p0Top);
  } else if (!ctx.isWet) {
    const p10 = pt(0.5 + DRY_UNDERLAP, 0, ctx.yTop);
    ctx.builder.addTopQuad(ctx.tx, ctx.ty, ctx.rect, p00, p10, p1Top, p0Top);
  } else {
    const bound = exposedV ? ctx.cx + ctx.sx * 0.5 : ctx.cz + ctx.sz * 0.5;
    const expMid = expTop1 * 0.5;
    const off0 = exposedV
      ? ctx.sx * wetSeamWave(bound, ctx.cz)
      : ctx.sz * wetSeamWave(ctx.cx, bound);
    const offMid = exposedV
      ? ctx.sx * wetSeamWave(bound, ctx.cz + ctx.sz * expMid)
      : ctx.sz * wetSeamWave(ctx.cx + ctx.sx * expMid, bound);

    const s0: Vec3 = exposedV
      ? { x: bound + off0, y: ctx.yTop, z: ctx.cz }
      : { x: ctx.cx, y: ctx.yTop, z: bound + off0 };
    const sMid: Vec3 = exposedV
      ? { x: bound + offMid, y: ctx.yTop, z: ctx.cz + ctx.sz * expMid }
      : { x: ctx.cx + ctx.sx * expMid, y: ctx.yTop, z: bound + offMid };
    const pMid0 = pt(0, expTop0 * 0.5, ctx.yTop);

    ctx.builder.addTopQuad(ctx.tx, ctx.ty, ctx.rect, p00, s0, sMid, pMid0);
    ctx.builder.addTopQuad(ctx.tx, ctx.ty, ctx.rect, pMid0, sMid, p1Top, p0Top);
    emitWetEdgeBevel(
      ctx,
      [s0, sMid, p1Top],
      exposedV ? ctx.sx : 0,
      exposedV ? 0 : ctx.sz,
    );
  }

  ctx.builder.addSlopeQuad(ctx.tx, ctx.ty, ctx.rect, p0Top, p1Top, b1, b0, TOP_COLOR, ctx.baseColor);
}

function emitOuterConvexCorner(ctx: QuadrantContext): void {
  const wU = edgeWobbleAt(ctx.zone, ctx.cx + ctx.sx * 0.5, ctx.cz);
  const wV = edgeWobbleAt(ctx.zone, ctx.cx, ctx.cz + ctx.sz * 0.5);
  const uTop0 = EDGE_TOP_INSET + wU;
  const uToe0 = EDGE_TOE_OUTSET + wU;
  const vTop0 = EDGE_TOP_INSET + wV;
  const vToe0 = EDGE_TOE_OUTSET + wV;

  const rVar = (((hashSeed(ctx.tx, ctx.ty, ctx.sx + 2, ctx.sz + 2) & 0xff) / 255) * 2 - 1) * 0.015;
  const rTop = CORNER_RADIUS_BASE + rVar;
  const rBevel = rTop + (EDGE_TOE_OUTSET - EDGE_TOP_INSET);
  const uArcCenter = uTop0 - rTop;
  const vArcCenter = vTop0 - rTop;

  const topPts: Vec3[] = [toWorld(ctx, uTop0, 0, ctx.yTop)];
  const basePts: Vec3[] = [toWorld(ctx, uToe0, 0, ctx.yBase)];

  for (let k = 0; k <= 3; k += 1) {
    const theta = (k / 3) * (Math.PI * 0.5);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    topPts.push(toWorld(ctx, uArcCenter + rTop * cos, vArcCenter + rTop * sin, ctx.yTop));
    basePts.push(toWorld(ctx, uArcCenter + rBevel * cos, vArcCenter + rBevel * sin, ctx.yBase));
  }

  topPts.push(toWorld(ctx, 0, vTop0, ctx.yTop));
  basePts.push(toWorld(ctx, 0, vToe0, ctx.yBase));

  const center = toWorld(ctx, 0, 0, ctx.yTop);
  for (let i = 0; i < topPts.length - 1; i += 1) {
    ctx.builder.addTopTri(ctx.tx, ctx.ty, ctx.rect, center, topPts[i]!, topPts[i + 1]!);
    ctx.builder.addSlopeQuad(
      ctx.tx,
      ctx.ty,
      ctx.rect,
      topPts[i]!,
      topPts[i + 1]!,
      basePts[i + 1]!,
      basePts[i]!,
      TOP_COLOR,
      ctx.baseColor,
    );
  }
}

function emitInnerConcaveCorner(ctx: QuadrantContext): void {
  const cornerX = ctx.cx + ctx.sx * 0.5;
  const cornerZ = ctx.cz + ctx.sz * 0.5;
  const wCorner = edgeWobbleAt(ctx.zone, cornerX, cornerZ);
  const rTop = 0.5 - (EDGE_TOP_INSET + wCorner);
  const rToe = 0.5 - (EDGE_TOE_OUTSET + wCorner);

  const tH = toWorld(ctx, 0.5, 0.5 - rTop, ctx.yTop);
  const tMid = toWorld(ctx, 0.5 - rTop * SQRT1_2, 0.5 - rTop * SQRT1_2, ctx.yTop);
  const tV = toWorld(ctx, 0.5 - rTop, 0.5, ctx.yTop);

  const bH = toWorld(ctx, 0.5, 0.5 - rToe, ctx.yBase);
  const bMid = toWorld(ctx, 0.5 - rToe * SQRT1_2, 0.5 - rToe * SQRT1_2, ctx.yBase);
  const bV = toWorld(ctx, 0.5 - rToe, 0.5, ctx.yBase);

  const center = toWorld(ctx, 0, 0, ctx.yTop);
  const hEnd =
    ctx.seamH && !ctx.isWet
      ? toWorld(ctx, 0.5 + DRY_UNDERLAP, 0, ctx.yTop)
      : ctx.seamH && ctx.isWet
        ? { x: cornerX + ctx.sx * wetSeamWave(cornerX, ctx.cz), y: ctx.yTop, z: ctx.cz }
        : toWorld(ctx, 0.5, 0, ctx.yTop);
  const vEnd =
    ctx.seamV && !ctx.isWet
      ? toWorld(ctx, 0, 0.5 + DRY_UNDERLAP, ctx.yTop)
      : ctx.seamV && ctx.isWet
        ? { x: ctx.cx, y: ctx.yTop, z: cornerZ + ctx.sz * wetSeamWave(ctx.cx, cornerZ) }
        : toWorld(ctx, 0, 0.5, ctx.yTop);

  if (ctx.seamH && ctx.isWet) {
    const hMidV = (0.5 - rTop) * 0.5;
    const hMidPt: Vec3 = {
      x: cornerX + ctx.sx * wetSeamWave(cornerX, ctx.cz + ctx.sz * hMidV),
      y: ctx.yTop,
      z: ctx.cz + ctx.sz * hMidV,
    };
    ctx.builder.addTopTri(ctx.tx, ctx.ty, ctx.rect, center, hEnd, hMidPt);
    ctx.builder.addTopTri(ctx.tx, ctx.ty, ctx.rect, center, hMidPt, tH);
    emitWetEdgeBevel(ctx, [hEnd, hMidPt, tH], ctx.sx, 0);
  } else {
    ctx.builder.addTopTri(ctx.tx, ctx.ty, ctx.rect, center, hEnd, tH);
  }

  ctx.builder.addTopTri(ctx.tx, ctx.ty, ctx.rect, center, tH, tMid);
  ctx.builder.addTopTri(ctx.tx, ctx.ty, ctx.rect, center, tMid, tV);

  if (ctx.seamV && ctx.isWet) {
    const vMidU = (0.5 - rTop) * 0.5;
    const vMidPt: Vec3 = {
      x: ctx.cx + ctx.sx * vMidU,
      y: ctx.yTop,
      z: cornerZ + ctx.sz * wetSeamWave(ctx.cx + ctx.sx * vMidU, cornerZ),
    };
    ctx.builder.addTopTri(ctx.tx, ctx.ty, ctx.rect, center, tV, vMidPt);
    ctx.builder.addTopTri(ctx.tx, ctx.ty, ctx.rect, center, vMidPt, vEnd);
    emitWetEdgeBevel(ctx, [vEnd, vMidPt, tV], 0, ctx.sz);
  } else {
    ctx.builder.addTopTri(ctx.tx, ctx.ty, ctx.rect, center, tV, vEnd);
  }

  ctx.builder.addSlopeQuad(ctx.tx, ctx.ty, ctx.rect, tH, tMid, bMid, bH, TOP_COLOR, ctx.baseColor);
  ctx.builder.addSlopeQuad(ctx.tx, ctx.ty, ctx.rect, tMid, tV, bV, bMid, TOP_COLOR, ctx.baseColor);
}

function emitEdgeClods(
  zone: ZoneState,
  builder: SoilMeshBuilder,
  tx: number,
  ty: number,
  elevation: number,
  elevY: number,
  isWet: boolean,
  rect: UVRect,
): void {
  const dirs: ReadonlyArray<readonly [number, number]> = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  const clodTopColor: RgbTuple = isWet ? [0.86, 0.81, 0.77] : [0.92, 0.87, 0.81];
  const clodBaseColor: RgbTuple = isWet ? WET_BASE_COLOR : DRY_BASE_COLOR;

  for (const [dx, dz] of dirs) {
    if (isSameBed(zone, tx + dx, ty + dz, elevation)) {
      continue;
    }
    const baseHash = hashSeed(tx, ty, dx + 2, dz + 2, 913);
    const count = 1 + (baseHash & 1);
    for (let i = 0; i < count; i += 1) {
      const h0 = hashSeed(tx, ty, dx + 2, dz + 2, 913 + i * 31);
      const h1 = hashSeed(tx, ty, dx + 2, dz + 2, 1307 + i * 53);
      const r0 = (h0 & 0xffff) / 65535;
      const r1 = ((h0 >>> 16) & 0xffff) / 65535;
      const r2 = (h1 & 0xffff) / 65535;
      const r3 = ((h1 >>> 16) & 0xffff) / 65535;

      const tangent = (r0 * 2 - 1) * 0.16;
      const normalDist = 0.45 + r1 * 0.04;
      const clodX = dx !== 0 ? tx + 0.5 + dx * normalDist : tx + 0.5 + tangent;
      const clodZ = dz !== 0 ? ty + 0.5 + dz * normalDist : ty + 0.5 + tangent;
      const rx = 0.022 + r2 * 0.014;
      const rz = 0.021 + r3 * 0.013;
      const yBase = elevY + BASE_HEIGHT + 0.001;
      const yTop = elevY + 0.012 + r2 * 0.005;
      const rotY = r3 * Math.PI;

      builder.addClodPrism(
        tx,
        ty,
        rect,
        clodX,
        clodZ,
        yBase,
        yTop,
        rx,
        rz,
        rotY,
        clodTopColor,
        clodBaseColor,
      );
    }
  }
}

export function buildTilledSoilGeometries(zone: ZoneState): TilledSoilGeometries {
  const dryBuilder = new SoilMeshBuilder();
  const wetBuilder = new SoilMeshBuilder();
  let dryTileCount = 0;
  let wetTileCount = 0;

  const quadrants: ReadonlyArray<readonly [-1 | 1, -1 | 1]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];

  for (let ty = 0; ty < zone.height; ty += 1) {
    for (let tx = 0; tx < zone.width; tx += 1) {
      const tile = zone.tiles[ty * zone.width + tx];
      if (!tile || !tile.tilled) {
        continue;
      }

      const isWet = tile.watered;
      if (isWet) {
        wetTileCount += 1;
      } else {
        dryTileCount += 1;
      }

      const builder = isWet ? wetBuilder : dryBuilder;
      const slot: AtlasSlot = isWet ? TERRAIN_SLOTS.tilledWet : TERRAIN_SLOTS.tilledDry;
      const rect = computeAtlasUVRect(
        TERRAIN_ATLAS_SPEC,
        slot,
        (tx & 1) * 16,
        (ty & 1) * 16,
        16,
        16,
      );

      const elevY = tile.elevation * ELEVATION_HEIGHT;
      const yTop = elevY + (isWet ? TOP_HEIGHT_WET : TOP_HEIGHT_DRY);
      const yBase = elevY + BASE_HEIGHT;
      const ySeamBase = elevY + SEAM_BEVEL_BASE_HEIGHT;
      const baseColor = isWet ? WET_BASE_COLOR : DRY_BASE_COLOR;
      const cx = tx + 0.5;
      const cz = ty + 0.5;

      for (const [sx, sz] of quadrants) {
        const neighborH = getTile(zone, tx + sx, ty);
        const neighborV = getTile(zone, tx, ty + sz);
        const sameH = isSameBed(zone, tx + sx, ty, tile.elevation);
        const sameV = isSameBed(zone, tx, ty + sz, tile.elevation);
        const sameD = isSameBed(zone, tx + sx, ty + sz, tile.elevation);
        const seamH = sameH && neighborH!.watered !== isWet;
        const seamV = sameV && neighborV!.watered !== isWet;

        const ctx: QuadrantContext = {
          zone,
          builder,
          tx,
          ty,
          cx,
          cz,
          sx,
          sz,
          isWet,
          yTop,
          yBase,
          ySeamBase,
          baseColor,
          rect,
          sameH,
          sameV,
          sameD,
          seamH,
          seamV,
        };

        if (sameH && sameV && sameD) {
          emitFullInteriorQuadrant(ctx);
        } else if (sameH !== sameV) {
          emitStraightExposedEdge(ctx);
        } else if (!sameH && !sameV) {
          emitOuterConvexCorner(ctx);
        } else {
          emitInnerConcaveCorner(ctx);
        }
      }

      emitEdgeClods(zone, builder, tx, ty, tile.elevation, elevY, isWet, rect);
    }
  }

  return {
    dry: dryBuilder.build(),
    wet: wetBuilder.build(),
    dryTileCount,
    wetTileCount,
  };
}

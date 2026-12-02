import * as THREE from 'three';
import { ELEVATION_HEIGHT, findStairRunAt } from '../game/collision';
import type { TileGround, ZoneState } from '../sim/state';
import {
  ARCH_ATLAS_SPEC,
  ARCH_SLOTS,
  type AtlasSlot,
  type AtlasSpec,
  TERRAIN_ATLAS_SPEC,
  TERRAIN_SLOTS,
  TEXELS_PER_TILE,
  computeAtlasUVRect,
} from './PixelTextures';

export interface SlopedRoofSlabOptions {
  roofColor?: string | number;
  soffitSlot?: AtlasSlot;
  soffitColor?: string | number;
  trimSlot?: AtlasSlot;
  trimColor?: string | number;
  eaveTrim?: boolean;
  vergeTrim?: boolean;
}

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export function v3(x: number, y: number, z: number): Vec3Tuple {
  return { x, y, z };
}

export class GeometryBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];
  private readonly windWeights: number[] = [];
  private readonly terrainModes: number[] = [];
  private readonly indices: number[] = [];
  private readonly tmpColor = new THREE.Color();

  addVertex(
    p: Vec3Tuple,
    n: Vec3Tuple,
    u: number,
    v: number,
    colorHex: string | number = 0xffffff,
    windWeight = 0,
    terrainMode = 0,
  ): number {
    const index = this.positions.length / 3;
    this.positions.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.uvs.push(u, v);
    this.tmpColor.set(colorHex);
    this.colors.push(this.tmpColor.r, this.tmpColor.g, this.tmpColor.b);
    this.windWeights.push(windWeight);
    this.terrainModes.push(terrainMode);
    return index;
  }

  addTriangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  addOrientedTriangle(
    p0: Vec3Tuple,
    p1: Vec3Tuple,
    p2: Vec3Tuple,
    n0: Vec3Tuple,
    n1: Vec3Tuple,
    n2: Vec3Tuple,
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    u2: number,
    v2: number,
    c0: string | number = 0xffffff,
    c1: string | number = 0xffffff,
    c2: string | number = 0xffffff,
    terrainMode = 0,
  ): void {
    const e1x = p1.x - p0.x;
    const e1y = p1.y - p0.y;
    const e1z = p1.z - p0.z;
    const e2x = p2.x - p0.x;
    const e2y = p2.y - p0.y;
    const e2z = p2.z - p0.z;

    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    const nx = n0.x + n1.x + n2.x;
    const ny = n0.y + n1.y + n2.y;
    const nz = n0.z + n1.z + n2.z;
    const dot = cx * nx + cy * ny + cz * nz;

    const i0 = this.addVertex(p0, n0, u0, v0, c0, 0, terrainMode);
    const i1 = this.addVertex(p1, n1, u1, v1, c1, 0, terrainMode);
    const i2 = this.addVertex(p2, n2, u2, v2, c2, 0, terrainMode);

    if (dot >= 0) {
      this.indices.push(i0, i1, i2);
    } else {
      this.indices.push(i0, i2, i1);
    }
  }

  addQuad(
    p0: Vec3Tuple,
    p1: Vec3Tuple,
    p2: Vec3Tuple,
    p3: Vec3Tuple,
    normal: Vec3Tuple,
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    colorHex: string | number = 0xffffff,
    w0 = 0,
    w1 = 0,
    w2 = 0,
    w3 = 0,
    terrainMode = 0,
  ): void {
    const e1x = p1.x - p0.x;
    const e1y = p1.y - p0.y;
    const e1z = p1.z - p0.z;
    const e2x = p3.x - p0.x;
    const e2y = p3.y - p0.y;
    const e2z = p3.z - p0.z;

    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    const dot = cx * normal.x + cy * normal.y + cz * normal.z;

    const i0 = this.addVertex(p0, normal, u0, v0, colorHex, w0, terrainMode);
    const i1 = this.addVertex(p1, normal, u1, v0, colorHex, w1, terrainMode);
    const i2 = this.addVertex(p2, normal, u1, v1, colorHex, w2, terrainMode);
    const i3 = this.addVertex(p3, normal, u0, v1, colorHex, w3, terrainMode);

    if (dot >= 0) {
      this.indices.push(i0, i1, i2, i0, i2, i3);
    } else {
      this.indices.push(i0, i2, i1, i0, i3, i2);
    }
  }

  addShadedQuad(
    p0: Vec3Tuple,
    p1: Vec3Tuple,
    p2: Vec3Tuple,
    p3: Vec3Tuple,
    normal: Vec3Tuple,
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    c0: number,
    c1: number,
    c2: number,
    c3: number,
    terrainMode = 0,
  ): void {
    const e1x = p1.x - p0.x;
    const e1y = p1.y - p0.y;
    const e1z = p1.z - p0.z;
    const e2x = p3.x - p0.x;
    const e2y = p3.y - p0.y;
    const e2z = p3.z - p0.z;

    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    const dot = cx * normal.x + cy * normal.y + cz * normal.z;

    const i0 = this.addVertex(p0, normal, u0, v0, c0, 0, terrainMode);
    const i1 = this.addVertex(p1, normal, u1, v0, c1, 0, terrainMode);
    const i2 = this.addVertex(p2, normal, u1, v1, c2, 0, terrainMode);
    const i3 = this.addVertex(p3, normal, u0, v1, c3, 0, terrainMode);

    if (dot >= 0) {
      this.indices.push(i0, i1, i2, i0, i2, i3);
    } else {
      this.indices.push(i0, i2, i1, i0, i3, i2);
    }
  }

  addSmoothShadedQuad(
    p0: Vec3Tuple,
    p1: Vec3Tuple,
    p2: Vec3Tuple,
    p3: Vec3Tuple,
    n0: Vec3Tuple,
    n1: Vec3Tuple,
    n2: Vec3Tuple,
    n3: Vec3Tuple,
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    c0: number,
    c1: number,
    c2: number,
    c3: number,
    terrainMode = 0,
  ): void {
    const e1x = p1.x - p0.x;
    const e1y = p1.y - p0.y;
    const e1z = p1.z - p0.z;
    const e2x = p3.x - p0.x;
    const e2y = p3.y - p0.y;
    const e2z = p3.z - p0.z;

    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    const nx = n0.x + n1.x + n2.x + n3.x;
    const ny = n0.y + n1.y + n2.y + n3.y;
    const nz = n0.z + n1.z + n2.z + n3.z;
    const dot = cx * nx + cy * ny + cz * nz;

    const i0 = this.addVertex(p0, n0, u0, v0, c0, 0, terrainMode);
    const i1 = this.addVertex(p1, n1, u1, v0, c1, 0, terrainMode);
    const i2 = this.addVertex(p2, n2, u1, v1, c2, 0, terrainMode);
    const i3 = this.addVertex(p3, n3, u0, v1, c3, 0, terrainMode);

    if (dot >= 0) {
      this.indices.push(i0, i1, i2, i0, i2, i3);
    } else {
      this.indices.push(i0, i2, i1, i0, i3, i2);
    }
  }

  addTiledFace(
    origin: Vec3Tuple,
    axisU: Vec3Tuple,
    axisV: Vec3Tuple,
    width: number,
    height: number,
    normal: Vec3Tuple,
    spec: AtlasSpec,
    slot: AtlasSlot,
    colorHex: string | number = 0xffffff,
    texelOffsetX = 0,
    texelOffsetY = 0,
    windBaseY?: number,
  ): void {
    const maxChunk = 2.0;
    const cols = Math.max(1, Math.ceil(width / maxChunk - 1e-5));
    const rows = Math.max(1, Math.ceil(height / maxChunk - 1e-5));

    for (let r = 0; r < rows; r += 1) {
      const vStart = r * maxChunk;
      const vEnd = Math.min(height, (r + 1) * maxChunk);
      const chunkH = vEnd - vStart;
      if (chunkH <= 1e-5) continue;

      for (let c = 0; c < cols; c += 1) {
        const uStart = c * maxChunk;
        const uEnd = Math.min(width, (c + 1) * maxChunk);
        const chunkW = uEnd - uStart;
        if (chunkW <= 1e-5) continue;

        const p0 = v3(
          origin.x + axisU.x * uStart + axisV.x * vStart,
          origin.y + axisU.y * uStart + axisV.y * vStart,
          origin.z + axisU.z * uStart + axisV.z * vStart,
        );
        const p1 = v3(
          origin.x + axisU.x * uEnd + axisV.x * vStart,
          origin.y + axisU.y * uEnd + axisV.y * vStart,
          origin.z + axisU.z * uEnd + axisV.z * vStart,
        );
        const p2 = v3(
          origin.x + axisU.x * uEnd + axisV.x * vEnd,
          origin.y + axisU.y * uEnd + axisV.y * vEnd,
          origin.z + axisU.z * uEnd + axisV.z * vEnd,
        );
        const p3 = v3(
          origin.x + axisU.x * uStart + axisV.x * vEnd,
          origin.y + axisU.y * uStart + axisV.y * vEnd,
          origin.z + axisU.z * uStart + axisV.z * vEnd,
        );

        const uv = computeAtlasUVRect(
          spec,
          slot,
          texelOffsetX,
          texelOffsetY,
          Math.min(32, chunkW * TEXELS_PER_TILE),
          Math.min(32, chunkH * TEXELS_PER_TILE),
        );

        const w0 = windBaseY !== undefined ? Math.max(0, p0.y - windBaseY) : 0;
        const w1 = windBaseY !== undefined ? Math.max(0, p1.y - windBaseY) : 0;
        const w2 = windBaseY !== undefined ? Math.max(0, p2.y - windBaseY) : 0;
        const w3 = windBaseY !== undefined ? Math.max(0, p3.y - windBaseY) : 0;

        this.addQuad(p0, p1, p2, p3, normal, uv.u0, uv.v0, uv.u1, uv.v1, colorHex, w0, w1, w2, w3);
      }
    }
  }

  addTiledBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    spec: AtlasSpec,
    slot: AtlasSlot,
    colorHex: string | number = 0xffffff,
    options: {
      topSlot?: AtlasSlot;
      bottom?: boolean;
      texelOffsetY?: number;
      windBaseY?: number;
    } = {},
  ): void {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const x0 = cx - hx;
    const x1 = cx + hx;
    const y0 = cy - hy;
    const y1 = cy + hy;
    const z0 = cz - hz;
    const z1 = cz + hz;
    const offY = options.texelOffsetY ?? 0;
    const wb = options.windBaseY;

    this.addTiledFace(
      v3(x0, y1, z0),
      v3(1, 0, 0),
      v3(0, 0, 1),
      sx,
      sz,
      v3(0, 1, 0),
      spec,
      options.topSlot ?? slot,
      colorHex,
      0,
      0,
      wb,
    );

    if (options.bottom) {
      this.addTiledFace(
        v3(x0, y0, z1),
        v3(1, 0, 0),
        v3(0, 0, -1),
        sx,
        sz,
        v3(0, -1, 0),
        spec,
        slot,
        colorHex,
        0,
        0,
        wb,
      );
    }

    this.addTiledFace(
      v3(x0, y1, z1),
      v3(1, 0, 0),
      v3(0, -1, 0),
      sx,
      sy,
      v3(0, 0, 1),
      spec,
      slot,
      colorHex,
      0,
      offY,
      wb,
    );

    this.addTiledFace(
      v3(x1, y1, z0),
      v3(-1, 0, 0),
      v3(0, -1, 0),
      sx,
      sy,
      v3(0, 0, -1),
      spec,
      slot,
      colorHex,
      0,
      offY,
      wb,
    );

    this.addTiledFace(
      v3(x1, y1, z1),
      v3(0, 0, -1),
      v3(0, -1, 0),
      sz,
      sy,
      v3(1, 0, 0),
      spec,
      slot,
      colorHex,
      0,
      offY,
      wb,
    );

    this.addTiledFace(
      v3(x0, y1, z0),
      v3(0, 0, 1),
      v3(0, -1, 0),
      sz,
      sy,
      v3(-1, 0, 0),
      spec,
      slot,
      colorHex,
      0,
      offY,
      wb,
    );
  }

  private addSlopedPrism(
    xMin: number,
    xMax: number,
    yLow: number,
    yHigh: number,
    zLow: number,
    zHigh: number,
    thickness: number,
    spec: AtlasSpec,
    roofSlot: AtlasSlot,
    roofColor: string | number,
    soffitSlot: AtlasSlot,
    soffitColor: string | number,
    trimSlot: AtlasSlot,
    trimColor: string | number,
    chunked = true,
  ): void {
    const widthX = xMax - xMin;
    const dz = zHigh - zLow;
    const dy = yHigh - yLow;
    const slopeLen = Math.hypot(dz, dy);
    if (widthX <= 1e-5 || slopeLen <= 1e-5) return;

    const signLowZ = zLow >= zHigh ? 1 : -1;
    const signHighZ = -signLowZ;
    const nyTop = Math.abs(dz) / slopeLen;
    const nzTop = signLowZ * (Math.abs(dy) / slopeLen);
    const axisV = v3(0, (yLow - yHigh) / slopeLen, (zLow - zHigh) / slopeLen);

    if (!chunked) {
      const topUv = computeAtlasUVRect(spec, roofSlot, 0, 0, Math.min(32, widthX * TEXELS_PER_TILE), Math.min(32, slopeLen * TEXELS_PER_TILE));
      const sofUv = computeAtlasUVRect(spec, soffitSlot, 0, 0, Math.min(32, widthX * TEXELS_PER_TILE), Math.min(32, slopeLen * TEXELS_PER_TILE));
      const eaveUv = computeAtlasUVRect(spec, trimSlot, 0, 0, Math.min(32, widthX * TEXELS_PER_TILE), Math.max(1, Math.min(32, thickness * TEXELS_PER_TILE)));
      const sideUv = computeAtlasUVRect(spec, trimSlot, 0, 0, Math.min(32, slopeLen * TEXELS_PER_TILE), Math.max(1, Math.min(32, thickness * TEXELS_PER_TILE)));
      this.addQuad(v3(xMin, yHigh, zHigh), v3(xMax, yHigh, zHigh), v3(xMax, yLow, zLow), v3(xMin, yLow, zLow), v3(0, nyTop, nzTop), topUv.u0, topUv.v0, topUv.u1, topUv.v1, roofColor);
      this.addQuad(v3(xMin, yHigh - thickness, zHigh), v3(xMax, yHigh - thickness, zHigh), v3(xMax, yLow - thickness, zLow), v3(xMin, yLow - thickness, zLow), v3(0, -nyTop, -nzTop), sofUv.u0, sofUv.v0, sofUv.u1, sofUv.v1, soffitColor);
      this.addQuad(v3(xMin, yLow, zLow), v3(xMax, yLow, zLow), v3(xMax, yLow - thickness, zLow), v3(xMin, yLow - thickness, zLow), v3(0, 0, signLowZ), eaveUv.u0, eaveUv.v0, eaveUv.u1, eaveUv.v1, trimColor);
      this.addQuad(v3(xMin, yHigh, zHigh), v3(xMax, yHigh, zHigh), v3(xMax, yHigh - thickness, zHigh), v3(xMin, yHigh - thickness, zHigh), v3(0, 0, signHighZ), sofUv.u0, sofUv.v0, sofUv.u1, sofUv.v1, soffitColor);
      this.addQuad(v3(xMin, yHigh, zHigh), v3(xMin, yLow, zLow), v3(xMin, yLow - thickness, zLow), v3(xMin, yHigh - thickness, zHigh), v3(-1, 0, 0), sideUv.u0, sideUv.v0, sideUv.u1, sideUv.v1, trimColor);
      this.addQuad(v3(xMax, yLow, zLow), v3(xMax, yHigh, zHigh), v3(xMax, yHigh - thickness, zHigh), v3(xMax, yLow - thickness, zLow), v3(1, 0, 0), sideUv.u0, sideUv.v0, sideUv.u1, sideUv.v1, trimColor);
      return;
    }

    this.addTiledFace(
      v3(xMin, yHigh, zHigh),
      v3(1, 0, 0),
      axisV,
      widthX,
      slopeLen,
      v3(0, nyTop, nzTop),
      spec,
      roofSlot,
      roofColor,
    );

    this.addTiledFace(
      v3(xMin, yHigh - thickness, zHigh),
      v3(1, 0, 0),
      axisV,
      widthX,
      slopeLen,
      v3(0, -nyTop, -nzTop),
      spec,
      soffitSlot,
      soffitColor,
    );

    this.addTiledFace(
      v3(xMin, yLow, zLow),
      v3(1, 0, 0),
      v3(0, -1, 0),
      widthX,
      thickness,
      v3(0, 0, signLowZ),
      spec,
      trimSlot,
      trimColor,
    );

    this.addTiledFace(
      v3(xMin, yHigh, zHigh),
      v3(1, 0, 0),
      v3(0, -1, 0),
      widthX,
      thickness,
      v3(0, 0, signHighZ),
      spec,
      soffitSlot,
      soffitColor,
    );

    const maxChunk = 2.0;
    const cols = Math.max(1, Math.ceil(slopeLen / maxChunk - 1e-5));
    const vTexels = Math.max(1, Math.min(32, thickness * TEXELS_PER_TILE));
    for (let c = 0; c < cols; c += 1) {
      const sStart = c * maxChunk;
      const sEnd = Math.min(slopeLen, (c + 1) * maxChunk);
      const chunkLen = sEnd - sStart;
      if (chunkLen <= 1e-5) continue;

      const yTop0 = yHigh + axisV.y * sStart;
      const z0Chunk = zHigh + axisV.z * sStart;
      const yTop1 = yHigh + axisV.y * sEnd;
      const z1Chunk = zHigh + axisV.z * sEnd;
      const uv = computeAtlasUVRect(
        spec,
        trimSlot,
        0,
        0,
        Math.min(32, chunkLen * TEXELS_PER_TILE),
        vTexels,
      );

      this.addQuad(
        v3(xMin, yTop0, z0Chunk),
        v3(xMin, yTop1, z1Chunk),
        v3(xMin, yTop1 - thickness, z1Chunk),
        v3(xMin, yTop0 - thickness, z0Chunk),
        v3(-1, 0, 0),
        uv.u0,
        uv.v0,
        uv.u1,
        uv.v1,
        trimColor,
      );

      this.addQuad(
        v3(xMax, yTop1, z1Chunk),
        v3(xMax, yTop0, z0Chunk),
        v3(xMax, yTop0 - thickness, z0Chunk),
        v3(xMax, yTop1 - thickness, z1Chunk),
        v3(1, 0, 0),
        uv.u0,
        uv.v0,
        uv.u1,
        uv.v1,
        trimColor,
      );
    }
  }

  addSlopedRoofSlab(
    x0: number,
    x1: number,
    yLow: number,
    yHigh: number,
    zLow: number,
    zHigh: number,
    thickness = 0.26,
    spec: AtlasSpec = ARCH_ATLAS_SPEC,
    roofSlot: AtlasSlot = ARCH_SLOTS.roofTerracotta,
    options: SlopedRoofSlabOptions = {},
  ): void {
    const xMin = Math.min(x0, x1);
    const xMax = Math.max(x0, x1);
    const widthX = xMax - xMin;
    if (widthX <= 1e-5 || Math.hypot(zHigh - zLow, yHigh - yLow) <= 1e-5) return;

    const roofColor = options.roofColor ?? 0xffffff;
    const soffitSlot = options.soffitSlot ?? ARCH_SLOTS.cedarPlanks;
    const soffitColor = options.soffitColor ?? '#dfc6ae';
    const trimSlot = options.trimSlot ?? ARCH_SLOTS.cedarPlanks;
    const trimColor = options.trimColor ?? '#a87d60';

    this.addSlopedPrism(
      xMin,
      xMax,
      yLow,
      yHigh,
      zLow,
      zHigh,
      thickness,
      spec,
      roofSlot,
      roofColor,
      soffitSlot,
      soffitColor,
      trimSlot,
      trimColor,
    );

    if (options.eaveTrim) {
      const signLowZ = zLow >= zHigh ? 1 : -1;
      const zOut = zLow + signLowZ * 0.04;
      const yTop = yLow - thickness + 0.07;
      const yBot = yLow - thickness;
      const uv = computeAtlasUVRect(spec, soffitSlot, 0, 0, Math.min(32, widthX * TEXELS_PER_TILE), 2);
      this.addQuad(v3(xMin, yTop, zOut), v3(xMax, yTop, zOut), v3(xMax, yBot, zOut), v3(xMin, yBot, zOut), v3(0, 0, signLowZ), uv.u0, uv.v0, uv.u1, uv.v1, soffitColor);
      this.addQuad(v3(xMin, yTop, zLow), v3(xMax, yTop, zLow), v3(xMax, yTop, zOut), v3(xMin, yTop, zOut), v3(0, 1, 0), uv.u0, uv.v0, uv.u1, uv.v1, soffitColor);
      this.addQuad(v3(xMin, yBot, zOut), v3(xMax, yBot, zOut), v3(xMax, yBot, zLow), v3(xMin, yBot, zLow), v3(0, -1, 0), uv.u0, uv.v0, uv.u1, uv.v1, soffitColor);
      this.addQuad(v3(xMin, yTop, zLow), v3(xMin, yTop, zOut), v3(xMin, yBot, zOut), v3(xMin, yBot, zLow), v3(-1, 0, 0), uv.u0, uv.v0, uv.u1, uv.v1, soffitColor);
      this.addQuad(v3(xMax, yTop, zOut), v3(xMax, yTop, zLow), v3(xMax, yBot, zLow), v3(xMax, yBot, zOut), v3(1, 0, 0), uv.u0, uv.v0, uv.u1, uv.v1, soffitColor);
    }

    if (options.vergeTrim) {
      const vergeH = thickness + 0.05;
      for (const [vx0, vx1] of [
        [xMin - 0.035, xMin + 0.03],
        [xMax - 0.03, xMax + 0.035],
      ] as const) {
        this.addSlopedPrism(
          vx0,
          vx1,
          yLow + 0.03,
          yHigh + 0.03,
          zLow,
          zHigh,
          vergeH,
          spec,
          trimSlot,
          trimColor,
          soffitSlot,
          soffitColor,
          trimSlot,
          trimColor,
          false,
        );
      }
    }
  }

  addGableTriangle(
    x: number,
    baseY: number,
    peakY: number,
    z0: number,
    z1: number,
    normalX: number,
    spec: AtlasSpec,
    slot: AtlasSlot,
    colorHex: string | number = 0xffffff,
  ): void {
    const zMid = (z0 + z1) * 0.5;
    const width = Math.abs(z1 - z0);
    const height = Math.abs(peakY - baseY);
    const uv = computeAtlasUVRect(
      spec,
      slot,
      0,
      0,
      Math.min(32, width * TEXELS_PER_TILE),
      Math.min(32, height * TEXELS_PER_TILE),
    );
    const n = v3(normalX, 0, 0);
    const iPeak = this.addVertex(v3(x, peakY, zMid), n, (uv.u0 + uv.u1) * 0.5, uv.v0, colorHex);
    const iA = this.addVertex(v3(x, baseY, z0), n, uv.u0, uv.v1, colorHex);
    const iB = this.addVertex(v3(x, baseY, z1), n, uv.u1, uv.v1, colorHex);
    if (normalX > 0) {
      this.addTriangle(iPeak, iB, iA);
    } else {
      this.addTriangle(iPeak, iA, iB);
    }
  }

  addOctagonPrism(
    cx: number,
    y0: number,
    y1: number,
    cz: number,
    rBottom: number,
    rTop: number,
    spec: AtlasSpec,
    slot: AtlasSlot,
    colorHex: string | number = 0xffffff,
    options: { capTop?: boolean; capBottom?: boolean; windBaseY?: number } = {},
  ): void {
    this.addRegularPrism(8, cx, y0, y1, cz, rBottom, rTop, spec, slot, colorHex, options);
  }

  addHexPrism(
    cx: number,
    y0: number,
    y1: number,
    cz: number,
    rBottom: number,
    rTop: number,
    spec: AtlasSpec,
    slot: AtlasSlot,
    colorHex: string | number = 0xffffff,
    options: { capTop?: boolean; capBottom?: boolean; windBaseY?: number } = {},
  ): void {
    this.addRegularPrism(6, cx, y0, y1, cz, rBottom, rTop, spec, slot, colorHex, options);
  }

  private addRegularPrism(
    sides: number,
    cx: number,
    y0: number,
    y1: number,
    cz: number,
    rBottom: number,
    rTop: number,
    spec: AtlasSpec,
    slot: AtlasSlot,
    colorHex: string | number = 0xffffff,
    options: { capTop?: boolean; capBottom?: boolean; windBaseY?: number } = {},
  ): void {
    const height = Math.abs(y1 - y0);
    const wb = options.windBaseY;
    const phase = Math.PI / sides;

    for (let i = 0; i < sides; i += 1) {
      const a0 = (i / sides) * Math.PI * 2 + phase;
      const a1 = ((i + 1) / sides) * Math.PI * 2 + phase;
      const cos0 = Math.cos(a0);
      const sin0 = Math.sin(a0);
      const cos1 = Math.cos(a1);
      const sin1 = Math.sin(a1);

      const pTop0 = v3(cx + cos0 * rTop, y1, cz + sin0 * rTop);
      const pTop1 = v3(cx + cos1 * rTop, y1, cz + sin1 * rTop);
      const pBot1 = v3(cx + cos1 * rBottom, y0, cz + sin1 * rBottom);
      const pBot0 = v3(cx + cos0 * rBottom, y0, cz + sin0 * rBottom);

      const midA = (a0 + a1) * 0.5;
      const nx = Math.cos(midA);
      const nz = Math.sin(midA);
      const ny = (rBottom - rTop) / Math.max(height, 0.01);
      const nLen = Math.hypot(nx, ny, nz);
      const n = v3(nx / nLen, ny / nLen, nz / nLen);

      const sideW = 2 * ((rBottom + rTop) * 0.5) * Math.sin(Math.PI / sides);
      const uv = computeAtlasUVRect(
        spec,
        slot,
        0,
        0,
        Math.max(4, Math.min(32, sideW * TEXELS_PER_TILE)),
        Math.max(4, Math.min(32, height * TEXELS_PER_TILE)),
      );

      const wT0 = wb !== undefined ? Math.max(0, y1 - wb) : 0;
      const wB0 = wb !== undefined ? Math.max(0, y0 - wb) : 0;
      this.addQuad(
        pTop1,
        pTop0,
        pBot0,
        pBot1,
        n,
        uv.u0,
        uv.v0,
        uv.u1,
        uv.v1,
        colorHex,
        wT0,
        wT0,
        wB0,
        wB0,
      );
    }

    if (options.capTop) {
      const uv = computeAtlasUVRect(
        spec,
        slot,
        0,
        0,
        Math.min(32, rTop * 2 * TEXELS_PER_TILE),
        Math.min(32, rTop * 2 * TEXELS_PER_TILE),
      );
      const uC = (uv.u0 + uv.u1) * 0.5;
      const vC = (uv.v0 + uv.v1) * 0.5;
      const uR = (uv.u1 - uv.u0) * 0.5;
      const vR = (uv.v1 - uv.v0) * 0.5;
      const wT = wb !== undefined ? Math.max(0, y1 - wb) : 0;
      const ring: number[] = [];
      for (let i = 0; i < sides; i += 1) {
        const a = (i / sides) * Math.PI * 2 + phase;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        ring.push(
          this.addVertex(
            v3(cx + ca * rTop, y1, cz + sa * rTop),
            v3(0, 1, 0),
            uC + ca * uR,
            vC + sa * vR,
            colorHex,
            wT,
          ),
        );
      }
      for (let i = 1; i < sides - 1; i += 1) {
        this.addTriangle(ring[0]!, ring[i + 1]!, ring[i]!);
      }
    }

    if (options.capBottom) {
      const uv = computeAtlasUVRect(
        spec,
        slot,
        0,
        0,
        Math.min(32, rBottom * 2 * TEXELS_PER_TILE),
        Math.min(32, rBottom * 2 * TEXELS_PER_TILE),
      );
      const uC = (uv.u0 + uv.u1) * 0.5;
      const vC = (uv.v0 + uv.v1) * 0.5;
      const uR = (uv.u1 - uv.u0) * 0.5;
      const vR = (uv.v1 - uv.v0) * 0.5;
      const wB = wb !== undefined ? Math.max(0, y0 - wb) : 0;
      const ring: number[] = [];
      for (let i = 0; i < sides; i += 1) {
        const a = (i / sides) * Math.PI * 2 + phase;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        ring.push(
          this.addVertex(
            v3(cx + ca * rBottom, y0, cz + sa * rBottom),
            v3(0, -1, 0),
            uC + ca * uR,
            vC + sa * vR,
            colorHex,
            wB,
          ),
        );
      }
      for (let i = 1; i < sides - 1; i += 1) {
        this.addTriangle(ring[0]!, ring[i]!, ring[i + 1]!);
      }
    }
  }

  addVoxelPuff(
    cx: number,
    cy: number,
    cz: number,
    rHoriz: number,
    ry: number,
    spec: AtlasSpec,
    slot: AtlasSlot,
    colorHex: string | number = 0xffffff,
    windBaseY = 0,
  ): void {
    this.addHexPrism(cx, cy, cy + ry, cz, rHoriz, rHoriz * 0.56, spec, slot, colorHex, {
      capTop: true,
      capBottom: false,
      windBaseY,
    });
    this.addHexPrism(cx, cy - ry, cy, cz, rHoriz * 0.6, rHoriz, spec, slot, colorHex, {
      capTop: false,
      capBottom: true,
      windBaseY,
    });
  }

  build(): THREE.BufferGeometry {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geom.setAttribute('aWindWeight', new THREE.Float32BufferAttribute(this.windWeights, 1));
    geom.setAttribute('aTerrainMode', new THREE.Float32BufferAttribute(this.terrainModes, 1));
    geom.setIndex(this.indices);
    geom.computeBoundingSphere();
    return geom;
  }
}

export function groundSlotFor(ground: TileGround): AtlasSlot {
  switch (ground) {
    case 'dirt':
      return TERRAIN_SLOTS.dirt;
    case 'stone':
    case 'bridge':
      return TERRAIN_SLOTS.stone;
    case 'wood':
      return TERRAIN_SLOTS.wood;
    case 'water':
      return TERRAIN_SLOTS.basin;
    case 'grass':
    default:
      return TERRAIN_SLOTS.grass;
  }
}

export const VALLEY_SKIRT_MARGIN = 15;
export const BASIN_SHALLOW_Y = -0.19;
export const BASIN_DEEP_Y = -1.15;

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function lerpRgbHex(t: number): number {
  const k = clamp01(t);
  const r = Math.round(255 + (196 - 255) * k);
  const g = Math.round(255 + (206 - 255) * k);
  const b = Math.round(255 + (220 - 255) * k);
  return (r << 16) | (g << 8) | b;
}

export function buildZoneStairGeometry(
  builder: GeometryBuilder,
  zone: ZoneState,
  tx: number,
  ty: number,
): boolean {
  const stairRun = findStairRunAt(zone, tx, ty);
  if (!stairRun) return false;

  const stepCount = 4;
  const stepDepth = 1 / stepCount;
  const stepHeight = ELEVATION_HEIGHT / stepCount;
  for (let s = 0; s < stepCount; s += 1) {
    const sy = (s + 1) * stepHeight;
    const zBack = ty + 1 - (s + 1) * stepDepth;
    const zFront = ty + 1 - s * stepDepth;
    const treadUv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.stairs, 0, s * 8, 16, 4);
    builder.addQuad(
      v3(tx, sy, zBack),
      v3(tx + 1, sy, zBack),
      v3(tx + 1, sy, zFront),
      v3(tx, sy, zFront),
      v3(0, 1, 0),
      treadUv.u0,
      treadUv.v0,
      treadUv.u1,
      treadUv.v1,
    );
    const riserUv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.stone, 0, 0, 16, 4);
    builder.addQuad(
      v3(tx, sy, zFront),
      v3(tx + 1, sy, zFront),
      v3(tx + 1, sy - stepHeight, zFront),
      v3(tx, sy - stepHeight, zFront),
      v3(0, 0, 1),
      riserUv.u0,
      riserUv.v0,
      riserUv.u1,
      riserUv.v1,
    );
  }
  if (tx === stairRun.xMin) {
    builder.addTiledBox(
      tx + 0.0625,
      ELEVATION_HEIGHT * 0.5 + 0.0625,
      ty + 0.5,
      0.125,
      ELEVATION_HEIGHT + 0.125,
      1.0,
      TERRAIN_ATLAS_SPEC,
      TERRAIN_SLOTS.stone,
    );
  } else if (tx === stairRun.xMax) {
    builder.addTiledBox(
      tx + 0.9375,
      ELEVATION_HEIGHT * 0.5 + 0.0625,
      ty + 0.5,
      0.125,
      ELEVATION_HEIGHT + 0.125,
      1.0,
      TERRAIN_ATLAS_SPEC,
      TERRAIN_SLOTS.stone,
    );
  }
  return true;
}

import * as THREE from 'three';
import { type LightingState, PALETTE } from '../content/palette';
import { ELEVATION_HEIGHT, PORCH_HEIGHT, findStairRunAt } from '../game/collision';
import { getTile } from '../sim/grid';
import { createRng, hashSeed } from '../sim/rng';
import type { TileGround, ZoneId, ZoneLayoutProp, ZoneState } from '../sim/state';
import type { PointLightSource, SharedLightingUniforms } from './LightingController';
import {
  ARCH_ATLAS_SPEC,
  ARCH_SLOTS,
  type AtlasSlot,
  type AtlasSpec,
  EMISSIVE_ATLAS_SPEC,
  EMISSIVE_SLOTS,
  FOLIAGE_ATLAS_SPEC,
  FOLIAGE_SLOTS,
  type SeasonalTextureBundle,
  TERRAIN_ATLAS_SPEC,
  TERRAIN_SLOTS,
  TEXELS_PER_TILE,
  computeAtlasUVRect,
} from './PixelTextures';
import { PixelToonMaterial } from './PixelToonMaterial';
import { createZoneTerrainSplatMaterial } from './TerrainSplatMaterial';
import type { WaterRenderer } from './WaterRenderer';
import {
  LAYER_EMISSIVE,
  LAYER_FX,
  LAYER_OPAQUE,
  LAYER_OUTLINE,
  LAYER_WATER,
  assignRenderLayers,
} from './layers';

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

    // Top (+Y)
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

    // South (+Z) - top edge at y1, bottom at y0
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

    // North (-Z)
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

    // East (+X)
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

    // West (-X)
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

const POND_CENTER_X = 29.0;
const POND_CENTER_Z = 20.0;
const POND_RADIUS = 2.95;
export const BASIN_SHALLOW_Y = -0.19;
export const BASIN_DEEP_Y = -1.15;

interface TerrainCellSpec {
  ground: TileGround;
  elevation: number;
  waterDepth?: number;
}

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

function getTerrainOrSkirtCell(
  zone: ZoneState,
  tx: number,
  ty: number,
): TerrainCellSpec | undefined {
  const inPlayable = tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height;
  if (inPlayable) {
    return getTile(zone, tx, ty);
  }
  if (
    tx < -VALLEY_SKIRT_MARGIN ||
    tx >= zone.width + VALLEY_SKIRT_MARGIN ||
    ty < -VALLEY_SKIRT_MARGIN ||
    ty >= zone.height + VALLEY_SKIRT_MARGIN
  ) {
    return undefined;
  }

  if (ty >= 26 && ty <= 29) {
    return {
      ground: 'water',
      elevation: 0,
      waterDepth: ty === 26 || ty === 29 ? 0.45 : 1.0,
    };
  }
  if (ty === 25 || ty === 30) {
    return { ground: 'grass', elevation: 0 };
  }
  if (ty < 0 && (tx === 23 || tx === 24)) {
    return { ground: 'stone', elevation: 0 };
  }
  if (ty < 0 && tx >= 21 && tx <= 26) {
    return { ground: 'grass', elevation: 0 };
  }
  if (tx >= zone.width && (ty === 13 || ty === 14)) {
    return { ground: 'dirt', elevation: 0 };
  }
  if (tx >= zone.width && ty >= 11 && ty <= 16) {
    return { ground: 'grass', elevation: 0 };
  }
  if (ty >= zone.height && tx >= 16 && tx <= 19) {
    return { ground: ty < zone.height + 5 ? 'stone' : 'dirt', elevation: 0 };
  }
  if (ty >= zone.height && tx >= 14 && tx <= 21) {
    return { ground: 'grass', elevation: 0 };
  }

  const dxOut = tx < 0 ? -tx : tx >= zone.width ? tx - (zone.width - 1) : 0;
  const dzOut = ty < 0 ? -ty : ty >= zone.height ? ty - (zone.height - 1) : 0;
  const distOut = Math.hypot(dxOut, dzOut);

  let elevCap = 3;
  if (ty < 0 && tx >= 20 && tx <= 27) {
    elevCap = distOut > 8 ? 1 : 0;
  } else if (tx >= zone.width && ty >= 10 && ty <= 17) {
    elevCap = distOut > 8 ? 1 : 0;
  } else if (ty >= zone.height && tx >= 13 && tx <= 22) {
    elevCap = distOut > 8 ? 1 : 0;
  } else if (ty >= 23 && ty <= 32) {
    elevCap = ty === 24 || ty === 31 ? 1 : 0;
  }

  const wobble =
    Math.sin(tx * 0.29 + ty * 0.21) * 1.15 + Math.cos(tx * 0.19 - ty * 0.33) * 0.85;
  const eff = distOut + wobble;
  const rawElev = eff >= 13.5 ? 3 : eff >= 8.2 ? 2 : eff >= 3.2 ? 1 : 0;
  return {
    ground: 'grass',
    elevation: Math.min(rawElev, elevCap),
  };
}

function cellSurfaceY(zone: ZoneState, tx: number, ty: number): number {
  const tile = getTerrainOrSkirtCell(zone, tx, ty);
  if (!tile) return 0;
  if (tile.ground === 'water' || tile.ground === 'bridge') {
    return -0.35;
  }
  if (tile.ground === 'wood' && tile.elevation === 0) {
    return PORCH_HEIGHT;
  }
  return tile.elevation * ELEVATION_HEIGHT;
}

export function samplePondBasinY(zone: ZoneState, wx: number, wz: number): number {
  const baseTx = Math.floor(wx);
  const baseTz = Math.floor(wz);
  let minDryDist = Infinity;

  for (let dz = -1; dz <= 1; dz += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const tx = baseTx + dx;
      const tz = baseTz + dz;
      const tile = getTerrainOrSkirtCell(zone, tx, tz);
      if (tile && (tile.ground === 'water' || tile.ground === 'bridge')) {
        continue;
      }
      const bx = Math.max(tx - wx, 0, wx - (tx + 1));
      const bz = Math.max(tz - wz, 0, wz - (tz + 1));
      minDryDist = Math.min(minDryDist, Math.hypot(bx, bz));
    }
  }

  const edgeSmooth = smoothstep(0, 0.65, minDryDist);
  const radialDist = Math.hypot(wx - POND_CENTER_X, wz - POND_CENTER_Z);
  const radialRatio = clamp01(1 - radialDist / POND_RADIUS);
  const radialBowl = radialRatio * radialRatio * (3 - 2 * radialRatio);
  const bowl = radialBowl * edgeSmooth;
  return BASIN_SHALLOW_Y + (BASIN_DEEP_Y - BASIN_SHALLOW_Y) * bowl;
}

function sampleCreekBasinY(wx: number, wz: number): number {
  const t = clamp01(1 - Math.abs(wz - 28.0) / 2.0);
  const bowl = t * t * (3 - 2 * t);
  const ripple = Math.sin(wx * 0.45) * 0.04 * bowl;
  return BASIN_SHALLOW_Y + (BASIN_DEEP_Y - BASIN_SHALLOW_Y) * bowl + ripple;
}

export interface OutdoorZoneSceneObjects {
  readonly zoneId: ZoneId;
  readonly group: THREE.Group;
  readonly terrainMaterial: PixelToonMaterial;
  readonly archMaterials: readonly PixelToonMaterial[];
  readonly foliageMaterials: readonly PixelToonMaterial[];
  readonly pointLights: readonly PointLightSource[];
  readonly hoverReticle: THREE.Group;
  readonly hoverReticleMaterial: THREE.MeshBasicMaterial;
  readonly chimneyOrigin: THREE.Vector3;
  readonly chimneyOrigins: readonly THREE.Vector3[];
  readonly waterMeshes: readonly THREE.Mesh[];
  applySeasonBundle(bundle: SeasonalTextureBundle): void;
  setCoopBuilt?: (built: boolean) => void;
  setBarnBuilt?: (built: boolean) => void;
  setRestorationStage?: (stage: number) => void;
  syncObstacles(zone: ZoneState): boolean;
  syncTilledTiles?: (zone: ZoneState) => void;
  syncForage(zone: ZoneState): void;
  triggerTreeHit(tx: number, ty: number, hitFromX?: number, hitFromZ?: number): void;
  triggerTreeFell(tx: number, ty: number, fallFromX?: number, fallFromZ?: number): void;
  update(dt: number, elapsedSeconds: number): void;
  updateObstacles(dt: number): void;
  updateHoverReticle(zone: ZoneState, hovered: { x: number; y: number; inRange: boolean } | null, time: number): void;
  dispose(): void;
}

export type HomesteadSceneObjects = OutdoorZoneSceneObjects;

export interface FarmhouseSceneObjects {
  readonly group: THREE.Group;
  readonly pointLights: readonly PointLightSource[];
  readonly hoverReticle: THREE.Group;
  readonly hoverReticleMaterial: THREE.MeshBasicMaterial;
  applySeasonBundle(bundle: SeasonalTextureBundle): void;
  setRestorationStage(stage: number): void;
  setGrandMaster(active: boolean): void;
  getVisibleTrophyCount(): number;
  isMasteryCrownVisible(): boolean;
  update(dt: number, elapsedSeconds: number, lighting: LightingState): void;
  updateHoverReticle(zone: ZoneState, hovered: { x: number; y: number; inRange: boolean } | null, time: number): void;
  dispose(): void;
}

export function makeToonMaterial(
  sharedUniforms: SharedLightingUniforms,
  map: THREE.Texture | null,
  spec: AtlasSpec,
  options: Partial<ConstructorParameters<typeof PixelToonMaterial>[0]> = {},
): PixelToonMaterial {
  return new PixelToonMaterial({
    sharedUniforms,
    map,
    texSize: [spec.width, spec.height],
    vertexColors: true,
    ...options,
  });
}

export function createHoverReticle(): { group: THREE.Group; material: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();
  const builder = new GeometryBuilder();

  const addBorderRing = (inner: number, outer: number, colorHex: string | number) => {
    const bars: ReadonlyArray<readonly [number, number, number, number]> = [
      [-outer, outer, -outer, -inner],
      [-outer, outer, inner, outer],
      [-outer, -inner, -inner, inner],
      [inner, outer, -inner, inner],
    ];
    for (const [x0, x1, z0, z1] of bars) {
      builder.addQuad(
        v3(x0, 0, z0),
        v3(x1, 0, z0),
        v3(x1, 0, z1),
        v3(x0, 0, z1),
        v3(0, 1, 0),
        0,
        0,
        1,
        1,
        colorHex,
      );
    }
  };

  addBorderRing(0.45, 0.495, '#3b251b');
  addBorderRing(0.385, 0.445, '#fff8dc');

  const arm = 0.22;
  const thick = 0.055;
  const corners: Array<[number, number, number, number]> = [
    [-0.49, -0.49, 1, 1],
    [0.49, -0.49, -1, 1],
    [0.49, 0.49, -1, -1],
    [-0.49, 0.49, 1, -1],
  ];
  for (const [cx, cz, sx, sz] of corners) {
    const x0 = Math.min(cx, cx + sx * arm);
    const x1 = Math.max(cx, cx + sx * arm);
    const zH0 = Math.min(cz, cz + sz * thick);
    const zH1 = Math.max(cz, cz + sz * thick);
    builder.addQuad(
      v3(x0, 0.002, zH0),
      v3(x1, 0.002, zH0),
      v3(x1, 0.002, zH1),
      v3(x0, 0.002, zH1),
      v3(0, 1, 0),
      0,
      0,
      1,
      1,
      0xffffff,
    );
    const xV0 = Math.min(cx, cx + sx * thick);
    const xV1 = Math.max(cx, cx + sx * thick);
    const z0 = Math.min(cz, cz + sz * arm);
    const z1 = Math.max(cz, cz + sz * arm);
    builder.addQuad(
      v3(xV0, 0.002, z0),
      v3(xV1, 0.002, z0),
      v3(xV1, 0.002, z1),
      v3(xV0, 0.002, z1),
      v3(0, 1, 0),
      0,
      0,
      1,
      1,
      0xffffff,
    );
  }

  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffd966'),
    vertexColors: true,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(builder.build(), material);
  assignRenderLayers(mesh, [LAYER_FX]);
  group.add(mesh);
  group.visible = false;
  return { group, material };
}

export function updateTileHoverReticle(
  hoverReticle: THREE.Group,
  hoverReticleMaterial: THREE.MeshBasicMaterial,
  zone: ZoneState,
  hovered: { x: number; y: number; inRange: boolean } | null,
  time: number,
): void {
  if (!hovered) {
    hoverReticle.visible = false;
    return;
  }
  const tile = getTile(zone, hovered.x, hovered.y);
  if (!tile) {
    hoverReticle.visible = false;
    return;
  }
  const baseY =
    tile.ground === 'water'
      ? -0.06
      : tile.ground === 'wood' && tile.elevation === 0
        ? PORCH_HEIGHT
        : tile.elevation * ELEVATION_HEIGHT;
  const pulseAmp = hovered.inRange ? 0.032 : 0.014;
  const pulseSpeed = hovered.inRange ? 5.2 : 2.6;
  const pulse = 1 + Math.sin(time * pulseSpeed) * pulseAmp;
  hoverReticle.visible = true;
  hoverReticle.position.set(hovered.x + 0.5, baseY + 0.045, hovered.y + 0.5);
  hoverReticle.scale.set(pulse, 1, pulse);
  hoverReticleMaterial.color.set(hovered.inRange ? '#ffd966' : '#ded4c2');
  hoverReticleMaterial.opacity = hovered.inRange ? 0.96 : 0.54;
}

function resolveForageTintHex(itemId: string): string {
  switch (itemId) {
    case 'wild_daffodil':
      return PALETTE.sunflowerGold;
    case 'spring_berry':
      return PALETTE.blossomPink;
    case 'sweet_mint':
      return PALETTE.springGrassLight;
    case 'sun_berry':
      return PALETTE.warmLantern;
    case 'chanterelle':
      return PALETTE.autumnOchre;
    case 'wild_chestnut':
      return PALETTE.warmCedar;
    case 'frost_truffle':
      return PALETTE.snowHighlight;
    case 'winter_holly':
      return PALETTE.mapleCrimson;
    default:
      return PALETTE.blossomLight;
  }
}

export interface ForageClusterRenderer {
  readonly mesh: THREE.InstancedMesh;
  readonly sparkleMesh: THREE.InstancedMesh;
  sync(zone: ZoneState): void;
  update(elapsedSeconds: number): void;
  dispose(): void;
}

interface ForageEntry {
  x: number;
  baseY: number;
  z: number;
  rotY: number;
  scale: number;
  seed: number;
}

export function buildForageClusterRenderer(
  sharedUniforms: SharedLightingUniforms,
  maxInstances = 24,
): ForageClusterRenderer {
  const b = new GeometryBuilder();
  const baseGreen = '#4a7a36';
  const baseLeaf = '#629c44';
  // Lush elevated collectible cluster so forageables pop clearly above low-profile meadow flowers
  b.addTiledBox(0, 0.06, 0, 0.44, 0.09, 0.44, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, baseGreen);
  b.addTiledBox(-0.14, 0.12, 0.07, 0.18, 0.08, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, baseLeaf);
  b.addTiledBox(0.14, 0.12, -0.07, 0.18, 0.08, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, baseLeaf);
  b.addTiledBox(0, 0.27, 0, 0.25, 0.24, 0.25, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, 0xffffff);
  b.addTiledBox(-0.14, 0.2, 0.11, 0.15, 0.15, 0.15, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, 0xf2f2f2);
  b.addTiledBox(0.13, 0.21, -0.11, 0.15, 0.16, 0.15, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, 0xf8f8f8);

  const geom = b.build();
  const mat = makeToonMaterial(sharedUniforms, null, ARCH_ATLAS_SPEC, {
    outlineObjectId: 222,
    instanceIdStride: 1,
    windAmp: 0.025,
    windFreq: 2.3,
    windBaseY: 0,
  });
  const mesh = new THREE.InstancedMesh(geom, mat, maxInstances);
  mesh.name = 'clutter_forage';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  assignRenderLayers(mesh, [LAYER_OPAQUE, LAYER_OUTLINE]);

  const maxSparkles = maxInstances * 2;
  const sparkleGeom = new THREE.BoxGeometry(0.068, 0.068, 0.068);
  const sparkleMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(PALETTE.sunflowerGold),
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
  });
  const sparkleMesh = new THREE.InstancedMesh(sparkleGeom, sparkleMat, maxSparkles);
  sparkleMesh.name = 'forage_sparkles';
  sparkleMesh.castShadow = false;
  sparkleMesh.frustumCulled = false;
  sparkleMesh.count = 0;
  sparkleMesh.visible = false;
  assignRenderLayers(sparkleMesh, [LAYER_FX]);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const entries: ForageEntry[] = [];

  const update = (elapsedSeconds: number) => {
    const count = entries.length;
    if (count === 0) {
      mesh.visible = false;
      mesh.count = 0;
      sparkleMesh.visible = false;
      sparkleMesh.count = 0;
      return;
    }

    let sparkleIdx = 0;
    for (let i = 0; i < count; i += 1) {
      const e = entries[i]!;
      const bob = Math.sin(elapsedSeconds * 2.8 + e.seed) * 0.03 + 0.03;
      const swayYaw = e.rotY + Math.sin(elapsedSeconds * 1.8 + e.seed) * 0.08;
      dummy.position.set(e.x, e.baseY + bob, e.z);
      dummy.rotation.set(0, swayYaw, 0);
      dummy.scale.setScalar(e.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      for (let s = 0; s < 2 && sparkleIdx < maxSparkles; s += 1) {
        const cycle = (elapsedSeconds * 0.95 + e.seed * 0.37 + s * 0.5) % 1.25;
        const t = cycle / 1.25;
        const angle = elapsedSeconds * 2.1 + e.seed + s * Math.PI;
        const rad = 0.22;
        const sx = e.x + Math.cos(angle) * rad;
        const sy = e.baseY + 0.24 + t * 0.34;
        const sz = e.z + Math.sin(angle) * rad;
        const pulse = Math.sin(t * Math.PI);
        dummy.position.set(sx, sy, sz);
        dummy.rotation.set(0.4, elapsedSeconds * 2.6 + s, 0.4);
        dummy.scale.setScalar(Math.max(0.01, pulse * 1.08));
        dummy.updateMatrix();
        sparkleMesh.setMatrixAt(sparkleIdx, dummy.matrix);
        sparkleIdx += 1;
      }
    }

    mesh.count = count;
    mesh.visible = true;
    mesh.instanceMatrix.needsUpdate = true;

    sparkleMesh.count = sparkleIdx;
    sparkleMesh.visible = sparkleIdx > 0;
    sparkleMesh.instanceMatrix.needsUpdate = true;
  };

  const sync = (zone: ZoneState) => {
    entries.length = 0;
    let idx = 0;
    for (let ty = 0; ty < zone.height && idx < maxInstances; ty += 1) {
      for (let tx = 0; tx < zone.width && idx < maxInstances; tx += 1) {
        const tile = getTile(zone, tx, ty);
        if (!tile?.forage) continue;
        const elevY =
          tile.ground === 'wood' && tile.elevation === 0
            ? PORCH_HEIGHT
            : tile.elevation * ELEVATION_HEIGHT;
        const jitterX = (((tx * 19 + ty * 31) % 7) - 3) * 0.03;
        const jitterZ = (((tx * 13 + ty * 23) % 7) - 3) * 0.03;
        entries.push({
          x: tx + 0.5 + jitterX,
          baseY: elevY,
          z: ty + 0.5 + jitterZ,
          rotY: ((tx * 7 + ty * 11) % 8) * (Math.PI / 4),
          scale: tile.forage.quality === 1 ? 1.14 : 1.0,
          seed: tx * 1.73 + ty * 2.41,
        });
        tint.set(resolveForageTintHex(tile.forage.itemId));
        mesh.setColorAt(idx, tint);
        idx += 1;
      }
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    update(0);
  };

  return {
    mesh,
    sparkleMesh,
    sync,
    update,
    dispose() {
      geom.dispose();
      mat.dispose();
      sparkleGeom.dispose();
      sparkleMat.dispose();
    },
  };
}

export function buildTreeTrunkGeometry(): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  b.addHexPrism(0, 0, 1.55, 0, 0.34, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
  return b.build();
}

export function buildPineCanopyGeometry(): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  b.addHexPrism(0, 1.05, 1.85, 0, 1.02, 0.42, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, 0xffffff, {
    capTop: true,
    capBottom: true,
    windBaseY: 1.05,
  });
  b.addHexPrism(0, 1.65, 2.5, 0, 0.82, 0.3, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, 0xffffff, {
    capTop: true,
    capBottom: false,
    windBaseY: 1.05,
  });
  b.addHexPrism(0, 2.25, 3.1, 0, 0.54, 0.14, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, 0xffffff, {
    capTop: true,
    capBottom: false,
    windBaseY: 1.05,
  });
  return b.build();
}

export function buildBroadleafCanopyGeometry(slot: AtlasSlot): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  b.addVoxelPuff(0, 2.25, 0, 0.95, 0.68, FOLIAGE_ATLAS_SPEC, slot, 0xffffff, 1.2);
  b.addVoxelPuff(-0.48, 2.05, 0.25, 0.56, 0.44, FOLIAGE_ATLAS_SPEC, slot, 0xf6f6f6, 1.2);
  b.addVoxelPuff(0.46, 2.1, -0.22, 0.54, 0.42, FOLIAGE_ATLAS_SPEC, slot, 0xfcfcfc, 1.2);
  b.addVoxelPuff(0.08, 2.8, 0.05, 0.58, 0.44, FOLIAGE_ATLAS_SPEC, slot, 0xffffff, 1.2);
  return b.build();
}

export function buildLowProfileFlowerGeometry(): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  const grassUv = computeAtlasUVRect(FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.grassTuft, 0, 0, 16, 16);
  const flowerUv = computeAtlasUVRect(FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.wildflower, 0, 0, 16, 16);

  for (const [ox, oz, yaw] of [
    [-0.08, 0.0, 0.3],
    [0.09, 0.05, 1.4],
  ] as const) {
    const ca = Math.cos(yaw);
    const sa = Math.sin(yaw);
    b.addQuad(
      v3(ox - ca * 0.08, 0.0, oz - sa * 0.08),
      v3(ox + ca * 0.08, 0.0, oz + sa * 0.08),
      v3(ox + ca * 0.09, 0.11, oz + sa * 0.09),
      v3(ox - ca * 0.09, 0.11, oz - sa * 0.09),
      v3(-sa, 0.4, ca),
      grassUv.u0,
      grassUv.v1,
      grassUv.u1,
      grassUv.v0,
      0xebebeb,
      0,
      0,
      0.8,
      0.8,
    );
  }
  b.addQuad(
    v3(-0.14, 0.07, -0.06),
    v3(-0.02, 0.07, -0.06),
    v3(-0.02, 0.07, 0.06),
    v3(-0.14, 0.07, 0.06),
    v3(0, 1, 0),
    flowerUv.u0,
    flowerUv.v0,
    flowerUv.u1,
    flowerUv.v1,
    0xf2f2f2,
    0.7,
    0.7,
    0.7,
    0.7,
  );
  b.addQuad(
    v3(0.03, 0.09, -0.01),
    v3(0.15, 0.09, -0.01),
    v3(0.15, 0.09, 0.11),
    v3(0.03, 0.09, 0.11),
    v3(0, 1, 0),
    flowerUv.u0,
    flowerUv.v0,
    flowerUv.u1,
    flowerUv.v1,
    0xf5f5f5,
    0.8,
    0.8,
    0.8,
    0.8,
  );
  return b.build();
}

export function buildWeedClumpGeometry(): THREE.BufferGeometry {
  const b = new GeometryBuilder();

  b.addHexPrism(0, 0, 0.34, 0, 0.27, 0.22, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, 0xd8ded4, {
    capTop: true,
    windBaseY: 0.14,
  });

  b.addHexPrism(-0.19, 0, 0.26, 0.06, 0.19, 0.15, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, 0xd2d8ce, {
    capTop: true,
    windBaseY: 0.14,
  });
  b.addHexPrism(0.19, 0, 0.25, -0.06, 0.19, 0.15, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, 0xdce2d8, {
    capTop: true,
    windBaseY: 0.14,
  });
  b.addHexPrism(-0.06, 0, 0.28, -0.18, 0.19, 0.15, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, 0xd6dcd2, {
    capTop: true,
    windBaseY: 0.14,
  });
  b.addHexPrism(0.07, 0, 0.27, 0.17, 0.19, 0.15, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, 0xe0e6dc, {
    capTop: true,
    windBaseY: 0.14,
  });

  b.addHexPrism(0.01, 0.2, 0.46, -0.01, 0.22, 0.14, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.leafCanopy, 0xedf2e8, {
    capTop: true,
    windBaseY: 0.14,
  });
  b.addTiledBox(-0.07, 0.44, 0.04, 0.14, 0.2, 0.14, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.leafCanopy, 0xf6faf2, {
    windBaseY: 0.14,
  });
  b.addTiledBox(0.14, 0.36, -0.05, 0.16, 0.16, 0.14, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.leafCanopy, 0xeaf0e6, {
    windBaseY: 0.14,
  });
  b.addTiledBox(-0.13, 0.33, 0.11, 0.14, 0.14, 0.14, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.leafCanopy, 0xe4eae0, {
    windBaseY: 0.14,
  });

  return b.build();
}

export function buildTwigClumpGeometry(): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  b.addTiledBox(0, 0.0625, 0, 0.5625, 0.125, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
  b.addTiledBox(0.0625, 0.125, 0.125, 0.125, 0.125, 0.375, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
  return b.build();
}

export interface TrackedClutterEntry {
  x: number;
  y: number;
  z: number;
  scale: number;
  rot: number;
  tx?: number;
  ty?: number;
}

export function createClutterSuppressionSync(
  zone: ZoneState,
  grassMesh: THREE.InstancedMesh | null,
  grassEntries: readonly TrackedClutterEntry[],
  flowerMesh: THREE.InstancedMesh | null,
  flowerEntries: readonly TrackedClutterEntry[],
): (targetZone: ZoneState) => void {
  const byTile = new Map<string, { grass: number[]; flower: number[] }>();
  const register = (entries: readonly TrackedClutterEntry[], bucket: 'grass' | 'flower') => {
    for (let i = 0; i < entries.length; i += 1) {
      const e = entries[i]!;
      if (e.tx === undefined || e.ty === undefined) continue;
      const key = `${e.tx},${e.ty}`;
      let rec = byTile.get(key);
      if (!rec) {
        rec = { grass: [], flower: [] };
        byTile.set(key, rec);
      }
      rec[bucket].push(i);
    }
  };
  register(grassEntries, 'grass');
  register(flowerEntries, 'flower');

  const suppressedKeys = new Set<string>();
  const dummy = new THREE.Object3D();

  const applyForEntry = (mesh: THREE.InstancedMesh, idx: number, entry: TrackedClutterEntry, hidden: boolean) => {
    if (hidden) {
      dummy.position.set(0, -100, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0);
    } else {
      dummy.position.set(entry.x, entry.y, entry.z);
      dummy.rotation.set(0, entry.rot, 0);
      dummy.scale.setScalar(entry.scale);
    }
    dummy.updateMatrix();
    mesh.setMatrixAt(idx, dummy.matrix);
  };

  const sync = (targetZone: ZoneState) => {
    if (targetZone.id !== zone.id) return;
    let grassDirty = false;
    let flowerDirty = false;

    for (const [key, rec] of byTile.entries()) {
      const comma = key.indexOf(',');
      const tx = Number(key.slice(0, comma));
      const ty = Number(key.slice(comma + 1));
      const tile = getTile(targetZone, tx, ty);
      const shouldHide = !tile || tile.tilled || Boolean(tile.placeable) || Boolean(tile.obstacle);
      const currentlyHidden = suppressedKeys.has(key);
      if (shouldHide === currentlyHidden) continue;

      if (shouldHide) {
        suppressedKeys.add(key);
      } else {
        suppressedKeys.delete(key);
      }

      if (grassMesh && rec.grass.length > 0) {
        for (const idx of rec.grass) {
          applyForEntry(grassMesh, idx, grassEntries[idx]!, shouldHide);
        }
        grassDirty = true;
      }
      if (flowerMesh && rec.flower.length > 0) {
        for (const idx of rec.flower) {
          applyForEntry(flowerMesh, idx, flowerEntries[idx]!, shouldHide);
        }
        flowerDirty = true;
      }
    }

    if (grassMesh && grassDirty) grassMesh.instanceMatrix.needsUpdate = true;
    if (flowerMesh && flowerDirty) flowerMesh.instanceMatrix.needsUpdate = true;
  };

  sync(zone);
  return sync;
}

function addSingleSignpostGeometry(
  builder: GeometryBuilder,
  snowBuilder: GeometryBuilder,
  prop: ZoneLayoutProp,
  elevY: number,
): void {
  const wx = prop.x + prop.width * 0.5;
  const wz = prop.y + prop.height * 0.5;

  builder.addTiledBox(wx, elevY + 0.08, wz, 0.28, 0.16, 0.28, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  builder.addTiledBox(wx, elevY + 0.72, wz, 0.16, 1.28, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
  builder.addTiledBox(wx, elevY + 1.38, wz, 0.2, 0.08, 0.2, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  snowBuilder.addTiledBox(wx, elevY + 1.44, wz, 0.22, 0.05, 0.22, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);

  const isNorthOnly = prop.id.includes('north');
  const isEastOnly = prop.id.includes('east');

  if (isNorthOnly) {
    builder.addTiledBox(wx, elevY + 1.12, wz - 0.1, 0.1, 0.2, 0.64, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
    builder.addTiledBox(wx, elevY + 1.12, wz - 0.44, 0.07, 0.14, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta);
    builder.addTiledBox(wx + 0.06, elevY + 1.12, wz - 0.08, 0.02, 0.13, 0.48, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
    builder.addTiledBox(wx, elevY + 0.86, wz + 0.06, 0.48, 0.15, 0.08, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  } else if (isEastOnly) {
    builder.addTiledBox(wx + 0.1, elevY + 1.12, wz, 0.64, 0.2, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
    builder.addTiledBox(wx + 0.44, elevY + 1.12, wz, 0.12, 0.14, 0.07, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta);
    builder.addTiledBox(wx + 0.08, elevY + 1.12, wz + 0.06, 0.48, 0.13, 0.02, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
    builder.addTiledBox(wx - 0.06, elevY + 0.86, wz, 0.08, 0.15, 0.48, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  } else {
    builder.addTiledBox(wx - 0.14, elevY + 1.12, wz, 0.68, 0.19, 0.09, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
    builder.addTiledBox(wx - 0.5, elevY + 1.12, wz, 0.11, 0.13, 0.07, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta);
    builder.addTiledBox(wx - 0.12, elevY + 1.12, wz + 0.055, 0.52, 0.12, 0.02, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
    builder.addTiledBox(wx, elevY + 0.86, wz - 0.14, 0.09, 0.19, 0.64, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
    builder.addTiledBox(wx, elevY + 0.86, wz - 0.48, 0.07, 0.13, 0.11, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta);
    builder.addTiledBox(wx + 0.055, elevY + 0.86, wz - 0.12, 0.02, 0.12, 0.48, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
  }
}

export function buildZoneSignposts(
  zone: ZoneState,
  group: THREE.Group,
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[],
  archMaterials: PixelToonMaterial[],
  sharedUniforms: SharedLightingUniforms,
  bundle: SeasonalTextureBundle,
  snowBuilder: GeometryBuilder,
): void {
  const signpostProps = zone.props.filter((p) => p.kind === 'signpost');
  if (signpostProps.length === 0) return;

  const signB = new GeometryBuilder();
  for (const prop of signpostProps) {
    const elevY = (getTile(zone, prop.x, prop.y)?.elevation ?? 0) * ELEVATION_HEIGHT;
    addSingleSignpostGeometry(signB, snowBuilder, prop, elevY);
  }
  const signGeom = signB.build();
  geometries.push(signGeom);
  const signMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 26,
  });
  materials.push(signMat);
  archMaterials.push(signMat);
  const signMesh = new THREE.Mesh(signGeom, signMat);
  signMesh.name = 'prop_signposts';
  signMesh.castShadow = true;
  signMesh.receiveShadow = true;
  assignRenderLayers(signMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  group.add(signMesh);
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

export function addRoofRidgeSnowCap(
  snowBuilder: GeometryBuilder,
  cx: number,
  ridgeY: number,
  cz: number,
  widthX: number,
  eaveLowY: number,
  zNorth: number,
  zSouth: number,
): void {
  // Continuous winter snow blanket capping the roof ridge & overhanging eaves
  const halfX = (widthX + 0.14) * 0.5;
  const shoulderZ = (zSouth - cz) * 0.42;
  const shoulderY = ridgeY - (ridgeY - eaveLowY) * 0.42;
  const ridgeZ = 0.24;

  snowBuilder.addQuad(
    v3(cx - halfX, shoulderY + 0.12, cz - shoulderZ),
    v3(cx + halfX, shoulderY + 0.12, cz - shoulderZ),
    v3(cx + halfX, ridgeY + 0.14, cz - ridgeZ),
    v3(cx - halfX, ridgeY + 0.14, cz - ridgeZ),
    v3(0, 0.85, -0.52),
    0,
    0,
    1,
    1,
    PALETTE.snowHighlight,
  );
  snowBuilder.addQuad(
    v3(cx - halfX, ridgeY + 0.14, cz + ridgeZ),
    v3(cx + halfX, ridgeY + 0.14, cz + ridgeZ),
    v3(cx + halfX, shoulderY + 0.12, cz + shoulderZ),
    v3(cx - halfX, shoulderY + 0.12, cz + shoulderZ),
    v3(0, 0.85, 0.52),
    0,
    0,
    1,
    1,
    PALETTE.snowShadow,
  );
  snowBuilder.addTiledBox(
    cx,
    ridgeY + 0.12,
    cz,
    widthX + 0.14,
    0.18,
    0.58,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.plasterTimber,
    PALETTE.snowHighlight,
  );
  snowBuilder.addTiledBox(
    cx,
    eaveLowY + 0.08,
    zNorth + 0.14,
    widthX + 0.16,
    0.15,
    0.42,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.plasterTimber,
    PALETTE.snowHighlight,
  );
  snowBuilder.addTiledBox(
    cx,
    eaveLowY + 0.08,
    zSouth - 0.14,
    widthX + 0.16,
    0.15,
    0.42,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.plasterTimber,
    PALETTE.snowShadow,
  );
}

export interface ZoneTerrainCell {
  ground: TileGround;
  elevation: number;
  waterDepth?: number;
}

export interface BuildMergedTerrainOptions {
  getCell: (tx: number, ty: number) => ZoneTerrainCell | undefined;
  isChannel: (tx: number, ty: number, cell: ZoneTerrainCell) => boolean;
  getSurfaceY: (tx: number, ty: number, cell: ZoneTerrainCell) => number;
  sampleBasinY: (wx: number, wz: number) => number;
  getWallSlot: (
    cell: ZoneTerrainCell,
    neighbor: ZoneTerrainCell,
    nx: number,
    ny: number,
  ) => AtlasSlot;
}

export function buildMergedZoneTerrainGeometry(
  zone: ZoneState,
  options: BuildMergedTerrainOptions,
): THREE.BufferGeometry {
  const terrainBuilder = new GeometryBuilder();
  const minGridX = -VALLEY_SKIRT_MARGIN;
  const maxGridX = zone.width + VALLEY_SKIRT_MARGIN;
  const minGridY = -VALLEY_SKIRT_MARGIN;
  const maxGridY = zone.height + VALLEY_SKIRT_MARGIN;
  const gridW = maxGridX - minGridX;
  const gridH = maxGridY - minGridY;
  const emitted = new Uint8Array(gridW * gridH);

  const isPlayableStair = (tx: number, ty: number): boolean =>
    tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height && findStairRunAt(zone, tx, ty) !== undefined;

  const isFlatNormalCell = (tx: number, ty: number, cell: ZoneTerrainCell | undefined): cell is ZoneTerrainCell =>
    Boolean(cell) &&
    cell!.ground !== 'water' &&
    cell!.ground !== 'bridge' &&
    !options.isChannel(tx, ty, cell!) &&
    !isPlayableStair(tx, ty);

  const emitWallSegment = (
    tx: number,
    ty: number,
    cell: ZoneTerrainCell,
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
    if (!neighbor) {
      const skirtUv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.cliff, 0, 0, 16, 16);
      terrainBuilder.addQuad(
        p0,
        p1,
        v3(p1.x, -2.0, p1.z),
        v3(p0.x, -2.0, p0.z),
        normal,
        skirtUv.u0,
        skirtUv.v0,
        skirtUv.u1,
        skirtUv.v1,
      );
      return;
    }

    if (
      nx >= 0 &&
      nx < zone.width &&
      ny >= 0 &&
      ny < zone.height &&
      findStairRunAt(zone, nx, ny) !== undefined &&
      dy === 1
    ) {
      return;
    }

    const nY = options.getSurfaceY(nx, ny, neighbor);
    if (yTop > nY + 0.01) {
      const drop = yTop - nY;
      const wallSlot = options.getWallSlot(cell, neighbor, nx, ny);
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

  for (let ty = minGridY; ty < maxGridY; ty += 1) {
    for (let tx = minGridX; tx < maxGridX; tx += 1) {
      const idx = (ty - minGridY) * gridW + (tx - minGridX);
      if (emitted[idx]) continue;

      const cell = options.getCell(tx, ty);
      if (!cell) continue;

      if (options.isChannel(tx, ty, cell)) {
        const uv = computeAtlasUVRect(
          TERRAIN_ATLAS_SPEC,
          TERRAIN_SLOTS.basin,
          (tx & 1) * 16,
          (ty & 1) * 16,
          16,
          16,
        );
        const n = v3(0, 1, 0);
        const uSpan = uv.u1 - uv.u0;
        const vSpan = uv.v1 - uv.v0;
        const inPlayable = tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height;
        const isHomesteadCreek = zone.id === 'homestead' && ty > 24;
        const subX = isHomesteadCreek ? 1 : inPlayable ? 2 : 1;
        const subZ = inPlayable ? 2 : 1;
        const stepX = 1 / subX;
        const stepZ = 1 / subZ;
        const depthSpan = BASIN_SHALLOW_Y - BASIN_DEEP_Y;

        for (let sz = 0; sz < subZ; sz += 1) {
          for (let sx = 0; sx < subX; sx += 1) {
            const x0 = tx + sx * stepX;
            const z0 = ty + sz * stepZ;
            const x1 = x0 + stepX;
            const z1 = z0 + stepZ;
            const y00 = options.sampleBasinY(x0, z0);
            const y10 = options.sampleBasinY(x1, z0);
            const y11 = options.sampleBasinY(x1, z1);
            const y01 = options.sampleBasinY(x0, z1);
            terrainBuilder.addShadedQuad(
              v3(x0, y00, z0),
              v3(x1, y10, z0),
              v3(x1, y11, z1),
              v3(x0, y01, z1),
              n,
              uv.u0 + sx * stepX * uSpan,
              uv.v0 + sz * stepZ * vSpan,
              uv.u0 + (sx + 1) * stepX * uSpan,
              uv.v0 + (sz + 1) * stepZ * vSpan,
              lerpRgbHex((BASIN_SHALLOW_Y - y00) / depthSpan),
              lerpRgbHex((BASIN_SHALLOW_Y - y10) / depthSpan),
              lerpRgbHex((BASIN_SHALLOW_Y - y11) / depthSpan),
              lerpRgbHex((BASIN_SHALLOW_Y - y01) / depthSpan),
            );
          }
        }
        continue;
      }

      if (tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height && buildZoneStairGeometry(terrainBuilder, zone, tx, ty)) {
        continue;
      }

      if ((tx & 1) === 0 && (ty & 1) === 0 && tx + 1 < maxGridX && ty + 1 < maxGridY) {
        const c10 = options.getCell(tx + 1, ty);
        const c01 = options.getCell(tx, ty + 1);
        const c11 = options.getCell(tx + 1, ty + 1);
        if (
          isFlatNormalCell(tx, ty, cell) &&
          isFlatNormalCell(tx + 1, ty, c10) &&
          isFlatNormalCell(tx, ty + 1, c01) &&
          isFlatNormalCell(tx + 1, ty + 1, c11) &&
          c10.ground === cell.ground &&
          c01.ground === cell.ground &&
          c11.ground === cell.ground
        ) {
          const y00 = options.getSurfaceY(tx, ty, cell);
          const y10 = options.getSurfaceY(tx + 1, ty, c10);
          const y01 = options.getSurfaceY(tx, ty + 1, c01);
          const y11 = options.getSurfaceY(tx + 1, ty + 1, c11);
          if (
            Math.abs(y00 - y10) < 1e-4 &&
            Math.abs(y00 - y01) < 1e-4 &&
            Math.abs(y00 - y11) < 1e-4
          ) {
            emitted[idx] = 1;
            emitted[(ty - minGridY) * gridW + (tx + 1 - minGridX)] = 1;
            emitted[(ty + 1 - minGridY) * gridW + (tx - minGridX)] = 1;
            emitted[(ty + 1 - minGridY) * gridW + (tx + 1 - minGridX)] = 1;

            const flatMode =
              cell.ground === 'grass' || cell.ground === 'dirt' || cell.ground === 'stone' ? 1 : 0;
            const uv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, groundSlotFor(cell.ground), 0, 0, 32, 32);
            terrainBuilder.addQuad(
              v3(tx, y00, ty),
              v3(tx + 2, y00, ty),
              v3(tx + 2, y00, ty + 2),
              v3(tx, y00, ty + 2),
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

            emitWallSegment(tx, ty, cell, y00, 0, -1, v3(tx + 1, y00, ty), v3(tx, y00, ty), v3(0, 0, -1));
            emitWallSegment(tx + 1, ty, c10, y00, 0, -1, v3(tx + 2, y00, ty), v3(tx + 1, y00, ty), v3(0, 0, -1));
            emitWallSegment(tx, ty + 1, c01, y00, 0, 1, v3(tx, y00, ty + 2), v3(tx + 1, y00, ty + 2), v3(0, 0, 1));
            emitWallSegment(tx + 1, ty + 1, c11, y00, 0, 1, v3(tx + 1, y00, ty + 2), v3(tx + 2, y00, ty + 2), v3(0, 0, 1));
            emitWallSegment(tx + 1, ty, c10, y00, 1, 0, v3(tx + 2, y00, ty + 1), v3(tx + 2, y00, ty), v3(1, 0, 0));
            emitWallSegment(tx + 1, ty + 1, c11, y00, 1, 0, v3(tx + 2, y00, ty + 2), v3(tx + 2, y00, ty + 1), v3(1, 0, 0));
            emitWallSegment(tx, ty, cell, y00, -1, 0, v3(tx, y00, ty), v3(tx, y00, ty + 1), v3(-1, 0, 0));
            emitWallSegment(tx, ty + 1, c01, y00, -1, 0, v3(tx, y00, ty + 1), v3(tx, y00, ty + 2), v3(-1, 0, 0));
            continue;
          }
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
      const tileTint = cell.ground === 'water' && cell.elevation > 0 ? lerpRgbHex(0.75) : 0xffffff;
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
        tileTint,
        0,
        0,
        0,
        0,
        flatMode,
      );

      emitWallSegment(tx, ty, cell, yTop, 0, -1, v3(tx + 1, yTop, ty), v3(tx, yTop, ty), v3(0, 0, -1));
      emitWallSegment(tx, ty, cell, yTop, 0, 1, v3(tx, yTop, ty + 1), v3(tx + 1, yTop, ty + 1), v3(0, 0, 1));
      emitWallSegment(tx, ty, cell, yTop, 1, 0, v3(tx + 1, yTop, ty + 1), v3(tx + 1, yTop, ty), v3(1, 0, 0));
      emitWallSegment(tx, ty, cell, yTop, -1, 0, v3(tx, yTop, ty), v3(tx, yTop, ty + 1), v3(-1, 0, 0));
    }
  }

  return terrainBuilder.build();
}

export function buildHomesteadScene(
  zone: ZoneState,
  bundle: SeasonalTextureBundle,
  sharedUniforms: SharedLightingUniforms,
  waterRenderer: WaterRenderer,
): HomesteadSceneObjects {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const pointLights: PointLightSource[] = [];

  // 1. Merged Terrain + Out-of-Bounds Valley Skirt + Cliff Ledges + Stairs + Smooth Basins (1 draw call)
  const minGridX = -VALLEY_SKIRT_MARGIN;
  const maxGridX = zone.width + VALLEY_SKIRT_MARGIN;
  const minGridY = -VALLEY_SKIRT_MARGIN;
  const maxGridY = zone.height + VALLEY_SKIRT_MARGIN;

  const getTerrainCell = (tx: number, ty: number) => getTerrainOrSkirtCell(zone, tx, ty);
  const isTerrainChannel = (_tx: number, _ty: number, cell: ZoneTerrainCell) =>
    cell.ground === 'water' || cell.ground === 'bridge';

  const terrainGeom = buildMergedZoneTerrainGeometry(zone, {
    getCell: getTerrainCell,
    isChannel: isTerrainChannel,
    getSurfaceY: (tx, ty) => cellSurfaceY(zone, tx, ty),
    sampleBasinY: (wx, wz) => (wz <= 25 ? samplePondBasinY(zone, wx, wz) : sampleCreekBasinY(wx, wz)),
    getWallSlot: (tile, neighbor) =>
      neighbor.ground === 'water' || neighbor.ground === 'bridge'
        ? TERRAIN_SLOTS.basin
        : tile.ground === 'wood' && tile.elevation === 0
          ? TERRAIN_SLOTS.wood
          : TERRAIN_SLOTS.cliff,
  });
  geometries.push(terrainGeom);
  const terrainMat = createZoneTerrainSplatMaterial({
    zone,
    minGridX,
    maxGridX,
    minGridY,
    maxGridY,
    getCell: getTerrainCell,
    isChannel: isTerrainChannel,
    sharedUniforms,
    terrainAtlas: bundle.terrainAtlas,
  });
  materials.push(terrainMat);
  const terrainMesh = new THREE.Mesh(terrainGeom, terrainMat);
  terrainMesh.castShadow = true;
  terrainMesh.receiveShadow = true;
  assignRenderLayers(terrainMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  group.add(terrainMesh);

  // 2. Water Surfaces (Pond + Southern Ravine Creek extending off-screen West & East) — strictly LAYER_WATER only!
  const waterMeshes: THREE.Mesh[] = [];
  const buildWaterMesh = (predicate: (tx: number, ty: number) => boolean, mat: THREE.ShaderMaterial) => {
    const wb = new GeometryBuilder();
    for (let ty = minGridY; ty < maxGridY; ty += 1) {
      for (let tx = minGridX; tx < maxGridX; tx += 1) {
        const tile = getTerrainOrSkirtCell(zone, tx, ty);
        if (!tile || (tile.ground !== 'water' && tile.ground !== 'bridge')) continue;
        if (!predicate(tx, ty)) continue;
        wb.addQuad(
          v3(tx, -0.1, ty),
          v3(tx + 1, -0.1, ty),
          v3(tx + 1, -0.1, ty + 1),
          v3(tx, -0.1, ty + 1),
          v3(0, 1, 0),
          0,
          0,
          1,
          1,
        );
      }
    }
    const geom = wb.build();
    geometries.push(geom);
    materials.push(mat);
    const mesh = new THREE.Mesh(geom, mat);
    assignRenderLayers(mesh, [LAYER_WATER]);
    group.add(mesh);
    waterMeshes.push(mesh);
  };

  buildWaterMesh(
    (_tx, ty) => ty <= 24,
    waterRenderer.createMaterial({
      flowDirection: [0.18, 0.14],
      flowSpeed: 0.28,
      foamDepth: 0.11,
      midDepth: 0.45,
      deepDepth: 0.9,
    }),
  );
  buildWaterMesh(
    (_tx, ty) => ty >= 25,
    waterRenderer.createMaterial({
      flowDirection: [0.75, 0.06],
      flowSpeed: 0.68,
      foamDepth: 0.12,
      midDepth: 0.48,
      deepDepth: 0.92,
    }),
  );

  // Shared architecture materials (seasonal archAtlas for snow roofs in winter)
  const archBaseMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 10,
  });
  const archOcclusionMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 10,
    occlusionCutout: true,
    occlusionRadius: 0.095,
    occlusionInnerRadius: 0.052,
  });
  const roofOcclusionMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 11,
    occlusionCutout: true,
    occlusionRadius: 0.095,
    occlusionInnerRadius: 0.052,
  });
  const emissiveGlassMat = makeToonMaterial(sharedUniforms, bundle.emissiveAtlas, EMISSIVE_ATLAS_SPEC, {
    outlineObjectId: 12,
    emissive: PALETTE.warmLantern,
    emissiveIntensity: 0.8,
    emissiveNightScaled: true,
    occlusionCutout: true,
    occlusionRadius: 0.095,
    occlusionInnerRadius: 0.052,
  });
  materials.push(archBaseMat, archOcclusionMat, roofOcclusionMat, emissiveGlassMat);

  // 3. Farmhouse Exterior (x: 15..20, y: 2..5, porch y: 6)
  const fhBody = new GeometryBuilder();
  // Dressed stone foundation
  fhBody.addTiledBox(18.0, 0.1875, 4.0, 5.875, 0.375, 3.875, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  // Cream plaster half-timbered walls
  fhBody.addTiledBox(18.0, 1.3125, 4.0, 5.75, 1.875, 3.75, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber);
  // East & West triangular gable walls
  fhBody.addGableTriangle(20.875, 2.25, 3.9375, 2.125, 5.875, 1, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber);
  fhBody.addGableTriangle(15.125, 2.25, 3.9375, 2.125, 5.875, -1, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber);
  // Cedar timber eave fascia & corner trim
  fhBody.addTiledBox(18.0, 2.25, 5.9375, 5.875, 0.1875, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  // Arched/framed timber front door centered at x=18.0
  fhBody.addTiledBox(18.0, 0.9375, 5.9375, 0.875, 1.5, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.timberDoor);
  fhBody.addTiledBox(18.0, 1.75, 5.9375, 1.125, 0.125, 0.1875, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  // Front porch steps & railings (porch deck sits on z=6..7 at y=PORCH_HEIGHT)
  fhBody.addTiledBox(18.0, 0.0625, 7.0625, 2.0, 0.125, 0.375, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  // Porch columns
  for (const px of [15.25, 17.0, 19.0, 20.75]) {
    fhBody.addTiledBox(px, 1.125, 6.75, 0.1875, 2.0, 0.1875, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  }
  // Porch balustrade rails (left & right of center steps)
  fhBody.addTiledBox(16.0625, 0.625, 6.8125, 1.75, 0.125, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  fhBody.addTiledBox(19.9375, 0.625, 6.8125, 1.75, 0.125, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  for (const bx of [15.625, 16.0625, 16.5, 19.5, 19.9375, 20.375]) {
    fhBody.addTiledBox(bx, 0.375, 6.8125, 0.125, 0.4375, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  }
  // Tapered dressed stone chimney + crown + pot
  const chimneyPos = new THREE.Vector3(15.75, 4.95, 3.125);
  fhBody.addTiledBox(15.75, 2.125, 3.125, 0.875, 4.25, 0.875, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  fhBody.addTiledBox(15.75, 4.4375, 3.125, 1.0, 0.375, 1.0, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  fhBody.addTiledBox(15.75, 4.75, 3.125, 0.5, 0.3125, 0.5, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);

  const mullionColor = PALETTE.warmBark;
  for (const wx of [16.1875, 19.8125]) {
    fhBody.addTiledBox(wx, 1.375, 5.9875, 0.075, 0.78, 0.05, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, mullionColor);
    fhBody.addTiledBox(wx, 1.375, 5.9875, 0.84, 0.075, 0.05, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, mullionColor);
  }
  fhBody.addTiledBox(20.9875, 1.375, 4.0, 0.05, 0.78, 0.075, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, mullionColor);
  fhBody.addTiledBox(20.9875, 1.375, 4.0, 0.05, 0.075, 0.84, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, mullionColor);
  fhBody.addTiledBox(20.9875, 2.8125, 4.0, 0.05, 0.59, 0.065, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, mullionColor);
  fhBody.addTiledBox(20.9875, 2.8125, 4.0, 0.05, 0.065, 0.59, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, mullionColor);
  fhBody.addTiledBox(15.0125, 1.375, 4.0, 0.05, 0.78, 0.075, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, mullionColor);
  fhBody.addTiledBox(15.0125, 1.375, 4.0, 0.05, 0.075, 0.84, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, mullionColor);

  const fhBodyGeom = fhBody.build();
  geometries.push(fhBodyGeom);
  const fhBodyMesh = new THREE.Mesh(fhBodyGeom, archOcclusionMat);
  fhBodyMesh.castShadow = true;
  fhBodyMesh.receiveShadow = true;
  assignRenderLayers(fhBodyMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  group.add(fhBodyMesh);

  // Farmhouse Pitched Terracotta Roof (with occlusionCutout: true!)
  const fhRoof = new GeometryBuilder();
  const addSlopedRoofPlane = (
    x0: number,
    x1: number,
    yLow: number,
    yHigh: number,
    zLow: number,
    zHigh: number,
    slot: AtlasSlot,
  ) => {
    const dz = zHigh - zLow;
    const dy = yHigh - yLow;
    const slopeLen = Math.hypot(dz, dy);
    const width = x1 - x0;
    const nx = 0;
    const ny = Math.abs(dz) / slopeLen;
    const nz = Math.sign(zLow - zHigh) * (Math.abs(dy) / slopeLen);
    const axisV = v3(0, (yLow - yHigh) / slopeLen, (zLow - zHigh) / slopeLen);
    // Top face of slope
    fhRoof.addTiledFace(
      v3(x0, yHigh, zHigh),
      v3(1, 0, 0),
      axisV,
      width,
      slopeLen,
      v3(nx, ny, nz),
      ARCH_ATLAS_SPEC,
      slot,
    );
    // Underside eave thickness
    fhRoof.addTiledFace(
      v3(x0, yHigh - 0.125, zHigh),
      v3(1, 0, 0),
      axisV,
      width,
      slopeLen,
      v3(-nx, -ny, -nz),
      ARCH_ATLAS_SPEC,
      ARCH_SLOTS.cedarPlanks,
    );
  };
  // North roof slope
  addSlopedRoofPlane(14.5, 21.5, 1.9375, 4.125, 1.5625, 4.0, ARCH_SLOTS.roofTerracotta);
  // South sweeping porch-covering roof slope
  addSlopedRoofPlane(14.5, 21.5, 1.9375, 4.125, 7.0625, 4.0, ARCH_SLOTS.roofTerracotta);
  // Dark slate ridge beam
  fhRoof.addTiledBox(18.0, 4.125, 4.0, 7.125, 0.25, 0.25, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);
  // Cozy front entry porch gable canopy over center steps
  fhRoof.addTiledBox(18.0, 2.375, 6.5, 2.5, 0.1875, 1.25, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta);

  const fhRoofGeom = fhRoof.build();
  geometries.push(fhRoofGeom);
  const fhRoofMesh = new THREE.Mesh(fhRoofGeom, roofOcclusionMat);
  fhRoofMesh.castShadow = true;
  fhRoofMesh.receiveShadow = true;
  assignRenderLayers(fhRoofMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  group.add(fhRoofMesh);

  // Farmhouse Glowing Mullioned Windows (LAYER_OPAQUE + LAYER_EMISSIVE)
  const fhWin = new GeometryBuilder();
  // Front left & right windows
  fhWin.addTiledBox(16.1875, 1.375, 5.9, 0.875, 0.8125, 0.125, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.windowPane);
  fhWin.addTiledBox(19.8125, 1.375, 5.9, 0.875, 0.8125, 0.125, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.windowPane);
  // East & West wall windows
  fhWin.addTiledBox(20.9, 1.375, 4.0, 0.125, 0.8125, 0.875, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.windowPane);
  fhWin.addTiledBox(15.1, 1.375, 4.0, 0.125, 0.8125, 0.875, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.windowPane);
  // East attic gable window
  fhWin.addTiledBox(20.9, 2.8125, 4.0, 0.125, 0.625, 0.625, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.windowPane);

  const fhWinGeom = fhWin.build();
  geometries.push(fhWinGeom);
  const fhWinMesh = new THREE.Mesh(fhWinGeom, emissiveGlassMat);
  assignRenderLayers(fhWinMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
  group.add(fhWinMesh);

  pointLights.push({
    id: 'farmhouse_porch_glow',
    position: new THREE.Vector3(18.0, 1.6, 6.2),
    color: PALETTE.hearthOrange,
    radius: 7.5,
    intensity: 1.15,
    emissiveScaled: true,
  });

  // Farmhouse Flower Window Boxes ([LAYER_OPAQUE] only — excluded from LAYER_OUTLINE)
  const flowerBoxMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
    outlineObjectId: 1,
    windAmp: 0.025,
    windFreq: 2.2,
    useWindAttribute: true,
    occlusionCutout: true,
    occlusionRadius: 0.095,
    occlusionInnerRadius: 0.052,
  });
  materials.push(flowerBoxMat);
  const fbBuilder = new GeometryBuilder();
  fbBuilder.addTiledBox(16.1875, 0.8125, 6.0, 0.9375, 0.3125, 0.25, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.flowerBox);
  fbBuilder.addTiledBox(19.8125, 0.8125, 6.0, 0.9375, 0.3125, 0.25, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.flowerBox);
  fbBuilder.addTiledBox(21.0, 0.8125, 4.0, 0.25, 0.3125, 0.9375, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.flowerBox);
  const fbGeom = fbBuilder.build();
  geometries.push(fbGeom);
  const fbMesh = new THREE.Mesh(fbGeom, flowerBoxMat);
  fbMesh.castShadow = false;
  fbMesh.receiveShadow = true;
  assignRenderLayers(fbMesh, [LAYER_OPAQUE]);
  group.add(fbMesh);

  // Helper to attach distinct outline-ID landmark meshes
  const addLandmarkMesh = (
    builder: GeometryBuilder,
    outlineObjectId: number,
    mat: PixelToonMaterial = archBaseMat,
    occlusionCutout = false,
  ) => {
    const geom = builder.build();
    geometries.push(geom);
    const clonedMat = makeToonMaterial(sharedUniforms, mat.uniforms['uMap']!.value as THREE.Texture, ARCH_ATLAS_SPEC, {
      outlineObjectId,
      occlusionCutout,
      occlusionRadius: 0.095,
      occlusionInnerRadius: 0.052,
    });
    materials.push(clonedMat);
    const mesh = new THREE.Mesh(geom, clonedMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    assignRenderLayers(mesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
    group.add(mesh);
    return clonedMat;
  };

  // 4. Workbench (x: 14, y: 6)
  const wbBuilder = new GeometryBuilder();
  wbBuilder.addTiledBox(14.5, 0.6875, 6.5, 0.875, 0.125, 0.75, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  wbBuilder.addTiledBox(14.5, 0.25, 6.5, 0.75, 0.0625, 0.625, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  const wbLegs: ReadonlyArray<readonly [number, number]> = [
    [14.125, 6.1875],
    [14.875, 6.1875],
    [14.125, 6.8125],
    [14.875, 6.8125],
  ];
  for (const [lx, lz] of wbLegs) {
    wbBuilder.addTiledBox(lx, 0.3125, lz, 0.125, 0.625, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  }
  wbBuilder.addTiledBox(14.3125, 0.8125, 6.4375, 0.25, 0.125, 0.1875, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);
  wbBuilder.addTiledBox(14.75, 0.8125, 6.5625, 0.3125, 0.125, 0.25, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber);
  const workbenchMat = addLandmarkMesh(wbBuilder, 13);

  // 5. Shipping Bin (x: 21, y: 6)
  const binBuilder = new GeometryBuilder();
  binBuilder.addTiledBox(21.5, 0.375, 6.5, 0.8125, 0.625, 0.75, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  binBuilder.addTiledBox(21.5, 0.75, 6.5, 0.875, 0.125, 0.8125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  binBuilder.addTiledBox(21.5, 0.4375, 6.875, 0.875, 0.125, 0.0625, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);
  binBuilder.addTiledBox(21.5, 0.6875, 6.9, 0.1875, 0.1875, 0.0625, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);
  const binMat = addLandmarkMesh(binBuilder, 14);

  // 6. Stone Well (x: 25, y: 16)
  const wellBuilder = new GeometryBuilder();
  wellBuilder.addOctagonPrism(25.5, 0, 0.6875, 16.5, 0.44, 0.44, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
    capTop: false,
  });
  wellBuilder.addOctagonPrism(25.5, 0.5625, 0.6875, 16.5, 0.5, 0.5, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
    capTop: true,
  });
  // Uprights + axle + bucket + tiny pitched roof
  wellBuilder.addTiledBox(25.125, 1.1875, 16.5, 0.125, 1.0, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  wellBuilder.addTiledBox(25.875, 1.1875, 16.5, 0.125, 1.0, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  wellBuilder.addTiledBox(25.5, 1.375, 16.5, 0.875, 0.125, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  wellBuilder.addTiledBox(25.5, 1.0, 16.5, 0.25, 0.25, 0.25, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  wellBuilder.addTiledBox(25.5, 1.8125, 16.5, 1.125, 0.1875, 1.0, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta);
  wellBuilder.addTiledBox(25.5, 1.96875, 16.5, 1.125, 0.125, 0.5, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta);
  const wellMat = addLandmarkMesh(wellBuilder, 15);

  // 7. West Chicken Coop Stone Pad (x: 5..7, y: 11..12)
  const coopBuilder = new GeometryBuilder();
  coopBuilder.addTiledBox(6.5, 0.125, 12.0, 2.75, 0.25, 1.75, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  const coopStakes: ReadonlyArray<readonly [number, number]> = [
    [5.25, 11.25],
    [7.75, 11.25],
    [5.25, 12.75],
    [7.75, 12.75],
  ];
  for (const [cx, cz] of coopStakes) {
    coopBuilder.addTiledBox(cx, 0.4375, cz, 0.125, 0.5, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  }
  // Stacked waiting timber planks & corner sign
  coopBuilder.addTiledBox(6.0, 0.34375, 11.875, 1.125, 0.1875, 0.4375, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  coopBuilder.addTiledBox(6.125, 0.5, 11.875, 0.875, 0.125, 0.375, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  coopBuilder.addTiledBox(7.25, 0.5, 12.25, 0.125, 0.625, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  coopBuilder.addTiledBox(7.25, 0.75, 12.25, 0.4375, 0.3125, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber);
  const coopMat = addLandmarkMesh(coopBuilder, 16);
  const coopPadMesh = group.children[group.children.length - 1]!;

  // 7b. Southwest Livestock Barn Stone Pad (x: 4..7, y: 18..20)
  const barnBuilder = new GeometryBuilder();
  barnBuilder.addTiledBox(6.0, 0.125, 19.5, 3.75, 0.25, 2.75, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  const barnStakes: ReadonlyArray<readonly [number, number]> = [
    [4.25, 18.25],
    [7.75, 18.25],
    [4.25, 20.75],
    [7.75, 20.75],
  ];
  for (const [bx, bz] of barnStakes) {
    barnBuilder.addTiledBox(bx, 0.4375, bz, 0.14, 0.56, 0.14, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  }
  barnBuilder.addTiledBox(5.35, 0.34375, 19.35, 1.4, 0.2, 0.52, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  barnBuilder.addTiledBox(5.45, 0.51, 19.35, 1.1, 0.14, 0.42, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  barnBuilder.addTiledBox(6.95, 0.52, 20.1, 0.14, 0.68, 0.14, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  barnBuilder.addTiledBox(6.95, 0.78, 20.1, 0.5, 0.34, 0.14, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber);
  const barnPadMat = addLandmarkMesh(barnBuilder, 20);
  const barnPadMesh = group.children[group.children.length - 1]!;

  // 8. Northwest Hilltop Windmill Ruin (x: 4..6, y: 3..5 on elevation=1 -> yBase=0.75)
  const wmBaseY = ELEVATION_HEIGHT;
  const wmTower = new GeometryBuilder();
  wmTower.addOctagonPrism(5.5, wmBaseY, wmBaseY + 1.6, 4.5, 1.25, 1.0625, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
    capTop: true,
  });
  wmTower.addOctagonPrism(
    5.5,
    wmBaseY + 1.6,
    wmBaseY + 2.55,
    4.5,
    1.0,
    0.875,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.dressedStone,
    0xffffff,
    { capTop: true },
  );
  // Broken top stone battlements + timber door
  wmTower.addTiledBox(4.9, wmBaseY + 2.75, 4.2, 0.4375, 0.375, 0.4375, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  wmTower.addTiledBox(6.1, wmBaseY + 2.68, 4.9, 0.375, 0.25, 0.375, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  wmTower.addTiledBox(5.5, wmBaseY + 0.6875, 5.58, 0.75, 1.375, 0.1875, ARCH_ATLAS_SPEC, ARCH_SLOTS.timberDoor);
  const windmillTowerMat = addLandmarkMesh(wmTower, 17, archBaseMat, true);

  // Broken timber windshaft & diagonal blades silhouette (occlusionCutout: true)
  const ruinTowerMesh = group.children[group.children.length - 1] as THREE.Mesh;

  const wmBlades = new GeometryBuilder();
  wmBlades.addTiledBox(5.5, wmBaseY + 2.1875, 5.55, 0.3125, 0.3125, 0.625, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  // Intact upper-right & lower-left broken blades
  wmBlades.addTiledBox(6.25, wmBaseY + 2.95, 5.75, 0.25, 1.625, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  wmBlades.addTiledBox(6.45, wmBaseY + 3.15, 5.75, 0.5, 1.125, 0.0625, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber);
  wmBlades.addTiledBox(4.95, wmBaseY + 1.55, 5.75, 0.25, 1.125, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  wmBlades.addTiledBox(4.75, wmBaseY + 2.65, 5.75, 0.9375, 0.25, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  const windmillBladesMat = addLandmarkMesh(wmBlades, 18, archBaseMat, true);
  const ruinBladesMesh = group.children[group.children.length - 1] as THREE.Mesh;

  // 8b. Stage 3 Restored Hilltop Windmill (Tower + Terracotta Conical Roof + Spinning 4-Blade Sails)
  const restoredWindmillGroup = new THREE.Group();
  const rwmTower = new GeometryBuilder();
  rwmTower.addOctagonPrism(5.5, wmBaseY, wmBaseY + 1.5, 4.5, 1.32, 1.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
    capTop: true,
  });
  rwmTower.addOctagonPrism(5.5, wmBaseY + 1.5, wmBaseY + 2.85, 4.5, 1.08, 0.94, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster, {
    capTop: true,
  });
  rwmTower.addOctagonPrism(5.5, wmBaseY + 2.8, wmBaseY + 3.06, 4.5, 1.02, 0.96, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, 0xffffff, {
    capTop: true,
  });
  rwmTower.addOctagonPrism(5.5, wmBaseY + 3.06, wmBaseY + 4.18, 4.5, 1.16, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta, 0xffffff, {
    capTop: true,
  });
  rwmTower.addOctagonPrism(5.5, wmBaseY + 4.16, wmBaseY + 4.44, 4.5, 0.18, 0.08, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, 0xffffff, {
    capTop: true,
  });
  // Timber entrance door, glowing warm mill loft shutter, grain sacks & flour barrels
  rwmTower.addTiledBox(5.5, wmBaseY + 0.72, 5.62, 0.78, 1.44, 0.18, ARCH_ATLAS_SPEC, ARCH_SLOTS.timberDoor);
  rwmTower.addTiledBox(5.5, wmBaseY + 1.98, 5.52, 0.44, 0.42, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.warmLantern);
  rwmTower.addTiledBox(5.5, wmBaseY + 2.52, 5.56, 0.34, 0.34, 0.56, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  rwmTower.addTiledBox(6.48, wmBaseY + 0.24, 5.55, 0.44, 0.48, 0.44, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  rwmTower.addTiledBox(4.52, wmBaseY + 0.22, 5.52, 0.42, 0.44, 0.36, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);

  const restoredWmTowerGeom = rwmTower.build();
  geometries.push(restoredWmTowerGeom);
  const restoredWmTowerMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 17,
    occlusionCutout: true,
    occlusionRadius: 0.095,
    occlusionInnerRadius: 0.052,
  });
  materials.push(restoredWmTowerMat);
  const restoredWmTowerMesh = new THREE.Mesh(restoredWmTowerGeom, restoredWmTowerMat);
  restoredWmTowerMesh.castShadow = true;
  restoredWmTowerMesh.receiveShadow = true;
  assignRenderLayers(restoredWmTowerMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  restoredWindmillGroup.add(restoredWmTowerMesh);

  const windmillSailsPivot = new THREE.Group();
  windmillSailsPivot.position.set(5.5, wmBaseY + 2.52, 5.86);
  const sailsB = new GeometryBuilder();
  sailsB.addTiledBox(0, 0, 0.06, 0.34, 0.34, 0.22, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);
  // Top (+Y) sail arm & canvas
  sailsB.addTiledBox(0, 1.06, 0, 0.14, 1.92, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  sailsB.addTiledBox(0.24, 1.24, -0.02, 0.42, 1.32, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
  for (const ry of [0.68, 1.1, 1.52, 1.92]) {
    sailsB.addTiledBox(0.22, ry, 0.01, 0.46, 0.07, 0.07, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  }
  // Right (+X) sail arm & canvas
  sailsB.addTiledBox(1.06, 0, 0, 1.92, 0.14, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  sailsB.addTiledBox(1.24, -0.24, -0.02, 1.32, 0.42, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
  for (const rx of [0.68, 1.1, 1.52, 1.92]) {
    sailsB.addTiledBox(rx, -0.22, 0.01, 0.07, 0.46, 0.07, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  }
  // Bottom (-Y) sail arm & canvas
  sailsB.addTiledBox(0, -1.06, 0, 0.14, 1.92, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  sailsB.addTiledBox(-0.24, -1.24, -0.02, 0.42, 1.32, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
  for (const ry of [-0.68, -1.1, -1.52, -1.92]) {
    sailsB.addTiledBox(-0.22, ry, 0.01, 0.46, 0.07, 0.07, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  }
  // Left (-X) sail arm & canvas
  sailsB.addTiledBox(-1.06, 0, 0, 1.92, 0.14, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  sailsB.addTiledBox(-1.24, 0.24, -0.02, 1.32, 0.42, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
  for (const rx of [-0.68, -1.1, -1.52, -1.92]) {
    sailsB.addTiledBox(rx, 0.22, 0.01, 0.07, 0.46, 0.07, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  }

  const windmillSailsGeom = sailsB.build();
  geometries.push(windmillSailsGeom);
  const windmillSailsMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 18,
    occlusionCutout: true,
    occlusionRadius: 0.095,
    occlusionInnerRadius: 0.052,
  });
  materials.push(windmillSailsMat);
  const windmillSailsMesh = new THREE.Mesh(windmillSailsGeom, windmillSailsMat);
  windmillSailsMesh.castShadow = true;
  windmillSailsMesh.receiveShadow = true;
  assignRenderLayers(windmillSailsMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  windmillSailsPivot.add(windmillSailsMesh);
  windmillSailsPivot.rotation.z = Math.PI * 0.25;
  restoredWindmillGroup.add(windmillSailsPivot);

  restoredWindmillGroup.visible = false;
  group.add(restoredWindmillGroup);

  const windmillPointLight: PointLightSource = {
    id: 'homestead_windmill_glow',
    position: new THREE.Vector3(5.5, wmBaseY + 1.5, 6.2),
    color: PALETTE.warmLantern,
    radius: 6.5,
    intensity: 0,
    emissiveScaled: true,
  };
  pointLights.push(windmillPointLight);

  // 9. Broken Southern Stone Bridge (x: 16..19, y: 26..29, broken gap at y=28)
  const brBuilder = new GeometryBuilder();
  // North intact deck & piers (z: 26.0..27.65)
  brBuilder.addTiledBox(18.0, -0.0625, 26.825, 3.875, 0.25, 1.65, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  brBuilder.addTiledBox(16.25, 0.3125, 26.825, 0.375, 0.5, 1.65, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  brBuilder.addTiledBox(19.75, 0.3125, 26.825, 0.375, 0.5, 1.65, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  brBuilder.addTiledBox(16.375, -0.6875, 27.35, 0.625, 1.125, 0.625, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  brBuilder.addTiledBox(19.625, -0.6875, 27.35, 0.625, 1.125, 0.625, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  // South intact deck & piers (z: 29.15..30.0)
  brBuilder.addTiledBox(18.0, -0.0625, 29.575, 3.875, 0.25, 0.85, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  brBuilder.addTiledBox(16.25, 0.3125, 29.575, 0.375, 0.5, 0.85, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  brBuilder.addTiledBox(19.75, 0.3125, 29.575, 0.375, 0.5, 0.85, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  brBuilder.addTiledBox(16.375, -0.6875, 29.35, 0.625, 1.125, 0.5, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  brBuilder.addTiledBox(19.625, -0.6875, 29.35, 0.625, 1.125, 0.5, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  // Fallen rubble blocks in creek & warning wooden barricade
  brBuilder.addTiledBox(17.1, -0.45, 28.25, 0.625, 0.375, 0.5625, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  brBuilder.addTiledBox(18.6, -0.5, 28.45, 0.75, 0.3125, 0.625, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  brBuilder.addTiledBox(18.0, 0.3125, 27.45, 2.75, 0.125, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  brBuilder.addTiledBox(16.9, 0.25, 27.45, 0.125, 0.4375, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  brBuilder.addTiledBox(19.1, 0.25, 27.45, 0.125, 0.4375, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  const bridgeMat = addLandmarkMesh(brBuilder, 19);
  const brokenBridgeMesh = group.children[group.children.length - 1] as THREE.Mesh;

  // 9b. Stage 1 Restored Lantern-Lined Southern Stone Bridge (continuous arched masonry span)
  const rbrBuilder = new GeometryBuilder();
  rbrBuilder.addTiledBox(18.0, -0.0625, 28.0, 3.875, 0.25, 4.0, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  rbrBuilder.addTiledBox(16.25, 0.3125, 28.0, 0.375, 0.5, 4.0, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  rbrBuilder.addTiledBox(19.75, 0.3125, 28.0, 0.375, 0.5, 4.0, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  rbrBuilder.addTiledBox(16.25, 0.59, 28.0, 0.44, 0.1, 4.06, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  rbrBuilder.addTiledBox(19.75, 0.59, 28.0, 0.44, 0.1, 4.06, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  rbrBuilder.addTiledBox(16.375, -0.6875, 27.25, 0.625, 1.125, 0.625, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  rbrBuilder.addTiledBox(19.625, -0.6875, 27.25, 0.625, 1.125, 0.625, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  rbrBuilder.addTiledBox(16.375, -0.6875, 28.75, 0.625, 1.125, 0.625, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  rbrBuilder.addTiledBox(19.625, -0.6875, 28.75, 0.625, 1.125, 0.625, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone);
  rbrBuilder.addTiledBox(18.0, 0.08, 28.0, 2.85, 0.06, 0.32, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  const restoredBridgeMat = addLandmarkMesh(rbrBuilder, 19);
  const restoredBridgeMesh = group.children[group.children.length - 1] as THREE.Mesh;
  restoredBridgeMesh.visible = false;

  // 10. Instanced Lantern Posts + Emissive Lantern Glass + Point Lights (+4 Stage 1 bridge slots)
  const bridgeLanternPlacements: ReadonlyArray<{ x: number; y: number; z: number; rotY: number }> = [
    { x: 16.25, y: 0.62, z: 26.55, rotY: 0 },
    { x: 19.75, y: 0.62, z: 26.55, rotY: Math.PI },
    { x: 16.25, y: 0.62, z: 29.45, rotY: 0 },
    { x: 19.75, y: 0.62, z: 29.45, rotY: Math.PI },
  ];
  const lanternProps = zone.props.filter((p) => p.kind === 'lantern_post');
  const totalLanternCapacity = lanternProps.length + bridgeLanternPlacements.length;
  const lanternPostBuilder = new GeometryBuilder();
  lanternPostBuilder.addTiledBox(0, 0.75, 0, 0.1875, 1.5, 0.1875, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  lanternPostBuilder.addTiledBox(0.125, 1.4375, 0, 0.375, 0.125, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  lanternPostBuilder.addTiledBox(0.25, 1.375, 0, 0.3125, 0.125, 0.3125, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);
  const lanternPostGeom = lanternPostBuilder.build();
  geometries.push(lanternPostGeom);
  const lanternPostMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 25,
    instanceIdStride: 1,
  });
  materials.push(lanternPostMat);
  const lanternPostInst = new THREE.InstancedMesh(lanternPostGeom, lanternPostMat, totalLanternCapacity);
  lanternPostInst.castShadow = true;
  lanternPostInst.receiveShadow = true;
  assignRenderLayers(lanternPostInst, [LAYER_OPAQUE, LAYER_OUTLINE]);

  const lanternGlassBuilder = new GeometryBuilder();
  lanternGlassBuilder.addTiledBox(0.25, 1.1875, 0, 0.25, 0.25, 0.25, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass);
  const lanternGlassGeom = lanternGlassBuilder.build();
  geometries.push(lanternGlassGeom);
  const lanternGlassMat = makeToonMaterial(sharedUniforms, bundle.emissiveAtlas, EMISSIVE_ATLAS_SPEC, {
    outlineObjectId: 35,
    emissive: PALETTE.warmLantern,
    emissiveIntensity: 1.55,
    emissiveNightScaled: true,
  });
  materials.push(lanternGlassMat);
  const lanternGlassInst = new THREE.InstancedMesh(lanternGlassGeom, lanternGlassMat, totalLanternCapacity);
  assignRenderLayers(lanternGlassInst, [LAYER_OPAQUE, LAYER_EMISSIVE]);

  const dummy = new THREE.Object3D();
  lanternProps.forEach((prop, idx) => {
    const wx = prop.x + 0.5;
    const wz = prop.y + 0.5;
    const wy = (getTile(zone, prop.x, prop.y)?.elevation ?? 0) * ELEVATION_HEIGHT;
    dummy.position.set(wx, wy, wz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lanternPostInst.setMatrixAt(idx, dummy.matrix);
    lanternGlassInst.setMatrixAt(idx, dummy.matrix);

    pointLights.push({
      id: prop.id,
      position: new THREE.Vector3(wx + 0.25, wy + 1.25, wz),
      color: PALETTE.warmLantern,
      radius: 6.5,
      intensity: 1.15,
      emissiveScaled: true,
    });
  });
  bridgeLanternPlacements.forEach((bl, i) => {
    const idx = lanternProps.length + i;
    dummy.position.set(bl.x, bl.y, bl.z);
    dummy.rotation.set(0, bl.rotY, 0);
    dummy.scale.set(0.88, 0.88, 0.88);
    dummy.updateMatrix();
    lanternPostInst.setMatrixAt(idx, dummy.matrix);
    lanternGlassInst.setMatrixAt(idx, dummy.matrix);
  });
  lanternPostInst.count = lanternProps.length;
  lanternGlassInst.count = lanternProps.length;
  lanternPostInst.instanceMatrix.needsUpdate = true;
  lanternGlassInst.instanceMatrix.needsUpdate = true;
  group.add(lanternPostInst, lanternGlassInst);

  const bridgeLightNorth: PointLightSource = {
    id: 'homestead_bridge_lantern_north',
    position: new THREE.Vector3(18.0, 1.9, 26.55),
    color: PALETTE.warmLantern,
    radius: 7.5,
    intensity: 0,
    emissiveScaled: true,
  };
  const bridgeLightSouth: PointLightSource = {
    id: 'homestead_bridge_lantern_south',
    position: new THREE.Vector3(18.0, 1.9, 29.45),
    color: PALETTE.warmLantern,
    radius: 7.5,
    intensity: 0,
    emissiveScaled: true,
  };
  pointLights.push(bridgeLightNorth, bridgeLightSouth);

  const extraArchMaterials: PixelToonMaterial[] = [];

  // 12. Layered Stylized Trees (Evergreen Pines + Broadleaf/Blossom Trees)
  interface PlacedInstance {
    x: number;
    y: number;
    z: number;
    scale: number;
    rot: number;
    tx?: number;
    ty?: number;
  }
  const pineTrees: PlacedInstance[] = [];
  const leafTrees: PlacedInstance[] = [];
  const accentTrees: PlacedInstance[] = [];

  for (let ty = minGridY + 1; ty < maxGridY - 1; ty += 1) {
    for (let tx = minGridX + 1; tx < maxGridX - 1; tx += 1) {
      const inPlayable = tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height;
      if (inPlayable) {
        const tile = getTile(zone, tx, ty);
        if (tile?.obstacle?.kind === 'tree') {
          const treeRng = createRng(hashSeed(tx, ty, 0x54524545));
          const scale = 0.88 + treeRng.next() * 0.24;
          const rot = treeRng.next() * Math.PI * 2;
          const wx = tx + 0.5 + (treeRng.next() - 0.5) * 0.16;
          const wz = ty + 0.5 + (treeRng.next() - 0.5) * 0.16;
          const wy = tile.elevation * ELEVATION_HEIGHT;
          const roll = treeRng.next();
          const entry: PlacedInstance = { x: wx, y: wy, z: wz, scale, rot, tx, ty };
          if (roll < 0.52) {
            pineTrees.push(entry);
          } else if (roll < 0.78) {
            leafTrees.push(entry);
          } else {
            accentTrees.push(entry);
          }
        }
        continue;
      }

      if ((tx + ty) % 2 !== 0) continue;
      const cell = getTerrainOrSkirtCell(zone, tx, ty);
      if (!cell || cell.ground !== 'grass') continue;

      const inNorthCorridor = ty < 0 && tx >= 21 && tx <= 26;
      const inEastCorridor = tx >= zone.width && ty >= 11 && ty <= 16;
      const inSouthCorridor = ty >= zone.height && tx >= 14 && tx <= 21;
      const inCreekCorridor = ty >= 25 && ty <= 30;
      if (inNorthCorridor || inEastCorridor || inSouthCorridor || inCreekCorridor) {
        continue;
      }

      const dxOut = tx < 0 ? -tx : tx >= zone.width ? tx - (zone.width - 1) : 0;
      const dzOut = ty < 0 ? -ty : ty >= zone.height ? ty - (zone.height - 1) : 0;
      const distOut = Math.hypot(dxOut, dzOut);
      if (distOut > 12) continue;

      const skirtRng = createRng(hashSeed(tx, ty, 0x534b5452));
      const density = distOut <= 4 ? 0.34 : 0.24;
      if (skirtRng.next() > density) continue;

      const scale = 0.86 + skirtRng.next() * 0.34;
      const rot = skirtRng.next() * Math.PI * 2;
      const wx = tx + 0.5 + (skirtRng.next() - 0.5) * 0.24;
      const wz = ty + 0.5 + (skirtRng.next() - 0.5) * 0.24;
      const wy = cell.elevation * ELEVATION_HEIGHT;
      const roll = skirtRng.next();
      if (roll < 0.54) {
        pineTrees.push({ x: wx, y: wy, z: wz, scale, rot });
      } else if (roll < 0.79) {
        leafTrees.push({ x: wx, y: wy, z: wz, scale, rot });
      } else {
        accentTrees.push({ x: wx, y: wy, z: wz, scale, rot });
      }
    }
  }

  const allTrunks = [...pineTrees, ...leafTrees, ...accentTrees];
  let trunkMat: PixelToonMaterial | null = null;
  let trunkInst: THREE.InstancedMesh | null = null;
  if (allTrunks.length > 0) {
    const trunkGeom = buildTreeTrunkGeometry();
    geometries.push(trunkGeom);
    trunkMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
      outlineObjectId: 48,
      instanceIdStride: 1,
      occlusionCutout: true,
      occlusionRadius: 0.095,
      occlusionInnerRadius: 0.052,
    });
    materials.push(trunkMat);
    trunkInst = new THREE.InstancedMesh(trunkGeom, trunkMat, allTrunks.length);
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;
    assignRenderLayers(trunkInst, [LAYER_OPAQUE, LAYER_OUTLINE]);
    allTrunks.forEach((tr, idx) => {
      dummy.position.set(tr.x, tr.y, tr.z);
      dummy.rotation.set(0, tr.rot, 0);
      dummy.scale.set(tr.scale, tr.scale, tr.scale);
      dummy.updateMatrix();
      trunkInst!.setMatrixAt(idx, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    group.add(trunkInst);
  }

  const foliageMaterials: PixelToonMaterial[] = [flowerBoxMat];

  const buildCanopyGroup = (
    trees: PlacedInstance[],
    geom: THREE.BufferGeometry,
    outlineIdBase: number,
  ): THREE.InstancedMesh | null => {
    if (trees.length === 0) return null;
    geometries.push(geom);
    const mat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
      outlineObjectId: outlineIdBase,
      instanceIdStride: 1,
      windAmp: 0.045,
      windFreq: 1.75,
      useWindAttribute: true,
      occlusionCutout: true,
      occlusionRadius: 0.095,
      occlusionInnerRadius: 0.052,
    });
    materials.push(mat);
    foliageMaterials.push(mat);
    const inst = new THREE.InstancedMesh(geom, mat, trees.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    assignRenderLayers(inst, [LAYER_OPAQUE, LAYER_OUTLINE]);
    const colorTint = new THREE.Color();
    trees.forEach((tr, idx) => {
      dummy.position.set(tr.x, tr.y, tr.z);
      dummy.rotation.set(0, tr.rot, 0);
      dummy.scale.set(tr.scale, tr.scale, tr.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      const shade = 0.94 + ((idx * 17) % 11) * 0.01;
      colorTint.setRGB(shade, shade, shade);
      inst.setColorAt(idx, colorTint);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
    return inst;
  };

  const pineInst =
    pineTrees.length > 0 ? buildCanopyGroup(pineTrees, buildPineCanopyGeometry(), 108) : null;
  const leafInst =
    leafTrees.length > 0
      ? buildCanopyGroup(leafTrees, buildBroadleafCanopyGeometry(FOLIAGE_SLOTS.leafCanopy), 145)
      : null;
  const accentInst =
    accentTrees.length > 0
      ? buildCanopyGroup(accentTrees, buildBroadleafCanopyGeometry(FOLIAGE_SLOTS.accentCanopy), 175)
      : null;

  // 13. Lush Instanced 3D Grass Tufts & Low-Profile Wildflowers ([LAYER_OPAQUE] ONLY) + Outlined Obstacles
  const grassPositions: PlacedInstance[] = [];
  const flowerPositions: PlacedInstance[] = [];
  const weedPositions: PlacedInstance[] = [];
  const twigPositions: PlacedInstance[] = [];
  const stonePositions: PlacedInstance[] = [];

  for (const prop of zone.props) {
    if (prop.kind === 'flower_cluster') {
      for (let py = prop.y; py < prop.y + prop.height; py += 1) {
        for (let px = prop.x; px < prop.x + prop.width; px += 1) {
          const elevY = (getTile(zone, px, py)?.elevation ?? 0) * ELEVATION_HEIGHT;
          flowerPositions.push({ x: px + 0.32, y: elevY, z: py + 0.38, scale: 0.82, rot: 0.2, tx: px, ty: py });
          flowerPositions.push({ x: px + 0.72, y: elevY, z: py + 0.68, scale: 0.74, rot: 1.4, tx: px, ty: py });
        }
      }
    }
  }

  const scatterRng = createRng(0x67726173);
  for (let ty = 1; ty < zone.height - 1; ty += 1) {
    for (let tx = 1; tx < zone.width - 1; tx += 1) {
      const tile = getTile(zone, tx, ty);
      if (!tile) continue;
      const elevY = tile.elevation * ELEVATION_HEIGHT;

      if (tile.obstacle?.kind === 'weed') {
        weedPositions.push({
          x: tx + 0.5,
          y: elevY,
          z: ty + 0.5,
          scale: 0.94 + scatterRng.next() * 0.14,
          rot: scatterRng.next() * Math.PI,
          tx,
          ty,
        });
        continue;
      }
      if (tile.obstacle?.kind === 'twig') {
        twigPositions.push({
          x: tx + 0.5,
          y: elevY,
          z: ty + 0.5,
          scale: 0.95,
          rot: scatterRng.next() * Math.PI,
          tx,
          ty,
        });
        continue;
      }
      if (tile.obstacle?.kind === 'stone') {
        stonePositions.push({
          x: tx + 0.5,
          y: elevY,
          z: ty + 0.5,
          scale: 1.0,
          rot: scatterRng.next() * Math.PI,
          tx,
          ty,
        });
        continue;
      }

      if (tile.ground !== 'grass') continue;
      const blockedByProp = zone.props.some(
        (p) => !p.walkable && tx >= p.x && tx < p.x + p.width && ty >= p.y && ty < p.y + p.height,
      );
      if (blockedByProp) continue;

      const countRoll = scatterRng.next();
      const tuftCount = countRoll < 0.45 ? 1 : countRoll < 0.72 ? 2 : 0;
      for (let i = 0; i < tuftCount; i += 1) {
        grassPositions.push({
          x: tx + 0.18 + scatterRng.next() * 0.64,
          y: elevY,
          z: ty + 0.18 + scatterRng.next() * 0.64,
          scale: 0.75 + scatterRng.next() * 0.45,
          rot: scatterRng.next() * Math.PI,
          tx,
          ty,
        });
      }

      if (scatterRng.next() < 0.08 && !(tx >= 14 && tx <= 22 && ty >= 2 && ty <= 9)) {
        flowerPositions.push({
          x: tx + 0.25 + scatterRng.next() * 0.5,
          y: elevY,
          z: ty + 0.25 + scatterRng.next() * 0.5,
          scale: 0.72 + scatterRng.next() * 0.22,
          rot: scatterRng.next() * Math.PI,
          tx,
          ty,
        });
      }
    }
  }

  const skirtScatterRng = createRng(0x736b6772);
  for (let ty = -5; ty < zone.height + 5; ty += 1) {
    for (let tx = -5; tx < zone.width + 5; tx += 1) {
      if (tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height) continue;
      const cell = getTerrainOrSkirtCell(zone, tx, ty);
      if (!cell || cell.ground !== 'grass') continue;
      const elevY = cell.elevation * ELEVATION_HEIGHT;
      const roll = skirtScatterRng.next();
      if (roll < 0.18) {
        grassPositions.push({
          x: tx + 0.2 + skirtScatterRng.next() * 0.6,
          y: elevY,
          z: ty + 0.2 + skirtScatterRng.next() * 0.6,
          scale: 0.78 + skirtScatterRng.next() * 0.42,
          rot: skirtScatterRng.next() * Math.PI,
        });
      } else if (roll < 0.21) {
        flowerPositions.push({
          x: tx + 0.25 + skirtScatterRng.next() * 0.5,
          y: elevY,
          z: ty + 0.25 + skirtScatterRng.next() * 0.5,
          scale: 0.74 + skirtScatterRng.next() * 0.2,
          rot: skirtScatterRng.next() * Math.PI,
        });
      } else if (roll < 0.24 && (cell.elevation >= 1 || ty === 25 || ty === 30)) {
        stonePositions.push({
          x: tx + 0.5,
          y: elevY,
          z: ty + 0.5,
          scale: 0.85 + skirtScatterRng.next() * 0.35,
          rot: skirtScatterRng.next() * Math.PI,
        });
      }
    }
  }

  const createGrassTuftGeometry = (height: number, spread: number): THREE.BufferGeometry => {
    const b = new GeometryBuilder();
    const uv = computeAtlasUVRect(FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.grassTuft, 0, 0, 16, 16);
    const blades = 3;
    for (let i = 0; i < blades; i += 1) {
      const angle = (i / blades) * Math.PI + 0.25;
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      const nx = -sa;
      const nz = ca;
      const hw = 0.075;
      const tipX = ca * spread;
      const tipZ = sa * spread;
      const p0 = v3(-ca * hw, 0, -sa * hw);
      const p1 = v3(ca * hw, 0, sa * hw);
      const p2 = v3(tipX + ca * 0.025, height, tipZ + sa * 0.025);
      const p3 = v3(tipX - ca * 0.025, height, tipZ - sa * 0.025);
      b.addQuad(p0, p1, p2, p3, v3(nx, 0.35, nz), uv.u0, uv.v1, uv.u1, uv.v0, 0xffffff, 0, 0, 1, 1);
    }
    return b.build();
  };

  let grassInst: THREE.InstancedMesh | null = null;
  if (grassPositions.length > 0) {
    const gGeom = createGrassTuftGeometry(0.32, 0.09);
    geometries.push(gGeom);
    const gMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
      side: THREE.DoubleSide,
      windAmp: 0.055,
      windFreq: 2.5,
      useWindAttribute: true,
    });
    materials.push(gMat);
    foliageMaterials.push(gMat);
    grassInst = new THREE.InstancedMesh(gGeom, gMat, grassPositions.length);
    grassInst.name = 'clutter_grass';
    grassInst.castShadow = false;
    grassInst.receiveShadow = true;
    assignRenderLayers(grassInst, [LAYER_OPAQUE]);
    const tint = new THREE.Color();
    grassPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      grassInst!.setMatrixAt(idx, dummy.matrix);
      const v = 0.92 + ((idx * 13) % 9) * 0.02;
      tint.setRGB(v, v, v);
      grassInst!.setColorAt(idx, tint);
    });
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    group.add(grassInst);
  }

  let weedInst: THREE.InstancedMesh | null = null;
  if (weedPositions.length > 0) {
    const wGeom = buildWeedClumpGeometry();
    geometries.push(wGeom);
    const wMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
      outlineObjectId: 201,
      instanceIdStride: 1,
      windAmp: 0.018,
      windFreq: 2.0,
      useWindAttribute: true,
    });
    materials.push(wMat);
    foliageMaterials.push(wMat);
    weedInst = new THREE.InstancedMesh(wGeom, wMat, weedPositions.length);
    weedInst.name = 'clutter_weed';
    weedInst.castShadow = false;
    weedInst.receiveShadow = true;
    assignRenderLayers(weedInst, [LAYER_OPAQUE, LAYER_OUTLINE]);
    weedPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      weedInst!.setMatrixAt(idx, dummy.matrix);
    });
    weedInst.instanceMatrix.needsUpdate = true;
    group.add(weedInst);
  }

  let flowerInst: THREE.InstancedMesh | null = null;
  if (flowerPositions.length > 0) {
    const flGeom = buildLowProfileFlowerGeometry();
    geometries.push(flGeom);
    const flMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
      side: THREE.DoubleSide,
      windAmp: 0.028,
      windFreq: 2.5,
      useWindAttribute: true,
    });
    materials.push(flMat);
    foliageMaterials.push(flMat);
    flowerInst = new THREE.InstancedMesh(flGeom, flMat, flowerPositions.length);
    flowerInst.name = 'clutter_flower';
    flowerInst.castShadow = false;
    flowerInst.receiveShadow = true;
    assignRenderLayers(flowerInst, [LAYER_OPAQUE]);
    flowerPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      flowerInst!.setMatrixAt(idx, dummy.matrix);
    });
    flowerInst.instanceMatrix.needsUpdate = true;
    group.add(flowerInst);
  }

  const syncTilledTiles = createClutterSuppressionSync(
    zone,
    grassInst,
    grassPositions,
    flowerInst,
    flowerPositions,
  );

  let twigInst: THREE.InstancedMesh | null = null;
  if (twigPositions.length > 0) {
    const twGeom = buildTwigClumpGeometry();
    geometries.push(twGeom);
    const twMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
      outlineObjectId: 210,
      instanceIdStride: 1,
    });
    materials.push(twMat);
    extraArchMaterials.push(twMat);
    twigInst = new THREE.InstancedMesh(twGeom, twMat, twigPositions.length);
    twigInst.name = 'clutter_twig';
    twigInst.castShadow = false;
    twigInst.receiveShadow = true;
    assignRenderLayers(twigInst, [LAYER_OPAQUE, LAYER_OUTLINE]);
    twigPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      twigInst!.setMatrixAt(idx, dummy.matrix);
    });
    twigInst.instanceMatrix.needsUpdate = true;
    group.add(twigInst);
  }

  let stoneInst: THREE.InstancedMesh | null = null;
  if (stonePositions.length > 0) {
    const stBuilder = new GeometryBuilder();
    stBuilder.addHexPrism(0, 0, 0.25, 0, 0.34, 0.25, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
      capTop: true,
    });
    stBuilder.addHexPrism(0.2, 0, 0.18, 0.16, 0.18, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xe8e8e8, {
      capTop: true,
    });
    const stGeom = stBuilder.build();
    geometries.push(stGeom);
    const stMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
      outlineObjectId: 230,
      instanceIdStride: 1,
    });
    materials.push(stMat);
    extraArchMaterials.push(stMat);
    stoneInst = new THREE.InstancedMesh(stGeom, stMat, stonePositions.length);
    stoneInst.castShadow = false;
    stoneInst.receiveShadow = true;
    assignRenderLayers(stoneInst, [LAYER_OPAQUE, LAYER_OUTLINE]);
    stonePositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      stoneInst!.setMatrixAt(idx, dummy.matrix);
    });
    stoneInst.instanceMatrix.needsUpdate = true;
    group.add(stoneInst);
  }

  // 14. Organic Pond & Creek Shoreline Props (Reeds, Lily Pads with Pink Buds, Mossy River Stones)
  const reedSpots: ReadonlyArray<{ x: number; y: number; z: number; scale: number; rot: number }> = [
    { x: 26.28, y: -0.2, z: 18.55, scale: 1.0, rot: 0.3 },
    { x: 26.32, y: -0.2, z: 21.1, scale: 0.92, rot: 1.4 },
    { x: 27.35, y: -0.2, z: 22.42, scale: 1.08, rot: 2.1 },
    { x: 30.82, y: -0.2, z: 22.18, scale: 0.96, rot: 0.8 },
    { x: 31.52, y: -0.2, z: 18.6, scale: 1.05, rot: 2.6 },
    { x: 31.42, y: -0.2, z: 21.15, scale: 0.9, rot: 1.9 },
    { x: 28.25, y: -0.2, z: 17.32, scale: 0.88, rot: 0.5 },
    { x: 29.85, y: -0.2, z: 17.36, scale: 0.95, rot: 2.8 },
    { x: 6.4, y: -0.2, z: 26.28, scale: 1.0, rot: 0.4 },
    { x: 9.6, y: -0.2, z: 26.28, scale: 0.92, rot: 1.7 },
    { x: 12.5, y: -0.2, z: 26.28, scale: 1.06, rot: 2.5 },
    { x: 22.1, y: -0.2, z: 26.28, scale: 0.95, rot: 0.9 },
    { x: 25.8, y: -0.2, z: 26.28, scale: 1.04, rot: 1.3 },
    { x: 29.6, y: -0.2, z: 26.28, scale: 0.92, rot: 2.2 },
    { x: 7.8, y: -0.2, z: 29.72, scale: 1.0, rot: 1.1 },
    { x: 13.4, y: -0.2, z: 29.72, scale: 0.94, rot: 2.7 },
    { x: 23.8, y: -0.2, z: 29.72, scale: 1.02, rot: 0.6 },
    { x: 28.9, y: -0.2, z: 29.72, scale: 0.9, rot: 1.8 },
  ];

  const reedBuilder = new GeometryBuilder();
  const reedUv = computeAtlasUVRect(FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.grassTuft, 0, 0, 16, 16);
  const reedStalks: ReadonlyArray<{ ox: number; oz: number; h: number; leanX: number; leanZ: number; cattail: boolean }> = [
    { ox: 0.0, oz: 0.0, h: 0.72, leanX: 0.04, leanZ: -0.03, cattail: true },
    { ox: -0.09, oz: 0.05, h: 0.56, leanX: -0.08, leanZ: 0.04, cattail: false },
    { ox: 0.08, oz: -0.05, h: 0.62, leanX: 0.07, leanZ: 0.05, cattail: true },
    { ox: 0.03, oz: 0.09, h: 0.48, leanX: 0.02, leanZ: 0.09, cattail: false },
  ];
  for (const stalk of reedStalks) {
    const hw = 0.035;
    reedBuilder.addQuad(
      v3(stalk.ox - hw, 0, stalk.oz),
      v3(stalk.ox + hw, 0, stalk.oz),
      v3(stalk.ox + stalk.leanX + hw * 0.45, stalk.h, stalk.oz + stalk.leanZ),
      v3(stalk.ox + stalk.leanX - hw * 0.45, stalk.h, stalk.oz + stalk.leanZ),
      v3(0, 0.25, 1),
      reedUv.u0,
      reedUv.v1,
      reedUv.u1,
      reedUv.v0,
      0xffffff,
      0,
      0,
      1,
      1,
    );
    if (stalk.cattail) {
      reedBuilder.addTiledBox(
        stalk.ox + stalk.leanX * 0.86,
        stalk.h * 0.82,
        stalk.oz + stalk.leanZ * 0.86,
        0.065,
        0.14,
        0.065,
        FOLIAGE_ATLAS_SPEC,
        FOLIAGE_SLOTS.grassTuft,
        PALETTE.warmBark,
        { windBaseY: 0 },
      );
    }
  }
  const reedGeom = reedBuilder.build();
  geometries.push(reedGeom);
  const reedMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
    side: THREE.DoubleSide,
    windAmp: 0.045,
    windFreq: 2.0,
    useWindAttribute: true,
  });
  materials.push(reedMat);
  foliageMaterials.push(reedMat);
  const reedInst = new THREE.InstancedMesh(reedGeom, reedMat, reedSpots.length);
  reedInst.name = 'clutter_reed';
  reedInst.castShadow = false;
  reedInst.receiveShadow = true;
  assignRenderLayers(reedInst, [LAYER_OPAQUE]);
  reedSpots.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.set(p.scale, p.scale, p.scale);
    dummy.updateMatrix();
    reedInst.setMatrixAt(idx, dummy.matrix);
  });
  reedInst.instanceMatrix.needsUpdate = true;
  group.add(reedInst);

  const lilySpots: ReadonlyArray<{ x: number; z: number; scale: number; rot: number }> = [
    { x: 27.55, z: 18.85, scale: 1.0, rot: 0.4 },
    { x: 28.2, z: 21.35, scale: 0.88, rot: 1.7 },
    { x: 30.25, z: 18.8, scale: 1.05, rot: 2.4 },
    { x: 30.55, z: 20.85, scale: 0.94, rot: 0.9 },
    { x: 27.65, z: 20.25, scale: 0.84, rot: 2.9 },
    { x: 29.35, z: 18.2, scale: 0.92, rot: 1.2 },
    { x: 29.65, z: 21.65, scale: 1.02, rot: 2.1 },
  ];

  const lilyBuilder = new GeometryBuilder();
  lilyBuilder.addOctagonPrism(0, 0, 0.03, 0, 0.28, 0.28, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.leafCanopy, 0xffffff, {
    capTop: true,
    windBaseY: 0,
  });
  lilyBuilder.addTiledBox(0.02, 0.065, -0.01, 0.11, 0.075, 0.11, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.wildflower, PALETTE.blossomPink, {
    windBaseY: 0,
  });
  lilyBuilder.addTiledBox(0.02, 0.11, -0.01, 0.065, 0.045, 0.065, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.wildflower, PALETTE.blossomLight, {
    windBaseY: 0,
  });
  const lilyGeom = lilyBuilder.build();
  geometries.push(lilyGeom);
  const lilyMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
    windAmp: 0.012,
    windFreq: 1.4,
    useWindAttribute: true,
  });
  materials.push(lilyMat);
  foliageMaterials.push(lilyMat);
  const lilyInst = new THREE.InstancedMesh(lilyGeom, lilyMat, lilySpots.length);
  lilyInst.name = 'clutter_lily';
  lilyInst.castShadow = false;
  lilyInst.receiveShadow = true;
  assignRenderLayers(lilyInst, [LAYER_OPAQUE]);
  lilySpots.forEach((p, idx) => {
    dummy.position.set(p.x, -0.078, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    lilyInst.setMatrixAt(idx, dummy.matrix);
  });
  lilyInst.instanceMatrix.needsUpdate = true;
  group.add(lilyInst);

  const shoreStoneSpots: ReadonlyArray<{ x: number; y: number; z: number; scale: number; rot: number }> = [
    { x: 26.22, y: -0.1, z: 19.65, scale: 0.92, rot: 0.4 },
    { x: 27.15, y: -0.09, z: 17.28, scale: 0.85, rot: 1.3 },
    { x: 30.85, y: -0.1, z: 17.6, scale: 1.05, rot: 2.2 },
    { x: 31.78, y: -0.1, z: 19.95, scale: 0.95, rot: 0.7 },
    { x: 28.9, y: -0.1, z: 22.78, scale: 1.1, rot: 1.9 },
    { x: 26.6, y: -0.09, z: 21.85, scale: 0.82, rot: 2.7 },
    { x: 4.5, y: -0.1, z: 26.15, scale: 1.0, rot: 0.8 },
    { x: 10.8, y: -0.1, z: 26.15, scale: 0.88, rot: 2.1 },
    { x: 14.7, y: -0.1, z: 26.15, scale: 1.05, rot: 1.5 },
    { x: 20.6, y: -0.1, z: 26.15, scale: 0.95, rot: 0.3 },
    { x: 27.4, y: -0.1, z: 26.15, scale: 1.08, rot: 2.5 },
    { x: 33.2, y: -0.1, z: 26.15, scale: 0.9, rot: 1.1 },
    { x: 5.9, y: -0.1, z: 29.85, scale: 0.96, rot: 2.4 },
    { x: 11.9, y: -0.1, z: 29.85, scale: 1.04, rot: 0.5 },
    { x: 21.7, y: -0.1, z: 29.85, scale: 0.9, rot: 1.7 },
    { x: 30.4, y: -0.1, z: 29.85, scale: 1.0, rot: 2.9 },
  ];

  const shoreStoneBuilder = new GeometryBuilder();
  shoreStoneBuilder.addHexPrism(0, 0, 0.16, 0, 0.28, 0.2, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone, 0xffffff, {
    capTop: true,
  });
  shoreStoneBuilder.addHexPrism(0.18, 0, 0.11, 0.12, 0.16, 0.11, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone, 0xeaeaea, {
    capTop: true,
  });
  const shoreStoneGeom = shoreStoneBuilder.build();
  geometries.push(shoreStoneGeom);
  const shoreStoneMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 236,
    instanceIdStride: 1,
  });
  materials.push(shoreStoneMat);
  extraArchMaterials.push(shoreStoneMat);
  const shoreStoneInst = new THREE.InstancedMesh(shoreStoneGeom, shoreStoneMat, shoreStoneSpots.length);
  shoreStoneInst.name = 'clutter_shore_stone';
  shoreStoneInst.castShadow = false;
  shoreStoneInst.receiveShadow = true;
  assignRenderLayers(shoreStoneInst, [LAYER_OPAQUE, LAYER_OUTLINE]);
  shoreStoneSpots.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.set(p.scale, p.scale, p.scale);
    dummy.updateMatrix();
    shoreStoneInst.setMatrixAt(idx, dummy.matrix);
  });
  shoreStoneInst.instanceMatrix.needsUpdate = true;
  group.add(shoreStoneInst);

  const archMaterials: PixelToonMaterial[] = [
    archBaseMat,
    archOcclusionMat,
    roofOcclusionMat,
    workbenchMat,
    binMat,
    wellMat,
    coopMat,
    barnPadMat,
    windmillTowerMat,
    windmillBladesMat,
    restoredWmTowerMat,
    windmillSailsMat,
    bridgeMat,
    restoredBridgeMat,
    lanternPostMat,
    ...extraArchMaterials,
  ];
  if (trunkMat) archMaterials.push(trunkMat);

  // Cozy 3D Winter Snow-Cap Trim along Farmhouse roof ridge, eaves, porch canopy & well roof
  const snowBuilder = new GeometryBuilder();
  addRoofRidgeSnowCap(snowBuilder, 18.0, 4.14, 4.0, 7.05, 1.98, 1.56, 7.06);
  snowBuilder.addTiledBox(18.0, 2.49, 6.5, 2.58, 0.12, 1.3, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);
  snowBuilder.addTiledBox(15.75, 4.66, 3.125, 1.06, 0.1, 1.06, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);
  snowBuilder.addTiledBox(25.5, 2.04, 16.5, 1.18, 0.12, 1.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);

  // Dynamic Homestead Signpost Props (kind === 'signpost')
  buildZoneSignposts(zone, group, geometries, materials, archMaterials, sharedUniforms, bundle, snowBuilder);

  const snowGeom = snowBuilder.build();
  geometries.push(snowGeom);
  const snowMat = makeToonMaterial(sharedUniforms, null, ARCH_ATLAS_SPEC, {
    outlineObjectId: 11,
    occlusionCutout: true,
    occlusionRadius: 0.095,
    occlusionInnerRadius: 0.052,
  });
  materials.push(snowMat);
  const winterSnowMesh = new THREE.Mesh(snowGeom, snowMat);
  winterSnowMesh.castShadow = false;
  winterSnowMesh.receiveShadow = true;
  winterSnowMesh.visible = bundle.season === 'winter';
  assignRenderLayers(winterSnowMesh, [LAYER_OPAQUE]);
  group.add(winterSnowMesh);

  const forageRenderer = buildForageClusterRenderer(sharedUniforms, 12);
  forageRenderer.sync(zone);
  group.add(forageRenderer.mesh, forageRenderer.sparkleMesh);

  const { group: hoverReticle, material: hoverReticleMaterial } = createHoverReticle();
  group.add(hoverReticle);
  group.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      obj.frustumCulled = false;
    }
  });

  interface TrackedTree {
    readonly key: string;
    readonly tx: number;
    readonly ty: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly scale: number;
    readonly rot: number;
    readonly trunkIndex: number;
    readonly canopyMesh: THREE.InstancedMesh | null;
    readonly canopyIndex: number;
    hidden: boolean;
    animMode: 'idle' | 'hit' | 'falling' | 'felled';
    animAge: number;
    animDuration: number;
    dirX: number;
    dirZ: number;
  }

  interface TrackedSimpleObstacle {
    readonly key: string;
    readonly tx: number;
    readonly ty: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly scale: number;
    readonly rot: number;
    readonly mesh: THREE.InstancedMesh;
    readonly index: number;
    hidden: boolean;
  }

  const trackedTrees = new Map<string, TrackedTree>();
  const trackedSimple = new Map<string, TrackedSimpleObstacle>();

  const registerTreeGroup = (
    trees: PlacedInstance[],
    trunkOffset: number,
    canopyMesh: THREE.InstancedMesh | null,
  ) => {
    for (let i = 0; i < trees.length; i += 1) {
      const tr = trees[i]!;
      if (tr.tx === undefined || tr.ty === undefined) continue;
      const key = `${tr.tx},${tr.ty}`;
      trackedTrees.set(key, {
        key,
        tx: tr.tx,
        ty: tr.ty,
        x: tr.x,
        y: tr.y,
        z: tr.z,
        scale: tr.scale,
        rot: tr.rot,
        trunkIndex: trunkOffset + i,
        canopyMesh,
        canopyIndex: i,
        hidden: false,
        animMode: 'idle',
        animAge: 0,
        animDuration: 0,
        dirX: 1,
        dirZ: 0,
      });
    }
  };

  registerTreeGroup(pineTrees, 0, pineInst);
  registerTreeGroup(leafTrees, pineTrees.length, leafInst);
  registerTreeGroup(accentTrees, pineTrees.length + leafTrees.length, accentInst);

  const registerSimpleGroup = (items: PlacedInstance[], mesh: THREE.InstancedMesh | null) => {
    if (!mesh) return;
    for (let i = 0; i < items.length; i += 1) {
      const p = items[i]!;
      if (p.tx === undefined || p.ty === undefined) continue;
      const key = `${p.tx},${p.ty}`;
      trackedSimple.set(key, {
        key,
        tx: p.tx,
        ty: p.ty,
        x: p.x,
        y: p.y,
        z: p.z,
        scale: p.scale,
        rot: p.rot,
        mesh,
        index: i,
        hidden: false,
      });
    }
  };

  registerSimpleGroup(weedPositions, weedInst);
  registerSimpleGroup(twigPositions, twigInst);
  registerSimpleGroup(stonePositions, stoneInst);

  const tmpAxis = new THREE.Vector3();
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const tmpPosVec = new THREE.Vector3();
  const tmpScaleVec = new THREE.Vector3();
  const tmpTiltQuat = new THREE.Quaternion();
  const tmpBaseQuat = new THREE.Quaternion();
  const tmpCompositeQuat = new THREE.Quaternion();
  const tmpMatrix = new THREE.Matrix4();

  const applyTreeMatrix = (tr: TrackedTree, tiltAngle: number, scaleMult: number) => {
    if (scaleMult <= 0.001) {
      dummy.position.set(0, -100, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      tmpMatrix.copy(dummy.matrix);
    } else {
      tmpAxis.set(-tr.dirZ, 0, tr.dirX);
      if (tmpAxis.lengthSq() < 1e-6) tmpAxis.set(0, 0, 1);
      tmpAxis.normalize();
      tmpTiltQuat.setFromAxisAngle(tmpAxis, tiltAngle);
      tmpBaseQuat.setFromAxisAngle(tmpUp, tr.rot);
      tmpCompositeQuat.multiplyQuaternions(tmpTiltQuat, tmpBaseQuat);
      tmpPosVec.set(tr.x, tr.y, tr.z);
      tmpScaleVec.setScalar(tr.scale * scaleMult);
      tmpMatrix.compose(tmpPosVec, tmpCompositeQuat, tmpScaleVec);
    }

    if (trunkInst) {
      trunkInst.setMatrixAt(tr.trunkIndex, tmpMatrix);
      trunkInst.instanceMatrix.needsUpdate = true;
    }
    if (tr.canopyMesh) {
      tr.canopyMesh.setMatrixAt(tr.canopyIndex, tmpMatrix);
      tr.canopyMesh.instanceMatrix.needsUpdate = true;
    }
  };

  let currentRestorationStage = 0;

  return {
    zoneId: 'homestead',
    group,
    terrainMaterial: terrainMat,
    archMaterials,
    foliageMaterials,
    pointLights,
    hoverReticle,
    hoverReticleMaterial,
    chimneyOrigin: chimneyPos,
    chimneyOrigins: [chimneyPos],
    waterMeshes,
    setCoopBuilt(built: boolean) {
      coopPadMesh.visible = !built;
    },
    setBarnBuilt(built: boolean) {
      barnPadMesh.visible = !built;
    },
    setRestorationStage(stage: number) {
      currentRestorationStage = Math.max(0, Math.min(4, Math.floor(stage)));
      const bridgeRestored = currentRestorationStage >= 1;
      brokenBridgeMesh.visible = !bridgeRestored;
      restoredBridgeMesh.visible = bridgeRestored;
      const lanternCount = bridgeRestored
        ? lanternProps.length + bridgeLanternPlacements.length
        : lanternProps.length;
      lanternPostInst.count = lanternCount;
      lanternGlassInst.count = lanternCount;
      bridgeLightNorth.intensity = bridgeRestored ? 1.15 : 0;
      bridgeLightSouth.intensity = bridgeRestored ? 1.15 : 0;

      const windmillRestored = currentRestorationStage >= 3;
      ruinTowerMesh.visible = !windmillRestored;
      ruinBladesMesh.visible = !windmillRestored;
      restoredWindmillGroup.visible = windmillRestored;
      windmillPointLight.intensity = windmillRestored ? 1.1 : 0;
    },
    applySeasonBundle(nextBundle: SeasonalTextureBundle) {
      terrainMat.setMap(nextBundle.terrainAtlas, [TERRAIN_ATLAS_SPEC.width, TERRAIN_ATLAS_SPEC.height]);
      for (const m of archMaterials) {
        m.setMap(nextBundle.archAtlas, [ARCH_ATLAS_SPEC.width, ARCH_ATLAS_SPEC.height]);
      }
      for (const m of foliageMaterials) {
        m.setMap(nextBundle.foliageAtlas, [FOLIAGE_ATLAS_SPEC.width, FOLIAGE_ATLAS_SPEC.height]);
      }
      winterSnowMesh.visible = nextBundle.season === 'winter';
    },
    syncObstacles(targetZone: ZoneState): boolean {
      if (targetZone.id !== zone.id) {
        return false;
      }
      let changed = false;

      for (const tr of trackedTrees.values()) {
        if (tr.animMode === 'falling') {
          continue;
        }
        const tile = getTile(targetZone, tr.tx, tr.ty);
        const present = tile?.obstacle?.kind === 'tree';
        if (!present && !tr.hidden) {
          tr.hidden = true;
          tr.animMode = 'felled';
          applyTreeMatrix(tr, 0, 0);
          changed = true;
        } else if (present && tr.hidden) {
          tr.hidden = false;
          tr.animMode = 'idle';
          applyTreeMatrix(tr, 0, 1);
          changed = true;
        }
      }

      for (const obs of trackedSimple.values()) {
        const tile = getTile(targetZone, obs.tx, obs.ty);
        const present = Boolean(tile?.obstacle);
        if (!present && !obs.hidden) {
          obs.hidden = true;
          dummy.position.set(0, -100, 0);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
          obs.mesh.setMatrixAt(obs.index, dummy.matrix);
          obs.mesh.instanceMatrix.needsUpdate = true;
          changed = true;
        } else if (present && obs.hidden) {
          obs.hidden = false;
          dummy.position.set(obs.x, obs.y, obs.z);
          dummy.rotation.set(0, obs.rot, 0);
          dummy.scale.setScalar(obs.scale);
          dummy.updateMatrix();
          obs.mesh.setMatrixAt(obs.index, dummy.matrix);
          obs.mesh.instanceMatrix.needsUpdate = true;
          changed = true;
        }
      }

      return changed;
    },
    syncTilledTiles,
    syncForage(targetZone: ZoneState) {
      if (targetZone.id === zone.id) {
        forageRenderer.sync(targetZone);
      }
    },
    triggerTreeHit(tx: number, ty: number, hitFromX?: number, hitFromZ?: number) {
      const tr = trackedTrees.get(`${tx},${ty}`);
      if (!tr || tr.hidden || tr.animMode === 'falling') return;
      if (hitFromX !== undefined && hitFromZ !== undefined) {
        const dx = tr.x - hitFromX;
        const dz = tr.z - hitFromZ;
        const len = Math.hypot(dx, dz);
        if (len > 0.05) {
          tr.dirX = dx / len;
          tr.dirZ = dz / len;
        }
      }
      tr.animMode = 'hit';
      tr.animAge = 0;
      tr.animDuration = 0.28;
    },
    triggerTreeFell(tx: number, ty: number, fallFromX?: number, fallFromZ?: number) {
      const tr = trackedTrees.get(`${tx},${ty}`);
      if (!tr || tr.hidden) return;
      if (fallFromX !== undefined && fallFromZ !== undefined) {
        const dx = tr.x - fallFromX;
        const dz = tr.z - fallFromZ;
        const len = Math.hypot(dx, dz);
        if (len > 0.05) {
          tr.dirX = dx / len;
          tr.dirZ = dz / len;
        }
      }
      tr.animMode = 'falling';
      tr.animAge = 0;
      tr.animDuration = 0.56;
    },
    update(_dt: number, elapsedSeconds: number) {
      if (currentRestorationStage >= 3) {
        windmillSailsPivot.rotation.z = Math.PI * 0.25 - elapsedSeconds * 0.72;
      }
      forageRenderer.update(elapsedSeconds);
    },
    updateObstacles(dt: number) {
      const safeDt = Math.max(0, dt);
      for (const tr of trackedTrees.values()) {
        if (tr.animMode === 'idle' || tr.animMode === 'felled') {
          continue;
        }
        tr.animAge += safeDt;
        const t = Math.min(1, tr.animAge / Math.max(0.01, tr.animDuration));
        if (tr.animMode === 'hit') {
          if (t >= 1) {
            tr.animMode = 'idle';
            applyTreeMatrix(tr, 0, 1);
          } else {
            const wobble = Math.sin(t * Math.PI * 3.0) * (1 - t) * 0.14;
            applyTreeMatrix(tr, wobble, 1);
          }
        } else if (tr.animMode === 'falling') {
          if (t >= 1) {
            tr.animMode = 'felled';
            tr.hidden = true;
            applyTreeMatrix(tr, 0, 0);
          } else {
            const fallT = Math.min(1, t / 0.78);
            const fallAngle = fallT * fallT * (Math.PI * 0.46);
            const bounce =
              t > 0.78 && t < 0.9 ? Math.sin(((t - 0.78) / 0.12) * Math.PI) * 0.045 : 0;
            const shrink = t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1;
            applyTreeMatrix(tr, fallAngle - bounce, Math.max(0.01, shrink));
          }
        }
      }
    },
    updateHoverReticle(targetZone, hovered, time) {
      updateTileHoverReticle(hoverReticle, hoverReticleMaterial, targetZone, hovered, time);
    },
    dispose() {
      forageRenderer.dispose();
      for (const geom of geometries) {
        geom.dispose();
      }
      for (const mat of materials) {
        mat.dispose();
      }
      hoverReticleMaterial.dispose();
    },
  };
}

export function buildFarmhouseScene(
  zone: ZoneState,
  bundle: SeasonalTextureBundle,
  sharedUniforms: SharedLightingUniforms,
  initialRestorationStage = 0,
  initialGrandMaster = false,
): FarmhouseSceneObjects {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const floorY = PORCH_HEIGHT;

  // 1. Warm Cedar Plank Floorboards + Dark Timber Surround Skirt + Woven Rug + Door Mat
  const floorBuilder = new GeometryBuilder();
  for (let ty = 0; ty < zone.height; ty += 1) {
    for (let tx = 0; tx < zone.width; tx += 1) {
      const uv = computeAtlasUVRect(
        TERRAIN_ATLAS_SPEC,
        TERRAIN_SLOTS.wood,
        (tx & 1) * 16,
        (ty & 1) * 16,
        16,
        16,
      );
      floorBuilder.addQuad(
        v3(tx, floorY, ty),
        v3(tx + 1, floorY, ty),
        v3(tx + 1, floorY, ty + 1),
        v3(tx, floorY, ty + 1),
        v3(0, 1, 0),
        uv.u0,
        uv.v0,
        uv.u1,
        uv.v1,
      );
    }
  }
  // Dark outer foundation plinth under cabin (#1b1620 / deep bark)
  floorBuilder.addTiledBox(
    zone.width * 0.5,
    floorY - 0.42,
    zone.height * 0.5,
    zone.width + 0.25,
    0.75,
    zone.height + 0.25,
    TERRAIN_ATLAS_SPEC,
    TERRAIN_SLOTS.cliff,
    '#342938',
  );
  // Braided woven hearth rug (x: 5.0..8.6, z: 2.8..5.4) rendered as one cohesive woven frame
  const rugUv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.hearthRug, 0, 0, 32, 32);
  floorBuilder.addQuad(
    v3(5.0, floorY + 0.025, 2.8),
    v3(8.6, floorY + 0.025, 2.8),
    v3(8.6, floorY + 0.025, 5.4),
    v3(5.0, floorY + 0.025, 5.4),
    v3(0, 1, 0),
    rugUv.u0,
    rugUv.v0,
    rugUv.u1,
    rugUv.v1,
  );
  // Warm entry exit doormat (x: 5..7, z: 9..10)
  floorBuilder.addQuad(
    v3(5.125, floorY + 0.025, 9.05),
    v3(6.875, floorY + 0.025, 9.05),
    v3(6.875, floorY + 0.025, 9.8),
    v3(5.125, floorY + 0.025, 9.8),
    v3(0, 1, 0),
    rugUv.u0,
    rugUv.v0,
    rugUv.u1,
    rugUv.v1,
    PALETTE.sand,
  );

  const floorGeom = floorBuilder.build();
  geometries.push(floorGeom);
  const floorMat = makeToonMaterial(sharedUniforms, bundle.terrainAtlas, TERRAIN_ATLAS_SPEC, {
    outlineObjectId: 1,
    receiveShadow: true,
  });
  materials.push(floorMat);
  const floorMesh = new THREE.Mesh(floorGeom, floorMat);
  floorMesh.receiveShadow = true;
  assignRenderLayers(floorMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  group.add(floorMesh);

  // 2. Interior Walls: Backdrop North & West Walls keep occlusionCutout; South & East Cutaway Walls stay crisp & un-stippled
  const backdropWallBuilder = new GeometryBuilder();
  const cutawayWallBuilder = new GeometryBuilder();
  const northHeight = 2.125;
  const cutawayHeight = 0.4375;

  // North Wall segments leaving recess for Mullioned Window at x=1.5..3.0
  backdropWallBuilder.addTiledBox(
    0.75,
    floorY + northHeight * 0.5,
    0.5,
    1.5,
    northHeight,
    0.875,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.plasterTimber,
  );
  backdropWallBuilder.addTiledBox(
    7.5,
    floorY + northHeight * 0.5,
    0.5,
    9.0,
    northHeight,
    0.875,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.plasterTimber,
  );
  backdropWallBuilder.addTiledBox(
    2.25,
    floorY + 0.4375,
    0.5,
    1.5,
    0.875,
    0.875,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.plasterTimber,
  );
  backdropWallBuilder.addTiledBox(
    2.25,
    floorY + 1.875,
    0.5,
    1.5,
    0.5,
    0.875,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.plasterTimber,
  );
  backdropWallBuilder.addTiledBox(
    6.0,
    floorY + northHeight + 0.09375,
    0.5,
    12.0,
    0.1875,
    1.0,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.cedarPlanks,
  );

  // West Wall (x: 0.0625..0.9375, z: 0.9375..10.0) flush against North wall
  backdropWallBuilder.addTiledBox(
    0.5,
    floorY + northHeight * 0.5,
    5.46875,
    0.875,
    northHeight,
    9.0625,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.plasterTimber,
  );
  backdropWallBuilder.addTiledBox(
    0.5,
    floorY + northHeight + 0.09375,
    5.5,
    1.0,
    0.1875,
    9.0,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.cedarPlanks,
  );

  const backdropWallGeom = backdropWallBuilder.build();
  geometries.push(backdropWallGeom);
  const wallMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 10,
    occlusionCutout: true,
    occlusionRadius: 0.11,
    occlusionInnerRadius: 0.055,
  });
  materials.push(wallMat);
  const wallMesh = new THREE.Mesh(backdropWallGeom, wallMat);
  wallMesh.name = 'farmhouse_backdrop_walls';
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  assignRenderLayers(wallMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  group.add(wallMesh);

  // East Cutaway Wainscot Wall (x: 11.0625..11.9375, z: 0.9375..10.0)
  cutawayWallBuilder.addTiledBox(
    11.5,
    floorY + cutawayHeight * 0.5,
    5.46875,
    0.875,
    cutawayHeight,
    9.0625,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.plasterTimber,
  );
  cutawayWallBuilder.addTiledBox(
    11.5,
    floorY + cutawayHeight + 0.0625,
    5.46875,
    0.95,
    0.125,
    9.0625,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.cedarPlanks,
  );

  // South Cutaway Front Walls flush against West/East corners & doorway jambs (no stipple or seam gaps)
  cutawayWallBuilder.addTiledBox(
    2.953125,
    floorY + cutawayHeight * 0.5,
    9.5,
    4.03125,
    cutawayHeight,
    0.875,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.plasterTimber,
  );
  cutawayWallBuilder.addTiledBox(
    2.953125,
    floorY + cutawayHeight + 0.0625,
    9.5,
    4.03125,
    0.125,
    0.95,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.cedarPlanks,
  );
  cutawayWallBuilder.addTiledBox(
    9.046875,
    floorY + cutawayHeight * 0.5,
    9.5,
    4.03125,
    cutawayHeight,
    0.875,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.plasterTimber,
  );
  cutawayWallBuilder.addTiledBox(
    9.028125,
    floorY + cutawayHeight + 0.0625,
    9.5,
    3.99375,
    0.125,
    0.95,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.cedarPlanks,
  );
  // Full-depth doorway timber jamb caps + stone threshold sill
  cutawayWallBuilder.addTiledBox(
    5.0625,
    floorY + 0.36,
    9.5,
    0.1875,
    0.72,
    0.98,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.cedarPlanks,
  );
  cutawayWallBuilder.addTiledBox(
    6.9375,
    floorY + 0.36,
    9.5,
    0.1875,
    0.72,
    0.98,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.cedarPlanks,
  );
  cutawayWallBuilder.addTiledBox(
    6.0,
    floorY + 0.008,
    9.5,
    1.6875,
    0.016,
    0.92,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.dressedStone,
  );

  const cutawayWallGeom = cutawayWallBuilder.build();
  geometries.push(cutawayWallGeom);
  const cutawayWallMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 10,
    occlusionCutout: false,
  });
  materials.push(cutawayWallMat);
  const cutawayWallMesh = new THREE.Mesh(cutawayWallGeom, cutawayWallMat);
  cutawayWallMesh.name = 'farmhouse_cutaway_walls';
  cutawayWallMesh.castShadow = true;
  cutawayWallMesh.receiveShadow = true;
  assignRenderLayers(cutawayWallMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  group.add(cutawayWallMesh);

  // 3. Mullioned Window Pane + Soft Dynamic Daylight/Moonlight Shaft
  const winBuilder = new GeometryBuilder();
  winBuilder.addTiledBox(
    2.25,
    floorY + 1.25,
    0.9375,
    1.25,
    0.875,
    0.125,
    EMISSIVE_ATLAS_SPEC,
    EMISSIVE_SLOTS.windowPane,
  );
  const winGeom = winBuilder.build();
  geometries.push(winGeom);
  const winMat = makeToonMaterial(sharedUniforms, bundle.emissiveAtlas, EMISSIVE_ATLAS_SPEC, {
    outlineObjectId: 12,
    emissive: PALETTE.warmLantern,
    emissiveIntensity: 0.72,
    emissiveNightScaled: false,
  });
  materials.push(winMat);
  const winMesh = new THREE.Mesh(winGeom, winMat);
  assignRenderLayers(winMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
  group.add(winMesh);

  const shaftGeom = new THREE.PlaneGeometry(1.35, 2.5);
  shaftGeom.rotateX(-Math.PI * 0.5);
  geometries.push(shaftGeom);
  const shaftMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffdf9a'),
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  materials.push(shaftMat);
  const shaftMesh = new THREE.Mesh(shaftGeom, shaftMat);
  shaftMesh.position.set(2.35, floorY + 0.012, 2.25);
  shaftMesh.rotation.y = 0.18;
  assignRenderLayers(shaftMesh, [LAYER_FX]);
  group.add(shaftMesh);

  // 4. Cozy Furniture Props (Bed, Stone Hearth Fireplace, Trophy Shelf Frame, Almanac Desk)
  const furnBuilder = new GeometryBuilder();

  // Quilted Wooden Bed (x: 3..5, z: 2..4)
  furnBuilder.addTiledBox(4.0, floorY + 0.25, 3.0, 1.75, 0.25, 1.8125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  furnBuilder.addTiledBox(4.0, floorY + 0.6875, 2.125, 1.8125, 0.75, 0.1875, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  furnBuilder.addTiledBox(4.0, floorY + 0.4375, 3.875, 1.8125, 0.375, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  // Mattress & fluffy cream pillow
  furnBuilder.addTiledBox(4.0, floorY + 0.4375, 2.95, 1.5625, 0.1875, 1.5625, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
  furnBuilder.addTiledBox(4.0, floorY + 0.59375, 2.4375, 1.125, 0.125, 0.4375, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
  // Patchwork quilt blocks
  furnBuilder.addTiledBox(3.625, floorY + 0.5625, 3.25, 0.75, 0.125, 0.9375, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.roofTerracotta);
  furnBuilder.addTiledBox(4.375, floorY + 0.5625, 3.25, 0.75, 0.125, 0.9375, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.waterMid);
  furnBuilder.addTiledBox(4.0, floorY + 0.575, 3.3125, 0.4375, 0.125, 0.4375, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.sunflowerGold);
  // Nightstand + small lantern (x: 2.35, z: 2.4)
  furnBuilder.addTiledBox(2.35, floorY + 0.3125, 2.4, 0.625, 0.625, 0.625, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);

  // Kitchen Counter + Cast-Iron Hearth Stove + Simmering Copper Pot + Spice Shelf (x: 1..3, z: 1..2)
  // Cast-iron hearth stove (west half, x: 1.0..1.875, z: 1.0..1.875)
  furnBuilder.addTiledBox(1.4375, floorY + 0.0625, 1.4375, 0.875, 0.125, 0.875, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, PALETTE.darkStone);
  furnBuilder.addTiledBox(1.4375, floorY + 0.4375, 1.4375, 0.75, 0.625, 0.75, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.slate);
  furnBuilder.addTiledBox(1.4375, floorY + 0.375, 1.78125, 0.4375, 0.3125, 0.0625, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.nightAmbient);
  furnBuilder.addTiledBox(1.4375, floorY + 0.78125, 1.4375, 0.8125, 0.0625, 0.8125, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.darkStone);
  furnBuilder.addTiledBox(1.25, floorY + 1.4375, 1.25, 0.25, 1.25, 0.25, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.darkStone);
  // Simmering copper soup pot
  furnBuilder.addTiledBox(1.5, floorY + 0.9375, 1.46875, 0.375, 0.25, 0.375, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.hearthOrange);
  furnBuilder.addTiledBox(1.5, floorY + 1.09375, 1.46875, 0.3125, 0.0625, 0.3125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.autumnOchre);
  furnBuilder.addTiledBox(1.5, floorY + 1.15625, 1.46875, 0.125, 0.0625, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.sunflowerGold);
  // Warm oak & terracotta prep counter (east half under window, top at 0.8125 < window sill 0.875)
  furnBuilder.addTiledBox(2.40625, floorY + 0.375, 1.4375, 1.0625, 0.75, 0.75, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.warmCedar);
  furnBuilder.addTiledBox(2.40625, floorY + 0.375, 1.8125, 0.875, 0.5, 0.0625, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta, PALETTE.roofTerracotta);
  furnBuilder.addTiledBox(2.40625, floorY + 0.78125, 1.4375, 1.125, 0.0625, 0.8125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.sand);
  furnBuilder.addTiledBox(2.3125, floorY + 0.828125, 1.4375, 0.4375, 0.03125, 0.375, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.creamPlaster);
  furnBuilder.addTiledBox(2.75, floorY + 0.84375, 1.375, 0.1875, 0.0625, 0.1875, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.springGrassMid);
  // Warm spice shelf on solid west wall above stove
  furnBuilder.addTiledBox(1.0625, floorY + 1.3125, 1.6875, 0.1875, 0.0625, 0.5625, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.warmBark);
  furnBuilder.addTiledBox(1.0625, floorY + 1.40625, 1.5, 0.125, 0.125, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta, PALETTE.roofTerracotta);
  furnBuilder.addTiledBox(1.0625, floorY + 1.40625, 1.6875, 0.125, 0.125, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.sunflowerGold);
  furnBuilder.addTiledBox(1.0625, floorY + 1.40625, 1.875, 0.125, 0.125, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.springGrassLight);

  // Stone Hearth Fireplace (x: 6..8, z: 1..2) with recessed opening for firebox
  furnBuilder.addTiledBox(7.0, floorY + 0.09375, 1.5, 2.0, 0.1875, 1.0, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  furnBuilder.addTiledBox(7.0, floorY + 1.0, 1.22, 1.875, 1.875, 0.44, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  furnBuilder.addTiledBox(6.265625, floorY + 0.5625, 1.595, 0.40625, 0.75, 0.31, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  furnBuilder.addTiledBox(7.734375, floorY + 0.5625, 1.595, 0.40625, 0.75, 0.31, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  furnBuilder.addTiledBox(7.0, floorY + 1.4375, 1.375, 1.875, 1.0, 0.75, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  furnBuilder.addTiledBox(7.0, floorY + 2.1875, 1.3125, 1.125, 0.5625, 0.625, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  // Cedar mantle & decorative candle/kettle
  furnBuilder.addTiledBox(7.0, floorY + 1.1875, 1.625, 2.0, 0.125, 0.5, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  furnBuilder.addTiledBox(6.4, floorY + 1.375, 1.625, 0.1875, 0.25, 0.1875, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.creamPlaster);
  furnBuilder.addTiledBox(7.55, floorY + 1.34375, 1.625, 0.25, 0.1875, 0.25, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.autumnOchre);
  // Dark firebox backing recessed cleanly behind firewood logs & flames
  furnBuilder.addTiledBox(7.0, floorY + 0.5625, 1.56, 1.0625, 0.75, 0.24, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, '#221a24');
  furnBuilder.addTiledBox(7.0, floorY + 0.25, 1.74, 0.75, 0.15625, 0.1875, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark, PALETTE.wetTilled);

  // Valley Trophy Shelf (x: 9..11, z: 1..2) with recessed back panel so trophies sit visibly on the ledges
  furnBuilder.addTiledBox(10.0, floorY + 0.875, 1.15, 1.875, 1.75, 0.1875, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  furnBuilder.addTiledBox(9.15, floorY + 0.875, 1.40, 0.1875, 1.75, 0.5625, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  furnBuilder.addTiledBox(10.85, floorY + 0.875, 1.40, 0.1875, 1.75, 0.5625, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  furnBuilder.addTiledBox(10.0, floorY + 1.70, 1.40, 1.875, 0.125, 0.5625, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  furnBuilder.addTiledBox(10.0, floorY + 0.5, 1.43, 1.625, 0.09375, 0.5, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.warmBark);
  furnBuilder.addTiledBox(10.0, floorY + 1.0625, 1.43, 1.625, 0.09375, 0.5, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.warmBark);

  // Weathervane / Almanac Desk & Stool (x: 9..11, z: 4..6)
  furnBuilder.addTiledBox(10.0, floorY + 0.75, 5.0, 1.375, 0.125, 1.75, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  for (const [lx, lz] of [
    [9.4, 4.25],
    [10.6, 4.25],
    [9.4, 5.75],
    [10.6, 5.75],
  ] as const) {
    furnBuilder.addTiledBox(lx, floorY + 0.375, lz, 0.15625, 0.75, 0.15625, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  }
  furnBuilder.addTiledBox(8.75, floorY + 0.375, 5.0, 0.5, 0.125, 0.5, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  furnBuilder.addTiledBox(8.75, floorY + 0.1875, 5.0, 0.25, 0.375, 0.25, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.warmBark);
  // Open Almanac parchment + bookmark
  furnBuilder.addTiledBox(9.8, floorY + 0.85, 4.65, 0.5, 0.08, 0.625, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
  furnBuilder.addTiledBox(9.8, floorY + 0.9, 4.65, 0.0625, 0.03, 0.5625, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.roofTerracotta);
  // Elder Oren's Day 1 arrival envelope + red wax seal
  furnBuilder.addTiledBox(9.95, floorY + 0.84, 5.45, 0.4375, 0.04, 0.3125, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
  furnBuilder.addTiledBox(9.95, floorY + 0.865, 5.45, 0.1, 0.03, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.mapleCrimson);
  // Brass desk weathervane model
  furnBuilder.addTiledBox(10.4, floorY + 1.0, 5.1, 0.125, 0.4, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.sunflowerGold);
  furnBuilder.addTiledBox(10.4, floorY + 1.2, 5.1, 0.4375, 0.0625, 0.0625, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.sunflowerGold);

  const furnGeom = furnBuilder.build();
  geometries.push(furnGeom);
  const furnMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 20,
    receiveShadow: true,
  });
  materials.push(furnMat);
  const furnMesh = new THREE.Mesh(furnGeom, furnMat);
  furnMesh.castShadow = true;
  furnMesh.receiveShadow = true;
  assignRenderLayers(furnMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  group.add(furnMesh);

  // 5. Flickering Fireplace Flames & Nightstand Lamp ([LAYER_OPAQUE, LAYER_EMISSIVE])
  const flameBuilder = new GeometryBuilder();
  flameBuilder.addTiledBox(0, 0.20, 0, 0.54, 0.38, 0.22, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.hearthOrange);
  flameBuilder.addTiledBox(-0.12, 0.34, 0.02, 0.24, 0.34, 0.18, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.warmLantern);
  flameBuilder.addTiledBox(0.12, 0.30, -0.01, 0.20, 0.28, 0.16, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.fireflyGlow);
  const flameGeom = flameBuilder.build();
  geometries.push(flameGeom);
  const flameMat = makeToonMaterial(sharedUniforms, bundle.emissiveAtlas, EMISSIVE_ATLAS_SPEC, {
    outlineObjectId: 36,
    emissive: PALETTE.hearthOrange,
    emissiveIntensity: 1.45,
    emissiveNightScaled: false,
  });
  materials.push(flameMat);
  const flameMesh = new THREE.Mesh(flameGeom, flameMat);
  flameMesh.position.set(7.0, floorY + 0.28, 1.80);
  assignRenderLayers(flameMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
  group.add(flameMesh);

  const bedsideLampGeom = new THREE.BoxGeometry(0.22, 0.26, 0.22);
  geometries.push(bedsideLampGeom);
  const bedsideLampMat = makeToonMaterial(sharedUniforms, bundle.emissiveAtlas, EMISSIVE_ATLAS_SPEC, {
    outlineObjectId: 37,
    emissive: PALETTE.warmLantern,
    emissiveIntensity: 1.2,
    emissiveNightScaled: false,
  });
  materials.push(bedsideLampMat);
  const bedsideLampMesh = new THREE.Mesh(bedsideLampGeom, bedsideLampMat);
  bedsideLampMesh.position.set(2.35, floorY + 0.76, 2.4);
  assignRenderLayers(bedsideLampMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
  group.add(bedsideLampMesh);

  const stoveEmberGeom = new THREE.BoxGeometry(0.28, 0.16, 0.04);
  geometries.push(stoveEmberGeom);
  const stoveEmberMat = makeToonMaterial(sharedUniforms, bundle.emissiveAtlas, EMISSIVE_ATLAS_SPEC, {
    outlineObjectId: 38,
    emissive: PALETTE.hearthOrange,
    emissiveIntensity: 1.25,
    emissiveNightScaled: false,
  });
  materials.push(stoveEmberMat);
  const stoveEmberMesh = new THREE.Mesh(stoveEmberGeom, stoveEmberMat);
  stoveEmberMesh.name = 'farmhouse_kitchen_burner';
  stoveEmberMesh.position.set(1.4375, floorY + 0.375, 1.825);
  assignRenderLayers(stoveEmberMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
  group.add(stoveEmberMesh);

  // 6. Stage-Reactive Valley Trophies on Trophy Shelf (Stages 1..4)
  const trophyMeshes: THREE.Mesh[] = [];
  const createTrophy = (
    x: number,
    y: number,
    z: number,
    colorHex: string,
    emissive: boolean,
  ): THREE.Mesh => {
    const tb = new GeometryBuilder();
    tb.addTiledBox(0, 0.06, 0, 0.26, 0.12, 0.26, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.warmBark);
    if (emissive) {
      tb.addTiledBox(0, 0.18, 0, 0.2, 0.12, 0.2, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, PALETTE.sunflowerGold);
      tb.addTiledBox(-0.07, 0.3, -0.07, 0.06, 0.14, 0.06, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, colorHex);
      tb.addTiledBox(0.07, 0.3, -0.07, 0.06, 0.14, 0.06, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, colorHex);
      tb.addTiledBox(-0.07, 0.3, 0.07, 0.06, 0.14, 0.06, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, colorHex);
      tb.addTiledBox(0.07, 0.3, 0.07, 0.06, 0.14, 0.06, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, colorHex);
      tb.addTiledBox(0, 0.32, 0, 0.1, 0.18, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, PALETTE.warmLantern);
    } else {
      tb.addTiledBox(0, 0.24, 0, 0.2, 0.26, 0.2, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, colorHex);
    }
    const tGeom = tb.build();
    geometries.push(tGeom);
    const tMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
      outlineObjectId: 40 + trophyMeshes.length,
      ...(emissive
        ? {
            emissive: PALETTE.fireflyGlow,
            emissiveIntensity: 0.85,
            emissiveNightScaled: false,
          }
        : {}),
    });
    materials.push(tMat);
    const tMesh = new THREE.Mesh(tGeom, tMat);
    tMesh.position.set(x, floorY + y, z);
    tMesh.castShadow = true;
    assignRenderLayers(
      tMesh,
      emissive ? [LAYER_OPAQUE, LAYER_OUTLINE, LAYER_EMISSIVE] : [LAYER_OPAQUE, LAYER_OUTLINE],
    );
    group.add(tMesh);
    trophyMeshes.push(tMesh);
    return tMesh;
  };

  createTrophy(9.45, 1.12, 1.48, PALETTE.stone, false);
  createTrophy(9.82, 1.12, 1.48, PALETTE.sunflowerGold, false);
  createTrophy(10.18, 1.12, 1.48, PALETTE.creamPlaster, false);
  createTrophy(10.55, 1.12, 1.48, PALETTE.fireflyGlow, true);

  let currentStage = initialRestorationStage;
  const applyRestorationStage = (stage: number) => {
    currentStage = Math.max(0, Math.min(4, Math.floor(stage)));
    trophyMeshes.forEach((mesh, idx) => {
      mesh.visible = currentStage >= idx + 1;
    });
  };
  applyRestorationStage(initialRestorationStage);

  // 7. Radiant 3D Golden Valley Mastery Crown atop Trophy Shelf (6/6 Grand Master)
  const crownBuilder = new GeometryBuilder();
  crownBuilder.addTiledBox(0, 0.04, 0, 0.56, 0.08, 0.44, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.mapleCrimson);
  crownBuilder.addTiledBox(0, 0.13, 0, 0.42, 0.1, 0.34, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, PALETTE.sunflowerGold);
  crownBuilder.addTiledBox(0, 0.22, 0, 0.28, 0.08, 0.22, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, PALETTE.mapleCrimson);
  for (const [cx, cz] of [
    [-0.17, -0.13],
    [0.17, -0.13],
    [-0.17, 0.13],
    [0.17, 0.13],
  ] as const) {
    crownBuilder.addTiledBox(cx, 0.24, cz, 0.08, 0.14, 0.08, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, PALETTE.sunflowerGold);
    crownBuilder.addTiledBox(cx, 0.33, cz, 0.06, 0.06, 0.06, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, PALETTE.warmLantern);
  }
  crownBuilder.addTiledBox(0, 0.27, 0.14, 0.1, 0.18, 0.08, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, PALETTE.sunflowerGold);
  crownBuilder.addTiledBox(0, 0.38, 0.14, 0.08, 0.08, 0.08, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, PALETTE.fireflyGlow);
  crownBuilder.addTiledBox(0, 0.31, 0, 0.12, 0.14, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, PALETTE.fireflyGlow);

  const crownGeom = crownBuilder.build();
  geometries.push(crownGeom);
  const crownMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 45,
    emissive: PALETTE.fireflyGlow,
    emissiveIntensity: 0.9,
    emissiveNightScaled: false,
  });
  materials.push(crownMat);
  const crownMesh = new THREE.Mesh(crownGeom, crownMat);
  crownMesh.name = 'farmhouse_mastery_crown';
  crownMesh.position.set(10.0, floorY + 1.7625, 1.4);
  crownMesh.castShadow = true;
  crownMesh.visible = initialGrandMaster;
  assignRenderLayers(crownMesh, [LAYER_OPAQUE, LAYER_OUTLINE, LAYER_EMISSIVE]);
  group.add(crownMesh);

  const hearthPointLight: PointLightSource = {
    id: 'farmhouse_hearth_fire',
    position: new THREE.Vector3(7.0, floorY + 0.85, 2.05),
    color: PALETTE.hearthOrange,
    radius: 7.5,
    intensity: 1.25,
    emissiveScaled: false,
  };
  const lampPointLight: PointLightSource = {
    id: 'farmhouse_bedside_lamp',
    position: new THREE.Vector3(2.35, floorY + 0.95, 2.4),
    color: PALETTE.warmLantern,
    radius: 5.5,
    intensity: 0.72,
    emissiveScaled: false,
  };
  const pointLights: PointLightSource[] = [hearthPointLight, lampPointLight];

  const { group: hoverReticle, material: hoverReticleMaterial } = createHoverReticle();
  group.add(hoverReticle);

  return {
    group,
    pointLights,
    hoverReticle,
    hoverReticleMaterial,
    applySeasonBundle(nextBundle: SeasonalTextureBundle) {
      floorMat.setMap(nextBundle.terrainAtlas, [
        TERRAIN_ATLAS_SPEC.width,
        TERRAIN_ATLAS_SPEC.height,
      ]);
      wallMat.setMap(nextBundle.archAtlas, [ARCH_ATLAS_SPEC.width, ARCH_ATLAS_SPEC.height]);
      cutawayWallMat.setMap(nextBundle.archAtlas, [ARCH_ATLAS_SPEC.width, ARCH_ATLAS_SPEC.height]);
      furnMat.setMap(nextBundle.archAtlas, [ARCH_ATLAS_SPEC.width, ARCH_ATLAS_SPEC.height]);
      crownMat.setMap(nextBundle.archAtlas, [ARCH_ATLAS_SPEC.width, ARCH_ATLAS_SPEC.height]);
    },
    setRestorationStage(stage: number) {
      applyRestorationStage(stage);
    },
    setGrandMaster(active: boolean) {
      crownMesh.visible = active;
    },
    getVisibleTrophyCount(): number {
      return trophyMeshes.filter((m) => m.visible).length;
    },
    isMasteryCrownVisible(): boolean {
      return crownMesh.visible;
    },
    update(_dt: number, elapsedSeconds: number, lighting: LightingState) {
      const flicker =
        1.0 +
        Math.sin(elapsedSeconds * 11.5) * 0.08 +
        Math.cos(elapsedSeconds * 19.3) * 0.05;
      flameMesh.scale.set(1.0 + (flicker - 1) * 0.4, flicker, 1.0);
      hearthPointLight.intensity = 1.18 + (flicker - 1.0) * 0.85;
      if (crownMesh.visible && crownMat.uniforms['uEmissiveIntensity']) {
        crownMat.uniforms['uEmissiveIntensity'].value = 0.86 + Math.sin(elapsedSeconds * 2.8) * 0.14;
      }

      const isNight = lighting.minuteOfDay >= 1170 || lighting.minuteOfDay < 360;
      const isRain = lighting.weather === 'rainy';
      shaftMat.color.set(isNight ? '#7a96cc' : isRain ? '#9ab0c8' : '#ffe1a0');
      shaftMat.opacity = isNight ? 0.11 : isRain ? 0.07 : 0.18;
    },
    updateHoverReticle(targetZone, hovered, time) {
      updateTileHoverReticle(hoverReticle, hoverReticleMaterial, targetZone, hovered, time);
    },
    dispose() {
      for (const geom of geometries) {
        geom.dispose();
      }
      for (const mat of materials) {
        mat.dispose();
      }
      hoverReticleMaterial.dispose();
    },
  };
}

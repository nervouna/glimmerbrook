import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import { resolveChestColorHex } from '../content/recipes';
import { ELEVATION_HEIGHT } from '../game/collision';
import { computeAutoTileMask, getTile } from '../sim/grid';
import type { Season, TileState, ZoneState } from '../sim/state';
import type { PointLightSource, SharedLightingUniforms } from './LightingController';
import { PixelToonMaterial } from './PixelToonMaterial';
import {
  LAYER_EMISSIVE,
  LAYER_FX,
  LAYER_OPAQUE,
  LAYER_OUTLINE,
  assignRenderLayers,
} from './layers';

const PX = 1 / 16;
const MAX_READY_INDICATORS = 32;

export const PATH_DIR = {
  N: 1,
  E: 2,
  S: 4,
  W: 8,
  NE: 16,
  SE: 32,
  SW: 64,
  NW: 128,
} as const;

const PATH_NEIGHBOR_OFFSETS: ReadonlyArray<readonly [number, number, number]> = [
  [0, -1, PATH_DIR.N],
  [1, 0, PATH_DIR.E],
  [0, 1, PATH_DIR.S],
  [-1, 0, PATH_DIR.W],
  [1, -1, PATH_DIR.NE],
  [1, 1, PATH_DIR.SE],
  [-1, 1, PATH_DIR.SW],
  [-1, -1, PATH_DIR.NW],
];

export function computePathNeighborMask(
  zone: ZoneState,
  tx: number,
  ty: number,
  pathId: 'path_stone' | 'path_wood',
): number {
  const center = getTile(zone, tx, ty);
  if (!center) return 0;
  const matchGround = pathId === 'path_stone' ? 'stone' : 'wood';
  let mask = 0;
  for (const [dx, dy, bit] of PATH_NEIGHBOR_OFFSETS) {
    const neighbor = getTile(zone, tx + dx, ty + dy);
    if (!neighbor || neighbor.elevation !== center.elevation) continue;
    if (neighbor.placeable?.id === pathId || neighbor.ground === matchGround) {
      mask |= bit;
    }
  }
  return mask;
}

class PlaceableGeomBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];
  private readonly windWeights: number[] = [];
  private readonly indices: number[] = [];

  private readonly tmpColor = new THREE.Color();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3(1, 1, 1);
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpNorm = new THREE.Vector3();
  private readonly tmpNormMat = new THREE.Matrix3();

  addBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    colorHex: string | number,
    options: {
      rotX?: number;
      rotY?: number;
      rotZ?: number;
      windBaseY?: number | null;
      windGain?: number;
    } = {},
  ): void {
    const box = new THREE.BoxGeometry(sx, sy, sz);
    this.tmpPos.set(cx, cy, cz);
    this.tmpQuat.setFromEuler(
      this.tmpEuler.set(options.rotX ?? 0, options.rotY ?? 0, options.rotZ ?? 0),
    );
    this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
    this.tmpNormMat.getNormalMatrix(this.tmpMat);

    const posAttr = box.getAttribute('position');
    const normAttr = box.getAttribute('normal');
    const uvAttr = box.getAttribute('uv');
    const boxIdx = box.getIndex();
    const baseVertex = this.positions.length / 3;
    this.tmpColor.set(colorHex);

    const windBase = options.windBaseY === undefined ? null : options.windBaseY;
    const windGain = options.windGain ?? 1.0;

    for (let i = 0; i < posAttr.count; i += 1) {
      this.tmpVec.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(this.tmpMat);
      this.tmpNorm
        .set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i))
        .applyMatrix3(this.tmpNormMat)
        .normalize();

      this.positions.push(this.tmpVec.x, this.tmpVec.y, this.tmpVec.z);
      this.normals.push(this.tmpNorm.x, this.tmpNorm.y, this.tmpNorm.z);
      this.uvs.push(uvAttr.getX(i), uvAttr.getY(i));
      this.colors.push(this.tmpColor.r, this.tmpColor.g, this.tmpColor.b);

      const weight = windBase === null ? 0 : Math.max(0, (this.tmpVec.y - windBase) * windGain);
      this.windWeights.push(weight);
    }

    if (boxIdx) {
      for (let i = 0; i < boxIdx.count; i += 1) {
        this.indices.push(baseVertex + boxIdx.getX(i));
      }
    }
    box.dispose();
  }

  private pushVertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    r: number,
    g: number,
    b: number,
  ): number {
    const idx = this.positions.length / 3;
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.uvs.push(u, v);
    this.colors.push(r, g, b);
    this.windWeights.push(0);
    return idx;
  }

  addPolygonPrism(
    pointsXZ: ReadonlyArray<readonly [number, number]>,
    y0: number,
    y1: number,
    colorHex: string | number,
  ): void {
    const n = pointsXZ.length;
    if (n < 3) return;
    this.tmpColor.set(colorHex);
    const { r, g, b } = this.tmpColor;

    let mx = 0;
    let mz = 0;
    for (let i = 0; i < n; i += 1) {
      mx += pointsXZ[i]![0];
      mz += pointsXZ[i]![1];
    }
    mx /= n;
    mz /= n;

    const topCenter = this.pushVertex(mx, y1, mz, 0, 1, 0, 0.5, 0.5, r, g, b);
    const topRing: number[] = [];
    for (let i = 0; i < n; i += 1) {
      const pt = pointsXZ[i]!;
      topRing.push(this.pushVertex(pt[0], y1, pt[1], 0, 1, 0, 0.5, 0.5, r, g, b));
    }
    for (let i = 0; i < n; i += 1) {
      const next = (i + 1) % n;
      const p0 = pointsXZ[i]!;
      const p1 = pointsXZ[next]!;
      const crossY = (p0[1] - mz) * (p1[0] - mx) - (p0[0] - mx) * (p1[1] - mz);
      if (crossY >= 0) {
        this.indices.push(topCenter, topRing[i]!, topRing[next]!);
      } else {
        this.indices.push(topCenter, topRing[next]!, topRing[i]!);
      }
    }

    for (let i = 0; i < n; i += 1) {
      const next = (i + 1) % n;
      const p0 = pointsXZ[i]!;
      const p1 = pointsXZ[next]!;
      const ex = p1[0] - p0[0];
      const ez = p1[1] - p0[1];
      const len = Math.hypot(ex, ez);
      if (len < 1e-6) continue;
      let nx = ez / len;
      let nz = -ex / len;
      const midX = (p0[0] + p1[0]) * 0.5 - mx;
      const midZ = (p0[1] + p1[1]) * 0.5 - mz;
      if (nx * midX + nz * midZ < 0) {
        nx = -nx;
        nz = -nz;
      }

      const i0 = this.pushVertex(p0[0], y1, p0[1], nx, 0, nz, 0, 1, r, g, b);
      const i1 = this.pushVertex(p1[0], y1, p1[1], nx, 0, nz, 1, 1, r, g, b);
      const i2 = this.pushVertex(p1[0], y0, p1[1], nx, 0, nz, 1, 0, r, g, b);
      const i3 = this.pushVertex(p0[0], y0, p0[1], nx, 0, nz, 0, 0, r, g, b);

      const e1x = p1[0] - p0[0];
      const e1z = p1[1] - p0[1];
      const e2y = y0 - y1;
      const cx = -e1z * e2y;
      const cz = e1x * e2y;
      const dot = cx * nx + cz * nz;
      if (dot >= 0) {
        this.indices.push(i0, i1, i2, i0, i2, i3);
      } else {
        this.indices.push(i0, i2, i1, i0, i3, i2);
      }
    }
  }

  addChamferedRect(
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    y0: number,
    y1: number,
    cNW: number,
    cNE: number,
    cSE: number,
    cSW: number,
    colorHex: string | number,
  ): void {
    const pts: Array<readonly [number, number]> = [];
    if (cNW > 1e-5) {
      pts.push([x0, z0 + cNW], [x0 + cNW, z0]);
    } else {
      pts.push([x0, z0]);
    }
    if (cNE > 1e-5) {
      pts.push([x1 - cNE, z0], [x1, z0 + cNE]);
    } else {
      pts.push([x1, z0]);
    }
    if (cSE > 1e-5) {
      pts.push([x1, z1 - cSE], [x1 - cSE, z1]);
    } else {
      pts.push([x1, z1]);
    }
    if (cSW > 1e-5) {
      pts.push([x0 + cSW, z1], [x0, z1 - cSW]);
    } else {
      pts.push([x0, z1]);
    }
    this.addPolygonPrism(pts, y0, y1, colorHex);
  }

  build(): THREE.BufferGeometry {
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

  get hasGeometry(): boolean {
    return this.indices.length > 0;
  }
}

interface ReadyMachineTarget {
  wx: number;
  wy: number;
  wz: number;
  readyAtTotalMinutes: number;
  itemId: string;
  placeableId: string;
}

function getReadyIndicatorColor(itemId: string): string {
  switch (itemId) {
    case 'copper_bar':
      return PALETTE.autumnOchre;
    case 'gold_bar':
    case 'golden_mayo':
    case 'artisan_cheese':
      return PALETTE.sunflowerGold;
    case 'woven_cloth':
      return PALETTE.blossomLight;
    case 'strawberry_jam':
      return PALETTE.mapleCrimson;
    case 'starlight_jam':
      return PALETTE.fireflyGlow;
    case 'artisan_pickles':
      return PALETTE.springGrassLight;
    default:
      return PALETTE.warmLantern;
  }
}

function buildPlanterFlowerColors(season: Season): readonly [string, string, string] {
  if (season === 'spring') {
    return [PALETTE.blossomPink, PALETTE.blossomLight, PALETTE.sunflowerGold];
  }
  if (season === 'summer') {
    return [PALETTE.sunflowerGold, PALETTE.waterShallow, PALETTE.blossomPink];
  }
  if (season === 'autumn') {
    return [PALETTE.mapleCrimson, PALETTE.autumnOchre, PALETTE.sunflowerGold];
  }
  return [PALETTE.iceBlue, PALETTE.snowHighlight, PALETTE.mapleCrimson];
}

function appendFurnaceGeometry(
  solid: PlaceableGeomBuilder,
  emissive: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
  active: boolean,
): void {
  solid.addBox(cx, by + PX * 2, cz, PX * 13, PX * 4, PX * 13, PALETTE.darkStone);
  solid.addBox(cx, by + PX * 6.5, cz, PX * 12, PX * 6, PX * 12, PALETTE.stone);
  solid.addBox(cx, by + PX * 10, cz, PX * 10, PX * 2, PX * 10, PALETTE.darkStone);
  solid.addBox(cx, by + PX * 12.5, cz - PX * 2, PX * 5, PX * 4, PX * 5, PALETTE.slate);
  solid.addBox(cx, by + PX * 14.5, cz - PX * 2, PX * 6, PX * 1, PX * 6, PALETTE.darkStone);
  solid.addBox(cx, by + PX * 4.5, cz + PX * 5.6, PX * 6.5, PX * 4.5, PX * 1.4, '#241c24');

  if (active) {
    emissive.addBox(cx, by + PX * 4.2, cz + PX * 5.8, PX * 4.5, PX * 3, PX * 1.2, PALETTE.hearthOrange);
    emissive.addBox(cx, by + PX * 3.8, cz + PX * 6.0, PX * 2.5, PX * 1.8, PX * 1.0, PALETTE.warmLantern);
  }
}

function appendSprinklerGeometry(
  solid: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
  quality: boolean,
): void {
  const metalMain = quality ? PALETTE.sunflowerGold : PALETTE.autumnOchre;
  const metalTrim = quality ? PALETTE.autumnOchre : PALETTE.slate;
  solid.addBox(cx, by + PX * 1.5, cz, PX * 7, PX * 3, PX * 7, PALETTE.warmBark);
  solid.addBox(cx, by + PX * 4.5, cz, PX * 4, PX * 4, PX * 4, metalTrim);
  solid.addBox(cx, by + PX * 7, cz, PX * 8, PX * 1.6, PX * 2, metalMain);
  solid.addBox(cx, by + PX * 7, cz, PX * 2, PX * 1.6, PX * 8, metalMain);
  if (quality) {
    solid.addBox(cx, by + PX * 7, cz, PX * 7.2, PX * 1.5, PX * 2, metalMain, {
      rotY: Math.PI * 0.25,
    });
    solid.addBox(cx, by + PX * 7, cz, PX * 7.2, PX * 1.5, PX * 2, metalMain, {
      rotY: -Math.PI * 0.25,
    });
    solid.addBox(cx, by + PX * 9, cz, PX * 3, PX * 2.5, PX * 3, PALETTE.iceBlue);
  } else {
    solid.addBox(cx, by + PX * 8.5, cz, PX * 2.8, PX * 2, PX * 2.8, PALETTE.waterShallow);
  }
}

function appendGlimmerSprinklerGeometry(
  solid: PlaceableGeomBuilder,
  emissive: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
): void {
  solid.addBox(cx, by + PX * 1.4, cz, PX * 9.0, PX * 2.8, PX * 9.0, PALETTE.darkStone);
  solid.addBox(cx, by + PX * 3.5, cz, PX * 6.5, PX * 1.8, PX * 6.5, PALETTE.autumnOchre);
  solid.addBox(cx, by + PX * 6.0, cz, PX * 4.4, PX * 4.2, PX * 4.4, PALETTE.sunflowerGold);
  solid.addBox(cx, by + PX * 7.6, cz, PX * 10.6, PX * 1.6, PX * 2.2, PALETTE.sunflowerGold);
  solid.addBox(cx, by + PX * 7.6, cz, PX * 2.2, PX * 1.6, PX * 10.6, PALETTE.sunflowerGold);
  solid.addBox(cx, by + PX * 7.6, cz, PX * 8.8, PX * 1.4, PX * 1.8, PALETTE.iceBlue, {
    rotY: Math.PI * 0.25,
  });
  solid.addBox(cx, by + PX * 7.6, cz, PX * 8.8, PX * 1.4, PX * 1.8, PALETTE.iceBlue, {
    rotY: -Math.PI * 0.25,
  });
  solid.addBox(cx, by + PX * 9.0, cz, PX * 4.6, PX * 1.2, PX * 4.6, PALETTE.autumnOchre);
  solid.addBox(cx, by + PX * 11.2, cz, PX * 3.4, PX * 3.4, PX * 3.4, PALETTE.waterShallow);
  emissive.addBox(cx, by + PX * 11.4, cz, PX * 2.2, PX * 2.6, PX * 2.2, PALETTE.fireflyGlow);
}

function appendAutoCollectorGeometry(
  solid: PlaceableGeomBuilder,
  emissive: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
  hasItems: boolean,
): void {
  solid.addBox(cx, by + PX * 4.4, cz, PX * 13.0, PX * 8.8, PX * 10.6, PALETTE.warmCedar);
  solid.addBox(cx, by + PX * 1.4, cz, PX * 13.6, PX * 1.6, PX * 11.2, PALETTE.sunflowerGold);
  solid.addBox(cx, by + PX * 8.4, cz, PX * 13.6, PX * 1.4, PX * 11.2, PALETTE.sunflowerGold);
  solid.addBox(cx - PX * 5.2, by + PX * 5.2, cz, PX * 1.6, PX * 9.6, PX * 11.4, PALETTE.warmBark);
  solid.addBox(cx + PX * 5.2, by + PX * 5.2, cz, PX * 1.6, PX * 9.6, PX * 11.4, PALETTE.warmBark);
  solid.addBox(cx, by + PX * 10.2, cz, PX * 6.0, PX * 2.2, PX * 6.0, PALETTE.autumnOchre);
  solid.addBox(cx, by + PX * 12.2, cz, PX * 9.4, PX * 2.0, PX * 9.4, PALETTE.roofTerracotta);
  solid.addBox(cx, by + PX * 12.8, cz, PX * 6.8, PX * 1.2, PX * 6.8, PALETTE.darkStone);
  solid.addBox(cx, by + PX * 5.8, cz + PX * 5.4, PX * 2.8, PX * 2.6, PX * 1.2, PALETTE.slate);
  if (hasItems) {
    emissive.addBox(cx, by + PX * 6.0, cz + PX * 5.9, PX * 1.6, PX * 1.4, PX * 0.8, PALETTE.fireflyGlow);
  } else {
    solid.addBox(cx, by + PX * 6.0, cz + PX * 5.9, PX * 1.6, PX * 1.4, PX * 0.8, PALETTE.stone);
  }
}

function appendWinterBrazierGeometry(
  solid: PlaceableGeomBuilder,
  emissive: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
): void {
  solid.addBox(cx, by + PX * 1.5, cz, PX * 11.5, PX * 3.0, PX * 11.5, PALETTE.darkStone);
  solid.addBox(cx, by + PX * 4.2, cz, PX * 7.8, PX * 2.8, PX * 7.8, PALETTE.slate);
  solid.addBox(cx, by + PX * 7.2, cz, PX * 13.0, PX * 3.4, PX * 13.0, PALETTE.darkStone);
  solid.addBox(cx, by + PX * 9.2, cz, PX * 13.8, PX * 1.4, PX * 13.8, PALETTE.stone);
  solid.addBox(cx - PX * 5.5, by + PX * 8.4, cz - PX * 5.5, PX * 2.2, PX * 3.2, PX * 2.2, PALETTE.sunflowerGold);
  solid.addBox(cx + PX * 5.5, by + PX * 8.4, cz - PX * 5.5, PX * 2.2, PX * 3.2, PX * 2.2, PALETTE.sunflowerGold);
  solid.addBox(cx - PX * 5.5, by + PX * 8.4, cz + PX * 5.5, PX * 2.2, PX * 3.2, PX * 2.2, PALETTE.sunflowerGold);
  solid.addBox(cx + PX * 5.5, by + PX * 8.4, cz + PX * 5.5, PX * 2.2, PX * 3.2, PX * 2.2, PALETTE.sunflowerGold);
  solid.addBox(cx, by + PX * 7.4, cz + PX * 6.5, PX * 8.0, PX * 2.0, PX * 1.0, PALETTE.darkStone);
  emissive.addBox(cx, by + PX * 9.4, cz, PX * 9.2, PX * 2.0, PX * 9.2, PALETTE.hearthOrange);
  emissive.addBox(cx, by + PX * 11.6, cz, PX * 5.4, PX * 3.6, PX * 5.4, PALETTE.warmLantern);
  emissive.addBox(cx, by + PX * 14.0, cz, PX * 2.8, PX * 2.6, PX * 2.8, PALETTE.sunflowerGold);
}

function appendPreserveJarGeometry(
  solid: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
  active: boolean,
): void {
  solid.addBox(cx, by + PX * 1.2, cz, PX * 10, PX * 2.4, PX * 10, PALETTE.warmBark);
  solid.addBox(cx, by + PX * 6, cz, PX * 10.5, PX * 8, PX * 10.5, PALETTE.warmCedar);
  solid.addBox(cx, by + PX * 4, cz, PX * 11, PX * 1.2, PX * 11, PALETTE.slate);
  solid.addBox(cx, by + PX * 8.5, cz, PX * 11, PX * 1.2, PX * 11, PALETTE.slate);
  solid.addBox(
    cx,
    by + PX * 11,
    cz,
    PX * 9.5,
    PX * 2,
    PX * 9.5,
    active ? PALETTE.blossomPink : PALETTE.creamPlaster,
  );
  solid.addBox(cx, by + PX * 12.5, cz, PX * 4, PX * 1.4, PX * 4, PALETTE.roofTerracotta);
}

function appendMayoMakerGeometry(
  solid: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
  active: boolean,
): void {
  solid.addBox(cx, by + PX * 1.5, cz, PX * 9.5, PX * 3, PX * 9.5, PALETTE.warmBark);
  solid.addBox(cx, by + PX * 6, cz, PX * 8.5, PX * 7, PX * 8.5, PALETTE.creamPlaster);
  solid.addBox(cx, by + PX * 5.2, cz, PX * 9.2, PX * 1.2, PX * 9.2, PALETTE.autumnOchre);
  solid.addBox(
    cx,
    by + PX * 10.5,
    cz,
    PX * 9,
    PX * 2.2,
    PX * 9,
    active ? PALETTE.sunflowerGold : PALETTE.warmCedar,
  );
  solid.addBox(cx + PX * 5, by + PX * 9.5, cz, PX * 2.5, PX * 1.2, PX * 1.2, PALETTE.slate);
  solid.addBox(cx + PX * 5.8, by + PX * 11.2, cz, PX * 1.2, PX * 3, PX * 1.2, PALETTE.warmBark);
  solid.addBox(cx, by + PX * 4.5, cz + PX * 4.6, PX * 2, PX * 1.6, PX * 1.5, PALETTE.sunflowerGold);
}

function appendCheesePressGeometry(
  solid: PlaceableGeomBuilder,
  emissive: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
  active: boolean,
): void {
  solid.addBox(cx, by + PX * 1.5, cz, PX * 11, PX * 3, PX * 10, PALETTE.warmBark);
  solid.addBox(cx - PX * 4.2, by + PX * 7.5, cz, PX * 1.8, PX * 10, PX * 2.2, PALETTE.warmCedar);
  solid.addBox(cx + PX * 4.2, by + PX * 7.5, cz, PX * 1.8, PX * 10, PX * 2.2, PALETTE.warmCedar);
  solid.addBox(cx, by + PX * 12.2, cz, PX * 10.6, PX * 1.8, PX * 2.6, PALETTE.warmBark);
  solid.addBox(cx, by + PX * 13.8, cz, PX * 2.2, PX * 3.2, PX * 2.2, PALETTE.slate);
  solid.addBox(cx, by + PX * 15.2, cz, PX * 6.8, PX * 1.2, PX * 1.2, PALETTE.darkStone);
  solid.addBox(cx, by + PX * 7.2, cz, PX * 7.6, PX * 1.4, PX * 7.4, PALETTE.warmCedar);
  solid.addBox(
    cx,
    by + PX * 4.8,
    cz,
    PX * 6.8,
    PX * 3.6,
    PX * 6.8,
    active ? PALETTE.warmLantern : PALETTE.sunflowerGold,
  );
  if (active) {
    emissive.addBox(cx, by + PX * 4.8, cz + PX * 3.5, PX * 4.2, PX * 1.8, PX * 0.8, PALETTE.warmLantern);
  }
}

function appendLoomGeometry(
  solid: PlaceableGeomBuilder,
  emissive: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
  active: boolean,
): void {
  solid.addBox(cx, by + PX * 1.2, cz, PX * 12, PX * 2.4, PX * 10, PALETTE.warmBark);
  solid.addBox(cx - PX * 4.8, by + PX * 8, cz, PX * 1.8, PX * 13, PX * 2.4, PALETTE.warmCedar);
  solid.addBox(cx + PX * 4.8, by + PX * 8, cz, PX * 1.8, PX * 13, PX * 2.4, PALETTE.warmCedar);
  solid.addBox(cx, by + PX * 14, cz, PX * 11.6, PX * 2, PX * 2.6, PALETTE.warmBark);
  solid.addBox(cx, by + PX * 10.6, cz, PX * 8.4, PX * 1.4, PX * 1.4, PALETTE.warmCedar);
  solid.addBox(
    cx,
    by + PX * 6.8,
    cz + PX * 0.4,
    PX * 7.8,
    PX * 6.4,
    PX * 1.0,
    active ? PALETTE.blossomPink : PALETTE.creamPlaster,
  );
  solid.addBox(
    cx + (active ? PX * 2.0 : 0),
    by + PX * 7.2,
    cz + PX * 1.6,
    PX * 4.6,
    PX * 1.4,
    PX * 1.6,
    PALETTE.roofTerracotta,
  );
  if (active) {
    emissive.addBox(cx, by + PX * 7.2, cz + PX * 2.2, PX * 3.2, PX * 1.0, PX * 0.8, PALETTE.warmLantern);
  }
}

function appendLanternGeometry(
  solid: PlaceableGeomBuilder,
  emissive: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
): void {
  solid.addBox(cx, by + PX * 1.5, cz, PX * 4.5, PX * 3, PX * 4.5, PALETTE.stone);
  solid.addBox(cx, by + PX * 12, cz, PX * 3, PX * 19, PX * 3, PALETTE.warmBark);
  solid.addBox(cx + PX * 2, by + PX * 21.5, cz, PX * 6, PX * 2, PX * 2, PALETTE.warmCedar);
  solid.addBox(cx + PX * 4, by + PX * 20, cz, PX * 5, PX * 1.6, PX * 5, PALETTE.slate);
  solid.addBox(cx + PX * 4, by + PX * 15.2, cz, PX * 4.5, PX * 1.2, PX * 4.5, PALETTE.slate);
  emissive.addBox(cx + PX * 4, by + PX * 17.5, cz, PX * 3.8, PX * 3.8, PX * 3.8, PALETTE.warmLantern);
}

function appendFireflyJarGeometry(
  solid: PlaceableGeomBuilder,
  emissive: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
): void {
  solid.addBox(cx, by + PX * 1.2, cz, PX * 6.6, PX * 2.4, PX * 6.6, PALETTE.warmCedar);
  solid.addBox(cx, by + PX * 2.7, cz, PX * 5.8, PX * 1.0, PX * 5.8, PALETTE.stone);
  solid.addBox(cx, by + PX * 3.5, cz, PX * 5.4, PX * 0.9, PX * 5.4, PALETTE.iceBlue);
  solid.addBox(cx - PX * 2.2, by + PX * 6.9, cz - PX * 2.2, PX * 1.1, PX * 6.0, PX * 1.1, PALETTE.iceBlue);
  solid.addBox(cx + PX * 2.2, by + PX * 6.9, cz - PX * 2.2, PX * 1.1, PX * 6.0, PX * 1.1, PALETTE.iceBlue);
  solid.addBox(cx - PX * 2.2, by + PX * 6.9, cz + PX * 2.2, PX * 1.1, PX * 6.0, PX * 1.1, PALETTE.iceBlue);
  solid.addBox(cx + PX * 2.2, by + PX * 6.9, cz + PX * 2.2, PX * 1.1, PX * 6.0, PX * 1.1, PALETTE.iceBlue);
  solid.addBox(cx, by + PX * 10.2, cz, PX * 4.8, PX * 1.1, PX * 4.8, PALETTE.snowHighlight);
  solid.addBox(cx, by + PX * 11.5, cz, PX * 3.6, PX * 1.7, PX * 3.6, PALETTE.warmCedar);
  solid.addBox(cx, by + PX * 12.6, cz, PX * 3.8, PX * 0.7, PX * 3.8, PALETTE.warmBark);
  emissive.addBox(cx, by + PX * 6.6, cz, PX * 3.3, PX * 4.8, PX * 3.3, '#ffd978');
  emissive.addBox(cx + PX * 0.7, by + PX * 7.8, cz - PX * 0.4, PX * 1.5, PX * 1.5, PX * 1.5, PALETTE.fireflyGlow);
  emissive.addBox(cx - PX * 0.7, by + PX * 5.5, cz + PX * 0.5, PX * 1.5, PX * 1.5, PX * 1.5, PALETTE.fireflyGlow);
}

function appendFenceGeometry(
  solid: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
  mask: number,
): void {
  solid.addBox(cx, by + PX * 7, cz, PX * 4, PX * 14, PX * 4, PALETTE.warmCedar);
  solid.addBox(cx, by + PX * 14.3, cz, PX * 4.4, PX * 1.2, PX * 4.4, PALETTE.warmBark);

  if ((mask & 1) !== 0) {
    solid.addBox(cx, by + PX * 10.5, cz - PX * 4, PX * 2, PX * 2, PX * 8, PALETTE.warmCedar);
    solid.addBox(cx, by + PX * 5.5, cz - PX * 4, PX * 2, PX * 2, PX * 8, PALETTE.warmCedar);
  }
  if ((mask & 2) !== 0) {
    solid.addBox(cx + PX * 4, by + PX * 10.5, cz, PX * 8, PX * 2, PX * 2, PALETTE.warmCedar);
    solid.addBox(cx + PX * 4, by + PX * 5.5, cz, PX * 8, PX * 2, PX * 2, PALETTE.warmCedar);
  }
  if ((mask & 4) !== 0) {
    solid.addBox(cx, by + PX * 10.5, cz + PX * 4, PX * 2, PX * 2, PX * 8, PALETTE.warmCedar);
    solid.addBox(cx, by + PX * 5.5, cz + PX * 4, PX * 2, PX * 2, PX * 8, PALETTE.warmCedar);
  }
  if ((mask & 8) !== 0) {
    solid.addBox(cx - PX * 4, by + PX * 10.5, cz, PX * 8, PX * 2, PX * 2, PALETTE.warmCedar);
    solid.addBox(cx - PX * 4, by + PX * 5.5, cz, PX * 8, PX * 2, PX * 2, PALETTE.warmCedar);
  }
}

interface PathCornerConfig {
  readonly sx: -1 | 1;
  readonly sz: -1 | 1;
  readonly hasA: boolean;
  readonly hasB: boolean;
  readonly hasDiag: boolean;
}

function appendStonePathGeometry(
  foliagePath: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
  mask: number,
): void {
  const hasN = (mask & PATH_DIR.N) !== 0;
  const hasE = (mask & PATH_DIR.E) !== 0;
  const hasS = (mask & PATH_DIR.S) !== 0;
  const hasW = (mask & PATH_DIR.W) !== 0;
  const hasNE = (mask & PATH_DIR.NE) !== 0;
  const hasSE = (mask & PATH_DIR.SE) !== 0;
  const hasSW = (mask & PATH_DIR.SW) !== 0;
  const hasNW = (mask & PATH_DIR.NW) !== 0;

  const tx = Math.floor(cx);
  const tz = Math.floor(cz);
  const seed = ((tx * 73856093) ^ (tz * 19349663)) >>> 0;
  const jitter = (shift: number): number => (((seed >> shift) & 7) - 3.5) * (PX * 0.12);

  const bedX0 = cx - PX * (hasW ? 8.0 : 6.8);
  const bedX1 = cx + PX * (hasE ? 8.0 : 6.8);
  const bedZ0 = cz - PX * (hasN ? 8.0 : 6.8);
  const bedZ1 = cz + PX * (hasS ? 8.0 : 6.8);

  const cNW = !hasN && !hasW ? PX * 2.8 : 0;
  const cNE = !hasN && !hasE ? PX * 2.8 : 0;
  const cSE = !hasS && !hasE ? PX * 2.8 : 0;
  const cSW = !hasS && !hasW ? PX * 2.8 : 0;

  foliagePath.addChamferedRect(
    bedX0,
    bedX1,
    bedZ0,
    bedZ1,
    by,
    by + PX * 0.44,
    cNW,
    cNE,
    cSE,
    cSW,
    '#4c505b',
  );

  const corners: readonly PathCornerConfig[] = [
    { sx: 1, sz: -1, hasA: hasN, hasB: hasE, hasDiag: hasNE },
    { sx: 1, sz: 1, hasA: hasS, hasB: hasE, hasDiag: hasSE },
    { sx: -1, sz: 1, hasA: hasS, hasB: hasW, hasDiag: hasSW },
    { sx: -1, sz: -1, hasA: hasN, hasB: hasW, hasDiag: hasNW },
  ];

  for (const c of corners) {
    if (!c.hasA || !c.hasB) continue;
    if (c.hasDiag) {
      const fx0 = c.sx > 0 ? cx + PX * 5.2 : cx - PX * 8.0;
      const fx1 = c.sx > 0 ? cx + PX * 8.0 : cx - PX * 5.2;
      const fz0 = c.sz > 0 ? cz + PX * 5.2 : cz - PX * 8.0;
      const fz1 = c.sz > 0 ? cz + PX * 8.0 : cz - PX * 5.2;
      foliagePath.addChamferedRect(fx0, fx1, fz0, fz1, by, by + PX * 0.46, 0, 0, 0, 0, '#4c505b');
      foliagePath.addChamferedRect(
        cx + c.sx * PX * 6.4 - PX * 1.5,
        cx + c.sx * PX * 6.4 + PX * 1.5,
        cz + c.sz * PX * 6.4 - PX * 1.5,
        cz + c.sz * PX * 6.4 + PX * 1.5,
        by + PX * 0.4,
        by + PX * 0.94,
        PX * 0.7,
        PX * 0.7,
        PX * 0.7,
        PX * 0.7,
        '#9598a0',
      );
    } else {
      foliagePath.addPolygonPrism(
        [
          [cx + c.sx * PX * 4.8, cz + c.sz * PX * 4.8],
          [cx + c.sx * PX * 8.0, cz + c.sz * PX * 5.2],
          [cx + c.sx * PX * 7.4, cz + c.sz * PX * 7.4],
          [cx + c.sx * PX * 5.2, cz + c.sz * PX * 8.0],
        ],
        by,
        by + PX * 0.45,
        '#4c505b',
      );
      foliagePath.addChamferedRect(
        cx + c.sx * PX * 5.6 - PX * 1.65,
        cx + c.sx * PX * 5.6 + PX * 1.65,
        cz + c.sz * PX * 5.6 - PX * 1.65,
        cz + c.sz * PX * 5.6 + PX * 1.65,
        by + PX * 0.4,
        by + PX * 0.92,
        PX * 0.85,
        PX * 0.85,
        PX * 0.85,
        PX * 0.85,
        '#9b9ea4',
      );
    }
  }

  const addCobble = (
    ox: number,
    oz: number,
    hw: number,
    hd: number,
    hPx: number,
    color: string,
    chamferScale = 0.9,
  ) => {
    const ch = PX * chamferScale;
    foliagePath.addChamferedRect(
      cx + ox - hw,
      cx + ox + hw,
      cz + oz - hd,
      cz + oz + hd,
      by + PX * 0.4,
      by + PX * hPx,
      ch,
      ch,
      ch,
      ch,
      color,
    );
  };

  const nwInset = !hasN && !hasW ? PX * 0.9 : 0;
  const neInset = !hasN && !hasE ? PX * 0.9 : 0;
  const seInset = !hasS && !hasE ? PX * 0.9 : 0;
  const swInset = !hasS && !hasW ? PX * 0.9 : 0;

  addCobble(
    -PX * 2.5 + nwInset * 0.5 + jitter(0),
    -PX * 2.4 + nwInset * 0.5 + jitter(3),
    PX * 2.6 - nwInset * 0.35,
    PX * 2.4 - nwInset * 0.35,
    0.98,
    '#b2aca0',
  );
  addCobble(
    PX * 2.6 - neInset * 0.5 + jitter(6),
    -PX * 2.2 + neInset * 0.5 + jitter(9),
    PX * 2.4 - neInset * 0.35,
    PX * 2.5 - neInset * 0.35,
    0.94,
    PALETTE.stone,
  );
  addCobble(
    -PX * 2.8 + swInset * 0.5 + jitter(12),
    PX * 2.4 - swInset * 0.5 + jitter(15),
    PX * 2.3 - swInset * 0.35,
    PX * 2.3 - swInset * 0.35,
    0.92,
    '#7d808a',
  );
  addCobble(
    PX * 2.4 - seInset * 0.5 + jitter(18),
    PX * 2.6 - seInset * 0.5 + jitter(21),
    PX * 2.5 - seInset * 0.35,
    PX * 2.3 - seInset * 0.35,
    0.97,
    '#9d9fa4',
  );
  addCobble(jitter(24) * 0.6, jitter(27) * 0.6, PX * 1.9, PX * 1.7, 1.0, '#c2bcb0', 0.8);

  if (hasN) {
    addCobble(-PX * 2.5, -PX * 6.4, PX * 2.1, PX * 1.6, 0.94, '#989a9e', 0.75);
    addCobble(PX * 2.4, -PX * 6.3, PX * 2.0, PX * 1.7, 0.92, PALETTE.stone, 0.75);
  } else {
    addCobble(-PX * 3.1, -PX * 6.5, PX * 0.85, PX * 0.75, 0.78, PALETTE.darkStone, 0.35);
    addCobble(PX * 2.8, -PX * 6.6, PX * 0.75, PX * 0.65, 0.76, '#7a8078', 0.35);
  }
  if (hasS) {
    addCobble(-PX * 2.3, PX * 6.4, PX * 2.1, PX * 1.6, 0.94, PALETTE.stone, 0.75);
    addCobble(PX * 2.6, PX * 6.3, PX * 2.0, PX * 1.7, 0.92, '#a7a298', 0.75);
  } else {
    addCobble(-PX * 2.7, PX * 6.6, PX * 0.8, PX * 0.7, 0.78, '#7a8078', 0.35);
    addCobble(PX * 3.2, PX * 6.4, PX * 0.85, PX * 0.75, 0.76, PALETTE.darkStone, 0.35);
  }
  if (hasW) {
    addCobble(-PX * 6.4, -PX * 2.2, PX * 1.6, PX * 2.0, 0.94, '#9c9ea4', 0.75);
    addCobble(-PX * 6.3, PX * 2.4, PX * 1.7, PX * 2.0, 0.92, PALETTE.stone, 0.75);
  } else {
    addCobble(-PX * 6.6, -PX * 2.4, PX * 0.7, PX * 0.8, 0.78, PALETTE.darkStone, 0.35);
    addCobble(-PX * 6.5, PX * 2.6, PX * 0.75, PX * 0.85, 0.76, '#7a8078', 0.35);
  }
  if (hasE) {
    addCobble(PX * 6.4, -PX * 2.4, PX * 1.6, PX * 2.0, 0.94, PALETTE.stone, 0.75);
    addCobble(PX * 6.3, PX * 2.3, PX * 1.7, PX * 2.0, 0.92, '#a8a49b', 0.75);
  } else {
    addCobble(PX * 6.5, -PX * 2.1, PX * 0.75, PX * 0.8, 0.78, '#7a8078', 0.35);
    addCobble(PX * 6.6, PX * 2.7, PX * 0.7, PX * 0.75, 0.76, PALETTE.darkStone, 0.35);
  }
}

function appendBeveledPlank(
  foliagePath: PlaceableGeomBuilder,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  by: number,
  cNW: number,
  cNE: number,
  cSE: number,
  cSW: number,
  topColor: string,
): void {
  foliagePath.addChamferedRect(
    x0,
    x1,
    z0,
    z1,
    by + PX * 0.4,
    by + PX * 0.76,
    cNW,
    cNE,
    cSE,
    cSW,
    PALETTE.warmBark,
  );
  const inset = PX * 0.25;
  foliagePath.addChamferedRect(
    x0 + inset,
    x1 - inset,
    z0 + inset,
    z1 - inset,
    by + PX * 0.74,
    by + PX * 0.98,
    Math.max(0, cNW - inset),
    Math.max(0, cNE - inset),
    Math.max(0, cSE - inset),
    Math.max(0, cSW - inset),
    topColor,
  );
}

function appendWoodPathGeometry(
  foliagePath: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
  mask: number,
): void {
  const hasN = (mask & PATH_DIR.N) !== 0;
  const hasE = (mask & PATH_DIR.E) !== 0;
  const hasS = (mask & PATH_DIR.S) !== 0;
  const hasW = (mask & PATH_DIR.W) !== 0;
  const hasNE = (mask & PATH_DIR.NE) !== 0;
  const hasSE = (mask & PATH_DIR.SE) !== 0;
  const hasSW = (mask & PATH_DIR.SW) !== 0;
  const hasNW = (mask & PATH_DIR.NW) !== 0;

  const hasHoriz = hasE || hasW;
  const hasVert = hasN || hasS;
  const horizontalOnly = hasHoriz && !hasVert;

  if (horizontalOnly) {
    const sx0 = cx - PX * (hasW ? 8.0 : 6.6);
    const sx1 = cx + PX * (hasE ? 8.0 : 6.6);
    foliagePath.addChamferedRect(sx0, sx1, cz - PX * 5.1, cz - PX * 3.4, by, by + PX * 0.42, 0, 0, 0, 0, PALETTE.warmBark);
    foliagePath.addChamferedRect(sx0, sx1, cz + PX * 3.4, cz + PX * 5.1, by, by + PX * 0.42, 0, 0, 0, 0, PALETTE.warmBark);
  } else {
    const sz0 = cz - PX * (hasN ? 8.0 : 6.6);
    const sz1 = cz + PX * (hasS ? 8.0 : 6.6);
    foliagePath.addChamferedRect(cx - PX * 5.1, cx - PX * 3.4, sz0, sz1, by, by + PX * 0.42, 0, 0, 0, 0, PALETTE.warmBark);
    foliagePath.addChamferedRect(cx + PX * 3.4, cx + PX * 5.1, sz0, sz1, by, by + PX * 0.42, 0, 0, 0, 0, PALETTE.warmBark);
    if (hasW) {
      foliagePath.addChamferedRect(cx - PX * 8.0, cx - PX * 4.5, cz - PX * 5.1, cz - PX * 3.4, by, by + PX * 0.42, 0, 0, 0, 0, PALETTE.warmBark);
      foliagePath.addChamferedRect(cx - PX * 8.0, cx - PX * 4.5, cz + PX * 3.4, cz + PX * 5.1, by, by + PX * 0.42, 0, 0, 0, 0, PALETTE.warmBark);
    }
    if (hasE) {
      foliagePath.addChamferedRect(cx + PX * 4.5, cx + PX * 8.0, cz - PX * 5.1, cz - PX * 3.4, by, by + PX * 0.42, 0, 0, 0, 0, PALETTE.warmBark);
      foliagePath.addChamferedRect(cx + PX * 4.5, cx + PX * 8.0, cz + PX * 3.4, cz + PX * 5.1, by, by + PX * 0.42, 0, 0, 0, 0, PALETTE.warmBark);
    }
  }

  const outerChamfer = PX * 2.2;

  if (horizontalOnly) {
    for (let i = -2; i <= 2; i += 1) {
      const x0 = cx + i * PX * 2.8 - PX * 1.15;
      const x1 = cx + i * PX * 2.8 + PX * 1.15;
      const shade = i % 2 === 0 ? PALETTE.warmCedar : '#bf8450';
      const nw = i === -2 && !hasW ? outerChamfer : 0;
      const sw = i === -2 && !hasW ? outerChamfer : 0;
      const ne = i === 2 && !hasE ? outerChamfer : 0;
      const se = i === 2 && !hasE ? outerChamfer : 0;
      appendBeveledPlank(foliagePath, x0, x1, cz - PX * 6.8, cz + PX * 6.8, by, nw, ne, se, sw, shade);
    }
    if (hasW) {
      appendBeveledPlank(foliagePath, cx - PX * 8.0, cx - PX * 6.5, cz - PX * 6.6, cz + PX * 6.6, by, 0, 0, 0, 0, PALETTE.warmCedar);
    }
    if (hasE) {
      appendBeveledPlank(foliagePath, cx + PX * 6.5, cx + PX * 8.0, cz - PX * 6.6, cz + PX * 6.6, by, 0, 0, 0, 0, PALETTE.warmCedar);
    }
    return;
  }

  if (!hasHoriz) {
    for (let i = -2; i <= 2; i += 1) {
      const z0 = cz + i * PX * 2.8 - PX * 1.15;
      const z1 = cz + i * PX * 2.8 + PX * 1.15;
      const shade = i % 2 === 0 ? PALETTE.warmCedar : '#bf8450';
      const nw = i === -2 && !hasN ? outerChamfer : 0;
      const ne = i === -2 && !hasN ? outerChamfer : 0;
      const sw = i === 2 && !hasS ? outerChamfer : 0;
      const se = i === 2 && !hasS ? outerChamfer : 0;
      appendBeveledPlank(foliagePath, cx - PX * 6.8, cx + PX * 6.8, z0, z1, by, nw, ne, se, sw, shade);
    }
    if (hasN) {
      appendBeveledPlank(foliagePath, cx - PX * 6.6, cx + PX * 6.6, cz - PX * 8.0, cz - PX * 6.5, by, 0, 0, 0, 0, PALETTE.warmCedar);
    }
    if (hasS) {
      appendBeveledPlank(foliagePath, cx - PX * 6.6, cx + PX * 6.6, cz + PX * 6.5, cz + PX * 8.0, by, 0, 0, 0, 0, PALETTE.warmCedar);
    }
    return;
  }

  const cNW = !hasN && !hasW ? outerChamfer : 0;
  const cNE = !hasN && !hasE ? outerChamfer : 0;
  const cSE = !hasS && !hasE ? outerChamfer : 0;
  const cSW = !hasS && !hasW ? outerChamfer : 0;
  appendBeveledPlank(
    foliagePath,
    cx - PX * 6.8,
    cx + PX * 6.8,
    cz - PX * 6.8,
    cz + PX * 6.8,
    by,
    cNW,
    cNE,
    cSE,
    cSW,
    '#bf8450',
  );
  appendBeveledPlank(
    foliagePath,
    cx - PX * 4.4,
    cx + PX * 4.4,
    cz - PX * 4.4,
    cz + PX * 4.4,
    by + PX * 0.04,
    PX * 1.2,
    PX * 1.2,
    PX * 1.2,
    PX * 1.2,
    PALETTE.warmCedar,
  );

  if (hasN) {
    appendBeveledPlank(foliagePath, cx - PX * 6.6, cx + PX * 6.6, cz - PX * 8.0, cz - PX * 5.8, by, 0, 0, 0, 0, PALETTE.warmCedar);
  }
  if (hasS) {
    appendBeveledPlank(foliagePath, cx - PX * 6.6, cx + PX * 6.6, cz + PX * 5.8, cz + PX * 8.0, by, 0, 0, 0, 0, PALETTE.warmCedar);
  }
  if (hasW) {
    appendBeveledPlank(foliagePath, cx - PX * 8.0, cx - PX * 5.8, cz - PX * 6.6, cz + PX * 6.6, by, 0, 0, 0, 0, PALETTE.warmCedar);
  }
  if (hasE) {
    appendBeveledPlank(foliagePath, cx + PX * 5.8, cx + PX * 8.0, cz - PX * 6.6, cz + PX * 6.6, by, 0, 0, 0, 0, PALETTE.warmCedar);
  }

  const corners: readonly PathCornerConfig[] = [
    { sx: 1, sz: -1, hasA: hasN, hasB: hasE, hasDiag: hasNE },
    { sx: 1, sz: 1, hasA: hasS, hasB: hasE, hasDiag: hasSE },
    { sx: -1, sz: 1, hasA: hasS, hasB: hasW, hasDiag: hasSW },
    { sx: -1, sz: -1, hasA: hasN, hasB: hasW, hasDiag: hasNW },
  ];
  for (const c of corners) {
    if (!c.hasA || !c.hasB) continue;
    if (c.hasDiag) {
      const fx0 = c.sx > 0 ? cx + PX * 5.6 : cx - PX * 8.0;
      const fx1 = c.sx > 0 ? cx + PX * 8.0 : cx - PX * 5.6;
      const fz0 = c.sz > 0 ? cz + PX * 5.6 : cz - PX * 8.0;
      const fz1 = c.sz > 0 ? cz + PX * 8.0 : cz - PX * 5.6;
      appendBeveledPlank(foliagePath, fx0, fx1, fz0, fz1, by, 0, 0, 0, 0, '#bf8450');
    } else {
      foliagePath.addPolygonPrism(
        [
          [cx + c.sx * PX * 5.2, cz + c.sz * PX * 5.2],
          [cx + c.sx * PX * 8.0, cz + c.sz * PX * 5.4],
          [cx + c.sx * PX * 7.6, cz + c.sz * PX * 7.6],
          [cx + c.sx * PX * 5.4, cz + c.sz * PX * 8.0],
        ],
        by + PX * 0.4,
        by + PX * 0.94,
        '#c48a56',
      );
    }
  }
}

function appendPathGeometry(
  foliagePath: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
  id: 'path_stone' | 'path_wood',
  mask: number,
): void {
  if (id === 'path_stone') {
    appendStonePathGeometry(foliagePath, cx, by, cz, mask);
    return;
  }
  appendWoodPathGeometry(foliagePath, cx, by, cz, mask);
}

function appendChestGeometry(
  solid: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
  colorTag?: string,
): void {
  const accentColor = resolveChestColorHex(colorTag);
  solid.addBox(cx, by + PX * 4, cz, PX * 13, PX * 8, PX * 10, PALETTE.warmCedar);
  solid.addBox(cx, by + PX * 9.5, cz, PX * 13.5, PX * 3.5, PX * 10.6, accentColor);
  solid.addBox(cx - PX * 5.2, by + PX * 6, cz, PX * 1.5, PX * 10, PX * 11, PALETTE.warmBark);
  solid.addBox(cx + PX * 5.2, by + PX * 6, cz, PX * 1.5, PX * 10, PX * 11, PALETTE.warmBark);
  solid.addBox(cx, by + PX * 7.8, cz + PX * 5.2, PX * 2.4, PX * 2.4, PX * 1.2, PALETTE.sunflowerGold);
}

function appendPlanterGeometry(
  solid: PlaceableGeomBuilder,
  foliagePath: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
  season: Season,
): void {
  solid.addBox(cx, by + PX * 3.5, cz, PX * 14, PX * 7, PX * 12, PALETTE.warmCedar);
  solid.addBox(cx, by + PX * 6.5, cz, PX * 14.5, PX * 1.4, PX * 12.5, PALETTE.warmBark);
  solid.addBox(cx, by + PX * 6.8, cz, PX * 12, PX * 1.2, PX * 10, PALETTE.wetTilled);

  const [c1, c2, c3] = buildPlanterFlowerColors(season);
  const leafColor = season === 'winter' ? PALETTE.winterPine : PALETTE.springGrassMid;
  const leafLight = season === 'winter' ? PALETTE.snowHighlight : PALETTE.springGrassLight;

  foliagePath.addBox(cx, by + PX * 8.5, cz, PX * 10.5, PX * 3.2, PX * 8, leafColor, {
    windBaseY: by + PX * 7,
    windGain: 1.4,
  });
  foliagePath.addBox(cx - PX * 2.5, by + PX * 9.5, cz, PX * 4, PX * 2.8, PX * 4.5, leafLight, {
    windBaseY: by + PX * 7,
    windGain: 1.4,
  });
  foliagePath.addBox(cx - PX * 3.5, by + PX * 11, cz + PX * 1.2, PX * 2.4, PX * 2.2, PX * 2.4, c1, {
    windBaseY: by + PX * 7,
    windGain: 1.8,
  });
  foliagePath.addBox(cx + PX * 0.2, by + PX * 11.4, cz - PX * 1.4, PX * 2.4, PX * 2.2, PX * 2.4, c2, {
    windBaseY: by + PX * 7,
    windGain: 1.8,
  });
  foliagePath.addBox(cx + PX * 3.6, by + PX * 10.8, cz + PX * 1.0, PX * 2.4, PX * 2.2, PX * 2.4, c3, {
    windBaseY: by + PX * 7,
    windGain: 1.8,
  });
}

function appendScarecrowGeometry(
  solid: PlaceableGeomBuilder,
  cx: number,
  by: number,
  cz: number,
): void {
  solid.addBox(cx, by + PX * 8, cz, PX * 2.2, PX * 16, PX * 2.2, PALETTE.warmBark);
  solid.addBox(cx, by + PX * 13, cz, PX * 14, PX * 2, PX * 2, PALETTE.warmCedar);
  solid.addBox(cx, by + PX * 11.5, cz, PX * 6.5, PX * 6.5, PX * 4.5, PALETTE.roofTerracotta);
  solid.addBox(cx - PX * 5, by + PX * 13, cz, PX * 3.5, PX * 2.4, PX * 2.4, PALETTE.sand);
  solid.addBox(cx + PX * 5, by + PX * 13, cz, PX * 3.5, PX * 2.4, PX * 2.4, PALETTE.sand);
  solid.addBox(cx, by + PX * 17.5, cz, PX * 5, PX * 5, PX * 5, PALETTE.sand);
  solid.addBox(cx, by + PX * 20.2, cz, PX * 9, PX * 1.4, PX * 9, PALETTE.sunflowerGold);
  solid.addBox(cx, by + PX * 22.2, cz, PX * 5.2, PX * 3, PX * 5.2, PALETTE.autumnOchre);
}

export class PlaceableRenderer {
  readonly group = new THREE.Group();

  private readonly solidMat: PixelToonMaterial;
  private readonly foliagePathMat: PixelToonMaterial;
  private readonly emissiveMat: PixelToonMaterial;
  private readonly readyGeom: THREE.BoxGeometry;
  private readonly readyMat: THREE.MeshBasicMaterial;
  private readonly readyInst: THREE.InstancedMesh;
  private readonly activeInst: THREE.InstancedMesh;

  private solidMesh: THREE.Mesh | null = null;
  private foliagePathMesh: THREE.Mesh | null = null;
  private emissiveMesh: THREE.Mesh | null = null;

  private readonly pointLights: PointLightSource[] = [];
  private readonly readyTargets: ReadyMachineTarget[] = [];
  private lastKnownTotalMinutes = 0;

  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3(1, 1, 1);
  private readonly tmpColor = new THREE.Color();

  constructor(sharedUniforms: SharedLightingUniforms) {
    this.solidMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 225,
    });
    this.foliagePathMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 0,
      windAmp: 0.025,
      windFreq: 2.1,
      useWindAttribute: true,
    });
    this.emissiveMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 0,
      emissive: PALETTE.warmLantern,
      emissiveIntensity: 1.35,
      emissiveNightScaled: false,
    });

    this.readyGeom = new THREE.BoxGeometry(PX * 4.5, PX * 4.5, PX * 4.5);
    this.readyMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
    });
    this.readyInst = new THREE.InstancedMesh(this.readyGeom, this.readyMat, MAX_READY_INDICATORS);
    this.readyInst.frustumCulled = false;
    this.readyInst.visible = false;
    this.readyInst.count = 0;
    assignRenderLayers(this.readyInst, [LAYER_FX, LAYER_EMISSIVE]);
    this.activeInst = new THREE.InstancedMesh(this.readyGeom, this.readyMat, MAX_READY_INDICATORS);
    this.activeInst.frustumCulled = false;
    this.activeInst.visible = false;
    this.activeInst.count = 0;
    assignRenderLayers(this.activeInst, [LAYER_FX, LAYER_EMISSIVE]);
    this.group.add(this.readyInst, this.activeInst);
  }

  getPointLights(): readonly PointLightSource[] {
    return this.pointLights;
  }

  getMeshCount(): number {
    let count = 0;
    if (this.solidMesh) count += 1;
    if (this.foliagePathMesh) count += 1;
    if (this.emissiveMesh) count += 1;
    if (this.readyInst.visible && this.readyInst.count > 0) count += 1;
    if (this.activeInst.visible && this.activeInst.count > 0) count += 1;
    return count;
  }

  syncFromZone(zone: ZoneState, season: Season, totalMinutes: number): void {
    this.disposeDynamicMeshes();
    this.pointLights.length = 0;
    this.readyTargets.length = 0;
    this.lastKnownTotalMinutes = totalMinutes;

    const solidBuilder = new PlaceableGeomBuilder();
    const foliagePathBuilder = new PlaceableGeomBuilder();
    const emissiveBuilder = new PlaceableGeomBuilder();

    const isFence = (t: TileState) => t.placeable?.id === 'fence';

    for (let ty = 0; ty < zone.height; ty += 1) {
      for (let tx = 0; tx < zone.width; tx += 1) {
        const tile = getTile(zone, tx, ty);
        const placeable = tile?.placeable;
        if (!tile || !placeable) continue;

        const cx = tx + 0.5;
        const cz = ty + 0.5;
        const by = tile.elevation * ELEVATION_HEIGHT;
        const proc = placeable.processing;
        const active = proc !== undefined && totalMinutes < proc.readyAtTotalMinutes;

        if (proc) {
          this.readyTargets.push({
            wx: cx,
            wy: by + 1.05,
            wz: cz,
            readyAtTotalMinutes: proc.readyAtTotalMinutes,
            itemId: proc.outputItemId,
            placeableId: placeable.id,
          });
        }

        switch (placeable.id) {
          case 'furnace':
            appendFurnaceGeometry(solidBuilder, emissiveBuilder, cx, by, cz, proc !== undefined);
            if (proc) {
              this.pointLights.push({
                id: `placed_furnace_${tx}_${ty}`,
                position: new THREE.Vector3(cx, by + 0.45, cz + 0.4),
                color: PALETTE.hearthOrange,
                radius: 4.5,
                intensity: 0.95,
                emissiveScaled: false,
              });
            }
            break;
          case 'sprinkler_basic':
            appendSprinklerGeometry(solidBuilder, cx, by, cz, false);
            break;
          case 'sprinkler_quality':
            appendSprinklerGeometry(solidBuilder, cx, by, cz, true);
            break;
          case 'sprinkler_glimmer':
            appendGlimmerSprinklerGeometry(solidBuilder, emissiveBuilder, cx, by, cz);
            break;
          case 'auto_collector':
            appendAutoCollectorGeometry(
              solidBuilder,
              emissiveBuilder,
              cx,
              by,
              cz,
              (placeable.inventory?.length ?? 0) > 0,
            );
            break;
          case 'winter_brazier':
            appendWinterBrazierGeometry(solidBuilder, emissiveBuilder, cx, by, cz);
            this.pointLights.push({
              id: `placed_brazier_${tx}_${ty}`,
              position: new THREE.Vector3(cx, by + 0.78, cz),
              color: PALETTE.hearthOrange,
              radius: 6.4,
              intensity: 1.05,
              emissiveScaled: false,
            });
            break;
          case 'preserve_jar':
            appendPreserveJarGeometry(solidBuilder, cx, by, cz, active);
            break;
          case 'mayo_maker':
            appendMayoMakerGeometry(solidBuilder, cx, by, cz, active);
            break;
          case 'cheese_press':
            appendCheesePressGeometry(solidBuilder, emissiveBuilder, cx, by, cz, active);
            break;
          case 'loom':
            appendLoomGeometry(solidBuilder, emissiveBuilder, cx, by, cz, active);
            break;
          case 'lantern':
            appendLanternGeometry(solidBuilder, emissiveBuilder, cx, by, cz);
            this.pointLights.push({
              id: `placed_lantern_${tx}_${ty}`,
              position: new THREE.Vector3(cx + 0.25, by + 1.15, cz),
              color: PALETTE.warmLantern,
              radius: 6.2,
              intensity: 1.12,
              emissiveScaled: true,
            });
            break;
          case 'firefly_jar':
            appendFireflyJarGeometry(solidBuilder, emissiveBuilder, cx, by, cz);
            this.pointLights.push({
              id: `placed_firefly_jar_${tx}_${ty}`,
              position: new THREE.Vector3(cx, by + 0.65, cz),
              color: '#ffd978',
              radius: 4.5,
              intensity: 1.0,
              emissiveScaled: true,
            });
            break;
          case 'fence':
            appendFenceGeometry(
              solidBuilder,
              cx,
              by,
              cz,
              computeAutoTileMask(zone, tx, ty, isFence),
            );
            break;
          case 'path_stone':
            appendPathGeometry(
              foliagePathBuilder,
              cx,
              by,
              cz,
              'path_stone',
              computePathNeighborMask(zone, tx, ty, 'path_stone'),
            );
            break;
          case 'path_wood':
            appendPathGeometry(
              foliagePathBuilder,
              cx,
              by,
              cz,
              'path_wood',
              computePathNeighborMask(zone, tx, ty, 'path_wood'),
            );
            break;
          case 'chest':
            appendChestGeometry(solidBuilder, cx, by, cz, placeable.colorTag);
            break;
          case 'planter':
            appendPlanterGeometry(solidBuilder, foliagePathBuilder, cx, by, cz, season);
            break;
          case 'scarecrow':
            appendScarecrowGeometry(solidBuilder, cx, by, cz);
            break;
          default:
            break;
        }
      }
    }

    if (solidBuilder.hasGeometry) {
      const geom = solidBuilder.build();
      this.solidMesh = new THREE.Mesh(geom, this.solidMat);
      this.solidMesh.castShadow = true;
      this.solidMesh.receiveShadow = true;
      assignRenderLayers(this.solidMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
      this.group.add(this.solidMesh);
    }

    if (foliagePathBuilder.hasGeometry) {
      const geom = foliagePathBuilder.build();
      this.foliagePathMesh = new THREE.Mesh(geom, this.foliagePathMat);
      this.foliagePathMesh.castShadow = false;
      this.foliagePathMesh.receiveShadow = true;
      assignRenderLayers(this.foliagePathMesh, [LAYER_OPAQUE]);
      this.group.add(this.foliagePathMesh);
    }

    if (emissiveBuilder.hasGeometry) {
      const geom = emissiveBuilder.build();
      this.emissiveMesh = new THREE.Mesh(geom, this.emissiveMat);
      this.emissiveMesh.castShadow = false;
      this.emissiveMesh.receiveShadow = false;
      assignRenderLayers(this.emissiveMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
      this.group.add(this.emissiveMesh);
    }

    this.updateReadyIndicators(0, totalMinutes);
  }

  update(_dt: number, elapsedSeconds: number, totalMinutes: number): void {
    this.lastKnownTotalMinutes = totalMinutes;
    this.updateReadyIndicators(elapsedSeconds, totalMinutes);
  }

  private updateReadyIndicators(elapsedSeconds: number, totalMinutes: number): void {
    let count = 0;
    let activeCount = 0;
    for (let i = 0; i < this.readyTargets.length; i += 1) {
      const target = this.readyTargets[i]!;
      if (totalMinutes < target.readyAtTotalMinutes) {
        if (
          activeCount < MAX_READY_INDICATORS &&
          (target.placeableId === 'cheese_press' || target.placeableId === 'loom')
        ) {
          const bob = Math.sin(elapsedSeconds * 5.2 + i * 1.3) * 0.05;
          const swayX =
            target.placeableId === 'loom' ? Math.sin(elapsedSeconds * 4.4 + i) * 0.1 : 0;
          this.tmpPos.set(target.wx + swayX, target.wy + 0.02 + bob, target.wz + 0.12);
          this.tmpEuler.set(0.25, elapsedSeconds * 1.4 + i, 0.2);
          this.tmpQuat.setFromEuler(this.tmpEuler);
          this.tmpScale.setScalar(0.62);
          this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
          this.activeInst.setMatrixAt(activeCount, this.tmpMatrix);
          this.tmpColor.set(
            target.placeableId === 'cheese_press' ? PALETTE.sunflowerGold : PALETTE.blossomPink,
          );
          this.activeInst.setColorAt(activeCount, this.tmpColor);
          activeCount += 1;
        }
        continue;
      }
      if (count >= MAX_READY_INDICATORS) continue;
      const bob = Math.sin(elapsedSeconds * 4.2 + i * 1.1) * 0.08;
      this.tmpPos.set(target.wx, target.wy + bob, target.wz);
      this.tmpEuler.set(0.45, elapsedSeconds * 2.1 + i, 0.35);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpScale.setScalar(1.0);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.readyInst.setMatrixAt(count, this.tmpMatrix);
      this.tmpColor.set(getReadyIndicatorColor(target.itemId));
      this.readyInst.setColorAt(count, this.tmpColor);
      count += 1;
    }

    this.readyInst.count = count;
    this.readyInst.visible = count > 0;
    if (count > 0) {
      this.readyInst.instanceMatrix.needsUpdate = true;
      if (this.readyInst.instanceColor) {
        this.readyInst.instanceColor.needsUpdate = true;
      }
    }

    this.activeInst.count = activeCount;
    this.activeInst.visible = activeCount > 0;
    if (activeCount > 0) {
      this.activeInst.instanceMatrix.needsUpdate = true;
      if (this.activeInst.instanceColor) {
        this.activeInst.instanceColor.needsUpdate = true;
      }
    }
  }

  getReadyMachineCount(): number {
    return this.readyTargets.filter((t) => this.lastKnownTotalMinutes >= t.readyAtTotalMinutes).length;
  }

  private disposeDynamicMeshes(): void {
    if (this.solidMesh) {
      this.group.remove(this.solidMesh);
      this.solidMesh.geometry.dispose();
      this.solidMesh = null;
    }
    if (this.foliagePathMesh) {
      this.group.remove(this.foliagePathMesh);
      this.foliagePathMesh.geometry.dispose();
      this.foliagePathMesh = null;
    }
    if (this.emissiveMesh) {
      this.group.remove(this.emissiveMesh);
      this.emissiveMesh.geometry.dispose();
      this.emissiveMesh = null;
    }
  }

  dispose(): void {
    this.disposeDynamicMeshes();
    this.solidMat.dispose();
    this.foliagePathMat.dispose();
    this.emissiveMat.dispose();
    this.readyGeom.dispose();
    this.readyMat.dispose();
  }
}

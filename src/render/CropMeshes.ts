import * as THREE from 'three';
import { CROP_LIST, type CropId, getCropDef, getCropVisualStage } from '../content/crops';
import { PALETTE } from '../content/palette';
import { ELEVATION_HEIGHT } from '../game/collision';
import type { ZoneState } from '../sim/state';
import type { SharedLightingUniforms } from './LightingController';
import {
  type SeasonalTextureBundle,
  TERRAIN_ATLAS_SPEC,
  TERRAIN_SLOTS,
  computeAtlasUVRect,
} from './PixelTextures';
import { PixelToonMaterial } from './PixelToonMaterial';
import {
  LAYER_EMISSIVE,
  LAYER_FX,
  LAYER_OPAQUE,
  LAYER_OUTLINE,
  type RenderLayer,
  assignRenderLayers,
} from './layers';

const PX = 1 / 16;

const LARGE_RIPE_OUTLINE_CROPS = new Set<CropId>([
  'turnip',
  'sunburst_melon',
  'sweet_corn',
  'golden_wheat',
  'golden_pumpkin',
  'frost_radish',
  'starlight_root',
]);

class CropGeomBuilder {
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
    const rotX = options.rotX ?? 0;
    const rotY = options.rotY ?? 0;
    const rotZ = options.rotZ ?? 0;
    this.tmpPos.set(cx, cy, cz);
    this.tmpQuat.setFromEuler(this.tmpEuler.set(rotX, rotY, rotZ));
    this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);

    const posAttr = box.getAttribute('position');
    const normAttr = box.getAttribute('normal');
    const uvAttr = box.getAttribute('uv');
    const boxIdx = box.getIndex();
    const baseVertex = this.positions.length / 3;
    this.tmpColor.set(colorHex);

    const windBase = options.windBaseY === undefined ? 0.04 : options.windBaseY;
    const windGain = options.windGain ?? 1.4;
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(this.tmpMat);

    for (let i = 0; i < posAttr.count; i += 1) {
      this.tmpVec.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(this.tmpMat);
      this.tmpNorm
        .set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i))
        .applyMatrix3(normalMatrix)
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

  addLeafFrond(
    ox: number,
    oy: number,
    oz: number,
    angleY: number,
    length: number,
    width: number,
    tiltZ: number,
    colorHex: string | number,
    windBaseY = 0.05,
  ): void {
    const dirX = Math.cos(angleY);
    const dirZ = Math.sin(angleY);
    const mid = length * 0.5;
    const sinTilt = Math.sin(tiltZ);
    const cosTilt = Math.cos(tiltZ);
    const cx = ox + dirX * mid * cosTilt;
    const cy = oy + mid * sinTilt;
    const cz = oz + dirZ * mid * cosTilt;
    this.addBox(cx, cy, cz, length, PX * 0.85, width, colorHex, {
      rotY: -angleY,
      rotZ: tiltZ,
      windBaseY,
      windGain: 1.5,
    });
  }

  addRibbedRoundFruit(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    height: number,
    colorPrimary: string,
    colorRib: string,
  ): void {
    this.addBox(cx, cy, cz, radius * 1.85, height * 0.86, radius * 1.45, colorPrimary, {
      windBaseY: null,
    });
    this.addBox(cx, cy, cz, radius * 1.45, height * 0.86, radius * 1.85, colorPrimary, {
      windBaseY: null,
    });
    this.addBox(cx, cy, cz, radius * 1.68, height * 0.94, radius * 1.68, colorRib, {
      rotY: Math.PI * 0.25,
      windBaseY: null,
    });
    this.addBox(cx, cy + height * 0.04, cz, radius * 1.2, height, radius * 1.2, colorPrimary, {
      windBaseY: null,
    });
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
}

function addSeededMound(b: CropGeomBuilder, cropId: CropId, isWinter: boolean): void {
  const moundColor = isWinter ? '#785a4a' : PALETTE.dryTilled;
  const ridgeColor = isWinter ? PALETTE.snowShadow : PALETTE.wetTilled;
  b.addBox(0, PX * 0.7, 0, PX * 6.5, PX * 1.4, PX * 6.5, moundColor, { windBaseY: null });
  b.addBox(-PX * 1.4, PX * 1.3, PX * 1.0, PX * 2.5, PX * 0.9, PX * 2.5, ridgeColor, {
    windBaseY: null,
  });

  let seedColor: string = PALETTE.sand;
  if (cropId === 'tulip' || cropId === 'strawberry' || cropId === 'cranberry') {
    seedColor = PALETTE.blossomPink;
  } else if (cropId === 'blueberry' || cropId === 'frost_radish' || cropId === 'snowdrop_herb') {
    seedColor = PALETTE.iceBlue;
  } else if (cropId === 'sweet_corn' || cropId === 'golden_wheat' || cropId === 'golden_pumpkin') {
    seedColor = PALETTE.sunflowerGold;
  } else if (cropId === 'starlight_root') {
    seedColor = PALETTE.fireflyGlow;
  }

  b.addBox(-PX * 1.5, PX * 1.55, -PX * 1.1, PX, PX * 0.8, PX, seedColor, { windBaseY: null });
  b.addBox(PX * 1.3, PX * 1.55, PX * 0.9, PX, PX * 0.8, PX, seedColor, { windBaseY: null });
  b.addBox(PX * 0.2, PX * 1.65, -PX * 0.2, PX * 1.1, PX * 0.8, PX * 1.1, seedColor, {
    windBaseY: null,
  });
}

function addTenderSprout(b: CropGeomBuilder, leafA: string, leafB: string, stem: string, tall = false): void {
  b.addBox(0, PX * 0.65, 0, PX * 4.5, PX * 1.3, PX * 4.5, PALETTE.wetTilled, { windBaseY: null });
  const stemH = tall ? PX * 3.4 : PX * 2.1;
  b.addBox(0, PX + stemH * 0.5, 0, PX * 1.1, stemH, PX * 1.1, stem, { windBaseY: PX });
  b.addLeafFrond(0, PX + stemH * 0.85, 0, 0.35, PX * 3.2, PX * 1.6, 0.48, leafA, PX);
  b.addLeafFrond(0, PX + stemH * 0.85, 0, Math.PI + 0.35, PX * 3.0, PX * 1.5, 0.52, leafB, PX);
  if (tall) {
    b.addLeafFrond(0, PX + stemH * 0.95, 0, 1.85, PX * 2.4, PX * 1.2, 0.85, leafA, PX);
  }
}

function addLeafyRosette(
  b: CropGeomBuilder,
  leafMain: string,
  leafLight: string,
  stem: string,
  leafCount = 5,
  scale = 1,
): void {
  b.addBox(0, PX * 0.75, 0, PX * 5.0, PX * 1.5, PX * 5.0, PALETTE.wetTilled, { windBaseY: null });
  b.addBox(0, PX * 2.2 * scale, 0, PX * 1.4, PX * 2.6 * scale, PX * 1.4, stem, { windBaseY: PX });
  for (let i = 0; i < leafCount; i += 1) {
    const angle = (i / leafCount) * Math.PI * 2 + 0.25;
    const tilt = 0.42 + (i % 2) * 0.28;
    const color = i % 2 === 0 ? leafMain : leafLight;
    b.addLeafFrond(0, PX * 2.6 * scale, 0, angle, PX * 4.2 * scale, PX * 2.0, tilt, color, PX);
  }
}

function addBushBase(
  b: CropGeomBuilder,
  foliageDark: string,
  foliageLight: string,
  scale = 1,
): void {
  b.addBox(0, PX * 1.2 * scale, 0, PX * 2.0, PX * 2.4 * scale, PX * 2.0, PALETTE.warmBark, {
    windBaseY: null,
  });
  b.addBox(0, PX * 3.6 * scale, 0, PX * 7.2 * scale, PX * 4.5 * scale, PX * 7.2 * scale, foliageDark, {
    windBaseY: PX * 1.5,
    windGain: 0.9,
  });
  b.addBox(
    PX * 1.4 * scale,
    PX * 4.8 * scale,
    -PX * 1.2 * scale,
    PX * 4.5 * scale,
    PX * 3.4 * scale,
    PX * 4.5 * scale,
    foliageLight,
    { windBaseY: PX * 1.5, windGain: 1.0 },
  );
  b.addBox(
    -PX * 1.5 * scale,
    PX * 4.2 * scale,
    PX * 1.4 * scale,
    PX * 4.4 * scale,
    PX * 3.2 * scale,
    PX * 4.4 * scale,
    foliageLight,
    { windBaseY: PX * 1.5, windGain: 1.0 },
  );
}

function addVineRunners(b: CropGeomBuilder, vineColor: string, leafColor: string, leafLight: string): void {
  b.addBox(0, PX * 0.6, 0, PX * 10.5, PX * 0.8, PX * 1.2, vineColor, { rotY: 0.35, windBaseY: null });
  b.addBox(0, PX * 0.6, 0, PX * 1.2, PX * 0.8, PX * 10.0, vineColor, { rotY: 0.35, windBaseY: null });
  const offsets: ReadonlyArray<readonly [number, number, string]> = [
    [-PX * 4.0, -PX * 2.2, leafColor],
    [PX * 4.2, -PX * 1.8, leafLight],
    [-PX * 2.6, PX * 4.0, leafLight],
    [PX * 3.6, PX * 3.8, leafColor],
  ];
  for (let i = 0; i < offsets.length; i += 1) {
    const [ox, oz, col] = offsets[i]!;
    b.addLeafFrond(ox, PX * 1.1, oz, i * 1.5, PX * 3.6, PX * 2.4, 0.25, col, PX);
  }
}

export function buildCropGeometry(cropId: CropId, stage: number): THREE.BufferGeometry {
  const b = new CropGeomBuilder();
  const isWinter =
    cropId === 'frost_radish' || cropId === 'snowdrop_herb' || cropId === 'starlight_root';

  if (stage <= 0) {
    addSeededMound(b, cropId, isWinter);
    return b.build();
  }

  switch (cropId) {
    case 'turnip': {
      if (stage === 1) {
        addTenderSprout(b, PALETTE.springGrassLight, PALETTE.springGrassMid, PALETTE.springLeafDark);
      } else if (stage === 2) {
        addLeafyRosette(b, PALETTE.springGrassMid, PALETTE.springGrassLight, PALETTE.springLeafDark, 5, 1.0);
        b.addBox(0, PX * 1.5, 0, PX * 3.4, PX * 2.2, PX * 3.4, PALETTE.creamPlaster, { windBaseY: null });
      } else {
        b.addBox(0, PX * 0.7, 0, PX * 7.2, PX * 1.4, PX * 7.2, PALETTE.wetTilled, { windBaseY: null });
        b.addBox(0, PX * 2.6, 0, PX * 5.6, PX * 4.2, PX * 5.6, PALETTE.creamPlaster, { windBaseY: null });
        b.addBox(0, PX * 4.1, 0, PX * 5.0, PX * 1.6, PX * 5.0, PALETTE.blossomPink, { windBaseY: null });
        for (let i = 0; i < 5; i += 1) {
          const ang = (i / 5) * Math.PI * 2;
          b.addLeafFrond(
            0,
            PX * 4.8,
            0,
            ang,
            PX * 4.8,
            PX * 2.2,
            0.78 + (i % 2) * 0.22,
            i % 2 === 0 ? PALETTE.springGrassLight : PALETTE.springGrassMid,
            PX * 4.2,
          );
        }
      }
      break;
    }

    case 'potato': {
      if (stage === 1) {
        addTenderSprout(b, PALETTE.springGrassMid, PALETTE.springLeafDark, PALETTE.springLeafDark);
      } else if (stage === 2) {
        addLeafyRosette(b, PALETTE.springLeafDark, PALETTE.springGrassMid, PALETTE.springForestDeep, 6, 1.12);
      } else {
        addBushBase(b, PALETTE.springLeafDark, PALETTE.springGrassMid, 0.95);
        b.addBox(-PX * 3.2, PX * 1.4, PX * 2.4, PX * 2.8, PX * 2.2, PX * 2.6, PALETTE.sand, { windBaseY: null });
        b.addBox(PX * 3.1, PX * 1.3, PX * 2.2, PX * 2.5, PX * 2.0, PX * 2.4, PALETTE.warmCedar, { windBaseY: null });
        b.addBox(PX * 1.2, PX * 1.2, -PX * 3.0, PX * 2.6, PX * 2.0, PX * 2.4, PALETTE.sand, { windBaseY: null });
        b.addBox(-PX * 1.4, PX * 6.8, PX * 0.8, PX * 1.4, PX * 1.1, PX * 1.4, PALETTE.creamPlaster, { windBaseY: PX * 2 });
        b.addBox(PX * 1.5, PX * 6.5, -PX * 1.0, PX * 1.4, PX * 1.1, PX * 1.4, PALETTE.creamPlaster, { windBaseY: PX * 2 });
      }
      break;
    }

    case 'tulip': {
      if (stage === 1) {
        addTenderSprout(b, PALETTE.springGrassLight, PALETTE.springGrassMid, PALETTE.springLeafDark, true);
      } else if (stage === 2) {
        b.addBox(0, PX * 3.2, 0, PX * 1.2, PX * 6.0, PX * 1.2, PALETTE.springGrassMid, { windBaseY: PX });
        b.addLeafFrond(0, PX * 1.6, 0, 0.4, PX * 4.4, PX * 1.8, 1.05, PALETTE.springLeafDark, PX);
        b.addLeafFrond(0, PX * 1.6, 0, Math.PI + 0.4, PX * 4.4, PX * 1.8, 1.05, PALETTE.springGrassLight, PX);
        b.addBox(0, PX * 6.2, 0, PX * 2.2, PX * 2.2, PX * 2.2, PALETTE.springGrassLight, { windBaseY: PX });
      } else {
        b.addBox(0, PX * 4.2, 0, PX * 1.2, PX * 8.0, PX * 1.2, PALETTE.springGrassMid, { windBaseY: PX });
        b.addLeafFrond(0, PX * 1.5, 0, 0.5, PX * 5.2, PX * 2.0, 1.08, PALETTE.springLeafDark, PX);
        b.addLeafFrond(0, PX * 1.5, 0, Math.PI + 0.5, PX * 5.0, PX * 2.0, 1.05, PALETTE.springGrassLight, PX);
        b.addBox(0, PX * 8.2, 0, PX * 3.6, PX * 1.8, PX * 3.6, PALETTE.blossomPink, { windBaseY: PX });
        b.addBox(-PX * 1.3, PX * 9.8, 0, PX * 1.1, PX * 2.6, PX * 3.2, PALETTE.blossomLight, { windBaseY: PX });
        b.addBox(PX * 1.3, PX * 9.8, 0, PX * 1.1, PX * 2.6, PX * 3.2, PALETTE.blossomPink, { windBaseY: PX });
        b.addBox(0, PX * 9.8, -PX * 1.3, PX * 3.2, PX * 2.6, PX * 1.1, PALETTE.blossomPink, { windBaseY: PX });
        b.addBox(0, PX * 9.8, PX * 1.3, PX * 3.2, PX * 2.6, PX * 1.1, PALETTE.blossomLight, { windBaseY: PX });
        b.addBox(0, PX * 9.3, 0, PX * 1.4, PX * 1.6, PX * 1.4, PALETTE.sunflowerGold, { windBaseY: PX });
      }
      break;
    }

    case 'strawberry': {
      if (stage === 1) {
        addTenderSprout(b, PALETTE.springGrassLight, PALETTE.springGrassMid, PALETTE.springLeafDark);
      } else if (stage === 2) {
        addLeafyRosette(b, PALETTE.springGrassMid, PALETTE.springGrassLight, PALETTE.springLeafDark, 6, 1.1);
      } else if (stage === 3) {
        addBushBase(b, PALETTE.springLeafDark, PALETTE.springGrassMid, 0.92);
        const flowerPos: ReadonlyArray<readonly [number, number, number]> = [
          [-PX * 2.4, PX * 4.5, PX * 2.6],
          [PX * 2.5, PX * 5.0, PX * 2.2],
          [0, PX * 6.0, -PX * 1.5],
        ];
        for (const [fx, fy, fz] of flowerPos) {
          b.addBox(fx, fy, fz, PX * 1.8, PX * 1.2, PX * 1.8, PALETTE.blossomLight, { windBaseY: PX * 1.5 });
          b.addBox(fx, fy + PX * 0.5, fz, PX * 0.8, PX * 0.8, PX * 0.8, PALETTE.sunflowerGold, { windBaseY: PX * 1.5 });
        }
      } else {
        addBushBase(b, PALETTE.springLeafDark, PALETTE.springGrassMid, 1.0);
        const berries: ReadonlyArray<readonly [number, number, number]> = [
          [-PX * 3.2, PX * 3.0, PX * 2.9],
          [PX * 3.1, PX * 3.4, PX * 2.7],
          [PX * 2.6, PX * 3.8, -PX * 2.6],
          [-PX * 2.2, PX * 4.2, -PX * 2.8],
        ];
        for (const [bx, by, bz] of berries) {
          b.addBox(bx, by, bz, PX * 2.1, PX * 2.4, PX * 2.1, PALETTE.mapleCrimson, { windBaseY: PX * 1.5 });
          b.addBox(bx, by + PX * 0.4, bz, PX * 2.3, PX * 0.9, PX * 2.3, PALETTE.roofTerracotta, { windBaseY: PX * 1.5 });
          b.addBox(bx, by, bz + PX * 1.1, PX * 0.6, PX * 0.6, PX * 0.4, PALETTE.sunflowerGold, { windBaseY: PX * 1.5 });
        }
      }
      break;
    }

    case 'sunburst_melon': {
      if (stage === 1) {
        addTenderSprout(b, PALETTE.summerEmerald, PALETTE.summerDeepGreen, PALETTE.summerDeepGreen);
      } else if (stage === 2) {
        addVineRunners(b, PALETTE.summerDeepGreen, PALETTE.summerEmerald, PALETTE.springGrassLight);
      } else if (stage === 3) {
        addVineRunners(b, PALETTE.summerDeepGreen, PALETTE.summerEmerald, PALETTE.springGrassLight);
        b.addRibbedRoundFruit(0, PX * 2.2, 0, PX * 2.1, PX * 3.2, PALETTE.summerEmerald, PALETTE.summerDeepGreen);
        b.addBox(PX * 2.6, PX * 1.6, -PX * 2.2, PX * 1.6, PX * 1.1, PX * 1.6, PALETTE.sunflowerGold, { windBaseY: PX });
      } else {
        addVineRunners(b, PALETTE.summerDeepGreen, PALETTE.summerEmerald, PALETTE.springGrassLight);
        b.addRibbedRoundFruit(0, PX * 3.4, 0, PX * 3.7, PX * 5.8, PALETTE.sunflowerGold, PALETTE.autumnOchre);
        b.addBox(0, PX * 6.5, 0, PX * 1.2, PX * 1.5, PX * 1.2, PALETTE.summerDeepGreen, { windBaseY: PX * 5 });
        b.addBox(PX * 0.8, PX * 7.1, 0, PX * 1.2, PX * 0.8, PX * 0.8, PALETTE.summerEmerald, { windBaseY: PX * 5 });
      }
      break;
    }

    case 'blueberry': {
      if (stage === 1) {
        addTenderSprout(b, PALETTE.summerEmerald, PALETTE.summerDeepGreen, PALETTE.warmBark);
      } else if (stage === 2) {
        addBushBase(b, PALETTE.summerDeepGreen, PALETTE.summerEmerald, 0.78);
      } else if (stage === 3) {
        addBushBase(b, PALETTE.summerDeepGreen, PALETTE.summerEmerald, 0.95);
        const buds: ReadonlyArray<readonly [number, number, number]> = [
          [-PX * 2.8, PX * 4.5, PX * 2.6],
          [PX * 2.8, PX * 5.1, PX * 2.4],
          [0, PX * 5.8, -PX * 2.5],
        ];
        for (const [bx, by, bz] of buds) {
          b.addBox(bx, by, bz, PX * 1.4, PX * 1.4, PX * 1.4, PALETTE.snowHighlight, { windBaseY: PX * 1.5 });
        }
      } else {
        addBushBase(b, PALETTE.summerDeepGreen, PALETTE.summerEmerald, 1.05);
        const clusters: ReadonlyArray<readonly [number, number, number]> = [
          [-PX * 3.4, PX * 3.8, PX * 2.8],
          [-PX * 2.4, PX * 4.9, PX * 3.1],
          [PX * 3.2, PX * 4.2, PX * 2.6],
          [PX * 2.6, PX * 5.6, -PX * 2.2],
          [-PX * 2.8, PX * 5.2, -PX * 2.6],
          [0, PX * 6.2, PX * 2.1],
        ];
        for (let i = 0; i < clusters.length; i += 1) {
          const [cx, cy, cz] = clusters[i]!;
          const col = i % 2 === 0 ? PALETTE.waterDeep : PALETTE.waterMid;
          b.addBox(cx, cy, cz, PX * 1.7, PX * 1.7, PX * 1.7, col, { windBaseY: PX * 1.5 });
          b.addBox(cx + PX * 0.4, cy + PX * 0.4, cz + PX * 0.4, PX * 0.8, PX * 0.8, PX * 0.8, PALETTE.waterShallow, { windBaseY: PX * 1.5 });
        }
      }
      break;
    }

    case 'sweet_corn': {
      if (stage === 1) {
        addTenderSprout(b, PALETTE.summerEmerald, PALETTE.springGrassLight, PALETTE.summerDeepGreen, true);
      } else if (stage === 2) {
        b.addBox(0, PX * 4.2, 0, PX * 1.8, PX * 8.0, PX * 1.8, PALETTE.summerDeepGreen, { windBaseY: PX });
        for (let i = 0; i < 4; i += 1) {
          b.addLeafFrond(0, PX * (2.6 + i * 1.2), 0, i * 1.6, PX * 5.0, PX * 1.9, 0.72, PALETTE.summerEmerald, PX);
        }
      } else if (stage === 3) {
        b.addBox(0, PX * 6.8, 0, PX * 2.0, PX * 13.0, PX * 2.0, PALETTE.summerDeepGreen, { windBaseY: PX * 2 });
        for (let i = 0; i < 5; i += 1) {
          b.addLeafFrond(0, PX * (3.2 + i * 1.8), 0, i * 1.4, PX * 5.6, PX * 2.0, 0.58, PALETTE.summerEmerald, PX * 2);
        }
        b.addBox(0, PX * 14.0, 0, PX * 1.6, PX * 2.5, PX * 1.6, PALETTE.sand, { windBaseY: PX * 2 });
      } else {
        b.addBox(0, PX * 8.2, 0, PX * 2.2, PX * 16.0, PX * 2.2, PALETTE.summerDeepGreen, { windBaseY: PX * 2 });
        for (let i = 0; i < 6; i += 1) {
          b.addLeafFrond(0, PX * (3.4 + i * 2.0), 0, i * 1.25, PX * 6.0, PX * 2.1, 0.52, PALETTE.summerEmerald, PX * 2);
        }
        // Plump golden corn cobs tucked in husks
        const ears: ReadonlyArray<readonly [number, number, number, number]> = [
          [PX * 2.0, PX * 8.5, 0, 0.32],
          [-PX * 1.9, PX * 10.6, PX * 0.6, -0.32],
          [0, PX * 7.2, PX * 2.0, 0.25],
        ];
        for (const [ex, ey, ez, tilt] of ears) {
          b.addBox(ex, ey, ez, PX * 2.1, PX * 3.8, PX * 2.1, PALETTE.sunflowerGold, {
            rotZ: tilt,
            windBaseY: PX * 2,
          });
          b.addBox(ex, ey - PX * 1.2, ez, PX * 2.3, PX * 1.6, PX * 2.3, PALETTE.springGrassLight, {
            rotZ: tilt,
            windBaseY: PX * 2,
          });
        }
        // Golden tassel crown
        b.addBox(0, PX * 17.0, 0, PX * 1.6, PX * 2.8, PX * 1.6, PALETTE.sunflowerGold, { windBaseY: PX * 2 });
        b.addLeafFrond(0, PX * 17.5, 0, 0.4, PX * 2.8, PX, 0.65, PALETTE.autumnOchre, PX * 2);
        b.addLeafFrond(0, PX * 17.5, 0, 2.6, PX * 2.8, PX, 0.65, PALETTE.sunflowerGold, PX * 2);
      }
      break;
    }

    case 'golden_wheat': {
      if (stage === 1) {
        addTenderSprout(b, PALETTE.springGrassLight, PALETTE.goldenGrass, PALETTE.summerDeepGreen, true);
      } else if (stage === 2) {
        for (let i = 0; i < 6; i += 1) {
          const ang = (i / 6) * Math.PI * 2;
          const r = PX * 1.8;
          b.addBox(Math.cos(ang) * r, PX * 4.0, Math.sin(ang) * r, PX * 1.0, PX * 8.0, PX * 1.0, PALETTE.springGrassMid, {
            rotZ: Math.cos(ang) * 0.14,
            rotX: Math.sin(ang) * 0.14,
            windBaseY: PX,
          });
        }
      } else {
        for (let i = 0; i < 8; i += 1) {
          const ang = (i / 8) * Math.PI * 2 + 0.15;
          const r = i === 0 ? 0 : PX * 2.3;
          const sx = Math.cos(ang) * r;
          const sz = Math.sin(ang) * r;
          const h = PX * (10.5 + (i % 3) * 1.2);
          b.addBox(sx, h * 0.5, sz, PX * 0.9, h, PX * 0.9, PALETTE.goldenGrass, {
            rotZ: -Math.cos(ang) * 0.18,
            rotX: Math.sin(ang) * 0.18,
            windBaseY: PX,
            windGain: 1.8,
          });
          b.addBox(
            sx + Math.cos(ang) * PX * 1.1,
            h + PX * 1.2,
            sz + Math.sin(ang) * PX * 1.1,
            PX * 1.7,
            PX * 3.0,
            PX * 1.7,
            i % 2 === 0 ? PALETTE.sunflowerGold : PALETTE.autumnOchre,
            {
              rotZ: -Math.cos(ang) * 0.25,
              rotX: Math.sin(ang) * 0.25,
              windBaseY: PX,
              windGain: 1.8,
            },
          );
        }
      }
      break;
    }

    case 'sweet_yam': {
      if (stage === 1) {
        addTenderSprout(b, PALETTE.springGrassMid, PALETTE.autumnOchre, PALETTE.warmBark);
      } else if (stage === 2) {
        addVineRunners(b, PALETTE.warmBark, PALETTE.springGrassMid, PALETTE.autumnOchre);
      } else {
        addVineRunners(b, PALETTE.warmBark, PALETTE.springGrassMid, PALETTE.autumnOchre);
        b.addBox(-PX * 1.5, PX * 1.7, PX * 0.6, PX * 3.6, PX * 2.5, PX * 2.6, PALETTE.mapleCrimson, {
          rotY: 0.4,
          windBaseY: null,
        });
        b.addBox(PX * 1.8, PX * 1.5, -PX * 1.0, PX * 3.2, PX * 2.3, PX * 2.4, PALETTE.roofTerracotta, {
          rotY: -0.5,
          windBaseY: null,
        });
        b.addLeafFrond(0, PX * 2.8, 0, 0.2, PX * 4.5, PX * 2.2, 0.55, PALETTE.springGrassMid, PX * 1.5);
        b.addLeafFrond(0, PX * 2.8, 0, 2.3, PX * 4.2, PX * 2.0, 0.55, PALETTE.autumnOchre, PX * 1.5);
      }
      break;
    }

    case 'cranberry': {
      if (stage === 1) {
        addTenderSprout(b, PALETTE.autumnOchre, PALETTE.springLeafDark, PALETTE.warmBark);
      } else if (stage === 2) {
        addBushBase(b, PALETTE.springLeafDark, PALETTE.autumnOchre, 0.75);
      } else if (stage === 3) {
        addBushBase(b, PALETTE.springLeafDark, PALETTE.autumnOchre, 0.92);
        b.addBox(-PX * 2.2, PX * 4.6, PX * 2.2, PX * 1.4, PX * 1.4, PX * 1.4, PALETTE.blossomPink, { windBaseY: PX * 1.5 });
        b.addBox(PX * 2.4, PX * 4.9, -PX * 1.8, PX * 1.4, PX * 1.4, PX * 1.4, PALETTE.blossomLight, { windBaseY: PX * 1.5 });
      } else {
        addBushBase(b, PALETTE.warmBark, PALETTE.autumnOchre, 0.98);
        const berries: ReadonlyArray<readonly [number, number, number]> = [
          [-PX * 3.2, PX * 3.6, PX * 2.5],
          [PX * 3.0, PX * 4.1, PX * 2.8],
          [-PX * 2.4, PX * 4.8, -PX * 2.6],
          [PX * 2.6, PX * 5.2, -PX * 2.4],
          [0, PX * 5.9, PX * 1.8],
          [-PX * 1.2, PX * 5.6, -PX * 1.1],
        ];
        for (const [cx, cy, cz] of berries) {
          b.addBox(cx, cy, cz, PX * 1.7, PX * 1.7, PX * 1.7, PALETTE.mapleCrimson, { windBaseY: PX * 1.5 });
          b.addBox(cx, cy + PX * 0.3, cz, PX * 1.2, PX * 1.2, PX * 1.2, PALETTE.roofTerracotta, { windBaseY: PX * 1.5 });
        }
      }
      break;
    }

    case 'golden_pumpkin': {
      if (stage === 1) {
        addTenderSprout(b, PALETTE.springGrassMid, PALETTE.autumnOchre, PALETTE.warmBark);
      } else if (stage === 2) {
        addVineRunners(b, PALETTE.warmBark, PALETTE.springLeafDark, PALETTE.autumnOchre);
      } else if (stage === 3) {
        addVineRunners(b, PALETTE.warmBark, PALETTE.springLeafDark, PALETTE.autumnOchre);
        b.addRibbedRoundFruit(0, PX * 2.3, 0, PX * 2.3, PX * 3.2, PALETTE.goldenGrass, PALETTE.springLeafDark);
      } else {
        addVineRunners(b, PALETTE.warmBark, PALETTE.springLeafDark, PALETTE.autumnOchre);
        b.addRibbedRoundFruit(0, PX * 3.6, 0, PX * 4.3, PX * 5.8, PALETTE.hearthOrange, PALETTE.autumnOchre);
        b.addBox(0, PX * 6.9, 0, PX * 1.5, PX * 2.2, PX * 1.5, PALETTE.warmBark, { rotZ: 0.22, windBaseY: PX * 5 });
        b.addBox(PX * 0.7, PX * 7.8, 0, PX * 1.2, PX * 1.1, PX * 1.0, PALETTE.warmCedar, { windBaseY: PX * 5 });
      }
      break;
    }

    case 'frost_radish': {
      if (stage === 1) {
        addTenderSprout(b, PALETTE.iceBlue, PALETTE.winterPine, PALETTE.winterPine);
      } else if (stage === 2) {
        addLeafyRosette(b, PALETTE.winterPine, PALETTE.iceBlue, PALETTE.winterPine, 5, 1.0);
      } else {
        b.addBox(0, PX * 0.7, 0, PX * 6.8, PX * 1.4, PX * 6.8, PALETTE.snowShadow, { windBaseY: null });
        b.addBox(0, PX * 2.5, 0, PX * 4.8, PX * 4.0, PX * 4.8, PALETTE.snowHighlight, { windBaseY: null });
        b.addBox(0, PX * 3.9, 0, PX * 4.4, PX * 1.6, PX * 4.4, PALETTE.iceBlue, { windBaseY: null });
        for (let i = 0; i < 5; i += 1) {
          const ang = (i / 5) * Math.PI * 2;
          b.addLeafFrond(
            0,
            PX * 4.6,
            0,
            ang,
            PX * 4.4,
            PX * 2.0,
            0.85,
            i % 2 === 0 ? PALETTE.winterPine : PALETTE.snowShadow,
            PX * 4.0,
          );
        }
      }
      break;
    }

    case 'snowdrop_herb': {
      if (stage === 1) {
        addTenderSprout(b, PALETTE.snowShadow, PALETTE.winterPine, PALETTE.winterPine, true);
      } else if (stage === 2) {
        addLeafyRosette(b, PALETTE.winterPine, PALETTE.snowShadow, PALETTE.winterPine, 4, 1.05);
        b.addBox(0, PX * 4.8, 0, PX, PX * 3.6, PX, PALETTE.winterPine, { windBaseY: PX });
      } else {
        addLeafyRosette(b, PALETTE.winterPine, PALETTE.iceBlue, PALETTE.winterPine, 4, 1.05);
        b.addBox(0, PX * 5.0, 0, PX * 1.1, PX * 7.2, PX * 1.1, PALETTE.winterPine, {
          rotZ: 0.14,
          windBaseY: PX,
        });
        const bells: ReadonlyArray<readonly [number, number, number]> = [
          [-PX * 1.8, PX * 7.8, 0],
          [PX * 1.4, PX * 6.8, PX * 1.0],
        ];
        for (const [bx, by, bz] of bells) {
          b.addBox(bx, by, bz, PX * 2.6, PX * 2.4, PX * 2.6, PALETTE.snowHighlight, { windBaseY: PX });
          b.addBox(bx, by - PX * 0.9, bz, PX * 3.0, PX * 0.9, PX * 3.0, PALETTE.iceBlue, { windBaseY: PX });
          b.addBox(bx, by - PX * 1.3, bz, PX * 1.0, PX * 0.9, PX * 1.0, PALETTE.fireflyGlow, { windBaseY: PX });
        }
      }
      break;
    }

    case 'starlight_root': {
      if (stage === 1) {
        addTenderSprout(b, PALETTE.iceBlue, PALETTE.winterPine, PALETTE.duskViolet);
      } else if (stage === 2) {
        addLeafyRosette(b, PALETTE.winterPine, PALETTE.iceBlue, PALETTE.duskViolet, 5, 1.08);
      } else if (stage === 3) {
        addLeafyRosette(b, PALETTE.winterPine, PALETTE.iceBlue, PALETTE.duskViolet, 6, 1.15);
        b.addBox(0, PX * 4.2, 0, PX * 2.6, PX * 3.2, PX * 2.6, PALETTE.duskViolet, { windBaseY: PX * 2 });
        b.addBox(0, PX * 5.8, 0, PX * 1.4, PX * 1.8, PX * 1.4, PALETTE.iceBlue, { windBaseY: PX * 2 });
      } else {
        addLeafyRosette(b, PALETTE.winterPine, PALETTE.iceBlue, PALETTE.duskViolet, 6, 1.2);
        b.addBox(0, PX * 4.5, 0, PX * 3.4, PX * 5.0, PX * 3.4, PALETTE.waterShallow, {
          rotY: Math.PI * 0.25,
          windBaseY: PX * 2,
        });
        b.addBox(0, PX * 5.6, 0, PX * 2.4, PX * 5.8, PX * 2.4, PALETTE.fireflyGlow, {
          windBaseY: PX * 2,
        });
        b.addBox(0, PX * 8.6, 0, PX * 1.4, PX * 2.2, PX * 1.4, PALETTE.snowHighlight, {
          rotY: Math.PI * 0.25,
          windBaseY: PX * 2,
        });
      }
      break;
    }
  }

  return b.build();
}

export function buildWitheredCropGeometry(): THREE.BufferGeometry {
  const b = new CropGeomBuilder();
  b.addBox(0, PX * 0.6, 0, PX * 5.5, PX * 1.2, PX * 5.5, PALETTE.wetTilled, { windBaseY: null });
  b.addBox(-PX * 1.2, PX * 2.1, 0, PX * 1.1, PX * 3.6, PX * 1.1, PALETTE.warmBark, {
    rotZ: 0.62,
    windBaseY: PX,
  });
  b.addBox(PX * 1.1, PX * 1.9, PX * 0.5, PX * 1.0, PX * 3.2, PX * 1.0, PALETTE.wetTilled, {
    rotZ: -0.58,
    rotX: 0.35,
    windBaseY: PX,
  });
  b.addLeafFrond(-PX * 2.0, PX * 3.2, 0, 2.8, PX * 3.2, PX * 1.5, -0.55, PALETTE.darkStone, PX);
  b.addLeafFrond(PX * 1.8, PX * 2.8, PX * 0.4, 0.3, PX * 3.0, PX * 1.5, -0.5, PALETTE.warmBark, PX);
  return b.build();
}

export function getCropBucketKey(cropId: string, stage: number, withered = false): string {
  return withered ? 'withered' : `${cropId}:${stage}`;
}

type MergedCropBucketName = 'small' | 'largeRipe' | 'emissive';

interface MergedCropBuffers {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  windWeights: number[];
  indices: number[];
}

interface MergedCropBucket {
  readonly mesh: THREE.Mesh;
  readonly material: PixelToonMaterial;
  restPositions: Float32Array;
}

interface MergedTileSlice {
  readonly bucketName: MergedCropBucketName;
  readonly startVertex: number;
  readonly endVertex: number;
  readonly baseX: number;
  readonly baseY: number;
  readonly baseZ: number;
}

interface WaterBounceEntry {
  x: number;
  y: number;
  age: number;
  duration: number;
}

const MAX_RIPE_SPARKLES = 128;

function createEmptyMergedBuffers(): MergedCropBuffers {
  return {
    positions: [],
    normals: [],
    uvs: [],
    colors: [],
    windWeights: [],
    indices: [],
  };
}

function createEmptyBufferGeometry(): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute([], 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute([], 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute([], 3));
  geom.setAttribute('aWindWeight', new THREE.Float32BufferAttribute([], 1));
  return geom;
}

export class CropBatchRenderer {
  readonly group = new THREE.Group();

  private readonly templateGeometries = new Map<string, THREE.BufferGeometry>();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: PixelToonMaterial[] = [];

  private readonly tilledDryMat: PixelToonMaterial;
  private readonly tilledWetMat: PixelToonMaterial;
  private readonly fertilizedMat: PixelToonMaterial;
  private tilledDryMesh: THREE.InstancedMesh;
  private tilledWetMesh: THREE.InstancedMesh;
  private fertilizedMesh: THREE.InstancedMesh;
  private tilledDryCapacity = 128;
  private tilledWetCapacity = 128;
  private fertilizedCapacity = 128;

  private readonly smallCropMesh: THREE.Mesh;
  private readonly largeRipeMesh: THREE.Mesh;
  private readonly emissiveCropMesh: THREE.Mesh;
  private readonly mergedBuckets: Record<MergedCropBucketName, MergedCropBucket>;

  private readonly sparkleGeom: THREE.BufferGeometry;
  private readonly sparkleMat: THREE.MeshBasicMaterial;
  private readonly sparkleMesh: THREE.InstancedMesh;
  private ripeLocations: Array<{ x: number; y: number; z: number; seed: number }> = [];

  private readonly activeBounces = new Map<string, WaterBounceEntry>();
  private readonly tileSlices = new Map<string, MergedTileSlice>();

  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpNormalMatrix = new THREE.Matrix3();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpNorm = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3(1, 1, 1);

  constructor(sharedUniforms: SharedLightingUniforms, bundle: SeasonalTextureBundle) {
    this.tilledDryMat = new PixelToonMaterial({
      sharedUniforms,
      map: bundle.terrainAtlas,
      texSize: [TERRAIN_ATLAS_SPEC.width, TERRAIN_ATLAS_SPEC.height],
      receiveShadow: true,
      outlineObjectId: 1,
    });
    this.tilledWetMat = new PixelToonMaterial({
      sharedUniforms,
      map: bundle.terrainAtlas,
      texSize: [TERRAIN_ATLAS_SPEC.width, TERRAIN_ATLAS_SPEC.height],
      receiveShadow: true,
      outlineObjectId: 1,
    });
    this.fertilizedMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      receiveShadow: true,
      outlineObjectId: 0,
      emissive: PALETTE.warmLantern,
      emissiveIntensity: 0.16,
      emissiveNightScaled: false,
    });
    this.materials.push(this.tilledDryMat, this.tilledWetMat, this.fertilizedMat);

    const dryGeom = this.buildTilledTileGeometry(TERRAIN_SLOTS.tilledDry);
    const wetGeom = this.buildTilledTileGeometry(TERRAIN_SLOTS.tilledWet);
    const fertGeom = this.buildFertilizedFlecksGeometry();
    this.geometries.push(dryGeom, wetGeom, fertGeom);

    this.tilledDryMesh = new THREE.InstancedMesh(dryGeom, this.tilledDryMat, this.tilledDryCapacity);
    this.tilledDryMesh.receiveShadow = true;
    this.tilledDryMesh.frustumCulled = false;
    this.tilledDryMesh.visible = false;
    this.tilledDryMesh.count = 0;
    assignRenderLayers(this.tilledDryMesh, [LAYER_OPAQUE]);

    this.tilledWetMesh = new THREE.InstancedMesh(wetGeom, this.tilledWetMat, this.tilledWetCapacity);
    this.tilledWetMesh.receiveShadow = true;
    this.tilledWetMesh.frustumCulled = false;
    this.tilledWetMesh.visible = false;
    this.tilledWetMesh.count = 0;
    assignRenderLayers(this.tilledWetMesh, [LAYER_OPAQUE]);

    this.fertilizedMesh = new THREE.InstancedMesh(fertGeom, this.fertilizedMat, this.fertilizedCapacity);
    this.fertilizedMesh.receiveShadow = true;
    this.fertilizedMesh.frustumCulled = false;
    this.fertilizedMesh.visible = false;
    this.fertilizedMesh.count = 0;
    assignRenderLayers(this.fertilizedMesh, [LAYER_OPAQUE]);

    this.group.add(this.tilledDryMesh, this.tilledWetMesh, this.fertilizedMesh);

    for (const crop of CROP_LIST) {
      for (let stage = 0; stage < crop.stages; stage += 1) {
        const key = getCropBucketKey(crop.id, stage, false);
        const geom = buildCropGeometry(crop.id, stage);
        this.geometries.push(geom);
        this.templateGeometries.set(key, geom);
      }
    }

    const witheredGeom = buildWitheredCropGeometry();
    this.geometries.push(witheredGeom);
    this.templateGeometries.set('withered', witheredGeom);

    const smallCropMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      windAmp: 0.032,
      windFreq: 2.3,
      useWindAttribute: true,
      outlineObjectId: 240,
    });
    const largeRipeMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      windAmp: 0.032,
      windFreq: 2.3,
      useWindAttribute: true,
      outlineObjectId: 240,
    });
    const emissiveCropMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      windAmp: 0.032,
      windFreq: 2.3,
      useWindAttribute: true,
      outlineObjectId: 240,
      emissive: PALETTE.fireflyGlow,
      emissiveIntensity: 0.35,
      emissiveNightScaled: false,
    });
    this.materials.push(smallCropMat, largeRipeMat, emissiveCropMat);

    this.smallCropMesh = this.createMergedCropMesh(smallCropMat, [LAYER_OPAQUE], false);
    this.largeRipeMesh = this.createMergedCropMesh(largeRipeMat, [LAYER_OPAQUE, LAYER_OUTLINE], true);
    this.emissiveCropMesh = this.createMergedCropMesh(emissiveCropMat, [LAYER_OPAQUE, LAYER_EMISSIVE], false);
    this.group.add(this.smallCropMesh, this.largeRipeMesh, this.emissiveCropMesh);

    this.mergedBuckets = {
      small: {
        mesh: this.smallCropMesh,
        material: smallCropMat,
        restPositions: new Float32Array(0),
      },
      largeRipe: {
        mesh: this.largeRipeMesh,
        material: largeRipeMat,
        restPositions: new Float32Array(0),
      },
      emissive: {
        mesh: this.emissiveCropMesh,
        material: emissiveCropMat,
        restPositions: new Float32Array(0),
      },
    };

    this.sparkleGeom = new THREE.BoxGeometry(0.075, 0.075, 0.075);
    this.geometries.push(this.sparkleGeom);
    this.sparkleMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(PALETTE.sunflowerGold),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.sparkleMesh = new THREE.InstancedMesh(
      this.sparkleGeom,
      this.sparkleMat,
      MAX_RIPE_SPARKLES,
    );
    this.sparkleMesh.frustumCulled = false;
    this.sparkleMesh.visible = false;
    this.sparkleMesh.count = 0;
    assignRenderLayers(this.sparkleMesh, [LAYER_FX, LAYER_EMISSIVE]);
    this.group.add(this.sparkleMesh);
  }

  applySeasonBundle(bundle: SeasonalTextureBundle): void {
    this.tilledDryMat.setMap(bundle.terrainAtlas, [
      TERRAIN_ATLAS_SPEC.width,
      TERRAIN_ATLAS_SPEC.height,
    ]);
    this.tilledWetMat.setMap(bundle.terrainAtlas, [
      TERRAIN_ATLAS_SPEC.width,
      TERRAIN_ATLAS_SPEC.height,
    ]);
  }

  triggerWaterBounce(tileX: number, tileY: number): void {
    const key = `${tileX},${tileY}`;
    this.activeBounces.set(key, { x: tileX, y: tileY, age: 0, duration: 0.42 });
  }

  syncFromZone(zone: ZoneState): void {
    this.tileSlices.clear();
    this.ripeLocations = [];

    if (zone.id === 'farmhouse') {
      this.tilledDryMesh.visible = false;
      this.tilledDryMesh.count = 0;
      this.tilledWetMesh.visible = false;
      this.tilledWetMesh.count = 0;
      this.fertilizedMesh.visible = false;
      this.fertilizedMesh.count = 0;
      this.smallCropMesh.visible = false;
      this.largeRipeMesh.visible = false;
      this.emissiveCropMesh.visible = false;
      this.sparkleMesh.visible = false;
      this.sparkleMesh.count = 0;
      return;
    }

    const dryMatrices: Array<{ x: number; y: number; z: number }> = [];
    const wetMatrices: Array<{ x: number; y: number; z: number }> = [];
    const fertilizedMatrices: Array<{ x: number; y: number; z: number }> = [];
    const bucketBuffers: Record<MergedCropBucketName, MergedCropBuffers> = {
      small: createEmptyMergedBuffers(),
      largeRipe: createEmptyMergedBuffers(),
      emissive: createEmptyMergedBuffers(),
    };

    for (let ty = 0; ty < zone.height; ty += 1) {
      for (let tx = 0; tx < zone.width; tx += 1) {
        const tile = zone.tiles[ty * zone.width + tx];
        if (!tile) {
          continue;
        }
        const elevY = tile.elevation * ELEVATION_HEIGHT;
        const wx = tx + 0.5;
        const groundY = elevY + 0.012;
        const wz = ty + 0.5;

        if (tile.tilled) {
          if (tile.watered) {
            wetMatrices.push({ x: wx, y: groundY, z: wz });
          } else {
            dryMatrices.push({ x: wx, y: groundY, z: wz });
          }
          if (tile.fertilized) {
            fertilizedMatrices.push({ x: wx, y: groundY + 0.012, z: wz });
          }
        }

        if (tile.crop) {
          const def = getCropDef(tile.crop.id);
          if (!def) {
            continue;
          }
          const stage = getCropVisualStage(tile.crop, def);
          const withered = Boolean(tile.crop.withered);
          const templateKey = getCropBucketKey(def.id, stage, withered);
          const templateGeom = this.templateGeometries.get(templateKey);
          if (!templateGeom) {
            continue;
          }

          const isRipe = !withered && stage === def.stages - 1;
          const isStarlight = isRipe && def.id === 'starlight_root';
          const bucketName: MergedCropBucketName = isStarlight
            ? 'emissive'
            : isRipe && LARGE_RIPE_OUTLINE_CROPS.has(def.id)
              ? 'largeRipe'
              : 'small';

          const rotY =
            ((tx * 37 + ty * 17) % 4) * (Math.PI * 0.5) +
            (((tx * 13 + ty * 29) % 7) - 3) * 0.035;
          const jitterScale = 0.95 + ((tx * 19 + ty * 31) % 11) * 0.01;
          this.tmpPos.set(wx, groundY, wz);
          this.tmpQuat.setFromEuler(this.tmpEuler.set(0, rotY, 0));
          this.tmpScale.setScalar(jitterScale);
          this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);

          const targetBuf = bucketBuffers[bucketName];
          const startVertex = targetBuf.positions.length / 3;
          this.appendTransformedGeometry(targetBuf, templateGeom, this.tmpMatrix);
          const endVertex = targetBuf.positions.length / 3;

          this.tileSlices.set(`${tx},${ty}`, {
            bucketName,
            startVertex,
            endVertex,
            baseX: wx,
            baseY: groundY,
            baseZ: wz,
          });

          if (tile.crop.harvestable && !withered) {
            this.ripeLocations.push({
              x: wx,
              y: elevY + 0.55,
              z: wz,
              seed: tx * 1.73 + ty * 2.41,
            });
          }
        }
      }
    }

    this.tilledDryMesh = this.syncTilledMesh(
      this.tilledDryMesh,
      this.tilledDryMat,
      dryMatrices,
      (cap) => {
        this.tilledDryCapacity = cap;
      },
      this.tilledDryCapacity,
    );
    this.tilledWetMesh = this.syncTilledMesh(
      this.tilledWetMesh,
      this.tilledWetMat,
      wetMatrices,
      (cap) => {
        this.tilledWetCapacity = cap;
      },
      this.tilledWetCapacity,
    );
    this.fertilizedMesh = this.syncTilledMesh(
      this.fertilizedMesh,
      this.fertilizedMat,
      fertilizedMatrices,
      (cap) => {
        this.fertilizedCapacity = cap;
      },
      this.fertilizedCapacity,
    );

    const bucketNames: readonly MergedCropBucketName[] = ['small', 'largeRipe', 'emissive'];
    for (const bucketName of bucketNames) {
      const bucket = this.mergedBuckets[bucketName];
      const buf = bucketBuffers[bucketName];
      const hasVerts = buf.positions.length > 0;
      const nextGeom = hasVerts ? this.buildMergedGeometry(buf) : createEmptyBufferGeometry();
      bucket.mesh.geometry.dispose();
      bucket.mesh.geometry = nextGeom;
      bucket.mesh.visible = hasVerts;
      bucket.restPositions = hasVerts ? new Float32Array(buf.positions) : new Float32Array(0);
    }

    if (this.activeBounces.size > 0) {
      this.applyActiveBouncesToGeometry();
    }

    this.updateSparkles(0);
  }

  update(dt: number, elapsedSeconds: number): void {
    const safeDt = Math.max(0, dt);

    if (this.activeBounces.size > 0) {
      for (const bounce of this.activeBounces.values()) {
        bounce.age += safeDt;
      }
      this.applyActiveBouncesToGeometry();
      for (const [key, bounce] of this.activeBounces) {
        if (bounce.age >= bounce.duration) {
          this.activeBounces.delete(key);
        }
      }
    }

    this.updateSparkles(elapsedSeconds);
  }

  getActiveDrawBucketCount(): number {
    let active = 0;
    if (this.tilledDryMesh.visible && this.tilledDryMesh.count > 0) active += 1;
    if (this.tilledWetMesh.visible && this.tilledWetMesh.count > 0) active += 1;
    if (this.fertilizedMesh.visible && this.fertilizedMesh.count > 0) active += 1;
    if (this.smallCropMesh.visible) active += 1;
    if (this.largeRipeMesh.visible) active += 1;
    if (this.emissiveCropMesh.visible) active += 1;
    if (this.sparkleMesh.visible && this.sparkleMesh.count > 0) {
      active += 1;
    }
    return active;
  }

  dispose(): void {
    this.tilledDryMesh.dispose();
    this.tilledWetMesh.dispose();
    this.fertilizedMesh.dispose();
    this.smallCropMesh.geometry.dispose();
    this.largeRipeMesh.geometry.dispose();
    this.emissiveCropMesh.geometry.dispose();
    this.sparkleMesh.dispose();
    this.sparkleMat.dispose();
    this.templateGeometries.clear();
    for (const geom of this.geometries) {
      geom.dispose();
    }
    for (const mat of this.materials) {
      mat.dispose();
    }
  }

  private createMergedCropMesh(
    material: PixelToonMaterial,
    layers: readonly RenderLayer[],
    castShadow: boolean,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(createEmptyBufferGeometry(), material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.visible = false;
    assignRenderLayers(mesh, layers);
    return mesh;
  }

  private appendTransformedGeometry(
    target: MergedCropBuffers,
    source: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
  ): void {
    const posAttr = source.getAttribute('position');
    const normAttr = source.getAttribute('normal');
    const uvAttr = source.getAttribute('uv');
    const colAttr = source.getAttribute('color');
    const windAttr = source.getAttribute('aWindWeight');
    const idxAttr = source.getIndex();
    const baseVertex = target.positions.length / 3;

    this.tmpNormalMatrix.getNormalMatrix(matrix);

    for (let i = 0; i < posAttr.count; i += 1) {
      this.tmpVec.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(matrix);
      this.tmpNorm
        .set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i))
        .applyMatrix3(this.tmpNormalMatrix)
        .normalize();

      target.positions.push(this.tmpVec.x, this.tmpVec.y, this.tmpVec.z);
      target.normals.push(this.tmpNorm.x, this.tmpNorm.y, this.tmpNorm.z);
      target.uvs.push(uvAttr.getX(i), uvAttr.getY(i));
      target.colors.push(colAttr.getX(i), colAttr.getY(i), colAttr.getZ(i));
      target.windWeights.push(windAttr.getX(i));
    }

    if (idxAttr) {
      for (let i = 0; i < idxAttr.count; i += 1) {
        target.indices.push(baseVertex + idxAttr.getX(i));
      }
    }
  }

  private buildMergedGeometry(buf: MergedCropBuffers): THREE.BufferGeometry {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(buf.positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(buf.normals, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uvs, 2));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(buf.colors, 3));
    geom.setAttribute('aWindWeight', new THREE.Float32BufferAttribute(buf.windWeights, 1));
    geom.setIndex(buf.indices);
    geom.computeBoundingSphere();
    return geom;
  }

  private applyActiveBouncesToGeometry(): void {
    const touchedBuckets = new Set<MergedCropBucketName>();
    for (const [key, bounce] of this.activeBounces) {
      const slice = this.tileSlices.get(key);
      if (!slice) {
        continue;
      }
      const bucket = this.mergedBuckets[slice.bucketName];
      const posAttr = bucket.mesh.geometry.getAttribute('position');
      if (!posAttr || bucket.restPositions.length === 0) {
        continue;
      }
      const arr = posAttr.array as Float32Array;
      const scale =
        bounce.age >= bounce.duration
          ? { xz: 1, y: 1 }
          : this.evaluateBounce(bounce.age / bounce.duration);

      for (let v = slice.startVertex; v < slice.endVertex; v += 1) {
        const i = v * 3;
        const rx = bucket.restPositions[i]!;
        const ry = bucket.restPositions[i + 1]!;
        const rz = bucket.restPositions[i + 2]!;
        arr[i] = slice.baseX + (rx - slice.baseX) * scale.xz;
        arr[i + 1] = slice.baseY + (ry - slice.baseY) * scale.y;
        arr[i + 2] = slice.baseZ + (rz - slice.baseZ) * scale.xz;
      }
      touchedBuckets.add(slice.bucketName);
    }

    for (const bucketName of touchedBuckets) {
      const posAttr = this.mergedBuckets[bucketName].mesh.geometry.getAttribute('position');
      if (posAttr) {
        posAttr.needsUpdate = true;
      }
    }
  }

  private updateSparkles(elapsedSeconds: number): void {
    const count = Math.min(MAX_RIPE_SPARKLES, this.ripeLocations.length);
    if (count === 0) {
      this.sparkleMesh.visible = false;
      this.sparkleMesh.count = 0;
      return;
    }
    for (let i = 0; i < count; i += 1) {
      const loc = this.ripeLocations[i]!;
      const cycle = (elapsedSeconds * 1.15 + loc.seed) % 1.4;
      const t = cycle / 1.4;
      const sx = loc.x + Math.sin(elapsedSeconds * 2.2 + loc.seed) * 0.22;
      const sy = loc.y + t * 0.45;
      const sz = loc.z + Math.cos(elapsedSeconds * 1.9 + loc.seed) * 0.22;
      const pulse = Math.sin(t * Math.PI);
      this.tmpPos.set(sx, sy, sz);
      this.tmpQuat.setFromEuler(this.tmpEuler.set(0, elapsedSeconds * 2.5 + loc.seed, 0));
      this.tmpScale.setScalar(Math.max(0.01, pulse * 1.15));
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.sparkleMesh.setMatrixAt(i, this.tmpMatrix);
    }
    this.sparkleMesh.count = count;
    this.sparkleMesh.visible = true;
    this.sparkleMesh.instanceMatrix.needsUpdate = true;
  }

  private evaluateBounce(progress: number): { xz: number; y: number } {
    const squash = Math.sin(progress * Math.PI * 2.5) * Math.exp(-progress * 4.2) * 0.28;
    return {
      xz: 1 + squash * 0.55,
      y: Math.max(0.65, 1 - squash),
    };
  }

  private syncTilledMesh(
    mesh: THREE.InstancedMesh,
    mat: PixelToonMaterial,
    items: ReadonlyArray<{ x: number; y: number; z: number }>,
    setCap: (cap: number) => void,
    currentCap: number,
  ): THREE.InstancedMesh {
    let targetMesh = mesh;
    if (items.length === 0) {
      targetMesh.visible = false;
      targetMesh.count = 0;
      return targetMesh;
    }

    if (items.length > currentCap) {
      let nextCap = currentCap;
      while (nextCap < items.length) {
        nextCap *= 2;
      }
      const geom = targetMesh.geometry;
      this.group.remove(targetMesh);
      targetMesh.dispose();
      targetMesh = new THREE.InstancedMesh(geom, mat, nextCap);
      targetMesh.receiveShadow = true;
      targetMesh.frustumCulled = false;
      assignRenderLayers(targetMesh, [LAYER_OPAQUE]);
      this.group.add(targetMesh);
      setCap(nextCap);
    }

    this.tmpQuat.identity();
    this.tmpScale.set(1, 1, 1);
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i]!;
      this.tmpPos.set(item.x, item.y, item.z);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      targetMesh.setMatrixAt(i, this.tmpMatrix);
    }
    targetMesh.count = items.length;
    targetMesh.visible = true;
    targetMesh.instanceMatrix.needsUpdate = true;
    return targetMesh;
  }

  private buildTilledTileGeometry(slot: { col: number; row: number }): THREE.BufferGeometry {
    const half = 0.47;
    const uv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, slot, 0, 0, 16, 16);
    const geom = new THREE.BufferGeometry();
    const positions = new Float32Array([
      -half, 0, -half,
      half, 0, -half,
      half, 0, half,
      -half, 0, half,
    ]);
    const normals = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]);
    const uvs = new Float32Array([uv.u0, uv.v0, uv.u1, uv.v0, uv.u1, uv.v1, uv.u0, uv.v1]);
    const aWindWeight = new Float32Array([0, 0, 0, 0]);

    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geom.setAttribute('aWindWeight', new THREE.BufferAttribute(aWindWeight, 1));
    geom.setIndex([0, 2, 1, 0, 3, 2]);
    geom.computeBoundingSphere();
    return geom;
  }

  private buildFertilizedFlecksGeometry(): THREE.BufferGeometry {
    const b = new CropGeomBuilder();
    const flecks: ReadonlyArray<readonly [number, number, string]> = [
      [-PX * 4.5, -PX * 4.0, PALETTE.sunflowerGold],
      [PX * 4.2, -PX * 3.5, PALETTE.warmLantern],
      [-PX * 2.2, PX * 1.5, PALETTE.autumnOchre],
      [PX * 2.8, PX * 3.8, PALETTE.sunflowerGold],
      [-PX * 5.0, PX * 4.5, PALETTE.fireflyGlow],
      [PX * 5.2, -PX * 0.5, PALETTE.autumnOchre],
    ];
    for (const [fx, fz, col] of flecks) {
      b.addBox(fx, PX * 0.25, fz, PX * 1.4, PX * 0.45, PX * 1.4, col, { windBaseY: null });
    }
    return b.build();
  }
}

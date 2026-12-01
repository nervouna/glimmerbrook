import * as THREE from 'three';
import type { FestivalId } from '../content/festivals';
import { PALETTE } from '../content/palette';
import { PORCH_HEIGHT } from '../game/collision';
import { getActiveFestivalInZone } from '../sim/festivals';
import type { WorldState } from '../sim/state';
import type { PointLightSource, SharedLightingUniforms } from './LightingController';
import { PixelToonMaterial } from './PixelToonMaterial';
import { LAYER_EMISSIVE, LAYER_OPAQUE, LAYER_OUTLINE, assignRenderLayers } from './layers';

const PX = 1 / 16;

class FestivalGeomBuilder {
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

  get hasGeometry(): boolean {
    return this.indices.length > 0;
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

interface FestivalSetVisual {
  readonly group: THREE.Group;
  readonly meshCount: number;
  readonly pointLights: PointLightSource[];
}

function addPicnicBlanket(
  solid: FestivalGeomBuilder,
  cx: number,
  cz: number,
  tilesW: number,
  tilesD: number,
): void {
  const cell = 0.44;
  const cols = Math.round((tilesW * 0.9) / cell);
  const rows = Math.round((tilesD * 0.9) / cell);
  const startX = cx - (cols * cell) * 0.5 + cell * 0.5;
  const startZ = cz - (rows * cell) * 0.5 + cell * 0.5;

  solid.addBox(cx, 0.015, cz, cols * cell + 0.1, 0.03, rows * cell + 0.1, PALETTE.creamPlaster);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const col = (r + c) % 2 === 0 ? PALETTE.blossomPink : PALETTE.creamPlaster;
      solid.addBox(startX + c * cell, 0.036, startZ + r * cell, cell, 0.018, cell, col);
    }
  }

  // Woven picnic basket + warm cushions
  solid.addBox(cx - 0.36, 0.17, cz - 0.25, 0.42, 0.26, 0.32, PALETTE.warmCedar);
  solid.addBox(cx - 0.36, 0.31, cz - 0.25, 0.46, 0.06, 0.35, PALETTE.sunflowerGold);
  solid.addBox(cx + 0.36, 0.08, cz + 0.22, 0.32, 0.08, 0.32, PALETTE.blossomLight);
  solid.addBox(cx - 0.28, 0.08, cz + 0.35, 0.32, 0.08, 0.32, PALETTE.sunflowerGold);
  solid.addBox(cx + 0.18, 0.1, cz - 0.12, 0.28, 0.06, 0.28, PALETTE.creamPlaster);
  solid.addBox(cx + 0.18, 0.15, cz - 0.12, 0.16, 0.08, 0.16, PALETTE.roofTerracotta);
}

function addBlossomArch(
  solid: FestivalGeomBuilder,
  emissive: FestivalGeomBuilder,
  cx: number,
  cz: number,
  span: number,
  rotateY90: boolean,
): void {
  const half = span * 0.5;
  const postPositions = rotateY90
    ? [
        [cx, cz - half],
        [cx, cz + half],
      ]
    : [
        [cx - half, cz],
        [cx + half, cz],
      ];

  for (const [px, pz] of postPositions) {
    solid.addBox(px!, 1.25, pz!, PX * 3, 2.5, PX * 3, PALETTE.warmBark);
    solid.addBox(px!, 0.16, pz!, PX * 5, 0.32, PX * 5, PALETTE.stone);
    solid.addBox(px!, 2.25, pz!, PX * 7, PX * 6, PX * 7, PALETTE.blossomPink, {
      windBaseY: 2.0,
      windGain: 0.4,
    });
  }

  if (rotateY90) {
    solid.addBox(cx, 2.48, cz, PX * 3, PX * 3, span + 0.36, PALETTE.warmCedar);
    solid.addBox(cx, 2.66, cz, PX * 6, PX * 5, span + 0.42, PALETTE.blossomPink, {
      windBaseY: 2.35,
      windGain: 0.45,
    });
    solid.addBox(cx, 2.78, cz, PX * 4, PX * 4, span * 0.72, PALETTE.blossomLight, {
      windBaseY: 2.35,
      windGain: 0.45,
    });
    for (const dz of [-0.7, 0, 0.7]) {
      emissive.addBox(cx, 2.3, cz + dz, PX * 2.5, PX * 2.5, PX * 2.5, PALETTE.warmLantern);
    }
  } else {
    solid.addBox(cx, 2.48, cz, span + 0.36, PX * 3, PX * 3, PALETTE.warmCedar);
    solid.addBox(cx, 2.66, cz, span + 0.42, PX * 5, PX * 6, PALETTE.blossomPink, {
      windBaseY: 2.35,
      windGain: 0.45,
    });
    solid.addBox(cx, 2.78, cz, span * 0.72, PX * 4, PX * 4, PALETTE.blossomLight, {
      windBaseY: 2.35,
      windGain: 0.45,
    });
    for (const dx of [-0.7, 0, 0.7]) {
      emissive.addBox(cx + dx, 2.3, cz, PX * 2.5, PX * 2.5, PX * 2.5, PALETTE.warmLantern);
    }
  }
}

function addFestivalStandTable(
  solid: FestivalGeomBuilder,
  cx: number,
  cz: number,
  clothPrimary: string,
  clothSecondary: string,
): void {
  // Timber legs & frame
  for (const [lx, lz] of [
    [cx - 0.72, cz - 0.32],
    [cx + 0.72, cz - 0.32],
    [cx - 0.72, cz + 0.32],
    [cx + 0.72, cz + 0.32],
  ] as const) {
    solid.addBox(lx, 0.32, lz, PX * 2.5, 0.64, PX * 2.5, PALETTE.warmBark);
  }
  solid.addBox(cx, 0.66, cz, 1.72, 0.12, 0.92, PALETTE.warmCedar);
  solid.addBox(cx, 0.73, cz, 1.54, 0.05, 0.78, clothPrimary);
  solid.addBox(cx, 0.75, cz, 0.54, 0.04, 0.82, clothSecondary);
}

function addGarlandSpan(
  solid: FestivalGeomBuilder,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  sag: number,
  count: number,
  colors: readonly string[],
): void {
  for (let i = 0; i < count; i += 1) {
    const t = (i + 0.5) / count;
    const gx = x0 + (x1 - x0) * t;
    const gz = z0 + (z1 - z0) * t;
    const gy = y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * sag;
    const col = colors[i % colors.length]!;
    solid.addBox(gx, gy + 0.08, gz, 0.32, 0.05, 0.05, PALETTE.warmBark, {
      windBaseY: gy - 0.2,
      windGain: 0.45,
    });
    solid.addBox(gx, gy - 0.04, gz, 0.2, 0.18, 0.08, col, {
      windBaseY: gy - 0.25,
      windGain: 0.6,
    });
  }
}

function buildBlossomPicnicSet(pointLights: PointLightSource[]): {
  solid: FestivalGeomBuilder;
  emissive: FestivalGeomBuilder;
} {
  const solid = new FestivalGeomBuilder();
  const emissive = new FestivalGeomBuilder();

  addPicnicBlanket(solid, 12.0, 14.0, 2.0, 2.0);
  addPicnicBlanket(solid, 20.0, 14.0, 2.0, 2.0);
  addPicnicBlanket(solid, 16.0, 10.4, 2.2, 1.5);

  addBlossomArch(solid, emissive, 16.0, 10.6, 2.7, false);
  addBlossomArch(solid, emissive, 10.7, 14.0, 2.5, true);
  addBlossomArch(solid, emissive, 21.3, 14.0, 2.5, true);

  // Central Picnic Basket Table at (16.0, 17.5)
  addFestivalStandTable(solid, 16.0, 17.5, PALETTE.creamPlaster, PALETTE.blossomPink);
  solid.addBox(15.55, 0.88, 17.5, 0.42, 0.24, 0.34, PALETTE.warmCedar);
  solid.addBox(15.55, 1.01, 17.5, 0.46, 0.06, 0.36, PALETTE.sunflowerGold);
  solid.addBox(16.02, 0.85, 17.46, 0.28, 0.14, 0.28, PALETTE.sunflowerGold);
  solid.addBox(16.45, 0.86, 17.52, 0.22, 0.18, 0.22, PALETTE.waterShallow);
  solid.addBox(16.45, 0.99, 17.52, 0.28, 0.14, 0.28, PALETTE.blossomPink);

  pointLights.push(
    {
      id: 'fest_picnic_center',
      position: new THREE.Vector3(16.0, 2.2, 10.6),
      color: PALETTE.warmLantern,
      radius: 6.0,
      intensity: 0.75,
      emissiveScaled: true,
    },
    {
      id: 'fest_picnic_stand',
      position: new THREE.Vector3(16.0, 1.5, 17.5),
      color: PALETTE.blossomLight,
      radius: 5.0,
      intensity: 0.65,
      emissiveScaled: true,
    },
  );

  return { solid, emissive };
}

function buildFireflyDerbySet(pointLights: PointLightSource[]): {
  solid: FestivalGeomBuilder;
  emissive: FestivalGeomBuilder;
} {
  const solid = new FestivalGeomBuilder();
  const emissive = new FestivalGeomBuilder();

  // Festive amber river lanterns lining the wooden fishing pier (y = PORCH_HEIGHT)
  const pierLanternSpots: ReadonlyArray<readonly [number, number]> = [
    [13.7, 12.14],
    [15.5, 12.14],
    [17.3, 12.14],
    [13.7, 13.86],
    [15.5, 13.86],
  ];
  for (const [lx, lz] of pierLanternSpots) {
    solid.addBox(lx, PORCH_HEIGHT + 0.56, lz, PX * 2, 1.12, PX * 2, PALETTE.warmBark);
    solid.addBox(lx, PORCH_HEIGHT + 1.16, lz, PX * 4.5, PX * 1.5, PX * 4.5, PALETTE.slate);
    emissive.addBox(lx, PORCH_HEIGHT + 0.98, lz, PX * 3.5, PX * 3.5, PX * 3.5, PALETTE.warmLantern);
  }

  // Red-and-gold derby banner posts flanking pier & meadow
  const bannerPosts: ReadonlyArray<readonly [number, number]> = [
    [12.85, 11.75],
    [12.85, 14.25],
    [10.2, 10.5],
    [10.2, 15.5],
  ];
  for (let i = 0; i < bannerPosts.length; i += 1) {
    const [bx, bz] = bannerPosts[i]!;
    solid.addBox(bx, 1.05, bz, PX * 2.5, 2.1, PX * 2.5, PALETTE.warmCedar);
    solid.addBox(bx + 0.22, 1.98, bz, 0.54, PX * 1.8, PX * 1.8, PALETTE.sunflowerGold);
    solid.addBox(
      bx + 0.25,
      1.58,
      bz,
      0.42,
      0.72,
      0.07,
      i % 2 === 0 ? PALETTE.mapleCrimson : PALETTE.sunflowerGold,
      { windBaseY: 1.15, windGain: 0.55 },
    );
    solid.addBox(bx + 0.25, 1.38, bz, 0.28, 0.24, 0.08, PALETTE.sunflowerGold, {
      windBaseY: 1.15,
      windGain: 0.55,
    });
  }

  // Sora's Judge Weigh-In Stand at (12.5, 14.5)
  solid.addBox(12.5, 0.34, 14.5, 0.92, 0.68, 0.92, PALETTE.warmCedar);
  solid.addBox(12.5, 0.72, 14.5, 0.98, 0.08, 0.98, PALETTE.mapleCrimson);
  solid.addBox(12.5, 0.77, 14.5, 0.52, 0.05, 0.88, PALETTE.sunflowerGold);
  // Weigh scale + fish ice basin + judge lantern
  solid.addBox(12.35, 0.95, 14.42, 0.14, 0.36, 0.14, PALETTE.slate);
  solid.addBox(12.35, 1.12, 14.42, 0.38, 0.06, 0.12, PALETTE.sunflowerGold);
  solid.addBox(12.68, 0.84, 14.62, 0.34, 0.14, 0.3, PALETTE.waterShallow);
  emissive.addBox(12.68, 1.02, 14.28, PX * 3, PX * 3.5, PX * 3, PALETTE.fireflyGlow);

  pointLights.push(
    {
      id: 'fest_derby_pier_a',
      position: new THREE.Vector3(14.6, 1.35, 13.0),
      color: PALETTE.warmLantern,
      radius: 6.5,
      intensity: 0.95,
      emissiveScaled: false,
    },
    {
      id: 'fest_derby_pier_b',
      position: new THREE.Vector3(16.9, 1.35, 13.0),
      color: PALETTE.warmLantern,
      radius: 6.5,
      intensity: 0.95,
      emissiveScaled: false,
    },
    {
      id: 'fest_derby_judge',
      position: new THREE.Vector3(12.5, 1.3, 14.5),
      color: PALETTE.fireflyGlow,
      radius: 5.5,
      intensity: 0.85,
      emissiveScaled: false,
    },
  );

  return { solid, emissive };
}

function addHarvestDisplayStall(
  solid: FestivalGeomBuilder,
  emissive: FestivalGeomBuilder,
  cx: number,
  cz: number,
  flipX: boolean,
): void {
  const dir = flipX ? -1 : 1;
  // Counter + timber corner posts
  solid.addBox(cx, 0.42, cz, 1.56, 0.84, 1.24, PALETTE.warmCedar);
  solid.addBox(cx, 0.86, cz, 1.66, 0.08, 1.34, PALETTE.autumnOchre);
  for (const [dx, dz] of [
    [-0.72, -0.56],
    [0.72, -0.56],
    [-0.72, 0.56],
    [0.72, 0.56],
  ] as const) {
    solid.addBox(cx + dx, 1.32, cz + dz, PX * 2.2, 1.84, PX * 2.2, PALETTE.warmBark);
  }

  // Striped ochre & crimson awning canopy
  for (let i = 0; i < 4; i += 1) {
    const az = cz - 0.5 + i * 0.34;
    const stripe = i % 2 === 0 ? PALETTE.autumnOchre : PALETTE.mapleCrimson;
    solid.addBox(cx, 2.26, az, 1.84, 0.16, 0.35, stripe);
  }

  // Golden pumpkins & wheat sheaves piled on counter
  solid.addBox(cx - 0.38 * dir, 1.08, cz - 0.22, 0.38, 0.34, 0.38, PALETTE.autumnOchre);
  solid.addBox(cx - 0.38 * dir, 1.28, cz - 0.22, 0.1, 0.1, 0.1, PALETTE.springLeafDark);
  solid.addBox(cx + 0.28 * dir, 1.05, cz + 0.2, 0.32, 0.28, 0.32, PALETTE.sunflowerGold);
  solid.addBox(cx + 0.28 * dir, 1.22, cz + 0.2, 0.08, 0.08, 0.08, PALETTE.springLeafDark);
  // Wheat sheaf bundle beside stall
  solid.addBox(cx + 0.92 * dir, 0.38, cz + 0.35, 0.34, 0.76, 0.34, PALETTE.sunflowerGold);
  solid.addBox(cx + 0.92 * dir, 0.42, cz + 0.35, 0.38, 0.1, 0.38, PALETTE.mapleCrimson);

  emissive.addBox(cx, 2.04, cz + 0.48, PX * 3, PX * 3.5, PX * 3, PALETTE.warmLantern);
}

function buildHarvestTastingSet(pointLights: PointLightSource[]): {
  solid: FestivalGeomBuilder;
  emissive: FestivalGeomBuilder;
} {
  const solid = new FestivalGeomBuilder();
  const emissive = new FestivalGeomBuilder();

  addHarvestDisplayStall(solid, emissive, 11.8, 13.2, false);
  addHarvestDisplayStall(solid, emissive, 20.2, 13.2, true);

  // Warm autumn garlands across the plaza
  const autumnColors = [PALETTE.autumnOchre, PALETTE.mapleCrimson, PALETTE.sunflowerGold] as const;
  addGarlandSpan(solid, 13.5, 2.35, 11.5, 18.5, 2.35, 11.5, 0.42, 10, autumnColors);
  addGarlandSpan(solid, 13.5, 2.35, 16.5, 18.5, 2.35, 16.5, 0.42, 10, autumnColors);

  // Central Showcase Judging Table at (16.0, 17.5)
  addFestivalStandTable(solid, 16.0, 17.5, PALETTE.creamPlaster, PALETTE.autumnOchre);
  solid.addBox(16.0, 0.96, 17.5, 0.44, 0.38, 0.44, PALETTE.autumnOchre);
  solid.addBox(16.0, 1.18, 17.5, 0.12, 0.12, 0.12, PALETTE.springLeafDark);
  solid.addBox(15.48, 0.88, 17.52, 0.24, 0.24, 0.24, PALETTE.mapleCrimson);
  solid.addBox(16.52, 0.88, 17.48, 0.26, 0.22, 0.26, PALETTE.sunflowerGold);

  pointLights.push(
    {
      id: 'fest_harvest_west',
      position: new THREE.Vector3(11.8, 2.0, 13.7),
      color: PALETTE.warmLantern,
      radius: 6.5,
      intensity: 0.9,
      emissiveScaled: true,
    },
    {
      id: 'fest_harvest_east',
      position: new THREE.Vector3(20.2, 2.0, 13.7),
      color: PALETTE.warmLantern,
      radius: 6.5,
      intensity: 0.9,
      emissiveScaled: true,
    },
  );

  return { solid, emissive };
}

function addWinterBrazier(
  solid: FestivalGeomBuilder,
  emissive: FestivalGeomBuilder,
  cx: number,
  cz: number,
): void {
  solid.addBox(cx, 0.14, cz, 0.72, 0.28, 0.72, PALETTE.darkStone);
  solid.addBox(cx, 0.42, cz, 0.56, 0.28, 0.56, PALETTE.stone);
  solid.addBox(cx, 0.64, cz, 0.68, 0.18, 0.68, PALETTE.slate);
  solid.addBox(cx, 0.76, cz, 0.76, 0.12, 0.76, PALETTE.darkStone);
  emissive.addBox(cx, 0.86, cz, 0.48, 0.2, 0.48, PALETTE.hearthOrange);
  emissive.addBox(cx, 1.02, cz, 0.28, 0.22, 0.28, PALETTE.warmLantern);
  emissive.addBox(cx, 1.18, cz, 0.14, 0.16, 0.14, PALETTE.fireflyGlow);
}

function addWinterStall(
  solid: FestivalGeomBuilder,
  emissive: FestivalGeomBuilder,
  cx: number,
  cz: number,
): void {
  solid.addBox(cx, 0.42, cz, 1.56, 0.84, 1.24, PALETTE.warmBark);
  solid.addBox(cx, 0.86, cz, 1.66, 0.08, 1.34, PALETTE.creamPlaster);
  for (const [dx, dz] of [
    [-0.72, -0.56],
    [0.72, -0.56],
    [-0.72, 0.56],
    [0.72, 0.56],
  ] as const) {
    solid.addBox(cx + dx, 1.32, cz + dz, PX * 2.2, 1.84, PX * 2.2, PALETTE.warmCedar);
  }
  for (let i = 0; i < 4; i += 1) {
    const az = cz - 0.5 + i * 0.34;
    const stripe = i % 2 === 0 ? PALETTE.winterPine : PALETTE.roofTerracotta;
    solid.addBox(cx, 2.24, az, 1.84, 0.14, 0.35, stripe);
  }
  // Thick snow-dusted roof cap
  solid.addBox(cx, 2.36, cz, 1.88, 0.12, 1.44, PALETTE.snowHighlight);
  // Warm spiced mugs & preserve jars
  solid.addBox(cx - 0.35, 0.99, cz, 0.24, 0.2, 0.24, PALETTE.mapleCrimson);
  solid.addBox(cx + 0.28, 1.01, cz + 0.12, 0.26, 0.24, 0.26, PALETTE.iceBlue);
  emissive.addBox(cx - 0.45, 1.98, cz + 0.48, PX * 3.5, PX * 4, PX * 3.5, PALETTE.warmLantern);
  emissive.addBox(cx + 0.45, 1.98, cz + 0.48, PX * 3.5, PX * 4, PX * 3.5, PALETTE.hearthOrange);
}

function buildLanternNightSet(pointLights: PointLightSource[]): {
  solid: FestivalGeomBuilder;
  emissive: FestivalGeomBuilder;
} {
  const solid = new FestivalGeomBuilder();
  const emissive = new FestivalGeomBuilder();

  const brazierCoords: ReadonlyArray<readonly [number, number]> = [
    [12.4, 11.8],
    [19.6, 11.8],
    [12.4, 16.2],
    [19.6, 16.2],
  ];
  for (let i = 0; i < brazierCoords.length; i += 1) {
    const [bx, bz] = brazierCoords[i]!;
    addWinterBrazier(solid, emissive, bx, bz);
    pointLights.push({
      id: `fest_winter_brazier_${i}`,
      position: new THREE.Vector3(bx, 1.25, bz),
      color: PALETTE.hearthOrange,
      radius: 8.5,
      intensity: 1.35,
      emissiveScaled: false,
    });
  }

  addWinterStall(solid, emissive, 11.8, 13.6);
  addWinterStall(solid, emissive, 20.2, 13.6);

  // Central Wish Lantern Offering Stand at (16.0, 17.5)
  addFestivalStandTable(solid, 16.0, 17.5, PALETTE.creamPlaster, PALETTE.roofTerracotta);
  solid.addBox(15.5, 0.8, 17.5, 0.42, 0.06, 0.34, PALETTE.creamPlaster);
  solid.addBox(16.48, 0.82, 17.5, 0.24, 0.14, 0.24, PALETTE.warmCedar);
  emissive.addBox(16.0, 1.06, 17.5, 0.4, 0.48, 0.4, PALETTE.warmLantern);
  solid.addBox(16.0, 1.32, 17.5, 0.3, 0.06, 0.3, PALETTE.roofTerracotta);
  emissive.addBox(16.0, 0.86, 17.5, 0.16, 0.12, 0.16, PALETTE.fireflyGlow);

  return { solid, emissive };
}

export class FestivalRenderer {
  readonly group = new THREE.Group();
  private readonly sharedUniforms: SharedLightingUniforms;
  private readonly sets = new Map<FestivalId, FestivalSetVisual>();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private activeFestivalId: FestivalId | null = null;

  constructor(sharedUniforms: SharedLightingUniforms) {
    this.sharedUniforms = sharedUniforms;
    this.group.visible = false;
  }

  getActiveFestivalId(): FestivalId | null {
    return this.activeFestivalId;
  }

  getMeshCount(): number {
    if (!this.activeFestivalId) {
      return 0;
    }
    return this.sets.get(this.activeFestivalId)?.meshCount ?? 0;
  }

  getPointLights(): readonly PointLightSource[] {
    if (!this.activeFestivalId) {
      return [];
    }
    return this.sets.get(this.activeFestivalId)?.pointLights ?? [];
  }

  sync(world: WorldState): boolean {
    const activeFest = getActiveFestivalInZone(world);
    const nextId = activeFest?.id ?? null;

    if (nextId === this.activeFestivalId) {
      return false;
    }

    this.activeFestivalId = nextId;
    for (const [id, setVisual] of this.sets.entries()) {
      setVisual.group.visible = id === nextId;
    }

    if (!nextId) {
      this.group.visible = false;
      return true;
    }

    if (!this.sets.has(nextId)) {
      const created = this.buildSetForFestival(nextId);
      this.sets.set(nextId, created);
      this.group.add(created.group);
    }

    const activeSet = this.sets.get(nextId)!;
    activeSet.group.visible = true;
    this.group.visible = true;
    return true;
  }

  dispose(): void {
    for (const geom of this.geometries) {
      geom.dispose();
    }
    for (const mat of this.materials) {
      mat.dispose();
    }
    this.sets.clear();
  }

  private buildSetForFestival(id: FestivalId): FestivalSetVisual {
    const pointLights: PointLightSource[] = [];
    const built =
      id === 'blossom_picnic'
        ? buildBlossomPicnicSet(pointLights)
        : id === 'firefly_derby'
          ? buildFireflyDerbySet(pointLights)
          : id === 'harvest_tasting'
            ? buildHarvestTastingSet(pointLights)
            : buildLanternNightSet(pointLights);

    const subGroup = new THREE.Group();
    let meshCount = 0;

    if (built.solid.hasGeometry) {
      const solidGeom = built.solid.build();
      this.geometries.push(solidGeom);
      const solidMat = new PixelToonMaterial({
        sharedUniforms: this.sharedUniforms,
        vertexColors: true,
        outlineObjectId: 58,
        windAmp: 0.028,
        windFreq: 2.35,
        useWindAttribute: true,
        receiveShadow: true,
      });
      this.materials.push(solidMat);
      const solidMesh = new THREE.Mesh(solidGeom, solidMat);
      solidMesh.castShadow = true;
      solidMesh.receiveShadow = true;
      assignRenderLayers(solidMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
      subGroup.add(solidMesh);
      meshCount += 1;
    }

    if (built.emissive.hasGeometry) {
      const emGeom = built.emissive.build();
      this.geometries.push(emGeom);
      const emMat = new PixelToonMaterial({
        sharedUniforms: this.sharedUniforms,
        vertexColors: true,
        emissive: PALETTE.warmLantern,
        emissiveIntensity: id === 'lantern_night' ? 1.62 : 1.38,
        emissiveNightScaled: id === 'blossom_picnic' || id === 'harvest_tasting',
        receiveShadow: false,
      });
      this.materials.push(emMat);
      const emMesh = new THREE.Mesh(emGeom, emMat);
      emMesh.castShadow = false;
      emMesh.receiveShadow = false;
      assignRenderLayers(emMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
      subGroup.add(emMesh);
      meshCount += 1;
    }

    return {
      group: subGroup,
      meshCount,
      pointLights,
    };
  }
}

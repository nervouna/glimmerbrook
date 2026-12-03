import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import { ZONE_STAIR_RUNS } from '../game/collision';
import type { TileGround, ZoneLayoutPropKind, ZoneState } from '../sim/state';
import type { SharedLightingUniforms } from './LightingController';
import {
  SLOT_GUTTER_PX,
  SLOT_INNER_SIZE,
  SLOT_STRIDE_PX,
  TERRAIN_ATLAS_SPEC,
} from './PixelTextures';
import {
  PixelToonMaterial,
  type PixelToonMaterialOptions,
  buildPixelToonFragmentShader,
  buildPixelToonVertexShader,
} from './PixelToonMaterial';

export const TerrainGridEncoding = {
  materialIds: {
    grass: 0,
    dirt: 1,
    stone: 2,
    wood: 3,
    water: 4,
  },
  flags: {
    crisp: 1,
    water: 2,
  },
} as const;

export const DEFAULT_TERRAIN_GRID_MARGIN = 15;

const NON_BUILDING_PROP_KINDS = new Set<ZoneLayoutPropKind>([
  'lantern_post',
  'signpost',
  'flower_planter',
  'sora_easel',
  'rest_bench',
  'curio_display',
]);

export interface TerrainGridCellInput {
  readonly ground: TileGround;
  readonly elevation: number;
}

export interface BuildTerrainGridTextureOptions {
  readonly zone: ZoneState;
  readonly minGridX?: number;
  readonly maxGridX?: number;
  readonly minGridY?: number;
  readonly maxGridY?: number;
  readonly margin?: number;
  readonly getCell: (tx: number, ty: number) => TerrainGridCellInput | undefined;
  readonly isChannel?: (tx: number, ty: number, cell: TerrainGridCellInput) => boolean;
  readonly isCrispTile?: (tx: number, ty: number, cell: TerrainGridCellInput) => boolean;
}

export function buildTerrainGridTexture(options: BuildTerrainGridTextureOptions): THREE.DataTexture {
  const { zone } = options;
  const margin = options.margin ?? DEFAULT_TERRAIN_GRID_MARGIN;
  const minGridX = options.minGridX ?? -margin;
  const maxGridX = options.maxGridX ?? zone.width + margin;
  const minGridY = options.minGridY ?? -margin;
  const maxGridY = options.maxGridY ?? zone.height + margin;
  const gridW = Math.max(1, maxGridX - minGridX);
  const gridH = Math.max(1, maxGridY - minGridY);

  const crispPlayable = new Uint8Array(zone.width * zone.height);

  for (const prop of zone.props) {
    if (prop.walkable || NON_BUILDING_PROP_KINDS.has(prop.kind)) {
      continue;
    }
    const xEnd = Math.min(zone.width, prop.x + prop.width);
    const yEnd = Math.min(zone.height, prop.y + prop.height);
    for (let py = Math.max(0, prop.y); py < yEnd; py += 1) {
      for (let px = Math.max(0, prop.x); px < xEnd; px += 1) {
        crispPlayable[py * zone.width + px] = 1;
      }
    }
  }

  for (const run of ZONE_STAIR_RUNS) {
    if (run.zoneId !== zone.id) continue;
    const xEnd = Math.min(zone.width - 1, run.xMax);
    for (let px = Math.max(0, run.xMin); px <= xEnd; px += 1) {
      if (run.stairY >= 0 && run.stairY < zone.height) {
        crispPlayable[run.stairY * zone.width + px] = 1;
      }
      if (run.landingY >= 0 && run.landingY < zone.height) {
        crispPlayable[run.landingY * zone.width + px] = 1;
      }
    }
  }

  for (let ty = 0; ty < zone.height; ty += 1) {
    for (let tx = 0; tx < zone.width; tx += 1) {
      const cell = options.getCell(tx, ty);
      if (!cell) continue;
      if (cell.ground === 'wood' || cell.ground === 'bridge') {
        crispPlayable[ty * zone.width + tx] = 1;
        continue;
      }
      if (cell.ground === 'water') continue;
      for (const [dx, dy] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ] as const) {
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || nx >= zone.width || ny < 0 || ny >= zone.height) continue;
        const neighbor = options.getCell(nx, ny);
        if (neighbor && (neighbor.ground === 'bridge' || neighbor.ground === 'wood')) {
          crispPlayable[ty * zone.width + tx] = 1;
          break;
        }
      }
    }
  }

  const data = new Uint8Array(gridW * gridH * 4);
  for (let ty = minGridY; ty < maxGridY; ty += 1) {
    for (let tx = minGridX; tx < maxGridX; tx += 1) {
      const cell = options.getCell(tx, ty);
      const outIdx = ((ty - minGridY) * gridW + (tx - minGridX)) * 4;
      if (!cell) {
        data[outIdx] = TerrainGridEncoding.materialIds.grass;
        data[outIdx + 1] = 0;
        data[outIdx + 2] = 0;
        data[outIdx + 3] = 255;
        continue;
      }

      const channel = options.isChannel ? options.isChannel(tx, ty, cell) : false;
      let matId: number;
      if (cell.ground === 'wood') {
        matId = TerrainGridEncoding.materialIds.wood;
      } else if (cell.ground === 'water' || (channel && cell.ground === 'bridge')) {
        matId = TerrainGridEncoding.materialIds.water;
      } else if (cell.ground === 'stone' || cell.ground === 'bridge') {
        matId = TerrainGridEncoding.materialIds.stone;
      } else if (cell.ground === 'dirt') {
        matId = TerrainGridEncoding.materialIds.dirt;
      } else {
        matId = TerrainGridEncoding.materialIds.grass;
      }

      const inPlayable = tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height;
      const isCrisp =
        (inPlayable && crispPlayable[ty * zone.width + tx] === 1) ||
        cell.ground === 'wood' ||
        cell.ground === 'bridge' ||
        (options.isCrispTile ? options.isCrispTile(tx, ty, cell) : false);
      const isWaterFlag = cell.ground === 'water' || channel;

      let flags = 0;
      if (isCrisp) flags |= TerrainGridEncoding.flags.crisp;
      if (isWaterFlag) flags |= TerrainGridEncoding.flags.water;

      data[outIdx] = matId;
      data[outIdx + 1] = Math.max(0, Math.min(3, Math.round(cell.elevation)));
      data[outIdx + 2] = flags;
      data[outIdx + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(
    data,
    gridW,
    gridH,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

export interface TerrainSplatSampleCell {
  readonly materialId: number;
  readonly elevation: number;
  readonly crisp?: boolean;
}

export interface TerrainSplatWeights {
  readonly grass: number;
  readonly dirt: number;
  readonly stone: number;
  readonly kernelRadius: number;
}

export function evaluateTerrainSplatWeights(
  wx: number,
  wz: number,
  getCell: (tx: number, ty: number) => TerrainSplatSampleCell | undefined,
  options?: { readonly snapToTexel?: boolean },
): TerrainSplatWeights {
  const sampleX = options?.snapToTexel === false ? wx : (Math.floor(wx * 16) + 0.5) / 16;
  const sampleZ = options?.snapToTexel === false ? wz : (Math.floor(wz * 16) + 0.5) / 16;
  const baseTx = Math.floor(sampleX);
  const baseTz = Math.floor(sampleZ);
  const baseCell = getCell(baseTx, baseTz);

  if (!baseCell) {
    return { grass: 1, dirt: 0, stone: 0, kernelRadius: 1.28 };
  }

  let hasCrisp = Boolean(baseCell.crisp);
  for (let dz = -1; dz <= 1 && !hasCrisp; dz += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dz === 0) continue;
      const neighbor = getCell(baseTx + dx, baseTz + dz);
      if (neighbor && neighbor.elevation === baseCell.elevation && neighbor.crisp) {
        hasCrisp = true;
        break;
      }
    }
  }

  const kernelRadius = hasCrisp ? 0.88 : 1.28;
  let wGrass = 0;
  let wDirt = 0;
  let wStone = 0;
  let totalWeight = 0;

  for (let dz = -1; dz <= 1; dz += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const nx = baseTx + dx;
      const nz = baseTz + dz;
      const nCell = getCell(nx, nz);
      if (!nCell || nCell.elevation !== baseCell.elevation || nCell.materialId > 2) {
        continue;
      }
      const dist = Math.hypot(sampleX - (nx + 0.5), sampleZ - (nz + 0.5));
      const t = Math.max(0, 1 - dist / kernelRadius);
      const w = t * t;
      totalWeight += w;
      if (nCell.materialId === TerrainGridEncoding.materialIds.grass) {
        wGrass += w;
      } else if (nCell.materialId === TerrainGridEncoding.materialIds.dirt) {
        wDirt += w;
      } else if (nCell.materialId === TerrainGridEncoding.materialIds.stone) {
        wStone += w;
      }
    }
  }

  if (totalWeight > 1e-6) {
    return {
      grass: wGrass / totalWeight,
      dirt: wDirt / totalWeight,
      stone: wStone / totalWeight,
      kernelRadius,
    };
  }

  if (baseCell.materialId === TerrainGridEncoding.materialIds.dirt) {
    return { grass: 0, dirt: 1, stone: 0, kernelRadius };
  }
  if (baseCell.materialId === TerrainGridEncoding.materialIds.stone) {
    return { grass: 0, dirt: 0, stone: 1, kernelRadius };
  }
  return { grass: 1, dirt: 0, stone: 0, kernelRadius };
}

const TERRAIN_SPLAT_VERTEX = buildPixelToonVertexShader({
  extraDecls: /* glsl */ `
attribute float aTerrainMode;
varying float vTerrainMode;
`,
  extraBody: /* glsl */ `
  vTerrainMode = aTerrainMode;
`,
});

const TERRAIN_SPLAT_HELPERS_GLSL = /* glsl */ `
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec4 decodeGridCell(vec2 cellCoord) {
  vec2 clamped = clamp(cellCoord - uGridOrigin, vec2(0.0), uGridSize - vec2(1.0));
  vec2 uv = (clamped + 0.5) / uGridSize;
  vec4 raw = texture2D(uTerrainGrid, uv);
  float matId = floor(raw.r * 255.0 + 0.5);
  float elev = floor(raw.g * 255.0 + 0.5);
  float flags = floor(raw.b * 255.0 + 0.5);
  float isCrisp = step(0.5, mod(flags + 0.1, 2.0));
  return vec4(matId, elev, isCrisp, flags);
}

vec4 sampleTerrainSlot(vec2 slot, vec2 snappedPx) {
  vec2 slotBasePx = slot * ${SLOT_STRIDE_PX.toFixed(1)} + ${SLOT_GUTTER_PX.toFixed(1)};
  vec2 wrappedPx = mod(snappedPx, ${SLOT_INNER_SIZE.toFixed(1)});
  vec2 atlasUv = (slotBasePx + wrappedPx) / max(uTexSize, vec2(1.0));
  return texture2D(uMap, atlasUv);
}

vec4 evalTerrainWeights(vec2 sampleXZ, out float outBaseMat, out float outBaseElev) {
  vec2 baseCoord = floor(sampleXZ);
  vec4 baseInfo = decodeGridCell(baseCoord);
  outBaseMat = baseInfo.x;
  outBaseElev = baseInfo.y;

  float hasCrisp = baseInfo.z;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      if (dx == 0 && dy == 0) continue;
      vec4 nInfo = decodeGridCell(baseCoord + vec2(float(dx), float(dy)));
      if (abs(nInfo.y - outBaseElev) < 0.5 && nInfo.z > 0.5) {
        hasCrisp = 1.0;
      }
    }
  }

  float kernelR = mix(1.28, 0.88, step(0.5, hasCrisp));
  float wGrass = 0.0;
  float wDirt = 0.0;
  float wStone = 0.0;
  float wTotal = 0.0;
  float crispAccum = 0.0;
  float crispWeightSum = 0.0;

  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 nCoord = baseCoord + vec2(float(dx), float(dy));
      vec4 nInfo = decodeGridCell(nCoord);
      if (abs(nInfo.y - outBaseElev) > 0.5) continue;
      float dist = length(sampleXZ - (nCoord + 0.5));
      float t = max(0.0, 1.0 - dist / kernelR);
      float w = t * t;
      crispAccum += w * nInfo.z;
      crispWeightSum += w;
      if (nInfo.x > 2.5) continue;
      wTotal += w;
      if (nInfo.x < 0.5) {
        wGrass += w;
      } else if (nInfo.x < 1.5) {
        wDirt += w;
      } else {
        wStone += w;
      }
    }
  }

  if (wTotal > 1e-5) {
    wGrass /= wTotal;
    wDirt /= wTotal;
    wStone /= wTotal;
  } else if (outBaseMat > 0.5 && outBaseMat < 1.5) {
    wDirt = 1.0;
  } else if (outBaseMat > 1.5 && outBaseMat < 2.5) {
    wStone = 1.0;
  } else {
    wGrass = 1.0;
  }

  float crispBlend = clamp((crispAccum / max(crispWeightSum, 1e-4)) * 1.5, 0.0, 1.0);
  return vec4(wGrass, wDirt, wStone, crispBlend);
}

float computeMeanderWeightShift(vec2 sampleXZ, float orgScale) {
  float raw =
    sin(sampleXZ.x * 3.02 + sin(sampleXZ.y * 1.95) * 0.85) * 0.62 +
    cos(sampleXZ.y * 2.98 - sin(sampleXZ.x * 2.15) * 0.75) * 0.38;
  return raw * 0.11 * orgScale;
}

vec3 resolveSplattedGroundColor(vec2 px, vec2 snappedPx) {
  vec2 sampleXZ = (px + 0.5) / 16.0;
  float baseMat = 0.0;
  float baseElev = 0.0;
  vec4 w = evalTerrainWeights(sampleXZ, baseMat, baseElev);
  float wG = w.x;
  float wD = w.y;
  float wS = w.z;
  float orgScale = mix(1.0, 0.22, w.w);
  float meanderShift = computeMeanderWeightShift(sampleXZ, orgScale);

  float wNonGrass = wD + wS;
  if (wG > 0.001 && wNonGrass > 0.001) {
    float gAdj = clamp(wG - meanderShift, 0.0, 1.0);
    float scaleNon = (1.0 - gAdj) / max(wNonGrass, 1e-5);
    wG = gAdj;
    wD *= scaleNon;
    wS *= scaleNon;
  }

  float row = floor(px.y / 3.0);
  float stagger = mod(row, 2.0) * 2.0;
  float col = floor((px.x + stagger) / 4.0);
  vec2 paverCenterPx = vec2(col * 4.0 - stagger + 2.0, row * 3.0 + 1.5);
  vec2 paverCenterXZ = paverCenterPx / 16.0;
  float paverRand = hash21(vec2(col, row)) * 2.0 - 1.0;

  float pwG = wG;
  float pwD = wD;
  float pwS = wS;
  float pOrgScale = orgScale;
  if (wS > 0.001 && wS < 0.999) {
    float pMat = 0.0;
    float pElev = 0.0;
    vec4 pw = evalTerrainWeights(paverCenterXZ, pMat, pElev);
    if (abs(pElev - baseElev) < 0.5 && pMat <= 2.5) {
      pOrgScale = mix(1.0, 0.22, pw.w);
      float pMeander = computeMeanderWeightShift(paverCenterXZ, pOrgScale);
      pwG = pw.x;
      pwD = pw.y;
      pwS = pw.z;
      float pNonGrass = pwD + pwS;
      if (pwG > 0.001 && pNonGrass > 0.001) {
        float pgAdj = clamp(pwG - pMeander, 0.0, 1.0);
        float pScale = (1.0 - pgAdj) / max(pNonGrass, 1e-5);
        pwG = pgAdj;
        pwD *= pScale;
        pwS *= pScale;
      }
    }
  }

  float stoneScore = pwS + paverRand * 0.17 * pOrgScale * step(0.02, pwS) * step(pwS, 0.98);
  bool pickStone = (wS > 0.001) && (stoneScore >= max(pwG, pwD));

  if (pickStone) {
    vec3 rgb = sampleTerrainSlot(vec2(2.0, 0.0), snappedPx).rgb;
    float edgeNear = clamp((1.0 - pwS) * 1.6, 0.0, 1.0);
    if (edgeNear > 0.05) {
      vec2 localPx = vec2(mod(px.x + stagger, 4.0), mod(px.y, 3.0));
      bool isCrevice = localPx.x < 1.0 || localPx.y < 1.0;
      if (isCrevice && pwG > 0.08) {
        rgb *= mix(vec3(1.0), vec3(0.82, 0.89, 0.78), edgeNear);
      } else {
        rgb *= 1.0 + paverRand * 0.045 * edgeNear;
      }
    }
    return rgb;
  }

  float texelNoise = hash21(px) - 0.5;
  float seamZone = smoothstep(0.03, 0.18, min(wD, wG));
  float dScore = wD + texelNoise * 0.16 * orgScale * seamZone;
  bool pickDirt = dScore >= wG && wD > 0.001;

  if (pickDirt) {
    vec3 rgb = sampleTerrainSlot(vec2(1.0, 0.0), snappedPx).rgb;
    float outerRim = smoothstep(0.05, 0.25, wG);
    rgb = mix(rgb, rgb * vec3(1.07, 1.02, 0.92), 0.45 * outerRim);
    float treadCenter = smoothstep(0.80, 0.96, w.y);
    rgb *= mix(vec3(1.0), vec3(1.045, 1.03, 0.98), treadCenter);
    return rgb;
  }

  vec3 rgb = sampleTerrainSlot(vec2(0.0, 0.0), snappedPx).rgb;
  float wornGrassRim = smoothstep(0.06, 0.26, wD);
  rgb = mix(rgb, rgb * vec3(1.05, 0.99, 0.85), 0.42 * wornGrassRim);
  return rgb;
}
`;

const TERRAIN_SPLAT_FRAGMENT = buildPixelToonFragmentShader({
  extraDecls: /* glsl */ `
uniform sampler2D uTerrainGrid;
uniform vec2 uGridOrigin;
uniform vec2 uGridSize;
uniform vec3 uSandColor;

varying float vTerrainMode;
`,
  extraHelpers: TERRAIN_SPLAT_HELPERS_GLSL,
  resolveAlbedoGlsl: /* glsl */ `
  vec2 terrainP = vWorldPos.xz * 16.0;
  vec2 terrainSeam = floor(terrainP + 0.5);
  vec2 terrainFw = max(fwidth(terrainP), vec2(1e-4));
  vec2 terrainDudv = clamp((terrainP - terrainSeam) / terrainFw, -0.5, 0.5);
  vec2 terrainSnappedPx = terrainSeam + terrainDudv;
  vec2 terrainPx = floor(terrainP);
  vec4 fallbackSharpTex = samplePixelSharp(uMap, vUv, uTexSize);

  vec4 albedo;
  if (vTerrainMode < 0.5) {
    vec4 texel = mix(vec4(1.0), fallbackSharpTex, step(0.5, uHasMap));
    albedo = vec4(uBaseColor, 1.0) * texel * vColor;
  } else if (vTerrainMode < 1.5) {
    vec3 splatRgb = resolveSplattedGroundColor(terrainPx, terrainSnappedPx);
    albedo = vec4(uBaseColor * splatRgb, 1.0) * vColor;
  } else {
    vec2 sampleXZ = (terrainPx + 0.5) / 16.0;
    float pixelOrganicNoise =
      (hash21(terrainPx) * 2.0 - 1.0) * 0.65 +
      sin(sampleXZ.x * 4.2 + sampleXZ.y * 3.7) * 0.35;
    float h = vWorldPos.y + pixelOrganicNoise * 0.024;
    vec3 mode2Rgb;
    if (h >= -0.02) {
      mode2Rgb = resolveSplattedGroundColor(terrainPx, terrainSnappedPx);
    } else if (h >= -0.135) {
      float bankT = clamp((-0.02 - h) / 0.115, 0.0, 1.0);
      vec3 dirtRgb = sampleTerrainSlot(vec2(1.0, 0.0), terrainSnappedPx).rgb;
      vec3 basinRgb = sampleTerrainSlot(vec2(1.0, 1.0), terrainSnappedPx).rgb;
      float pebbleRoll = hash21(terrainPx + vec2(17.0, 31.0));
      float pebbleMask = step(0.64, pebbleRoll);
      vec3 sandAndDirt = mix(uSandColor, dirtRgb, 0.28 * (1.0 - bankT));
      vec3 bankBase = mix(sandAndDirt, basinRgb, smoothstep(0.45, 0.95, bankT) * 0.55);
      vec3 pebbled = mix(bankBase, basinRgb, pebbleMask * (0.38 + 0.42 * bankT));
      float wetT = smoothstep(-0.04, -0.125, h);
      mode2Rgb = pebbled * mix(1.0, 0.62, wetT);
    } else {
      mode2Rgb = sampleTerrainSlot(vec2(1.0, 1.0), terrainSnappedPx).rgb;
    }
    albedo = vec4(uBaseColor * mode2Rgb, 1.0) * vColor;
  }
`,
});

export interface TerrainSplatMaterialOptions extends PixelToonMaterialOptions {
  readonly terrainGridTexture: THREE.DataTexture;
  readonly gridOrigin: readonly [number, number];
  readonly gridSize: readonly [number, number];
  readonly ownsGridTexture?: boolean;
}

export class TerrainSplatMaterial extends PixelToonMaterial {
  readonly terrainGridTexture: THREE.DataTexture;
  private readonly ownsGridTexture: boolean;

  constructor(options: TerrainSplatMaterialOptions) {
    super(options);
    this.terrainGridTexture = options.terrainGridTexture;
    this.ownsGridTexture = options.ownsGridTexture ?? true;

    this.vertexShader = TERRAIN_SPLAT_VERTEX;
    this.fragmentShader = TERRAIN_SPLAT_FRAGMENT;
    this.uniforms['uTerrainGrid'] = { value: options.terrainGridTexture };
    this.uniforms['uGridOrigin'] = {
      value: new THREE.Vector2(options.gridOrigin[0], options.gridOrigin[1]),
    };
    this.uniforms['uGridSize'] = {
      value: new THREE.Vector2(options.gridSize[0], options.gridSize[1]),
    };
    this.uniforms['uSandColor'] = { value: new THREE.Color(PALETTE.sand) };

    (this.defaultAttributeValues as unknown as Record<string, unknown>)['aTerrainMode'] = [0];
  }

  override dispose(): void {
    if (this.ownsGridTexture) {
      this.terrainGridTexture.dispose();
    }
    super.dispose();
  }
}

export interface ZoneTerrainSplatMaterialOptions extends BuildTerrainGridTextureOptions {
  readonly sharedUniforms: SharedLightingUniforms;
  readonly terrainAtlas: THREE.Texture;
}

export function createZoneTerrainSplatMaterial(
  options: ZoneTerrainSplatMaterialOptions,
): TerrainSplatMaterial {
  const margin = options.margin ?? DEFAULT_TERRAIN_GRID_MARGIN;
  const minGridX = options.minGridX ?? -margin;
  const maxGridX = options.maxGridX ?? options.zone.width + margin;
  const minGridY = options.minGridY ?? -margin;
  const maxGridY = options.maxGridY ?? options.zone.height + margin;

  const terrainGridTexture = buildTerrainGridTexture({
    ...options,
    minGridX,
    maxGridX,
    minGridY,
    maxGridY,
  });

  return new TerrainSplatMaterial({
    sharedUniforms: options.sharedUniforms,
    map: options.terrainAtlas,
    texSize: [TERRAIN_ATLAS_SPEC.width, TERRAIN_ATLAS_SPEC.height],
    vertexColors: true,
    outlineObjectId: 1,
    receiveShadow: true,
    terrainGridTexture,
    gridOrigin: [minGridX, minGridY],
    gridSize: [maxGridX - minGridX, maxGridY - minGridY],
  });
}

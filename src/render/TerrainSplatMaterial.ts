import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import { ZONE_STAIR_RUNS } from '../game/collision';
import type { TileGround, ZoneLayoutPropKind, ZoneState } from '../sim/state';
import type { SharedLightingUniforms } from './LightingController';
import { MEADOW_SIZE } from './MeadowPaint';
import {
  SLOT_GUTTER_PX,
  SLOT_INNER_SIZE,
  SLOT_STRIDE_PX,
  TERRAIN_ATLAS_SPEC,
  getMeadowTexture,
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

  const buildings = zone.props.filter(prop => !prop.walkable && !NON_BUILDING_PROP_KINDS.has(prop.kind));
  for (const prop of [...buildings, ...zone.portals]) {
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
      if ((baseCell.crisp || nCell?.crisp) && (dx !== 0 || dz !== 0)) continue;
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

vec4 evalTerrainWeights(vec2 sampleXZ, out vec4 baseInfo) {
  vec2 baseCoord = floor(sampleXZ);
  baseInfo = decodeGridCell(baseCoord);
  if (baseInfo.z > 0.5) return vec4(0.0);
  float hasCrisp = 0.0;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      if (dx == 0 && dy == 0) continue;
      vec4 nInfo = decodeGridCell(baseCoord + vec2(float(dx), float(dy)));
      if (abs(nInfo.y - baseInfo.y) < 0.5 && nInfo.z > 0.5) {
        hasCrisp = 1.0;
      }
    }
  }

  float kernelR = mix(1.28, 0.88, step(0.5, hasCrisp));
  float wGrass = 0.0;
  float wDirt = 0.0;
  float wStone = 0.0;
  float wTotal = 0.0;

  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 nCoord = baseCoord + vec2(float(dx), float(dy));
      vec4 nInfo = decodeGridCell(nCoord);
      if (nInfo.z > 0.5 || nInfo.x > 2.5 || abs(nInfo.y - baseInfo.y) > 0.5) continue;
      float dist = length(sampleXZ - (nCoord + 0.5));
      float t = max(0.0, 1.0 - dist / kernelR);
      float w = t * t;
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
  } else if (baseInfo.x > 0.5 && baseInfo.x < 1.5) {
    wDirt = 1.0;
  } else if (baseInfo.x > 1.5 && baseInfo.x < 2.5) {
    wStone = 1.0;
  } else {
    wGrass = 1.0;
  }

  return vec4(wGrass, wDirt, wStone, hasCrisp * 0.5);
}

vec3 meander(vec4 weights, vec2 pos, float fleck) {
  float road = weights.y + weights.z;
  if (weights.x < 0.001 || road < 0.001) return weights.xyz;
  float bend = sin(pos.x * 1.48 + pos.y * 0.83) + cos(pos.y * 2.41 - pos.x * 0.95);
  float notch = sin(pos.x * 7.7 + pos.y * 5.9);
  float shift = (bend * 0.068 + notch * 0.048 - fleck * 0.18) * (1.0 - weights.w);
  float grass = clamp(weights.x - shift, 0.0, 1.0);
  return vec3(grass, weights.yz * ((1.0 - grass) / road));
}

vec3 wetPath(vec3 dry, vec2 px, vec4 baseInfo, float grass) {
  if (uGroundRain < 0.5 || baseInfo.x < 0.5 || baseInfo.x > 2.5 || baseInfo.w >= 2.0) return dry;
  float wet = 1.0 - smoothstep(0.05, 0.48, grass);
  float stone = step(1.5, baseInfo.x);
  vec2 patchSize = vec2(38.0, 29.0);
  vec2 cell = floor(px / patchSize);
  float seed = hash21(cell);
  vec2 center = patchSize * (0.32 + 0.36 * vec2(seed, hash21(cell + 8.0)));
  vec2 d = mod(px, patchSize) - center;
  d.y += d.x * (seed - 0.5) * 0.52;
  float chip = hash21(floor(px / vec2(4.0, 2.0)));
  float basin = length(d / vec2(10.5, 5.5)) + chip * 0.28;
  float level = step(seed, 0.30 + 0.22 * stone) * (0.85 + 0.4 * hash21(cell + 5.0));
  float pool = 1.0 - smoothstep(level - 0.10, level + 0.04, basin);
  float rim = pool * smoothstep(level - 0.26, level, basin);
  vec3 damp = dry * (0.83 - 0.07 * stone + 0.06 * chip - 0.14 * rim);
  vec3 sky = mix(uSkyColor, uAmbientColor, 0.22);
  damp = mix(damp, sky, pool * (0.32 + 0.16 * chip) + 0.035 * stone);
  damp += sky * rim * step(0.0, d.y) * 0.33;

  vec2 right = vec2(viewMatrix[0][0], viewMatrix[2][0]);
  vec2 towardEye = vec2(-right.y, right.x);
  vec2 p = (px + 0.5) / 16.0;
  float sheen = (0.06 + 0.10 * stone + 0.36 * pool) * smoothstep(0.22, 0.72, chip);
  for (int i = 0; i < 8; i++) {
    if (i >= uPointLightCount) break;
    vec2 offset = p - uPointLightPos[i].xz;
    float along = dot(offset, towardEye);
    float height = uPointLightPos[i].y - vWorldPos.y;
    float reach = min(uPointLightRadius[i], height * 1.6 + 0.65);
    if (height <= 0.0 || along <= 0.0 || along >= reach) continue;
    float across = abs(dot(offset, right) + (chip - 0.5) * 0.25);
    float streak = 1.0 - smoothstep(0.05, 0.18 + along * 0.09, across);
    float fade = smoothstep(0.0, 0.48, along) * (1.0 - smoothstep(reach * 0.45, reach, along));
    damp += min(uPointLightColor[i], vec3(1.5)) * (sheen * streak * fade);
  }
  return mix(dry, damp, wet);
}

vec3 resolveSplattedGroundColor(vec2 px, vec2 snappedPx, vec4 meadow) {
  vec2 sampleXZ = (px + 0.5) / 16.0;
  vec4 baseInfo;
  vec4 w = evalTerrainWeights(sampleXZ, baseInfo);
  if (baseInfo.z > 0.5) {
    vec2 slot = baseInfo.x > 3.5 ? vec2(1.0, 1.0) : vec2(baseInfo.x, 0.0);
    return wetPath(sampleTerrainSlot(slot, snappedPx).rgb, px, baseInfo, 0.0);
  }

  float fleck = smoothstep(0.3, 0.95, meadow.a);
  vec3 cover = meander(w, sampleXZ, fleck);
  if (cover.z > 0.001) {
    float row = floor(px.y / 8.0);
    float offset = floor(hash21(vec2(row, 19.0)) * 8.0);
    float stagger = mod(row, 2.0) * 4.0 + offset;
    float col = floor((px.x + stagger) / 8.0);
    float stone = hash21(vec2(col, row));
    vec3 paver = cover;
    if (cover.z < 0.999) {
      vec2 center = (vec2(col, row) * 8.0 + 4.0 - vec2(stagger, 0.0)) / 16.0;
      vec4 centerInfo;
      vec4 pw = evalTerrainWeights(center, centerInfo);
      if (centerInfo.z < 0.5 && abs(centerInfo.y - baseInfo.y) < 0.5 && centerInfo.x <= 2.5) {
        paver = mix(cover, meander(pw, center, 0.0), 0.70);
      }
    }
    float score = paver.z + (stone - 0.5) * 0.28 * (1.0 - w.w);
    if (score >= max(paver.x, paver.y)) {
      vec3 tile = sampleTerrainSlot(vec2(2.0, 0.0), snappedPx + vec2(offset, 0.0)).rgb;
      vec2 local = mod(px + vec2(stagger, 0.0), 8.0);
      float joint = 1.0 - step(1.0, min(local.x, local.y));
      float moss = joint * (0.26 * step(0.89, stone) + 0.48 * step(0.06, paver.x));
      tile = mix(tile, uMossColor, moss);
      tile *= 0.94 + 0.12 * stone;
      if (stone < 0.07) tile = mix(tile, uSandColor, 0.14 + 0.12 * fleck);
      return wetPath(tile, px, baseInfo, cover.x);
    }
  }

  if (cover.y >= cover.x && cover.y > 0.001) {
    vec3 dirt = sampleTerrainSlot(vec2(1.0, 0.0), snappedPx).rgb;
    float tread = step(0.78, w.y) * 0.09 + step(0.96, w.y) * 0.08;
    float shoulder = step(0.12, cover.x);
    dirt = mix(dirt, uSandColor, tread + min(meadow.a, 0.28) * 0.2);
    dirt *= 1.0 - 0.08 * shoulder;
    dirt = mix(dirt, uSandColor, fleck * (0.26 + 0.22 * shoulder));
    return wetPath(dirt, px, baseInfo, cover.x);
  }

  vec3 turf = sampleTerrainSlot(vec2(0.0, 0.0), snappedPx).rgb;
  vec2 field = abs(sampleXZ - vec2(17.0, 16.5)) - vec2(6.0, 6.5);
  float quiet = uFarm * clamp(1.0 - max(field.x, field.y) * 0.5, 0.0, 1.0);
  vec3 grass = mix(turf, meadow.rgb, uHasMeadow * (0.84 - quiet * 0.66));
  float verge = step(0.045, w.y) * (1.0 - step(0.34, w.y));
  grass = mix(grass, uPetalColor, verge * fleck * 0.85);
  return mix(grass, turf, step(0.34, w.y) * 0.45);
}
`;

const TERRAIN_SPLAT_FRAGMENT = buildPixelToonFragmentShader({
  extraDecls: /* glsl */ `
uniform sampler2D uTerrainGrid;
uniform vec2 uGridOrigin;
uniform vec2 uGridSize;
uniform vec3 uSandColor;
uniform vec3 uMossColor;
uniform vec3 uPetalColor;
uniform sampler2D uMeadow;
uniform float uHasMeadow;
uniform float uFarm;
uniform float uGroundRain;
uniform vec3 uSkyColor;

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
  vec4 meadow = texture2D(uMeadow, terrainSnappedPx / ${MEADOW_SIZE.toFixed(1)}) * uHasMeadow;
  vec4 fallbackSharpTex = samplePixelSharp(uMap, vUv, uTexSize);

  vec4 albedo;
  if (vTerrainMode < 0.5) {
    vec4 texel = mix(vec4(1.0), fallbackSharpTex, step(0.5, uHasMap));
    albedo = vec4(uBaseColor, 1.0) * texel * vColor;
  } else if (vTerrainMode < 1.5) {
    vec3 splatRgb = resolveSplattedGroundColor(terrainPx, terrainSnappedPx, meadow);
    albedo = vec4(uBaseColor * splatRgb, 1.0) * vColor;
  } else {
    vec2 sampleXZ = (terrainPx + 0.5) / 16.0;
    float bankRidge = sin(sampleXZ.x * 4.2 + sampleXZ.y * 3.7);
    float h = vWorldPos.y + bankRidge * 0.013 + (meadow.a - 0.12) * 0.024;
    vec3 mode2Rgb;
    if (h >= -0.02) {
      mode2Rgb = resolveSplattedGroundColor(terrainPx, terrainSnappedPx, meadow);
    } else if (h >= -0.135) {
      float bankT = clamp((-0.02 - h) / 0.115, 0.0, 1.0);
      vec3 dirtRgb = sampleTerrainSlot(vec2(1.0, 0.0), terrainSnappedPx).rgb;
      vec3 basinRgb = sampleTerrainSlot(vec2(1.0, 1.0), terrainSnappedPx).rgb;
      float pebbleMask = smoothstep(0.32, 0.9, meadow.a);
      vec3 bank = mix(uSandColor, dirtRgb, 0.32 + step(0.28, bankT) * 0.18);
      bank = mix(bank, basinRgb, step(0.64, bankT) * 0.55);
      bank = mix(bank, basinRgb, pebbleMask * 0.62);
      float wetT = 1.0 - smoothstep(-0.125, -0.04, h);
      mode2Rgb = bank * mix(1.0, 0.62, wetT);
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
    this.uniforms.uMossColor = { value: new THREE.Color(PALETTE.springLeafDark) };
    this.uniforms.uPetalColor = { value: new THREE.Color(PALETTE.creamPlaster) };
    this.uniforms.uFarm = { value: 0 };
    this.uniforms.uGroundRain = options.sharedUniforms?.uGroundRain ?? { value: 0 };
    this.uniforms.uSkyColor = options.sharedUniforms?.uSkyColor ?? this.uniforms.uAmbientColor!;
    this.uniforms.uMeadow = { value: null };
    this.uniforms.uHasMeadow = { value: 0 };
    this.setMeadow(options.map);

    (this.defaultAttributeValues as unknown as Record<string, unknown>)['aTerrainMode'] = [0];
  }

  private setMeadow(map?: THREE.Texture | null) {
    const meadow = getMeadowTexture(map);
    this.uniforms.uMeadow!.value = meadow ?? null;
    this.uniforms.uHasMeadow!.value = meadow ? 1 : 0;
  }

  override setMap(map: THREE.Texture | null, texSize?: THREE.Vector2 | readonly [number, number]) {
    super.setMap(map, texSize);
    this.setMeadow(map);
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

  const material = new TerrainSplatMaterial({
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
  material.uniforms.uFarm!.value = options.zone.id === 'homestead' ? 1 : 0;
  return material;
}

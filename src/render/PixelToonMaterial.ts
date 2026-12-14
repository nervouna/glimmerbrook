import * as THREE from 'three';
import {
  type SharedLightingUniforms,
  createFallbackWhiteTexture,
  createSharedLightingUniforms,
} from './LightingController';

export const BAYER_4X4_GLSL = /* glsl */ `
float bayer4x4(vec2 fragCoord) {
  const float bayer[16] = float[16](
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  );
  int x = int(mod(floor(fragCoord.x), 4.0));
  int y = int(mod(floor(fragCoord.y), 4.0));
  return (bayer[y * 4 + x] + 0.5) / 16.0;
}
`;

export const WIND_VERTEX_GLSL = /* glsl */ `
attribute float aWindWeight;

uniform float uTime;
uniform float uWindStrength;
uniform float uWindAmp;
uniform float uWindFreq;
uniform float uWindPhase;
uniform float uWindBaseY;
uniform float uUseWindAttr;

vec3 computeWindDisplacement(vec3 localPos) {
  if (uWindAmp <= 0.0001) {
    return vec3(0.0);
  }
  float heightWeight = clamp(localPos.y - uWindBaseY, 0.0, 2.5);
  float weight = mix(heightWeight, aWindWeight, uUseWindAttr);
  if (weight <= 0.0001) {
    return vec3(0.0);
  }
  vec3 worldRef = vec3(0.0);
  #ifdef USE_INSTANCING
    worldRef = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  #else
    worldRef = (modelMatrix * vec4(localPos.x, 0.0, localPos.z, 1.0)).xyz;
  #endif
  float phase = uTime * uWindFreq + uWindPhase + worldRef.x * 0.73 + worldRef.z * 0.51;
  float swayX = sin(phase) * uWindAmp * uWindStrength * weight;
  float swayZ = cos(phase * 0.83 + 1.1) * uWindAmp * 0.55 * uWindStrength * weight;
  return vec3(swayX, 0.0, swayZ);
}
`;

export interface PixelToonVertexShaderPatch {
  readonly extraDecls?: string;
  readonly extraBody?: string;
}

export function buildPixelToonVertexShader(patch: PixelToonVertexShaderPatch = {}): string {
  return /* glsl */ `
${WIND_VERTEX_GLSL}

uniform mat4 uShadowMatrix;
uniform float uShadowNormalBias;

varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec4 vShadowCoord;
varying vec4 vColor;
${patch.extraDecls ?? ''}

void main() {
  vec3 localPos = position + computeWindDisplacement(position);

  #ifdef USE_INSTANCING
    mat4 instWorld = modelMatrix * instanceMatrix;
    vec4 worldPosition = instWorld * vec4(localPos, 1.0);
    mat3 instNormalMat = transpose(inverse(mat3(instWorld)));
    vWorldNormal = normalize(instNormalMat * normal);
  #else
    vec4 worldPosition = modelMatrix * vec4(localPos, 1.0);
    mat3 worldNormalMat = transpose(inverse(mat3(modelMatrix)));
    vWorldNormal = normalize(worldNormalMat * normal);
  #endif

  vWorldPos = worldPosition.xyz;
  vUv = uv;
${patch.extraBody ?? ''}

  vColor = vec4(1.0);
  #if defined(USE_COLOR_ALPHA)
    vColor *= color;
  #elif defined(USE_COLOR)
    vColor.rgb *= color;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vColor.rgb *= instanceColor;
  #endif

  vec4 shadowWorldPos = vec4(worldPosition.xyz + vWorldNormal * uShadowNormalBias, 1.0);
  vShadowCoord = uShadowMatrix * shadowWorldPos;

  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;
}

export const SAMPLE_PIXEL_SHARP_GLSL = /* glsl */ `
vec4 samplePixelSharp(sampler2D tex, vec2 uv, vec2 texSize) {
  vec2 p = uv * texSize;
  vec2 seam = floor(p + 0.5);
  vec2 fw = max(fwidth(p), vec2(1e-4));
  vec2 dudv = clamp((p - seam) / fw, -0.5, 0.5);
  vec2 snappedUv = (seam + dudv) / texSize;
  return texture2D(tex, snappedUv);
}
`;

export const DEFAULT_PIXEL_TOON_ALBEDO_GLSL = /* glsl */ `
  vec4 sampledTex = samplePixelSharp(uMap, vUv, uTexSize);
  vec4 texel = mix(vec4(1.0), sampledTex, step(0.5, uHasMap));
  vec4 albedo = vec4(uBaseColor, 1.0) * texel * vColor;
`;

export interface PixelToonFragmentShaderPatch {
  readonly extraDecls?: string;
  readonly extraHelpers?: string;
  readonly resolveAlbedoGlsl?: string;
}

export function buildPixelToonFragmentShader(patch: PixelToonFragmentShaderPatch = {}): string {
  return /* glsl */ `
${BAYER_4X4_GLSL}

uniform sampler2D uMap;
uniform float uHasMap;
uniform vec2 uTexSize;
uniform vec3 uBaseColor;
uniform float uAlphaTest;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uAmbientColor;
uniform float uAmbientIntensity;
uniform vec3 uShadowTint;
uniform float uTime;
uniform float uCloudShadowStrength;
uniform float uWindStrength;
uniform float uNightFactor;

uniform sampler2D uShadowMap;
uniform vec2 uShadowMapSize;
uniform float uShadowTexelDepth;
uniform float uHasShadowMap;
uniform float uReceiveShadow;

uniform vec3 uPointLightPos[8];
uniform vec3 uPointLightColor[8];
uniform float uPointLightRadius[8];
uniform int uPointLightCount;

uniform vec3 uEmissiveColor;
uniform float uEmissiveIntensity;
uniform float uEmissiveNightScaled;
uniform float uLanternEmissiveIntensity;

uniform float uOcclusionCutout;
uniform float uOcclusionRadius;
uniform float uOcclusionInnerRadius;
uniform vec2 uResolution;
uniform vec2 uPlayerScreenPos;
uniform float uPlayerDepth;
uniform float uHasPlayerOcclusion;

varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec4 vShadowCoord;
varying vec4 vColor;
${patch.extraDecls ?? ''}

${SAMPLE_PIXEL_SHARP_GLSL}

${patch.extraHelpers ?? ''}

float sampleDirectionalShadow(vec4 shadowCoord, float ndotl) {
  if (uHasShadowMap < 0.5) {
    return 1.0;
  }
  vec3 proj = shadowCoord.xyz / shadowCoord.w;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0 || proj.z < 0.0) {
    return 1.0;
  }
  float slope = sqrt(max(0.0, 1.0 - ndotl * ndotl)) / max(ndotl, 0.16);
  float bias = uShadowTexelDepth * (0.35 + 1.35 * slope);
  vec2 pixel = proj.xy * uShadowMapSize - 0.5;
  vec2 fraction = fract(pixel);
  vec2 origin = floor(pixel) + 0.5;
  float visibility = 0.0;
  for (int x = 0; x <= 1; x++) {
    for (int y = 0; y <= 1; y++) {
      vec2 tap = vec2(float(x), float(y));
      vec2 weight = mix(1.0 - fraction, fraction, tap);
      float mapDepth = texture2D(uShadowMap, (origin + tap) / uShadowMapSize).r;
      visibility += weight.x * weight.y * step(proj.z - bias, mapDepth);
    }
  }
  return visibility;
}

float cloudSeed(vec2 cell) {
  vec3 p = fract(cell.xyx * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float cloudField(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = smoothstep(vec2(0.0), vec2(1.0), fract(p));
  float lower = mix(cloudSeed(cell), cloudSeed(cell + vec2(1.0, 0.0)), f.x);
  float upper = mix(cloudSeed(cell + vec2(0.0, 1.0)), cloudSeed(cell + 1.0), f.x);
  return mix(lower, upper, f.y);
}

float computeCloudShadowMask(vec2 worldXZ) {
  vec2 p = worldXZ + vec2(0.34, 0.14) * (uTime * uWindStrength);
  float broad = cloudField(p * 0.16);
  float broken = cloudField(mat2(0.36, 0.27, -0.27, 0.36) * p + 8.4);
  return smoothstep(0.34, 0.7, mix(broad, broken, 0.28));
}

float toonBands(float light, vec3 normalDir) {
  float curved = smoothstep(0.02, 0.2, length(fwidth(normalDir)));
  float value = light + (bayer4x4(gl_FragCoord.xy) - 0.5) * 0.016 * curved;
  float bands = smoothstep(0.08, 0.22, value)
              + smoothstep(0.36, 0.54, value)
              + smoothstep(0.68, 0.84, value);
  return mix(bands / 3.0, light, 0.15 + 0.28 * max(normalDir.y, 0.0));
}

vec3 compressHighlights(vec3 rgb) {
  float peak = max(rgb.r, max(rgb.g, rgb.b));
  float excess = max(peak - 0.72, 0.0);
  return rgb * (1.0 - excess * excess / ((0.28 + excess) * max(peak, 0.001)));
}

void main() {
  if (uOcclusionCutout > 0.5 && uHasPlayerOcclusion > 0.5) {
    vec2 fragUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 diff = (fragUv - uPlayerScreenPos) * vec2(aspect, 1.0);
    float dist = length(diff);
    if (gl_FragCoord.z < uPlayerDepth - 0.0005 && dist < uOcclusionRadius) {
      float mask = clamp(1.0 - smoothstep(uOcclusionInnerRadius, uOcclusionRadius, dist), 0.0, 1.0);
      if (mask > bayer4x4(gl_FragCoord.xy)) {
        discard;
      }
    }
  }

${patch.resolveAlbedoGlsl ?? DEFAULT_PIXEL_TOON_ALBEDO_GLSL}
  if (albedo.a < uAlphaTest) {
    discard;
  }

  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);
  float ndotl = clamp(dot(N, L), 0.0, 1.0);
  float shadowVis = uReceiveShadow > 0.5 ? sampleDirectionalShadow(vShadowCoord, ndotl) : 1.0;

  float band = toonBands(ndotl, N);
  float hemi = N.y * 0.5 + 0.5;
  vec3 sky = mix(uAmbientColor, uShadowTint, 0.26);
  vec3 earth = mix(uShadowTint, uAmbientColor * vec3(1.16, 0.86, 0.64), 0.46);
  vec3 bounce = mix(earth, sky, hemi) * uAmbientIntensity;
  vec3 shadowAmbient = bounce + uAmbientIntensity * vec3(0.082, 0.078, 0.084);
  float cloudMask = 0.0;
  if (uCloudShadowStrength > 0.001) {
    cloudMask = computeCloudShadowMask(vWorldPos.xz) * uCloudShadowStrength;
  }
  float facing = abs((mat3(viewMatrix) * N).z);
  float rim = (1.0 - smoothstep(0.04, 0.36, facing)) * smoothstep(0.1, 0.6, ndotl);
  float direct = (0.76 * band + 0.085 * rim) * shadowVis * (1.0 - cloudMask);
  vec3 sunContrib = uSunColor * uSunIntensity * direct;

  vec3 pointContrib = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (i >= uPointLightCount) break;
    vec3 toLight = uPointLightPos[i] - vWorldPos;
    float dist = length(toLight);
    float radius = max(uPointLightRadius[i], 0.001);
    if (dist < radius) {
      float att = clamp(1.0 - dist / radius, 0.0, 1.0);
      float smoothAtt = att * att * (3.0 - 2.0 * att);
      float steppedAtt = mix(smoothAtt, floor(smoothAtt * 5.0 + 0.5) / 5.0, 0.35);
      float pNdotL = mix(0.35, 1.0, clamp(dot(N, toLight / max(dist, 1e-4)), 0.0, 1.0));
      pointContrib += uPointLightColor[i] * steppedAtt * pNdotL;
    }
  }

  vec3 emissiveTerm =
    uEmissiveColor * uEmissiveIntensity * mix(1.0, uLanternEmissiveIntensity, uEmissiveNightScaled);
  float transmission = smoothstep(0.065, 0.42, dot(albedo.rgb, vec3(0.25, 0.6, 0.15)));
  emissiveTerm *= mix(1.0, 0.035 + 0.79 * transmission, uHasMap);
  vec3 pools = pointContrib * mix(0.64, 0.83, uNightFactor);
  vec3 finalRgb = albedo.rgb * (shadowAmbient + sunContrib + pools) + emissiveTerm;
  gl_FragColor = vec4(compressHighlights(finalRgb), albedo.a);
}
`;
}

const PIXEL_TOON_VERTEX = buildPixelToonVertexShader();
const PIXEL_TOON_FRAGMENT = buildPixelToonFragmentShader();

export interface PixelToonMaterialOptions {
  sharedUniforms?: SharedLightingUniforms;
  map?: THREE.Texture | null;
  texSize?: THREE.Vector2 | readonly [number, number];
  color?: THREE.ColorRepresentation;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  emissiveNightScaled?: boolean;
  windAmp?: number;
  windFreq?: number;
  windPhase?: number;
  windBaseY?: number;
  useWindAttribute?: boolean;
  occlusionCutout?: boolean;
  occlusionRadius?: number;
  occlusionInnerRadius?: number;
  receiveShadow?: boolean;
  shadowNormalBias?: number;
  alphaTest?: number;
  outlineObjectId?: number;
  instanceIdStride?: number;
  vertexColors?: boolean;
  side?: THREE.Side;
  transparent?: boolean;
}

function resolveTextureSize(
  map: THREE.Texture | null | undefined,
  explicit?: THREE.Vector2 | readonly [number, number],
): THREE.Vector2 {
  if (explicit instanceof THREE.Vector2) {
    return explicit.clone();
  }
  if (explicit !== undefined) {
    return new THREE.Vector2(explicit[0], explicit[1]);
  }
  const img = map?.image as { width?: number; height?: number } | undefined;
  if (img && typeof img.width === 'number' && typeof img.height === 'number') {
    return new THREE.Vector2(Math.max(1, img.width), Math.max(1, img.height));
  }
  return new THREE.Vector2(16, 16);
}

export class PixelToonMaterial extends THREE.ShaderMaterial {
  outlineObjectId: number;
  instanceIdStride: number;

  private readonly ownedFallbackTex: THREE.DataTexture | null;

  constructor(options: PixelToonMaterialOptions = {}) {
    const shared = options.sharedUniforms ?? createSharedLightingUniforms();
    const fallbackTex = options.map ? null : createFallbackWhiteTexture();
    const initialMap = options.map ?? fallbackTex!;
    const texSize = resolveTextureSize(options.map, options.texSize);

    const uniforms: Record<string, THREE.IUniform> = {
      uSunDir: shared.uSunDir,
      uSunColor: shared.uSunColor,
      uSunIntensity: shared.uSunIntensity,
      uAmbientColor: shared.uAmbientColor,
      uAmbientIntensity: shared.uAmbientIntensity,
      uShadowTint: shared.uShadowTint,
      uTime: shared.uTime,
      uNightFactor: shared.uNightFactor,
      uCloudShadowStrength: shared.uCloudShadowStrength,
      uWindStrength: shared.uWindStrength,
      uShadowMatrix: shared.uShadowMatrix,
      uShadowMap: shared.uShadowMap,
      uShadowMapSize: shared.uShadowMapSize,
      uShadowTexelDepth: shared.uShadowTexelDepth,
      uHasShadowMap: shared.uHasShadowMap,
      uPointLightPos: shared.uPointLightPos,
      uPointLightColor: shared.uPointLightColor,
      uPointLightRadius: shared.uPointLightRadius,
      uPointLightCount: shared.uPointLightCount,
      uLanternEmissiveIntensity: shared.uLanternEmissiveIntensity,
      uResolution: shared.uResolution,
      uPlayerScreenPos: shared.uPlayerScreenPos,
      uPlayerDepth: shared.uPlayerDepth,
      uHasPlayerOcclusion: shared.uHasPlayerOcclusion,

      uMap: { value: initialMap },
      uHasMap: { value: options.map ? 1 : 0 },
      uTexSize: { value: texSize },
      uBaseColor: { value: new THREE.Color(options.color ?? 0xffffff) },
      uAlphaTest: { value: options.alphaTest ?? 0.5 },
      uEmissiveColor: { value: new THREE.Color(options.emissive ?? 0x000000) },
      uEmissiveIntensity: { value: options.emissiveIntensity ?? 0 },
      uEmissiveNightScaled: { value: options.emissiveNightScaled === false ? 0 : 1 },
      uWindAmp: { value: options.windAmp ?? 0 },
      uWindFreq: { value: options.windFreq ?? 2.4 },
      uWindPhase: { value: options.windPhase ?? 0 },
      uWindBaseY: { value: options.windBaseY ?? 0 },
      uUseWindAttr: { value: options.useWindAttribute ? 1 : 0 },
      uOcclusionCutout: { value: options.occlusionCutout ? 1 : 0 },
      uOcclusionRadius: { value: options.occlusionRadius ?? 0.095 },
      uOcclusionInnerRadius: { value: options.occlusionInnerRadius ?? 0.052 },
      uReceiveShadow: { value: options.receiveShadow === false ? 0 : 1 },
      uShadowNormalBias: { value: options.shadowNormalBias ?? 0.012 },
    };

    super({
      uniforms,
      vertexShader: PIXEL_TOON_VERTEX,
      fragmentShader: PIXEL_TOON_FRAGMENT,
      vertexColors: options.vertexColors ?? false,
      side: options.side ?? THREE.FrontSide,
      transparent: options.transparent ?? false,
      defaultAttributeValues: {
        color: [1, 1, 1],
        uv: [0, 0],
        uv1: [0, 0],
        aWindWeight: [0],
      } as THREE.ShaderMaterialParameters['defaultAttributeValues'],
    });

    this.ownedFallbackTex = fallbackTex;
    this.outlineObjectId = Math.max(1, Math.min(255, Math.round(options.outlineObjectId ?? 1)));
    this.instanceIdStride = options.instanceIdStride ?? 0;
  }

  setMap(
    map: THREE.Texture | null,
    texSize?: THREE.Vector2 | readonly [number, number],
  ): void {
    if (map) {
      this.uniforms['uMap']!.value = map;
      this.uniforms['uHasMap']!.value = 1;
      (this.uniforms['uTexSize']!.value as THREE.Vector2).copy(resolveTextureSize(map, texSize));
    } else {
      this.uniforms['uMap']!.value = this.ownedFallbackTex ?? createFallbackWhiteTexture();
      this.uniforms['uHasMap']!.value = 0;
    }
  }

  override dispose(): void {
    this.ownedFallbackTex?.dispose();
    super.dispose();
  }
}

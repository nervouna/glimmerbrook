import * as THREE from 'three';
import {
  type SharedLightingUniforms,
  createFallbackWhiteTexture,
  createSharedLightingUniforms,
} from './LightingController';
import { BAYER_4X4_GLSL } from './PixelToonMaterial';

const WATER_VERTEX = /* glsl */ `
uniform float uTime;
uniform vec2 uFlowDirection;
uniform float uFlowSpeed;

varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  #ifdef USE_INSTANCING
    vec4 worldPosition = modelMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  #endif

  float rippleOffset =
    sin(worldPosition.x * 2.2 + worldPosition.z * 1.7 + uTime * 1.8 * uFlowSpeed) * 0.014;
  worldPosition.y += rippleOffset;

  vWorldPos = worldPosition.xyz;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const WATER_FRAGMENT = /* glsl */ `
${BAYER_4X4_GLSL}

uniform sampler2D uOpaqueDepthTex;
uniform vec2 uResolution;
uniform float uCameraNear;
uniform float uCameraFar;
uniform float uCameraSinElev;

uniform float uTime;
uniform vec2 uFlowDirection;
uniform float uFlowSpeed;
uniform float uFoamDepth;
uniform float uMidDepth;
uniform float uDeepDepth;

uniform vec3 uWaterShallow;
uniform vec3 uWaterMid;
uniform vec3 uWaterDeep;
uniform vec3 uWaterFoam;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uAmbientColor;
uniform float uAmbientIntensity;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uMistStart;
uniform float uMistMax;
uniform vec3 uColorGradeTint;
uniform float uNightFactor;

uniform vec3 uPointLightPos[8];
uniform vec3 uPointLightColor[8];
uniform float uPointLightRadius[8];
uniform int uPointLightCount;

varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  float opaqueDepth = texture2D(uOpaqueDepthTex, screenUv).r;
  float depthRange = max(uCameraFar - uCameraNear, 0.001);
  float rayDiff = max(0.0, (opaqueDepth - gl_FragCoord.z) * depthRange);
  float waterDepth = rayDiff * max(uCameraSinElev, 0.1);
  if (opaqueDepth >= 0.9999) {
    waterDepth = uDeepDepth * 1.5;
  }

  vec2 pixelXZ = floor(vWorldPos.xz * 16.0) / 16.0;
  vec2 flow = uFlowDirection * (uTime * uFlowSpeed);
  float w1 = sin((pixelXZ.x + flow.x) * 3.1 + (pixelXZ.y + flow.y) * 2.3);
  float w2 = cos((pixelXZ.x - flow.x * 0.7) * 2.5 - (pixelXZ.y + flow.y * 0.9) * 3.4);
  float ripple = (w1 + w2) * 0.5;

  float dither = (bayer4x4(gl_FragCoord.xy) - 0.5) * 0.08;
  float depthDithered = waterDepth + dither;

  vec3 waterAlbedo = uWaterShallow;
  if (depthDithered >= uDeepDepth) {
    waterAlbedo = uWaterDeep;
  } else if (depthDithered >= uMidDepth) {
    waterAlbedo = uWaterMid;
  }

  float causticMask = smoothstep(0.60, 0.88, ripple * 0.5 + 0.5) *
    (1.0 - smoothstep(uMidDepth * 0.8, uDeepDepth * 1.1, waterDepth));
  waterAlbedo = mix(waterAlbedo, uWaterFoam, causticMask * 0.22);

  float shoreBand = max(uFoamDepth, 0.02);
  float shoreProx = 1.0 - smoothstep(0.0, shoreBand * 1.35, waterDepth);
  float shoreRipple =
    sin(pixelXZ.x * 5.7 - pixelXZ.y * 4.3 + uTime * 1.35 * uFlowSpeed) * 0.5 + 0.5;
  float shoreNoise = clamp(
    (1.0 - smoothstep(0.0, shoreBand, waterDepth)) * 0.78 +
      ripple * 0.22 +
      (shoreRipple - 0.5) * 0.26 +
      (bayer4x4(gl_FragCoord.xy) - 0.5) * 0.34,
    0.0,
    1.0
  );
  float foamFleck = step(0.60, shoreNoise) * smoothstep(0.0, 0.028, waterDepth + 0.01);
  vec3 warmShallowTint = mix(uWaterShallow, uWaterFoam, 0.32);
  waterAlbedo = mix(waterAlbedo, warmShallowTint, shoreProx * 0.44);
  vec3 softFoamAlbedo = mix(uWaterShallow, uWaterFoam, 0.62);
  if (foamFleck > 0.5) {
    waterAlbedo = mix(waterAlbedo, softFoamAlbedo, 0.85);
  }

  float waveTilt = clamp(ripple * 0.5 + 0.5, 0.0, 1.0);
  float nightWaterScale = mix(0.48, 1.0, 1.0 - uNightFactor * 0.58);
  vec3 moonIndigo = vec3(0.11, 0.18, 0.36);
  vec3 shadedAlbedo = mix(waterAlbedo, moonIndigo, uNightFactor * 0.42);
  if (foamFleck > 0.5) {
    vec3 nightFoam = mix(softFoamAlbedo, vec3(0.42, 0.54, 0.74), uNightFactor * 0.55);
    shadedAlbedo = mix(shadedAlbedo, nightFoam, 0.82);
  }
  vec3 lightFill =
    (uAmbientColor * uAmbientIntensity + uSunColor * uSunIntensity * 0.65) * nightWaterScale;
  vec3 color = shadedAlbedo * mix(lightFill, lightFill * 1.08, waveTilt * 0.35);

  float sparkleTick = floor(uTime * 3.0);
  float glintHash = fract(sin(dot(pixelXZ + sparkleTick * 0.07, vec2(12.9898, 78.233))) * 43758.5453);
  if (foamFleck < 0.5 && w1 * w2 > 0.65 && glintHash > 0.84) {
    vec3 glintColor = mix(uSunColor, vec3(0.88, 0.94, 1.0), uNightFactor * 0.72);
    color += glintColor * mix(max(uSunIntensity, 0.28), 0.75, uNightFactor) * 0.92;
  }

  vec3 lanternShimmer = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (i >= uPointLightCount) break;
    vec2 lightXZ = uPointLightPos[i].xz;
    vec2 deltaXZ = pixelXZ - lightXZ;
    deltaXZ.x += ripple * 0.22;
    deltaXZ.y *= 0.72;
    float dist = length(deltaXZ);
    float radius = max(uPointLightRadius[i], 0.001);
    if (dist < radius) {
      float att = clamp(1.0 - dist / radius, 0.0, 1.0);
      float shimmer = smoothstep(0.0, 1.0, att * att) * (0.65 + 0.35 * sin(pixelXZ.y * 8.0 + uTime * 4.2));
      lanternShimmer += uPointLightColor[i] * shimmer * mix(0.55, 0.78, uNightFactor);
    }
  }
  color += lanternShimmer;

  color = mix(color, color * uColorGradeTint, 0.28);

  float viewDist = uCameraNear + gl_FragCoord.z * depthRange;
  float mistDist = max(0.0, viewDist - uMistStart);
  float mistFactor = clamp(1.0 - exp(-mistDist * uFogDensity * 1.2), 0.0, uMistMax);
  color = mix(color, uFogColor, mistFactor);

  float shoreAlpha = smoothstep(0.0, 0.055, waterDepth);
  float baseAlpha = mix(0.84, 0.97, clamp(waterDepth / max(uDeepDepth, 0.01), 0.0, 1.0));
  float alpha = mix(0.54, baseAlpha, shoreAlpha);
  if (foamFleck > 0.5) {
    alpha = max(alpha, 0.86);
  }
  gl_FragColor = vec4(color, alpha);
}
`;

export interface WaterRendererOptions {
  sharedUniforms?: SharedLightingUniforms;
  flowDirection?: THREE.Vector2 | readonly [number, number];
  flowSpeed?: number;
  foamDepth?: number;
  midDepth?: number;
  deepDepth?: number;
}

export class WaterRenderer {
  readonly material: THREE.ShaderMaterial;

  private readonly sharedUniforms: SharedLightingUniforms;
  private readonly fallbackDepthTex: THREE.DataTexture;
  private readonly materials = new Set<THREE.ShaderMaterial>();

  constructor(options: WaterRendererOptions = {}) {
    this.sharedUniforms = options.sharedUniforms ?? createSharedLightingUniforms();
    this.fallbackDepthTex = createFallbackWhiteTexture();
    this.material = this.createMaterial(options);
  }

  createMaterial(options: WaterRendererOptions = {}): THREE.ShaderMaterial {
    const flowDir =
      options.flowDirection instanceof THREE.Vector2
        ? options.flowDirection.clone()
        : options.flowDirection !== undefined
          ? new THREE.Vector2(options.flowDirection[0], options.flowDirection[1])
          : new THREE.Vector2(0.35, 0.2);

    const shared = this.sharedUniforms;
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uOpaqueDepthTex: { value: this.fallbackDepthTex },
        uResolution: shared.uResolution,
        uCameraNear: shared.uCameraNear,
        uCameraFar: shared.uCameraFar,
        uCameraSinElev: shared.uCameraSinElev,
        uTime: shared.uTime,
        uFlowDirection: { value: flowDir },
        uFlowSpeed: { value: options.flowSpeed ?? 0.45 },
        uFoamDepth: { value: options.foamDepth ?? 0.11 },
        uMidDepth: { value: options.midDepth ?? 0.48 },
        uDeepDepth: { value: options.deepDepth ?? 0.95 },
        uWaterShallow: shared.uWaterShallow,
        uWaterMid: shared.uWaterMid,
        uWaterDeep: shared.uWaterDeep,
        uWaterFoam: shared.uWaterFoam,
        uSunDir: shared.uSunDir,
        uSunColor: shared.uSunColor,
        uSunIntensity: shared.uSunIntensity,
        uAmbientColor: shared.uAmbientColor,
        uAmbientIntensity: shared.uAmbientIntensity,
        uFogColor: shared.uFogColor,
        uFogDensity: shared.uFogDensity,
        uMistStart: shared.uMistStart,
        uMistMax: shared.uMistMax,
        uColorGradeTint: shared.uColorGradeTint,
        uNightFactor: shared.uNightFactor,
        uPointLightPos: shared.uPointLightPos,
        uPointLightColor: shared.uPointLightColor,
        uPointLightRadius: shared.uPointLightRadius,
        uPointLightCount: shared.uPointLightCount,
      },
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.FrontSide,
    });

    this.materials.add(mat);
    return mat;
  }

  setOpaqueDepthTexture(depthTexture: THREE.Texture | null): void {
    const targetTex = depthTexture ?? this.fallbackDepthTex;
    for (const mat of this.materials) {
      mat.uniforms['uOpaqueDepthTex']!.value = targetTex;
    }
  }

  dispose(): void {
    for (const mat of this.materials) {
      mat.dispose();
    }
    this.materials.clear();
    this.fallbackDepthTex.dispose();
  }
}

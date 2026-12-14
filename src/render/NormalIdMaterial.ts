import * as THREE from 'three';
import {
  type SharedLightingUniforms,
  createFallbackWhiteTexture,
  createSharedLightingUniforms,
} from './LightingController';
import {
  BAYER_4X4_GLSL,
  PixelToonMaterial,
  SAMPLE_PIXEL_SHARP_GLSL,
  WIND_VERTEX_GLSL,
} from './PixelToonMaterial';

const NORMAL_ID_VERTEX = /* glsl */ `
${WIND_VERTEX_GLSL}

uniform float uObjectId;
uniform float uInstanceIdStride;

varying vec3 vViewNormal;
varying vec2 vUv;
varying float vObjectId;

void main() {
  vec3 localPos = position + computeWindDisplacement(position);

  #ifdef USE_INSTANCING
    mat4 instWorld = modelMatrix * instanceMatrix;
    vec4 worldPosition = instWorld * vec4(localPos, 1.0);
    mat3 instNormalMat = transpose(inverse(mat3(instWorld)));
    vViewNormal = normalize(mat3(viewMatrix) * instNormalMat * normal);
    vObjectId = 1.0 + mod(max(uObjectId - 1.0, 0.0) + float(gl_InstanceID) * uInstanceIdStride, 255.0);
  #else
    vec4 worldPosition = modelMatrix * vec4(localPos, 1.0);
    vViewNormal = normalize(normalMatrix * normal);
    vObjectId = clamp(uObjectId, 1.0, 255.0);
  #endif

  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const NORMAL_ID_FRAGMENT = /* glsl */ `
${BAYER_4X4_GLSL}
${SAMPLE_PIXEL_SHARP_GLSL}

uniform sampler2D uMap;
uniform vec2 uTexSize;
uniform float uHasMap;
uniform float uAlphaTest;

uniform float uOcclusionCutout;
uniform float uOcclusionRadius;
uniform float uOcclusionInnerRadius;
uniform vec2 uResolution;
uniform vec2 uPlayerScreenPos;
uniform float uPlayerDepth;
uniform float uHasPlayerOcclusion;

varying vec3 vViewNormal;
varying vec2 vUv;
varying float vObjectId;

void markCutoutAtFarPlane() {
  gl_FragDepth = 1.0;
  gl_FragColor = vec4(1.0, 0.0, 0.0, 0.0);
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
        markCutoutAtFarPlane();
        return;
      }
    }
  }

  if (uHasMap > 0.5 && uAlphaTest > 0.0) {
    if (samplePixelSharp(uMap, vUv, uTexSize).a < uAlphaTest) {
      markCutoutAtFarPlane();
      return;
    }
  }

  vec3 n = normalize(vViewNormal);
  float idByte = clamp(floor(vObjectId + 0.5), 1.0, 255.0);
  gl_FragDepth = gl_FragCoord.z;
  gl_FragColor = vec4(n * 0.5 + 0.5, idByte / 255.0);
}
`;

export interface NormalIdMaterialOptions {
  sharedUniforms?: SharedLightingUniforms;
  objectId?: number;
  instanceIdStride?: number;
  side?: THREE.Side;
}

export class NormalIdMaterial extends THREE.ShaderMaterial {
  private readonly fallbackTex: THREE.DataTexture;

  constructor(options: NormalIdMaterialOptions = {}) {
    const shared = options.sharedUniforms ?? createSharedLightingUniforms();
    const fallbackTex = createFallbackWhiteTexture();

    const uniforms: Record<string, THREE.IUniform> = {
      uTime: shared.uTime,
      uWindStrength: shared.uWindStrength,
      uResolution: shared.uResolution,
      uPlayerScreenPos: shared.uPlayerScreenPos,
      uPlayerDepth: shared.uPlayerDepth,
      uHasPlayerOcclusion: shared.uHasPlayerOcclusion,

      uObjectId: { value: Math.max(1, Math.min(255, Math.round(options.objectId ?? 1))) },
      uInstanceIdStride: { value: options.instanceIdStride ?? 0 },
      uWindAmp: { value: 0 },
      uWindFreq: { value: 2.4 },
      uWindPhase: { value: 0 },
      uWindBaseY: { value: 0 },
      uUseWindAttr: { value: 0 },
      uMap: { value: fallbackTex },
      uTexSize: { value: new THREE.Vector2(1, 1) },
      uHasMap: { value: 0 },
      uAlphaTest: { value: 0.5 },
      uOcclusionCutout: { value: 0 },
      uOcclusionRadius: { value: 0.095 },
      uOcclusionInnerRadius: { value: 0.052 },
    };

    super({
      uniforms,
      vertexShader: NORMAL_ID_VERTEX,
      fragmentShader: NORMAL_ID_FRAGMENT,
      side: options.side ?? THREE.FrontSide,
      defaultAttributeValues: {
        color: [1, 1, 1],
        uv: [0, 0],
        uv1: [0, 0],
        aWindWeight: [0],
      } as THREE.ShaderMaterialParameters['defaultAttributeValues'],
    });

    this.fallbackTex = fallbackTex;
  }

  syncFromObject(object: THREE.Object3D): void {
    const rawMat = (object as THREE.Mesh).material;
    const primaryMat = Array.isArray(rawMat) ? rawMat[0] : rawMat;
    const userOutlineId = object.userData['outlineId'] as number | undefined;
    const userStride = object.userData['instanceIdStride'] as number | undefined;

    if (primaryMat instanceof PixelToonMaterial) {
      const src = primaryMat.uniforms;
      const dst = this.uniforms;
      dst['uObjectId']!.value = Math.max(
        1,
        Math.min(255, Math.round(userOutlineId ?? primaryMat.outlineObjectId)),
      );
      dst['uInstanceIdStride']!.value = userStride ?? primaryMat.instanceIdStride;
      dst['uWindAmp']!.value = src['uWindAmp']!.value;
      dst['uWindFreq']!.value = src['uWindFreq']!.value;
      dst['uWindPhase']!.value = src['uWindPhase']!.value;
      dst['uWindBaseY']!.value = src['uWindBaseY']!.value;
      dst['uUseWindAttr']!.value = src['uUseWindAttr']!.value;
      dst['uMap']!.value = src['uMap']!.value;
      dst['uTexSize']!.value = src['uTexSize']!.value;
      dst['uHasMap']!.value = src['uHasMap']!.value;
      dst['uAlphaTest']!.value = src['uAlphaTest']!.value;
      dst['uOcclusionCutout']!.value = src['uOcclusionCutout']!.value;
      dst['uOcclusionRadius']!.value = src['uOcclusionRadius']!.value;
      dst['uOcclusionInnerRadius']!.value = src['uOcclusionInnerRadius']!.value;
      this.side = primaryMat.side;
    } else {
      const dst = this.uniforms;
      dst['uObjectId']!.value = Math.max(1, Math.min(255, Math.round(userOutlineId ?? 1)));
      dst['uInstanceIdStride']!.value = userStride ?? 0;
      dst['uWindAmp']!.value = 0;
      dst['uHasMap']!.value = 0;
      dst['uMap']!.value = this.fallbackTex;
      dst['uOcclusionCutout']!.value = 0;
      this.side = primaryMat?.side ?? THREE.FrontSide;
    }

    this.uniformsNeedUpdate = true;
  }

  override dispose(): void {
    this.fallbackTex.dispose();
    super.dispose();
  }
}

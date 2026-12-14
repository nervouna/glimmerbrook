import * as THREE from 'three';
import type { LightingState } from '../content/palette';
import {
  type SharedLightingUniforms,
  createFallbackWhiteTexture,
  createSharedLightingUniforms,
} from './LightingController';
import { WATER_FRAGMENT, WATER_VERTEX } from './WaterShaders';

export interface WaterRendererOptions {
  sharedUniforms?: SharedLightingUniforms;
  flowDirection?: THREE.Vector2 | readonly [number, number];
  flowSpeed?: number;
  foamDepth?: number;
  midDepth?: number;
  deepDepth?: number;
}

function unitInterval(value: number): number {
  return Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, 1) : 0;
}

function waterFlow(direction: WaterRendererOptions['flowDirection']): THREE.Vector2 {
  if (!direction) return new THREE.Vector2(0.35, 0.2);
  const flow = direction instanceof THREE.Vector2
    ? direction.clone()
    : new THREE.Vector2(direction[0], direction[1]);
  if (!Number.isFinite(flow.lengthSq())) return flow.set(0, 0);
  return flow.clampLength(0, 1);
}

function projectReflectedRay(camera: THREE.OrthographicCamera, step: THREE.Vector2): void {
  const sinElev = camera.matrixWorld.elements[9];
  const projectionScale = camera.projectionMatrix.elements[5];
  if (!(sinElev > 0.01 && sinElev < 1) || !Number.isFinite(projectionScale)) {
    step.set(0, 0);
    return;
  }
  const cosElev = Math.sqrt(1 - sinElev * sinElev);
  const uvRisePerHeight = cosElev * projectionScale;
  const distancePerHeight = (cosElev * cosElev - sinElev * sinElev) / sinElev;
  step.set(uvRisePerHeight, distancePerHeight);
}

export class WaterRenderer {
  readonly material: THREE.ShaderMaterial;

  private readonly sharedUniforms: SharedLightingUniforms;
  private readonly materials = new Set<THREE.ShaderMaterial>();
  private readonly fallback = createFallbackWhiteTexture();
  private readonly depth: THREE.IUniform<THREE.Texture> = { value: this.fallback };
  private readonly color: THREE.IUniform<THREE.Texture> = { value: this.fallback };
  private readonly reflectionReady = { value: false };
  private readonly reflectionStep = { value: new THREE.Vector2() };
  private readonly rainIntensity = { value: 0 };

  constructor(options: WaterRendererOptions = {}) {
    this.sharedUniforms = options.sharedUniforms ?? createSharedLightingUniforms(this.fallback);
    this.material = this.createMaterial(options);
  }

  createMaterial(options: WaterRendererOptions = {}): THREE.ShaderMaterial {
    const flow = waterFlow(options.flowDirection);
    const speed = unitInterval(options.flowSpeed ?? 0.45);
    const current = flow.length() * speed;
    const fountainCenter = new THREE.Vector2();
    const shared = this.sharedUniforms;
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uOpaqueDepthTex: this.depth,
        uOpaqueColorTex: this.color,
        uReflectionReady: this.reflectionReady,
        uReflectionStep: this.reflectionStep,
        uRainIntensity: this.rainIntensity,
        uResolution: shared.uResolution,
        uCameraNear: shared.uCameraNear,
        uCameraFar: shared.uCameraFar,
        uCameraSinElev: shared.uCameraSinElev,
        uTime: shared.uTime,
        uFlowDirection: { value: flow },
        uFlowSpeed: { value: speed },
        uFountainCenter: { value: fountainCenter },
        uReflectivity: { value: THREE.MathUtils.lerp(0.48, 0.14, current) },
        uFoamDepth: { value: options.foamDepth ?? 0.11 },
        uMidDepth: { value: options.midDepth ?? 0.48 },
        uDeepDepth: { value: options.deepDepth ?? 0.95 },
        uWaterShallow: shared.uWaterShallow,
        uWaterMid: shared.uWaterMid,
        uWaterDeep: shared.uWaterDeep,
        uWaterFoam: shared.uWaterFoam,
        uSkyColor: shared.uSkyColor,
        uShadowMatrix: shared.uShadowMatrix,
        uShadowMap: shared.uShadowMap,
        uHasShadowMap: shared.uHasShadowMap,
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

    if (flow.lengthSq() === 0) {
      mat.onBeforeRender = (_renderer, _scene, _camera, geometry) => {
        const center = geometry.boundingSphere?.center;
        if (center) fountainCenter.set(center.x, center.z);
      };
    }
    this.materials.add(mat);
    mat.addEventListener('dispose', () => this.materials.delete(mat));
    return mat;
  }

  setOpaqueDepthTexture(depthTexture: THREE.Texture | null): void {
    this.depth.value = depthTexture ?? this.fallback;
    this.updateReflectionReady();
  }

  setSurfaceInputs(
    colorTexture: THREE.Texture | null,
    camera: THREE.OrthographicCamera,
    lighting: Pick<LightingState, 'season' | 'weather'>,
  ): void {
    this.color.value = colorTexture ?? this.fallback;
    projectReflectedRay(camera, this.reflectionStep.value);
    this.updateReflectionReady();
    this.setRainIntensity(lighting.weather === 'rainy' && lighting.season !== 'winter' ? 1 : 0);
  }

  setRainIntensity(value: number): void {
    this.rainIntensity.value = unitInterval(value);
  }

  private updateReflectionReady(): void {
    this.reflectionReady.value = this.depth.value !== this.fallback &&
      this.color.value !== this.fallback && this.reflectionStep.value.x > 0;
  }

  dispose(): void {
    this.depth.value = this.fallback;
    this.color.value = this.fallback;
    this.reflectionReady.value = false;
    for (const mat of this.materials) {
      mat.dispose();
    }
    this.fallback.dispose();
  }
}

import * as THREE from 'three';
import {
  type LightingState,
  PALETTE,
  SEASONAL_PRESETS,
  sampleLightingState,
} from '../content/palette';
import type { CavernStratum } from '../sim/cavern';
import type { Season, Weather } from '../sim/state';

export const MAX_POINT_LIGHTS = 8;
export const DEFAULT_SHADOW_MAP_SIZE = 2048;
export const DEFAULT_SHADOW_FRUSTUM_SIZE = 36;

export interface PointLightSource {
  id?: string;
  position: THREE.Vector3 | { x: number; y: number; z: number };
  color: THREE.ColorRepresentation;
  radius: number;
  intensity?: number;
  emissiveScaled?: boolean;
}

export interface PooledPointLight {
  id: string;
  position: THREE.Vector3;
  color: THREE.Color;
  radius: number;
  intensity: number;
  emissiveScaled: boolean;
  distanceSq: number;
}

export interface SharedLightingUniforms {
  [uniform: string]: THREE.IUniform;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uSunIntensity: THREE.IUniform<number>;
  uAmbientColor: THREE.IUniform<THREE.Color>;
  uAmbientIntensity: THREE.IUniform<number>;
  uShadowTint: THREE.IUniform<THREE.Color>;
  uOutlineInkColor: THREE.IUniform<THREE.Color>;
  uFogColor: THREE.IUniform<THREE.Color>;
  uFogDensity: THREE.IUniform<number>;
  uMistStart: THREE.IUniform<number>;
  uMistMax: THREE.IUniform<number>;
  uLowMist: THREE.IUniform<number>;
  uGradeStrength: THREE.IUniform<number>;
  uContactStrength: THREE.IUniform<number>;
  uSkyColor: THREE.IUniform<THREE.Color>;
  uGroundRain: THREE.IUniform<number>;
  uColorGradeTint: THREE.IUniform<THREE.Color>;
  uNightFactor: THREE.IUniform<number>;
  uCloudShadowStrength: THREE.IUniform<number>;
  uLanternEmissiveIntensity: THREE.IUniform<number>;
  uGlowStrength: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
  uWindStrength: THREE.IUniform<number>;
  uShadowMatrix: THREE.IUniform<THREE.Matrix4>;
  uShadowMap: THREE.IUniform<THREE.Texture>;
  uShadowMapSize: THREE.IUniform<THREE.Vector2>;
  uShadowTexelDepth: THREE.IUniform<number>;
  uHasShadowMap: THREE.IUniform<number>;
  uPointLightPos: THREE.IUniform<THREE.Vector3[]>;
  uPointLightColor: THREE.IUniform<THREE.Color[]>;
  uPointLightRadius: THREE.IUniform<number[]>;
  uPointLightCount: THREE.IUniform<number>;
  uWaterShallow: THREE.IUniform<THREE.Color>;
  uWaterMid: THREE.IUniform<THREE.Color>;
  uWaterDeep: THREE.IUniform<THREE.Color>;
  uWaterFoam: THREE.IUniform<THREE.Color>;
  uResolution: THREE.IUniform<THREE.Vector2>;
  uCameraNear: THREE.IUniform<number>;
  uCameraFar: THREE.IUniform<number>;
  uCameraSinElev: THREE.IUniform<number>;
  uPlayerScreenPos: THREE.IUniform<THREE.Vector2>;
  uPlayerDepth: THREE.IUniform<number>;
  uHasPlayerOcclusion: THREE.IUniform<number>;
}

export interface LightingUpdateParams {
  minuteOfDay: number;
  season: Season;
  weather: Weather;
  focusTarget: THREE.Vector3 | { x: number; y: number; z: number };
  elapsedSeconds?: number;
  pointLights?: readonly PointLightSource[];
  indoor?: boolean;
  meadow?: boolean;
  cavernStratum?: CavernStratum;
}

export interface LightingControllerOptions {
  shadowMapSize?: number;
  shadowFrustumSize?: number;
  shadowDistance?: number;
}

export function createFallbackWhiteTexture(): THREE.DataTexture {
  const data = new Uint8Array([255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function computeSunDirection(
  azimuthDeg: number,
  elevationDeg: number,
  out = new THREE.Vector3(),
): THREE.Vector3 {
  const azRad = THREE.MathUtils.degToRad(azimuthDeg);
  const elRad = THREE.MathUtils.degToRad(elevationDeg);
  const cosEl = Math.cos(elRad);
  return out
    .set(cosEl * Math.sin(azRad), Math.sin(elRad), -cosEl * Math.cos(azRad))
    .normalize();
}

export function selectNearestPointLights(
  focusTarget: THREE.Vector3 | { x: number; y: number; z: number },
  sources: readonly PointLightSource[],
  maxCount = MAX_POINT_LIGHTS,
): PooledPointLight[] {
  const candidates: Array<{ item: PooledPointLight; order: number }> = [];

  for (let i = 0; i < sources.length; i += 1) {
    const src = sources[i]!;
    const intensity = src.intensity ?? 1;
    if (src.radius <= 0 || intensity <= 0) {
      continue;
    }

    const dx = src.position.x - focusTarget.x;
    const dy = src.position.y - focusTarget.y;
    const dz = src.position.z - focusTarget.z;
    const distanceSq = dx * dx + dy * dy + dz * dz;

    candidates.push({
      order: i,
      item: {
        id: src.id ?? `light_${i}`,
        position: new THREE.Vector3(src.position.x, src.position.y, src.position.z),
        color: new THREE.Color(src.color),
        radius: src.radius,
        intensity,
        emissiveScaled: src.emissiveScaled !== false,
        distanceSq,
      },
    });
  }

  candidates.sort((a, b) => {
    if (a.item.distanceSq !== b.item.distanceSq) {
      return a.item.distanceSq - b.item.distanceSq;
    }
    return a.order - b.order;
  });

  const limit = Math.max(0, maxCount);
  return candidates.slice(0, limit).map((c) => c.item);
}

export function createSharedLightingUniforms(
  fallbackTexture: THREE.Texture = createFallbackWhiteTexture(),
  shadowMapSize = DEFAULT_SHADOW_MAP_SIZE,
): SharedLightingUniforms {
  const pointPositions = Array.from({ length: MAX_POINT_LIGHTS }, () => new THREE.Vector3());
  const pointColors = Array.from({ length: MAX_POINT_LIGHTS }, () => new THREE.Color(0x000000));
  const pointRadii = Array.from({ length: MAX_POINT_LIGHTS }, () => 0);

  return {
    uSunDir: { value: computeSunDirection(112, 38) },
    uSunColor: { value: new THREE.Color('#fff2d6') },
    uSunIntensity: { value: 1.25 },
    uAmbientColor: { value: new THREE.Color('#8ba4cc') },
    uAmbientIntensity: { value: 0.68 },
    uShadowTint: { value: new THREE.Color('#485468') },
    uOutlineInkColor: { value: new THREE.Color('#2b2633') },
    uFogColor: { value: new THREE.Color('#d8eadf') },
    uFogDensity: { value: 0.006 },
    uMistStart: { value: 56 },
    uMistMax: { value: 0.22 },
    uLowMist: { value: 0 },
    uGradeStrength: { value: 0.18 },
    uContactStrength: { value: 0.3 },
    uSkyColor: { value: new THREE.Color('#98cbe0') },
    uGroundRain: { value: 0 },
    uColorGradeTint: { value: new THREE.Color('#fffbf2') },
    uNightFactor: { value: 0 },
    uCloudShadowStrength: { value: 0.21 },
    uLanternEmissiveIntensity: { value: 0 },
    uGlowStrength: { value: 0 },
    uTime: { value: 0 },
    uWindStrength: { value: 1 },
    uShadowMatrix: { value: new THREE.Matrix4() },
    uShadowMap: { value: fallbackTexture },
    uShadowMapSize: { value: new THREE.Vector2(shadowMapSize, shadowMapSize) },
    uShadowTexelDepth: { value: 0 },
    uHasShadowMap: { value: 0 },
    uPointLightPos: { value: pointPositions },
    uPointLightColor: { value: pointColors },
    uPointLightRadius: { value: pointRadii },
    uPointLightCount: { value: 0 },
    uWaterShallow: { value: new THREE.Color(PALETTE.waterShallow) },
    uWaterMid: { value: new THREE.Color(PALETTE.waterMid) },
    uWaterDeep: { value: new THREE.Color(PALETTE.waterDeep) },
    uWaterFoam: { value: new THREE.Color(PALETTE.waterFoam) },
    uResolution: { value: new THREE.Vector2(573, 324) },
    uCameraNear: { value: 0.1 },
    uCameraFar: { value: 160 },
    uCameraSinElev: { value: Math.sin(THREE.MathUtils.degToRad(38)) },
    uPlayerScreenPos: { value: new THREE.Vector2(0.5, 0.5) },
    uPlayerDepth: { value: 1 },
    uHasPlayerOcclusion: { value: 0 },
  };
}

export class LightingController {
  readonly directionalLight: THREE.DirectionalLight;
  readonly sharedUniforms: SharedLightingUniforms;

  private readonly shadowMapSize: number;
  private readonly shadowFrustumSize: number;
  private readonly shadowDistance: number;
  private readonly fallbackShadowTex: THREE.DataTexture;

  private _currentLighting: LightingState;
  private pointLightPool: readonly PointLightSource[] = [];
  private activePooledLights: PooledPointLight[] = [];
  private readonly cavernLamp: PooledPointLight = {
    id: 'cavern_player_lamp',
    position: new THREE.Vector3(),
    color: new THREE.Color(PALETTE.warmLantern).lerp(new THREE.Color(PALETTE.creamPlaster), 0.42),
    radius: 4.5,
    intensity: 2.15,
    emissiveScaled: false,
    distanceSq: 0,
  };

  private readonly focusVec = new THREE.Vector3();
  private readonly lightRight = new THREE.Vector3();
  private readonly lightUp = new THREE.Vector3();
  private readonly lightForward = new THREE.Vector3();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);
  private readonly fallbackUp = new THREE.Vector3(0, 0, 1);
  private readonly snappedTarget = new THREE.Vector3();

  constructor(options: LightingControllerOptions = {}) {
    this.shadowMapSize = options.shadowMapSize ?? DEFAULT_SHADOW_MAP_SIZE;
    this.shadowFrustumSize = options.shadowFrustumSize ?? DEFAULT_SHADOW_FRUSTUM_SIZE;
    this.shadowDistance = options.shadowDistance ?? 50;
    this.fallbackShadowTex = createFallbackWhiteTexture();
    this.sharedUniforms = createSharedLightingUniforms(
      this.fallbackShadowTex,
      this.shadowMapSize,
    );

    this.directionalLight = new THREE.DirectionalLight(0xffffff, 1);
    this.directionalLight.castShadow = true;
    this.directionalLight.shadow.mapSize.set(this.shadowMapSize, this.shadowMapSize);
    this.directionalLight.shadow.bias = -0.0004;
    this.directionalLight.shadow.normalBias = 0.02;

    const half = this.shadowFrustumSize * 0.5;
    const shadowCam = this.directionalLight.shadow.camera;
    shadowCam.left = -half;
    shadowCam.right = half;
    shadowCam.top = half;
    shadowCam.bottom = -half;
    shadowCam.near = 0.5;
    shadowCam.far = 140;
    shadowCam.updateProjectionMatrix();
    this.sharedUniforms.uShadowTexelDepth.value =
      this.shadowFrustumSize / this.shadowMapSize / (shadowCam.far - shadowCam.near);

    this._currentLighting = sampleLightingState(390, 'spring', 'sunny');
    this.update({
      minuteOfDay: 390,
      season: 'spring',
      weather: 'sunny',
      focusTarget: this.focusVec.set(0, 0, 0),
    });
  }

  get currentLighting(): LightingState {
    return this._currentLighting;
  }

  configureRenderer(renderer: THREE.WebGLRenderer): void {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.BasicShadowMap;
  }

  attachToScene(scene: THREE.Scene): void {
    if (this.directionalLight.parent !== scene) {
      scene.add(this.directionalLight);
    }
    if (this.directionalLight.target.parent !== scene) {
      scene.add(this.directionalLight.target);
    }
  }

  detachFromScene(scene: THREE.Scene): void {
    if (this.directionalLight.parent === scene) {
      scene.remove(this.directionalLight);
    }
    if (this.directionalLight.target.parent === scene) {
      scene.remove(this.directionalLight.target);
    }
  }

  setPointLights(lights: readonly PointLightSource[]): void {
    this.pointLightPool = lights;
  }

  getPooledPointLights(): readonly PooledPointLight[] {
    return this.activePooledLights;
  }

  setPlayerOcclusion(screenX: number, screenY: number, depth: number, active: boolean): void {
    this.sharedUniforms.uPlayerScreenPos.value.set(screenX, screenY);
    this.sharedUniforms.uPlayerDepth.value = depth;
    this.sharedUniforms.uHasPlayerOcclusion.value = active ? 1 : 0;
  }

  update(params: LightingUpdateParams): LightingState {
    const lighting = sampleLightingState(params.minuteOfDay, params.season, params.weather);
    this._currentLighting = lighting;
    const seasonal = SEASONAL_PRESETS[params.season];

    const u = this.sharedUniforms;
    computeSunDirection(lighting.sunAzimuthDeg, lighting.sunElevationDeg, u.uSunDir.value);
    u.uSunColor.value.set(lighting.sunColor);
    u.uSunIntensity.value = lighting.sunIntensity;
    u.uAmbientColor.value.set(lighting.ambientColor);
    u.uAmbientIntensity.value = lighting.ambientIntensity;
    u.uShadowTint.value.set(lighting.shadowTint);
    u.uOutlineInkColor.value.set(lighting.outlineInkColor);
    u.uFogColor.value.set(lighting.fogColor);
    u.uFogDensity.value = lighting.fogDensity;
    u.uSkyColor.value.set(lighting.skyColor);
    u.uColorGradeTint.value.set(lighting.colorGradeTint);
    u.uLanternEmissiveIntensity.value = lighting.lanternEmissiveIntensity;
    const nightFactor = THREE.MathUtils.clamp(
      (lighting.lanternEmissiveIntensity - 0.15) / 1.7,
      0,
      1,
    );
    u.uNightFactor.value = nightFactor;
    const isRainy = params.weather === 'rainy';
    u.uGroundRain.value = isRainy && params.season !== 'winter' && !params.indoor && !params.cavernStratum ? 1 : 0;
    const mistNightBlend = THREE.MathUtils.smoothstep(nightFactor, 0.45, 0.85);
    u.uMistStart.value = 56;
    u.uMistMax.value = isRainy ? 0.34 : THREE.MathUtils.lerp(0.22, 0.34, mistNightBlend);
    const minute = ((params.minuteOfDay % 1440) + 1440) % 1440;
    const dawn = THREE.MathUtils.smoothstep(minute, 270, 360)
      * (1 - THREE.MathUtils.smoothstep(minute, 360, 540));
    u.uLowMist.value = dawn * 0.065 + (isRainy ? 0.016 : 0);
    if (params.meadow && params.season === 'spring' && !isRainy) {
      u.uLowMist.value *= 0.34;
      u.uFogDensity.value *= 1 - 0.28 * dawn;
      u.uSunIntensity.value *= 1 + 0.22 * dawn;
      u.uAmbientIntensity.value *= 1 + 0.08 * dawn;
    }
    u.uGradeStrength.value = 0.18 + 0.08 * nightFactor;
    u.uContactStrength.value = 0.3 - 0.1 * nightFactor;
    const cloudNightFade = 1 - THREE.MathUtils.smoothstep(nightFactor, 0.35, 0.55);
    const cloudSunFade = THREE.MathUtils.clamp((lighting.sunIntensity - 0.35) / 0.4, 0, 1);
    u.uCloudShadowStrength.value = isRainy ? 0 : 0.21 * cloudNightFade * cloudSunFade;
    u.uGlowStrength.value = THREE.MathUtils.smoothstep(lighting.lanternEmissiveIntensity, 0.05, 1.85);
    u.uWindStrength.value =
      params.weather === 'rainy' ? 1.6 : params.weather === 'breezy' ? 1.45 : 1.0;

    if (params.elapsedSeconds !== undefined) {
      u.uTime.value = params.elapsedSeconds;
    }

    if (params.indoor || params.cavernStratum) {
      u.uFogDensity.value = 0;
      u.uMistMax.value = 0;
      u.uLowMist.value = 0;
      u.uGradeStrength.value = 0;
      u.uCloudShadowStrength.value = 0;
    }

    if (params.cavernStratum) {
      const stratumSky =
        params.cavernStratum === 'cobalt_crystal'
          ? '#101624'
          : params.cavernStratum === 'glimmer_heart'
            ? '#171222'
            : '#16131c';
      const stratumAmbient =
        params.cavernStratum === 'cobalt_crystal'
          ? '#6a82a6'
          : params.cavernStratum === 'glimmer_heart'
            ? '#84749c'
            : '#8c7a6c';
      u.uSkyColor.value.set(stratumSky);
      u.uFogColor.value.set(stratumSky);
      u.uWindStrength.value = 0.08;
      u.uAmbientColor.value.set(stratumAmbient);
      u.uAmbientIntensity.value = 0.54;
      computeSunDirection(126, 52, u.uSunDir.value);
      u.uSunColor.value.set('#d3d9ee').lerp(u.uAmbientColor.value, 0.58);
      u.uShadowTint.value.set('#42385e');
      u.uOutlineInkColor.value.set(stratumSky);
      u.uSunIntensity.value = 0.46;
      u.uNightFactor.value = 0.8;
      u.uContactStrength.value = 0.22;
      u.uGlowStrength.value = 0.72;
      u.uLanternEmissiveIntensity.value = 1.25;
    } else if (params.indoor) {
      u.uSkyColor.value.set('#1b1620');
      u.uFogColor.value.set('#1b1620');
      u.uWindStrength.value = 0.2;
      u.uAmbientColor.value.set('#c4ab97');
      u.uShadowTint.value.set('#79576c');
      u.uAmbientIntensity.value = Math.max(0.62, lighting.ambientIntensity);
      u.uSunIntensity.value = Math.max(0.55, lighting.sunIntensity * 0.52);
      u.uGlowStrength.value = Math.max(0.42, u.uGlowStrength.value);
    }

    u.uWaterShallow.value.set(seasonal.waterShallow);
    u.uWaterMid.value.set(seasonal.waterMid);
    u.uWaterDeep.value.set(seasonal.waterDeep);
    u.uWaterFoam.value.set(PALETTE.waterFoam);

    this.focusVec.set(params.focusTarget.x, params.focusTarget.y, params.focusTarget.z);
    this.updateSnappedShadowRig(u.uSunDir.value, this.focusVec);

    if (params.pointLights !== undefined) {
      this.pointLightPool = params.pointLights;
    }
    this.updatePointLightUniforms(
      this.focusVec,
      u.uLanternEmissiveIntensity.value,
      params.cavernStratum !== undefined,
    );

    return lighting;
  }

  syncShadowUniforms(): void {
    const u = this.sharedUniforms;
    u.uShadowMatrix.value.copy(this.directionalLight.shadow.matrix);
    const depthTex = this.directionalLight.shadow.map?.depthTexture ?? null;
    if (depthTex !== null) {
      u.uShadowMap.value = depthTex;
      u.uHasShadowMap.value = 1;
    } else {
      u.uShadowMap.value = this.fallbackShadowTex;
      u.uHasShadowMap.value = 0;
    }
  }

  dispose(): void {
    this.directionalLight.shadow.map?.dispose();
    this.directionalLight.dispose();
    this.fallbackShadowTex.dispose();
  }

  private updateSnappedShadowRig(sunDir: THREE.Vector3, focus: THREE.Vector3): void {
    this.lightForward.copy(sunDir).negate().normalize();
    const upRef = Math.abs(sunDir.y) > 0.98 ? this.fallbackUp : this.worldUp;
    this.lightRight.crossVectors(this.lightForward, upRef).normalize();
    this.lightUp.crossVectors(this.lightRight, this.lightForward).normalize();

    const shadowTexelWorld = this.shadowFrustumSize / this.shadowMapSize;
    const snappedU =
      Math.round(focus.dot(this.lightRight) / shadowTexelWorld) * shadowTexelWorld;
    const snappedV = Math.round(focus.dot(this.lightUp) / shadowTexelWorld) * shadowTexelWorld;
    const snappedZ =
      Math.round(focus.dot(this.lightForward) / shadowTexelWorld) * shadowTexelWorld;

    this.snappedTarget
      .set(0, 0, 0)
      .addScaledVector(this.lightRight, snappedU)
      .addScaledVector(this.lightUp, snappedV)
      .addScaledVector(this.lightForward, snappedZ);

    this.directionalLight.target.position.copy(this.snappedTarget);
    this.directionalLight.position
      .copy(this.snappedTarget)
      .addScaledVector(sunDir, this.shadowDistance);

    this.directionalLight.updateMatrixWorld();
    this.directionalLight.target.updateMatrixWorld();
    this.directionalLight.shadow.updateMatrices(this.directionalLight);
    this.syncShadowUniforms();
  }

  private updatePointLightUniforms(
    focus: THREE.Vector3,
    lanternEmissive: number,
    inCavern: boolean,
  ): void {
    const limit = inCavern ? MAX_POINT_LIGHTS - 1 : MAX_POINT_LIGHTS;
    const selected = selectNearestPointLights(focus, this.pointLightPool, limit);
    if (inCavern) {
      const lamp = this.cavernLamp;
      lamp.position.set(focus.x, focus.y + 1.15, focus.z);
      lamp.distanceSq = lamp.position.distanceToSquared(focus);
      selected.push(lamp);
    }
    this.activePooledLights = selected;

    const u = this.sharedUniforms;
    const posArr = u.uPointLightPos.value;
    const colArr = u.uPointLightColor.value;
    const radArr = u.uPointLightRadius.value;

    let activeCount = 0;
    for (let i = 0; i < selected.length; i += 1) {
      const light = selected[i]!;
      const scale = light.intensity * (light.emissiveScaled ? lanternEmissive : 1);
      if (scale <= 0.001) {
        continue;
      }
      posArr[activeCount]!.copy(light.position);
      colArr[activeCount]!.copy(light.color).multiplyScalar(scale);
      radArr[activeCount] = light.radius;
      activeCount += 1;
    }

    for (let i = activeCount; i < MAX_POINT_LIGHTS; i += 1) {
      posArr[i]!.set(0, 0, 0);
      colArr[i]!.setRGB(0, 0, 0);
      radArr[i] = 0;
    }

    u.uPointLightCount.value = activeCount;
  }
}

import * as THREE from 'three';
import type { CameraRig } from './CameraRig';
import {
  type LightingController,
  createFallbackWhiteTexture,
} from './LightingController';
import { NormalIdMaterial } from './NormalIdMaterial';
import type { WaterRenderer } from './WaterRenderer';
import {
  LAYER_EMISSIVE,
  LAYER_FX,
  LAYER_OPAQUE,
  LAYER_OUTLINE,
  LAYER_WATER,
} from './layers';

export const PIXEL_LOGICAL_HEIGHT = 320;
export const PIXEL_OVERSCAN_PX = 2;

const FULLSCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const EDGE_GRADE_FRAGMENT = /* glsl */ `
uniform sampler2D uColorTex;
uniform sampler2D uColorDepthTex;
uniform sampler2D uNormalIdTex;
uniform sampler2D uOutlineDepthTex;

uniform vec2 uTexelSize;
uniform vec3 uOutlineInkColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uColorGradeTint;
uniform float uNightFactor;
uniform float uCameraNear;
uniform float uCameraFar;
uniform float uMistMax;
uniform float uLowMist;
uniform float uGradeStrength;
uniform float uDepthEdgeWorld;
uniform float uWorldPerPixel;
uniform float uContactRadius;
uniform float uContactStrength;
uniform vec3 uShadowTint;
uniform mat4 uClipToWorld;
uniform vec3 uFocus;

varying vec2 vUv;

float contactShade(vec3 normC, vec3 normN, vec3 delta) {
  float distanceSq = dot(delta, delta);
  float proximity = 1.0 - smoothstep(0.0, uContactRadius * uContactRadius, distanceSq);
  float rise = dot(normC, delta);
  float facing = dot(normN, -delta);
  float threshold = uWorldPerPixel * 0.09;
  float corner = smoothstep(threshold, uWorldPerPixel * 0.68, rise);
  float blocker = smoothstep(-threshold, uWorldPerPixel * 0.34, facing);
  return proximity * corner * blocker;
}

float atmosphere(vec3 worldPos) {
  vec2 away = normalize(uClipToWorld[2].xz);
  float behind = dot(worldPos.xz - uFocus.xz, away);
  float layers = smoothstep(1.5, 11.5, behind);
  float distanceFog = 1.0 - exp(-max(behind, 0.0) * uFogDensity);
  float height = worldPos.y + 0.22 * sin(worldPos.x * 0.83 + worldPos.z * 0.47);
  float low = 1.0 - smoothstep(0.0, 1.6, height);
  float groundMist = uLowMist * low * smoothstep(0.0, 6.5, behind);
  return min(uMistMax, distanceFog * layers + groundMist);
}

void main() {
  vec4 baseColor = texture2D(uColorTex, vUv);
  float colorDepth = texture2D(uColorDepthTex, vUv).r;
  if (colorDepth >= 0.9999) {
    gl_FragColor = baseColor;
    return;
  }

  vec4 nidC = texture2D(uNormalIdTex, vUv);
  float depthC = texture2D(uOutlineDepthTex, vUv).r;
  float depthRange = uCameraFar - uCameraNear;
  float idC = floor(nidC.a * 255.0 + 0.5);
  vec3 outColor = baseColor.rgb;

  if (idC > 0.5 && abs(colorDepth - depthC) * depthRange < 0.002) {
    vec3 normC = normalize(nidC.rgb * 2.0 - 1.0);
    bool isSilhouetteEdge = false;
    float convexCrease = 0.0;
    float contact = 0.0;
    const vec2 axes[4] = vec2[4](
      vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0)
    );

    for (int i = 0; i < 4; i++) {
      for (int radius = 1; radius <= 2; radius++) {
        vec2 offset = axes[i] * float(radius);
        vec2 nUv = vUv + offset * uTexelSize;
        vec4 nidN = texture2D(uNormalIdTex, nUv);
        float idN = floor(nidN.a * 255.0 + 0.5);
        float depthN = texture2D(uOutlineDepthTex, nUv).r;
        float opaqueDepth = texture2D(uColorDepthTex, nUv).r;
        if (idN < 0.5) {
          bool clearSky = opaqueDepth == 1.0 && depthN == 1.0 && nidN.r == 0.0;
          if (radius == 1 && clearSky) isSilhouetteEdge = true;
          break;
        }
        if (abs(opaqueDepth - depthN) * depthRange >= 0.002) break;

        float dz = (depthC - depthN) * depthRange;
        vec3 normN = normalize(nidN.rgb * 2.0 - 1.0);
        float alignment = dot(normC, normN);
        if (radius == 1) {
          bool differentId = abs(idC - idN) > 0.5;
          bool behind = dz > 0.016 || (abs(dz) <= 0.016 && idC < idN);
          if (dz > uDepthEdgeWorld || (differentId && behind)) {
            isSilhouetteEdge = true;
          } else if (!differentId && alignment < 0.65) {
            vec3 turn = normC - normN;
            if (turn.y + 0.5 * turn.z > 0.32) convexCrease = 0.42;
          }
        }

        if (abs(dz) >= uContactRadius) break;
        if (alignment < 0.96) {
          vec3 delta = vec3(offset * uWorldPerPixel, dz);
          contact += contactShade(normC, normN, delta);
        }
      }
    }

    float shade = min(contact * 0.55, 1.0) * uContactStrength;
    outColor *= mix(vec3(1.0), uShadowTint, shade);
    if (isSilhouetteEdge) {
      outColor = mix(outColor, uOutlineInkColor, 0.62);
    } else if (convexCrease > 0.0) {
      vec3 highlight = (1.0 - outColor) * (outColor * 0.22 + vec3(0.04, 0.035, 0.025));
      outColor += highlight * convexCrease * mix(1.0, 0.35, uNightFactor) * (1.0 - shade);
    }
  }

  outColor = mix(outColor, outColor * uColorGradeTint, uGradeStrength);
  if (uMistMax > 0.0) {
    vec3 clip = vec3(vUv, colorDepth) * 2.0 - 1.0;
    vec3 worldPos = (uClipToWorld * vec4(clip, 1.0)).xyz;
    outColor = mix(outColor, uFogColor, atmosphere(worldPos));
  }
  gl_FragColor = vec4(outColor, baseColor.a);
}
`;

const COPY_FRAGMENT = /* glsl */ `
uniform sampler2D uInputTex;

varying vec2 vUv;

void main() {
  gl_FragColor = texture2D(uInputTex, vUv);
}
`;

const BLUR_FRAGMENT = /* glsl */ `
uniform sampler2D uInputTex;
uniform vec2 uBlurStep;

varying vec2 vUv;

void main() {
  vec4 acc = texture2D(uInputTex, vUv) * 0.227027;
  acc += texture2D(uInputTex, clamp(vUv + uBlurStep * 1.384615, 0.0, 1.0)) * 0.316216;
  acc += texture2D(uInputTex, clamp(vUv - uBlurStep * 1.384615, 0.0, 1.0)) * 0.316216;
  acc += texture2D(uInputTex, clamp(vUv + uBlurStep * 3.230769, 0.0, 1.0)) * 0.070270;
  acc += texture2D(uInputTex, clamp(vUv - uBlurStep * 3.230769, 0.0, 1.0)) * 0.070270;
  gl_FragColor = acc;
}
`;

const GLOW_COMPOSITE_FRAGMENT = /* glsl */ `
uniform sampler2D uGlowTex;
uniform float uGlowStrength;

varying vec2 vUv;

void main() {
  vec3 glow = texture2D(uGlowTex, vUv).rgb * uGlowStrength;
  gl_FragColor = vec4(min(glow * 0.58, vec3(1.0)), 1.0);
}
`;

const PRESENT_FRAGMENT = /* glsl */ `
uniform sampler2D uCompositeTex;
uniform vec2 uOverscanOffset;
uniform vec2 uOverscanScale;
uniform vec2 uSubpixelOffset;
uniform vec2 uTexelSize;
uniform float uIrisProgress;
uniform vec2 uIrisCenter;
uniform float uIrisAspect;
uniform vec3 uIrisColor;

varying vec2 vUv;

void main() {
  vec2 rawUv = vUv * uOverscanScale + uOverscanOffset + uSubpixelOffset;
  vec2 clampedUv = clamp(rawUv, uTexelSize * 0.5, vec2(1.0) - uTexelSize * 0.5);
  vec4 texel = texture2D(uCompositeTex, clampedUv);
  if (uIrisProgress > 0.001) {
    vec2 delta = (vUv - uIrisCenter) * vec2(uIrisAspect, 1.0);
    float dist = length(delta);
    float maxRadius = length(vec2(uIrisAspect, 1.0)) * 0.58;
    float openRadius = maxRadius * (1.0 - clamp(uIrisProgress, 0.0, 1.0));
    float edge = smoothstep(openRadius - 0.075, openRadius + 0.02, dist);
    float fullFade = clamp((uIrisProgress - 0.88) / 0.12, 0.0, 1.0);
    texel.rgb = mix(texel.rgb, uIrisColor, max(edge, fullFade));
  }
  gl_FragColor = texel;
  #include <colorspace_fragment>
}
`;

export interface PixelPipelineOptions {
  logicalHeight?: number;
  overscanPx?: number;
  width?: number;
  height?: number;
}

export interface PipelineRenderTargets {
  readonly colorRT: THREE.WebGLRenderTarget;
  readonly normalIdRT: THREE.WebGLRenderTarget;
  readonly gradedRT: THREE.WebGLRenderTarget;
  readonly compositeRT: THREE.WebGLRenderTarget;
  readonly emissiveRT: THREE.WebGLRenderTarget;
  readonly glowBlurRT_A: THREE.WebGLRenderTarget;
  readonly glowBlurRT_B: THREE.WebGLRenderTarget;
}

function createNearestTarget(
  width: number,
  height: number,
  type: THREE.TextureDataType,
  withDepthTexture: boolean,
  withDepthBuffer: boolean,
): THREE.WebGLRenderTarget {
  const depthTexture = withDepthTexture
    ? new THREE.DepthTexture(width, height, THREE.UnsignedIntType)
    : undefined;
  if (depthTexture) {
    depthTexture.format = THREE.DepthFormat;
    depthTexture.minFilter = THREE.NearestFilter;
    depthTexture.magFilter = THREE.NearestFilter;
    depthTexture.compareFunction = null;
    depthTexture.generateMipmaps = false;
  }

  return new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    type,
    generateMipmaps: false,
    depthBuffer: withDepthBuffer || withDepthTexture,
    stencilBuffer: false,
    depthTexture: depthTexture ?? null,
  });
}

function createLinearTarget(
  width: number,
  height: number,
  type: THREE.TextureDataType,
): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type,
    generateMipmaps: false,
    depthBuffer: false,
    stencilBuffer: false,
  });
}

export class PixelPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly _logicalHeight: number;
  private readonly _overscanPx: number;
  private readonly colorBufferType: THREE.TextureDataType;
  private readonly fallbackTex: THREE.DataTexture;

  private readonly quadCamera: THREE.OrthographicCamera;
  private readonly quadScene: THREE.Scene;
  private readonly quadGeometry: THREE.PlaneGeometry;
  private readonly quadMesh: THREE.Mesh;

  private readonly normalIdMaterial: NormalIdMaterial;
  private readonly edgeGradeMaterial: THREE.ShaderMaterial;
  private readonly copyMaterial: THREE.ShaderMaterial;
  private readonly blurMaterial: THREE.ShaderMaterial;
  private readonly glowCompositeMaterial: THREE.ShaderMaterial;
  private readonly presentMaterial: THREE.ShaderMaterial;

  private _logicalWidth = 569;
  private _bufferWidth = 573;
  private _bufferHeight = 324;
  private _glowWidth = 286;
  private _glowHeight = 162;

  private colorRT!: THREE.WebGLRenderTarget;
  private normalIdRT!: THREE.WebGLRenderTarget;
  private gradedRT!: THREE.WebGLRenderTarget;
  private compositeRT!: THREE.WebGLRenderTarget;
  private emissiveRT!: THREE.WebGLRenderTarget;
  private glowBlurRT_A!: THREE.WebGLRenderTarget;
  private glowBlurRT_B!: THREE.WebGLRenderTarget;
  private targetsInitialized = false;

  private readonly savedSize = new THREE.Vector2();
  private readonly savedClearColor = new THREE.Color();

  constructor(renderer: THREE.WebGLRenderer, options: PixelPipelineOptions = {}) {
    this.renderer = renderer;
    this._logicalHeight = Math.max(1, Math.round(options.logicalHeight ?? PIXEL_LOGICAL_HEIGHT));
    this._overscanPx = Math.max(0, Math.round(options.overscanPx ?? PIXEL_OVERSCAN_PX));

    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;

    const supportsHalfFloat =
      this.renderer.extensions.has('EXT_color_buffer_float') ||
      this.renderer.extensions.has('EXT_color_buffer_half_float');
    this.colorBufferType = supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.fallbackTex = createFallbackWhiteTexture();

    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadScene = new THREE.Scene();
    this.quadGeometry = new THREE.PlaneGeometry(2, 2);

    this.normalIdMaterial = new NormalIdMaterial();
    this.normalIdMaterial.onBeforeRender = (_r, _s, _c, _g, object) => {
      this.normalIdMaterial.syncFromObject(object);
    };

    this.edgeGradeMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uColorTex: { value: this.fallbackTex },
        uColorDepthTex: { value: this.fallbackTex },
        uNormalIdTex: { value: this.fallbackTex },
        uOutlineDepthTex: { value: this.fallbackTex },
        uTexelSize: { value: new THREE.Vector2(1 / 573, 1 / 324) },
        uOutlineInkColor: { value: new THREE.Color('#2b2633') },
        uFogColor: { value: new THREE.Color('#d8eadf') },
        uFogDensity: { value: 0.006 },
        uColorGradeTint: { value: new THREE.Color('#ffffff') },
        uNightFactor: { value: 0 },
        uCameraNear: { value: 0.1 },
        uCameraFar: { value: 160 },
        uClipToWorld: { value: new THREE.Matrix4() },
        uFocus: { value: new THREE.Vector3() },
        uWorldPerPixel: { value: 0 },
        uLowMist: { value: 0 },
        uGradeStrength: { value: 0 },
        uContactRadius: { value: 0.25 },
        uContactStrength: { value: 0 },
        uShadowTint: { value: new THREE.Color() },
        uMistMax: { value: 0.22 },
        uDepthEdgeWorld: { value: 0.35 },
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: EDGE_GRADE_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.copyMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uInputTex: { value: this.fallbackTex },
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: COPY_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });

    this.blurMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uInputTex: { value: this.fallbackTex },
        uBlurStep: { value: new THREE.Vector2(1 / 286, 0) },
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: BLUR_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.glowCompositeMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uGlowTex: { value: this.fallbackTex },
        uGlowStrength: { value: 0 },
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: GLOW_COMPOSITE_FRAGMENT,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneMinusDstColorFactor,
      blendDst: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
    });

    this.presentMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uCompositeTex: { value: this.fallbackTex },
        uOverscanOffset: { value: new THREE.Vector2(0, 0) },
        uOverscanScale: { value: new THREE.Vector2(1, 1) },
        uSubpixelOffset: { value: new THREE.Vector2(0, 0) },
        uTexelSize: { value: new THREE.Vector2(1 / 573, 1 / 324) },
        uIrisProgress: { value: 0 },
        uIrisCenter: { value: new THREE.Vector2(0.5, 0.5) },
        uIrisAspect: { value: 16 / 9 },
        uIrisColor: { value: new THREE.Color('#1b1620') },
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: PRESENT_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeometry, this.presentMaterial);
    this.quadMesh.frustumCulled = false;
    this.quadScene.add(this.quadMesh);

    if (options.width !== undefined && options.height !== undefined) {
      this.resize(options.width, options.height);
    } else {
      this.renderer.getSize(this.savedSize);
      this.resize(Math.max(1, this.savedSize.x), Math.max(1, this.savedSize.y));
    }
  }

  get logicalWidth(): number {
    return this._logicalWidth;
  }

  get logicalHeight(): number {
    return this._logicalHeight;
  }

  get bufferWidth(): number {
    return this._bufferWidth;
  }

  get bufferHeight(): number {
    return this._bufferHeight;
  }

  get targets(): PipelineRenderTargets {
    return {
      colorRT: this.colorRT,
      normalIdRT: this.normalIdRT,
      gradedRT: this.gradedRT,
      compositeRT: this.compositeRT,
      emissiveRT: this.emissiveRT,
      glowBlurRT_A: this.glowBlurRT_A,
      glowBlurRT_B: this.glowBlurRT_B,
    };
  }

  resize(viewportWidth: number, viewportHeight: number): void {
    const safeW = Math.max(1, viewportWidth);
    const safeH = Math.max(1, viewportHeight);
    const aspect = safeW / safeH;

    const wLow = Math.max(1, Math.round(this._logicalHeight * aspect));
    const hLow = this._logicalHeight;
    const wBuf = wLow + this._overscanPx * 2;
    const hBuf = hLow + this._overscanPx * 2;

    if (this.colorRT && wBuf === this._bufferWidth && hBuf === this._bufferHeight) {
      return;
    }

    this._logicalWidth = wLow;
    this._bufferWidth = wBuf;
    this._bufferHeight = hBuf;
    this._glowWidth = Math.max(1, Math.floor(wBuf / 2));
    this._glowHeight = Math.max(1, Math.floor(hBuf / 2));

    this.disposeTargets();

    this.colorRT = createNearestTarget(wBuf, hBuf, this.colorBufferType, true, true);
    this.normalIdRT = createNearestTarget(wBuf, hBuf, THREE.UnsignedByteType, true, true);
    this.gradedRT = createNearestTarget(wBuf, hBuf, this.colorBufferType, false, false);
    this.compositeRT = createNearestTarget(wBuf, hBuf, this.colorBufferType, true, true);
    this.emissiveRT = createNearestTarget(wBuf, hBuf, this.colorBufferType, true, true);
    this.glowBlurRT_A = createLinearTarget(this._glowWidth, this._glowHeight, this.colorBufferType);
    this.glowBlurRT_B = createLinearTarget(this._glowWidth, this._glowHeight, this.colorBufferType);
    this.targetsInitialized = false;
  }

  render(
    scene: THREE.Scene,
    cameraRig: CameraRig,
    lightingController: LightingController,
    waterRenderer?: WaterRenderer,
  ): void {
    if (
      cameraRig.bufferWidth !== this._bufferWidth ||
      cameraRig.bufferHeight !== this._bufferHeight
    ) {
      this.resize(cameraRig.logicalWidth, cameraRig.logicalHeight);
    }

    const renderer = this.renderer;
    const camera = cameraRig.camera;
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevClearAlpha = renderer.getClearAlpha();
    renderer.getClearColor(this.savedClearColor);
    const prevOverride = scene.overrideMaterial;
    const prevBackground = scene.background;
    const prevCameraMask = camera.layers.mask;
    const prevShadowAutoUpdate = renderer.shadowMap.autoUpdate;

    const u = lightingController.sharedUniforms;
    u.uResolution.value.set(this._bufferWidth, this._bufferHeight);
    u.uCameraNear.value = camera.near;
    u.uCameraFar.value = camera.far;
    u.uCameraSinElev.value = Math.sin(cameraRig.elevationRad);

    this.syncNormalIdSharedUniforms(lightingController);
    if (!this.targetsInitialized) {
      renderer.initRenderTarget(this.compositeRT);
      renderer.initRenderTarget(this.emissiveRT);
      this.targetsInitialized = true;
    }

    // Pass 1: Opaque scene color + depth (LAYER_OPAQUE)
    const hadShadowMapBeforePass1 = lightingController.directionalLight.shadow.map !== null;
    camera.layers.set(LAYER_OPAQUE);
    scene.overrideMaterial = null;
    renderer.autoClear = true;
    renderer.setRenderTarget(this.colorRT);
    renderer.setClearColor(u.uSkyColor.value, 1);
    renderer.render(scene, camera);

    if (!hadShadowMapBeforePass1 && lightingController.directionalLight.shadow.map !== null) {
      lightingController.syncShadowUniforms();
      renderer.shadowMap.autoUpdate = false;
      renderer.render(scene, camera);
    }
    renderer.shadowMap.autoUpdate = false;
    scene.background = null;

    // Pass 2: Selective Normal + Object-ID (LAYER_OUTLINE)
    camera.layers.set(LAYER_OUTLINE);
    scene.overrideMaterial = this.normalIdMaterial;
    renderer.autoClear = true;
    renderer.setRenderTarget(this.normalIdRT);
    renderer.setClearColor(0x000000, 0);
    renderer.render(scene, camera);
    scene.overrideMaterial = null;

    // Pass 3: Edge Detection & Color Grade -> gradedRT
    this.renderEdgeAndGradePass(cameraRig, lightingController);

    // Pass 4: Copy opaque depth + gradedRT into compositeRT, then Water, FX & Night Emissive Glow
    renderer.setRenderTarget(null);
    renderer.copyTextureToTexture(this.colorRT.depthTexture!, this.compositeRT.depthTexture!);

    waterRenderer?.setOpaqueDepthTexture(this.colorRT.depthTexture);
    waterRenderer?.setSurfaceInputs(this.colorRT.texture, camera, lightingController.currentLighting);
    renderer.setRenderTarget(this.compositeRT);
    renderer.autoClear = false;

    this.copyMaterial.uniforms['uInputTex']!.value = this.gradedRT.texture;
    this.quadMesh.material = this.copyMaterial;
    renderer.render(this.quadScene, this.quadCamera);

    camera.layers.set(LAYER_WATER);
    renderer.render(scene, camera);

    camera.layers.set(LAYER_FX);
    renderer.render(scene, camera);

    const glowStrength = u.uGlowStrength.value;
    if (glowStrength > 0.001) {
      this.renderEmissiveGlowPass(scene, camera, glowStrength);
    }

    // Pass 5: Overscan-compensated nearest-neighbor present
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = true;
    this.renderPresentPass(cameraRig);

    camera.layers.mask = prevCameraMask;
    scene.background = prevBackground;
    scene.overrideMaterial = prevOverride;
    renderer.shadowMap.autoUpdate = prevShadowAutoUpdate;
    renderer.autoClear = prevAutoClear;
    renderer.setClearColor(this.savedClearColor, prevClearAlpha);
  }

  setIrisTransition(progress: number, centerX = 0.5, centerY = 0.5): void {
    const pu = this.presentMaterial.uniforms;
    pu['uIrisProgress']!.value = THREE.MathUtils.clamp(progress, 0, 1);
    (pu['uIrisCenter']!.value as THREE.Vector2).set(centerX, centerY);
  }

  invalidateShadowMap(): void {
    this.renderer.shadowMap.needsUpdate = true;
  }

  dispose(): void {
    this.disposeTargets();
    this.quadGeometry.dispose();
    this.normalIdMaterial.dispose();
    this.edgeGradeMaterial.dispose();
    this.copyMaterial.dispose();
    this.blurMaterial.dispose();
    this.glowCompositeMaterial.dispose();
    this.presentMaterial.dispose();
    this.fallbackTex.dispose();
  }

  private syncNormalIdSharedUniforms(lightingController: LightingController): void {
    const src = lightingController.sharedUniforms;
    const dst = this.normalIdMaterial.uniforms;
    dst['uTime'] = src.uTime;
    dst['uWindStrength'] = src.uWindStrength;
    dst['uResolution'] = src.uResolution;
    dst['uPlayerScreenPos'] = src.uPlayerScreenPos;
    dst['uPlayerDepth'] = src.uPlayerDepth;
    dst['uHasPlayerOcclusion'] = src.uHasPlayerOcclusion;
  }

  private renderEdgeAndGradePass(
    cameraRig: CameraRig,
    lightingController: LightingController,
  ): void {
    const camera = cameraRig.camera;
    const u = lightingController.sharedUniforms;
    const eu = this.edgeGradeMaterial.uniforms;
    eu['uColorTex']!.value = this.colorRT.texture;
    eu['uColorDepthTex']!.value = this.colorRT.depthTexture!;
    eu['uNormalIdTex']!.value = this.normalIdRT.texture;
    eu['uOutlineDepthTex']!.value = this.normalIdRT.depthTexture!;
    (eu['uTexelSize']!.value as THREE.Vector2).set(1 / this._bufferWidth, 1 / this._bufferHeight);
    (eu['uOutlineInkColor']!.value as THREE.Color).copy(u.uOutlineInkColor.value);
    (eu['uFogColor']!.value as THREE.Color).copy(u.uFogColor.value);
    eu['uFogDensity']!.value = u.uFogDensity.value;
    (eu['uColorGradeTint']!.value as THREE.Color).copy(u.uColorGradeTint.value);
    eu['uNightFactor']!.value = u.uNightFactor.value;
    eu['uCameraNear']!.value = camera.near;
    eu['uCameraFar']!.value = camera.far;
    const clipToWorld = eu['uClipToWorld']!.value as THREE.Matrix4;
    clipToWorld.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    cameraRig.getFocusTarget(eu['uFocus']!.value);
    eu['uWorldPerPixel']!.value = cameraRig.getTexelWorldSize();
    eu['uLowMist']!.value = u.uLowMist.value;
    eu['uGradeStrength']!.value = u.uGradeStrength.value;
    eu['uContactStrength']!.value = u.uContactStrength.value;
    (eu['uShadowTint']!.value as THREE.Color).copy(u.uShadowTint.value);
    eu['uMistMax']!.value = u.uMistMax.value;

    this.quadMesh.material = this.edgeGradeMaterial;
    this.renderer.setRenderTarget(this.gradedRT);
    this.renderer.autoClear = true;
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  private renderEmissiveGlowPass(
    scene: THREE.Scene,
    camera: THREE.OrthographicCamera,
    glowStrength: number,
  ): void {
    const renderer = this.renderer;

    renderer.setRenderTarget(null);
    renderer.copyTextureToTexture(this.colorRT.depthTexture!, this.emissiveRT.depthTexture!);

    renderer.setRenderTarget(this.emissiveRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clearColor();
    renderer.autoClear = false;
    camera.layers.set(LAYER_EMISSIVE);
    renderer.render(scene, camera);

    this.quadMesh.material = this.blurMaterial;
    renderer.autoClear = true;

    this.blurMaterial.uniforms['uInputTex']!.value = this.emissiveRT.texture;
    (this.blurMaterial.uniforms['uBlurStep']!.value as THREE.Vector2).set(1 / this._glowWidth, 0);
    renderer.setRenderTarget(this.glowBlurRT_A);
    renderer.render(this.quadScene, this.quadCamera);

    this.blurMaterial.uniforms['uInputTex']!.value = this.glowBlurRT_A.texture;
    (this.blurMaterial.uniforms['uBlurStep']!.value as THREE.Vector2).set(0, 1 / this._glowHeight);
    renderer.setRenderTarget(this.glowBlurRT_B);
    renderer.render(this.quadScene, this.quadCamera);

    this.glowCompositeMaterial.uniforms['uGlowTex']!.value = this.glowBlurRT_B.texture;
    this.glowCompositeMaterial.uniforms['uGlowStrength']!.value = glowStrength;
    this.quadMesh.material = this.glowCompositeMaterial;
    renderer.setRenderTarget(this.compositeRT);
    renderer.autoClear = false;
    renderer.render(this.quadScene, this.quadCamera);
  }

  private renderPresentPass(cameraRig: CameraRig): void {
    const { remX, remY } = cameraRig.getTexelRemainder();
    const pu = this.presentMaterial.uniforms;
    pu['uCompositeTex']!.value = this.compositeRT.texture;
    (pu['uOverscanOffset']!.value as THREE.Vector2).set(
      this._overscanPx / this._bufferWidth,
      this._overscanPx / this._bufferHeight,
    );
    (pu['uOverscanScale']!.value as THREE.Vector2).set(
      this._logicalWidth / this._bufferWidth,
      this._logicalHeight / this._bufferHeight,
    );
    (pu['uSubpixelOffset']!.value as THREE.Vector2).set(
      remX / this._bufferWidth,
      remY / this._bufferHeight,
    );
    (pu['uTexelSize']!.value as THREE.Vector2).set(1 / this._bufferWidth, 1 / this._bufferHeight);
    pu['uIrisAspect']!.value = this._logicalWidth / Math.max(1, this._logicalHeight);

    this.quadMesh.material = this.presentMaterial;
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  private disposeTargets(): void {
    this.colorRT?.dispose();
    this.normalIdRT?.dispose();
    this.gradedRT?.dispose();
    this.compositeRT?.dispose();
    this.emissiveRT?.dispose();
    this.glowBlurRT_A?.dispose();
    this.glowBlurRT_B?.dispose();
  }
}

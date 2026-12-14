import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import type { ZoneState } from '../sim/state';
import { CROWN, WINDOW } from './HorizonModels';
import { buildHorizon } from './HorizonTerrain';
import type { SharedLightingUniforms } from './LightingController';
import {
  ARCH_ATLAS_SPEC, FOLIAGE_ATLAS_SPEC, SLOT_GUTTER_PX, SLOT_INNER_SIZE, SLOT_STRIDE_PX,
  TERRAIN_ATLAS_SPEC, TEXELS_PER_TILE,
  type SeasonalTextureBundle,
} from './PixelTextures';
import { SAMPLE_PIXEL_SHARP_GLSL } from './PixelToonMaterial';
import { assignRenderLayers, LAYER_OPAQUE, LAYER_WATER } from './layers';

const vertexShader = `
attribute float aTerrainMode;
varying float vMode;
varying vec2 vUv;
varying vec3 vPosition;
varying vec3 vColor;
varying vec3 vNormal;

void main() {
  vUv = uv;
  vPosition = position;
  vNormal = normal;
  vColor = color;
  vMode = aTerrainMode;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  if (view.z > -4.0) {
    view.z = -0.2 - 3.8 / (1.0 + (view.z + 4.0) / 3.8);
  }
  gl_Position = projectionMatrix * view;
}
`;

const fragmentShader = `
${SAMPLE_PIXEL_SHARP_GLSL}
uniform sampler2D uMap;
uniform sampler2D uArchitecture;
uniform sampler2D uFoliage;
uniform vec2 uCenter;
uniform vec3 uRock;
uniform vec3 uSnow;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uAmbientColor;
uniform float uAmbientIntensity;
uniform vec3 uShadowTint;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uSkyColor;
uniform float uLanternEmissiveIntensity;
varying float vMode;
varying vec2 vUv;
varying vec3 vPosition;
varying vec3 vColor;
varying vec3 vNormal;

float cluster(vec3 cell) {
  vec3 seed = fract(cell * vec3(0.1031, 0.11369, 0.13787));
  seed += dot(seed, seed.yzx + 19.19);
  return fract((seed.x + seed.y) * seed.z);
}

vec3 groundColor(vec3 pixels, vec3 n) {
  vec2 p = pixels.xz;
  vec2 seam = floor(p + 0.5);
  vec2 snapped = seam + clamp((p - seam) / max(fwidth(p), vec2(0.0001)), -0.5, 0.5);
  vec2 size = vec2(${TERRAIN_ATLAS_SPEC.width}.0, ${TERRAIN_ATLAS_SPEC.height}.0);
  vec2 slot = mod(snapped, ${SLOT_INNER_SIZE}.0) + ${SLOT_GUTTER_PX}.0;
  vec3 grass = texture2D(uMap, slot / size).rgb;
  float tufts = cluster(floor(pixels / vec3(4.0, 3.0, 4.0)));
  if (vMode > 1.5) {
    slot.x += (vMode - 1.0) * ${SLOT_STRIDE_PX}.0;
    vec3 road = texture2D(uMap, slot / size).rgb;
    float edge = min(vUv.x, 1.0 - vUv.x) + (tufts - 0.5) * 0.09;
    return mix(grass, road, smoothstep(-0.025, 0.095, edge));
  }
  float strata = cluster(floor(pixels / vec3(11.0, 4.0, 9.0)));
  float rockDetail = 0.78 + strata * 0.32 + tufts * 0.13;
  float height = vPosition.y + (strata - 0.5) * 0.85 + (tufts - 0.5) * 0.3;
  float exposure = smoothstep(4.6, 8.4, height + (1.0 - n.y) * 4.0);
  float snow = smoothstep(10.2, 11.8, height + n.y);
  vec3 stone = mix(uRock, uSnow, snow) * rockDetail;
  return mix(grass * (0.91 + tufts * 0.09), stone, exposure);
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 pixels = vPosition * ${TEXELS_PER_TILE}.0;
  vec3 albedo = vColor;
  if (vMode < 0.5) {
    albedo *= samplePixelSharp(uArchitecture, vUv, vec2(${ARCH_ATLAS_SPEC.width}.0, ${ARCH_ATLAS_SPEC.height}.0)).rgb;
  } else if (vMode < 3.5) {
    albedo *= groundColor(pixels, n);
  } else if (vMode > ${CROWN - 0.5}) {
    albedo *= samplePixelSharp(uFoliage, vUv, vec2(${FOLIAGE_ATLAS_SPEC.width}.0, ${FOLIAGE_ATLAS_SPEC.height}.0)).rgb;
  }
  float diffuse = max(dot(n, uSunDir), 0.0);
  float band = floor(min(diffuse, 0.999) * 4.0) / 3.0;
  if (vMode > 0.5 && vMode < 3.5) {
    band = mix(band, diffuse, 0.78) * 0.87;
  }
  vec3 ambient = mix(uAmbientColor * uAmbientIntensity, uShadowTint * (uAmbientIntensity + 0.25), 0.55);
  vec3 lit = albedo * (ambient * (0.95 + n.y * 0.11) + uSunColor * uSunIntensity * band);
  if (abs(vMode - ${WINDOW}.0) < 0.5) lit += albedo * uLanternEmissiveIntensity;
  float radius = length(vPosition.xz - uCenter);
  float haze = smoothstep(29.0, 73.0, radius) * (0.29 + uFogDensity * 9.0);
  vec3 air = mix(uFogColor, uSkyColor, 0.44);
  vec3 valley = mix(lit, air, haze);
  gl_FragColor = vec4(mix(valley, uSkyColor, smoothstep(78.0, 120.0, radius)), 1.0);
}
`;

export class ValleyHorizon {
  readonly group = new THREE.Group();
  private readonly material: THREE.ShaderMaterial;
  private zone: ZoneState | null = null;
  private bundle: SeasonalTextureBundle | null = null;
  private waterMeshes: readonly THREE.Mesh[] = [];

  constructor(lighting: SharedLightingUniforms) {
    this.material = new THREE.ShaderMaterial({
      vertexColors: true,
      uniforms: {
        ...lighting,
        uMap: { value: null },
        uArchitecture: { value: null },
        uFoliage: { value: null },
        uCenter: { value: new THREE.Vector2() },
        uRock: { value: new THREE.Color(PALETTE.slate) },
        uSnow: { value: new THREE.Color(PALETTE.snowShadow) },
      },
      vertexShader,
      fragmentShader,
    });
    this.group.visible = false;
  }

  sync(zone: ZoneState, bundle: SeasonalTextureBundle, waterMeshes: readonly THREE.Mesh[]) {
    if (zone.id === this.zone?.id && bundle === this.bundle) return;
    this.clear();
    if (zone.id === 'farmhouse' || zone.id === 'cavern') return;

    this.zone = zone;
    this.bundle = bundle;
    this.waterMeshes = waterMeshes;
    this.material.uniforms['uMap']!.value = bundle.terrainAtlas;
    this.material.uniforms['uArchitecture']!.value = bundle.archAtlas;
    this.material.uniforms['uFoliage']!.value = bundle.foliageAtlas;
    this.material.uniforms['uCenter']!.value.set(zone.width / 2, zone.height / 2);
    const { terrain, stream } = buildHorizon(zone, bundle.season);
    const land = new THREE.Mesh(terrain, this.material);
    assignRenderLayers(land, [LAYER_OPAQUE]);
    this.group.add(land);
    if (stream) {
      const source = waterMeshes[zone.id === 'homestead' ? 1 : 0]!;
      const creek = new THREE.Mesh(stream, source.material);
      assignRenderLayers(creek, [LAYER_WATER]);
      this.group.add(creek);
    }
    this.group.visible = true;
  }

  setSeason(bundle: SeasonalTextureBundle) {
    if (this.zone) this.sync(this.zone, bundle, this.waterMeshes);
  }

  private clear() {
    for (const mesh of this.group.children as THREE.Mesh[]) mesh.geometry.dispose();
    this.group.clear();
    this.group.visible = false;
    this.zone = null;
    this.bundle = null;
    this.waterMeshes = [];
  }

  dispose() {
    this.clear();
    this.material.dispose();
  }
}

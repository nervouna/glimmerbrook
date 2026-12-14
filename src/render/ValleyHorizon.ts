import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import type { ZoneState } from '../sim/state';
import { WINDOW } from './HorizonModels';
import { buildHorizon } from './HorizonTerrain';
import type { SharedLightingUniforms } from './LightingController';
import {
  SLOT_GUTTER_PX, SLOT_INNER_SIZE, SLOT_STRIDE_PX, TERRAIN_ATLAS_SPEC, TEXELS_PER_TILE,
  type SeasonalTextureBundle,
} from './PixelTextures';
import { assignRenderLayers, LAYER_OPAQUE, LAYER_WATER } from './layers';

const vertexShader = `
attribute float aTerrainMode;
varying float vMode;
varying vec3 vPosition;
varying vec3 vColor;
varying vec3 vNormal;

void main() {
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
uniform sampler2D uMap;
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
varying vec3 vPosition;
varying vec3 vColor;
varying vec3 vNormal;

void main() {
  vec2 p = vPosition.xz * ${TEXELS_PER_TILE}.0;
  vec2 seam = floor(p + 0.5);
  vec2 snapped = seam + clamp((p - seam) / max(fwidth(p), vec2(0.0001)), -0.5, 0.5);
  vec3 albedo = vColor;
  if (vMode > 0.5 && vMode < 3.5) {
    vec2 offset = vec2((vMode - 1.0) * ${SLOT_STRIDE_PX}.0, 0.0) + ${SLOT_GUTTER_PX}.0;
    vec2 uv = (offset + mod(snapped, ${SLOT_INNER_SIZE}.0)) /
      vec2(${TERRAIN_ATLAS_SPEC.width}.0, ${TERRAIN_ATLAS_SPEC.height}.0);
    albedo *= texture2D(uMap, uv).rgb;
    albedo = mix(albedo, uRock, smoothstep(6.0, 9.0, vPosition.y));
    albedo = mix(albedo, uSnow, smoothstep(10.0, 12.0, vPosition.y + vNormal.y));
  }
  vec3 n = normalize(vNormal);
  float band = floor(clamp(dot(n, uSunDir), 0.0, 0.999) * 4.0) / 3.0;
  vec3 ambient = mix(uAmbientColor * uAmbientIntensity, uShadowTint * (uAmbientIntensity + 0.25), 0.55);
  vec3 lit = albedo * (ambient * (0.95 + n.y * 0.11) + uSunColor * uSunIntensity * band);
  if (vMode > ${WINDOW - 0.5}) lit += albedo * uLanternEmissiveIntensity;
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

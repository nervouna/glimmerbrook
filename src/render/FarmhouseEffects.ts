import * as THREE from 'three';
import { type LightingState, PALETTE as p, SEASONAL_PRESETS } from '../content/palette';
import { PORCH_HEIGHT } from '../game/collision';
import type { Season } from '../sim/state';
import { InteriorArt } from './FarmhouseArt';
import { GeometryBuilder, v3 } from './GeometryBuilder';
import type { PointLightSource } from './LightingController';
import type { PixelToonMaterial } from './PixelToonMaterial';
import { TEXELS_PER_TILE as px } from './PixelTextures';
import { LAYER_FX, assignRenderLayers } from './layers';

export function cutAwayNearWall(mesh: THREE.Mesh, axis: 'x' | 'z') {
  const direction = new THREE.Vector3();
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    camera.getWorldDirection(direction);
    mesh.geometry.setDrawRange(0, direction[axis] < 0 ? Infinity : 0);
  };
  mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(0, Infinity);
}

export function buildFlame() {
  const art = new InteriorArt();
  art.box(-6, 0, -1, 12, 2, 3, p.mapleCrimson);
  art.box(-5, 2, -1, 4, 3, 2, p.hearthOrange);
  art.box(-4, 5, -1, 2, 2, 2, p.hearthOrange);
  art.box(-2, 1, -2, 5, 5, 4, p.sunflowerGold);
  art.box(0, 6, -1, 2, 2, 2, p.warmLantern);
  art.box(-1, 8, -1, 2, 1, 2, p.hearthOrange);
  art.box(3, 2, 0, 2, 4, 2, p.hearthOrange);
  art.box(-1, 1, 2, 2, 3, 1, p.creamPlaster);
  return art.geometry.build();
}

export function buildEmbers() {
  const art = new InteriorArt();
  for (const x of [20, 23, 26]) art.box(x, 5, 31, 1, 3, 1, p.hearthOrange);
  for (const x of [104, 109, 114, 119]) art.box(x, 4, 28, 1, 2, 2, p.mapleCrimson);
  for (const [x, y, z] of [[53, 23, 33], [170, 21, 70], [101, 28, 28]] as const) {
    art.box(x - 1, y, z - 1, 2, 2, 2, p.sunflowerGold);
    art.box(x, y + 2, z, 1, 1, 1, p.creamPlaster);
  }
  return art.geometry.build();
}

function buildSunlight() {
  const beams = new GeometryBuilder();
  for (const z of [5, 6.0625]) {
    const end = z + 15 / px;
    for (const [height, reach] of [[15, 2.5], [24, 4.25]] as const) {
      const source = 11 / px;
      const y = height / px;
      const shift = reach * 0.25;
      beams.addShadedQuad(
        v3(source, y, z), v3(source, y, end),
        v3(reach, 0.025, end + shift), v3(reach, 0.025, z + shift),
        v3(0, 1, 0), 0, 0, 1, 1, 0xffffff, 0xffffff, 0x888888, 0x888888,
      );
      const left = reach - 1.5;
      beams.addQuad(
        v3(left, 0.025, z + shift - 0.375), v3(left, 0.025, end + shift - 0.375),
        v3(reach - 0.125, 0.025, end + shift), v3(reach - 0.125, 0.025, z + shift),
        v3(0, 1, 0), 0, 0, 1, 1,
      );
    }
  }
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    color: p.sand,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  material.forceSinglePass = true;
  const shaft = new THREE.Mesh(beams.build(), material);
  shaft.name = 'farmhouse_sunlight';
  shaft.position.y = PORCH_HEIGHT;
  assignRenderLayers(shaft, [LAYER_FX]);
  return shaft;
}

function localLight(id: string, x: number, y: number, z: number, radius: number, color: string): PointLightSource {
  return {
    id,
    position: new THREE.Vector3(x, PORCH_HEIGHT + y, z),
    radius,
    color,
    intensity: 0,
    emissiveScaled: false,
  };
}

export function addFarmhouseEffects(
  group: THREE.Group,
  glass: PixelToonMaterial,
  flame: THREE.Mesh<THREE.BufferGeometry, PixelToonMaterial>,
  embers: PixelToonMaterial,
) {
  const shaft = buildSunlight();
  const dustGeometry = new THREE.BufferGeometry();
  const motes = new THREE.BufferAttribute(new Float32Array(14 * 3), 3);
  motes.setUsage(THREE.DynamicDrawUsage);
  dustGeometry.setAttribute('position', motes);
  dustGeometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(2.5, 1, 6.5), 2.5);
  const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({
    color: p.creamPlaster, size: 1, sizeAttenuation: false, transparent: true, depthWrite: false,
  }));
  dust.name = 'farmhouse_dust';
  dust.position.y = PORCH_HEIGHT;
  assignRenderLayers(dust, [LAYER_FX]);
  group.add(shaft, dust);

  const hearth = localLight('farmhouse_hearth_fire', 7, 0.85, 2.05, 6.5, p.hearthOrange);
  const bedside = localLight('farmhouse_bedside_lamp', 53 / px, 1.6, 2.2, 3.8, p.warmLantern);
  const desk = localLight('farmhouse_desk_candle', 170 / px, 1.5, 4.5, 3.6, p.warmLantern);
  const window = localLight('farmhouse_window_light', 1.3, 1.6, 6, 4.8, p.sand);
  const pane = glass.uniforms['uBaseColor']!.value as THREE.Color;
  const sky = new THREE.Color();
  const moon = new THREE.Color(p.waterDeep);

  return {
    pointLights: [hearth, bedside, desk, window],
    setSeason(season: Season) {
      sky.set(SEASONAL_PRESETS[season].particleAccent);
      pane.copy(sky);
    },
    update(time: number, lighting: LightingState) {
      const minute = lighting.minuteOfDay;
      const dawn = THREE.MathUtils.smoothstep(minute, 330, 480);
      const dusk = THREE.MathUtils.smoothstep(minute, 990, 1170);
      const daylight = dawn * (1 - dusk);
      const sunshine = daylight * (lighting.weather === 'rainy' ? 0.18 : 1);
      const flicker = Math.sin(time * 11.5) * 0.09 + Math.cos(time * 19.3) * 0.05;
      const shimmer = Math.sin(time * 7.3) * 0.04;
      flame.scale.set(1 - flicker * 0.35, 1 + flicker, 1);
      flame.material.uniforms['uEmissiveIntensity']!.value = 0.58 + flicker;
      embers.uniforms['uEmissiveIntensity']!.value = 0.72 + shimmer + (1 - daylight) * 0.3;
      hearth.intensity = 1.42 - 0.58 * daylight + flicker;
      bedside.intensity = 0.98 - 0.86 * daylight + shimmer;
      desk.intensity = 1.05 - 0.94 * daylight - shimmer;
      window.intensity = 0.12 + 0.52 * sunshine;
      pane.copy(moon).lerp(sky, daylight);
      glass.uniforms['uEmissiveIntensity']!.value = 0.06 + sunshine * 0.46;
      shaft.visible = sunshine > 0;
      shaft.material.opacity = 0.17 * sunshine;
      dust.visible = shaft.visible;
      dust.material.opacity = 0.8 * sunshine;
      if (!dust.visible) return;
      for (let i = 0; i < motes.count; i++) {
        const phase = i * 2.4 + time * 0.62;
        const x = 1.15 + (i % 7) * 0.43 + Math.sin(phase) * 0.12;
        const y = (4.25 - x) * 0.4 + Math.cos(phase) * 0.16;
        const z = 5.1 + (i * 0.79) % 1.8 + x * 0.25 + Math.sin(phase * 0.7) * 0.12;
        motes.setXYZ(i, x, y, z);
      }
      motes.needsUpdate = true;
    },
  };
}

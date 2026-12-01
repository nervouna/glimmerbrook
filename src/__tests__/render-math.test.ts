import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PALETTE, sampleLightingState } from '../content/palette';
import {
  CAMERA_AZIMUTHS_DEG,
  CameraRig,
  DEFAULT_LOGICAL_HEIGHT,
  DEFAULT_OVERSCAN_PX,
} from '../render/CameraRig';
import {
  DEFAULT_SHADOW_FRUSTUM_SIZE,
  DEFAULT_SHADOW_MAP_SIZE,
  LightingController,
  MAX_POINT_LIGHTS,
  type PointLightSource,
  selectNearestPointLights,
} from '../render/LightingController';
import { NormalIdMaterial } from '../render/NormalIdMaterial';
import { PixelToonMaterial } from '../render/PixelToonMaterial';
import { WaterRenderer } from '../render/WaterRenderer';
import {
  LAYER_EMISSIVE,
  LAYER_FX,
  LAYER_OPAQUE,
  LAYER_OUTLINE,
  LAYER_WATER,
  assignRenderLayers,
} from '../render/layers';

describe('render layers', () => {
  it('defines distinct layer indices 0..4 matching the 5-pass contract', () => {
    expect(LAYER_OPAQUE).toBe(0);
    expect(LAYER_OUTLINE).toBe(1);
    expect(LAYER_WATER).toBe(2);
    expect(LAYER_FX).toBe(3);
    expect(LAYER_EMISSIVE).toBe(4);

    const mesh = new THREE.Mesh();
    assignRenderLayers(mesh, [LAYER_WATER]);
    expect(mesh.layers.isEnabled(LAYER_WATER)).toBe(true);
    expect(mesh.layers.isEnabled(LAYER_OPAQUE)).toBe(false);
    expect(mesh.layers.isEnabled(LAYER_OUTLINE)).toBe(false);
  });
});

describe('CameraRig 4-way rotation, movement axes, and texel snapping', () => {
  it('cycles through 45, 135, 225, 315 azimuths on CCW (Q) and CW (E) with 0.35s tween', () => {
    const rig = new CameraRig({ viewportWidth: 1280, viewportHeight: 720 });
    expect(CAMERA_AZIMUTHS_DEG).toEqual([45, 135, 225, 315]);
    expect(rig.targetAzimuthDeg).toBe(45);
    expect(rig.currentAzimuthDeg).toBe(45);
    expect(rig.isRotating).toBe(false);

    rig.rotateCCW();
    expect(rig.targetAzimuthDeg).toBe(135);
    expect(rig.isRotating).toBe(true);
    expect(rig.isSnappingActive).toBe(false);

    rig.update(0.18);
    expect(rig.isRotating).toBe(true);
    expect(rig.currentAzimuthDeg).toBeGreaterThan(45);
    expect(rig.currentAzimuthDeg).toBeLessThan(135);

    rig.update(0.25);
    expect(rig.isRotating).toBe(false);
    expect(rig.currentAzimuthDeg).toBe(135);
    expect(rig.isSnappingActive).toBe(true);

    rig.rotateCCW();
    rig.update(0.5);
    expect(rig.currentAzimuthDeg).toBe(225);

    rig.rotateCCW();
    rig.update(0.5);
    expect(rig.currentAzimuthDeg).toBe(315);

    rig.rotateCCW();
    rig.update(0.5);
    expect(rig.currentAzimuthDeg).toBe(45);

    rig.rotateCW();
    rig.update(0.5);
    expect(rig.currentAzimuthDeg).toBe(315);

    rig.rotateCW();
    rig.update(0.5);
    expect(rig.currentAzimuthDeg).toBe(225);
  });

  it('provides orthonormal screen-aligned WASD movement axes across all 4 rotations', () => {
    const rig = new CameraRig({ viewportWidth: 1280, viewportHeight: 720 });
    const worldUp = new THREE.Vector3(0, 1, 0);

    const expectedByAzimuth: Record<number, { forward: [number, number]; right: [number, number] }> = {
      45: {
        forward: [-Math.SQRT1_2, -Math.SQRT1_2],
        right: [Math.SQRT1_2, -Math.SQRT1_2],
      },
      135: {
        forward: [-Math.SQRT1_2, Math.SQRT1_2],
        right: [-Math.SQRT1_2, -Math.SQRT1_2],
      },
      225: {
        forward: [Math.SQRT1_2, Math.SQRT1_2],
        right: [-Math.SQRT1_2, Math.SQRT1_2],
      },
      315: {
        forward: [Math.SQRT1_2, -Math.SQRT1_2],
        right: [Math.SQRT1_2, Math.SQRT1_2],
      },
    };

    for (const deg of CAMERA_AZIMUTHS_DEG) {
      rig.setAzimuthDeg(deg, true);
      const { forward, right } = rig.getMovementAxes();
      const expected = expectedByAzimuth[deg]!;

      expect(forward.y).toBe(0);
      expect(right.y).toBe(0);
      expect(forward.length()).toBeCloseTo(1, 6);
      expect(right.length()).toBeCloseTo(1, 6);
      expect(forward.dot(right)).toBeCloseTo(0, 6);

      const cross = new THREE.Vector3().crossVectors(forward, worldUp);
      expect(cross.distanceTo(right)).toBeLessThan(1e-6);

      expect(forward.x).toBeCloseTo(expected.forward[0], 6);
      expect(forward.z).toBeCloseTo(expected.forward[1], 6);
      expect(right.x).toBeCloseTo(expected.right[0], 6);
      expect(right.z).toBeCloseTo(expected.right[1], 6);
    }
  });

  it('maintains texel-snap remainder strictly within [-0.5, 0.5] and square overscan frustum', () => {
    const rig = new CameraRig({
      viewportWidth: 1280,
      viewportHeight: 720,
      worldHeight: 16,
    });

    expect(rig.logicalHeight).toBe(DEFAULT_LOGICAL_HEIGHT);
    expect(rig.overscanPx).toBe(DEFAULT_OVERSCAN_PX);
    expect(rig.bufferHeight).toBe(DEFAULT_LOGICAL_HEIGHT + DEFAULT_OVERSCAN_PX * 2);
    expect(rig.bufferWidth).toBe(rig.logicalWidth + DEFAULT_OVERSCAN_PX * 2);
    expect(rig.getTexelWorldSize()).toBeCloseTo(16 / DEFAULT_LOGICAL_HEIGHT, 6);

    const frustumW = rig.camera.right - rig.camera.left;
    const frustumH = rig.camera.top - rig.camera.bottom;
    expect(frustumW / rig.bufferWidth).toBeCloseTo(rig.getTexelWorldSize(), 6);
    expect(frustumH / rig.bufferHeight).toBeCloseTo(rig.getTexelWorldSize(), 6);

    for (let i = 0; i < 60; i += 1) {
      rig.setFocusTarget(17 + i * 0.0137, (i % 5) * 0.041, 7 + i * 0.0193);
      rig.update(1 / 60);
      const { remX, remY } = rig.getTexelRemainder();
      expect(remX).toBeGreaterThanOrEqual(-0.5);
      expect(remX).toBeLessThanOrEqual(0.5);
      expect(remY).toBeGreaterThanOrEqual(-0.5);
      expect(remY).toBeLessThanOrEqual(0.5);
    }
  });

  it('suspends texel snapping during micro-shake and re-locks on settle', () => {
    const rig = new CameraRig({ viewportWidth: 1280, viewportHeight: 720 });
    rig.snapToTarget(17, 0, 7);
    expect(rig.isSnappingActive).toBe(true);

    rig.triggerShake(1, 0, 0.12, 0.15);
    rig.update(0.02);
    expect(rig.isShaking).toBe(true);
    expect(rig.isSnappingActive).toBe(false);
    expect(rig.getTexelRemainder()).toEqual({ remX: 0, remY: 0 });

    rig.update(0.25);
    expect(rig.isShaking).toBe(false);
    expect(rig.isSnappingActive).toBe(true);
  });
});

describe('LightingController point-light pooling, lighting curves, and shadow texel snapping', () => {
  it('pools and sorts up to 8 nearest active point lights relative to focus target', () => {
    const sources: PointLightSource[] = Array.from({ length: 14 }, (_, idx) => ({
      id: `lamp_${idx}`,
      position: new THREE.Vector3(idx * 2, 1.5, idx % 2 === 0 ? 0 : 1),
      color: PALETTE.warmLantern,
      radius: idx === 1 ? 0 : 8,
      intensity: idx === 2 ? 0 : 1,
    }));

    const focus = new THREE.Vector3(10.2, 0, 0.4);
    const selected = selectNearestPointLights(focus, sources, MAX_POINT_LIGHTS);

    expect(selected).toHaveLength(MAX_POINT_LIGHTS);
    const selectedIds = selected.map((l) => l.id);
    expect(selectedIds).not.toContain('lamp_1');
    expect(selectedIds).not.toContain('lamp_2');

    for (let i = 1; i < selected.length; i += 1) {
      expect(selected[i]!.distanceSq).toBeGreaterThanOrEqual(selected[i - 1]!.distanceSq);
    }
    expect(selected[0]!.id).toBe('lamp_5');

    const controller = new LightingController();
    controller.update({
      minuteOfDay: 1290,
      season: 'spring',
      weather: 'sunny',
      focusTarget: focus,
      pointLights: sources,
    });

    expect(controller.sharedUniforms.uPointLightCount.value).toBe(MAX_POINT_LIGHTS);
    expect(controller.getPooledPointLights().map((l) => l.id)).toEqual(selectedIds);
  });

  it('updates shared uniforms across dawn, noon, golden hour, dusk, night, and rain', () => {
    const controller = new LightingController();
    const focus = new THREE.Vector3(17, 0, 7);

    const noon = controller.update({
      minuteOfDay: 720,
      season: 'spring',
      weather: 'sunny',
      focusTarget: focus,
    });
    const noonExpected = sampleLightingState(720, 'spring', 'sunny');
    expect(noon.sunIntensity).toBeCloseTo(noonExpected.sunIntensity, 6);
    expect(controller.sharedUniforms.uGlowStrength.value).toBe(0);
    expect(controller.sharedUniforms.uNightFactor.value).toBe(0);
    expect(controller.sharedUniforms.uOutlineInkColor.value.getHexString()).not.toBe('000000');

    const golden = controller.update({
      minuteOfDay: 1020,
      season: 'autumn',
      weather: 'breezy',
      focusTarget: focus,
    });
    expect(golden.season).toBe('autumn');
    expect(controller.sharedUniforms.uWindStrength.value).toBeGreaterThan(1);
    expect(controller.sharedUniforms.uGlowStrength.value).toBeGreaterThan(0);

    controller.update({
      minuteOfDay: 1290,
      season: 'winter',
      weather: 'rainy',
      focusTarget: focus,
    });
    expect(controller.sharedUniforms.uNightFactor.value).toBeGreaterThan(0.8);
    expect(controller.sharedUniforms.uGlowStrength.value).toBeGreaterThan(0.5);
    expect(controller.sharedUniforms.uWaterShallow.value.getHexString()).toBe(
      new THREE.Color(PALETTE.iceBlue).getHexString(),
    );
  });

  it('snaps directional shadow target strictly to 2048x2048 shadow-map texel steps', () => {
    const controller = new LightingController();
    expect(controller.directionalLight.shadow.mapSize.x).toBe(DEFAULT_SHADOW_MAP_SIZE);
    expect(controller.directionalLight.shadow.mapSize.y).toBe(DEFAULT_SHADOW_MAP_SIZE);

    const shadowTexelWorld = DEFAULT_SHADOW_FRUSTUM_SIZE / DEFAULT_SHADOW_MAP_SIZE;
    controller.update({
      minuteOfDay: 540,
      season: 'spring',
      weather: 'sunny',
      focusTarget: new THREE.Vector3(17, 0, 7),
    });
    const firstTarget = controller.directionalLight.target.position.clone();
    const firstMatrix = controller.sharedUniforms.uShadowMatrix.value.clone();

    controller.update({
      minuteOfDay: 540,
      season: 'spring',
      weather: 'sunny',
      focusTarget: firstTarget
        .clone()
        .add(new THREE.Vector3(shadowTexelWorld * 0.1, 0, shadowTexelWorld * 0.1)),
    });
    const secondTarget = controller.directionalLight.target.position.clone();

    expect(secondTarget.distanceTo(firstTarget)).toBeLessThan(1e-6);
    expect(controller.sharedUniforms.uShadowMatrix.value.equals(firstMatrix)).toBe(true);

    controller.update({
      minuteOfDay: 540,
      season: 'spring',
      weather: 'sunny',
      focusTarget: firstTarget.clone().add(new THREE.Vector3(shadowTexelWorld * 3.0, 0, 0)),
    });
    const thirdTarget = controller.directionalLight.target.position.clone();
    expect(thirdTarget.distanceTo(firstTarget)).toBeGreaterThan(shadowTexelWorld * 0.5);
  });

  it('wires shared lighting uniforms cleanly into PixelToonMaterial, NormalIdMaterial, and WaterRenderer', () => {
    const controller = new LightingController();
    const toon = new PixelToonMaterial({
      sharedUniforms: controller.sharedUniforms,
      color: PALETTE.roofTerracotta,
      windAmp: 0.08,
      windPhase: 0.5,
      outlineObjectId: 17,
      occlusionCutout: true,
      occlusionRadius: 0.095,
      occlusionInnerRadius: 0.052,
    });
    const normalId = new NormalIdMaterial({ sharedUniforms: controller.sharedUniforms });
    const water = new WaterRenderer({ sharedUniforms: controller.sharedUniforms });

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), toon);
    normalId.syncFromObject(mesh);
    expect(normalId.uniforms['uObjectId']!.value).toBe(17);
    expect(normalId.uniforms['uWindAmp']!.value).toBe(0.08);
    expect(normalId.uniforms['uWindPhase']!.value).toBe(0.5);
    expect(normalId.uniforms['uOcclusionCutout']!.value).toBe(1);
    expect(normalId.uniforms['uOcclusionRadius']!.value).toBeCloseTo(0.095, 6);
    expect(normalId.uniforms['uOcclusionInnerRadius']!.value).toBeCloseTo(0.052, 6);

    controller.update({
      minuteOfDay: 1200,
      season: 'winter',
      weather: 'breezy',
      focusTarget: new THREE.Vector3(0, 0, 0),
    });

    expect(toon.uniforms['uSunDir']!.value).toBe(controller.sharedUniforms.uSunDir.value);
    expect(toon.uniforms['uShadowMatrix']!.value).toBe(
      controller.sharedUniforms.uShadowMatrix.value,
    );
    expect(water.material.uniforms['uWaterShallow']!.value).toBe(
      controller.sharedUniforms.uWaterShallow.value,
    );

    toon.dispose();
    normalId.dispose();
    water.dispose();
    mesh.geometry.dispose();
  });

  it('configures soft mist bounds and daytime-only procedural cloud shadow strength', () => {
    const controller = new LightingController();
    const focus = new THREE.Vector3(17, 0, 7);

    controller.update({
      minuteOfDay: 390,
      season: 'spring',
      weather: 'sunny',
      focusTarget: focus,
    });
    expect(controller.sharedUniforms.uMistStart.value).toBeGreaterThanOrEqual(56);
    expect(controller.sharedUniforms.uMistMax.value).toBeLessThanOrEqual(0.22);
    expect(controller.sharedUniforms.uCloudShadowStrength.value).toBeGreaterThan(0.1);
    expect(controller.sharedUniforms.uCloudShadowStrength.value).toBeLessThanOrEqual(0.24);

    controller.update({
      minuteOfDay: 1050,
      season: 'spring',
      weather: 'breezy',
      focusTarget: focus,
    });
    expect(controller.sharedUniforms.uMistMax.value).toBeLessThanOrEqual(0.22);
    expect(controller.sharedUniforms.uCloudShadowStrength.value).toBeGreaterThan(0.1);

    controller.update({
      minuteOfDay: 720,
      season: 'spring',
      weather: 'rainy',
      focusTarget: focus,
    });
    expect(controller.sharedUniforms.uMistMax.value).toBeLessThanOrEqual(0.34);
    expect(controller.sharedUniforms.uCloudShadowStrength.value).toBe(0);

    controller.update({
      minuteOfDay: 1320,
      season: 'summer',
      weather: 'sunny',
      focusTarget: focus,
    });
    expect(controller.sharedUniforms.uMistMax.value).toBeLessThanOrEqual(0.34);
    expect(controller.sharedUniforms.uCloudShadowStrength.value).toBe(0);

    controller.dispose();
  });
});

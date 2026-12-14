import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameApp } from '../game/GameApp';
import { gameStore } from '../game/store';
import { PixelPipeline } from '../render/PixelPipeline';
import { TreeBatch } from '../render/TreeBatch';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE, LAYER_WATER } from '../render/layers';
import { createFishingState } from '../sim/fishing';

vi.mock('three', async importOriginal => ({
  ...await importOriginal<typeof THREE>(),
  WebGLRenderer: class {
    domElement = Object.assign(new EventTarget(), { style: {} });
    shadowMap = {};
    extensions = { has: () => false };
    info = { reset: vi.fn(), render: {} };
    setSize = vi.fn();
    setPixelRatio = vi.fn();
    dispose = vi.fn();
  },
}));

function meshes(root: THREE.Object3D) {
  const result: THREE.Mesh[] = [];
  root.traverseVisible(node => {
    if (node instanceof THREE.Mesh) result.push(node);
  });
  return result;
}

function checkPose(game: GameApp, parts = 6) {
  const { scene, characterRig: rig } = game.sceneManager;
  scene.updateMatrixWorld();
  rig.root.updateMatrixWorld();
  const sources = meshes(rig.root);
  expect(sources).toHaveLength(parts);
  const submitted = meshes(scene).filter(mesh => mesh.material === rig.material);
  expect(submitted).toHaveLength(1);
  const mesh = submitted[0]!;
  expect(mesh.layers.mask).toBe((1 << LAYER_OPAQUE) | (1 << LAYER_OUTLINE));
  expect(mesh.castShadow && mesh.receiveShadow && mesh.frustumCulled).toBe(true);
  expect(rig.material.outlineObjectId).toBe(200);
  expect(rig.getOcclusionTargetWorldPos()).toEqual(rig.root.position.clone().add(new THREE.Vector3(0, 0.62, 0)));

  const batch = mesh.geometry;
  const sphere = batch.boundingSphere!;
  expect(Number.isFinite(sphere.radius)).toBe(true);
  expect(sphere.radius).toBeGreaterThan(0);
  const expected = new THREE.Vector3();
  const actual = new THREE.Vector3();
  const batchNormal = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  let vertex = 0;
  let element = 0;
  let maxError = 0;
  for (const source of sources) {
    const geometry = source.geometry;
    const normal = new THREE.Matrix3().getNormalMatrix(source.matrixWorld);
    const color = geometry.getAttribute('color');
    const uv = geometry.getAttribute('uv');
    const index = geometry.index;
    const count = geometry.getAttribute('position').count;
    const { start, count: length } = geometry.drawRange;
    const end = Math.min(index?.count ?? count, start + length);
    for (let i = start; i < end; i++, element++) {
      const offset = index ? index.getX(i) : i;
      maxError = Math.max(maxError, Math.abs(batch.index!.getX(element) - vertex - offset));
    }
    for (let i = 0; i < count; i++, vertex++) {
      expected.fromBufferAttribute(geometry.getAttribute('position'), i).applyMatrix4(source.matrixWorld);
      actual.fromBufferAttribute(batch.getAttribute('position'), vertex);
      maxError = Math.max(maxError, sphere.distanceToPoint(actual));
      actual.applyMatrix4(mesh.matrixWorld);
      maxError = Math.max(maxError, actual.distanceTo(expected));
      expected.fromBufferAttribute(geometry.getAttribute('normal'), i).applyNormalMatrix(normal);
      actual.fromBufferAttribute(batch.getAttribute('normal'), vertex).applyNormalMatrix(batchNormal);
      maxError = Math.max(maxError, actual.distanceTo(expected));
      if (color) expected.fromBufferAttribute(color, i);
      else expected.setScalar(1);
      actual.fromBufferAttribute(batch.getAttribute('color'), vertex);
      const batchUv = batch.getAttribute('uv');
      maxError = Math.max(maxError, actual.distanceTo(expected),
        Math.abs(batchUv.getX(vertex) - (uv?.getX(i) ?? 0)),
        Math.abs(batchUv.getY(vertex) - (uv?.getY(i) ?? 0)));
    }
  }
  expect(batch.drawRange).toEqual({ start: 0, count: element });
  expect(maxError).toBeLessThan(1e-6);
  return mesh;
}

function mixedSceneCalls(game: GameApp) {
  const { scene, cameraRig, lightingController } = game.sceneManager;
  const { projectionMatrix, matrixWorldInverse } = cameraRig.camera;
  const view = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(projectionMatrix, matrixWorldInverse),
  );
  const shadow = lightingController.directionalLight.shadow.getFrustum();
  const layers = [LAYER_OPAQUE, LAYER_OUTLINE, LAYER_WATER, LAYER_FX, LAYER_EMISSIVE];
  const fullscreenDraws = 6;
  let calls = fullscreenDraws;
  scene.updateMatrixWorld();
  scene.traverseVisible(mesh => {
    if (!(mesh instanceof THREE.Mesh || mesh instanceof THREE.Line || mesh instanceof THREE.Points)) return;
    const { material, geometry } = mesh;
    expect(Array.isArray(material)).toBe(false);
    if (Array.isArray(material) || !material.visible) return;
    if (mesh instanceof THREE.InstancedMesh && mesh.count === 0) return;
    const available = geometry.index?.count ?? geometry.getAttribute('position').count;
    if (geometry.drawRange.count === 0 || geometry.drawRange.start >= available) return;
    if (mesh.castShadow && mesh.layers.isEnabled(LAYER_OPAQUE) &&
        (!mesh.frustumCulled || mesh instanceof TreeBatch || shadow.intersectsObject(mesh))) calls++;
    if (mesh.frustumCulled && !mesh.intersectsFrustum(view)) return;
    if (mesh instanceof TreeBatch) mesh.onBeforeRender();
    if (!(mesh instanceof THREE.InstancedMesh) || mesh.count > 0) {
      calls += layers.filter(layer => mesh.layers.isEnabled(layer)).length;
      if (material.transparent && material.side === THREE.DoubleSide && !material.forceSinglePass) calls++;
    }
    if (mesh instanceof TreeBatch) mesh.onAfterRender();
  });
  return calls;
}

describe('submitted farmer pose', () => {
  let game: GameApp;

  beforeEach(() => {
    vi.stubGlobal('window', Object.assign(new EventTarget(), {
      location: { search: '?qa=1' }, setTimeout: vi.fn(), clearTimeout: vi.fn(),
    }));
    vi.stubGlobal('document', Object.assign(new EventTarget(), {
      hidden: false,
      createElement: () => ({ getContext: () => null }),
    }));
    vi.spyOn(document, 'addEventListener');
    vi.spyOn(document, 'removeEventListener');
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.spyOn(PixelPipeline.prototype, 'render').mockImplementation(() => {});
    game = new GameApp({
      clientWidth: 1280, clientHeight: 800, appendChild: vi.fn(),
      closest: () => null, setAttribute: vi.fn(), removeAttribute: vi.fn(),
    } as unknown as HTMLElement);
  });

  afterEach(() => {
    game?.dispose();
    gameStore.setState(gameStore.getInitialState(), true);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps the mixed dusk farm below 120 submissions with or without a tool', () => {
    game.qaHarness.applyPreset('winter_automation');
    game.qaHarness.applyPreset('farming_showcase');
    game.qaHarness.setTime(1035);
    expect.soft(mixedSceneCalls(game)).toBeLessThan(120);
    checkPose(game);
    game.sceneManager.characterRig.triggerToolSwing('tool_watering_can', 17, 11, 2);
    game.qaHarness.stepFrames(1);
    expect(mixedSceneCalls(game)).toBeLessThan(120);
    checkPose(game, 7);
  });

  it('matches the articulated world pose through turns, walking, sitting and zone changes', () => {
    const manager = game.sceneManager;
    const batch = checkPose(game);
    const { root } = manager.characterRig;
    const parts = meshes(root);
    for (const offset of [0, 0.45, 0.7, 2]) {
      const left = root.position.x + offset;
      const clip = new THREE.Matrix4().makeOrthographic(left, left + 5, 5, -5, -50, 50);
      const view = new THREE.Frustum().setFromProjectionMatrix(clip);
      expect(batch.intersectsFrustum(view)).toBe(parts.some(part => part.intersectsFrustum(view)));
    }
    for (const yaw of [0, 1, 2, 3] as const) {
      game.qaHarness.setCameraYaw(yaw);
      manager.characterRig.snapFacingYaw(yaw * Math.PI / 2);
      manager.updateAndRender(game.world, 17.5, 10.5, 0, 0, false, null, 0);
      checkPose(game);
      manager.updateAndRender(game.world, 17.8, 10.3, 3, -2, yaw === 1, null, 0.1);
      checkPose(game);
    }
    manager.updateAndRender(game.world, 17.8, 10.3, 0, 0, false, null, 0.5, undefined, [], false, true);
    checkPose(game);
    for (const zone of ['farmhouse', 'homestead', 'riverbank'] as const) {
      game.qaHarness.enterZone(zone);
      checkPose(game);
    }
  });

  it('tracks tool swaps, tiers, swing arcs and detachments without reallocating the pose', () => {
    const { characterRig: rig } = game.sceneManager;
    const { geometry } = checkPose(game);
    const buffers = [...Object.values(geometry.attributes), geometry.index!];
    const arrays = buffers.map(attribute => attribute.array);
    for (const id of ['hoe', 'axe', 'pickaxe', 'watering_can', 'sickle', 'bug_net']) {
      for (const tier of [0, 1, 2] as const) {
        rig.triggerToolSwing('tool_' + id, 16, 8 + tier, tier);
        game.qaHarness.stepFrames(4);
        expect(checkPose(game, 7).geometry).toBe(geometry);
      }
      game.qaHarness.stepFrames(22);
      checkPose(game);
    }
    const live = [...Object.values(geometry.attributes), geometry.index!];
    live.forEach((attribute, i) => {
      expect(attribute).toBe(buffers[i]);
      expect(attribute.array).toBe(arrays[i]);
    });
  });

  it('keeps the rod tip attached throughout fishing and removes the rod on escape and idle', () => {
    const fishing = createFishingState();
    const manager = game.sceneManager;
    fishing.castPower = 0.85;
    fishing.bobberX = 19;
    fishing.bobberZ = 13;
    for (const phase of ['charging', 'casting', 'waiting_bite', 'bite_alert', 'reeling', 'caught', 'escaped', 'charging', 'idle'] as const) {
      fishing.phase = phase;
      manager.updateAndRender(game.world, 17.5, 10.5, 0, 0, false, null, 0.06, fishing);
      const active = phase !== 'idle' && phase !== 'escaped';
      checkPose(game, active ? 7 : 6);
      if (active) {
        const rig = manager.characterRig;
        const rod = meshes(rig.root)[4]!;
        const tip = new THREE.Vector3(0, 0.01, 0.78).applyMatrix4(rod.matrixWorld);
        expect(rig.getFishingRodTipWorldPos().distanceTo(tip)).toBeLessThan(1e-8);
      }
    }
  });

  it('refreshes visible dressing, changed attributes, topology and bounds and releases owned buffers', () => {
    const rig = game.sceneManager.characterRig;
    const first = checkPose(game);
    const release = vi.spyOn(first.geometry, 'dispose');
    const dressing = new THREE.Mesh(new THREE.BoxGeometry(), rig.material);
    dressing.scale.set(0.25, 0.5, 0.1);
    dressing.rotation.set(0.4, 0.1, 0.7);
    rig.root.children[0]!.add(dressing);
    game.qaHarness.stepFrames(1);
    checkPose(game, 7);
    dressing.geometry.setDrawRange(6, 12);
    dressing.geometry.getAttribute('uv').setXY(0, 0.3, 0.7);
    game.qaHarness.stepFrames(1);
    checkPose(game, 7);
    dressing.visible = false;
    game.qaHarness.stepFrames(1);
    checkPose(game);
    dressing.visible = true;
    dressing.geometry.dispose();
    dressing.geometry = new THREE.BoxGeometry(1, 1, 1, 16, 16, 16);
    game.qaHarness.stepFrames(1);
    const grown = checkPose(game, 7);
    expect(release).toHaveBeenCalledOnce();
    dressing.removeFromParent();
    dressing.geometry.dispose();
    game.qaHarness.stepFrames(1);
    checkPose(game);
    const releaseGrown = vi.spyOn(grown.geometry, 'dispose');
    const releaseMaterial = vi.spyOn(rig.material, 'dispose');
    const releaseSources = meshes(rig.root).map(part => vi.spyOn(part.geometry, 'dispose'));
    const registrations = vi.mocked(document.addEventListener).mock.calls.filter(([type]) => type === 'visibilitychange');
    expect(registrations).toHaveLength(1);
    const listener = registrations[0]![1];
    expect(document.removeEventListener).not.toHaveBeenCalledWith('visibilitychange', listener);
    game.dispose();
    expect(document.removeEventListener).toHaveBeenCalledWith('visibilitychange', listener);
    expect(releaseGrown).toHaveBeenCalledOnce();
    expect(releaseMaterial).toHaveBeenCalledOnce();
    for (const dispose of releaseSources) expect(dispose).toHaveBeenCalledOnce();
  });
});

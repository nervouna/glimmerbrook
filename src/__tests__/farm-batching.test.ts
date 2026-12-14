import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AnimalRenderer } from '../render/AnimalRenderer';
import { CameraRig } from '../render/CameraRig';
import { CharacterRig } from '../render/CharacterRig';
import { CropBatchRenderer } from '../render/CropMeshes';
import { LightingController } from '../render/LightingController';
import { buildBroadleafCanopyGeometry, buildHomesteadScene, buildPineCanopyGeometry } from '../render/MeshFactory';
import { FOLIAGE_SLOTS, PixelTextures } from '../render/PixelTextures';
import { PixelToonMaterial } from '../render/PixelToonMaterial';
import { PlaceableRenderer } from '../render/PlaceableRenderer';
import { TreeBatch } from '../render/TreeBatch';
import { WaterRenderer } from '../render/WaterRenderer';
import { WeatherFX } from '../render/WeatherFX';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE, LAYER_WATER } from '../render/layers';
import { buildCoop } from '../sim/animals';
import { buildBarn } from '../sim/barn';
import { createInitialWorldState, getTile } from '../sim/grid';

function farmView(x: number, z: number, azimuthIndex = 0) {
  const rig = new CameraRig({ viewportWidth: 1280, viewportHeight: 800, azimuthIndex });
  rig.snapToTarget(x, 0.45, z);
  const { projectionMatrix, matrixWorldInverse } = rig.camera;
  const projection = new THREE.Matrix4().multiplyMatrices(projectionMatrix, matrixWorldInverse);
  return new THREE.Frustum().setFromProjectionMatrix(projection);
}

function submissions(root: THREE.Object3D, view?: THREE.Frustum) {
  root.updateMatrixWorld();
  let calls = 0;
  let triangles = 0;
  root.traverseVisible(mesh => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const { geometry, material, layers } = mesh;
    expect(Array.isArray(material)).toBe(false);
    if (!material.visible) return;
    const available = geometry.index?.count ?? geometry.getAttribute('position').count;
    const { start, count } = geometry.drawRange;
    const elements = Math.min(available - start, count);
    const instances = mesh instanceof THREE.InstancedMesh ? mesh.count : 1;
    expect(elements, mesh.name).toBeGreaterThan(0);
    expect(instances, mesh.name).toBeGreaterThan(0);
    const passes = [LAYER_OPAQUE, LAYER_OUTLINE, LAYER_WATER, LAYER_FX, LAYER_EMISSIVE]
      .filter(layer => layers.isEnabled(layer));
    expect(passes.length).toBeGreaterThan(0);
    if (mesh.castShadow && layers.isEnabled(LAYER_OPAQUE)) {
      calls++;
      triangles += elements / 3 * instances;
    }
    if (view && mesh.frustumCulled && !mesh.intersectsFrustum(view)) return;
    if (view && mesh instanceof TreeBatch) mesh.onBeforeRender();
    let draws = passes.length;
    if (material.transparent && material.side === THREE.DoubleSide && !material.forceSinglePass) draws++;
    const active = mesh instanceof THREE.InstancedMesh ? mesh.count : 1;
    if (active > 0) calls += draws;
    triangles += elements / 3 * active * draws;
    if (view && mesh instanceof TreeBatch) mesh.onAfterRender();
  });
  return { calls, triangles };
}

function farmFixture(world = createInitialWorldState()) {
  const zone = world.zones.homestead;
  const textures = new PixelTextures();
  const lighting = new LightingController();
  const shared = lighting.sharedUniforms;
  const water = new WaterRenderer({ sharedUniforms: shared });
  const spring = textures.getSeasonBundle('spring');
  const farm = buildHomesteadScene(zone, spring, shared, water);
  const animals = new AnimalRenderer(shared);
  const weather = new WeatherFX(shared);
  const scene = new THREE.Scene();
  scene.add(farm.group, animals.group, weather.group);
  function dispose() {
    animals.dispose();
    weather.dispose();
    farm.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  }
  return { world, zone, textures, shared, spring, farm, animals, weather, scene, dispose };
}

describe('homestead submission budget', () => {
  it('bounds all camera layers and every shadow caster from the ruins through a restored winter night', () => {
    const { world, zone, textures, shared, spring, farm, animals, weather, scene, dispose } = farmFixture();
    const crops = new CropBatchRenderer(shared, spring);
    const props = new PlaceableRenderer(shared);
    const player = new CharacterRig(shared);
    try {
      farm.updateHoverReticle(zone, { x: 17, y: 7, inRange: true }, 1);
      const raw = submissions(farm.group);
      expect(raw.calls).toBeLessThanOrEqual(79 - 15);
      expect(raw.triangles).toBeLessThan(144_710);
      const initial = submissions(farm.group, farmView(17.5, 7.5));
      expect.soft(initial.calls).toBeLessThanOrEqual(61);
      expect.soft(initial.triangles).toBeLessThan(120_000);
      buildCoop(world);
      buildBarn(world);
      world.coop.hayInTrough = 10;
      world.barn.hayInTrough = 10;
      world.restorationStage = 4;
      world.calendar.season = 'winter';
      world.weather = 'rainy';
      farm.setCoopBuilt!(true);
      farm.setBarnBuilt!(true);
      farm.setRestorationStage!(4);
      const winter = textures.getSeasonBundle('winter');
      farm.applySeasonBundle(winter);
      farm.update(1 / 60, 2);
      animals.syncFromWorld(world);
      animals.update(1 / 60, 2);
      expect(animals.getPointLights()).toHaveLength(2);
      const view = farmView(11.5, 16.5);
      const restored = submissions(farm.group, view);
      const livestock = submissions(animals.group, view);
      const unculled = submissions(farm.group);
      const allAnimals = submissions(animals.group);
      expect.soft(unculled.calls + allAnimals.calls).toBeLessThanOrEqual(86 - 18);
      expect.soft(unculled.triangles + allAnimals.triangles).toBeLessThan(148_432);
      expect.soft(restored.calls + livestock.calls).toBeLessThanOrEqual(65);
      expect.soft(restored.triangles + livestock.triangles).toBeLessThan(125_000);
      expect(restored.triangles).toBeGreaterThan(60_000);
      for (const material of farm.archMaterials) expect(material.uniforms.uMap!.value).toBe(winter.archAtlas);
      for (const material of farm.foliageMaterials) expect(material.uniforms.uMap!.value).toBe(winter.foliageAtlas);

      const plot = getTile(zone, 13, 14)!;
      delete plot.obstacle;
      plot.tilled = true;
      plot.watered = true;
      plot.crop = { id: 'starlight_root', growthDays: 6, harvestable: true, regrowCountdown: 0 };
      const lantern = getTile(zone, 14, 14)!;
      delete lantern.obstacle;
      lantern.placeable = { id: 'lantern' };
      farm.syncObstacles(zone);
      farm.syncTilledTiles!(zone);
      crops.applySeasonBundle(winter);
      crops.syncFromZone(zone);
      props.syncFromZone(zone, 'winter', world.calendar.totalMinutes);
      weather.update({
        zone, season: 'winter', weather: 'rainy', nightFactor: 1, elapsedSeconds: 2, dt: 1 / 60,
        playerX: 11.5, playerZ: 16.5, chimneyOrigins: farm.chimneyOrigins,
      });
      scene.add(crops.group, props.group, player.root);
      player.root.position.set(11.5, 0, 16.5);
      const frame = submissions(scene, view);
      const fullscreenDraws = 6;
      expect.soft(frame.calls + fullscreenDraws).toBeLessThan(120);
      expect.soft(frame.triangles + fullscreenDraws * 2).toBeLessThan(150_000);
    } finally {
      player.dispose();
      crops.dispose();
      props.dispose();
      dispose();
    }
  });

  it('switches the bridge, mill, lights and seasonal batches back and forth without losing the rotor pivot', () => {
    const { farm, textures, spring, dispose } = farmFixture();
    try {
      const light = (id: string) => farm.pointLights.find(source => source.id === id)!.intensity ?? 0;
      const initial = submissions(farm.group);
      const landmark = (name: string) => {
        const mesh = farm.group.getObjectByName(name);
        if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof PixelToonMaterial)) {
          throw new Error('Missing toon landmark ' + name);
        }
        return mesh;
      };
      const buildings = landmark('prop_signposts');
      const roof = landmark('farmhouse_roof');
      const yard = landmark('prop_rest_benches');
      const ids = [buildings, roof, yard].map(mesh => mesh.material.outlineObjectId);
      expect(new Set(ids).size).toBe(3);
      expect(ids).not.toContain(18);
      for (const mesh of [buildings, roof, yard]) {
        expect(mesh.material.uniforms.uOcclusionCutout.value).toBe(1);
        expect(mesh.layers.isEnabled(LAYER_OUTLINE)).toBe(true);
        expect(mesh.castShadow).toBe(true);
      }
      for (const stage of [1, 3, 4, 0, 4, 0]) {
        farm.setRestorationStage!(stage);
        farm.applySeasonBundle(stage === 4 ? textures.getSeasonBundle('winter') : spring);
        expect(light('homestead_bridge_lantern_north') > 0).toBe(stage >= 1);
        expect(light('homestead_windmill_glow') > 0).toBe(stage >= 3);
        const { drawRange, index } = buildings.geometry;
        const positions = buildings.geometry.getAttribute('position');
        let millHeight = 0;
        let houseHeight = 0;
        for (let i = drawRange.start; i < drawRange.start + drawRange.count; i++) {
          const vertex = index!.getX(i);
          if (positions.getX(vertex) < 8) millHeight = Math.max(millHeight, positions.getY(vertex));
          else houseHeight = Math.max(houseHeight, positions.getY(vertex));
        }
        expect(millHeight).toBeCloseTo(stage >= 3 ? 5.19 : 3.6875);
        expect(houseHeight).toBeGreaterThan(4.8);
        if (stage === 0) expect(submissions(farm.group)).toEqual(initial);
        for (const time of [0, 2.5, 57, 0.5]) {
          farm.update(1 / 60, time);
          farm.group.updateMatrixWorld();
          const sails: THREE.Mesh[] = [];
          farm.group.traverseVisible(mesh => {
            if (mesh instanceof THREE.Mesh && mesh.material instanceof PixelToonMaterial &&
                mesh.material.outlineObjectId === 18) sails.push(mesh);
          });
          expect(sails).toHaveLength(1);
          for (let angle = 0; angle < 4; angle++) {
            expect(sails[0]!.intersectsFrustum(farmView(7.5, 6.5, angle))).toBe(true);
          }
          const matrix = sails[0]!.matrixWorld;
          const angle = stage >= 3 ? Math.PI / 4 - time * 0.72 : -Math.PI / 5;
          expect(matrix.elements[0]).toBeCloseTo(Math.cos(angle));
          expect(matrix.elements[1]).toBeCloseTo(Math.sin(angle));
          expect(matrix.elements[12]).toBeCloseTo(5.5);
          expect(matrix.elements[13]).toBeCloseTo(stage >= 3 ? 3.27 : 2.9375);
          expect(matrix.elements[14]).toBeCloseTo(stage >= 3 ? 5.86 : 5.75);
        }
      }
    } finally {
      dispose();
    }
  });

  it('submits only live obstacles even when starting empty and reusing slots', () => {
    const world = createInitialWorldState();
    const zone = world.zones.homestead;
    for (const tile of zone.tiles) {
      if (tile.obstacle?.kind !== 'tree') delete tile.obstacle;
    }
    const { farm, dispose } = farmFixture(world);
    try {
      const tile = getTile(zone, 13, 14)!;
      for (const kind of ['weed', 'twig', 'stone', 'coal_rock'] as const) {
        const mesh = farm.group.getObjectByName('clutter_' + kind) as THREE.InstancedMesh;
        const base = mesh.count;
        if (kind !== 'stone') expect(base).toBe(0);
        for (let i = 0; i < 2; i++) {
          tile.obstacle = { kind, hp: 1 };
          expect(farm.syncObstacles(zone)).toBe(true);
          expect(mesh.visible).toBe(true);
          expect(mesh.count).toBe(base + 1);
          const matrix = new THREE.Matrix4();
          mesh.getMatrixAt(base, matrix);
          expect(new THREE.Vector3().setFromMatrixPosition(matrix).toArray()).toEqual([13.5, 0, 14.5]);
          delete tile.obstacle;
          expect(farm.syncObstacles(zone)).toBe(true);
          expect(mesh.count).toBe(base);
          expect(mesh.visible).toBe(base > 0);
        }
      }
    } finally {
      dispose();
    }
  });

  it('removes and restores matching trunk and crown shadow instances after a fall', () => {
    const { farm, zone, dispose } = farmFixture();
    try {
      const batches = farm.group.children.filter(object => object instanceof TreeBatch);
      const x = 0;
      const z = 0;
      const tile = getTile(zone, x, z)!;
      const obstacle = tile.obstacle!;
      expect(obstacle.kind).toBe('tree');
      const treesAtTile = () => {
        const matrices: THREE.Matrix4[] = [];
        for (const batch of batches) {
          batch.intersectsFrustum(farmView(1, 1));
          for (let i = 0; i < batch.count; i++) {
            const matrix = new THREE.Matrix4();
            batch.getMatrixAt(i, matrix);
            const position = new THREE.Vector3().setFromMatrixPosition(matrix);
            expect(matrix.determinant()).toBeGreaterThan(0);
            if (Math.floor(position.x) === x && Math.floor(position.z) === z) matrices.push(matrix);
          }
          batch.onBeforeRender();
          batch.onAfterRender();
        }
        return matrices;
      };
      const initial = treesAtTile();
      expect(initial).toHaveLength(2);
      farm.triggerTreeFell(x, z, 1, 1);
      delete tile.obstacle;
      farm.syncObstacles(zone);
      farm.updateObstacles(0.2);
      const tilted = treesAtTile();
      expect(tilted).toHaveLength(2);
      expect(tilted[0]).toEqual(tilted[1]);
      expect(tilted[0]).not.toEqual(initial[0]);
      farm.updateObstacles(0.5);
      expect(treesAtTile()).toHaveLength(0);
      tile.obstacle = obstacle;
      farm.syncObstacles(zone);
      expect(treesAtTile()).toEqual(initial);
    } finally {
      dispose();
    }
  });

  it('keeps offscreen trees in the shadow pass through camera turns and restores their original tint and transform', () => {
    const { farm, dispose } = farmFixture();
    try {
      const batches = farm.group.children.filter(object => object instanceof TreeBatch);
      expect(batches).toHaveLength(4);
      for (const batch of batches) {
        const total = batch.count;
        const shadow = farmView(33, 24);
        const seen = new Set<number>();
        const firstMatrices = batch.instanceMatrix.array.slice();
        const firstColors = batch.instanceColor?.array.slice();
        const original = new Map<string, number>();
        for (let i = 0; i < total; i++) {
          original.set(firstMatrices.slice(i * 16, i * 16 + 16).join(','), i);
        }
        for (const angle of [0, 1, 2, 3, 0]) {
          const view = farmView(7.5, 6.5, angle);
          expect(batch.intersectsFrustum(view)).toBe(true);
          const matrices = batch.instanceMatrix.array.slice();
          const colors = batch.instanceColor?.array.slice();
          expect(batch.intersectsFrustum(shadow)).toBe(true);
          expect(batch.count).toBe(total);
          for (let i = 0; i < total; i++) {
            const source = original.get(matrices.slice(i * 16, i * 16 + 16).join(','))!;
            expect(source).toBeDefined();
            expect(matrices[i * 16 + 14]).toBe(firstMatrices[source * 16 + 14]);
            if (colors) expect(colors[i * 3]).toBe(firstColors![source * 3]);
          }
          batch.onBeforeRender();
          expect(batch.count).toBeLessThan(total);
          seen.add(batch.count);
          expect(batch.instanceMatrix.array).toEqual(matrices);
          expect(batch.instanceColor?.array).toEqual(colors);
          batch.onAfterRender();
          expect(batch.count).toBe(total);
        }
        expect(seen.size).toBeGreaterThan(1);
      }
    } finally {
      dispose();
    }
  });

  it('packs only built windows and filled troughs, including the barn on its own', () => {
    const { world, animals, dispose } = farmFixture();
    try {
      buildCoop(world);
      buildBarn(world);
      world.calendar.season = 'winter';
      world.restorationStage = 0;
      world.coop.hayInTrough = 3;
      world.barn.hayInTrough = 6;
      for (const [coop, barn] of [[true, true], [false, true], [true, false], [false, false]] as const) {
        world.coop.built = coop;
        world.barn.built = barn;
        animals.syncFromWorld(world);
        const windows: number[] = [];
        const hay: number[] = [];
        animals.group.traverseVisible(mesh => {
          if (!(mesh instanceof THREE.InstancedMesh)) return;
          const matrix = new THREE.Matrix4();
          for (let i = 0; i < mesh.count; i++) {
            mesh.getMatrixAt(i, matrix);
            if (mesh.layers.isEnabled(LAYER_EMISSIVE)) windows.push(matrix.elements[14]);
            else hay.push(matrix.elements[5]);
          }
        });
        const expected = [];
        if (coop) expected.push(12.62);
        if (barn) expected.push(20.48);
        expect(windows.map(z => Number(z.toFixed(2)))).toEqual(expected);
        expect(hay).toHaveLength(expected.length);
        expect(hay.every(height => height > 0 && height <= 0.24)).toBe(true);
        expect(animals.getPointLights()).toHaveLength(expected.length);
      }
    } finally {
      dispose();
    }
  });

  it('releases instance buffers, geometry and materials across both building states', () => {
    const { farm, scene, dispose } = farmFixture();
    farm.setRestorationStage!(4);
    const live = new Set<THREE.BufferGeometry | THREE.Material | THREE.InstancedMesh>();
    scene.traverse(mesh => {
      if (!(mesh instanceof THREE.Mesh)) return;
      live.add(mesh.geometry);
      live.add(mesh.material);
      if (mesh instanceof THREE.InstancedMesh) live.add(mesh);
    });
    for (const resource of live) {
      const dispatcher: THREE.EventDispatcher<{ dispose: object }> = resource;
      dispatcher.addEventListener('dispose', () => {
        expect(live.delete(resource)).toBe(true);
      });
    }
    dispose();
    expect([...live].map(resource => resource.type)).toEqual([]);
  });

  it('closes pine tier undersides and removes buried broadleaf faces while retaining wind weights', () => {
    const pine = buildPineCanopyGeometry();
    const leaf = buildBroadleafCanopyGeometry(FOLIAGE_SLOTS.leafCanopy);
    try {
      const position = pine.getAttribute('position');
      const normal = pine.getAttribute('normal');
      const weights = pine.getAttribute('aWindWeight');
      for (const height of [1.05, 1.65, 2.25]) {
        const underside = Array.from({ length: position.count }, (_, i) => i)
          .filter(i => normal.getY(i) === -1 && Math.abs(position.getY(i) - height) < 1e-5);
        expect(underside).toHaveLength(6);
        for (const i of underside) expect(weights.getX(i)).toBeCloseTo(height - 1.05);
      }
      expect(leaf.index!.count / 3).toBeLessThan(108);
    } finally {
      pine.dispose();
      leaf.dispose();
    }
  });
});

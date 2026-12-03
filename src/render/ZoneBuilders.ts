import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import { riverCenterX, riverHalfWidth } from '../content/zones/riverbank';
import { WATERFALL_POOL_CENTER_X, WATERFALL_POOL_CENTER_Z, WATERFALL_POOL_RADIUS } from '../content/zones/quarry';
import { ELEVATION_HEIGHT, PORCH_HEIGHT } from '../game/collision';
import { getCavernStratum } from '../sim/cavern';
import { getTile } from '../sim/grid';
import { createRng, hashSeed } from '../sim/rng';
import type { ObstacleKind, TileGround, ZoneState } from '../sim/state';
import type { PointLightSource, SharedLightingUniforms } from './LightingController';
import {
  BASIN_DEEP_Y,
  BASIN_SHALLOW_Y,
  GeometryBuilder,
  type OutdoorZoneSceneObjects,
  type TrackedClutterEntry,
  VALLEY_SKIRT_MARGIN,
  addRoofRidgeSnowCap,
  buildBroadleafCanopyGeometry,
  buildForageClusterRenderer,
  buildLowProfileFlowerGeometry,
  buildMeadowGrassTuftGeometry,
  buildMergedZoneTerrainGeometry,
  buildPineCanopyGeometry,
  buildTreeTrunkGeometry,
  buildTwigClumpGeometry,
  buildWeedClumpGeometry,
  buildZoneRestBenches,
  buildZoneSignposts,
  clamp01,
  createClutterSuppressionSync,
  createHoverReticle,
  makeToonMaterial,
  updateTileHoverReticle,
  v3,
} from './MeshFactory';
import {
  ARCH_ATLAS_SPEC,
  ARCH_SLOTS,
  type AtlasSlot,
  EMISSIVE_ATLAS_SPEC,
  EMISSIVE_SLOTS,
  FOLIAGE_ATLAS_SPEC,
  FOLIAGE_SLOTS,
  type SeasonalTextureBundle,
  TERRAIN_ATLAS_SPEC,
  TERRAIN_SLOTS,
  computeAtlasUVRect,
} from './PixelTextures';
import { PixelToonMaterial } from './PixelToonMaterial';
import {
  buildExpandedZoneWaterGeometry,
  createNaturalTerrainField,
  createZoneStructuralPins,
} from './NaturalTerrainBuilder';
import { createZoneTerrainSplatMaterial } from './TerrainSplatMaterial';
import type { WaterRenderer } from './WaterRenderer';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE, LAYER_WATER, assignRenderLayers } from './layers';

interface PooledNodeBucket {
  kind: ObstacleKind;
  mesh: THREE.InstancedMesh;
  lastSignature: string;
}

function createRockAndOrePools(params: {
  group: THREE.Group;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  archMaterials: PixelToonMaterial[];
  sharedUniforms: SharedLightingUniforms;
  bundle: SeasonalTextureBundle;
  capacity: number;
  includeCavernOres: boolean;
}): PooledNodeBucket[] {
  const {
    group,
    geometries,
    materials,
    archMaterials,
    sharedUniforms,
    bundle,
    capacity,
    includeCavernOres,
  } = params;
  const buckets: PooledNodeBucket[] = [];

  const registerPool = (
    kind: ObstacleKind,
    geom: THREE.BufferGeometry,
    outlineId: number,
    extraMatOpts: Partial<ConstructorParameters<typeof PixelToonMaterial>[0]> = {},
  ) => {
    geometries.push(geom);
    const mat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
      outlineObjectId: outlineId,
      instanceIdStride: 1,
      ...extraMatOpts,
    });
    materials.push(mat);
    archMaterials.push(mat);
    const inst = new THREE.InstancedMesh(geom, mat, capacity);
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    assignRenderLayers(inst, [LAYER_OPAQUE, LAYER_OUTLINE]);
    group.add(inst);
    buckets.push({ kind, mesh: inst, lastSignature: '' });
  };

  const makeRockPool = (
    kind: ObstacleKind,
    baseColor: string,
    veinColor: string | null,
    scale: number,
    outlineId: number,
  ) => {
    const b = new GeometryBuilder();
    b.addHexPrism(0, 0, 0.32 * scale, 0, 0.38 * scale, 0.27 * scale, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, baseColor, {
      capTop: true,
    });
    b.addHexPrism(0.16 * scale, 0, 0.2 * scale, 0.12 * scale, 0.2 * scale, 0.13 * scale, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, baseColor, {
      capTop: true,
    });
    if (veinColor) {
      b.addTiledBox(-0.12 * scale, 0.24 * scale, 0.14 * scale, 0.16 * scale, 0.16 * scale, 0.16 * scale, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, veinColor);
      b.addTiledBox(0.12 * scale, 0.3 * scale, -0.1 * scale, 0.14 * scale, 0.14 * scale, 0.14 * scale, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, veinColor);
    }
    registerPool(kind, b.build(), outlineId);
  };

  makeRockPool('stone', '#ffffff', null, 1.0, 230);
  makeRockPool('coal_rock', '#4a4e59', '#252830', 1.05, 231);
  makeRockPool('copper_ore', '#b8b8be', PALETTE.hearthOrange, 1.1, 232);
  makeRockPool('gold_ore', '#b8b8be', PALETTE.sunflowerGold, 1.15, 233);

  if (includeCavernOres) {
    const geodeB = new GeometryBuilder();
    geodeB.addHexPrism(0, 0, 0.38, 0, 0.4, 0.28, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, '#434656', {
      capTop: true,
    });
    geodeB.addHexPrism(-0.14, 0, 0.24, 0.14, 0.2, 0.14, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, '#373a48', {
      capTop: true,
    });
    geodeB.addTiledBox(0, 0.32, 0.08, 0.14, 0.18, 0.14, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, '#a878d8');
    geodeB.addTiledBox(0.13, 0.26, -0.1, 0.12, 0.16, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.waterShallow);
    geodeB.addTiledBox(-0.1, 0.28, -0.08, 0.1, 0.12, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, '#d4b4f4');
    registerPool('geode_node', geodeB.build(), 234, {
      emissive: '#3a2c4f',
      emissiveIntensity: 0.32,
      emissiveNightScaled: false,
    });

    const crystalB = new GeometryBuilder();
    crystalB.addHexPrism(0, 0, 0.24, 0, 0.42, 0.34, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, '#414656', {
      capTop: true,
    });
    crystalB.addHexPrism(0, 0.18, 0.72, 0, 0.15, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.sunflowerGold, {
      capTop: true,
    });
    crystalB.addHexPrism(-0.16, 0.14, 0.56, 0.11, 0.12, 0.03, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.waterShallow, {
      capTop: true,
    });
    crystalB.addHexPrism(0.16, 0.14, 0.52, -0.1, 0.11, 0.03, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.fireflyGlow, {
      capTop: true,
    });
    registerPool('glimmer_crystal_ore', crystalB.build(), 235, {
      emissive: '#4d4628',
      emissiveIntensity: 0.42,
      emissiveNightScaled: false,
    });
  }

  return buckets;
}

function syncPooledObstacleBuckets(
  buckets: readonly PooledNodeBucket[],
  targetZone: ZoneState,
  capacity: number,
  dummy: THREE.Object3D,
): boolean {
  let changed = false;
  for (const bucket of buckets) {
    const coords: Array<{ x: number; y: number; elevY: number }> = [];
    for (let ty = 0; ty < targetZone.height; ty += 1) {
      for (let tx = 0; tx < targetZone.width; tx += 1) {
        const tile = getTile(targetZone, tx, ty);
        if (tile?.obstacle?.kind === bucket.kind) {
          coords.push({ x: tx, y: ty, elevY: tile.elevation * ELEVATION_HEIGHT });
        }
      }
    }
    const sig = coords.map((c) => `${c.x},${c.y}`).join(';');
    if (sig === bucket.lastSignature) continue;
    bucket.lastSignature = sig;
    changed = true;
    const count = Math.min(coords.length, capacity);
    for (let i = 0; i < count; i += 1) {
      const c = coords[i]!;
      dummy.position.set(c.x + 0.5, c.elevY, c.y + 0.5);
      dummy.rotation.set(0, ((c.x * 7 + c.y * 13) % 8) * (Math.PI / 4), 0);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      bucket.mesh.setMatrixAt(i, dummy.matrix);
    }
    bucket.mesh.count = count;
    bucket.mesh.visible = count > 0;
    bucket.mesh.instanceMatrix.needsUpdate = true;
  }
  return changed;
}

interface TerrainSkirtCell {
  ground: TileGround;
  elevation: number;
  waterDepth?: number;
}

interface CommonShellOptions {
  getSkirtCell: (tx: number, ty: number) => TerrainSkirtCell | undefined;
  sampleBasinY: (wx: number, wz: number) => number;
  allowSkirtTree: (tx: number, ty: number, cell: TerrainSkirtCell) => boolean;
  waterFlowDirection: readonly [number, number];
  waterFlowSpeed: number;
  includeRocksAndHardwood?: boolean;
  includeBasicResources?: boolean;
  shoreReeds?: ReadonlyArray<{ x: number; y: number; z: number; scale: number; rot: number }>;
  lilySpots?: ReadonlyArray<{ x: number; z: number; scale: number; rot: number }>;
}

function buildOutdoorZoneFromShell(
  zone: ZoneState,
  bundle: SeasonalTextureBundle,
  sharedUniforms: SharedLightingUniforms,
  waterRenderer: WaterRenderer,
  options: CommonShellOptions,
  populateCustomStructures: (ctx: {
    group: THREE.Group;
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    archMaterials: PixelToonMaterial[];
    foliageMaterials: PixelToonMaterial[];
    waterMeshes: THREE.Mesh[];
    pointLights: PointLightSource[];
    chimneyOrigins: THREE.Vector3[];
    snowBuilder: GeometryBuilder;
    registerTick: (fn: (dt: number, elapsed: number) => void) => void;
    registerSeasonSwitch: (fn: (b: SeasonalTextureBundle) => void) => void;
    registerStageSwitch: (fn: (stage: number) => void) => void;
  }) => void,
): OutdoorZoneSceneObjects {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const pointLights: PointLightSource[] = [];
  const chimneyOrigins: THREE.Vector3[] = [];
  const archMaterials: PixelToonMaterial[] = [];
  const foliageMaterials: PixelToonMaterial[] = [];
  const tickHandlers: Array<(dt: number, elapsed: number) => void> = [];
  const seasonHandlers: Array<(b: SeasonalTextureBundle) => void> = [];
  const stageHandlers: Array<(stage: number) => void> = [];

  const minGridX = -VALLEY_SKIRT_MARGIN;
  const maxGridX = zone.width + VALLEY_SKIRT_MARGIN;
  const minGridY = -VALLEY_SKIRT_MARGIN;
  const maxGridY = zone.height + VALLEY_SKIRT_MARGIN;

  const getCell = (tx: number, ty: number): TerrainSkirtCell | undefined => {
    if (tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height) {
      return getTile(zone, tx, ty);
    }
    return options.getSkirtCell(tx, ty);
  };

  const isWaterTileInChannel = (tx: number, cell: TerrainSkirtCell): boolean => {
    if (cell.ground === 'water' && cell.elevation === 0) return true;
    if (cell.ground === 'bridge') return true;
    if (zone.id === 'riverbank' && cell.ground === 'wood' && tx >= 14) return true;
    return false;
  };

  const cellY = (tx: number, ty: number): number => {
    const cell = getCell(tx, ty);
    if (!cell) return 0;
    if (isWaterTileInChannel(tx, cell)) {
      return -0.35;
    }
    if (cell.ground === 'wood' && cell.elevation === 0) {
      return zone.id === 'riverbank' ? 0 : PORCH_HEIGHT;
    }
    return cell.elevation * ELEVATION_HEIGHT;
  };

  const isTerrainChannel = (tx: number, _ty: number, cell: TerrainSkirtCell) =>
    isWaterTileInChannel(tx, cell);
  const pins = createZoneStructuralPins(zone);
  const terrainOptions = {
    getCell,
    isChannel: isTerrainChannel,
    getSurfaceY: (tx: number, ty: number, cell: TerrainSkirtCell) =>
      cell.ground === 'water' && cell.elevation > 0
        ? cell.elevation * ELEVATION_HEIGHT - 0.56
        : cellY(tx, ty),
    sampleBasinY: options.sampleBasinY,
    getWallSlot: (_cell: TerrainSkirtCell, neighbor: TerrainSkirtCell, nx: number) =>
      isWaterTileInChannel(nx, neighbor) || (neighbor.ground === 'water' && neighbor.elevation > 0)
        ? TERRAIN_SLOTS.basin
        : TERRAIN_SLOTS.cliff,
    pins,
    minGridX,
    maxGridX,
    minGridY,
    maxGridY,
  };
  const terrainField = createNaturalTerrainField(zone, terrainOptions);

  const terrainGeom = buildMergedZoneTerrainGeometry(zone, terrainOptions);
  geometries.push(terrainGeom);
  const terrainMat = createZoneTerrainSplatMaterial({
    zone,
    minGridX,
    maxGridX,
    minGridY,
    maxGridY,
    getCell,
    isChannel: isTerrainChannel,
    sharedUniforms,
    terrainAtlas: bundle.terrainAtlas,
  });
  materials.push(terrainMat);
  const terrainMesh = new THREE.Mesh(terrainGeom, terrainMat);
  terrainMesh.castShadow = true;
  terrainMesh.receiveShadow = true;
  assignRenderLayers(terrainMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  group.add(terrainMesh);

  const waterMeshes: THREE.Mesh[] = [];
  const waterGeom = buildExpandedZoneWaterGeometry(zone, {
    getCell,
    isChannel: isTerrainChannel,
    minGridX,
    maxGridX,
    minGridY,
    maxGridY,
  });
  if ((waterGeom.getAttribute('position')?.count ?? 0) > 0) {
    geometries.push(waterGeom);
    const waterMat = waterRenderer.createMaterial({
      flowDirection: options.waterFlowDirection,
      flowSpeed: options.waterFlowSpeed,
      foamDepth: 0.11,
      midDepth: 0.45,
      deepDepth: 0.9,
    });
    materials.push(waterMat);
    const waterMesh = new THREE.Mesh(waterGeom, waterMat);
    assignRenderLayers(waterMesh, [LAYER_WATER]);
    group.add(waterMesh);
    waterMeshes.push(waterMesh);
  } else {
    waterGeom.dispose();
  }

  // 3. Handcrafted Zone Buildings / Landmarks + Winter Snow Cap + Dynamic Signposts
  const snowBuilder = new GeometryBuilder();
  populateCustomStructures({
    group,
    geometries,
    materials,
    archMaterials,
    foliageMaterials,
    waterMeshes,
    pointLights,
    chimneyOrigins,
    snowBuilder,
    registerTick: (fn) => tickHandlers.push(fn),
    registerSeasonSwitch: (fn) => seasonHandlers.push(fn),
    registerStageSwitch: (fn) => stageHandlers.push(fn),
  });

  buildZoneSignposts(zone, group, geometries, materials, archMaterials, sharedUniforms, bundle, snowBuilder);
  buildZoneRestBenches(zone, group, geometries, materials, archMaterials, sharedUniforms, bundle, snowBuilder);

  const snowGeom = snowBuilder.build();
  const hasSnowGeo = (snowGeom.getAttribute('position')?.count ?? 0) > 0;
  geometries.push(snowGeom);
  let winterSnowMesh: THREE.Mesh | null = null;
  if (hasSnowGeo) {
    const snowMat = makeToonMaterial(sharedUniforms, null, ARCH_ATLAS_SPEC, {
      outlineObjectId: 11,
      occlusionCutout: true,
      occlusionRadius: 0.095,
      occlusionInnerRadius: 0.052,
    });
    materials.push(snowMat);
    winterSnowMesh = new THREE.Mesh(snowGeom, snowMat);
    winterSnowMesh.castShadow = false;
    winterSnowMesh.receiveShadow = true;
    winterSnowMesh.visible = bundle.season === 'winter';
    assignRenderLayers(winterSnowMesh, [LAYER_OPAQUE]);
    group.add(winterSnowMesh);
  }

  // 4. Instanced Lantern Posts + Emissive Glass + Point Lights
  const dummy = new THREE.Object3D();
  const lanternProps = zone.props.filter((p) => p.kind === 'lantern_post');
  if (lanternProps.length > 0) {
    const postB = new GeometryBuilder();
    postB.addTiledBox(0, 0.75, 0, 0.1875, 1.5, 0.1875, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
    postB.addTiledBox(0.125, 1.4375, 0, 0.375, 0.125, 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
    postB.addTiledBox(0.25, 1.375, 0, 0.3125, 0.125, 0.3125, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);
    const postGeom = postB.build();
    geometries.push(postGeom);
    const postMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
      outlineObjectId: 25,
      instanceIdStride: 1,
    });
    materials.push(postMat);
    archMaterials.push(postMat);
    const postInst = new THREE.InstancedMesh(postGeom, postMat, lanternProps.length);
    postInst.name = 'prop_lantern_posts';
    postInst.castShadow = true;
    postInst.receiveShadow = true;
    assignRenderLayers(postInst, [LAYER_OPAQUE, LAYER_OUTLINE]);

    const glassB = new GeometryBuilder();
    glassB.addTiledBox(0.25, 1.1875, 0, 0.25, 0.25, 0.25, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass);
    const glassGeom = glassB.build();
    geometries.push(glassGeom);
    const glassMat = makeToonMaterial(sharedUniforms, bundle.emissiveAtlas, EMISSIVE_ATLAS_SPEC, {
      outlineObjectId: 35,
      emissive: PALETTE.warmLantern,
      emissiveIntensity: 1.55,
      emissiveNightScaled: true,
    });
    materials.push(glassMat);
    const glassInst = new THREE.InstancedMesh(glassGeom, glassMat, lanternProps.length);
    glassInst.name = 'prop_lantern_glass';
    assignRenderLayers(glassInst, [LAYER_OPAQUE, LAYER_EMISSIVE]);

    lanternProps.forEach((prop, idx) => {
      const wx = prop.x + 0.5;
      const wz = prop.y + 0.5;
      const wy = (getTile(zone, prop.x, prop.y)?.elevation ?? 0) * ELEVATION_HEIGHT;
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);
      glassInst.setMatrixAt(idx, dummy.matrix);

      pointLights.push({
        id: prop.id,
        position: new THREE.Vector3(wx + 0.25, wy + 1.25, wz),
        color: PALETTE.warmLantern,
        radius: 6.5,
        intensity: 1.15,
        emissiveScaled: true,
      });
    });
    postInst.instanceMatrix.needsUpdate = true;
    glassInst.instanceMatrix.needsUpdate = true;
    group.add(postInst, glassInst);
  }

  // 5. Layered Trees (Pines, Broadleaf, Seasonal Accent) + Bounded Skirt Groves
  const pineTrees: TrackedClutterEntry[] = [];
  const leafTrees: TrackedClutterEntry[] = [];
  const accentTrees: TrackedClutterEntry[] = [];

  for (let ty = minGridY + 1; ty < maxGridY - 1; ty += 1) {
    for (let tx = minGridX + 1; tx < maxGridX - 1; tx += 1) {
      const inPlayable = tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height;
      if (inPlayable) {
        const tile = getTile(zone, tx, ty);
        if (tile?.obstacle?.kind === 'tree') {
          const treeRng = createRng(hashSeed(tx, ty, zone.id.charCodeAt(0), 0x54524545));
          const scale = 0.88 + treeRng.next() * 0.24;
          const rot = treeRng.next() * Math.PI * 2;
          const wx = tx + 0.5 + (treeRng.next() - 0.5) * 0.16;
          const wz = ty + 0.5 + (treeRng.next() - 0.5) * 0.16;
          const wy = tile.elevation * ELEVATION_HEIGHT;
          const entry: TrackedClutterEntry = { x: wx, y: wy, z: wz, scale, rot, tx, ty };
          const roll = treeRng.next();
          if (zone.id === 'quarry' || roll < 0.52) {
            pineTrees.push(entry);
          } else if (roll < 0.78) {
            leafTrees.push(entry);
          } else {
            accentTrees.push(entry);
          }
        }
        continue;
      }

      if ((tx + ty) % 2 !== 0) continue;
      const dxOut = tx < 0 ? -tx : tx >= zone.width ? tx - (zone.width - 1) : 0;
      const dzOut = ty < 0 ? -ty : ty >= zone.height ? ty - (zone.height - 1) : 0;
      const distOut = Math.hypot(dxOut, dzOut);
      if (distOut > 12) continue;

      const cell = getCell(tx, ty);
      if (!cell || !options.allowSkirtTree(tx, ty, cell)) continue;
      const skirtRng = createRng(hashSeed(tx, ty, zone.id.charCodeAt(0), 0x534b5452));
      const skirtDensity = distOut <= 4 ? 0.34 : 0.24;
      if (skirtRng.next() > skirtDensity) continue;
      const scale = 0.88 + skirtRng.next() * 0.34;
      const rot = skirtRng.next() * Math.PI * 2;
      const wx = tx + 0.5 + (skirtRng.next() - 0.5) * 0.24;
      const wz = ty + 0.5 + (skirtRng.next() - 0.5) * 0.24;
      const wy = terrainField.sampleTerrainY(wx, wz);
      if (wy < -0.02) continue;
      const roll = skirtRng.next();
      if (zone.id === 'quarry' || roll < 0.55) {
        pineTrees.push({ x: wx, y: wy, z: wz, scale, rot });
      } else if (roll < 0.8) {
        leafTrees.push({ x: wx, y: wy, z: wz, scale, rot });
      } else {
        accentTrees.push({ x: wx, y: wy, z: wz, scale, rot });
      }
    }
  }

  const allTrunks = [...pineTrees, ...leafTrees, ...accentTrees];
  let trunkInst: THREE.InstancedMesh | null = null;
  if (allTrunks.length > 0) {
    const trunkGeom = buildTreeTrunkGeometry();
    geometries.push(trunkGeom);
    const trunkMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
      outlineObjectId: 48,
      instanceIdStride: 1,
      occlusionCutout: true,
      occlusionRadius: 0.095,
      occlusionInnerRadius: 0.052,
    });
    materials.push(trunkMat);
    archMaterials.push(trunkMat);
    trunkInst = new THREE.InstancedMesh(trunkGeom, trunkMat, allTrunks.length);
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;
    assignRenderLayers(trunkInst, [LAYER_OPAQUE, LAYER_OUTLINE]);
    allTrunks.forEach((tr, idx) => {
      dummy.position.set(tr.x, tr.y, tr.z);
      dummy.rotation.set(0, tr.rot, 0);
      dummy.scale.setScalar(tr.scale);
      dummy.updateMatrix();
      trunkInst!.setMatrixAt(idx, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    group.add(trunkInst);
  }

  const buildCanopyGroup = (
    trees: TrackedClutterEntry[],
    geom: THREE.BufferGeometry,
    outlineIdBase: number,
  ): THREE.InstancedMesh | null => {
    if (trees.length === 0) return null;
    geometries.push(geom);
    const mat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
      outlineObjectId: outlineIdBase,
      instanceIdStride: 1,
      windAmp: 0.045,
      windFreq: 1.75,
      useWindAttribute: true,
      occlusionCutout: true,
      occlusionRadius: 0.095,
      occlusionInnerRadius: 0.052,
    });
    materials.push(mat);
    foliageMaterials.push(mat);
    const inst = new THREE.InstancedMesh(geom, mat, trees.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    assignRenderLayers(inst, [LAYER_OPAQUE, LAYER_OUTLINE]);
    const colorTint = new THREE.Color();
    trees.forEach((tr, idx) => {
      dummy.position.set(tr.x, tr.y, tr.z);
      dummy.rotation.set(0, tr.rot, 0);
      dummy.scale.setScalar(tr.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      const shade = 0.94 + ((idx * 17) % 11) * 0.01;
      colorTint.setRGB(shade, shade, shade);
      inst.setColorAt(idx, colorTint);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
    return inst;
  };

  const pineInst =
    pineTrees.length > 0 ? buildCanopyGroup(pineTrees, buildPineCanopyGeometry(), 108) : null;
  const leafInst =
    leafTrees.length > 0
      ? buildCanopyGroup(leafTrees, buildBroadleafCanopyGeometry(FOLIAGE_SLOTS.leafCanopy), 145)
      : null;
  const accentInst =
    accentTrees.length > 0
      ? buildCanopyGroup(accentTrees, buildBroadleafCanopyGeometry(FOLIAGE_SLOTS.accentCanopy), 175)
      : null;

  // 6. Clutter: Grass Tufts, Low-Profile Wildflowers, Shoreline Reeds & Lily Pads (castShadow = false!)
  const grassPositions: TrackedClutterEntry[] = [];
  const flowerPositions: TrackedClutterEntry[] = [];
  for (const prop of zone.props) {
    if (prop.kind !== 'flower_cluster') continue;
    for (let py = prop.y; py < prop.y + prop.height; py += 1) {
      for (let px = prop.x; px < prop.x + prop.width; px += 1) {
        const elevY = (getTile(zone, px, py)?.elevation ?? 0) * ELEVATION_HEIGHT;
        flowerPositions.push({ x: px + 0.32, y: elevY, z: py + 0.38, scale: 0.82, rot: 0.2, tx: px, ty: py });
        flowerPositions.push({ x: px + 0.72, y: elevY, z: py + 0.68, scale: 0.74, rot: 1.4, tx: px, ty: py });
      }
    }
  }

  const scatterRng = createRng(hashSeed(zone.id.charCodeAt(0), 0x67726173));
  for (let ty = 1; ty < zone.height - 1; ty += 1) {
    for (let tx = 1; tx < zone.width - 1; tx += 1) {
      const tile = getTile(zone, tx, ty);
      if (!tile || tile.ground !== 'grass' || tile.obstacle) continue;
      const blocked = zone.props.some(
        (p) => !p.walkable && tx >= p.x && tx < p.x + p.width && ty >= p.y && ty < p.y + p.height,
      );
      if (blocked) continue;
      const roll = scatterRng.next();
      if (roll < 0.45) {
        const gx = tx + 0.2 + scatterRng.next() * 0.6;
        const gz = ty + 0.2 + scatterRng.next() * 0.6;
        const gy = terrainField.sampleTerrainY(gx, gz);
        if (gy >= -0.02) {
          grassPositions.push({
            x: gx,
            y: gy,
            z: gz,
            scale: 0.76 + scatterRng.next() * 0.42,
            rot: scatterRng.next() * Math.PI,
            tx,
            ty,
          });
        }
      }
      if (scatterRng.next() < 0.08) {
        const fx = tx + 0.25 + scatterRng.next() * 0.5;
        const fz = ty + 0.25 + scatterRng.next() * 0.5;
        const fy = terrainField.sampleTerrainY(fx, fz);
        if (fy >= -0.02) {
          flowerPositions.push({
            x: fx,
            y: fy,
            z: fz,
            scale: 0.72 + scatterRng.next() * 0.22,
            rot: scatterRng.next() * Math.PI,
            tx,
            ty,
          });
        }
      }
    }
  }
  for (let ty = -5; ty < zone.height + 5; ty += 1) {
    for (let tx = -5; tx < zone.width + 5; tx += 1) {
      if (tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height) continue;
      const cell = getCell(tx, ty);
      if (!cell || cell.ground !== 'grass') continue;
      if (scatterRng.next() < 0.18) {
        const gx = tx + 0.25 + scatterRng.next() * 0.5;
        const gz = ty + 0.25 + scatterRng.next() * 0.5;
        const gy = terrainField.sampleTerrainY(gx, gz);
        if (gy >= -0.02) {
          grassPositions.push({
            x: gx,
            y: gy,
            z: gz,
            scale: 0.8 + scatterRng.next() * 0.35,
            rot: scatterRng.next() * Math.PI,
          });
        }
      }
    }
  }

  let gInst: THREE.InstancedMesh | null = null;
  if (grassPositions.length > 0) {
    const gGeom = buildMeadowGrassTuftGeometry();
    geometries.push(gGeom);
    const gMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
      side: THREE.DoubleSide,
      windAmp: 0.022,
      windFreq: 2.5,
      useWindAttribute: true,
    });
    materials.push(gMat);
    foliageMaterials.push(gMat);
    gInst = new THREE.InstancedMesh(gGeom, gMat, grassPositions.length);
    gInst.name = 'clutter_grass';
    gInst.castShadow = false;
    gInst.receiveShadow = true;
    assignRenderLayers(gInst, [LAYER_OPAQUE]);
    grassPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      gInst!.setMatrixAt(idx, dummy.matrix);
    });
    gInst.instanceMatrix.needsUpdate = true;
    group.add(gInst);
  }

  let flInst: THREE.InstancedMesh | null = null;
  if (flowerPositions.length > 0) {
    const flGeom = buildLowProfileFlowerGeometry();
    geometries.push(flGeom);
    const flMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
      side: THREE.DoubleSide,
      windAmp: 0.028,
      windFreq: 2.5,
      useWindAttribute: true,
    });
    materials.push(flMat);
    foliageMaterials.push(flMat);
    flInst = new THREE.InstancedMesh(flGeom, flMat, flowerPositions.length);
    flInst.name = 'clutter_flower';
    flInst.castShadow = false;
    flInst.receiveShadow = true;
    assignRenderLayers(flInst, [LAYER_OPAQUE]);
    flowerPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      flInst!.setMatrixAt(idx, dummy.matrix);
    });
    flInst.instanceMatrix.needsUpdate = true;
    group.add(flInst);
  }

  const syncTilledTiles = createClutterSuppressionSync(
    zone,
    gInst,
    grassPositions,
    flInst,
    flowerPositions,
  );

  if (options.shoreReeds && options.shoreReeds.length > 0) {
    const rb = new GeometryBuilder();
    const ruv = computeAtlasUVRect(FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.grassTuft, 0, 0, 16, 16);
    for (const stalk of [
      { ox: 0, oz: 0, h: 0.72, lx: 0.04, lz: -0.03, cat: true },
      { ox: -0.08, oz: 0.05, h: 0.56, lx: -0.07, lz: 0.04, cat: false },
      { ox: 0.08, oz: -0.05, h: 0.62, lx: 0.06, lz: 0.05, cat: true },
    ]) {
      rb.addQuad(
        v3(stalk.ox - 0.035, 0, stalk.oz),
        v3(stalk.ox + 0.035, 0, stalk.oz),
        v3(stalk.ox + stalk.lx + 0.015, stalk.h, stalk.oz + stalk.lz),
        v3(stalk.ox + stalk.lx - 0.015, stalk.h, stalk.oz + stalk.lz),
        v3(0, 0.25, 1),
        ruv.u0,
        ruv.v1,
        ruv.u1,
        ruv.v0,
        0xffffff,
        0,
        0,
        1,
        1,
      );
      if (stalk.cat) {
        rb.addTiledBox(
          stalk.ox + stalk.lx * 0.85,
          stalk.h * 0.82,
          stalk.oz + stalk.lz * 0.85,
          0.065,
          0.14,
          0.065,
          FOLIAGE_ATLAS_SPEC,
          FOLIAGE_SLOTS.grassTuft,
          PALETTE.warmBark,
          { windBaseY: 0 },
        );
      }
    }
    const rGeom = rb.build();
    geometries.push(rGeom);
    const rMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
      side: THREE.DoubleSide,
      windAmp: 0.045,
      windFreq: 2.0,
      useWindAttribute: true,
    });
    materials.push(rMat);
    foliageMaterials.push(rMat);
    const rInst = new THREE.InstancedMesh(rGeom, rMat, options.shoreReeds.length);
    rInst.name = 'clutter_reed';
    rInst.castShadow = false;
    rInst.receiveShadow = true;
    assignRenderLayers(rInst, [LAYER_OPAQUE]);
    options.shoreReeds.forEach((p, idx) => {
      const seated = terrainField.seatShorelineSpot(p.x, p.z, -0.14, -0.04);
      dummy.position.set(seated.x, Math.min(-0.14, seated.y), seated.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      rInst.setMatrixAt(idx, dummy.matrix);
    });
    rInst.instanceMatrix.needsUpdate = true;
    group.add(rInst);
  }

  if (options.lilySpots && options.lilySpots.length > 0) {
    const lb = new GeometryBuilder();
    lb.addHexPrism(0, 0, 0.03, 0, 0.28, 0.28, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.leafCanopy, 0xffffff, {
      capTop: true,
      windBaseY: 0,
    });
    lb.addTiledBox(0.02, 0.065, -0.01, 0.11, 0.075, 0.11, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.wildflower, PALETTE.blossomPink, {
      windBaseY: 0,
    });
    const lGeom = lb.build();
    geometries.push(lGeom);
    const lMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
      windAmp: 0.012,
      windFreq: 1.4,
      useWindAttribute: true,
    });
    materials.push(lMat);
    foliageMaterials.push(lMat);
    const lInst = new THREE.InstancedMesh(lGeom, lMat, options.lilySpots.length);
    lInst.name = 'clutter_lily';
    lInst.castShadow = false;
    lInst.receiveShadow = true;
    assignRenderLayers(lInst, [LAYER_OPAQUE]);
    options.lilySpots.forEach((p, idx) => {
      dummy.position.set(p.x, -0.078, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      lInst.setMatrixAt(idx, dummy.matrix);
    });
    lInst.instanceMatrix.needsUpdate = true;
    group.add(lInst);
  }

  // 7. Pooled Dynamic Quarry Resource Nodes (stone, coal, copper, gold, hardwood, weeds, twigs)
  const pooledNodeCapacity = 24;
  const pooledBuckets: PooledNodeBucket[] = [];

  if (options.includeRocksAndHardwood) {
    pooledBuckets.push(
      ...createRockAndOrePools({
        group,
        geometries,
        materials,
        archMaterials,
        sharedUniforms,
        bundle,
        capacity: pooledNodeCapacity,
        includeCavernOres: false,
      }),
    );

    // Tall Hardwood Pines (1 trunk + 1 crown pool)
    const hwB = new GeometryBuilder();
    hwB.addHexPrism(0, 0, 1.85, 0, 0.38, 0.2, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark, '#8c563a');
    const hwTrunkGeom = hwB.build();
    geometries.push(hwTrunkGeom);
    const hwTrunkMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
      outlineObjectId: 52,
      instanceIdStride: 1,
      occlusionCutout: true,
    });
    materials.push(hwTrunkMat);
    archMaterials.push(hwTrunkMat);
    const hwTrunkInst = new THREE.InstancedMesh(hwTrunkGeom, hwTrunkMat, pooledNodeCapacity);
    hwTrunkInst.castShadow = true;
    hwTrunkInst.receiveShadow = true;
    assignRenderLayers(hwTrunkInst, [LAYER_OPAQUE, LAYER_OUTLINE]);
    group.add(hwTrunkInst);

    const hwCrownB = new GeometryBuilder();
    hwCrownB.addHexPrism(0, 1.35, 2.35, 0, 1.15, 0.45, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, '#82b66c', {
      capTop: true,
      capBottom: true,
      windBaseY: 1.3,
    });
    hwCrownB.addHexPrism(0, 2.05, 3.05, 0, 0.9, 0.3, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, '#92c478', {
      capTop: true,
      capBottom: false,
      windBaseY: 1.3,
    });
    hwCrownB.addHexPrism(0, 2.75, 3.65, 0, 0.56, 0.14, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, '#a2d288', {
      capTop: true,
      capBottom: false,
      windBaseY: 1.3,
    });
    const hwCrownGeom = hwCrownB.build();
    geometries.push(hwCrownGeom);
    const hwCrownMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
      outlineObjectId: 120,
      instanceIdStride: 1,
      windAmp: 0.04,
      windFreq: 1.6,
      useWindAttribute: true,
      occlusionCutout: true,
    });
    materials.push(hwCrownMat);
    foliageMaterials.push(hwCrownMat);
    const hwCrownInst = new THREE.InstancedMesh(hwCrownGeom, hwCrownMat, pooledNodeCapacity);
    hwCrownInst.castShadow = true;
    hwCrownInst.receiveShadow = true;
    assignRenderLayers(hwCrownInst, [LAYER_OPAQUE, LAYER_OUTLINE]);
    group.add(hwCrownInst);

    pooledBuckets.push({ kind: 'hardwood', mesh: hwTrunkInst, lastSignature: '' });
    pooledBuckets.push({ kind: 'hardwood', mesh: hwCrownInst, lastSignature: '' });

    const weedGeom = buildWeedClumpGeometry();
    geometries.push(weedGeom);
    const weedMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
      outlineObjectId: 201,
      instanceIdStride: 1,
      windAmp: 0.018,
      windFreq: 2.0,
      useWindAttribute: true,
    });
    materials.push(weedMat);
    foliageMaterials.push(weedMat);
    const weedInst = new THREE.InstancedMesh(weedGeom, weedMat, pooledNodeCapacity);
    weedInst.name = 'clutter_weed';
    weedInst.castShadow = false;
    weedInst.receiveShadow = true;
    assignRenderLayers(weedInst, [LAYER_OPAQUE, LAYER_OUTLINE]);
    group.add(weedInst);
    pooledBuckets.push({ kind: 'weed', mesh: weedInst, lastSignature: '' });

    const twigGeom = buildTwigClumpGeometry();
    geometries.push(twigGeom);
    const twigMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
      outlineObjectId: 210,
      instanceIdStride: 1,
    });
    materials.push(twigMat);
    archMaterials.push(twigMat);
    const twigInst = new THREE.InstancedMesh(twigGeom, twigMat, pooledNodeCapacity);
    twigInst.name = 'clutter_twig';
    twigInst.castShadow = false;
    twigInst.receiveShadow = true;
    assignRenderLayers(twigInst, [LAYER_OPAQUE, LAYER_OUTLINE]);
    group.add(twigInst);
    pooledBuckets.push({ kind: 'twig', mesh: twigInst, lastSignature: '' });
  } else if (options.includeBasicResources) {
    const stB = new GeometryBuilder();
    stB.addHexPrism(0, 0, 0.32, 0, 0.38, 0.27, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, '#ffffff', {
      capTop: true,
    });
    stB.addHexPrism(0.16, 0, 0.2, 0.12, 0.2, 0.13, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, '#ffffff', {
      capTop: true,
    });
    const stGeom = stB.build();
    geometries.push(stGeom);
    const stMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
      outlineObjectId: 230,
      instanceIdStride: 1,
    });
    materials.push(stMat);
    archMaterials.push(stMat);
    const stoneInst = new THREE.InstancedMesh(stGeom, stMat, pooledNodeCapacity);
    stoneInst.name = 'clutter_stone';
    stoneInst.castShadow = false;
    stoneInst.receiveShadow = true;
    stoneInst.frustumCulled = false;
    assignRenderLayers(stoneInst, [LAYER_OPAQUE, LAYER_OUTLINE]);
    group.add(stoneInst);
    pooledBuckets.push({ kind: 'stone', mesh: stoneInst, lastSignature: '' });

    const twigGeom = buildTwigClumpGeometry();
    geometries.push(twigGeom);
    const twigMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
      outlineObjectId: 210,
      instanceIdStride: 1,
    });
    materials.push(twigMat);
    archMaterials.push(twigMat);
    const twigInst = new THREE.InstancedMesh(twigGeom, twigMat, pooledNodeCapacity);
    twigInst.name = 'clutter_twig';
    twigInst.castShadow = false;
    twigInst.receiveShadow = true;
    twigInst.frustumCulled = false;
    assignRenderLayers(twigInst, [LAYER_OPAQUE, LAYER_OUTLINE]);
    group.add(twigInst);
    pooledBuckets.push({ kind: 'twig', mesh: twigInst, lastSignature: '' });
  }

  // Track playable trees for hit/fell sync
  interface TrackedTree {
    tx: number;
    ty: number;
    x: number;
    y: number;
    z: number;
    scale: number;
    rot: number;
    trunkIndex: number;
    canopyMesh: THREE.InstancedMesh | null;
    canopyIndex: number;
    hidden: boolean;
    animMode: 'idle' | 'hit' | 'falling' | 'felled';
    animAge: number;
    animDuration: number;
    dirX: number;
    dirZ: number;
  }
  const trackedTrees = new Map<string, TrackedTree>();
  const registerTrees = (trees: TrackedClutterEntry[], offset: number, canopyMesh: THREE.InstancedMesh | null) => {
    for (let i = 0; i < trees.length; i += 1) {
      const tr = trees[i]!;
      if (tr.tx === undefined || tr.ty === undefined) continue;
      trackedTrees.set(`${tr.tx},${tr.ty}`, {
        tx: tr.tx,
        ty: tr.ty,
        x: tr.x,
        y: tr.y,
        z: tr.z,
        scale: tr.scale,
        rot: tr.rot,
        trunkIndex: offset + i,
        canopyMesh,
        canopyIndex: i,
        hidden: false,
        animMode: 'idle',
        animAge: 0,
        animDuration: 0,
        dirX: 1,
        dirZ: 0,
      });
    }
  };
  registerTrees(pineTrees, 0, pineInst);
  registerTrees(leafTrees, pineTrees.length, leafInst);
  registerTrees(accentTrees, pineTrees.length + leafTrees.length, accentInst);

  const tmpAxis = new THREE.Vector3();
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const tmpPosVec = new THREE.Vector3();
  const tmpScaleVec = new THREE.Vector3();
  const tmpTiltQuat = new THREE.Quaternion();
  const tmpBaseQuat = new THREE.Quaternion();
  const tmpCompositeQuat = new THREE.Quaternion();
  const tmpMatrix = new THREE.Matrix4();

  const applyTreeMatrix = (tr: TrackedTree, tiltAngle: number, scaleMult: number) => {
    if (scaleMult <= 0.001) {
      tmpMatrix.compose(tmpPosVec.set(0, -100, 0), tmpBaseQuat.identity(), tmpScaleVec.setScalar(0));
    } else {
      tmpAxis.set(-tr.dirZ, 0, tr.dirX);
      if (tmpAxis.lengthSq() < 1e-6) tmpAxis.set(0, 0, 1);
      tmpAxis.normalize();
      tmpTiltQuat.setFromAxisAngle(tmpAxis, tiltAngle);
      tmpBaseQuat.setFromAxisAngle(tmpUp, tr.rot);
      tmpCompositeQuat.multiplyQuaternions(tmpTiltQuat, tmpBaseQuat);
      tmpMatrix.compose(tmpPosVec.set(tr.x, tr.y, tr.z), tmpCompositeQuat, tmpScaleVec.setScalar(tr.scale * scaleMult));
    }
    if (trunkInst) {
      trunkInst.setMatrixAt(tr.trunkIndex, tmpMatrix);
      trunkInst.instanceMatrix.needsUpdate = true;
    }
    if (tr.canopyMesh) {
      tr.canopyMesh.setMatrixAt(tr.canopyIndex, tmpMatrix);
      tr.canopyMesh.instanceMatrix.needsUpdate = true;
    }
  };

  const syncObstacles = (targetZone: ZoneState): boolean => {
    if (targetZone.id !== zone.id) return false;
    let changed = false;

    for (const tr of trackedTrees.values()) {
      if (tr.animMode === 'falling') continue;
      const tile = getTile(targetZone, tr.tx, tr.ty);
      const present = tile?.obstacle?.kind === 'tree';
      if (!present && !tr.hidden) {
        tr.hidden = true;
        tr.animMode = 'felled';
        applyTreeMatrix(tr, 0, 0);
        changed = true;
      } else if (present && tr.hidden) {
        tr.hidden = false;
        tr.animMode = 'idle';
        applyTreeMatrix(tr, 0, 1);
        changed = true;
      }
    }

    if (syncPooledObstacleBuckets(pooledBuckets, targetZone, pooledNodeCapacity, dummy)) {
      changed = true;
    }

    return changed;
  };

  // 8. Pooled Forageable Cluster Renderer
  const forageRenderer = buildForageClusterRenderer(sharedUniforms, 16);
  forageRenderer.sync(zone);
  group.add(forageRenderer.mesh, forageRenderer.sparkleMesh);

  const { group: hoverReticle, material: hoverReticleMaterial } = createHoverReticle();
  group.add(hoverReticle);
  group.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      obj.frustumCulled = false;
    }
  });

  syncObstacles(zone);

  return {
    zoneId: zone.id,
    group,
    terrainMaterial: terrainMat,
    archMaterials,
    foliageMaterials,
    pointLights,
    hoverReticle,
    hoverReticleMaterial,
    chimneyOrigin: chimneyOrigins[0] ?? new THREE.Vector3(0, -10, 0),
    chimneyOrigins,
    waterMeshes,
    applySeasonBundle(nextBundle: SeasonalTextureBundle) {
      terrainMat.setMap(nextBundle.terrainAtlas, [TERRAIN_ATLAS_SPEC.width, TERRAIN_ATLAS_SPEC.height]);
      for (const m of archMaterials) {
        m.setMap(nextBundle.archAtlas, [ARCH_ATLAS_SPEC.width, ARCH_ATLAS_SPEC.height]);
      }
      for (const m of foliageMaterials) {
        m.setMap(nextBundle.foliageAtlas, [FOLIAGE_ATLAS_SPEC.width, FOLIAGE_ATLAS_SPEC.height]);
      }
      if (winterSnowMesh) {
        winterSnowMesh.visible = nextBundle.season === 'winter';
      }
      for (const fn of seasonHandlers) {
        fn(nextBundle);
      }
    },
    setRestorationStage(stage: number) {
      const normalized = Math.max(0, Math.min(4, Math.floor(stage)));
      for (const fn of stageHandlers) {
        fn(normalized);
      }
    },
    syncObstacles,
    syncTilledTiles,
    syncForage(targetZone: ZoneState) {
      if (targetZone.id === zone.id) {
        forageRenderer.sync(targetZone);
      }
    },
    triggerTreeHit(tx: number, ty: number, hitFromX?: number, hitFromZ?: number) {
      const tr = trackedTrees.get(`${tx},${ty}`);
      if (!tr || tr.hidden || tr.animMode === 'falling') return;
      if (hitFromX !== undefined && hitFromZ !== undefined) {
        const dx = tr.x - hitFromX;
        const dz = tr.z - hitFromZ;
        const len = Math.hypot(dx, dz);
        if (len > 0.05) {
          tr.dirX = dx / len;
          tr.dirZ = dz / len;
        }
      }
      tr.animMode = 'hit';
      tr.animAge = 0;
      tr.animDuration = 0.28;
    },
    triggerTreeFell(tx: number, ty: number, fallFromX?: number, fallFromZ?: number) {
      const tr = trackedTrees.get(`${tx},${ty}`);
      if (!tr || tr.hidden) return;
      if (fallFromX !== undefined && fallFromZ !== undefined) {
        const dx = tr.x - fallFromX;
        const dz = tr.z - fallFromZ;
        const len = Math.hypot(dx, dz);
        if (len > 0.05) {
          tr.dirX = dx / len;
          tr.dirZ = dz / len;
        }
      }
      tr.animMode = 'falling';
      tr.animAge = 0;
      tr.animDuration = 0.56;
    },
    update(dt: number, elapsedSeconds: number) {
      forageRenderer.update(elapsedSeconds);
      for (const fn of tickHandlers) {
        fn(dt, elapsedSeconds);
      }
    },
    updateObstacles(dt: number) {
      const safeDt = Math.max(0, dt);
      for (const tr of trackedTrees.values()) {
        if (tr.animMode === 'idle' || tr.animMode === 'felled') continue;
        tr.animAge += safeDt;
        const t = Math.min(1, tr.animAge / Math.max(0.01, tr.animDuration));
        if (tr.animMode === 'hit') {
          if (t >= 1) {
            tr.animMode = 'idle';
            applyTreeMatrix(tr, 0, 1);
          } else {
            applyTreeMatrix(tr, Math.sin(t * Math.PI * 3.0) * (1 - t) * 0.14, 1);
          }
        } else if (tr.animMode === 'falling') {
          if (t >= 1) {
            tr.animMode = 'felled';
            tr.hidden = true;
            applyTreeMatrix(tr, 0, 0);
          } else {
            const fallT = Math.min(1, t / 0.78);
            const fallAngle = fallT * fallT * (Math.PI * 0.46);
            const shrink = t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1;
            applyTreeMatrix(tr, fallAngle, Math.max(0.01, shrink));
          }
        }
      }
    },
    updateHoverReticle(targetZone, hovered, time) {
      updateTileHoverReticle(hoverReticle, hoverReticleMaterial, targetZone, hovered, time);
    },
    dispose() {
      forageRenderer.dispose();
      for (const geom of geometries) {
        geom.dispose();
      }
      for (const mat of materials) {
        mat.dispose();
      }
      hoverReticleMaterial.dispose();
    },
  };
}

function addPitchedBuilding(
  bodyB: GeometryBuilder,
  roofB: GeometryBuilder,
  winB: GeometryBuilder,
  snowB: GeometryBuilder,
  fbB: GeometryBuilder,
  cfg: {
    cx: number;
    cz: number;
    width: number;
    depth: number;
    wallHeight: number;
    ridgeHeight: number;
    wallSlot?: AtlasSlot;
    roofSlot?: AtlasSlot;
    wallColor?: string;
    roofTint?: string;
    shutterColor?: string;
    windowsSouth?: number;
  },
): void {
  const { cx, cz, width, depth, wallHeight, ridgeHeight } = cfg;
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const wallSlot = cfg.wallSlot ?? ARCH_SLOTS.plasterTimber;
  const roofSlot = cfg.roofSlot ?? ARCH_SLOTS.roofTerracotta;
  const wallTint = cfg.wallColor ?? '#ffffff';
  const roofColor = cfg.roofTint ?? '#ffffff';
  const baseH = 0.3125;
  const wallTopY = baseH + wallHeight;

  // Stone plinth foundation
  bodyB.addTiledBox(cx, baseH * 0.5, cz, width + 0.125, baseH, depth + 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  // Textured exterior walls + gables
  bodyB.addTiledBox(cx, baseH + wallHeight * 0.5, cz, width, wallHeight, depth, ARCH_ATLAS_SPEC, wallSlot, wallTint);
  bodyB.addGableTriangle(cx + hw, wallTopY, wallTopY + ridgeHeight, cz - hd, cz + hd, 1, ARCH_ATLAS_SPEC, wallSlot, wallTint);
  bodyB.addGableTriangle(cx - hw, wallTopY, wallTopY + ridgeHeight, cz - hd, cz + hd, -1, ARCH_ATLAS_SPEC, wallSlot, wallTint);
  // Front door + stoop + cedar door frame
  bodyB.addTiledBox(cx, baseH + 0.72, cz + hd + 0.05, 0.85, 1.44, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.timberDoor);
  bodyB.addTiledBox(cx, baseH + 1.48, cz + hd + 0.08, 1.04, 0.1, 0.14, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  bodyB.addTiledBox(cx, 0.1, cz + hd + 0.28, 1.35, 0.2, 0.44, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);

  // Sloped roof slabs + ridge beam
  const overhangX = 0.35;
  const overhangZ = 0.42;
  const x0 = cx - hw - overhangX;
  const x1 = cx + hw + overhangX;
  const yLow = wallTopY - 0.06;
  const yHigh = wallTopY + ridgeHeight + 0.06;
  const isCedarRoof = roofSlot === ARCH_SLOTS.cedarPlanks;
  const slabOptions = {
    roofColor,
    soffitSlot: ARCH_SLOTS.cedarPlanks,
    soffitColor: '#dfc6ae',
    trimSlot: isCedarRoof ? ARCH_SLOTS.slateTrim : ARCH_SLOTS.cedarPlanks,
    trimColor: isCedarRoof ? '#a8b2c4' : '#a87d60',
    eaveTrim: true,
    vergeTrim: true,
  };
  for (const zEave of [cz - hd - overhangZ, cz + hd + overhangZ]) {
    roofB.addSlopedRoofSlab(x0, x1, yLow, yHigh, zEave, cz, 0.26, ARCH_ATLAS_SPEC, roofSlot, slabOptions);
  }
  roofB.addTiledBox(cx, wallTopY + ridgeHeight + 0.08, cz, x1 - x0 + 0.12, 0.22, 0.24, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);

  addRoofRidgeSnowCap(
    snowB,
    cx,
    wallTopY + ridgeHeight + 0.08,
    cz,
    x1 - x0,
    wallTopY - 0.06,
    cz - hd - overhangZ,
    cz + hd + overhangZ,
  );

  // Glowing front & side windows + shutters + window boxes
  const winCount = cfg.windowsSouth ?? 2;
  const windowXs = winCount >= 2 ? [cx - hw * 0.58, cx + hw * 0.58] : [cx - hw * 0.55];
  for (const wx of windowXs) {
    winB.addTiledBox(wx, baseH + 0.96, cz + hd + 0.03, 0.72, 0.68, 0.1, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.windowPane);
    fbB.addTiledBox(wx, baseH + 0.48, cz + hd + 0.12, 0.82, 0.26, 0.22, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.flowerBox);
    if (cfg.shutterColor) {
      bodyB.addTiledBox(wx - 0.44, baseH + 0.96, cz + hd + 0.04, 0.16, 0.72, 0.08, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, cfg.shutterColor);
      bodyB.addTiledBox(wx + 0.44, baseH + 0.96, cz + hd + 0.04, 0.16, 0.72, 0.08, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, cfg.shutterColor);
    }
  }
  winB.addTiledBox(cx + hw + 0.03, baseH + 0.96, cz, 0.1, 0.68, 0.72, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.windowPane);
}

export function buildSquareScene(
  zone: ZoneState,
  bundle: SeasonalTextureBundle,
  sharedUniforms: SharedLightingUniforms,
  waterRenderer: WaterRenderer,
): OutdoorZoneSceneObjects {
  return buildOutdoorZoneFromShell(
    zone,
    bundle,
    sharedUniforms,
    waterRenderer,
    {
      waterFlowDirection: [0.15, 0.2],
      waterFlowSpeed: 0.3,
      getSkirtCell(tx, ty) {
        if (
          tx < -VALLEY_SKIRT_MARGIN ||
          tx >= zone.width + VALLEY_SKIRT_MARGIN ||
          ty < -VALLEY_SKIRT_MARGIN ||
          ty >= zone.height + VALLEY_SKIRT_MARGIN
        ) {
          return undefined;
        }
        if (ty >= zone.height && (tx === 15 || tx === 16)) {
          return { ground: 'stone', elevation: 0 };
        }
        if (tx >= zone.width && (ty === 14 || ty === 15)) {
          return { ground: 'dirt', elevation: 0 };
        }
        const dxOut = tx < 0 ? -tx : tx >= zone.width ? tx - (zone.width - 1) : 0;
        const dzOut = ty < 0 ? -ty : ty >= zone.height ? ty - (zone.height - 1) : 0;
        const distOut = Math.hypot(dxOut, dzOut);
        const inSouthRoad = ty >= zone.height && tx >= 13 && tx <= 18;
        const inEastRoad = tx >= zone.width && ty >= 12 && ty <= 17;
        const cap = inSouthRoad || inEastRoad ? 1 : 3;
        const wobble = Math.sin(tx * 0.28 + ty * 0.21) * 1.1;
        const eff = distOut + wobble;
        const elev = eff >= 13.5 ? 3 : eff >= 8.2 ? 2 : eff >= 3.4 ? 1 : 0;
        return { ground: 'grass', elevation: Math.min(elev, cap) };
      },
      sampleBasinY: () => BASIN_SHALLOW_Y,
      allowSkirtTree(tx, ty, cell) {
        if (cell.ground !== 'grass') return false;
        if (ty >= zone.height && tx >= 13 && tx <= 18) return false;
        if (tx >= zone.width && ty >= 12 && ty <= 17) return false;
        const dxOut = tx < 0 ? -tx : tx >= zone.width ? tx - (zone.width - 1) : 0;
        const dzOut = ty < 0 ? -ty : ty >= zone.height ? ty - (zone.height - 1) : 0;
        return Math.hypot(dxOut, dzOut) <= 12;
      },
    },
    ({ group, geometries, materials, archMaterials, foliageMaterials, waterMeshes, pointLights, chimneyOrigins, snowBuilder, registerTick, registerStageSwitch }) => {
      const bodyB = new GeometryBuilder();
      const roofB = new GeometryBuilder();
      const winB = new GeometryBuilder();
      const propsB = new GeometryBuilder();
      const fbB = new GeometryBuilder();

      // 1. Mina's Seed & Grocery Shop (warm sage-cream facade, awning brackets, seed sign, harvest crates)
      const storeProp = zone.props.find((p) => p.kind === 'mina_store');
      const storeX0 = storeProp?.x ?? 7;
      const storeZ0 = storeProp?.y ?? 3;
      const storeW = storeProp?.width ?? 6;
      const storeH = storeProp?.height ?? 4;
      const storeCx = storeX0 + storeW * 0.5;
      const storeCz = storeZ0 + storeH * 0.5;
      const storeAwningZ = storeZ0 + storeH + 0.22;

      addPitchedBuilding(bodyB, roofB, winB, snowBuilder, fbB, {
        cx: storeCx,
        cz: storeCz,
        width: 5.5,
        depth: 3.5,
        wallHeight: 1.88,
        ridgeHeight: 1.55,
        wallColor: '#eef3e0',
        roofTint: '#d87058',
        shutterColor: PALETTE.springGrassMid,
        windowsSouth: 2,
      });
      // Shop porch deck, striped market awning with cedar posts, & hanging seed sign
      propsB.addTiledBox(storeCx, 0.08, storeAwningZ - 0.1, 5.4, 0.16, 1.05, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      for (const postX of [storeCx - 2.45, storeCx + 2.45]) {
        propsB.addTiledBox(postX, 1.0, storeAwningZ + 0.36, 0.14, 1.84, 0.14, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      }
      for (let i = 0; i < 6; i += 1) {
        const ax = storeCx - 2.25 + i * 0.9;
        const stripeCol = i % 2 === 0 ? PALETTE.springGrassMid : PALETTE.creamPlaster;
        roofB.addTiledBox(ax, 1.98, storeAwningZ, 0.9, 0.16, 1.05, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, stripeCol);
      }
      snowBuilder.addTiledBox(storeCx, 2.1, storeAwningZ, 5.4, 0.1, 1.0, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);
      // Shop hanging wooden sign with sprout emblem
      propsB.addTiledBox(storeCx, 2.48, storeCz + 1.88, 1.45, 0.42, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      propsB.addTiledBox(storeCx, 2.48, storeCz + 1.94, 0.26, 0.26, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.springGrassLight);
      for (const [ox, col] of [
        [-2.0, PALETTE.sunflowerGold],
        [-1.35, PALETTE.blossomPink],
        [1.35, PALETTE.springGrassLight],
        [2.0, PALETTE.autumnOchre],
      ] as const) {
        propsB.addTiledBox(storeCx + ox, 0.3, storeAwningZ + 0.04, 0.56, 0.44, 0.56, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
        propsB.addTiledBox(storeCx + ox, 0.54, storeAwningZ + 0.04, 0.44, 0.14, 0.44, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, col);
      }
      pointLights.push({
        id: 'mina_store_glow',
        position: new THREE.Vector3(storeCx, 1.65, storeAwningZ + 0.05),
        color: PALETTE.warmLantern,
        radius: 7.0,
        intensity: 1.05,
        emissiveScaled: true,
      });

      // 2. Bram's Smithy (slate stone masonry, steep charcoal-slate gable, covered outdoor forge, anvil & quench barrel)
      const smithyProp = zone.props.find((p) => p.kind === 'bram_smithy');
      const smX0 = smithyProp?.x ?? 20;
      const smZ0 = smithyProp?.y ?? 3;
      const smW = smithyProp?.width ?? 6;
      const smH = smithyProp?.height ?? 4;
      const smHallCx = smX0 + smW * 0.415;
      const smCz = smZ0 + smH * 0.5;
      const smForgeX = smX0 + smW - 0.85;
      const smForgeZ = smZ0 + smH - 1.0;

      addPitchedBuilding(bodyB, roofB, winB, snowBuilder, fbB, {
        cx: smHallCx,
        cz: smCz,
        width: 4.65,
        depth: 3.5,
        wallHeight: 1.9,
        ridgeHeight: 1.82,
        wallSlot: ARCH_SLOTS.dressedStone,
        roofSlot: ARCH_SLOTS.slateTrim,
        wallColor: '#7b8290',
        roofTint: '#4d5768',
        windowsSouth: 1,
      });
      // Tall Stone Forge Chimney + Covered Lean-To Roof
      const smithyChimney = new THREE.Vector3(smForgeX, 4.95, smZ0 + 1.4);
      chimneyOrigins.push(smithyChimney);
      propsB.addTiledBox(smForgeX, 2.15, smZ0 + 1.4, 1.15, 4.3, 1.15, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
      propsB.addTiledBox(smForgeX, 4.5, smZ0 + 1.4, 1.28, 0.4, 1.28, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
      snowBuilder.addTiledBox(smForgeX, 4.76, smZ0 + 1.4, 1.32, 0.1, 1.32, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);
      roofB.addSlopedRoofSlab(
        smForgeX - 0.85,
        smForgeX + 0.85,
        2.12,
        2.4,
        smForgeZ + 1.1,
        smForgeZ - 0.68,
        0.24,
        ARCH_ATLAS_SPEC,
        ARCH_SLOTS.slateTrim,
        {
          roofColor: '#4d5768',
          soffitSlot: ARCH_SLOTS.cedarPlanks,
          soffitColor: '#cfa888',
          trimSlot: ARCH_SLOTS.cedarPlanks,
          trimColor: '#9c7254',
          eaveTrim: true,
        },
      );
      roofB.addTiledBox(smForgeX, 1.9, smForgeZ + 0.9, 1.62, 0.12, 0.14, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, '#9a7052');
      propsB.addTiledBox(smForgeX + 0.65, 1.0, smForgeZ + 0.9, 0.14, 1.95, 0.14, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      // Forge Hearth Base, Anvil & Water Quench Trough
      propsB.addTiledBox(smForgeX, 0.5, smForgeZ, 1.25, 1.0, 1.0, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
      propsB.addTiledBox(smForgeX, 1.4, smForgeZ, 1.35, 0.35, 1.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);
      propsB.addTiledBox(smX0 + 3.85, 0.24, smZ0 + smH + 0.1, 0.64, 0.34, 0.4, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
      propsB.addTiledBox(smX0 + 3.85, 0.52, smZ0 + smH + 0.1, 0.86, 0.22, 0.42, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, '#6e7382');
      propsB.addTiledBox(smX0 + 3.85, 0.64, smZ0 + smH + 0.1, 0.54, 0.08, 0.3, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, '#8c94a6');
      propsB.addTiledBox(smX0 + 5.15, 0.28, smZ0 + smH + 0.12, 0.54, 0.56, 0.54, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      propsB.addTiledBox(smX0 + 5.15, 0.57, smZ0 + smH + 0.12, 0.42, 0.04, 0.42, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, PALETTE.waterMid);
      // Glowing red-orange forge coal hearth (LAYER_EMISSIVE)
      winB.addTiledBox(smForgeX, 0.85, smForgeZ + 0.3, 0.78, 0.38, 0.42, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.hearthOrange);
      const forgePointLight: PointLightSource = {
        id: 'bram_forge_hearth',
        position: new THREE.Vector3(smForgeX, 1.15, smForgeZ + 0.68),
        color: PALETTE.hearthOrange,
        radius: 8.0,
        intensity: 1.35,
        emissiveScaled: false,
      };
      pointLights.push(forgePointLight);

      // 3. Four Individually Styled Villager Cottages read dynamically from zone.props
      const cottageProps = zone.props.filter((p) => p.kind === 'villager_cottage');
      for (const cot of cottageProps) {
        const cx = cot.x + cot.width * 0.5;
        const cz = cot.y + cot.height * 0.5;
        const frontZ = cz + 1.7 + 0.34;
        if (cot.id.includes('mina')) {
          addPitchedBuilding(bodyB, roofB, winB, snowBuilder, fbB, {
            cx,
            cz,
            width: 3.6,
            depth: 3.4,
            wallHeight: 1.65,
            ridgeHeight: 1.35,
            wallColor: '#fff6e4',
            roofTint: '#c96b6e',
            shutterColor: PALETTE.warmCedar,
          });
          propsB.addTiledBox(cx - 1.35, 0.22, frontZ, 0.78, 0.36, 0.44, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
          fbB.addTiledBox(cx - 1.35, 0.48, frontZ, 0.68, 0.22, 0.36, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.flowerBox);
        } else if (cot.id.includes('bram')) {
          addPitchedBuilding(bodyB, roofB, winB, snowBuilder, fbB, {
            cx,
            cz,
            width: 3.6,
            depth: 3.4,
            wallHeight: 1.7,
            ridgeHeight: 1.45,
            wallColor: '#dcd0bc',
            roofSlot: ARCH_SLOTS.slateTrim,
            roofTint: '#62748b',
          });
          // Stacked firewood pile + round chopping block
          propsB.addTiledBox(cx - 1.3, 0.2, frontZ, 0.85, 0.4, 0.44, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
          propsB.addTiledBox(cx - 1.3, 0.46, frontZ, 0.62, 0.16, 0.4, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
          propsB.addHexPrism(cx + 1.35, 0, 0.38, frontZ, 0.24, 0.24, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark, 0xffffff, {
            capTop: true,
          });
        } else if (cot.id.includes('sora')) {
          addPitchedBuilding(bodyB, roofB, winB, snowBuilder, fbB, {
            cx,
            cz,
            width: 3.6,
            depth: 3.4,
            wallHeight: 1.65,
            ridgeHeight: 1.42,
            wallColor: '#f4ecda',
            roofTint: '#4d7c68',
            shutterColor: '#4d7c68',
          });
          // Painter's palette sign + propped canvas by doorway
          propsB.addTiledBox(cx - 1.1, 1.05, cz + 1.74, 0.52, 0.42, 0.08, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
          propsB.addTiledBox(cx - 1.22, 1.1, cz + 1.79, 0.1, 0.1, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.sunflowerGold);
          propsB.addTiledBox(cx - 1.08, 1.02, cz + 1.79, 0.1, 0.1, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.blossomPink);
          propsB.addTiledBox(cx - 0.95, 1.12, cz + 1.79, 0.1, 0.1, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.waterMid);
          propsB.addTiledBox(cx + 1.25, 0.48, frontZ, 0.56, 0.68, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
        } else {
          addPitchedBuilding(bodyB, roofB, winB, snowBuilder, fbB, {
            cx,
            cz,
            width: 3.6,
            depth: 3.4,
            wallHeight: 1.68,
            ridgeHeight: 1.38,
            wallColor: '#eadcc2',
            roofSlot: ARCH_SLOTS.cedarPlanks,
            roofTint: '#c88446',
          });
          // Brass roof weathervane spire + glowing porch lantern
          propsB.addTiledBox(cx, 3.55, cz, 0.12, 0.42, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.sunflowerGold);
          propsB.addTiledBox(cx, 3.74, cz, 0.46, 0.08, 0.08, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.sunflowerGold);
          winB.addTiledBox(cx + 0.72, 1.48, cz + 1.78, 0.2, 0.24, 0.2, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.warmLantern);
        }
      }

      // 4. Community Bulletin Board read dynamically from zone.props
      const boardProp = zone.props.find((p) => p.kind === 'bulletin_board');
      const boardCx = boardProp ? boardProp.x + boardProp.width * 0.5 : 16.0;
      const boardCz = boardProp ? boardProp.y + boardProp.height * 0.5 : 7.5;
      propsB.addTiledBox(boardCx - 0.75, 0.68, boardCz, 0.16, 1.36, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      propsB.addTiledBox(boardCx + 0.75, 0.68, boardCz, 0.16, 1.36, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      propsB.addTiledBox(boardCx, 0.96, boardCz, 1.65, 0.82, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      propsB.addTiledBox(boardCx, 1.52, boardCz, 1.9, 0.22, 0.62, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta);
      snowBuilder.addTiledBox(boardCx, 1.67, boardCz, 1.94, 0.1, 0.64, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);
      for (const nx of [boardCx - 0.5, boardCx, boardCx + 0.5]) {
        propsB.addTiledBox(nx, 0.98, boardCz + 0.08, 0.36, 0.44, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
        propsB.addTiledBox(nx, 1.14, boardCz + 0.11, 0.08, 0.08, 0.03, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.mapleCrimson);
      }

      // 5. Central Stone Fountain read dynamically from zone.props
      const fountainProp = zone.props.find((p) => p.kind === 'stone_fountain');
      const fCx = fountainProp ? fountainProp.x + fountainProp.width * 0.5 : 16.0;
      const fCz = fountainProp ? fountainProp.y + fountainProp.height * 0.5 : 14.0;
      propsB.addHexPrism(fCx, 0, 0.16, fCz, 1.95, 1.88, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
        capTop: true,
      });
      propsB.addHexPrism(fCx, 0.16, 0.56, fCz, 1.68, 1.68, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
        capTop: false,
      });
      propsB.addHexPrism(fCx, 0.16, 0.28, fCz, 1.46, 1.46, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone, '#4a6878', {
        capTop: true,
      });
      propsB.addHexPrism(fCx, 0.28, 0.98, fCz, 0.42, 0.32, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
        capTop: true,
      });
      propsB.addHexPrism(fCx, 0.92, 1.12, fCz, 0.68, 0.78, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
        capTop: true,
      });
      propsB.addHexPrism(fCx, 1.12, 1.56, fCz, 0.22, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
        capTop: true,
      });

      // Fountain Water Basin Surface (LAYER_WATER) + Animated Rising Jet & Plume (LAYER_FX)
      const fWaterB = new GeometryBuilder();
      fWaterB.addHexPrism(fCx, 0.45, 0.52, fCz, 1.52, 1.52, TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.basin, 0xffffff, {
        capTop: true,
      });
      const fWaterGeom = fWaterB.build();
      geometries.push(fWaterGeom);
      const fWaterMat = waterRenderer.createMaterial({
        flowDirection: [0.0, 0.0],
        flowSpeed: 0.45,
        foamDepth: 0.11,
        midDepth: 0.4,
        deepDepth: 0.7,
      });
      materials.push(fWaterMat);
      const fWaterMesh = new THREE.Mesh(fWaterGeom, fWaterMat);
      assignRenderLayers(fWaterMesh, [LAYER_WATER]);
      group.add(fWaterMesh);
      waterMeshes.push(fWaterMesh);

      const fSplashGeom = new THREE.BoxGeometry(0.12, 0.12, 0.12);
      geometries.push(fSplashGeom);
      const fJetMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(PALETTE.waterFoam),
        transparent: true,
        opacity: 0.84,
        depthWrite: false,
      });
      materials.push(fJetMat);
      const fJetInst = new THREE.InstancedMesh(fSplashGeom, fJetMat, 14);
      fJetInst.frustumCulled = false;
      assignRenderLayers(fJetInst, [LAYER_FX]);
      group.add(fJetInst);

      const fDummy = new THREE.Object3D();
      const fColor = new THREE.Color();
      registerTick((_dt, elapsed) => {
        forgePointLight.intensity = 1.25 + Math.sin(elapsed * 9.5) * 0.18;
        for (let i = 0; i < 14; i += 1) {
          const phase = ((elapsed * 1.45 + i / 14) % 1);
          const angle = (i * 2.399) + elapsed * 0.6;
          if (i < 4) {
            const y = 1.54 + phase * 0.42;
            fDummy.position.set(fCx, y, fCz);
            fDummy.scale.set(1.2, 1.8 - phase * 0.8, 1.2);
          } else {
            const r = 0.2 + phase * 0.85;
            const y = 1.85 - phase * phase * 1.32;
            fDummy.position.set(fCx + Math.cos(angle) * r, y, fCz + Math.sin(angle) * r);
            fDummy.scale.setScalar(0.8 + (1 - phase) * 0.55);
          }
          fDummy.rotation.set(0, angle, 0);
          fDummy.updateMatrix();
          fJetInst.setMatrixAt(i, fDummy.matrix);
          fColor.set(i % 2 === 0 ? PALETTE.waterFoam : PALETTE.waterShallow);
          fJetInst.setColorAt(i, fColor);
        }
        fJetInst.instanceMatrix.needsUpdate = true;
        if (fJetInst.instanceColor) fJetInst.instanceColor.needsUpdate = true;
      });

      // 6. Plaza Flower Planter Boxes
      for (const prop of zone.props) {
        if (prop.kind !== 'flower_planter') continue;
        const px = prop.x + 0.5;
        const pz = prop.y + 0.5;
        propsB.addTiledBox(px, 0.22, pz, 0.78, 0.44, 0.78, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
        fbB.addTiledBox(px, 0.52, pz, 0.66, 0.24, 0.66, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.flowerBox);
      }

      // 7. Elder Oren's Valley Curio Display Cabinet
      const curioProp = zone.props.find((p) => p.kind === 'curio_display');
      if (curioProp) {
        const cdx = curioProp.x + curioProp.width * 0.5;
        const cdz = curioProp.y + curioProp.height * 0.5;
        propsB.addTiledBox(cdx, 0.12, cdz, 0.88, 0.24, 0.68, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.warmBark);
        propsB.addTiledBox(cdx, 0.72, cdz - 0.16, 0.78, 0.98, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
        propsB.addTiledBox(cdx - 0.35, 0.72, cdz + 0.02, 0.1, 0.98, 0.46, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.warmCedar);
        propsB.addTiledBox(cdx + 0.35, 0.72, cdz + 0.02, 0.1, 0.98, 0.46, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.warmCedar);
        propsB.addTiledBox(cdx, 0.45, cdz + 0.02, 0.68, 0.07, 0.42, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.warmCedar);
        propsB.addTiledBox(cdx, 0.82, cdz + 0.02, 0.68, 0.07, 0.42, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks, PALETTE.warmCedar);
        propsB.addTiledBox(cdx - 0.16, 0.56, cdz + 0.04, 0.13, 0.15, 0.13, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.sunflowerGold);
        propsB.addTiledBox(cdx + 0.14, 0.56, cdz + 0.04, 0.13, 0.14, 0.13, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.waterShallow);
        propsB.addTiledBox(cdx - 0.14, 0.93, cdz + 0.04, 0.13, 0.14, 0.13, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.autumnOchre);
        propsB.addTiledBox(cdx + 0.16, 0.93, cdz + 0.04, 0.12, 0.16, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.iceBlue);
        propsB.addTiledBox(cdx, 1.32, cdz, 0.96, 0.18, 0.74, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta);
        propsB.addTiledBox(cdx, 1.24, cdz + 0.28, 0.3, 0.11, 0.06, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.sunflowerGold);
        snowBuilder.addTiledBox(cdx, 1.44, cdz, 0.98, 0.08, 0.76, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);
        winB.addTiledBox(cdx + 0.3, 1.22, cdz + 0.27, 0.12, 0.14, 0.12, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.warmLantern);
      }

      const bodyGeom = bodyB.build();
      const roofGeom = roofB.build();
      const winGeom = winB.build();
      const propsGeom = propsB.build();
      const fbGeom = fbB.build();
      geometries.push(bodyGeom, roofGeom, winGeom, propsGeom, fbGeom);

      const bodyMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
        outlineObjectId: 10,
        occlusionCutout: true,
        occlusionRadius: 0.095,
        occlusionInnerRadius: 0.052,
      });
      const roofMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
        outlineObjectId: 11,
        occlusionCutout: true,
        occlusionRadius: 0.095,
        occlusionInnerRadius: 0.052,
      });
      const propsMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
        outlineObjectId: 14,
      });
      const winMat = makeToonMaterial(sharedUniforms, bundle.emissiveAtlas, EMISSIVE_ATLAS_SPEC, {
        outlineObjectId: 12,
        emissive: PALETTE.warmLantern,
        emissiveIntensity: 0.9,
        emissiveNightScaled: true,
        occlusionCutout: true,
      });
      const fbMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
        windAmp: 0.025,
        windFreq: 2.2,
        useWindAttribute: true,
      });
      materials.push(bodyMat, roofMat, propsMat, winMat, fbMat);
      archMaterials.push(bodyMat, roofMat, propsMat);
      foliageMaterials.push(fbMat);

      const bodyMesh = new THREE.Mesh(bodyGeom, bodyMat);
      bodyMesh.name = 'square_buildings';
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      assignRenderLayers(bodyMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);

      const roofMesh = new THREE.Mesh(roofGeom, roofMat);
      roofMesh.name = 'square_roofs';
      roofMesh.castShadow = true;
      roofMesh.receiveShadow = true;
      assignRenderLayers(roofMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);

      const propsMesh = new THREE.Mesh(propsGeom, propsMat);
      propsMesh.name = 'square_props';
      propsMesh.castShadow = true;
      propsMesh.receiveShadow = true;
      assignRenderLayers(propsMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);

      const winMesh = new THREE.Mesh(winGeom, winMat);
      winMesh.name = 'square_windows';
      assignRenderLayers(winMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);

      const fbMesh = new THREE.Mesh(fbGeom, fbMat);
      fbMesh.name = 'square_flower_boxes';
      fbMesh.castShadow = false;
      fbMesh.receiveShadow = true;
      assignRenderLayers(fbMesh, [LAYER_OPAQUE]);

      const buntingB = new GeometryBuilder();
      const pennantColors = [
        PALETTE.sunflowerGold,
        PALETTE.blossomPink,
        PALETTE.waterMid,
        PALETTE.mapleCrimson,
        PALETTE.springGrassLight,
      ] as const;
      const addBuntingSpan = (
        x0: number,
        y0: number,
        z0: number,
        x1: number,
        y1: number,
        z1: number,
        sag: number,
        count: number,
      ) => {
        for (let i = 0; i < count; i += 1) {
          const t = (i + 0.5) / count;
          const bx = x0 + (x1 - x0) * t;
          const bz = z0 + (z1 - z0) * t;
          const by = y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * sag;
          const flagCol = pennantColors[i % pennantColors.length]!;
          buntingB.addTiledBox(bx, by + 0.14, bz, 0.38, 0.05, 0.05, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
          buntingB.addTiledBox(bx, by + 0.02, bz, 0.24, 0.2, 0.08, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, flagCol);
          buntingB.addTiledBox(bx, by - 0.1, bz, 0.12, 0.1, 0.06, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, flagCol);
        }
      };
      addBuntingSpan(12.3, 2.55, 6.7, 15.8, 2.45, 7.45, 0.32, 8);
      addBuntingSpan(16.2, 2.45, 7.45, 20.1, 2.55, 6.7, 0.32, 8);
      addBuntingSpan(11.4, 2.45, 11.2, 20.6, 2.45, 11.2, 0.48, 15);
      addBuntingSpan(11.4, 2.45, 17.4, 20.6, 2.45, 17.4, 0.48, 15);

      const buntingGeom = buntingB.build();
      geometries.push(buntingGeom);
      const buntingMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
        outlineObjectId: 19,
        windAmp: 0.026,
        windFreq: 2.5,
      });
      materials.push(buntingMat);
      archMaterials.push(buntingMat);
      const buntingMesh = new THREE.Mesh(buntingGeom, buntingMat);
      buntingMesh.castShadow = true;
      buntingMesh.visible = false;
      assignRenderLayers(buntingMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
      registerStageSwitch((stage) => {
        buntingMesh.visible = stage >= 3;
      });

      group.add(bodyMesh, roofMesh, propsMesh, winMesh, fbMesh, buntingMesh);
    },
  );
}

export function buildRiverbankScene(
  zone: ZoneState,
  bundle: SeasonalTextureBundle,
  sharedUniforms: SharedLightingUniforms,
  waterRenderer: WaterRenderer,
): OutdoorZoneSceneObjects {
  const shoreReeds: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
  const lilySpots: Array<{ x: number; z: number; scale: number; rot: number }> = [];
  const rng = createRng(0x52425245);

  for (let y = 2; y < zone.height - 2; y += 2) {
    const cx = riverCenterX(y + 0.5);
    const hw = riverHalfWidth(y + 0.5);
    const leftShore = cx - hw + 0.35;
    if (leftShore > 13.8 || y < 11 || y > 14) {
      shoreReeds.push({
        x: leftShore,
        y: -0.2,
        z: y + 0.4,
        scale: 0.92 + rng.next() * 0.22,
        rot: rng.next() * Math.PI,
      });
    }
    if (y >= 9 && y <= 16) {
      lilySpots.push({
        x: cx - 0.8 + (rng.next() - 0.5) * 1.8,
        z: y + 0.5,
        scale: 0.88 + rng.next() * 0.2,
        rot: rng.next() * Math.PI,
      });
    }
  }

  return buildOutdoorZoneFromShell(
    zone,
    bundle,
    sharedUniforms,
    waterRenderer,
    {
      waterFlowDirection: [-0.2, 0.85],
      waterFlowSpeed: 0.72,
      includeBasicResources: true,
      shoreReeds,
      lilySpots,
      getSkirtCell(tx, ty) {
        if (
          tx < -VALLEY_SKIRT_MARGIN ||
          tx >= zone.width + VALLEY_SKIRT_MARGIN ||
          ty < -VALLEY_SKIRT_MARGIN ||
          ty >= zone.height + VALLEY_SKIRT_MARGIN
        ) {
          return undefined;
        }
        const cx = riverCenterX(ty + 0.5);
        const hw = riverHalfWidth(ty + 0.5);
        const dist = Math.abs(tx + 0.5 - cx);
        if (dist <= hw) {
          const norm = dist / hw;
          return { ground: 'water', elevation: 0, waterDepth: norm < 0.4 ? 1.0 : 0.4 };
        }
        if (tx < 0 && (ty === 12 || ty === 13 || ty === 5 || ty === 6)) {
          return { ground: 'dirt', elevation: 0 };
        }
        const dxOut = tx < 0 ? -tx : tx >= zone.width ? tx - (zone.width - 1) : 0;
        const dzOut = ty < 0 ? -ty : ty >= zone.height ? ty - (zone.height - 1) : 0;
        const distOut = Math.hypot(dxOut, dzOut);
        const nearRiver = dist <= hw + 2.2;
        const nearExit = tx < 0 && ((ty >= 10 && ty <= 15) || (ty >= 3 && ty <= 8));
        const cap = nearRiver ? 0 : nearExit ? 1 : 3;
        const eff = distOut + Math.sin(tx * 0.27 + ty * 0.23) * 1.1;
        const elev = eff >= 13.5 ? 3 : eff >= 8.2 ? 2 : eff >= 3.4 ? 1 : 0;
        return { ground: 'grass', elevation: Math.min(elev, cap) };
      },
      sampleBasinY(wx, wz) {
        const cx = riverCenterX(wz);
        const hw = riverHalfWidth(wz);
        const t = clamp01(1 - Math.abs(wx - cx) / hw);
        const bowl = t * t * (3 - 2 * t);
        return BASIN_SHALLOW_Y + (BASIN_DEEP_Y - BASIN_SHALLOW_Y) * bowl;
      },
      allowSkirtTree(tx, ty, cell) {
        if (cell.ground !== 'grass') return false;
        if (tx < 0 && ((ty >= 10 && ty <= 15) || (ty >= 3 && ty <= 8))) return false;
        const dxOut = tx < 0 ? -tx : tx >= zone.width ? tx - (zone.width - 1) : 0;
        const dzOut = ty < 0 ? -ty : ty >= zone.height ? ty - (zone.height - 1) : 0;
        return Math.hypot(dxOut, dzOut) <= 12;
      },
    },
    ({ group, geometries, materials, archMaterials, pointLights, snowBuilder }) => {
      const pierB = new GeometryBuilder();

      // 1. Sturdy Wooden Fishing Pier anchored dynamically to zone.props
      const pierProp = zone.props.find((p) => p.kind === 'fishing_pier');
      const pierX0 = pierProp?.x ?? 13;
      const pierZ0 = pierProp?.y ?? 12;
      const pierW = pierProp?.width ?? 5;
      const pierH = pierProp?.height ?? 2;
      const pierCx = pierX0 + pierW * 0.5;
      const pierCz = pierZ0 + pierH * 0.5;
      const pierEndX = pierX0 + pierW - 0.3;

      pierB.addTiledBox(pierCx, PORCH_HEIGHT - 0.06, pierCz, pierW, 0.14, pierH - 0.05, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      for (const px of [pierX0 + 0.4, pierX0 + pierW * 0.4, pierX0 + pierW * 0.7, pierEndX + 0.1]) {
        for (const pz of [pierZ0 + 0.18, pierZ0 + pierH - 0.18]) {
          pierB.addTiledBox(px, -0.45, pz, 0.24, 1.38, 0.24, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
          pierB.addTiledBox(px, 0.34, pz, 0.26, 0.38, 0.26, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
        }
      }
      pierB.addTiledBox(pierEndX - 0.15, PORCH_HEIGHT + 0.22, pierZ0 + 0.42, 0.45, 0.44, 0.45, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      pierB.addTiledBox(pierEndX, PORCH_HEIGHT + 0.72, pierZ0 + pierH - 0.22, 0.16, 1.44, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      pierB.addTiledBox(pierEndX, PORCH_HEIGHT + 1.38, pierZ0 + pierH - 0.22, 0.28, 0.12, 0.28, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);
      snowBuilder.addTiledBox(pierCx, PORCH_HEIGHT + 0.05, pierZ0 + 0.18, pierW - 0.1, 0.06, 0.28, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);

      const pierGlassB = new GeometryBuilder();
      pierGlassB.addTiledBox(pierEndX, PORCH_HEIGHT + 1.18, pierZ0 + pierH - 0.22, 0.22, 0.24, 0.22, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass);
      const pierGlassGeom = pierGlassB.build();
      geometries.push(pierGlassGeom);
      const pierGlassMat = makeToonMaterial(sharedUniforms, bundle.emissiveAtlas, EMISSIVE_ATLAS_SPEC, {
        outlineObjectId: 35,
        emissive: PALETTE.warmLantern,
        emissiveIntensity: 1.55,
        emissiveNightScaled: true,
      });
      materials.push(pierGlassMat);
      const pierGlassMesh = new THREE.Mesh(pierGlassGeom, pierGlassMat);
      assignRenderLayers(pierGlassMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
      group.add(pierGlassMesh);
      pointLights.push({
        id: 'riverbank_pier_lantern',
        position: new THREE.Vector3(pierEndX, 1.3, pierZ0 + pierH - 0.22),
        color: PALETTE.warmLantern,
        radius: 7.5,
        intensity: 1.25,
        emissiveScaled: true,
      });

      // 2. Dynamic River Stepping Stones across every tile spanned by kind === 'stepping_stones'
      const steppingProps = zone.props.filter((p) => p.kind === 'stepping_stones');
      if (steppingProps.length > 0) {
        const stepB = new GeometryBuilder();
        for (const prop of steppingProps) {
          for (let py = prop.y; py < prop.y + prop.height; py += 1) {
            for (let px = prop.x; px < prop.x + prop.width; px += 1) {
              const sx = px + 0.5;
              const sz = py + 0.5 + (px % 2 === 0 ? -0.08 : 0.08);
              stepB.addHexPrism(sx, -0.45, 0.05, sz, 0.44, 0.38, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone, 0xffffff, {
                capTop: true,
              });
            }
          }
        }
        const stepGeom = stepB.build();
        geometries.push(stepGeom);
        const stepMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
          outlineObjectId: 17,
        });
        materials.push(stepMat);
        archMaterials.push(stepMat);
        const stepMesh = new THREE.Mesh(stepGeom, stepMat);
        stepMesh.name = 'prop_stepping_stones';
        stepMesh.castShadow = false;
        stepMesh.receiveShadow = true;
        assignRenderLayers(stepMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
        group.add(stepMesh);
      }

      // 3. Sora's Wooden Painting Easel Overlook read dynamically from zone.props
      const easelProp = zone.props.find((p) => p.kind === 'sora_easel');
      const ex = easelProp ? easelProp.x + 0.6 : 11.6;
      const ez = easelProp ? easelProp.y + 0.5 : 7.5;
      pierB.addTiledBox(ex, 0.55, ez - 0.12, 0.1, 1.1, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      pierB.addTiledBox(ex - 0.18, 0.55, ez + 0.16, 0.1, 1.1, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      pierB.addTiledBox(ex + 0.18, 0.55, ez + 0.16, 0.1, 1.1, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      pierB.addTiledBox(ex, 0.52, ez + 0.02, 0.65, 0.08, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      pierB.addTiledBox(ex, 0.96, ez, 0.68, 0.56, 0.08, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
      pierB.addTiledBox(ex, 1.06, ez + 0.05, 0.54, 0.2, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.sunflowerGold);
      pierB.addTiledBox(ex, 0.86, ez + 0.05, 0.54, 0.18, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.waterMid);
      pierB.addTiledBox(ex - 0.5, 0.22, ez + 0.05, 0.24, 0.44, 0.24, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
      pierB.addTiledBox(ex - 0.5, 0.44, ez + 0.05, 0.42, 0.1, 0.42, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      pierB.addTiledBox(ex + 0.65, 0.2, ez + 0.15, 0.36, 0.36, 0.3, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);

      const pierGeom = pierB.build();
      geometries.push(pierGeom);
      const pierMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
        outlineObjectId: 18,
      });
      materials.push(pierMat);
      archMaterials.push(pierMat);
      const pierMesh = new THREE.Mesh(pierGeom, pierMat);
      pierMesh.castShadow = true;
      pierMesh.receiveShadow = true;
      assignRenderLayers(pierMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
      group.add(pierMesh);
    },
  );
}

export function buildQuarryScene(
  zone: ZoneState,
  bundle: SeasonalTextureBundle,
  sharedUniforms: SharedLightingUniforms,
  waterRenderer: WaterRenderer,
): OutdoorZoneSceneObjects {
  const shoreReeds: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [
    { x: 20.5, y: -0.2, z: 11.2, scale: 0.96, rot: 0.4 },
    { x: 21.4, y: -0.2, z: 12.6, scale: 1.02, rot: 1.5 },
    { x: 26.2, y: -0.2, z: 12.2, scale: 0.94, rot: 2.3 },
    { x: 26.6, y: -0.2, z: 9.8, scale: 1.0, rot: 0.9 },
  ];

  return buildOutdoorZoneFromShell(
    zone,
    bundle,
    sharedUniforms,
    waterRenderer,
    {
      waterFlowDirection: [-0.15, 0.65],
      waterFlowSpeed: 0.55,
      includeRocksAndHardwood: true,
      shoreReeds,
      getSkirtCell(tx, ty) {
        if (
          tx < -VALLEY_SKIRT_MARGIN ||
          tx >= zone.width + VALLEY_SKIRT_MARGIN ||
          ty < -VALLEY_SKIRT_MARGIN ||
          ty >= zone.height + VALLEY_SKIRT_MARGIN
        ) {
          return undefined;
        }
        if (ty < 0 && (tx === 14 || tx === 15)) {
          return { ground: 'stone', elevation: 0 };
        }
        if (ty < 0 && (tx === 23 || tx === 24)) {
          return { ground: 'water', elevation: 2, waterDepth: 0.7 };
        }
        if (ty < 0 && tx >= 22) {
          return { ground: 'stone', elevation: 2 };
        }
        const dxOut = tx < 0 ? -tx : tx >= zone.width ? tx - (zone.width - 1) : 0;
        const dzOut = ty < 0 ? -ty : ty >= zone.height ? ty - (zone.height - 1) : 0;
        const distOut = Math.hypot(dxOut, dzOut);
        const inNorthRoad = ty < 0 && tx >= 12 && tx <= 17;
        const cap = inNorthRoad ? 1 : 3;
        const eff = distOut + Math.sin(tx * 0.29 + ty * 0.23) * 1.05;
        const elev = eff >= 11.5 ? 3 : eff >= 6.8 ? 2 : eff >= 2.5 ? 1 : 0;
        return { ground: elev >= 2 && tx >= 18 ? 'stone' : 'grass', elevation: Math.min(elev, cap) };
      },
      sampleBasinY(wx, wz) {
        const dist = Math.hypot(wx - WATERFALL_POOL_CENTER_X, wz - WATERFALL_POOL_CENTER_Z);
        const t = clamp01(1 - dist / WATERFALL_POOL_RADIUS);
        const bowl = t * t * (3 - 2 * t);
        return BASIN_SHALLOW_Y + (BASIN_DEEP_Y - BASIN_SHALLOW_Y) * bowl;
      },
      allowSkirtTree(tx, ty, cell) {
        if (cell.ground !== 'grass') return false;
        if (ty < 0 && tx >= 12 && tx <= 17) return false;
        const dxOut = tx < 0 ? -tx : tx >= zone.width ? tx - (zone.width - 1) : 0;
        const dzOut = ty < 0 ? -ty : ty >= zone.height ? ty - (zone.height - 1) : 0;
        return Math.hypot(dxOut, dzOut) <= 12;
      },
    },
    ({ group, geometries, materials, archMaterials, pointLights, snowBuilder, registerTick, registerStageSwitch }) => {
      const shrineB = new GeometryBuilder();
      const plinthY = ELEVATION_HEIGHT;

      // 1. Ancient Glimmer Lantern Shrine on Sanctuary Plinth (x: 19..20, y: 4..5 -> center 20.0, 5.0)
      shrineB.addHexPrism(20.0, plinthY, plinthY + 0.24, 5.0, 0.92, 0.84, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone, 0xffffff, {
        capTop: true,
      });
      for (const [px, pz] of [
        [19.56, 4.56],
        [20.44, 4.56],
        [19.56, 5.44],
        [20.44, 5.44],
      ] as const) {
        shrineB.addTiledBox(px, plinthY + 0.72, pz, 0.22, 0.96, 0.22, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
      }
      shrineB.addHexPrism(20.0, plinthY + 1.18, plinthY + 1.44, 5.0, 1.05, 0.72, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, 0xffffff, {
        capTop: true,
      });
      shrineB.addHexPrism(20.0, plinthY + 1.44, plinthY + 1.78, 5.0, 0.65, 0.18, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
        capTop: true,
      });
      snowBuilder.addHexPrism(20.0, plinthY + 1.42, plinthY + 1.54, 5.0, 1.08, 0.74, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight, {
        capTop: true,
      });

      const shrineCoreB = new GeometryBuilder();
      shrineCoreB.addTiledBox(20.0, plinthY + 0.72, 5.0, 0.48, 0.56, 0.48, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.warmLantern);
      const shrineCoreGeom = shrineCoreB.build();
      geometries.push(shrineCoreGeom);
      const shrineCoreMat = makeToonMaterial(sharedUniforms, bundle.emissiveAtlas, EMISSIVE_ATLAS_SPEC, {
        outlineObjectId: 36,
        emissive: PALETTE.warmLantern,
        emissiveIntensity: 0.35,
        emissiveNightScaled: false,
      });
      materials.push(shrineCoreMat);
      const shrineCoreMesh = new THREE.Mesh(shrineCoreGeom, shrineCoreMat);
      assignRenderLayers(shrineCoreMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
      group.add(shrineCoreMesh);

      const crystalFlameB = new GeometryBuilder();
      crystalFlameB.addTiledBox(0, 0, 0, 0.38, 0.54, 0.38, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.fireflyGlow);
      crystalFlameB.addTiledBox(0, 0.36, 0, 0.2, 0.22, 0.2, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.warmLantern);
      crystalFlameB.addTiledBox(0, -0.34, 0, 0.18, 0.2, 0.18, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.hearthOrange);
      crystalFlameB.addTiledBox(0.32, 0.08, 0, 0.1, 0.14, 0.1, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.sunflowerGold);
      crystalFlameB.addTiledBox(-0.32, -0.05, 0, 0.1, 0.14, 0.1, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.sunflowerGold);
      const crystalFlameGeom = crystalFlameB.build();
      geometries.push(crystalFlameGeom);
      const crystalFlameMat = makeToonMaterial(sharedUniforms, bundle.emissiveAtlas, EMISSIVE_ATLAS_SPEC, {
        outlineObjectId: 37,
        emissive: PALETTE.fireflyGlow,
        emissiveIntensity: 1.75,
        emissiveNightScaled: false,
      });
      materials.push(crystalFlameMat);
      const crystalFlameMesh = new THREE.Mesh(crystalFlameGeom, crystalFlameMat);
      crystalFlameMesh.position.set(20.0, plinthY + 2.25, 5.0);
      crystalFlameMesh.visible = false;
      assignRenderLayers(crystalFlameMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
      group.add(crystalFlameMesh);

      let shrineIgnited = false;
      const shrineLight: PointLightSource = {
        id: 'quarry_glimmer_shrine_glow',
        position: new THREE.Vector3(20.0, plinthY + 1.05, 5.0),
        color: PALETTE.warmLantern,
        radius: 9.0,
        intensity: 0.32,
        emissiveScaled: false,
      };
      pointLights.push(shrineLight);

      registerStageSwitch((stage) => {
        shrineIgnited = stage >= 4;
        crystalFlameMesh.visible = shrineIgnited;
        shrineCoreMat.uniforms['uEmissiveIntensity']!.value = shrineIgnited ? 1.65 : 0.35;
        shrineLight.intensity = shrineIgnited ? 1.55 : 0.32;
      });

      shrineB.addHexPrism(22.5, ELEVATION_HEIGHT * 2 - 0.1, ELEVATION_HEIGHT * 2 + 0.35, 6.9, 0.55, 0.42, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone, 0xffffff, {
        capTop: true,
      });
      shrineB.addHexPrism(25.5, ELEVATION_HEIGHT * 2 - 0.1, ELEVATION_HEIGHT * 2 + 0.35, 6.9, 0.55, 0.42, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone, 0xffffff, {
        capTop: true,
      });

      // 2. Glimmer Cavern Entrance Archway (timber beams, dark tunnel recess, warm hanging lantern)
      const cavProp = zone.props.find((p) => p.kind === 'cavern_entrance');
      const cavCx = cavProp ? cavProp.x + cavProp.width * 0.5 : 27.0;
      const cavCz = cavProp ? cavProp.y + cavProp.height * 0.5 : 14.5;
      shrineB.addTiledBox(cavCx, 0.95, cavCz - 0.14, 2.25, 1.9, 0.82, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, '#6b6f78');
      shrineB.addTiledBox(cavCx, 0.72, cavCz + 0.18, 1.32, 1.44, 0.32, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, '#14121d');
      shrineB.addTiledBox(cavCx - 0.76, 0.88, cavCz + 0.32, 0.24, 1.76, 0.24, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
      shrineB.addTiledBox(cavCx + 0.76, 0.88, cavCz + 0.32, 0.24, 1.76, 0.24, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
      shrineB.addTiledBox(cavCx, 1.76, cavCz + 0.32, 1.88, 0.24, 0.3, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      shrineB.addTiledBox(cavCx, 1.98, cavCz + 0.04, 2.38, 0.24, 0.96, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, '#585c66');
      shrineB.addTiledBox(cavCx - 0.86, 1.52, cavCz + 0.54, 0.26, 0.08, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);
      snowBuilder.addTiledBox(cavCx, 2.13, cavCz + 0.04, 2.42, 0.08, 0.98, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);

      const cavLanternB = new GeometryBuilder();
      cavLanternB.addTiledBox(cavCx - 0.96, 1.36, cavCz + 0.54, 0.2, 0.24, 0.2, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.warmLantern);
      const cavLanternGeom = cavLanternB.build();
      geometries.push(cavLanternGeom);
      const cavLanternMat = makeToonMaterial(sharedUniforms, bundle.emissiveAtlas, EMISSIVE_ATLAS_SPEC, {
        outlineObjectId: 38,
        emissive: PALETTE.warmLantern,
        emissiveIntensity: 1.45,
        emissiveNightScaled: false,
      });
      materials.push(cavLanternMat);
      const cavLanternMesh = new THREE.Mesh(cavLanternGeom, cavLanternMat);
      assignRenderLayers(cavLanternMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
      group.add(cavLanternMesh);
      pointLights.push({
        id: 'quarry_cavern_entrance_lantern',
        position: new THREE.Vector3(cavCx - 0.96, 1.36, cavCz + 0.65),
        color: PALETTE.warmLantern,
        radius: 6.5,
        intensity: 1.15,
        emissiveScaled: false,
      });

      const shrineGeom = shrineB.build();
      geometries.push(shrineGeom);
      const shrineMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
        outlineObjectId: 20,
      });
      materials.push(shrineMat);
      archMaterials.push(shrineMat);
      const shrineMesh = new THREE.Mesh(shrineGeom, shrineMat);
      shrineMesh.castShadow = true;
      shrineMesh.receiveShadow = true;
      assignRenderLayers(shrineMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
      group.add(shrineMesh);

      // 3. Cascading Pixel Waterfall Ribbons + Plunge Foam Mist (1 InstancedMesh on LAYER_FX)
      const wfBoxGeom = new THREE.BoxGeometry(0.32, 0.42, 0.18);
      geometries.push(wfBoxGeom);
      const wfMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      materials.push(wfMat);
      const wfCount = 26;
      const wfInst = new THREE.InstancedMesh(wfBoxGeom, wfMat, wfCount);
      wfInst.frustumCulled = false;
      assignRenderLayers(wfInst, [LAYER_FX]);
      group.add(wfInst);

      const wfDummy = new THREE.Object3D();
      const wfColor = new THREE.Color();
      registerTick((_dt, elapsed) => {
        const baseIntensity = shrineIgnited ? 1.48 : 0.3;
        const pulseAmp = shrineIgnited ? 0.22 : 0.05;
        shrineLight.intensity = baseIntensity + Math.sin(elapsed * 2.4) * pulseAmp;
        if (shrineIgnited) {
          crystalFlameMesh.rotation.y = elapsed * 0.9;
          crystalFlameMesh.position.y = plinthY + 2.25 + Math.sin(elapsed * 2.6) * 0.09;
        }
        const dropHeight = ELEVATION_HEIGHT * 2 + 0.05;
        for (let i = 0; i < wfCount; i += 1) {
          if (i < 16) {
            // Vertical falling cascade strips across x = 23..25, z = 7.06
            const col = i % 4;
            const t = ((elapsed * 1.85 + Math.floor(i / 4) * 0.25 + col * 0.11) % 1);
            const wx = 23.22 + col * 0.52;
            const wy = dropHeight * (1 - t) - 0.12;
            wfDummy.position.set(wx, wy, 7.06 + t * 0.22);
            wfDummy.scale.set(1.25, 1.35, 0.9);
            wfColor.set(i % 2 === 0 ? PALETTE.waterFoam : PALETTE.waterShallow);
          } else {
            // Boiling plunge foam puffs at base (x = 23..25, z = 7.2..8.3, y = -0.05)
            const k = i - 16;
            const t = ((elapsed * 1.4 + k * 0.1) % 1);
            const angle = (k / 10) * Math.PI * 2 + elapsed * 0.7;
            const rad = 0.35 + t * 1.1;
            wfDummy.position.set(24.0 + Math.cos(angle) * rad, -0.04 + Math.sin(t * Math.PI) * 0.18, 7.75 + Math.sin(angle) * rad * 0.55);
            wfDummy.scale.setScalar((0.75 + (1 - t) * 0.95));
            wfColor.set(PALETTE.waterFoam);
          }
          wfDummy.rotation.set(0, 0, 0);
          wfDummy.updateMatrix();
          wfInst.setMatrixAt(i, wfDummy.matrix);
          wfInst.setColorAt(i, wfColor);
        }
        wfInst.instanceMatrix.needsUpdate = true;
        if (wfInst.instanceColor) wfInst.instanceColor.needsUpdate = true;
      });
    },
  );
}

export function buildCavernScene(
  zone: ZoneState,
  bundle: SeasonalTextureBundle,
  sharedUniforms: SharedLightingUniforms,
  _waterRenderer: WaterRenderer,
  floor = 1,
): OutdoorZoneSceneObjects {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const archMaterials: PixelToonMaterial[] = [];
  const pointLights: PointLightSource[] = [];
  const stratum = getCavernStratum(floor);

  const stratumPalette =
    stratum === 'cobalt_crystal'
      ? {
          floorTint: '#7f8ca4',
          wallTint: '#59657d',
          veinA: PALETTE.waterShallow,
          veinB: PALETTE.waterMid,
          moss: null,
        }
      : stratum === 'glimmer_heart'
        ? {
            floorTint: '#8e829c',
            wallTint: '#645976',
            veinA: PALETTE.sunflowerGold,
            veinB: PALETTE.waterShallow,
            moss: PALETTE.fireflyGlow,
          }
        : {
            floorTint: '#9c938a',
            wallTint: '#726a62',
            veinA: PALETTE.warmLantern,
            veinB: PALETTE.autumnOchre,
            moss: PALETTE.springForestDeep,
          };

  // 1. Stone Cavern Floor + Dark Bedrock Plinth
  const floorB = new GeometryBuilder();
  for (let ty = 0; ty < zone.height; ty += 1) {
    for (let tx = 0; tx < zone.width; tx += 1) {
      const uv = computeAtlasUVRect(
        TERRAIN_ATLAS_SPEC,
        TERRAIN_SLOTS.stone,
        (tx & 1) * 16,
        (ty & 1) * 16,
        16,
        16,
      );
      floorB.addQuad(
        v3(tx, 0, ty),
        v3(tx + 1, 0, ty),
        v3(tx + 1, 0, ty + 1),
        v3(tx, 0, ty + 1),
        v3(0, 1, 0),
        uv.u0,
        uv.v0,
        uv.u1,
        uv.v1,
        stratumPalette.floorTint,
      );
    }
  }
  floorB.addTiledBox(
    zone.width * 0.5,
    -0.42,
    zone.height * 0.5,
    zone.width + 0.4,
    0.82,
    zone.height + 0.4,
    TERRAIN_ATLAS_SPEC,
    TERRAIN_SLOTS.cliff,
    '#1f1c28',
  );
  const floorGeom = floorB.build();
  geometries.push(floorGeom);
  const floorMat = makeToonMaterial(sharedUniforms, bundle.terrainAtlas, TERRAIN_ATLAS_SPEC, {
    outlineObjectId: 1,
    receiveShadow: true,
  });
  materials.push(floorMat);
  const floorMesh = new THREE.Mesh(floorGeom, floorMat);
  floorMesh.name = 'cavern_floor';
  floorMesh.receiveShadow = true;
  assignRenderLayers(floorMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  group.add(floorMesh);

  // 2. Carved Subterranean Walls (Backdrop North & West with occlusionCutout; Cutaway South & East)
  const wallB = new GeometryBuilder();
  const cutawayB = new GeometryBuilder();
  const emissiveB = new GeometryBuilder();
  const wallH = 2.35;
  const cutH = 0.52;

  for (let x = 0; x < zone.width; x += 1) {
    const hVar = ((x * 7) % 3) * 0.14;
    wallB.addTiledBox(
      x + 0.5,
      (wallH + hVar) * 0.5,
      0.5,
      1.0,
      wallH + hVar,
      0.96,
      ARCH_ATLAS_SPEC,
      ARCH_SLOTS.dressedStone,
      stratumPalette.wallTint,
    );
    if (x >= 2 && x <= zone.width - 3 && x % 3 === 0) {
      const veinColor = x % 2 === 0 ? stratumPalette.veinA : stratumPalette.veinB;
      wallB.addTiledBox(x + 0.5, 1.15, 0.98, 0.36, 0.24, 0.14, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, veinColor);
      emissiveB.addTiledBox(x + 0.5, 1.18, 1.04, 0.22, 0.16, 0.08, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, veinColor);
    }
    if (stratumPalette.moss && x >= 1 && x <= zone.width - 2 && x % 4 === 1) {
      wallB.addTiledBox(x + 0.5, 1.85, 0.98, 0.52, 0.22, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, stratumPalette.moss);
    }
  }
  for (let y = 1; y < zone.height; y += 1) {
    const hVar = ((y * 5) % 3) * 0.14;
    wallB.addTiledBox(
      0.5,
      (wallH + hVar) * 0.5,
      y + 0.5,
      0.96,
      wallH + hVar,
      1.0,
      ARCH_ATLAS_SPEC,
      ARCH_SLOTS.dressedStone,
      stratumPalette.wallTint,
    );
    if (y >= 2 && y <= zone.height - 3 && y % 3 === 1) {
      const veinColor = y % 2 === 0 ? stratumPalette.veinA : stratumPalette.veinB;
      wallB.addTiledBox(0.98, 1.05, y + 0.5, 0.14, 0.24, 0.36, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, veinColor);
      emissiveB.addTiledBox(1.04, 1.08, y + 0.5, 0.08, 0.16, 0.22, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, veinColor);
    }
  }

  cutawayB.addTiledBox(
    zone.width - 0.5,
    cutH * 0.5,
    zone.height * 0.5 + 0.5,
    0.94,
    cutH,
    zone.height - 1,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.dressedStone,
    stratumPalette.wallTint,
  );
  cutawayB.addTiledBox(
    zone.width * 0.5,
    cutH * 0.5,
    zone.height - 0.5,
    zone.width - 1.9,
    cutH,
    0.94,
    ARCH_ATLAS_SPEC,
    ARCH_SLOTS.dressedStone,
    stratumPalette.wallTint,
  );

  const wallGeom = wallB.build();
  const cutawayGeom = cutawayB.build();
  geometries.push(wallGeom, cutawayGeom);

  const wallMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 10,
    occlusionCutout: true,
    occlusionRadius: 0.11,
    occlusionInnerRadius: 0.055,
  });
  const cutawayMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 11,
    occlusionCutout: false,
  });
  materials.push(wallMat, cutawayMat);
  archMaterials.push(wallMat, cutawayMat);

  const wallMesh = new THREE.Mesh(wallGeom, wallMat);
  wallMesh.name = 'cavern_backdrop_walls';
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  assignRenderLayers(wallMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);

  const cutawayMesh = new THREE.Mesh(cutawayGeom, cutawayMat);
  cutawayMesh.name = 'cavern_cutaway_walls';
  cutawayMesh.castShadow = true;
  cutawayMesh.receiveShadow = true;
  assignRenderLayers(cutawayMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  group.add(wallMesh, cutawayMesh);

  // 3. Static Cavern Landmarks: Ladder Up, Elevator Post, and Glowing Lantern Pillars
  const propsB = new GeometryBuilder();

  const ladderUpProp = zone.props.find((p) => p.kind === 'cavern_ladder_up');
  const luX = ladderUpProp ? ladderUpProp.x + 0.5 : 8.5;
  const luZ = ladderUpProp ? ladderUpProp.y + 0.5 : 15.5;
  propsB.addTiledBox(luX, 0.06, luZ, 0.9, 0.12, 0.9, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, '#4b4e5a');
  propsB.addTiledBox(luX - 0.26, 1.0, luZ, 0.12, 1.95, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  propsB.addTiledBox(luX + 0.26, 1.0, luZ, 0.12, 1.95, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  for (let r = 0; r < 5; r += 1) {
    propsB.addTiledBox(luX, 0.32 + r * 0.36, luZ, 0.44, 0.09, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
  }

  const elevProp = zone.props.find((p) => p.kind === 'cavern_elevator');
  const elX = elevProp ? elevProp.x + 0.5 : 10.5;
  const elZ = elevProp ? elevProp.y + 0.5 : 15.5;
  propsB.addTiledBox(elX, 0.1, elZ, 0.96, 0.2, 0.96, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, '#545863');
  propsB.addTiledBox(elX - 0.34, 0.95, elZ - 0.2, 0.16, 1.7, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  propsB.addTiledBox(elX + 0.34, 0.95, elZ - 0.2, 0.16, 1.7, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  propsB.addTiledBox(elX, 1.78, elZ - 0.2, 0.94, 0.2, 0.24, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, '#4a5264');
  propsB.addHexPrism(elX, 1.88, 2.1, elZ - 0.2, 0.22, 0.22, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, PALETTE.sunflowerGold, {
    capTop: true,
  });
  propsB.addTiledBox(elX, 0.92, elZ + 0.14, 0.58, 0.38, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  emissiveB.addTiledBox(elX, 1.48, elZ - 0.06, 0.2, 0.2, 0.14, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.waterShallow);

  const lanternLights: PointLightSource[] = [];
  const lanternProps = zone.props.filter((p) => p.kind === 'cavern_lantern_pillar');
  for (const lp of lanternProps) {
    const px = lp.x + 0.5;
    const pz = lp.y + 0.5;
    propsB.addHexPrism(px, 0, 0.26, pz, 0.42, 0.34, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, '#525663', {
      capTop: true,
    });
    propsB.addTiledBox(px, 0.85, pz, 0.34, 1.18, 0.34, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, '#666b78');
    propsB.addTiledBox(px, 1.56, pz, 0.42, 0.14, 0.42, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, '#414654');
    propsB.addTiledBox(px, 1.98, pz, 0.38, 0.12, 0.38, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, '#414654');
    emissiveB.addTiledBox(px, 1.78, pz, 0.26, 0.3, 0.26, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.warmLantern);

    const light: PointLightSource = {
      id: lp.id,
      position: new THREE.Vector3(px, 1.82, pz),
      color: PALETTE.warmLantern,
      radius: 8.5,
      intensity: 1.25,
      emissiveScaled: false,
    };
    pointLights.push(light);
    lanternLights.push(light);
  }

  const propsGeom = propsB.build();
  const emissiveGeom = emissiveB.build();
  geometries.push(propsGeom, emissiveGeom);

  const propsMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 20,
  });
  const emissiveMat = makeToonMaterial(sharedUniforms, bundle.emissiveAtlas, EMISSIVE_ATLAS_SPEC, {
    outlineObjectId: 35,
    emissive: PALETTE.warmLantern,
    emissiveIntensity: 1.45,
    emissiveNightScaled: false,
  });
  materials.push(propsMat, emissiveMat);
  archMaterials.push(propsMat);

  const propsMesh = new THREE.Mesh(propsGeom, propsMat);
  propsMesh.name = 'cavern_props';
  propsMesh.castShadow = true;
  propsMesh.receiveShadow = true;
  assignRenderLayers(propsMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);

  const emissiveMesh = new THREE.Mesh(emissiveGeom, emissiveMat);
  emissiveMesh.name = 'cavern_emissive';
  assignRenderLayers(emissiveMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
  group.add(propsMesh, emissiveMesh);

  // 4. Dynamic Descent Ladder (revealed when mining floor rocks)
  const ladderDownB = new GeometryBuilder();
  ladderDownB.addTiledBox(0, 0.03, 0, 0.86, 0.06, 0.86, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, '#16131f');
  ladderDownB.addTiledBox(-0.24, 0.26, 0, 0.1, 0.56, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  ladderDownB.addTiledBox(0.24, 0.26, 0, 0.1, 0.56, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
  ladderDownB.addTiledBox(0, 0.16, 0, 0.42, 0.08, 0.09, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
  ladderDownB.addTiledBox(0, 0.36, 0, 0.42, 0.08, 0.09, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
  const ladderDownGeom = ladderDownB.build();
  geometries.push(ladderDownGeom);
  const ladderDownMat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
    outlineObjectId: 24,
  });
  materials.push(ladderDownMat);
  archMaterials.push(ladderDownMat);
  const ladderDownMesh = new THREE.Mesh(ladderDownGeom, ladderDownMat);
  ladderDownMesh.name = 'cavern_ladder_down';
  ladderDownMesh.visible = false;
  ladderDownMesh.castShadow = true;
  ladderDownMesh.receiveShadow = true;
  assignRenderLayers(ladderDownMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);

  const ladderGlintB = new GeometryBuilder();
  ladderGlintB.addTiledBox(0.24, 0.58, 0, 0.14, 0.14, 0.14, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.sunflowerGold);
  const ladderGlintGeom = ladderGlintB.build();
  geometries.push(ladderGlintGeom);
  const ladderGlintMat = makeToonMaterial(sharedUniforms, bundle.emissiveAtlas, EMISSIVE_ATLAS_SPEC, {
    outlineObjectId: 39,
    emissive: PALETTE.warmLantern,
    emissiveIntensity: 1.55,
    emissiveNightScaled: false,
  });
  materials.push(ladderGlintMat);
  const ladderGlintMesh = new THREE.Mesh(ladderGlintGeom, ladderGlintMat);
  ladderGlintMesh.visible = false;
  assignRenderLayers(ladderGlintMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
  group.add(ladderDownMesh, ladderGlintMesh);

  // 5. Pooled Cavern Rock, Ore, Geode & Glimmer Crystal Nodes
  const pooledCapacity = 32;
  const pooledBuckets = createRockAndOrePools({
    group,
    geometries,
    materials,
    archMaterials,
    sharedUniforms,
    bundle,
    capacity: pooledCapacity,
    includeCavernOres: true,
  });

  const dummy = new THREE.Object3D();
  const syncObstacles = (targetZone: ZoneState): boolean => {
    if (targetZone.id !== zone.id) return false;
    let changed = syncPooledObstacleBuckets(pooledBuckets, targetZone, pooledCapacity, dummy);

    const ladderDownProp = targetZone.props.find((p) => p.kind === 'cavern_ladder_down');
    if (ladderDownProp) {
      const targetX = ladderDownProp.x + 0.5;
      const targetZ = ladderDownProp.y + 0.5;
      if (
        !ladderDownMesh.visible ||
        Math.abs(ladderDownMesh.position.x - targetX) > 0.01 ||
        Math.abs(ladderDownMesh.position.z - targetZ) > 0.01
      ) {
        ladderDownMesh.position.set(targetX, 0, targetZ);
        ladderGlintMesh.position.set(targetX, 0, targetZ);
        ladderDownMesh.visible = true;
        ladderGlintMesh.visible = true;
        changed = true;
      }
    } else if (ladderDownMesh.visible) {
      ladderDownMesh.visible = false;
      ladderGlintMesh.visible = false;
      changed = true;
    }

    return changed;
  };

  syncObstacles(zone);

  const { group: hoverReticle, material: hoverReticleMaterial } = createHoverReticle();
  group.add(hoverReticle);

  return {
    zoneId: 'cavern',
    group,
    terrainMaterial: floorMat,
    archMaterials,
    foliageMaterials: [],
    pointLights,
    hoverReticle,
    hoverReticleMaterial,
    chimneyOrigin: new THREE.Vector3(0, -10, 0),
    chimneyOrigins: [],
    waterMeshes: [],
    applySeasonBundle(nextBundle: SeasonalTextureBundle) {
      floorMat.setMap(nextBundle.terrainAtlas, [TERRAIN_ATLAS_SPEC.width, TERRAIN_ATLAS_SPEC.height]);
      for (const m of archMaterials) {
        m.setMap(nextBundle.archAtlas, [ARCH_ATLAS_SPEC.width, ARCH_ATLAS_SPEC.height]);
      }
    },
    syncObstacles,
    syncForage() {},
    triggerTreeHit() {},
    triggerTreeFell() {},
    update(_dt: number, elapsedSeconds: number) {
      for (let i = 0; i < lanternLights.length; i += 1) {
        lanternLights[i]!.intensity = 1.2 + Math.sin(elapsedSeconds * 4.5 + i * 1.4) * 0.1;
      }
    },
    updateObstacles() {},
    updateHoverReticle(targetZone, hovered, time) {
      updateTileHoverReticle(hoverReticle, hoverReticleMaterial, targetZone, hovered, time);
    },
    dispose() {
      for (const geom of geometries) {
        geom.dispose();
      }
      for (const mat of materials) {
        mat.dispose();
      }
      hoverReticleMaterial.dispose();
    },
  };
}

import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import { riverCenterX, riverHalfWidth } from '../content/zones/riverbank';
import { WATERFALL_POOL_CENTER_X, WATERFALL_POOL_CENTER_Z, WATERFALL_POOL_RADIUS } from '../content/zones/quarry';
import { ELEVATION_HEIGHT, PORCH_HEIGHT, findStairRunAt } from '../game/collision';
import { getTile } from '../sim/grid';
import { createRng, hashSeed } from '../sim/rng';
import type { ObstacleKind, TileGround, ZoneState } from '../sim/state';
import type { PointLightSource, SharedLightingUniforms } from './LightingController';
import {
  BASIN_DEEP_Y,
  BASIN_SHALLOW_Y,
  GeometryBuilder,
  type OutdoorZoneSceneObjects,
  VALLEY_SKIRT_MARGIN,
  type Vec3Tuple,
  addRoofRidgeSnowCap,
  buildForageClusterRenderer,
  buildZoneStairGeometry,
  clamp01,
  createHoverReticle,
  groundSlotFor,
  lerpRgbHex,
  makeToonMaterial,
  v3,
} from './MeshFactory';
import {
  ARCH_ATLAS_SPEC,
  ARCH_SLOTS,
  EMISSIVE_ATLAS_SPEC,
  EMISSIVE_SLOTS,
  FOLIAGE_ATLAS_SPEC,
  FOLIAGE_SLOTS,
  type SeasonalTextureBundle,
  TERRAIN_ATLAS_SPEC,
  TERRAIN_SLOTS,
  TEXELS_PER_TILE,
  computeAtlasUVRect,
} from './PixelTextures';
import { PixelToonMaterial } from './PixelToonMaterial';
import type { WaterRenderer } from './WaterRenderer';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE, LAYER_WATER, assignRenderLayers } from './layers';

interface TerrainSkirtCell {
  ground: TileGround;
  elevation: number;
  waterDepth?: number;
}

interface PlacedTree {
  x: number;
  y: number;
  z: number;
  scale: number;
  rot: number;
  tx?: number;
  ty?: number;
}

interface CommonShellOptions {
  getSkirtCell: (tx: number, ty: number) => TerrainSkirtCell | undefined;
  sampleBasinY: (wx: number, wz: number) => number;
  allowSkirtTree: (tx: number, ty: number, cell: TerrainSkirtCell) => boolean;
  waterFlowDirection: readonly [number, number];
  waterFlowSpeed: number;
  includeRocksAndHardwood?: boolean;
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

  // 1. Merged Terrain + 20-tile Valley Skirt + Cliffs + Stairs + Basins (1 draw call)
  const terrainBuilder = new GeometryBuilder();
  for (let ty = minGridY; ty < maxGridY; ty += 1) {
    for (let tx = minGridX; tx < maxGridX; tx += 1) {
      const cell = getCell(tx, ty);
      if (!cell) continue;

      if (isWaterTileInChannel(tx, cell)) {
        const uv = computeAtlasUVRect(
          TERRAIN_ATLAS_SPEC,
          TERRAIN_SLOTS.basin,
          (tx & 1) * 16,
          (ty & 1) * 16,
          16,
          16,
        );
        const n = v3(0, 1, 0);
        const uSpan = uv.u1 - uv.u0;
        const vSpan = uv.v1 - uv.v0;
        const inPlayable = tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height;
        const sub = inPlayable ? 4 : 2;
        const step = 1 / sub;
        const depthSpan = BASIN_SHALLOW_Y - BASIN_DEEP_Y;
        for (let sz = 0; sz < sub; sz += 1) {
          for (let sx = 0; sx < sub; sx += 1) {
            const x0 = tx + sx * step;
            const z0 = ty + sz * step;
            const x1 = x0 + step;
            const z1 = z0 + step;
            const y00 = options.sampleBasinY(x0, z0);
            const y10 = options.sampleBasinY(x1, z0);
            const y11 = options.sampleBasinY(x1, z1);
            const y01 = options.sampleBasinY(x0, z1);
            terrainBuilder.addShadedQuad(
              v3(x0, y00, z0),
              v3(x1, y10, z0),
              v3(x1, y11, z1),
              v3(x0, y01, z1),
              n,
              uv.u0 + sx * step * uSpan,
              uv.v0 + sz * step * vSpan,
              uv.u0 + (sx + 1) * step * uSpan,
              uv.v0 + (sz + 1) * step * vSpan,
              lerpRgbHex((BASIN_SHALLOW_Y - y00) / depthSpan),
              lerpRgbHex((BASIN_SHALLOW_Y - y10) / depthSpan),
              lerpRgbHex((BASIN_SHALLOW_Y - y11) / depthSpan),
              lerpRgbHex((BASIN_SHALLOW_Y - y01) / depthSpan),
            );
          }
        }
        continue;
      }

      if (tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height && buildZoneStairGeometry(terrainBuilder, zone, tx, ty)) {
        continue;
      }

      const yTop = cell.ground === 'water' && cell.elevation > 0
        ? cell.elevation * ELEVATION_HEIGHT - 0.56
        : cellY(tx, ty);
      const slot = cell.ground === 'water' ? TERRAIN_SLOTS.basin : groundSlotFor(cell.ground);
      const uv = computeAtlasUVRect(
        TERRAIN_ATLAS_SPEC,
        slot,
        (tx & 1) * 16,
        (ty & 1) * 16,
        16,
        16,
      );
      const tileTint = cell.ground === 'water' && cell.elevation > 0 ? lerpRgbHex(0.75) : 0xffffff;
      terrainBuilder.addQuad(
        v3(tx, yTop, ty),
        v3(tx + 1, yTop, ty),
        v3(tx + 1, yTop, ty + 1),
        v3(tx, yTop, ty + 1),
        v3(0, 1, 0),
        uv.u0,
        uv.v0,
        uv.u1,
        uv.v1,
        tileTint,
      );

      const cardinals: Array<{
        dx: number;
        dy: number;
        p0: Vec3Tuple;
        p1: Vec3Tuple;
        normal: Vec3Tuple;
      }> = [
        { dx: 0, dy: -1, p0: v3(tx + 1, yTop, ty), p1: v3(tx, yTop, ty), normal: v3(0, 0, -1) },
        { dx: 0, dy: 1, p0: v3(tx, yTop, ty + 1), p1: v3(tx + 1, yTop, ty + 1), normal: v3(0, 0, 1) },
        { dx: 1, dy: 0, p0: v3(tx + 1, yTop, ty + 1), p1: v3(tx + 1, yTop, ty), normal: v3(1, 0, 0) },
        { dx: -1, dy: 0, p0: v3(tx, yTop, ty), p1: v3(tx, yTop, ty + 1), normal: v3(-1, 0, 0) },
      ];

      for (const side of cardinals) {
        const nx = tx + side.dx;
        const ny = ty + side.dy;
        const neighbor = getCell(nx, ny);
        if (!neighbor) {
          const skirtUv = computeAtlasUVRect(TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.cliff, 0, 0, 16, 16);
          terrainBuilder.addQuad(
            side.p0,
            side.p1,
            v3(side.p1.x, -2.0, side.p1.z),
            v3(side.p0.x, -2.0, side.p0.z),
            side.normal,
            skirtUv.u0,
            skirtUv.v0,
            skirtUv.u1,
            skirtUv.v1,
          );
          continue;
        }

        if (
          nx >= 0 &&
          nx < zone.width &&
          ny >= 0 &&
          ny < zone.height &&
          findStairRunAt(zone, nx, ny) !== undefined &&
          side.dy === 1
        ) {
          continue;
        }

        const nY = neighbor.ground === 'water' && neighbor.elevation > 0
          ? neighbor.elevation * ELEVATION_HEIGHT - 0.56
          : cellY(nx, ny);
        if (yTop > nY + 0.01) {
          const drop = yTop - nY;
          const wallSlot = isWaterTileInChannel(nx, neighbor) || (neighbor.ground === 'water' && neighbor.elevation > 0)
            ? TERRAIN_SLOTS.basin
            : TERRAIN_SLOTS.cliff;
          const wallUv = computeAtlasUVRect(
            TERRAIN_ATLAS_SPEC,
            wallSlot,
            0,
            0,
            16,
            Math.max(2, Math.min(32, drop * TEXELS_PER_TILE)),
          );
          terrainBuilder.addQuad(
            side.p0,
            side.p1,
            v3(side.p1.x, nY, side.p1.z),
            v3(side.p0.x, nY, side.p0.z),
            side.normal,
            wallUv.u0,
            wallUv.v0,
            wallUv.u1,
            wallUv.v1,
          );
        }
      }
    }
  }

  const terrainGeom = terrainBuilder.build();
  geometries.push(terrainGeom);
  const terrainMat = makeToonMaterial(sharedUniforms, bundle.terrainAtlas, TERRAIN_ATLAS_SPEC, {
    outlineObjectId: 1,
    receiveShadow: true,
  });
  materials.push(terrainMat);
  const terrainMesh = new THREE.Mesh(terrainGeom, terrainMat);
  terrainMesh.castShadow = true;
  terrainMesh.receiveShadow = true;
  assignRenderLayers(terrainMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  group.add(terrainMesh);

  // 2. Zone Water Surfaces (LAYER_WATER)
  const waterMeshes: THREE.Mesh[] = [];
  const wb = new GeometryBuilder();
  let hasWaterQuads = false;
  for (let ty = minGridY; ty < maxGridY; ty += 1) {
    for (let tx = minGridX; tx < maxGridX; tx += 1) {
      const cell = getCell(tx, ty);
      if (!cell) continue;
      if (!isWaterTileInChannel(tx, cell) && !(cell.ground === 'water' && cell.elevation > 0)) {
        continue;
      }
      hasWaterQuads = true;
      const waterY = cell.elevation > 0 ? cell.elevation * ELEVATION_HEIGHT - 0.08 : -0.1;
      const inPlayable = tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height;
      const sub = inPlayable ? 2 : 1;
      const step = 1 / sub;
      for (let sz = 0; sz < sub; sz += 1) {
        for (let sx = 0; sx < sub; sx += 1) {
          const x0 = tx + sx * step;
          const z0 = ty + sz * step;
          const x1 = x0 + step;
          const z1 = z0 + step;
          wb.addQuad(
            v3(x0, waterY, z0),
            v3(x1, waterY, z0),
            v3(x1, waterY, z1),
            v3(x0, waterY, z1),
            v3(0, 1, 0),
            0,
            0,
            1,
            1,
          );
        }
      }
    }
  }
  if (hasWaterQuads) {
    const waterGeom = wb.build();
    geometries.push(waterGeom);
    const waterMat = waterRenderer.createMaterial({
      flowDirection: options.waterFlowDirection,
      flowSpeed: options.waterFlowSpeed,
      foamDepth: 0.19,
      midDepth: 0.48,
      deepDepth: 0.92,
    });
    materials.push(waterMat);
    const waterMesh = new THREE.Mesh(waterGeom, waterMat);
    assignRenderLayers(waterMesh, [LAYER_WATER]);
    group.add(waterMesh);
    waterMeshes.push(waterMesh);
  }

  // 3. Handcrafted Zone Buildings / Landmarks + Winter Snow Cap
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

  // 5. Layered Trees (Pines, Broadleaf, Seasonal Accent) + Skirt Groves
  const pineTrees: PlacedTree[] = [];
  const leafTrees: PlacedTree[] = [];
  const accentTrees: PlacedTree[] = [];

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
          const entry: PlacedTree = { x: wx, y: wy, z: wz, scale, rot, tx, ty };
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
      const cell = getCell(tx, ty);
      if (!cell || !options.allowSkirtTree(tx, ty, cell)) continue;
      const skirtRng = createRng(hashSeed(tx, ty, zone.id.charCodeAt(0), 0x534b5452));
      if (skirtRng.next() > 0.42) continue;
      const scale = 0.88 + skirtRng.next() * 0.34;
      const rot = skirtRng.next() * Math.PI * 2;
      const wx = tx + 0.5 + (skirtRng.next() - 0.5) * 0.24;
      const wz = ty + 0.5 + (skirtRng.next() - 0.5) * 0.24;
      const wy = cell.elevation * ELEVATION_HEIGHT;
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
    const trunkB = new GeometryBuilder();
    trunkB.addOctagonPrism(0, 0, 0.35, 0, 0.34, 0.24, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
    trunkB.addOctagonPrism(0, 0.35, 1.55, 0, 0.24, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
    const trunkGeom = trunkB.build();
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
    trees: PlacedTree[],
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

  let pineInst: THREE.InstancedMesh | null = null;
  if (pineTrees.length > 0) {
    const pb = new GeometryBuilder();
    pb.addOctagonPrism(0, 1.05, 1.85, 0, 1.02, 0.42, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, 0xffffff, {
      capTop: true,
      capBottom: true,
      windBaseY: 1.05,
    });
    pb.addOctagonPrism(0, 1.65, 2.5, 0, 0.82, 0.3, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, 0xffffff, {
      capTop: true,
      capBottom: true,
      windBaseY: 1.05,
    });
    pb.addOctagonPrism(0, 2.25, 3.1, 0, 0.54, 0.14, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, 0xffffff, {
      capTop: true,
      capBottom: true,
      windBaseY: 1.05,
    });
    pineInst = buildCanopyGroup(pineTrees, pb.build(), 108);
  }

  const buildBroadleafGeometry = (slot: (typeof FOLIAGE_SLOTS)['leafCanopy' | 'accentCanopy']): THREE.BufferGeometry => {
    const b = new GeometryBuilder();
    b.addVoxelPuff(0, 2.25, 0, 0.95, 0.68, FOLIAGE_ATLAS_SPEC, slot, 0xffffff, 1.2);
    b.addVoxelPuff(-0.48, 2.05, 0.25, 0.56, 0.44, FOLIAGE_ATLAS_SPEC, slot, 0xf6f6f6, 1.2);
    b.addVoxelPuff(0.46, 2.1, -0.22, 0.54, 0.42, FOLIAGE_ATLAS_SPEC, slot, 0xfcfcfc, 1.2);
    b.addVoxelPuff(0.08, 2.8, 0.05, 0.58, 0.44, FOLIAGE_ATLAS_SPEC, slot, 0xffffff, 1.2);
    return b.build();
  };

  const leafInst =
    leafTrees.length > 0
      ? buildCanopyGroup(leafTrees, buildBroadleafGeometry(FOLIAGE_SLOTS.leafCanopy), 145)
      : null;
  const accentInst =
    accentTrees.length > 0
      ? buildCanopyGroup(accentTrees, buildBroadleafGeometry(FOLIAGE_SLOTS.accentCanopy), 175)
      : null;

  // 6. Clutter: Grass Tufts, Wildflowers, Shoreline Reeds & Lily Pads (castShadow = false!)
  const grassPositions: PlacedTree[] = [];
  const flowerPositions: PlacedTree[] = [];
  for (const prop of zone.props) {
    if (prop.kind !== 'flower_cluster') continue;
    for (let py = prop.y; py < prop.y + prop.height; py += 1) {
      for (let px = prop.x; px < prop.x + prop.width; px += 1) {
        const elevY = (getTile(zone, px, py)?.elevation ?? 0) * ELEVATION_HEIGHT;
        flowerPositions.push({ x: px + 0.32, y: elevY, z: py + 0.38, scale: 1.05, rot: 0.2 });
        flowerPositions.push({ x: px + 0.72, y: elevY, z: py + 0.68, scale: 0.92, rot: 1.4 });
      }
    }
  }

  const scatterRng = createRng(hashSeed(zone.id.charCodeAt(0), 0x67726173));
  for (let ty = 1; ty < zone.height - 1; ty += 1) {
    for (let tx = 1; tx < zone.width - 1; tx += 1) {
      const tile = getTile(zone, tx, ty);
      if (!tile || tile.ground !== 'grass' || tile.obstacle || tile.placeable) continue;
      const blocked = zone.props.some(
        (p) => !p.walkable && tx >= p.x && tx < p.x + p.width && ty >= p.y && ty < p.y + p.height,
      );
      if (blocked) continue;
      const elevY = tile.elevation * ELEVATION_HEIGHT;
      const roll = scatterRng.next();
      if (roll < 0.48) {
        grassPositions.push({
          x: tx + 0.2 + scatterRng.next() * 0.6,
          y: elevY,
          z: ty + 0.2 + scatterRng.next() * 0.6,
          scale: 0.76 + scatterRng.next() * 0.42,
          rot: scatterRng.next() * Math.PI,
        });
      }
      if (scatterRng.next() < 0.08) {
        flowerPositions.push({
          x: tx + 0.25 + scatterRng.next() * 0.5,
          y: elevY,
          z: ty + 0.25 + scatterRng.next() * 0.5,
          scale: 0.8 + scatterRng.next() * 0.28,
          rot: scatterRng.next() * Math.PI,
        });
      }
    }
  }
  for (let ty = -8; ty < zone.height + 8; ty += 1) {
    for (let tx = -8; tx < zone.width + 8; tx += 1) {
      if (tx >= 0 && tx < zone.width && ty >= 0 && ty < zone.height) continue;
      const cell = getCell(tx, ty);
      if (!cell || cell.ground !== 'grass') continue;
      if (scatterRng.next() < 0.26) {
        grassPositions.push({
          x: tx + 0.25 + scatterRng.next() * 0.5,
          y: cell.elevation * ELEVATION_HEIGHT,
          z: ty + 0.25 + scatterRng.next() * 0.5,
          scale: 0.8 + scatterRng.next() * 0.35,
          rot: scatterRng.next() * Math.PI,
        });
      }
    }
  }

  if (grassPositions.length > 0) {
    const gb = new GeometryBuilder();
    const guv = computeAtlasUVRect(FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.grassTuft, 0, 0, 16, 16);
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI + 0.25;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      gb.addQuad(
        v3(-ca * 0.075, 0, -sa * 0.075),
        v3(ca * 0.075, 0, sa * 0.075),
        v3(ca * 0.115, 0.32, sa * 0.115),
        v3(ca * 0.065, 0.32, sa * 0.065),
        v3(-sa, 0.35, ca),
        guv.u0,
        guv.v1,
        guv.u1,
        guv.v0,
        0xffffff,
        0,
        0,
        1,
        1,
      );
    }
    const gGeom = gb.build();
    geometries.push(gGeom);
    const gMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
      side: THREE.DoubleSide,
      windAmp: 0.05,
      windFreq: 2.4,
      useWindAttribute: true,
    });
    materials.push(gMat);
    foliageMaterials.push(gMat);
    const gInst = new THREE.InstancedMesh(gGeom, gMat, grassPositions.length);
    gInst.name = 'clutter_grass';
    gInst.castShadow = false;
    gInst.receiveShadow = true;
    assignRenderLayers(gInst, [LAYER_OPAQUE]);
    grassPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      gInst.setMatrixAt(idx, dummy.matrix);
    });
    gInst.instanceMatrix.needsUpdate = true;
    group.add(gInst);
  }

  if (flowerPositions.length > 0) {
    const flB = new GeometryBuilder();
    flB.addTiledBox(-0.08, 0.06, 0, 0.08, 0.12, 0.08, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.grassTuft, 0xffffff, {
      windBaseY: 0,
    });
    flB.addTiledBox(0.08, 0.08, 0.05, 0.08, 0.16, 0.08, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.grassTuft, 0xffffff, {
      windBaseY: 0,
    });
    flB.addTiledBox(-0.08, 0.16, 0, 0.16, 0.1, 0.16, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.wildflower, 0xffffff, {
      windBaseY: 0,
    });
    flB.addTiledBox(0.08, 0.2, 0.05, 0.16, 0.1, 0.16, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.wildflower, 0xffffff, {
      windBaseY: 0,
    });
    const flGeom = flB.build();
    geometries.push(flGeom);
    const flMat = makeToonMaterial(sharedUniforms, bundle.foliageAtlas, FOLIAGE_ATLAS_SPEC, {
      windAmp: 0.04,
      windFreq: 2.7,
      useWindAttribute: true,
    });
    materials.push(flMat);
    foliageMaterials.push(flMat);
    const flInst = new THREE.InstancedMesh(flGeom, flMat, flowerPositions.length);
    flInst.name = 'clutter_flower';
    flInst.castShadow = false;
    flInst.receiveShadow = true;
    assignRenderLayers(flInst, [LAYER_OPAQUE]);
    flowerPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      flInst.setMatrixAt(idx, dummy.matrix);
    });
    flInst.instanceMatrix.needsUpdate = true;
    group.add(flInst);
  }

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
      dummy.position.set(p.x, p.y, p.z);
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
    lb.addOctagonPrism(0, 0, 0.03, 0, 0.28, 0.28, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.leafCanopy, 0xffffff, {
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
  interface PooledNodeBucket {
    kind: ObstacleKind;
    mesh: THREE.InstancedMesh;
    lastSignature: string;
  }
  const pooledBuckets: PooledNodeBucket[] = [];

  if (options.includeRocksAndHardwood) {
    const makeRockPool = (
      kind: ObstacleKind,
      baseColor: string,
      veinColor: string | null,
      scale: number,
      outlineId: number,
    ) => {
      const b = new GeometryBuilder();
      b.addOctagonPrism(0, 0, 0.32 * scale, 0, 0.38 * scale, 0.27 * scale, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, baseColor, {
        capTop: true,
      });
      b.addOctagonPrism(0.16 * scale, 0, 0.2 * scale, 0.12 * scale, 0.2 * scale, 0.13 * scale, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, baseColor, {
        capTop: true,
      });
      if (veinColor) {
        b.addTiledBox(-0.12 * scale, 0.24 * scale, 0.14 * scale, 0.16 * scale, 0.16 * scale, 0.16 * scale, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, veinColor);
        b.addTiledBox(0.12 * scale, 0.3 * scale, -0.1 * scale, 0.14 * scale, 0.14 * scale, 0.14 * scale, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, veinColor);
      }
      const geom = b.build();
      geometries.push(geom);
      const mat = makeToonMaterial(sharedUniforms, bundle.archAtlas, ARCH_ATLAS_SPEC, {
        outlineObjectId: outlineId,
        instanceIdStride: 1,
      });
      materials.push(mat);
      archMaterials.push(mat);
      const inst = new THREE.InstancedMesh(geom, mat, pooledNodeCapacity);
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.frustumCulled = false;
      assignRenderLayers(inst, [LAYER_OPAQUE, LAYER_OUTLINE]);
      group.add(inst);
      pooledBuckets.push({ kind, mesh: inst, lastSignature: '' });
    };

    makeRockPool('stone', '#ffffff', null, 1.0, 230);
    makeRockPool('coal_rock', '#4a4e59', '#252830', 1.05, 231);
    makeRockPool('copper_ore', '#b8b8be', PALETTE.hearthOrange, 1.1, 232);
    makeRockPool('gold_ore', '#b8b8be', PALETTE.sunflowerGold, 1.15, 233);

    // Tall Hardwood Pines (1 trunk + 1 crown pool)
    const hwB = new GeometryBuilder();
    hwB.addOctagonPrism(0, 0, 1.85, 0, 0.38, 0.2, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark, '#8c563a');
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
    hwCrownB.addOctagonPrism(0, 1.35, 2.35, 0, 1.15, 0.45, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, '#82b66c', {
      capTop: true,
      capBottom: true,
      windBaseY: 1.3,
    });
    hwCrownB.addOctagonPrism(0, 2.05, 3.05, 0, 0.9, 0.3, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, '#92c478', {
      capTop: true,
      capBottom: true,
      windBaseY: 1.3,
    });
    hwCrownB.addOctagonPrism(0, 2.75, 3.65, 0, 0.56, 0.14, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.pineNeedles, '#a2d288', {
      capTop: true,
      capBottom: true,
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
  const registerTrees = (trees: PlacedTree[], offset: number, canopyMesh: THREE.InstancedMesh | null) => {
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

    for (const bucket of pooledBuckets) {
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
      const count = Math.min(coords.length, pooledNodeCapacity);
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
  };

  // 8. Pooled Forageable Cluster Renderer
  const forageRenderer = buildForageClusterRenderer(sharedUniforms, 16);
  forageRenderer.sync(zone);
  group.add(forageRenderer.mesh);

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
      if (!hovered) {
        hoverReticle.visible = false;
        return;
      }
      const tile = getTile(targetZone, hovered.x, hovered.y);
      if (!tile) {
        hoverReticle.visible = false;
        return;
      }
      const baseY =
        tile.ground === 'water'
          ? -0.06
          : tile.ground === 'wood' && tile.elevation === 0
            ? PORCH_HEIGHT
            : tile.elevation * ELEVATION_HEIGHT;
      const pulse = 1 + Math.sin(time * 5.0) * 0.03;
      hoverReticle.visible = true;
      hoverReticle.position.set(hovered.x + 0.5, baseY + 0.04, hovered.y + 0.5);
      hoverReticle.scale.set(pulse, 1, pulse);
      hoverReticleMaterial.color.set(hovered.inRange ? PALETTE.springGrassLight : PALETTE.creamPlaster);
      hoverReticleMaterial.opacity = hovered.inRange ? 0.92 : 0.45;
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
    wallColor?: string;
    roofTint?: string;
    doorSide?: 'south' | 'east';
    windowsSouth?: number;
  },
): void {
  const { cx, cz, width, depth, wallHeight, ridgeHeight } = cfg;
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const wallTint = cfg.wallColor ?? '#ffffff';
  const roofColor = cfg.roofTint ?? '#ffffff';
  const baseH = 0.3125;
  const wallTopY = baseH + wallHeight;

  // Stone plinth foundation
  bodyB.addTiledBox(cx, baseH * 0.5, cz, width + 0.125, baseH, depth + 0.125, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
  // Half-timber plaster walls
  bodyB.addTiledBox(cx, baseH + wallHeight * 0.5, cz, width, wallHeight, depth, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, wallTint);
  // Gables
  bodyB.addGableTriangle(cx + hw, wallTopY, wallTopY + ridgeHeight, cz - hd, cz + hd, 1, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, wallTint);
  bodyB.addGableTriangle(cx - hw, wallTopY, wallTopY + ridgeHeight, cz - hd, cz + hd, -1, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, wallTint);
  // Front door + stoop
  bodyB.addTiledBox(cx, baseH + 0.72, cz + hd + 0.05, 0.85, 1.44, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.timberDoor);
  bodyB.addTiledBox(cx, 0.1, cz + hd + 0.28, 1.35, 0.2, 0.44, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);

  // Sloped roof planes
  const overhangX = 0.35;
  const overhangZ = 0.42;
  const x0 = cx - hw - overhangX;
  const x1 = cx + hw + overhangX;
  const rSlope = Math.hypot(hd + overhangZ, ridgeHeight + 0.12);
  const addSlope = (zEdge: number, signZ: number) => {
    const ny = (hd + overhangZ) / rSlope;
    const nz = signZ * ((ridgeHeight + 0.12) / rSlope);
    const axisV = v3(0, -(ridgeHeight + 0.12) / rSlope, (zEdge - cz) / rSlope);
    roofB.addTiledFace(
      v3(x0, wallTopY + ridgeHeight + 0.06, cz),
      v3(1, 0, 0),
      axisV,
      x1 - x0,
      rSlope,
      v3(0, ny, nz),
      ARCH_ATLAS_SPEC,
      ARCH_SLOTS.roofTerracotta,
      roofColor,
    );
  };
  addSlope(cz - hd - overhangZ, -1);
  addSlope(cz + hd + overhangZ, 1);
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

  // Glowing front & side windows + window boxes
  const winCount = cfg.windowsSouth ?? 2;
  if (winCount >= 2) {
    for (const wx of [cx - hw * 0.58, cx + hw * 0.58]) {
      winB.addTiledBox(wx, baseH + 0.96, cz + hd + 0.03, 0.72, 0.68, 0.1, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.windowPane);
      fbB.addTiledBox(wx, baseH + 0.48, cz + hd + 0.12, 0.82, 0.26, 0.22, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.flowerBox);
    }
  } else {
    winB.addTiledBox(cx - hw * 0.55, baseH + 0.96, cz + hd + 0.03, 0.72, 0.68, 0.1, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.windowPane);
    fbB.addTiledBox(cx - hw * 0.55, baseH + 0.48, cz + hd + 0.12, 0.82, 0.26, 0.22, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.flowerBox);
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
        return Math.hypot(dxOut, dzOut) <= 18;
      },
    },
    ({ group, geometries, materials, archMaterials, foliageMaterials, waterMeshes, pointLights, chimneyOrigins, snowBuilder, registerTick, registerStageSwitch }) => {
      const bodyB = new GeometryBuilder();
      const roofB = new GeometryBuilder();
      const winB = new GeometryBuilder();
      const propsB = new GeometryBuilder();
      const fbB = new GeometryBuilder();

      // 1. Mina's Seed & General Store (x: 7..12, y: 3..6 -> center x=10, z=5)
      addPitchedBuilding(bodyB, roofB, winB, snowBuilder, fbB, {
        cx: 10.0,
        cz: 5.0,
        width: 5.5,
        depth: 3.5,
        wallHeight: 1.85,
        ridgeHeight: 1.55,
        roofTint: '#d87058',
        windowsSouth: 2,
      });
      // Striped Sage-Cream Fabric Awning & wooden seed crates
      for (let i = 0; i < 6; i += 1) {
        const ax = 7.75 + i * 0.9;
        const stripeCol = i % 2 === 0 ? PALETTE.springGrassMid : PALETTE.creamPlaster;
        roofB.addTiledBox(ax, 1.98, 7.22, 0.9, 0.16, 1.05, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, stripeCol);
      }
      snowBuilder.addTiledBox(10.0, 2.1, 7.22, 5.4, 0.1, 1.0, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);
      for (const [cx, cz, col] of [
        [8.0, 7.25, PALETTE.sunflowerGold],
        [8.65, 7.25, PALETTE.blossomPink],
        [11.35, 7.25, PALETTE.springGrassLight],
        [12.0, 7.25, PALETTE.autumnOchre],
      ] as const) {
        propsB.addTiledBox(cx, 0.25, cz, 0.56, 0.5, 0.56, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
        propsB.addTiledBox(cx, 0.52, cz, 0.44, 0.12, 0.44, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, col);
      }
      pointLights.push({
        id: 'mina_store_glow',
        position: new THREE.Vector3(10.0, 1.65, 7.25),
        color: PALETTE.warmLantern,
        radius: 7.0,
        intensity: 1.05,
        emissiveScaled: true,
      });

      // 2. Bram's Smithy (x: 20..25, y: 3..6 -> center x=22.5, z=5) + Forge Hearth & Anvil
      addPitchedBuilding(bodyB, roofB, winB, snowBuilder, fbB, {
        cx: 22.5,
        cz: 5.0,
        width: 4.75,
        depth: 3.5,
        wallHeight: 1.95,
        ridgeHeight: 1.45,
        wallColor: '#e2d7c8',
        roofTint: PALETTE.slate,
        windowsSouth: 1,
      });
      // Tall Stone Forge Chimney (x: 25.0, z: 4.5)
      const smithyChimney = new THREE.Vector3(25.1, 4.95, 4.4);
      chimneyOrigins.push(smithyChimney);
      propsB.addTiledBox(25.1, 2.15, 4.4, 1.15, 4.3, 1.15, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
      propsB.addTiledBox(25.1, 4.5, 4.4, 1.28, 0.4, 1.28, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
      snowBuilder.addTiledBox(25.1, 4.76, 4.4, 1.32, 0.1, 1.32, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);
      // Forge Hearth Hood & Stone Base (x: 25.25, z: 6.1) + Iron Anvil
      propsB.addTiledBox(25.25, 0.5, 5.95, 1.25, 1.0, 1.0, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
      propsB.addTiledBox(25.25, 1.4, 5.95, 1.35, 0.35, 1.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);
      propsB.addTiledBox(23.85, 0.25, 7.1, 0.65, 0.32, 0.38, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);
      propsB.addTiledBox(23.85, 0.52, 7.1, 0.82, 0.22, 0.44, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, '#6e7382');
      // Glowing red-orange forge coal hearth (LAYER_EMISSIVE)
      winB.addTiledBox(25.25, 0.85, 6.25, 0.78, 0.38, 0.42, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, PALETTE.hearthOrange);
      const forgePointLight: PointLightSource = {
        id: 'bram_forge_hearth',
        position: new THREE.Vector3(25.25, 1.15, 6.65),
        color: PALETTE.hearthOrange,
        radius: 8.0,
        intensity: 1.35,
        emissiveScaled: false,
      };
      pointLights.push(forgePointLight);

      // 3. Four Cozy Villager Cottages
      addPitchedBuilding(bodyB, roofB, winB, snowBuilder, fbB, {
        cx: 5.0,
        cz: 11.0,
        width: 3.6,
        depth: 3.4,
        wallHeight: 1.65,
        ridgeHeight: 1.35,
        roofTint: PALETTE.blossomPink,
      });
      addPitchedBuilding(bodyB, roofB, winB, snowBuilder, fbB, {
        cx: 28.0,
        cz: 11.0,
        width: 3.6,
        depth: 3.4,
        wallHeight: 1.65,
        ridgeHeight: 1.35,
        roofTint: PALETTE.slate,
      });
      addPitchedBuilding(bodyB, roofB, winB, snowBuilder, fbB, {
        cx: 6.0,
        cz: 21.0,
        width: 3.6,
        depth: 3.4,
        wallHeight: 1.65,
        ridgeHeight: 1.35,
        roofTint: PALETTE.waterMid,
      });
      addPitchedBuilding(bodyB, roofB, winB, snowBuilder, fbB, {
        cx: 25.0,
        cz: 21.0,
        width: 3.6,
        depth: 3.4,
        wallHeight: 1.65,
        ridgeHeight: 1.35,
        roofTint: PALETTE.autumnOchre,
      });

      // 4. Community Bulletin Board (x: 15..16, y: 7 -> center x=16, z=7.5)
      propsB.addTiledBox(15.25, 0.68, 7.5, 0.16, 1.36, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      propsB.addTiledBox(16.75, 0.68, 7.5, 0.16, 1.36, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      propsB.addTiledBox(16.0, 0.96, 7.5, 1.65, 0.82, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      propsB.addTiledBox(16.0, 1.52, 7.5, 1.9, 0.22, 0.62, ARCH_ATLAS_SPEC, ARCH_SLOTS.roofTerracotta);
      snowBuilder.addTiledBox(16.0, 1.67, 7.5, 1.94, 0.1, 0.64, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);
      // Pinned parchment notes
      for (const nx of [15.5, 16.0, 16.5]) {
        propsB.addTiledBox(nx, 0.98, 7.58, 0.36, 0.44, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
        propsB.addTiledBox(nx, 1.14, 7.61, 0.08, 0.08, 0.03, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.mapleCrimson);
      }

      // 5. Central Stone Fountain (x: 14..17, y: 12..15 -> center x=16.0, z=14.0)
      propsB.addOctagonPrism(16.0, 0, 0.16, 14.0, 1.95, 1.88, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
        capTop: true,
      });
      // Outer octagonal basin parapet (4 thick curved segments)
      propsB.addOctagonPrism(16.0, 0.16, 0.56, 14.0, 1.68, 1.68, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
        capTop: false,
      });
      // Inner recessed dark basin floor + central sculpted spire
      propsB.addOctagonPrism(16.0, 0.16, 0.28, 14.0, 1.46, 1.46, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone, '#4a6878', {
        capTop: true,
      });
      propsB.addOctagonPrism(16.0, 0.28, 0.98, 14.0, 0.42, 0.32, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
        capTop: true,
      });
      propsB.addOctagonPrism(16.0, 0.92, 1.12, 14.0, 0.68, 0.78, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
        capTop: true,
      });
      propsB.addOctagonPrism(16.0, 1.12, 1.56, 14.0, 0.22, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
        capTop: true,
      });

      // Fountain Water Basin Surface (LAYER_WATER) + Animated Rising Jet & Plume (LAYER_FX)
      const fWaterB = new GeometryBuilder();
      fWaterB.addOctagonPrism(16.0, 0.45, 0.52, 14.0, 1.52, 1.52, TERRAIN_ATLAS_SPEC, TERRAIN_SLOTS.basin, 0xffffff, {
        capTop: true,
      });
      const fWaterGeom = fWaterB.build();
      geometries.push(fWaterGeom);
      const fWaterMat = waterRenderer.createMaterial({
        flowDirection: [0.0, 0.0],
        flowSpeed: 0.45,
        foamDepth: 0.22,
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
            // Central rising jet column
            const y = 1.54 + phase * 0.42;
            fDummy.position.set(16.0, y, 14.0);
            fDummy.scale.set(1.2, 1.8 - phase * 0.8, 1.2);
          } else {
            // Cascading water droplets into basin
            const r = 0.2 + phase * 0.85;
            const y = 1.85 - phase * phase * 1.32;
            fDummy.position.set(16.0 + Math.cos(angle) * r, y, 14.0 + Math.sin(angle) * r);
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
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      assignRenderLayers(bodyMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);

      const roofMesh = new THREE.Mesh(roofGeom, roofMat);
      roofMesh.castShadow = true;
      roofMesh.receiveShadow = true;
      assignRenderLayers(roofMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);

      const propsMesh = new THREE.Mesh(propsGeom, propsMat);
      propsMesh.castShadow = true;
      propsMesh.receiveShadow = true;
      assignRenderLayers(propsMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);

      const winMesh = new THREE.Mesh(winGeom, winMat);
      assignRenderLayers(winMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);

      const fbMesh = new THREE.Mesh(fbGeom, fbMat);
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
        // Extend river continuously north and south across the 20-tile valley skirt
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
        return Math.hypot(dxOut, dzOut) <= 18;
      },
    },
    ({ group, geometries, materials, archMaterials, pointLights, snowBuilder }) => {
      const pierB = new GeometryBuilder();

      // 1. Sturdy Wooden Fishing Pier (x: 13..17, y: 12..13) over deep pool
      pierB.addTiledBox(15.5, PORCH_HEIGHT - 0.06, 13.0, 5.0, 0.14, 1.95, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      for (const px of [13.4, 15.0, 16.5, 17.8]) {
        for (const pz of [12.18, 13.82]) {
          pierB.addTiledBox(px, -0.45, pz, 0.24, 1.38, 0.24, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
          pierB.addTiledBox(px, 0.34, pz, 0.26, 0.38, 0.26, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
        }
      }
      // Pier end tackle crate & lantern post
      pierB.addTiledBox(17.55, PORCH_HEIGHT + 0.22, 12.42, 0.45, 0.44, 0.45, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      pierB.addTiledBox(17.7, PORCH_HEIGHT + 0.72, 13.78, 0.16, 1.44, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      pierB.addTiledBox(17.7, PORCH_HEIGHT + 1.38, 13.78, 0.28, 0.12, 0.28, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim);
      snowBuilder.addTiledBox(15.5, PORCH_HEIGHT + 0.05, 12.18, 4.9, 0.06, 0.28, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);

      const pierGlassB = new GeometryBuilder();
      pierGlassB.addTiledBox(17.7, PORCH_HEIGHT + 1.18, 13.78, 0.22, 0.24, 0.22, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass);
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
        position: new THREE.Vector3(17.7, 1.3, 13.78),
        color: PALETTE.warmLantern,
        radius: 7.5,
        intensity: 1.25,
        emissiveScaled: true,
      });

      // 2. Mossy River Stepping Stones across the southern ford (x: 13..18, y: 18)
      for (let x = 13; x <= 18; x += 1) {
        const sx = x + 0.5;
        const sz = 18.5 + (x % 2 === 0 ? -0.08 : 0.08);
        pierB.addOctagonPrism(sx, -0.45, 0.05, sz, 0.44, 0.38, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone, 0xffffff, {
          capTop: true,
        });
      }

      // 3. Sora's Wooden Painting Easel Overlook (x: 11..12, y: 7 -> x=11.6, z=7.5)
      // Tripod legs + crossbar
      pierB.addTiledBox(11.6, 0.55, 7.38, 0.1, 1.1, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      pierB.addTiledBox(11.42, 0.55, 7.66, 0.1, 1.1, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      pierB.addTiledBox(11.78, 0.55, 7.66, 0.1, 1.1, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      pierB.addTiledBox(11.6, 0.52, 7.52, 0.65, 0.08, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      // Framed Canvas with tiny river sunset landscape
      pierB.addTiledBox(11.6, 0.96, 7.5, 0.68, 0.56, 0.08, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.creamPlaster);
      pierB.addTiledBox(11.6, 1.06, 7.55, 0.54, 0.2, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.sunflowerGold);
      pierB.addTiledBox(11.6, 0.86, 7.55, 0.54, 0.18, 0.04, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.waterMid);
      // Artist stool & paint crate
      pierB.addTiledBox(11.1, 0.22, 7.55, 0.24, 0.44, 0.24, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
      pierB.addTiledBox(11.1, 0.44, 7.55, 0.42, 0.1, 0.42, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      pierB.addTiledBox(12.25, 0.2, 7.65, 0.36, 0.36, 0.3, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);

      // 4. Fork Wooden Signpost (x: 7, y: 11)
      pierB.addTiledBox(7.5, 0.65, 11.5, 0.16, 1.3, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
      pierB.addTiledBox(7.35, 1.08, 11.5, 0.68, 0.18, 0.08, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);
      pierB.addTiledBox(7.5, 0.84, 11.35, 0.08, 0.18, 0.64, ARCH_ATLAS_SPEC, ARCH_SLOTS.cedarPlanks);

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
        return Math.hypot(dxOut, dzOut) <= 18;
      },
    },
    ({ group, geometries, materials, archMaterials, pointLights, snowBuilder, registerTick, registerStageSwitch }) => {
      const shrineB = new GeometryBuilder();
      const plinthY = ELEVATION_HEIGHT;

      // 1. Ancient Glimmer Lantern Shrine on Sanctuary Plinth (x: 19..20, y: 4..5 -> center 20.0, 5.0)
      shrineB.addOctagonPrism(20.0, plinthY, plinthY + 0.24, 5.0, 0.92, 0.84, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone, 0xffffff, {
        capTop: true,
      });
      // Four carved corner lantern pillars
      for (const [px, pz] of [
        [19.56, 4.56],
        [20.44, 4.56],
        [19.56, 5.44],
        [20.44, 5.44],
      ] as const) {
        shrineB.addTiledBox(px, plinthY + 0.72, pz, 0.22, 0.96, 0.22, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone);
      }
      // Tiered ancient pagoda stone cap
      shrineB.addOctagonPrism(20.0, plinthY + 1.18, plinthY + 1.44, 5.0, 1.05, 0.72, ARCH_ATLAS_SPEC, ARCH_SLOTS.slateTrim, 0xffffff, {
        capTop: true,
      });
      shrineB.addOctagonPrism(20.0, plinthY + 1.44, plinthY + 1.78, 5.0, 0.65, 0.18, ARCH_ATLAS_SPEC, ARCH_SLOTS.dressedStone, 0xffffff, {
        capTop: true,
      });
      snowBuilder.addOctagonPrism(20.0, plinthY + 1.42, plinthY + 1.54, 5.0, 1.08, 0.74, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight, {
        capTop: true,
      });

      // Shrine Glowing Mystical Core (LAYER_OPAQUE + LAYER_EMISSIVE)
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

      // Stage 4 Radiant Floating Golden Crystal Flame above Shrine Apex (LAYER_OPAQUE + LAYER_EMISSIVE)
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

      // 2. Flanking Cliffside Waterfall Lip Boulders & Mossy Shrine Offerings Altar
      shrineB.addOctagonPrism(22.5, ELEVATION_HEIGHT * 2 - 0.1, ELEVATION_HEIGHT * 2 + 0.35, 6.9, 0.55, 0.42, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone, 0xffffff, {
        capTop: true,
      });
      shrineB.addOctagonPrism(25.5, ELEVATION_HEIGHT * 2 - 0.1, ELEVATION_HEIGHT * 2 + 0.35, 6.9, 0.55, 0.42, ARCH_ATLAS_SPEC, ARCH_SLOTS.bridgeStone, 0xffffff, {
        capTop: true,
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

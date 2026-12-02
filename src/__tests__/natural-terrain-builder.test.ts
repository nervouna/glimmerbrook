import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ELEVATION_HEIGHT, PORCH_HEIGHT, ZONE_STAIR_RUNS } from '../game/collision';
import { LightingController } from '../render/LightingController';
import {
  BASIN_SHALLOW_Y,
  VALLEY_SKIRT_MARGIN,
  buildHomesteadScene,
} from '../render/MeshFactory';
import {
  buildExpandedZoneWaterGeometry,
  buildNaturalZoneTerrainGeometry,
  createNaturalTerrainField,
  createZoneStructuralPins,
} from '../render/NaturalTerrainBuilder';
import {
  PixelTextures,
  SLOT_GUTTER_PX,
  SLOT_INNER_SIZE,
  SLOT_STRIDE_PX,
  TERRAIN_ATLAS_SPEC,
  TERRAIN_SLOTS,
  type AtlasSlot,
} from '../render/PixelTextures';
import { WaterRenderer } from '../render/WaterRenderer';
import {
  buildQuarryScene,
  buildRiverbankScene,
  buildSquareScene,
} from '../render/ZoneBuilders';
import {
  LAYER_EMISSIVE,
  LAYER_FX,
  LAYER_OPAQUE,
  LAYER_OUTLINE,
  LAYER_WATER,
} from '../render/layers';
import { createInitialWorldState, ensureZone, getTile } from '../sim/grid';
import type { ZoneState } from '../sim/state';

function countPassWeightedDrawCalls(root: THREE.Object3D): number {
  let calls = 0;
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    let p = obj.parent;
    while (p) {
      if (!p.visible) return;
      p = p.parent;
    }
    if (obj.layers.isEnabled(LAYER_OPAQUE)) calls += 1;
    if (obj.layers.isEnabled(LAYER_OUTLINE)) calls += 1;
    if (obj.layers.isEnabled(LAYER_EMISSIVE)) calls += 1;
    if (obj.layers.isEnabled(LAYER_WATER)) calls += 1;
    if (obj.layers.isEnabled(LAYER_FX)) calls += 1;
    if (obj.castShadow) calls += 1;
  });
  return calls;
}

function measureAllPassTriangles(root: THREE.Object3D): number {
  let total = 0;
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    let p = obj.parent;
    while (p) {
      if (!p.visible) return;
      p = p.parent;
    }
    const index = obj.geometry.getIndex();
    const pos = obj.geometry.getAttribute('position');
    const baseTris = index ? index.count / 3 : pos ? pos.count / 3 : 0;
    const count = obj instanceof THREE.InstancedMesh ? obj.count : 1;
    const tris = baseTris * count;
    if (obj.layers.isEnabled(LAYER_OPAQUE)) total += tris;
    if (obj.layers.isEnabled(LAYER_OUTLINE)) total += tris;
    if (obj.layers.isEnabled(LAYER_OPAQUE) && obj.castShadow) total += tris;
    if (obj.layers.isEnabled(LAYER_WATER) || obj.layers.isEnabled(LAYER_FX)) total += tris;
  });
  return total;
}

function isUvInAtlasSlot(u: number, v: number, slot: AtlasSlot): boolean {
  const px0 = (slot.col * SLOT_STRIDE_PX + SLOT_GUTTER_PX - 0.5) / TERRAIN_ATLAS_SPEC.width;
  const py0 = (slot.row * SLOT_STRIDE_PX + SLOT_GUTTER_PX - 0.5) / TERRAIN_ATLAS_SPEC.height;
  const px1 =
    (slot.col * SLOT_STRIDE_PX + SLOT_GUTTER_PX + SLOT_INNER_SIZE + 0.5) /
    TERRAIN_ATLAS_SPEC.width;
  const py1 =
    (slot.row * SLOT_STRIDE_PX + SLOT_GUTTER_PX + SLOT_INNER_SIZE + 0.5) /
    TERRAIN_ATLAS_SPEC.height;
  return u >= px0 && u <= px1 && v >= py0 && v <= py1;
}

function assertValidBufferGeometry(geom: THREE.BufferGeometry, label: string): void {
  const pos = geom.getAttribute('position') as THREE.BufferAttribute | undefined;
  const norm = geom.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const uv = geom.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const color = geom.getAttribute('color') as THREE.BufferAttribute | undefined;
  const mode = geom.getAttribute('aTerrainMode') as THREE.BufferAttribute | undefined;
  const index = geom.getIndex();

  expect(pos, `${label} missing position`).toBeDefined();
  expect(norm, `${label} missing normal`).toBeDefined();
  expect(uv, `${label} missing uv`).toBeDefined();
  expect(color, `${label} missing color`).toBeDefined();
  expect(mode, `${label} missing aTerrainMode`).toBeDefined();
  expect(index, `${label} missing index`).toBeDefined();

  expect(pos!.count).toBeGreaterThan(0);
  expect(norm!.count).toBe(pos!.count);
  expect(uv!.count).toBe(pos!.count);
  expect(color!.count).toBe(pos!.count);
  expect(mode!.count).toBe(pos!.count);
  expect(index!.count % 3).toBe(0);

  for (let i = 0; i < pos!.count; i += 1) {
    expect(Number.isFinite(pos!.getX(i)), `${label} pos.x NaN`).toBe(true);
    expect(Number.isFinite(pos!.getY(i)), `${label} pos.y NaN`).toBe(true);
    expect(Number.isFinite(pos!.getZ(i)), `${label} pos.z NaN`).toBe(true);

    const nx = norm!.getX(i);
    const ny = norm!.getY(i);
    const nz = norm!.getZ(i);
    expect(Number.isFinite(nx) && Number.isFinite(ny) && Number.isFinite(nz), `${label} normal NaN`).toBe(true);
    expect(Math.hypot(nx, ny, nz), `${label} zero normal`).toBeGreaterThan(0.5);

    expect(Number.isFinite(uv!.getX(i)) && Number.isFinite(uv!.getY(i)), `${label} uv NaN`).toBe(true);
    const m = mode!.getX(i);
    expect(m === 0 || m === 1 || m === 2, `${label} invalid aTerrainMode ${m}`).toBe(true);
  }

  for (let i = 0; i < index!.count; i += 1) {
    const idx = index!.getX(i);
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(idx).toBeLessThan(pos!.count);
  }
}

function findWaterlineCrossings(
  geom: THREE.BufferGeometry,
  targetY: number,
  bounds?: { xMin: number; xMax: number; zMin: number; zMax: number },
): Array<{ x: number; z: number }> {
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  const mode = geom.getAttribute('aTerrainMode') as THREE.BufferAttribute;
  const index = geom.getIndex()!;
  const crossings: Array<{ x: number; z: number }> = [];

  for (let t = 0; t < index.count; t += 3) {
    const tri = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    if (!tri.some((vi) => mode.getX(vi) === 2)) continue;
    for (let e = 0; e < 3; e += 1) {
      const i0 = tri[e]!;
      const i1 = tri[(e + 1) % 3]!;
      const y0 = pos.getY(i0);
      const y1 = pos.getY(i1);
      if ((y0 >= targetY && y1 < targetY) || (y1 >= targetY && y0 < targetY)) {
        const frac = (targetY - y0) / (y1 - y0);
        const cx = pos.getX(i0) + (pos.getX(i1) - pos.getX(i0)) * frac;
        const cz = pos.getZ(i0) + (pos.getZ(i1) - pos.getZ(i0)) * frac;
        if (
          !bounds ||
          (cx >= bounds.xMin && cx <= bounds.xMax && cz >= bounds.zMin && cz <= bounds.zMax)
        ) {
          crossings.push({ x: cx, z: cz });
        }
      }
    }
  }
  return crossings;
}

describe('NaturalTerrainBuilder sculpted shorelines, cliffs & expanded water', () => {
  it('generates valid finite geometry and stays within draw-call (<120) and triangle budgets across all 4 outdoor zones', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const spring = textures.getSeasonBundle('spring');

    const scenes = [
      ['homestead', buildHomesteadScene(world.zones.homestead, spring, lighting.sharedUniforms, water)],
      ['square', buildSquareScene(ensureZone(world, 'square'), spring, lighting.sharedUniforms, water)],
      ['riverbank', buildRiverbankScene(ensureZone(world, 'riverbank'), spring, lighting.sharedUniforms, water)],
      ['quarry', buildQuarryScene(ensureZone(world, 'quarry'), spring, lighting.sharedUniforms, water)],
    ] as const;

    for (const [label, built] of scenes) {
      let terrainMesh: THREE.Mesh | null = null;
      built.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material === built.terrainMaterial) {
          terrainMesh = obj;
        }
      });
      expect(terrainMesh, `${label} terrain mesh missing`).not.toBeNull();
      assertValidBufferGeometry(terrainMesh!.geometry, label);

      const drawCalls = countPassWeightedDrawCalls(built.group);
      const passTris = measureAllPassTriangles(built.group);
      expect(drawCalls, `${label} draw calls exceeded 120`).toBeLessThan(120);
      expect(passTris, `${label} pass triangles exceeded 150k`).toBeLessThan(150_000);

      built.dispose();
    }

    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('produces smooth non-vertical shoreline bank normals (0.1 < ny < 0.99), curved waterline crossings, and aTerrainMode=2 on sloped banks', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const spring = textures.getSeasonBundle('spring');

    const waterZones = [
      ['homestead', buildHomesteadScene(world.zones.homestead, spring, lighting.sharedUniforms, water)],
      ['riverbank', buildRiverbankScene(ensureZone(world, 'riverbank'), spring, lighting.sharedUniforms, water)],
      ['quarry', buildQuarryScene(ensureZone(world, 'quarry'), spring, lighting.sharedUniforms, water)],
    ] as const;

    for (const [label, built] of waterZones) {
      let terrainMesh: THREE.Mesh | null = null;
      built.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material === built.terrainMaterial) {
          terrainMesh = obj;
        }
      });
      const geom = terrainMesh!.geometry;
      const norm = geom.getAttribute('normal') as THREE.BufferAttribute;
      const mode = geom.getAttribute('aTerrainMode') as THREE.BufferAttribute;
      const pos = geom.getAttribute('position') as THREE.BufferAttribute;

      let slopedMode2Count = 0;
      let smoothNormalBankCount = 0;
      let deepMode0BasinCount = 0;

      for (let i = 0; i < pos.count; i += 1) {
        const m = mode.getX(i);
        const ny = norm.getY(i);
        const py = pos.getY(i);
        if (m === 2) {
          slopedMode2Count += 1;
          if (ny > 0.1 && ny < 0.99) {
            smoothNormalBankCount += 1;
          }
        }
        if (m === 0 && py <= -0.22 && ny > 0.9) {
          deepMode0BasinCount += 1;
        }
      }

      expect(slopedMode2Count, `${label} missing aTerrainMode=2 shoreline faces`).toBeGreaterThan(20);
      expect(
        smoothNormalBankCount,
        `${label} missing smooth non-vertical bank normals (0.1 < ny < 0.99)`,
      ).toBeGreaterThan(20);
      expect(deepMode0BasinCount, `${label} missing mode=0 deep underwater basin`).toBeGreaterThan(10);

      const crossings = findWaterlineCrossings(geom, -0.1);
      expect(crossings.length, `${label} missing y=-0.10 waterline crossings`).toBeGreaterThan(10);
      const nonIntegerCrossings = crossings.filter((c) => {
        const fx = Math.abs(c.x - Math.round(c.x));
        const fz = Math.abs(c.z - Math.round(c.z));
        return fx > 0.02 || fz > 0.02;
      });
      expect(
        nonIntegerCrossings.length,
        `${label} waterline crossings should curve off integer grid coordinates`,
      ).toBeGreaterThan(8);

      built.dispose();
    }

    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('produces battered angled cliff faces, diagonal/curved cliff contours, turf overhangs on grass bluffs, and stone cornice on Quarry shrine plinth', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const spring = textures.getSeasonBundle('spring');

    const homesteadBuilt = buildHomesteadScene(
      world.zones.homestead,
      spring,
      lighting.sharedUniforms,
      water,
    );
    const quarryBuilt = buildQuarryScene(
      ensureZone(world, 'quarry'),
      spring,
      lighting.sharedUniforms,
      water,
    );

    const inspectCliffs = (
      built: { group: THREE.Group; terrainMaterial: THREE.Material },
      bluffBox: { xMin: number; xMax: number; zMin: number; zMax: number; expectGrassTurf: boolean },
      label: string,
    ) => {
      let terrainMesh: THREE.Mesh | null = null;
      built.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material === built.terrainMaterial) {
          terrainMesh = obj;
        }
      });
      const geom = terrainMesh!.geometry;
      const pos = geom.getAttribute('position') as THREE.BufferAttribute;
      const norm = geom.getAttribute('normal') as THREE.BufferAttribute;
      const uv = geom.getAttribute('uv') as THREE.BufferAttribute;
      const mode = geom.getAttribute('aTerrainMode') as THREE.BufferAttribute;
      const index = geom.getIndex()!;

      let batteredCliffVerts = 0;
      let diagonalCliffSegments = 0;
      let turfOverhangVerts = 0;
      let stoneCorniceVerts = 0;

      for (let t = 0; t < index.count; t += 3) {
        const i0 = index.getX(t);
        const i1 = index.getX(t + 1);
        const i2 = index.getX(t + 2);
        const m0 = mode.getX(i0);
        if (m0 !== 0) continue;

        const ny0 = norm.getY(i0);
        const u0 = uv.getX(i0);
        const v0 = uv.getY(i0);

        // Battered cliff walls have positive upward-tilted ny (not vertical ny === 0)
        if (isUvInAtlasSlot(u0, v0, TERRAIN_SLOTS.cliff) && ny0 > 0.05 && ny0 < 0.65) {
          batteredCliffVerts += 1;
          const xs = [pos.getX(i0), pos.getX(i1), pos.getX(i2)];
          const zs = [pos.getZ(i0), pos.getZ(i1), pos.getZ(i2)];
          const dx = Math.max(...xs) - Math.min(...xs);
          const dz = Math.max(...zs) - Math.min(...zs);
          if (dx > 0.03 && dz > 0.03) {
            diagonalCliffSegments += 1;
          }
        }

        const inBox = [i0, i1, i2].some((vi) => {
          const x = pos.getX(vi);
          const z = pos.getZ(vi);
          return x >= bluffBox.xMin && x <= bluffBox.xMax && z >= bluffBox.zMin && z <= bluffBox.zMax;
        });
        if (!inBox) continue;

        const avgY = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
        if (
          bluffBox.expectGrassTurf &&
          isUvInAtlasSlot(u0, v0, TERRAIN_SLOTS.grass) &&
          avgY > ELEVATION_HEIGHT - 0.16 &&
          avgY <= ELEVATION_HEIGHT + 0.01
        ) {
          turfOverhangVerts += 1;
        }
        if (
          !bluffBox.expectGrassTurf &&
          isUvInAtlasSlot(u0, v0, TERRAIN_SLOTS.stone) &&
          avgY > ELEVATION_HEIGHT - 0.1 &&
          avgY <= ELEVATION_HEIGHT + 0.01
        ) {
          stoneCorniceVerts += 1;
        }
      }

      expect(batteredCliffVerts, `${label} missing battered angled cliff normals`).toBeGreaterThan(20);
      expect(diagonalCliffSegments, `${label} missing diagonal/curved cliff segments`).toBeGreaterThan(8);
      if (bluffBox.expectGrassTurf) {
        expect(turfOverhangVerts, `${label} missing grass turf overhang lip`).toBeGreaterThan(10);
      } else {
        expect(turfOverhangVerts, `${label} stone plinth should not emit grass turf overhang`).toBe(0);
        expect(stoneCorniceVerts, `${label} missing beveled stone cornice`).toBeGreaterThan(6);
      }
    };

    // Homestead Windmill Bluff (grass cliff)
    inspectCliffs(
      homesteadBuilt,
      { xMin: 1.5, xMax: 10.5, zMin: 1.5, zMax: 8.5, expectGrassTurf: true },
      'homestead_bluff',
    );
    // Quarry NW Whispering Woods Plateau (grass cliff)
    inspectCliffs(
      quarryBuilt,
      { xMin: 1.5, xMax: 12.5, zMin: 0.5, zMax: 7.5, expectGrassTurf: true },
      'quarry_nw_plateau',
    );
    // Quarry Sanctuary Shrine Plinth (stone plinth)
    inspectCliffs(
      quarryBuilt,
      { xMin: 16.5, xMax: 21.5, zMin: 2.5, zMax: 8.2, expectGrassTurf: false },
      'quarry_shrine_plinth',
    );

    homesteadBuilt.dispose();
    quarryBuilt.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('keeps structural pins flush at ZONE_STAIR_RUNS, Homestead bridge abutments, Riverbank pier & stepping stones, and Quarry waterfall spout', () => {
    const world = createInitialWorldState(1024);

    const makeField = (zone: ZoneState) =>
      createNaturalTerrainField(zone, {
        getCell: (tx, ty) => getTile(zone, tx, ty) ?? { ground: 'grass', elevation: 0 },
        isChannel: (tx, _ty, cell) =>
          cell.ground === 'water' ||
          cell.ground === 'bridge' ||
          (zone.id === 'riverbank' && cell.ground === 'wood' && tx >= 14),
        getSurfaceY: (_tx, _ty, cell) =>
          cell.ground === 'water' && cell.elevation > 0
            ? cell.elevation * ELEVATION_HEIGHT - 0.56
            : cell.ground === 'wood' && cell.elevation === 0 && zone.id !== 'riverbank'
              ? PORCH_HEIGHT
              : cell.elevation * ELEVATION_HEIGHT,
        sampleBasinY: () => BASIN_SHALLOW_Y,
        pins: createZoneStructuralPins(zone),
      });

    // 1. Homestead pins: stairs + bridge abutments
    const homestead = world.zones.homestead;
    const hsField = makeField(homestead);
    for (const x of [16.25, 17.0, 18.0, 19.0, 19.75]) {
      expect(hsField.sampleShorelineY(x, 25.5)).toBe(0);
      expect(hsField.sampleShorelineY(x, 26.0)).toBe(0);
      expect(hsField.sampleShorelineY(x, 30.0)).toBe(0);
      expect(hsField.sampleShorelineY(x, 30.5)).toBe(0);
    }
    const hsStair = ZONE_STAIR_RUNS.find((s) => s.zoneId === 'homestead')!;
    for (let x = hsStair.xMin; x <= hsStair.xMax + 1; x += 0.25) {
      expect(hsField.sampleTierField(1, x, hsStair.stairY)).toBeGreaterThanOrEqual(0.5);
    }

    // 2. Riverbank pins: pier approach (x:12..13, y:12..13) & stepping-stone approaches (y:18)
    const riverbank = ensureZone(world, 'riverbank');
    const rbField = makeField(riverbank);
    for (const z of [12.25, 13.0, 13.75]) {
      expect(rbField.sampleShorelineY(12.25, z)).toBe(0);
      expect(rbField.sampleShorelineY(13.0, z)).toBe(0);
    }
    expect(rbField.sampleShorelineY(10.5, 18.5)).toBe(0);
    expect(rbField.sampleShorelineY(11.0, 18.5)).toBe(0);
    expect(rbField.sampleShorelineY(21.0, 18.5)).toBe(0);
    expect(rbField.sampleShorelineY(21.5, 18.5)).toBe(0);

    // 3. Quarry pins: stairs & waterfall cliff spout
    const quarry = ensureZone(world, 'quarry');
    const qrField = makeField(quarry);
    for (const run of ZONE_STAIR_RUNS.filter((s) => s.zoneId === 'quarry')) {
      for (let x = run.xMin; x <= run.xMax + 1; x += 0.25) {
        expect(qrField.sampleTierField(1, x, run.stairY)).toBeGreaterThanOrEqual(0.5);
      }
      // Shrine stair west corner (x=17, z=8) must stay crisp at tier 1
      expect(qrField.sampleTierField(1, run.xMin, run.landingY + 0.5)).toBeGreaterThanOrEqual(0.5);
    }
    for (const x of [22.5, 23.5, 24.5, 25.5]) {
      expect(qrField.sampleTierField(2, x, 6.75)).toBeGreaterThanOrEqual(0.5);
      expect(qrField.sampleTierField(2, x, 7.25)).toBeLessThan(0.5);
    }

    // Ensure generated terrain mesh geometry preserves stairs and omits blocking walls across stair openings
    const geom = buildNaturalZoneTerrainGeometry(homestead, {
      getCell: (tx, ty) => getTile(homestead, tx, ty) ?? { ground: 'grass', elevation: 0 },
      isChannel: (_tx, _ty, cell) => cell.ground === 'water' || cell.ground === 'bridge',
      getSurfaceY: (_tx, _ty, cell) =>
        cell.ground === 'wood' && cell.elevation === 0 ? PORCH_HEIGHT : cell.elevation * ELEVATION_HEIGHT,
      sampleBasinY: () => BASIN_SHALLOW_Y,
      pins: createZoneStructuralPins(homestead),
    });
    assertValidBufferGeometry(geom, 'homestead_direct');
    geom.dispose();
  });

  it('buildExpandedZoneWaterGeometry covers channels plus 1-tile elevation-0 shoreline ring and preserves built.waterMeshes.length === 2 on Homestead', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const spring = textures.getSeasonBundle('spring');

    const homestead = world.zones.homestead;
    const hsBuilt = buildHomesteadScene(homestead, spring, lighting.sharedUniforms, water);
    expect(hsBuilt.waterMeshes).toHaveLength(2);

    const pondMesh = hsBuilt.waterMeshes[0]!;
    const creekMesh = hsBuilt.waterMeshes[1]!;
    pondMesh.geometry.computeBoundingBox();
    creekMesh.geometry.computeBoundingBox();

    // Pond channel is x:26..31, y:17..22; expanded 1-tile ring must cover x:25..33, z:16..24
    expect(pondMesh.geometry.boundingBox!.min.x).toBeLessThanOrEqual(25.01);
    expect(pondMesh.geometry.boundingBox!.max.x).toBeGreaterThanOrEqual(32.99);
    expect(pondMesh.geometry.boundingBox!.min.z).toBeLessThanOrEqual(16.01);
    expect(pondMesh.geometry.boundingBox!.max.z).toBeGreaterThanOrEqual(23.99);

    // Southern creek is y:26..29; expanded 1-tile ring must cover z:25..31
    expect(creekMesh.geometry.boundingBox!.min.z).toBeLessThanOrEqual(25.01);
    expect(creekMesh.geometry.boundingBox!.max.z).toBeGreaterThanOrEqual(30.99);
    hsBuilt.dispose();

    // Direct test on Quarry expanded water: covers elevated stream at y=1.42 AND pool + 1-tile elev-0 ring at y=-0.10
    const quarry = ensureZone(world, 'quarry');
    const expandedQuarryWater = buildExpandedZoneWaterGeometry(quarry, {
      getCell: (tx, ty) => getTile(quarry, tx, ty),
      isChannel: (_tx, _ty, cell) => cell.ground === 'water' && cell.elevation === 0,
      minGridX: -VALLEY_SKIRT_MARGIN,
      maxGridX: quarry.width + VALLEY_SKIRT_MARGIN,
      minGridY: -VALLEY_SKIRT_MARGIN,
      maxGridY: quarry.height + VALLEY_SKIRT_MARGIN,
    });
    const wPos = expandedQuarryWater.getAttribute('position') as THREE.BufferAttribute;
    let hasElev0RingTile = false;
    let hasElevatedStream = false;
    let leakedElevatedDry = false;
    for (let i = 0; i < wPos.count; i += 1) {
      const x = wPos.getX(i);
      const y = wPos.getY(i);
      const z = wPos.getZ(i);
      // Tile (20, 8) is a dry corner in Quarry pool adjacent to water -> should be covered by expanded ring at y = -0.10
      if (x >= 20 && x <= 21 && z >= 8 && z <= 9 && Math.abs(y - -0.1) < 1e-4) {
        hasElev0RingTile = true;
      }
      // Elevated waterfall stream at x: 23..25, z: 0..7 has y = 2 * 0.75 - 0.08 = 1.42
      if (x >= 23 && x <= 25 && z <= 7 && Math.abs(y - (ELEVATION_HEIGHT * 2 - 0.08)) < 1e-4) {
        hasElevatedStream = true;
      }
      // Dry stone cliff at x: 22..23, z: 0..6 (elev 2) must NOT have water quads emitted on it
      if (x >= 22 && x < 23 && z >= 0 && z <= 6 && y > 0.5) {
        leakedElevatedDry = true;
      }
    }
    expect(hasElev0RingTile).toBe(true);
    expect(hasElevatedStream).toBe(true);
    expect(leakedElevatedDry).toBe(false);
    expandedQuarryWater.dispose();

    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('seals stair cheeks with vertical masonry plugs and keeps tier-1 field continuous across flank cheeks at all ZONE_STAIR_RUNS', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const spring = textures.getSeasonBundle('spring');

    const homestead = world.zones.homestead;
    const quarry = ensureZone(world, 'quarry');
    const scenes = [
      ['homestead', homestead, buildHomesteadScene(homestead, spring, lighting.sharedUniforms, water)],
      ['quarry', quarry, buildQuarryScene(quarry, spring, lighting.sharedUniforms, water)],
    ] as const;

    for (const [label, zone, built] of scenes) {
      const field = createNaturalTerrainField(zone, {
        getCell: (tx, ty) => getTile(zone, tx, ty) ?? { ground: 'grass', elevation: 0 },
        isChannel: (_tx, _ty, cell) => cell.ground === 'water' || cell.ground === 'bridge',
        getSurfaceY: (_tx, _ty, cell) =>
          cell.ground === 'wood' && cell.elevation === 0 ? PORCH_HEIGHT : cell.elevation * ELEVATION_HEIGHT,
        sampleBasinY: () => BASIN_SHALLOW_Y,
        pins: createZoneStructuralPins(zone),
      });

      let terrainMesh: THREE.Mesh | null = null;
      built.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material === built.terrainMaterial) {
          terrainMesh = obj;
        }
      });
      expect(terrainMesh, `${label} terrain mesh missing`).not.toBeNull();

      const geom = terrainMesh!.geometry;
      const pos = geom.getAttribute('position') as THREE.BufferAttribute;
      const norm = geom.getAttribute('normal') as THREE.BufferAttribute;
      const uv = geom.getAttribute('uv') as THREE.BufferAttribute;
      const mode = geom.getAttribute('aTerrainMode') as THREE.BufferAttribute;
      const index = geom.getIndex()!;

      for (const run of ZONE_STAIR_RUNS.filter((s) => s.zoneId === zone.id)) {
        for (const x of [run.xMin - 0.05, run.xMin, run.xMax + 1, run.xMax + 1.05]) {
          expect(
            field.sampleTierField(1, x, run.stairY),
            `${label} stair cheek (${x}, ${run.stairY}) pulled back below 0.5`,
          ).toBeGreaterThanOrEqual(0.5);
        }
        if (!(label === 'quarry' && run.xMin === 17)) {
          expect(field.sampleTierField(1, run.xMin - 0.1, run.stairY)).toBeGreaterThanOrEqual(0.5);
        }
        expect(field.sampleTierField(1, run.xMax + 1.1, run.stairY)).toBeGreaterThanOrEqual(0.5);

        for (const cheekX of [run.xMin, run.xMax + 1]) {
          let hasOutwardSeal = false;
          let hasInwardSeal = false;
          for (let t = 0; t < index.count; t += 3) {
            const tri = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
            if (tri.some((vi) => mode.getX(vi) !== 0)) continue;
            if (
              !tri.some(
                (vi) =>
                  isUvInAtlasSlot(uv.getX(vi), uv.getY(vi), TERRAIN_SLOTS.stone) ||
                  isUvInAtlasSlot(uv.getX(vi), uv.getY(vi), TERRAIN_SLOTS.cliff),
              )
            ) {
              continue;
            }
            const xs = tri.map((vi) => pos.getX(vi));
            const ys = tri.map((vi) => pos.getY(vi));
            const zs = tri.map((vi) => pos.getZ(vi));
            const minX = Math.min(...xs);
            const maxX = Math.max(...xs);
            if (maxX < cheekX - 0.03 || minX > cheekX + 0.03) continue;
            if (Math.max(...xs) - Math.min(...xs) > 0.02) continue;

            const minZ = Math.min(...zs);
            const maxZ = Math.max(...zs);
            const minY = Math.min(...ys);
            const maxY = Math.max(...ys);
            if (minZ > run.stairY - 0.25 || maxZ < run.stairY + 0.04) continue;
            if (minY > -0.06 || maxY < ELEVATION_HEIGHT - 0.02) continue;

            const nx = norm.getX(tri[0]!);
            if (nx < -0.9) hasInwardSeal = true;
            if (nx > 0.9) hasOutwardSeal = true;
          }
          expect(hasOutwardSeal, `${label} missing +x seal wall at cheek x=${cheekX}`).toBe(true);
          expect(hasInwardSeal, `${label} missing -x seal wall at cheek x=${cheekX}`).toBe(true);
        }
      }

      built.dispose();
    }

    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('keeps Quarry tier-2 waterfall cliff corners continuous without split wall endpoints and seals the waterfall spout', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const spring = textures.getSeasonBundle('spring');

    const quarry = ensureZone(world, 'quarry');
    const built = buildQuarryScene(quarry, spring, lighting.sharedUniforms, water);

    let terrainMesh: THREE.Mesh | null = null;
    built.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material === built.terrainMaterial) {
        terrainMesh = obj;
      }
    });
    expect(terrainMesh).not.toBeNull();

    const geom = terrainMesh!.geometry;
    const pos = geom.getAttribute('position') as THREE.BufferAttribute;
    const norm = geom.getAttribute('normal') as THREE.BufferAttribute;
    const uv = geom.getAttribute('uv') as THREE.BufferAttribute;
    const mode = geom.getAttribute('aTerrainMode') as THREE.BufferAttribute;
    const index = geom.getIndex()!;

    const tier2TopY = 2 * ELEVATION_HEIGHT;
    const midByTopKey = new Map<string, Array<{ x: number; y: number; z: number }>>();
    const baseByMidKey = new Map<string, Array<{ x: number; y: number; z: number }>>();

    let maxTroughZ = -Infinity;
    let hasCliffSpoutBacking = false;
    let westWallLowY = Infinity;
    let eastWallLowY = Infinity;
    let hasTier1CornerCapInShoreTile = false;

    for (let t = 0; t < index.count; t += 3) {
      const i0 = index.getX(t);
      const i1 = index.getX(t + 1);
      const i2 = index.getX(t + 2);
      const tri = [i0, i1, i2];
      const u0 = uv.getX(i0);
      const v0 = uv.getY(i0);

      const xs = tri.map((vi) => pos.getX(vi));
      const ys = tri.map((vi) => pos.getY(vi));
      const zs = tri.map((vi) => pos.getZ(vi));
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const minZ = Math.min(...zs);
      const maxZ = Math.max(...zs);

      if (
        mode.getX(i0) === 1 &&
        minX >= 21.99 &&
        maxX <= 22.51 &&
        minZ >= 6.99 &&
        maxZ <= 7.55 &&
        Math.abs(minY - ELEVATION_HEIGHT) < 0.02 &&
        Math.abs(maxY - ELEVATION_HEIGHT) < 0.02
      ) {
        hasTier1CornerCapInShoreTile = true;
      }

      if (
        mode.getX(i0) === 0 &&
        isUvInAtlasSlot(u0, v0, TERRAIN_SLOTS.basin) &&
        norm.getY(i0) > 0.9 &&
        minX >= 22.99 &&
        maxX <= 25.01 &&
        minZ >= 5.99 &&
        maxZ <= 7.01 &&
        Math.abs(minY - (tier2TopY - 0.56)) < 0.03
      ) {
        maxTroughZ = Math.max(maxTroughZ, maxZ);
      }

      if (
        mode.getX(i0) === 0 &&
        isUvInAtlasSlot(u0, v0, TERRAIN_SLOTS.cliff) &&
        Math.abs(norm.getZ(i0)) > 0.9 &&
        minX <= 22.9 &&
        maxX >= 25.1 &&
        minZ >= 6.96 &&
        maxZ <= 7.0 &&
        maxY >= 0.95 &&
        minY <= -0.44
      ) {
        hasCliffSpoutBacking = true;
      }

      if (
        mode.getX(i0) === 0 &&
        Math.abs(norm.getX(i0)) > 0.9 &&
        minZ >= 5.99 &&
        maxZ <= 7.01 &&
        maxY >= 1.45
      ) {
        if (Math.abs(minX - 23) < 0.01 && Math.abs(maxX - 23) < 0.01) {
          westWallLowY = Math.min(westWallLowY, minY);
        }
        if (Math.abs(minX - 25) < 0.01 && Math.abs(maxX - 25) < 0.01) {
          eastWallLowY = Math.min(eastWallLowY, minY);
        }
      }

      if (
        t + 5 < index.count &&
        mode.getX(i0) === 0 &&
        isUvInAtlasSlot(u0, v0, TERRAIN_SLOTS.cliff) &&
        norm.getY(i0) < 0.85 &&
        minX >= 20.5 &&
        maxX <= 27.5 &&
        minZ >= 4.5 &&
        maxZ <= 8.0
      ) {
        const tri0 = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
        const tri1 = [index.getX(t + 3), index.getX(t + 4), index.getX(t + 5)];
        const shared = tri0.filter((v) => tri1.includes(v));
        if (shared.length === 2) {
          const iTopA = tri0[0]!;
          const iTopB = tri0.find((v) => !shared.includes(v))!;
          const iBotB = shared.find((v) => v !== iTopA)!;
          const iBotA = tri1.find((v) => !shared.includes(v))!;
          for (const [topIdx, botIdx] of [
            [iTopA, iBotA],
            [iTopB, iBotB],
          ] as const) {
            const ax = pos.getX(topIdx);
            const ay = pos.getY(topIdx);
            const az = pos.getZ(topIdx);
            const bx = pos.getX(botIdx);
            const by = pos.getY(botIdx);
            const bz = pos.getZ(botIdx);
            if (Math.abs(ay - tier2TopY) < 0.02 && by < tier2TopY - 0.1) {
              const key = `${Math.round(ax * 2048)},${Math.round(az * 2048)}`;
              const list = midByTopKey.get(key) ?? [];
              list.push({ x: bx, y: by, z: bz });
              midByTopKey.set(key, list);
            } else if (ay > 0.2 && ay < tier2TopY - 0.1 && by < ay - 0.2) {
              const key = `${Math.round(ax * 2048)},${Math.round(ay * 2048)},${Math.round(az * 2048)}`;
              const list = baseByMidKey.get(key) ?? [];
              list.push({ x: bx, y: by, z: bz });
              baseByMidKey.set(key, list);
            }
          }
        }
      }
    }

    expect(midByTopKey.size).toBeGreaterThan(4);
    for (const [key, mids] of midByTopKey) {
      const ref = mids[0]!;
      for (const m of mids) {
        expect(Math.hypot(m.x - ref.x, m.y - ref.y, m.z - ref.z), `split mid vertex at ${key}`).toBeLessThan(1e-4);
      }
    }
    for (const [key, bases] of baseByMidKey) {
      const ref = bases[0]!;
      for (const b of bases) {
        expect(Math.hypot(b.x - ref.x, b.y - ref.y, b.z - ref.z), `split base vertex at ${key}`).toBeLessThan(1e-4);
      }
    }

    expect(maxTroughZ, 'elevated water trough floor should sit flush at z=7.0').toBeGreaterThanOrEqual(6.999);
    expect(hasCliffSpoutBacking, 'missing solid cliff backing wall behind waterfall spout').toBe(true);
    expect(westWallLowY, 'elevated channel west wall (x=23) should extend down to -0.10').toBeLessThanOrEqual(-0.09);
    expect(eastWallLowY, 'elevated channel east wall (x=25) should extend down to -0.10').toBeLessThanOrEqual(-0.09);
    expect(hasTier1CornerCapInShoreTile, 'missing tier-1 corner cap in shoreline tile (22, 7)').toBe(true);

    built.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });
});

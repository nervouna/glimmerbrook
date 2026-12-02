import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CROP_LIST } from '../content/crops';
import { ELEVATION_HEIGHT } from '../game/collision';
import { CropBatchRenderer } from '../render/CropMeshes';
import { LightingController } from '../render/LightingController';
import {
  PixelTextures,
  TERRAIN_ATLAS_SPEC,
  TERRAIN_SLOTS,
  computeAtlasUVRect,
} from '../render/PixelTextures';
import { buildTilledSoilGeometries } from '../render/TilledSoilGeometry';
import { LAYER_OPAQUE, LAYER_OUTLINE } from '../render/layers';
import { getTile } from '../sim/grid';
import type { TileState, ZoneState } from '../sim/state';

function createTestZone(width = 10, height = 10): ZoneState {
  const tiles: TileState[] = [];
  for (let i = 0; i < width * height; i += 1) {
    tiles.push({
      ground: 'grass',
      elevation: 0,
      tilled: false,
      watered: false,
    });
  }
  return {
    id: 'homestead',
    width,
    height,
    tiles,
    props: [],
    portals: [],
  };
}

function setTilled(
  zone: ZoneState,
  tx: number,
  ty: number,
  options: { watered?: boolean; elevation?: number } = {},
): void {
  const tile = getTile(zone, tx, ty)!;
  tile.tilled = true;
  tile.watered = options.watered ?? false;
  if (options.elevation !== undefined) {
    tile.elevation = options.elevation;
  }
}

interface VertexSample {
  x: number;
  y: number;
  z: number;
  u: number;
  v: number;
  r: number;
  g: number;
  b: number;
  wind: number;
}

function readVertices(geom: THREE.BufferGeometry): VertexSample[] {
  const pos = geom.getAttribute('position');
  const uv = geom.getAttribute('uv');
  const col = geom.getAttribute('color');
  const wind = geom.getAttribute('aWindWeight');
  const out: VertexSample[] = [];
  for (let i = 0; i < pos.count; i += 1) {
    out.push({
      x: pos.getX(i),
      y: pos.getY(i),
      z: pos.getZ(i),
      u: uv.getX(i),
      v: uv.getY(i),
      r: col.getX(i),
      g: col.getY(i),
      b: col.getZ(i),
      wind: wind.getX(i),
    });
  }
  return out;
}

describe('TilledSoilGeometry & seamless farmland beds', () => {
  it('returns null geometries and zero tile counts for an empty zone', () => {
    const zone = createTestZone(8, 8);
    const result = buildTilledSoilGeometries(zone);
    expect(result.dry).toBeNull();
    expect(result.wet).toBeNull();
    expect(result.dryTileCount).toBe(0);
    expect(result.wetTileCount).toBe(0);
  });

  it('builds a 1x1 isolated tilled mound with rounded outer corners, bevel skirt <= 0, and clamped 16x16 UVs', () => {
    const zone = createTestZone(6, 6);
    setTilled(zone, 2, 3);

    const result = buildTilledSoilGeometries(zone);
    expect(result.dry).not.toBeNull();
    expect(result.wet).toBeNull();
    expect(result.dryTileCount).toBe(1);
    expect(result.wetTileCount).toBe(0);

    const geom = result.dry!;
    expect(geom.getAttribute('position')).toBeDefined();
    expect(geom.getAttribute('normal')).toBeDefined();
    expect(geom.getAttribute('uv')).toBeDefined();
    expect(geom.getAttribute('color')).toBeDefined();
    expect(geom.getAttribute('aWindWeight')).toBeDefined();
    expect(geom.getIndex()).not.toBeNull();
    expect(geom.boundingSphere).not.toBeNull();
    expect(Number.isFinite(geom.boundingSphere!.radius)).toBe(true);

    const pos = geom.getAttribute('position');
    const norm = geom.getAttribute('normal');
    const idx = geom.getIndex()!;
    for (let i = 0; i < norm.count; i += 1) {
      const len = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
      expect(len).toBeCloseTo(1, 4);
    }
    for (let i = 0; i < idx.count; i += 1) {
      expect(idx.getX(i)).toBeLessThan(pos.count);
    }

    const verts = readVertices(geom);
    const cx = 2.5;
    const cz = 3.5;

    for (const v of verts) {
      expect(v.wind).toBe(0);
    }

    const topVerts = verts.filter((v) => v.y > 0.015);
    expect(topVerts.length).toBeGreaterThan(12);

    const cornerTopProtrusions = topVerts.filter(
      (v) => Math.abs(v.x - cx) > 0.44 && Math.abs(v.z - cz) > 0.44,
    );
    expect(cornerTopProtrusions).toHaveLength(0);

    const roundedCornerArcVerts = topVerts.filter(
      (v) => Math.abs(v.x - cx) > 0.17 && Math.abs(v.z - cz) > 0.17,
    );
    expect(roundedCornerArcVerts.length).toBeGreaterThanOrEqual(8);

    const minY = Math.min(...verts.map((v) => v.y));
    expect(minY).toBeLessThanOrEqual(0);

    const baseVerts = verts.filter((v) => v.y <= 0);
    expect(baseVerts.length).toBeGreaterThan(8);
    expect(baseVerts.some((v) => v.r < 0.95 && v.g < 0.95 && v.b < 0.95)).toBe(true);

    const expectedUv = computeAtlasUVRect(
      TERRAIN_ATLAS_SPEC,
      TERRAIN_SLOTS.tilledDry,
      (2 & 1) * 16,
      (3 & 1) * 16,
      16,
      16,
    );
    for (const v of verts) {
      expect(v.u).toBeGreaterThanOrEqual(expectedUv.u0 - 1e-6);
      expect(v.u).toBeLessThanOrEqual(expectedUv.u1 + 1e-6);
      expect(v.v).toBeGreaterThanOrEqual(expectedUv.v0 - 1e-6);
      expect(v.v).toBeLessThanOrEqual(expectedUv.v1 + 1e-6);
    }

    geom.dispose();
  });

  it('connects adjacent 2x1 and 3x3 tilled beds seamlessly across shared internal edges while keeping outer corners rounded', () => {
    const zone2x1 = createTestZone(6, 6);
    setTilled(zone2x1, 2, 2);
    setTilled(zone2x1, 3, 2);
    const res2x1 = buildTilledSoilGeometries(zone2x1);
    expect(res2x1.dryTileCount).toBe(2);
    const verts2x1 = readVertices(res2x1.dry!);
    const sharedX3TopVerts = verts2x1.filter(
      (v) => Math.abs(v.x - 3.0) < 1e-5 && v.y > 0.015,
    );
    expect(sharedX3TopVerts.length).toBeGreaterThanOrEqual(4);
    expect(
      verts2x1.filter((v) => v.y > 0.015 && v.x < 2.05 && v.z < 2.05),
    ).toHaveLength(0);
    expect(
      verts2x1.filter((v) => v.y > 0.015 && v.x > 3.95 && v.z > 2.95),
    ).toHaveLength(0);
    res2x1.dry!.dispose();

    const zone3x3 = createTestZone(8, 8);
    for (let ty = 2; ty <= 4; ty += 1) {
      for (let tx = 2; tx <= 4; tx += 1) {
        setTilled(zone3x3, tx, ty);
      }
    }
    const res3x3 = buildTilledSoilGeometries(zone3x3);
    expect(res3x3.dryTileCount).toBe(9);
    const verts3x3 = readVertices(res3x3.dry!);

    const interiorCorner3x3 = verts3x3.filter(
      (v) =>
        (Math.abs(v.x - 3.0) < 1e-5 || Math.abs(v.x - 4.0) < 1e-5) &&
        (Math.abs(v.z - 3.0) < 1e-5 || Math.abs(v.z - 4.0) < 1e-5) &&
        v.y > 0.015,
    );
    expect(interiorCorner3x3.length).toBeGreaterThanOrEqual(4);

    expect(
      verts3x3.filter((v) => v.y > 0.015 && v.x < 2.05 && v.z < 2.05),
    ).toHaveLength(0);
    expect(
      verts3x3.filter((v) => v.y > 0.015 && v.x > 4.95 && v.z > 4.95),
    ).toHaveLength(0);
    res3x3.dry!.dispose();

    const zoneElev = createTestZone(6, 6);
    setTilled(zoneElev, 2, 2, { elevation: 0 });
    setTilled(zoneElev, 3, 2, { elevation: 1 });
    const resElev = buildTilledSoilGeometries(zoneElev);
    const vertsElev = readVertices(resElev.dry!);
    const elev1Top = vertsElev.filter((v) => v.y > ELEVATION_HEIGHT);
    expect(elev1Top.length).toBeGreaterThan(0);
    const sharedAcrossCliff = vertsElev.filter(
      (v) => Math.abs(v.x - 3.0) < 1e-5 && v.y > 0.015 && v.y < 0.05,
    );
    expect(sharedAcrossCliff).toHaveLength(0);
    resElev.dry!.dispose();
  });

  it('produces curved inner-corner fillet vertices in the concave notch of an L-shaped plot', () => {
    const zone = createTestZone(6, 6);
    setTilled(zone, 2, 2);
    setTilled(zone, 3, 2);
    setTilled(zone, 2, 3);

    const res = buildTilledSoilGeometries(zone);
    expect(res.dry).not.toBeNull();
    const verts = readVertices(res.dry!);

    const notchTopVerts = verts.filter(
      (v) =>
        v.y > 0.015 &&
        v.x > 2.8 &&
        v.x < 2.99 &&
        v.z > 2.8 &&
        v.z < 2.99,
    );
    expect(notchTopVerts.length).toBeGreaterThanOrEqual(1);

    const sharpNotchTopVerts = verts.filter(
      (v) => v.y > 0.015 && Math.abs(v.x - 3.0) < 1e-5 && Math.abs(v.z - 3.0) < 1e-5,
    );
    expect(sharpNotchTopVerts).toHaveLength(0);

    const notchBevelVerts = verts.filter(
      (v) =>
        v.y <= 0 &&
        v.x > 2.95 &&
        v.x < 3.0 &&
        v.z > 2.95 &&
        v.z < 3.0,
    );
    expect(notchBevelVerts.length).toBeGreaterThanOrEqual(1);

    res.dry!.dispose();
  });

  it('connects adjacent dry and watered tiles without grass gaps and gives watered seams slight elevation and organic offset', () => {
    const zone = createTestZone(6, 6);
    setTilled(zone, 2, 2, { watered: true });
    setTilled(zone, 3, 2, { watered: false });
    setTilled(zone, 2, 3, { watered: true });
    setTilled(zone, 3, 3, { watered: false });

    const res = buildTilledSoilGeometries(zone);
    expect(res.dry).not.toBeNull();
    expect(res.wet).not.toBeNull();
    expect(res.dryTileCount).toBe(2);
    expect(res.wetTileCount).toBe(2);

    const wetVerts = readVertices(res.wet!);
    const dryVerts = readVertices(res.dry!);

    const maxWetY = Math.max(...wetVerts.map((v) => v.y));
    const maxDryY = Math.max(...dryVerts.map((v) => v.y));
    expect(maxWetY).toBeGreaterThan(maxDryY + 0.002);

    const wetSeamVerts = wetVerts.filter(
      (v) => v.y > maxDryY && v.x > 2.94 && v.x < 3.06 && v.z > 2.2 && v.z < 3.8,
    );
    expect(wetSeamVerts.length).toBeGreaterThanOrEqual(4);
    const xs = wetSeamVerts.map((v) => v.x);
    expect(Math.min(...xs)).toBeLessThan(3.0);
    expect(Math.max(...xs)).toBeGreaterThan(3.0);

    const dryUnderSeam = dryVerts.filter((v) => v.y > 0.015 && v.x < 2.97);
    expect(dryUnderSeam.length).toBeGreaterThan(0);

    const wetNorthEdgeShared = wetVerts.filter(
      (v) => v.y > 0.015 && Math.abs(v.x - 3.0) < 1e-5 && v.z < 2.15,
    );
    const dryNorthEdgeShared = dryVerts.filter(
      (v) => v.y > 0.015 && Math.abs(v.x - 3.0) < 1e-5 && v.z < 2.15,
    );
    expect(wetNorthEdgeShared.length).toBeGreaterThan(0);
    expect(dryNorthEdgeShared.length).toBeGreaterThan(0);

    res.dry!.dispose();
    res.wet!.dispose();
  });

  it('wires merged farmland beds into CropBatchRenderer with <= 6 visible meshes, LAYER_OPAQUE only, and zero geometry leaks', () => {
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const spring = textures.getSeasonBundle('spring');
    const renderer = new CropBatchRenderer(lighting.sharedUniforms, spring);

    const zone = createTestZone(8, 8);
    setTilled(zone, 2, 2, { watered: false });
    setTilled(zone, 3, 2, { watered: true });
    const tile = getTile(zone, 3, 2)!;
    const crop = CROP_LIST[0]!;
    tile.crop = {
      id: crop.id,
      growthDays: crop.daysToGrow,
      harvestable: true,
      regrowCountdown: 0,
    };

    renderer.syncFromZone(zone);

    const visibleMeshes = renderer.group.children.filter(
      (c): c is THREE.Mesh => c instanceof THREE.Mesh && c.visible,
    );
    expect(visibleMeshes.length).toBeLessThanOrEqual(6);
    expect(renderer.getActiveDrawBucketCount()).toBeLessThanOrEqual(6);

    const instancedOpaque = visibleMeshes.filter(
      (m) => m instanceof THREE.InstancedMesh && m.layers.isEnabled(LAYER_OPAQUE),
    );
    expect(instancedOpaque).toHaveLength(0);

    const tilledMeshes = visibleMeshes.filter(
      (m) => !(m instanceof THREE.InstancedMesh) && !m.layers.isEnabled(LAYER_OUTLINE),
    );
    expect(tilledMeshes).toHaveLength(2);
    for (const mesh of tilledMeshes) {
      expect(mesh.layers.isEnabled(LAYER_OPAQUE)).toBe(true);
      expect(mesh.layers.isEnabled(LAYER_OUTLINE)).toBe(false);
      expect(mesh.geometry.boundingSphere).not.toBeNull();
      expect(Number.isFinite(mesh.geometry.boundingSphere!.radius)).toBe(true);
    }

    const prevGeoms = tilledMeshes.map((m) => m.geometry);
    const disposeSpies = prevGeoms.map((g) => vi.spyOn(g, 'dispose'));

    setTilled(zone, 4, 2, { watered: false });
    renderer.syncFromZone(zone);
    for (const spy of disposeSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }

    renderer.update(0.016, 0.5);
    renderer.dispose();
    lighting.dispose();
    textures.dispose();
  });
});

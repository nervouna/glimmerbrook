import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PORCH_HEIGHT, ZONE_STAIR_RUNS } from '../game/collision';
import { LightingController } from '../render/LightingController';
import {
  GeometryBuilder,
  VALLEY_SKIRT_MARGIN,
  buildFarmhouseScene,
  buildHomesteadScene,
  v3,
} from '../render/MeshFactory';
import { NormalIdMaterial } from '../render/NormalIdMaterial';
import { PixelTextures, TERRAIN_ATLAS_SPEC } from '../render/PixelTextures';
import { PixelToonMaterial } from '../render/PixelToonMaterial';
import { PATH_DIR, PlaceableRenderer, computePathNeighborMask } from '../render/PlaceableRenderer';
import {
  TerrainGridEncoding,
  TerrainSplatMaterial,
  buildTerrainGridTexture,
  evaluateTerrainSplatWeights,
  type TerrainSplatSampleCell,
} from '../render/TerrainSplatMaterial';
import { WaterRenderer } from '../render/WaterRenderer';
import { buildCavernScene, buildQuarryScene, buildRiverbankScene, buildSquareScene } from '../render/ZoneBuilders';
import { LAYER_OPAQUE, LAYER_OUTLINE } from '../render/layers';
import { createInitialWorldState, ensureZone, getTile } from '../sim/grid';
import type { TileGround, ZoneState } from '../sim/state';

function readGridTexel(
  tex: THREE.DataTexture,
  minGridX: number,
  minGridY: number,
  tx: number,
  ty: number,
): [number, number, number, number] {
  const img = tex.image as { width: number; height: number; data: Uint8Array };
  const ix = tx - minGridX;
  const iy = ty - minGridY;
  const idx = (iy * img.width + ix) * 4;
  return [img.data[idx]!, img.data[idx + 1]!, img.data[idx + 2]!, img.data[idx + 3]!];
}

function makeBlankZone(width: number, height: number, ground: TileGround = 'grass'): ZoneState {
  return {
    id: 'homestead',
    width,
    height,
    tiles: Array.from({ length: width * height }, () => ({
      ground,
      elevation: 0,
      tilled: false,
      watered: false,
    })),
    props: [],
    portals: [],
  };
}

function signatureForPathGeometry(geom: THREE.BufferGeometry): {
  vertexCount: number;
  triangleCount: number;
  bounds: THREE.Box3;
  posHash: number;
} {
  geom.computeBoundingBox();
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  const index = geom.getIndex();
  let hash = 2166136261;
  for (let i = 0; i < pos.count; i += 1) {
    hash = Math.imul(hash ^ Math.round(pos.getX(i) * 1600), 16777619);
    hash = Math.imul(hash ^ Math.round(pos.getY(i) * 1600), 16777619);
    hash = Math.imul(hash ^ Math.round(pos.getZ(i) * 1600), 16777619);
  }
  return {
    vertexCount: pos.count,
    triangleCount: index ? index.count / 3 : pos.count / 3,
    bounds: geom.boundingBox!.clone(),
    posHash: hash >>> 0,
  };
}

describe('TerrainGridEncoding & buildTerrainGridTexture', () => {
  it('encodes material IDs, elevations, crisp architectural flags, water flags, and valley skirt dimensions', () => {
    const world = createInitialWorldState(1024);
    const homestead = world.zones.homestead;
    const minGridX = -VALLEY_SKIRT_MARGIN;
    const maxGridX = homestead.width + VALLEY_SKIRT_MARGIN;
    const minGridY = -VALLEY_SKIRT_MARGIN;
    const maxGridY = homestead.height + VALLEY_SKIRT_MARGIN;

    const tex = buildTerrainGridTexture({
      zone: homestead,
      minGridX,
      maxGridX,
      minGridY,
      maxGridY,
      getCell: (tx, ty) => {
        if (tx >= 0 && tx < homestead.width && ty >= 0 && ty < homestead.height) {
          return getTile(homestead, tx, ty);
        }
        return { ground: 'grass', elevation: 0 };
      },
      isChannel: (_tx, _ty, cell) => cell.ground === 'water' || cell.ground === 'bridge',
    });

    expect(tex.format).toBe(THREE.RGBAFormat);
    expect(tex.type).toBe(THREE.UnsignedByteType);
    expect(tex.minFilter).toBe(THREE.NearestFilter);
    expect(tex.magFilter).toBe(THREE.NearestFilter);
    expect(tex.wrapS).toBe(THREE.ClampToEdgeWrapping);
    expect(tex.wrapT).toBe(THREE.ClampToEdgeWrapping);
    expect(tex.generateMipmaps).toBe(false);
    expect(tex.flipY).toBe(false);

    const img = tex.image as { width: number; height: number; data: Uint8Array };
    expect(img.width).toBe(homestead.width + VALLEY_SKIRT_MARGIN * 2);
    expect(img.height).toBe(homestead.height + VALLEY_SKIRT_MARGIN * 2);

    // Grass meadow tile (10, 12)
    expect(readGridTexel(tex, minGridX, minGridY, 10, 12)).toEqual([
      TerrainGridEncoding.materialIds.grass,
      0,
      0,
      255,
    ]);

    // Dirt road tile (17, 15)
    expect(readGridTexel(tex, minGridX, minGridY, 17, 15)).toEqual([
      TerrainGridEncoding.materialIds.dirt,
      0,
      0,
      255,
    ]);

    // Stone north road tile (23, 3)
    expect(readGridTexel(tex, minGridX, minGridY, 23, 3)).toEqual([
      TerrainGridEncoding.materialIds.stone,
      0,
      0,
      255,
    ]);

    // Farmhouse wood porch (17, 6) -> wood + crisp flag
    const porch = readGridTexel(tex, minGridX, minGridY, 17, 6);
    expect(porch[0]).toBe(TerrainGridEncoding.materialIds.wood);
    expect(porch[2] & TerrainGridEncoding.flags.crisp).toBe(TerrainGridEncoding.flags.crisp);

    // Farmhouse footprint (17, 3) -> stone + crisp flag
    const fh = readGridTexel(tex, minGridX, minGridY, 17, 3);
    expect(fh[0]).toBe(TerrainGridEncoding.materialIds.stone);
    expect(fh[2] & TerrainGridEncoding.flags.crisp).toBe(TerrainGridEncoding.flags.crisp);

    // NW bluff elevated stone (4, 4) -> stone, elevation 1, crisp (windmill_ruin footprint)
    const bluff = readGridTexel(tex, minGridX, minGridY, 4, 4);
    expect(bluff[0]).toBe(TerrainGridEncoding.materialIds.stone);
    expect(bluff[1]).toBe(1);
    expect(bluff[2] & TerrainGridEncoding.flags.crisp).toBe(TerrainGridEncoding.flags.crisp);

    // NW stair run (7, 8) & landing (7, 7) -> crisp flag
    const hsStair = ZONE_STAIR_RUNS.find((s) => s.zoneId === 'homestead')!;
    const stairTexel = readGridTexel(tex, minGridX, minGridY, hsStair.xMin, hsStair.stairY);
    const landingTexel = readGridTexel(tex, minGridX, minGridY, hsStair.xMin, hsStair.landingY);
    expect(stairTexel[2] & TerrainGridEncoding.flags.crisp).toBe(TerrainGridEncoding.flags.crisp);
    expect(landingTexel[1]).toBe(1);
    expect(landingTexel[2] & TerrainGridEncoding.flags.crisp).toBe(TerrainGridEncoding.flags.crisp);

    // Bridge approach (17, 25) -> stone + crisp flag
    const bridgeApproach = readGridTexel(tex, minGridX, minGridY, 17, 25);
    expect(bridgeApproach[0]).toBe(TerrainGridEncoding.materialIds.stone);
    expect(bridgeApproach[2] & TerrainGridEncoding.flags.crisp).toBe(TerrainGridEncoding.flags.crisp);

    // Pond water (29, 20) -> water + water flag
    const pond = readGridTexel(tex, minGridX, minGridY, 29, 20);
    expect(pond[0]).toBe(TerrainGridEncoding.materialIds.water);
    expect(pond[2] & TerrainGridEncoding.flags.water).toBe(TerrainGridEncoding.flags.water);

    // Skirt cell (-5, -5)
    expect(readGridTexel(tex, minGridX, minGridY, -5, -5)).toEqual([
      TerrainGridEncoding.materialIds.grass,
      0,
      0,
      255,
    ]);

    tex.dispose();

    // Riverbank pier & stepping stones approaches
    const riverbank = ensureZone(world, 'riverbank');
    const rbTex = buildTerrainGridTexture({
      zone: riverbank,
      minGridX: -VALLEY_SKIRT_MARGIN,
      maxGridX: riverbank.width + VALLEY_SKIRT_MARGIN,
      minGridY: -VALLEY_SKIRT_MARGIN,
      maxGridY: riverbank.height + VALLEY_SKIRT_MARGIN,
      getCell: (tx, ty) => getTile(riverbank, tx, ty) ?? { ground: 'grass', elevation: 0 },
      isChannel: (tx, _ty, cell) =>
        (cell.ground === 'water' && cell.elevation === 0) ||
        cell.ground === 'bridge' ||
        (cell.ground === 'wood' && tx >= 14),
    });
    const pierApproach = readGridTexel(rbTex, -VALLEY_SKIRT_MARGIN, -VALLEY_SKIRT_MARGIN, 12, 12);
    expect(pierApproach[0]).toBe(TerrainGridEncoding.materialIds.dirt);
    expect(pierApproach[2] & TerrainGridEncoding.flags.crisp).toBe(TerrainGridEncoding.flags.crisp);

    const pierChannel = readGridTexel(rbTex, -VALLEY_SKIRT_MARGIN, -VALLEY_SKIRT_MARGIN, 15, 12);
    expect(pierChannel[0]).toBe(TerrainGridEncoding.materialIds.wood);
    expect(pierChannel[2] & TerrainGridEncoding.flags.crisp).toBe(TerrainGridEncoding.flags.crisp);
    expect(pierChannel[2] & TerrainGridEncoding.flags.water).toBe(TerrainGridEncoding.flags.water);

    const stepApproach = readGridTexel(rbTex, -VALLEY_SKIRT_MARGIN, -VALLEY_SKIRT_MARGIN, 10, 18);
    expect(stepApproach[0]).toBe(TerrainGridEncoding.materialIds.grass);
    expect(stepApproach[2] & TerrainGridEncoding.flags.crisp).toBe(TerrainGridEncoding.flags.crisp);
    rbTex.dispose();
  });
});

describe('TerrainSplatMaterial inheritance, seasonal swap & disposal', () => {
  it('extends PixelToonMaterial, works with NormalIdMaterial, swaps seasonal atlases, and disposes grid texture cleanly', () => {
    const world = createInitialWorldState(1024);
    const homestead = world.zones.homestead;
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const spring = textures.getSeasonBundle('spring');
    const autumn = textures.getSeasonBundle('autumn');

    const gridTex = buildTerrainGridTexture({
      zone: homestead,
      getCell: (tx, ty) => getTile(homestead, tx, ty) ?? { ground: 'grass', elevation: 0 },
    });

    let disposeCalls = 0;
    const origDispose = gridTex.dispose.bind(gridTex);
    gridTex.dispose = () => {
      disposeCalls += 1;
      origDispose();
    };

    const mat = new TerrainSplatMaterial({
      sharedUniforms: lighting.sharedUniforms,
      map: spring.terrainAtlas,
      texSize: [TERRAIN_ATLAS_SPEC.width, TERRAIN_ATLAS_SPEC.height],
      vertexColors: true,
      outlineObjectId: 1,
      terrainGridTexture: gridTex,
      gridOrigin: [-VALLEY_SKIRT_MARGIN, -VALLEY_SKIRT_MARGIN],
      gridSize: [homestead.width + VALLEY_SKIRT_MARGIN * 2, homestead.height + VALLEY_SKIRT_MARGIN * 2],
    });

    expect(mat).toBeInstanceOf(PixelToonMaterial);
    expect(mat).toBeInstanceOf(TerrainSplatMaterial);
    expect(mat.outlineObjectId).toBe(1);
    expect(mat.uniforms['uMap']?.value).toBe(spring.terrainAtlas);
    expect(mat.uniforms['uTerrainGrid']?.value).toBe(gridTex);
    expect((mat.defaultAttributeValues as unknown as Record<string, unknown>)['aTerrainMode']).toEqual([0]);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    const normalId = new NormalIdMaterial({ sharedUniforms: lighting.sharedUniforms });
    normalId.syncFromObject(mesh);
    expect(normalId.uniforms['uObjectId']?.value).toBe(1);
    expect(normalId.uniforms['uMap']?.value).toBe(spring.terrainAtlas);

    mat.setMap(autumn.terrainAtlas, [TERRAIN_ATLAS_SPEC.width, TERRAIN_ATLAS_SPEC.height]);
    expect(mat.uniforms['uMap']?.value).toBe(autumn.terrainAtlas);
    expect(mat.uniforms['uHasMap']?.value).toBe(1);

    mat.dispose();
    expect(disposeCalls).toBe(1);

    // Opt-out ownership
    const sharedGrid = buildTerrainGridTexture({
      zone: homestead,
      getCell: (tx, ty) => getTile(homestead, tx, ty) ?? { ground: 'grass', elevation: 0 },
    });
    let sharedDisposed = 0;
    const origSharedDispose = sharedGrid.dispose.bind(sharedGrid);
    sharedGrid.dispose = () => {
      sharedDisposed += 1;
      origSharedDispose();
    };
    const borrowedMat = new TerrainSplatMaterial({
      sharedUniforms: lighting.sharedUniforms,
      map: spring.terrainAtlas,
      terrainGridTexture: sharedGrid,
      gridOrigin: [-VALLEY_SKIRT_MARGIN, -VALLEY_SKIRT_MARGIN],
      gridSize: [homestead.width + VALLEY_SKIRT_MARGIN * 2, homestead.height + VALLEY_SKIRT_MARGIN * 2],
      ownsGridTexture: false,
    });
    borrowedMat.dispose();
    expect(sharedDisposed).toBe(0);
    sharedGrid.dispose();

    mesh.geometry.dispose();
    normalId.dispose();
    lighting.dispose();
    textures.dispose();
  });
});

describe('evaluateTerrainSplatWeights organic 3x3 radial kernel', () => {
  const makeGridLookup = (
    overrides: Record<string, Partial<TerrainSplatSampleCell>>,
    defaultCell: TerrainSplatSampleCell = { materialId: TerrainGridEncoding.materialIds.grass, elevation: 0 },
  ) => {
    return (tx: number, ty: number): TerrainSplatSampleCell => {
      const ov = overrides[`${tx},${ty}`];
      if (!ov) return defaultCell;
      return {
        materialId: ov.materialId ?? defaultCell.materialId,
        elevation: ov.elevation ?? defaultCell.elevation,
        crisp: ov.crisp ?? defaultCell.crisp,
      };
    };
  };

  it('preserves full widths on straight 1-tile and 2-tile roads', () => {
    const dirt = TerrainGridEncoding.materialIds.dirt;

    // Straight 1-tile vertical road along x = 5
    const oneTileMap: Record<string, Partial<TerrainSplatSampleCell>> = {};
    for (let y = 0; y <= 10; y += 1) {
      oneTileMap[`5,${y}`] = { materialId: dirt };
    }
    const getOne = makeGridLookup(oneTileMap);
    expect(evaluateTerrainSplatWeights(5.5, 5.5, getOne).dirt).toBeGreaterThan(0.9);
    expect(evaluateTerrainSplatWeights(5.03, 5.5, getOne).dirt).toBeGreaterThan(0.5);
    expect(evaluateTerrainSplatWeights(5.97, 5.5, getOne).dirt).toBeGreaterThan(0.5);
    expect(evaluateTerrainSplatWeights(4.97, 5.5, getOne).grass).toBeGreaterThan(0.5);
    expect(evaluateTerrainSplatWeights(6.03, 5.5, getOne).grass).toBeGreaterThan(0.5);

    // Straight 2-tile vertical road along x = 5..6
    const twoTileMap: Record<string, Partial<TerrainSplatSampleCell>> = {};
    for (let y = 0; y <= 10; y += 1) {
      twoTileMap[`5,${y}`] = { materialId: dirt };
      twoTileMap[`6,${y}`] = { materialId: dirt };
    }
    const getTwo = makeGridLookup(twoTileMap);
    expect(evaluateTerrainSplatWeights(6.0, 5.5, getTwo).dirt).toBeGreaterThan(0.95);
    expect(evaluateTerrainSplatWeights(5.03, 5.5, getTwo).dirt).toBeGreaterThan(0.5);
    expect(evaluateTerrainSplatWeights(6.97, 5.5, getTwo).dirt).toBeGreaterThan(0.5);
    expect(evaluateTerrainSplatWeights(4.97, 5.5, getTwo).grass).toBeGreaterThan(0.5);
    expect(evaluateTerrainSplatWeights(7.03, 5.5, getTwo).grass).toBeGreaterThan(0.5);
  });

  it('sweeps L-bend, T-junction, and 4-way crossroads into curved inner fillets and rounded outer bends', () => {
    const stone = TerrainGridEncoding.materialIds.stone;

    // L-bend: road comes down x=5 (y=3..5) and turns east along y=5 (x=5..7)
    // Inner corner is tile (6, 4); outer corner is tile (5, 5) near (5.05, 5.95)
    const lBend = makeGridLookup({
      '5,3': { materialId: stone },
      '5,4': { materialId: stone },
      '5,5': { materialId: stone },
      '6,5': { materialId: stone },
      '7,5': { materialId: stone },
    });
    const lInner = evaluateTerrainSplatWeights(6.03, 4.97, lBend);
    expect(lInner.stone).toBeGreaterThan(0.55);
    const lOuterTip = evaluateTerrainSplatWeights(5.03, 5.97, lBend);
    expect(lOuterTip.grass).toBeGreaterThan(0.55);

    // T-junction: horizontal y=5 (x=3..7), vertical stem north x=5 (y=3..4)
    const tJunc = makeGridLookup({
      '3,5': { materialId: stone },
      '4,5': { materialId: stone },
      '5,5': { materialId: stone },
      '6,5': { materialId: stone },
      '7,5': { materialId: stone },
      '5,3': { materialId: stone },
      '5,4': { materialId: stone },
    });
    expect(evaluateTerrainSplatWeights(4.97, 4.97, tJunc).stone).toBeGreaterThan(0.55);
    expect(evaluateTerrainSplatWeights(6.03, 4.97, tJunc).stone).toBeGreaterThan(0.55);

    // 4-way crossroad centered at (5, 5)
    const cross = makeGridLookup({
      '5,3': { materialId: stone },
      '5,4': { materialId: stone },
      '5,5': { materialId: stone },
      '5,6': { materialId: stone },
      '5,7': { materialId: stone },
      '3,5': { materialId: stone },
      '4,5': { materialId: stone },
      '6,5': { materialId: stone },
      '7,5': { materialId: stone },
    });
    expect(evaluateTerrainSplatWeights(4.97, 4.97, cross).stone).toBeGreaterThan(0.55);
    expect(evaluateTerrainSplatWeights(6.03, 4.97, cross).stone).toBeGreaterThan(0.55);
    expect(evaluateTerrainSplatWeights(4.97, 6.03, cross).stone).toBeGreaterThan(0.55);
    expect(evaluateTerrainSplatWeights(6.03, 6.03, cross).stone).toBeGreaterThan(0.55);
  });

  it('supports smooth stone-to-dirt transition, crisp tightening, and strict elevation isolation', () => {
    const stone = TerrainGridEncoding.materialIds.stone;
    const dirt = TerrainGridEncoding.materialIds.dirt;

    // Stone on x <= 4, Dirt on x >= 5
    const stoneDirtMap: Record<string, Partial<TerrainSplatSampleCell>> = {};
    for (let y = 0; y <= 8; y += 1) {
      for (let x = 0; x <= 4; x += 1) stoneDirtMap[`${x},${y}`] = { materialId: stone };
      for (let x = 5; x <= 9; x += 1) stoneDirtMap[`${x},${y}`] = { materialId: dirt };
    }
    const getStoneDirt = makeGridLookup(stoneDirtMap);
    const leftSide = evaluateTerrainSplatWeights(4.97, 4.5, getStoneDirt);
    const rightSide = evaluateTerrainSplatWeights(5.03, 4.5, getStoneDirt);
    expect(leftSide.grass).toBe(0);
    expect(rightSide.grass).toBe(0);
    expect(leftSide.stone).toBeGreaterThan(0.5);
    expect(rightSide.dirt).toBeGreaterThan(0.5);

    // Elevation isolation: elevated stone at (5, 5) surrounded by elevation 0 grass
    const cliffMap = makeGridLookup({
      '5,5': { materialId: stone, elevation: 1 },
    });
    const onCliffEdge = evaluateTerrainSplatWeights(5.03, 5.5, cliffMap);
    expect(onCliffEdge.stone).toBeCloseTo(1, 5);
    expect(onCliffEdge.grass).toBe(0);

    const belowCliffEdge = evaluateTerrainSplatWeights(4.97, 5.5, cliffMap);
    expect(belowCliffEdge.grass).toBeCloseTo(1, 5);
    expect(belowCliffEdge.stone).toBe(0);

    // Crisp kernel tightening around crisp-flagged architectural tiles
    const naturalStone = makeGridLookup({ '5,5': { materialId: stone, crisp: false } });
    const crispStone = makeGridLookup({ '5,5': { materialId: stone, crisp: true } });
    const natCorner = evaluateTerrainSplatWeights(5.97, 5.97, naturalStone);
    const crispCorner = evaluateTerrainSplatWeights(5.97, 5.97, crispStone);
    expect(natCorner.kernelRadius).toBeCloseTo(1.28, 4);
    expect(crispCorner.kernelRadius).toBeCloseTo(0.88, 4);
    expect(crispCorner.stone).toBeGreaterThan(natCorner.stone);
  });
});

describe('GeometryBuilder aTerrainMode & outdoor zone terrain wiring', () => {
  it('emits aTerrainMode attribute defaulting to 0 and supporting explicit 1 and 2', () => {
    const builder = new GeometryBuilder();
    builder.addQuad(v3(0, 0, 0), v3(1, 0, 0), v3(1, 0, 1), v3(0, 0, 1), v3(0, 1, 0), 0, 0, 1, 1);
    builder.addQuad(v3(1, 0, 0), v3(2, 0, 0), v3(2, 0, 1), v3(1, 0, 1), v3(0, 1, 0), 0, 0, 1, 1, 0xffffff, 0, 0, 0, 0, 1);
    builder.addQuad(v3(2, 0, 0), v3(3, 0, 0), v3(3, 0, 1), v3(2, 0, 1), v3(0, 1, 0), 0, 0, 1, 1, 0xffffff, 0, 0, 0, 0, 2);
    const geom = builder.build();
    const attr = geom.getAttribute('aTerrainMode') as THREE.BufferAttribute;
    expect(attr).toBeDefined();
    expect(attr.itemSize).toBe(1);
    expect(attr.count).toBe(12);
    expect(attr.getX(0)).toBe(0);
    expect(attr.getX(4)).toBe(1);
    expect(attr.getX(8)).toBe(2);
    geom.dispose();
  });

  it('wires TerrainSplatMaterial and tags flat grass/dirt/stone with mode 1 vs walls/stairs/porches/basins with mode 0 in all 4 outdoor zones', () => {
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
      expect(built.terrainMaterial, `${label} must extend PixelToonMaterial`).toBeInstanceOf(PixelToonMaterial);
      expect(built.terrainMaterial, `${label} must use TerrainSplatMaterial`).toBeInstanceOf(TerrainSplatMaterial);

      let terrainMesh: THREE.Mesh | null = null;
      built.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material === built.terrainMaterial) {
          terrainMesh = obj;
        }
      });
      expect(terrainMesh, `${label} terrain mesh missing`).not.toBeNull();
      expect(terrainMesh!.layers.isEnabled(LAYER_OPAQUE)).toBe(true);
      expect(terrainMesh!.layers.isEnabled(LAYER_OUTLINE)).toBe(true);

      const pos = terrainMesh!.geometry.getAttribute('position') as THREE.BufferAttribute;
      const norm = terrainMesh!.geometry.getAttribute('normal') as THREE.BufferAttribute;
      const mode = terrainMesh!.geometry.getAttribute('aTerrainMode') as THREE.BufferAttribute;
      expect(mode, `${label} missing aTerrainMode`).toBeDefined();
      expect(mode.itemSize).toBe(1);
      expect(mode.count).toBe(pos.count);

      let mode2Count = 0;
      let mode1Count = 0;
      let mode0Count = 0;
      for (let i = 0; i < mode.count; i += 1) {
        const m = mode.getX(i);
        expect(m === 0 || m === 1 || m === 2).toBe(true);
        if (m === 2) {
          mode2Count += 1;
        } else if (m === 1) {
          mode1Count += 1;
          expect(norm.getY(i)).toBeGreaterThan(0.9);
          expect(pos.getY(i)).toBeGreaterThanOrEqual(-0.01);
        } else {
          mode0Count += 1;
        }
        // Any cliff/turf wall vertex must be mode 0
        if (Math.abs(norm.getY(i)) < 0.5) {
          expect(m, `${label} wall vertex must have aTerrainMode=0`).toBe(0);
        }
        // Deep underwater basin vertices (y < -0.7) must be mode 0
        if (pos.getY(i) < -0.7) {
          expect(m, `${label} deep basin vertex must have aTerrainMode=0`).toBe(0);
        }
        // Wood porch vertices on Homestead (y === PORCH_HEIGHT) must be mode 0
        if (label === 'homestead' && Math.abs(pos.getY(i) - PORCH_HEIGHT) < 1e-4 && norm.getY(i) > 0.9) {
          expect(m, 'homestead porch wood vertex must have aTerrainMode=0').toBe(0);
        }
      }
      expect(mode1Count, `${label} needs splatted ground vertices`).toBeGreaterThan(100);
      expect(mode0Count, `${label} needs non-splatted wall/skirt/basin vertices`).toBeGreaterThan(20);
      if (label !== 'square') {
        expect(mode2Count, `${label} needs sloped shoreline bank vertices (aTerrainMode=2)`).toBeGreaterThan(20);
      }

      let meshCount = 0;
      built.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) meshCount += 1;
      });
      if (label === 'quarry') {
        expect(meshCount).toBe(26);
      } else if (label === 'square' || label === 'riverbank') {
        expect(meshCount).toBeLessThanOrEqual(28);
      }

      built.dispose();
    }

    // Farmhouse and Cavern interior floor materials remain plain PixelToonMaterial
    const fh = buildFarmhouseScene(ensureZone(world, 'farmhouse'), spring, lighting.sharedUniforms);
    const cavern = buildCavernScene(ensureZone(world, 'cavern'), spring, lighting.sharedUniforms, water);
    expect(cavern.terrainMaterial).toBeInstanceOf(PixelToonMaterial);
    expect(cavern.terrainMaterial).not.toBeInstanceOf(TerrainSplatMaterial);
    fh.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof PixelToonMaterial) {
        expect(obj.material).not.toBeInstanceOf(TerrainSplatMaterial);
      }
    });
    cavern.dispose();
    fh.dispose();

    water.dispose();
    lighting.dispose();
    textures.dispose();
  });
});

describe('PlaceableRenderer 8-neighbor path_stone & path_wood', () => {
  it('computes 8-neighbor connectivity across placeables and matching built-in terrain at the same elevation', () => {
    const zone = makeBlankZone(5, 5, 'grass');
    getTile(zone, 2, 2)!.placeable = { id: 'path_stone' };
    // N: placeable path_stone
    getTile(zone, 2, 1)!.placeable = { id: 'path_stone' };
    // E: built-in stone terrain at same elevation
    getTile(zone, 3, 2)!.ground = 'stone';
    // SE: built-in stone terrain at elevated cliff (should NOT connect)
    getTile(zone, 3, 3)!.ground = 'stone';
    getTile(zone, 3, 3)!.elevation = 1;
    // NE: diagonal placeable path_stone
    getTile(zone, 3, 1)!.placeable = { id: 'path_stone' };
    // W: mismatched path_wood (should NOT connect)
    getTile(zone, 1, 2)!.placeable = { id: 'path_wood' };

    const stoneMask = computePathNeighborMask(zone, 2, 2, 'path_stone');
    expect(stoneMask & PATH_DIR.N).toBe(PATH_DIR.N);
    expect(stoneMask & PATH_DIR.E).toBe(PATH_DIR.E);
    expect(stoneMask & PATH_DIR.NE).toBe(PATH_DIR.NE);
    expect(stoneMask & PATH_DIR.SE).toBe(0);
    expect(stoneMask & PATH_DIR.W).toBe(0);

    // Wood path matches adjacent wood terrain at same elevation
    getTile(zone, 0, 2)!.ground = 'wood';
    const woodMask = computePathNeighborMask(zone, 1, 2, 'path_wood');
    expect(woodMask & PATH_DIR.W).toBe(PATH_DIR.W);
    expect(woodMask & PATH_DIR.E).toBe(0);
  });

  it('builds distinct finite organic 8-neighbor geometries for isolated, straight, L-bend, T-junction, and 4-way crossroads while keeping draw calls unchanged', () => {
    const lighting = new LightingController();
    const renderer = new PlaceableRenderer(lighting.sharedUniforms);

    const buildLayout = (pathId: 'path_stone' | 'path_wood', coords: ReadonlyArray<readonly [number, number]>) => {
      const zone = makeBlankZone(7, 7, 'grass');
      for (const [x, y] of coords) {
        getTile(zone, x, y)!.placeable = { id: pathId };
      }
      renderer.syncFromZone(zone, 'spring', 0);
      expect(renderer.getMeshCount()).toBeLessThanOrEqual(4);
      let pathMesh: THREE.Mesh | null = null;
      renderer.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !(obj instanceof THREE.InstancedMesh)) {
          pathMesh = obj;
        }
      });
      expect(pathMesh).not.toBeNull();
      return signatureForPathGeometry(pathMesh!.geometry);
    };

    for (const pathId of ['path_stone', 'path_wood'] as const) {
      const isolated = buildLayout(pathId, [[3, 3]]);
      const straightNS = buildLayout(pathId, [[3, 2], [3, 3], [3, 4]]);
      const straightEW = buildLayout(pathId, [[2, 3], [3, 3], [4, 3]]);
      const lBend = buildLayout(pathId, [[3, 2], [3, 3], [4, 3]]);
      const lBendWithDiag = buildLayout(pathId, [[3, 2], [3, 3], [4, 3], [4, 2]]);
      const tJunction = buildLayout(pathId, [[2, 3], [3, 3], [4, 3], [3, 2]]);
      const crossroad = buildLayout(pathId, [[3, 2], [4, 3], [3, 4], [2, 3], [3, 3]]);

      const all = [isolated, straightNS, straightEW, lBend, lBendWithDiag, tJunction, crossroad];
      for (const sig of all) {
        expect(sig.vertexCount).toBeGreaterThan(20);
        expect(sig.triangleCount).toBeGreaterThan(10);
        expect(Number.isFinite(sig.bounds.min.x)).toBe(true);
        expect(Number.isFinite(sig.bounds.max.y)).toBe(true);
        expect(sig.bounds.min.y).toBeGreaterThanOrEqual(-0.01);
        expect(sig.bounds.max.y).toBeLessThanOrEqual(0.2);
      }

      // Every configuration produces distinct vertex layout
      expect(straightNS.posHash).not.toBe(isolated.posHash);
      expect(straightEW.posHash).not.toBe(straightNS.posHash);
      expect(lBend.posHash).not.toBe(straightNS.posHash);
      expect(lBendWithDiag.posHash).not.toBe(lBend.posHash);
      expect(tJunction.posHash).not.toBe(lBend.posHash);
      expect(crossroad.posHash).not.toBe(tJunction.posHash);

      // Adjacent matching built-in ground also produces connected layout distinct from isolated
      const terrainZone = makeBlankZone(7, 7, 'grass');
      getTile(terrainZone, 3, 3)!.placeable = { id: pathId };
      getTile(terrainZone, 3, 2)!.ground = pathId === 'path_stone' ? 'stone' : 'wood';
      renderer.syncFromZone(terrainZone, 'spring', 0);
      let terrainConnectedMesh: THREE.Mesh | null = null;
      renderer.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !(obj instanceof THREE.InstancedMesh)) {
          terrainConnectedMesh = obj;
        }
      });
      const terrainConnectedSig = signatureForPathGeometry(terrainConnectedMesh!.geometry);
      expect(terrainConnectedSig.posHash).not.toBe(isolated.posHash);
    }

    renderer.dispose();
    lighting.dispose();
  });
});

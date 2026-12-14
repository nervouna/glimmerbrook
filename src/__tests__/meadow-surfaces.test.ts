import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PALETTE } from '../content/palette';
import { LightingController } from '../render/LightingController';
import {
  ARCH_SLOTS,
  FOLIAGE_SLOTS,
  PixelTextures,
  SLOT_GUTTER_PX,
  SLOT_INNER_SIZE,
  SLOT_STRIDE_PX,
  TERRAIN_SLOTS,
  TEXELS_PER_TILE,
  type AtlasSlot,
} from '../render/PixelTextures';
import {
  TerrainGridEncoding,
  buildTerrainGridTexture,
  createZoneTerrainSplatMaterial,
  evaluateTerrainSplatWeights,
} from '../render/TerrainSplatMaterial';
import { createInitialWorldState, ensureZone, getTile } from '../sim/grid';

const seasons = ['spring', 'summer', 'autumn', 'winter'] as const;

function pixels(texture: THREE.Texture) {
  return texture.image as { data: Uint8Array; width: number; height: number };
}

function rgb(texture: THREE.Texture, x: number, y: number) {
  const { data, width } = pixels(texture);
  const i = (y * width + x) * 4;
  return (data[i]! << 16) + (data[i + 1]! << 8) + data[i + 2]!;
}

function slotColors(texture: THREE.Texture, slot: AtlasSlot) {
  const colors: number[] = [];
  const ox = slot.col * SLOT_STRIDE_PX + SLOT_GUTTER_PX;
  const oy = slot.row * SLOT_STRIDE_PX + SLOT_GUTTER_PX;
  for (let y = 0; y < SLOT_INNER_SIZE; y++) {
    for (let x = 0; x < SLOT_INNER_SIZE; x++) {
      colors.push(rgb(texture, ox + x, oy + y));
    }
  }
  return colors;
}

function makeFarm() {
  const zone = createInitialWorldState(1024).zones.homestead;
  const textures = new PixelTextures();
  const lighting = new LightingController();
  const material = createZoneTerrainSplatMaterial({
    zone,
    getCell: (x, y) => getTile(zone, x, y),
    terrainAtlas: textures.getSeasonBundle('spring').terrainAtlas,
    sharedUniforms: lighting.sharedUniforms,
  });
  return {
    material,
    textures,
    dispose() {
      material.dispose();
      lighting.dispose();
      textures.dispose();
    },
  };
}

describe('Seasonal meadow paint', () => {
  it('reproduces native world tiles and changes clustered accents on each atlas swap', () => {
    const farm = makeFarm();
    const copy = makeFarm();
    const accents = [PALETTE.blossomLight, PALETTE.sunflowerGold, PALETTE.mapleCrimson, PALETTE.iceBlue];
    const maps = new Set<THREE.Texture>();
    let disposals = 0;
    for (const [index, season] of seasons.entries()) {
      farm.material.setMap(farm.textures.getSeasonBundle(season).terrainAtlas);
      copy.material.setMap(copy.textures.getSeasonBundle(season).terrainAtlas);
      const paint = farm.material.uniforms.uMeadow?.value as THREE.DataTexture;
      expect(paint).toBeInstanceOf(THREE.DataTexture);
      maps.add(paint);
      paint.addEventListener('dispose', () => disposals++);
      expect(paint.wrapS).toBe(THREE.RepeatWrapping);
      expect(paint.wrapT).toBe(THREE.RepeatWrapping);
      expect(paint.magFilter).toBe(THREE.LinearFilter);
      expect(paint.minFilter).toBe(THREE.LinearFilter);
      expect(paint.generateMipmaps).toBe(false);
      expect(paint.colorSpace).toBe(THREE.SRGBColorSpace);
      const { data, width, height } = pixels(paint);
      expect(width).toBeGreaterThanOrEqual(16 * TEXELS_PER_TILE);
      expect(width).toBe(height);
      const repeated = pixels(copy.material.uniforms.uMeadow!.value).data;
      expect(data.length).toBe(repeated.length);
      expect(data.every((value, i) => value === repeated[i])).toBe(true);
      const accent = Number.parseInt(accents[index]!.slice(1), 16);
      const tiles = width / TEXELS_PER_TILE;
      const counts = new Array<number>(tiles * tiles).fill(0);
      let sameAcrossTile = 0;
      let sameAcrossField = 0;
      let pebbles = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const color = rgb(paint, x, y);
          const tile = Math.floor(y / TEXELS_PER_TILE) * tiles + Math.floor(x / TEXELS_PER_TILE);
          if (color === accent) counts[tile]!++;
          if (data[(y * width + x) * 4 + 3]! > 128) pebbles++;
          if (color === rgb(paint, (x + 16) % width, y)) sameAcrossTile++;
          if (color === rgb(paint, (x + 128) % width, y)) sameAcrossField++;
        }
      }
      expect(Math.max(...counts)).toBeGreaterThanOrEqual(3);
      expect(counts.filter(n => n > 0).length).toBeGreaterThan(10);
      expect(counts.filter(n => n === 0).length).toBeGreaterThan(counts.length * 0.6);
      expect(sameAcrossTile).toBeGreaterThan(sameAcrossField + width * height * 0.08);
      expect(pebbles).toBeGreaterThan(100);
      expect(pebbles).toBeLessThan(width * height * 0.04);
    }
    expect(maps.size).toBe(4);
    farm.material.setMap(farm.textures.getSeasonBundle('spring').terrainAtlas);
    expect(maps.has(farm.material.uniforms.uMeadow!.value)).toBe(true);
    farm.dispose();
    copy.dispose();
    expect(disposals).toBe(4);
  });

  it('groups related pixels on foliage, gravel and beams and varies slate and clay faces', () => {
    const textures = new PixelTextures();
    for (const season of seasons) {
      const { foliageAtlas, archAtlas, terrainAtlas } = textures.getSeasonBundle(season);
      for (const [name, colors] of Object.entries({
        leafCanopy: slotColors(foliageAtlas, FOLIAGE_SLOTS.leafCanopy),
        pineNeedles: slotColors(foliageAtlas, FOLIAGE_SLOTS.pineNeedles),
        accentCanopy: slotColors(foliageAtlas, FOLIAGE_SLOTS.accentCanopy),
        wildflower: slotColors(foliageAtlas, FOLIAGE_SLOTS.wildflower),
        dirt: slotColors(terrainAtlas, TERRAIN_SLOTS.dirt),
        basin: slotColors(terrainAtlas, TERRAIN_SLOTS.basin),
        cedarPlanks: slotColors(archAtlas, ARCH_SLOTS.cedarPlanks),
      })) {
        const isolated = colors.filter((color, i) =>
          [i - 1, i + 1, i - 32, i + 32].every(j => colors[j] !== color));
        expect(isolated.length, `${season} ${name}`).toBeLessThan(colors.length * 0.10);
        expect(new Set(colors).size, `${season} ${name}`).toBeGreaterThanOrEqual(4);
      }
      for (const slot of [ARCH_SLOTS.slateTrim, ARCH_SLOTS.roofTerracotta]) {
        const colors = slotColors(archAtlas, slot);
        expect(new Set(colors).size).toBeGreaterThanOrEqual(6);
        expect(colors.slice(0, 256)).not.toEqual(colors.slice(512, 768));
      }
    }
    textures.dispose();
  });

  it('copies both bilinear gutter rings including corners, clamping non-repeating art', () => {
    const textures = new PixelTextures();
    for (const season of seasons) {
      const { terrainAtlas, archAtlas, foliageAtlas } = textures.getSeasonBundle(season);
      for (const [texture, slots] of [
        [terrainAtlas, TERRAIN_SLOTS], [archAtlas, ARCH_SLOTS], [foliageAtlas, FOLIAGE_SLOTS],
      ] as const) {
        const { data, width } = pixels(texture);
        for (const [name, slot] of Object.entries(slots)) {
          const clamp = ['cliff', 'timberDoor', 'tradeSigns', 'grassTuft'].includes(name);
          const source = (p: number) => clamp ? Math.min(31, Math.max(0, p)) : (p + 32) % 32;
          const offset = (x: number, y: number) =>
            ((slot.row * 36 + 2 + y) * width + slot.col * 36 + 2 + x) * 4;
          for (let y = -2; y < 34; y++) {
            for (let x = -2; x < 34; x++) {
              if (x >= 0 && y >= 0 && x < 32 && y < 32) continue;
              const dest = offset(x, y);
              const src = offset(source(x), source(y));
              for (let c = 0; c < 4; c++) {
                if (data[dest + c] !== data[src + c]) throw new Error(`${season} ${name} gutter ${x},${y}`);
              }
            }
          }
        }
      }
    }
    textures.dispose();
  });
});

describe('Protected terrain boundaries', () => {
  it('marks complete portal footprints in every outdoor grid', () => {
    const world = createInitialWorldState(1024);
    for (const id of ['homestead', 'riverbank', 'square', 'quarry'] as const) {
      const zone = ensureZone(world, id);
      const grid = buildTerrainGridTexture({ zone, margin: 0, getCell: (x, y) => getTile(zone, x, y) });
      for (const portal of zone.portals) {
        for (let y = portal.y; y < portal.y + portal.height; y++) {
          for (let x = portal.x; x < portal.x + portal.width; x++) {
            const flags = pixels(grid).data[(y * zone.width + x) * 4 + 2]!;
            expect(flags & TerrainGridEncoding.flags.crisp, portal.id).toBe(1);
          }
        }
      }
      grid.dispose();
    }
  });

  it('keeps protected corners pure and excludes them from adjacent roads', () => {
    for (const materialId of [0, 1, 2]) {
      const getCell = (x: number, y: number) => {
        if (x === 0 && y === 0) return { materialId, elevation: 0, crisp: true };
        return { materialId: (materialId + 1) % 3, elevation: 0 };
      };
      const key = (['grass', 'dirt', 'stone'] as const)[materialId]!;
      for (const x of [0.01, 0.99]) {
        for (const y of [0.01, 0.99]) {
          expect(evaluateTerrainSplatWeights(x, y, getCell)[key]).toBe(1);
          expect(evaluateTerrainSplatWeights(x, y - 1, getCell)[key]).toBe(0);
        }
      }
    }
  });

  it('uses the derivative-clamped world lattice for paint and keeps protected and fallback paths separate', () => {
    const farm = makeFarm();
    const shader = farm.material.fragmentShader;
    expect(shader).toContain('vWorldPos.xz * 16.0');
    expect(shader).toContain('fwidth(terrainP)');
    expect(shader).toContain('texture2D(uMeadow, terrainSnappedPx /');
    expect(shader).toContain('samplePixelSharp(uMap, vUv, uTexSize)');
    expect(shader).toContain('baseInfo.z > 0.5');
    expect(shader).toContain('nInfo.z > 0.5');
    expect(shader).toContain('uFarm');
    expect(shader).not.toMatch(/hash21\((terrainPx|px)\b/);
    farm.dispose();
  });
});

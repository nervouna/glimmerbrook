import { getTile } from '../sim/grid';
import { hashSeed } from '../sim/rng';
import type { ZoneState } from '../sim/state';
import type { GeometryBuilder } from './GeometryBuilder';
import type { TrackedClutterEntry } from './MeshFactory';
import type { NaturalTerrainField } from './NaturalTerrainBuilder';
import { FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS } from './PixelTextures';

export function addFlowerSpray(builder: GeometryBuilder, x: number, y: number, z: number, spread = 1) {
  const leaves = FOLIAGE_SLOTS.leafCanopy;
  const petals = FOLIAGE_SLOTS.wildflower;
  const wind = { windBaseY: y };
  builder.addTiledBox(x, y + 0.0625, z, 0.5 * spread, 0.1875, 0.25, FOLIAGE_ATLAS_SPEC, leaves, 0xffffff, wind);
  for (const [dx, dy, dz] of [[-3, 2, 1], [0, 3, -1], [3, 1, 0]] as const) {
    const bx = x + dx * spread / 16;
    const by = y + dy / 16;
    const bz = z + dz / 16;
    builder.addTiledBox(bx, by, bz, 0.1875, 0.125, 0.1875, FOLIAGE_ATLAS_SPEC, leaves, 0xffffff, wind);
    builder.addTiledBox(bx, by + 0.0625, bz + 0.0625, 0.125, 0.125, 0.125, FOLIAGE_ATLAS_SPEC, petals, 0xffffff, wind);
  }
}

export function addTrailingVine(builder: GeometryBuilder, x: number, top: number, z: number, direction: number) {
  for (const [dx, dy, width] of [[0, 0, 5], [2, 2, 4], [1, 4, 3], [0, 6, 3], [1, 8, 2]] as const) {
    const cx = x + direction * dx / 16;
    const cy = top - dy / 16;
    builder.addTiledBox(cx, cy, z, width / 16, 0.1875, 0.125, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.leafCanopy);
    if (dy === 2 || dy === 6) {
      builder.addTiledBox(cx, cy, z + 0.0625, 0.125, 0.125, 0.125, FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS.wildflower,
        0xffffff, { windBaseY: cy - 0.125 });
    }
  }
}

const directions = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const vergeTufts = [[-0.1875, 0.25, 0.55], [0, 0.1875, 0.9], [0.125, 0.3125, 0.65]] as const;

export function addVergeGrass(
  zone: ZoneState,
  terrain: NaturalTerrainField,
  grass: TrackedClutterEntry[],
  tx: number,
  ty: number,
) {
  const tile = getTile(zone, tx, ty);
  if (!tile || tile.elevation || tile.obstacle || tile.forage || tile.digSpot) return;
  for (const [dx, dz] of directions) {
    const edge = getTile(zone, tx + dx, ty + dz);
    if (!edge) continue;
    const bank = edge.ground === 'water';
    const path = edge.ground === 'stone' || edge.ground === 'dirt';
    const fence = edge.placeable?.id === 'fence';
    if (!fence && !bank && !path) continue;
    if (!fence && hashSeed(tx, ty) % 13 >= (bank ? 5 : 3)) continue;

    for (const [along, inset, scale] of vergeTufts) {
      const x = tx + 0.5 + dx * (0.5 - inset) - dz * along;
      const z = ty + 0.5 + dz * (0.5 - inset) + dx * along;
      const y = terrain.sampleTerrainY(x, z);
      if (y >= -0.02) grass.push({ x, y, z, scale, rot: tx + ty + along * 8, tx, ty });
    }
    return;
  }
}

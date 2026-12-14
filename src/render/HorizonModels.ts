import { PALETTE as p } from '../content/palette';
import type { SeededRng } from '../sim/rng';
import type { Season } from '../sim/state';
import { GeometryBuilder, v3, type Vec3Tuple } from './GeometryBuilder';
import {
  ARCH_ATLAS_SPEC as arch, ARCH_SLOTS as wood, FOLIAGE_ATLAS_SPEC as foliage,
  FOLIAGE_SLOTS, computeAtlasUVRect, TEXELS_PER_TILE,
} from './PixelTextures';

export const WINDOW = 4;
export const CROWN = 5;

class CrownBuilder extends GeometryBuilder {
  override addVertex(point: Vec3Tuple, normal: Vec3Tuple, u: number, v: number, color: string | number = 0xffffff) {
    return super.addVertex(point, normal, u, v, color, 0, CROWN);
  }
}

export function addGroveTree(
  mesh: GeometryBuilder, base: Vec3Tuple, season: Season, rng: SeededRng, pine: boolean,
) {
  const { x, y, z } = base;
  const scale = 0.68 + rng.next() * 0.6;
  const radius = scale * (0.86 + rng.next() * 0.18);
  const lean = (rng.next() - 0.5) * 0.35;
  const tint = rng.pick([0xffffff, 0xe5edf3, 0xf5ecd7]);
  const tips = season === 'winter' ? p.snowHighlight : tint;
  mesh.addHexPrism(x, y - 0.5, y + 1.8 * scale, z, 0.26 * scale, 0.14 * scale, arch, wood.treeBark);
  const crown = new CrownBuilder();
  if (pine) {
    const slot = FOLIAGE_SLOTS.pineNeedles;
    const needles = (bottom: number, top: number, width: number, shift: number, color: string | number) => {
      crown.addHexPrism(x + shift, y + bottom * scale, y + top * scale, z - shift * 0.5,
        radius * width, radius * width * 0.35, foliage, slot, color, { capTop: true });
    };
    needles(0.85, 1.92, 1, 0, 0xc9d5cd);
    needles(1.53, 2.55, 0.81, lean * 0.5, tint);
    needles(2.18, 3.2, 0.54, lean, tips);
  } else {
    const slot = rng.chance(0.27) ? FOLIAGE_SLOTS.accentCanopy : FOLIAGE_SLOTS.leafCanopy;
    const angle = rng.next() * Math.PI * 2;
    crown.addVoxelPuff(x, y + 1.96 * scale, z, radius, 0.76 * scale, foliage, slot, tint);
    crown.addVoxelPuff(x + Math.cos(angle) * radius * 0.66, y + 1.78 * scale,
      z + Math.sin(angle) * radius * 0.66, radius * 0.54, 0.46 * scale, foliage, slot, tint);
    crown.addHexPrism(x + lean, y + 2.36 * scale, y + 3.06 * scale, z - lean,
      radius * 0.75, radius * 0.36, foliage, slot, tips, { capTop: true });
  }
  mesh.append(crown);
}

export function addHillFarm(mesh: GeometryBuilder, base: Vec3Tuple, season: Season, variant: number) {
  const { x, y, z } = base;
  const half = [1.5, 1.125, 1.875, 1.375][variant]!;
  const pitch = [1.12, 1.36, 0.88, 1.22][variant]!;
  const wall = variant % 2 === 0 ? wood.plasterTimber : wood.cedarPlanks;
  const eave = y + 1.75;
  const peak = eave + pitch;
  const span = half + 0.25;
  mesh.addTiledBox(x, y - 0.375, z, half * 2 + 0.125, 1.25, 2.125, arch, wood.dressedStone);
  mesh.addTiledBox(x, y + 1, z, half * 2, 1.5, 2, arch, wall);
  const gable = computeAtlasUVRect(arch, wood.cedarPlanks, 0, 0, 32, pitch * TEXELS_PER_TILE);
  for (const sign of [-1, 1]) {
    const end = x + sign * half;
    const side = v3(sign, 0, 0);
    mesh.addOrientedTriangle(v3(end, eave, z - 1), v3(end, eave, z + 1), v3(end, peak, z),
      side, side, side, gable.u0, gable.v1, gable.u1, gable.v1, (gable.u0 + gable.u1) / 2, gable.v0);
    mesh.addSlopedRoofSlab(x - span, x + span, eave - pitch * 0.25, peak,
      z + sign * 1.25, z, 0.125, arch, wood.roofTerracotta, {
        roofColor: variant === 2 ? 0xcad3db : 0xffffff,
        trimSlot: wood.slateTrim, trimColor: 0xffffff, soffitColor: 0xffffff,
      });
    const front = v3(0, 0, sign);
    const count = variant === 1 ? 1 : 2;
    for (let i = 0; i < count; i++) {
      const cx = x + (i - (count - 1) / 2) * half;
      mesh.addTiledBox(cx, y + 0.9375, z + sign * 1.03125, 0.875, 0.875, 0.125, arch, wood.slateTrim);
      mesh.addTiledBox(cx, y + 0.5, z + sign * 1.125, 1, 0.125, 0.25, arch, wood.cedarPlanks);
      for (const offset of [-0.3125, 0.0625]) {
        const left = cx + offset;
        const face = z + sign * 1.125;
        mesh.addQuad(v3(left, y + 0.625, face), v3(left + 0.25, y + 0.625, face),
          v3(left + 0.25, y + 1.25, face), v3(left, y + 1.25, face), front,
          0, 0, 1, 1, p.warmLantern, 0, 0, 0, 0, WINDOW);
      }
    }
  }
  const ridge = season === 'winter' ? p.snowHighlight : p.roofTerracotta;
  mesh.addTiledBox(x, peak, z, span * 2 + 0.125, 0.1875, 0.25, arch, wood.roofTerracotta, ridge);
  if (variant !== 2) {
    const chimney = x + (variant === 1 ? -0.5 : 0.75);
    mesh.addTiledBox(chimney, peak - 0.375, z + 0.5, 0.4375, 1.625, 0.4375, arch, wood.dressedStone);
    mesh.addTiledBox(chimney, peak + 0.4375, z + 0.5, 0.5625, 0.1875, 0.5625, arch, wood.slateTrim);
  }
}

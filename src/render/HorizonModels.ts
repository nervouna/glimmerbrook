import { PALETTE as p, SEASONAL_PRESETS } from '../content/palette';
import type { SeededRng } from '../sim/rng';
import type { Season } from '../sim/state';
import { GeometryBuilder, v3, type Vec3Tuple } from './GeometryBuilder';

export const WINDOW = 4;
const up = v3(0, 1, 0);

function tier(
  mesh: GeometryBuilder, base: Vec3Tuple, bottom: number, top: number,
  radius: number, crown: number, sides: number, color: string,
) {
  const { x, y, z } = base;
  const point = (angle: number, r: number, h: number) =>
    v3(x + r * Math.sin(angle), y + h, z + r * Math.cos(angle));
  for (let i = 0; i < sides; i++) {
    const a = i * Math.PI * 2 / sides;
    const b = (i + 1) * Math.PI * 2 / sides;
    const normal = v3(Math.sin((a + b) / 2), 0, Math.cos((a + b) / 2));
    mesh.addQuad(point(a, radius, bottom), point(b, radius, bottom),
      point(b, crown, top), point(a, crown, top), normal, 0, 0, 1, 1, color);
    if (crown > 0.1) {
      mesh.addOrientedTriangle(point(a, crown, top), point(b, crown, top), v3(x, y + top, z),
        up, up, up, 0, 0, 1, 0, 0, 1, color, color, color);
    }
  }
}

export function addGroveTree(
  mesh: GeometryBuilder, base: Vec3Tuple, season: Season, rng: SeededRng, pine: boolean,
) {
  const palette = SEASONAL_PRESETS[season];
  const height = 1.7 + rng.next() * 2.6;
  const width = height * (pine ? 0.26 : 0.36);
  const leaf = rng.pick([palette.foliageDark, palette.grassMid, palette.accent, palette.foliageDark]);
  const needles = rng.pick([p.springForestDeep, p.winterPine, p.springLeafDark]);
  const green = pine ? needles : leaf;
  const top = season === 'winter' ? p.snowHighlight : green;
  tier(mesh, base, -0.45, height * 0.53, 0.16, 0.1, 4, p.warmBark);
  if (pine) {
    tier(mesh, base, height * 0.2, height * 0.7, width, width * 0.22, 5, needles);
    tier(mesh, base, height * 0.46, height, width * 0.8, 0.0625, 5, top);
  } else {
    tier(mesh, base, height * 0.28, height * 0.65, width * 0.56, width, 6, palette.foliageDeep);
    tier(mesh, base, height * 0.65, height, width, width * 0.55, 6, top);
  }
}

export function addHillFarm(mesh: GeometryBuilder, base: Vec3Tuple, season: Season) {
  const point = (x: number, y: number, z: number) => v3(base.x + x, base.y + y, base.z + z);
  for (const sign of [-1, 1]) {
    const front = v3(0, 0, sign);
    const side = v3(sign, 0, 0);
    mesh.addQuad(point(-1.5, -1.5, sign), point(1.5, -1.5, sign),
      point(1.5, 1.5, sign), point(-1.5, 1.5, sign), front, 0, 0, 1, 1, p.creamPlaster);
    mesh.addQuad(point(sign * 1.5, -1.5, -1), point(sign * 1.5, -1.5, 1),
      point(sign * 1.5, 1.5, 1), point(sign * 1.5, 1.5, -1), side, 0, 0, 1, 1, p.warmCedar);
    mesh.addOrientedTriangle(point(sign * 1.5, 1.5, -1), point(sign * 1.5, 1.5, 1),
      point(sign * 1.5, 2.5, 0), side, side, side, 0, 0, 1, 0, 0, 1, p.warmBark, p.warmBark, p.warmBark);
    const roof = season === 'winter' ? p.snowHighlight : p.roofTerracotta;
    mesh.addQuad(point(-1.75, 1.25, sign * 1.25), point(1.75, 1.25, sign * 1.25),
      point(1.75, 2.5, 0), point(-1.75, 2.5, 0), up, 0, 0, 1, 1, roof);
    for (const x of [-1, 0.5]) {
      const z = sign * 1.0625;
      mesh.addQuad(point(x, 0.5, z), point(x + 0.5, 0.5, z),
        point(x + 0.5, 1, z), point(x, 1, z), front,
        0, 0, 1, 1, p.warmLantern, 0, 0, 0, 0, WINDOW);
    }
  }
  tier(mesh, point(0.875, 0, 0.375), 1.5, 2.875, 0.3125, 0.3125, 4, p.slate);
}

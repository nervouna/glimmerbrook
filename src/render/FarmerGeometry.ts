import { FARMER_SCALE, type Block } from '../content/farmerArt';
import { GeometryBuilder, v3 } from './GeometryBuilder';

export function farmerGeometry(blocks: readonly Block[]) {
  const mesh = new GeometryBuilder();
  for (const [color, x, y, z, width, height, depth = 0] of blocks) {
    const left = (x - width / 2) / FARMER_SCALE;
    const right = (x + width / 2) / FARMER_SCALE;
    const base = y / FARMER_SCALE;
    const top = (y + height) / FARMER_SCALE;
    const back = (z - depth / 2) / FARMER_SCALE;
    const front = (z + depth / 2) / FARMER_SCALE;

    for (const side of [-1, 1]) {
      if (height && (depth || side === Math.sign(z))) {
        const plane = side > 0 ? front : back;
        mesh.addQuad(
          v3(left, base, plane), v3(right, base, plane), v3(right, top, plane), v3(left, top, plane),
          v3(0, 0, side), 0, 0, 0, 0, color,
        );
      }
      if (depth && (height || side > 0)) {
        const plane = side > 0 ? top : base;
        mesh.addQuad(
          v3(left, plane, back), v3(right, plane, back), v3(right, plane, front), v3(left, plane, front),
          v3(0, side, 0), 0, 0, 0, 0, color,
        );
      }
      if (height && depth) {
        const plane = side > 0 ? right : left;
        mesh.addQuad(
          v3(plane, base, back), v3(plane, base, front), v3(plane, top, front), v3(plane, top, back),
          v3(side, 0, 0), 0, 0, 0, 0, color,
        );
      }
    }
  }
  return mesh.build();
}

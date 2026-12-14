import { PALETTE } from '../content/palette';
import { type GeometryBuilder, v3 } from './GeometryBuilder';
import { ARCH_ATLAS_SPEC, ARCH_SLOTS, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS } from './PixelTextures';
import { addFlowerSpray, addTrailingVine } from './ValleyPlantings';

const { canvas, cedarPlanks, dressedStone, slateTrim, tradeSigns } = ARCH_SLOTS;

function addTradeSign(roof: GeometryBuilder, x: number, z: number, shop: 'seeds' | 'forge') {
  const offset = shop === 'seeds' ? 0 : 16;
  const frame = shop === 'seeds' ? cedarPlanks : slateTrim;
  for (const dx of [-0.4375, 0.4375]) {
    roof.addTiledBox(x + dx, 2.125, z, 0.125, 0.625, 0.125, ARCH_ATLAS_SPEC, frame);
  }
  roof.addTiledBox(x, 2.75, z, 1.125, 1.125, 0.1875, ARCH_ATLAS_SPEC, frame);
  roof.addTiledBox(x, 3.375, z, 1.375, 0.125, 0.3125, ARCH_ATLAS_SPEC, canvas, PALETTE.warmCedar);
  roof.addTiledFace(v3(x - 0.5, 3.25, z + 0.1), v3(1, 0, 0), v3(0, -1, 0), 1, 1,
    v3(0, 0, 1), ARCH_ATLAS_SPEC, tradeSigns, 0xffffff, offset);
}

export function addProduceStall(
  body: GeometryBuilder, roof: GeometryBuilder, garden: GeometryBuilder, snow: GeometryBuilder,
  x: number, front: number,
) {
  body.addTiledBox(x, 0.0625, front - 0.5, 5.5, 0.125, 1, ARCH_ATLAS_SPEC, cedarPlanks);
  for (const side of [-1, 1]) {
    const post = x + 2.5625 * side;
    body.addTiledBox(post, 1, front - 0.1875, 0.125, 1.875, 0.125, ARCH_ATLAS_SPEC, cedarPlanks);
    addTrailingVine(garden, post, 1.75, front - 0.0625, -side);
    addFlowerSpray(garden, post, 0.125, front - 0.25);
  }
  for (let i = -5; i <= 5; i += 1) {
    const cx = x + i * 0.5;
    const stripe = i % 2 === 0 ? PALETTE.summerEmerald : PALETTE.creamPlaster;
    roof.addSlopedRoofSlab(cx - 0.25, cx + 0.25, 1.9375, 2.3125, front + 0.125, front - 1.125,
      0.0625, ARCH_ATLAS_SPEC, canvas, {
        roofColor: stripe, trimSlot: canvas, trimColor: stripe, soffitSlot: canvas, soffitColor: stripe,
      });
    roof.addTiledBox(cx, 1.8125, front + 0.125, 0.5, 0.1875, 0.0625, ARCH_ATLAS_SPEC, canvas, stripe);
    roof.addTiledBox(cx, 1.6875, front + 0.125, 0.375, 0.0625, 0.0625, ARCH_ATLAS_SPEC, canvas, stripe);
  }
  snow.addSlopedRoofSlab(x - 2.75, x + 2.75, 2, 2.375, front + 0.125, front - 1.125,
    0.0625, ARCH_ATLAS_SPEC, canvas, { roofColor: PALETTE.snowHighlight, trimColor: PALETTE.snowShadow });
  addTradeSign(roof, x, front - 0.1875, 'seeds');

  for (const [dx, color] of [
    [-2, PALETTE.mapleCrimson], [-1.25, PALETTE.sunflowerGold],
    [1.25, PALETTE.springGrassLight], [2, PALETTE.autumnOchre],
  ] as const) {
    const cx = x + dx;
    const z = front - 0.375;
    body.addTiledBox(cx, 0.3125, z, 0.625, 0.375, 0.5, ARCH_ATLAS_SPEC, cedarPlanks);
    body.addTiledBox(cx, 0.46875, z, 0.6875, 0.0625, 0.5625, ARCH_ATLAS_SPEC, canvas, PALETTE.sand);
    for (const [px, py, pz] of [[-2, 0, 1], [2, 0, 1], [0, 1, -1]] as const) {
      body.addHexPrism(cx + px / 16, 0.5, 0.6875 + py / 16, z + pz / 16,
        0.15625, 0.125, ARCH_ATLAS_SPEC, canvas, color, { capTop: true });
    }
    body.addTiledBox(cx, 0.75, z - 0.0625, 0.125, 0.0625, 0.125, ARCH_ATLAS_SPEC, canvas, PALETTE.springLeafDark);
  }
}

export function addForge(
  body: GeometryBuilder, roof: GeometryBuilder, glass: GeometryBuilder, snow: GeometryBuilder,
  x: number, z: number,
) {
  roof.addSlopedRoofSlab(x - 1, x + 0.875, 2.125, 2.5, z + 0.75, z - 1.125,
    0.25, ARCH_ATLAS_SPEC, slateTrim, {
      trimSlot: canvas, trimColor: PALETTE.warmCedar, eaveTrim: true, vergeTrim: true,
    });
  snow.addSlopedRoofSlab(x - 1, x + 0.875, 2.1875, 2.5625, z + 0.75, z - 1.125,
    0.0625, ARCH_ATLAS_SPEC, canvas, { roofColor: PALETTE.snowHighlight, trimColor: PALETTE.snowShadow });
  addTradeSign(roof, x - 0.1875, z + 0.4375, 'forge');
  for (const dx of [-0.6875, 0.6875]) {
    body.addTiledBox(x + dx, 1, z + 0.4375, 0.125, 2, 0.125, ARCH_ATLAS_SPEC, slateTrim);
    body.addTiledBox(x + dx, 1.75, z + 0.4375, 0.1875, 0.125, 0.1875, ARCH_ATLAS_SPEC, canvas, PALETTE.autumnOchre);
  }
  body.addTiledBox(x, 0.3125, z, 1.25, 0.625, 1, ARCH_ATLAS_SPEC, dressedStone);
  body.addTiledBox(x, 0.625, z, 1.3125, 0.125, 1.0625, ARCH_ATLAS_SPEC, slateTrim);
  body.addTiledBox(x, 1, z - 0.375, 1.125, 0.75, 0.25, ARCH_ATLAS_SPEC, dressedStone);
  body.addTiledBox(x, 1.4375, z - 0.1875, 1.1875, 0.25, 0.625, ARCH_ATLAS_SPEC, slateTrim);
  for (const [dx, dz, height] of [[-5, 5, 2], [-2, 4, 3], [2, 6, 2], [5, 5, 3], [0, 1, 4]] as const) {
    const tint = height > 2 ? PALETTE.warmLantern : PALETTE.hearthOrange;
    const cx = x + dx / 16;
    const cz = z + dz / 16;
    const top = 0.6875 + height / 16;
    glass.addTiledBox(cx, top - height / 32, cz, 0.1875, height / 16, 0.1875,
      EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, tint);
    glass.addTiledFace(v3(cx - 0.09375, top + 0.005, cz - 0.09375), v3(1, 0, 0), v3(0, 0, 1),
      0.1875, 0.1875, v3(0, 1, 0), EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, tint, 14, 14);
  }
  body.addOctagonPrism(x - 1.875, 0, 0.5, z + 0.3125, 0.1875, 0.25, ARCH_ATLAS_SPEC, cedarPlanks);
  body.addOctagonPrism(x - 1.875, 0.4375, 0.5, z + 0.3125, 0.25, 0.25, ARCH_ATLAS_SPEC, slateTrim, 0xffffff, { capTop: true });
  body.addOctagonPrism(x - 1.875, 0.5, 0.515625, z + 0.3125, 0.1875, 0.1875, ARCH_ATLAS_SPEC, canvas, PALETTE.waterMid, { capTop: true });
  body.addTiledBox(x - 1.3125, 0.21875, z + 0.125, 0.5, 0.4375, 0.5, ARCH_ATLAS_SPEC, ARCH_SLOTS.treeBark);
  body.addTiledBox(x - 1.3125, 0.5, z + 0.125, 0.3125, 0.25, 0.3125, ARCH_ATLAS_SPEC, slateTrim);
  body.addTiledBox(x - 1.375, 0.6875, z + 0.125, 0.6875, 0.1875, 0.375, ARCH_ATLAS_SPEC, slateTrim);
}

export function addFountainGarden(stone: GeometryBuilder, garden: GeometryBuilder, x: number, z: number) {
  for (const dx of [-1, 1]) {
    for (const dz of [-1, 1]) {
      const cx = x + dx * 1.4375;
      const cz = z + dz * 1.4375;
      stone.addOctagonPrism(cx, 0, 0.25, cz, 0.5, 0.4375, ARCH_ATLAS_SPEC, dressedStone, 0xffffff, { capTop: true });
      stone.addOctagonPrism(cx, 0.25, 0.3125, cz, 0.4375, 0.5, ARCH_ATLAS_SPEC, canvas, PALETTE.sand, { capTop: true });
      addFlowerSpray(garden, cx, 0.3125, cz + dz * 0.1875, 1.25);
      addFlowerSpray(garden, cx - dx * 0.0625, 0.4375, cz - dz * 0.125);
    }
  }
  stone.addHexPrism(x, 1.125, 1.15625, z, 0.6875, 0.6875, ARCH_ATLAS_SPEC, canvas, PALETTE.waterShallow, { capTop: true });
  stone.addHexPrism(x, 1.375, 1.4375, z, 0.21875, 0.25, ARCH_ATLAS_SPEC, canvas, PALETTE.sunflowerGold, { capTop: true });
}

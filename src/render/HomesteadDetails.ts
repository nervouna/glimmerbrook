import { PALETTE } from '../content/palette';
import { type GeometryBuilder, v3 } from './GeometryBuilder';
import { ARCH_ATLAS_SPEC, ARCH_SLOTS, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS } from './PixelTextures';
import { addFlowerSpray, addTrailingVine } from './ValleyPlantings';

const { canvas, cedarPlanks, dressedStone, slateTrim } = ARCH_SLOTS;

export function addPorchDetails(body: GeometryBuilder, garden: GeometryBuilder) {
  for (const x of [16.1875, 19.8125]) {
    for (const side of [-1, 1]) {
      const sx = x + side * 0.625;
      body.addTiledBox(sx, 1.375, 5.9375, 0.3125, 0.875, 0.125, ARCH_ATLAS_SPEC, canvas, PALETTE.winterPine);
      for (const y of [1.125, 1.625]) {
        body.addTiledBox(sx, y, 6, 0.3125, 0.0625, 0.0625, ARCH_ATLAS_SPEC, canvas, PALETTE.springGrassMid);
      }
      addFlowerSpray(garden, x + side * 0.25, 0.875, 6.125);
    }
    body.addTiledBox(x, 0.75, 6, 1.0625, 0.25, 0.375, ARCH_ATLAS_SPEC, cedarPlanks);
    body.addTiledBox(x, 0.84375, 6, 1.125, 0.0625, 0.4375, ARCH_ATLAS_SPEC, canvas, PALETTE.sand);
  }

  for (const side of [-1, 1]) {
    const corner = 18 + side * 2.75;
    body.addTiledBox(corner, 0.375, 6.75, 0.3125, 0.375, 0.3125, ARCH_ATLAS_SPEC, dressedStone);
    body.addTiledBox(corner, 1.625, 6.75, 0.3125, 0.125, 0.3125, ARCH_ATLAS_SPEC, canvas);
    addTrailingVine(garden, corner, 1.625, 6.9375, -side);
    addTrailingVine(garden, corner - side * 0.3125, 1.625, 6.875, side);
    const jamb = 18 + side * 0.5;
    body.addTiledBox(jamb, 1, 6, 0.125, 1.375, 0.125, ARCH_ATLAS_SPEC, cedarPlanks);
    body.addTiledBox(18 + side, 1.875, 6.75, 0.375, 0.25, 0.25, ARCH_ATLAS_SPEC, cedarPlanks);
    body.addTiledBox(18 + side, 1.75, 6.75, 0.25, 0.125, 0.25, ARCH_ATLAS_SPEC, canvas, PALETTE.sand);
  }
  body.addTiledBox(18.3125, 0.9375, 6.0625, 0.125, 0.125, 0.125, ARCH_ATLAS_SPEC, canvas, PALETTE.sunflowerGold);
  body.addTiledBox(18, 0.140625, 6.4375, 1.25, 0.03125, 0.625, ARCH_ATLAS_SPEC, canvas, PALETTE.roofTerracotta);
  for (const x of [17.5, 18.5]) {
    body.addTiledBox(x, 0.15625, 6.4375, 0.0625, 0.015625, 0.625, ARCH_ATLAS_SPEC, canvas, PALETTE.sand);
  }
  body.addTiledBox(21, 0.75, 4, 0.3125, 0.25, 1, ARCH_ATLAS_SPEC, cedarPlanks);
  for (const z of [3.75, 4.1875]) addFlowerSpray(garden, 21.0625, 0.875, z, 0.6);
}

export function addDormer(roof: GeometryBuilder, glass: GeometryBuilder, snow: GeometryBuilder) {
  roof.addTiledBox(18, 3.1875, 5.25, 1.625, 1, 1.375, ARCH_ATLAS_SPEC, cedarPlanks);
  for (const x of [17.375, 18.625]) {
    roof.addTiledBox(x, 3.25, 5.9375, 0.1875, 0.875, 0.1875, ARCH_ATLAS_SPEC, canvas);
  }
  roof.addTiledBox(18, 2.875, 6, 1.75, 0.125, 0.25, ARCH_ATLAS_SPEC, canvas, PALETTE.sand);
  glass.addTiledBox(18, 3.25, 5.96875, 1, 0.625, 0.125, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.windowPane);
  roof.addTiledBox(18, 3.25, 6.0625, 0.0625, 0.625, 0.0625, ARCH_ATLAS_SPEC, cedarPlanks);
  roof.addTiledBox(18, 3.3125, 6.0625, 1, 0.0625, 0.0625, ARCH_ATLAS_SPEC, cedarPlanks);
  roof.addSlopedRoofSlab(17, 19, 3.75, 4.0625, 6.1875, 4.1875, 0.1875, ARCH_ATLAS_SPEC, slateTrim, {
    trimSlot: canvas, trimColor: PALETTE.warmCedar, eaveTrim: true, vergeTrim: true,
  });
  snow.addSlopedRoofSlab(17, 19, 3.8125, 4.125, 6.1875, 4.1875, 0.0625, ARCH_ATLAS_SPEC, canvas, {
    roofColor: PALETTE.snowHighlight, trimColor: PALETTE.snowShadow,
  });
}

export function addShippingMark(bin: GeometryBuilder) {
  bin.addTiledFace(v3(21.125, 0.82, 6.1875), v3(1, 0, 0), v3(0, 0, 1), 0.75, 0.625,
    v3(0, 1, 0), ARCH_ATLAS_SPEC, ARCH_SLOTS.tradeSigns, 0xffffff, 0, 16);
  bin.addTiledBox(21.125, 1, 6.125, 0.0625, 0.625, 0.0625, ARCH_ATLAS_SPEC, slateTrim);
  bin.addTiledBox(21.3125, 1.1875, 6.125, 0.375, 0.25, 0.0625, ARCH_ATLAS_SPEC, canvas, PALETTE.mapleCrimson);
  bin.addTiledBox(21.5, 0.6875, 6.9375, 0.125, 0.125, 0.0625, ARCH_ATLAS_SPEC, canvas, PALETTE.sunflowerGold);
}

export function addWellBucket(well: GeometryBuilder) {
  well.addOctagonPrism(25.5, 0.6875, 0.703125, 16.5, 0.36, 0.36, ARCH_ATLAS_SPEC, canvas, PALETTE.waterMid, { capTop: true });
  well.addTiledBox(25.5, 1.375, 16.5, 0.25, 0.1875, 0.1875, ARCH_ATLAS_SPEC, canvas, PALETTE.sand);
  well.addTiledBox(25.5, 1.1875, 16.5, 0.0625, 0.375, 0.0625, ARCH_ATLAS_SPEC, canvas, PALETTE.sand);
  well.addOctagonPrism(25.5, 0.8125, 1.0625, 16.5, 0.125, 0.1875, ARCH_ATLAS_SPEC, cedarPlanks);
  well.addOctagonPrism(25.5, 1, 1.0625, 16.5, 0.2, 0.2, ARCH_ATLAS_SPEC, slateTrim, 0xffffff, { capTop: true });
  well.addTiledBox(25.9375, 1.25, 16.5, 0.0625, 0.3125, 0.0625, ARCH_ATLAS_SPEC, slateTrim);
  well.addTiledBox(25.9375, 1.125, 16.625, 0.0625, 0.0625, 0.25, ARCH_ATLAS_SPEC, cedarPlanks);
}

export function addFoundationRemnants(builder: GeometryBuilder, x: number, z: number, width: number) {
  for (const side of [-1, 1]) {
    const corner = x + side * (width / 2 - 0.3125);
    builder.addTiledBox(corner, 0.375, z + 0.5, 0.3125, 0.25, 1, ARCH_ATLAS_SPEC, dressedStone);
    builder.addTiledBox(corner - side * 0.625, 0.375, z + 0.1875, 0.9375, 0.25, 0.3125, ARCH_ATLAS_SPEC, dressedStone);
    builder.addTiledBox(corner, 0.5625, z + 0.3125, 0.25, 0.125, 0.5, ARCH_ATLAS_SPEC, dressedStone);
  }
  builder.addTiledBox(x - 0.25, 0.3125, z + 0.1875, 0.375, 0.125, 0.25, ARCH_ATLAS_SPEC, dressedStone);
}

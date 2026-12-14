import { PALETTE as p } from './palette';

export const GARDEN_DESIGNS = [
  'birdbath', 'bell_arch', 'berry_basket', 'trellis',
  'moss_lantern', 'log_seat', 'reed_harp', 'quilt',
] as const;

export const GARDEN_TINTS = ['brook', 'honey', 'rose'] as const;

export type GardenDesign = (typeof GARDEN_DESIGNS)[number];
export type GardenTint = (typeof GARDEN_TINTS)[number];

export interface GardenPiece {
  readonly design: GardenDesign;
  readonly tint: GardenTint;
  readonly rotation: 0 | 1 | 2 | 3;
}

export const GARDEN_COLORS = {
  brook: { base: p.waterMid, shade: p.waterDeep, light: p.waterFoam, trim: p.waterShallow },
  honey: { base: p.autumnOchre, shade: p.warmBark, light: p.creamPlaster, trim: p.sunflowerGold },
  rose: { base: p.mapleCrimson, shade: p.duskViolet, light: p.blossomLight, trim: p.blossomPink },
};

import { PALETTE as p } from './palette';

export const APPEARANCE_CHOICES = {
  skin: ['linen', 'honey', 'amber', 'umber'],
  hair: ['crop', 'bob', 'curls', 'braids'],
  tint: ['ink', 'chestnut', 'copper', 'wheat', 'silver', 'plum'],
  hat: ['bare', 'straw', 'knit', 'bloom', 'ranger', 'songbird'],
  outfit: ['meadow', 'river', 'peony', 'ember', 'frost', 'dusk', 'harvest'],
} as const;

export type Appearance = {
  [K in keyof typeof APPEARANCE_CHOICES]: (typeof APPEARANCE_CHOICES)[K][number];
};

export const DEFAULT_APPEARANCE: Readonly<Appearance> = {
  skin: 'honey', hair: 'crop', tint: 'chestnut', hat: 'straw', outfit: 'meadow',
};

export const SKIN = {
  linen: [p.creamPlaster, p.sand, p.blossomPink],
  honey: [p.sand, p.warmCedar, p.blossomPink],
  amber: [p.warmCedar, p.warmBark, p.roofTerracotta],
  umber: [p.warmBark, p.wetTilled, p.mapleCrimson],
} as const;

export const HAIR = {
  ink: [p.nightAmbient, p.slate, p.darkStone],
  chestnut: [p.wetTilled, p.warmBark, p.warmCedar],
  copper: [p.warmBark, p.roofTerracotta, p.autumnOchre],
  wheat: [p.dryTilled, p.goldenGrass, p.sand],
  silver: [p.stone, p.snowShadow, p.snowHighlight],
  plum: [p.nightAmbient, p.duskViolet, p.blossomPink],
} as const;

export const OUTFITS = {
  meadow: [p.springGrassMid, p.springForestDeep, p.mapleCrimson, p.creamPlaster],
  river: [p.waterMid, p.waterDeep, p.sunflowerGold, p.waterFoam],
  peony: [p.blossomPink, p.roofTerracotta, p.winterPine, p.blossomLight],
  ember: [p.mapleCrimson, p.wetTilled, p.creamPlaster, p.warmLantern],
  frost: [p.snowHighlight, p.slate, p.waterMid, p.iceBlue],
  dusk: [p.duskViolet, p.nightAmbient, p.blossomPink, p.snowShadow],
  harvest: [p.autumnOchre, p.warmBark, p.waterDeep, p.sunflowerGold],
} as const;

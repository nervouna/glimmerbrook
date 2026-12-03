import type { Season, Weather, ZoneId } from '../sim/state';
import { PALETTE } from './palette';

export type CritterId =
  | 'blossom_swallowtail'
  | 'river_damselfly'
  | 'meadow_ladybug'
  | 'sunburst_cicada'
  | 'amber_beetle'
  | 'raindrop_snail'
  | 'dusk_firefly'
  | 'moonlit_moth';

export type CritterMovementKind = 'flutterer' | 'hoverer' | 'crawler' | 'perched';

export type CritterTemperament =
  | 'shy'
  | 'alert'
  | 'calm'
  | 'skittish'
  | 'cautious'
  | 'very_calm';

export interface CritterEligibilityContext {
  season: Season;
  minuteOfDay: number;
  weather: Weather;
  zone: ZoneId;
}

export interface CritterDefinition {
  id: CritterId;
  nameKey: string;
  descKey: string;
  seasons: readonly Season[];
  minMinute: number;
  maxMinute: number;
  weathers?: readonly Weather[];
  zones: readonly ZoneId[];
  sellPrice: number;
  movement: CritterMovementKind;
  temperament: CritterTemperament;
  spookRadius: number;
  alertRate: number;
  emitsGlow: boolean;
  glowColor?: string;
  primaryColor: string;
  accentColor: string;
}

const ALL_SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
const OUTDOOR_CRITTER_ZONES = new Set<ZoneId>(['homestead', 'square', 'riverbank', 'quarry']);

export const CRITTERS: Record<CritterId, CritterDefinition> = {
  blossom_swallowtail: {
    id: 'blossom_swallowtail',
    nameKey: 'critters.blossom_swallowtail',
    descKey: 'critterDesc.blossom_swallowtail',
    seasons: ['spring'],
    minMinute: 480,
    maxMinute: 1050,
    weathers: ['sunny', 'breezy'],
    zones: ['homestead', 'square', 'riverbank'],
    sellPrice: 45,
    movement: 'flutterer',
    temperament: 'shy',
    spookRadius: 3.1,
    alertRate: 2.1,
    emitsGlow: false,
    primaryColor: PALETTE.blossomPink,
    accentColor: PALETTE.blossomLight,
  },
  river_damselfly: {
    id: 'river_damselfly',
    nameKey: 'critters.river_damselfly',
    descKey: 'critterDesc.river_damselfly',
    seasons: ['spring', 'summer'],
    minMinute: 540,
    maxMinute: 1080,
    weathers: ['sunny', 'breezy'],
    zones: ['riverbank', 'homestead'],
    sellPrice: 55,
    movement: 'hoverer',
    temperament: 'alert',
    spookRadius: 2.9,
    alertRate: 1.9,
    emitsGlow: false,
    primaryColor: PALETTE.waterShallow,
    accentColor: PALETTE.waterMid,
  },
  meadow_ladybug: {
    id: 'meadow_ladybug',
    nameKey: 'critters.meadow_ladybug',
    descKey: 'critterDesc.meadow_ladybug',
    seasons: ['spring', 'autumn'],
    minMinute: 420,
    maxMinute: 1080,
    zones: ['homestead', 'square'],
    sellPrice: 35,
    movement: 'crawler',
    temperament: 'calm',
    spookRadius: 2.4,
    alertRate: 1.0,
    emitsGlow: false,
    primaryColor: PALETTE.mapleCrimson,
    accentColor: PALETTE.warmBark,
  },
  sunburst_cicada: {
    id: 'sunburst_cicada',
    nameKey: 'critters.sunburst_cicada',
    descKey: 'critterDesc.sunburst_cicada',
    seasons: ['summer'],
    minMinute: 600,
    maxMinute: 1050,
    weathers: ['sunny'],
    zones: ['homestead', 'quarry', 'riverbank'],
    sellPrice: 65,
    movement: 'perched',
    temperament: 'skittish',
    spookRadius: 3.4,
    alertRate: 2.4,
    emitsGlow: false,
    primaryColor: PALETTE.sunflowerGold,
    accentColor: PALETTE.autumnOchre,
  },
  amber_beetle: {
    id: 'amber_beetle',
    nameKey: 'critters.amber_beetle',
    descKey: 'critterDesc.amber_beetle',
    seasons: ['summer', 'autumn'],
    minMinute: 660,
    maxMinute: 1200,
    weathers: ['sunny', 'breezy'],
    zones: ['quarry', 'homestead'],
    sellPrice: 85,
    movement: 'crawler',
    temperament: 'cautious',
    spookRadius: 2.7,
    alertRate: 1.5,
    emitsGlow: false,
    primaryColor: PALETTE.warmLantern,
    accentColor: PALETTE.warmBark,
  },
  raindrop_snail: {
    id: 'raindrop_snail',
    nameKey: 'critters.raindrop_snail',
    descKey: 'critterDesc.raindrop_snail',
    seasons: ['spring', 'summer', 'autumn'],
    minMinute: 360,
    maxMinute: 1320,
    weathers: ['rainy'],
    zones: ['homestead', 'riverbank', 'square'],
    sellPrice: 60,
    movement: 'crawler',
    temperament: 'very_calm',
    spookRadius: 2.4,
    alertRate: 0.7,
    emitsGlow: false,
    primaryColor: PALETTE.iceBlue,
    accentColor: PALETTE.warmCedar,
  },
  dusk_firefly: {
    id: 'dusk_firefly',
    nameKey: 'critters.dusk_firefly',
    descKey: 'critterDesc.dusk_firefly',
    seasons: ['spring', 'summer', 'autumn'],
    minMinute: 1110,
    maxMinute: 1440,
    zones: ['homestead', 'riverbank', 'square'],
    sellPrice: 55,
    movement: 'hoverer',
    temperament: 'calm',
    spookRadius: 2.5,
    alertRate: 1.1,
    emitsGlow: true,
    glowColor: PALETTE.fireflyGlow,
    primaryColor: PALETTE.fireflyGlow,
    accentColor: PALETTE.warmLantern,
  },
  moonlit_moth: {
    id: 'moonlit_moth',
    nameKey: 'critters.moonlit_moth',
    descKey: 'critterDesc.moonlit_moth',
    seasons: ALL_SEASONS,
    minMinute: 1170,
    maxMinute: 1440,
    zones: ['homestead', 'riverbank', 'quarry'],
    sellPrice: 95,
    movement: 'flutterer',
    temperament: 'shy',
    spookRadius: 3.2,
    alertRate: 2.1,
    emitsGlow: true,
    glowColor: PALETTE.iceBlue,
    primaryColor: PALETTE.snowHighlight,
    accentColor: PALETTE.iceBlue,
  },
};

export const CRITTER_LIST: readonly CritterDefinition[] = Object.values(CRITTERS);

export function getCritterDef(critterId: string): CritterDefinition | undefined {
  return (CRITTERS as Record<string, CritterDefinition | undefined>)[critterId];
}

export function isCritterEligible(
  critter: CritterDefinition,
  ctx: CritterEligibilityContext,
): boolean {
  if (!OUTDOOR_CRITTER_ZONES.has(ctx.zone)) {
    return false;
  }
  if (!critter.seasons.includes(ctx.season)) {
    return false;
  }
  if (!critter.zones.includes(ctx.zone)) {
    return false;
  }
  if (critter.weathers && !critter.weathers.includes(ctx.weather)) {
    return false;
  }
  if (ctx.minuteOfDay < critter.minMinute || ctx.minuteOfDay > critter.maxMinute) {
    return false;
  }
  return true;
}

export function getEligibleCritters(ctx: CritterEligibilityContext): CritterDefinition[] {
  return CRITTER_LIST.filter((critter) => isCritterEligible(critter, ctx));
}

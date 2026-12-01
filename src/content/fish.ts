import type { Season, Weather, ZoneId } from '../sim/state';

export type FishId =
  | 'brook_minnow'
  | 'silver_carp'
  | 'rainbow_trout'
  | 'sun_perch'
  | 'autumn_salmon'
  | 'moonlit_catfish'
  | 'raindrop_koi'
  | 'glimmer_sturgeon';

export type FishBehaviorProfile =
  | 'gentle'
  | 'steady'
  | 'brisk'
  | 'darting'
  | 'surges'
  | 'heavy_sinker'
  | 'graceful'
  | 'flagship';

export interface FishEligibilityContext {
  season: Season;
  minuteOfDay: number;
  weather: Weather;
  zone: ZoneId;
}

export interface FishDefinition {
  id: FishId;
  nameKey: string;
  descKey: string;
  seasons: readonly Season[];
  minMinute?: number;
  maxMinute?: number;
  weathers?: readonly Weather[];
  zones: readonly ZoneId[];
  behavior: FishBehaviorProfile;
  difficulty: number;
  sellPrice: number;
  edibleStamina: number;
  baseWeight: number;
  deepWeightMultiplier: number;
}

const ALL_SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
const FISHABLE_ZONES: readonly ZoneId[] = ['homestead', 'riverbank', 'quarry'];
const FISHABLE_ZONE_SET = new Set<ZoneId>(FISHABLE_ZONES);

export const FISH: Record<FishId, FishDefinition> = {
  brook_minnow: {
    id: 'brook_minnow',
    nameKey: 'fish.brook_minnow',
    descKey: 'fishDesc.brook_minnow',
    seasons: ALL_SEASONS,
    zones: FISHABLE_ZONES,
    behavior: 'gentle',
    difficulty: 0.22,
    sellPrice: 35,
    edibleStamina: 12,
    baseWeight: 42,
    deepWeightMultiplier: 0.6,
  },
  silver_carp: {
    id: 'silver_carp',
    nameKey: 'fish.silver_carp',
    descKey: 'fishDesc.silver_carp',
    seasons: ['spring', 'summer'],
    zones: FISHABLE_ZONES,
    behavior: 'steady',
    difficulty: 0.36,
    sellPrice: 65,
    edibleStamina: 18,
    baseWeight: 32,
    deepWeightMultiplier: 0.9,
  },
  rainbow_trout: {
    id: 'rainbow_trout',
    nameKey: 'fish.rainbow_trout',
    descKey: 'fishDesc.rainbow_trout',
    seasons: ['spring', 'autumn'],
    weathers: ['sunny'],
    zones: FISHABLE_ZONES,
    behavior: 'brisk',
    difficulty: 0.5,
    sellPrice: 95,
    edibleStamina: 22,
    baseWeight: 24,
    deepWeightMultiplier: 1.35,
  },
  sun_perch: {
    id: 'sun_perch',
    nameKey: 'fish.sun_perch',
    descKey: 'fishDesc.sun_perch',
    seasons: ['summer'],
    minMinute: 360,
    maxMinute: 1140,
    zones: FISHABLE_ZONES,
    behavior: 'darting',
    difficulty: 0.56,
    sellPrice: 110,
    edibleStamina: 24,
    baseWeight: 22,
    deepWeightMultiplier: 1.4,
  },
  autumn_salmon: {
    id: 'autumn_salmon',
    nameKey: 'fish.autumn_salmon',
    descKey: 'fishDesc.autumn_salmon',
    seasons: ['autumn'],
    zones: ['riverbank', 'homestead'],
    behavior: 'surges',
    difficulty: 0.66,
    sellPrice: 145,
    edibleStamina: 30,
    baseWeight: 20,
    deepWeightMultiplier: 1.55,
  },
  moonlit_catfish: {
    id: 'moonlit_catfish',
    nameKey: 'fish.moonlit_catfish',
    descKey: 'fishDesc.moonlit_catfish',
    seasons: ALL_SEASONS,
    minMinute: 1140,
    zones: FISHABLE_ZONES,
    behavior: 'heavy_sinker',
    difficulty: 0.7,
    sellPrice: 160,
    edibleStamina: 32,
    baseWeight: 18,
    deepWeightMultiplier: 1.65,
  },
  raindrop_koi: {
    id: 'raindrop_koi',
    nameKey: 'fish.raindrop_koi',
    descKey: 'fishDesc.raindrop_koi',
    seasons: ALL_SEASONS,
    weathers: ['rainy'],
    zones: FISHABLE_ZONES,
    behavior: 'graceful',
    difficulty: 0.74,
    sellPrice: 185,
    edibleStamina: 35,
    baseWeight: 15,
    deepWeightMultiplier: 1.85,
  },
  glimmer_sturgeon: {
    id: 'glimmer_sturgeon',
    nameKey: 'fish.glimmer_sturgeon',
    descKey: 'fishDesc.glimmer_sturgeon',
    seasons: ALL_SEASONS,
    zones: FISHABLE_ZONES,
    behavior: 'flagship',
    difficulty: 0.86,
    sellPrice: 280,
    edibleStamina: 45,
    baseWeight: 11,
    deepWeightMultiplier: 2.25,
  },
};

export const FISH_LIST: readonly FishDefinition[] = Object.values(FISH);

export function getFishDef(fishId: string): FishDefinition | undefined {
  return (FISH as Record<string, FishDefinition | undefined>)[fishId];
}

export function isFishEligible(fish: FishDefinition, ctx: FishEligibilityContext): boolean {
  if (!FISHABLE_ZONE_SET.has(ctx.zone)) {
    return false;
  }
  if (fish.id === 'glimmer_sturgeon') {
    return ctx.zone === 'quarry' || ctx.season === 'winter';
  }
  if (!fish.seasons.includes(ctx.season)) {
    return false;
  }
  if (!fish.zones.includes(ctx.zone)) {
    return false;
  }
  if (fish.weathers && !fish.weathers.includes(ctx.weather)) {
    return false;
  }
  if (fish.id === 'moonlit_catfish') {
    return ctx.minuteOfDay >= 1140 || ctx.minuteOfDay < 360;
  }
  if (fish.minMinute !== undefined && ctx.minuteOfDay < fish.minMinute) {
    return false;
  }
  if (fish.maxMinute !== undefined && ctx.minuteOfDay >= fish.maxMinute) {
    return false;
  }
  return true;
}

export function getEligibleFish(ctx: FishEligibilityContext): FishDefinition[] {
  return FISH_LIST.filter((fish) => isFishEligible(fish, ctx));
}

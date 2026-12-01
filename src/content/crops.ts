import type { CropState, Season } from '../sim/state';

export const STAR_PRICE_MULTIPLIER = 1.5;

export type CropId =
  | 'turnip'
  | 'potato'
  | 'tulip'
  | 'strawberry'
  | 'sunburst_melon'
  | 'blueberry'
  | 'sweet_corn'
  | 'golden_wheat'
  | 'sweet_yam'
  | 'cranberry'
  | 'golden_pumpkin'
  | 'frost_radish'
  | 'snowdrop_herb'
  | 'starlight_root';

export interface CropDefinition {
  id: CropId;
  nameKey: string;
  seedNameKey: string;
  seedItemId: string;
  seasons: readonly Season[];
  daysToGrow: number;
  regrowDays: number | null;
  seedPrice: number;
  sellPrice: number;
  yieldCount: number;
  bonusChance?: number;
  bonusCount?: number;
  requiresSickle: boolean;
  stages: 4 | 5;
  edibleStamina?: number;
}

export const CROPS: Record<CropId, CropDefinition> = {
  turnip: {
    id: 'turnip',
    nameKey: 'crops.turnip',
    seedNameKey: 'seeds.turnip',
    seedItemId: 'seed_turnip',
    seasons: ['spring'],
    daysToGrow: 3,
    regrowDays: null,
    seedPrice: 20,
    sellPrice: 50,
    yieldCount: 1,
    requiresSickle: false,
    stages: 4,
    edibleStamina: 15,
  },
  potato: {
    id: 'potato',
    nameKey: 'crops.potato',
    seedNameKey: 'seeds.potato',
    seedItemId: 'seed_potato',
    seasons: ['spring'],
    daysToGrow: 4,
    regrowDays: null,
    seedPrice: 35,
    sellPrice: 70,
    yieldCount: 1,
    bonusChance: 0.25,
    bonusCount: 1,
    requiresSickle: false,
    stages: 4,
    edibleStamina: 18,
  },
  tulip: {
    id: 'tulip',
    nameKey: 'crops.tulip',
    seedNameKey: 'seeds.tulip',
    seedItemId: 'seed_tulip',
    seasons: ['spring'],
    daysToGrow: 4,
    regrowDays: null,
    seedPrice: 35,
    sellPrice: 95,
    yieldCount: 1,
    requiresSickle: false,
    stages: 4,
  },
  strawberry: {
    id: 'strawberry',
    nameKey: 'crops.strawberry',
    seedNameKey: 'seeds.strawberry',
    seedItemId: 'seed_strawberry',
    seasons: ['spring'],
    daysToGrow: 5,
    regrowDays: 3,
    seedPrice: 80,
    sellPrice: 65,
    yieldCount: 1,
    requiresSickle: false,
    stages: 5,
    edibleStamina: 20,
  },
  sunburst_melon: {
    id: 'sunburst_melon',
    nameKey: 'crops.sunburst_melon',
    seedNameKey: 'seeds.sunburst_melon',
    seedItemId: 'seed_sunburst_melon',
    seasons: ['summer'],
    daysToGrow: 6,
    regrowDays: null,
    seedPrice: 80,
    sellPrice: 240,
    yieldCount: 1,
    requiresSickle: false,
    stages: 5,
    edibleStamina: 35,
  },
  blueberry: {
    id: 'blueberry',
    nameKey: 'crops.blueberry',
    seedNameKey: 'seeds.blueberry',
    seedItemId: 'seed_blueberry',
    seasons: ['summer'],
    daysToGrow: 6,
    regrowDays: 3,
    seedPrice: 80,
    sellPrice: 30,
    yieldCount: 3,
    requiresSickle: false,
    stages: 5,
    edibleStamina: 12,
  },
  sweet_corn: {
    id: 'sweet_corn',
    nameKey: 'crops.sweet_corn',
    seedNameKey: 'seeds.sweet_corn',
    seedItemId: 'seed_sweet_corn',
    seasons: ['summer', 'autumn'],
    daysToGrow: 6,
    regrowDays: 3,
    seedPrice: 100,
    sellPrice: 55,
    yieldCount: 1,
    requiresSickle: false,
    stages: 5,
    edibleStamina: 16,
  },
  golden_wheat: {
    id: 'golden_wheat',
    nameKey: 'crops.golden_wheat',
    seedNameKey: 'seeds.golden_wheat',
    seedItemId: 'seed_golden_wheat',
    seasons: ['summer', 'autumn'],
    daysToGrow: 3,
    regrowDays: null,
    seedPrice: 30,
    sellPrice: 55,
    yieldCount: 1,
    requiresSickle: true,
    stages: 4,
  },
  sweet_yam: {
    id: 'sweet_yam',
    nameKey: 'crops.sweet_yam',
    seedNameKey: 'seeds.sweet_yam',
    seedItemId: 'seed_sweet_yam',
    seasons: ['autumn'],
    daysToGrow: 4,
    regrowDays: null,
    seedPrice: 40,
    sellPrice: 110,
    yieldCount: 1,
    requiresSickle: false,
    stages: 4,
    edibleStamina: 22,
  },
  cranberry: {
    id: 'cranberry',
    nameKey: 'crops.cranberry',
    seedNameKey: 'seeds.cranberry',
    seedItemId: 'seed_cranberry',
    seasons: ['autumn'],
    daysToGrow: 5,
    regrowDays: 3,
    seedPrice: 90,
    sellPrice: 45,
    yieldCount: 2,
    requiresSickle: false,
    stages: 5,
    edibleStamina: 14,
  },
  golden_pumpkin: {
    id: 'golden_pumpkin',
    nameKey: 'crops.golden_pumpkin',
    seedNameKey: 'seeds.golden_pumpkin',
    seedItemId: 'seed_golden_pumpkin',
    seasons: ['autumn'],
    daysToGrow: 6,
    regrowDays: null,
    seedPrice: 100,
    sellPrice: 290,
    yieldCount: 1,
    requiresSickle: false,
    stages: 5,
    edibleStamina: 40,
  },
  frost_radish: {
    id: 'frost_radish',
    nameKey: 'crops.frost_radish',
    seedNameKey: 'seeds.frost_radish',
    seedItemId: 'seed_frost_radish',
    seasons: ['winter'],
    daysToGrow: 3,
    regrowDays: null,
    seedPrice: 30,
    sellPrice: 80,
    yieldCount: 1,
    requiresSickle: false,
    stages: 4,
    edibleStamina: 18,
  },
  snowdrop_herb: {
    id: 'snowdrop_herb',
    nameKey: 'crops.snowdrop_herb',
    seedNameKey: 'seeds.snowdrop_herb',
    seedItemId: 'seed_snowdrop_herb',
    seasons: ['winter'],
    daysToGrow: 4,
    regrowDays: null,
    seedPrice: 50,
    sellPrice: 135,
    yieldCount: 1,
    requiresSickle: false,
    stages: 4,
    edibleStamina: 12,
  },
  starlight_root: {
    id: 'starlight_root',
    nameKey: 'crops.starlight_root',
    seedNameKey: 'seeds.starlight_root',
    seedItemId: 'seed_starlight_root',
    seasons: ['winter'],
    daysToGrow: 6,
    regrowDays: null,
    seedPrice: 90,
    sellPrice: 270,
    yieldCount: 1,
    requiresSickle: false,
    stages: 5,
    edibleStamina: 35,
  },
};

export const CROP_LIST: readonly CropDefinition[] = Object.values(CROPS);

export function getCropDef(cropId: string): CropDefinition | undefined {
  return (CROPS as Record<string, CropDefinition | undefined>)[cropId];
}

export function getCropVisualStage(cropState: CropState, cropDef: CropDefinition): number {
  const maxStage = cropDef.stages - 1;
  if (cropState.withered) {
    return 0;
  }
  if (cropState.harvestable) {
    return maxStage;
  }
  if (cropState.regrowCountdown > 0 && cropDef.regrowDays) {
    const progress = Math.max(
      0,
      Math.min(1, (cropDef.regrowDays - cropState.regrowCountdown) / cropDef.regrowDays),
    );
    const minRegrowStage = Math.max(1, maxStage - 1);
    return Math.min(maxStage - 1, minRegrowStage + Math.floor(progress * (maxStage - minRegrowStage)));
  }
  if (cropState.growthDays <= 0) {
    return 0;
  }
  const progress = Math.min(1, cropState.growthDays / Math.max(1, cropDef.daysToGrow));
  return Math.min(maxStage - 1, Math.max(1, Math.floor(progress * maxStage)));
}

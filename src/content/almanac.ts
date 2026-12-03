import type { Season, Weather, ZoneId } from '../sim/state';
import { getCritterDef } from './critters';
import { getCropDef } from './crops';
import { CURIO_LIST } from './curios';
import { getFishDef } from './fish';
import { ITEM_LIST, type ItemDefinition } from './items';

export const ALMANAC_CATEGORY_IDS = [
  'crops',
  'fish',
  'critters',
  'forage_minerals',
  'artisan_farm',
] as const;

export type AlmanacCategoryId = (typeof ALMANAC_CATEGORY_IDS)[number];

export interface AlmanacEntry {
  readonly id: string;
  readonly item: ItemDefinition;
  readonly category: AlmanacCategoryId;
  readonly seasons?: readonly Season[];
  readonly weathers?: readonly Weather[];
  readonly zones?: readonly ZoneId[];
  readonly daysToGrow?: number;
  readonly regrowDays?: number | null;
  readonly minMinute?: number;
  readonly maxMinute?: number;
  readonly sourceKey: string;
  readonly canHaveStar: boolean;
}

export interface AlmanacCategoryProgress {
  readonly total: number;
  readonly discovered: number;
  readonly starCount: number;
}

export interface AlmanacProgressSummary {
  readonly total: number;
  readonly discovered: number;
  readonly percent: number;
  readonly starCount: number;
  readonly byCategory: Record<AlmanacCategoryId, AlmanacCategoryProgress>;
}

const FORAGE_SEASONS: Record<string, readonly Season[]> = {
  wild_daffodil: ['spring'],
  spring_berry: ['spring'],
  sweet_mint: ['summer'],
  sun_berry: ['summer'],
  chanterelle: ['autumn'],
  wild_chestnut: ['autumn'],
  frost_truffle: ['winter'],
  winter_holly: ['winter'],
  mooncap_mushroom: ['spring', 'summer', 'autumn', 'winter'],
  star_dew_herb: ['spring', 'summer', 'autumn', 'winter'],
};

const FORAGE_TIME_WINDOWS: Record<string, { minMinute: number; maxMinute: number }> = {
  mooncap_mushroom: { minMinute: 1140, maxMinute: 1440 },
  star_dew_herb: { minMinute: 1140, maxMinute: 1440 },
};

const FORAGE_ZONES: readonly ZoneId[] = ['homestead', 'riverbank', 'quarry'];

const CURIO_SOURCE_KEYS: Record<string, string> = Object.fromEntries(
  CURIO_LIST.map((curio) => [curio.id, curio.sourceKey]),
);

const CURIO_ZONES: Record<string, readonly ZoneId[]> = Object.fromEntries(
  CURIO_LIST.map((curio) => [curio.id, curio.zones]),
);

const SOURCE_KEYS: Record<string, string> = {
  wild_daffodil: 'almanac.sources.forageSpring',
  spring_berry: 'almanac.sources.forageSpring',
  sweet_mint: 'almanac.sources.forageSummer',
  sun_berry: 'almanac.sources.forageSummer',
  chanterelle: 'almanac.sources.forageAutumn',
  wild_chestnut: 'almanac.sources.forageAutumn',
  frost_truffle: 'almanac.sources.forageWinter',
  winter_holly: 'almanac.sources.forageWinter',
  mooncap_mushroom: 'almanac.sources.forageNight',
  star_dew_herb: 'almanac.sources.forageNight',
  ...CURIO_SOURCE_KEYS,
  wood: 'almanac.sources.wood',
  hardwood: 'almanac.sources.hardwood',
  stone: 'almanac.sources.stone',
  coal: 'almanac.sources.coal',
  copper_ore: 'almanac.sources.copper_ore',
  gold_ore: 'almanac.sources.gold_ore',
  copper_bar: 'almanac.sources.copper_bar',
  gold_bar: 'almanac.sources.gold_bar',
  fiber: 'almanac.sources.fiber',
  geode: 'almanac.sources.geode',
  glimmer_crystal: 'almanac.sources.glimmer_crystal',
  glimmer_bar: 'almanac.sources.glimmer_bar',
  quartz_crystal: 'almanac.sources.quartz_crystal',
  amber_relic: 'almanac.sources.amber_relic',
  moonstone_gem: 'almanac.sources.moonstone_gem',
  glimmer_shard: 'almanac.sources.glimmer_shard',
  rich_compost: 'almanac.sources.rich_compost',
  egg: 'almanac.sources.egg',
  golden_egg: 'almanac.sources.golden_egg',
  hay: 'almanac.sources.hay',
  wool: 'almanac.sources.wool',
  goat_milk: 'almanac.sources.goat_milk',
  artisan_flour: 'almanac.sources.artisan_flour',
  artisan_jam: 'almanac.sources.artisan_jam',
  strawberry_jam: 'almanac.sources.strawberry_jam',
  starlight_jam: 'almanac.sources.starlight_jam',
  artisan_pickles: 'almanac.sources.artisan_pickles',
  artisan_mayo: 'almanac.sources.artisan_mayo',
  golden_mayo: 'almanac.sources.golden_mayo',
  artisan_cheese: 'almanac.sources.artisan_cheese',
  woven_cloth: 'almanac.sources.woven_cloth',
  honey_bun: 'almanac.sources.honey_bun',
  berry_tart: 'almanac.sources.berry_tart',
  turnip_broth: 'almanac.sources.turnip_broth',
  crispy_potato_cake: 'almanac.sources.crispy_potato_cake',
  herb_omelette: 'almanac.sources.herb_omelette',
  corn_chowder: 'almanac.sources.corn_chowder',
  roasted_brook_fish: 'almanac.sources.roasted_brook_fish',
  wild_berry_tea: 'almanac.sources.wild_berry_tea',
  forager_flower_salad: 'almanac.sources.forager_flower_salad',
  sunlit_berry_tart: 'almanac.sources.sunlit_berry_tart',
  hearth_pumpkin_stew: 'almanac.sources.hearth_pumpkin_stew',
  river_trout_medley: 'almanac.sources.river_trout_medley',
  windmill_honey_loaf: 'almanac.sources.windmill_honey_loaf',
  blossom_nectar_tea: 'almanac.sources.blossom_nectar_tea',
  golden_forge_feast: 'almanac.sources.golden_forge_feast',
  twilight_koi_sashimi: 'almanac.sources.twilight_koi_sashimi',
  starlight_solstice_cake: 'almanac.sources.starlight_solstice_cake',
};

const RESOURCE_ZONES: Record<string, readonly ZoneId[]> = {
  wood: ['homestead', 'quarry'],
  hardwood: ['quarry'],
  stone: ['homestead', 'quarry', 'cavern'],
  coal: ['homestead', 'quarry', 'cavern'],
  copper_ore: ['quarry', 'cavern'],
  gold_ore: ['quarry', 'cavern'],
  copper_bar: ['homestead'],
  gold_bar: ['homestead'],
  fiber: ['homestead', 'riverbank'],
  geode: ['cavern'],
  glimmer_crystal: ['cavern'],
  glimmer_bar: ['homestead'],
  quartz_crystal: ['cavern', 'square'],
  amber_relic: ['cavern', 'square'],
  moonstone_gem: ['cavern', 'square'],
  glimmer_shard: ['cavern', 'square'],
  rich_compost: ['homestead'],
  ...CURIO_ZONES,
};

const STAR_CAPABLE_ARTISAN_OR_ANIMAL = new Set<string>([
  'egg',
  'golden_egg',
  'wool',
  'goat_milk',
  'artisan_jam',
  'strawberry_jam',
  'starlight_jam',
  'artisan_pickles',
  'artisan_mayo',
  'golden_mayo',
  'artisan_cheese',
  'woven_cloth',
]);

export function getAlmanacCategoryForItem(item: ItemDefinition): AlmanacCategoryId | null {
  switch (item.category) {
    case 'crop':
      return 'crops';
    case 'fish':
      return 'fish';
    case 'critter':
      return 'critters';
    case 'forage':
    case 'resource':
      return 'forage_minerals';
    case 'artisan':
    case 'animal':
    case 'consumable':
      return 'artisan_farm';
    case 'tool':
    case 'seed':
    case 'placeable':
      return null;
  }
}

function buildAlmanacEntry(item: ItemDefinition, category: AlmanacCategoryId): AlmanacEntry {
  if (category === 'crops') {
    const crop = getCropDef(item.id);
    return {
      id: item.id,
      item,
      category,
      ...(crop ? { seasons: crop.seasons, daysToGrow: crop.daysToGrow, regrowDays: crop.regrowDays } : {}),
      zones: ['homestead'],
      sourceKey: crop?.requiresSickle ? 'almanac.sources.cropSickle' : 'almanac.sources.cropFarm',
      canHaveStar: true,
    };
  }

  if (category === 'fish') {
    const fish = getFishDef(item.id);
    return {
      id: item.id,
      item,
      category,
      ...(fish
        ? {
            seasons: fish.seasons,
            ...(fish.weathers ? { weathers: fish.weathers } : {}),
            zones: fish.zones,
            ...(fish.minMinute !== undefined ? { minMinute: fish.minMinute } : {}),
            ...(fish.maxMinute !== undefined ? { maxMinute: fish.maxMinute } : {}),
          }
        : {}),
      sourceKey: fish?.descKey ?? 'almanac.sources.fishGeneric',
      canHaveStar: true,
    };
  }

  if (category === 'critters') {
    const critter = getCritterDef(item.id);
    return {
      id: item.id,
      item,
      category,
      ...(critter
        ? {
            seasons: critter.seasons,
            ...(critter.weathers ? { weathers: critter.weathers } : {}),
            zones: critter.zones,
            minMinute: critter.minMinute,
            maxMinute: critter.maxMinute,
          }
        : {}),
      sourceKey: critter?.descKey ?? 'almanac.sources.critterGeneric',
      canHaveStar: true,
    };
  }

  if (category === 'forage_minerals') {
    const isForage = item.category === 'forage';
    const seasons = isForage ? FORAGE_SEASONS[item.id] : undefined;
    const zones = isForage ? FORAGE_ZONES : RESOURCE_ZONES[item.id];
    const window = isForage ? FORAGE_TIME_WINDOWS[item.id] : undefined;
    return {
      id: item.id,
      item,
      category,
      ...(seasons ? { seasons } : {}),
      ...(zones ? { zones } : {}),
      ...(window ? { minMinute: window.minMinute, maxMinute: window.maxMinute } : {}),
      sourceKey: SOURCE_KEYS[item.id] ?? 'almanac.sources.forageGeneric',
      canHaveStar: isForage,
    };
  }

  return {
    id: item.id,
    item,
    category,
    sourceKey: SOURCE_KEYS[item.id] ?? 'almanac.sources.artisanGeneric',
    canHaveStar: STAR_CAPABLE_ARTISAN_OR_ANIMAL.has(item.id),
  };
}

export const ALMANAC_ENTRIES: readonly AlmanacEntry[] = ITEM_LIST.flatMap((item) => {
  const category = getAlmanacCategoryForItem(item);
  return category ? [buildAlmanacEntry(item, category)] : [];
});

export const ALMANAC_BY_CATEGORY: Record<AlmanacCategoryId, readonly AlmanacEntry[]> = {
  crops: ALMANAC_ENTRIES.filter((entry) => entry.category === 'crops'),
  fish: ALMANAC_ENTRIES.filter((entry) => entry.category === 'fish'),
  critters: ALMANAC_ENTRIES.filter((entry) => entry.category === 'critters'),
  forage_minerals: ALMANAC_ENTRIES.filter((entry) => entry.category === 'forage_minerals'),
  artisan_farm: ALMANAC_ENTRIES.filter((entry) => entry.category === 'artisan_farm'),
};

export function getAlmanacEntriesByCategory(category: AlmanacCategoryId): readonly AlmanacEntry[] {
  return ALMANAC_BY_CATEGORY[category];
}

export function computeAlmanacProgress(
  discoveredItems: readonly string[],
  discoveredStarItems: readonly string[],
): AlmanacProgressSummary {
  const discoveredSet = new Set(discoveredItems);
  const starSet = new Set(discoveredStarItems);

  const byCategory = {} as Record<AlmanacCategoryId, AlmanacCategoryProgress>;
  let total = 0;
  let discovered = 0;
  let starCount = 0;

  for (const cat of ALMANAC_CATEGORY_IDS) {
    const entries = ALMANAC_BY_CATEGORY[cat];
    let catDiscovered = 0;
    let catStar = 0;
    for (const entry of entries) {
      if (discoveredSet.has(entry.id)) {
        catDiscovered += 1;
      }
      if (starSet.has(entry.id)) {
        catStar += 1;
      }
    }
    byCategory[cat] = {
      total: entries.length,
      discovered: catDiscovered,
      starCount: catStar,
    };
    total += entries.length;
    discovered += catDiscovered;
    starCount += catStar;
  }

  const percent = total > 0 ? Math.round((discovered / total) * 100) : 0;
  return { total, discovered, percent, starCount, byCategory };
}

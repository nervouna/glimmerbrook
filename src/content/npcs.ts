import { PALETTE } from './palette';
import type { Direction, NpcExpression, NpcId, Season, Weather, ZoneId } from '../sim/state';

export type { NpcExpression, NpcId };

export interface NpcScheduleWaypoint {
  startMinute: number;
  endMinute: number;
  zone: ZoneId;
  x: number;
  y: number;
  facing: Direction;
  activity: string;
}

export interface NpcDefinition {
  id: NpcId;
  nameKey: string;
  roleKey: string;
  mapPinColor: string;
  portraits: Record<NpcExpression, string>;
  lovedGifts: readonly string[];
  likedGifts: readonly string[];
  sunnySchedule: readonly NpcScheduleWaypoint[];
  rainySchedule: readonly NpcScheduleWaypoint[];
}

export const NPC_IDS: readonly NpcId[] = ['mina', 'bram', 'sora', 'oren'] as const;

export const NPCS: Record<NpcId, NpcDefinition> = {
  mina: {
    id: 'mina',
    nameKey: 'npcs.names.mina',
    roleKey: 'npcs.roles.mina',
    mapPinColor: PALETTE.blossomPink,
    portraits: {
      neutral: './assets/portraits/mina_neutral.png',
      happy: './assets/portraits/mina_happy.png',
      surprised: './assets/portraits/mina_surprised.png',
    },
    lovedGifts: ['tulip', 'strawberry_jam', 'snowdrop_herb'],
    likedGifts: [
      'strawberry',
      'turnip',
      'wild_daffodil',
      'spring_berry',
      'sweet_mint',
      'sun_berry',
      'sunburst_melon',
      'sweet_yam',
      'winter_holly',
      'blossom_swallowtail',
      'meadow_ladybug',
      'fossilized_fern',
      'mooncap_mushroom',
    ],
    sunnySchedule: [
      { startMinute: 360, endMinute: 480, zone: 'square', x: 5, y: 13, facing: 'south', activity: 'morning' },
      { startMinute: 480, endMinute: 1020, zone: 'square', x: 10, y: 7, facing: 'south', activity: 'shop' },
      { startMinute: 1020, endMinute: 1200, zone: 'square', x: 11, y: 17, facing: 'west', activity: 'flowers' },
      { startMinute: 1200, endMinute: 1441, zone: 'square', x: 5, y: 13, facing: 'south', activity: 'rest' },
    ],
    rainySchedule: [
      { startMinute: 360, endMinute: 480, zone: 'square', x: 5, y: 13, facing: 'south', activity: 'morning' },
      { startMinute: 480, endMinute: 1020, zone: 'square', x: 10, y: 7, facing: 'south', activity: 'shop' },
      { startMinute: 1020, endMinute: 1200, zone: 'square', x: 10, y: 7, facing: 'south', activity: 'shelter_rain' },
      { startMinute: 1200, endMinute: 1441, zone: 'square', x: 5, y: 13, facing: 'south', activity: 'rest' },
    ],
  },
  bram: {
    id: 'bram',
    nameKey: 'npcs.names.bram',
    roleKey: 'npcs.roles.bram',
    mapPinColor: PALETTE.warmCedar,
    portraits: {
      neutral: './assets/portraits/bram_neutral.png',
      happy: './assets/portraits/bram_happy.png',
      surprised: './assets/portraits/bram_surprised.png',
    },
    lovedGifts: ['copper_bar', 'golden_pumpkin', 'artisan_pickles'],
    likedGifts: [
      'gold_bar',
      'coal',
      'copper_ore',
      'gold_ore',
      'potato',
      'sweet_corn',
      'chanterelle',
      'wild_chestnut',
      'autumn_salmon',
      'pine_resin_amber',
      'starlight_prism',
    ],
    sunnySchedule: [
      { startMinute: 360, endMinute: 480, zone: 'square', x: 27, y: 13, facing: 'south', activity: 'morning' },
      { startMinute: 480, endMinute: 960, zone: 'square', x: 23, y: 7, facing: 'south', activity: 'forge' },
      { startMinute: 960, endMinute: 1170, zone: 'homestead', x: 16, y: 25, facing: 'south', activity: 'bridge_overlook' },
      { startMinute: 1170, endMinute: 1441, zone: 'square', x: 27, y: 13, facing: 'south', activity: 'rest' },
    ],
    rainySchedule: [
      { startMinute: 360, endMinute: 480, zone: 'square', x: 27, y: 13, facing: 'south', activity: 'morning' },
      { startMinute: 480, endMinute: 960, zone: 'square', x: 23, y: 7, facing: 'south', activity: 'forge' },
      { startMinute: 960, endMinute: 1170, zone: 'square', x: 23, y: 7, facing: 'south', activity: 'shelter_rain' },
      { startMinute: 1170, endMinute: 1441, zone: 'square', x: 27, y: 13, facing: 'south', activity: 'rest' },
    ],
  },
  sora: {
    id: 'sora',
    nameKey: 'npcs.names.sora',
    roleKey: 'npcs.roles.sora',
    mapPinColor: PALETTE.waterMid,
    portraits: {
      neutral: './assets/portraits/sora_neutral.png',
      happy: './assets/portraits/sora_happy.png',
      surprised: './assets/portraits/sora_surprised.png',
    },
    lovedGifts: ['raindrop_koi', 'blueberry', 'tulip', 'dusk_firefly'],
    likedGifts: [
      'rainbow_trout',
      'moonlit_catfish',
      'glimmer_sturgeon',
      'silver_carp',
      'sun_perch',
      'cranberry',
      'wild_daffodil',
      'winter_holly',
      'frost_truffle',
      'moonlit_moth',
      'river_damselfly',
      'sea_tumbled_glass',
      'star_dew_herb',
    ],
    sunnySchedule: [
      { startMinute: 360, endMinute: 570, zone: 'square', x: 6, y: 23, facing: 'south', activity: 'morning' },
      { startMinute: 570, endMinute: 720, zone: 'square', x: 12, y: 14, facing: 'east', activity: 'stroll' },
      { startMinute: 720, endMinute: 1080, zone: 'riverbank', x: 11, y: 8, facing: 'north', activity: 'painting' },
      { startMinute: 1080, endMinute: 1260, zone: 'riverbank', x: 15, y: 13, facing: 'east', activity: 'fishing' },
      { startMinute: 1260, endMinute: 1441, zone: 'square', x: 6, y: 23, facing: 'south', activity: 'rest' },
    ],
    rainySchedule: [
      { startMinute: 360, endMinute: 570, zone: 'square', x: 6, y: 23, facing: 'south', activity: 'morning' },
      { startMinute: 570, endMinute: 1080, zone: 'square', x: 9, y: 7, facing: 'south', activity: 'shelter_rain' },
      { startMinute: 1080, endMinute: 1260, zone: 'riverbank', x: 15, y: 13, facing: 'east', activity: 'fishing' },
      { startMinute: 1260, endMinute: 1441, zone: 'square', x: 6, y: 23, facing: 'south', activity: 'rest' },
    ],
  },
  oren: {
    id: 'oren',
    nameKey: 'npcs.names.oren',
    roleKey: 'npcs.roles.oren',
    mapPinColor: PALETTE.springLeafDark,
    portraits: {
      neutral: './assets/portraits/oren_neutral.png',
      happy: './assets/portraits/oren_happy.png',
      surprised: './assets/portraits/oren_surprised.png',
    },
    lovedGifts: ['artisan_flour', 'golden_egg', 'starlight_jam'],
    likedGifts: [
      'golden_wheat',
      'starlight_root',
      'frost_radish',
      'chanterelle',
      'wild_chestnut',
      'glimmer_sturgeon',
      'rainbow_trout',
      'sunburst_melon',
      'turnip',
      'amber_beetle',
      'raindrop_snail',
      'old_brass_coin',
      'millstone_fragment',
    ],
    sunnySchedule: [
      { startMinute: 360, endMinute: 450, zone: 'square', x: 24, y: 23, facing: 'south', activity: 'morning' },
      { startMinute: 450, endMinute: 720, zone: 'square', x: 15, y: 16, facing: 'north', activity: 'fountain' },
      { startMinute: 720, endMinute: 1050, zone: 'homestead', x: 7, y: 5, facing: 'west', activity: 'windmill' },
      { startMinute: 1050, endMinute: 1230, zone: 'square', x: 18, y: 12, facing: 'south', activity: 'lanterns' },
      { startMinute: 1230, endMinute: 1441, zone: 'square', x: 24, y: 23, facing: 'south', activity: 'rest' },
    ],
    rainySchedule: [
      { startMinute: 360, endMinute: 450, zone: 'square', x: 24, y: 23, facing: 'south', activity: 'morning' },
      { startMinute: 450, endMinute: 720, zone: 'square', x: 12, y: 7, facing: 'south', activity: 'shelter_rain' },
      { startMinute: 720, endMinute: 1230, zone: 'square', x: 24, y: 23, facing: 'south', activity: 'shelter_rain' },
      { startMinute: 1230, endMinute: 1441, zone: 'square', x: 24, y: 23, facing: 'south', activity: 'rest' },
    ],
  },
};

export const NPC_LIST: readonly NpcDefinition[] = NPC_IDS.map((id) => NPCS[id]);

export function getNpcDef(npcId: NpcId): NpcDefinition {
  return NPCS[npcId];
}

export function getNpcScheduleForWeather(
  npcId: NpcId,
  weather: Weather,
): readonly NpcScheduleWaypoint[] {
  const def = NPCS[npcId];
  return weather === 'rainy' ? def.rainySchedule : def.sunnySchedule;
}

export const SEASONAL_BULLETIN_POOLS: Record<Season, readonly string[]> = {
  spring: [
    'turnip',
    'potato',
    'tulip',
    'strawberry',
    'wild_daffodil',
    'spring_berry',
    'brook_minnow',
    'silver_carp',
    'wood',
    'stone',
  ],
  summer: [
    'sunburst_melon',
    'blueberry',
    'sweet_corn',
    'golden_wheat',
    'sweet_mint',
    'sun_berry',
    'brook_minnow',
    'silver_carp',
    'sun_perch',
    'copper_ore',
  ],
  autumn: [
    'sweet_yam',
    'cranberry',
    'golden_pumpkin',
    'sweet_corn',
    'golden_wheat',
    'chanterelle',
    'wild_chestnut',
    'autumn_salmon',
    'copper_ore',
    'copper_bar',
  ],
  winter: [
    'frost_radish',
    'snowdrop_herb',
    'starlight_root',
    'frost_truffle',
    'winter_holly',
    'brook_minnow',
    'glimmer_sturgeon',
    'coal',
    'copper_bar',
    'wood',
  ],
};

import type { Direction, NpcId, Season, ZoneId } from '../sim/state';

export type FestivalId =
  | 'blossom_picnic'
  | 'firefly_derby'
  | 'harvest_tasting'
  | 'lantern_night';

export type FestivalWishId = 'abundant_harvest' | 'warm_friendships' | 'peaceful_skies';

export type FestivalPrizeTier = 'gold' | 'silver' | 'bronze' | 'special';

export interface FestivalStandSpec {
  readonly zone: ZoneId;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly promptKey: string;
}

export interface FestivalNpcSpot {
  readonly x: number;
  readonly y: number;
  readonly facing: Direction;
  readonly activity: string;
}

export interface FestivalDefinition {
  readonly id: FestivalId;
  readonly season: Season;
  readonly venue: ZoneId;
  readonly hostNpcId: NpcId;
  readonly startMinute: number;
  readonly endMinute: number;
  readonly nameKey: string;
  readonly subtitleKey: string;
  readonly descKey: string;
  readonly hostQuoteKey: string;
  readonly activityTitleKey: string;
  readonly activityDescKey: string;
  readonly openBtnKey: string;
  readonly stand: FestivalStandSpec;
  readonly npcSpots: Record<NpcId, FestivalNpcSpot>;
}

export const FESTIVAL_DAY = 14;
export const FESTIVAL_START_MINUTE = 600;
export const FESTIVAL_END_MINUTE = 1080;

export const FESTIVAL_WISH_IDS: readonly FestivalWishId[] = [
  'abundant_harvest',
  'warm_friendships',
  'peaceful_skies',
] as const;

export const FESTIVALS: Record<Season, FestivalDefinition> = {
  spring: {
    id: 'blossom_picnic',
    season: 'spring',
    venue: 'square',
    hostNpcId: 'mina',
    startMinute: FESTIVAL_START_MINUTE,
    endMinute: FESTIVAL_END_MINUTE,
    nameKey: 'festivals.blossom_picnic.name',
    subtitleKey: 'festivals.blossom_picnic.subtitle',
    descKey: 'festivals.blossom_picnic.desc',
    hostQuoteKey: 'festivals.blossom_picnic.hostQuote',
    activityTitleKey: 'festivals.blossom_picnic.activityTitle',
    activityDescKey: 'festivals.blossom_picnic.activityDesc',
    openBtnKey: 'festivals.blossom_picnic.openBtn',
    stand: {
      zone: 'square',
      x: 15,
      y: 17,
      width: 2,
      height: 1,
      promptKey: 'prompts.festivalPicnic',
    },
    npcSpots: {
      mina: { x: 14, y: 17, facing: 'south', activity: 'festival_host' },
      oren: { x: 17, y: 17, facing: 'south', activity: 'festival_picnic' },
      sora: { x: 12, y: 15, facing: 'east', activity: 'festival_picnic' },
      bram: { x: 19, y: 15, facing: 'west', activity: 'festival_picnic' },
    },
  },
  summer: {
    id: 'firefly_derby',
    season: 'summer',
    venue: 'riverbank',
    hostNpcId: 'sora',
    startMinute: FESTIVAL_START_MINUTE,
    endMinute: FESTIVAL_END_MINUTE,
    nameKey: 'festivals.firefly_derby.name',
    subtitleKey: 'festivals.firefly_derby.subtitle',
    descKey: 'festivals.firefly_derby.desc',
    hostQuoteKey: 'festivals.firefly_derby.hostQuote',
    activityTitleKey: 'festivals.firefly_derby.activityTitle',
    activityDescKey: 'festivals.firefly_derby.activityDesc',
    openBtnKey: 'festivals.firefly_derby.openBtn',
    stand: {
      zone: 'riverbank',
      x: 12,
      y: 14,
      width: 1,
      height: 1,
      promptKey: 'prompts.festivalDerby',
    },
    npcSpots: {
      sora: { x: 11, y: 14, facing: 'east', activity: 'festival_host' },
      mina: { x: 11, y: 11, facing: 'east', activity: 'festival_derby' },
      bram: { x: 13, y: 11, facing: 'south', activity: 'festival_derby' },
      oren: { x: 10, y: 13, facing: 'east', activity: 'festival_derby' },
    },
  },
  autumn: {
    id: 'harvest_tasting',
    season: 'autumn',
    venue: 'square',
    hostNpcId: 'oren',
    startMinute: FESTIVAL_START_MINUTE,
    endMinute: FESTIVAL_END_MINUTE,
    nameKey: 'festivals.harvest_tasting.name',
    subtitleKey: 'festivals.harvest_tasting.subtitle',
    descKey: 'festivals.harvest_tasting.desc',
    hostQuoteKey: 'festivals.harvest_tasting.hostQuote',
    activityTitleKey: 'festivals.harvest_tasting.activityTitle',
    activityDescKey: 'festivals.harvest_tasting.activityDesc',
    openBtnKey: 'festivals.harvest_tasting.openBtn',
    stand: {
      zone: 'square',
      x: 15,
      y: 17,
      width: 2,
      height: 1,
      promptKey: 'prompts.festivalHarvest',
    },
    npcSpots: {
      oren: { x: 17, y: 17, facing: 'south', activity: 'festival_host' },
      mina: { x: 14, y: 17, facing: 'south', activity: 'festival_tasting' },
      sora: { x: 12, y: 15, facing: 'east', activity: 'festival_tasting' },
      bram: { x: 19, y: 15, facing: 'west', activity: 'festival_tasting' },
    },
  },
  winter: {
    id: 'lantern_night',
    season: 'winter',
    venue: 'square',
    hostNpcId: 'oren',
    startMinute: FESTIVAL_START_MINUTE,
    endMinute: FESTIVAL_END_MINUTE,
    nameKey: 'festivals.lantern_night.name',
    subtitleKey: 'festivals.lantern_night.subtitle',
    descKey: 'festivals.lantern_night.desc',
    hostQuoteKey: 'festivals.lantern_night.hostQuote',
    activityTitleKey: 'festivals.lantern_night.activityTitle',
    activityDescKey: 'festivals.lantern_night.activityDesc',
    openBtnKey: 'festivals.lantern_night.openBtn',
    stand: {
      zone: 'square',
      x: 15,
      y: 17,
      width: 2,
      height: 1,
      promptKey: 'prompts.festivalLantern',
    },
    npcSpots: {
      oren: { x: 17, y: 17, facing: 'south', activity: 'festival_host' },
      mina: { x: 14, y: 17, facing: 'south', activity: 'festival_lantern' },
      sora: { x: 12, y: 15, facing: 'east', activity: 'festival_lantern' },
      bram: { x: 19, y: 15, facing: 'west', activity: 'festival_lantern' },
    },
  },
};

export const FESTIVAL_LIST: readonly FestivalDefinition[] = [
  FESTIVALS.spring,
  FESTIVALS.summer,
  FESTIVALS.autumn,
  FESTIVALS.winter,
];

export function getFestivalForSeason(season: Season): FestivalDefinition {
  return FESTIVALS[season];
}

export function getFestivalById(festivalId: FestivalId): FestivalDefinition {
  return FESTIVAL_LIST.find((f) => f.id === festivalId) ?? FESTIVALS.spring;
}

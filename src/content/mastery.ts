import type { MasteryPillarId } from '../sim/state';

export const MASTERY_PILLAR_IDS: readonly MasteryPillarId[] = [
  'farming',
  'fishing',
  'community',
  'culinary',
  'cavern',
  'ranching',
];

export const FARMING_STAR_TARGET = 6;
export const FARMING_HARVEST_TARGET = 40;
export const FISHING_STAR_TARGET = 4;
export const COMMUNITY_MIN_HEARTS = 4;
export const CAVERN_TARGET_FLOOR = 10;
export const CAVERN_ARTIFACT_TARGET = 4;

export const CAVERN_MASTERY_ARTIFACTS = [
  'glimmer_bar',
  'quartz_crystal',
  'amber_relic',
  'moonstone_gem',
  'glimmer_shard',
] as const;

export const RANCH_SIGNATURE_GOODS = [
  'golden_egg',
  'artisan_cheese',
  'woven_cloth',
  'artisan_flour',
] as const;

export interface MasteryPillarDefinition {
  readonly id: MasteryPillarId;
  readonly titleKey: string;
  readonly descKey: string;
  readonly iconItemId: string;
}

export const MASTERY_PILLARS: Record<MasteryPillarId, MasteryPillarDefinition> = {
  farming: {
    id: 'farming',
    titleKey: 'mastery.pillars.farming.title',
    descKey: 'mastery.pillars.farming.desc',
    iconItemId: 'golden_pumpkin',
  },
  fishing: {
    id: 'fishing',
    titleKey: 'mastery.pillars.fishing.title',
    descKey: 'mastery.pillars.fishing.desc',
    iconItemId: 'glimmer_sturgeon',
  },
  community: {
    id: 'community',
    titleKey: 'mastery.pillars.community.title',
    descKey: 'mastery.pillars.community.desc',
    iconItemId: 'tulip',
  },
  culinary: {
    id: 'culinary',
    titleKey: 'mastery.pillars.culinary.title',
    descKey: 'mastery.pillars.culinary.desc',
    iconItemId: 'starlight_solstice_cake',
  },
  cavern: {
    id: 'cavern',
    titleKey: 'mastery.pillars.cavern.title',
    descKey: 'mastery.pillars.cavern.desc',
    iconItemId: 'moonstone_gem',
  },
  ranching: {
    id: 'ranching',
    titleKey: 'mastery.pillars.ranching.title',
    descKey: 'mastery.pillars.ranching.desc',
    iconItemId: 'golden_egg',
  },
};

export const MASTERY_PILLAR_LIST: readonly MasteryPillarDefinition[] = MASTERY_PILLAR_IDS.map(
  (id) => MASTERY_PILLARS[id],
);

import type { ZoneId } from '../sim/state';

export const AFTERNOON_DIG_SPOT_MINUTE = 660;
export const NIGHT_FORAGE_MINUTE = 1140;
export const NIGHT_FORAGE_ITEMS = ['mooncap_mushroom', 'star_dew_herb'] as const;

export const CURIO_IDS = [
  'old_brass_coin',
  'painted_glaze_shard',
  'sea_tumbled_glass',
  'pine_resin_amber',
  'fossilized_fern',
  'sun_bleached_shell',
  'millstone_fragment',
  'starlight_prism',
] as const;

export type CurioId = (typeof CURIO_IDS)[number];

export interface CurioDefinition {
  readonly id: CurioId;
  readonly nameKey: string;
  readonly sourceKey: string;
  readonly loreKey: string;
  readonly sellPrice: number;
  readonly zones: readonly ZoneId[];
  readonly rainBoosted?: boolean;
}

export const CURIOS: Record<CurioId, CurioDefinition> = {
  old_brass_coin: {
    id: 'old_brass_coin',
    nameKey: 'curios.old_brass_coin',
    sourceKey: 'almanac.sources.curio_old_brass_coin',
    loreKey: 'curioDisplay.lore.old_brass_coin',
    sellPrice: 45,
    zones: ['homestead', 'square', 'riverbank'],
  },
  painted_glaze_shard: {
    id: 'painted_glaze_shard',
    nameKey: 'curios.painted_glaze_shard',
    sourceKey: 'almanac.sources.curio_painted_glaze_shard',
    loreKey: 'curioDisplay.lore.painted_glaze_shard',
    sellPrice: 55,
    zones: ['homestead', 'riverbank'],
  },
  sea_tumbled_glass: {
    id: 'sea_tumbled_glass',
    nameKey: 'curios.sea_tumbled_glass',
    sourceKey: 'almanac.sources.curio_sea_tumbled_glass',
    loreKey: 'curioDisplay.lore.sea_tumbled_glass',
    sellPrice: 50,
    zones: ['riverbank'],
  },
  pine_resin_amber: {
    id: 'pine_resin_amber',
    nameKey: 'curios.pine_resin_amber',
    sourceKey: 'almanac.sources.curio_pine_resin_amber',
    loreKey: 'curioDisplay.lore.pine_resin_amber',
    sellPrice: 75,
    zones: ['homestead', 'quarry'],
  },
  fossilized_fern: {
    id: 'fossilized_fern',
    nameKey: 'curios.fossilized_fern',
    sourceKey: 'almanac.sources.curio_fossilized_fern',
    loreKey: 'curioDisplay.lore.fossilized_fern',
    sellPrice: 70,
    zones: ['riverbank', 'quarry'],
  },
  sun_bleached_shell: {
    id: 'sun_bleached_shell',
    nameKey: 'curios.sun_bleached_shell',
    sourceKey: 'almanac.sources.curio_sun_bleached_shell',
    loreKey: 'curioDisplay.lore.sun_bleached_shell',
    sellPrice: 40,
    zones: ['riverbank'],
  },
  millstone_fragment: {
    id: 'millstone_fragment',
    nameKey: 'curios.millstone_fragment',
    sourceKey: 'almanac.sources.curio_millstone_fragment',
    loreKey: 'curioDisplay.lore.millstone_fragment',
    sellPrice: 80,
    zones: ['homestead', 'quarry'],
  },
  starlight_prism: {
    id: 'starlight_prism',
    nameKey: 'curios.starlight_prism',
    sourceKey: 'almanac.sources.curio_starlight_prism',
    loreKey: 'curioDisplay.lore.starlight_prism',
    sellPrice: 120,
    zones: ['quarry', 'riverbank'],
    rainBoosted: true,
  },
};

export const CURIO_LIST: readonly CurioDefinition[] = CURIO_IDS.map((id) => CURIOS[id]);

export function getCurioDef(id: string): CurioDefinition | undefined {
  return (CURIOS as Record<string, CurioDefinition | undefined>)[id];
}

export const DRIFT_NOTE_IDS = [
  'bram_bridge_blueprint',
  'oren_windmill_sails',
  'sora_dusk_arrival',
  'mina_plaza_flowerbeds',
  'first_lantern_night',
  'river_glass_story',
] as const;

export type DriftNoteId = (typeof DRIFT_NOTE_IDS)[number];

export interface DriftNoteDefinition {
  readonly id: DriftNoteId;
  readonly titleKey: string;
  readonly bodyKey: string;
  readonly authorKey: string;
}

export const DRIFT_NOTES: Record<DriftNoteId, DriftNoteDefinition> = {
  bram_bridge_blueprint: {
    id: 'bram_bridge_blueprint',
    titleKey: 'curioDisplay.notes.bram_bridge_blueprint.title',
    bodyKey: 'curioDisplay.notes.bram_bridge_blueprint.body',
    authorKey: 'curioDisplay.notes.bram_bridge_blueprint.author',
  },
  oren_windmill_sails: {
    id: 'oren_windmill_sails',
    titleKey: 'curioDisplay.notes.oren_windmill_sails.title',
    bodyKey: 'curioDisplay.notes.oren_windmill_sails.body',
    authorKey: 'curioDisplay.notes.oren_windmill_sails.author',
  },
  sora_dusk_arrival: {
    id: 'sora_dusk_arrival',
    titleKey: 'curioDisplay.notes.sora_dusk_arrival.title',
    bodyKey: 'curioDisplay.notes.sora_dusk_arrival.body',
    authorKey: 'curioDisplay.notes.sora_dusk_arrival.author',
  },
  mina_plaza_flowerbeds: {
    id: 'mina_plaza_flowerbeds',
    titleKey: 'curioDisplay.notes.mina_plaza_flowerbeds.title',
    bodyKey: 'curioDisplay.notes.mina_plaza_flowerbeds.body',
    authorKey: 'curioDisplay.notes.mina_plaza_flowerbeds.author',
  },
  first_lantern_night: {
    id: 'first_lantern_night',
    titleKey: 'curioDisplay.notes.first_lantern_night.title',
    bodyKey: 'curioDisplay.notes.first_lantern_night.body',
    authorKey: 'curioDisplay.notes.first_lantern_night.author',
  },
  river_glass_story: {
    id: 'river_glass_story',
    titleKey: 'curioDisplay.notes.river_glass_story.title',
    bodyKey: 'curioDisplay.notes.river_glass_story.body',
    authorKey: 'curioDisplay.notes.river_glass_story.author',
  },
};

export const DRIFT_NOTE_LIST: readonly DriftNoteDefinition[] = DRIFT_NOTE_IDS.map(
  (id) => DRIFT_NOTES[id],
);

export function getDriftNoteDef(id: string): DriftNoteDefinition | undefined {
  return (DRIFT_NOTES as Record<string, DriftNoteDefinition | undefined>)[id];
}

export interface CurioMilestoneDefinition {
  readonly threshold: 2 | 4 | 6 | 8;
  readonly titleKey: string;
  readonly rewardSummaryKey: string;
  readonly rewardGold: number;
  readonly bonusMaxStamina: number;
  readonly rewardItems: readonly { itemId: string; count: number }[];
  readonly grantsArchivistTitle: boolean;
}

export const VALLEY_ARCHIVIST_THRESHOLD = 8;

export const CURIO_MILESTONES: readonly CurioMilestoneDefinition[] = [
  {
    threshold: 2,
    titleKey: 'curioDisplay.milestones.m2.title',
    rewardSummaryKey: 'curioDisplay.milestones.m2.reward',
    rewardGold: 150,
    bonusMaxStamina: 0,
    rewardItems: [{ itemId: 'seed_tulip', count: 3 }],
    grantsArchivistTitle: false,
  },
  {
    threshold: 4,
    titleKey: 'curioDisplay.milestones.m4.title',
    rewardSummaryKey: 'curioDisplay.milestones.m4.reward',
    rewardGold: 300,
    bonusMaxStamina: 10,
    rewardItems: [],
    grantsArchivistTitle: false,
  },
  {
    threshold: 6,
    titleKey: 'curioDisplay.milestones.m6.title',
    rewardSummaryKey: 'curioDisplay.milestones.m6.reward',
    rewardGold: 500,
    bonusMaxStamina: 0,
    rewardItems: [{ itemId: 'firefly_jar', count: 2 }],
    grantsArchivistTitle: false,
  },
  {
    threshold: 8,
    titleKey: 'curioDisplay.milestones.m8.title',
    rewardSummaryKey: 'curioDisplay.milestones.m8.reward',
    rewardGold: 1000,
    bonusMaxStamina: 15,
    rewardItems: [],
    grantsArchivistTitle: true,
  },
];

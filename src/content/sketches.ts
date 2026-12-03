import type { SketchPromptId, Weather, ZoneId } from '../sim/state';

export type { SketchPromptId };

export interface SketchPromptDefinition {
  readonly id: SketchPromptId;
  readonly titleKey: string;
  readonly hintKey: string;
  readonly targetZone: ZoneId;
  readonly targetPoint?: {
    readonly x: number;
    readonly y: number;
    readonly radius: number;
  };
  readonly preferredTimeRange: {
    readonly minMinute: number;
    readonly maxMinute: number;
  };
  readonly preferredWeathers?: readonly Weather[];
  readonly requiredRestorationStage?: number;
  readonly baseRewardGold: number;
}

export const SKETCH_PROMPT_IDS: readonly SketchPromptId[] = [
  'morning_homestead_garden',
  'farmhouse_porch_golden',
  'brookside_fountain_dusk',
  'lantern_village_square',
  'riverbank_pier_reflection',
  'sora_riverside_easel',
  'raindrops_cobblestones',
  'restored_windmill_silhouette',
  'quarry_waterfall_mist',
  'homestead_pond_firefly_night',
  'cozy_chickens_coop',
  'lantern_shrine_twilight',
] as const;

export const SKETCH_PROMPTS: Record<SketchPromptId, SketchPromptDefinition> = {
  morning_homestead_garden: {
    id: 'morning_homestead_garden',
    titleKey: 'sketches.prompts.morning_homestead_garden.title',
    hintKey: 'sketches.prompts.morning_homestead_garden.hint',
    targetZone: 'homestead',
    targetPoint: { x: 17.5, y: 12.5, radius: 6.5 },
    preferredTimeRange: { minMinute: 360, maxMinute: 570 },
    baseRewardGold: 60,
  },
  farmhouse_porch_golden: {
    id: 'farmhouse_porch_golden',
    titleKey: 'sketches.prompts.farmhouse_porch_golden.title',
    hintKey: 'sketches.prompts.farmhouse_porch_golden.hint',
    targetZone: 'homestead',
    targetPoint: { x: 17.5, y: 6.0, radius: 5.5 },
    preferredTimeRange: { minMinute: 990, maxMinute: 1170 },
    baseRewardGold: 75,
  },
  brookside_fountain_dusk: {
    id: 'brookside_fountain_dusk',
    titleKey: 'sketches.prompts.brookside_fountain_dusk.title',
    hintKey: 'sketches.prompts.brookside_fountain_dusk.hint',
    targetZone: 'square',
    targetPoint: { x: 16.0, y: 14.0, radius: 5.5 },
    preferredTimeRange: { minMinute: 990, maxMinute: 1170 },
    baseRewardGold: 75,
  },
  lantern_village_square: {
    id: 'lantern_village_square',
    titleKey: 'sketches.prompts.lantern_village_square.title',
    hintKey: 'sketches.prompts.lantern_village_square.hint',
    targetZone: 'square',
    preferredTimeRange: { minMinute: 1170, maxMinute: 1410 },
    baseRewardGold: 85,
  },
  riverbank_pier_reflection: {
    id: 'riverbank_pier_reflection',
    titleKey: 'sketches.prompts.riverbank_pier_reflection.title',
    hintKey: 'sketches.prompts.riverbank_pier_reflection.hint',
    targetZone: 'riverbank',
    targetPoint: { x: 15.0, y: 12.5, radius: 5.5 },
    preferredTimeRange: { minMinute: 660, maxMinute: 990 },
    preferredWeathers: ['breezy'],
    baseRewardGold: 80,
  },
  sora_riverside_easel: {
    id: 'sora_riverside_easel',
    titleKey: 'sketches.prompts.sora_riverside_easel.title',
    hintKey: 'sketches.prompts.sora_riverside_easel.hint',
    targetZone: 'riverbank',
    targetPoint: { x: 11.5, y: 7.5, radius: 5.0 },
    preferredTimeRange: { minMinute: 720, maxMinute: 1080 },
    baseRewardGold: 75,
  },
  raindrops_cobblestones: {
    id: 'raindrops_cobblestones',
    titleKey: 'sketches.prompts.raindrops_cobblestones.title',
    hintKey: 'sketches.prompts.raindrops_cobblestones.hint',
    targetZone: 'square',
    preferredTimeRange: { minMinute: 360, maxMinute: 1440 },
    preferredWeathers: ['rainy'],
    baseRewardGold: 80,
  },
  restored_windmill_silhouette: {
    id: 'restored_windmill_silhouette',
    titleKey: 'sketches.prompts.restored_windmill_silhouette.title',
    hintKey: 'sketches.prompts.restored_windmill_silhouette.hint',
    targetZone: 'homestead',
    targetPoint: { x: 5.5, y: 4.5, radius: 5.5 },
    preferredTimeRange: { minMinute: 990, maxMinute: 1170 },
    requiredRestorationStage: 3,
    baseRewardGold: 110,
  },
  quarry_waterfall_mist: {
    id: 'quarry_waterfall_mist',
    titleKey: 'sketches.prompts.quarry_waterfall_mist.title',
    hintKey: 'sketches.prompts.quarry_waterfall_mist.hint',
    targetZone: 'quarry',
    targetPoint: { x: 23.5, y: 9.5, radius: 5.5 },
    preferredTimeRange: { minMinute: 660, maxMinute: 990 },
    requiredRestorationStage: 1,
    baseRewardGold: 90,
  },
  homestead_pond_firefly_night: {
    id: 'homestead_pond_firefly_night',
    titleKey: 'sketches.prompts.homestead_pond_firefly_night.title',
    hintKey: 'sketches.prompts.homestead_pond_firefly_night.hint',
    targetZone: 'homestead',
    targetPoint: { x: 28.5, y: 19.5, radius: 5.5 },
    preferredTimeRange: { minMinute: 1170, maxMinute: 1410 },
    baseRewardGold: 85,
  },
  cozy_chickens_coop: {
    id: 'cozy_chickens_coop',
    titleKey: 'sketches.prompts.cozy_chickens_coop.title',
    hintKey: 'sketches.prompts.cozy_chickens_coop.hint',
    targetZone: 'homestead',
    targetPoint: { x: 6.5, y: 13.0, radius: 5.5 },
    preferredTimeRange: { minMinute: 420, maxMinute: 720 },
    requiredRestorationStage: 2,
    baseRewardGold: 95,
  },
  lantern_shrine_twilight: {
    id: 'lantern_shrine_twilight',
    titleKey: 'sketches.prompts.lantern_shrine_twilight.title',
    hintKey: 'sketches.prompts.lantern_shrine_twilight.hint',
    targetZone: 'quarry',
    targetPoint: { x: 19.5, y: 5.0, radius: 5.0 },
    preferredTimeRange: { minMinute: 990, maxMinute: 1200 },
    requiredRestorationStage: 1,
    baseRewardGold: 100,
  },
};

export const SKETCH_PROMPT_LIST: readonly SketchPromptDefinition[] = SKETCH_PROMPT_IDS.map(
  (id) => SKETCH_PROMPTS[id],
);

export function getSketchPromptDef(promptId: SketchPromptId): SketchPromptDefinition {
  return SKETCH_PROMPTS[promptId];
}

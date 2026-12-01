import type { NpcExpression, NpcId, Quality } from '../sim/state';

export type HeartEventId =
  | 'mina_2'
  | 'mina_4'
  | 'bram_2'
  | 'bram_4'
  | 'sora_2'
  | 'sora_4'
  | 'oren_2'
  | 'oren_4';

export interface HeartEventBeat {
  speaker: NpcId | 'narrator';
  expression: NpcExpression;
  textKey: string;
}

export interface HeartEventChoice {
  labelKey: string;
  responseTextKey: string;
  responseExpression: NpcExpression;
  friendshipBonus: number;
}

export interface HeartEventDefinition {
  id: HeartEventId;
  npcId: NpcId;
  requiredHearts: 2 | 4;
  titleKey: string;
  locationKey: string;
  summaryKey: string;
  beats: readonly HeartEventBeat[];
  choicePromptKey: string;
  choices: readonly [HeartEventChoice, HeartEventChoice];
  closingBeat: HeartEventBeat;
  unlockedRecipeId: string;
  rewardItem: {
    itemId: string;
    count: number;
    quality: Quality;
  };
}

export const HEART_EVENTS: Record<HeartEventId, HeartEventDefinition> = {
  mina_2: {
    id: 'mina_2',
    npcId: 'mina',
    requiredHearts: 2,
    titleKey: 'heartEvents.events.mina_2.title',
    locationKey: 'heartEvents.events.mina_2.location',
    summaryKey: 'heartEvents.events.mina_2.summary',
    beats: [
      { speaker: 'narrator', expression: 'neutral', textKey: 'heartEvents.events.mina_2.beat1' },
      { speaker: 'mina', expression: 'surprised', textKey: 'heartEvents.events.mina_2.beat2' },
      { speaker: 'mina', expression: 'neutral', textKey: 'heartEvents.events.mina_2.beat3' },
      { speaker: 'mina', expression: 'happy', textKey: 'heartEvents.events.mina_2.beat4' },
    ],
    choicePromptKey: 'heartEvents.events.mina_2.choicePrompt',
    choices: [
      {
        labelKey: 'heartEvents.events.mina_2.choice0Label',
        responseTextKey: 'heartEvents.events.mina_2.choice0Response',
        responseExpression: 'happy',
        friendshipBonus: 25,
      },
      {
        labelKey: 'heartEvents.events.mina_2.choice1Label',
        responseTextKey: 'heartEvents.events.mina_2.choice1Response',
        responseExpression: 'surprised',
        friendshipBonus: 15,
      },
    ],
    closingBeat: {
      speaker: 'mina',
      expression: 'happy',
      textKey: 'heartEvents.events.mina_2.closing',
    },
    unlockedRecipeId: 'sunlit_berry_tart',
    rewardItem: { itemId: 'seed_tulip', count: 2, quality: 0 },
  },
  mina_4: {
    id: 'mina_4',
    npcId: 'mina',
    requiredHearts: 4,
    titleKey: 'heartEvents.events.mina_4.title',
    locationKey: 'heartEvents.events.mina_4.location',
    summaryKey: 'heartEvents.events.mina_4.summary',
    beats: [
      { speaker: 'narrator', expression: 'neutral', textKey: 'heartEvents.events.mina_4.beat1' },
      { speaker: 'mina', expression: 'happy', textKey: 'heartEvents.events.mina_4.beat2' },
      { speaker: 'mina', expression: 'surprised', textKey: 'heartEvents.events.mina_4.beat3' },
      { speaker: 'mina', expression: 'happy', textKey: 'heartEvents.events.mina_4.beat4' },
    ],
    choicePromptKey: 'heartEvents.events.mina_4.choicePrompt',
    choices: [
      {
        labelKey: 'heartEvents.events.mina_4.choice0Label',
        responseTextKey: 'heartEvents.events.mina_4.choice0Response',
        responseExpression: 'happy',
        friendshipBonus: 15,
      },
      {
        labelKey: 'heartEvents.events.mina_4.choice1Label',
        responseTextKey: 'heartEvents.events.mina_4.choice1Response',
        responseExpression: 'happy',
        friendshipBonus: 25,
      },
    ],
    closingBeat: {
      speaker: 'mina',
      expression: 'happy',
      textKey: 'heartEvents.events.mina_4.closing',
    },
    unlockedRecipeId: 'blossom_nectar_tea',
    rewardItem: { itemId: 'strawberry_jam', count: 1, quality: 1 },
  },
  bram_2: {
    id: 'bram_2',
    npcId: 'bram',
    requiredHearts: 2,
    titleKey: 'heartEvents.events.bram_2.title',
    locationKey: 'heartEvents.events.bram_2.location',
    summaryKey: 'heartEvents.events.bram_2.summary',
    beats: [
      { speaker: 'narrator', expression: 'neutral', textKey: 'heartEvents.events.bram_2.beat1' },
      { speaker: 'bram', expression: 'neutral', textKey: 'heartEvents.events.bram_2.beat2' },
      { speaker: 'bram', expression: 'surprised', textKey: 'heartEvents.events.bram_2.beat3' },
    ],
    choicePromptKey: 'heartEvents.events.bram_2.choicePrompt',
    choices: [
      {
        labelKey: 'heartEvents.events.bram_2.choice0Label',
        responseTextKey: 'heartEvents.events.bram_2.choice0Response',
        responseExpression: 'happy',
        friendshipBonus: 25,
      },
      {
        labelKey: 'heartEvents.events.bram_2.choice1Label',
        responseTextKey: 'heartEvents.events.bram_2.choice1Response',
        responseExpression: 'neutral',
        friendshipBonus: 15,
      },
    ],
    closingBeat: {
      speaker: 'bram',
      expression: 'happy',
      textKey: 'heartEvents.events.bram_2.closing',
    },
    unlockedRecipeId: 'hearth_pumpkin_stew',
    rewardItem: { itemId: 'coal', count: 3, quality: 0 },
  },
  bram_4: {
    id: 'bram_4',
    npcId: 'bram',
    requiredHearts: 4,
    titleKey: 'heartEvents.events.bram_4.title',
    locationKey: 'heartEvents.events.bram_4.location',
    summaryKey: 'heartEvents.events.bram_4.summary',
    beats: [
      { speaker: 'narrator', expression: 'neutral', textKey: 'heartEvents.events.bram_4.beat1' },
      { speaker: 'bram', expression: 'neutral', textKey: 'heartEvents.events.bram_4.beat2' },
      { speaker: 'bram', expression: 'happy', textKey: 'heartEvents.events.bram_4.beat3' },
      { speaker: 'bram', expression: 'surprised', textKey: 'heartEvents.events.bram_4.beat4' },
    ],
    choicePromptKey: 'heartEvents.events.bram_4.choicePrompt',
    choices: [
      {
        labelKey: 'heartEvents.events.bram_4.choice0Label',
        responseTextKey: 'heartEvents.events.bram_4.choice0Response',
        responseExpression: 'happy',
        friendshipBonus: 15,
      },
      {
        labelKey: 'heartEvents.events.bram_4.choice1Label',
        responseTextKey: 'heartEvents.events.bram_4.choice1Response',
        responseExpression: 'happy',
        friendshipBonus: 25,
      },
    ],
    closingBeat: {
      speaker: 'bram',
      expression: 'happy',
      textKey: 'heartEvents.events.bram_4.closing',
    },
    unlockedRecipeId: 'golden_forge_feast',
    rewardItem: { itemId: 'gold_bar', count: 1, quality: 0 },
  },
  sora_2: {
    id: 'sora_2',
    npcId: 'sora',
    requiredHearts: 2,
    titleKey: 'heartEvents.events.sora_2.title',
    locationKey: 'heartEvents.events.sora_2.location',
    summaryKey: 'heartEvents.events.sora_2.summary',
    beats: [
      { speaker: 'narrator', expression: 'neutral', textKey: 'heartEvents.events.sora_2.beat1' },
      { speaker: 'sora', expression: 'neutral', textKey: 'heartEvents.events.sora_2.beat2' },
      { speaker: 'sora', expression: 'surprised', textKey: 'heartEvents.events.sora_2.beat3' },
      { speaker: 'sora', expression: 'happy', textKey: 'heartEvents.events.sora_2.beat4' },
    ],
    choicePromptKey: 'heartEvents.events.sora_2.choicePrompt',
    choices: [
      {
        labelKey: 'heartEvents.events.sora_2.choice0Label',
        responseTextKey: 'heartEvents.events.sora_2.choice0Response',
        responseExpression: 'happy',
        friendshipBonus: 25,
      },
      {
        labelKey: 'heartEvents.events.sora_2.choice1Label',
        responseTextKey: 'heartEvents.events.sora_2.choice1Response',
        responseExpression: 'surprised',
        friendshipBonus: 15,
      },
    ],
    closingBeat: {
      speaker: 'sora',
      expression: 'happy',
      textKey: 'heartEvents.events.sora_2.closing',
    },
    unlockedRecipeId: 'river_trout_medley',
    rewardItem: { itemId: 'blueberry', count: 2, quality: 0 },
  },
  sora_4: {
    id: 'sora_4',
    npcId: 'sora',
    requiredHearts: 4,
    titleKey: 'heartEvents.events.sora_4.title',
    locationKey: 'heartEvents.events.sora_4.location',
    summaryKey: 'heartEvents.events.sora_4.summary',
    beats: [
      { speaker: 'narrator', expression: 'neutral', textKey: 'heartEvents.events.sora_4.beat1' },
      { speaker: 'sora', expression: 'happy', textKey: 'heartEvents.events.sora_4.beat2' },
      { speaker: 'sora', expression: 'neutral', textKey: 'heartEvents.events.sora_4.beat3' },
      { speaker: 'sora', expression: 'surprised', textKey: 'heartEvents.events.sora_4.beat4' },
    ],
    choicePromptKey: 'heartEvents.events.sora_4.choicePrompt',
    choices: [
      {
        labelKey: 'heartEvents.events.sora_4.choice0Label',
        responseTextKey: 'heartEvents.events.sora_4.choice0Response',
        responseExpression: 'happy',
        friendshipBonus: 15,
      },
      {
        labelKey: 'heartEvents.events.sora_4.choice1Label',
        responseTextKey: 'heartEvents.events.sora_4.choice1Response',
        responseExpression: 'happy',
        friendshipBonus: 25,
      },
    ],
    closingBeat: {
      speaker: 'sora',
      expression: 'happy',
      textKey: 'heartEvents.events.sora_4.closing',
    },
    unlockedRecipeId: 'twilight_koi_sashimi',
    rewardItem: { itemId: 'raindrop_koi', count: 1, quality: 1 },
  },
  oren_2: {
    id: 'oren_2',
    npcId: 'oren',
    requiredHearts: 2,
    titleKey: 'heartEvents.events.oren_2.title',
    locationKey: 'heartEvents.events.oren_2.location',
    summaryKey: 'heartEvents.events.oren_2.summary',
    beats: [
      { speaker: 'narrator', expression: 'neutral', textKey: 'heartEvents.events.oren_2.beat1' },
      { speaker: 'oren', expression: 'happy', textKey: 'heartEvents.events.oren_2.beat2' },
      { speaker: 'oren', expression: 'neutral', textKey: 'heartEvents.events.oren_2.beat3' },
    ],
    choicePromptKey: 'heartEvents.events.oren_2.choicePrompt',
    choices: [
      {
        labelKey: 'heartEvents.events.oren_2.choice0Label',
        responseTextKey: 'heartEvents.events.oren_2.choice0Response',
        responseExpression: 'happy',
        friendshipBonus: 25,
      },
      {
        labelKey: 'heartEvents.events.oren_2.choice1Label',
        responseTextKey: 'heartEvents.events.oren_2.choice1Response',
        responseExpression: 'surprised',
        friendshipBonus: 15,
      },
    ],
    closingBeat: {
      speaker: 'oren',
      expression: 'happy',
      textKey: 'heartEvents.events.oren_2.closing',
    },
    unlockedRecipeId: 'windmill_honey_loaf',
    rewardItem: { itemId: 'artisan_flour', count: 2, quality: 0 },
  },
  oren_4: {
    id: 'oren_4',
    npcId: 'oren',
    requiredHearts: 4,
    titleKey: 'heartEvents.events.oren_4.title',
    locationKey: 'heartEvents.events.oren_4.location',
    summaryKey: 'heartEvents.events.oren_4.summary',
    beats: [
      { speaker: 'narrator', expression: 'neutral', textKey: 'heartEvents.events.oren_4.beat1' },
      { speaker: 'oren', expression: 'neutral', textKey: 'heartEvents.events.oren_4.beat2' },
      { speaker: 'oren', expression: 'surprised', textKey: 'heartEvents.events.oren_4.beat3' },
      { speaker: 'oren', expression: 'happy', textKey: 'heartEvents.events.oren_4.beat4' },
    ],
    choicePromptKey: 'heartEvents.events.oren_4.choicePrompt',
    choices: [
      {
        labelKey: 'heartEvents.events.oren_4.choice0Label',
        responseTextKey: 'heartEvents.events.oren_4.choice0Response',
        responseExpression: 'happy',
        friendshipBonus: 15,
      },
      {
        labelKey: 'heartEvents.events.oren_4.choice1Label',
        responseTextKey: 'heartEvents.events.oren_4.choice1Response',
        responseExpression: 'happy',
        friendshipBonus: 25,
      },
    ],
    closingBeat: {
      speaker: 'oren',
      expression: 'happy',
      textKey: 'heartEvents.events.oren_4.closing',
    },
    unlockedRecipeId: 'starlight_solstice_cake',
    rewardItem: { itemId: 'golden_egg', count: 1, quality: 1 },
  },
};

export const HEART_EVENT_LIST: readonly HeartEventDefinition[] = [
  HEART_EVENTS.mina_2,
  HEART_EVENTS.mina_4,
  HEART_EVENTS.bram_2,
  HEART_EVENTS.bram_4,
  HEART_EVENTS.sora_2,
  HEART_EVENTS.sora_4,
  HEART_EVENTS.oren_2,
  HEART_EVENTS.oren_4,
];

export function getHeartEventById(eventId: string): HeartEventDefinition | undefined {
  return HEART_EVENTS[eventId as HeartEventId];
}

export function getHeartEventsForNpc(npcId: NpcId): readonly HeartEventDefinition[] {
  return HEART_EVENT_LIST.filter((evt) => evt.npcId === npcId).sort(
    (a, b) => a.requiredHearts - b.requiredHearts,
  );
}

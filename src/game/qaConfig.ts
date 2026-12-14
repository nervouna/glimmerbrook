import type { Locale } from '../i18n';
import type { Season, Weather, ZoneId } from '../sim/state';
import { DAYS_PER_SEASON, MINUTES_PER_DAY } from '../sim/time';

export type QAPresetName =
  | 'brookside_projects'
  | 'wildsong_score'
  | 'wildsong_garden'
  | 'dawn'
  | 'noon'
  | 'golden'
  | 'rainy_night'
  | 'lantern_night'
  | 'winter_snow'
  | 'occlusion_test'
  | 'farming_showcase'
  | 'farmhouse_interior'
  | 'ledger_preview'
  | 'square_dusk'
  | 'riverbank_golden'
  | 'quarry_shrine'
  | 'summer_homestead'
  | 'autumn_homestead'
  | 'fishing_demo'
  | 'fishing_caught'
  | 'townsfolk_dialogue'
  | 'heart_event_preview'
  | 'craft_coop_showcase'
  | 'shop_preview'
  | 'journal_crafting_preview'
  | 'restoration_windmill'
  | 'restoration_finale'
  | 'festival_spring'
  | 'festival_summer'
  | 'festival_autumn'
  | 'festival_winter'
  | 'title_diorama'
  | 'almanac_preview'
  | 'photo_mode_preview'
  | 'kitchen_preview'
  | 'cavern_strata'
  | 'ranch_barn_showcase'
  | 'winter_automation'
  | 'mastery_showcase';

export type CameraYawIndex = 0 | 1 | 2 | 3;

export interface QAPresetConfig {
  name: QAPresetName;
  year?: number;
  season: Season;
  day: number;
  minuteOfDay: number;
  weather: Weather;
  activeZone?: ZoneId;
  cameraYawIndex: CameraYawIndex;
  playerPosition: { x: number; z: number };
  paused: boolean;
  restorationStage?: number;
}

export const QA_PRESETS: Record<QAPresetName, QAPresetConfig> = {
  brookside_projects: {
    name: 'brookside_projects',
    year: 1,
    season: 'spring',
    day: 6,
    minuteOfDay: 600,
    weather: 'breezy',
    activeZone: 'square',
    cameraYawIndex: 0,
    playerPosition: { x: 10.5, z: 8.5 },
    paused: false,
  },
  wildsong_score: {
    name: 'wildsong_score',
    year: 1,
    season: 'spring',
    day: 6,
    minuteOfDay: 1170,
    weather: 'breezy',
    cameraYawIndex: 0,
    playerPosition: { x: 17.5, z: 9.5 },
    paused: false,
  },
  wildsong_garden: {
    name: 'wildsong_garden',
    year: 1,
    season: 'spring',
    day: 6,
    minuteOfDay: 485,
    weather: 'breezy',
    cameraYawIndex: 0,
    playerPosition: { x: 17.5, z: 9.5 },
    paused: false,
  },
  dawn: {
    name: 'dawn',
    season: 'spring',
    day: 1,
    minuteOfDay: 390,
    weather: 'sunny',
    cameraYawIndex: 0,
    playerPosition: { x: 17.5, z: 7.5 },
    paused: true,
  },
  noon: {
    name: 'noon',
    season: 'spring',
    day: 1,
    minuteOfDay: 720,
    weather: 'sunny',
    cameraYawIndex: 0,
    playerPosition: { x: 17.5, z: 8.5 },
    paused: true,
  },
  golden: {
    name: 'golden',
    season: 'spring',
    day: 1,
    minuteOfDay: 1050,
    weather: 'breezy',
    cameraYawIndex: 0,
    playerPosition: { x: 18.5, z: 9.5 },
    paused: true,
  },
  rainy_night: {
    name: 'rainy_night',
    season: 'spring',
    day: 2,
    minuteOfDay: 1320,
    weather: 'rainy',
    cameraYawIndex: 0,
    playerPosition: { x: 18.5, z: 8.5 },
    paused: true,
  },
  lantern_night: {
    name: 'lantern_night',
    season: 'summer',
    day: 4,
    minuteOfDay: 1320,
    weather: 'sunny',
    cameraYawIndex: 0,
    playerPosition: { x: 20.5, z: 12.5 },
    paused: true,
  },
  winter_snow: {
    name: 'winter_snow',
    season: 'winter',
    day: 5,
    minuteOfDay: 540,
    weather: 'rainy',
    cameraYawIndex: 0,
    playerPosition: { x: 17.5, z: 8.5 },
    paused: true,
  },
  occlusion_test: {
    name: 'occlusion_test',
    season: 'spring',
    day: 1,
    minuteOfDay: 720,
    weather: 'sunny',
    cameraYawIndex: 0,
    playerPosition: { x: 17.5, z: 1.55 },
    paused: true,
  },
  farming_showcase: {
    name: 'farming_showcase',
    season: 'spring',
    day: 4,
    minuteOfDay: 570,
    weather: 'sunny',
    activeZone: 'homestead',
    cameraYawIndex: 0,
    playerPosition: { x: 17.5, z: 10.5 },
    paused: true,
  },
  farmhouse_interior: {
    name: 'farmhouse_interior',
    season: 'spring',
    day: 4,
    minuteOfDay: 1230,
    weather: 'sunny',
    activeZone: 'farmhouse',
    cameraYawIndex: 0,
    playerPosition: { x: 6.0, z: 6.2 },
    paused: true,
  },
  ledger_preview: {
    name: 'ledger_preview',
    season: 'spring',
    day: 5,
    minuteOfDay: 360,
    weather: 'sunny',
    activeZone: 'farmhouse',
    cameraYawIndex: 0,
    playerPosition: { x: 5.5, z: 4.5 },
    paused: true,
  },
  square_dusk: {
    name: 'square_dusk',
    season: 'spring',
    day: 5,
    minuteOfDay: 1110,
    weather: 'sunny',
    activeZone: 'square',
    cameraYawIndex: 0,
    playerPosition: { x: 16.0, z: 18.5 },
    paused: true,
  },
  riverbank_golden: {
    name: 'riverbank_golden',
    season: 'spring',
    day: 6,
    minuteOfDay: 1020,
    weather: 'sunny',
    activeZone: 'riverbank',
    cameraYawIndex: 0,
    playerPosition: { x: 12.5, z: 12.5 },
    paused: true,
  },
  quarry_shrine: {
    name: 'quarry_shrine',
    season: 'spring',
    day: 8,
    minuteOfDay: 960,
    weather: 'sunny',
    activeZone: 'quarry',
    cameraYawIndex: 0,
    playerPosition: { x: 17.5, z: 10.5 },
    paused: true,
    restorationStage: 1,
  },
  summer_homestead: {
    name: 'summer_homestead',
    season: 'summer',
    day: 6,
    minuteOfDay: 780,
    weather: 'sunny',
    activeZone: 'homestead',
    cameraYawIndex: 0,
    playerPosition: { x: 17.5, z: 10.5 },
    paused: true,
  },
  autumn_homestead: {
    name: 'autumn_homestead',
    season: 'autumn',
    day: 8,
    minuteOfDay: 1020,
    weather: 'breezy',
    activeZone: 'homestead',
    cameraYawIndex: 0,
    playerPosition: { x: 17.5, z: 10.5 },
    paused: true,
  },
  fishing_demo: {
    name: 'fishing_demo',
    season: 'spring',
    day: 6,
    minuteOfDay: 1020,
    weather: 'sunny',
    activeZone: 'riverbank',
    cameraYawIndex: 0,
    playerPosition: { x: 16.5, z: 12.5 },
    paused: true,
  },
  fishing_caught: {
    name: 'fishing_caught',
    season: 'spring',
    day: 6,
    minuteOfDay: 1020,
    weather: 'sunny',
    activeZone: 'riverbank',
    cameraYawIndex: 0,
    playerPosition: { x: 16.5, z: 12.5 },
    paused: true,
  },
  townsfolk_dialogue: {
    name: 'townsfolk_dialogue',
    season: 'spring',
    day: 4,
    minuteOfDay: 600,
    weather: 'sunny',
    activeZone: 'square',
    cameraYawIndex: 0,
    playerPosition: { x: 10.5, z: 8.3 },
    paused: false,
  },
  heart_event_preview: {
    name: 'heart_event_preview',
    season: 'spring',
    day: 4,
    minuteOfDay: 600,
    weather: 'sunny',
    activeZone: 'square',
    cameraYawIndex: 0,
    playerPosition: { x: 10.5, z: 8.3 },
    paused: false,
  },
  craft_coop_showcase: {
    name: 'craft_coop_showcase',
    season: 'spring',
    day: 6,
    minuteOfDay: 600,
    weather: 'sunny',
    activeZone: 'homestead',
    cameraYawIndex: 0,
    playerPosition: { x: 10.5, z: 12.5 },
    paused: true,
    restorationStage: 2,
  },
  shop_preview: {
    name: 'shop_preview',
    season: 'spring',
    day: 6,
    minuteOfDay: 600,
    weather: 'sunny',
    activeZone: 'square',
    cameraYawIndex: 0,
    playerPosition: { x: 10.5, z: 8.0 },
    paused: false,
  },
  journal_crafting_preview: {
    name: 'journal_crafting_preview',
    season: 'spring',
    day: 6,
    minuteOfDay: 600,
    weather: 'sunny',
    activeZone: 'homestead',
    cameraYawIndex: 0,
    playerPosition: { x: 14.5, z: 7.5 },
    paused: false,
  },
  restoration_windmill: {
    name: 'restoration_windmill',
    season: 'autumn',
    day: 9,
    minuteOfDay: 990,
    weather: 'breezy',
    activeZone: 'homestead',
    cameraYawIndex: 0,
    playerPosition: { x: 7.5, z: 6.5 },
    paused: true,
    restorationStage: 3,
  },
  restoration_finale: {
    name: 'restoration_finale',
    season: 'autumn',
    day: 12,
    minuteOfDay: 1200,
    weather: 'sunny',
    activeZone: 'quarry',
    cameraYawIndex: 0,
    playerPosition: { x: 20.0, z: 8.5 },
    paused: true,
    restorationStage: 4,
  },
  festival_spring: {
    name: 'festival_spring',
    season: 'spring',
    day: 14,
    minuteOfDay: 780,
    weather: 'sunny',
    activeZone: 'square',
    cameraYawIndex: 0,
    playerPosition: { x: 16.0, z: 18.8 },
    paused: true,
  },
  festival_summer: {
    name: 'festival_summer',
    season: 'summer',
    day: 14,
    minuteOfDay: 960,
    weather: 'sunny',
    activeZone: 'riverbank',
    cameraYawIndex: 0,
    playerPosition: { x: 12.5, z: 12.8 },
    paused: true,
  },
  festival_autumn: {
    name: 'festival_autumn',
    season: 'autumn',
    day: 14,
    minuteOfDay: 840,
    weather: 'breezy',
    activeZone: 'square',
    cameraYawIndex: 0,
    playerPosition: { x: 16.0, z: 18.8 },
    paused: true,
  },
  festival_winter: {
    name: 'festival_winter',
    season: 'winter',
    day: 14,
    minuteOfDay: 1050,
    weather: 'rainy',
    activeZone: 'square',
    cameraYawIndex: 0,
    playerPosition: { x: 16.0, z: 18.8 },
    paused: true,
  },
  title_diorama: {
    name: 'title_diorama',
    season: 'spring',
    day: 1,
    minuteOfDay: 570,
    weather: 'sunny',
    activeZone: 'homestead',
    cameraYawIndex: 0,
    playerPosition: { x: 17.5, z: 7.5 },
    paused: false,
  },
  almanac_preview: {
    name: 'almanac_preview',
    season: 'spring',
    day: 6,
    minuteOfDay: 600,
    weather: 'sunny',
    activeZone: 'homestead',
    cameraYawIndex: 0,
    playerPosition: { x: 17.5, z: 10.5 },
    paused: false,
  },
  photo_mode_preview: {
    name: 'photo_mode_preview',
    season: 'spring',
    day: 4,
    minuteOfDay: 1035,
    weather: 'breezy',
    activeZone: 'homestead',
    cameraYawIndex: 0,
    playerPosition: { x: 17.5, z: 10.5 },
    paused: false,
  },
  kitchen_preview: {
    name: 'kitchen_preview',
    season: 'spring',
    day: 6,
    minuteOfDay: 600,
    weather: 'sunny',
    activeZone: 'farmhouse',
    cameraYawIndex: 0,
    playerPosition: { x: 1.55, z: 2.55 },
    paused: false,
  },
  cavern_strata: {
    name: 'cavern_strata',
    season: 'spring',
    day: 8,
    minuteOfDay: 780,
    weather: 'sunny',
    activeZone: 'cavern',
    cameraYawIndex: 0,
    playerPosition: { x: 8.5, z: 13.5 },
    paused: true,
    restorationStage: 1,
  },
  ranch_barn_showcase: {
    name: 'ranch_barn_showcase',
    season: 'spring',
    day: 7,
    minuteOfDay: 600,
    weather: 'sunny',
    activeZone: 'homestead',
    cameraYawIndex: 0,
    playerPosition: { x: 9.5, z: 21.5 },
    paused: true,
    restorationStage: 2,
  },
  winter_automation: {
    name: 'winter_automation',
    season: 'winter',
    day: 8,
    minuteOfDay: 1050,
    weather: 'rainy',
    activeZone: 'homestead',
    cameraYawIndex: 0,
    playerPosition: { x: 11.5, z: 16.5 },
    paused: true,
    restorationStage: 3,
  },
  mastery_showcase: {
    name: 'mastery_showcase',
    year: 2,
    season: 'spring',
    day: 1,
    minuteOfDay: 480,
    weather: 'sunny',
    activeZone: 'farmhouse',
    cameraYawIndex: 0,
    playerPosition: { x: 9.5, z: 2.5 },
    paused: false,
    restorationStage: 4,
  },
};

export interface ParsedQAQuery {
  enabled: boolean;
  preset?: QAPresetName;
  zone?: ZoneId;
  season?: Season;
  day?: number;
  minuteOfDay?: number;
  weather?: Weather;
  cameraYawIndex?: CameraYawIndex;
  hudVisible?: boolean;
  locale?: Locale;
  telemetry?: boolean;
  paused?: boolean;
  festivalModal?: boolean;
  touch?: boolean;
  a11y?: boolean;
}

const VALID_SEASONS = new Set<Season>(['spring', 'summer', 'autumn', 'winter']);
const VALID_WEATHERS = new Set<Weather>(['sunny', 'breezy', 'rainy']);
const VALID_ZONES = new Set<ZoneId>(['homestead', 'farmhouse', 'square', 'riverbank', 'quarry', 'cavern']);
const VALID_PRESETS = new Set<QAPresetName>(Object.keys(QA_PRESETS) as QAPresetName[]);

export function parseQAQueryParams(search: string): ParsedQAQuery {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const qaFlag = params.get('qa');
  if (qaFlag !== '1' && qaFlag !== 'true') {
    return { enabled: false };
  }

  const result: ParsedQAQuery = { enabled: true };

  const presetRaw = params.get('preset');
  if (presetRaw && VALID_PRESETS.has(presetRaw as QAPresetName)) {
    result.preset = presetRaw as QAPresetName;
  }

  const zoneRaw = params.get('zone');
  if (zoneRaw && VALID_ZONES.has(zoneRaw as ZoneId)) {
    result.zone = zoneRaw as ZoneId;
  }

  const seasonRaw = params.get('season');
  if (seasonRaw && VALID_SEASONS.has(seasonRaw as Season)) {
    result.season = seasonRaw as Season;
  }

  const dayRaw = params.get('day');
  if (dayRaw !== null) {
    const parsedDay = Number.parseInt(dayRaw, 10);
    if (Number.isFinite(parsedDay)) {
      result.day = Math.max(1, Math.min(DAYS_PER_SEASON, parsedDay));
    }
  }

  const minuteRaw = params.get('minute');
  if (minuteRaw !== null) {
    if (minuteRaw.includes(':')) {
      const [hh, mm] = minuteRaw.split(':');
      const hours = Number.parseInt(hh ?? '', 10);
      const mins = Number.parseInt(mm ?? '', 10);
      if (Number.isFinite(hours) && Number.isFinite(mins)) {
        result.minuteOfDay = Math.max(0, Math.min(MINUTES_PER_DAY, hours * 60 + mins));
      }
    } else {
      const parsedMinute = Number.parseFloat(minuteRaw);
      if (Number.isFinite(parsedMinute)) {
        result.minuteOfDay = Math.max(0, Math.min(MINUTES_PER_DAY, parsedMinute));
      }
    }
  }

  const weatherRaw = params.get('weather');
  if (weatherRaw && VALID_WEATHERS.has(weatherRaw as Weather)) {
    result.weather = weatherRaw as Weather;
  }

  const yawRaw = params.get('yaw');
  if (yawRaw !== null) {
    const parsedYaw = Number.parseInt(yawRaw, 10);
    if (Number.isFinite(parsedYaw)) {
      result.cameraYawIndex = (((parsedYaw % 4) + 4) % 4) as CameraYawIndex;
    }
  }

  const hudRaw = params.get('hud');
  if (hudRaw === '0' || hudRaw === 'false') {
    result.hudVisible = false;
  } else if (hudRaw === '1' || hudRaw === 'true') {
    result.hudVisible = true;
  }

  const langRaw = params.get('lang');
  if (langRaw === 'en') {
    result.locale = 'en';
  } else if (langRaw === 'zh-CN' || langRaw === 'zh') {
    result.locale = 'zh-CN';
  }

  const telemetryRaw = params.get('telemetry');
  if (telemetryRaw === '1' || telemetryRaw === 'true') {
    result.telemetry = true;
  } else if (telemetryRaw === '0' || telemetryRaw === 'false') {
    result.telemetry = false;
  }

  const playRaw = params.get('play');
  if (playRaw === '1' || playRaw === 'true') {
    result.paused = false;
  } else if (playRaw === '0' || playRaw === 'false') {
    result.paused = true;
  }

  const pauseRaw = params.get('pause');
  if (pauseRaw === '0' || pauseRaw === 'false') {
    result.paused = false;
  } else if (pauseRaw === '1' || pauseRaw === 'true') {
    result.paused = true;
  }

  const festivalRaw = params.get('festival');
  if (festivalRaw === '1' || festivalRaw === 'true') {
    result.festivalModal = true;
  }

  const touchRaw = params.get('touch');
  if (touchRaw === '1' || touchRaw === 'true') {
    result.touch = true;
  } else if (touchRaw === '0' || touchRaw === 'false') {
    result.touch = false;
  }

  const a11yRaw = params.get('a11y');
  if (a11yRaw === '1' || a11yRaw === 'true') {
    result.a11y = true;
  } else if (a11yRaw === '0' || a11yRaw === 'false') {
    result.a11y = false;
  }

  return result;
}

import type { Season, Weather } from '../sim/state';

export const PALETTE = {
  springGrassLight: '#8ec05a',
  springGrassMid: '#629c44',
  springLeafDark: '#3e7338',
  springForestDeep: '#264c30',
  blossomPink: '#f4a8b8',
  blossomLight: '#ffd8e2',

  summerEmerald: '#4e9644',
  summerDeepGreen: '#2d6b34',
  sunflowerGold: '#f2c144',
  fireflyGlow: '#e8ff7a',

  autumnOchre: '#d8943a',
  mapleCrimson: '#c44d34',
  warmBark: '#6e442c',
  goldenGrass: '#c9a44c',

  snowHighlight: '#eef5fa',
  snowShadow: '#bfd3e6',
  winterPine: '#2e5c4a',
  iceBlue: '#8cc6dc',

  dryTilled: '#8c5d3c',
  wetTilled: '#4f3222',
  stone: '#8c8f96',
  darkStone: '#545863',
  sand: '#dec28c',

  creamPlaster: '#efe4cf',
  warmCedar: '#a86a3d',
  roofTerracotta: '#b84a39',
  slate: '#485468',

  waterShallow: '#5ec2c6',
  waterMid: '#368ba8',
  waterDeep: '#215375',
  waterFoam: '#e8f8fa',

  warmLantern: '#ffb84d',
  hearthOrange: '#ff7b3b',
  duskViolet: '#56487a',
  nightAmbient: '#1f2747',
} as const;

export const MASTER_PALETTE_32: readonly string[] = Object.values(PALETTE);

export interface SeasonalVisualPreset {
  season: Season;
  grassLight: string;
  grassMid: string;
  foliageDark: string;
  foliageDeep: string;
  accent: string;
  particleAccent: string;
  soilDry: string;
  soilWet: string;
  waterShallow: string;
  waterMid: string;
  waterDeep: string;
  fogTint: string;
  ambientBoost: number;
}

export const SEASONAL_PRESETS: Record<Season, SeasonalVisualPreset> = {
  spring: {
    season: 'spring',
    grassLight: PALETTE.springGrassLight,
    grassMid: PALETTE.springGrassMid,
    foliageDark: PALETTE.springLeafDark,
    foliageDeep: PALETTE.springForestDeep,
    accent: PALETTE.blossomPink,
    particleAccent: PALETTE.blossomLight,
    soilDry: PALETTE.dryTilled,
    soilWet: PALETTE.wetTilled,
    waterShallow: PALETTE.waterShallow,
    waterMid: PALETTE.waterMid,
    waterDeep: PALETTE.waterDeep,
    fogTint: '#d8e8dc',
    ambientBoost: 1.0,
  },
  summer: {
    season: 'summer',
    grassLight: PALETTE.summerEmerald,
    grassMid: PALETTE.summerDeepGreen,
    foliageDark: PALETTE.springLeafDark,
    foliageDeep: PALETTE.springForestDeep,
    accent: PALETTE.sunflowerGold,
    particleAccent: PALETTE.fireflyGlow,
    soilDry: PALETTE.dryTilled,
    soilWet: PALETTE.wetTilled,
    waterShallow: PALETTE.waterShallow,
    waterMid: PALETTE.waterMid,
    waterDeep: PALETTE.waterDeep,
    fogTint: '#d6ead9',
    ambientBoost: 1.06,
  },
  autumn: {
    season: 'autumn',
    grassLight: PALETTE.goldenGrass,
    grassMid: PALETTE.autumnOchre,
    foliageDark: PALETTE.mapleCrimson,
    foliageDeep: PALETTE.warmBark,
    accent: PALETTE.mapleCrimson,
    particleAccent: PALETTE.autumnOchre,
    soilDry: PALETTE.dryTilled,
    soilWet: PALETTE.wetTilled,
    waterShallow: PALETTE.waterShallow,
    waterMid: PALETTE.waterMid,
    waterDeep: PALETTE.waterDeep,
    fogTint: '#ebd6ba',
    ambientBoost: 0.98,
  },
  winter: {
    season: 'winter',
    grassLight: PALETTE.snowHighlight,
    grassMid: PALETTE.snowShadow,
    foliageDark: PALETTE.winterPine,
    foliageDeep: PALETTE.slate,
    accent: PALETTE.iceBlue,
    particleAccent: PALETTE.snowHighlight,
    soilDry: PALETTE.dryTilled,
    soilWet: PALETTE.wetTilled,
    waterShallow: PALETTE.iceBlue,
    waterMid: PALETTE.waterMid,
    waterDeep: PALETTE.waterDeep,
    fogTint: '#dce8f2',
    ambientBoost: 0.94,
  },
};

export interface LightingKeyframe {
  name: 'dawn' | 'morning' | 'noon' | 'goldenHour' | 'dusk' | 'night';
  minuteOfDay: number;
  sunAzimuthDeg: number;
  sunElevationDeg: number;
  sunColor: string;
  sunIntensity: number;
  ambientColor: string;
  ambientIntensity: number;
  shadowTint: string;
  outlineInkColor: string;
  fogColor: string;
  fogDensity: number;
  skyColor: string;
  colorGradeTint: string;
  lanternEmissiveIntensity: number;
}

export const LIGHTING_KEYFRAMES: readonly LightingKeyframe[] = [
  {
    name: 'dawn',
    minuteOfDay: 360,
    sunAzimuthDeg: 78,
    sunElevationDeg: 20,
    sunColor: '#ffd1a2',
    sunIntensity: 1.15,
    ambientColor: '#b6bce2',
    ambientIntensity: 0.72,
    shadowTint: '#796998',
    outlineInkColor: '#2e2438',
    fogColor: '#f0dcd4',
    fogDensity: 0.011,
    skyColor: '#d9b2bd',
    colorGradeTint: '#fff0e6',
    lanternEmissiveIntensity: 0.3,
  },
  {
    name: 'morning',
    minuteOfDay: 540,
    sunAzimuthDeg: 112,
    sunElevationDeg: 38,
    sunColor: '#fff2d6',
    sunIntensity: 1.25,
    ambientColor: '#a6bfdf',
    ambientIntensity: 0.7,
    shadowTint: '#585c90',
    outlineInkColor: '#2b2633',
    fogColor: '#d8eadf',
    fogDensity: 0.006,
    skyColor: '#98cbe0',
    colorGradeTint: '#fffbf2',
    lanternEmissiveIntensity: 0.0,
  },
  {
    name: 'noon',
    minuteOfDay: 720,
    sunAzimuthDeg: 168,
    sunElevationDeg: 62,
    sunColor: '#fffaf0',
    sunIntensity: 1.4,
    ambientColor: '#a5c3e5',
    ambientIntensity: 0.72,
    shadowTint: '#535989',
    outlineInkColor: '#2c2730',
    fogColor: '#ddeee8',
    fogDensity: 0.004,
    skyColor: '#7ebfe0',
    colorGradeTint: '#ffffff',
    lanternEmissiveIntensity: 0.0,
  },
  {
    name: 'goldenHour',
    minuteOfDay: 1020,
    sunAzimuthDeg: 242,
    sunElevationDeg: 22,
    sunColor: '#ffd086',
    sunIntensity: 1.38,
    ambientColor: '#a598c4',
    ambientIntensity: 0.7,
    shadowTint: '#56487a',
    outlineInkColor: '#36232e',
    fogColor: '#ebc5a0',
    fogDensity: 0.007,
    skyColor: '#dea078',
    colorGradeTint: '#fff1dc',
    lanternEmissiveIntensity: 0.72,
  },
  {
    name: 'dusk',
    minuteOfDay: 1170,
    sunAzimuthDeg: 268,
    sunElevationDeg: 10,
    sunColor: '#ffa875',
    sunIntensity: 0.68,
    ambientColor: '#8985b3',
    ambientIntensity: 0.64,
    shadowTint: '#514275',
    outlineInkColor: '#241d36',
    fogColor: '#6d5c8c',
    fogDensity: 0.011,
    skyColor: '#56487a',
    colorGradeTint: '#cbb6e0',
    lanternEmissiveIntensity: 1.35,
  },
  {
    name: 'night',
    minuteOfDay: 1290,
    sunAzimuthDeg: 295,
    sunElevationDeg: 32,
    sunColor: '#8cacf2',
    sunIntensity: 0.38,
    ambientColor: '#586da1',
    ambientIntensity: 0.62,
    shadowTint: '#384472',
    outlineInkColor: '#1a1e33',
    fogColor: '#263054',
    fogDensity: 0.014,
    skyColor: '#1f2747',
    colorGradeTint: '#bfcef5',
    lanternEmissiveIntensity: 1.85,
  },
];

export type LightingState = Omit<LightingKeyframe, 'name'> & {
  season: Season;
  weather: Weather;
};

function parseHex(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const num = Number.parseInt(clean, 16);
  return [(num >> 16) & 0xff, (num >> 8) & 0xff, num & 0xff];
}

function toHex(r: number, g: number, b: number): string {
  const clampByte = (v: number): string =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${clampByte(r)}${clampByte(g)}${clampByte(b)}`;
}

function lerpNumber(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  return toHex(lerpNumber(ar, br, t), lerpNumber(ag, bg, t), lerpNumber(ab, bb, t));
}

function interpolateKeyframes(
  a: LightingKeyframe,
  b: LightingKeyframe,
  t: number,
  minuteOfDay: number,
): Omit<LightingKeyframe, 'name'> {
  return {
    minuteOfDay,
    sunAzimuthDeg: lerpNumber(a.sunAzimuthDeg, b.sunAzimuthDeg, t),
    sunElevationDeg: lerpNumber(a.sunElevationDeg, b.sunElevationDeg, t),
    sunColor: lerpHex(a.sunColor, b.sunColor, t),
    sunIntensity: lerpNumber(a.sunIntensity, b.sunIntensity, t),
    ambientColor: lerpHex(a.ambientColor, b.ambientColor, t),
    ambientIntensity: lerpNumber(a.ambientIntensity, b.ambientIntensity, t),
    shadowTint: lerpHex(a.shadowTint, b.shadowTint, t),
    outlineInkColor: lerpHex(a.outlineInkColor, b.outlineInkColor, t),
    fogColor: lerpHex(a.fogColor, b.fogColor, t),
    fogDensity: lerpNumber(a.fogDensity, b.fogDensity, t),
    skyColor: lerpHex(a.skyColor, b.skyColor, t),
    colorGradeTint: lerpHex(a.colorGradeTint, b.colorGradeTint, t),
    lanternEmissiveIntensity: lerpNumber(a.lanternEmissiveIntensity, b.lanternEmissiveIntensity, t),
  };
}

function resolveKeyframePair(minuteOfDay: number): {
  a: LightingKeyframe;
  b: LightingKeyframe;
  t: number;
} {
  const dawn = LIGHTING_KEYFRAMES[0]!;
  const night = LIGHTING_KEYFRAMES[LIGHTING_KEYFRAMES.length - 1]!;
  const wrapped = ((minuteOfDay % 1440) + 1440) % 1440;

  if (wrapped >= night.minuteOfDay || wrapped < 270) {
    return { a: night, b: night, t: 0 };
  }
  if (wrapped < dawn.minuteOfDay) {
    const t = (wrapped - 270) / (dawn.minuteOfDay - 270);
    return { a: night, b: dawn, t };
  }

  for (let i = 0; i < LIGHTING_KEYFRAMES.length - 1; i += 1) {
    const current = LIGHTING_KEYFRAMES[i]!;
    const next = LIGHTING_KEYFRAMES[i + 1]!;
    if (wrapped >= current.minuteOfDay && wrapped <= next.minuteOfDay) {
      const span = next.minuteOfDay - current.minuteOfDay;
      const t = span > 0 ? (wrapped - current.minuteOfDay) / span : 0;
      return { a: current, b: next, t };
    }
  }

  return { a: night, b: night, t: 0 };
}

export function sampleLightingState(
  minuteOfDay: number,
  season: Season,
  weather: Weather,
): LightingState {
  const { a, b, t } = resolveKeyframePair(minuteOfDay);
  const eased = t * t * (3 - 2 * t);
  const base = interpolateKeyframes(a, b, eased, minuteOfDay);
  const seasonal = SEASONAL_PRESETS[season];

  let sunIntensity = base.sunIntensity * seasonal.ambientBoost;
  let ambientIntensity = base.ambientIntensity;
  const daylight = 1 - base.lanternEmissiveIntensity / 1.85;
  let fogColor = lerpHex(base.fogColor, seasonal.fogTint, 0.22 * daylight);
  let fogDensity = base.fogDensity;
  let skyColor = base.skyColor;
  let colorGradeTint = base.colorGradeTint;
  let lanternEmissiveIntensity = base.lanternEmissiveIntensity;

  if (season === 'autumn') {
    colorGradeTint = lerpHex(colorGradeTint, '#ffd8a8', 0.14);
  } else if (season === 'winter') {
    colorGradeTint = lerpHex(colorGradeTint, '#d9ecfa', 0.18);
  }

  if (weather === 'breezy') {
    sunIntensity *= 0.94;
    fogDensity += 0.002;
  } else if (weather === 'rainy') {
    const snow = season === 'winter';
    sunIntensity *= snow ? 0.66 : 0.56;
    ambientIntensity *= snow ? 1.13 : 1.02;
    fogColor = lerpHex(fogColor, snow ? '#d4e6fa' : '#748fa9', 0.18 + 0.34 * daylight);
    skyColor = lerpHex(skyColor, snow ? '#abc5df' : '#557490', 0.2 + 0.4 * daylight);
    colorGradeTint = lerpHex(colorGradeTint, snow ? '#e0f2ff' : '#afc9e6', 0.32);
    fogDensity += snow ? 0.01 : 0.008;
    lanternEmissiveIntensity = Math.max(lanternEmissiveIntensity, 0.85);
  }

  return {
    ...base,
    sunIntensity,
    ambientIntensity,
    fogColor,
    fogDensity,
    skyColor,
    colorGradeTint,
    lanternEmissiveIntensity,
    season,
    weather,
  };
}

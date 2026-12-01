export type FontScaleLevel = 'normal' | 'large' | 'xlarge';

export const FONT_SCALE_FACTORS: Record<FontScaleLevel, number> = {
  normal: 1.0,
  large: 1.15,
  xlarge: 1.3,
};

export type TouchControlsMode = 'auto' | 'on' | 'off';

export interface AccessibilitySettings {
  fontScale: FontScaleLevel;
  highContrast: boolean;
  fishingAssist: boolean;
  reducedMotion: boolean;
  touchControlsMode: TouchControlsMode;
}

export const DEFAULT_ACCESSIBILITY_SETTINGS: AccessibilitySettings = {
  fontScale: 'normal',
  highContrast: false,
  fishingAssist: false,
  reducedMotion: false,
  touchControlsMode: 'auto',
};

export const FISHING_ASSIST_BAR_BONUS = 0.1;
export const FISHING_ASSIST_MAX_BAR_HEIGHT = 0.56;
export const FISHING_ASSIST_VOLATILITY_SCALE = 0.65;
export const FISHING_ASSIST_DRAIN_SCALE = 0.6;
export const FISHING_ASSIST_BITE_WINDOW_SEC = 2.0;

function isFontScaleLevel(value: unknown): value is FontScaleLevel {
  return value === 'normal' || value === 'large' || value === 'xlarge';
}

function isTouchControlsMode(value: unknown): value is TouchControlsMode {
  return value === 'auto' || value === 'on' || value === 'off';
}

export function normalizeAccessibilitySettings(raw: unknown): AccessibilitySettings {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_ACCESSIBILITY_SETTINGS };
  }

  const record = raw as Record<string, unknown>;
  return {
    fontScale: isFontScaleLevel(record.fontScale)
      ? record.fontScale
      : DEFAULT_ACCESSIBILITY_SETTINGS.fontScale,
    highContrast:
      typeof record.highContrast === 'boolean'
        ? record.highContrast
        : DEFAULT_ACCESSIBILITY_SETTINGS.highContrast,
    fishingAssist:
      typeof record.fishingAssist === 'boolean'
        ? record.fishingAssist
        : DEFAULT_ACCESSIBILITY_SETTINGS.fishingAssist,
    reducedMotion:
      typeof record.reducedMotion === 'boolean'
        ? record.reducedMotion
        : DEFAULT_ACCESSIBILITY_SETTINGS.reducedMotion,
    touchControlsMode: isTouchControlsMode(record.touchControlsMode)
      ? record.touchControlsMode
      : DEFAULT_ACCESSIBILITY_SETTINGS.touchControlsMode,
  };
}

export function serializeAccessibilitySettings(settings: AccessibilitySettings): string {
  return JSON.stringify(normalizeAccessibilitySettings(settings));
}

export function deserializeAccessibilitySettings(
  rawJson: string | null | undefined,
): AccessibilitySettings {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return { ...DEFAULT_ACCESSIBILITY_SETTINGS };
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    return normalizeAccessibilitySettings(parsed);
  } catch {
    return { ...DEFAULT_ACCESSIBILITY_SETTINGS };
  }
}

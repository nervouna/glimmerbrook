import type { Locale } from '../i18n';
import type { AccessibilitySettings } from '../sim/accessibility';
import type { NpcExpression, NpcId, Quality, Season, Weather, ZoneId } from '../sim/state';
import type { SaveSlotId } from './Persistence';
import type { JournalTabKind } from './store';
import {
  type CameraYawIndex,
  type ParsedQAQuery,
  QA_PRESETS,
  type QAPresetName,
  parseQAQueryParams,
} from './qaConfig';

export interface QATelemetry {
  drawCalls: number;
  triangles: number;
  jsFrameMs: number;
  webglRenderer: string;
  heapMB: number | null;
  consoleErrors: number;
  cameraYawIndex: CameraYawIndex;
  playerTile: { x: number; y: number };
  minuteOfDay: number;
  season: Season;
  weather: Weather;
  activeZone: ZoneId;
  gold: number;
  stamina: number;
  selectedSlot: number;
  lowResWidth: number;
  lowResHeight: number;
}

export interface QAHarnessBridge {
  setTime(minuteOfDay: number): void;
  setSeason(season: Season, day?: number): void;
  setWeather(weather: Weather): void;
  setCameraYaw(index: CameraYawIndex): void;
  setPlayerPosition(x: number, z: number): void;
  setPaused(paused: boolean): void;
  stepFrames(n: number): void;
  setHudVisible(visible: boolean): void;
  setStamina(value: number, triggerWarnings?: boolean): void;
  setLocale(locale: Locale): void;
  applyPreset(name: QAPresetName): void;
  triggerSleep(passedOut?: boolean): void;
  enterZone(zoneId: ZoneId): void;
  saveToSlot(slotId: SaveSlotId): Promise<boolean>;
  loadFromSlot(slotId: SaveSlotId): Promise<boolean>;
  startFishingDemo(): void;
  completeFishingCatch(perfect?: boolean): {
    fishId: string;
    quality: Quality;
    perfect: boolean;
  } | null;
  openNpcDialogue(npcId: NpcId, expr?: NpcExpression): void;
  openHeartEvent(eventId: string, isReplay?: boolean): void;
  openBulletin(): void;
  openShop(shopId: 'mina' | 'bram'): void;
  openJournal(tab?: JournalTabKind): void;
  setRestorationStage(stage: number): void;
  openWindmill(): void;
  openKitchen(): void;
  openShrine(): void;
  openFestivalModal(): void;
  openTitleDiorama(): void;
  togglePhotoMode(): void;
  openArrivalLetter(): void;
  exportSaveJson(): string;
  importSaveJson(rawJson: string): Promise<{ ok: boolean; error?: string }>;
  setAccessibilitySettings(patch: Partial<AccessibilitySettings>): void;
  getTelemetry(): QATelemetry;
}

declare global {
  interface Window {
    __GLIMMER_QA__?: QAHarnessBridge;
  }
}

export class QAHarness implements QAHarnessBridge {
  private readonly host: Omit<QAHarnessBridge, 'getTelemetry'> & {
    getTelemetryBase(): Omit<QATelemetry, 'heapMB' | 'consoleErrors'>;
  };
  private readonly origConsoleError: typeof console.error;
  private consoleErrorCount = 0;
  private disposed = false;

  constructor(
    host: Omit<QAHarnessBridge, 'getTelemetry'> & {
      getTelemetryBase(): Omit<QATelemetry, 'heapMB' | 'consoleErrors'>;
    },
  ) {
    this.host = host;
    this.origConsoleError = console.error;

    console.error = (...args: unknown[]) => {
      this.consoleErrorCount += 1;
      this.origConsoleError.apply(console, args);
    };
    window.addEventListener('error', this.onError);
    window.addEventListener('unhandledrejection', this.onUnhandledRejection);

    window.__GLIMMER_QA__ = this;
  }

  applyUrlParams(search = window.location.search): ParsedQAQuery {
    const parsed = parseQAQueryParams(search);
    if (!parsed.enabled) {
      return parsed;
    }

    if (parsed.a11y === true) {
      this.setAccessibilitySettings({
        fontScale: 'large',
        highContrast: true,
        fishingAssist: true,
      });
    } else if (parsed.a11y === false) {
      this.setAccessibilitySettings({
        fontScale: 'normal',
        highContrast: false,
        fishingAssist: false,
      });
    }
    if (parsed.touch === true) {
      this.setAccessibilitySettings({ touchControlsMode: 'on' });
    } else if (parsed.touch === false) {
      this.setAccessibilitySettings({ touchControlsMode: 'off' });
    }
    if (parsed.preset) {
      this.applyPreset(parsed.preset);
    }
    if (parsed.zone !== undefined) {
      this.enterZone(parsed.zone);
    }
    if (parsed.season !== undefined) {
      this.setSeason(parsed.season, parsed.day);
    } else if (parsed.day !== undefined) {
      this.setSeason(this.host.getTelemetryBase().season, parsed.day);
    }
    if (parsed.minuteOfDay !== undefined) {
      this.setTime(parsed.minuteOfDay);
    }
    if (parsed.weather !== undefined) {
      this.setWeather(parsed.weather);
    }
    if (parsed.cameraYawIndex !== undefined) {
      this.setCameraYaw(parsed.cameraYawIndex);
    }
    if (parsed.hudVisible !== undefined) {
      this.setHudVisible(parsed.hudVisible);
    }
    if (parsed.locale !== undefined) {
      this.setLocale(parsed.locale);
    }
    if (parsed.paused !== undefined) {
      this.setPaused(parsed.paused);
    }
    if (parsed.festivalModal) {
      this.openFestivalModal();
    }
    this.stepFrames(1);
    return parsed;
  }

  setTime(minuteOfDay: number): void {
    this.host.setTime(minuteOfDay);
  }

  setSeason(season: Season, day?: number): void {
    this.host.setSeason(season, day);
  }

  setWeather(weather: Weather): void {
    this.host.setWeather(weather);
  }

  setCameraYaw(index: CameraYawIndex): void {
    this.host.setCameraYaw(index);
  }

  setPlayerPosition(x: number, z: number): void {
    this.host.setPlayerPosition(x, z);
  }

  setPaused(paused: boolean): void {
    this.host.setPaused(paused);
  }

  stepFrames(n: number): void {
    this.host.stepFrames(n);
  }

  setHudVisible(visible: boolean): void {
    this.host.setHudVisible(visible);
  }

  setStamina(value: number, triggerWarnings = false): void {
    this.host.setStamina(value, triggerWarnings);
  }

  setLocale(locale: Locale): void {
    this.host.setLocale(locale);
  }

  applyPreset(name: QAPresetName): void {
    const preset = QA_PRESETS[name];
    if (!preset) return;
    this.host.applyPreset(name);
  }

  triggerSleep(passedOut = false): void {
    this.host.triggerSleep(passedOut);
  }

  enterZone(zoneId: ZoneId): void {
    this.host.enterZone(zoneId);
  }

  saveToSlot(slotId: SaveSlotId): Promise<boolean> {
    return this.host.saveToSlot(slotId);
  }

  loadFromSlot(slotId: SaveSlotId): Promise<boolean> {
    return this.host.loadFromSlot(slotId);
  }

  startFishingDemo(): void {
    this.host.startFishingDemo();
  }

  completeFishingCatch(
    perfect = true,
  ): { fishId: string; quality: Quality; perfect: boolean } | null {
    return this.host.completeFishingCatch(perfect);
  }

  openNpcDialogue(npcId: NpcId, expr?: NpcExpression): void {
    this.host.openNpcDialogue(npcId, expr);
  }

  openHeartEvent(eventId: string, isReplay = false): void {
    this.host.openHeartEvent(eventId, isReplay);
  }

  openBulletin(): void {
    this.host.openBulletin();
  }

  openShop(shopId: 'mina' | 'bram'): void {
    this.host.openShop(shopId);
  }

  openJournal(tab: JournalTabKind = 'inventory'): void {
    this.host.openJournal(tab);
  }

  setRestorationStage(stage: number): void {
    this.host.setRestorationStage(stage);
  }

  openWindmill(): void {
    this.host.openWindmill();
  }

  openKitchen(): void {
    this.host.openKitchen();
  }

  openShrine(): void {
    this.host.openShrine();
  }

  openFestivalModal(): void {
    this.host.openFestivalModal();
  }

  openTitleDiorama(): void {
    this.host.openTitleDiorama();
  }

  togglePhotoMode(): void {
    this.host.togglePhotoMode();
  }

  openArrivalLetter(): void {
    this.host.openArrivalLetter();
  }

  exportSaveJson(): string {
    return this.host.exportSaveJson();
  }

  importSaveJson(rawJson: string): Promise<{ ok: boolean; error?: string }> {
    return this.host.importSaveJson(rawJson);
  }

  setAccessibilitySettings(patch: Partial<AccessibilitySettings>): void {
    this.host.setAccessibilitySettings(patch);
  }

  getTelemetry(): QATelemetry {
    const base = this.host.getTelemetryBase();
    const perfWithMem = performance as Performance & {
      memory?: { usedJSHeapSize?: number };
    };
    const heapBytes = perfWithMem.memory?.usedJSHeapSize;
    const heapMB =
      typeof heapBytes === 'number' && Number.isFinite(heapBytes)
        ? Number((heapBytes / 1048576).toFixed(2))
        : null;

    return {
      ...base,
      heapMB,
      consoleErrors: this.consoleErrorCount,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    console.error = this.origConsoleError;
    window.removeEventListener('error', this.onError);
    window.removeEventListener('unhandledrejection', this.onUnhandledRejection);
    if (window.__GLIMMER_QA__ === this) {
      delete window.__GLIMMER_QA__;
    }
  }

  private readonly onError = (): void => {
    this.consoleErrorCount += 1;
  };

  private readonly onUnhandledRejection = (): void => {
    this.consoleErrorCount += 1;
  };
}

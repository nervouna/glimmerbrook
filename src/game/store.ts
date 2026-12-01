import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import type { FishId } from '../content/fish';
import { DEFAULT_LOCALE, type Locale } from '../i18n';
import type { FishingEscapeReason, FishingPhase } from '../sim/fishing';
import { BASIC_CATCH_BAR_HEIGHT, REEL_INITIAL_PROGRESS } from '../sim/fishing';
import { HOTBAR_SIZE, createStarterInventory } from '../sim/inventory';
import type {
  ItemStack,
  Season,
  ShippingSummary,
  ToolTiers,
  Weather,
  WorldState,
  ZoneId,
} from '../sim/state';
import { DAY_START_MINUTE } from '../sim/time';
import { SAVE_SLOT_IDS, type SaveSlotId, type SaveSlotSummary } from './Persistence';
import type { QATelemetry } from './QAHarness';
import type { CameraYawIndex } from './qaConfig';

export interface HoveredTileSnapshot {
  x: number;
  y: number;
  inRange: boolean;
}

export interface ActiveToast {
  id: number;
  messageKey: string;
  params?: Record<string, string | number>;
  titleKey?: string;
}

export interface ContextualPromptState {
  actionKey: string;
  itemKey?: string;
}

export interface FishingOverlaySnapshot {
  phase: FishingPhase;
  castPower: number;
  hookedFishId: FishId | null;
  fishPos: number;
  barPos: number;
  barHeight: number;
  progress: number;
  perfectCatch: boolean;
  caughtFishId: FishId | null;
  caughtQuality: 0 | 1;
  caughtPerfect: boolean;
  caughtSellPrice: number;
  escapeReason: FishingEscapeReason | null;
}

export interface GameUIActions {
  selectHotbarSlot: (slotIndex: number) => void;
  togglePauseModal: () => void;
  toggleWorldMap: () => void;
  closeWorldMap: () => void;
  resumeGame: () => void;
  saveNow: () => Promise<void>;
  saveToSlot: (slotId: SaveSlotId) => Promise<void>;
  loadFromSlot: (slotId: SaveSlotId) => Promise<void>;
  beginNewDay: () => Promise<void>;
  dismissObjective: () => void;
  dismissMorningNote: () => void;
  dismissFishingCatch: () => void;
  toggleMute: () => void;
  setMasterVolume: (value: number) => void;
  setMusicVolume: (value: number) => void;
  setSfxVolume: (value: number) => void;
  playUiClick: () => void;
}

export interface GameUIState {
  locale: Locale;
  hudVisible: boolean;
  paused: boolean;
  year: number;
  season: Season;
  day: number;
  minuteOfDay: number;
  weather: Weather;
  tomorrowWeather: Weather;
  restorationStage: number;
  zone: ZoneId;
  playerTile: { x: number; y: number };
  cameraYawIndex: CameraYawIndex;
  hoveredTile: HoveredTileSnapshot | null;
  qaTelemetryEnabled: boolean;
  qaTelemetry: QATelemetry | null;

  gold: number;
  stamina: number;
  maxStamina: number;
  selectedSlot: number;
  hotbar: Array<ItemStack | null>;
  toolTiers: ToolTiers;
  wateringCanWater: number;
  wateringCanMax: number;
  objectiveStep: number;
  objectiveDismissed: boolean;
  morningNoteKey: string | null;
  toast: ActiveToast | null;
  contextualPrompt: ContextualPromptState | null;

  pauseModalOpen: boolean;
  worldMapOpen: boolean;
  dayEndLedgerOpen: boolean;
  dayEndSummary: ShippingSummary | null;
  dayEndPassedOut: boolean;

  fishing: FishingOverlaySnapshot;
  playerScreenPos: { x: number; y: number };

  activeSaveSlot: SaveSlotId;
  saveSlots: SaveSlotSummary[];

  audioMuted: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;

  actions: GameUIActions | null;

  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  setHudVisible: (visible: boolean) => void;
  setPaused: (paused: boolean) => void;
  setSeason: (season: Season, day?: number) => void;
  setWeather: (weather: Weather) => void;
  setTime: (minuteOfDay: number) => void;
  setQATelemetry: (enabled: boolean, telemetry: QATelemetry | null) => void;
  setActions: (actions: GameUIActions | null) => void;
  setToast: (toast: ActiveToast | null) => void;
  setMorningNoteKey: (key: string | null) => void;
  setPauseModalOpen: (open: boolean) => void;
  setWorldMapOpen: (open: boolean) => void;
  setDayEndLedger: (open: boolean, summary: ShippingSummary | null, passedOut: boolean) => void;
  setSaveSlots: (slots: SaveSlotSummary[], activeSlot?: SaveSlotId) => void;
  syncFishing: (
    snapshot: FishingOverlaySnapshot,
    playerScreenPos: { x: number; y: number },
  ) => void;
  setAudioState: (audio: {
    muted?: boolean;
    masterVolume?: number;
    musicVolume?: number;
    sfxVolume?: number;
  }) => void;
  syncFromWorld: (
    world: WorldState,
    cameraYawIndex: CameraYawIndex,
    hoveredTile: HoveredTileSnapshot | null,
    paused: boolean,
    contextualPrompt?: ContextualPromptState | null,
  ) => void;
}

function emptySlotSummaries(): SaveSlotSummary[] {
  return SAVE_SLOT_IDS.map((slotId) => ({ slotId, status: 'empty', meta: null }));
}

function areHotbarsEqual(
  a: ReadonlyArray<ItemStack | null>,
  b: ReadonlyArray<ItemStack | null>,
): boolean {
  if (a.length !== HOTBAR_SIZE || b.length < HOTBAR_SIZE) {
    return false;
  }
  for (let i = 0; i < HOTBAR_SIZE; i += 1) {
    const sa = a[i];
    const sb = b[i];
    if (sa === sb) continue;
    if (!sa || !sb) return false;
    if (sa.itemId !== sb.itemId || sa.count !== sb.count || sa.quality !== sb.quality) {
      return false;
    }
  }
  return true;
}

function arePromptsEqual(
  a: ContextualPromptState | null,
  b: ContextualPromptState | null,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.actionKey === b.actionKey && a.itemKey === b.itemKey;
}

function createIdleFishingSnapshot(): FishingOverlaySnapshot {
  return {
    phase: 'idle',
    castPower: 0,
    hookedFishId: null,
    fishPos: 0.45,
    barPos: 0.25,
    barHeight: BASIC_CATCH_BAR_HEIGHT,
    progress: REEL_INITIAL_PROGRESS,
    perfectCatch: true,
    caughtFishId: null,
    caughtQuality: 0,
    caughtPerfect: false,
    caughtSellPrice: 0,
    escapeReason: null,
  };
}

function areFishingSnapshotsEqual(
  a: FishingOverlaySnapshot,
  b: FishingOverlaySnapshot,
): boolean {
  if (a.phase === 'idle' && b.phase === 'idle') return true;
  return (
    a.phase === b.phase &&
    Math.abs(a.castPower - b.castPower) < 0.002 &&
    a.hookedFishId === b.hookedFishId &&
    Math.abs(a.fishPos - b.fishPos) < 0.002 &&
    Math.abs(a.barPos - b.barPos) < 0.002 &&
    Math.abs(a.barHeight - b.barHeight) < 0.001 &&
    Math.abs(a.progress - b.progress) < 0.002 &&
    a.perfectCatch === b.perfectCatch &&
    a.caughtFishId === b.caughtFishId &&
    a.caughtQuality === b.caughtQuality &&
    a.caughtPerfect === b.caughtPerfect &&
    a.caughtSellPrice === b.caughtSellPrice &&
    a.escapeReason === b.escapeReason
  );
}

export function createGameStore() {
  return createStore<GameUIState>((set) => ({
    locale: DEFAULT_LOCALE,
    hudVisible: true,
    paused: false,
    year: 1,
    season: 'spring',
    day: 1,
    minuteOfDay: DAY_START_MINUTE + 30,
    weather: 'sunny',
    tomorrowWeather: 'sunny',
    restorationStage: 0,
    zone: 'homestead',
    playerTile: { x: 17, y: 7 },
    cameraYawIndex: 0,
    hoveredTile: null,
    qaTelemetryEnabled: false,
    qaTelemetry: null,

    gold: 150,
    stamina: 100,
    maxStamina: 100,
    selectedSlot: 0,
    hotbar: createStarterInventory().slice(0, HOTBAR_SIZE),
    toolTiers: {
      hoe: 0,
      wateringCan: 0,
      axe: 0,
      pickaxe: 0,
      fishingRod: 0,
    },
    wateringCanWater: 24,
    wateringCanMax: 24,
    objectiveStep: 0,
    objectiveDismissed: false,
    morningNoteKey: null,
    toast: null,
    contextualPrompt: null,

    pauseModalOpen: false,
    worldMapOpen: false,
    dayEndLedgerOpen: false,
    dayEndSummary: null,
    dayEndPassedOut: false,

    fishing: createIdleFishingSnapshot(),
    playerScreenPos: { x: 0.5, y: 0.5 },

    activeSaveSlot: 'slot-1',
    saveSlots: emptySlotSummaries(),

    audioMuted: false,
    masterVolume: 0.85,
    musicVolume: 0.7,
    sfxVolume: 0.9,

    actions: null,

    setLocale: (locale) => set({ locale }),
    toggleLocale: () =>
      set((state) => ({
        locale: state.locale === 'zh-CN' ? 'en' : 'zh-CN',
      })),
    setHudVisible: (hudVisible) => set({ hudVisible }),
    setPaused: (paused) => set({ paused }),
    setSeason: (season, day) =>
      set((state) => ({
        season,
        day: day ?? state.day,
      })),
    setWeather: (weather) => set({ weather }),
    setTime: (minuteOfDay) => set({ minuteOfDay }),
    setQATelemetry: (qaTelemetryEnabled, qaTelemetry) =>
      set({ qaTelemetryEnabled, qaTelemetry }),
    setActions: (actions) => set({ actions }),
    setToast: (toast) => set({ toast }),
    setMorningNoteKey: (morningNoteKey) => set({ morningNoteKey }),
    setPauseModalOpen: (pauseModalOpen) => set({ pauseModalOpen }),
    setWorldMapOpen: (worldMapOpen) => set({ worldMapOpen }),
    setDayEndLedger: (dayEndLedgerOpen, dayEndSummary, dayEndPassedOut) =>
      set({ dayEndLedgerOpen, dayEndSummary, dayEndPassedOut }),
    setSaveSlots: (saveSlots, activeSlot) =>
      set((state) => ({
        saveSlots,
        activeSaveSlot: activeSlot ?? state.activeSaveSlot,
      })),
    syncFishing: (fishing, playerScreenPos) =>
      set((state) => {
        const sameFishing = areFishingSnapshotsEqual(state.fishing, fishing);
        const samePos =
          Math.abs(state.playerScreenPos.x - playerScreenPos.x) < 0.005 &&
          Math.abs(state.playerScreenPos.y - playerScreenPos.y) < 0.005;
        if (sameFishing && samePos) {
          return state;
        }
        return {
          fishing: { ...fishing },
          playerScreenPos: { ...playerScreenPos },
        };
      }),
    setAudioState: (audio) =>
      set((state) => ({
        audioMuted: audio.muted ?? state.audioMuted,
        masterVolume: audio.masterVolume ?? state.masterVolume,
        musicVolume: audio.musicVolume ?? state.musicVolume,
        sfxVolume: audio.sfxVolume ?? state.sfxVolume,
      })),
    syncFromWorld: (world, cameraYawIndex, hoveredTile, paused, contextualPrompt = null) =>
      set((state) => {
        const sameTile =
          state.playerTile.x === world.player.x && state.playerTile.y === world.player.y;
        const sameHover =
          state.hoveredTile === hoveredTile ||
          (state.hoveredTile !== null &&
            hoveredTile !== null &&
            state.hoveredTile.x === hoveredTile.x &&
            state.hoveredTile.y === hoveredTile.y &&
            state.hoveredTile.inRange === hoveredTile.inRange);
        const sameHotbar = areHotbarsEqual(state.hotbar, world.player.inventory);
        const sameTiers =
          state.toolTiers.hoe === world.player.toolTiers.hoe &&
          state.toolTiers.wateringCan === world.player.toolTiers.wateringCan &&
          state.toolTiers.axe === world.player.toolTiers.axe &&
          state.toolTiers.pickaxe === world.player.toolTiers.pickaxe &&
          state.toolTiers.fishingRod === world.player.toolTiers.fishingRod;
        const samePrompt = arePromptsEqual(state.contextualPrompt, contextualPrompt);

        if (
          state.year === world.calendar.year &&
          state.season === world.calendar.season &&
          state.day === world.calendar.day &&
          Math.floor(state.minuteOfDay) === Math.floor(world.calendar.minuteOfDay) &&
          state.weather === world.weather &&
          state.tomorrowWeather === world.tomorrowWeather &&
          state.restorationStage === world.restorationStage &&
          state.zone === world.activeZone &&
          state.cameraYawIndex === cameraYawIndex &&
          state.paused === paused &&
          state.gold === world.player.gold &&
          state.stamina === world.player.stamina &&
          state.maxStamina === world.player.maxStamina &&
          state.selectedSlot === world.player.selectedSlot &&
          state.wateringCanWater === world.player.wateringCanWater &&
          state.wateringCanMax === world.player.wateringCanMax &&
          state.objectiveStep === world.objectiveStep &&
          state.objectiveDismissed === world.objectiveDismissed &&
          sameTile &&
          sameHover &&
          sameHotbar &&
          sameTiers &&
          samePrompt
        ) {
          return state;
        }

        return {
          year: world.calendar.year,
          season: world.calendar.season,
          day: world.calendar.day,
          minuteOfDay: world.calendar.minuteOfDay,
          weather: world.weather,
          tomorrowWeather: world.tomorrowWeather,
          restorationStage: world.restorationStage,
          zone: world.activeZone,
          playerTile: { x: world.player.x, y: world.player.y },
          cameraYawIndex,
          hoveredTile,
          paused,
          gold: world.player.gold,
          stamina: world.player.stamina,
          maxStamina: world.player.maxStamina,
          selectedSlot: world.player.selectedSlot,
          hotbar: world.player.inventory
            .slice(0, HOTBAR_SIZE)
            .map((stack) => (stack ? { ...stack } : null)),
          toolTiers: { ...world.player.toolTiers },
          wateringCanWater: world.player.wateringCanWater,
          wateringCanMax: world.player.wateringCanMax,
          objectiveStep: world.objectiveStep,
          objectiveDismissed: world.objectiveDismissed,
          contextualPrompt,
        };
      }),
  }));
}

export const gameStore = createGameStore();

export function useGameStore<T>(selector: (state: GameUIState) => T): T {
  return useStore(gameStore, selector);
}

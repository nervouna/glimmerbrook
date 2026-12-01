import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import { DEFAULT_LOCALE, type Locale } from '../i18n';
import type { Season, Weather, WorldState, ZoneId } from '../sim/state';
import { DAY_START_MINUTE } from '../sim/time';
import type { QATelemetry } from './QAHarness';
import type { CameraYawIndex } from './qaConfig';

export interface HoveredTileSnapshot {
  x: number;
  y: number;
  inRange: boolean;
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
  zone: ZoneId;
  playerTile: { x: number; y: number };
  cameraYawIndex: CameraYawIndex;
  hoveredTile: HoveredTileSnapshot | null;
  qaTelemetryEnabled: boolean;
  qaTelemetry: QATelemetry | null;

  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  setHudVisible: (visible: boolean) => void;
  setPaused: (paused: boolean) => void;
  setSeason: (season: Season, day?: number) => void;
  setWeather: (weather: Weather) => void;
  setTime: (minuteOfDay: number) => void;
  setQATelemetry: (enabled: boolean, telemetry: QATelemetry | null) => void;
  syncFromWorld: (
    world: WorldState,
    cameraYawIndex: CameraYawIndex,
    hoveredTile: HoveredTileSnapshot | null,
    paused: boolean,
  ) => void;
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
    zone: 'homestead',
    playerTile: { x: 17, y: 7 },
    cameraYawIndex: 0,
    hoveredTile: null,
    qaTelemetryEnabled: false,
    qaTelemetry: null,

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
    syncFromWorld: (world, cameraYawIndex, hoveredTile, paused) =>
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

        if (
          state.year === world.calendar.year &&
          state.season === world.calendar.season &&
          state.day === world.calendar.day &&
          Math.floor(state.minuteOfDay) === Math.floor(world.calendar.minuteOfDay) &&
          state.weather === world.weather &&
          state.zone === world.activeZone &&
          state.cameraYawIndex === cameraYawIndex &&
          state.paused === paused &&
          sameTile &&
          sameHover
        ) {
          return state;
        }

        return {
          year: world.calendar.year,
          season: world.calendar.season,
          day: world.calendar.day,
          minuteOfDay: world.calendar.minuteOfDay,
          weather: world.weather,
          zone: world.activeZone,
          playerTile: { x: world.player.x, y: world.player.y },
          cameraYawIndex,
          hoveredTile,
          paused,
        };
      }),
  }));
}

export const gameStore = createGameStore();

export function useGameStore<T>(selector: (state: GameUIState) => T): T {
  return useStore(gameStore, selector);
}

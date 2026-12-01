import type { Locale } from '../i18n';
import { SceneManager } from '../render/SceneManager';
import { createInitialWorldState } from '../sim/grid';
import type { Season, Weather, WorldState } from '../sim/state';
import { DAYS_PER_SEASON, MINUTES_PER_DAY, advanceClock, createCalendarState } from '../sim/time';
import { InputController } from './InputController';
import { QAHarness } from './QAHarness';
import { type CameraYawIndex, QA_PRESETS, type QAPresetName, parseQAQueryParams } from './qaConfig';
import { movePlayerWithCollision } from './collision';
import { gameStore } from './store';

export class GameApp {
  readonly world: WorldState;
  readonly sceneManager: SceneManager;
  readonly inputController: InputController;
  readonly qaHarness: QAHarness;

  private readonly container: HTMLElement;
  private readonly appRootElement: HTMLElement | null;
  private readonly resizeObserver: ResizeObserver | null;
  private readonly qaActive: boolean;
  private readonly qaTelemetryBadge: boolean;

  private playerX: number;
  private playerZ: number;
  private paused = false;
  private rafId: number | null = null;
  private lastTimestampMs: number | null = null;
  private lastStoreTelemetrySyncMs = 0;
  private disposed = false;

  constructor(container: HTMLElement, seed = 1024) {
    this.container = container;
    this.appRootElement =
      (container.closest('[data-testid="glimmer-app"]') as HTMLElement | null) ?? container;
    this.world = createInitialWorldState(seed);
    this.playerX = this.world.player.x + 0.5;
    this.playerZ = this.world.player.y + 0.5;

    this.sceneManager = new SceneManager(container, this.world);
    this.inputController = new InputController(
      this.sceneManager.domElement,
      this.sceneManager.cameraRig,
    );

    this.qaHarness = new QAHarness({
      setTime: (minuteOfDay) => this.setTime(minuteOfDay),
      setSeason: (season, day) => this.setSeason(season, day),
      setWeather: (weather) => this.setWeather(weather),
      setCameraYaw: (index) => this.setCameraYaw(index),
      setPlayerPosition: (x, z) => this.setPlayerPosition(x, z),
      setPaused: (paused) => this.setPaused(paused),
      stepFrames: (n) => this.stepFrames(n),
      setHudVisible: (visible) => gameStore.getState().setHudVisible(visible),
      setLocale: (locale) => gameStore.getState().setLocale(locale),
      applyPreset: (name) => this.applyPreset(name),
      getTelemetryBase: () => this.getTelemetryBase(),
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    } else {
      this.resizeObserver = null;
      window.addEventListener('resize', this.handleResize);
    }

    const parsedQA = parseQAQueryParams(window.location.search);
    this.qaActive = parsedQA.enabled;
    this.qaTelemetryBadge = parsedQA.enabled && parsedQA.telemetry === true;
    this.qaHarness.applyUrlParams(window.location.search);
    this.renderSingleFrame(0);
    this.startLoop();
  }

  setTime(minuteOfDay: number): void {
    const clamped = Math.max(0, Math.min(MINUTES_PER_DAY, minuteOfDay));
    this.world.calendar = createCalendarState(
      this.world.calendar.year,
      this.world.calendar.season,
      this.world.calendar.day,
      clamped,
    );
    this.renderSingleFrame(0);
  }

  setSeason(season: Season, day?: number): void {
    const targetDay =
      day !== undefined
        ? Math.max(1, Math.min(DAYS_PER_SEASON, Math.round(day)))
        : this.world.calendar.day;
    this.world.calendar = createCalendarState(
      this.world.calendar.year,
      season,
      targetDay,
      this.world.calendar.minuteOfDay,
    );
    this.sceneManager.syncSeasonAndWeather(season, this.world.weather);
    this.renderSingleFrame(0);
  }

  setWeather(weather: Weather): void {
    this.world.weather = weather;
    this.sceneManager.syncSeasonAndWeather(this.world.calendar.season, weather);
    this.renderSingleFrame(0);
  }

  setCameraYaw(index: CameraYawIndex): void {
    const wrapped = (((index % 4) + 4) % 4) as CameraYawIndex;
    this.sceneManager.cameraRig.setAzimuthIndex(wrapped, true);
    this.renderSingleFrame(0);
  }

  setPlayerPosition(x: number, z: number): void {
    const zone = this.world.zones[this.world.activeZone] ?? this.world.zones.homestead;
    const safeX = Math.max(0.3, Math.min(zone.width - 0.3, x));
    const safeZ = Math.max(0.3, Math.min(zone.height - 0.3, z));
    this.playerX = safeX;
    this.playerZ = safeZ;
    this.world.player.x = Math.floor(safeX);
    this.world.player.y = Math.floor(safeZ);
    this.sceneManager.snapCameraToPlayer(this.world, safeX, safeZ);
    this.renderSingleFrame(0);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    gameStore.getState().setPaused(paused);
    this.syncStore(null);
  }

  setLocale(locale: Locale): void {
    gameStore.getState().setLocale(locale);
  }

  applyPreset(name: QAPresetName): void {
    const preset = QA_PRESETS[name];
    this.world.calendar = createCalendarState(
      this.world.calendar.year,
      preset.season,
      preset.day,
      preset.minuteOfDay,
    );
    this.world.weather = preset.weather;
    this.paused = preset.paused;
    gameStore.getState().setPaused(preset.paused);
    this.sceneManager.syncSeasonAndWeather(preset.season, preset.weather);
    this.sceneManager.cameraRig.setAzimuthIndex(preset.cameraYawIndex, true);
    this.setPlayerPosition(preset.playerPosition.x, preset.playerPosition.z);
  }

  stepFrames(count: number): void {
    const steps = Math.max(1, Math.min(600, Math.round(count)));
    for (let i = 0; i < steps; i += 1) {
      this.stepSimulation(1 / 60);
    }
    this.syncQATelemetry(true);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.handleResize);
    if (this.qaActive) {
      (this.appRootElement ?? this.container).removeAttribute('data-qa-telemetry');
      gameStore.getState().setQATelemetry(false, null);
    }
    this.qaHarness.dispose();
    this.inputController.dispose();
    this.sceneManager.dispose();
  }

  private startLoop(): void {
    const tick = (timestampMs: number) => {
      if (this.disposed) return;
      const dt =
        this.lastTimestampMs === null
          ? 1 / 60
          : Math.min(0.05, Math.max(0, (timestampMs - this.lastTimestampMs) / 1000));
      this.lastTimestampMs = timestampMs;

      this.stepSimulation(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stepSimulation(dt: number): void {
    const zone = this.world.zones[this.world.activeZone] ?? this.world.zones.homestead;

    if (!this.paused) {
      const clockStep = advanceClock(this.world.calendar, dt, false);
      this.world.calendar = clockStep.calendar;
    }

    const { vx, vz, isStrolling } = this.inputController.getMovementVelocity();
    let actualVx = 0;
    let actualVz = 0;

    if (vx !== 0 || vz !== 0) {
      const moved = movePlayerWithCollision(
        zone,
        this.playerX,
        this.playerZ,
        vx * dt,
        vz * dt,
      );
      if (moved.moved && dt > 0) {
        actualVx = (moved.x - this.playerX) / dt;
        actualVz = (moved.z - this.playerZ) / dt;
      } else {
        actualVx = vx * 0.05;
        actualVz = vz * 0.05;
      }
      this.playerX = moved.x;
      this.playerZ = moved.z;
      this.world.player.x = Math.floor(this.playerX);
      this.world.player.y = Math.floor(this.playerZ);
      this.world.player.facing = this.sceneManager.characterRig.getFacingDirection();
    }

    const hovered = this.inputController.computeHoveredTile(zone, this.playerX, this.playerZ);
    this.sceneManager.updateAndRender(
      this.world,
      this.playerX,
      this.playerZ,
      actualVx,
      actualVz,
      isStrolling,
      hovered,
      dt,
    );
    this.syncStore(hovered);
    this.syncQATelemetry(false);
  }

  private renderSingleFrame(dt: number): void {
    const zone = this.world.zones[this.world.activeZone] ?? this.world.zones.homestead;
    const hovered = this.inputController.computeHoveredTile(zone, this.playerX, this.playerZ);
    this.sceneManager.updateAndRender(
      this.world,
      this.playerX,
      this.playerZ,
      0,
      0,
      false,
      hovered,
      dt,
    );
    this.syncStore(hovered);
    this.syncQATelemetry(true);
  }

  private syncQATelemetry(forceStoreUpdate: boolean): void {
    if (!this.qaActive) return;
    const telemetry = this.qaHarness.getTelemetry();
    (this.appRootElement ?? this.container).setAttribute(
      'data-qa-telemetry',
      JSON.stringify(telemetry),
    );
    if (this.qaTelemetryBadge) {
      const now = performance.now();
      if (forceStoreUpdate || now - this.lastStoreTelemetrySyncMs >= 200) {
        this.lastStoreTelemetrySyncMs = now;
        gameStore.getState().setQATelemetry(true, telemetry);
      }
    }
  }

  private syncStore(hovered: { x: number; y: number; inRange: boolean } | null): void {
    const yaw = (((this.sceneManager.cameraRig.azimuthIndex % 4) + 4) % 4) as CameraYawIndex;
    gameStore.getState().syncFromWorld(this.world, yaw, hovered, this.paused);
  }

  private getTelemetryBase() {
    const renderTel = this.sceneManager.getTelemetry();
    const yaw = (((this.sceneManager.cameraRig.azimuthIndex % 4) + 4) % 4) as CameraYawIndex;
    return {
      ...renderTel,
      cameraYawIndex: yaw,
      playerTile: { x: this.world.player.x, y: this.world.player.y },
      minuteOfDay: Math.round(this.world.calendar.minuteOfDay),
      season: this.world.calendar.season,
      weather: this.world.weather,
    };
  }

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.sceneManager.resize(width, height);
    this.renderSingleFrame(0);
  };
}

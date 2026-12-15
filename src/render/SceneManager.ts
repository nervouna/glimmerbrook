import { MeadowGuide } from './MeadowGuide';
import { GuestVoice } from '../audio/GuestVoice';
import { GUESTS } from '../content/guests';
import { BrooksideProjects } from './BrooksideProjects';
import { frameGarden } from './gardenFraming';
import { frameScore } from './ConcertRenderer';
import type { ScorePulse } from '../sim/gardenScore';
import { GuestRenderer } from './GuestRenderer';
import * as THREE from 'three';
import { AudioEngine } from '../audio/AudioEngine';
import { FoleySynth } from '../audio/FoleySynth';
import { type FanfareKind, MusicSequencer } from '../audio/MusicSequencer';
import { MASTERY_PILLAR_IDS } from '../content/mastery';
import { PALETTE } from '../content/palette';
import type { GardenSnapshot } from '../game/GardenStudio';
import { gardenLayout } from '../game/gardenLayout';
import { ELEVATION_HEIGHT, PORCH_HEIGHT, samplePlayerGroundY } from '../game/collision';
import type { WorldCritterInstance } from '../sim/critters';
import type { SimEvent } from '../sim/events';
import { getCavernStratum } from '../sim/cavern';
import type { FishingSessionState } from '../sim/fishing';
import { ensureZone, getActiveZone, getTile } from '../sim/grid';
import type { Season, Weather, WorldState, ZoneId, ZoneState } from '../sim/state';
import { AnimalRenderer } from './AnimalRenderer';
import { CameraRig, DEFAULT_CAMERA_WORLD_HEIGHT } from './CameraRig';
import { CharacterPoseBatch } from './CharacterPoseBatch';
import { CharacterRig } from './CharacterRig';
import { CritterRenderer } from './CritterRenderer';
import { CropBatchRenderer } from './CropMeshes';
import { DiscoveryRenderer } from './DiscoveryRenderer';
import { FishingFX } from './FishingFX';
import { GardenRenderer } from './GardenRenderer';
import { JuiceFX } from './JuiceFX';
import { LightingController } from './LightingController';
import {
  GeometryBuilder,
  type FarmhouseSceneObjects,
  type HomesteadSceneObjects,
  type OutdoorZoneSceneObjects,
  buildFarmhouseScene,
  buildHomesteadScene,
  v3,
} from './MeshFactory';
import { PixelPipeline } from './PixelPipeline';
import { PixelTextures } from './PixelTextures';
import { PlaceableRenderer } from './PlaceableRenderer';
import { FestivalRenderer } from './FestivalRenderer';
import { NpcRenderer } from './NpcRenderer';
import { SkyLanternFX } from './SkyLanternFX';
import { ValleyHorizon } from './ValleyHorizon';
import { WaterRenderer } from './WaterRenderer';
import { WeatherFX } from './WeatherFX';
import { buildCavernScene, buildQuarryScene, buildRiverbankScene, buildSquareScene } from './ZoneBuilders';
import { LAYER_FX, assignRenderLayers } from './layers';

const MAX_AOE_PREVIEW_TILES = 9;
const TITLE_DIORAMA_FOCUS_X = 20.2;
const TITLE_DIORAMA_FOCUS_Y = 0.45;
const TITLE_DIORAMA_FOCUS_Z = 12.2;
export const TITLE_DIORAMA_WORLD_HEIGHT = 17.8;

export interface SceneManagerOptions {
  logicalHeight?: number;
  maxWorldHeight?: number;
}

export interface WallpaperView {
  focusX: number;
  focusY: number;
  focusZ: number;
  worldHeight: number;
  drift: boolean;
}

const FANFARE_PRIORITY: Record<FanfareKind, number> = {
  star_harvest: 1,
  rare_fish: 2,
  heart_event: 3,
  tool_upgrade: 4,
  mastery: 5,
  restoration: 6,
};

function createAoeTileBorderGeometry(): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  const addRing = (inner: number, outer: number, colorHex: string | number) => {
    const bars: ReadonlyArray<readonly [number, number, number, number]> = [
      [-outer, outer, -outer, -inner],
      [-outer, outer, inner, outer],
      [-outer, -inner, -inner, inner],
      [inner, outer, -inner, inner],
    ];
    for (const [x0, x1, z0, z1] of bars) {
      b.addQuad(
        v3(x0, 0, z0),
        v3(x1, 0, z0),
        v3(x1, 0, z1),
        v3(x0, 0, z1),
        v3(0, 1, 0),
        0,
        0,
        1,
        1,
        colorHex,
      );
    }
  };
  addRing(0.45, 0.495, '#3b251b');
  addRing(0.365, 0.445, '#ffb84d');
  return b.build();
}

interface IrisTransitionState {
  mode: 'full' | 'open_only';
  elapsed: number;
  duration: number;
  midpointCalled: boolean;
  onMidpoint?: () => void;
}

export interface RenderTelemetry {
  drawCalls: number;
  triangles: number;
  jsFrameMs: number;
  webglRenderer: string;
  lowResWidth: number;
  lowResHeight: number;
}

export class SceneManager {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly cameraRig: CameraRig;
  readonly lightingController: LightingController;
  readonly waterRenderer: WaterRenderer;
  private readonly horizon: ValleyHorizon;
  readonly pipeline: PixelPipeline;
  readonly pixelTextures: PixelTextures;
  readonly characterRig: CharacterRig;
  private readonly characterPose: CharacterPoseBatch;
  readonly homesteadObjects: HomesteadSceneObjects;
  readonly cropRenderer: CropBatchRenderer;
  readonly placeableRenderer: PlaceableRenderer;
  private readonly brookside: BrooksideProjects;
  private readonly meadowGuide: MeadowGuide;
  private readonly guideVoice: GuestVoice;
  private arrivalTime: number | null = null;
  readonly guestRenderer: GuestRenderer;
  private readonly gardenRenderer: GardenRenderer;
  private gardenView: GardenSnapshot | null = null;
  readonly animalRenderer: AnimalRenderer;
  readonly critterRenderer: CritterRenderer;
  readonly discoveryRenderer: DiscoveryRenderer;
  readonly fishingFX: FishingFX;
  readonly juiceFX: JuiceFX;
  readonly weatherFX: WeatherFX;
  readonly skyLanternFX: SkyLanternFX;
  readonly npcRenderer: NpcRenderer;
  readonly festivalRenderer: FestivalRenderer;
  readonly audioEngine: AudioEngine;
  readonly foleySynth: FoleySynth;
  readonly musicSequencer: MusicSequencer;

  private readonly aoeReticleGeom: THREE.BufferGeometry;
  private readonly aoeReticleMat: THREE.MeshBasicMaterial;
  private readonly aoeReticleInst: THREE.InstancedMesh;
  private readonly aoeTmpMat = new THREE.Matrix4();
  private readonly aoeTmpPos = new THREE.Vector3();
  private readonly aoeTmpQuat = new THREE.Quaternion();
  private readonly aoeTmpScale = new THREE.Vector3(1, 1, 1);

  private readonly outdoorZones = new Map<ZoneId, OutdoorZoneSceneObjects>();
  private farmhouseObjects: FarmhouseSceneObjects | null = null;
  private readonly container: HTMLElement;
  private readonly webglRendererLabel: string;

  private readonly tmpOcclusionVec = new THREE.Vector3();
  private readonly tmpStableViewportPos = new THREE.Vector2();
  private readonly rodTipVec = new THREE.Vector3();
  private readonly focusPos = new THREE.Vector3();
  private playerViewportPos = { x: 0.5, y: 0.5 };

  private currentSeason: Season;
  private currentWeather: Weather;
  private currentZone: ZoneId;
  private builtCavernFloor = 0;
  private lastRestorationStage: number;
  private lastGrandMaster: boolean;
  private celebrationActive = false;
  private titleScreenActive = false;
  private wallpaperView: WallpaperView | null = null;
  private photoModeActive = false;
  private lanternBurstRemainingSec = 0;
  private irisTransition: IrisTransitionState | null = null;
  private irisProgress = 0;

  private elapsedSeconds = 0;
  private lastDrawCalls = 0;
  private lastTriangles = 0;
  private lastJsFrameMs = 0;

  constructor(container: HTMLElement, world: WorldState, options: SceneManagerOptions = {}) {
    this.container = container;
    this.currentSeason = world.calendar.season;
    this.currentWeather = world.weather;
    this.currentZone = world.activeZone;
    this.lastRestorationStage = world.restorationStage;
    this.lastGrandMaster = world.claimedMasteryPillars.length >= MASTERY_PILLAR_IDS.length;

    const width = Math.max(1, container.clientWidth || window.innerWidth || 1280);
    const height = Math.max(1, container.clientHeight || window.innerHeight || 720);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.imageRendering = 'pixelated';

    this.container.appendChild(this.renderer.domElement);
    this.webglRendererLabel = this.queryWebGLRendererString();

    this.scene = new THREE.Scene();
    this.cameraRig = new CameraRig({
      viewportWidth: width,
      viewportHeight: height,
      worldHeight: 15,
      elevationDeg: 38,
      azimuthIndex: 0,
      logicalHeight: options.logicalHeight,
      maxWorldHeight: options.maxWorldHeight ?? 64,
    });

    this.lightingController = new LightingController();
    this.lightingController.configureRenderer(this.renderer);
    this.lightingController.attachToScene(this.scene);

    this.waterRenderer = new WaterRenderer({
      sharedUniforms: this.lightingController.sharedUniforms,
    });
    this.horizon = new ValleyHorizon(this.lightingController.sharedUniforms);
    this.scene.add(this.horizon.group);

    this.pipeline = new PixelPipeline(this.renderer, {
      logicalHeight: this.cameraRig.logicalHeight,
      overscanPx: this.cameraRig.overscanPx,
      width,
      height,
    });

    this.pixelTextures = new PixelTextures();
    const seasonBundle = this.pixelTextures.getSeasonBundle(this.currentSeason);
    const homestead = world.zones.homestead;

    this.homesteadObjects = buildHomesteadScene(
      homestead,
      seasonBundle,
      this.lightingController.sharedUniforms,
      this.waterRenderer,
    );
    this.outdoorZones.set('homestead', this.homesteadObjects);
    this.scene.add(this.homesteadObjects.group);

    this.cropRenderer = new CropBatchRenderer(
      this.lightingController.sharedUniforms,
      seasonBundle,
    );
    this.scene.add(this.cropRenderer.group);

    this.placeableRenderer = new PlaceableRenderer(this.lightingController.sharedUniforms);
    this.scene.add(this.placeableRenderer.group);
    this.brookside = new BrooksideProjects(this.lightingController.sharedUniforms);
    this.scene.add(this.brookside.mesh);
    this.guestRenderer = new GuestRenderer(this.lightingController.sharedUniforms);
    this.scene.add(this.guestRenderer.group);
    this.gardenRenderer = new GardenRenderer(this.lightingController.sharedUniforms);
    this.scene.add(this.gardenRenderer.group);

    this.animalRenderer = new AnimalRenderer(this.lightingController.sharedUniforms);
    this.scene.add(this.animalRenderer.group);

    this.critterRenderer = new CritterRenderer(this.lightingController.sharedUniforms);
    this.scene.add(this.critterRenderer.group);

    this.discoveryRenderer = new DiscoveryRenderer(this.lightingController.sharedUniforms);
    this.scene.add(this.discoveryRenderer.group);

    this.aoeReticleGeom = createAoeTileBorderGeometry();
    this.aoeReticleMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffffff),
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.aoeReticleInst = new THREE.InstancedMesh(
      this.aoeReticleGeom,
      this.aoeReticleMat,
      MAX_AOE_PREVIEW_TILES,
    );
    this.aoeReticleInst.frustumCulled = false;
    this.aoeReticleInst.visible = false;
    this.aoeReticleInst.count = 0;
    assignRenderLayers(this.aoeReticleInst, [LAYER_FX]);
    this.scene.add(this.aoeReticleInst);

    this.juiceFX = new JuiceFX(this.lightingController.sharedUniforms);
    this.scene.add(this.juiceFX.group);

    this.fishingFX = new FishingFX(this.lightingController.sharedUniforms);
    this.scene.add(this.fishingFX.group);

    this.weatherFX = new WeatherFX(this.lightingController.sharedUniforms);
    this.scene.add(this.weatherFX.group);

    this.skyLanternFX = new SkyLanternFX(this.lightingController.sharedUniforms);
    this.scene.add(this.skyLanternFX.group);

    this.npcRenderer = new NpcRenderer(this.lightingController.sharedUniforms);
    this.scene.add(this.npcRenderer.group);

    this.festivalRenderer = new FestivalRenderer(this.lightingController.sharedUniforms);
    this.scene.add(this.festivalRenderer.group);

    this.audioEngine = new AudioEngine();
    this.guideVoice = new GuestVoice(this.audioEngine);
    this.meadowGuide = new MeadowGuide(this.lightingController.sharedUniforms);
    this.scene.add(this.meadowGuide.mesh);
    this.foleySynth = new FoleySynth(this.audioEngine);
    this.foleySynth.setSeason(this.currentSeason);
    this.musicSequencer = new MusicSequencer(this.audioEngine);

    this.characterRig = new CharacterRig(this.lightingController.sharedUniforms, world.player.appearance);
    const activeZone = world.zones[world.activeZone] ?? homestead;
    const spawnX = world.player.subX ?? world.player.x + 0.5;
    const spawnZ = world.player.subY ?? world.player.y + 0.5;
    const spawnY = samplePlayerGroundY(activeZone, spawnX, spawnZ);
    this.characterRig.setPosition(spawnX, spawnY, spawnZ);
    this.cameraRig.snapToTarget(spawnX, spawnY + 0.45, spawnZ);
    this.characterPose = new CharacterPoseBatch(this.characterRig);
    this.scene.add(this.characterPose);

    this.applyActiveZoneVisibility(world);
    this.syncZoneState(world);
  }

  get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  setGardenPreview(world: WorldState, view: GardenSnapshot | null, reduced = false): void {
    this.gardenView = view;
    this.gardenRenderer.preview(view);
    if (!view) return;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    if (view.score?.sites.length) {
      frameScore(this.cameraRig, view.score.sites, view.score.mode === 'concert', width, height, reduced);
      return;
    }
    frameGarden(this.cameraRig, world, view, width, height, reduced);
  }

  setCelebrationActive(active: boolean): void {
    this.celebrationActive = active;
  }

  setTitleScreenActive(active: boolean): void {
    this.titleScreenActive = active;
    if (active) {
      this.arrivalTime = null;
      this.guideVoice.stop();
      this.photoModeActive = false;
      this.cameraRig.setAzimuthIndex(0, true);
      this.cameraRig.setZoom(TITLE_DIORAMA_WORLD_HEIGHT, true);
      this.cameraRig.snapToTarget(
        TITLE_DIORAMA_FOCUS_X,
        TITLE_DIORAMA_FOCUS_Y,
        TITLE_DIORAMA_FOCUS_Z,
      );
    }
  }

  setWallpaperView(view: WallpaperView | null): void {
    this.wallpaperView = view;
    if (view) {
      this.titleScreenActive = false;
      this.photoModeActive = false;
      this.cameraRig.setAzimuthIndex(0, true);
      this.cameraRig.setZoom(view.worldHeight, true);
      this.cameraRig.snapToTarget(view.focusX, view.focusY, view.focusZ);
    }
  }

  private get cinematicCameraActive(): boolean {
    return this.titleScreenActive || this.wallpaperView !== null;
  }

  setPhotoModeActive(active: boolean): void {
    this.photoModeActive = active;
  }

  beginTitleSwoopToPlayer(
    world: WorldState,
    playerX: number,
    playerZ: number,
    overviewZoom?: number,
  ): void {
    this.titleScreenActive = false;
    this.arrivalTime = this.elapsedSeconds;
    if (world.calendar.totalDay === 1 && !world.arrivalLetterRead) this.guideVoice.play(GUESTS.wren.call);
    const zone = world.zones[world.activeZone] ?? world.zones.homestead;
    const playerY = samplePlayerGroundY(zone, playerX, playerZ);
    this.characterRig.setPosition(playerX, playerY, playerZ);
    if (overviewZoom !== undefined) {
      this.cameraRig.setZoom(overviewZoom, true);
      this.cameraRig.snapToTarget(playerX + 1.1, playerY + 0.45, playerZ + 1.1);
    }
    this.cameraRig.startSwoop(playerX, playerY + 0.45, playerZ, DEFAULT_CAMERA_WORLD_HEIGHT, 0.8);
  }

  captureScreenshotDataUrl(includeFrame = false, caption = 'Glimmerbrook'): string {
    return this.renderPhotoCanvas(includeFrame, caption).toDataURL('image/png');
  }

  captureThumbnailDataUrl(
    includeFrame = false,
    caption = 'Glimmerbrook',
    targetWidth = 240,
    targetHeight = 135,
  ): string {
    const source = this.renderPhotoCanvas(includeFrame, caption);
    const thumb = document.createElement('canvas');
    thumb.width = Math.max(1, Math.round(targetWidth));
    thumb.height = Math.max(1, Math.round(targetHeight));
    const ctx = thumb.getContext('2d');
    if (!ctx) {
      return source.toDataURL('image/jpeg', 0.82);
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0, thumb.width, thumb.height);
    const jpeg = thumb.toDataURL('image/jpeg', 0.82);
    return jpeg.startsWith('data:image/') ? jpeg : thumb.toDataURL('image/png');
  }

  private renderPhotoCanvas(includeFrame: boolean, caption: string): HTMLCanvasElement {
    this.characterPose.sync();
    this.pipeline.render(this.scene, this.cameraRig, this.lightingController, this.waterRenderer);
    const sourceCanvas = this.renderer.domElement;
    if (!includeFrame) {
      return sourceCanvas;
    }

    const width = Math.max(1, sourceCanvas.width);
    const height = Math.max(1, sourceCanvas.height);
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const ctx = offscreen.getContext('2d');
    if (!ctx) {
      return sourceCanvas;
    }

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sourceCanvas, 0, 0, width, height);

    const vignette = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.34,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72,
    );
    vignette.addColorStop(0, 'rgba(44, 34, 28, 0)');
    vignette.addColorStop(1, 'rgba(44, 34, 28, 0.24)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);

    const frameMargin = Math.max(12, Math.round(Math.min(width, height) * 0.024));
    const innerPad = Math.max(4, Math.round(frameMargin * 0.35));

    ctx.strokeStyle = PALETTE.creamPlaster;
    ctx.lineWidth = frameMargin * 2;
    ctx.strokeRect(0, 0, width, height);

    ctx.strokeStyle = PALETTE.warmBark;
    ctx.lineWidth = Math.max(2, Math.round(frameMargin * 0.2));
    ctx.strokeRect(
      frameMargin,
      frameMargin,
      width - frameMargin * 2,
      height - frameMargin * 2,
    );

    ctx.strokeStyle = PALETTE.warmCedar;
    ctx.lineWidth = Math.max(1, Math.round(frameMargin * 0.1));
    ctx.strokeRect(
      frameMargin + innerPad,
      frameMargin + innerPad,
      width - (frameMargin + innerPad) * 2,
      height - (frameMargin + innerPad) * 2,
    );

    const fontSize = Math.max(13, Math.round(Math.min(width, height) * 0.022));
    ctx.font = `800 ${fontSize}px "PingFang SC", "Hiragino Sans GB", system-ui, sans-serif`;
    const label = caption.trim() || 'Glimmerbrook';
    const textMetrics = ctx.measureText(label);
    const pillPadX = Math.round(fontSize * 0.85);
    const pillPadY = Math.round(fontSize * 0.42);
    const pillW = Math.ceil(textMetrics.width) + pillPadX * 2;
    const pillH = Math.ceil(fontSize * 1.15) + pillPadY * 2;
    const pillX = width - frameMargin - innerPad - pillW - Math.round(fontSize * 0.7);
    const pillY = height - frameMargin - innerPad - pillH - Math.round(fontSize * 0.65);

    ctx.fillStyle = 'rgba(239, 228, 207, 0.94)';
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeStyle = PALETTE.warmBark;
    ctx.lineWidth = Math.max(1.5, Math.round(fontSize * 0.12));
    ctx.strokeRect(pillX, pillY, pillW, pillH);

    ctx.fillStyle = '#4f3222';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + pillPadX, pillY + pillH * 0.52);

    return offscreen;
  }

  getIrisProgress(): number {
    return this.irisProgress;
  }

  isTransitioning(): boolean {
    return this.irisTransition !== null;
  }

  startZoneTransition(onMidpoint: () => void, durationSec = 0.35): void {
    this.irisTransition = {
      mode: 'full',
      elapsed: 0,
      duration: Math.max(0.08, durationSec),
      midpointCalled: false,
      onMidpoint,
    };
  }

  resize(width: number, height: number): void {
    const safeW = Math.max(1, Math.round(width));
    const safeH = Math.max(1, Math.round(height));
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(safeW, safeH, false);
    this.cameraRig.setViewport(safeW, safeH);
    this.pipeline.resize(safeW, safeH);
  }

  syncSeasonAndWeather(season: Season, weather: Weather): void {
    if (season !== this.currentSeason) {
      this.currentSeason = season;
      const bundle = this.pixelTextures.getSeasonBundle(season);
      this.horizon.setSeason(bundle);
      for (const outdoor of this.outdoorZones.values()) {
        outdoor.applySeasonBundle(bundle);
      }
      this.farmhouseObjects?.applySeasonBundle(bundle);
      this.cropRenderer.applySeasonBundle(bundle);
      this.gardenRenderer.setSeason(season);
      this.foleySynth.setSeason(season);
    }
    this.currentWeather = weather;
  }

  syncZoneState(world: WorldState): void {
    this.characterRig.setAppearance(world.player.appearance);
    const zone = ensureZone(world, world.activeZone);
    this.applyActiveZoneVisibility(world);
    this.cropRenderer.syncFromZone(zone);
    this.brookside.sync(world);
    this.gardenRenderer.sync(zone, world.calendar.season);
    this.syncPlaceablesAndCoop(world);
    const activeOutdoor = this.outdoorZones.get(zone.id);
    if (activeOutdoor) {
      activeOutdoor.syncObstacles(zone);
      activeOutdoor.syncTilledTiles?.(zone);
      activeOutdoor.syncForage(zone);
    }
    this.discoveryRenderer.syncFromZone(zone);
    if (this.farmhouseObjects) {
      const isGrandMaster = world.claimedMasteryPillars.length >= MASTERY_PILLAR_IDS.length;
      this.farmhouseObjects.setRestorationStage(world.restorationStage);
      this.farmhouseObjects.setGrandMaster(isGrandMaster);
      this.lastGrandMaster = isGrandMaster;
    }
    this.applyRestorationStageToZones(world.restorationStage);
    this.festivalRenderer.sync(world);
    this.refreshPointLights(world, activeOutdoor);
    this.lastRestorationStage = world.restorationStage;
    this.pipeline.invalidateShadowMap();
  }

  syncPlaceablesAndCoop(world: WorldState): void {
    const zone = ensureZone(world, world.activeZone);
    const hidePlaceables = zone.id === 'farmhouse' || zone.id === 'cavern';
    this.placeableRenderer.group.visible = !hidePlaceables;
    if (!hidePlaceables) {
      this.placeableRenderer.syncFromZone(zone, world.calendar.season, world.calendar.totalMinutes);
      this.outdoorZones.get(zone.id)?.syncTilledTiles?.(zone);
    }
    this.homesteadObjects.setCoopBuilt?.(world.coop.built || world.restorationStage >= 2);
    this.homesteadObjects.setBarnBuilt?.(world.barn.built);
    this.animalRenderer.syncFromWorld(world);
    this.refreshPointLights(world);
    this.pipeline.invalidateShadowMap();
  }

  triggerFestivalLanterns(durationSec = 14.0): void {
    const safeSec = Number.isFinite(durationSec) ? Math.max(0, durationSec) : 14.0;
    this.lanternBurstRemainingSec = Math.max(this.lanternBurstRemainingSec, safeSec);
    this.skyLanternFX.setActive(true);
  }

  spawnFatigueSweat(world: WorldState, worldX: number, worldZ: number): void {
    const groundY = samplePlayerGroundY(getActiveZone(world), worldX, worldZ);
    this.juiceFX.spawnFatigueSweat(worldX, groundY, worldZ);
  }

  handleSimEvents(events: readonly SimEvent[], world: WorldState): void {
    if (events.length === 0) {
      return;
    }

    const playerX = world.player.subX ?? world.player.x + 0.5;
    const playerZ = world.player.subY ?? world.player.y + 0.5;

    this.juiceFX.handleSimEvents(events, world, {
      cameraRig: this.cameraRig,
      onPickupCollected: () => {
        this.foleySynth.playPickupChime();
      },
    });
    this.fishingFX.handleSimEvents(events);
    this.foleySynth.handleSimEvents(events, { deferPickupChimes: true });

    let cropsDirty = false;
    let obstaclesDirty = false;
    let forageDirty = false;
    let placeablesDirty = false;
    let zoneChanged = false;
    let shadowDirty = false;
    let pendingFanfare: FanfareKind | null = null;
    const queueFanfare = (kind: FanfareKind): void => {
      if (pendingFanfare === null || FANFARE_PRIORITY[kind] > FANFARE_PRIORITY[pendingFanfare]) {
        pendingFanfare = kind;
      }
    };
    const activeOutdoor = this.outdoorZones.get(world.activeZone);

    for (const ev of events) {
      switch (ev.type) {
        case 'APPEARANCE_CHANGED':
          shadowDirty = this.characterRig.setAppearance(world.player.appearance) || shadowDirty;
          break;
        case 'GUEST_ECHOED': {
          const visit = world.guests.today.find((v) => v.id === ev.id);
          if (visit) this.guestRenderer.celebrate(visit, this.elapsedSeconds);
          break;
        }
        case 'GARDEN_CHANGED':
          this.gardenRenderer.sync(world.zones.homestead, world.calendar.season);
          activeOutdoor?.syncTilledTiles?.(world.zones.homestead);
          this.refreshPointLights(world);
          shadowDirty = true;
          break;
        case 'TOOL_SWUNG':
          this.characterRig.triggerToolSwing(ev.toolId, ev.x + 0.5, ev.y + 0.5, ev.tier);
          break;
        case 'CROP_WATERED':
          this.cropRenderer.triggerWaterBounce(ev.x, ev.y);
          cropsDirty = true;
          break;
        case 'CROP_HARVESTED':
          if (ev.quality === 1) {
            queueFanfare('star_harvest');
          }
          cropsDirty = true;
          break;
        case 'FISH_CAUGHT':
          if (ev.perfect || ev.quality === 1) {
            queueFanfare('rare_fish');
          }
          break;
        case 'TOOL_UPGRADED':
          queueFanfare('tool_upgrade');
          break;
        case 'TILE_TILLED':
        case 'TILE_UNTILLED':
        case 'TILE_FERTILIZED':
        case 'CROP_PLANTED':
        case 'CROP_WITHERED':
          cropsDirty = true;
          break;
        case 'TREE_HIT':
          activeOutdoor?.triggerTreeHit(ev.x, ev.y, playerX, playerZ);
          obstaclesDirty = true;
          break;
        case 'TREE_FELL':
          activeOutdoor?.triggerTreeFell(ev.x, ev.y, playerX, playerZ);
          shadowDirty = true;
          break;
        case 'ROCK_MINED':
        case 'WEED_CLEARED':
        case 'CAVERN_LADDER_FOUND':
          obstaclesDirty = true;
          shadowDirty = true;
          break;
        case 'MACHINE_DONE':
          placeablesDirty = true;
          break;
        case 'CHICKEN_PETTED':
          this.animalRenderer.triggerChickenPet(ev.chickenId);
          break;
        case 'BARN_ANIMAL_PETTED':
          this.animalRenderer.triggerBarnAnimalPet(ev.animalId);
          break;
        case 'BARN_BUILT':
          placeablesDirty = true;
          shadowDirty = true;
          queueFanfare('restoration');
          break;
        case 'ITEM_DROPPED':
          forageDirty = true;
          placeablesDirty = true;
          break;
        case 'AFTERNOON_SPOTS_APPEARED':
        case 'NIGHT_FORAGE_BLOOMED':
        case 'DIG_SPOT_FOUND':
          forageDirty = true;
          break;
        case 'RESTORATION_STAGE_COMPLETE':
          this.applyRestorationStageToZones(world.restorationStage);
          this.lastRestorationStage = world.restorationStage;
          placeablesDirty = true;
          shadowDirty = true;
          queueFanfare('restoration');
          break;
        case 'MASTERY_PILLAR_CLAIMED':
          this.lastGrandMaster = ev.isGrandMaster;
          this.farmhouseObjects?.setGrandMaster(ev.isGrandMaster);
          shadowDirty = true;
          break;
        case 'FESTIVAL_COMPLETED':
          if (ev.festivalId === 'lantern_night') {
            this.triggerFestivalLanterns(14.0);
          }
          queueFanfare('restoration');
          break;
        case 'ZONE_CHANGED':
        case 'DAY_ENDED':
          zoneChanged = true;
          cropsDirty = true;
          obstaclesDirty = true;
          forageDirty = true;
          placeablesDirty = true;
          break;
        default:
          break;
      }
    }

    if (pendingFanfare !== null) {
      this.musicSequencer.playFanfare(pendingFanfare);
    }

    if (zoneChanged) {
      this.syncWorldVisuals(world);
      this.snapCameraToPlayer(world, playerX, playerZ);
    } else {
      const zone = ensureZone(world, world.activeZone);
      if (cropsDirty) {
        this.cropRenderer.syncFromZone(zone);
      }
      if (placeablesDirty) {
        this.syncPlaceablesAndCoop(world);
      }
      if (obstaclesDirty && activeOutdoor) {
        if (activeOutdoor.syncObstacles(zone)) {
          shadowDirty = true;
        }
      }
      if ((cropsDirty || placeablesDirty || obstaclesDirty) && activeOutdoor) {
        activeOutdoor.syncTilledTiles?.(zone);
      }
      if (forageDirty && activeOutdoor) {
        activeOutdoor.syncForage(zone);
      }
      if (forageDirty) {
        this.discoveryRenderer.syncFromZone(zone);
      }
      if (shadowDirty) {
        this.pipeline.invalidateShadowMap();
      }
    }
  }

  updateAndRender(
    world: WorldState,
    playerX: number,
    playerZ: number,
    playerVx: number,
    playerVz: number,
    isStrolling: boolean,
    hoveredTile: { x: number; y: number; inRange: boolean } | null,
    dt: number,
    fishingState?: FishingSessionState,
    aoePreviewTiles?: ReadonlyArray<{ x: number; y: number }>,
    paused = false,
    sitting = false,
    critters: readonly WorldCritterInstance[] = [],
    reducedMotion = false,
    pulse: ScorePulse | null = null,
  ): void {
    const frameStart = performance.now();
    const safeDt = Math.max(0, dt);
    this.elapsedSeconds += safeDt;

    if (this.characterRig.setAppearance(world.player.appearance)) this.pipeline.invalidateShadowMap();
    if (world.calendar.season !== this.currentSeason || world.weather !== this.currentWeather) {
      this.syncSeasonAndWeather(world.calendar.season, world.weather);
    }
    if (world.activeZone !== this.currentZone) {
      this.syncWorldVisuals(world);
      if (!this.cinematicCameraActive && !this.cameraRig.isSwooping) {
        this.snapCameraToPlayer(world, playerX, playerZ);
      }
    }
    if (world.restorationStage !== this.lastRestorationStage) {
      this.lastRestorationStage = world.restorationStage;
      this.applyRestorationStageToZones(world.restorationStage);
      this.refreshPointLights(world, this.outdoorZones.get(world.activeZone));
      this.pipeline.invalidateShadowMap();
    }
    const isGrandMaster = world.claimedMasteryPillars.length >= MASTERY_PILLAR_IDS.length;
    if (isGrandMaster !== this.lastGrandMaster) {
      this.lastGrandMaster = isGrandMaster;
      this.farmhouseObjects?.setGrandMaster(isGrandMaster);
      this.pipeline.invalidateShadowMap();
    }
    if (this.brookside.sync(world)) this.pipeline.invalidateShadowMap();
    if (this.festivalRenderer.sync(world)) {
      this.refreshPointLights(world, this.outdoorZones.get(world.activeZone));
      this.pipeline.invalidateShadowMap();
    }
    if (this.lanternBurstRemainingSec > 0) {
      this.lanternBurstRemainingSec = Math.max(0, this.lanternBurstRemainingSec - safeDt);
    }

    const zone = ensureZone(world, world.activeZone);
    const isIndoor = zone.id === 'farmhouse';
    const isCavern = zone.id === 'cavern';
    const activeOutdoor = !isIndoor ? this.outdoorZones.get(zone.id) : undefined;
    const playerY = samplePlayerGroundY(zone, playerX, playerZ);

    const hitStop = this.juiceFX.isHitStopActive();
    this.juiceFX.update(safeDt, playerX, playerY, playerZ);

    if (!hitStop) {
      this.characterRig.setPosition(playerX, playerY, playerZ);
      this.characterRig.setMovement(playerVx, playerVz, isStrolling);
      this.characterRig.setSitting(sitting);
      if (fishingState) {
        const aimX =
          fishingState.phase === 'charging' ? fishingState.targetX + 0.5 : fishingState.bobberX;
        const aimZ =
          fishingState.phase === 'charging' ? fishingState.targetY + 0.5 : fishingState.bobberZ;
        this.characterRig.setFishingPose(
          fishingState.phase,
          fishingState.castPower,
          aimX,
          aimZ,
          world.player.toolTiers.fishingRod,
        );
      } else {
        this.characterRig.setFishingPose('idle');
      }
      this.characterRig.update(safeDt, () => {
        this.playFootstepAt(zone, playerX, playerZ);
      });
      if (!isIndoor && activeOutdoor) {
        activeOutdoor.update(safeDt, this.elapsedSeconds);
        activeOutdoor.updateObstacles(safeDt);
        this.cropRenderer.update(safeDt, this.elapsedSeconds);
        this.placeableRenderer.update(safeDt, this.elapsedSeconds, world.calendar.totalMinutes);
        this.animalRenderer.update(safeDt, this.elapsedSeconds);
      }
      if (isIndoor || isCavern) {
        this.critterRenderer.clear();
        this.discoveryRenderer.clear();
      } else {
        this.critterRenderer.update(critters, zone, safeDt, this.elapsedSeconds);
        this.discoveryRenderer.update(
          this.elapsedSeconds,
          this.lightingController.sharedUniforms.uNightFactor.value,
        );
      }
      this.npcRenderer.update(world, safeDt, this.elapsedSeconds);
    }
    this.characterPose.sync();

    if (this.titleScreenActive) {
      const driftX = Math.sin(this.elapsedSeconds * 0.24) * 0.35;
      const driftZ = Math.cos(this.elapsedSeconds * 0.19) * 0.28;
      this.cameraRig.setFocusTarget(
        TITLE_DIORAMA_FOCUS_X + driftX,
        TITLE_DIORAMA_FOCUS_Y,
        TITLE_DIORAMA_FOCUS_Z + driftZ,
      );
    } else if (this.wallpaperView) {
      const view = this.wallpaperView;
      const driftX = view.drift ? Math.sin(this.elapsedSeconds * 0.031) * 1.6 : 0;
      const driftZ = view.drift ? Math.cos(this.elapsedSeconds * 0.023) * 1.1 : 0;
      this.cameraRig.setFocusTarget(view.focusX + driftX, view.focusY, view.focusZ + driftZ);
    } else if (!this.gardenView && !this.cameraRig.isSwooping) {
      this.cameraRig.setFocusTarget(playerX, playerY + 0.45, playerZ);
    }
    const turning = this.cameraRig.isRotating;
    this.cameraRig.update(safeDt);
    if (turning && this.gardenView && !this.gardenView.score) {
      const { clientWidth, clientHeight } = this.container;
      if (gardenLayout(clientWidth, clientHeight).compact) {
        frameGarden(this.cameraRig, world, this.gardenView, clientWidth, clientHeight, reducedMotion);
      }
    }
    this.cameraRig.getFocusTarget(this.focusPos);

    if (fishingState && fishingState.phase !== 'idle') {
      this.characterRig.getFishingRodTipWorldPos(this.rodTipVec);
      this.fishingFX.update(
        fishingState,
        this.rodTipVec,
        playerX,
        playerY,
        playerZ,
        hitStop ? 0 : safeDt,
        this.elapsedSeconds,
        THREE.MathUtils.degToRad(this.cameraRig.currentAzimuthDeg),
      );
    } else {
      this.fishingFX.clear();
    }

    this.lightingController.update({
      minuteOfDay: world.calendar.minuteOfDay,
      season: world.calendar.season,
      weather: world.weather,
      focusTarget: this.focusPos,
      elapsedSeconds: this.elapsedSeconds,
      indoor: isIndoor,
      meadow: this.arrivalTime !== null && world.calendar.totalDay === 1 && world.activeZone === 'homestead',
      ...(isCavern ? { cavernStratum: getCavernStratum(world.cavern.currentFloor) } : {}),
    });

    // Update player occlusion cutout screen coordinates & depth
    this.characterRig.getOcclusionTargetWorldPos(this.tmpOcclusionVec);
    this.cameraRig.projectWorldToViewportStable(this.tmpOcclusionVec, this.tmpStableViewportPos);
    this.playerViewportPos = {
      x: Math.max(0.08, Math.min(0.92, this.tmpStableViewportPos.x)),
      y: Math.max(0.12, Math.min(0.88, this.tmpStableViewportPos.y)),
    };
    this.tmpOcclusionVec.project(this.cameraRig.camera);
    const inScreen =
      this.tmpOcclusionVec.x >= -1.1 &&
      this.tmpOcclusionVec.x <= 1.1 &&
      this.tmpOcclusionVec.y >= -1.1 &&
      this.tmpOcclusionVec.y <= 1.1;
    const screenX = this.tmpOcclusionVec.x * 0.5 + 0.5;
    const screenY = this.tmpOcclusionVec.y * 0.5 + 0.5;
    this.lightingController.setPlayerOcclusion(
      screenX,
      screenY,
      this.tmpOcclusionVec.z * 0.5 + 0.5,
      inScreen,
    );

    const effectiveHover =
      this.cinematicCameraActive || this.photoModeActive || this.gardenView ? null : hoveredTile;
    if (isIndoor && this.farmhouseObjects) {
      this.farmhouseObjects.update(
        safeDt,
        this.elapsedSeconds,
        this.lightingController.currentLighting,
      );
      this.farmhouseObjects.updateHoverReticle(zone, effectiveHover, this.elapsedSeconds);
    } else if (activeOutdoor) {
      activeOutdoor.updateHoverReticle(zone, effectiveHover, this.elapsedSeconds);
    }
    this.updateAoePreview(
      zone,
      !isIndoor && !this.cinematicCameraActive && !this.photoModeActive ? aoePreviewTiles : undefined,
    );

    const activeFestivalId = this.festivalRenderer.getActiveFestivalId();
    const { concert, performance: concertScore } = this.gardenRenderer;
    const yaw = this.cameraRig.currentAzimuthDeg * Math.PI / 180;
    concert.update(concertScore, pulse, world.calendar.season, reducedMotion, yaw);
    this.guestRenderer.update(world, this.elapsedSeconds, reducedMotion, this.photoModeActive, yaw,
      concertScore ? concert : undefined);
    if (this.arrivalTime !== null && !world.arrivalLetterRead) this.arrivalTime = this.elapsedSeconds;
    const guideActive = world.calendar.totalDay === 1 || concertScore;
    if (guideActive && this.arrivalTime !== null && !this.photoModeActive && !this.cinematicCameraActive) {
      if (world.activeZone !== 'homestead') this.guideVoice.stop();
      this.meadowGuide.update(world, this.elapsedSeconds - this.arrivalTime, reducedMotion, yaw,
        concertScore ? pulse : null);
    } else {
      this.meadowGuide.mesh.visible = false;
    }
    this.weatherFX.update({
      zone,
      reducedMotion,
      season: world.calendar.season,
      weather: world.weather,
      nightFactor: this.lightingController.sharedUniforms.uNightFactor.value,
      elapsedSeconds: this.elapsedSeconds,
      dt: safeDt,
      playerX,
      playerZ,
      chimneyOrigins: activeOutdoor?.chimneyOrigins ?? [],
      activeFestivalId,
    });

    const nightFactor = this.lightingController.sharedUniforms.uNightFactor.value;
    const winterLanternFestival =
      activeFestivalId === 'lantern_night' ||
      (world.activeZone === 'square' &&
        world.calendar.season === 'winter' &&
        world.calendar.day === 14 &&
        this.lanternBurstRemainingSec > 0);
    const lanternsVisible =
      !isIndoor &&
      !isCavern &&
      (this.celebrationActive ||
        winterLanternFestival ||
        (world.restorationStage >= 4 &&
          ((world.activeZone === 'quarry' &&
            (nightFactor >= 0.35 || world.calendar.minuteOfDay >= 1050)) ||
            nightFactor >= 0.55)));
    this.skyLanternFX.setActive(lanternsVisible);
    const lanternCenterX =
      world.activeZone === 'quarry' ? 20.0 : winterLanternFestival ? 16.0 : playerX;
    const lanternCenterZ =
      world.activeZone === 'quarry' ? 7.5 : winterLanternFestival ? 14.0 : playerZ;
    this.skyLanternFX.update(safeDt, this.elapsedSeconds, lanternCenterX, lanternCenterZ);

    this.musicSequencer.update(safeDt, {
      season: world.calendar.season,
      minuteOfDay: world.calendar.minuteOfDay,
      weather: world.weather,
      zone: world.activeZone,
      cavernFloor: world.cavern.currentFloor,
      festivalActive: activeFestivalId !== null,
      celebrationActive: this.celebrationActive,
      paused: paused && !this.titleScreenActive,
      titleScreen: this.titleScreenActive,
    });

    this.updateIrisTransition(safeDt, inScreen ? screenX : 0.5, inScreen ? screenY : 0.5);

    // Measure full multi-pass draw call & triangle telemetry accurately
    const prevAutoReset = this.renderer.info.autoReset;
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    this.pipeline.render(this.scene, this.cameraRig, this.lightingController, this.waterRenderer);
    this.lastDrawCalls = this.renderer.info.render.calls;
    this.lastTriangles = this.renderer.info.render.triangles;
    this.renderer.info.autoReset = prevAutoReset;

    this.lastJsFrameMs = performance.now() - frameStart;
  }

  snapCameraToPlayer(world: WorldState, playerX: number, playerZ: number): void {
    const zone = world.zones[world.activeZone] ?? world.zones.homestead;
    const playerY = samplePlayerGroundY(zone, playerX, playerZ);
    this.characterRig.setPosition(playerX, playerY, playerZ);
    this.cameraRig.snapToTarget(playerX, playerY + 0.45, playerZ);
  }

  getPlayerScreenPos(): { x: number; y: number } {
    return this.playerViewportPos;
  }

  getTelemetry(): RenderTelemetry {
    return {
      drawCalls: this.lastDrawCalls,
      triangles: this.lastTriangles,
      jsFrameMs: Number(this.lastJsFrameMs.toFixed(2)),
      webglRenderer: this.webglRendererLabel,
      lowResWidth: this.pipeline.logicalWidth,
      lowResHeight: this.pipeline.logicalHeight,
    };
  }

  dispose(): void {
    this.horizon.dispose();
    for (const outdoor of this.outdoorZones.values()) {
      outdoor.dispose();
    }
    this.outdoorZones.clear();
    this.farmhouseObjects?.dispose();
    this.cropRenderer.dispose();
    this.placeableRenderer.dispose();
    this.brookside.dispose();
    this.guideVoice.stop();
    this.meadowGuide.dispose();
    this.guestRenderer.dispose();
    this.gardenRenderer.dispose();
    this.animalRenderer.dispose();
    this.critterRenderer.dispose();
    this.discoveryRenderer.dispose();
    this.aoeReticleGeom.dispose();
    this.aoeReticleMat.dispose();
    this.fishingFX.dispose();
    this.juiceFX.dispose();
    this.weatherFX.dispose();
    this.skyLanternFX.dispose();
    this.npcRenderer.dispose();
    this.festivalRenderer.dispose();
    this.characterPose.dispose();
    this.characterRig.dispose();
    this.musicSequencer.dispose();
    this.audioEngine.dispose();
    this.pixelTextures.dispose();
    this.waterRenderer.dispose();
    this.lightingController.dispose();
    this.pipeline.dispose();

    this.renderer.dispose();
    if (this.renderer.extensions.has('WEBGL_lose_context')) {
      this.renderer.forceContextLoss();
    }
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private syncWorldVisuals(world: WorldState): void {
    const prevZone = this.currentZone;
    this.currentZone = world.activeZone;
    this.fishingFX.clear();
    this.juiceFX.clear();
    this.applyActiveZoneVisibility(world);
    this.syncZoneState(world);

    if (prevZone !== world.activeZone && !this.irisTransition) {
      this.irisTransition = {
        mode: 'open_only',
        elapsed: 0,
        duration: 0.22,
        midpointCalled: true,
      };
    }
  }

  private applyActiveZoneVisibility(world: WorldState): void {
    const activeId = world.activeZone;
    const isIndoor = activeId === 'farmhouse';
    const isCavern = activeId === 'cavern';
    const bundle = this.pixelTextures.getSeasonBundle(this.currentSeason);

    if (isIndoor) {
      if (!this.farmhouseObjects) {
        const fhZone = ensureZone(world, 'farmhouse');
        this.farmhouseObjects = buildFarmhouseScene(
          fhZone,
          bundle,
          this.lightingController.sharedUniforms,
          world.restorationStage,
          world.claimedMasteryPillars.length >= MASTERY_PILLAR_IDS.length,
        );
        this.scene.add(this.farmhouseObjects.group);
      }
    } else if (isCavern) {
      const targetFloor = world.cavern.currentFloor;
      if (!this.outdoorZones.has('cavern') || this.builtCavernFloor !== targetFloor) {
        const prevCavern = this.outdoorZones.get('cavern');
        if (prevCavern) {
          this.scene.remove(prevCavern.group);
          prevCavern.dispose();
          this.outdoorZones.delete('cavern');
        }
        const z = ensureZone(world, 'cavern');
        const built = buildCavernScene(
          z,
          bundle,
          this.lightingController.sharedUniforms,
          this.waterRenderer,
          targetFloor,
        );
        this.builtCavernFloor = targetFloor;
        this.outdoorZones.set('cavern', built);
        this.scene.add(built.group);
      } else {
        this.outdoorZones.get('cavern')!.applySeasonBundle(bundle);
      }
    } else if (!this.outdoorZones.has(activeId)) {
      const z = ensureZone(world, activeId);
      let built: OutdoorZoneSceneObjects;
      if (activeId === 'square') {
        built = buildSquareScene(z, bundle, this.lightingController.sharedUniforms, this.waterRenderer);
      } else if (activeId === 'riverbank') {
        built = buildRiverbankScene(z, bundle, this.lightingController.sharedUniforms, this.waterRenderer);
      } else if (activeId === 'quarry') {
        built = buildQuarryScene(z, bundle, this.lightingController.sharedUniforms, this.waterRenderer);
      } else {
        built = this.homesteadObjects;
      }
      this.outdoorZones.set(activeId, built);
      if (built.group.parent !== this.scene) {
        this.scene.add(built.group);
      }
    } else {
      const existing = this.outdoorZones.get(activeId)!;
      existing.applySeasonBundle(bundle);
    }

    for (const [id, outdoor] of this.outdoorZones.entries()) {
      outdoor.group.visible = !isIndoor && id === activeId;
    }

    this.cropRenderer.group.visible = !isIndoor && !isCavern;
    if (this.farmhouseObjects) {
      this.farmhouseObjects.group.visible = isIndoor;
      this.farmhouseObjects.setRestorationStage(world.restorationStage);
      this.farmhouseObjects.setGrandMaster(
        world.claimedMasteryPillars.length >= MASTERY_PILLAR_IDS.length,
      );
    }

    const activeOutdoor = !isIndoor ? this.outdoorZones.get(activeId) : undefined;
    this.horizon.sync(getActiveZone(world), bundle, activeOutdoor?.waterMeshes ?? []);
    this.applyRestorationStageToZones(world.restorationStage);
    this.placeableRenderer.group.visible = !isIndoor && !isCavern;
    this.animalRenderer.group.visible =
      !isIndoor &&
      activeId === 'homestead' &&
      (world.coop.built || world.restorationStage >= 2 || world.barn.built);
    this.homesteadObjects.setCoopBuilt?.(world.coop.built || world.restorationStage >= 2);
    this.homesteadObjects.setBarnBuilt?.(world.barn.built);
    this.refreshPointLights(world, activeOutdoor);
  }

  private applyRestorationStageToZones(stage: number): void {
    this.homesteadObjects.setRestorationStage?.(stage);
    for (const outdoor of this.outdoorZones.values()) {
      outdoor.setRestorationStage?.(stage);
    }
    this.farmhouseObjects?.setRestorationStage(stage);
  }

  private refreshPointLights(
    world: WorldState,
    activeOutdoorOverride?: OutdoorZoneSceneObjects,
  ): void {
    const isIndoor = world.activeZone === 'farmhouse';
    if (isIndoor && this.farmhouseObjects) {
      this.lightingController.setPointLights(this.farmhouseObjects.pointLights);
      return;
    }
    const activeOutdoor = activeOutdoorOverride ?? this.outdoorZones.get(world.activeZone);
    const baseLights = activeOutdoor?.pointLights ?? this.homesteadObjects.pointLights;
    this.lightingController.setPointLights([
      ...baseLights,
      ...this.placeableRenderer.getPointLights(),
      ...this.gardenRenderer.lights,
      ...this.animalRenderer.getPointLights(),
      ...this.festivalRenderer.getPointLights(),
    ]);
  }

  private updateAoePreview(
    zone: ZoneState,
    tiles?: ReadonlyArray<{ x: number; y: number }>,
  ): void {
    if (!tiles || tiles.length === 0) {
      this.aoeReticleInst.visible = false;
      this.aoeReticleInst.count = 0;
      return;
    }

    let count = 0;
    const pulse = 1 + Math.sin(this.elapsedSeconds * 7.5) * 0.03;
    for (let i = 0; i < tiles.length && count < MAX_AOE_PREVIEW_TILES; i += 1) {
      const pos = tiles[i]!;
      const tile = getTile(zone, pos.x, pos.y);
      if (!tile) continue;
      const baseY =
        tile.ground === 'water'
          ? -0.06
          : tile.ground === 'wood' && tile.elevation === 0
            ? PORCH_HEIGHT
            : tile.elevation * ELEVATION_HEIGHT;
      this.aoeTmpPos.set(pos.x + 0.5, baseY + 0.048, pos.y + 0.5);
      this.aoeTmpScale.set(pulse, 1, pulse);
      this.aoeTmpMat.compose(this.aoeTmpPos, this.aoeTmpQuat, this.aoeTmpScale);
      this.aoeReticleInst.setMatrixAt(count, this.aoeTmpMat);
      count += 1;
    }
    this.aoeReticleInst.count = count;
    this.aoeReticleInst.visible = count > 0;
    if (count > 0) {
      this.aoeReticleInst.instanceMatrix.needsUpdate = true;
    }
  }

  private updateIrisTransition(dt: number, centerX: number, centerY: number): void {
    if (!this.irisTransition) {
      if (this.irisProgress !== 0) {
        this.irisProgress = 0;
        this.pipeline.setIrisTransition(0, 0.5, 0.5);
      }
      return;
    }

    this.irisTransition.elapsed += dt;
    const rawT = Math.min(1, this.irisTransition.elapsed / this.irisTransition.duration);

    if (this.irisTransition.mode === 'open_only') {
      const openEase = 1 - Math.pow(1 - rawT, 3);
      this.irisProgress = 1 - openEase;
    } else {
      if (rawT >= 0.5 && !this.irisTransition.midpointCalled) {
        this.irisTransition.midpointCalled = true;
        this.irisTransition.onMidpoint?.();
      }
      if (rawT < 0.5) {
        const k = rawT * 2;
        this.irisProgress = k * k * (3 - 2 * k);
      } else {
        const k = (rawT - 0.5) * 2;
        this.irisProgress = 1 - k * k * (3 - 2 * k);
      }
    }

    this.pipeline.setIrisTransition(this.irisProgress, centerX, centerY);

    if (rawT >= 1) {
      this.irisTransition = null;
      this.irisProgress = 0;
      this.pipeline.setIrisTransition(0, 0.5, 0.5);
    }
  }

  private playFootstepAt(zone: ZoneState, playerX: number, playerZ: number): void {
    const tx = Math.max(0, Math.min(zone.width - 1, Math.floor(playerX)));
    const ty = Math.max(0, Math.min(zone.height - 1, Math.floor(playerZ)));
    const tile = getTile(zone, tx, ty);
    if (!tile) {
      return;
    }
    let ground = tile.ground;
    if (tile.placeable?.id === 'path_stone') {
      ground = 'stone';
    } else if (tile.placeable?.id === 'path_wood') {
      ground = 'wood';
    } else if (tile.tilled) {
      ground = 'dirt';
    }
    const isWinter = this.currentSeason === 'winter' && zone.id !== 'farmhouse';
    this.foleySynth.playFootstep(ground, isWinter);
  }

  private queryWebGLRendererString(): string {
    try {
      const gl = this.renderer.getContext();
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        const unmasked = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
        if (typeof unmasked === 'string' && unmasked.length > 0) {
          return unmasked;
        }
      }
      const fallback = gl.getParameter(gl.RENDERER);
      return typeof fallback === 'string' ? fallback : 'WebGL2';
    } catch {
      return 'WebGL2';
    }
  }
}

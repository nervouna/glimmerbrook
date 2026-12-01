import * as THREE from 'three';
import { PALETTE, SEASONAL_PRESETS } from '../content/palette';
import { samplePlayerGroundY } from '../game/collision';
import { createRng } from '../sim/rng';
import type { Season, Weather, WorldState } from '../sim/state';
import { CameraRig } from './CameraRig';
import { CharacterRig } from './CharacterRig';
import { LightingController } from './LightingController';
import { type HomesteadSceneObjects, buildHomesteadScene } from './MeshFactory';
import { PixelPipeline } from './PixelPipeline';
import { PixelTextures } from './PixelTextures';
import { WaterRenderer } from './WaterRenderer';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, assignRenderLayers } from './layers';

interface SmokeParticle {
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
  phase: number;
}

interface DriftParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  phase: number;
  scale: number;
}

interface RippleParticle {
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
}

interface FireflyParticle {
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
}

interface CloudBlob {
  offsetX: number;
  offsetZ: number;
  scaleX: number;
  scaleZ: number;
  speedX: number;
  speedZ: number;
}

export interface RenderTelemetry {
  drawCalls: number;
  triangles: number;
  jsFrameMs: number;
  webglRenderer: string;
  lowResWidth: number;
  lowResHeight: number;
}

const SMOKE_COUNT = 12;
const SEASON_PARTICLE_COUNT = 84;
const RAIN_COUNT = 120;
const RIPPLE_COUNT = 24;
const FIREFLY_COUNT = 26;
const CLOUD_COUNT = 4;

export class SceneManager {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly cameraRig: CameraRig;
  readonly lightingController: LightingController;
  readonly waterRenderer: WaterRenderer;
  readonly pipeline: PixelPipeline;
  readonly pixelTextures: PixelTextures;
  readonly characterRig: CharacterRig;
  readonly homesteadObjects: HomesteadSceneObjects;

  private readonly container: HTMLElement;
  private readonly webglRendererLabel: string;
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly smokeMat: THREE.MeshBasicMaterial;
  private readonly smokeParticles: SmokeParticle[] = [];

  private readonly driftMesh: THREE.InstancedMesh;
  private readonly driftMat: THREE.MeshBasicMaterial;
  private readonly driftParticles: DriftParticle[] = [];

  private readonly rainMesh: THREE.InstancedMesh;
  private readonly rainMat: THREE.MeshBasicMaterial;
  private readonly rainParticles: DriftParticle[] = [];

  private readonly rippleMesh: THREE.InstancedMesh;
  private readonly rippleMat: THREE.MeshBasicMaterial;
  private readonly rippleParticles: RippleParticle[] = [];

  private readonly fireflyMesh: THREE.InstancedMesh;
  private readonly fireflyMat: THREE.MeshBasicMaterial;
  private readonly fireflyParticles: FireflyParticle[] = [];

  private readonly cloudMesh: THREE.InstancedMesh;
  private readonly cloudMat: THREE.MeshBasicMaterial;
  private readonly clouds: CloudBlob[] = [];

  private readonly fxGeometries: THREE.BufferGeometry[] = [];
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpOcclusionVec = new THREE.Vector3();
  private readonly focusPos = new THREE.Vector3();

  private currentSeason: Season;
  private currentWeather: Weather;
  private elapsedSeconds = 0;
  private lastDrawCalls = 0;
  private lastTriangles = 0;
  private lastJsFrameMs = 0;

  constructor(container: HTMLElement, world: WorldState) {
    this.container = container;
    this.currentSeason = world.calendar.season;
    this.currentWeather = world.weather;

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
    });

    this.lightingController = new LightingController();
    this.lightingController.configureRenderer(this.renderer);
    this.lightingController.attachToScene(this.scene);

    this.waterRenderer = new WaterRenderer({
      sharedUniforms: this.lightingController.sharedUniforms,
    });

    this.pipeline = new PixelPipeline(this.renderer, {
      logicalHeight: this.cameraRig.logicalHeight,
      overscanPx: this.cameraRig.overscanPx,
      width,
      height,
    });

    this.pixelTextures = new PixelTextures();
    const seasonBundle = this.pixelTextures.getSeasonBundle(this.currentSeason);
    const zone = world.zones[world.activeZone] ?? world.zones.homestead;

    this.homesteadObjects = buildHomesteadScene(
      zone,
      seasonBundle,
      this.lightingController.sharedUniforms,
      this.waterRenderer,
    );
    this.scene.add(this.homesteadObjects.group);
    this.lightingController.setPointLights(this.homesteadObjects.pointLights);

    this.characterRig = new CharacterRig(this.lightingController.sharedUniforms);
    const spawnX = world.player.x + 0.5;
    const spawnZ = world.player.y + 0.5;
    const spawnY = samplePlayerGroundY(zone, spawnX, spawnZ);
    this.characterRig.setPosition(spawnX, spawnY, spawnZ);
    this.cameraRig.snapToTarget(spawnX, spawnY + 0.45, spawnZ);
    this.scene.add(this.characterRig.root);

    // Pooled FX meshes
    const fxRng = createRng(0x46584658);

    // 1. Chimney smoke puffs
    const smokeGeom = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    this.fxGeometries.push(smokeGeom);
    this.smokeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(PALETTE.creamPlaster),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeom, this.smokeMat, SMOKE_COUNT);
    this.smokeMesh.frustumCulled = false;
    assignRenderLayers(this.smokeMesh, [LAYER_FX]);
    for (let i = 0; i < SMOKE_COUNT; i += 1) {
      this.smokeParticles.push({
        age: (i / SMOKE_COUNT) * 3.2,
        life: 3.2,
        vx: 0.22 + fxRng.next() * 0.14,
        vy: 0.65 + fxRng.next() * 0.2,
        vz: -0.14 + (fxRng.next() - 0.5) * 0.14,
        phase: fxRng.next() * Math.PI * 2,
      });
    }
    this.scene.add(this.smokeMesh);

    // 2. Seasonal petals / autumn leaves / snow flakes
    const driftGeom = new THREE.BoxGeometry(0.11, 0.05, 0.11);
    this.fxGeometries.push(driftGeom);
    this.driftMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.driftMesh = new THREE.InstancedMesh(driftGeom, this.driftMat, SEASON_PARTICLE_COUNT);
    this.driftMesh.frustumCulled = false;
    assignRenderLayers(this.driftMesh, [LAYER_FX]);
    for (let i = 0; i < SEASON_PARTICLE_COUNT; i += 1) {
      this.driftParticles.push({
        x: fxRng.next() * zone.width,
        y: 0.5 + fxRng.next() * 7.5,
        z: fxRng.next() * zone.height,
        vx: 0.6 + fxRng.next() * 0.6,
        vy: -(0.75 + fxRng.next() * 0.55),
        vz: 0.35 + fxRng.next() * 0.45,
        phase: fxRng.next() * Math.PI * 2,
        scale: 0.75 + fxRng.next() * 0.6,
      });
    }
    this.scene.add(this.driftMesh);

    // 3. Rain streaks
    const rainGeom = new THREE.BoxGeometry(0.03, 0.45, 0.03);
    this.fxGeometries.push(rainGeom);
    this.rainMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(PALETTE.waterFoam),
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeom, this.rainMat, RAIN_COUNT);
    this.rainMesh.frustumCulled = false;
    assignRenderLayers(this.rainMesh, [LAYER_FX]);
    for (let i = 0; i < RAIN_COUNT; i += 1) {
      this.rainParticles.push({
        x: fxRng.next() * zone.width,
        y: fxRng.next() * 9.0,
        z: fxRng.next() * zone.height,
        vx: -1.4,
        vy: -13.5,
        vz: 0.7,
        phase: fxRng.next(),
        scale: 0.85 + fxRng.next() * 0.4,
      });
    }
    this.scene.add(this.rainMesh);

    // 4. Rain puddle/water ripples
    const rippleGeom = new THREE.RingGeometry(0.08, 0.14, 8);
    rippleGeom.rotateX(-Math.PI * 0.5);
    this.fxGeometries.push(rippleGeom);
    this.rippleMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(PALETTE.waterFoam),
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    });
    this.rippleMesh = new THREE.InstancedMesh(rippleGeom, this.rippleMat, RIPPLE_COUNT);
    this.rippleMesh.frustumCulled = false;
    assignRenderLayers(this.rippleMesh, [LAYER_FX]);
    for (let i = 0; i < RIPPLE_COUNT; i += 1) {
      this.rippleParticles.push({
        x: 6 + fxRng.next() * 24,
        y: 0.02,
        z: 6 + fxRng.next() * 23,
        age: fxRng.next() * 0.75,
        life: 0.75,
      });
    }
    this.scene.add(this.rippleMesh);

    // 5. Nighttime fireflies ([LAYER_FX, LAYER_EMISSIVE])
    const fireflyGeom = new THREE.BoxGeometry(0.09, 0.09, 0.09);
    this.fxGeometries.push(fireflyGeom);
    this.fireflyMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(PALETTE.fireflyGlow),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    this.fireflyMesh = new THREE.InstancedMesh(fireflyGeom, this.fireflyMat, FIREFLY_COUNT);
    this.fireflyMesh.frustumCulled = false;
    assignRenderLayers(this.fireflyMesh, [LAYER_FX, LAYER_EMISSIVE]);
    for (let i = 0; i < FIREFLY_COUNT; i += 1) {
      const nearPond = i < 14;
      const bx = nearPond ? 24 + fxRng.next() * 8 : 5 + fxRng.next() * 14;
      const bz = nearPond ? 15 + fxRng.next() * 8 : 11 + fxRng.next() * 12;
      this.fireflyParticles.push({
        baseX: bx,
        baseY: 0.45 + fxRng.next() * 1.15,
        baseZ: bz,
        phase: fxRng.next() * Math.PI * 2,
        speed: 1.2 + fxRng.next() * 1.4,
      });
    }
    this.scene.add(this.fireflyMesh);

    // 6. Overhead shadow-casting cloud blobs (invisible in colorRT, visible in shadow map!)
    const cloudGeom = new THREE.SphereGeometry(2.8, 10, 6);
    cloudGeom.scale(1.4, 0.45, 1.0);
    this.fxGeometries.push(cloudGeom);
    this.cloudMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      depthTest: false,
    });
    this.cloudMesh = new THREE.InstancedMesh(cloudGeom, this.cloudMat, CLOUD_COUNT);
    this.cloudMesh.frustumCulled = false;
    this.cloudMesh.castShadow = true;
    this.cloudMesh.receiveShadow = false;
    assignRenderLayers(this.cloudMesh, [LAYER_OPAQUE]);
    for (let i = 0; i < CLOUD_COUNT; i += 1) {
      this.clouds.push({
        offsetX: (i - 1.5) * 9.5,
        offsetZ: ((i % 2) * 2 - 1) * 7.5,
        scaleX: 1.0 + (i % 2) * 0.35,
        scaleZ: 0.85 + ((i + 1) % 2) * 0.3,
        speedX: 0.42 + i * 0.06,
        speedZ: 0.16,
      });
    }
    this.scene.add(this.cloudMesh);

    this.applySeasonAndWeatherAppearance(this.currentSeason, this.currentWeather);
  }

  get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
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
      this.homesteadObjects.applySeasonBundle(bundle);
    }
    if (weather !== this.currentWeather || season !== this.currentSeason) {
      this.currentWeather = weather;
    }
    this.currentWeather = weather;
    this.applySeasonAndWeatherAppearance(season, weather);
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
  ): void {
    const frameStart = performance.now();
    const safeDt = Math.max(0, dt);
    this.elapsedSeconds += safeDt;

    const zone = world.zones[world.activeZone] ?? world.zones.homestead;
    if (world.calendar.season !== this.currentSeason || world.weather !== this.currentWeather) {
      this.syncSeasonAndWeather(world.calendar.season, world.weather);
    }

    const playerY = samplePlayerGroundY(zone, playerX, playerZ);
    this.characterRig.setPosition(playerX, playerY, playerZ);
    this.characterRig.setMovement(playerVx, playerVz, isStrolling);
    this.characterRig.update(safeDt);

    this.cameraRig.setFocusTarget(playerX, playerY + 0.45, playerZ);
    this.cameraRig.update(safeDt);
    this.cameraRig.getFocusTarget(this.focusPos);

    const lightingState = this.lightingController.update({
      minuteOfDay: world.calendar.minuteOfDay,
      season: world.calendar.season,
      weather: world.weather,
      focusTarget: this.focusPos,
      elapsedSeconds: this.elapsedSeconds,
    });

    // Update player occlusion cutout screen coordinates & depth
    this.characterRig.getOcclusionTargetWorldPos(this.tmpOcclusionVec);
    this.tmpOcclusionVec.project(this.cameraRig.camera);
    const inScreen =
      this.tmpOcclusionVec.x >= -1.1 &&
      this.tmpOcclusionVec.x <= 1.1 &&
      this.tmpOcclusionVec.y >= -1.1 &&
      this.tmpOcclusionVec.y <= 1.1;
    this.lightingController.setPlayerOcclusion(
      this.tmpOcclusionVec.x * 0.5 + 0.5,
      this.tmpOcclusionVec.y * 0.5 + 0.5,
      this.tmpOcclusionVec.z * 0.5 + 0.5,
      inScreen,
    );

    this.homesteadObjects.updateHoverReticle(zone, hoveredTile, this.elapsedSeconds);
    this.updateFX(zone.width, zone.height, safeDt, lightingState.sunIntensity);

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
    this.homesteadObjects.dispose();
    this.characterRig.dispose();
    this.pixelTextures.dispose();
    this.waterRenderer.dispose();
    this.lightingController.dispose();
    this.pipeline.dispose();

    for (const geom of this.fxGeometries) {
      geom.dispose();
    }
    this.smokeMat.dispose();
    this.driftMat.dispose();
    this.rainMat.dispose();
    this.rippleMat.dispose();
    this.fireflyMat.dispose();
    this.cloudMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private applySeasonAndWeatherAppearance(season: Season, weather: Weather): void {
    const preset = SEASONAL_PRESETS[season];
    const isWinterSnow = season === 'winter';
    const isRain = weather === 'rainy' && !isWinterSnow;

    this.driftMat.color.set(preset.particleAccent);
    this.driftMat.opacity = isWinterSnow ? 0.92 : season === 'autumn' ? 0.9 : 0.85;
    this.rainMesh.visible = isRain;
    this.rippleMesh.visible = isRain;
  }

  private updateFX(zoneW: number, zoneH: number, dt: number, sunIntensity: number): void {
    const windMul = this.currentWeather === 'breezy' ? 1.8 : this.currentWeather === 'rainy' ? 1.5 : 1.0;

    // 1. Chimney Smoke Puffs
    const origin = this.homesteadObjects.chimneyOrigin;
    for (let i = 0; i < SMOKE_COUNT; i += 1) {
      const p = this.smokeParticles[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        p.age %= p.life;
      }
      const t = p.age / p.life;
      const px = origin.x + p.vx * p.age * windMul + Math.sin(this.elapsedSeconds * 1.6 + p.phase) * 0.1;
      const py = origin.y + p.vy * p.age;
      const pz = origin.z + p.vz * p.age;
      const s = (0.45 + t * 1.35) * (1 - Math.pow(t, 3));
      this.tmpPos.set(px, py, pz);
      this.tmpQuat.setFromEuler(this.tmpEuler.set(t * 1.2, p.phase + t * 1.5, 0));
      this.tmpScale.setScalar(Math.max(0.01, s));
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.smokeMesh.setMatrixAt(i, this.tmpMatrix);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;

    // 2. Seasonal Petals / Leaves / Snowflakes
    const showSnow = this.currentSeason === 'winter';
    const showDrift =
      showSnow ||
      this.currentWeather === 'breezy' ||
      this.currentSeason === 'spring' ||
      this.currentSeason === 'autumn';
    const activeDriftCount = showSnow
      ? this.currentWeather === 'rainy'
        ? SEASON_PARTICLE_COUNT
        : 48
      : this.currentWeather === 'breezy'
        ? 72
        : 28;
    this.driftMesh.visible = showDrift;
    if (showDrift) {
      for (let i = 0; i < SEASON_PARTICLE_COUNT; i += 1) {
        if (i >= activeDriftCount) {
          this.tmpScale.setScalar(0);
          this.tmpMatrix.compose(this.tmpPos.set(0, -50, 0), this.tmpQuat.identity(), this.tmpScale);
          this.driftMesh.setMatrixAt(i, this.tmpMatrix);
          continue;
        }
        const p = this.driftParticles[i]!;
        p.x = (p.x + p.vx * windMul * dt + zoneW) % zoneW;
        p.y += p.vy * (showSnow && this.currentWeather === 'rainy' ? 1.55 : 0.9) * dt;
        p.z = (p.z + p.vz * windMul * dt + zoneH) % zoneH;
        if (p.y < 0.05) {
          p.y = 7.5;
        }
        const flutter = Math.sin(this.elapsedSeconds * 2.5 + p.phase);
        this.tmpPos.set(p.x + flutter * 0.22, p.y, p.z + Math.cos(this.elapsedSeconds * 2.1 + p.phase) * 0.16);
        this.tmpQuat.setFromEuler(this.tmpEuler.set(flutter * 0.8, p.phase + this.elapsedSeconds, flutter * 0.5));
        this.tmpScale.set(p.scale, showSnow ? p.scale * 1.4 : p.scale, p.scale);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.driftMesh.setMatrixAt(i, this.tmpMatrix);

        if (this.currentSeason === 'autumn') {
          this.tmpColor.set(i % 2 === 0 ? PALETTE.mapleCrimson : PALETTE.autumnOchre);
        } else if (this.currentSeason === 'spring') {
          this.tmpColor.set(i % 2 === 0 ? PALETTE.blossomPink : PALETTE.blossomLight);
        } else {
          this.tmpColor.set(SEASONAL_PRESETS[this.currentSeason].particleAccent);
        }
        this.driftMesh.setColorAt(i, this.tmpColor);
      }
      this.driftMesh.instanceMatrix.needsUpdate = true;
      if (this.driftMesh.instanceColor) this.driftMesh.instanceColor.needsUpdate = true;
    }

    // 3. Rain streaks & ripples
    if (this.rainMesh.visible) {
      for (let i = 0; i < RAIN_COUNT; i += 1) {
        const p = this.rainParticles[i]!;
        p.x = (p.x + p.vx * dt + zoneW) % zoneW;
        p.y += p.vy * dt;
        p.z = (p.z + p.vz * dt + zoneH) % zoneH;
        if (p.y < 0) p.y = 8.5;
        this.tmpPos.set(p.x, p.y, p.z);
        this.tmpQuat.setFromEuler(this.tmpEuler.set(0.06, 0, -0.1));
        this.tmpScale.setScalar(p.scale);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.rainMesh.setMatrixAt(i, this.tmpMatrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < RIPPLE_COUNT; i += 1) {
        const rp = this.rippleParticles[i]!;
        rp.age += dt;
        if (rp.age >= rp.life) {
          rp.age %= rp.life;
          rp.x = 4 + ((i * 7.3 + this.elapsedSeconds * 5.1) % 28);
          rp.z = 5 + ((i * 11.7 + this.elapsedSeconds * 3.7) % 24);
        }
        const t = rp.age / rp.life;
        const isWaterZone = (rp.z >= 26 && rp.z <= 29.8) || (rp.x >= 26 && rp.x <= 31 && rp.z >= 17 && rp.z <= 22);
        this.tmpPos.set(rp.x, isWaterZone ? -0.07 : 0.03, rp.z);
        this.tmpQuat.identity();
        this.tmpScale.setScalar(0.35 + t * 1.5);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.rippleMesh.setMatrixAt(i, this.tmpMatrix);
      }
      this.rippleMesh.instanceMatrix.needsUpdate = true;
    }

    // 4. Nighttime Fireflies
    const nightStrength = this.lightingController.sharedUniforms.uNightFactor.value;
    const showFireflies = nightStrength > 0.25 && this.currentSeason !== 'winter' && this.currentWeather !== 'rainy';
    this.fireflyMesh.visible = showFireflies;
    if (showFireflies) {
      for (let i = 0; i < FIREFLY_COUNT; i += 1) {
        const ff = this.fireflyParticles[i]!;
        const t = this.elapsedSeconds * ff.speed + ff.phase;
        const px = ff.baseX + Math.sin(t) * 0.55;
        const py = ff.baseY + Math.sin(t * 1.7 + 0.8) * 0.24;
        const pz = ff.baseZ + Math.cos(t * 0.9) * 0.55;
        const blink = Math.max(0.15, (Math.sin(t * 2.8) * 0.5 + 0.5) * nightStrength);
        this.tmpPos.set(px, py, pz);
        this.tmpQuat.identity();
        this.tmpScale.setScalar(blink);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.fireflyMesh.setMatrixAt(i, this.tmpMatrix);
      }
      this.fireflyMesh.instanceMatrix.needsUpdate = true;
    }

    // 5. Overhead Cloud Shadow Projection (only during sunny/breezy daytime)
    const showClouds = sunIntensity > 0.45 && this.currentWeather !== 'rainy';
    this.cloudMesh.visible = showClouds;
    if (showClouds) {
      const sunDir = this.lightingController.sharedUniforms.uSunDir.value;
      const wrapSpan = 34;
      for (let i = 0; i < CLOUD_COUNT; i += 1) {
        const c = this.clouds[i]!;
        const rawX = c.offsetX + this.elapsedSeconds * c.speedX + wrapSpan * 0.5;
        const rawZ = c.offsetZ + this.elapsedSeconds * c.speedZ + wrapSpan * 0.5;
        const driftX = (((rawX % wrapSpan) + wrapSpan) % wrapSpan) - wrapSpan * 0.5;
        const driftZ = (((rawZ % wrapSpan) + wrapSpan) % wrapSpan) - wrapSpan * 0.5;
        this.tmpPos.set(
          this.focusPos.x + sunDir.x * 24 + driftX,
          this.focusPos.y + Math.max(7.5, sunDir.y * 24),
          this.focusPos.z + sunDir.z * 24 + driftZ,
        );
        this.tmpQuat.identity();
        this.tmpScale.set(c.scaleX, 1, c.scaleZ);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.cloudMesh.setMatrixAt(i, this.tmpMatrix);
      }
      this.cloudMesh.instanceMatrix.needsUpdate = true;
    }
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

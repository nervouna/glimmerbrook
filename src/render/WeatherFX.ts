import * as THREE from 'three';
import { PALETTE, SEASONAL_PRESETS } from '../content/palette';
import { ELEVATION_HEIGHT } from '../game/collision';
import { getTile, isWalkable } from '../sim/grid';
import { createRng, hashSeed } from '../sim/rng';
import type { Season, Weather, ZoneId, ZoneState } from '../sim/state';
import type { SharedLightingUniforms } from './LightingController';
import { GeometryBuilder } from './MeshFactory';
import { ARCH_ATLAS_SPEC, ARCH_SLOTS } from './PixelTextures';
import { PixelToonMaterial } from './PixelToonMaterial';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, assignRenderLayers } from './layers';

const SMOKE_COUNT = 18;
const SEASON_PARTICLE_COUNT = 84;
const RAIN_COUNT = 120;
const RIPPLE_COUNT = 24;
const FIREFLY_COUNT = 26;
const BUTTERFLY_COUNT = 10;
const DRAGONFLY_COUNT = 8;
const RABBIT_COUNT = 5;
const SONGBIRD_COUNT = 8;

interface SmokeParticle {
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
  phase: number;
  chimneyIndex: number;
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

interface InsectAgent {
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  phase: number;
  speed: number;
  radius: number;
  color: THREE.Color;
}

interface RabbitAgent {
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hopTimer: number;
  hopPhase: number;
  fleeTimer: number;
  color: THREE.Color;
}

interface SongbirdAgent {
  perchX: number;
  perchY: number;
  perchZ: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  state: 'perched' | 'flying' | 'returning';
  flightAge: number;
  flyVx: number;
  flyVy: number;
  flyVz: number;
  phase: number;
  color: THREE.Color;
}

export interface WeatherFXUpdateParams {
  zone: ZoneState;
  season: Season;
  weather: Weather;
  nightFactor: number;
  elapsedSeconds: number;
  dt: number;
  playerX: number;
  playerZ: number;
  chimneyOrigins: readonly THREE.Vector3[];
  activeFestivalId?: string | null;
}

export type MicroFaunaSpecies = 'butterflies' | 'dragonflies' | 'rabbits' | 'songbirds';

export class WeatherFX {
  readonly group = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly driftMesh: THREE.InstancedMesh;
  private readonly driftMat: THREE.MeshBasicMaterial;
  private readonly rainMesh: THREE.InstancedMesh;
  private readonly rippleMesh: THREE.InstancedMesh;
  private readonly fireflyMesh: THREE.InstancedMesh;

  private readonly butterflyMesh: THREE.InstancedMesh;
  private readonly dragonflyMesh: THREE.InstancedMesh;
  private readonly rabbitMesh: THREE.InstancedMesh;
  private readonly songbirdMesh: THREE.InstancedMesh;

  private readonly smokeParticles: SmokeParticle[] = [];
  private readonly driftParticles: DriftParticle[] = [];
  private readonly rippleParticles: RippleParticle[] = [];
  private readonly rainParticles: DriftParticle[] = [];
  private readonly fireflyParticles: FireflyParticle[] = [];

  private readonly butterflies: InsectAgent[] = [];
  private readonly dragonflies: InsectAgent[] = [];
  private readonly rabbits: RabbitAgent[] = [];
  private readonly songbirds: SongbirdAgent[] = [];

  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();

  private activeZoneKey: ZoneId | null = null;
  private hasWaterInZone = false;

  constructor(sharedUniforms?: SharedLightingUniforms) {
    const rng = createRng(0x57465831);

    // 1. Chimney smoke puffs
    const smokeGeom = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    this.geometries.push(smokeGeom);
    const smokeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(PALETTE.creamPlaster),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.materials.push(smokeMat);
    this.smokeMesh = new THREE.InstancedMesh(smokeGeom, smokeMat, SMOKE_COUNT);
    this.smokeMesh.frustumCulled = false;
    assignRenderLayers(this.smokeMesh, [LAYER_FX]);
    for (let i = 0; i < SMOKE_COUNT; i += 1) {
      this.smokeParticles.push({
        age: (i / SMOKE_COUNT) * 3.2,
        life: 3.2,
        vx: 0.22 + rng.next() * 0.14,
        vy: 0.65 + rng.next() * 0.2,
        vz: -0.14 + (rng.next() - 0.5) * 0.14,
        phase: rng.next() * Math.PI * 2,
        chimneyIndex: i,
      });
    }
    this.group.add(this.smokeMesh);

    // 2. Seasonal drift particles (Spring petals, Summer golden sun motes, Autumn leaves, Winter snowflakes)
    const driftGeom = new THREE.BoxGeometry(0.11, 0.05, 0.11);
    this.geometries.push(driftGeom);
    this.driftMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.materials.push(this.driftMat);
    this.driftMesh = new THREE.InstancedMesh(driftGeom, this.driftMat, SEASON_PARTICLE_COUNT);
    this.driftMesh.frustumCulled = false;
    assignRenderLayers(this.driftMesh, [LAYER_FX]);
    for (let i = 0; i < SEASON_PARTICLE_COUNT; i += 1) {
      this.driftParticles.push({
        x: rng.next() * 32,
        y: 0.5 + rng.next() * 7.5,
        z: rng.next() * 28,
        vx: 0.55 + rng.next() * 0.55,
        vy: -(0.72 + rng.next() * 0.52),
        vz: 0.35 + rng.next() * 0.42,
        phase: rng.next() * Math.PI * 2,
        scale: 0.75 + rng.next() * 0.55,
      });
    }
    this.group.add(this.driftMesh);

    // 3. Rain streaks
    const rainGeom = new THREE.BoxGeometry(0.03, 0.45, 0.03);
    this.geometries.push(rainGeom);
    const rainMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(PALETTE.waterFoam),
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    this.materials.push(rainMat);
    this.rainMesh = new THREE.InstancedMesh(rainGeom, rainMat, RAIN_COUNT);
    this.rainMesh.frustumCulled = false;
    assignRenderLayers(this.rainMesh, [LAYER_FX]);
    for (let i = 0; i < RAIN_COUNT; i += 1) {
      this.rainParticles.push({
        x: rng.next() * 36,
        y: rng.next() * 9.0,
        z: rng.next() * 32,
        vx: -1.4,
        vy: -13.5,
        vz: 0.7,
        phase: rng.next(),
        scale: 0.85 + rng.next() * 0.4,
      });
    }
    this.group.add(this.rainMesh);

    // 4. Rain puddle & water ripples
    const rippleGeom = new THREE.RingGeometry(0.08, 0.14, 8);
    rippleGeom.rotateX(-Math.PI * 0.5);
    this.geometries.push(rippleGeom);
    const rippleMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(PALETTE.waterFoam),
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    });
    this.materials.push(rippleMat);
    this.rippleMesh = new THREE.InstancedMesh(rippleGeom, rippleMat, RIPPLE_COUNT);
    this.rippleMesh.frustumCulled = false;
    assignRenderLayers(this.rippleMesh, [LAYER_FX]);
    for (let i = 0; i < RIPPLE_COUNT; i += 1) {
      this.rippleParticles.push({
        x: 4 + rng.next() * 24,
        y: 0.03,
        z: 4 + rng.next() * 22,
        age: rng.next() * 0.75,
        life: 0.75,
      });
    }
    this.group.add(this.rippleMesh);

    // 5. Nighttime fireflies ([LAYER_FX, LAYER_EMISSIVE])
    const fireflyGeom = new THREE.BoxGeometry(0.09, 0.09, 0.09);
    this.geometries.push(fireflyGeom);
    const fireflyMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(PALETTE.fireflyGlow),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    this.materials.push(fireflyMat);
    this.fireflyMesh = new THREE.InstancedMesh(fireflyGeom, fireflyMat, FIREFLY_COUNT);
    this.fireflyMesh.frustumCulled = false;
    assignRenderLayers(this.fireflyMesh, [LAYER_FX, LAYER_EMISSIVE]);
    for (let i = 0; i < FIREFLY_COUNT; i += 1) {
      this.fireflyParticles.push({
        baseX: 8 + rng.next() * 18,
        baseY: 0.45 + rng.next() * 1.1,
        baseZ: 8 + rng.next() * 16,
        phase: rng.next() * Math.PI * 2,
        speed: 1.2 + rng.next() * 1.4,
      });
    }
    this.group.add(this.fireflyMesh);

    // Helper for micro-fauna materials (vertex-colored PixelToon when sharedUniforms present)
    const makeFaunaMat = (): THREE.Material => {
      const m = sharedUniforms
        ? new PixelToonMaterial({
            sharedUniforms,
            vertexColors: true,
            receiveShadow: true,
          })
        : new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
      this.materials.push(m);
      return m;
    };

    // 6. Fluttering Butterflies
    const bflyB = new GeometryBuilder();
    bflyB.addTiledBox(0, 0, 0, 0.04, 0.03, 0.14, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, '#2c221c');
    bflyB.addTiledBox(-0.08, 0.03, 0, 0.12, 0.02, 0.14, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, 0xffffff);
    bflyB.addTiledBox(0.08, 0.03, 0, 0.12, 0.02, 0.14, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, 0xffffff);
    const bflyGeom = bflyB.build();
    this.geometries.push(bflyGeom);
    this.butterflyMesh = new THREE.InstancedMesh(bflyGeom, makeFaunaMat(), BUTTERFLY_COUNT);
    this.butterflyMesh.castShadow = false;
    this.butterflyMesh.frustumCulled = false;
    assignRenderLayers(this.butterflyMesh, [LAYER_OPAQUE]);
    this.group.add(this.butterflyMesh);

    // 7. Darting River Dragonflies
    const dflyB = new GeometryBuilder();
    dflyB.addTiledBox(0, 0, 0, 0.035, 0.03, 0.24, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, 0xffffff);
    dflyB.addTiledBox(0, 0.02, 0.03, 0.26, 0.015, 0.055, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.waterFoam);
    dflyB.addTiledBox(0, 0.02, -0.04, 0.2, 0.015, 0.045, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.waterFoam);
    const dflyGeom = dflyB.build();
    this.geometries.push(dflyGeom);
    this.dragonflyMesh = new THREE.InstancedMesh(dflyGeom, makeFaunaMat(), DRAGONFLY_COUNT);
    this.dragonflyMesh.castShadow = false;
    this.dragonflyMesh.frustumCulled = false;
    assignRenderLayers(this.dragonflyMesh, [LAYER_OPAQUE]);
    this.group.add(this.dragonflyMesh);

    // 8. Shy Hopping Rabbits
    const rabB = new GeometryBuilder();
    rabB.addTiledBox(0, 0.11, 0, 0.22, 0.18, 0.3, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, 0xffffff);
    rabB.addTiledBox(0, 0.21, 0.14, 0.16, 0.15, 0.16, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, 0xffffff);
    rabB.addTiledBox(-0.045, 0.34, 0.12, 0.045, 0.14, 0.05, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, 0xf2e4d8);
    rabB.addTiledBox(0.045, 0.34, 0.12, 0.045, 0.14, 0.05, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, 0xf2e4d8);
    rabB.addTiledBox(0, 0.1, -0.17, 0.08, 0.08, 0.08, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.snowHighlight);
    const rabGeom = rabB.build();
    this.geometries.push(rabGeom);
    this.rabbitMesh = new THREE.InstancedMesh(rabGeom, makeFaunaMat(), RABBIT_COUNT);
    this.rabbitMesh.castShadow = false;
    this.rabbitMesh.receiveShadow = true;
    this.rabbitMesh.frustumCulled = false;
    assignRenderLayers(this.rabbitMesh, [LAYER_OPAQUE]);
    this.group.add(this.rabbitMesh);

    // 9. Perched Tiny Songbirds
    const birdB = new GeometryBuilder();
    birdB.addTiledBox(0, 0.08, 0, 0.14, 0.13, 0.18, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, 0xffffff);
    birdB.addTiledBox(0, 0.14, 0.08, 0.1, 0.09, 0.1, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, 0xffffff);
    birdB.addTiledBox(0, 0.13, 0.15, 0.04, 0.035, 0.06, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, PALETTE.warmLantern);
    birdB.addTiledBox(0, 0.1, -0.12, 0.08, 0.04, 0.12, ARCH_ATLAS_SPEC, ARCH_SLOTS.plasterTimber, 0xe8e8e8);
    const birdGeom = birdB.build();
    this.geometries.push(birdGeom);
    this.songbirdMesh = new THREE.InstancedMesh(birdGeom, makeFaunaMat(), SONGBIRD_COUNT);
    this.songbirdMesh.castShadow = false;
    this.songbirdMesh.frustumCulled = false;
    assignRenderLayers(this.songbirdMesh, [LAYER_OPAQUE]);
    this.group.add(this.songbirdMesh);
  }

  getMicroFaunaSpecies(): MicroFaunaSpecies[] {
    return ['butterflies', 'dragonflies', 'rabbits', 'songbirds'];
  }

  getActiveDrawCallCount(): number {
    let count = 0;
    const meshes = [
      this.smokeMesh,
      this.driftMesh,
      this.rainMesh,
      this.rippleMesh,
      this.fireflyMesh,
      this.butterflyMesh,
      this.dragonflyMesh,
      this.rabbitMesh,
      this.songbirdMesh,
    ];
    for (const m of meshes) {
      if (m.visible && m.count > 0) {
        count += 1;
      }
    }
    return count;
  }

  update(params: WeatherFXUpdateParams): void {
    const {
      zone,
      season,
      weather,
      nightFactor,
      elapsedSeconds,
      dt,
      playerX,
      playerZ,
      chimneyOrigins,
      activeFestivalId = null,
    } = params;
    const safeDt = Math.max(0, dt);

    if (this.activeZoneKey !== zone.id) {
      this.configureForZone(zone);
    }

    const isIndoor = zone.id === 'farmhouse' || zone.id === 'cavern';
    if (isIndoor) {
      this.hideAllMeshes();
      return;
    }

    const isWinter = season === 'winter';
    const isRain = weather === 'rainy' && !isWinter;
    const windMul = weather === 'breezy' ? 1.8 : weather === 'rainy' ? 1.5 : 1.0;

    // 1. Chimney smoke
    const showSmoke = chimneyOrigins.length > 0;
    this.smokeMesh.visible = showSmoke;
    if (showSmoke) {
      for (let i = 0; i < SMOKE_COUNT; i += 1) {
        const p = this.smokeParticles[i]!;
        const origin = chimneyOrigins[p.chimneyIndex % chimneyOrigins.length]!;
        p.age += safeDt;
        if (p.age >= p.life) p.age %= p.life;
        const t = p.age / p.life;
        const px = origin.x + p.vx * p.age * windMul + Math.sin(elapsedSeconds * 1.6 + p.phase) * 0.1;
        const py = origin.y + p.vy * p.age;
        const pz = origin.z + p.vz * p.age;
        const s = (0.45 + t * 1.35) * (1 - Math.pow(t, 3));
        this.tmpPos.set(px, py, pz);
        this.tmpQuat.setFromEuler(this.tmpEuler.set(t * 1.2, p.phase + t * 1.5, 0));
        this.tmpScale.setScalar(Math.max(0.01, s));
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.smokeMesh.setMatrixAt(i, this.tmpMatrix);
      }
      this.smokeMesh.count = SMOKE_COUNT;
      this.smokeMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.smokeMesh.count = 0;
    }

    // 2. Seasonal drift particles
    const showSummerMotes = season === 'summer' && !isRain && nightFactor < 0.45;
    const isBlossomPicnic = activeFestivalId === 'blossom_picnic' && !isRain;
    const showDrift =
      isWinter ||
      weather === 'breezy' ||
      isBlossomPicnic ||
      (!isRain && (season === 'spring' || season === 'autumn' || showSummerMotes));
    const activeDriftCount = isWinter
      ? weather === 'rainy'
        ? SEASON_PARTICLE_COUNT
        : 48
      : weather === 'breezy' || isBlossomPicnic
        ? 68
        : 28;
    this.driftMesh.visible = showDrift;
    if (showDrift) {
      const preset = SEASONAL_PRESETS[season];
      this.driftMat.color.set(isWinter ? PALETTE.snowHighlight : '#ffffff');
      this.driftMat.opacity = isWinter ? 0.92 : showSummerMotes ? 0.78 : 0.88;
      for (let i = 0; i < activeDriftCount; i += 1) {
        const p = this.driftParticles[i]!;
        p.x = (p.x + p.vx * windMul * safeDt + zone.width) % zone.width;
        const speedY = showSummerMotes ? -0.18 : isWinter && weather === 'rainy' ? 1.55 : 0.9;
        p.y += p.vy * speedY * safeDt;
        p.z = (p.z + p.vz * windMul * safeDt + zone.height) % zone.height;
        if (p.y < 0.08) p.y = 7.5;
        if (p.y > 8.0) p.y = 0.25;

        const flutter = Math.sin(elapsedSeconds * 2.4 + p.phase);
        this.tmpPos.set(
          p.x + flutter * 0.22,
          p.y,
          p.z + Math.cos(elapsedSeconds * 2.0 + p.phase) * 0.16,
        );
        this.tmpQuat.setFromEuler(this.tmpEuler.set(flutter * 0.8, p.phase + elapsedSeconds, flutter * 0.5));
        this.tmpScale.set(p.scale, isWinter ? p.scale * 1.4 : p.scale, p.scale);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.driftMesh.setMatrixAt(i, this.tmpMatrix);

        if (season === 'autumn') {
          this.tmpColor.set(i % 2 === 0 ? PALETTE.mapleCrimson : PALETTE.autumnOchre);
        } else if (season === 'spring') {
          this.tmpColor.set(i % 2 === 0 ? PALETTE.blossomPink : PALETTE.blossomLight);
        } else if (season === 'summer') {
          this.tmpColor.set(i % 2 === 0 ? PALETTE.sunflowerGold : PALETTE.fireflyGlow);
        } else {
          this.tmpColor.set(preset.particleAccent);
        }
        this.driftMesh.setColorAt(i, this.tmpColor);
      }
      this.driftMesh.count = activeDriftCount;
      this.driftMesh.instanceMatrix.needsUpdate = true;
      if (this.driftMesh.instanceColor) this.driftMesh.instanceColor.needsUpdate = true;
    } else {
      this.driftMesh.count = 0;
    }

    // 3 & 4. Rain streaks + puddle/water ripples
    this.rainMesh.visible = isRain;
    this.rippleMesh.visible = isRain;
    if (isRain) {
      for (let i = 0; i < RAIN_COUNT; i += 1) {
        const p = this.rainParticles[i]!;
        p.x = (p.x + p.vx * safeDt + zone.width) % zone.width;
        p.y += p.vy * safeDt;
        p.z = (p.z + p.vz * safeDt + zone.height) % zone.height;
        if (p.y < 0) p.y = 8.5;
        this.tmpPos.set(p.x, p.y, p.z);
        this.tmpQuat.setFromEuler(this.tmpEuler.set(0.06, 0, -0.1));
        this.tmpScale.setScalar(p.scale);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.rainMesh.setMatrixAt(i, this.tmpMatrix);
      }
      this.rainMesh.count = RAIN_COUNT;
      this.rainMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < RIPPLE_COUNT; i += 1) {
        const rp = this.rippleParticles[i]!;
        rp.age += safeDt;
        if (rp.age >= rp.life) {
          rp.age %= rp.life;
          rp.x = 2 + ((i * 7.3 + elapsedSeconds * 5.1) % Math.max(4, zone.width - 4));
          rp.z = 2 + ((i * 11.7 + elapsedSeconds * 3.7) % Math.max(4, zone.height - 4));
        }
        const t = rp.age / rp.life;
        const tile = getTile(zone, Math.floor(rp.x), Math.floor(rp.z));
        const ry = tile?.ground === 'water' ? -0.07 : (tile?.elevation ?? 0) * ELEVATION_HEIGHT + 0.03;
        this.tmpPos.set(rp.x, ry, rp.z);
        this.tmpQuat.identity();
        this.tmpScale.setScalar(0.35 + t * 1.5);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.rippleMesh.setMatrixAt(i, this.tmpMatrix);
      }
      this.rippleMesh.count = RIPPLE_COUNT;
      this.rippleMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.rainMesh.count = 0;
      this.rippleMesh.count = 0;
    }

    // 5. Dusk/Night Fireflies (also active at Summer Firefly Fishing Derby)
    const isDerbyFireflies = activeFestivalId === 'firefly_derby' && !isRain;
    const showFireflies = (nightFactor >= 0.45 || isDerbyFireflies) && !isWinter && !isRain;
    this.fireflyMesh.visible = showFireflies;
    if (showFireflies) {
      const fireflyStrength = isDerbyFireflies ? Math.max(0.62, nightFactor) : nightFactor;
      for (let i = 0; i < FIREFLY_COUNT; i += 1) {
        const ff = this.fireflyParticles[i]!;
        const t = elapsedSeconds * ff.speed + ff.phase;
        const px = ff.baseX + Math.sin(t) * 0.55;
        const py = ff.baseY + Math.sin(t * 1.7 + 0.8) * 0.24;
        const pz = ff.baseZ + Math.cos(t * 0.9) * 0.55;
        const blink = Math.max(0.15, (Math.sin(t * 2.8) * 0.5 + 0.5) * fireflyStrength);
        this.tmpPos.set(px, py, pz);
        this.tmpQuat.identity();
        this.tmpScale.setScalar(blink);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.fireflyMesh.setMatrixAt(i, this.tmpMatrix);
      }
      this.fireflyMesh.count = FIREFLY_COUNT;
      this.fireflyMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.fireflyMesh.count = 0;
    }

    // 6. Daytime Ambient Micro-Fauna (disabled during Rain or Night to stay <= 6 draw calls)
    const isDayClear = !isRain && nightFactor < 0.45;

    // 6a. Butterflies (Spring/Summer sunny & breezy)
    const showButterflies = isDayClear && (season === 'spring' || season === 'summer') && this.butterflies.length > 0;
    this.butterflyMesh.visible = showButterflies;
    if (showButterflies) {
      for (let i = 0; i < this.butterflies.length; i += 1) {
        const bf = this.butterflies[i]!;
        const t = elapsedSeconds * bf.speed + bf.phase;
        const x = bf.anchorX + Math.sin(t) * bf.radius;
        const z = bf.anchorZ + Math.cos(t * 0.78) * bf.radius;
        const y = bf.anchorY + Math.sin(t * 2.6) * 0.22;
        const yaw = Math.atan2(Math.cos(t) * bf.radius, -Math.sin(t * 0.78) * bf.radius);
        const flap = 0.4 + Math.abs(Math.sin(elapsedSeconds * 13.0 + bf.phase)) * 0.75;
        this.tmpPos.set(x, y, z);
        this.tmpQuat.setFromEuler(this.tmpEuler.set(0.15, yaw, Math.sin(elapsedSeconds * 13.0 + bf.phase) * 0.35));
        this.tmpScale.set(flap, 1.0, 1.0);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.butterflyMesh.setMatrixAt(i, this.tmpMatrix);
        this.butterflyMesh.setColorAt(i, bf.color);
      }
      this.butterflyMesh.count = this.butterflies.length;
      this.butterflyMesh.instanceMatrix.needsUpdate = true;
      if (this.butterflyMesh.instanceColor) this.butterflyMesh.instanceColor.needsUpdate = true;
    } else {
      this.butterflyMesh.count = 0;
    }

    // 6b. River Dragonflies (Spring-Autumn over water)
    const showDragonflies = isDayClear && !isWinter && this.hasWaterInZone && this.dragonflies.length > 0;
    this.dragonflyMesh.visible = showDragonflies;
    if (showDragonflies) {
      for (let i = 0; i < this.dragonflies.length; i += 1) {
        const df = this.dragonflies[i]!;
        const t = elapsedSeconds * df.speed + df.phase;
        const dart = Math.sin(t) + Math.sin(t * 2.1) * 0.3;
        const x = df.anchorX + dart * df.radius * 0.65;
        const z = df.anchorZ + Math.cos(t * 1.4) * df.radius * 0.55;
        const y = df.anchorY + Math.sin(t * 3.4) * 0.1;
        const yaw = Math.atan2(Math.cos(t), -Math.sin(t * 1.4));
        this.tmpPos.set(x, y, z);
        this.tmpQuat.setFromEuler(this.tmpEuler.set(0, yaw, 0));
        this.tmpScale.setScalar(1.0);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.dragonflyMesh.setMatrixAt(i, this.tmpMatrix);
        this.dragonflyMesh.setColorAt(i, df.color);
      }
      this.dragonflyMesh.count = this.dragonflies.length;
      this.dragonflyMesh.instanceMatrix.needsUpdate = true;
      if (this.dragonflyMesh.instanceColor) this.dragonflyMesh.instanceColor.needsUpdate = true;
    } else {
      this.dragonflyMesh.count = 0;
    }

    // 6c. Shy Hopping Rabbits (Homestead, Riverbank, Quarry meadows/wood edges)
    const showRabbits = isDayClear && this.rabbits.length > 0;
    this.rabbitMesh.visible = showRabbits;
    if (showRabbits) {
      for (let i = 0; i < this.rabbits.length; i += 1) {
        const rb = this.rabbits[i]!;
        const dxP = rb.x - playerX;
        const dzP = rb.z - playerZ;
        const distP = Math.hypot(dxP, dzP);
        if (distP < 3.2 && distP > 0.05) {
          rb.fleeTimer = 1.6;
          rb.vx = (dxP / distP) * 2.6;
          rb.vz = (dzP / distP) * 2.6;
          rb.yaw = Math.atan2(rb.vx, rb.vz);
        }

        if (rb.fleeTimer > 0) {
          rb.fleeTimer = Math.max(0, rb.fleeTimer - safeDt);
          const nx = rb.x + rb.vx * safeDt;
          const nz = rb.z + rb.vz * safeDt;
          const nTile = getTile(zone, Math.floor(nx), Math.floor(nz));
          if (nTile && isWalkable(zone, Math.floor(nx), Math.floor(nz))) {
            rb.x = nx;
            rb.z = nz;
            rb.y = nTile.elevation * ELEVATION_HEIGHT;
          }
          rb.hopPhase += safeDt * 12.0;
        } else {
          rb.hopTimer -= safeDt;
          if (rb.hopTimer <= 0) {
            rb.hopTimer = 2.2 + ((i * 1.37) % 2.4);
            const homeDx = rb.homeX - rb.x;
            const homeDz = rb.homeZ - rb.z;
            const angle =
              Math.hypot(homeDx, homeDz) > 3.5
                ? Math.atan2(homeDx, homeDz)
                : Math.sin(elapsedSeconds + i * 2.1) * Math.PI;
            rb.vx = Math.sin(angle) * 0.75;
            rb.vz = Math.cos(angle) * 0.75;
            rb.yaw = angle;
            rb.hopPhase = 0.01;
          }
          if (rb.hopPhase > 0) {
            rb.hopPhase += safeDt * 6.5;
            const nx = rb.x + rb.vx * safeDt;
            const nz = rb.z + rb.vz * safeDt;
            const nTile = getTile(zone, Math.floor(nx), Math.floor(nz));
            if (nTile && isWalkable(zone, Math.floor(nx), Math.floor(nz))) {
              rb.x = nx;
              rb.z = nz;
              rb.y = nTile.elevation * ELEVATION_HEIGHT;
            }
            if (rb.hopPhase >= Math.PI) rb.hopPhase = 0;
          }
        }

        const hopArc = rb.hopPhase > 0 ? Math.abs(Math.sin(rb.hopPhase)) * (rb.fleeTimer > 0 ? 0.28 : 0.14) : 0;
        this.tmpPos.set(rb.x, rb.y + hopArc, rb.z);
        this.tmpQuat.setFromEuler(this.tmpEuler.set(0, rb.yaw, 0));
        this.tmpScale.setScalar(1.0);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.rabbitMesh.setMatrixAt(i, this.tmpMatrix);
        this.rabbitMesh.setColorAt(i, rb.color);
      }
      this.rabbitMesh.count = this.rabbits.length;
      this.rabbitMesh.instanceMatrix.needsUpdate = true;
      if (this.rabbitMesh.instanceColor) this.rabbitMesh.instanceColor.needsUpdate = true;
    } else {
      this.rabbitMesh.count = 0;
    }

    // 6d. Perched Songbirds (flutter skyward when player approaches)
    const showBirds = isDayClear && this.songbirds.length > 0;
    this.songbirdMesh.visible = showBirds;
    if (showBirds) {
      for (let i = 0; i < this.songbirds.length; i += 1) {
        const bd = this.songbirds[i]!;
        const distP = Math.hypot(bd.x - playerX, bd.z - playerZ);

        if (bd.state === 'perched' && distP < 3.0) {
          bd.state = 'flying';
          bd.flightAge = 0;
          const awayAngle = Math.atan2(bd.x - playerX, bd.z - playerZ);
          bd.flyVx = Math.sin(awayAngle) * 3.1;
          bd.flyVz = Math.cos(awayAngle) * 3.1;
          bd.flyVy = 2.6;
          bd.yaw = awayAngle;
        } else if (bd.state === 'flying') {
          bd.flightAge += safeDt;
          bd.x += bd.flyVx * safeDt;
          bd.z += bd.flyVz * safeDt;
          bd.y += bd.flyVy * safeDt;
          bd.flyVy = Math.max(0.4, bd.flyVy - 0.6 * safeDt);
          if (bd.flightAge > 2.4 && distP > 4.5) {
            bd.state = 'returning';
          }
        } else if (bd.state === 'returning') {
          const dx = bd.perchX - bd.x;
          const dy = bd.perchY - bd.y;
          const dz = bd.perchZ - bd.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist < 0.25) {
            bd.x = bd.perchX;
            bd.y = bd.perchY;
            bd.z = bd.perchZ;
            bd.state = 'perched';
          } else {
            const step = Math.min(dist, 2.8 * safeDt);
            bd.x += (dx / dist) * step;
            bd.y += (dy / dist) * step;
            bd.z += (dz / dist) * step;
            bd.yaw = Math.atan2(dx, dz);
          }
        }

        const hopBob = bd.state === 'perched'
          ? Math.max(0, Math.sin(elapsedSeconds * 3.2 + bd.phase)) * 0.04
          : Math.sin(elapsedSeconds * 16.0 + bd.phase) * 0.08;
        this.tmpPos.set(bd.x, bd.y + hopBob, bd.z);
        this.tmpQuat.setFromEuler(this.tmpEuler.set(0, bd.yaw, 0));
        this.tmpScale.setScalar(1.0);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.songbirdMesh.setMatrixAt(i, this.tmpMatrix);
        this.songbirdMesh.setColorAt(i, bd.color);
      }
      this.songbirdMesh.count = this.songbirds.length;
      this.songbirdMesh.instanceMatrix.needsUpdate = true;
      if (this.songbirdMesh.instanceColor) this.songbirdMesh.instanceColor.needsUpdate = true;
    } else {
      this.songbirdMesh.count = 0;
    }
  }

  dispose(): void {
    for (const geom of this.geometries) {
      geom.dispose();
    }
    for (const mat of this.materials) {
      mat.dispose();
    }
  }

  private hideAllMeshes(): void {
    this.smokeMesh.visible = false;
    this.driftMesh.visible = false;
    this.rainMesh.visible = false;
    this.rippleMesh.visible = false;
    this.fireflyMesh.visible = false;
    this.butterflyMesh.visible = false;
    this.dragonflyMesh.visible = false;
    this.rabbitMesh.visible = false;
    this.songbirdMesh.visible = false;
  }

  private configureForZone(zone: ZoneState): void {
    this.activeZoneKey = zone.id;
    const rng = createRng(hashSeed(zone.id.charCodeAt(0), zone.width, zone.height, 0x4641554e));

    const waterTiles: Array<{ x: number; z: number }> = [];
    const grassTiles: Array<{ x: number; y: number; z: number }> = [];
    for (let y = 2; y < zone.height - 2; y += 1) {
      for (let x = 2; x < zone.width - 2; x += 1) {
        const tile = getTile(zone, x, y);
        if (!tile) continue;
        if (tile.ground === 'water') {
          waterTiles.push({ x: x + 0.5, z: y + 0.5 });
        } else if (tile.ground === 'grass' && isWalkable(zone, x, y)) {
          grassTiles.push({ x: x + 0.5, y: tile.elevation * ELEVATION_HEIGHT, z: y + 0.5 });
        }
      }
    }
    this.hasWaterInZone = waterTiles.length > 0 || zone.id === 'square';

    // Reposition fireflies over active zone water/meadows
    for (let i = 0; i < this.fireflyParticles.length; i += 1) {
      const ff = this.fireflyParticles[i]!;
      const pool = i < 14 && waterTiles.length > 0 ? waterTiles : grassTiles;
      if (pool.length > 0) {
        const spot = rng.pick(pool);
        ff.baseX = spot.x + (rng.next() - 0.5) * 1.4;
        ff.baseZ = spot.z + (rng.next() - 0.5) * 1.4;
        ff.baseY = 0.45 + rng.next() * 1.1;
      }
    }

    // Butterflies
    this.butterflies.length = 0;
    const butterflyPalette = [PALETTE.blossomPink, PALETTE.sunflowerGold, PALETTE.creamPlaster, PALETTE.waterShallow];
    for (let i = 0; i < BUTTERFLY_COUNT && grassTiles.length > 0; i += 1) {
      const spot = rng.pick(grassTiles);
      this.butterflies.push({
        anchorX: spot.x,
        anchorY: spot.y + 0.72 + rng.next() * 0.45,
        anchorZ: spot.z,
        phase: rng.next() * Math.PI * 2,
        speed: 0.9 + rng.next() * 0.8,
        radius: 0.8 + rng.next() * 1.2,
        color: new THREE.Color(butterflyPalette[i % butterflyPalette.length]!),
      });
    }

    // Dragonflies over water (or fountain in Square)
    this.dragonflies.length = 0;
    const dfSpots =
      waterTiles.length > 0
        ? waterTiles
        : zone.id === 'square'
          ? [{ x: 16.0, z: 14.0 }]
          : [];
    const dragonflyPalette = [PALETTE.waterShallow, PALETTE.iceBlue, PALETTE.fireflyGlow];
    for (let i = 0; i < DRAGONFLY_COUNT && dfSpots.length > 0; i += 1) {
      const spot = rng.pick(dfSpots);
      this.dragonflies.push({
        anchorX: spot.x,
        anchorY: zone.id === 'square' ? 0.72 : 0.28 + rng.next() * 0.25,
        anchorZ: spot.z,
        phase: rng.next() * Math.PI * 2,
        speed: 1.55 + rng.next() * 1.1,
        radius: zone.id === 'square' ? 0.95 : 1.1 + rng.next() * 1.2,
        color: new THREE.Color(dragonflyPalette[i % dragonflyPalette.length]!),
      });
    }

    // Shy Hopping Rabbits (meadow/woods zones only)
    this.rabbits.length = 0;
    if (zone.id === 'homestead' || zone.id === 'riverbank' || zone.id === 'quarry') {
      const edgeGrass = grassTiles.filter(
        (g) => g.x <= 12 || g.x >= zone.width - 10 || g.z >= zone.height - 9,
      );
      const pool = edgeGrass.length > 0 ? edgeGrass : grassTiles;
      const coats = [PALETTE.warmCedar, PALETTE.creamPlaster, '#a68262', PALETTE.sand];
      for (let i = 0; i < RABBIT_COUNT && pool.length > 0; i += 1) {
        const spot = rng.pick(pool);
        this.rabbits.push({
          homeX: spot.x,
          homeZ: spot.z,
          x: spot.x,
          y: spot.y,
          z: spot.z,
          vx: 0,
          vz: 0,
          yaw: rng.next() * Math.PI * 2,
          hopTimer: 1.2 + rng.next() * 2.0,
          hopPhase: 0,
          fleeTimer: 0,
          color: new THREE.Color(coats[i % coats.length]!),
        });
      }
    }

    // Perched Songbirds (fences, roofs, lantern posts, or stone edges)
    this.songbirds.length = 0;
    const perches: Array<{ x: number; y: number; z: number }> = [];
    for (let y = 0; y < zone.height; y += 1) {
      for (let x = 0; x < zone.width; x += 1) {
        const tile = getTile(zone, x, y);
        if (tile?.placeable?.id === 'fence') {
          perches.push({ x: x + 0.5, y: tile.elevation * ELEVATION_HEIGHT + 0.9, z: y + 0.5 });
        }
      }
    }
    for (const prop of zone.props) {
      if (prop.kind === 'lantern_post') {
        const elevY = (getTile(zone, prop.x, prop.y)?.elevation ?? 0) * ELEVATION_HEIGHT;
        perches.push({ x: prop.x + 0.75, y: elevY + 1.46, z: prop.y + 0.5 });
      } else if (prop.kind === 'farmhouse' || prop.kind === 'mina_store' || prop.kind === 'villager_cottage') {
        perches.push({ x: prop.x + prop.width * 0.5, y: 2.35, z: prop.y + prop.height - 0.1 });
      } else if (prop.kind === 'signpost' || prop.kind === 'bulletin_board') {
        perches.push({ x: prop.x + 0.5, y: 1.65, z: prop.y + 0.5 });
      } else if (prop.kind === 'glimmer_shrine') {
        perches.push({ x: prop.x + 0.45, y: ELEVATION_HEIGHT + 1.8, z: prop.y + 0.45 });
      }
    }
    const birdColors = [PALETTE.waterMid, PALETTE.autumnOchre, PALETTE.mapleCrimson, PALETTE.sunflowerGold];
    for (let i = 0; i < SONGBIRD_COUNT && perches.length > 0; i += 1) {
      const p = perches[(i * 3) % perches.length]!;
      this.songbirds.push({
        perchX: p.x,
        perchY: p.y,
        perchZ: p.z,
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: rng.next() * Math.PI * 2,
        state: 'perched',
        flightAge: 0,
        flyVx: 0,
        flyVy: 0,
        flyVz: 0,
        phase: rng.next() * Math.PI * 2,
        color: new THREE.Color(birdColors[i % birdColors.length]!),
      });
    }
  }
}

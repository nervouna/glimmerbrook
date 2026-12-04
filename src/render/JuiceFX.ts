import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import { samplePlayerGroundY } from '../game/collision';
import type { SimEvent } from '../sim/events';
import { createRng, hashSeed } from '../sim/rng';
import type { Quality, WorldState } from '../sim/state';
import type { CameraRig } from './CameraRig';
import type { SharedLightingUniforms } from './LightingController';
import { PixelToonMaterial } from './PixelToonMaterial';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE, assignRenderLayers } from './layers';

export const HIT_STOP_DURATION_SEC = 0.035;

const MAX_PARTICLES = 160;
const MAX_SPARKLES = 48;
const MAX_DROPS = 36;

interface BurstParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  floorY: number;
  gravity: number;
  age: number;
  life: number;
  size: number;
  rotSpeed: number;
  color: THREE.Color;
}

export interface ActiveDrop {
  readonly itemId: string;
  readonly quality: Quality;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  floorY: number;
  age: number;
  bounces: number;
  magnetized: boolean;
  color: THREE.Color;
}

export interface JuiceHandleOptions {
  cameraRig?: CameraRig;
  onPickupCollected?: (drop: { itemId: string; quality: Quality }) => void;
}

function resolveDropColor(itemId: string): string {
  switch (itemId) {
    case 'turnip':
      return PALETTE.creamPlaster;
    case 'potato':
    case 'wood':
    case 'hardwood':
      return PALETTE.warmCedar;
    case 'tulip':
      return PALETTE.blossomPink;
    case 'strawberry':
    case 'cranberry':
    case 'sweet_yam':
      return PALETTE.mapleCrimson;
    case 'sunburst_melon':
    case 'sweet_corn':
    case 'golden_wheat':
    case 'gold_ore':
    case 'gold_bar':
      return PALETTE.sunflowerGold;
    case 'blueberry':
      return PALETTE.waterMid;
    case 'golden_pumpkin':
      return PALETTE.hearthOrange;
    case 'copper_ore':
    case 'copper_bar':
      return PALETTE.autumnOchre;
    case 'frost_radish':
    case 'snowdrop_herb':
      return PALETTE.iceBlue;
    case 'starlight_root':
      return PALETTE.fireflyGlow;
    case 'stone':
      return PALETTE.stone;
    case 'coal':
      return PALETTE.darkStone;
    case 'wild_daffodil':
      return PALETTE.sunflowerGold;
    case 'spring_berry':
      return PALETTE.blossomPink;
    case 'sweet_mint':
      return PALETTE.springGrassLight;
    case 'sun_berry':
      return PALETTE.warmLantern;
    case 'chanterelle':
      return PALETTE.autumnOchre;
    case 'wild_chestnut':
      return PALETTE.warmCedar;
    case 'frost_truffle':
      return PALETTE.snowHighlight;
    case 'winter_holly':
      return PALETTE.mapleCrimson;
    case 'brook_minnow':
      return PALETTE.waterShallow;
    case 'silver_carp':
      return PALETTE.stone;
    case 'rainbow_trout':
      return PALETTE.blossomPink;
    case 'sun_perch':
      return PALETTE.sunflowerGold;
    case 'autumn_salmon':
      return PALETTE.mapleCrimson;
    case 'moonlit_catfish':
      return PALETTE.duskViolet;
    case 'raindrop_koi':
      return PALETTE.roofTerracotta;
    case 'glimmer_sturgeon':
      return PALETTE.fireflyGlow;
    case 'egg':
    case 'artisan_flour':
    case 'artisan_mayo':
      return PALETTE.creamPlaster;
    case 'golden_egg':
    case 'golden_mayo':
    case 'honey_bun':
      return PALETTE.sunflowerGold;
    case 'hay':
      return PALETTE.goldenGrass;
    case 'strawberry_jam':
    case 'berry_tart':
      return PALETTE.mapleCrimson;
    case 'starlight_jam':
      return PALETTE.fireflyGlow;
    case 'artisan_jam':
    case 'artisan_pickles':
      return PALETTE.blossomPink;
    case 'rich_compost':
      return PALETTE.dryTilled;
    case 'sprinkler_glimmer':
      return PALETTE.waterShallow;
    case 'auto_collector':
      return PALETTE.warmCedar;
    case 'winter_brazier':
      return PALETTE.hearthOrange;
    case 'firefly_jar':
      return '#ffd978';
    case 'blossom_swallowtail':
      return PALETTE.blossomPink;
    case 'river_damselfly':
      return PALETTE.waterShallow;
    case 'meadow_ladybug':
      return PALETTE.mapleCrimson;
    case 'sunburst_cicada':
      return PALETTE.sunflowerGold;
    case 'amber_beetle':
      return PALETTE.warmLantern;
    case 'raindrop_snail':
      return PALETTE.iceBlue;
    case 'mooncap_mushroom':
      return PALETTE.iceBlue;
    case 'star_dew_herb':
      return PALETTE.fireflyGlow;
    case 'old_brass_coin':
      return PALETTE.sunflowerGold;
    case 'painted_glaze_shard':
      return PALETTE.roofTerracotta;
    case 'sea_tumbled_glass':
      return PALETTE.waterShallow;
    case 'pine_resin_amber':
      return PALETTE.autumnOchre;
    case 'fossilized_fern':
      return PALETTE.springGrassMid;
    case 'sun_bleached_shell':
      return PALETTE.creamPlaster;
    case 'millstone_fragment':
      return PALETTE.stone;
    case 'starlight_prism':
      return PALETTE.fireflyGlow;
    case 'dusk_firefly':
      return PALETTE.fireflyGlow;
    case 'moonlit_moth':
      return PALETTE.snowHighlight;
    default:
      return itemId.startsWith('seed_') ? PALETTE.sand : PALETTE.springGrassLight;
  }
}

export class JuiceFX {
  readonly group = new THREE.Group();

  private readonly particles: BurstParticle[] = [];
  private readonly sparkles: BurstParticle[] = [];
  private readonly drops: ActiveDrop[] = [];
  private readonly dropCallbacks: Array<((drop: { itemId: string; quality: Quality }) => void) | undefined> = [];

  private readonly particleGeom: THREE.BoxGeometry;
  private readonly particleMat: THREE.MeshBasicMaterial;
  private readonly particleMesh: THREE.InstancedMesh;

  private readonly sparkleGeom: THREE.BoxGeometry;
  private readonly sparkleMat: THREE.MeshBasicMaterial;
  private readonly sparkleMesh: THREE.InstancedMesh;

  private readonly dropGeom: THREE.BoxGeometry;
  private readonly dropMat: THREE.Material;
  private readonly dropMesh: THREE.InstancedMesh;

  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color(0xffffff);

  private hitStopRemaining = 0;
  private eventSeq = 0;

  constructor(sharedUniforms?: SharedLightingUniforms) {
    this.particleGeom = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    this.particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(this.particleGeom, this.particleMat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.visible = false;
    this.particleMesh.count = 0;
    assignRenderLayers(this.particleMesh, [LAYER_FX]);

    this.sparkleGeom = new THREE.BoxGeometry(0.095, 0.095, 0.095);
    this.sparkleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    this.sparkleMesh = new THREE.InstancedMesh(this.sparkleGeom, this.sparkleMat, MAX_SPARKLES);
    this.sparkleMesh.frustumCulled = false;
    this.sparkleMesh.visible = false;
    this.sparkleMesh.count = 0;
    assignRenderLayers(this.sparkleMesh, [LAYER_FX, LAYER_EMISSIVE]);

    this.dropGeom = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    this.dropMat = sharedUniforms
      ? new PixelToonMaterial({
          sharedUniforms,
          outlineObjectId: 250,
          instanceIdStride: 1,
        })
      : new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.dropMesh = new THREE.InstancedMesh(this.dropGeom, this.dropMat, MAX_DROPS);
    this.dropMesh.frustumCulled = false;
    this.dropMesh.castShadow = true;
    this.dropMesh.receiveShadow = true;
    this.dropMesh.visible = false;
    this.dropMesh.count = 0;
    assignRenderLayers(this.dropMesh, sharedUniforms ? [LAYER_OPAQUE, LAYER_OUTLINE] : [LAYER_OPAQUE]);

    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      this.particleMesh.setColorAt(i, this.tmpColor);
    }
    for (let i = 0; i < MAX_SPARKLES; i += 1) {
      this.sparkleMesh.setColorAt(i, this.tmpColor);
    }
    for (let i = 0; i < MAX_DROPS; i += 1) {
      this.dropMesh.setColorAt(i, this.tmpColor);
    }

    this.group.add(this.particleMesh, this.sparkleMesh, this.dropMesh);
  }

  isHitStopActive(): boolean {
    return this.hitStopRemaining > 0;
  }

  getActiveParticleCount(): number {
    return this.particles.length + this.sparkles.length;
  }

  getActiveDropCount(): number {
    return this.drops.length;
  }

  handleSimEvents(
    events: readonly SimEvent[],
    world: WorldState,
    options: JuiceHandleOptions = {},
  ): void {
    const zone = world.zones[world.activeZone] ?? world.zones.homestead;
    const playerX = world.player.subX ?? world.player.x + 0.5;
    const playerZ = world.player.subY ?? world.player.y + 0.5;

    for (const ev of events) {
      this.eventSeq += 1;

      if (ev.type === 'TILE_TILLED' || ev.type === 'TILE_UNTILLED') {
        const wx = ev.x + 0.5;
        const wz = ev.y + 0.5;
        const wy = samplePlayerGroundY(zone, wx, wz);
        this.spawnBurst(
          this.particles,
          MAX_PARTICLES,
          wx,
          wy + 0.1,
          wz,
          8,
          [PALETTE.dryTilled, PALETTE.wetTilled, PALETTE.sand],
          1.9,
          3.1,
          13.5,
          0.42,
          0.95,
        );
        this.hitStopRemaining = Math.max(this.hitStopRemaining, HIT_STOP_DURATION_SEC);
        options.cameraRig?.triggerShake(wx - playerX, wz - playerZ, 0.04, 0.09);
      } else if (ev.type === 'TILE_FERTILIZED') {
        const wx = ev.x + 0.5;
        const wz = ev.y + 0.5;
        const wy = samplePlayerGroundY(zone, wx, wz);
        this.spawnBurst(
          this.particles,
          MAX_PARTICLES,
          wx,
          wy + 0.14,
          wz,
          7,
          [PALETTE.dryTilled, PALETTE.autumnOchre, PALETTE.warmCedar],
          1.7,
          2.6,
          12.0,
          0.42,
          0.85,
        );
        this.spawnBurst(
          this.sparkles,
          MAX_SPARKLES,
          wx,
          wy + 0.25,
          wz,
          9,
          [PALETTE.sunflowerGold, PALETTE.fireflyGlow, PALETTE.warmLantern],
          1.8,
          2.9,
          4.0,
          0.56,
          0.95,
        );
      } else if (ev.type === 'CROP_WATERED') {
        const wx = ev.x + 0.5;
        const wz = ev.y + 0.5;
        const wy = samplePlayerGroundY(zone, wx, wz);
        this.spawnBurst(
          this.particles,
          MAX_PARTICLES,
          wx,
          wy + 0.14,
          wz,
          10,
          [PALETTE.waterShallow, PALETTE.waterFoam, PALETTE.waterMid],
          2.2,
          3.4,
          14.5,
          0.38,
          0.75,
        );
      } else if (ev.type === 'TREE_HIT') {
        const wx = ev.x + 0.5;
        const wz = ev.y + 0.5;
        const wy = samplePlayerGroundY(zone, wx, wz);
        this.spawnBurst(
          this.particles,
          MAX_PARTICLES,
          wx,
          wy + 0.65,
          wz,
          8,
          [PALETTE.warmCedar, PALETTE.warmBark, PALETTE.sand],
          2.6,
          3.2,
          14.0,
          0.45,
          1.0,
        );
        this.hitStopRemaining = Math.max(this.hitStopRemaining, HIT_STOP_DURATION_SEC);
        options.cameraRig?.triggerShake(wx - playerX, wz - playerZ, 0.065, 0.11);
      } else if (ev.type === 'TREE_FELL') {
        const wx = ev.x + 0.5;
        const wz = ev.y + 0.5;
        const wy = samplePlayerGroundY(zone, wx, wz);
        this.spawnBurst(
          this.particles,
          MAX_PARTICLES,
          wx,
          wy + 0.75,
          wz,
          18,
          [PALETTE.warmCedar, PALETTE.warmBark, PALETTE.springGrassMid, PALETTE.springGrassLight],
          3.4,
          4.2,
          13.0,
          0.62,
          1.2,
        );
        this.hitStopRemaining = Math.max(this.hitStopRemaining, HIT_STOP_DURATION_SEC);
        options.cameraRig?.triggerShake(wx - playerX, wz - playerZ, 0.115, 0.16);
      } else if (ev.type === 'ROCK_MINED') {
        const wx = ev.x + 0.5;
        const wz = ev.y + 0.5;
        const wy = samplePlayerGroundY(zone, wx, wz);
        const stoneColors = [PALETTE.stone, PALETTE.darkStone];
        this.spawnBurst(
          this.particles,
          MAX_PARTICLES,
          wx,
          wy + 0.25,
          wz,
          10,
          stoneColors,
          2.6,
          3.6,
          15.0,
          0.45,
          1.0,
        );
        const sparkColors =
          ev.kind === 'glimmer_crystal_ore'
            ? [PALETTE.fireflyGlow, PALETTE.waterShallow, PALETTE.sunflowerGold]
            : ev.kind === 'geode_node'
              ? [PALETTE.waterShallow, PALETTE.duskViolet, PALETTE.snowHighlight]
              : ev.kind === 'gold_ore'
                ? [PALETTE.sunflowerGold, PALETTE.fireflyGlow, PALETTE.creamPlaster]
                : ev.kind === 'copper_ore'
                  ? [PALETTE.hearthOrange, PALETTE.warmLantern, PALETTE.creamPlaster]
                  : [PALETTE.creamPlaster, PALETTE.warmLantern];
        this.spawnBurst(
          this.sparkles,
          MAX_SPARKLES,
          wx,
          wy + 0.35,
          wz,
          8,
          sparkColors,
          3.2,
          3.8,
          8.0,
          0.4,
          0.95,
        );
        this.hitStopRemaining = Math.max(this.hitStopRemaining, HIT_STOP_DURATION_SEC);
        options.cameraRig?.triggerShake(wx - playerX, wz - playerZ, 0.09, 0.13);
      } else if (ev.type === 'CAVERN_LADDER_FOUND') {
        const wx = ev.x + 0.5;
        const wz = ev.y + 0.5;
        const wy = samplePlayerGroundY(zone, wx, wz);
        this.spawnBurst(
          this.sparkles,
          MAX_SPARKLES,
          wx,
          wy + 0.4,
          wz,
          14,
          [PALETTE.warmLantern, PALETTE.sunflowerGold, PALETTE.waterShallow],
          2.6,
          3.4,
          7.0,
          0.55,
          1.1,
        );
      } else if (ev.type === 'DIG_SPOT_FOUND') {
        const wx = ev.x + 0.5;
        const wz = ev.y + 0.5;
        const wy = samplePlayerGroundY(zone, wx, wz);
        this.spawnBurst(
          this.particles,
          MAX_PARTICLES,
          wx,
          wy + 0.14,
          wz,
          9,
          ev.kind === 'driftwood'
            ? [PALETTE.warmCedar, PALETTE.sand, PALETTE.waterShallow]
            : [PALETTE.dryTilled, PALETTE.wetTilled, PALETTE.sand],
          2.0,
          3.1,
          13.0,
          0.42,
          0.9,
        );
        this.spawnBurst(
          this.sparkles,
          MAX_SPARKLES,
          wx,
          wy + 0.28,
          wz,
          10,
          [PALETTE.sunflowerGold, PALETTE.fireflyGlow, PALETTE.creamPlaster],
          2.1,
          3.2,
          5.5,
          0.52,
          0.95,
        );
      } else if (ev.type === 'WEED_CLEARED') {
        const wx = ev.x + 0.5;
        const wz = ev.y + 0.5;
        const wy = samplePlayerGroundY(zone, wx, wz);
        this.spawnBurst(
          this.particles,
          MAX_PARTICLES,
          wx,
          wy + 0.2,
          wz,
          9,
          [PALETTE.springGrassLight, PALETTE.springGrassMid, PALETTE.springLeafDark],
          2.0,
          2.8,
          10.0,
          0.44,
          0.85,
        );
      } else if (ev.type === 'CROP_HARVESTED' && ev.quality === 1) {
        const wx = ev.x + 0.5;
        const wz = ev.y + 0.5;
        const wy = samplePlayerGroundY(zone, wx, wz);
        this.spawnBurst(
          this.sparkles,
          MAX_SPARKLES,
          wx,
          wy + 0.45,
          wz,
          14,
          [PALETTE.sunflowerGold, PALETTE.fireflyGlow, PALETTE.snowHighlight],
          2.1,
          3.6,
          3.5,
          0.65,
          1.1,
        );
      } else if (ev.type === 'CRITTER_CAUGHT') {
        const wx = ev.x + 0.5;
        const wz = ev.y + 0.5;
        const wy = samplePlayerGroundY(zone, wx, wz);
        this.spawnBurst(
          this.sparkles,
          MAX_SPARKLES,
          wx,
          wy + 0.48,
          wz,
          ev.quality === 1 ? 14 : 9,
          ev.quality === 1
            ? [PALETTE.sunflowerGold, PALETTE.fireflyGlow, PALETTE.snowHighlight]
            : [PALETTE.fireflyGlow, PALETTE.blossomLight, PALETTE.waterShallow],
          1.8,
          3.1,
          3.2,
          0.55,
          1.0,
        );
      } else if (ev.type === 'FISH_BOBBER_LANDED') {
        const wx = ev.x;
        const wz = ev.y;
        this.spawnBurst(
          this.particles,
          MAX_PARTICLES,
          wx,
          0.02,
          wz,
          9,
          [PALETTE.waterFoam, PALETTE.waterShallow],
          1.8,
          2.8,
          14.0,
          0.36,
          0.75,
        );
      } else if (ev.type === 'FISH_BITE_ALERT') {
        this.spawnBurst(
          this.sparkles,
          MAX_SPARKLES,
          playerX,
          1.25,
          playerZ,
          6,
          [PALETTE.warmLantern, PALETTE.creamPlaster],
          1.6,
          2.6,
          4.5,
          0.38,
          0.85,
        );
      } else if (ev.type === 'FISH_HOOKED') {
        this.hitStopRemaining = Math.max(this.hitStopRemaining, HIT_STOP_DURATION_SEC);
        options.cameraRig?.triggerShake(0.08, 0.08, 0.06, 0.11);
      } else if (ev.type === 'FISH_CAUGHT' && ev.quality === 1) {
        this.spawnBurst(
          this.sparkles,
          MAX_SPARKLES,
          playerX,
          0.85,
          playerZ,
          16,
          [PALETTE.sunflowerGold, PALETTE.fireflyGlow, PALETTE.snowHighlight],
          2.2,
          3.8,
          3.4,
          0.7,
          1.15,
        );
      } else if (ev.type === 'NPC_GIFTED') {
        const npc = world.npcs[ev.npcId as keyof WorldState['npcs']];
        const wx = npc && npc.zone === world.activeZone ? npc.x + 0.5 : playerX;
        const wz = npc && npc.zone === world.activeZone ? npc.y + 0.5 : playerZ;
        const wy = samplePlayerGroundY(zone, wx, wz);
        const colors =
          ev.reaction === 'love'
            ? [PALETTE.blossomPink, PALETTE.blossomLight, PALETTE.warmLantern]
            : ev.reaction === 'like'
              ? [PALETTE.blossomPink, PALETTE.blossomLight]
              : [PALETTE.creamPlaster, PALETTE.blossomLight];
        const count = ev.reaction === 'love' ? 14 : ev.reaction === 'like' ? 9 : 5;
        this.spawnBurst(
          this.sparkles,
          MAX_SPARKLES,
          wx,
          wy + 1.15,
          wz,
          count,
          colors,
          0.95,
          1.35,
          -0.65,
          1.1,
          ev.reaction === 'love' ? 1.25 : 1.0,
        );
      } else if (ev.type === 'MACHINE_DONE') {
        const wx = ev.x + 0.5;
        const wz = ev.y + 0.5;
        const wy = samplePlayerGroundY(zone, wx, wz);
        this.spawnBurst(
          this.sparkles,
          MAX_SPARKLES,
          wx,
          wy + 0.85,
          wz,
          10,
          [PALETTE.warmLantern, PALETTE.sunflowerGold, PALETTE.creamPlaster],
          2.0,
          3.1,
          4.2,
          0.55,
          1.0,
        );
      } else if (ev.type === 'DUSK_COMPANIONSHIP_COMPLETED') {
        const npc = world.npcs[ev.npcId];
        const wx = npc && npc.zone === world.activeZone ? npc.x + 0.5 : playerX;
        const wz = npc && npc.zone === world.activeZone ? npc.y + 0.5 : playerZ;
        const wy = samplePlayerGroundY(zone, wx, wz);
        this.spawnBurst(
          this.sparkles,
          MAX_SPARKLES,
          wx,
          wy + 1.1,
          wz,
          16,
          [PALETTE.warmLantern, PALETTE.sunflowerGold, PALETTE.fireflyGlow, PALETTE.blossomLight],
          1.15,
          1.45,
          -0.85,
          1.2,
          1.2,
        );
      } else if (ev.type === 'SKETCH_COMMISSION_COMPLETED') {
        const wy = samplePlayerGroundY(zone, playerX, playerZ);
        this.spawnBurst(
          this.sparkles,
          MAX_SPARKLES,
          playerX,
          wy + 0.95,
          playerZ,
          8 + ev.stars * 4,
          [PALETTE.sunflowerGold, PALETTE.fireflyGlow, PALETTE.warmLantern, PALETTE.blossomPink],
          1.6,
          2.2,
          1.4,
          1.0,
          1.15,
        );
      } else if (ev.type === 'ITEM_DROPPED') {
        const wx = ev.x + 0.5;
        const wz = ev.y + 0.5;
        const wy = samplePlayerGroundY(zone, wx, wz);
        const visualDrops = Math.min(3, Math.max(1, ev.count));
        const rng = createRng(hashSeed(ev.x, ev.y, this.eventSeq, 0x44524f50));
        for (let i = 0; i < visualDrops; i += 1) {
          if (this.drops.length >= MAX_DROPS) {
            this.drops.shift();
            this.dropCallbacks.shift();
          }
          const angle = rng.next() * Math.PI * 2;
          const speed = 1.2 + rng.next() * 1.1;
          this.drops.push({
            itemId: ev.itemId,
            quality: ev.quality,
            x: wx,
            y: wy + 0.3,
            z: wz,
            vx: Math.cos(angle) * speed,
            vy: 3.1 + rng.next() * 0.9,
            vz: Math.sin(angle) * speed,
            floorY: wy + 0.14,
            age: 0,
            bounces: 0,
            magnetized: false,
            color: new THREE.Color(resolveDropColor(ev.itemId)),
          });
          this.dropCallbacks.push(i === 0 ? options.onPickupCollected : undefined);
        }
      }
    }

    this.syncInstancedBuffers();
  }

  spawnFatigueSweat(worldX: number, groundY: number, worldZ: number): void {
    this.eventSeq += 1;
    this.spawnBurst(
      this.particles,
      MAX_PARTICLES,
      worldX,
      groundY + 1.08,
      worldZ,
      6,
      [PALETTE.waterShallow, PALETTE.iceBlue, PALETTE.snowHighlight],
      1.35,
      2.35,
      8.5,
      0.52,
      0.85,
    );
    this.syncInstancedBuffers();
  }

  clear(): void {
    this.particles.length = 0;
    this.sparkles.length = 0;
    this.drops.length = 0;
    this.dropCallbacks.length = 0;
    this.hitStopRemaining = 0;
    this.syncInstancedBuffers();
  }

  update(dt: number, playerX: number, playerY: number, playerZ: number): void {
    const safeDt = Math.max(0, dt);
    if (this.hitStopRemaining > 0) {
      this.hitStopRemaining = Math.max(0, this.hitStopRemaining - safeDt);
      return;
    }

    this.stepBurstList(this.particles, safeDt);
    this.stepBurstList(this.sparkles, safeDt);

    const targetY = playerY + 0.55;
    for (let i = this.drops.length - 1; i >= 0; i -= 1) {
      const d = this.drops[i]!;
      d.age += safeDt;

      if (!d.magnetized) {
        d.vy -= 16.0 * safeDt;
        d.x += d.vx * safeDt;
        d.y += d.vy * safeDt;
        d.z += d.vz * safeDt;

        if (d.y <= d.floorY) {
          d.y = d.floorY;
          if (d.bounces === 0) {
            d.vy = Math.abs(d.vy) * 0.42;
            d.vx *= 0.55;
            d.vz *= 0.55;
            d.bounces = 1;
          } else {
            d.vy = 0;
          }
        }

        if (d.age >= 0.36) {
          d.magnetized = true;
        }
      } else {
        const dx = playerX - d.x;
        const dy = targetY - d.y;
        const dz = playerZ - d.z;
        const dist = Math.hypot(dx, dy, dz);
        const pullSpeed = Math.min(18, 6.5 + (d.age - 0.36) * 24);
        const step = pullSpeed * safeDt;

        if (dist <= Math.max(0.24, step) || d.age >= 1.1) {
          const cb = this.dropCallbacks[i];
          this.drops.splice(i, 1);
          this.dropCallbacks.splice(i, 1);
          cb?.({ itemId: d.itemId, quality: d.quality });
          continue;
        }

        d.x += (dx / dist) * step;
        d.y += (dy / dist) * step;
        d.z += (dz / dist) * step;
      }
    }

    this.syncInstancedBuffers();
  }

  dispose(): void {
    this.particleMesh.dispose();
    this.sparkleMesh.dispose();
    this.dropMesh.dispose();
    this.particleGeom.dispose();
    this.sparkleGeom.dispose();
    this.dropGeom.dispose();
    this.particleMat.dispose();
    this.sparkleMat.dispose();
    this.dropMat.dispose();
  }

  private spawnBurst(
    list: BurstParticle[],
    maxLen: number,
    wx: number,
    wy: number,
    wz: number,
    count: number,
    paletteHexes: readonly string[],
    horizSpeed: number,
    vertSpeed: number,
    gravity: number,
    life: number,
    sizeScale: number,
  ): void {
    const rng = createRng(hashSeed(Math.round(wx * 16), Math.round(wz * 16), this.eventSeq));
    for (let i = 0; i < count; i += 1) {
      if (list.length >= maxLen) {
        list.shift();
      }
      const angle = rng.next() * Math.PI * 2;
      const speed = horizSpeed * (0.45 + rng.next() * 0.75);
      const colorHex = paletteHexes[i % paletteHexes.length] ?? PALETTE.creamPlaster;
      list.push({
        x: wx + (rng.next() - 0.5) * 0.16,
        y: wy,
        z: wz + (rng.next() - 0.5) * 0.16,
        vx: Math.cos(angle) * speed,
        vy: vertSpeed * (0.65 + rng.next() * 0.55),
        vz: Math.sin(angle) * speed,
        floorY: wy - 0.08,
        gravity,
        age: 0,
        life: life * (0.8 + rng.next() * 0.4),
        size: sizeScale * (0.75 + rng.next() * 0.5),
        rotSpeed: (rng.next() - 0.5) * 10,
        color: new THREE.Color(colorHex),
      });
    }
  }

  private stepBurstList(list: BurstParticle[], dt: number): void {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        list.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < p.floorY) {
        p.y = p.floorY;
        p.vy = Math.abs(p.vy) * 0.25;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
    }
  }

  private syncInstancedBuffers(): void {
    this.syncParticleMesh(this.particleMesh, this.particles);
    this.syncParticleMesh(this.sparkleMesh, this.sparkles);

    if (this.drops.length === 0) {
      this.dropMesh.visible = false;
      this.dropMesh.count = 0;
      return;
    }

    for (let i = 0; i < this.drops.length; i += 1) {
      const d = this.drops[i]!;
      this.tmpPos.set(d.x, d.y, d.z);
      this.tmpQuat.setFromEuler(this.tmpEuler.set(0, d.age * 5.0, 0));
      const starBoost = d.quality === 1 ? 1.15 : 1.0;
      this.tmpScale.setScalar(starBoost);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.dropMesh.setMatrixAt(i, this.tmpMatrix);
      this.dropMesh.setColorAt(i, d.color);
    }
    this.dropMesh.count = this.drops.length;
    this.dropMesh.visible = true;
    this.dropMesh.instanceMatrix.needsUpdate = true;
    if (this.dropMesh.instanceColor) {
      this.dropMesh.instanceColor.needsUpdate = true;
    }
  }

  private syncParticleMesh(mesh: THREE.InstancedMesh, list: readonly BurstParticle[]): void {
    if (list.length === 0) {
      mesh.visible = false;
      mesh.count = 0;
      return;
    }
    for (let i = 0; i < list.length; i += 1) {
      const p = list[i]!;
      const t = p.age / p.life;
      const scale = Math.max(0.01, p.size * (1 - t * t));
      this.tmpPos.set(p.x, p.y, p.z);
      this.tmpQuat.setFromEuler(
        this.tmpEuler.set(p.age * p.rotSpeed, p.age * p.rotSpeed * 0.7, 0),
      );
      this.tmpScale.setScalar(scale);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      mesh.setMatrixAt(i, this.tmpMatrix);
      mesh.setColorAt(i, p.color);
    }
    mesh.count = list.length;
    mesh.visible = true;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }
}

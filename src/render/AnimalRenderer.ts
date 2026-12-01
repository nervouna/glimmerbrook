import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import {
  COOP_MEADOW_BOUNDS,
  COOP_NEST_BOX_TILE,
  COOP_TROUGH_TILE,
  MAX_COOP_CHICKENS,
  MAX_TROUGH_HAY,
  canChickensGrazeOutdoors,
} from '../sim/animals';
import type { ChickenVariant, WorldState } from '../sim/state';
import type { PointLightSource, SharedLightingUniforms } from './LightingController';
import { PixelToonMaterial } from './PixelToonMaterial';
import {
  LAYER_EMISSIVE,
  LAYER_FX,
  LAYER_OPAQUE,
  LAYER_OUTLINE,
  assignRenderLayers,
} from './layers';

const PX = 1 / 16;
const MAX_NEST_EGGS = 4;
const MAX_HEART_FX = 8;

interface ColoredBuffers {
  pos: number[];
  norm: number[];
  uv: number[];
  col: number[];
  idx: number[];
}

function createBuffers(): ColoredBuffers {
  return { pos: [], norm: [], uv: [], col: [], idx: [] };
}

function appendBox(
  buf: ColoredBuffers,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  colorHex: string,
  rotX = 0,
  rotY = 0,
  rotZ = 0,
): void {
  const box = new THREE.BoxGeometry(sx, sy, sz);
  const mat = new THREE.Matrix4().compose(
    new THREE.Vector3(cx, cy, cz),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ)),
    new THREE.Vector3(1, 1, 1),
  );
  const nMat = new THREE.Matrix3().getNormalMatrix(mat);
  const pos = box.getAttribute('position');
  const norm = box.getAttribute('normal');
  const uv = box.getAttribute('uv');
  const idx = box.getIndex();
  const base = buf.pos.length / 3;
  const c = new THREE.Color(colorHex);
  const tv = new THREE.Vector3();
  const tn = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 1) {
    tv.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mat);
    tn.set(norm.getX(i), norm.getY(i), norm.getZ(i)).applyMatrix3(nMat).normalize();
    buf.pos.push(tv.x, tv.y, tv.z);
    buf.norm.push(tn.x, tn.y, tn.z);
    buf.uv.push(uv.getX(i), uv.getY(i));
    buf.col.push(c.r, c.g, c.b);
  }
  if (idx) {
    for (let i = 0; i < idx.count; i += 1) {
      buf.idx.push(base + idx.getX(i));
    }
  }
  box.dispose();
}

function finalizeGeometry(buf: ColoredBuffers): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  geom.setIndex(buf.idx);
  geom.computeBoundingSphere();
  return geom;
}

function buildCoopStructureGeometry(): THREE.BufferGeometry {
  const b = createBuffers();
  // Foundation stone base (x: 5..8, z: 11..13)
  appendBox(b, 6.5, 0.125, 12.0, 2.85, 0.25, 1.9, PALETTE.stone);
  // Cream plaster + warm cedar timber walls
  appendBox(b, 6.5, 0.85, 11.85, 2.6, 1.2, 1.5, PALETTE.creamPlaster);
  appendBox(b, 5.28, 0.85, 11.85, 0.18, 1.24, 1.56, PALETTE.warmBark);
  appendBox(b, 7.72, 0.85, 11.85, 0.18, 1.24, 1.56, PALETTE.warmBark);
  appendBox(b, 6.5, 0.85, 12.6, 2.62, 0.18, 0.12, PALETTE.warmCedar);
  // Gable peaks & sloped terracotta roof
  appendBox(b, 6.5, 1.72, 11.85, 2.4, 0.56, 1.0, PALETTE.creamPlaster);
  appendBox(b, 6.5, 1.65, 11.35, 3.0, 0.16, 1.15, PALETTE.roofTerracotta, -0.45, 0, 0);
  appendBox(b, 6.5, 1.65, 12.35, 3.0, 0.16, 1.15, PALETTE.roofTerracotta, 0.45, 0, 0);
  appendBox(b, 6.5, 1.96, 11.85, 3.06, 0.18, 0.28, PALETTE.slate);
  // Hen pop-hole door + slatted wood ramp
  appendBox(b, 6.45, 0.46, 12.62, 0.56, 0.5, 0.1, '#261d24');
  appendBox(b, 6.45, 0.26, 12.82, 0.62, 0.08, 0.42, PALETTE.warmCedar, 0.35, 0, 0);

  // Covered Porch Egg Nest Box at (COOP_NEST_BOX_TILE = x: 5, z: 13)
  const nx = COOP_NEST_BOX_TILE.x + 0.5;
  const nz = COOP_NEST_BOX_TILE.y + 0.15;
  appendBox(b, nx, 0.24, nz, 0.72, 0.48, 0.56, PALETTE.warmCedar);
  appendBox(b, nx, 0.48, nz, 0.6, 0.08, 0.44, PALETTE.sand);
  appendBox(b, nx, 0.78, nz - 0.12, 0.8, 0.12, 0.66, PALETTE.roofTerracotta, 0.22, 0, 0);
  appendBox(b, nx - 0.32, 0.58, nz, 0.08, 0.42, 0.48, PALETTE.warmBark);
  appendBox(b, nx + 0.32, 0.58, nz, 0.08, 0.42, 0.48, PALETTE.warmBark);

  // Sheltered Hay Trough at (COOP_TROUGH_TILE = x: 7, z: 13)
  const tx = COOP_TROUGH_TILE.x + 0.45;
  const tz = COOP_TROUGH_TILE.y + 0.15;
  appendBox(b, tx, 0.2, tz, 0.85, 0.28, 0.52, PALETTE.warmBark);
  appendBox(b, tx, 0.35, tz - 0.22, 0.85, 0.2, 0.08, PALETTE.warmCedar);
  appendBox(b, tx, 0.35, tz + 0.22, 0.85, 0.2, 0.08, PALETTE.warmCedar);
  appendBox(b, tx - 0.39, 0.35, tz, 0.08, 0.2, 0.44, PALETTE.warmCedar);
  appendBox(b, tx + 0.39, 0.35, tz, 0.08, 0.2, 0.44, PALETTE.warmCedar);

  // Fenced Coop Yard borders (left x=4.05, bottom z=15.55, right x=8.95)
  const posts: ReadonlyArray<readonly [number, number]> = [
    [4.1, 13.0],
    [4.1, 14.3],
    [4.1, 15.55],
    [5.6, 15.55],
    [7.3, 15.55],
    [8.9, 15.55],
    [8.9, 14.3],
    [8.9, 13.0],
  ];
  for (const [px, pz] of posts) {
    appendBox(b, px, 0.34, pz, 0.18, 0.68, 0.18, PALETTE.warmBark);
  }
  appendBox(b, 4.1, 0.46, 14.28, 0.1, 0.1, 2.55, PALETTE.warmCedar);
  appendBox(b, 4.1, 0.24, 14.28, 0.1, 0.1, 2.55, PALETTE.warmCedar);
  appendBox(b, 8.9, 0.46, 14.28, 0.1, 0.1, 2.55, PALETTE.warmCedar);
  appendBox(b, 8.9, 0.24, 14.28, 0.1, 0.1, 2.55, PALETTE.warmCedar);
  appendBox(b, 6.5, 0.46, 15.55, 4.8, 0.1, 0.1, PALETTE.warmCedar);
  appendBox(b, 6.5, 0.24, 15.55, 4.8, 0.1, 0.1, PALETTE.warmCedar);

  return finalizeGeometry(b);
}

function buildChickenBodyGeometry(): THREE.BufferGeometry {
  const b = createBuffers();
  appendBox(b, 0, PX * 4.2, 0, PX * 5.2, PX * 4.4, PX * 6.4, '#ffffff');
  appendBox(b, 0, PX * 7.2, PX * 2.1, PX * 3.8, PX * 3.8, PX * 3.8, '#ffffff');
  appendBox(b, 0, PX * 5.2, -PX * 3.3, PX * 3.4, PX * 3.4, PX * 2.2, '#e6ded0');
  appendBox(b, -PX * 2.9, PX * 4.4, -PX * 0.2, PX * 1.1, PX * 2.8, PX * 4.2, '#f0e8da');
  appendBox(b, PX * 2.9, PX * 4.4, -PX * 0.2, PX * 1.1, PX * 2.8, PX * 4.2, '#f0e8da');
  return finalizeGeometry(b);
}

function buildChickenDetailGeometry(): THREE.BufferGeometry {
  const b = createBuffers();
  // Coral red comb & wattle
  appendBox(b, 0, PX * 9.5, PX * 2.2, PX * 1.4, PX * 1.8, PX * 2.4, PALETTE.roofTerracotta);
  // Amber beak
  appendBox(b, 0, PX * 7.0, PX * 4.5, PX * 1.4, PX * 1.2, PX * 1.4, PALETTE.warmLantern);
  // Crisp pixel eyes
  appendBox(b, -PX * 1.95, PX * 7.7, PX * 3.1, PX * 0.6, PX * 0.8, PX * 0.8, '#261d24');
  appendBox(b, PX * 1.95, PX * 7.7, PX * 3.1, PX * 0.6, PX * 0.8, PX * 0.8, '#261d24');
  // Feet
  appendBox(b, -PX * 1.4, PX * 1.0, PX * 0.4, PX * 1.1, PX * 2.0, PX * 1.4, PALETTE.sunflowerGold);
  appendBox(b, PX * 1.4, PX * 1.0, PX * 0.4, PX * 1.1, PX * 2.0, PX * 1.4, PALETTE.sunflowerGold);
  return finalizeGeometry(b);
}

function buildPixelHeartGeometry(): THREE.BufferGeometry {
  const b = createBuffers();
  appendBox(b, -PX * 1.2, PX * 1.2, 0, PX * 2.0, PX * 2.0, PX * 0.8, PALETTE.blossomPink);
  appendBox(b, PX * 1.2, PX * 1.2, 0, PX * 2.0, PX * 2.0, PX * 0.8, PALETTE.blossomPink);
  appendBox(b, 0, 0, 0, PX * 3.8, PX * 2.0, PX * 0.8, PALETTE.mapleCrimson);
  appendBox(b, 0, -PX * 1.4, 0, PX * 1.8, PX * 1.5, PX * 0.8, PALETTE.mapleCrimson);
  return finalizeGeometry(b);
}

function getChickenColorHex(variant: ChickenVariant): string {
  switch (variant) {
    case 'chestnut':
      return PALETTE.warmCedar;
    case 'silkie':
      return PALETTE.slate;
    case 'golden':
      return PALETTE.sunflowerGold;
    case 'cream':
    default:
      return PALETTE.creamPlaster;
  }
}

interface ChickenAnimState {
  id: string;
  variant: ChickenVariant;
  wx: number;
  wz: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  hopAge: number;
  hopDuration: number;
}

interface HeartParticle {
  wx: number;
  wy: number;
  wz: number;
  age: number;
  duration: number;
}

export class AnimalRenderer {
  readonly group = new THREE.Group();

  private readonly coopStructMesh: THREE.Mesh;
  private readonly coopWindowMesh: THREE.Mesh;
  private readonly hayMesh: THREE.Mesh;
  private readonly nestEggsInst: THREE.InstancedMesh;
  private readonly chickenBodyInst: THREE.InstancedMesh;
  private readonly chickenDetailInst: THREE.InstancedMesh;
  private readonly heartsInst: THREE.InstancedMesh;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly chickenAnims: ChickenAnimState[] = [];
  private readonly hearts: HeartParticle[] = [];
  private readonly coopPointLight: PointLightSource;

  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3(1, 1, 1);
  private readonly tmpColor = new THREE.Color();

  private outdoors = true;

  constructor(sharedUniforms: SharedLightingUniforms) {
    const structGeom = buildCoopStructureGeometry();
    this.geometries.push(structGeom);
    const structMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 230,
    });
    this.materials.push(structMat);
    this.coopStructMesh = new THREE.Mesh(structGeom, structMat);
    this.coopStructMesh.castShadow = true;
    this.coopStructMesh.receiveShadow = true;
    assignRenderLayers(this.coopStructMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);

    const winGeom = new THREE.BoxGeometry(0.62, 0.44, 0.14);
    this.geometries.push(winGeom);
    const winMat = new PixelToonMaterial({
      sharedUniforms,
      color: PALETTE.slate,
      emissive: PALETTE.warmLantern,
      emissiveIntensity: 1.15,
      emissiveNightScaled: true,
    });
    this.materials.push(winMat);
    this.coopWindowMesh = new THREE.Mesh(winGeom, winMat);
    this.coopWindowMesh.position.set(7.15, 0.92, 12.62);
    assignRenderLayers(this.coopWindowMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);

    const hayGeom = new THREE.BoxGeometry(0.66, 0.24, 0.34);
    this.geometries.push(hayGeom);
    const hayMat = new PixelToonMaterial({
      sharedUniforms,
      color: PALETTE.sunflowerGold,
      outlineObjectId: 0,
    });
    this.materials.push(hayMat);
    this.hayMesh = new THREE.Mesh(hayGeom, hayMat);
    this.hayMesh.position.set(COOP_TROUGH_TILE.x + 0.45, 0.38, COOP_TROUGH_TILE.y + 0.15);
    this.hayMesh.visible = false;
    assignRenderLayers(this.hayMesh, [LAYER_OPAQUE]);

    const eggGeom = new THREE.BoxGeometry(PX * 2.4, PX * 3.1, PX * 2.4);
    this.geometries.push(eggGeom);
    const eggMat = new PixelToonMaterial({
      sharedUniforms,
      outlineObjectId: 0,
    });
    this.materials.push(eggMat);
    this.nestEggsInst = new THREE.InstancedMesh(eggGeom, eggMat, MAX_NEST_EGGS);
    this.nestEggsInst.frustumCulled = false;
    this.nestEggsInst.visible = false;
    this.nestEggsInst.count = 0;
    assignRenderLayers(this.nestEggsInst, [LAYER_OPAQUE]);

    const bodyGeom = buildChickenBodyGeometry();
    this.geometries.push(bodyGeom);
    const bodyMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 232,
      instanceIdStride: 1,
    });
    this.materials.push(bodyMat);
    this.chickenBodyInst = new THREE.InstancedMesh(bodyGeom, bodyMat, MAX_COOP_CHICKENS);
    this.chickenBodyInst.frustumCulled = false;
    this.chickenBodyInst.castShadow = true;
    this.chickenBodyInst.receiveShadow = true;
    this.chickenBodyInst.visible = false;
    this.chickenBodyInst.count = 0;
    assignRenderLayers(this.chickenBodyInst, [LAYER_OPAQUE, LAYER_OUTLINE]);

    const detailGeom = buildChickenDetailGeometry();
    this.geometries.push(detailGeom);
    const detailMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 0,
    });
    this.materials.push(detailMat);
    this.chickenDetailInst = new THREE.InstancedMesh(detailGeom, detailMat, MAX_COOP_CHICKENS);
    this.chickenDetailInst.frustumCulled = false;
    this.chickenDetailInst.castShadow = false;
    this.chickenDetailInst.visible = false;
    this.chickenDetailInst.count = 0;
    assignRenderLayers(this.chickenDetailInst, [LAYER_OPAQUE]);

    const heartGeom = buildPixelHeartGeometry();
    this.geometries.push(heartGeom);
    const heartMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true });
    this.materials.push(heartMat);
    this.heartsInst = new THREE.InstancedMesh(heartGeom, heartMat, MAX_HEART_FX);
    this.heartsInst.frustumCulled = false;
    this.heartsInst.visible = false;
    this.heartsInst.count = 0;
    assignRenderLayers(this.heartsInst, [LAYER_FX]);

    this.coopPointLight = {
      id: 'coop_night_window',
      position: new THREE.Vector3(7.15, 1.0, 12.9),
      color: PALETTE.warmLantern,
      radius: 5.5,
      intensity: 1.0,
      emissiveScaled: true,
    };

    this.group.add(
      this.coopStructMesh,
      this.coopWindowMesh,
      this.hayMesh,
      this.nestEggsInst,
      this.chickenBodyInst,
      this.chickenDetailInst,
      this.heartsInst,
    );
    this.group.visible = false;
  }

  getPointLights(): readonly PointLightSource[] {
    return this.group.visible ? [this.coopPointLight] : [];
  }

  getMeshCount(): number {
    if (!this.group.visible) return 0;
    let count = 2; // coopStructMesh + coopWindowMesh
    if (this.hayMesh.visible) count += 1;
    if (this.nestEggsInst.visible && this.nestEggsInst.count > 0) count += 1;
    if (this.chickenBodyInst.visible && this.chickenBodyInst.count > 0) count += 2;
    if (this.heartsInst.visible && this.heartsInst.count > 0) count += 1;
    return count;
  }

  syncFromWorld(world: WorldState): void {
    const visible =
      world.activeZone === 'homestead' && (world.coop.built || world.restorationStage >= 2);
    this.group.visible = visible;
    if (!visible) {
      return;
    }

    this.outdoors = canChickensGrazeOutdoors(world.calendar.season, world.weather);

    // Hay Trough fill height
    const hayRatio = Math.max(0, Math.min(1, world.coop.hayInTrough / MAX_TROUGH_HAY));
    this.hayMesh.visible = hayRatio > 0;
    if (hayRatio > 0) {
      const sy = 0.28 + hayRatio * 0.72;
      this.hayMesh.scale.set(1, sy, 1);
      this.hayMesh.position.set(
        COOP_TROUGH_TILE.x + 0.45,
        0.26 + sy * 0.12,
        COOP_TROUGH_TILE.y + 0.15,
      );
    }

    // Porch Nest Box visible pixel eggs
    const flatEggs: Array<{ itemId: string }> = [];
    for (const stack of world.coop.nestEggs) {
      for (let c = 0; c < stack.count && flatEggs.length < MAX_NEST_EGGS; c += 1) {
        flatEggs.push({ itemId: stack.itemId });
      }
    }
    const nx = COOP_NEST_BOX_TILE.x + 0.5;
    const nz = COOP_NEST_BOX_TILE.y + 0.15;
    const offsets: ReadonlyArray<readonly [number, number]> = [
      [-0.14, -0.06],
      [0.14, -0.06],
      [-0.12, 0.1],
      [0.14, 0.1],
    ];
    for (let i = 0; i < flatEggs.length; i += 1) {
      const [ox, oz] = offsets[i]!;
      this.tmpPos.set(nx + ox, 0.58, nz + oz);
      this.tmpQuat.setFromEuler(this.tmpEuler.set(0.15, i * 0.7, 0.1));
      this.tmpScale.setScalar(1.0);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.nestEggsInst.setMatrixAt(i, this.tmpMatrix);
      this.tmpColor.set(
        flatEggs[i]!.itemId === 'golden_egg' ? PALETTE.sunflowerGold : PALETTE.creamPlaster,
      );
      this.nestEggsInst.setColorAt(i, this.tmpColor);
    }
    this.nestEggsInst.count = flatEggs.length;
    this.nestEggsInst.visible = flatEggs.length > 0;
    if (flatEggs.length > 0) {
      this.nestEggsInst.instanceMatrix.needsUpdate = true;
      if (this.nestEggsInst.instanceColor) {
        this.nestEggsInst.instanceColor.needsUpdate = true;
      }
    }

    // Sync chickens list preserving existing hop animation state
    const existingById = new Map(this.chickenAnims.map((c) => [c.id, c]));
    this.chickenAnims.length = 0;
    for (let i = 0; i < world.coop.chickens.length && i < MAX_COOP_CHICKENS; i += 1) {
      const ch = world.coop.chickens[i]!;
      const prev = existingById.get(ch.id);
      this.chickenAnims.push({
        id: ch.id,
        variant: ch.variant,
        wx: prev?.wx ?? ch.x,
        wz: prev?.wz ?? ch.y,
        yaw: prev?.yaw ?? (i % 2 === 0 ? 0.5 : -0.6),
        homeX: ch.x,
        homeZ: ch.y,
        hopAge: prev?.hopAge ?? 0,
        hopDuration: prev?.hopDuration ?? 0,
      });
    }

    this.updateChickensTransform(0);
  }

  getChickenWorldPositions(): ReadonlyArray<{ id: string; x: number; z: number }> {
    if (!this.group.visible || !this.outdoors) return [];
    return this.chickenAnims.map((c) => ({ id: c.id, x: c.wx, z: c.wz }));
  }

  triggerChickenPet(chickenId: string): void {
    const ch = this.chickenAnims.find((c) => c.id === chickenId);
    if (!ch) return;
    ch.hopDuration = 0.55;
    ch.hopAge = 0;

    for (let i = 0; i < 2; i += 1) {
      if (this.hearts.length >= MAX_HEART_FX) {
        this.hearts.shift();
      }
      this.hearts.push({
        wx: ch.wx + (i === 0 ? -0.14 : 0.14),
        wy: 0.72 + i * 0.12,
        wz: ch.wz,
        age: i * 0.08,
        duration: 1.05,
      });
    }
  }

  update(dt: number, elapsedSeconds: number): void {
    if (!this.group.visible) return;
    const safeDt = Math.max(0, dt);

    for (const ch of this.chickenAnims) {
      if (ch.hopDuration > 0) {
        ch.hopAge += safeDt;
        if (ch.hopAge >= ch.hopDuration) {
          ch.hopDuration = 0;
          ch.hopAge = 0;
        }
      }
    }

    this.updateChickensTransform(elapsedSeconds);
    this.updateHearts(safeDt, elapsedSeconds);
  }

  private updateChickensTransform(elapsedSeconds: number): void {
    const showChickens = this.outdoors && this.chickenAnims.length > 0;
    this.chickenBodyInst.visible = showChickens;
    this.chickenDetailInst.visible = showChickens;
    this.chickenBodyInst.count = showChickens ? this.chickenAnims.length : 0;
    this.chickenDetailInst.count = showChickens ? this.chickenAnims.length : 0;
    if (!showChickens) return;

    for (let i = 0; i < this.chickenAnims.length; i += 1) {
      const ch = this.chickenAnims[i]!;
      const phase = elapsedSeconds * 1.15 + i * 1.9;
      const offsetX = Math.sin(phase * 0.85) * 0.48;
      const offsetZ = Math.cos(phase * 0.63 + i) * 0.32;
      const prevX = ch.wx;
      const prevZ = ch.wz;
      ch.wx = Math.max(
        COOP_MEADOW_BOUNDS.minX,
        Math.min(COOP_MEADOW_BOUNDS.maxX, ch.homeX + offsetX),
      );
      ch.wz = Math.max(
        COOP_MEADOW_BOUNDS.minY,
        Math.min(COOP_MEADOW_BOUNDS.maxY, ch.homeZ + offsetZ),
      );

      const moveDx = ch.wx - prevX;
      const moveDz = ch.wz - prevZ;
      if (Math.hypot(moveDx, moveDz) > 0.0005) {
        ch.yaw = Math.atan2(moveDx, moveDz);
      }

      const peckCycle = (elapsedSeconds * 1.8 + i * 1.37) % 4.0;
      const peckPitch =
        peckCycle > 2.8 && peckCycle < 3.6
          ? Math.abs(Math.sin((peckCycle - 2.8) * Math.PI * 2.5)) * 0.48
          : 0;
      const waddleRoll = Math.sin(elapsedSeconds * 7.5 + i * 1.5) * 0.08;

      let hopY = 0;
      if (ch.hopDuration > 0) {
        const u = Math.min(1, ch.hopAge / ch.hopDuration);
        hopY = Math.sin(u * Math.PI * 2) * (1 - u * 0.35) * 0.28;
        if (hopY < 0) hopY = -hopY * 0.5;
      }

      this.tmpPos.set(ch.wx, hopY, ch.wz);
      this.tmpQuat.setFromEuler(this.tmpEuler.set(peckPitch, ch.yaw, waddleRoll));
      this.tmpScale.setScalar(1.0);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);

      this.chickenBodyInst.setMatrixAt(i, this.tmpMatrix);
      this.chickenDetailInst.setMatrixAt(i, this.tmpMatrix);

      this.tmpColor.set(getChickenColorHex(ch.variant));
      this.chickenBodyInst.setColorAt(i, this.tmpColor);
    }

    this.chickenBodyInst.instanceMatrix.needsUpdate = true;
    this.chickenDetailInst.instanceMatrix.needsUpdate = true;
    if (this.chickenBodyInst.instanceColor) {
      this.chickenBodyInst.instanceColor.needsUpdate = true;
    }
  }

  private updateHearts(dt: number, elapsedSeconds: number): void {
    for (let i = this.hearts.length - 1; i >= 0; i -= 1) {
      const h = this.hearts[i]!;
      h.age += dt;
      if (h.age >= h.duration) {
        this.hearts.splice(i, 1);
      }
    }

    const count = Math.min(MAX_HEART_FX, this.hearts.length);
    this.heartsInst.count = count;
    this.heartsInst.visible = count > 0;
    if (count === 0) return;

    for (let i = 0; i < count; i += 1) {
      const h = this.hearts[i]!;
      const u = Math.max(0, Math.min(1, h.age / h.duration));
      const scale = u < 0.2 ? u / 0.2 : Math.max(0.05, 1 - (u - 0.2) / 0.8);
      this.tmpPos.set(h.wx + Math.sin(elapsedSeconds * 5 + i) * 0.05, h.wy + u * 0.65, h.wz);
      this.tmpQuat.setFromEuler(this.tmpEuler.set(0, Math.PI * 0.25, 0));
      this.tmpScale.setScalar(scale);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.heartsInst.setMatrixAt(i, this.tmpMatrix);
    }
    this.heartsInst.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const g of this.geometries) {
      g.dispose();
    }
    for (const m of this.materials) {
      m.dispose();
    }
  }
}

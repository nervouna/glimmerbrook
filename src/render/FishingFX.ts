import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import type { SimEvent } from '../sim/events';
import { CAST_DURATION_SEC, type FishingSessionState } from '../sim/fishing';
import type { SharedLightingUniforms } from './LightingController';
import { PixelToonMaterial } from './PixelToonMaterial';
import { LAYER_FX, assignRenderLayers } from './layers';

const WATER_SURFACE_Y = -0.1;
const LINE_SEGMENTS = 12;
const MAX_SPLASH_RINGS = 8;

interface SplashRing {
  x: number;
  z: number;
  age: number;
  life: number;
  maxScale: number;
}

function appendBox(
  target: { pos: number[]; norm: number[]; col: number[]; idx: number[] },
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  colorHex: string,
): void {
  const box = new THREE.BoxGeometry(sx, sy, sz);
  box.translate(cx, cy, cz);
  const posAttr = box.getAttribute('position');
  const normAttr = box.getAttribute('normal');
  const boxIdx = box.getIndex();
  const baseVertex = target.pos.length / 3;
  const c = new THREE.Color(colorHex);

  for (let i = 0; i < posAttr.count; i += 1) {
    target.pos.push(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
    target.norm.push(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
    target.col.push(c.r, c.g, c.b);
  }
  if (boxIdx) {
    for (let i = 0; i < boxIdx.count; i += 1) {
      target.idx.push(baseVertex + boxIdx.getX(i));
    }
  }
  box.dispose();
}

function finalizeGeometry(data: {
  pos: number[];
  norm: number[];
  col: number[];
  idx: number[];
}): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(data.norm, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(data.col, 3));
  geom.setIndex(data.idx);
  geom.computeBoundingSphere();
  return geom;
}

function buildBobberGeometry(): THREE.BufferGeometry {
  const data = { pos: [] as number[], norm: [] as number[], col: [] as number[], idx: [] as number[] };
  // Lower cream float belly
  appendBox(data, 0, -0.035, 0, 0.14, 0.08, 0.14, PALETTE.creamPlaster);
  // Upper vivid terracotta-red cap
  appendBox(data, 0, 0.045, 0, 0.155, 0.085, 0.155, PALETTE.roofTerracotta);
  // Warm highlight pixel crown & stem
  appendBox(data, 0, 0.1, 0, 0.06, 0.05, 0.06, PALETTE.sunflowerGold);
  appendBox(data, 0, 0.145, 0, 0.04, 0.04, 0.04, '#2c221c');
  return finalizeGeometry(data);
}

function buildAlertGeometry(): THREE.BufferGeometry {
  const data = { pos: [] as number[], norm: [] as number[], col: [] as number[], idx: [] as number[] };
  // Dark warm ink backdrop for readability against bright sky or foliage
  appendBox(data, 0, 0.21, 0, 0.16, 0.34, 0.16, '#2c221c');
  appendBox(data, 0, -0.05, 0, 0.15, 0.14, 0.15, '#2c221c');
  // Golden-amber exclamation mark stem + dot
  appendBox(data, 0, 0.21, 0, 0.11, 0.28, 0.18, PALETTE.warmLantern);
  appendBox(data, 0, -0.05, 0, 0.11, 0.1, 0.18, '#fffaf0');
  return finalizeGeometry(data);
}

export class FishingFX {
  readonly group = new THREE.Group();

  private readonly bobberGeom: THREE.BufferGeometry;
  private readonly bobberMat: THREE.Material;
  private readonly bobberMesh: THREE.Mesh;

  private readonly lineGeom: THREE.BufferGeometry;
  private readonly linePositions: Float32Array;
  private readonly lineMat: THREE.LineBasicMaterial;
  private readonly lineMesh: THREE.Line;

  private readonly splashGeom: THREE.RingGeometry;
  private readonly splashMat: THREE.MeshBasicMaterial;
  private readonly splashMesh: THREE.InstancedMesh;

  private readonly alertGeom: THREE.BufferGeometry;
  private readonly alertMat: THREE.MeshBasicMaterial;
  private readonly alertMesh: THREE.Mesh;

  private readonly splashRings: SplashRing[] = [];
  private readonly bobberPos = new THREE.Vector3();
  private readonly bobberTopPos = new THREE.Vector3();
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();

  private reelRippleTimer = 0;

  constructor(sharedUniforms?: SharedLightingUniforms) {
    this.bobberGeom = buildBobberGeometry();
    this.bobberMat = sharedUniforms
      ? new PixelToonMaterial({
          sharedUniforms,
          vertexColors: true,
        })
      : new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
    this.bobberMesh = new THREE.Mesh(this.bobberGeom, this.bobberMat);
    this.bobberMesh.visible = false;
    this.bobberMesh.frustumCulled = false;
    assignRenderLayers(this.bobberMesh, [LAYER_FX]);

    this.linePositions = new Float32Array((LINE_SEGMENTS + 1) * 3);
    this.lineGeom = new THREE.BufferGeometry();
    this.lineGeom.setAttribute('position', new THREE.BufferAttribute(this.linePositions, 3));
    this.lineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(PALETTE.creamPlaster),
      transparent: true,
      opacity: 0.92,
    });
    this.lineMesh = new THREE.Line(this.lineGeom, this.lineMat);
    this.lineMesh.visible = false;
    this.lineMesh.frustumCulled = false;
    assignRenderLayers(this.lineMesh, [LAYER_FX]);

    this.splashGeom = new THREE.RingGeometry(0.11, 0.17, 14);
    this.splashGeom.rotateX(-Math.PI * 0.5);
    this.splashMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(PALETTE.waterFoam),
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    this.splashMesh = new THREE.InstancedMesh(this.splashGeom, this.splashMat, MAX_SPLASH_RINGS);
    this.splashMesh.visible = false;
    this.splashMesh.count = 0;
    this.splashMesh.frustumCulled = false;
    assignRenderLayers(this.splashMesh, [LAYER_FX]);

    this.alertGeom = buildAlertGeometry();
    this.alertMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
    });
    this.alertMesh = new THREE.Mesh(this.alertGeom, this.alertMat);
    this.alertMesh.visible = false;
    this.alertMesh.frustumCulled = false;
    assignRenderLayers(this.alertMesh, [LAYER_FX]);

    this.group.add(this.bobberMesh, this.lineMesh, this.splashMesh, this.alertMesh);
  }

  getActiveDrawCallCount(): number {
    let count = 0;
    if (this.bobberMesh.visible) count += 1;
    if (this.lineMesh.visible) count += 1;
    if (this.splashMesh.visible && this.splashMesh.count > 0) count += 1;
    if (this.alertMesh.visible) count += 1;
    return count;
  }

  clear(): void {
    this.splashRings.length = 0;
    this.bobberMesh.visible = false;
    this.lineMesh.visible = false;
    this.splashMesh.visible = false;
    this.splashMesh.count = 0;
    this.alertMesh.visible = false;
    this.reelRippleTimer = 0;
  }

  seedSplashRipples(x: number, z: number): void {
    this.splashRings.length = 0;
    this.splashRings.push(
      { x, z, age: 0.16, life: 0.85, maxScale: 3.1 },
      { x, z, age: 0.45, life: 0.85, maxScale: 3.6 },
    );
    this.syncSplashInstances();
  }

  handleSimEvents(events: readonly SimEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'FISH_BOBBER_LANDED') {
        this.spawnRing(ev.x, ev.y, 0.85, 3.1, 0);
        this.spawnRing(ev.x, ev.y, 0.95, 3.8, -0.1);
      } else if (ev.type === 'FISH_BITE_ALERT') {
        this.spawnRing(this.bobberPos.x, this.bobberPos.z, 0.72, 3.8, 0);
        this.spawnRing(this.bobberPos.x, this.bobberPos.z, 0.85, 4.5, -0.08);
      } else if (ev.type === 'FISH_HOOKED') {
        this.spawnRing(this.bobberPos.x, this.bobberPos.z, 0.75, 4.2, 0);
      } else if (ev.type === 'FISH_ESCAPED') {
        this.spawnRing(this.bobberPos.x, this.bobberPos.z, 0.7, 3.0, 0);
      } else if (ev.type === 'ZONE_CHANGED' || ev.type === 'DAY_ENDED') {
        this.clear();
      }
    }
  }

  update(
    fishing: FishingSessionState,
    rodTip: THREE.Vector3,
    playerX: number,
    playerY: number,
    playerZ: number,
    dt: number,
    elapsedSeconds: number,
    cameraYawRad = Math.PI * 0.25,
  ): void {
    const safeDt = Math.max(0, dt);

    if (fishing.phase === 'idle') {
      this.clear();
      return;
    }

    for (let i = this.splashRings.length - 1; i >= 0; i -= 1) {
      const ring = this.splashRings[i]!;
      ring.age += safeDt;
      if (ring.age >= ring.life) {
        this.splashRings.splice(i, 1);
      }
    }

    const lineActive =
      fishing.phase === 'casting' ||
      fishing.phase === 'waiting_bite' ||
      fishing.phase === 'bite_alert' ||
      fishing.phase === 'reeling';

    if (lineActive) {
      if (fishing.phase === 'casting') {
        const t = Math.max(0, Math.min(1, fishing.phaseElapsed / CAST_DURATION_SEC));
        const dist = Math.hypot(fishing.bobberX - rodTip.x, fishing.bobberZ - rodTip.z);
        const arcHeight = 0.75 + dist * 0.22;
        this.bobberPos.set(
          THREE.MathUtils.lerp(rodTip.x, fishing.bobberX, t),
          THREE.MathUtils.lerp(rodTip.y, WATER_SURFACE_Y + 0.02, t) + Math.sin(t * Math.PI) * arcHeight,
          THREE.MathUtils.lerp(rodTip.z, fishing.bobberZ, t),
        );
      } else if (fishing.phase === 'waiting_bite') {
        const bob = Math.sin(elapsedSeconds * 3.6) * 0.02;
        this.bobberPos.set(fishing.bobberX, WATER_SURFACE_Y + 0.025 + bob, fishing.bobberZ);
      } else if (fishing.phase === 'bite_alert') {
        const tug = Math.sin(elapsedSeconds * 28) * 0.025;
        this.bobberPos.set(
          fishing.bobberX + Math.sin(elapsedSeconds * 22) * 0.04,
          WATER_SURFACE_Y - 0.11 + tug,
          fishing.bobberZ + Math.cos(elapsedSeconds * 19) * 0.04,
        );
      } else {
        const dartX = Math.sin(elapsedSeconds * 8.4) * 0.22;
        const dartZ = Math.cos(elapsedSeconds * 6.2) * 0.18;
        const bob = Math.sin(elapsedSeconds * 15.0) * 0.03;
        this.bobberPos.set(
          fishing.bobberX + dartX,
          WATER_SURFACE_Y - 0.015 + bob,
          fishing.bobberZ + dartZ,
        );
        this.reelRippleTimer += safeDt;
        if (this.reelRippleTimer >= 0.34) {
          this.reelRippleTimer = 0;
          this.spawnRing(this.bobberPos.x, this.bobberPos.z, 0.72, 3.2, 0);
        }
      }

      this.bobberMesh.position.copy(this.bobberPos);
      this.bobberMesh.rotation.z =
        fishing.phase === 'bite_alert' || fishing.phase === 'reeling'
          ? Math.sin(elapsedSeconds * 18) * 0.26
          : Math.sin(elapsedSeconds * 2.4) * 0.08;
      this.bobberMesh.visible = true;

      this.bobberTopPos.set(this.bobberPos.x, this.bobberPos.y + 0.14, this.bobberPos.z);
      const sag =
        fishing.phase === 'waiting_bite'
          ? 0.22
          : fishing.phase === 'casting'
            ? 0.08
            : 0.03;
      this.updateLineCurve(rodTip, this.bobberTopPos, sag);
      this.lineMesh.visible = true;
    } else {
      this.bobberMesh.visible = false;
      this.lineMesh.visible = false;
    }

    if (fishing.phase === 'bite_alert') {
      const pop = Math.sin(Math.min(1, fishing.phaseElapsed * 8) * Math.PI * 0.5);
      const bounce = Math.abs(Math.sin(elapsedSeconds * 11)) * 0.09;
      this.alertMesh.position.set(playerX, playerY + 1.65 + bounce, playerZ);
      this.alertMesh.rotation.y = cameraYawRad;
      this.alertMesh.scale.setScalar(0.75 + pop * 0.4);
      this.alertMesh.visible = true;
    } else {
      this.alertMesh.visible = false;
    }

    this.syncSplashInstances();
  }

  dispose(): void {
    this.bobberGeom.dispose();
    this.bobberMat.dispose();
    this.lineGeom.dispose();
    this.lineMat.dispose();
    this.splashGeom.dispose();
    this.splashMat.dispose();
    this.alertGeom.dispose();
    this.alertMat.dispose();
  }

  private spawnRing(x: number, z: number, life: number, maxScale: number, initialAge: number): void {
    if (this.splashRings.length >= MAX_SPLASH_RINGS) {
      this.splashRings.shift();
    }
    this.splashRings.push({ x, z, age: initialAge, life, maxScale });
  }

  private updateLineCurve(start: THREE.Vector3, end: THREE.Vector3, sag: number): void {
    const midX = (start.x + end.x) * 0.5;
    const midY = (start.y + end.y) * 0.5 - sag;
    const midZ = (start.z + end.z) * 0.5;

    for (let i = 0; i <= LINE_SEGMENTS; i += 1) {
      const t = i / LINE_SEGMENTS;
      const omt = 1 - t;
      const x = omt * omt * start.x + 2 * omt * t * midX + t * t * end.x;
      const y = omt * omt * start.y + 2 * omt * t * midY + t * t * end.y;
      const z = omt * omt * start.z + 2 * omt * t * midZ + t * t * end.z;
      const idx = i * 3;
      this.linePositions[idx] = x;
      this.linePositions[idx + 1] = y;
      this.linePositions[idx + 2] = z;
    }
    (this.lineGeom.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  private syncSplashInstances(): void {
    let activeCount = 0;
    for (let i = 0; i < this.splashRings.length; i += 1) {
      const ring = this.splashRings[i]!;
      if (ring.age < 0) {
        continue;
      }
      const t = Math.max(0, Math.min(1, ring.age / ring.life));
      const scale = 0.45 + t * ring.maxScale;
      const thicknessScale = Math.max(0.15, 1 - t * 0.8);
      this.tmpPos.set(ring.x, WATER_SURFACE_Y + 0.025, ring.z);
      this.tmpQuat.identity();
      this.tmpScale.set(scale, thicknessScale, scale);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.splashMesh.setMatrixAt(activeCount, this.tmpMatrix);
      activeCount += 1;
    }

    if (activeCount === 0) {
      this.splashMesh.visible = false;
      this.splashMesh.count = 0;
      return;
    }

    this.splashMesh.count = activeCount;
    this.splashMesh.visible = true;
    this.splashMesh.instanceMatrix.needsUpdate = true;
  }
}

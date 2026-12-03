import * as THREE from 'three';
import { getCritterDef } from '../content/critters';
import { PALETTE } from '../content/palette';
import { samplePlayerGroundY } from '../game/collision';
import { CRITTER_FLEE_DURATION_SEC, type WorldCritterInstance } from '../sim/critters';
import type { ZoneState } from '../sim/state';
import type { SharedLightingUniforms } from './LightingController';
import { PixelToonMaterial } from './PixelToonMaterial';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, assignRenderLayers } from './layers';

const MAX_CRITTERS = 16;

function appendBox(
  target: { pos: number[]; norm: number[]; uv: number[]; idx: number[] },
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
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
  const posAttr = box.getAttribute('position');
  const normAttr = box.getAttribute('normal');
  const uvAttr = box.getAttribute('uv');
  const boxIdx = box.getIndex();
  const base = target.pos.length / 3;
  const tv = new THREE.Vector3();
  const tn = new THREE.Vector3();

  for (let i = 0; i < posAttr.count; i += 1) {
    tv.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(mat);
    tn.set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i)).applyMatrix3(nMat).normalize();
    target.pos.push(tv.x, tv.y, tv.z);
    target.norm.push(tn.x, tn.y, tn.z);
    target.uv.push(uvAttr.getX(i), uvAttr.getY(i));
  }
  if (boxIdx) {
    for (let i = 0; i < boxIdx.count; i += 1) {
      target.idx.push(base + boxIdx.getX(i));
    }
  }
  box.dispose();
}

function finalizeGeometry(data: {
  pos: number[];
  norm: number[];
  uv: number[];
  idx: number[];
}): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(data.norm, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
  geom.setIndex(data.idx);
  geom.computeBoundingSphere();
  return geom;
}

function buildWingedCritterGeometry(): THREE.BufferGeometry {
  const buf = { pos: [] as number[], norm: [] as number[], uv: [] as number[], idx: [] as number[] };
  appendBox(buf, 0, 0, 0, 0.045, 0.04, 0.14);
  appendBox(buf, -0.09, 0.025, 0.01, 0.13, 0.02, 0.14, 0, 0, 0.24);
  appendBox(buf, 0.09, 0.025, 0.01, 0.13, 0.02, 0.14, 0, 0, -0.24);
  return finalizeGeometry(buf);
}

function buildCrawlerCritterGeometry(): THREE.BufferGeometry {
  const buf = { pos: [] as number[], norm: [] as number[], uv: [] as number[], idx: [] as number[] };
  appendBox(buf, 0, 0.04, 0, 0.12, 0.075, 0.14);
  appendBox(buf, 0, 0.03, 0.08, 0.075, 0.05, 0.06);
  return finalizeGeometry(buf);
}

function buildGlowCoreGeometry(): THREE.BufferGeometry {
  const buf = { pos: [] as number[], norm: [] as number[], uv: [] as number[], idx: [] as number[] };
  appendBox(buf, 0, 0, 0, 0.095, 0.095, 0.095, 0, Math.PI * 0.25, 0);
  return finalizeGeometry(buf);
}

function buildAlertMarkGeometry(): THREE.BufferGeometry {
  const buf = { pos: [] as number[], norm: [] as number[], uv: [] as number[], idx: [] as number[] };
  appendBox(buf, 0, 0.11, 0, 0.042, 0.11, 0.042);
  appendBox(buf, 0, 0.022, 0, 0.042, 0.04, 0.042);
  return finalizeGeometry(buf);
}

export class CritterRenderer {
  readonly group = new THREE.Group();

  private readonly wingedGeom: THREE.BufferGeometry;
  private readonly crawlerGeom: THREE.BufferGeometry;
  private readonly glowGeom: THREE.BufferGeometry;
  private readonly alertGeom: THREE.BufferGeometry;

  private readonly bodyMat: PixelToonMaterial;
  private readonly glowMat: THREE.MeshBasicMaterial;
  private readonly alertMat: THREE.MeshBasicMaterial;

  private readonly wingedInst: THREE.InstancedMesh;
  private readonly crawlerInst: THREE.InstancedMesh;
  private readonly glowInst: THREE.InstancedMesh;
  private readonly alertInst: THREE.InstancedMesh;

  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color('#ffffff');

  private activeGlowCount = 0;
  private activeAlertCount = 0;

  constructor(sharedUniforms: SharedLightingUniforms) {
    this.wingedGeom = buildWingedCritterGeometry();
    this.crawlerGeom = buildCrawlerCritterGeometry();
    this.glowGeom = buildGlowCoreGeometry();
    this.alertGeom = buildAlertMarkGeometry();

    this.bodyMat = new PixelToonMaterial({
      sharedUniforms,
      color: '#ffffff',
      outlineObjectId: 0,
    });
    this.glowMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
    });
    this.alertMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
    });

    this.wingedInst = new THREE.InstancedMesh(this.wingedGeom, this.bodyMat, MAX_CRITTERS);
    this.wingedInst.name = 'critters_winged';
    this.wingedInst.frustumCulled = false;
    this.wingedInst.castShadow = false;
    this.wingedInst.visible = false;
    this.wingedInst.count = 0;
    assignRenderLayers(this.wingedInst, [LAYER_OPAQUE]);

    this.crawlerInst = new THREE.InstancedMesh(this.crawlerGeom, this.bodyMat, MAX_CRITTERS);
    this.crawlerInst.name = 'critters_crawler';
    this.crawlerInst.frustumCulled = false;
    this.crawlerInst.castShadow = false;
    this.crawlerInst.visible = false;
    this.crawlerInst.count = 0;
    assignRenderLayers(this.crawlerInst, [LAYER_OPAQUE]);

    this.glowInst = new THREE.InstancedMesh(this.glowGeom, this.glowMat, MAX_CRITTERS);
    this.glowInst.name = 'critters_glow';
    this.glowInst.frustumCulled = false;
    this.glowInst.castShadow = false;
    this.glowInst.visible = false;
    this.glowInst.count = 0;
    assignRenderLayers(this.glowInst, [LAYER_FX, LAYER_EMISSIVE]);

    this.alertInst = new THREE.InstancedMesh(this.alertGeom, this.alertMat, MAX_CRITTERS);
    this.alertInst.name = 'critters_alert';
    this.alertInst.frustumCulled = false;
    this.alertInst.castShadow = false;
    this.alertInst.visible = false;
    this.alertInst.count = 0;
    assignRenderLayers(this.alertInst, [LAYER_FX]);

    for (let i = 0; i < MAX_CRITTERS; i += 1) {
      this.wingedInst.setColorAt(i, this.tmpColor);
      this.crawlerInst.setColorAt(i, this.tmpColor);
      this.glowInst.setColorAt(i, this.tmpColor);
      this.alertInst.setColorAt(i, this.tmpColor);
    }

    this.group.add(this.wingedInst, this.crawlerInst, this.glowInst, this.alertInst);
  }

  getMeshCount(): number {
    return 4;
  }

  getDrawCallCount(): number {
    let calls = 0;
    if (this.wingedInst.visible && this.wingedInst.count > 0) calls += 1;
    if (this.crawlerInst.visible && this.crawlerInst.count > 0) calls += 1;
    if (this.glowInst.visible && this.glowInst.count > 0) calls += 1;
    if (this.alertInst.visible && this.alertInst.count > 0) calls += 1;
    return calls;
  }

  getGlowingCount(): number {
    return this.activeGlowCount;
  }

  getAlertCount(): number {
    return this.activeAlertCount;
  }

  clear(): void {
    this.activeGlowCount = 0;
    this.activeAlertCount = 0;
    this.wingedInst.count = 0;
    this.wingedInst.visible = false;
    this.crawlerInst.count = 0;
    this.crawlerInst.visible = false;
    this.glowInst.count = 0;
    this.glowInst.visible = false;
    this.alertInst.count = 0;
    this.alertInst.visible = false;
  }

  update(
    critters: readonly WorldCritterInstance[],
    zone: ZoneState,
    _dt: number,
    elapsedSeconds: number,
  ): void {
    let wingedCount = 0;
    let crawlerCount = 0;
    let glowCount = 0;
    let alertCount = 0;

    for (let i = 0; i < critters.length; i += 1) {
      const c = critters[i]!;
      if (c.state === 'caught' || c.zone !== zone.id) {
        continue;
      }

      const def = getCritterDef(c.critterId);
      if (!def) continue;

      const groundY = samplePlayerGroundY(zone, c.x, c.y);
      const isFleeing = c.state === 'fleeing';
      const fleeRatio = isFleeing
        ? Math.min(1, (c.fleeElapsed ?? 0) / CRITTER_FLEE_DURATION_SEC)
        : 0;
      const fleeLift = fleeRatio * 1.65;
      const fleeScale = 1 - fleeRatio * 0.45;
      const yaw = -c.facingAngle + Math.PI * 0.5;

      const isWinged =
        def.movement === 'flutterer' || def.movement === 'hoverer';
      const bodyY = isWinged
        ? groundY +
          0.42 +
          Math.sin(elapsedSeconds * 4.5 + c.phase) * 0.1 +
          fleeLift
        : groundY + (def.movement === 'perched' ? 0.24 : 0.03) + fleeLift;

      if (isWinged) {
        if (wingedCount < MAX_CRITTERS) {
          const flapFreq = isFleeing ? 26 : def.movement === 'flutterer' ? 14 : 18;
          const flap = Math.sin(elapsedSeconds * flapFreq + c.phase);
          const wingScaleX = (0.85 + Math.abs(flap) * 0.35) * fleeScale;
          const roll = flap * 0.18;
          this.tmpPos.set(c.x, bodyY, c.y);
          this.tmpQuat.setFromEuler(this.tmpEuler.set(0.08, yaw, roll));
          this.tmpScale.set(wingScaleX, fleeScale, fleeScale);
          this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
          this.wingedInst.setMatrixAt(wingedCount, this.tmpMat);
          this.tmpColor.set(def.primaryColor);
          this.wingedInst.setColorAt(wingedCount, this.tmpColor);
          wingedCount += 1;
        }
      } else if (crawlerCount < MAX_CRITTERS) {
        const hop = isFleeing ? Math.abs(Math.sin(elapsedSeconds * 18 + c.phase)) * 0.08 : 0;
        this.tmpPos.set(c.x, bodyY + hop, c.y);
        this.tmpQuat.setFromEuler(this.tmpEuler.set(0, yaw, 0));
        this.tmpScale.setScalar(fleeScale);
        this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.crawlerInst.setMatrixAt(crawlerCount, this.tmpMat);
        this.tmpColor.set(def.primaryColor);
        this.crawlerInst.setColorAt(crawlerCount, this.tmpColor);
        crawlerCount += 1;
      }

      if (def.emitsGlow && glowCount < MAX_CRITTERS) {
        const pulse = (0.85 + 0.3 * Math.sin(elapsedSeconds * 5.2 + c.phase)) * fleeScale;
        this.tmpPos.set(c.x, bodyY + (def.id === 'dusk_firefly' ? -0.02 : 0.02), c.y);
        this.tmpQuat.setFromEuler(this.tmpEuler.set(0, yaw + elapsedSeconds * 1.1, 0));
        this.tmpScale.setScalar(pulse);
        this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.glowInst.setMatrixAt(glowCount, this.tmpMat);
        this.tmpColor.set(def.glowColor ?? PALETTE.fireflyGlow);
        this.glowInst.setColorAt(glowCount, this.tmpColor);
        glowCount += 1;
      }

      if ((c.state === 'alert' || c.state === 'fleeing') && alertCount < MAX_CRITTERS) {
        const popScale =
          (c.state === 'fleeing' ? 1.05 : 0.78 + Math.min(0.32, c.alertProgress * 0.32)) *
          Math.max(0.4, fleeScale);
        const bob = Math.sin(elapsedSeconds * 16 + i) * 0.025;
        this.tmpPos.set(c.x, bodyY + 0.24 + bob, c.y);
        this.tmpQuat.setFromEuler(this.tmpEuler.set(0, Math.PI * 0.25, 0));
        this.tmpScale.setScalar(popScale);
        this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.alertInst.setMatrixAt(alertCount, this.tmpMat);
        this.tmpColor.set(isFleeing ? PALETTE.hearthOrange : PALETTE.sunflowerGold);
        this.alertInst.setColorAt(alertCount, this.tmpColor);
        alertCount += 1;
      }
    }

    this.wingedInst.count = wingedCount;
    this.wingedInst.visible = wingedCount > 0;
    if (wingedCount > 0) {
      this.wingedInst.instanceMatrix.needsUpdate = true;
      if (this.wingedInst.instanceColor) this.wingedInst.instanceColor.needsUpdate = true;
    }

    this.crawlerInst.count = crawlerCount;
    this.crawlerInst.visible = crawlerCount > 0;
    if (crawlerCount > 0) {
      this.crawlerInst.instanceMatrix.needsUpdate = true;
      if (this.crawlerInst.instanceColor) this.crawlerInst.instanceColor.needsUpdate = true;
    }

    this.activeGlowCount = glowCount;
    this.glowInst.count = glowCount;
    this.glowInst.visible = glowCount > 0;
    if (glowCount > 0) {
      this.glowInst.instanceMatrix.needsUpdate = true;
      if (this.glowInst.instanceColor) this.glowInst.instanceColor.needsUpdate = true;
    }

    this.activeAlertCount = alertCount;
    this.alertInst.count = alertCount;
    this.alertInst.visible = alertCount > 0;
    if (alertCount > 0) {
      this.alertInst.instanceMatrix.needsUpdate = true;
      if (this.alertInst.instanceColor) this.alertInst.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    this.wingedGeom.dispose();
    this.crawlerGeom.dispose();
    this.glowGeom.dispose();
    this.alertGeom.dispose();
    this.bodyMat.dispose();
    this.glowMat.dispose();
    this.alertMat.dispose();
  }
}

import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import type { Direction } from '../sim/state';
import type { SharedLightingUniforms } from './LightingController';
import { PixelToonMaterial } from './PixelToonMaterial';
import { LAYER_OPAQUE, LAYER_OUTLINE, assignRenderLayers } from './layers';

function appendColoredBox(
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

function finalizeColoredGeometry(data: {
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

function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class CharacterRig {
  readonly root = new THREE.Group();
  readonly material: PixelToonMaterial;

  private readonly bodyPivot = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private facingYaw = 0;
  private targetYaw = 0;
  private walkPhase = 0;
  private idlePhase = 0;
  private currentSpeed = 0;
  private targetSpeed = 0;
  private strolling = false;

  constructor(sharedUniforms: SharedLightingUniforms) {
    this.material = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 200,
    });

    this.root.add(this.bodyPivot);

    // Torso, collar, belt, buckle, backpack, scarf
    const torsoData = { pos: [], norm: [], col: [], idx: [] };
    appendColoredBox(torsoData, 0, 0.54, 0, 0.42, 0.4, 0.26, PALETTE.springGrassMid);
    appendColoredBox(torsoData, 0, 0.71, 0.03, 0.28, 0.08, 0.24, PALETTE.creamPlaster);
    appendColoredBox(torsoData, 0, 0.41, 0, 0.44, 0.08, 0.28, PALETTE.warmCedar);
    appendColoredBox(torsoData, 0, 0.41, 0.145, 0.1, 0.08, 0.03, PALETTE.warmLantern);
    // Cozy scarf collar + back tail
    appendColoredBox(torsoData, 0, 0.74, 0, 0.36, 0.09, 0.3, PALETTE.roofTerracotta);
    appendColoredBox(torsoData, 0.08, 0.63, -0.15, 0.1, 0.18, 0.08, PALETTE.roofTerracotta);
    // Backpack + bedroll
    appendColoredBox(torsoData, 0, 0.56, -0.18, 0.32, 0.3, 0.14, PALETTE.warmCedar);
    appendColoredBox(torsoData, 0, 0.73, -0.19, 0.34, 0.1, 0.12, PALETTE.creamPlaster);
    appendColoredBox(torsoData, 0, 0.56, -0.255, 0.22, 0.07, 0.03, PALETTE.warmBark);
    const torsoGeom = finalizeColoredGeometry(torsoData);
    this.geometries.push(torsoGeom);
    const torsoMesh = new THREE.Mesh(torsoGeom, this.material);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.bodyPivot.add(torsoMesh);

    // Head, hair, expressive pixel eyes, wide straw sunhat + ribbon
    const headData = { pos: [], norm: [], col: [], idx: [] };
    appendColoredBox(headData, 0, 0.18, 0, 0.34, 0.32, 0.32, PALETTE.sand);
    // Hair back & sides
    appendColoredBox(headData, 0, 0.21, -0.06, 0.37, 0.26, 0.24, PALETTE.warmBark);
    // Crisp dark pixel eyes on +Z front face
    appendColoredBox(headData, -0.08, 0.18, 0.165, 0.055, 0.075, 0.025, '#2b2633');
    appendColoredBox(headData, 0.08, 0.18, 0.165, 0.055, 0.075, 0.025, '#2b2633');
    // Straw sunhat brim, ribbon & crown
    appendColoredBox(headData, 0, 0.34, 0, 0.66, 0.065, 0.66, PALETTE.sunflowerGold);
    appendColoredBox(headData, 0, 0.4, 0, 0.4, 0.06, 0.4, PALETTE.roofTerracotta);
    appendColoredBox(headData, 0, 0.49, 0, 0.36, 0.14, 0.36, PALETTE.sand);
    const headGeom = finalizeColoredGeometry(headData);
    this.geometries.push(headGeom);
    const headMesh = new THREE.Mesh(headGeom, this.material);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    this.headPivot.position.set(0, 0.76, 0);
    this.headPivot.add(headMesh);
    this.bodyPivot.add(this.headPivot);

    // Articulated arms
    const buildArm = (xOffset: number, pivot: THREE.Group) => {
      const armData = { pos: [], norm: [], col: [], idx: [] };
      appendColoredBox(armData, 0, -0.1, 0, 0.13, 0.22, 0.14, PALETTE.springGrassMid);
      appendColoredBox(armData, 0, -0.24, 0, 0.11, 0.09, 0.12, PALETTE.sand);
      const geom = finalizeColoredGeometry(armData);
      this.geometries.push(geom);
      const mesh = new THREE.Mesh(geom, this.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      pivot.position.set(xOffset, 0.7, 0);
      pivot.add(mesh);
      this.bodyPivot.add(pivot);
    };
    buildArm(-0.28, this.leftArmPivot);
    buildArm(0.28, this.rightArmPivot);

    // Articulated legs + boots
    const buildLeg = (xOffset: number, pivot: THREE.Group) => {
      const legData = { pos: [], norm: [], col: [], idx: [] };
      appendColoredBox(legData, 0, -0.11, 0, 0.15, 0.22, 0.16, PALETTE.slate);
      appendColoredBox(legData, 0, -0.27, 0.02, 0.16, 0.12, 0.2, PALETTE.wetTilled);
      const geom = finalizeColoredGeometry(legData);
      this.geometries.push(geom);
      const mesh = new THREE.Mesh(geom, this.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      pivot.position.set(xOffset, 0.34, 0);
      pivot.add(mesh);
      this.bodyPivot.add(pivot);
    };
    buildLeg(-0.11, this.leftLegPivot);
    buildLeg(0.11, this.rightLegPivot);

    assignRenderLayers(this.root, [LAYER_OPAQUE, LAYER_OUTLINE], true);
  }

  setPosition(x: number, y: number, z: number): void {
    this.root.position.set(x, y, z);
  }

  setMovement(vx: number, vz: number, strolling = false): void {
    const speed = Math.hypot(vx, vz);
    this.targetSpeed = speed;
    this.strolling = strolling;
    if (speed > 0.05) {
      this.targetYaw = Math.atan2(vx, vz);
    }
  }

  snapFacingYaw(yawRad: number): void {
    this.facingYaw = yawRad;
    this.targetYaw = yawRad;
    this.bodyPivot.rotation.y = yawRad;
  }

  getFacingDirection(): Direction {
    const norm = ((this.targetYaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    if (norm >= Math.PI * 0.25 && norm < Math.PI * 0.75) return 'east';
    if (norm >= Math.PI * 0.75 && norm < Math.PI * 1.25) return 'north';
    if (norm >= Math.PI * 1.25 && norm < Math.PI * 1.75) return 'west';
    return 'south';
  }

  getOcclusionTargetWorldPos(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(this.root.position.x, this.root.position.y + 0.62, this.root.position.z);
  }

  update(dt: number): void {
    const safeDt = Math.max(0, dt);
    const turnAlpha = 1 - Math.exp(-14 * safeDt);
    this.facingYaw += shortestAngleDiff(this.facingYaw, this.targetYaw) * turnAlpha;
    this.bodyPivot.rotation.y = this.facingYaw;

    const speedAlpha = 1 - Math.exp(-12 * safeDt);
    this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, this.targetSpeed, speedAlpha);

    const moveNorm = THREE.MathUtils.clamp(this.currentSpeed / 4.4, 0, 1);
    if (moveNorm > 0.04) {
      const cadence = this.strolling ? 8.5 : 13.5;
      this.walkPhase += safeDt * cadence * Math.max(0.45, moveNorm);
      const swing = Math.sin(this.walkPhase) * 0.72 * moveNorm;
      const bob = Math.abs(Math.sin(this.walkPhase)) * 0.08 * moveNorm;
      const lean = (this.strolling ? 0.05 : 0.11) * moveNorm;

      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
      this.leftArmPivot.rotation.x = -swing * 0.85;
      this.rightArmPivot.rotation.x = swing * 0.85;
      this.bodyPivot.position.y = bob;
      this.bodyPivot.rotation.x = lean;
      this.headPivot.position.y = 0.76 + bob * 0.15;
    } else {
      this.idlePhase += safeDt * 2.4;
      const relax = 1 - Math.exp(-14 * safeDt);
      this.leftLegPivot.rotation.x *= 1 - relax;
      this.rightLegPivot.rotation.x *= 1 - relax;
      this.leftArmPivot.rotation.x *= 1 - relax;
      this.rightArmPivot.rotation.x *= 1 - relax;
      this.bodyPivot.rotation.x *= 1 - relax;
      const breath = Math.sin(this.idlePhase) * 0.015;
      this.bodyPivot.position.y = breath * 0.5;
      this.headPivot.position.y = 0.76 + breath;
    }
  }

  dispose(): void {
    for (const geom of this.geometries) {
      geom.dispose();
    }
    this.material.dispose();
  }
}

import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import type { FishingPhase } from '../sim/fishing';
import type { Direction, ToolTier } from '../sim/state';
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

function toolMetalColor(tier: ToolTier): string {
  if (tier === 2) {
    return PALETTE.sunflowerGold;
  }
  if (tier === 1) {
    return PALETTE.autumnOchre;
  }
  return PALETTE.stone;
}

function buildToolPropGeometry(toolId: string, tier: ToolTier): THREE.BufferGeometry {
  const data = { pos: [] as number[], norm: [] as number[], col: [] as number[], idx: [] as number[] };
  const metal = toolMetalColor(tier);
  const darkMetal = tier === 2 ? PALETTE.warmLantern : tier === 1 ? PALETTE.roofTerracotta : PALETTE.darkStone;

  if (toolId === 'tool_watering_can') {
    const body = tier === 2 ? PALETTE.sunflowerGold : tier === 1 ? PALETTE.autumnOchre : PALETTE.waterMid;
    const rim = tier === 2 ? PALETTE.warmLantern : tier === 1 ? PALETTE.warmCedar : PALETTE.waterShallow;
    appendColoredBox(data, 0, -0.06, 0.14, 0.2, 0.18, 0.22, body);
    appendColoredBox(data, 0, 0.04, 0.14, 0.16, 0.04, 0.18, rim);
    appendColoredBox(data, 0, 0.03, 0.01, 0.05, 0.12, 0.06, darkMetal);
    appendColoredBox(data, 0, -0.03, 0.31, 0.05, 0.05, 0.16, body);
    appendColoredBox(data, 0, 0.0, 0.4, 0.09, 0.09, 0.05, rim);
    return finalizeColoredGeometry(data);
  }

  // Shared cedar wooden handle pointing forward (+Z)
  const handleLen = toolId === 'tool_fishing_rod' ? 0.72 : 0.46;
  appendColoredBox(data, 0, 0, handleLen * 0.45, 0.055, 0.055, handleLen, PALETTE.warmCedar);

  if (toolId === 'tool_hoe') {
    appendColoredBox(data, 0, -0.03, handleLen * 0.9, 0.14, 0.14, 0.06, metal);
    appendColoredBox(data, 0, -0.1, handleLen * 0.9, 0.14, 0.06, 0.07, darkMetal);
  } else if (toolId === 'tool_axe') {
    appendColoredBox(data, 0, 0.02, handleLen * 0.88, 0.07, 0.18, 0.14, metal);
    appendColoredBox(data, 0, -0.06, handleLen * 0.92, 0.05, 0.09, 0.12, darkMetal);
  } else if (toolId === 'tool_pickaxe') {
    appendColoredBox(data, 0, 0.0, handleLen * 0.9, 0.34, 0.065, 0.07, metal);
    appendColoredBox(data, -0.17, -0.03, handleLen * 0.9, 0.07, 0.06, 0.05, darkMetal);
    appendColoredBox(data, 0.17, -0.03, handleLen * 0.9, 0.07, 0.06, 0.05, darkMetal);
  } else if (toolId === 'tool_sickle') {
    appendColoredBox(data, 0.06, 0.0, handleLen * 0.9, 0.16, 0.05, 0.07, metal);
    appendColoredBox(data, 0.14, 0.0, handleLen * 0.78, 0.06, 0.05, 0.18, darkMetal);
  } else if (toolId === 'tool_bug_net') {
    appendColoredBox(data, 0, 0.01, handleLen * 0.88, 0.075, 0.075, 0.06, PALETTE.sunflowerGold);
    appendColoredBox(data, -0.14, 0.01, handleLen * 1.14, 0.04, 0.04, 0.26, PALETTE.warmBark);
    appendColoredBox(data, 0.14, 0.01, handleLen * 1.14, 0.04, 0.04, 0.26, PALETTE.warmBark);
    appendColoredBox(data, 0, 0.01, handleLen * 0.92, 0.3, 0.04, 0.04, PALETTE.warmCedar);
    appendColoredBox(data, 0, 0.01, handleLen * 1.36, 0.3, 0.04, 0.04, PALETTE.warmCedar);
    appendColoredBox(data, 0, -0.07, handleLen * 1.14, 0.24, 0.13, 0.22, PALETTE.creamPlaster);
    appendColoredBox(data, 0, -0.15, handleLen * 1.14, 0.16, 0.07, 0.14, PALETTE.snowShadow);
  } else {
    const tipColor = tier >= 1 ? PALETTE.sunflowerGold : PALETTE.sand;
    appendColoredBox(data, 0, 0.01, handleLen * 0.94, 0.04, 0.04, 0.24, tipColor);
    appendColoredBox(data, 0, -0.04, 0.08, 0.07, 0.07, 0.07, darkMetal);
  }

  return finalizeColoredGeometry(data);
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
  private readonly handAnchor = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly toolGeometries = new Map<string, THREE.BufferGeometry>();
  private readonly handToolMesh: THREE.Mesh;

  private facingYaw = 0;
  private targetYaw = 0;
  private baseBodyPitch = 0;
  private walkPhase = 0;
  private lastStepHalfCycle = 0;
  private idlePhase = 0;
  private currentSpeed = 0;
  private targetSpeed = 0;
  private strolling = false;

  private swingElapsed = 0;
  private swingDuration = 0;
  private swingToolId = '';

  private fishingPhase: FishingPhase = 'idle';
  private fishingPower = 0;
  private fishingPhaseElapsed = 0;
  private sitting = false;

  constructor(sharedUniforms: SharedLightingUniforms) {
    this.material = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 200,
    });

    this.bodyPivot.rotation.order = 'YXZ';
    this.root.add(this.bodyPivot);

    // Torso, vest trim, collar, belt, buckle, backpack, scarf
    const torsoData = { pos: [], norm: [], col: [], idx: [] };
    appendColoredBox(torsoData, 0, 0.54, 0, 0.42, 0.4, 0.26, PALETTE.springGrassMid);
    appendColoredBox(torsoData, 0, 0.55, 0.01, 0.44, 0.32, 0.22, PALETTE.springLeafDark);
    appendColoredBox(torsoData, 0, 0.54, 0.03, 0.22, 0.34, 0.24, PALETTE.springGrassMid);
    appendColoredBox(torsoData, -0.14, 0.62, 0.02, 0.07, 0.26, 0.28, PALETTE.warmCedar);
    appendColoredBox(torsoData, 0.14, 0.62, 0.02, 0.07, 0.26, 0.28, PALETTE.warmCedar);
    appendColoredBox(torsoData, 0, 0.71, 0.03, 0.3, 0.08, 0.25, PALETTE.creamPlaster);
    appendColoredBox(torsoData, 0, 0.41, 0, 0.45, 0.08, 0.29, PALETTE.warmBark);
    appendColoredBox(torsoData, 0, 0.41, 0.15, 0.11, 0.09, 0.035, PALETTE.sunflowerGold);
    // Cozy scarf collar + back tail
    appendColoredBox(torsoData, 0, 0.74, 0, 0.38, 0.095, 0.31, PALETTE.mapleCrimson);
    appendColoredBox(torsoData, 0.09, 0.63, -0.15, 0.11, 0.19, 0.08, PALETTE.roofTerracotta);
    // Backpack + bedroll
    appendColoredBox(torsoData, 0, 0.56, -0.18, 0.33, 0.3, 0.14, PALETTE.warmCedar);
    appendColoredBox(torsoData, 0, 0.73, -0.19, 0.35, 0.1, 0.12, PALETTE.creamPlaster);
    appendColoredBox(torsoData, 0, 0.56, -0.255, 0.22, 0.07, 0.03, PALETTE.warmBark);
    const torsoGeom = finalizeColoredGeometry(torsoData);
    this.geometries.push(torsoGeom);
    const torsoMesh = new THREE.Mesh(torsoGeom, this.material);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.bodyPivot.add(torsoMesh);

    // Head, hair, expressive pixel eyes, wide straw sunhat + contrasting brim & ribbon
    const headData = { pos: [], norm: [], col: [], idx: [] };
    appendColoredBox(headData, 0, 0.18, 0, 0.34, 0.32, 0.32, PALETTE.sand);
    // Hair back & sides
    appendColoredBox(headData, 0, 0.21, -0.06, 0.37, 0.26, 0.24, PALETTE.warmBark);
    // Crisp dark pixel eyes on +Z front face
    appendColoredBox(headData, -0.08, 0.18, 0.165, 0.055, 0.075, 0.025, '#2b2633');
    appendColoredBox(headData, 0.08, 0.18, 0.165, 0.055, 0.075, 0.025, '#2b2633');
    appendColoredBox(headData, 0, 0.301, 0, 0.68, 0.028, 0.68, PALETTE.warmCedar);
    appendColoredBox(headData, 0, 0.342, 0, 0.65, 0.055, 0.65, PALETTE.sunflowerGold);
    appendColoredBox(headData, 0, 0.402, 0, 0.42, 0.068, 0.42, PALETTE.mapleCrimson);
    appendColoredBox(headData, 0.18, 0.405, 0.19, 0.09, 0.075, 0.05, PALETTE.creamPlaster);
    appendColoredBox(headData, 0, 0.495, 0, 0.36, 0.14, 0.36, PALETTE.sand);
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

    this.handAnchor.position.set(0, -0.25, 0.04);
    this.rightArmPivot.add(this.handAnchor);

    const placeholderTool = buildToolPropGeometry('tool_hoe', 0);
    this.toolGeometries.set('tool_hoe:0', placeholderTool);
    this.handToolMesh = new THREE.Mesh(placeholderTool, this.material);
    this.handToolMesh.castShadow = true;
    this.handToolMesh.receiveShadow = true;

    assignRenderLayers(this.root, [LAYER_OPAQUE, LAYER_OUTLINE], true);
    assignRenderLayers(this.handToolMesh, [LAYER_OPAQUE, LAYER_OUTLINE], false);
  }

  setPosition(x: number, y: number, z: number): void {
    this.root.position.set(x, y, z);
  }

  setMovement(vx: number, vz: number, strolling = false): void {
    const speed = Math.hypot(vx, vz);
    this.targetSpeed = speed;
    this.strolling = strolling;
    if (speed > 0.05 && !this.isSwinging()) {
      this.targetYaw = Math.atan2(vx, vz);
    }
  }

  snapFacingYaw(yawRad: number): void {
    this.facingYaw = yawRad;
    this.targetYaw = yawRad;
    this.bodyPivot.rotation.y = yawRad;
  }

  faceWorldPoint(targetX: number, targetZ: number): void {
    const dx = targetX - this.root.position.x;
    const dz = targetZ - this.root.position.z;
    if (Math.hypot(dx, dz) > 0.05) {
      this.snapFacingYaw(Math.atan2(dx, dz));
    }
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

  setSitting(sitting: boolean): void {
    this.sitting = sitting;
  }

  setFishingPose(
    phase: FishingPhase,
    castPower = 0,
    targetX?: number,
    targetZ?: number,
    toolTier: ToolTier = 0,
  ): void {
    if (phase !== this.fishingPhase) {
      this.fishingPhaseElapsed = 0;
    }
    this.fishingPhase = phase;
    this.fishingPower = castPower;

    const active = phase !== 'idle' && phase !== 'escaped';
    if (active) {
      if (targetX !== undefined && targetZ !== undefined) {
        this.faceWorldPoint(targetX, targetZ);
      }
      const cacheKey = `tool_fishing_rod:${toolTier}`;
      let geom = this.toolGeometries.get(cacheKey);
      if (!geom) {
        geom = buildToolPropGeometry('tool_fishing_rod', toolTier);
        this.toolGeometries.set(cacheKey, geom);
      }
      this.handToolMesh.geometry = geom;
      if (this.handToolMesh.parent !== this.handAnchor) {
        this.handAnchor.add(this.handToolMesh);
      }
    } else if (!this.isSwinging() && this.handToolMesh.parent === this.handAnchor) {
      this.handAnchor.remove(this.handToolMesh);
      this.rightArmPivot.rotation.set(0, 0, 0);
      this.leftArmPivot.rotation.set(0, 0, 0);
      this.handAnchor.rotation.set(0, 0, 0);
      this.baseBodyPitch = 0;
      this.bodyPivot.rotation.x = 0;
    }
  }

  getFishingRodTipWorldPos(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return out.set(0, 0.01, 0.78).applyMatrix4(this.handAnchor.matrixWorld);
  }

  triggerToolSwing(
    toolId: string,
    targetX?: number,
    targetZ?: number,
    tier: ToolTier = 0,
  ): void {
    if (targetX !== undefined && targetZ !== undefined) {
      this.faceWorldPoint(targetX, targetZ);
    }

    const cacheKey = `${toolId}:${tier}`;
    let geom = this.toolGeometries.get(cacheKey);
    if (!geom) {
      geom = buildToolPropGeometry(toolId, tier);
      this.toolGeometries.set(cacheKey, geom);
    }
    this.handToolMesh.geometry = geom;
    if (this.handToolMesh.parent !== this.handAnchor) {
      this.handAnchor.add(this.handToolMesh);
    }

    this.swingToolId = toolId;
    this.swingElapsed = 0;
    this.swingDuration = toolId === 'tool_watering_can' ? 0.34 : 0.25;
  }

  isSwinging(): boolean {
    return this.swingDuration > 0 && this.swingElapsed < this.swingDuration;
  }

  update(dt: number, onStep?: () => void): boolean {
    const safeDt = Math.max(0, dt);
    const turnAlpha = 1 - Math.exp(-14 * safeDt);
    this.facingYaw += shortestAngleDiff(this.facingYaw, this.targetYaw) * turnAlpha;
    this.bodyPivot.rotation.y = this.facingYaw;

    const speedAlpha = 1 - Math.exp(-12 * safeDt);
    this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, this.targetSpeed, speedAlpha);

    let stepped = false;
    const moveNorm = THREE.MathUtils.clamp(this.currentSpeed / 4.4, 0, 1);
    if (moveNorm > 0.04) {
      const cadence = this.strolling ? 8.5 : 13.5;
      this.walkPhase += safeDt * cadence * Math.max(0.45, moveNorm);
      const halfCycle = Math.floor(this.walkPhase / Math.PI);
      if (halfCycle !== this.lastStepHalfCycle && moveNorm > 0.15) {
        this.lastStepHalfCycle = halfCycle;
        stepped = true;
        onStep?.();
      }
      const swing = Math.sin(this.walkPhase) * 0.72 * moveNorm;
      const bob = Math.abs(Math.sin(this.walkPhase)) * 0.08 * moveNorm;
      const lean = (this.strolling ? 0.05 : 0.11) * moveNorm;

      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
      this.leftArmPivot.rotation.x = -swing * 0.85;
      this.rightArmPivot.rotation.x = swing * 0.85;
      this.bodyPivot.position.y = bob;
      this.baseBodyPitch = lean;
      this.headPivot.position.y = 0.76 + bob * 0.15;
    } else if (this.sitting) {
      this.idlePhase += safeDt * 1.8;
      const relax = 1 - Math.exp(-14 * safeDt);
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, -1.42, relax);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, -1.42, relax);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.38, relax);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.38, relax);
      this.baseBodyPitch = THREE.MathUtils.lerp(this.baseBodyPitch, -0.05, relax);
      const breath = Math.sin(this.idlePhase) * 0.012;
      this.bodyPivot.position.y = 0.1 + breath * 0.5;
      this.headPivot.position.y = 0.76 + breath;
    } else {
      this.idlePhase += safeDt * 2.4;
      const relax = 1 - Math.exp(-14 * safeDt);
      this.leftLegPivot.rotation.x *= 1 - relax;
      this.rightLegPivot.rotation.x *= 1 - relax;
      this.leftArmPivot.rotation.x *= 1 - relax;
      this.rightArmPivot.rotation.x *= 1 - relax;
      this.baseBodyPitch *= 1 - relax;
      const breath = Math.sin(this.idlePhase) * 0.015;
      this.bodyPivot.position.y = breath * 0.5;
      this.headPivot.position.y = 0.76 + breath;
    }

    const fishingActive = this.fishingPhase !== 'idle' && this.fishingPhase !== 'escaped';
    if (fishingActive) {
      this.swingDuration = 0;
      this.swingElapsed = 0;
      this.fishingPhaseElapsed += safeDt;
      if (this.fishingPhase === 'charging') {
        this.rightArmPivot.rotation.set(-1.55 - this.fishingPower * 0.48, 0, 0);
        this.leftArmPivot.rotation.set(-0.22, 0, 0);
        this.handAnchor.rotation.set(-0.2, 0, 0);
        this.bodyPivot.rotation.x = -0.08 - this.fishingPower * 0.06;
      } else if (this.fishingPhase === 'casting') {
        const ct = Math.min(1, this.fishingPhaseElapsed / 0.25);
        this.rightArmPivot.rotation.set(THREE.MathUtils.lerp(-2.0, -0.82, ct), 0, 0);
        this.leftArmPivot.rotation.set(-0.22, 0, 0);
        this.handAnchor.rotation.set(THREE.MathUtils.lerp(-0.1, -0.18, ct), 0, 0);
        this.bodyPivot.rotation.x = THREE.MathUtils.lerp(-0.1, 0.08, ct);
      } else if (this.fishingPhase === 'waiting_bite') {
        this.rightArmPivot.rotation.set(-0.84 + Math.sin(this.fishingPhaseElapsed * 1.8) * 0.025, 0, 0);
        this.leftArmPivot.rotation.set(-0.18, 0, 0);
        this.handAnchor.rotation.set(-0.18, 0, 0);
        this.bodyPivot.rotation.x = this.baseBodyPitch;
      } else if (this.fishingPhase === 'bite_alert') {
        this.rightArmPivot.rotation.set(-1.12 + Math.sin(this.fishingPhaseElapsed * 28) * 0.09, 0, 0);
        this.leftArmPivot.rotation.set(-0.48, 0, 0);
        this.handAnchor.rotation.set(-0.25, 0, 0);
        this.bodyPivot.rotation.x = -0.09;
      } else if (this.fishingPhase === 'reeling') {
        this.rightArmPivot.rotation.set(-1.18 + Math.sin(this.fishingPhaseElapsed * 14) * 0.08, 0, 0);
        this.leftArmPivot.rotation.set(-0.68 + Math.cos(this.fishingPhaseElapsed * 14) * 0.06, 0, 0);
        this.handAnchor.rotation.set(-0.22, 0, 0);
        this.bodyPivot.rotation.x = -0.1;
      } else {
        this.rightArmPivot.rotation.set(-1.5, 0, 0);
        this.leftArmPivot.rotation.set(-0.4, 0, 0);
        this.handAnchor.rotation.set(-0.1, 0, 0);
        this.bodyPivot.rotation.x = this.baseBodyPitch;
      }
    } else if (this.swingDuration > 0) {
      this.swingElapsed += safeDt;
      const t = Math.min(1, this.swingElapsed / this.swingDuration);
      let swingPitch = 0;
      if (t >= 1) {
        this.swingDuration = 0;
        this.swingElapsed = 0;
        this.rightArmPivot.rotation.set(0, 0, 0);
        this.handAnchor.rotation.set(0, 0, 0);
        if (this.handToolMesh.parent === this.handAnchor) {
          this.handAnchor.remove(this.handToolMesh);
        }
      } else if (this.swingToolId === 'tool_watering_can') {
        const arc = Math.sin(t * Math.PI);
        this.rightArmPivot.rotation.set(-0.95 * arc, 0, 0);
        this.handAnchor.rotation.set(0.65 * arc, 0, 0);
        swingPitch = arc * 0.16;
      } else if (this.swingToolId === 'tool_sickle') {
        const sweep = (t - 0.5) * 2.1;
        this.rightArmPivot.rotation.set(-0.85, sweep * 0.85, -0.45);
        this.handAnchor.rotation.set(0, -sweep * 0.35, 0);
        swingPitch = Math.sin(t * Math.PI) * 0.14;
      } else if (this.swingToolId === 'tool_bug_net') {
        const sweep = Math.sin(t * Math.PI * 1.15 - 0.35);
        this.rightArmPivot.rotation.set(-0.92, sweep * 0.95, -0.35);
        this.handAnchor.rotation.set(0.15, -sweep * 0.25, 0);
        swingPitch = Math.sin(t * Math.PI) * 0.16;
      } else {
        const windUp = t < 0.32 ? -2.05 * (t / 0.32) : THREE.MathUtils.lerp(-2.05, 0.38, (t - 0.32) / 0.68);
        this.rightArmPivot.rotation.set(windUp, 0, 0);
        this.handAnchor.rotation.set(0.18, 0, 0);
        swingPitch = Math.sin(t * Math.PI) * 0.24;
      }
      this.bodyPivot.rotation.x = this.baseBodyPitch + swingPitch;
    } else {
      this.bodyPivot.rotation.x = this.baseBodyPitch;
    }

    return stepped;
  }

  dispose(): void {
    for (const geom of this.geometries) {
      geom.dispose();
    }
    for (const geom of this.toolGeometries.values()) {
      geom.dispose();
    }
    this.toolGeometries.clear();
    this.material.dispose();
  }
}

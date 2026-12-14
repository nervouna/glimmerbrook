import * as THREE from 'three';
import { DEFAULT_APPEARANCE, type Appearance } from '../content/appearance';
import { BOOT, coat, face, sleeve, type Block } from '../content/farmerArt';
import { farmerGeometry } from './FarmerGeometry';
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

  private appearance: Appearance;
  private readonly torso: THREE.Mesh;
  private readonly head: THREE.Mesh;
  private readonly arms: THREE.Mesh[];
  private readonly legs: THREE.Mesh[];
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

  constructor(sharedUniforms: SharedLightingUniforms, look: Appearance = DEFAULT_APPEARANCE) {
    this.appearance = { ...look };
    this.material = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 200,
    });

    this.bodyPivot.rotation.order = 'YXZ';
    this.root.add(this.bodyPivot);

    this.torso = this.attach(this.bodyPivot, coat(look));
    this.headPivot.position.set(0, 0.76, 0);
    this.head = this.attach(this.headPivot, face(look));
    this.leftArmPivot.position.set(-0.28, 0.7, 0);
    this.rightArmPivot.position.set(0.28, 0.7, 0);
    this.arms = [
      this.attach(this.leftArmPivot, sleeve(look)),
      this.attach(this.rightArmPivot, sleeve(look)),
    ];
    this.leftLegPivot.position.set(-0.11, 0.34, 0);
    this.rightLegPivot.position.set(0.11, 0.34, 0);
    this.legs = [
      this.attach(this.leftLegPivot, BOOT),
      this.attach(this.rightLegPivot, BOOT),
    ];
    this.bodyPivot.add(this.headPivot, this.leftArmPivot, this.rightArmPivot, this.leftLegPivot, this.rightLegPivot);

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

  private attach(pivot: THREE.Group, blocks: Block[]): THREE.Mesh {
    const mesh = new THREE.Mesh(farmerGeometry(blocks), this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    pivot.add(mesh);
    return mesh;
  }

  setAppearance(look: Appearance): boolean {
    const previous = this.appearance;
    const skinChanged = previous.skin !== look.skin;
    const coatChanged = previous.outfit !== look.outfit;
    const headChanged = skinChanged || previous.hair !== look.hair ||
      previous.tint !== look.tint || previous.hat !== look.hat;
    if (!headChanged && !coatChanged) return false;

    function replace(part: THREE.Mesh, blocks: Block[]) {
      part.geometry.dispose();
      part.geometry = farmerGeometry(blocks);
    }

    if (headChanged) replace(this.head, face(look));
    if (coatChanged) replace(this.torso, coat(look));
    if (skinChanged || coatChanged) {
      for (const arm of this.arms) replace(arm, sleeve(look));
    }
    this.appearance = { ...look };
    return true;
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
      const relax = 1 - Math.exp(-14 * safeDt);
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, -1.42, relax);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, -1.42, relax);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.38, relax);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.38, relax);
      this.baseBodyPitch = THREE.MathUtils.lerp(this.baseBodyPitch, -0.05, relax);
      this.bodyPivot.position.y = 0.1;
      this.headPivot.position.y = 0.76;
    } else {
      const relax = 1 - Math.exp(-14 * safeDt);
      this.leftLegPivot.rotation.x *= 1 - relax;
      this.rightLegPivot.rotation.x *= 1 - relax;
      this.leftArmPivot.rotation.x *= 1 - relax;
      this.rightArmPivot.rotation.x *= 1 - relax;
      this.baseBodyPitch *= 1 - relax;
      this.bodyPivot.position.y = 0;
      this.headPivot.position.y = 0.76;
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

    if (this.rightArmPivot.rotation.x < -1.15) {
      const lift = THREE.MathUtils.smoothstep(-this.rightArmPivot.rotation.x, 1.15, 1.62);
      const wristTurn = !fishingActive && this.swingToolId === 'tool_pickaxe' ? 0.54 : 0.34;
      this.rightArmPivot.rotation.z = lift * 0.39;
      this.handAnchor.rotation.y = lift * wristTurn;
    }

    const resting = moveNorm <= 0.04 && !fishingActive && !this.isSwinging();
    this.idlePhase = resting ? (this.idlePhase + safeDt) % 9 : 0;
    const glance = Math.max(0, 1 - Math.abs(this.idlePhase - 4));
    const turn = THREE.MathUtils.clamp(shortestAngleDiff(this.facingYaw, this.targetYaw), -0.14, 0.14);
    const follow = 1 - Math.exp(-10 * safeDt);
    const pitch = -this.bodyPivot.rotation.x * 0.35 - glance * 0.05;
    this.headPivot.rotation.y = THREE.MathUtils.lerp(this.headPivot.rotation.y, turn + glance * 0.14, follow);
    this.headPivot.rotation.x = THREE.MathUtils.lerp(this.headPivot.rotation.x, pitch, follow);
    return stepped;
  }

  dispose(): void {
    for (const part of [this.torso, this.head, ...this.arms, ...this.legs]) {
      part.geometry.dispose();
    }
    for (const geom of this.toolGeometries.values()) {
      geom.dispose();
    }
    this.toolGeometries.clear();
    this.material.dispose();
  }
}

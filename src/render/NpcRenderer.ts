import * as THREE from 'three';
import { NPC_IDS, type NpcId } from '../content/npcs';
import { PALETTE } from '../content/palette';
import { samplePlayerGroundY } from '../game/collision';
import { ensureZone } from '../sim/grid';
import { getCompletableRequestForNpc } from '../sim/quests';
import type { Direction, WorldState, ZoneId } from '../sim/state';
import type { SharedLightingUniforms } from './LightingController';
import { PixelToonMaterial } from './PixelToonMaterial';
import { LAYER_EMISSIVE, LAYER_OPAQUE, LAYER_OUTLINE, assignRenderLayers } from './layers';

interface GeometryBuffers {
  pos: number[];
  norm: number[];
  col: number[];
  idx: number[];
}

function createBuffers(): GeometryBuffers {
  return { pos: [], norm: [], col: [], idx: [] };
}

function appendColoredBox(
  target: GeometryBuffers,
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

function finalizeColoredGeometry(data: GeometryBuffers): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(data.norm, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(data.col, 3));
  geom.setIndex(data.idx);
  geom.computeBoundingSphere();
  return geom;
}

function directionToYawRad(dir: Direction): number {
  switch (dir) {
    case 'east':
      return Math.PI * 0.5;
    case 'north':
      return Math.PI;
    case 'west':
      return Math.PI * 1.5;
    default:
      return 0;
  }
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

const SKIN_MAIN = '#f5c496';
const INK_DARK = '#2e2438';
const HAIR_CHESTNUT = '#9e5232';
const HAIR_DEEP_BROWN = '#472a20';
const SHIRT_DARK_SLATE = '#2a3040';
const SMOCK_DEEP_TEAL = '#244d5c';
const CREAM_BRIGHT = '#faf6ee';

interface VillagerPaletteSpec {
  shirtColor: string;
  pantsColor: string;
  bootColor: string;
  torsoWidth: number;
  armXOffset: number;
  outlineId: number;
}

const VILLAGER_SPECS: Record<NpcId, VillagerPaletteSpec> = {
  mina: {
    shirtColor: PALETTE.creamPlaster,
    pantsColor: PALETTE.springLeafDark,
    bootColor: PALETTE.warmBark,
    torsoWidth: 0.4,
    armXOffset: 0.27,
    outlineId: 211,
  },
  bram: {
    shirtColor: SHIRT_DARK_SLATE,
    pantsColor: PALETTE.darkStone,
    bootColor: PALETTE.wetTilled,
    torsoWidth: 0.46,
    armXOffset: 0.3,
    outlineId: 212,
  },
  sora: {
    shirtColor: PALETTE.waterMid,
    pantsColor: PALETTE.slate,
    bootColor: PALETTE.warmBark,
    torsoWidth: 0.4,
    armXOffset: 0.27,
    outlineId: 213,
  },
  oren: {
    shirtColor: PALETTE.winterPine,
    pantsColor: PALETTE.warmBark,
    bootColor: PALETTE.wetTilled,
    torsoWidth: 0.42,
    armXOffset: 0.28,
    outlineId: 214,
  },
};

function populateVillagerTorso(id: NpcId, torso: GeometryBuffers): void {
  const spec = VILLAGER_SPECS[id];
  if (id === 'mina') {
    appendColoredBox(torso, 0, 0.54, 0, 0.4, 0.4, 0.25, PALETTE.creamPlaster);
    appendColoredBox(torso, 0, 0.51, 0.015, 0.38, 0.34, 0.24, PALETTE.springGrassMid);
    appendColoredBox(torso, 0, 0.41, 0.135, 0.22, 0.12, 0.03, PALETTE.springLeafDark);
    // Terracotta bandana scarf + knot + tails
    appendColoredBox(torso, 0, 0.72, 0, 0.34, 0.09, 0.28, PALETTE.roofTerracotta);
    appendColoredBox(torso, 0, 0.61, 0.145, 0.12, 0.15, 0.04, PALETTE.roofTerracotta);
    // Braided chestnut hair pigtails hanging over front/back shoulders
    appendColoredBox(torso, -0.17, 0.56, 0.11, 0.09, 0.28, 0.09, HAIR_CHESTNUT);
    appendColoredBox(torso, 0.17, 0.58, 0.08, 0.09, 0.24, 0.09, HAIR_CHESTNUT);
    return;
  }

  if (id === 'bram') {
    appendColoredBox(torso, 0, 0.54, 0, spec.torsoWidth, 0.42, 0.28, SHIRT_DARK_SLATE);
    // Cedar leather smithing apron + straps + gold brass buckles
    appendColoredBox(torso, 0, 0.48, 0.04, 0.42, 0.3, 0.24, PALETTE.warmCedar);
    appendColoredBox(torso, -0.13, 0.65, 0.145, 0.07, 0.18, 0.03, PALETTE.warmBark);
    appendColoredBox(torso, 0.13, 0.65, 0.145, 0.07, 0.18, 0.03, PALETTE.warmBark);
    appendColoredBox(torso, -0.13, 0.57, 0.16, 0.06, 0.06, 0.02, PALETTE.sunflowerGold);
    appendColoredBox(torso, 0.13, 0.57, 0.16, 0.06, 0.06, 0.02, PALETTE.sunflowerGold);
    return;
  }

  if (id === 'sora') {
    appendColoredBox(torso, 0, 0.54, 0, spec.torsoWidth, 0.4, 0.25, PALETTE.waterMid);
    appendColoredBox(torso, 0, 0.42, 0, 0.42, 0.14, 0.26, SMOCK_DEEP_TEAL);
    // Cozy cream scarf collar + front drape
    appendColoredBox(torso, 0, 0.73, 0, 0.36, 0.1, 0.29, CREAM_BRIGHT);
    appendColoredBox(torso, 0.06, 0.57, 0.145, 0.1, 0.22, 0.04, PALETTE.creamPlaster);
    return;
  }

  // Elder Oren: forest-green cardigan + ochre vest + cream shirt collar
  appendColoredBox(torso, 0, 0.54, 0, spec.torsoWidth, 0.4, 0.26, PALETTE.winterPine);
  appendColoredBox(torso, 0, 0.54, 0.09, 0.2, 0.36, 0.11, PALETTE.autumnOchre);
  appendColoredBox(torso, 0, 0.68, 0.11, 0.14, 0.1, 0.08, PALETTE.creamPlaster);
}

function populateVillagerHead(id: NpcId, head: GeometryBuffers): void {
  appendColoredBox(head, 0, 0.18, 0, 0.34, 0.32, 0.32, SKIN_MAIN);
  appendColoredBox(head, -0.08, 0.18, 0.165, 0.055, 0.065, 0.025, INK_DARK);
  appendColoredBox(head, 0.08, 0.18, 0.165, 0.055, 0.065, 0.025, INK_DARK);

  if (id === 'mina') {
    // Braided brown hair crown, bangs, back hair + pink cherry blossom clip
    appendColoredBox(head, 0, 0.33, -0.01, 0.38, 0.1, 0.36, HAIR_CHESTNUT);
    appendColoredBox(head, 0, 0.22, -0.07, 0.38, 0.28, 0.24, HAIR_CHESTNUT);
    appendColoredBox(head, 0, 0.28, 0.155, 0.32, 0.08, 0.04, HAIR_CHESTNUT);
    appendColoredBox(head, 0.15, 0.27, 0.15, 0.09, 0.09, 0.04, PALETTE.blossomPink);
    appendColoredBox(head, 0.15, 0.27, 0.175, 0.04, 0.04, 0.02, PALETTE.blossomLight);
    return;
  }

  if (id === 'bram') {
    // Slate hair + silver temple streaks + thick dark brows & beard
    appendColoredBox(head, 0, 0.33, -0.02, 0.37, 0.09, 0.34, PALETTE.slate);
    appendColoredBox(head, 0, 0.23, -0.08, 0.37, 0.22, 0.2, PALETTE.slate);
    appendColoredBox(head, -0.185, 0.21, 0.02, 0.03, 0.1, 0.1, PALETTE.stone);
    appendColoredBox(head, 0.185, 0.21, 0.02, 0.03, 0.1, 0.1, PALETTE.stone);
    appendColoredBox(head, -0.08, 0.235, 0.165, 0.09, 0.035, 0.025, HAIR_DEEP_BROWN);
    appendColoredBox(head, 0.08, 0.235, 0.165, 0.09, 0.035, 0.025, HAIR_DEEP_BROWN);
    appendColoredBox(head, 0, 0.08, 0.14, 0.34, 0.14, 0.1, HAIR_DEEP_BROWN);
    appendColoredBox(head, 0, 0.03, 0.06, 0.32, 0.1, 0.24, HAIR_DEEP_BROWN);
    return;
  }

  if (id === 'sora') {
    // Spiky indigo hair + tilted ochre painter's beret + tiny tucked brush
    appendColoredBox(head, 0, 0.22, -0.06, 0.39, 0.28, 0.26, PALETTE.nightAmbient);
    appendColoredBox(head, 0.18, 0.24, 0.04, 0.1, 0.16, 0.18, SHIRT_DARK_SLATE);
    appendColoredBox(head, 0, 0.29, 0.145, 0.34, 0.07, 0.05, PALETTE.nightAmbient);
    appendColoredBox(head, -0.02, 0.37, -0.01, 0.48, 0.1, 0.44, PALETTE.autumnOchre);
    appendColoredBox(head, -0.04, 0.44, -0.02, 0.36, 0.08, 0.34, PALETTE.warmCedar);
    appendColoredBox(head, -0.05, 0.49, -0.02, 0.06, 0.04, 0.06, PALETTE.warmBark);
    return;
  }

  // Elder Oren: fluffy silver-white hair, full beard & brows + golden wire spectacles
  appendColoredBox(head, 0, 0.34, -0.02, 0.4, 0.11, 0.36, PALETTE.snowHighlight);
  appendColoredBox(head, 0, 0.23, -0.08, 0.4, 0.24, 0.22, PALETTE.snowShadow);
  appendColoredBox(head, -0.08, 0.24, 0.165, 0.09, 0.035, 0.025, PALETTE.snowHighlight);
  appendColoredBox(head, 0.08, 0.24, 0.165, 0.09, 0.035, 0.025, PALETTE.snowHighlight);
  // Spectacles rim glint
  appendColoredBox(head, 0, 0.175, 0.172, 0.22, 0.025, 0.02, PALETTE.sunflowerGold);
  // Fluffy white beard & mustache
  appendColoredBox(head, 0, 0.07, 0.13, 0.36, 0.16, 0.12, PALETTE.snowHighlight);
  appendColoredBox(head, 0, 0.0, 0.05, 0.32, 0.12, 0.24, PALETTE.snowShadow);
}

class NpcRig {
  readonly id: NpcId;
  readonly root = new THREE.Group();
  readonly material: PixelToonMaterial;

  private readonly bodyPivot = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();
  private readonly questBadgeGroup = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly badgeMaterials: THREE.Material[] = [];

  private facingYaw = 0;
  private targetYaw = 0;
  private walkPhase = 0;
  private idlePhase: number;

  constructor(id: NpcId, sharedUniforms: SharedLightingUniforms) {
    this.id = id;
    this.idlePhase = id.charCodeAt(0) * 0.7;

    const spec = VILLAGER_SPECS[id];
    this.material = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: spec.outlineId,
    });

    this.root.add(this.bodyPivot);

    const torsoData = createBuffers();
    populateVillagerTorso(id, torsoData);
    const torsoGeom = finalizeColoredGeometry(torsoData);
    this.geometries.push(torsoGeom);
    const torsoMesh = new THREE.Mesh(torsoGeom, this.material);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.bodyPivot.add(torsoMesh);

    const headData = createBuffers();
    populateVillagerHead(id, headData);
    const headGeom = finalizeColoredGeometry(headData);
    this.geometries.push(headGeom);
    const headMesh = new THREE.Mesh(headGeom, this.material);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    this.headPivot.position.set(0, 0.76, 0);
    this.headPivot.add(headMesh);
    this.bodyPivot.add(this.headPivot);

    const buildArm = (xOffset: number, pivot: THREE.Group) => {
      const armData = createBuffers();
      appendColoredBox(armData, 0, -0.1, 0, 0.12, 0.21, 0.13, spec.shirtColor);
      appendColoredBox(armData, 0, -0.23, 0, 0.1, 0.08, 0.11, SKIN_MAIN);
      const geom = finalizeColoredGeometry(armData);
      this.geometries.push(geom);
      const mesh = new THREE.Mesh(geom, this.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      pivot.position.set(xOffset, 0.7, 0);
      pivot.add(mesh);
      this.bodyPivot.add(pivot);
    };
    buildArm(-spec.armXOffset, this.leftArmPivot);
    buildArm(spec.armXOffset, this.rightArmPivot);

    const buildLeg = (xOffset: number, pivot: THREE.Group) => {
      const legData = createBuffers();
      appendColoredBox(legData, 0, -0.11, 0, 0.14, 0.22, 0.15, spec.pantsColor);
      appendColoredBox(legData, 0, -0.27, 0.02, 0.15, 0.11, 0.19, spec.bootColor);
      const geom = finalizeColoredGeometry(legData);
      this.geometries.push(geom);
      const mesh = new THREE.Mesh(geom, this.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      pivot.position.set(xOffset, 0.34, 0);
      pivot.add(mesh);
      this.bodyPivot.add(pivot);
    };
    buildLeg(-0.1, this.leftLegPivot);
    buildLeg(0.1, this.rightLegPivot);

    assignRenderLayers(this.root, [LAYER_OPAQUE, LAYER_OUTLINE], true);

    // Floating golden `!` badge for completable accepted Bulletin requests
    const bangMat = new THREE.MeshBasicMaterial({ color: PALETTE.sunflowerGold });
    this.badgeMaterials.push(bangMat);
    const bangGeom = createBuffers();
    appendColoredBox(bangGeom, 0, 0.14, 0, 0.09, 0.22, 0.09, PALETTE.sunflowerGold);
    appendColoredBox(bangGeom, 0, -0.02, 0, 0.09, 0.08, 0.09, PALETTE.warmLantern);
    const finalizedBang = finalizeColoredGeometry(bangGeom);
    this.geometries.push(finalizedBang);
    const bangMesh = new THREE.Mesh(finalizedBang, bangMat);
    assignRenderLayers(bangMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
    this.questBadgeGroup.add(bangMesh);
    this.questBadgeGroup.position.set(0, 1.48, 0);
    this.questBadgeGroup.visible = false;
    this.root.add(this.questBadgeGroup);
  }

  syncAndAnimate(
    world: WorldState,
    dt: number,
    elapsedSeconds: number,
    hasCompletableQuest: boolean,
  ): void {
    const npc = world.npcs[this.id];
    const visible = npc.zone === world.activeZone;
    this.root.visible = visible;
    if (!visible) {
      return;
    }

    const zone = ensureZone(world, npc.zone);
    const wx = npc.x + 0.5;
    const wz = npc.y + 0.5;
    const wy = samplePlayerGroundY(zone, wx, wz);
    this.root.position.set(wx, wy, wz);

    this.targetYaw = directionToYawRad(npc.facing);
    const safeDt = Math.max(0, dt);
    const turnAlpha = 1 - Math.exp(-12 * safeDt);
    this.facingYaw += shortestAngleDiff(this.facingYaw, this.targetYaw) * turnAlpha;
    this.bodyPivot.rotation.y = this.facingYaw;

    const distToTarget = Math.hypot(npc.targetX - npc.x, npc.targetY - npc.y);
    const isMoving = distToTarget > 0.04;

    if (isMoving) {
      this.walkPhase += safeDt * 9.5;
      const swing = Math.sin(this.walkPhase) * 0.56;
      const bob = Math.abs(Math.sin(this.walkPhase)) * 0.055;
      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
      this.leftArmPivot.rotation.x = -swing * 0.75;
      this.rightArmPivot.rotation.x = swing * 0.75;
      this.bodyPivot.position.y = bob;
      this.headPivot.position.y = 0.76 + bob * 0.12;
    } else {
      this.idlePhase += safeDt * 2.1;
      const relax = 1 - Math.exp(-10 * safeDt);
      this.leftLegPivot.rotation.x *= 1 - relax;
      this.rightLegPivot.rotation.x *= 1 - relax;
      this.leftArmPivot.rotation.x *= 1 - relax;
      this.rightArmPivot.rotation.x *= 1 - relax;
      const breath = Math.sin(this.idlePhase) * 0.014;
      this.bodyPivot.position.y = breath * 0.5;
      this.headPivot.position.y = 0.76 + breath;
    }

    this.questBadgeGroup.visible = hasCompletableQuest;
    if (hasCompletableQuest) {
      this.questBadgeGroup.position.y = 1.48 + Math.sin(elapsedSeconds * 4.2) * 0.06;
      this.questBadgeGroup.rotation.y = elapsedSeconds * 1.4;
    }
  }

  dispose(): void {
    for (const geom of this.geometries) {
      geom.dispose();
    }
    for (const mat of this.badgeMaterials) {
      mat.dispose();
    }
    this.material.dispose();
  }
}

export class NpcRenderer {
  readonly group = new THREE.Group();
  private readonly rigs: Record<NpcId, NpcRig>;

  constructor(sharedUniforms: SharedLightingUniforms) {
    this.rigs = {
      mina: new NpcRig('mina', sharedUniforms),
      bram: new NpcRig('bram', sharedUniforms),
      sora: new NpcRig('sora', sharedUniforms),
      oren: new NpcRig('oren', sharedUniforms),
    };
    for (const id of NPC_IDS) {
      this.group.add(this.rigs[id].root);
    }
  }

  update(world: WorldState, dt: number, elapsedSeconds: number): void {
    for (const id of NPC_IDS) {
      const hasQuest = getCompletableRequestForNpc(world, id) !== null;
      this.rigs[id].syncAndAnimate(world, dt, elapsedSeconds, hasQuest);
    }
  }

  getVisibleVillagerCount(zoneId: ZoneId, world: WorldState): number {
    let count = 0;
    for (const id of NPC_IDS) {
      if (world.npcs[id].zone === zoneId) {
        count += 1;
      }
    }
    return count;
  }

  dispose(): void {
    for (const id of NPC_IDS) {
      this.rigs[id].dispose();
    }
  }
}

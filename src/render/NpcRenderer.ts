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

function mergeBuffersWithOffset(
  target: GeometryBuffers,
  source: GeometryBuffers,
  ox: number,
  oy: number,
  oz: number,
): void {
  const baseVertex = target.pos.length / 3;
  for (let i = 0; i < source.pos.length; i += 3) {
    target.pos.push(source.pos[i]! + ox, source.pos[i + 1]! + oy, source.pos[i + 2]! + oz);
    target.norm.push(source.norm[i]!, source.norm[i + 1]!, source.norm[i + 2]!);
    target.col.push(source.col[i]!, source.col[i + 1]!, source.col[i + 2]!);
  }
  for (let i = 0; i < source.idx.length; i += 1) {
    target.idx.push(baseVertex + source.idx[i]!);
  }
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
    appendColoredBox(torso, 0, 0.43, 0.125, 0.3, 0.2, 0.05, PALETTE.springLeafDark);
    appendColoredBox(torso, 0, 0.41, 0.145, 0.22, 0.11, 0.03, PALETTE.creamPlaster);
    appendColoredBox(torso, 0, 0.72, -0.01, 0.44, 0.1, 0.3, PALETTE.roofTerracotta);
    appendColoredBox(torso, 0, 0.61, 0.145, 0.13, 0.16, 0.04, PALETTE.roofTerracotta);
    appendColoredBox(torso, -0.17, 0.56, 0.11, 0.09, 0.28, 0.09, HAIR_CHESTNUT);
    appendColoredBox(torso, 0.17, 0.58, 0.08, 0.09, 0.24, 0.09, HAIR_CHESTNUT);
    return;
  }

  if (id === 'bram') {
    appendColoredBox(torso, 0, 0.54, 0, spec.torsoWidth, 0.42, 0.28, SHIRT_DARK_SLATE);
    appendColoredBox(torso, 0, 0.68, 0, 0.52, 0.13, 0.3, SHIRT_DARK_SLATE);
    appendColoredBox(torso, 0, 0.47, 0.04, 0.42, 0.34, 0.25, PALETTE.warmCedar);
    appendColoredBox(torso, -0.13, 0.65, 0.145, 0.075, 0.2, 0.035, PALETTE.warmBark);
    appendColoredBox(torso, 0.13, 0.65, 0.145, 0.075, 0.2, 0.035, PALETTE.warmBark);
    appendColoredBox(torso, -0.13, 0.57, 0.165, 0.065, 0.065, 0.025, PALETTE.sunflowerGold);
    appendColoredBox(torso, 0.13, 0.57, 0.165, 0.065, 0.065, 0.025, PALETTE.sunflowerGold);
    return;
  }

  if (id === 'sora') {
    appendColoredBox(torso, 0, 0.54, 0, spec.torsoWidth, 0.4, 0.25, PALETTE.waterMid);
    appendColoredBox(torso, 0, 0.41, 0, 0.44, 0.16, 0.27, SMOCK_DEEP_TEAL);
    appendColoredBox(torso, 0, 0.73, 0, 0.44, 0.11, 0.31, CREAM_BRIGHT);
    appendColoredBox(torso, 0.07, 0.57, 0.145, 0.11, 0.22, 0.04, PALETTE.mapleCrimson);
    appendColoredBox(torso, -0.14, 0.49, -0.15, 0.14, 0.22, 0.12, PALETTE.warmCedar);
    return;
  }

  appendColoredBox(torso, 0, 0.54, 0, spec.torsoWidth, 0.4, 0.26, PALETTE.winterPine);
  appendColoredBox(torso, 0, 0.72, 0, 0.44, 0.1, 0.3, PALETTE.creamPlaster);
  appendColoredBox(torso, 0, 0.53, 0.09, 0.24, 0.36, 0.11, PALETTE.autumnOchre);
  appendColoredBox(torso, 0, 0.67, 0.115, 0.14, 0.1, 0.08, PALETTE.creamPlaster);
  appendColoredBox(torso, 0.29, 0.23, 0.11, 0.05, 0.42, 0.05, PALETTE.warmBark);
  appendColoredBox(torso, 0.29, 0.45, 0.08, 0.055, 0.055, 0.11, PALETTE.warmCedar);
}

function populateVillagerHead(id: NpcId, head: GeometryBuffers): void {
  appendColoredBox(head, 0, 0.18, 0, 0.34, 0.32, 0.32, SKIN_MAIN);
  appendColoredBox(head, -0.08, 0.18, 0.165, 0.055, 0.065, 0.025, INK_DARK);
  appendColoredBox(head, 0.08, 0.18, 0.165, 0.055, 0.065, 0.025, INK_DARK);

  if (id === 'mina') {
    appendColoredBox(head, 0, 0.33, -0.01, 0.38, 0.1, 0.36, HAIR_CHESTNUT);
    appendColoredBox(head, 0, 0.22, -0.07, 0.38, 0.28, 0.24, HAIR_CHESTNUT);
    appendColoredBox(head, 0, 0.28, 0.155, 0.32, 0.08, 0.04, HAIR_CHESTNUT);
    appendColoredBox(head, 0.15, 0.27, 0.15, 0.09, 0.09, 0.04, PALETTE.blossomPink);
    appendColoredBox(head, 0.15, 0.27, 0.175, 0.04, 0.04, 0.02, PALETTE.blossomLight);
    return;
  }

  if (id === 'bram') {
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
    appendColoredBox(head, 0, 0.22, -0.06, 0.39, 0.28, 0.26, PALETTE.nightAmbient);
    appendColoredBox(head, 0.18, 0.24, 0.04, 0.1, 0.16, 0.18, SHIRT_DARK_SLATE);
    appendColoredBox(head, 0, 0.29, 0.145, 0.34, 0.07, 0.05, PALETTE.nightAmbient);
    appendColoredBox(head, -0.02, 0.35, -0.01, 0.44, 0.045, 0.4, PALETTE.slate);
    appendColoredBox(head, -0.02, 0.385, -0.01, 0.48, 0.09, 0.44, PALETTE.autumnOchre);
    appendColoredBox(head, -0.04, 0.45, -0.02, 0.36, 0.08, 0.34, PALETTE.warmCedar);
    appendColoredBox(head, -0.05, 0.5, -0.02, 0.06, 0.04, 0.06, PALETTE.warmBark);
    return;
  }

  appendColoredBox(head, 0, 0.34, -0.02, 0.4, 0.11, 0.36, PALETTE.snowHighlight);
  appendColoredBox(head, 0, 0.23, -0.08, 0.4, 0.24, 0.22, PALETTE.snowShadow);
  appendColoredBox(head, -0.08, 0.24, 0.165, 0.09, 0.035, 0.025, PALETTE.snowHighlight);
  appendColoredBox(head, 0.08, 0.24, 0.165, 0.09, 0.035, 0.025, PALETTE.snowHighlight);
  appendColoredBox(head, 0, 0.175, 0.172, 0.22, 0.025, 0.02, PALETTE.sunflowerGold);
  appendColoredBox(head, 0, 0.07, 0.13, 0.36, 0.16, 0.12, PALETTE.snowHighlight);
  appendColoredBox(head, 0, 0.0, 0.05, 0.32, 0.12, 0.24, PALETTE.snowShadow);
}

function buildMergedVillagerGeometry(id: NpcId): THREE.BufferGeometry {
  const spec = VILLAGER_SPECS[id];
  const merged = createBuffers();

  populateVillagerTorso(id, merged);

  const head = createBuffers();
  populateVillagerHead(id, head);
  mergeBuffersWithOffset(merged, head, 0, 0.76, 0);

  for (const xOffset of [-spec.armXOffset, spec.armXOffset]) {
    appendColoredBox(merged, xOffset, 0.6, 0, 0.12, 0.21, 0.13, spec.shirtColor);
    if (id === 'bram') {
      appendColoredBox(merged, xOffset, 0.54, 0, 0.135, 0.06, 0.145, PALETTE.creamPlaster);
      appendColoredBox(merged, xOffset, 0.47, 0, 0.11, 0.085, 0.12, PALETTE.darkStone);
    } else {
      appendColoredBox(merged, xOffset, 0.47, 0, 0.1, 0.08, 0.11, SKIN_MAIN);
    }
  }

  for (const xOffset of [-0.1, 0.1]) {
    appendColoredBox(merged, xOffset, 0.23, 0, 0.14, 0.22, 0.15, spec.pantsColor);
    appendColoredBox(merged, xOffset, 0.07, 0.02, 0.15, 0.11, 0.19, spec.bootColor);
  }

  return finalizeColoredGeometry(merged);
}

interface VillagerSlotState {
  readonly id: NpcId;
  readonly mesh: THREE.Mesh;
  readonly geometry: THREE.BufferGeometry;
  readonly material: PixelToonMaterial;
  facingYaw: number;
  walkPhase: number;
  idlePhase: number;
  visible: boolean;
  worldX: number;
  worldY: number;
  worldZ: number;
  hasQuest: boolean;
}

export class NpcRenderer {
  readonly group = new THREE.Group();
  private readonly villagers: Record<NpcId, VillagerSlotState>;
  private readonly questBadgeGeom: THREE.BufferGeometry;
  private readonly questBadgeMat: THREE.MeshBasicMaterial;
  private readonly questBadgeInst: THREE.InstancedMesh;
  private readonly badgeDummy = new THREE.Object3D();

  constructor(sharedUniforms: SharedLightingUniforms) {
    const entries = {} as Record<NpcId, VillagerSlotState>;
    for (const id of NPC_IDS) {
      const spec = VILLAGER_SPECS[id];
      const geometry = buildMergedVillagerGeometry(id);
      const material = new PixelToonMaterial({
        sharedUniforms,
        vertexColors: true,
        outlineObjectId: spec.outlineId,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      assignRenderLayers(mesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
      this.group.add(mesh);

      entries[id] = {
        id,
        mesh,
        geometry,
        material,
        facingYaw: 0,
        walkPhase: 0,
        idlePhase: id.charCodeAt(0) * 0.7,
        visible: false,
        worldX: 0,
        worldY: 0,
        worldZ: 0,
        hasQuest: false,
      };
    }
    this.villagers = entries;

    const badgeData = createBuffers();
    appendColoredBox(badgeData, 0, 0.14, 0, 0.09, 0.22, 0.09, PALETTE.sunflowerGold);
    appendColoredBox(badgeData, 0, -0.02, 0, 0.09, 0.08, 0.09, PALETTE.warmLantern);
    this.questBadgeGeom = finalizeColoredGeometry(badgeData);
    this.questBadgeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
    });
    this.questBadgeInst = new THREE.InstancedMesh(
      this.questBadgeGeom,
      this.questBadgeMat,
      NPC_IDS.length,
    );
    this.questBadgeInst.frustumCulled = false;
    this.questBadgeInst.visible = false;
    this.questBadgeInst.count = 0;
    assignRenderLayers(this.questBadgeInst, [LAYER_OPAQUE, LAYER_EMISSIVE]);
    this.group.add(this.questBadgeInst);
  }

  getMeshCount(): number {
    return NPC_IDS.length + 1;
  }

  update(world: WorldState, dt: number, elapsedSeconds: number): void {
    const safeDt = Math.max(0, dt);
    const turnAlpha = 1 - Math.exp(-12 * safeDt);
    let badgeCount = 0;

    for (let i = 0; i < NPC_IDS.length; i += 1) {
      const id = NPC_IDS[i]!;
      const slot = this.villagers[id];
      const npc = world.npcs[id];
      const visible = npc.zone === world.activeZone;
      slot.visible = visible;
      slot.mesh.visible = visible;
      if (!visible) {
        continue;
      }

      const zone = ensureZone(world, npc.zone);
      const wx = npc.x + 0.5;
      const wz = npc.y + 0.5;
      const wy = samplePlayerGroundY(zone, wx, wz);
      slot.worldX = wx;
      slot.worldY = wy;
      slot.worldZ = wz;

      const targetYaw = directionToYawRad(npc.facing);
      slot.facingYaw += shortestAngleDiff(slot.facingYaw, targetYaw) * turnAlpha;

      const isMoving = Math.hypot(npc.targetX - npc.x, npc.targetY - npc.y) > 0.04;
      let bobY: number;
      let swayZ: number;
      let swayX = 0;
      let bounceScaleY = 1;

      if (isMoving) {
        slot.walkPhase += safeDt * 9.5;
        const hop = Math.abs(Math.sin(slot.walkPhase));
        bobY = hop * 0.06;
        swayZ = Math.sin(slot.walkPhase) * 0.055;
        swayX = Math.cos(slot.walkPhase * 2) * 0.028;
        bounceScaleY = 1 + hop * 0.035;
      } else {
        slot.idlePhase += safeDt * 2.1;
        bobY = Math.sin(slot.idlePhase) * 0.015;
        swayZ = Math.sin(slot.idlePhase * 0.65) * 0.014;
      }

      slot.mesh.position.set(wx, wy + bobY, wz);
      slot.mesh.rotation.order = 'YXZ';
      slot.mesh.rotation.set(swayX, slot.facingYaw, swayZ);
      slot.mesh.scale.set(1, bounceScaleY, 1);

      const hasQuest = getCompletableRequestForNpc(world, id) !== null;
      slot.hasQuest = hasQuest;
      if (hasQuest) {
        this.badgeDummy.position.set(
          wx,
          wy + 1.52 + Math.sin(elapsedSeconds * 4.2 + i * 0.7) * 0.06,
          wz,
        );
        this.badgeDummy.rotation.set(0, elapsedSeconds * 1.4, 0);
        this.badgeDummy.scale.setScalar(1);
        this.badgeDummy.updateMatrix();
        this.questBadgeInst.setMatrixAt(badgeCount, this.badgeDummy.matrix);
        badgeCount += 1;
      }
    }

    this.questBadgeInst.count = badgeCount;
    this.questBadgeInst.visible = badgeCount > 0;
    if (badgeCount > 0) {
      this.questBadgeInst.instanceMatrix.needsUpdate = true;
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
      this.villagers[id].geometry.dispose();
      this.villagers[id].material.dispose();
    }
    this.questBadgeGeom.dispose();
    this.questBadgeMat.dispose();
  }
}

import * as THREE from 'three';
import { NPC_IDS, type NpcId } from '../content/npcs';
import { samplePlayerGroundY } from '../game/collision';
import { getCompletableRequestForNpc } from '../sim/quests';
import type { Direction, WorldState, ZoneId } from '../sim/state';
import type { SharedLightingUniforms } from './LightingController';
import { NpcGeometry, buildQuestBadge } from './NpcGeometry';
import { NpcPose } from './NpcPose';
import { PixelToonMaterial } from './PixelToonMaterial';
import { LAYER_EMISSIVE, LAYER_OPAQUE, LAYER_OUTLINE, assignRenderLayers } from './layers';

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

interface VillagerSlotState {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, PixelToonMaterial>;
  readonly model: NpcGeometry;
  readonly pose: NpcPose;
}

export class NpcRenderer {
  readonly group = new THREE.Group();
  private readonly villagers: Record<NpcId, VillagerSlotState>;
  private readonly questBadgeGeom: THREE.BufferGeometry;
  private readonly questBadgeMat: THREE.MeshBasicMaterial;
  private readonly questBadgeInst: THREE.InstancedMesh;
  private lastZone?: ZoneId;
  private lastMinute = 0;
  private readonly badgeDummy = new THREE.Object3D();

  constructor(sharedUniforms: SharedLightingUniforms) {
    const entries = {} as Record<NpcId, VillagerSlotState>;
    for (const [index, id] of NPC_IDS.entries()) {
      const pose = new NpcPose(id);
      const model = new NpcGeometry(id, pose);
      const material = new PixelToonMaterial({
        sharedUniforms,
        vertexColors: true,
        outlineObjectId: 211 + index,
      });
      const mesh = new THREE.Mesh(model.geometry, material);
      mesh.visible = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      assignRenderLayers(mesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
      this.group.add(mesh);

      entries[id] = { mesh, model, pose };
    }
    this.villagers = entries;

    this.questBadgeGeom = buildQuestBadge();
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
    const minutes = world.calendar.totalMinutes - this.lastMinute;
    const changedScene = this.lastZone !== world.activeZone || minutes < 0 || minutes > 1;
    this.lastMinute = world.calendar.totalMinutes;
    this.lastZone = world.activeZone;
    let badgeCount = 0;

    for (let i = 0; i < NPC_IDS.length; i += 1) {
      const id = NPC_IDS[i]!;
      const npc = world.npcs[id];
      const { mesh, pose, model } = this.villagers[id];
      if (npc.zone !== world.activeZone) {
        mesh.visible = false;
        continue;
      }

      const zone = world.zones[npc.zone];
      const wx = npc.x + 0.5;
      const wz = npc.y + 0.5;
      const wy = zone ? samplePlayerGroundY(zone, wx, wz) : 0;
      const travel = Math.hypot(wx - mesh.position.x, wz - mesh.position.z);
      const targetYaw = directionToYawRad(npc.facing);
      const reset = changedScene || !mesh.visible || travel > 0.8;
      if (reset || safeDt === 0) {
        mesh.rotation.y = targetYaw;
      } else {
        mesh.rotation.y += shortestAngleDiff(mesh.rotation.y, targetYaw) * turnAlpha;
      }
      mesh.visible = true;
      mesh.position.set(wx, wy, wz);
      pose.update(world, safeDt, travel, mesh.rotation.y, reset);
      model.apply(pose);

      if (getCompletableRequestForNpc(world, id)) {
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
      this.villagers[id].mesh.geometry.dispose();
      this.villagers[id].mesh.material.dispose();
    }
    this.questBadgeInst.dispose();
    this.questBadgeGeom.dispose();
    this.questBadgeMat.dispose();
    this.group.clear();
  }
}

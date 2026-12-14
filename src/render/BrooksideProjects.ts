import * as THREE from 'three';
import { NPC_IDS } from '../content/npcs';
import { projectBlocks } from '../content/projectBlocks';
import { PROJECTS } from '../content/projects';
import { builtPlan, type Projects } from '../sim/projects';
import type { Season, WorldState } from '../sim/state';
import { GeometryBuilder } from './GeometryBuilder';
import { assignRenderLayers, LAYER_OPAQUE, LAYER_OUTLINE } from './layers';
import type { SharedLightingUniforms } from './LightingController';
import { ARCH_ATLAS_SPEC, ARCH_SLOTS } from './PixelTextures';
import { PixelToonMaterial } from './PixelToonMaterial';

export class BrooksideProjects {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, PixelToonMaterial>;
  private projects?: Projects;
  private season?: Season;

  constructor(sharedUniforms: SharedLightingUniforms) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new PixelToonMaterial({
      sharedUniforms, vertexColors: true, occlusionCutout: true, outlineObjectId: 227,
    }));
    this.mesh.visible = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    assignRenderLayers(this.mesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  }

  sync(world: WorldState): boolean {
    const projects = world.activeZone === 'square' ? world.projects : undefined;
    const { season } = world.calendar;
    if (this.projects === projects && (!projects || this.season === season)) return false;
    this.projects = projects;
    this.season = season;
    this.mesh.visible = false;
    this.mesh.geometry.dispose();
    const builder = new GeometryBuilder();
    if (projects) {
      for (const id of NPC_IDS) {
        const plan = builtPlan(projects[id]);
        if (!plan) continue;
        const site = PROJECTS[id];
        for (const [x, y, z, w, h, d, color] of projectBlocks(id, plan, season)) {
          builder.addTiledBox(site.x + (x + w / 2) / 16, (y + h / 2) / 16, site.y + (z + d / 2) / 16,
            w / 16, h / 16, d / 16, ARCH_ATLAS_SPEC, ARCH_SLOTS.canvas, color, { bottom: true });
        }
        this.mesh.visible = true;
      }
    }
    this.mesh.geometry = builder.build();
    return true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

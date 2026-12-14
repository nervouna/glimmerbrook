import { ConcertRenderer } from './ConcertRenderer';
import * as THREE from 'three';
import type { GardenPiece } from '../content/garden';
import { PALETTE as p } from '../content/palette';
import { samplePlayerGroundY } from '../game/collision';
import type { GardenSnapshot } from '../game/GardenStudio';
import { MAX_GARDEN_PIECES } from '../sim/garden';
import type { Season, ZoneState } from '../sim/state';
import { gardenModel, type GardenBlock } from './GardenModels';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE, assignRenderLayers } from './layers';
import type { PointLightSource, SharedLightingUniforms } from './LightingController';
import { PixelToonMaterial } from './PixelToonMaterial';

const BLOCKS_PER_PIECE = 64;

export class GardenRenderer {
  readonly group = new THREE.Group();
  readonly concert = new ConcertRenderer();
  performance: GardenSnapshot['score'] = null;
  readonly lights: PointLightSource[] = [];
  private readonly cube = new THREE.BoxGeometry();
  private readonly solid: THREE.InstancedMesh<THREE.BoxGeometry, PixelToonMaterial>;
  private readonly glass: THREE.InstancedMesh<THREE.BoxGeometry, PixelToonMaterial>;
  private readonly ghost = new THREE.InstancedMesh(
    this.cube, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.78 }), BLOCKS_PER_PIECE,
  );
  private readonly border = new THREE.InstancedMesh(
    this.cube, new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, transparent: true }), 9,
  );
  private readonly frame = new THREE.Matrix4();
  private readonly matrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private zone: ZoneState | null = null;
  private season: Season = 'spring';
  private hiddenIndex = -1;

  constructor(sharedUniforms: SharedLightingUniforms) {
    this.group.add(this.concert.lights);
    this.solid = new THREE.InstancedMesh(this.cube, new PixelToonMaterial({
      sharedUniforms, outlineObjectId: 226, occlusionCutout: true,
    }), MAX_GARDEN_PIECES * BLOCKS_PER_PIECE);
    this.glass = new THREE.InstancedMesh(this.cube, new PixelToonMaterial({
      sharedUniforms, emissive: p.warmLantern, emissiveIntensity: 1.6, occlusionCutout: true,
    }), MAX_GARDEN_PIECES);
    this.solid.castShadow = true;
    this.solid.receiveShadow = true;
    assignRenderLayers(this.solid, [LAYER_OPAQUE, LAYER_OUTLINE]);
    assignRenderLayers(this.glass, [LAYER_OPAQUE, LAYER_EMISSIVE]);
    assignRenderLayers(this.ghost, [LAYER_FX]);
    assignRenderLayers(this.border, [LAYER_FX]);
    this.border.renderOrder = 10;
    for (const mesh of [this.solid, this.glass, this.ghost, this.border]) {
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.count = 0;
      this.group.add(mesh);
    }
  }

  private addBlock(mesh: THREE.InstancedMesh, block: GardenBlock): void {
    const [x, y, z, w, h, d, color] = block;
    this.matrix.makeScale(w / 16, h / 16, d / 16);
    this.matrix.setPosition((x + w / 2 - 8) / 16, (y + h / 2) / 16, (z + d / 2 - 8) / 16);
    mesh.setMatrixAt(mesh.count, this.matrix.premultiply(this.frame));
    mesh.setColorAt(mesh.count, this.color.set(color));
    mesh.count++;
  }

  private finish(mesh: THREE.InstancedMesh): void {
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  private orient(piece: GardenPiece, x: number, y: number, z: number): void {
    this.frame.makeRotationY(piece.rotation * Math.PI / 2);
    this.frame.setPosition(x + 0.5, y, z + 0.5);
  }

  sync(zone: ZoneState, season: Season): void {
    this.zone = zone.id === 'homestead' ? zone : null;
    this.season = season;
    this.group.visible = this.zone !== null;
    this.lights.length = 0;
    this.hiddenIndex = -1;
    if (!this.zone) return;
    this.zone.tiles.forEach((tile, i) => {
      const design = tile.placeable?.garden?.design;
      if (design !== 'moss_lantern' && design !== 'bell_arch' && design !== 'reed_harp') return;
      const lantern = design === 'moss_lantern';
      this.lights.push({
        id: `garden_${i}`,
        position: { x: i % zone.width + 0.5, y: 0.9, z: Math.floor(i / zone.width) + 0.5 },
        color: p.warmLantern, radius: lantern ? 5 : 2.8, intensity: lantern ? 1.1 : 0.55,
        emissiveScaled: true,
      });
    });
    this.updatePieces();
  }

  setSeason(season: Season): void {
    if (this.season === season) return;
    this.season = season;
    this.updatePieces();
  }

  private updatePieces(): void {
    const zone = this.zone;
    if (!zone) return;
    this.solid.count = 0;
    this.glass.count = 0;
    zone.tiles.forEach((tile, index) => {
      const piece = tile.placeable?.garden;
      if (!piece || index === this.hiddenIndex) return;
      this.orient(piece, index % zone.width, 0, Math.floor(index / zone.width));
      for (const block of gardenModel(piece, this.season)) {
        this.addBlock(block[7] ? this.glass : this.solid, block);
      }
    });
    this.finish(this.solid);
    this.finish(this.glass);
  }

  preview(view: GardenSnapshot | null): void {
    this.performance = view?.score?.mode === 'concert' ? view.score : null;
    if (view?.score || view?.guide) view = null;
    this.ghost.visible = false;
    this.border.visible = false;
    if (!this.zone) return;
    const hidden = view?.existing && !view.feedback ? view.y * this.zone.width + view.x : -1;
    if (this.hiddenIndex !== hidden) {
      this.hiddenIndex = hidden;
      this.updatePieces();
    }
    if (!view || view.x < 0 || view.y < 0) return;
    const { x, y, piece, issue } = view;
    const ground = samplePlayerGroundY(this.zone, x + 0.5, y + 0.5);
    this.orient(piece, x, ground + 1 / 16, y);
    if (!view.feedback) {
      this.ghost.count = 0;
      this.ghost.material.color.set(issue ? p.blossomPink : p.waterFoam);
      this.ghost.material.opacity = issue ? 0.52 : 0.8;
      for (const block of gardenModel(piece, this.season)) this.addBlock(this.ghost, block);
      this.finish(this.ghost);
    }
    const cue = issue ? p.hearthOrange : p.fireflyGlow;
    this.border.count = 0;
    for (const u of [0, 12]) {
      for (const v of [0, 12]) {
        this.addBlock(this.border, [u, 0, v === 0 ? 0 : 15, 4, 1, 1, cue]);
        this.addBlock(this.border, [u === 0 ? 0 : 15, 0, v, 1, 1, 4, cue]);
      }
    }
    this.addBlock(this.border, [6, 0, 16, 4, 1, 1, cue]);
    this.finish(this.border);
  }

  dispose(): void {
    this.concert.dispose();
    for (const mesh of [this.solid, this.glass, this.ghost, this.border]) {
      mesh.dispose();
      mesh.material.dispose();
    }
    this.cube.dispose();
    this.group.clear();
    this.zone = null;
  }
}

import * as THREE from 'three';
import { ELEVATION_HEIGHT } from '../game/collision';
import { getTile } from '../sim/grid';
import { createRng, hashSeed } from '../sim/rng';
import type { ZoneState } from '../sim/state';
import type { SharedLightingUniforms } from './LightingController';
import type { TrackedClutterEntry } from './MeshFactory';
import type { NaturalTerrainField } from './NaturalTerrainBuilder';
import { FOLIAGE_ATLAS_SPEC, FOLIAGE_SLOTS, SLOT_STRIDE_PX, type SeasonalTextureBundle } from './PixelTextures';
import { PixelToonMaterial, WIND_VERTEX_GLSL } from './PixelToonMaterial';
import { TreeBatch } from './TreeBatch';
import { buildBroadleafCanopyGeometry, buildPineCanopyGeometry, buildTreeTrunkGeometry } from './TreeGeometry';
import { LAYER_OPAQUE, LAYER_OUTLINE, assignRenderLayers } from './layers';

interface GroveOptions {
  zone: ZoneState;
  terrainField: NaturalTerrainField;
  allowSkirtTree: (x: number, z: number) => boolean;
  group: THREE.Group;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  archMaterials: PixelToonMaterial[];
  foliageMaterials: PixelToonMaterial[];
  bundle: SeasonalTextureBundle;
  sharedUniforms: SharedLightingUniforms;
}

interface Tree {
  tx: number;
  ty: number;
  x: number;
  z: number;
  matrix: THREE.Matrix4;
  tint: THREE.Color;
}

interface TrackedTree extends Tree {
  trunkIndex: number;
  canopyMesh: TreeBatch;
  canopyIndex: number;
  hidden: boolean;
  animMode: 'idle' | 'hit' | 'falling' | 'felled';
  animAge: number;
  animDuration: number;
  dirX: number;
  dirZ: number;
}

function placeTrees({ zone, terrainField, allowSkirtTree }: GroveOptions) {
  const pines: Tree[] = [];
  const leaves: Tree[] = [];
  const accents: Tree[] = [];
  const seed = zone.id.charCodeAt(0);
  const roofs = zone.props.filter(prop =>
    prop.kind === 'farmhouse' || prop.kind === 'bram_smithy' || prop.kind === 'mina_store' || prop.kind === 'villager_cottage');
  const dummy = new THREE.Object3D();
  for (let ty = -12; ty < zone.height + 12; ty++) {
    for (let tx = -12; tx < zone.width + 12; tx++) {
      const tile = getTile(zone, tx, ty);
      if (tile && tile.obstacle?.kind !== 'tree') continue;
      if (!tile && ((tx + ty) % 2 !== 0 || !allowSkirtTree(tx, ty))) continue;
      const rng = createRng(hashSeed(tx, ty, seed, 0x54524545));
      const patch = hashSeed(Math.floor(tx / 5), Math.floor(ty / 4), seed);
      if (!tile) {
        const distance = Math.hypot(Math.max(-tx, tx - zone.width + 1, 0), Math.max(-ty, ty - zone.height + 1, 0));
        if (distance > 12) continue;
        const density = distance <= 4 ? 0.29 : 0.16;
        if (rng.next() > density + (patch % 5 - 2) * 0.045) continue;
      }

      let x = tx + 0.5 + (rng.next() - 0.5) * 0.22;
      let z = ty + 0.5 + (rng.next() - 0.5) * 0.22;
      let scale = 0.74 + rng.next() * 0.47;
      let yaw = rng.next() * Math.PI * 2;
      let lean = (rng.next() - 0.5) * 0.16;
      let species = rng.next() < 0.52 ? (patch % 100) / 100 : rng.next();
      for (const roof of roofs) {
        if (ty === roof.y - 2 && tx >= roof.x - 1 && tx <= roof.x + roof.width) {
          z = ty + 0.31;
          yaw = rng.nextInt(0, 1) * Math.PI + lean;
          const clearance = roof.kind === 'farmhouse' ? 0.84 : 1.02;
          scale = Math.min(scale, clearance);
          if (roof.kind === 'bram_smithy') species = 1;
        }
        if (tx === roof.x + roof.width && ty >= roof.y - 1 && ty <= roof.y + roof.height) {
          x = tx + 0.74;
          scale = 0.57 + rng.next() * 0.08;
          lean = 0;
          species = 0;
        }
      }
      const y = tile ? tile.elevation * ELEVATION_HEIGHT : terrainField.sampleTerrainY(x, z);
      if (y < -0.02) continue;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, yaw, lean, 'YXZ');
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      const tint = new THREE.Color().setScalar(0.92 + rng.next() * 0.14);
      const tree = { tx, ty, x, z, matrix: dummy.matrix.clone(), tint };
      if (zone.id === 'quarry' || species < 0.5) pines.push(tree);
      else if (species < 0.77) leaves.push(tree);
      else accents.push(tree);
    }
  }
  return { pines, leaves, accents };
}

export function prepareCrown(mesh: THREE.InstancedMesh, material: PixelToonMaterial, bundle: SeasonalTextureBundle) {
  mesh.customDepthMaterial = new THREE.ShaderMaterial({
    uniforms: material.uniforms,
    vertexShader: `
      ${WIND_VERTEX_GLSL}
      void main() {
        vec3 p = position + computeWindDisplacement(position);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
  });
  const uv = mesh.geometry.getAttribute('uv');
  const color = mesh.geometry.getAttribute('color');
  const normal = mesh.geometry.getAttribute('normal');
  const pitch = SLOT_STRIDE_PX / FOLIAGE_ATLAS_SPEC.width;
  const column = Math.floor(uv.getX(0) / pitch);
  const shift = (FOLIAGE_SLOTS.accentCanopy.col - column) * pitch;
  const original = uv.array.slice();
  let snowy = false;
  function applySnow(next: SeasonalTextureBundle) {
    if (!shift || snowy === (next.season === 'winter')) return;
    snowy = next.season === 'winter';
    for (let i = 0; i < uv.count; i++) {
      if (color.getX(i) === 1 && normal.getY(i) > 0.4) {
        uv.setX(i, original[i * 2]! + (snowy ? shift : 0));
      }
    }
    uv.needsUpdate = true;
  }
  applySnow(bundle);
  return applySnow;
}

export function buildGroves(options: GroveOptions) {
  const { zone, group, geometries, materials, archMaterials, foliageMaterials, bundle, sharedUniforms } = options;
  const { pines, leaves, accents } = placeTrees(options);
  const trackedTrees = new Map<string, TrackedTree>();
  const snowHandlers: Array<(next: SeasonalTextureBundle) => void> = [];
  const count = pines.length + leaves.length + accents.length;
  const blossomId = 175;

  function batch(geometry: THREE.BufferGeometry, size: number, id: number, crown: boolean) {
    const material = new PixelToonMaterial({
      sharedUniforms,
      map: crown ? bundle.foliageAtlas : bundle.archAtlas,
      vertexColors: true,
      outlineObjectId: id,
      instanceIdStride: id === blossomId ? 0 : 1,
      windAmp: crown ? 0.042 : 0,
      windFreq: 1.75,
      useWindAttribute: crown,
      occlusionCutout: true,
    });
    const mesh = new TreeBatch(geometry, material, size, crown ? 0.2 : 0);
    if (crown) {
      foliageMaterials.push(material);
      snowHandlers.push(prepareCrown(mesh, material, bundle));
      materials.push(mesh.customDepthMaterial!);
    } else {
      archMaterials.push(material);
    }
    materials.push(material);
    geometries.push(geometry);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    assignRenderLayers(mesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
    group.add(mesh);
    return mesh;
  }

  const trunks = count ? batch(buildTreeTrunkGeometry(), count, 48, false) : null;
  let trunkIndex = 0;
  function addCrowns(trees: Tree[], build: () => THREE.BufferGeometry, id: number) {
    if (!trees.length || !trunks) return;
    const canopyMesh = batch(build(), trees.length, id, true);
    for (const [canopyIndex, tree] of trees.entries()) {
      trunks.addTree(tree.matrix);
      canopyMesh.addTree(tree.matrix, tree.tint);
      if (getTile(zone, tree.tx, tree.ty)) {
        trackedTrees.set(`${tree.tx},${tree.ty}`, {
          ...tree, trunkIndex, canopyMesh, canopyIndex,
          hidden: false, animMode: 'idle', animAge: 0, animDuration: 0, dirX: 1, dirZ: 0,
        });
      }
      trunkIndex++;
    }
  }
  addCrowns(pines, buildPineCanopyGeometry, 108);
  addCrowns(leaves, () => buildBroadleafCanopyGeometry(FOLIAGE_SLOTS.leafCanopy), 145);
  addCrowns(accents, () => buildBroadleafCanopyGeometry(FOLIAGE_SLOTS.accentCanopy), blossomId);

  const axis = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  function applyTreeMatrix(tree: TrackedTree, tilt: number, size: number) {
    if (size > 0) {
      axis.set(-tree.dirZ, 0, tree.dirX).normalize();
      matrix.makeRotationAxis(axis, tilt).multiply(tree.matrix);
      matrix.setPosition(tree.x, tree.matrix.elements[13], tree.z);
      matrix.scale(scale.setScalar(size));
    }
    trunks?.setTree(tree.trunkIndex, size > 0 ? matrix : null);
    tree.canopyMesh.setTree(tree.canopyIndex, size > 0 ? matrix : null);
  }

  function syncTrees(target: ZoneState) {
    let changed = false;
    for (const tree of trackedTrees.values()) {
      if (tree.animMode === 'falling') continue;
      const hidden = getTile(target, tree.tx, tree.ty)?.obstacle?.kind !== 'tree';
      if (hidden === tree.hidden) continue;
      tree.hidden = hidden;
      tree.animMode = hidden ? 'felled' : 'idle';
      applyTreeMatrix(tree, 0, hidden ? 0 : 1);
      changed = true;
    }
    return changed;
  }

  function applySnow(next: SeasonalTextureBundle) {
    for (const handler of snowHandlers) handler(next);
  }
  return { trackedTrees, applyTreeMatrix, syncTrees, applySnow };
}

export function addUnderstory(
  zone: ZoneState,
  terrain: NaturalTerrainField,
  grass: TrackedClutterEntry[],
  flowers: TrackedClutterEntry[],
  tx: number,
  ty: number,
) {
  const tile = getTile(zone, tx, ty);
  if (!tile || tile.obstacle || tile.forage || tile.digSpot) return false;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const neighbor = getTile(zone, tx + dx, ty + dz)?.obstacle?.kind;
    if (neighbor !== 'tree' && neighbor !== 'hardwood') continue;
    const rng = createRng(hashSeed(tx, ty, 0x4645524e));
    const bloom = rng.next() < 0.32;
    const drift = rng.next() * 0.14 - 0.07;
    for (const [along, inset, scale] of [
      [-0.29, 0.08, 1.05], [-0.13, 0.21, 1.55], [0.04, 0.18, 1.85], [0.19, 0.11, 1.38],
      [0.27, -0.07, 0.86], [-0.06, -0.09, 0.92],
    ] as const) {
      const x = tx + 0.5 + dx * inset - dz * (along + drift);
      const z = ty + 0.5 + dz * inset + dx * (along + drift);
      const y = terrain.sampleTerrainY(x, z);
      if (y < -0.02) continue;
      const bucket = bloom && inset < 0 ? flowers : grass;
      bucket.push({ x, y, z, scale, rot: rng.next() * Math.PI, tx, ty });
    }
    return true;
  }
  return false;
}

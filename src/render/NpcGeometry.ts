import * as THREE from 'three';
import type { NpcId } from '../content/npcs';
import { PALETTE as p } from '../content/palette';
import type { NpcPose, NpcProp } from './NpcPose';

type Box = [x: number, y: number, z: number, width: number, height: number, depth: number, color: string];

const outfits = {
  mina: { sleeve: p.creamPlaster, cuff: p.mapleCrimson, pants: p.springLeafDark, shoe: p.warmBark },
  bram: { sleeve: p.slate, cuff: p.creamPlaster, pants: p.darkStone, shoe: p.wetTilled },
  sora: { sleeve: p.waterMid, cuff: p.waterDeep, pants: p.slate, shoe: p.warmBark },
  oren: { sleeve: p.winterPine, cuff: p.goldenGrass, pants: p.warmBark, shoe: p.wetTilled },
};

const coats: Record<NpcId, Box[]> = {
  mina: [
    [0, 3.2, 0, 7, 6.6, 4.5, p.creamPlaster],
    [0, 2.4, 0, 7.3, 5.4, 4.8, p.springGrassMid],
    [0, 0.6, 0, 8, 2, 5.1, p.springLeafDark],
    [0, 1.6, 2.6, 4, 2.2, 0.6, p.creamPlaster],
    [0, 5.9, 0, 7.6, 1.6, 5.5, p.roofTerracotta],
    [-1, 4.6, 2.8, 1.6, 2.5, 1, p.mapleCrimson],
    [0, 3, -2.7, 4.5, 1.4, 1.1, p.creamPlaster],
    [0, 2, -3.2, 1.3, 2.8, 0.8, p.sand],
  ],
  bram: [
    [0, 3.2, 0, 8.6, 6.5, 5, p.nightAmbient],
    [0, 5.5, 0, 9.8, 2.2, 5.4, p.slate],
    [0, 2, 0.4, 8, 5.1, 5.2, p.warmCedar],
    [-2.6, 5.1, 0, 1.3, 3.6, 5.9, p.warmBark],
    [2.6, 5.1, 0, 1.3, 3.6, 5.9, p.warmBark],
    [-2.6, 4, 3.2, 1, 1, 0.7, p.sunflowerGold],
    [2.6, 4, 3.2, 1, 1, 0.7, p.sunflowerGold],
    [0, 1.3, 0, 8.9, 1.3, 6.2, p.wetTilled],
    [2, 1.4, -3.4, 2.3, 2.2, 1.3, p.autumnOchre],
  ],
  sora: [
    [0, 3.1, 0, 7, 6.6, 4.6, p.waterMid],
    [0, 0.6, 0, 7.6, 2.2, 5, p.waterDeep],
    [0, 6.1, 0, 7.9, 1.8, 5.6, p.creamPlaster],
    [1, 4.7, 2.7, 1.7, 2.4, 1, p.creamPlaster],
    [-2.5, 2, 2.4, 1, 1, 0.8, p.blossomPink],
    [-1.4, 2.9, -2.6, 1.2, 5.8, 1, p.warmBark],
    [-1.4, 1.8, -3.3, 4, 3.7, 1.6, p.warmCedar],
    [-1.4, 2.4, -4.2, 2.6, 1, 0.6, p.sunflowerGold],
  ],
  oren: [
    [0, 2.6, 0, 7.6, 7.4, 5, p.winterPine],
    [0, 0, 0, 8, 2.5, 5.3, p.springForestDeep],
    [0, 2.7, 2.6, 3.2, 6.5, 0.9, p.autumnOchre],
    [0, 6, 0, 7.8, 1.4, 5.6, p.creamPlaster],
    [0, 3, -2.6, 5, 1, 0.7, p.goldenGrass],
    [0, 2.6, -3, 1.5, 2, 0.5, p.autumnOchre],
  ],
};

const hair: Record<NpcId, Box[]> = {
  mina: [
    [0, 5.7, 0, 7.8, 2.6, 7.3, p.warmCedar],
    [0, 6.9, -0.4, 5.8, 1.1, 5.6, p.dryTilled],
    [0, 3, -1.9, 8, 5.5, 4, p.warmBark],
    [-2.6, 4.5, 3, 2, 2, 1.4, p.warmCedar],
    [-3.4, 1.3, 2.3, 1.6, 4.8, 1.8, p.warmBark],
    [-3.4, -1, 2.6, 1.7, 1.1, 1.8, p.mapleCrimson],
    [3.5, 3, 1, 1.6, 4.5, 2.5, p.warmCedar],
    [3.9, 4.9, 2.1, 2.8, 1.3, 2.4, p.blossomPink],
    [3.9, 4.9, 2.1, 1.4, 2.9, 2.6, p.blossomLight],
    [4.4, 5, 3.4, 1.2, 1.2, 0.6, p.sunflowerGold],
  ],
  bram: [
    [0, 5.4, -0.5, 7.9, 2.6, 6.6, p.slate],
    [0, 6.8, -0.7, 6, 0.9, 5.1, p.darkStone],
    [0, 3, -2, 7.8, 4, 3.1, p.nightAmbient],
    [-3.5, 3.5, 0.4, 1.1, 2.5, 3, p.stone],
    [3.5, 3.5, 0.4, 1.1, 2.5, 3, p.stone],
    [-1.6, 3.8, 3, 2.1, 0.65, 0.8, p.wetTilled],
    [1.6, 3.8, 3, 2.1, 0.65, 0.8, p.wetTilled],
    [0, 0.6, 2.3, 7.1, 2.3, 2.6, p.wetTilled],
    [0, -0.6, 2.7, 4.8, 1.2, 2.2, p.warmBark],
  ],
  sora: [
    [0, 3.4, -1.7, 7.9, 5.2, 4.5, p.nightAmbient],
    [-3.6, 3.6, 1.4, 1.3, 3.4, 2.2, p.nightAmbient],
    [2.7, 4.2, 2.6, 2.1, 2.1, 1.6, p.nightAmbient],
    [3.9, 3, -1.2, 1.8, 1.5, 4, p.slate],
    [0, 5.1, 0, 8.2, 1.5, 7.2, p.warmBark],
    [-0.7, 6.3, 0.1, 9.6, 1.9, 8.4, p.autumnOchre],
    [-1.4, 7.5, -0.3, 6.9, 1, 6.3, p.goldenGrass],
    [-1.6, 8.3, -0.4, 1.2, 0.8, 1.2, p.warmBark],
  ],
  oren: [
    [0, 5.6, -0.7, 8.2, 2.6, 6.7, p.snowHighlight],
    [0, 6.9, -1, 5.6, 1.1, 4.8, p.snowHighlight],
    [0, 3.2, -2, 8.5, 4.1, 4, p.snowShadow],
    [-3.6, 3.5, 0.8, 1.3, 3.8, 3.2, p.snowHighlight],
    [3.6, 3.5, 0.8, 1.3, 3.8, 3.2, p.snowHighlight],
    [-1.6, 3.8, 3, 2, 0.7, 0.7, p.snowHighlight],
    [1.6, 3.8, 3, 2, 0.7, 0.7, p.snowHighlight],
    [0, 2.1, 3.35, 5.8, 0.46, 0.5, p.autumnOchre],
    [0, 0.45, 2.3, 7.2, 2.5, 2.9, p.snowHighlight],
    [0, -1.1, 2.7, 5.5, 1.5, 2.5, p.snowShadow],
    [0, -2, 3.1, 3.3, 1.2, 1.9, p.snowHighlight],
  ],
};

const props: Record<NpcProp, Box[]> = {
  blossom: [
    [0, 0, 0, 0.7, 5, 0.7, p.springLeafDark],
    [1, 1.3, 0, 2.2, 1, 1.3, p.springGrassLight],
    [0, 3.2, 0, 4.4, 1.6, 2, p.blossomPink],
    [0, 3.2, 0, 2, 1.6, 4.4, p.blossomLight],
    [0, 4.1, 0, 1.6, 1, 1.6, p.sunflowerGold],
  ],
  hammer: [
    [0, 0, 0, 1, 1, 4, p.warmBark],
    [0, 0, 3.7, 1, 1, 5, p.warmCedar],
    [0, 0, 5.4, 2.5, 4.4, 2.6, p.stone],
    [0, -1.8, 5.4, 2.8, 1.4, 2.9, p.slate],
  ],
  brush: [
    [0, 0, 0, 0.8, 0.8, 4, p.warmBark],
    [0, 0, 5.5, 0.85, 0.85, 8, p.warmCedar],
    [0, 0, 9.4, 1.5, 1.3, 1.6, p.sunflowerGold],
    [0, 0, 11, 1.6, 1.4, 1.9, p.waterShallow],
  ],
  rod: [
    [0, 0, 0, 1, 1, 4.5, p.warmBark],
    [0, -1, 1.7, 1.7, 1.8, 1.7, p.slate],
    [0, 0, 7.5, 0.65, 0.65, 11, p.warmCedar],
    [0, 0, 13, 0.9, 0.9, 2, p.mapleCrimson],
  ],
  stick: [
    [0, 0, 0, 1.3, 1.2, 3.6, p.warmCedar],
    [0, -3.9, 1, 1, 7.9, 1, p.warmBark],
    [0, -1.2, 1, 1.2, 1, 1.2, p.sunflowerGold],
    [0, -7.7, 1, 1.2, 1, 1.2, p.slate],
  ],
  lamp: [
    [0, 0, 0, 3, 0.8, 0.8, p.warmBark],
    [-1.3, -1, 0, 0.6, 2.2, 0.6, p.warmBark],
    [1.3, -1, 0, 0.6, 2.2, 0.6, p.warmBark],
    [0, -2, 0, 3.8, 0.9, 3.8, p.roofTerracotta],
    [0, -3.8, 0, 3, 3.1, 3, p.warmLantern],
    [0, -5.5, 0, 3.7, 0.9, 3.7, p.warmBark],
  ],
};

class Boxes {
  private readonly cube = new THREE.BoxGeometry();
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  readonly indices: number[] = [];

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  add(boxes: Box[]): void {
    const position = this.cube.getAttribute('position');
    const normal = this.cube.getAttribute('normal');
    const index = this.cube.getIndex()!;
    for (const [x, y, z, w, h, d, hex] of boxes) {
      const base = this.vertexCount;
      const color = new THREE.Color(hex);
      for (let i = 0; i < position.count; i++) {
        this.positions.push(
          (x + position.getX(i) * w) / 16,
          (y + position.getY(i) * h) / 16,
          (z + position.getZ(i) * d) / 16,
        );
        this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
        this.colors.push(color.r, color.g, color.b);
      }
      for (let i = 0; i < index.count; i++) this.indices.push(base + index.getX(i));
    }
  }

  build(): THREE.BufferGeometry {
    this.cube.dispose();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    return geometry;
  }
}

export function buildQuestBadge(): THREE.BufferGeometry {
  const boxes = new Boxes();
  boxes.add([
    [0, 2.24, 0, 1.44, 3.52, 1.44, p.sunflowerGold],
    [0, -0.32, 0, 1.44, 1.28, 1.44, p.warmLantern],
  ]);
  return boxes.build();
}

interface Part {
  joint: THREE.Object3D;
  start: number;
  end: number;
}

export class NpcGeometry {
  readonly geometry: THREE.BufferGeometry;
  private readonly parts: Part[] = [];
  private readonly localPositions: THREE.BufferAttribute;
  private readonly localNormals: THREE.BufferAttribute;
  private readonly position: THREE.BufferAttribute;
  private readonly normal: THREE.BufferAttribute;
  private readonly point = new THREE.Vector3();
  private readonly rotation = new THREE.Matrix3();
  private readonly bodyStart: number;
  private readonly bodyEnd: number;
  private readonly leadingProp?: NpcProp;

  constructor(id: NpcId, pose: NpcPose) {
    const boxes = new Boxes();
    const add = (joint: THREE.Object3D, shapes: Box[]) => {
      const start = boxes.vertexCount;
      boxes.add(shapes);
      this.parts.push({ joint, start, end: boxes.vertexCount });
    };

    if (id === 'sora') this.leadingProp = 'rod';
    if (id === 'oren') this.leadingProp = 'stick';
    if (this.leadingProp) add(pose.grip, props[this.leadingProp]);
    this.bodyStart = boxes.indices.length;

    add(pose.torso, coats[id]);
    add(pose.head, [
      [0, 2.65, 0, 6.8, 5.7, 5.9, p.sand],
      [-1.6, 2.8, 3, 0.95, 1.3, 0.6, p.nightAmbient],
      [1.6, 2.8, 3, 0.95, 1.3, 0.6, p.nightAmbient],
      ...hair[id],
    ]);
    const outfit = outfits[id];
    const width = id === 'bram' ? 2.9 : 2.4;
    for (const arm of [pose.leftArm, pose.rightArm]) {
      add(arm, [
        [0, -1.35, 0, width, 4.2, width, outfit.sleeve],
        [0, -3.25, 0, width + 0.15, 1, width + 0.15, outfit.cuff],
        [0, -4.5, 0.2, width - 0.45, 1.9, width - 0.4, id === 'bram' ? p.wetTilled : p.sand],
      ]);
    }
    for (const leg of [pose.leftLeg, pose.rightLeg]) {
      add(leg, [[0, -2, 0, 2.7, 5.6, 2.7, outfit.pants]]);
    }
    for (const boot of [pose.leftBoot, pose.rightBoot]) {
      add(boot, [
        [0, 1.4, 0.3, 3, 1.9, 3.6, outfit.shoe],
        [0, 0.36, 0.4, 3.1, 0.72, 3.9, p.wetTilled],
      ]);
    }
    this.bodyEnd = boxes.indices.length;
    const trailingProp = { mina: props.blossom, bram: props.hammer, sora: props.brush, oren: props.lamp };
    add(pose.grip, trailingProp[id]);
    if (id === 'bram') {
      boxes.add([
        [5.6, 1.6, 10.3, 4.2, 3.2, 4, p.warmBark],
        [5.6, 3.7, 10.3, 3, 1.4, 2.8, p.darkStone],
        [5.6, 4.9, 10.3, 6, 1.3, 4, p.slate],
        [5.6, 6, 10.3, 4.7, 1, 1.8, p.hearthOrange],
      ]);
    }

    this.geometry = boxes.build();
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0), 1.6);
    this.position = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.normal = this.geometry.getAttribute('normal') as THREE.BufferAttribute;
    this.localPositions = this.position.clone();
    this.localNormals = this.normal.clone();
    this.position.setUsage(THREE.DynamicDrawUsage);
    this.normal.setUsage(THREE.DynamicDrawUsage);
  }

  apply(pose: NpcPose): void {
    const start = pose.prop === this.leadingProp ? 0 : this.bodyStart;
    const end = pose.prop && pose.prop !== this.leadingProp ? this.geometry.getIndex()!.count : this.bodyEnd;
    this.geometry.setDrawRange(start, end - start);
    for (const part of this.parts) {
      if (part.joint === pose.grip && !pose.prop) continue;
      const matrix = part.joint.matrixWorld;
      this.rotation.getNormalMatrix(matrix);
      for (let i = part.start; i < part.end; i++) {
        const v = this.point.fromBufferAttribute(this.localPositions, i).applyMatrix4(matrix);
        this.position.setXYZ(i, v.x, v.y, v.z);
        v.fromBufferAttribute(this.localNormals, i).applyNormalMatrix(this.rotation);
        this.normal.setXYZ(i, v.x, v.y, v.z);
      }
    }
    this.position.needsUpdate = true;
    this.normal.needsUpdate = true;
  }
}

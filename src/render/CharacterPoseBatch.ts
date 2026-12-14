import * as THREE from 'three';
import type { CharacterRig } from './CharacterRig';
import type { PixelToonMaterial } from './PixelToonMaterial';
import { LAYER_OPAQUE, LAYER_OUTLINE, assignRenderLayers } from './layers';

function dynamicAttribute(count: number, size: number) {
  return new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
}

class PoseGeometry extends THREE.BufferGeometry {
  readonly positions: THREE.BufferAttribute;
  readonly normals: THREE.BufferAttribute;
  readonly colors: THREE.BufferAttribute;
  readonly uvs: THREE.BufferAttribute;
  readonly indices: THREE.BufferAttribute;
  readonly boundingBox = new THREE.Box3();
  readonly boundingSphere = new THREE.Sphere();

  constructor(vertices: number, elements: number) {
    super();
    this.positions = dynamicAttribute(vertices, 3);
    this.normals = dynamicAttribute(vertices, 3);
    this.colors = dynamicAttribute(vertices, 3);
    this.uvs = dynamicAttribute(vertices, 2);
    const IndexArray = vertices > 65535 ? Uint32Array : Uint16Array;
    this.indices = new THREE.BufferAttribute(new IndexArray(elements), 1).setUsage(THREE.DynamicDrawUsage);
    this.setAttribute('position', this.positions);
    this.setAttribute('normal', this.normals);
    this.setAttribute('color', this.colors);
    this.setAttribute('uv', this.uvs);
    this.setIndex(this.indices);
  }
}

export class CharacterPoseBatch extends THREE.Mesh<PoseGeometry, PixelToonMaterial> {
  private readonly root: THREE.Group;
  private readonly parts: THREE.Mesh[] = [];
  private readonly inverseRoot = new THREE.Matrix4();
  private readonly transform = new THREE.Matrix4();
  private readonly normalTransform = new THREE.Matrix3();
  private readonly vector = new THREE.Vector3();

  constructor(rig: CharacterRig) {
    super(new PoseGeometry(1024, 2048), rig.material);
    this.root = rig.root;
    this.matrixAutoUpdate = false;
    this.castShadow = true;
    this.receiveShadow = true;
    assignRenderLayers(this, [LAYER_OPAQUE, LAYER_OUTLINE]);
    this.sync();
  }

  private readonly collect = (part: THREE.Object3D) => {
    if (part instanceof THREE.Mesh && part.material.visible) this.parts.push(part);
  };

  override intersectsFrustum(frustum: THREE.Frustum | THREE.FrustumArray): boolean {
    for (const part of this.parts) {
      if (!part.frustumCulled || part.intersectsFrustum(frustum)) return true;
    }
    return false;
  }

  private ensureCapacity(): void {
    let vertices = 0;
    let elements = 0;
    for (const { geometry } of this.parts) {
      const count = geometry.getAttribute('position').count;
      vertices += count;
      elements += geometry.index?.count ?? count;
    }
    if (vertices > this.geometry.positions.count || elements > this.geometry.indices.count) {
      const capacity = Math.max(this.geometry.positions.count, THREE.MathUtils.ceilPowerOfTwo(vertices));
      const indexCapacity = Math.max(this.geometry.indices.count, THREE.MathUtils.ceilPowerOfTwo(elements));
      this.geometry.dispose();
      this.geometry = new PoseGeometry(capacity, indexCapacity);
    }
  }

  sync(): void {
    this.root.updateMatrixWorld(true);
    this.matrix.copy(this.root.matrixWorld);
    this.matrixWorldNeedsUpdate = true;
    this.inverseRoot.copy(this.matrix).invert();
    this.parts.length = 0;
    this.root.traverseVisible(this.collect);
    this.ensureCapacity();

    const { positions, normals, colors, uvs, indices, boundingBox, boundingSphere } = this.geometry;
    boundingBox.makeEmpty();
    let vertex = 0;
    let element = 0;
    let colorsChanged = false;
    let uvsChanged = false;
    let indicesChanged = false;
    for (const part of this.parts) {
      const { geometry } = part;
      const position = geometry.getAttribute('position');
      const normal = geometry.getAttribute('normal');
      const color = geometry.getAttribute('color');
      const uv = geometry.getAttribute('uv');
      const { index, drawRange } = geometry;
      const end = Math.min(index?.count ?? position.count, drawRange.start + drawRange.count);
      for (let i = drawRange.start; i < end; i++, element++) {
        const offset = vertex + (index ? index.getX(i) : i);
        if (indices.getX(element) !== offset) {
          indices.setX(element, offset);
          indicesChanged = true;
        }
      }

      this.transform.multiplyMatrices(this.inverseRoot, part.matrixWorld);
      this.normalTransform.getNormalMatrix(this.transform);
      const v = this.vector;
      for (let i = 0; i < position.count; i++, vertex++) {
        v.fromBufferAttribute(position, i).applyMatrix4(this.transform);
        positions.setXYZ(vertex, v.x, v.y, v.z);
        boundingBox.expandByPoint(v);
        v.fromBufferAttribute(normal, i).applyNormalMatrix(this.normalTransform);
        normals.setXYZ(vertex, v.x, v.y, v.z);

        if (color) v.fromBufferAttribute(color, i);
        else v.setScalar(1);
        if (colors.getX(vertex) !== v.x || colors.getY(vertex) !== v.y || colors.getZ(vertex) !== v.z) {
          colors.setXYZ(vertex, v.x, v.y, v.z);
          colorsChanged = true;
        }
        const u = uv?.getX(i) ?? 0;
        const t = uv?.getY(i) ?? 0;
        if (uvs.getX(vertex) !== u || uvs.getY(vertex) !== t) {
          uvs.setXY(vertex, u, t);
          uvsChanged = true;
        }
      }
    }

    positions.needsUpdate = true;
    normals.needsUpdate = true;
    colors.needsUpdate = colorsChanged;
    uvs.needsUpdate = uvsChanged;
    indices.needsUpdate = indicesChanged;
    this.geometry.setDrawRange(0, element);
    this.visible = element > 0;
    boundingBox.getBoundingSphere(boundingSphere);
  }

  dispose(): void {
    this.removeFromParent();
    this.geometry.dispose();
  }
}

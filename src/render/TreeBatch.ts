import * as THREE from 'three';

interface TreeInstance {
  readonly matrix: THREE.Matrix4;
  readonly tint?: THREE.Color;
  hidden: boolean;
}

export class TreeBatch extends THREE.InstancedMesh {
  private readonly trees: TreeInstance[] = [];
  private readonly order: Int32Array;
  private readonly sphere = new THREE.Sphere();
  private readonly localBounds: THREE.Sphere;
  private cameraCount: number | null = null;
  private shadowCount: number;
  private dirty = false;

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number, windMargin = 0) {
    super(geometry, material, capacity);
    this.order = new Int32Array(capacity).fill(-1);
    this.shadowCount = capacity;
    this.localBounds = geometry.boundingSphere!.clone();
    this.localBounds.radius += windMargin;
  }

  addTree(matrix: THREE.Matrix4, tint?: THREE.Color): void {
    const index = this.trees.length;
    this.trees.push({ matrix: matrix.clone(), tint: tint?.clone(), hidden: false });
    this.order[index] = index;
    this.setMatrixAt(index, matrix);
    if (tint) this.setColorAt(index, tint);
  }

  setTree(index: number, matrix: THREE.Matrix4 | null): void {
    const tree = this.trees[index]!;
    if (tree.hidden !== (matrix === null)) {
      tree.hidden = matrix === null;
      this.shadowCount += tree.hidden ? -1 : 1;
    }
    if (matrix) tree.matrix.copy(matrix);
    this.dirty = true;
  }

  override intersectsFrustum(frustum: THREE.Frustum | THREE.FrustumArray): boolean {
    if (this.cameraCount !== null) return true;
    let visible = 0;
    let end = this.shadowCount;
    let changed = false;
    for (let i = 0; i < this.trees.length; i++) {
      const tree = this.trees[i]!;
      if (tree.hidden) continue;
      this.sphere.copy(this.localBounds).applyMatrix4(tree.matrix).applyMatrix4(this.matrixWorld);
      const inView = frustum.intersectsSphere(this.sphere);
      if (!inView) end--;
      const slot = inView ? visible : end;
      if (inView) visible++;
      if (this.order[slot] === i && !this.dirty) continue;
      this.order[slot] = i;
      this.setMatrixAt(slot, tree.matrix);
      if (tree.tint) this.setColorAt(slot, tree.tint);
      changed = true;
    }
    if (changed) {
      this.instanceMatrix.needsUpdate = true;
      if (this.instanceColor) this.instanceColor.needsUpdate = true;
      this.boundingSphere = null;
    }
    this.dirty = false;
    this.count = this.shadowCount;
    this.cameraCount = visible;
    return true;
  }

  override onBeforeRender(): void {
    this.count = this.cameraCount ?? this.shadowCount;
  }

  override onAfterRender(): void {
    this.count = this.shadowCount;
    this.cameraCount = null;
  }
}

import * as THREE from 'three';

export class ScatteredInstances extends THREE.InstancedMesh {
  private readonly instanceTransform = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere();

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, count: number, private readonly windMargin = 0) {
    super(geometry, material, count);
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  }

  override intersectsFrustum(frustum: THREE.Frustum | THREE.FrustumArray): boolean {
    for (let i = 0; i < this.count; i++) {
      this.getMatrixAt(i, this.instanceTransform);
      this.sphere.copy(this.geometry.boundingSphere!);
      this.sphere.radius += this.windMargin;
      this.sphere.applyMatrix4(this.instanceTransform).applyMatrix4(this.matrixWorld);
      if (frustum.intersectsSphere(this.sphere)) return true;
    }
    return false;
  }
}

import type * as THREE from 'three';

export const LAYER_OPAQUE = 0;
export const LAYER_OUTLINE = 1;
export const LAYER_WATER = 2;
export const LAYER_FX = 3;
export const LAYER_EMISSIVE = 4;

export type RenderLayer =
  | typeof LAYER_OPAQUE
  | typeof LAYER_OUTLINE
  | typeof LAYER_WATER
  | typeof LAYER_FX
  | typeof LAYER_EMISSIVE;

export function assignRenderLayers(
  object: THREE.Object3D,
  layers: readonly RenderLayer[],
  recursive = true,
): void {
  const apply = (node: THREE.Object3D) => {
    node.layers.disableAll();
    for (const layer of layers) {
      node.layers.enable(layer);
    }
  };

  if (recursive) {
    object.traverse(apply);
  } else {
    apply(object);
  }
}

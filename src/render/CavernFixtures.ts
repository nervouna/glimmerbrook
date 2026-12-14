import * as THREE from 'three';
import { PALETTE as P } from '../content/palette';
import { getCavernStratum } from '../sim/cavern';
import { createRng, hashSeed } from '../sim/rng';
import type { ZoneState } from '../sim/state';
import { cavernPalette } from './CavernStrata';
import { GeometryBuilder } from './GeometryBuilder';
import type { PointLightSource } from './LightingController';
import { ARCH_ATLAS_SPEC as arch, ARCH_SLOTS, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS } from './PixelTextures';
import { LAYER_EMISSIVE, LAYER_OPAQUE, assignRenderLayers } from './layers';

function timber(b: GeometryBuilder, x: number, y: number, z: number, width: number, height: number, depth: number) {
  b.addTiledBox(x, y, z, width, height, depth, arch, ARCH_SLOTS.cedarPlanks, P.creamPlaster);
}

function iron(b: GeometryBuilder, x: number, y: number, z: number, width: number, height: number, depth: number) {
  b.addTiledBox(x, y, z, width, height, depth, arch, ARCH_SLOTS.slateTrim);
}

function glass(b: GeometryBuilder, x: number, y: number, z: number, width: number, height: number, color: string) {
  b.addTiledBox(x, y, z, width, height, width, EMISSIVE_ATLAS_SPEC, EMISSIVE_SLOTS.lanternGlass, color);
}

function ladder(b: GeometryBuilder, x: number, z: number, down: boolean) {
  const top = down ? 0.625 : 2;
  const rungs = down ? 2 : 6;
  const offset = down ? 0.1875 : 0;
  b.addTiledBox(x, 0.025, z, 0.875, 0.05, 0.875, arch, ARCH_SLOTS.canvas, P.nightAmbient);
  for (const sign of [-1, 1]) {
    timber(b, x + sign * 0.4375, 0.0625, z, 0.125, 0.125, 1);
    timber(b, x, 0.0625, z + sign * 0.4375, 0.75, 0.125, 0.125);
    const post = x + sign * 0.3125;
    timber(b, post, top / 2, z + offset, 0.125, top, 0.125);
    iron(b, post, top - 0.0625, z + offset, 0.1875, 0.125, 0.1875);
    iron(b, post, 0.125, z + offset, 0.1875, 0.125, 0.1875);
  }
  for (let i = 0; i < rungs; i++) {
    const y = 0.1875 + i * (top - 0.375) / (rungs - 1);
    b.addTiledBox(x, y, z + offset, 0.5, 0.09375, 0.125, arch, ARCH_SLOTS.canvas, P.sand);
  }
}

function elevator(b: GeometryBuilder, glow: GeometryBuilder, x: number, z: number) {
  iron(b, x, 0.0625, z, 1, 0.125, 1);
  for (let i = -2; i <= 2; i++) {
    timber(b, x + i * 0.1875, 0.18, z, 0.16, 0.125, 0.875);
  }
  for (const sign of [-1, 1]) {
    const post = x + sign * 0.375;
    timber(b, post, 1, z - 0.25, 0.1875, 1.875, 0.1875);
    iron(b, post, 1.75, z - 0.25, 0.25, 0.25, 0.25);
    iron(b, post, 0.5, z + 0.3125, 0.125, 0.625, 0.125);
    timber(b, post, 0.8125, z + 0.0625, 0.125, 0.125, 0.75);
    iron(b, x + sign * 0.1875, 1.43, z - 0.25, 0.0625, 1.375, 0.0625);
  }
  timber(b, x, 1.9375, z - 0.25, 1, 0.1875, 0.25);
  for (const dz of [-0.125, 0.125]) {
    b.addTiledBox(x, 2, z - 0.25 + dz, 0.5, 0.375, 0.0625, arch, ARCH_SLOTS.canvas, P.autumnOchre);
    iron(b, x, 2, z - 0.25 + dz * 1.5, 0.1875, 0.1875, 0.0625);
  }
  timber(b, x, 0.875, z - 0.25, 0.625, 0.375, 0.25);
  glass(glow, x, 1.4375, z - 0.125, 0.1875, 0.25, P.waterFoam);
}

export function buildCavernFixtures(zone: ZoneState, floor: number, lights: PointLightSource[]) {
  const props = new GeometryBuilder();
  const glow = new GeometryBuilder();
  const down = new GeometryBuilder();
  const glint = new GeometryBuilder();
  const palette = cavernPalette(floor);
  let lamp = 0;
  for (const prop of zone.props) {
    const x = prop.x + 0.5;
    const z = prop.y + 0.5;
    if (prop.kind === 'cavern_ladder_up') ladder(props, x, z, false);
    if (prop.kind === 'cavern_elevator') elevator(props, glow, x, z);
    if (prop.kind !== 'cavern_lantern_pillar') continue;

    const style = (floor + lamp++) % 4;
    const height = 0.5 + style * 0.1875;
    const width = style % 2 === 0 ? 0.375 : 0.25;
    props.addHexPrism(x, 0, 0.3, z, 0.45, 0.33, arch, ARCH_SLOTS.canvas, palette.rock, { capTop: true });
    if (style < 2) {
      props.addHexPrism(x, 0.28, height, z, 0.3125, 0.1875, arch, ARCH_SLOTS.canvas, palette.rim);
    } else {
      timber(props, x, height / 2, z, 0.25, height, 0.25);
      iron(props, x, height - 0.1875, z, 0.3125, 0.125, 0.3125);
    }
    iron(props, x, height, z, width + 0.125, 0.125, width + 0.125);
    glass(glow, x, height + 0.1875, z, width, 0.25, palette.light);
    props.addHexPrism(x, height + 0.3125, height + 0.5, z, width, 0.0625, arch, ARCH_SLOTS.canvas, palette.seam, { capTop: true });
    lights.push({
      id: prop.id, position: new THREE.Vector3(x, height + 0.1875, z),
      color: palette.light, radius: 6.5, intensity: 1.25, emissiveScaled: false,
    });
  }
  ladder(down, 0, 0, true);
  glass(glint, 0.3125, 0.6875, 0.1875, 0.125, 0.125, P.sunflowerGold);
  return { props: props.build(), glow: glow.build(), down: down.build(), glint: glint.build() };
}

export function buildCavernMotes(floor: number, lights: readonly PointLightSource[]) {
  const rng = createRng(hashSeed(floor, 908));
  const stratum = getCavernStratum(floor);
  const droplet = stratum === 'cobalt_crystal';
  const spark = stratum === 'glimmer_heart';
  const motes = lights.flatMap(({ position }) => Array.from({ length: 3 }, () => ({
    x: position.x + rng.next() * 1.5 - 0.75,
    z: position.z + rng.next() * 1.5 - 0.75,
    phase: rng.next(),
    speed: 0.15 + rng.next() * 0.18,
  })));
  const b = new GeometryBuilder();
  b.addTiledBox(0, 0, 0, 1.5, 1.5, 1.5, arch, ARCH_SLOTS.canvas, P.snowHighlight, { bottom: true });
  const geometry = b.build();
  const material = new THREE.MeshBasicMaterial({ color: cavernPalette(floor).light });
  const mesh = new THREE.InstancedMesh(geometry, material, motes.length);
  mesh.name = 'cavern_motes';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  assignRenderLayers(mesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
  const matrix = new THREE.Matrix4();
  function update(time: number) {
    for (let i = 0; i < motes.length; i++) {
      const mote = motes[i]!;
      const t = (time * mote.speed + mote.phase) % 1;
      const wave = Math.sin(Math.PI * t);
      const size = (spark ? wave ** 6 : wave) * 0.055;
      const y = droplet ? 1.65 - t * t * 1.58 : 0.16 + t * (spark ? 1.35 : 0.65);
      const drift = droplet ? 0 : Math.sin(time + i) * 0.18;
      matrix.makeScale(size, droplet ? size * 2.5 : size, size);
      matrix.setPosition(mote.x + drift, y, mote.z);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  update(0);
  mesh.computeBoundingSphere();
  mesh.boundingSphere!.radius += 2;
  return { mesh, update };
}

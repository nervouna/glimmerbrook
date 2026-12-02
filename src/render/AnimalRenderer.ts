import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import {
  COOP_MEADOW_BOUNDS,
  COOP_NEST_BOX_TILE,
  COOP_TROUGH_TILE,
  MAX_COOP_CHICKENS,
  MAX_TROUGH_HAY,
  canChickensGrazeOutdoors,
} from '../sim/animals';
import {
  BARN_CRATE_TILE,
  BARN_MEADOW_BOUNDS,
  BARN_TROUGH_TILE,
  MAX_BARN_ANIMALS,
  MAX_BARN_TROUGH_HAY,
} from '../sim/barn';
import type { BarnAnimalSpecies, ChickenVariant, WorldState } from '../sim/state';
import type { PointLightSource, SharedLightingUniforms } from './LightingController';
import { PixelToonMaterial } from './PixelToonMaterial';
import {
  LAYER_EMISSIVE,
  LAYER_FX,
  LAYER_OPAQUE,
  LAYER_OUTLINE,
  assignRenderLayers,
} from './layers';

const PX = 1 / 16;
const MAX_NEST_EGGS = 4;
const MAX_BARN_GOODS = 4;
const MAX_HEART_FX = 8;

interface ColoredBuffers {
  pos: number[];
  norm: number[];
  uv: number[];
  col: number[];
  idx: number[];
}

function createBuffers(): ColoredBuffers {
  return { pos: [], norm: [], uv: [], col: [], idx: [] };
}

function appendBox(
  buf: ColoredBuffers,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  colorHex: string,
  rotX = 0,
  rotY = 0,
  rotZ = 0,
): void {
  const box = new THREE.BoxGeometry(sx, sy, sz);
  const mat = new THREE.Matrix4().compose(
    new THREE.Vector3(cx, cy, cz),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ)),
    new THREE.Vector3(1, 1, 1),
  );
  const nMat = new THREE.Matrix3().getNormalMatrix(mat);
  const pos = box.getAttribute('position');
  const norm = box.getAttribute('normal');
  const uv = box.getAttribute('uv');
  const idx = box.getIndex();
  const base = buf.pos.length / 3;
  const c = new THREE.Color(colorHex);
  const tv = new THREE.Vector3();
  const tn = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 1) {
    tv.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mat);
    tn.set(norm.getX(i), norm.getY(i), norm.getZ(i)).applyMatrix3(nMat).normalize();
    buf.pos.push(tv.x, tv.y, tv.z);
    buf.norm.push(tn.x, tn.y, tn.z);
    buf.uv.push(uv.getX(i), uv.getY(i));
    buf.col.push(c.r, c.g, c.b);
  }
  if (idx) {
    for (let i = 0; i < idx.count; i += 1) {
      buf.idx.push(base + idx.getX(i));
    }
  }
  box.dispose();
}

function finalizeGeometry(buf: ColoredBuffers): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  geom.setIndex(buf.idx);
  geom.computeBoundingSphere();
  return geom;
}

function appendTrimmedRoofWing(
  b: ColoredBuffers,
  cx: number,
  cy: number,
  cz: number,
  spanX: number,
  thickness: number,
  slopeDepth: number,
  rotX: number,
): void {
  appendBox(b, cx, cy, cz, spanX, thickness, slopeDepth, PALETTE.roofTerracotta, rotX, 0, 0);
  const soffitOffset = thickness * 0.5 + 0.01;
  const soffitY = cy - Math.cos(rotX) * soffitOffset;
  const soffitZ = cz + Math.sin(rotX) * soffitOffset;
  appendBox(b, cx, soffitY, soffitZ, spanX - 0.06, 0.06, slopeDepth - 0.04, PALETTE.warmCedar, rotX, 0, 0);

  const eaveDirZ = rotX >= 0 ? 1 : -1;
  const eaveZ = cz + eaveDirZ * (slopeDepth * 0.5 * Math.cos(rotX) - 0.01);
  const eaveY = cy - slopeDepth * 0.5 * Math.sin(Math.abs(rotX)) - 0.04;
  appendBox(b, cx, eaveY, eaveZ, spanX + 0.04, 0.12, 0.09, PALETTE.warmBark);

  const bargeX = spanX * 0.5 + 0.02;
  appendBox(b, cx - bargeX, cy, cz, 0.1, thickness + 0.04, slopeDepth + 0.04, PALETTE.warmBark, rotX, 0, 0);
  appendBox(b, cx + bargeX, cy, cz, 0.1, thickness + 0.04, slopeDepth + 0.04, PALETTE.warmBark, rotX, 0, 0);
}

function buildCoopStructureGeometry(): THREE.BufferGeometry {
  const b = createBuffers();
  appendBox(b, 6.5, 0.125, 12.0, 2.85, 0.25, 1.9, PALETTE.stone);
  appendBox(b, 6.5, 0.85, 11.85, 2.6, 1.2, 1.5, PALETTE.creamPlaster);
  appendBox(b, 5.28, 0.85, 11.85, 0.18, 1.24, 1.56, PALETTE.warmBark);
  appendBox(b, 7.72, 0.85, 11.85, 0.18, 1.24, 1.56, PALETTE.warmBark);
  appendBox(b, 6.5, 0.85, 12.6, 2.62, 0.18, 0.12, PALETTE.warmCedar);
  appendBox(b, 6.5, 1.72, 11.85, 2.4, 0.56, 1.0, PALETTE.creamPlaster);
  appendTrimmedRoofWing(b, 6.5, 1.69, 11.35, 3.0, 0.26, 1.15, -0.45);
  appendTrimmedRoofWing(b, 6.5, 1.69, 12.35, 3.0, 0.26, 1.15, 0.45);
  appendBox(b, 6.5, 2.02, 11.85, 3.08, 0.18, 0.28, PALETTE.slate);
  appendBox(b, 6.45, 0.46, 12.62, 0.56, 0.5, 0.1, '#261d24');
  appendBox(b, 6.45, 0.26, 12.82, 0.62, 0.08, 0.42, PALETTE.warmCedar, 0.35, 0, 0);

  const nx = COOP_NEST_BOX_TILE.x + 0.5;
  const nz = COOP_NEST_BOX_TILE.y + 0.15;
  appendBox(b, nx, 0.24, nz, 0.72, 0.48, 0.56, PALETTE.warmCedar);
  appendBox(b, nx, 0.48, nz, 0.6, 0.08, 0.44, PALETTE.sand);
  appendBox(b, nx, 0.78, nz - 0.12, 0.8, 0.12, 0.66, PALETTE.roofTerracotta, 0.22, 0, 0);
  appendBox(b, nx - 0.32, 0.58, nz, 0.08, 0.42, 0.48, PALETTE.warmBark);
  appendBox(b, nx + 0.32, 0.58, nz, 0.08, 0.42, 0.48, PALETTE.warmBark);

  const tx = COOP_TROUGH_TILE.x + 0.45;
  const tz = COOP_TROUGH_TILE.y + 0.15;
  appendBox(b, tx, 0.2, tz, 0.85, 0.28, 0.52, PALETTE.warmBark);
  appendBox(b, tx, 0.35, tz - 0.22, 0.85, 0.2, 0.08, PALETTE.warmCedar);
  appendBox(b, tx, 0.35, tz + 0.22, 0.85, 0.2, 0.08, PALETTE.warmCedar);
  appendBox(b, tx - 0.39, 0.35, tz, 0.08, 0.2, 0.44, PALETTE.warmCedar);
  appendBox(b, tx + 0.39, 0.35, tz, 0.08, 0.2, 0.44, PALETTE.warmCedar);

  const posts: ReadonlyArray<readonly [number, number]> = [
    [4.1, 13.0],
    [4.1, 14.3],
    [4.1, 15.55],
    [5.6, 15.55],
    [7.3, 15.55],
    [8.9, 15.55],
    [8.9, 14.3],
    [8.9, 13.0],
  ];
  for (const [px, pz] of posts) {
    appendBox(b, px, 0.34, pz, 0.18, 0.68, 0.18, PALETTE.warmBark);
  }
  appendBox(b, 4.1, 0.46, 14.28, 0.1, 0.1, 2.55, PALETTE.warmCedar);
  appendBox(b, 4.1, 0.24, 14.28, 0.1, 0.1, 2.55, PALETTE.warmCedar);
  appendBox(b, 8.9, 0.46, 14.28, 0.1, 0.1, 2.55, PALETTE.warmCedar);
  appendBox(b, 8.9, 0.24, 14.28, 0.1, 0.1, 2.55, PALETTE.warmCedar);
  appendBox(b, 6.5, 0.46, 15.55, 4.8, 0.1, 0.1, PALETTE.warmCedar);
  appendBox(b, 6.5, 0.24, 15.55, 4.8, 0.1, 0.1, PALETTE.warmCedar);

  return finalizeGeometry(b);
}

function buildBarnStructureGeometry(): THREE.BufferGeometry {
  const b = createBuffers();
  // Stone foundation pad (x: 4..7, y: 18..20 -> world cx=6.0, cz=19.5)
  appendBox(b, 6.0, 0.14, 19.5, 3.8, 0.28, 2.75, PALETTE.stone);
  // Warm cream plaster & cedar lower barn body
  appendBox(b, 6.0, 1.1, 19.35, 3.5, 1.65, 2.25, PALETTE.warmCedar);
  appendBox(b, 6.0, 1.55, 19.35, 3.44, 0.85, 2.18, PALETTE.creamPlaster);
  // Timber corner posts & cross-beam framing
  for (const [px, pz] of [
    [4.3, 18.28],
    [7.7, 18.28],
    [4.3, 20.42],
    [7.7, 20.42],
  ] as const) {
    appendBox(b, px, 1.15, pz, 0.22, 1.75, 0.22, PALETTE.warmBark);
  }
  appendBox(b, 6.0, 1.2, 20.46, 3.55, 0.16, 0.12, PALETTE.warmBark);
  // Gable peaks & sloped terracotta roof
  appendBox(b, 6.0, 2.26, 19.35, 3.25, 0.72, 1.42, PALETTE.creamPlaster);
  appendTrimmedRoofWing(b, 6.0, 2.27, 18.68, 3.96, 0.28, 1.58, -0.46);
  appendTrimmedRoofWing(b, 6.0, 2.27, 20.02, 3.96, 0.28, 1.58, 0.46);
  appendBox(b, 6.0, 2.72, 19.35, 4.06, 0.2, 0.34, PALETTE.slate);
  // Hayloft dormer with golden hay bale peeking out
  appendBox(b, 6.0, 2.12, 20.28, 1.05, 0.68, 0.8, PALETTE.warmCedar);
  appendBox(b, 6.0, 2.56, 20.32, 1.26, 0.24, 0.98, PALETTE.roofTerracotta);
  appendBox(b, 6.0, 2.43, 20.32, 1.3, 0.08, 1.02, PALETTE.warmBark);
  appendBox(b, 5.38, 2.56, 20.32, 0.08, 0.26, 1.02, PALETTE.warmBark);
  appendBox(b, 6.62, 2.56, 20.32, 0.08, 0.26, 1.02, PALETTE.warmBark);
  appendBox(b, 6.0, 2.08, 20.68, 0.62, 0.46, 0.16, '#261d24');
  appendBox(b, 6.0, 1.98, 20.72, 0.46, 0.32, 0.18, PALETTE.sunflowerGold);
  // Wide double barn doors facing south
  appendBox(b, 6.0, 0.68, 20.48, 1.26, 1.06, 0.12, PALETTE.warmBark);
  appendBox(b, 5.68, 0.68, 20.52, 0.56, 0.94, 0.08, PALETTE.roofTerracotta);
  appendBox(b, 6.32, 0.68, 20.52, 0.56, 0.94, 0.08, PALETTE.roofTerracotta);
  appendBox(b, 6.0, 0.68, 20.55, 0.1, 0.98, 0.08, PALETTE.creamPlaster);

  // Porch Collection Crate at BARN_CRATE_TILE (4, 21)
  const cx = BARN_CRATE_TILE.x + 0.5;
  const cz = BARN_CRATE_TILE.y + 0.16;
  appendBox(b, cx, 0.24, cz, 0.78, 0.46, 0.58, PALETTE.warmCedar);
  appendBox(b, cx, 0.46, cz, 0.64, 0.06, 0.44, PALETTE.sand);
  appendBox(b, cx - 0.35, 0.3, cz, 0.08, 0.54, 0.58, PALETTE.warmBark);
  appendBox(b, cx + 0.35, 0.3, cz, 0.08, 0.54, 0.58, PALETTE.warmBark);
  appendBox(b, cx, 0.72, cz - 0.08, 0.84, 0.12, 0.66, PALETTE.roofTerracotta, 0.18, 0, 0);

  // Sheltered Barn Hay Trough at BARN_TROUGH_TILE (7, 21)
  const tx = BARN_TROUGH_TILE.x + 0.48;
  const tz = BARN_TROUGH_TILE.y + 0.16;
  appendBox(b, tx, 0.22, tz, 0.92, 0.3, 0.56, PALETTE.warmBark);
  appendBox(b, tx, 0.38, tz - 0.24, 0.92, 0.22, 0.08, PALETTE.warmCedar);
  appendBox(b, tx, 0.38, tz + 0.24, 0.92, 0.22, 0.08, PALETTE.warmCedar);
  appendBox(b, tx - 0.42, 0.38, tz, 0.08, 0.22, 0.48, PALETTE.warmCedar);
  appendBox(b, tx + 0.42, 0.38, tz, 0.08, 0.22, 0.48, PALETTE.warmCedar);

  // Barn Meadow Cedar Fencing (leaves east side open for cozy entry)
  const posts: ReadonlyArray<readonly [number, number]> = [
    [4.1, 21.6],
    [4.1, 22.8],
    [4.1, 23.88],
    [5.6, 23.88],
    [7.2, 23.88],
    [8.88, 23.88],
    [8.88, 21.6],
  ];
  for (const [fx, fz] of posts) {
    appendBox(b, fx, 0.36, fz, 0.18, 0.72, 0.18, PALETTE.warmBark);
  }
  appendBox(b, 4.1, 0.48, 22.74, 0.1, 0.1, 2.3, PALETTE.warmCedar);
  appendBox(b, 4.1, 0.26, 22.74, 0.1, 0.1, 2.3, PALETTE.warmCedar);
  appendBox(b, 6.49, 0.48, 23.88, 4.78, 0.1, 0.1, PALETTE.warmCedar);
  appendBox(b, 6.49, 0.26, 23.88, 4.78, 0.1, 0.1, PALETTE.warmCedar);

  return finalizeGeometry(b);
}

function buildChickenBodyGeometry(): THREE.BufferGeometry {
  const b = createBuffers();
  appendBox(b, 0, PX * 4.2, 0, PX * 5.2, PX * 4.4, PX * 6.4, '#ffffff');
  appendBox(b, 0, PX * 7.2, PX * 2.1, PX * 3.8, PX * 3.8, PX * 3.8, '#ffffff');
  appendBox(b, 0, PX * 5.2, -PX * 3.3, PX * 3.4, PX * 3.4, PX * 2.2, '#e6ded0');
  appendBox(b, -PX * 2.9, PX * 4.4, -PX * 0.2, PX * 1.1, PX * 2.8, PX * 4.2, '#f0e8da');
  appendBox(b, PX * 2.9, PX * 4.4, -PX * 0.2, PX * 1.1, PX * 2.8, PX * 4.2, '#f0e8da');
  return finalizeGeometry(b);
}

function buildChickenDetailGeometry(): THREE.BufferGeometry {
  const b = createBuffers();
  appendBox(b, 0, PX * 9.5, PX * 2.2, PX * 1.4, PX * 1.8, PX * 2.4, PALETTE.roofTerracotta);
  appendBox(b, 0, PX * 7.0, PX * 4.5, PX * 1.4, PX * 1.2, PX * 1.4, PALETTE.warmLantern);
  appendBox(b, -PX * 1.95, PX * 7.7, PX * 3.1, PX * 0.6, PX * 0.8, PX * 0.8, '#261d24');
  appendBox(b, PX * 1.95, PX * 7.7, PX * 3.1, PX * 0.6, PX * 0.8, PX * 0.8, '#261d24');
  appendBox(b, -PX * 1.4, PX * 1.0, PX * 0.4, PX * 1.1, PX * 2.0, PX * 1.4, PALETTE.sunflowerGold);
  appendBox(b, PX * 1.4, PX * 1.0, PX * 0.4, PX * 1.1, PX * 2.0, PX * 1.4, PALETTE.sunflowerGold);
  return finalizeGeometry(b);
}

function buildSheepBodyGeometry(): THREE.BufferGeometry {
  const b = createBuffers();
  // Fluffy cloud-like wool torso & fleece puffs
  appendBox(b, 0, PX * 6.5, 0, PX * 8.2, PX * 6.2, PX * 9.4, '#fffaf0');
  appendBox(b, 0, PX * 9.8, -PX * 0.4, PX * 6.8, PX * 2.0, PX * 7.8, PALETTE.creamPlaster);
  appendBox(b, -PX * 4.3, PX * 6.6, 0, PX * 1.6, PX * 4.8, PX * 7.4, PALETTE.creamPlaster);
  appendBox(b, PX * 4.3, PX * 6.6, 0, PX * 1.6, PX * 4.8, PX * 7.4, PALETTE.creamPlaster);
  // Woolly topknot & tail puff
  appendBox(b, 0, PX * 9.4, PX * 4.8, PX * 3.8, PX * 2.0, PX * 3.0, '#fffaf0');
  appendBox(b, 0, PX * 6.6, -PX * 5.2, PX * 2.8, PX * 2.8, PX * 2.0, PALETTE.creamPlaster);
  return finalizeGeometry(b);
}

function buildSheepDetailGeometry(): THREE.BufferGeometry {
  const b = createBuffers();
  // Dark face, drooping ears, pixel eyes, and 4 sturdy hooves
  appendBox(b, 0, PX * 7.2, PX * 5.6, PX * 4.2, PX * 4.0, PX * 4.2, '#4f3222');
  appendBox(b, -PX * 2.7, PX * 7.4, PX * 5.0, PX * 1.6, PX * 1.4, PX * 2.2, '#3b251b', 0, 0, 0.28);
  appendBox(b, PX * 2.7, PX * 7.4, PX * 5.0, PX * 1.6, PX * 1.4, PX * 2.2, '#3b251b', 0, 0, -0.28);
  appendBox(b, -PX * 1.8, PX * 7.8, PX * 7.5, PX * 0.8, PX * 0.9, PX * 0.6, '#fffaf0');
  appendBox(b, PX * 1.8, PX * 7.8, PX * 7.5, PX * 0.8, PX * 0.9, PX * 0.6, '#fffaf0');
  appendBox(b, 0, PX * 6.4, PX * 7.75, PX * 1.6, PX * 0.9, PX * 0.6, PALETTE.blossomPink);
  for (const [lx, lz] of [
    [-PX * 2.4, PX * 2.8],
    [PX * 2.4, PX * 2.8],
    [-PX * 2.4, -PX * 2.8],
    [PX * 2.4, -PX * 2.8],
  ] as const) {
    appendBox(b, lx, PX * 1.8, lz, PX * 1.8, PX * 3.6, PX * 1.8, '#3b251b');
  }
  return finalizeGeometry(b);
}

function buildGoatBodyGeometry(): THREE.BufferGeometry {
  const b = createBuffers();
  // Warm cream/tan body, neck & head
  appendBox(b, 0, PX * 6.4, -PX * 0.3, PX * 6.0, PX * 5.2, PX * 9.2, PALETTE.sand);
  appendBox(b, 0, PX * 8.6, PX * 3.4, PX * 4.4, PX * 4.4, PX * 3.8, PALETTE.creamPlaster);
  appendBox(b, 0, PX * 10.6, PX * 5.3, PX * 4.2, PX * 3.8, PX * 4.8, PALETTE.creamPlaster);
  // Wagging upright tail
  appendBox(b, 0, PX * 8.6, -PX * 5.2, PX * 1.4, PX * 2.6, PX * 1.4, PALETTE.creamPlaster, -0.45, 0, 0);
  return finalizeGeometry(b);
}

function buildGoatDetailGeometry(): THREE.BufferGeometry {
  const b = createBuffers();
  // Curved slate horns, warm bark muzzle/beard/hooves & ears
  appendBox(b, -PX * 1.4, PX * 13.0, PX * 4.4, PX * 1.1, PX * 2.6, PX * 1.2, PALETTE.slate, -0.35, 0, 0.18);
  appendBox(b, PX * 1.4, PX * 13.0, PX * 4.4, PX * 1.1, PX * 2.6, PX * 1.2, PALETTE.slate, -0.35, 0, -0.18);
  appendBox(b, -PX * 1.5, PX * 14.3, PX * 3.2, PX * 1.0, PX * 1.3, PX * 1.8, PALETTE.darkStone, -0.7, 0, 0.18);
  appendBox(b, PX * 1.5, PX * 14.3, PX * 3.2, PX * 1.0, PX * 1.3, PX * 1.8, PALETTE.darkStone, -0.7, 0, -0.18);
  appendBox(b, -PX * 2.8, PX * 11.2, PX * 4.8, PX * 1.6, PX * 1.1, PX * 2.0, PALETTE.warmCedar, 0, 0, 0.3);
  appendBox(b, PX * 2.8, PX * 11.2, PX * 4.8, PX * 1.6, PX * 1.1, PX * 2.0, PALETTE.warmCedar, 0, 0, -0.3);
  // Muzzle, beard & eyes
  appendBox(b, 0, PX * 9.8, PX * 7.9, PX * 2.8, PX * 2.2, PX * 1.6, PALETTE.warmCedar);
  appendBox(b, 0, PX * 8.2, PX * 7.6, PX * 1.3, PX * 2.0, PX * 1.2, PALETTE.warmBark);
  appendBox(b, -PX * 1.9, PX * 11.2, PX * 6.5, PX * 0.7, PX * 0.9, PX * 0.9, '#261d24');
  appendBox(b, PX * 1.9, PX * 11.2, PX * 6.5, PX * 0.7, PX * 0.9, PX * 0.9, '#261d24');
  for (const [lx, lz] of [
    [-PX * 2.0, PX * 2.8],
    [PX * 2.0, PX * 2.8],
    [-PX * 2.0, -PX * 3.0],
    [PX * 2.0, -PX * 3.0],
  ] as const) {
    appendBox(b, lx, PX * 2.0, lz, PX * 1.5, PX * 4.0, PX * 1.5, PALETTE.warmBark);
  }
  return finalizeGeometry(b);
}

function buildPixelHeartGeometry(): THREE.BufferGeometry {
  const b = createBuffers();
  appendBox(b, -PX * 1.2, PX * 1.2, 0, PX * 2.0, PX * 2.0, PX * 0.8, PALETTE.blossomPink);
  appendBox(b, PX * 1.2, PX * 1.2, 0, PX * 2.0, PX * 2.0, PX * 0.8, PALETTE.blossomPink);
  appendBox(b, 0, 0, 0, PX * 3.8, PX * 2.0, PX * 0.8, PALETTE.mapleCrimson);
  appendBox(b, 0, -PX * 1.4, 0, PX * 1.8, PX * 1.5, PX * 0.8, PALETTE.mapleCrimson);
  return finalizeGeometry(b);
}

function getChickenColorHex(variant: ChickenVariant): string {
  switch (variant) {
    case 'chestnut':
      return PALETTE.warmCedar;
    case 'silkie':
      return PALETTE.slate;
    case 'golden':
      return PALETTE.sunflowerGold;
    case 'cream':
    default:
      return PALETTE.creamPlaster;
  }
}

interface ChickenAnimState {
  id: string;
  variant: ChickenVariant;
  wx: number;
  wz: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  hopAge: number;
  hopDuration: number;
}

interface BarnAnimalAnimState {
  id: string;
  species: BarnAnimalSpecies;
  wx: number;
  wz: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  hopAge: number;
  hopDuration: number;
}

interface HeartParticle {
  wx: number;
  wy: number;
  wz: number;
  age: number;
  duration: number;
}

export class AnimalRenderer {
  readonly group = new THREE.Group();

  private readonly coopGroup = new THREE.Group();
  private readonly barnGroup = new THREE.Group();

  private readonly coopStructMesh: THREE.Mesh;
  private readonly coopWindowMesh: THREE.Mesh;
  private readonly hayMesh: THREE.Mesh;
  private readonly nestEggsInst: THREE.InstancedMesh;
  private readonly chickenBodyInst: THREE.InstancedMesh;
  private readonly chickenDetailInst: THREE.InstancedMesh;

  private readonly barnStructMesh: THREE.Mesh;
  private readonly barnWindowMesh: THREE.Mesh;
  private readonly barnHayMesh: THREE.Mesh;
  private readonly barnGoodsInst: THREE.InstancedMesh;
  private readonly sheepBodyInst: THREE.InstancedMesh;
  private readonly sheepDetailInst: THREE.InstancedMesh;
  private readonly goatBodyInst: THREE.InstancedMesh;
  private readonly goatDetailInst: THREE.InstancedMesh;

  private readonly heartsInst: THREE.InstancedMesh;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly chickenAnims: ChickenAnimState[] = [];
  private readonly barnAnims: BarnAnimalAnimState[] = [];
  private readonly hearts: HeartParticle[] = [];
  private readonly coopPointLight: PointLightSource;
  private readonly barnPointLight: PointLightSource;

  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3(1, 1, 1);
  private readonly tmpColor = new THREE.Color();

  private outdoors = true;

  constructor(sharedUniforms: SharedLightingUniforms) {
    const structGeom = buildCoopStructureGeometry();
    this.geometries.push(structGeom);
    const structMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 230,
    });
    this.materials.push(structMat);
    this.coopStructMesh = new THREE.Mesh(structGeom, structMat);
    this.coopStructMesh.name = 'coop_structure';
    this.coopStructMesh.castShadow = true;
    this.coopStructMesh.receiveShadow = true;
    assignRenderLayers(this.coopStructMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);

    const winGeom = new THREE.BoxGeometry(0.62, 0.44, 0.14);
    this.geometries.push(winGeom);
    const winMat = new PixelToonMaterial({
      sharedUniforms,
      color: PALETTE.slate,
      emissive: PALETTE.warmLantern,
      emissiveIntensity: 1.15,
      emissiveNightScaled: true,
    });
    this.materials.push(winMat);
    this.coopWindowMesh = new THREE.Mesh(winGeom, winMat);
    this.coopWindowMesh.position.set(7.15, 0.92, 12.62);
    assignRenderLayers(this.coopWindowMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);

    const hayGeom = new THREE.BoxGeometry(0.66, 0.24, 0.34);
    this.geometries.push(hayGeom);
    const hayMat = new PixelToonMaterial({
      sharedUniforms,
      color: PALETTE.sunflowerGold,
      outlineObjectId: 0,
    });
    this.materials.push(hayMat);
    this.hayMesh = new THREE.Mesh(hayGeom, hayMat);
    this.hayMesh.position.set(COOP_TROUGH_TILE.x + 0.45, 0.38, COOP_TROUGH_TILE.y + 0.15);
    this.hayMesh.visible = false;
    assignRenderLayers(this.hayMesh, [LAYER_OPAQUE]);

    const eggGeom = new THREE.BoxGeometry(PX * 2.4, PX * 3.1, PX * 2.4);
    this.geometries.push(eggGeom);
    const eggMat = new PixelToonMaterial({
      sharedUniforms,
      outlineObjectId: 0,
    });
    this.materials.push(eggMat);
    this.nestEggsInst = new THREE.InstancedMesh(eggGeom, eggMat, MAX_NEST_EGGS);
    this.nestEggsInst.frustumCulled = false;
    this.nestEggsInst.visible = false;
    this.nestEggsInst.count = 0;
    assignRenderLayers(this.nestEggsInst, [LAYER_OPAQUE]);

    const bodyGeom = buildChickenBodyGeometry();
    this.geometries.push(bodyGeom);
    const bodyMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 232,
      instanceIdStride: 1,
    });
    this.materials.push(bodyMat);
    this.chickenBodyInst = new THREE.InstancedMesh(bodyGeom, bodyMat, MAX_COOP_CHICKENS);
    this.chickenBodyInst.frustumCulled = false;
    this.chickenBodyInst.castShadow = true;
    this.chickenBodyInst.receiveShadow = true;
    this.chickenBodyInst.visible = false;
    this.chickenBodyInst.count = 0;
    assignRenderLayers(this.chickenBodyInst, [LAYER_OPAQUE, LAYER_OUTLINE]);

    const detailGeom = buildChickenDetailGeometry();
    this.geometries.push(detailGeom);
    const detailMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 0,
    });
    this.materials.push(detailMat);
    this.chickenDetailInst = new THREE.InstancedMesh(detailGeom, detailMat, MAX_COOP_CHICKENS);
    this.chickenDetailInst.frustumCulled = false;
    this.chickenDetailInst.castShadow = false;
    this.chickenDetailInst.visible = false;
    this.chickenDetailInst.count = 0;
    assignRenderLayers(this.chickenDetailInst, [LAYER_OPAQUE]);

    this.coopPointLight = {
      id: 'coop_night_window',
      position: new THREE.Vector3(7.15, 1.0, 12.9),
      color: PALETTE.warmLantern,
      radius: 5.5,
      intensity: 1.0,
      emissiveScaled: true,
    };

    this.coopGroup.add(
      this.coopStructMesh,
      this.coopWindowMesh,
      this.hayMesh,
      this.nestEggsInst,
      this.chickenBodyInst,
      this.chickenDetailInst,
    );
    this.coopGroup.visible = false;

    const barnGeom = buildBarnStructureGeometry();
    this.geometries.push(barnGeom);
    const barnMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 234,
    });
    this.materials.push(barnMat);
    this.barnStructMesh = new THREE.Mesh(barnGeom, barnMat);
    this.barnStructMesh.name = 'barn_structure';
    this.barnStructMesh.castShadow = true;
    this.barnStructMesh.receiveShadow = true;
    assignRenderLayers(this.barnStructMesh, [LAYER_OPAQUE, LAYER_OUTLINE]);

    const barnWinGeom = new THREE.BoxGeometry(0.76, 0.44, 0.14);
    this.geometries.push(barnWinGeom);
    this.barnWindowMesh = new THREE.Mesh(barnWinGeom, winMat);
    this.barnWindowMesh.position.set(7.1, 1.48, 20.48);
    assignRenderLayers(this.barnWindowMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);

    const barnHayGeom = new THREE.BoxGeometry(0.72, 0.24, 0.36);
    this.geometries.push(barnHayGeom);
    this.barnHayMesh = new THREE.Mesh(barnHayGeom, hayMat);
    this.barnHayMesh.position.set(BARN_TROUGH_TILE.x + 0.48, 0.4, BARN_TROUGH_TILE.y + 0.16);
    this.barnHayMesh.visible = false;
    assignRenderLayers(this.barnHayMesh, [LAYER_OPAQUE]);

    const goodsGeom = new THREE.BoxGeometry(PX * 3.0, PX * 3.4, PX * 3.0);
    this.geometries.push(goodsGeom);
    this.barnGoodsInst = new THREE.InstancedMesh(goodsGeom, eggMat, MAX_BARN_GOODS);
    this.barnGoodsInst.frustumCulled = false;
    this.barnGoodsInst.visible = false;
    this.barnGoodsInst.count = 0;
    assignRenderLayers(this.barnGoodsInst, [LAYER_OPAQUE]);

    const sheepBodyGeom = buildSheepBodyGeometry();
    this.geometries.push(sheepBodyGeom);
    const sheepBodyMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 235,
      instanceIdStride: 1,
    });
    this.materials.push(sheepBodyMat);
    this.sheepBodyInst = new THREE.InstancedMesh(sheepBodyGeom, sheepBodyMat, MAX_BARN_ANIMALS);
    this.sheepBodyInst.frustumCulled = false;
    this.sheepBodyInst.castShadow = true;
    this.sheepBodyInst.receiveShadow = true;
    this.sheepBodyInst.visible = false;
    this.sheepBodyInst.count = 0;
    assignRenderLayers(this.sheepBodyInst, [LAYER_OPAQUE, LAYER_OUTLINE]);

    const sheepDetailGeom = buildSheepDetailGeometry();
    this.geometries.push(sheepDetailGeom);
    this.sheepDetailInst = new THREE.InstancedMesh(sheepDetailGeom, detailMat, MAX_BARN_ANIMALS);
    this.sheepDetailInst.frustumCulled = false;
    this.sheepDetailInst.castShadow = false;
    this.sheepDetailInst.visible = false;
    this.sheepDetailInst.count = 0;
    assignRenderLayers(this.sheepDetailInst, [LAYER_OPAQUE]);

    const goatBodyGeom = buildGoatBodyGeometry();
    this.geometries.push(goatBodyGeom);
    const goatBodyMat = new PixelToonMaterial({
      sharedUniforms,
      vertexColors: true,
      outlineObjectId: 236,
      instanceIdStride: 1,
    });
    this.materials.push(goatBodyMat);
    this.goatBodyInst = new THREE.InstancedMesh(goatBodyGeom, goatBodyMat, MAX_BARN_ANIMALS);
    this.goatBodyInst.frustumCulled = false;
    this.goatBodyInst.castShadow = true;
    this.goatBodyInst.receiveShadow = true;
    this.goatBodyInst.visible = false;
    this.goatBodyInst.count = 0;
    assignRenderLayers(this.goatBodyInst, [LAYER_OPAQUE, LAYER_OUTLINE]);

    const goatDetailGeom = buildGoatDetailGeometry();
    this.geometries.push(goatDetailGeom);
    this.goatDetailInst = new THREE.InstancedMesh(goatDetailGeom, detailMat, MAX_BARN_ANIMALS);
    this.goatDetailInst.frustumCulled = false;
    this.goatDetailInst.castShadow = false;
    this.goatDetailInst.visible = false;
    this.goatDetailInst.count = 0;
    assignRenderLayers(this.goatDetailInst, [LAYER_OPAQUE]);

    this.barnPointLight = {
      id: 'barn_night_window',
      position: new THREE.Vector3(7.1, 1.5, 20.85),
      color: PALETTE.warmLantern,
      radius: 6.2,
      intensity: 1.05,
      emissiveScaled: true,
    };

    this.barnGroup.add(
      this.barnStructMesh,
      this.barnWindowMesh,
      this.barnHayMesh,
      this.barnGoodsInst,
      this.sheepBodyInst,
      this.sheepDetailInst,
      this.goatBodyInst,
      this.goatDetailInst,
    );
    this.barnGroup.visible = false;

    const heartGeom = buildPixelHeartGeometry();
    this.geometries.push(heartGeom);
    const heartMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true });
    this.materials.push(heartMat);
    this.heartsInst = new THREE.InstancedMesh(heartGeom, heartMat, MAX_HEART_FX);
    this.heartsInst.frustumCulled = false;
    this.heartsInst.visible = false;
    this.heartsInst.count = 0;
    assignRenderLayers(this.heartsInst, [LAYER_FX]);

    this.group.add(this.coopGroup, this.barnGroup, this.heartsInst);
    this.group.visible = false;
  }

  getPointLights(): readonly PointLightSource[] {
    if (!this.group.visible) return [];
    const lights: PointLightSource[] = [];
    if (this.coopGroup.visible) lights.push(this.coopPointLight);
    if (this.barnGroup.visible) lights.push(this.barnPointLight);
    return lights;
  }

  getMeshCount(): number {
    if (!this.group.visible) return 0;
    let count = 0;
    if (this.coopGroup.visible) {
      count += 2;
      if (this.hayMesh.visible) count += 1;
      if (this.nestEggsInst.visible && this.nestEggsInst.count > 0) count += 1;
      if (this.chickenBodyInst.visible && this.chickenBodyInst.count > 0) count += 2;
    }
    if (this.barnGroup.visible) {
      count += 2;
      if (this.barnHayMesh.visible) count += 1;
      if (this.barnGoodsInst.visible && this.barnGoodsInst.count > 0) count += 1;
      if (this.sheepBodyInst.visible && this.sheepBodyInst.count > 0) count += 2;
      if (this.goatBodyInst.visible && this.goatBodyInst.count > 0) count += 2;
    }
    if (this.heartsInst.visible && this.heartsInst.count > 0) count += 1;
    return count;
  }

  syncFromWorld(world: WorldState): void {
    const coopVisible = world.coop.built || world.restorationStage >= 2;
    const barnVisible = world.barn.built;
    const visible = world.activeZone === 'homestead' && (coopVisible || barnVisible);
    this.group.visible = visible;
    this.coopGroup.visible = visible && coopVisible;
    this.barnGroup.visible = visible && barnVisible;
    if (!visible) {
      return;
    }

    this.outdoors = canChickensGrazeOutdoors(world.calendar.season, world.weather);

    if (coopVisible) {
      const hayRatio = Math.max(0, Math.min(1, world.coop.hayInTrough / MAX_TROUGH_HAY));
      this.hayMesh.visible = hayRatio > 0;
      if (hayRatio > 0) {
        const sy = 0.28 + hayRatio * 0.72;
        this.hayMesh.scale.set(1, sy, 1);
        this.hayMesh.position.set(
          COOP_TROUGH_TILE.x + 0.45,
          0.26 + sy * 0.12,
          COOP_TROUGH_TILE.y + 0.15,
        );
      }

      const flatEggs: Array<{ itemId: string }> = [];
      for (const stack of world.coop.nestEggs) {
        for (let c = 0; c < stack.count && flatEggs.length < MAX_NEST_EGGS; c += 1) {
          flatEggs.push({ itemId: stack.itemId });
        }
      }
      const nx = COOP_NEST_BOX_TILE.x + 0.5;
      const nz = COOP_NEST_BOX_TILE.y + 0.15;
      const offsets: ReadonlyArray<readonly [number, number]> = [
        [-0.14, -0.06],
        [0.14, -0.06],
        [-0.12, 0.1],
        [0.14, 0.1],
      ];
      for (let i = 0; i < flatEggs.length; i += 1) {
        const [ox, oz] = offsets[i]!;
        this.tmpPos.set(nx + ox, 0.58, nz + oz);
        this.tmpQuat.setFromEuler(this.tmpEuler.set(0.15, i * 0.7, 0.1));
        this.tmpScale.setScalar(1.0);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.nestEggsInst.setMatrixAt(i, this.tmpMatrix);
        this.tmpColor.set(
          flatEggs[i]!.itemId === 'golden_egg' ? PALETTE.sunflowerGold : PALETTE.creamPlaster,
        );
        this.nestEggsInst.setColorAt(i, this.tmpColor);
      }
      this.nestEggsInst.count = flatEggs.length;
      this.nestEggsInst.visible = flatEggs.length > 0;
      if (flatEggs.length > 0) {
        this.nestEggsInst.instanceMatrix.needsUpdate = true;
        if (this.nestEggsInst.instanceColor) {
          this.nestEggsInst.instanceColor.needsUpdate = true;
        }
      }

      const existingById = new Map(this.chickenAnims.map((c) => [c.id, c]));
      this.chickenAnims.length = 0;
      for (let i = 0; i < world.coop.chickens.length && i < MAX_COOP_CHICKENS; i += 1) {
        const ch = world.coop.chickens[i]!;
        const prev = existingById.get(ch.id);
        this.chickenAnims.push({
          id: ch.id,
          variant: ch.variant,
          wx: prev?.wx ?? ch.x,
          wz: prev?.wz ?? ch.y,
          yaw: prev?.yaw ?? (i % 2 === 0 ? 0.5 : -0.6),
          homeX: ch.x,
          homeZ: ch.y,
          hopAge: prev?.hopAge ?? 0,
          hopDuration: prev?.hopDuration ?? 0,
        });
      }
      this.updateChickensTransform(0);
    }

    if (barnVisible) {
      const barnHayRatio = Math.max(0, Math.min(1, world.barn.hayInTrough / MAX_BARN_TROUGH_HAY));
      this.barnHayMesh.visible = barnHayRatio > 0;
      if (barnHayRatio > 0) {
        const sy = 0.28 + barnHayRatio * 0.72;
        this.barnHayMesh.scale.set(1, sy, 1);
        this.barnHayMesh.position.set(
          BARN_TROUGH_TILE.x + 0.48,
          0.28 + sy * 0.12,
          BARN_TROUGH_TILE.y + 0.16,
        );
      }

      const flatGoods: Array<{ itemId: string }> = [];
      for (const stack of world.barn.collectedGoods) {
        for (let c = 0; c < stack.count && flatGoods.length < MAX_BARN_GOODS; c += 1) {
          flatGoods.push({ itemId: stack.itemId });
        }
      }
      const cx = BARN_CRATE_TILE.x + 0.5;
      const cz = BARN_CRATE_TILE.y + 0.16;
      const offsets: ReadonlyArray<readonly [number, number]> = [
        [-0.14, -0.06],
        [0.14, -0.06],
        [-0.12, 0.1],
        [0.14, 0.1],
      ];
      for (let i = 0; i < flatGoods.length; i += 1) {
        const [ox, oz] = offsets[i]!;
        this.tmpPos.set(cx + ox, 0.56, cz + oz);
        this.tmpQuat.setFromEuler(this.tmpEuler.set(0.08, i * 0.6, 0.06));
        this.tmpScale.setScalar(1.0);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.barnGoodsInst.setMatrixAt(i, this.tmpMatrix);
        this.tmpColor.set(
          flatGoods[i]!.itemId === 'goat_milk' ? PALETTE.waterShallow : PALETTE.creamPlaster,
        );
        this.barnGoodsInst.setColorAt(i, this.tmpColor);
      }
      this.barnGoodsInst.count = flatGoods.length;
      this.barnGoodsInst.visible = flatGoods.length > 0;
      if (flatGoods.length > 0) {
        this.barnGoodsInst.instanceMatrix.needsUpdate = true;
        if (this.barnGoodsInst.instanceColor) {
          this.barnGoodsInst.instanceColor.needsUpdate = true;
        }
      }

      const existingBarnById = new Map(this.barnAnims.map((a) => [a.id, a]));
      this.barnAnims.length = 0;
      for (let i = 0; i < world.barn.animals.length && i < MAX_BARN_ANIMALS; i += 1) {
        const animal = world.barn.animals[i]!;
        const prev = existingBarnById.get(animal.id);
        this.barnAnims.push({
          id: animal.id,
          species: animal.species,
          wx: prev?.wx ?? animal.x,
          wz: prev?.wz ?? animal.y,
          yaw: prev?.yaw ?? (i % 2 === 0 ? 0.45 : -0.55),
          homeX: animal.x,
          homeZ: animal.y,
          hopAge: prev?.hopAge ?? 0,
          hopDuration: prev?.hopDuration ?? 0,
        });
      }
      this.updateBarnAnimalsTransform(0);
    }
  }

  getChickenWorldPositions(): ReadonlyArray<{ id: string; x: number; z: number }> {
    if (!this.coopGroup.visible || !this.outdoors) return [];
    return this.chickenAnims.map((c) => ({ id: c.id, x: c.wx, z: c.wz }));
  }

  getBarnAnimalWorldPositions(): ReadonlyArray<{
    id: string;
    species: BarnAnimalSpecies;
    x: number;
    z: number;
  }> {
    if (!this.barnGroup.visible || !this.outdoors) return [];
    return this.barnAnims.map((a) => ({ id: a.id, species: a.species, x: a.wx, z: a.wz }));
  }

  triggerChickenPet(chickenId: string): void {
    const ch = this.chickenAnims.find((c) => c.id === chickenId);
    if (!ch) return;
    ch.hopDuration = 0.55;
    ch.hopAge = 0;

    for (let i = 0; i < 2; i += 1) {
      if (this.hearts.length >= MAX_HEART_FX) {
        this.hearts.shift();
      }
      this.hearts.push({
        wx: ch.wx + (i === 0 ? -0.14 : 0.14),
        wy: 0.72 + i * 0.12,
        wz: ch.wz,
        age: i * 0.08,
        duration: 1.05,
      });
    }
  }

  triggerBarnAnimalPet(animalId: string): void {
    const animal = this.barnAnims.find((a) => a.id === animalId);
    if (!animal) return;
    animal.hopDuration = 0.58;
    animal.hopAge = 0;

    for (let i = 0; i < 2; i += 1) {
      if (this.hearts.length >= MAX_HEART_FX) {
        this.hearts.shift();
      }
      this.hearts.push({
        wx: animal.wx + (i === 0 ? -0.16 : 0.16),
        wy: 0.96 + i * 0.12,
        wz: animal.wz,
        age: i * 0.08,
        duration: 1.05,
      });
    }
  }

  update(dt: number, elapsedSeconds: number): void {
    if (!this.group.visible) return;
    const safeDt = Math.max(0, dt);

    for (const ch of this.chickenAnims) {
      if (ch.hopDuration > 0) {
        ch.hopAge += safeDt;
        if (ch.hopAge >= ch.hopDuration) {
          ch.hopDuration = 0;
          ch.hopAge = 0;
        }
      }
    }
    for (const animal of this.barnAnims) {
      if (animal.hopDuration > 0) {
        animal.hopAge += safeDt;
        if (animal.hopAge >= animal.hopDuration) {
          animal.hopDuration = 0;
          animal.hopAge = 0;
        }
      }
    }

    if (this.coopGroup.visible) {
      this.updateChickensTransform(elapsedSeconds);
    }
    if (this.barnGroup.visible) {
      this.updateBarnAnimalsTransform(elapsedSeconds);
    }
    this.updateHearts(safeDt, elapsedSeconds);
  }

  private updateChickensTransform(elapsedSeconds: number): void {
    const showChickens = this.outdoors && this.chickenAnims.length > 0;
    this.chickenBodyInst.visible = showChickens;
    this.chickenDetailInst.visible = showChickens;
    this.chickenBodyInst.count = showChickens ? this.chickenAnims.length : 0;
    this.chickenDetailInst.count = showChickens ? this.chickenAnims.length : 0;
    if (!showChickens) return;

    for (let i = 0; i < this.chickenAnims.length; i += 1) {
      const ch = this.chickenAnims[i]!;
      const phase = elapsedSeconds * 1.15 + i * 1.9;
      const offsetX = Math.sin(phase * 0.85) * 0.48;
      const offsetZ = Math.cos(phase * 0.63 + i) * 0.32;
      const prevX = ch.wx;
      const prevZ = ch.wz;
      ch.wx = Math.max(
        COOP_MEADOW_BOUNDS.minX,
        Math.min(COOP_MEADOW_BOUNDS.maxX, ch.homeX + offsetX),
      );
      ch.wz = Math.max(
        COOP_MEADOW_BOUNDS.minY,
        Math.min(COOP_MEADOW_BOUNDS.maxY, ch.homeZ + offsetZ),
      );

      const moveDx = ch.wx - prevX;
      const moveDz = ch.wz - prevZ;
      if (Math.hypot(moveDx, moveDz) > 0.0005) {
        ch.yaw = Math.atan2(moveDx, moveDz);
      }

      const peckCycle = (elapsedSeconds * 1.8 + i * 1.37) % 4.0;
      const peckPitch =
        peckCycle > 2.8 && peckCycle < 3.6
          ? Math.abs(Math.sin((peckCycle - 2.8) * Math.PI * 2.5)) * 0.48
          : 0;
      const waddleRoll = Math.sin(elapsedSeconds * 7.5 + i * 1.5) * 0.08;

      let hopY = 0;
      if (ch.hopDuration > 0) {
        const u = Math.min(1, ch.hopAge / ch.hopDuration);
        hopY = Math.sin(u * Math.PI * 2) * (1 - u * 0.35) * 0.28;
        if (hopY < 0) hopY = -hopY * 0.5;
      }

      this.tmpPos.set(ch.wx, hopY, ch.wz);
      this.tmpQuat.setFromEuler(this.tmpEuler.set(peckPitch, ch.yaw, waddleRoll));
      this.tmpScale.setScalar(1.0);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);

      this.chickenBodyInst.setMatrixAt(i, this.tmpMatrix);
      this.chickenDetailInst.setMatrixAt(i, this.tmpMatrix);

      this.tmpColor.set(getChickenColorHex(ch.variant));
      this.chickenBodyInst.setColorAt(i, this.tmpColor);
    }

    this.chickenBodyInst.instanceMatrix.needsUpdate = true;
    this.chickenDetailInst.instanceMatrix.needsUpdate = true;
    if (this.chickenBodyInst.instanceColor) {
      this.chickenBodyInst.instanceColor.needsUpdate = true;
    }
  }

  private updateBarnAnimalsTransform(elapsedSeconds: number): void {
    const showAnimals = this.outdoors && this.barnAnims.length > 0;
    let sheepCount = 0;
    let goatCount = 0;

    if (showAnimals) {
      for (let i = 0; i < this.barnAnims.length; i += 1) {
        const animal = this.barnAnims[i]!;
        const phase = elapsedSeconds * 0.85 + i * 2.15;
        const offsetX = Math.sin(phase * 0.72) * 0.56;
        const offsetZ = Math.cos(phase * 0.58 + i) * 0.36;
        const prevX = animal.wx;
        const prevZ = animal.wz;
        animal.wx = Math.max(
          BARN_MEADOW_BOUNDS.minX,
          Math.min(BARN_MEADOW_BOUNDS.maxX, animal.homeX + offsetX),
        );
        animal.wz = Math.max(
          BARN_MEADOW_BOUNDS.minY,
          Math.min(BARN_MEADOW_BOUNDS.maxY, animal.homeZ + offsetZ),
        );

        const moveDx = animal.wx - prevX;
        const moveDz = animal.wz - prevZ;
        if (Math.hypot(moveDx, moveDz) > 0.0005) {
          animal.yaw = Math.atan2(moveDx, moveDz);
        }

        const grazeCycle = (elapsedSeconds * 1.4 + i * 1.7) % 4.5;
        const grazePitch =
          grazeCycle > 3.0 && grazeCycle < 4.0
            ? Math.abs(Math.sin((grazeCycle - 3.0) * Math.PI * 2.0)) * 0.24
            : 0;
        const gentleBob = Math.abs(Math.sin(elapsedSeconds * 4.2 + i * 1.3)) * 0.035;
        const wagRoll =
          animal.species === 'goat'
            ? Math.sin(elapsedSeconds * 8.5 + i * 1.8) * 0.06
            : Math.sin(elapsedSeconds * 5.2 + i * 1.5) * 0.04;

        let hopY = 0;
        if (animal.hopDuration > 0) {
          const u = Math.min(1, animal.hopAge / animal.hopDuration);
          hopY = Math.sin(u * Math.PI * 2) * (1 - u * 0.35) * 0.3;
          if (hopY < 0) hopY = -hopY * 0.5;
        }

        this.tmpPos.set(animal.wx, gentleBob + hopY, animal.wz);
        this.tmpQuat.setFromEuler(this.tmpEuler.set(grazePitch, animal.yaw, wagRoll));
        this.tmpScale.setScalar(1.0);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);

        if (animal.species === 'sheep') {
          this.sheepBodyInst.setMatrixAt(sheepCount, this.tmpMatrix);
          this.sheepDetailInst.setMatrixAt(sheepCount, this.tmpMatrix);
          sheepCount += 1;
        } else {
          this.goatBodyInst.setMatrixAt(goatCount, this.tmpMatrix);
          this.goatDetailInst.setMatrixAt(goatCount, this.tmpMatrix);
          goatCount += 1;
        }
      }
    }

    this.sheepBodyInst.count = sheepCount;
    this.sheepDetailInst.count = sheepCount;
    this.sheepBodyInst.visible = sheepCount > 0;
    this.sheepDetailInst.visible = sheepCount > 0;
    if (sheepCount > 0) {
      this.sheepBodyInst.instanceMatrix.needsUpdate = true;
      this.sheepDetailInst.instanceMatrix.needsUpdate = true;
    }

    this.goatBodyInst.count = goatCount;
    this.goatDetailInst.count = goatCount;
    this.goatBodyInst.visible = goatCount > 0;
    this.goatDetailInst.visible = goatCount > 0;
    if (goatCount > 0) {
      this.goatBodyInst.instanceMatrix.needsUpdate = true;
      this.goatDetailInst.instanceMatrix.needsUpdate = true;
    }
  }

  private updateHearts(dt: number, elapsedSeconds: number): void {
    for (let i = this.hearts.length - 1; i >= 0; i -= 1) {
      const h = this.hearts[i]!;
      h.age += dt;
      if (h.age >= h.duration) {
        this.hearts.splice(i, 1);
      }
    }

    const count = Math.min(MAX_HEART_FX, this.hearts.length);
    this.heartsInst.count = count;
    this.heartsInst.visible = count > 0;
    if (count === 0) return;

    for (let i = 0; i < count; i += 1) {
      const h = this.hearts[i]!;
      const u = Math.max(0, Math.min(1, h.age / h.duration));
      const scale = u < 0.2 ? u / 0.2 : Math.max(0.05, 1 - (u - 0.2) / 0.8);
      this.tmpPos.set(h.wx + Math.sin(elapsedSeconds * 5 + i) * 0.05, h.wy + u * 0.65, h.wz);
      this.tmpQuat.setFromEuler(this.tmpEuler.set(0, Math.PI * 0.25, 0));
      this.tmpScale.setScalar(scale);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.heartsInst.setMatrixAt(i, this.tmpMatrix);
    }
    this.heartsInst.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const g of this.geometries) {
      g.dispose();
    }
    for (const m of this.materials) {
      m.dispose();
    }
  }
}

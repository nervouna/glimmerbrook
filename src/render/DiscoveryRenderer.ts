import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import { ELEVATION_HEIGHT, PORCH_HEIGHT } from '../game/collision';
import { isNightGlowForageItemId } from '../sim/curios';
import { getTile } from '../sim/grid';
import type { TileDigSpotKind, ZoneState } from '../sim/state';
import type { SharedLightingUniforms } from './LightingController';
import { PixelToonMaterial } from './PixelToonMaterial';
import { LAYER_EMISSIVE, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE, assignRenderLayers } from './layers';

const MAX_DIG_SPOTS = 24;
const MAX_GLINT_SPARKLES = MAX_DIG_SPOTS * 2;
const MAX_NIGHT_GLOW = 16;

interface DigSpotVisualEntry {
  x: number;
  baseY: number;
  z: number;
  kind: TileDigSpotKind;
  rotY: number;
  seed: number;
}

interface NightGlowVisualEntry {
  x: number;
  baseY: number;
  z: number;
  itemId: string;
  seed: number;
}

function appendBox(
  target: { pos: number[]; norm: number[]; uv: number[]; idx: number[]; col: number[] },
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
  const posAttr = box.getAttribute('position');
  const normAttr = box.getAttribute('normal');
  const uvAttr = box.getAttribute('uv');
  const boxIdx = box.getIndex();
  const base = target.pos.length / 3;
  const tv = new THREE.Vector3();
  const tn = new THREE.Vector3();
  const color = new THREE.Color(colorHex);

  for (let i = 0; i < posAttr.count; i += 1) {
    tv.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(mat);
    tn.set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i)).applyMatrix3(nMat).normalize();
    target.pos.push(tv.x, tv.y, tv.z);
    target.norm.push(tn.x, tn.y, tn.z);
    target.uv.push(uvAttr.getX(i), uvAttr.getY(i));
    target.col.push(color.r, color.g, color.b);
  }
  if (boxIdx) {
    for (let i = 0; i < boxIdx.count; i += 1) {
      target.idx.push(base + boxIdx.getX(i));
    }
  }
  box.dispose();
}

function finalizeGeometry(data: {
  pos: number[];
  norm: number[];
  uv: number[];
  idx: number[];
  col: number[];
}): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(data.norm, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(data.col, 3));
  geom.setIndex(data.idx);
  geom.computeBoundingSphere();
  return geom;
}

function buildSparkleSoilGeometry(): THREE.BufferGeometry {
  const buf = { pos: [], norm: [], uv: [], idx: [], col: [] };
  appendBox(buf, 0, 0.035, 0, 0.56, 0.07, 0.52, PALETTE.dryTilled);
  appendBox(buf, -0.1, 0.085, 0.04, 0.24, 0.07, 0.22, PALETTE.wetTilled, 0, 0.35, 0);
  appendBox(buf, 0.14, 0.08, -0.06, 0.18, 0.06, 0.16, PALETTE.sand, 0, -0.25, 0);
  appendBox(buf, 0.02, 0.125, -0.02, 0.12, 0.06, 0.12, PALETTE.sunflowerGold, 0, 0.65, 0);
  return finalizeGeometry(buf);
}

function buildDriftwoodGeometry(): THREE.BufferGeometry {
  const buf = { pos: [], norm: [], uv: [], idx: [], col: [] };
  appendBox(buf, 0, 0.065, 0, 0.62, 0.13, 0.2, PALETTE.warmCedar, 0, 0.28, 0.04);
  appendBox(buf, 0.16, 0.1, -0.08, 0.24, 0.09, 0.14, PALETTE.warmBark, 0, -0.42, 0);
  appendBox(buf, -0.18, 0.045, 0.08, 0.2, 0.07, 0.18, PALETTE.sand, 0, 0.12, 0);
  appendBox(buf, -0.04, 0.145, 0.01, 0.14, 0.05, 0.11, PALETTE.creamPlaster, 0, -0.18, 0);
  return finalizeGeometry(buf);
}

function buildGlintGeometry(): THREE.BufferGeometry {
  const buf = { pos: [], norm: [], uv: [], idx: [], col: [] };
  appendBox(buf, 0, 0, 0, 0.085, 0.085, 0.085, '#ffffff', 0.45, Math.PI * 0.25, 0);
  return finalizeGeometry(buf);
}

function buildNightHaloGeometry(): THREE.BufferGeometry {
  const buf = { pos: [], norm: [], uv: [], idx: [], col: [] };
  appendBox(buf, 0, 0.03, 0, 0.48, 0.04, 0.48, '#ffffff', 0, Math.PI * 0.25, 0);
  appendBox(buf, 0, 0.34, 0, 0.16, 0.16, 0.16, '#ffffff', 0.35, Math.PI * 0.25, 0);
  return finalizeGeometry(buf);
}

export class DiscoveryRenderer {
  readonly group = new THREE.Group();

  private readonly soilGeom: THREE.BufferGeometry;
  private readonly driftwoodGeom: THREE.BufferGeometry;
  private readonly glintGeom: THREE.BufferGeometry;
  private readonly nightHaloGeom: THREE.BufferGeometry;

  private readonly soilMat: PixelToonMaterial;
  private readonly driftwoodMat: PixelToonMaterial;
  private readonly glintMat: THREE.MeshBasicMaterial;
  private readonly nightHaloMat: THREE.MeshBasicMaterial;

  private readonly soilInst: THREE.InstancedMesh;
  private readonly driftwoodInst: THREE.InstancedMesh;
  private readonly glintInst: THREE.InstancedMesh;
  private readonly nightHaloInst: THREE.InstancedMesh;

  private readonly digEntries: DigSpotVisualEntry[] = [];
  private readonly nightEntries: NightGlowVisualEntry[] = [];

  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color('#ffffff');

  constructor(sharedUniforms: SharedLightingUniforms) {
    this.soilGeom = buildSparkleSoilGeometry();
    this.driftwoodGeom = buildDriftwoodGeometry();
    this.glintGeom = buildGlintGeometry();
    this.nightHaloGeom = buildNightHaloGeometry();

    this.soilMat = new PixelToonMaterial({
      sharedUniforms,
      color: '#ffffff',
      vertexColors: true,
      outlineObjectId: 224,
      instanceIdStride: 1,
    });
    this.driftwoodMat = new PixelToonMaterial({
      sharedUniforms,
      color: '#ffffff',
      vertexColors: true,
      outlineObjectId: 225,
      instanceIdStride: 1,
    });
    this.glintMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });
    this.nightHaloMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });

    this.soilInst = new THREE.InstancedMesh(this.soilGeom, this.soilMat, MAX_DIG_SPOTS);
    this.soilInst.name = 'dig_sparkle_soil';
    this.soilInst.castShadow = false;
    this.soilInst.receiveShadow = true;
    this.soilInst.frustumCulled = false;
    this.soilInst.count = 0;
    this.soilInst.visible = false;
    assignRenderLayers(this.soilInst, [LAYER_OPAQUE, LAYER_OUTLINE]);

    this.driftwoodInst = new THREE.InstancedMesh(this.driftwoodGeom, this.driftwoodMat, MAX_DIG_SPOTS);
    this.driftwoodInst.name = 'dig_driftwood';
    this.driftwoodInst.castShadow = false;
    this.driftwoodInst.receiveShadow = true;
    this.driftwoodInst.frustumCulled = false;
    this.driftwoodInst.count = 0;
    this.driftwoodInst.visible = false;
    assignRenderLayers(this.driftwoodInst, [LAYER_OPAQUE, LAYER_OUTLINE]);

    this.glintInst = new THREE.InstancedMesh(this.glintGeom, this.glintMat, MAX_GLINT_SPARKLES);
    this.glintInst.name = 'dig_glints';
    this.glintInst.castShadow = false;
    this.glintInst.frustumCulled = false;
    this.glintInst.count = 0;
    this.glintInst.visible = false;
    assignRenderLayers(this.glintInst, [LAYER_FX]);

    this.nightHaloInst = new THREE.InstancedMesh(
      this.nightHaloGeom,
      this.nightHaloMat,
      MAX_NIGHT_GLOW,
    );
    this.nightHaloInst.name = 'night_forage_glow';
    this.nightHaloInst.castShadow = false;
    this.nightHaloInst.frustumCulled = false;
    this.nightHaloInst.count = 0;
    this.nightHaloInst.visible = false;
    assignRenderLayers(this.nightHaloInst, [LAYER_FX, LAYER_EMISSIVE]);

    for (let i = 0; i < MAX_GLINT_SPARKLES; i += 1) {
      this.glintInst.setColorAt(i, this.tmpColor);
    }
    for (let i = 0; i < MAX_NIGHT_GLOW; i += 1) {
      this.nightHaloInst.setColorAt(i, this.tmpColor);
    }

    this.group.add(this.soilInst, this.driftwoodInst, this.glintInst, this.nightHaloInst);
  }

  getMeshCount(): number {
    return 4;
  }

  getDigSpotCount(): number {
    return this.digEntries.length;
  }

  getNightGlowCount(): number {
    return this.nightEntries.length;
  }

  clear(): void {
    this.digEntries.length = 0;
    this.nightEntries.length = 0;
    this.soilInst.count = 0;
    this.soilInst.visible = false;
    this.driftwoodInst.count = 0;
    this.driftwoodInst.visible = false;
    this.glintInst.count = 0;
    this.glintInst.visible = false;
    this.nightHaloInst.count = 0;
    this.nightHaloInst.visible = false;
  }

  syncFromZone(zone: ZoneState): void {
    this.digEntries.length = 0;
    this.nightEntries.length = 0;

    if (zone.id === 'farmhouse' || zone.id === 'cavern') {
      this.clear();
      return;
    }

    for (let ty = 0; ty < zone.height; ty += 1) {
      for (let tx = 0; tx < zone.width; tx += 1) {
        const tile = getTile(zone, tx, ty);
        if (!tile) continue;
        const baseY =
          tile.ground === 'wood' && tile.elevation === 0
            ? PORCH_HEIGHT
            : tile.elevation * ELEVATION_HEIGHT;

        if (tile.digSpot && this.digEntries.length < MAX_DIG_SPOTS) {
          this.digEntries.push({
            x: tx + 0.5,
            baseY,
            z: ty + 0.5,
            kind: tile.digSpot.kind,
            rotY: ((tx * 7 + ty * 13) % 8) * (Math.PI / 4),
            seed: tx * 1.43 + ty * 2.19,
          });
        }

        if (
          tile.forage &&
          isNightGlowForageItemId(tile.forage.itemId) &&
          this.nightEntries.length < MAX_NIGHT_GLOW
        ) {
          const jitterX = (((tx * 19 + ty * 31) % 7) - 3) * 0.03;
          const jitterZ = (((tx * 13 + ty * 23) % 7) - 3) * 0.03;
          this.nightEntries.push({
            x: tx + 0.5 + jitterX,
            baseY,
            z: ty + 0.5 + jitterZ,
            itemId: tile.forage.itemId,
            seed: tx * 1.73 + ty * 2.41,
          });
        }
      }
    }

    let soilCount = 0;
    let driftCount = 0;
    for (const entry of this.digEntries) {
      this.tmpPos.set(entry.x, entry.baseY, entry.z);
      this.tmpQuat.setFromEuler(this.tmpEuler.set(0, entry.rotY, 0));
      this.tmpScale.setScalar(1);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      if (entry.kind === 'driftwood') {
        this.driftwoodInst.setMatrixAt(driftCount, this.tmpMat);
        driftCount += 1;
      } else {
        this.soilInst.setMatrixAt(soilCount, this.tmpMat);
        soilCount += 1;
      }
    }

    this.soilInst.count = soilCount;
    this.soilInst.visible = soilCount > 0;
    if (soilCount > 0) {
      this.soilInst.instanceMatrix.needsUpdate = true;
    }

    this.driftwoodInst.count = driftCount;
    this.driftwoodInst.visible = driftCount > 0;
    if (driftCount > 0) {
      this.driftwoodInst.instanceMatrix.needsUpdate = true;
    }

    this.update(0, 0.5);
  }

  update(elapsedSeconds: number, nightFactor = 0.5): void {
    let glintIdx = 0;
    for (let i = 0; i < this.digEntries.length && glintIdx < MAX_GLINT_SPARKLES; i += 1) {
      const e = this.digEntries[i]!;
      for (let s = 0; s < 2 && glintIdx < MAX_GLINT_SPARKLES; s += 1) {
        const cycle = (elapsedSeconds * 1.05 + e.seed * 0.41 + s * 0.5) % 1.2;
        const t = cycle / 1.2;
        const angle = elapsedSeconds * 2.3 + e.seed + s * Math.PI;
        const rad = 0.2;
        this.tmpPos.set(
          e.x + Math.cos(angle) * rad,
          e.baseY + 0.16 + t * 0.3,
          e.z + Math.sin(angle) * rad,
        );
        this.tmpQuat.setFromEuler(this.tmpEuler.set(0.35, elapsedSeconds * 2.8 + s, 0.35));
        this.tmpScale.setScalar(Math.max(0.02, Math.sin(t * Math.PI) * 1.15));
        this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.glintInst.setMatrixAt(glintIdx, this.tmpMat);
        this.tmpColor.set(
          s === 0 ? PALETTE.sunflowerGold : e.kind === 'driftwood' ? PALETTE.waterFoam : PALETTE.fireflyGlow,
        );
        this.glintInst.setColorAt(glintIdx, this.tmpColor);
        glintIdx += 1;
      }
    }
    this.glintInst.count = glintIdx;
    this.glintInst.visible = glintIdx > 0;
    if (glintIdx > 0) {
      this.glintInst.instanceMatrix.needsUpdate = true;
      if (this.glintInst.instanceColor) this.glintInst.instanceColor.needsUpdate = true;
    }

    let nightIdx = 0;
    const duskBoost = 0.72 + Math.min(1, Math.max(0, nightFactor)) * 0.35;
    for (let i = 0; i < this.nightEntries.length && nightIdx < MAX_NIGHT_GLOW; i += 1) {
      const e = this.nightEntries[i]!;
      const pulse = (0.86 + Math.sin(elapsedSeconds * 3.4 + e.seed) * 0.16) * duskBoost;
      this.tmpPos.set(e.x, e.baseY + Math.sin(elapsedSeconds * 2.8 + e.seed) * 0.02, e.z);
      this.tmpQuat.setFromEuler(this.tmpEuler.set(0, elapsedSeconds * 0.9 + e.seed, 0));
      this.tmpScale.setScalar(pulse);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.nightHaloInst.setMatrixAt(nightIdx, this.tmpMat);
      this.tmpColor.set(
        e.itemId === 'mooncap_mushroom' ? PALETTE.iceBlue : PALETTE.fireflyGlow,
      );
      this.nightHaloInst.setColorAt(nightIdx, this.tmpColor);
      nightIdx += 1;
    }
    this.nightHaloInst.count = nightIdx;
    this.nightHaloInst.visible = nightIdx > 0;
    this.nightHaloMat.opacity = 0.56 + Math.min(1, Math.max(0, nightFactor)) * 0.36;
    if (nightIdx > 0) {
      this.nightHaloInst.instanceMatrix.needsUpdate = true;
      if (this.nightHaloInst.instanceColor) this.nightHaloInst.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    this.soilGeom.dispose();
    this.driftwoodGeom.dispose();
    this.glintGeom.dispose();
    this.nightHaloGeom.dispose();
    this.soilMat.dispose();
    this.driftwoodMat.dispose();
    this.glintMat.dispose();
    this.nightHaloMat.dispose();
  }
}

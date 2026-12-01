import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import type { SharedLightingUniforms } from './LightingController';
import { PixelToonMaterial } from './PixelToonMaterial';
import { LAYER_EMISSIVE, LAYER_OPAQUE, assignRenderLayers } from './layers';

const MAX_SKY_LANTERNS = 36;

interface LanternParticle {
  offsetX: number;
  offsetZ: number;
  baseY: number;
  heightRange: number;
  riseSpeed: number;
  swayFreq: number;
  swayAmp: number;
  phase: number;
  yawSpeed: number;
  scale: number;
  color: THREE.Color;
}

const LANTERN_COLOR_PALETTE = [
  PALETTE.warmLantern,
  PALETTE.hearthOrange,
  PALETTE.sunflowerGold,
  PALETTE.blossomPink,
  PALETTE.fireflyGlow,
] as const;

function buildPaperLanternGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const norm: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];

  const appendBox = (
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    hex: string,
  ) => {
    const box = new THREE.BoxGeometry(sx, sy, sz);
    box.translate(cx, cy, cz);
    const p = box.getAttribute('position');
    const n = box.getAttribute('normal');
    const bi = box.getIndex();
    const base = pos.length / 3;
    const c = new THREE.Color(hex);
    for (let i = 0; i < p.count; i += 1) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      norm.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.r, c.g, c.b);
    }
    if (bi) {
      for (let i = 0; i < bi.count; i += 1) {
        idx.push(base + bi.getX(i));
      }
    }
    box.dispose();
  };

  appendBox(0, 0.22, 0, 0.34, 0.42, 0.34, PALETTE.creamPlaster);
  appendBox(0, 0.44, 0, 0.26, 0.06, 0.26, PALETTE.roofTerracotta);
  appendBox(0, 0.01, 0, 0.24, 0.05, 0.24, PALETTE.warmCedar);
  appendBox(0, 0.07, 0, 0.12, 0.08, 0.12, PALETTE.fireflyGlow);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geom.setIndex(idx);
  geom.computeBoundingSphere();
  return geom;
}

export class SkyLanternFX {
  readonly group = new THREE.Group();
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: PixelToonMaterial | THREE.MeshBasicMaterial;
  private readonly instancedMesh: THREE.InstancedMesh;
  private readonly particles: LanternParticle[] = [];
  private readonly dummy = new THREE.Object3D();
  private active = false;
  private activeCount = 0;

  constructor(sharedUniforms?: SharedLightingUniforms) {
    this.geometry = buildPaperLanternGeometry();
    this.material = sharedUniforms
      ? new PixelToonMaterial({
          sharedUniforms,
          vertexColors: true,
          emissive: PALETTE.warmLantern,
          emissiveIntensity: 1.42,
          emissiveNightScaled: false,
        })
      : new THREE.MeshBasicMaterial({
          color: PALETTE.warmLantern,
          vertexColors: true,
        });

    this.instancedMesh = new THREE.InstancedMesh(
      this.geometry,
      this.material,
      MAX_SKY_LANTERNS,
    );
    this.instancedMesh.frustumCulled = false;
    this.instancedMesh.visible = false;
    this.instancedMesh.count = 0;
    assignRenderLayers(this.instancedMesh, [LAYER_OPAQUE, LAYER_EMISSIVE]);
    this.group.add(this.instancedMesh);

    for (let i = 0; i < MAX_SKY_LANTERNS; i += 1) {
      const angle = i * 2.3999632;
      const radius = 2.4 + ((i * 37) % 100) * 0.12;
      const colorHex = LANTERN_COLOR_PALETTE[i % LANTERN_COLOR_PALETTE.length]!;
      const p: LanternParticle = {
        offsetX: Math.cos(angle) * radius,
        offsetZ: Math.sin(angle) * radius * 0.85,
        baseY: 1.4 + ((i * 19) % 100) * 0.11,
        heightRange: 13.5,
        riseSpeed: 0.42 + (i % 5) * 0.08,
        swayFreq: 0.8 + (i % 4) * 0.22,
        swayAmp: 0.25 + (i % 3) * 0.1,
        phase: i * 0.67,
        yawSpeed: (i % 2 === 0 ? 1 : -1) * (0.28 + (i % 3) * 0.12),
        scale: 0.82 + (i % 4) * 0.14,
        color: new THREE.Color(colorHex),
      };
      this.particles.push(p);
      this.instancedMesh.setColorAt(i, p.color);
    }
    if (this.instancedMesh.instanceColor) {
      this.instancedMesh.instanceColor.needsUpdate = true;
    }
  }

  getMeshCount(): number {
    return 1;
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.activeCount = 0;
      this.instancedMesh.count = 0;
      this.instancedMesh.visible = false;
    }
  }

  update(_dt: number, elapsedSeconds: number, centerX: number, centerZ: number): void {
    if (!this.active) {
      if (this.instancedMesh.visible) {
        this.instancedMesh.visible = false;
        this.instancedMesh.count = 0;
        this.activeCount = 0;
      }
      return;
    }

    for (let i = 0; i < this.particles.length; i += 1) {
      const p = this.particles[i]!;
      const t = (p.baseY + elapsedSeconds * p.riseSpeed) % p.heightRange;
      const y = 1.2 + t;
      const swayX = Math.sin(elapsedSeconds * p.swayFreq + p.phase) * p.swayAmp;
      const swayZ = Math.cos(elapsedSeconds * p.swayFreq * 0.78 + p.phase) * p.swayAmp * 0.7;
      const fadeEnvelope = Math.min(1, t / 1.4) * Math.min(1, (p.heightRange - t) / 2.2);
      const scale = p.scale * Math.max(0.15, fadeEnvelope);

      this.dummy.position.set(centerX + p.offsetX + swayX, y, centerZ + p.offsetZ + swayZ);
      this.dummy.rotation.set(
        Math.sin(elapsedSeconds * p.swayFreq + p.phase) * 0.06,
        elapsedSeconds * p.yawSpeed + p.phase,
        0,
      );
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.instancedMesh.setMatrixAt(i, this.dummy.matrix);
    }

    this.activeCount = this.particles.length;
    this.instancedMesh.count = this.activeCount;
    this.instancedMesh.visible = true;
    this.instancedMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

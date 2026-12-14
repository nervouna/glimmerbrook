import * as THREE from 'three';
import { GARDEN_COLORS } from '../content/garden';
import { STEPS } from '../content/gardenScore';
import type { GuestId } from '../content/guests';
import { PALETTE as p, SEASONAL_PRESETS } from '../content/palette';
import { MAX_GARDEN_PIECES } from '../sim/garden';
import { guestAnswer, type GardenScore, type ScorePulse, type ScoreSite } from '../sim/gardenScore';
import type { GuestVisit } from '../sim/guests';
import type { Season } from '../sim/state';
import type { CameraRig } from './CameraRig';
import { assignRenderLayers, LAYER_EMISSIVE, LAYER_FX } from './layers';

interface Performance {
  sites: readonly ScoreSite[];
  draft: GardenScore;
}

export function frameScore(
  rig: CameraRig, sites: readonly ScoreSite[], concert: boolean, width: number, height: number, reduced: boolean,
): void {
  const { right, forward } = rig.getMovementAxes();
  const across = sites.map(({ x, y }) => (x + 0.5) * right.x + (y + 0.5) * right.z);
  const along = sites.map(({ x, y }) => (x + 0.5) * forward.x + (y + 0.5) * forward.z);
  const panel = !concert && width >= 960 ? Math.min(600, width * 0.5) : 0;
  const footer = !concert && !panel ? height * 0.54 : 0;
  const zoom = Math.max(8,
    (Math.max(...across) - Math.min(...across) + 3) * height / (width - panel),
    ((Math.max(...along) - Math.min(...along)) * 0.62 + 5) * height / (height - footer),
  );
  const x = (Math.min(...across) + Math.max(...across)) / 2 + zoom * panel / (2 * height);
  const z = (Math.min(...along) + Math.max(...along)) / 2 - zoom * footer / (1.24 * height);
  const focus = right.multiplyScalar(x).addScaledVector(forward, z);
  rig.setZoom(zoom, reduced);
  if (reduced) rig.snapToTarget(focus.x, 1.1, focus.z);
  else rig.setFocusTarget(focus.x, 1.1, focus.z);
}

const QUAVER = [
  '...###.',
  '...#o##',
  '...#oo#',
  '...#o.#',
  '...#o..',
  '.###o..',
  '#ooo#..',
  '.###...',
];

export class ConcertRenderer {
  readonly lights = new THREE.InstancedMesh(
    new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }),
    MAX_GARDEN_PIECES * 16 + 64,
  );
  private readonly color = new THREE.Color();
  private readonly matrix = new THREE.Matrix4();
  private readonly facing = new THREE.Matrix4();
  private active?: ScoreSite;
  private singer: GuestId | null = null;
  private lift = 0;
  private chorus = false;

  constructor() {
    assignRenderLayers(this.lights, [LAYER_FX, LAYER_EMISSIVE]);
    this.lights.frustumCulled = false;
    this.lights.visible = false;
    this.lights.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  reply(visit: GuestVisit): number {
    const local = this.active?.x === visit.x && this.active.y === visit.y;
    if (local || this.chorus || this.singer === visit.id) return this.lift;
    return 0;
  }

  private pixel(x: number, y: number, z: number, size: number, color: string, facing = false): void {
    this.matrix.makeScale(size, size, size);
    this.matrix.setPosition(x, y, z);
    if (facing) this.matrix.premultiply(this.facing);
    this.lights.setMatrixAt(this.lights.count, this.matrix);
    this.lights.setColorAt(this.lights.count, this.color.set(color));
    this.lights.count++;
  }

  private ring(site: ScoreSite, phase: number, tint: string): void {
    const radius = 0.58 + phase * 0.55;
    for (let i = 0; i < 16; i++) {
      const angle = Math.PI * i / 8;
      this.pixel(site.x + 0.5 + Math.cos(angle) * radius, 0.1, site.y + 0.5 + Math.sin(angle) * radius,
        (2 - phase) / 16, i % 4 === 0 ? p.waterFoam : tint);
    }
  }

  update(
    performance: Performance | null, pulse: ScorePulse | null, season: Season, reduced: boolean, yaw: number,
  ): void {
    this.lights.visible = false;
    this.active = undefined;
    this.lift = 0;
    if (!performance?.sites.length || !pulse) return;
    const { draft, sites } = performance;
    const { step } = pulse;
    const phase = reduced ? 0.25 : pulse.phase;
    const accent = SEASONAL_PRESETS[season].particleAccent;
    this.lights.count = 0;
    this.chorus = step === STEPS;
    this.lights.material.opacity = this.chorus ? 1 - phase : 1;
    this.lift = reduced ? 0 : Math.sin(Math.PI * phase);
    this.singer = guestAnswer(draft, step) ? draft.voice : null;
    if (this.chorus) {
      for (const site of sites) this.ring(site, phase, accent);
    } else {
      const site = sites[step % sites.length]!;
      const next = sites[(step + 1) % sites.length]!;
      this.active = site;
      const tint = GARDEN_COLORS[site.tint].trim;
      this.ring(site, phase, tint);
      if (!reduced && site !== next && step < STEPS - 1) {
        for (let i = 0; i < 6; i++) {
          const u = Math.max(0, phase - i * 0.045);
          this.pixel(site.x + 0.5 + (next.x - site.x) * u, 0.55 + 1.35 * Math.sin(Math.PI * u),
            site.y + 0.5 + (next.y - site.y) * u, (2.4 - i * 0.25) / 16, i === 0 ? p.waterFoam : accent);
        }
      }
      const pitch = draft.notes[step] ?? guestAnswer(draft, step);
      if (pitch) {
        const height = 2.42 + phase * 0.54 + pitch * 0.085;
        this.facing.makeRotationY(yaw).setPosition(site.x + 0.5, height, site.y + 0.5);
        QUAVER.forEach((row, y) => {
          for (let x = 0; x < row.length; x++) {
            if (row[x] === '.') continue;
            const color = row[x] === '#' ? p.nightAmbient : p.sunflowerGold;
            this.pixel((x - 3) / 16, -y / 13, 0, 1 / 16, color, true);
          }
        });
      }
    }
    this.lights.visible = true;
    this.lights.instanceMatrix.needsUpdate = true;
    if (this.lights.instanceColor) this.lights.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.lights.geometry.dispose();
    this.lights.material.dispose();
    this.lights.dispose();
  }
}

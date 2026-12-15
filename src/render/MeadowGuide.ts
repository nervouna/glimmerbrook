import * as THREE from 'three';
import { PALETTE as p } from '../content/palette';
import { STARTER_PATCH } from '../content/starterPatch';
import type { ScorePulse } from '../sim/gardenScore';
import { getTile } from '../sim/grid';
import type { WorldState } from '../sim/state';
import { guestModel } from './GuestModels';
import { assignRenderLayers, LAYER_OPAQUE, LAYER_OUTLINE } from './layers';
import type { SharedLightingUniforms } from './LightingController';
import { PixelToonMaterial } from './PixelToonMaterial';

const wren = guestModel('wren').filter((block) => !block.trust);
const ears = guestModel('hare').filter((block) => block.part === 'ears');
const flowers = [
  [19.14, 10.64], [19.22, 10.35], [19.32, 11.85], [19.56, 11.89],
  [20.72, 11.93], [21.39, 11.82], [21.65, 11.76], [21.91, 11.56],
  [21.82, 10.06], [21.72, 9.83], [20.88, 9.15], [20.61, 9.19],
] as const;

export class MeadowGuide {
  readonly mesh: THREE.InstancedMesh<THREE.BoxGeometry, PixelToonMaterial>;
  private readonly frame = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly scale = new THREE.Vector3().setScalar(1 / 16);

  constructor(sharedUniforms: SharedLightingUniforms) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new PixelToonMaterial({
      sharedUniforms, outlineObjectId: 228,
    }), flowers.length * 5 + wren.length + ears.length + 3);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.visible = false;
    assignRenderLayers(this.mesh, [LAYER_OPAQUE, LAYER_OUTLINE]);
  }

  private box(color: string, x: number, y: number, z: number, w: number, h: number, d: number): void {
    this.local.makeScale(w, h, d).setPosition(x, y, z).premultiply(this.frame);
    this.mesh.setMatrixAt(this.mesh.count, this.local);
    this.mesh.setColorAt(this.mesh.count, this.color.set(color));
    this.mesh.count++;
  }

  private border(world: WorldState): void {
    for (const [index, [x, z]] of flowers.entries()) {
      const tile = getTile(world.zones.homestead, Math.floor(x), Math.floor(z));
      if (!tile || tile.tilled || tile.placeable || tile.obstacle || tile.forage || tile.digSpot) continue;
      this.frame.makeScale(1 / 16, 1 / 16, 1 / 16).setPosition(x, 0, z);
      const petal = index % 3 === 0 ? p.blossomPink : p.snowHighlight;
      const h = 3 + index % 3;
      this.box(p.springLeafDark, 0, h / 2, 0, 1, h, 1);
      this.box(p.springGrassLight, 0, 1, 0, 4, 1, 2);
      this.box(petal, 0, h, 0, 4, 1, 2);
      this.box(petal, 0, h, 0, 2, 1, 4);
      this.box(p.sunflowerGold, 0, h + 1, 0, 2, 1, 2);
    }
  }

  private bird(x: number, y: number, z: number, yaw: number, t: number, flight: number, singing: boolean) {
    this.frame.makeRotationY(yaw + 0.38).scale(this.scale).setPosition(x, y, z);
    const flap = flight * (1 + Math.sin(t * 25)) * 2;
    for (const b of wren) {
      let lift = 0;
      if (b.part === 'wingL' || b.part === 'wingR') lift = flap;
      if (b.part === 'tail') lift = Math.sin(t * 5) * 1.2;
      this.box(b.color, b.x, b.y + lift, b.z, b.w, b.h, b.d);
    }
    if (!singing) return;
    const rise = 20 + Math.sin(t * 5);
    this.box(p.waterDeep, 5, rise, 0, 5, 3, 2);
    this.box(p.waterDeep, 6.5, rise + 3, 0, 2, 7, 2);
    this.box(p.sunflowerGold, 8, rise + 6, 0, 5, 2, 2);
  }

  update(world: WorldState, age: number, reduced: boolean, yaw: number, pulse: ScorePulse | null): void {
    const day = world.calendar.totalDay;
    const hare = world.guests.today.find((visit) => visit.id === 'hare');
    const hasWren = world.guests.today.some((visit) => visit.id === 'wren');
    const firstVisit = world.guests.records.hare?.firstDay === day;
    const duet = !!pulse && !!hare && firstVisit && !hasWren;
    this.mesh.visible = world.activeZone === 'homestead' && (day === 1 || duet);
    if (!this.mesh.visible) return;
    this.mesh.count = 0;
    if (day === 1) this.border(world);
    const t = reduced ? 0 : age;
    if (duet) {
      const hop = reduced ? 0 : Math.sin(pulse.phase * Math.PI);
      this.bird(hare.x + 0.5 + Math.cos(yaw) * 1.15, 1 + hop * 0.38,
        hare.y + 0.5 - Math.sin(yaw) * 1.15, yaw, t, reduced ? 0 : 1, pulse.step % 2 === 1);
    } else if (!hasWren && !hare && !world.guests.records.hare) {
      const { x, y } = STARTER_PATCH;
      const tile = getTile(world.zones.homestead, x, y);
      const nearCrop = tile?.crop ? tile : world.zones.homestead.tiles.find((cell) => cell.crop);
      const flight = reduced ? 0 : 1 - THREE.MathUtils.smoothstep(t, 0, 1.65);
      const hop = Math.max(0, Math.sin(t * 4)) ** 6;
      this.bird(x + 1.68 - flight * 3, 0.08 + flight * 2.5 + hop * 0.22,
        y - 0.36 - flight * 2, yaw, t, flight, t < 1.65 || !!nearCrop);
      if (nearCrop?.watered) {
        this.frame.makeRotationY(yaw).scale(this.scale).setPosition(x - 0.62, -0.8 + hop * 0.09, y + 1.55);
        for (const b of ears) this.box(b.color, b.x, b.y, b.z, b.w, b.h, b.d);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

import type { ConcertRenderer } from './ConcertRenderer';
import * as THREE from 'three';
import { GUEST_IDS, type GuestId } from '../content/guests';
import { PALETTE as p } from '../content/palette';
import { GUEST_LIMIT, type GuestVisit } from '../sim/guests';
import type { WorldState } from '../sim/state';
import { guestModel, PERCH, type Part } from './GuestModels';
import { assignRenderLayers, LAYER_FX, LAYER_OPAQUE, LAYER_OUTLINE } from './layers';
import type { SharedLightingUniforms } from './LightingController';
import { PixelToonMaterial } from './PixelToonMaterial';

export { guestModel } from './GuestModels';

const MODELS = new Map(GUEST_IDS.map((id) => [id, guestModel(id)]));
const NOTE = [
  '...####',
  '...#oo#',
  '...#o##',
  '...#o#.',
  '.###o#.',
  '#oooo#.',
  '#oooo#.',
  '.####..',
];
const HEART = [
  '.##.##.',
  '#oo#oo#',
  '#ooooo#',
  '.#ooo#.',
  '..#o#..',
  '...#...',
];

export class GuestRenderer {
  readonly group = new THREE.Group();
  private readonly cube = new THREE.BoxGeometry();
  readonly animals: THREE.InstancedMesh<THREE.BoxGeometry, PixelToonMaterial>;
  readonly signs = new THREE.InstancedMesh(
    this.cube, new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false }), GUEST_LIMIT * 56,
  );
  private readonly scale = new THREE.Vector3(1 / 16, 1 / 16, 1 / 16);
  private readonly frame = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly marker = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly pivot = new THREE.Matrix4();
  private readonly parts: Record<Part, THREE.Matrix4> = {
    body: new THREE.Matrix4(), tail: new THREE.Matrix4(), head: new THREE.Matrix4(),
    eyes: new THREE.Matrix4(), nose: new THREE.Matrix4(), ears: new THREE.Matrix4(),
    wingL: new THREE.Matrix4(), wingR: new THREE.Matrix4(),
  };
  private readonly animalOwners: GuestVisit[] = [];
  private readonly signOwners: GuestVisit[] = [];
  private readonly picker = new THREE.Raycaster();
  private reply?: GuestVisit;
  private replyTime = 0;

  constructor(sharedUniforms: SharedLightingUniforms) {
    this.animals = new THREE.InstancedMesh(this.cube, new PixelToonMaterial({
      sharedUniforms, outlineObjectId: 227,
    }), GUEST_LIMIT * 64);
    this.animals.receiveShadow = true;
    assignRenderLayers(this.animals, [LAYER_OPAQUE, LAYER_OUTLINE]);
    assignRenderLayers(this.signs, [LAYER_FX]);
    this.signs.renderOrder = 8;
    for (const mesh of [this.animals, this.signs]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      this.group.add(mesh);
    }
  }

  pick(ray: THREE.Ray): GuestVisit | undefined {
    if (!this.group.visible) return;
    this.picker.ray.copy(ray);
    this.picker.layers.enableAll();
    for (const mesh of [this.signs, this.animals]) {
      if (!mesh.visible) continue;
      mesh.boundingSphere = null;
      const hit = this.picker.intersectObject(mesh, false)[0];
      if (hit?.instanceId === undefined) continue;
      const owners = mesh === this.signs ? this.signOwners : this.animalOwners;
      return owners[hit.instanceId];
    }
  }

  celebrate(visit: GuestVisit, elapsed: number): void {
    this.reply = visit;
    this.replyTime = elapsed;
  }

  private around(joint: THREE.Matrix4, x: number, y: number, z: number): THREE.Matrix4 {
    this.pivot.makeTranslation(-x, -y, -z);
    joint.multiply(this.pivot);
    this.pivot.makeTranslation(x, y, z);
    return joint.premultiply(this.pivot);
  }

  private pose(id: GuestId, t: number, energy: number, happy: number, trust: number) {
    const parts = this.parts;
    const wave = Math.sin(t * 3) * energy;
    const beat = Math.max(0, Math.sin(t * 1.6)) ** 8 * energy;
    const bounce = id === 'hare' || id === 'frog' ? beat * 3 : 0;
    const preen = id === 'wren' ? beat * 0.6 : 0;
    const look = id === 'owl' ? wave * 0.8 : wave * 0.13;
    const stretch = id === 'gecko' ? beat * 1.8 : 0;
    const twitch = id === 'mouse' || id === 'hare' ? Math.sin(t * 14) * energy * 0.55 : 0;
    const swish = id === 'squirrel' ? 0.45 : 0.18;
    const flap = id === 'bat' ? Math.sin(t * 5) * 0.55 * energy : preen;
    const nod = wave * (0.25 + trust * 0.12) + happy;

    parts.body.makeTranslation(0, bounce + happy * 4, 0);
    parts.head.makeRotationY(look);
    this.pivot.makeRotationX(preen - happy * 0.18);
    this.around(parts.head.multiply(this.pivot), 0, 7, 1);
    this.pivot.makeTranslation(0, nod, stretch);
    parts.head.premultiply(this.pivot).premultiply(parts.body);
    parts.nose.makeTranslation(0, twitch, twitch).premultiply(parts.head);
    this.around(parts.ears.makeRotationX(-beat * 0.22), 0, 11, 1).premultiply(parts.head);
    this.around(parts.tail.makeRotationY(wave * swish), 0, 4, -4).premultiply(parts.body);
    const lift = flap + happy * 0.35;
    this.around(parts.wingL.makeRotationZ(-lift), -4, 6, 0).premultiply(parts.body);
    this.around(parts.wingR.makeRotationZ(lift), 4, 6, 0).premultiply(parts.body);
    parts.eyes.copy(parts.head);
  }

  private sign(x: number, y: number, z: number, yaw: number, greeted: boolean, fresh: boolean) {
    this.marker.makeRotationY(yaw).setPosition(x, y, z);
    const pattern = greeted ? HEART : NOTE;
    let color: string = fresh ? p.sunflowerGold : p.waterFoam;
    if (greeted) color = p.blossomPink;
    for (let row = 0; row < pattern.length; row++) {
      const line = pattern[row]!;
      for (let col = 0; col < line.length; col++) {
        if (line[col] === '.') continue;
        this.local.makeScale(0.08, 0.1, 0.06);
        this.local.setPosition((col - 3) * 0.08, -row * 0.1, 0);
        this.signs.setMatrixAt(this.signs.count, this.local.premultiply(this.marker));
        this.color.set(line[col] === '#' ? p.nightAmbient : color);
        this.signs.setColorAt(this.signs.count, this.color);
        this.signs.count++;
      }
    }
  }

  update(
    world: WorldState, elapsed: number, reduced: boolean, photo: boolean, yaw = Math.PI / 4,
    concert?: ConcertRenderer,
  ): void {
    const { today, records } = world.guests;
    this.group.visible = world.activeZone === 'homestead' && today.length > 0;
    if (!this.group.visible) {
      this.reply = undefined;
      return;
    }
    this.animals.count = 0;
    this.signs.count = 0;
    for (const visit of today) {
      const { x, y, id } = visit;
      const record = records[id]!;
      const piece = world.zones.homestead.tiles[y * world.zones.homestead.width + x]?.placeable?.garden;
      if (!piece) continue;
      const [dx, height, dz] = PERCH[id];
      const angle = piece.rotation * Math.PI / 2;
      const px = x + 0.5 + (Math.cos(angle) * dx + Math.sin(angle) * dz) / 16;
      const pz = y + 0.5 + (Math.cos(angle) * dz - Math.sin(angle) * dx) / 16;
      const py = height / 16;
      const t = reduced ? 0 : elapsed + x * 1.3 + y;
      const age = elapsed - this.replyTime;
      const celebrating = this.reply === visit && age < 1.1;
      const greeting = celebrating && !reduced ? Math.abs(Math.sin(age * Math.PI / 0.55)) : 0;
      const happy = concert?.reply(visit) ?? greeting;
      this.frame.makeRotationY(angle + 0.24).scale(this.scale).setPosition(px, py, pz);
      this.pose(id, t, reduced ? 0 : 1, happy, record.trust);
      const blink = !reduced && Math.sin(1.83 * t) > 0.992;
      let top = 0;
      for (const block of MODELS.get(id)!) {
        if (block.trust > record.trust) continue;
        const closed = blink && block.part === 'eyes';
        if (closed && block.color === p.snowHighlight) continue;
        this.local.makeScale(block.w, closed ? 0.6 : block.h, block.d);
        this.local.setPosition(block.x, block.y, block.z);
        this.local.premultiply(this.parts[block.part]).premultiply(this.frame);
        this.animals.setMatrixAt(this.animals.count, this.local);
        this.animals.setColorAt(this.animals.count, this.color.set(block.color));
        this.animalOwners[this.animals.count] = visit;
        this.animals.count++;
        top = Math.max(top, block.y + block.h / 2);
      }
      if (!photo && !concert) {
        const rise = (top + happy * 5 + Math.sin(t * 2)) / 16;
        const firstSign = this.signs.count;
        this.sign(px, py + rise + 1.05, pz, yaw, celebrating ||
          record.lastGreeting === world.calendar.totalDay, record.firstDay === world.calendar.totalDay);
        for (let i = firstSign; i < this.signs.count; i++) this.signOwners[i] = visit;
      }
    }
    for (const mesh of [this.animals, this.signs]) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of [this.animals, this.signs]) {
      mesh.dispose();
      mesh.material.dispose();
    }
    this.cube.dispose();
    this.group.clear();
  }
}

import { Box3, Vector3, type Ray } from 'three';
import type { GuestRenderer } from '../render/GuestRenderer';
import { canGreet, type GuestVisit } from '../sim/guests';
import type { WorldState, ZoneLayoutProp } from '../sim/state';

export type PointerTarget =
  | { kind: 'prop'; prop: ZoneLayoutProp; inRange: boolean }
  | { kind: 'guest'; visit: GuestVisit; inRange: boolean };

const mattress = new Box3();
const headboard = new Box3();

export function pickFieldTarget(
  world: WorldState,
  ray: Ray,
  guests: GuestRenderer | null,
): PointerTarget | null {
  if (world.activeZone === 'homestead') {
    const visit = guests?.pick(ray);
    if (!visit || !world.guests.today.includes(visit)) return null;
    return { kind: 'guest', visit, inRange: canGreet(world, visit) };
  }
  if (world.activeZone !== 'farmhouse') return null;
  const prop = world.zones.farmhouse?.props.find(p => p.kind === 'farmhouse_bed');
  if (!prop) return null;
  const { x, y, width, height } = prop;
  mattress.min.set(x, 0, y);
  mattress.max.set(x + width, 12 / 16, y + height);
  headboard.min.set(x, 0, y);
  headboard.max.set(x + width, 22 / 16, y + 4 / 16);
  if (!ray.intersectsBox(mattress) && !ray.intersectsBox(headboard)) return null;
  const { subX, subY } = world.player;
  const feet = new Vector3(subX ?? world.player.x + 0.5, 0, subY ?? world.player.y + 0.5);
  return { kind: 'prop', prop, inRange: mattress.distanceToPoint(feet) <= 1.25 };
}

import type { GardenSnapshot } from '../game/GardenStudio';
import type { WorldState } from '../sim/state';
import type { CameraRig } from './CameraRig';

export function gardenLayout(width: number, height: number, score = false) {
  if (score || (width > 760 && height > 540)) {
    return { compact: false, right: Math.min(316, width * 0.4), bottom: 0 };
  }
  if (width <= height) {
    return { compact: true, right: 0, bottom: Math.min(368, Math.round(height * 0.58)) };
  }
  return { compact: true, right: Math.min(390, Math.round(width * 0.58)), bottom: 0 };
}

function limit(value: number, distance: number) {
  const radius = Math.max(0, distance);
  return Math.max(-radius, Math.min(radius, value));
}

export function frameGarden(
  rig: CameraRig, world: WorldState, view: GardenSnapshot, width: number, height: number, reduced: boolean,
) {
  const { compact, right: panel, bottom } = gardenLayout(width, height, Boolean(view.score));
  const { right, forward } = rig.getMovementAxes(!compact);
  const zone = world.zones.homestead;
  const diagonal = (zone.width + zone.height) * Math.SQRT1_2;
  const stageWidth = Math.max(1, width - panel);
  const stageHeight = Math.max(1, height - bottom);
  const ratio = stageWidth / height;
  const fx = view.focus.x + 0.5;
  const fz = view.focus.y + 0.5;
  const locating = view.guide && view.guests.today.some((v) => v.x === view.focus.x && v.y === view.focus.y);
  const overview = view.overview && !locating;

  if (compact) {
    const span = Math.min(stageWidth, stageHeight);
    const closeUp = (locating ? 5 : 6) * height / span;
    const zoom = overview
      ? Math.max((diagonal + 3) / ratio, (diagonal * 0.62 + 4) * height / stageHeight)
      : closeUp;
    rig.setZoom(zoom, true);
    const scale = rig.worldHeight / height;
    const tilt = Math.sin(rig.elevationRad);
    const x = view.selection.x < 0 ? fx : view.selection.x + 0.5;
    const z = view.selection.y < 0 ? fz : view.selection.y + 0.5;
    const dx = (overview ? zone.width / 2 : fx) - x;
    const dz = (overview ? zone.height / 2 : fz) - z;
    const across = limit(dx * right.x + dz * right.z, stageWidth * scale / 2 - 1.2);
    const along = limit(dx * forward.x + dz * forward.z, (stageHeight * scale / 2 - 1.8) / tilt);
    const horizontal = across + panel * scale / 2;
    const vertical = along - bottom * scale / (2 * tilt);
    rig.snapToTarget(x + right.x * horizontal + forward.x * vertical, 0.85,
      z + right.z * horizontal + forward.z * vertical);
    return;
  }

  const px = world.player.subX ?? world.player.x + 0.5;
  const pz = world.player.subY ?? world.player.y + 0.5;
  const across = Math.abs((fx - px) * right.x + (fz - pz) * right.z);
  const along = Math.abs((fx - px) * forward.x + (fz - pz) * forward.z);
  let zoom = Math.max(11, (across + 5) / ratio, along * 0.62 + 5);
  let x = (px + fx) / 2;
  let z = (pz + fz) / 2;
  if (locating) {
    zoom = 10;
    x = fx;
    z = fz;
  } else if (overview) {
    zoom = Math.max((diagonal + 3) / ratio, diagonal * 0.62 + 4);
    x = zone.width / 2;
    z = zone.height / 2;
  }
  const offset = zoom * panel / (2 * height);
  rig.setZoom(zoom, reduced);
  const focus = [x + right.x * offset, locating ? 0.9 : 0.6, z + right.z * offset] as const;
  if (reduced) rig.snapToTarget(...focus);
  else rig.setFocusTarget(...focus);
}

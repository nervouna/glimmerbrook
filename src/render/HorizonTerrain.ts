import { riverCenterX, riverHalfWidth } from '../content/zones/riverbank';
import { createRng, hashSeed } from '../sim/rng';
import type { Season, ZoneState } from '../sim/state';
import { GeometryBuilder, VALLEY_SKIRT_MARGIN, v3, type Vec3Tuple } from './GeometryBuilder';
import { addGroveTree, addHillFarm } from './HorizonModels';

type Edge = 'north' | 'south' | 'west' | 'east';
type Zone = Pick<ZoneState, 'id' | 'width' | 'height'>;
interface Outlet {
  center: number;
  half: number;
  kind: 'dirt' | 'stone' | 'water';
  bend: number;
  level?: number;
}

const skirt = VALLEY_SKIRT_MARGIN;
const distances = [skirt - 3, skirt - 1, skirt, 17, 19, 22, 25, 29, 34, 40, 49, 62, 84, 112];
const up = v3(0, 1, 0);

function outlets(zone: Zone, edge: Edge): Outlet[] {
  if (zone.id === 'homestead') {
    const creek: Outlet = { center: 28, half: 2, kind: 'water', bend: 5 };
    if (edge === 'north') return [{ center: 24, half: 1, kind: 'stone', bend: -6 }];
    if (edge === 'south') return [{ center: 18, half: 2, kind: 'dirt', bend: 5 }];
    if (edge === 'east') return [{ center: 14, half: 1, kind: 'dirt', bend: -4 }, creek];
    return [creek];
  }
  if (zone.id === 'square') {
    if (edge === 'south') return [{ center: 16, half: 1, kind: 'stone', bend: 5 }];
    if (edge === 'east') return [{ center: 15, half: 1, kind: 'dirt', bend: -4 }];
  }
  if (zone.id === 'riverbank') {
    if (edge === 'west') return [
      { center: 6, half: 1, kind: 'dirt', bend: -4 },
      { center: 13, half: 1, kind: 'dirt', bend: 4 },
    ];
    if (edge === 'north' || edge === 'south') {
      const z = edge === 'north' ? -skirt + 0.5 : zone.height + skirt - 0.5;
      const left = Math.round(riverCenterX(z) - riverHalfWidth(z));
      const right = Math.round(riverCenterX(z) + riverHalfWidth(z));
      return [{ center: (left + right) / 2, half: (right - left) / 2, kind: 'water', bend: -6 }];
    }
  }
  if (zone.id === 'quarry' && edge === 'north') return [
    { center: 15, half: 1, kind: 'stone', bend: -5 },
    { center: 24, half: 1, kind: 'water', bend: 4, level: 1.42 },
  ];
  return [];
}

function rise(start: number, end: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function ridge(zone: Zone, x: number, z: number, distance: number) {
  const wave = Math.sin(x * 0.37 + z * 0.19) + Math.cos(z * 0.43 - x * 0.22);
  const shelf = zone.id === 'quarry' && x >= 22 && z < 0 ? 1.5 : 2.25;
  const lip = shelf + 0.08 + 0.14 * (wave + 2);
  const folds = 3.8 + wave * 1.3 + Math.sin(z * 0.76 + x * 0.57) * 0.72;
  const peaks = Math.abs(Math.sin(x * 0.18 + z * 0.13) * Math.cos(z * 0.25 - x * 0.08));
  const hills = folds + rise(18, 32, distance) * (1.5 + 10 * peaks);
  return lip + (hills - lip) * rise(14, 22, distance) - rise(0, 3, skirt - distance);
}

function section(outlet: Outlet, distance: number) {
  const run = Math.max(0, distance - skirt);
  const river = outlet.kind === 'water';
  const bendDistance = river ? run : Math.min(run, 16);
  const curve = Math.sin(bendDistance * 0.16) * rise(0, 7, run);
  const center = outlet.center + outlet.bend * curve;
  const width = river ? 1 + 0.24 * Math.sin(0.51 * run) : 1 - 0.84 * rise(0, 19, run);
  return { center, half: outlet.half * width };
}

function bankHeight(bank: Outlet, gap: number, distance: number, high: number) {
  const run = distance - skirt;
  const shoulder = rise(0, 3.5, gap);
  const close = rise(24, 46, run);
  const road = 0.025 + rise(0, 18, run) * 2.5;
  const floor = bank.kind === 'water' ? (bank.level ?? -0.1) + 0.125 : road;
  const height = floor + (high - floor) * Math.max(shoulder, close);
  return run < 0 ? height - 0.3 : height;
}

function woodland(point: Vec3Tuple) {
  return Math.sin(point.x * 0.42 + point.z * 0.32) + Math.cos(point.z * 0.64 - point.x * 0.19);
}

export function buildHorizon(zone: Zone, season: Season) {
  const land = new GeometryBuilder();
  const water = new GeometryBuilder();
  let hasWater = false;
  for (const edge of ['north', 'south', 'west', 'east'] as const) {
    const horizontal = edge === 'north' || edge === 'south';
    const length = horizontal ? zone.width : zone.height;
    const exits = outlets(zone, edge);
    const rng = createRng(hashSeed(zone.id.charCodeAt(0), edge.charCodeAt(0)));
    const world = (u: number, d: number, y: number) => {
      if (horizontal) return v3(u, y, edge === 'north' ? -d : zone.height + d);
      return v3(edge === 'west' ? -d : zone.width + d, y, u);
    };

    function row(d: number) {
      const points: Vec3Tuple[] = [];
      const modes: number[] = [];
      const channels: [Vec3Tuple, Vec3Tuple][] = [];
      const cuts = exits.map(exit => section(exit, d));
      let start = -d;
      for (let i = 0; i <= exits.length; i++) {
        const exit = exits[i];
        const cut = cuts[i];
        const end = cut ? cut.center - cut.half : length + d;
        const previous = exits[i - 1];
        const from = previous ? previous.center + previous.half : -skirt;
        const to = exit ? exit.center - exit.half : length + skirt;
        const steps = Math.max(3, Math.ceil((to - from) / 2.25));
        for (let j = 0; j <= steps; j++) {
          const inset = j > 0 && j < steps ? Math.sin(j * 17 + d * 5) * 0.22 : 0;
          const u = start + (end - start) * (j + inset) / steps;
          const pt = world(u, d, 0);
          const high = ridge(zone, pt.x, pt.z, d);
          const bank = u - start < end - u ? previous : exit;
          const gap = Math.min(u - start, end - u);
          pt.y = bank ? bankHeight(bank, gap, d, high) : high;
          if (d === distances[0]) pt.y = -1.25;
          points.push(pt);
          if (j > 0) modes.push(1);
        }
        if (!exit || !cut) break;
        start = cut.center + cut.half;
        if (exit.kind === 'water') {
          const level = exit.level ?? -0.1;
          const bed = level - 0.95 + rise(24, 46, d - skirt) * 4;
          points.push(world(cut.center, d, bed));
          modes.push(1, 1);
          channels.push([world(end, d, level), world(start, d, level)]);
        } else {
          let mode = 1;
          if (d < 34) mode = exit.kind === 'stone' ? 3 : 2;
          modes.push(mode);
        }
      }
      return { points, modes, channels, cuts };
    }

    let inner = row(distances[0]!);
    let farm: Vec3Tuple | undefined;
    for (const d of distances.slice(1)) {
      const outer = row(d);
      for (let i = 0; i < inner.modes.length; i++) {
        const a = inner.points[i]!;
        const b = inner.points[i + 1]!;
        const c = outer.points[i + 1]!;
        const f = outer.points[i]!;
        land.addQuad(a, b, c, f, up, 0, 0, 1, 1, 0xffffff, 0, 0, 0, 0, inner.modes[i]!);

        if (d < skirt || d > 34 || i === 0 || i + 1 === inner.modes.length) continue;
        const u = horizontal ? f.x : f.z;
        const nearCut = outer.cuts.some(cut => Math.abs(cut.center - u) < cut.half + 3);
        if (nearCut || f.y > 6.5) continue;
        if (!farm && d >= 19 && u > length * 0.35 && Math.abs(f.y - c.y) < 1 && woodland(f) < 0) {
          addHillFarm(land, f, season);
          farm = f;
          continue;
        }
        if (farm && Math.hypot(f.x - farm.x, f.z - farm.z) < 3) continue;
        if (woodland(f) + rng.next() * 0.8 < 0.44) continue;
        const pine = rng.chance(zone.id === 'quarry' ? 0.88 : 0.58);
        addGroveTree(land, f, season, rng, pine);
      }
      if (d > skirt && d <= 62) {
        for (let i = 0; i < outer.channels.length; i++) {
          const [a, b] = inner.channels[i]!;
          const [f, c] = outer.channels[i]!;
          water.addQuad(a, b, c, f, up, 0, 0, 1, 1);
          hasWater = true;
        }
      }
      inner = outer;
    }
  }
  const terrain = land.build();
  terrain.computeVertexNormals();
  return { terrain, stream: hasWater ? water.build() : null };
}

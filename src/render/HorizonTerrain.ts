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
const distances = [skirt - 3, skirt - 1, skirt, 16, 17.5, 19, 21, 23, 25, 27, 29, 32, 35, 39, 44, 50, 56, 62, 84, 112];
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
  const folds = 3.6 + wave * 0.82 + Math.sin(z * 0.57 + x * 0.47) * 0.44;
  const peaks = Math.sin(x * 0.15 + z * 0.11) * Math.cos(z * 0.19 - x * 0.08);
  const hills = folds + rise(20, 36, distance) * (5.5 + 5.2 * peaks);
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
  const shoulder = rise(1.5, 5.5, gap);
  const close = rise(24, 46, run);
  const road = 0.0125 + rise(1, 18, run) * 2.5;
  const floor = bank.kind === 'water' ? (bank.level ?? -0.1) + 0.125 : road;
  const height = floor + (high - floor) * Math.max(shoulder, close);
  return run < 0 ? height - 0.05 : height;
}

function woodland(point: Vec3Tuple) {
  return Math.sin(point.x * 0.42 + point.z * 0.32) + Math.cos(point.z * 0.64 - point.x * 0.19);
}

export function buildHorizon(zone: Zone, season: Season) {
  const land = new GeometryBuilder();
  const water = new GeometryBuilder();
  let hasWater = false;
  const groundVertices = new Map<string, number>();
  const shade = new Map<Vec3Tuple, number>();

  function vertex(point: Vec3Tuple, mode: number, across: number) {
    const key = [point.x, point.z, mode].join(',');
    const existing = groundVertices.get(key);
    if (existing !== undefined) return existing;
    const color = shade.get(point) ?? 0xffffff;
    const index = land.addVertex(point, up, across, 0, color, 0, mode);
    groundVertices.set(key, index);
    return index;
  }

  const edges = ['north', 'south', 'west', 'east'] as const;
  for (const [variant, edge] of edges.entries()) {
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
        const steps = Math.max(4, Math.ceil((to - from) / 1.4));
        for (let j = 0; j <= steps; j++) {
          const inset = j > 0 && j < steps ? Math.sin(j * 17 + d * 5) * 0.12 : 0;
          let u = start + (end - start) * (j + inset) / steps;
          if (j === 0) u = start;
          if (j === steps) u = end;
          if (previous && j === 1) u = start + Math.min(1.375, (end - start) / steps);
          if (exit && j === steps - 1) u = end - Math.min(1.375, (end - start) / steps);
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
      return { points, modes, channels, cuts, d };
    }

    const rows = distances.map(row);
    const sites: Vec3Tuple[] = [];
    const grove: { point: Vec3Tuple; density: number }[] = [];
    for (const { d, points, cuts } of rows) {
      if (d < skirt || d > 32) continue;
      for (const point of points) {
        const u = horizontal ? point.x : point.z;
        if (u < -d + 2 || u > length + d - 2 || point.y > 6.5) continue;
        const gap = Math.min(...cuts.map(cut => Math.abs(cut.center - u) - cut.half));
        if (gap < 3.5) continue;
        if (d >= 21 && d <= 25 && gap > 7 && u > -2 && u < length + 2) sites.push(point);
        const density = woodland(point) + rng.next() * 1.3;
        if (density > 0.68) grove.push({ point, density });
      }
    }

    const farm = rng.pick(sites);
    for (const { d, points } of rows) {
      if (d <= skirt) continue;
      for (const point of points) {
        const gap = Math.max(Math.abs(point.x - farm.x) - 2.25, Math.abs(point.z - farm.z) - 1.5);
        point.y += (farm.y - point.y) * (1 - rise(1.5, 3.5, gap));
        if (gap < 1) shade.set(point, 0xc7bac1);
      }
    }
    addHillFarm(land, farm, season, variant);

    const planted: Vec3Tuple[] = [];
    grove.sort((a, b) => b.density - a.density);
    for (const { point } of grove) {
      if (planted.length >= 48) break;
      if (Math.abs(point.x - farm.x) < 5 && Math.abs(point.z - farm.z) < 4) continue;
      if (planted.some(other => Math.hypot(point.x - other.x, point.z - other.z) < 2)) continue;
      const pine = rng.chance(zone.id === 'quarry' ? 0.88 : 0.58);
      addGroveTree(land, point, season, rng, pine);
      shade.set(point, 0x9dadb7);
      planted.push(point);
    }

    for (let r = 1; r < rows.length; r++) {
      const inner = rows[r - 1]!;
      const outer = rows[r]!;
      const d = outer.d;
      for (let i = 0; i < inner.modes.length; i++) {
        const mode = inner.modes[i]!;
        const a = vertex(inner.points[i]!, mode, 0);
        const b = vertex(inner.points[i + 1]!, mode, 1);
        const c = vertex(outer.points[i + 1]!, mode, 1);
        const f = vertex(outer.points[i]!, mode, 0);
        if (edge === 'north' || edge === 'east') {
          land.addTriangle(a, b, c);
          land.addTriangle(a, c, f);
        } else {
          land.addTriangle(a, c, b);
          land.addTriangle(a, f, c);
        }
      }
      if (d > skirt && d <= 62) {
        for (let i = 0; i < outer.channels.length; i++) {
          const [a, b] = inner.channels[i]!;
          const [f, c] = outer.channels[i]!;
          water.addQuad(a, b, c, f, up, 0, 0, 1, 1);
          hasWater = true;
        }
      }
    }
  }
  const terrain = land.build();
  terrain.computeVertexNormals();
  return { terrain, stream: hasWater ? water.build() : null };
}

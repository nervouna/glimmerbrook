import * as THREE from 'three';
import { PALETTE } from '../content/palette';
import { ELEVATION_HEIGHT, isStairTile } from '../game/collision';
import { getTile } from '../sim/grid';
import { createRng } from '../sim/rng';
import type { Season, Weather, ZoneState } from '../sim/state';
import type { WeatherFXUpdateParams } from './WeatherFX';
import { LAYER_FX, assignRenderLayers } from './layers';

const DROPS = 120;
const IMPACTS = 24;
const STEPS = 12;
const STRIDE = 0.54;
const MAX_WALK_SPEED = 7;
const RAIN_SPAN = 38;

const RING = 0;
const DAMP = 1;
const SNOW = 2;

function markMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uRain: { value: new THREE.Color(PALETTE.snowShadow) },
      uPrint: { value: new THREE.Color(PALETTE.nightAmbient) },
      uSnow: { value: new THREE.Color(PALETTE.slate) },
      uNight: { value: 0 },
    },
    vertexShader: `
      attribute vec3 aMark;
      varying vec3 vMark;
      varying vec2 vLocal;
      void main() {
        vMark = aMark;
        vLocal = position.xz * 2.0;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uRain;
      uniform vec3 uPrint;
      uniform vec3 uSnow;
      uniform float uNight;
      varying vec3 vMark;
      varying vec2 vLocal;
      void main() {
        vec2 p = vLocal;
        float alpha = vMark.y;
        vec3 ink;
        if (vMark.x < 0.5) {
          float radius = length(p);
          float width = clamp(fwidth(radius), 0.13, 0.46);
          float ring = 1.0 - smoothstep(0.04, width, abs(radius - 0.74 + 0.27 * vMark.z));
          vec2 speck = abs(abs(p) - vec2(0.80, 0.71));
          float splash = (1.0 - step(0.20, max(speck.x, speck.y))) * step(0.0, p.x * p.y);
          alpha *= max(ring, splash * vMark.z);
          ink = uRain * (1.0 - 0.63 * uNight);
        } else {
          float toe = step(-0.16, p.y) * (1.0 - step(1.58, abs(p.x) + p.y));
          float heel = step(p.y, -0.42) * step(abs(p.x), 0.78);
          alpha *= max(toe, heel);
          ink = mix(uPrint, uSnow, vMark.x - 1.0) * (1.0 - 0.75 * uNight);
        }
        gl_FragColor = vec4(ink, alpha);
      }
    `,
  });
}

function surfaceHeight(zone: ZoneState, x: number, z: number, kind: number): number {
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  const tile = getTile(zone, tx, tz);
  if (!tile || tile.tilled || tile.crop || tile.obstacle || tile.forage || tile.digSpot) return -1;
  if (tile.ground === 'water' || tile.ground === 'bridge' || tile.ground === 'wood') return -1;
  for (const prop of zone.props) {
    if (tx >= prop.x && tx < prop.x + prop.width && tz >= prop.y && tz < prop.y + prop.height) return -1;
  }
  const height = tile.elevation * ELEVATION_HEIGHT;
  if (tile.placeable) {
    if (kind === SNOW) return -1;
    const id = tile.placeable.id;
    return id === 'path_stone' || id === 'path_wood' ? height + 1 / 16 : -1;
  }
  if (isStairTile(zone, tx, tz)) {
    if (kind !== DAMP) return -1;
    return Math.ceil((tz + 1 - z) * 4) * ELEVATION_HEIGHT / 4;
  }
  if (kind === SNOW) return tile.ground === 'grass' ? height : -1;
  return tile.ground === 'stone' || tile.ground === 'dirt' ? height : -1;
}

function createMark() {
  return { kind: RING, x: 0, z: 0, yaw: 0, size: 0, age: 0, life: 0 };
}

type Mark = ReturnType<typeof createMark>;

function supportedHeight(zone: ZoneState, mark: Mark): number {
  const { x, z, kind, size } = mark;
  const y = surfaceHeight(zone, x, z, kind);
  if (y < 0) return -1;
  const radius = kind === RING ? size * 0.5 : size * 0.6;
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  const margin = radius + 0.18;
  for (let nz = Math.floor(z - margin); nz <= Math.floor(z + margin); nz++) {
    for (let nx = Math.floor(x - margin); nx <= Math.floor(x + margin); nx++) {
      if (nx === tx && nz === tz) continue;
      const ground = getTile(zone, nx, nz)?.ground;
      if (ground === 'water' || ground === 'bridge') return -1;
      if (Math.abs(nx + 0.5 - x) > 0.5 + radius || Math.abs(nz + 0.5 - z) > 0.5 + radius) continue;
      if (surfaceHeight(zone, nx + 0.5, nz + 0.5, kind) !== y) return -1;
    }
  }
  return y;
}

export class GroundWeather {
  private readonly viewport = globalThis.document?.querySelector<HTMLElement>('.glimmer-viewport[data-reduced-motion]');
  private readonly rng = createRng(0x7261696e);
  private readonly drops = Array.from({ length: DROPS }, () => ({
    x: 0, y: 0, z: 0, scale: 0.75 + this.rng.next() * 0.55,
  }));
  private readonly pool = Array.from({ length: IMPACTS + STEPS }, createMark);
  private readonly data = new THREE.InstancedBufferAttribute(new Float32Array(this.pool.length * 3), 3);
  private readonly transform = new THREE.Object3D();
  private zone?: ZoneState;
  private season?: Season;
  private weather?: Weather;
  private lastX = 0;
  private lastZ = 0;
  private distance = 0;
  private step = 0;

  readonly rain = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.041, 0.34, 0.041),
    new THREE.MeshBasicMaterial({ color: PALETTE.snowShadow, transparent: true, depthWrite: false }),
    DROPS,
  );
  readonly marks = new THREE.InstancedMesh(
    new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
    markMaterial(),
    this.pool.length,
  );

  constructor() {
    this.rain.name = 'weather-rain';
    this.marks.name = 'weather-ground';
    this.marks.geometry.setAttribute('aMark', this.data);
    for (const mesh of [this.rain, this.marks]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.visible = false;
      assignRenderLayers(mesh, [LAYER_FX]);
    }
  }

  update(params: WeatherFXUpdateParams): void {
    const { zone, season, weather, playerX, playerZ, nightFactor } = params;
    const dt = Math.max(0, params.dt);
    const dx = playerX - this.lastX;
    const dz = playerZ - this.lastZ;
    const travel = Math.hypot(dx, dz);
    const reset = zone !== this.zone || season !== this.season || weather !== this.weather
      || travel > Math.min(0.9, MAX_WALK_SPEED * dt);
    this.lastX = playerX;
    this.lastZ = playerZ;
    if (reset) {
      this.zone = zone;
      this.season = season;
      this.weather = weather;
      this.distance = 0;
      this.step = 0;
      for (const mark of this.pool) mark.life = 0;
    }

    const outdoor = zone.id !== 'farmhouse' && zone.id !== 'cavern';
    const rainy = outdoor && season !== 'winter' && weather === 'rainy';
    const snowy = outdoor && season === 'winter';
    const reduced = this.viewport?.dataset.reducedMotion === 'true';
    this.rain.visible = rainy;
    this.rain.count = 0;
    this.marks.visible = false;
    this.marks.count = 0;
    if (!rainy && !snowy) return;

    for (const mark of this.pool) {
      if (mark.age < mark.life) mark.age += dt;
      if (reduced && mark.kind === RING) mark.life = 0;
    }
    if (!reset && travel > 0) {
      this.walk(params, dx / travel, dz / travel, travel, snowy);
    }
    if (rainy) this.fall(params, dt, reduced, reset);
    this.drawMarks(zone, nightFactor);
  }

  private walk(params: WeatherFXUpdateParams, ux: number, uz: number, travel: number, snowy: boolean) {
    this.distance += travel;
    while (this.distance >= STRIDE) {
      this.distance -= STRIDE;
      const side = this.step % 2 === 0 ? 0.105 : -0.105;
      const mark = this.pool[IMPACTS + this.step]!;
      this.step = (this.step + 1) % STEPS;
      mark.x = params.playerX - ux * this.distance + uz * side;
      mark.z = params.playerZ - uz * this.distance - ux * side;
      mark.kind = snowy ? SNOW : DAMP;
      mark.yaw = Math.atan2(ux, uz);
      mark.age = 0;
      mark.life = snowy ? 2.65 : 1.15;
      mark.size = 0.24;
      if (isStairTile(params.zone, Math.floor(mark.x), Math.floor(mark.z))) {
        mark.z = (Math.floor(mark.z * 4) + 0.5) / 4;
        mark.size = 0.19;
      }
    }
  }

  private land(x: number, z: number) {
    for (let i = 0; i < IMPACTS; i++) {
      const mark = this.pool[i]!;
      if (mark.age < mark.life) continue;
      mark.x = x;
      mark.z = z;
      mark.age = 0;
      mark.life = 0.34 + this.rng.next() * 0.22;
      mark.size = 0.31 + this.rng.next() * 0.19;
      mark.yaw = this.rng.next() * Math.PI;
      return;
    }
  }

  private fall(params: WeatherFXUpdateParams, dt: number, reduced: boolean, reset: boolean) {
    const { zone, playerX, playerZ, nightFactor, elapsedSeconds } = params;
    const wind = 1.65 + 0.32 * Math.sin(elapsedSeconds * 0.85);
    const speed = reduced ? 6 : 12;
    const drift = wind / 12;
    this.rain.material.opacity = 0.48 - 0.22 * nightFactor;
    this.rain.count = reduced ? DROPS / 3 : DROPS;
    const transform = this.transform;
    transform.rotation.set(drift * 0.42, 0, drift);
    for (let i = 0; i < this.drops.length; i++) {
      const drop = this.drops[i]!;
      if (reset) {
        drop.x = playerX + (this.rng.next() - 0.5) * RAIN_SPAN;
        drop.z = playerZ + (this.rng.next() - 0.5) * RAIN_SPAN;
        const tile = getTile(zone, Math.floor(drop.x), Math.floor(drop.z));
        drop.y = (tile?.elevation ?? 0) * ELEVATION_HEIGHT + this.rng.next() * 9;
      } else {
        const fall = dt * speed * (0.7 + 0.3 * drop.scale);
        drop.x += fall * drift;
        drop.z -= fall * drift * 0.42;
        drop.y -= fall;
        const tile = getTile(zone, Math.floor(drop.x), Math.floor(drop.z));
        if (drop.y <= (tile?.elevation ?? 0) * ELEVATION_HEIGHT) {
          if (!reduced && dt > 0 && surfaceHeight(zone, drop.x, drop.z, RING) >= 0) {
            this.land(drop.x, drop.z);
          }
          drop.x = playerX + (this.rng.next() - 0.5) * RAIN_SPAN;
          drop.z = playerZ + (this.rng.next() - 0.5) * RAIN_SPAN;
          drop.y = 8 + this.rng.next() * 2;
        }
      }
      if (i >= this.rain.count) continue;
      transform.position.set(drop.x, drop.y + 0.17 * drop.scale, drop.z);
      transform.scale.set(1, drop.scale, 1);
      transform.updateMatrix();
      this.rain.setMatrixAt(i, transform.matrix);
    }
    this.rain.instanceMatrix.needsUpdate = true;
  }

  private drawMarks(zone: ZoneState, night: number) {
    const transform = this.transform;
    this.marks.material.uniforms.uNight!.value = night;
    for (const mark of this.pool) {
      if (mark.age >= mark.life) continue;
      const y = supportedHeight(zone, mark);
      if (y < 0) {
        mark.life = 0;
        continue;
      }
      const t = mark.age / mark.life;
      transform.position.set(mark.x, y + 0.009, mark.z);
      transform.rotation.set(0, mark.yaw, 0);
      let alpha: number;
      let splash = 0;
      if (mark.kind === RING) {
        const size = mark.size * (0.34 + 0.66 * t);
        transform.scale.set(size, 1, size);
        alpha = 0.44 * (1 - t);
        if (mark.size > 0.43) splash = Math.max(0, 1 - 3 * t);
      } else {
        transform.scale.set(mark.size * 0.62, 1, mark.size);
        alpha = (mark.kind === SNOW ? 0.38 : 0.24) * (1 - t);
      }
      transform.updateMatrix();
      const index = this.marks.count++;
      this.marks.setMatrixAt(index, transform.matrix);
      this.data.setXYZ(index, mark.kind, alpha, splash);
    }
    this.marks.visible = this.marks.count > 0;
    if (this.marks.visible) {
      this.marks.instanceMatrix.needsUpdate = true;
      this.data.needsUpdate = true;
    }
  }
}

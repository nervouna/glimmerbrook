import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ELEVATION_HEIGHT } from '../game/collision';
import { LightingController } from '../render/LightingController';
import { TerrainSplatMaterial } from '../render/TerrainSplatMaterial';
import { WeatherFX, type WeatherFXUpdateParams } from '../render/WeatherFX';
import { LAYER_FX } from '../render/layers';
import { createInitialWorldState, ensureZone, getTile } from '../sim/grid';
import type { TileGround, ZoneState } from '../sim/state';

function field(ground: TileGround, elevation = 0): ZoneState {
  return {
    id: 'square', width: 32, height: 32, portals: [], props: [],
    tiles: Array.from({ length: 32 * 32 }, () => ({ ground, elevation, watered: false, tilled: false })),
  };
}

function fixture(zone: ZoneState, season: WeatherFXUpdateParams['season'] = 'spring') {
  const fx = new WeatherFX();
  const params: WeatherFXUpdateParams = {
    zone, season, weather: 'rainy', playerX: 15.5, playerZ: 15.5,
    dt: 1 / 30, elapsedSeconds: 0, nightFactor: 0, reducedMotion: false, chimneyOrigins: [new THREE.Vector3()],
  };
  function frame(dx = 0, dz = 0) {
    params.playerX += dx;
    params.playerZ += dz;
    params.elapsedSeconds += params.dt;
    fx.update(params);
  }
  frame();
  const marks = fx.group.getObjectByName('weather-ground') as THREE.InstancedMesh;
  const rain = fx.group.getObjectByName('weather-rain') as THREE.InstancedMesh;
  function samples() {
    const data = marks.geometry.getAttribute('aMark');
    return Array.from({ length: marks.count }, (_, i) => {
      const matrix = new THREE.Matrix4();
      marks.getMatrixAt(i, matrix);
      const position = new THREE.Vector3().setFromMatrixPosition(matrix);
      const size = new THREE.Vector3().setFromMatrixScale(matrix);
      const forward = new THREE.Vector3(0, 0, 1).transformDirection(matrix);
      return { position, size, forward, kind: data.getX(i), alpha: data.getY(i) };
    });
  }
  const prints = () => samples().filter(mark => mark.kind !== 0);
  return { fx, marks, rain, samples, prints, frame, params };
}

describe('Weather at ground level', () => {
  it('binds the outdoor rain gate, sky and pooled lights to the terrain across weather changes', () => {
    const light = new LightingController();
    const shared = light.sharedUniforms;
    const material = new TerrainSplatMaterial({
      sharedUniforms: shared, terrainGridTexture: new THREE.DataTexture(),
      gridOrigin: [0, 0], gridSize: [1, 1],
    });
    const { uniforms, fragmentShader } = material;
    const rainy = {
      weather: 'rainy', season: 'spring', minuteOfDay: 720, focusTarget: new THREE.Vector3(),
    } as const;
    for (const key of ['uGroundRain', 'uSkyColor', 'uPointLightPos', 'uPointLightColor', 'uPointLightRadius']) {
      expect(uniforms[key]).toBeDefined();
      expect(uniforms[key]).toBe(shared[key]);
    }
    for (const season of ['spring', 'summer', 'autumn'] as const) {
      light.update({ ...rainy, season });
      expect(uniforms.uGroundRain!.value).toBe(1);
    }
    for (const change of [
      { weather: 'sunny' }, { weather: 'breezy' }, { season: 'winter' },
      { indoor: true }, { cavernStratum: 'cobalt_crystal' },
    ] as const) {
      light.update({ ...rainy, ...change });
      expect(uniforms.uGroundRain!.value).toBe(0);
    }
    expect(fragmentShader).toContain('uGroundRain');
    expect(fragmentShader).toContain('uSkyColor');
    expect(fragmentShader).toContain('viewMatrix');
    expect(fragmentShader).toContain('wetPath(');
    material.dispose();
    light.dispose();
  });

  it('anchors varied expanding, fading impacts to exposed paths and drops them when covered', () => {
    const zone = field('stone', 1);
    const { samples, frame, fx } = fixture(zone);
    for (let i = 0; i < 20; i++) frame();
    const rings = samples();
    expect(rings.length).toBeGreaterThan(1);
    expect(rings.length).toBeLessThanOrEqual(24);
    for (const ring of rings) {
      expect(ring.kind).toBe(0);
      expect(ring.position.y).toBeGreaterThan(ELEVATION_HEIGHT);
      expect(ring.position.y).toBeLessThan(ELEVATION_HEIGHT + 0.02);
      expect(ring.size.x).toBeLessThan(0.6);
    }
    frame();
    const next = samples();
    expect(rings.some(ring => next.some(other =>
      ring.position.equals(other.position) && other.size.x > ring.size.x && other.alpha < ring.alpha,
    ))).toBe(true);
    expect(new Set(rings.map(ring => ring.size.x)).size).toBeGreaterThan(1);
    for (const tile of zone.tiles) tile.tilled = true;
    frame();
    expect(samples()).toHaveLength(0);
    fx.dispose();
  });

  it('keeps rain impacts and damp steps off grass, water, decks, crops and props', () => {
    const zone = field('stone');
    for (const [i, tile] of zone.tiles.entries()) {
      switch (i % 6) {
        case 0: tile.ground = 'grass'; break;
        case 1: tile.ground = 'water'; break;
        case 2: tile.ground = 'wood'; break;
        case 3: tile.ground = 'bridge'; break;
        case 4: tile.crop = { id: 'turnip', growthDays: 0, harvestable: false, regrowCountdown: 0 }; break;
        case 5: tile.placeable = { id: 'garden' }; break;
      }
    }
    zone.props.push({ id: 'stall', kind: 'mina_store', walkable: false, x: 16, y: 15, width: 2, height: 1 });
    for (const x of [16, 17]) {
      zone.tiles[15 * zone.width + x] = { ground: 'dirt', elevation: 0, tilled: false, watered: false };
    }
    const { samples, frame, fx } = fixture(zone);
    for (let i = 0; i < 70; i++) {
      frame(0.14);
      expect(samples()).toHaveLength(0);
    }
    fx.dispose();
  });

  it('alternates boot offsets with distance, turns with movement and fades while idle', () => {
    const { prints, frame, fx, params } = fixture(field('grass', 1), 'winter');
    for (let i = 0; i < 60; i++) frame();
    expect(prints()).toHaveLength(0);
    for (let i = 0; i < 12; i++) frame(0.1);
    const [first, second] = prints();
    expect(prints()).toHaveLength(2);
    expect(first!.position.y).toBeCloseTo(ELEVATION_HEIGHT, 1);
    expect(first!.forward.x).toBeCloseTo(1);
    expect(first!.position.z - params.playerZ).toBeCloseTo(params.playerZ - second!.position.z);
    expect(Math.abs(first!.position.z - params.playerZ)).toBeGreaterThan(0.05);
    for (let i = 0; i < 9; i++) frame(0, -0.07);
    expect(prints().at(-1)!.forward.z).toBeCloseTo(-1);
    expect(prints()[0]!.alpha).toBeLessThan(first!.alpha);
    for (let i = 0; i < 120; i++) frame();
    expect(prints()).toHaveLength(0);
    fx.dispose();
  });

  it('resets stride and marks on teleports, season, weather, zone replacement and interiors', () => {
    const { prints, frame, fx, rain, marks, params } = fixture(field('dirt'));
    function walk() {
      for (let i = 0; i < 6; i++) frame(0.1);
      expect(prints()).toHaveLength(1);
    }
    walk();
    frame(-9);
    expect(prints()).toHaveLength(0);
    frame(0.1);
    expect(prints()).toHaveLength(0);
    frame(0.8);
    expect(prints()).toHaveLength(0);
    walk();
    params.zone = field('stone');
    frame();
    expect(prints()).toHaveLength(0);
    walk();
    params.weather = 'sunny';
    frame();
    expect(marks.count + rain.count).toBe(0);
    params.weather = 'rainy';
    frame();
    walk();
    params.season = 'winter';
    frame();
    expect(marks.count + rain.count).toBe(0);
    params.zone = field('grass');
    frame();
    walk();
    params.weather = 'breezy';
    frame();
    expect(prints()).toHaveLength(0);
    for (const id of ['farmhouse', 'cavern'] as const) {
      walk();
      params.zone = { ...params.zone, id };
      frame();
      expect(fx.getActiveDrawCallCount()).toBe(0);
      expect(marks.count + rain.count).toBe(0);
      params.zone = field('grass');
      frame();
      expect(prints()).toHaveLength(0);
    }
    fx.dispose();
  });

  it('seats damp prints on individual stair treads and raised stone paths', () => {
    const zone = createInitialWorldState().zones.homestead;
    const { frame, params, prints, fx } = fixture(zone);
    params.playerX = 7.5;
    params.playerZ = 9.1;
    frame();
    for (let i = 0; i < 6; i++) frame(0, -0.1);
    const step = prints()[0]!;
    expect(step.position.y).toBeCloseTo(Math.ceil((9 - step.position.z) * 4) * ELEVATION_HEIGHT / 4, 1);
    params.zone = field('grass');
    for (const tile of params.zone.tiles) tile.placeable = { id: 'path_stone' };
    frame();
    for (let i = 0; i < 6; i++) frame(0.1);
    const path = prints()[0]!;
    expect(path.position.y).toBeCloseTo(1 / 16, 1);
    const { x, z } = path.position;
    getTile(params.zone, Math.floor(x), Math.floor(z))!.placeable = { id: 'lantern' };
    frame();
    expect(prints()).toHaveLength(0);
    fx.dispose();
  });

  it('applies the current motion setting independently on each frame and restores rain impacts', () => {
    const first = fixture(field('stone'));
    const second = fixture(field('stone'));
    for (let i = 0; i < 12; i++) {
      first.frame(0.1);
      second.frame(0.1);
    }
    const fullRain = first.rain.count;
    const tracks = first.prints().map(mark => mark.position);
    expect(tracks).toHaveLength(2);
    expect(first.marks.count).toBeGreaterThan(tracks.length);
    first.params.reducedMotion = true;
    first.frame();
    second.frame();
    expect(first.rain.count).toBe(fullRain / 3);
    expect(first.samples().map(mark => mark.position)).toEqual(tracks);
    expect(second.rain.count).toBe(fullRain);
    expect(second.marks.count).toBeGreaterThan(tracks.length);
    first.params.reducedMotion = false;
    second.params.reducedMotion = true;
    first.frame();
    second.frame();
    expect(first.rain.count).toBe(fullRain);
    expect(second.rain.count).toBe(fullRain / 3);
    for (let i = 0; i < 12; i++) {
      first.frame();
      second.frame();
      expect(second.marks.count).toBe(second.prints().length);
    }
    expect(first.marks.count).toBeGreaterThan(first.prints().length);
    first.fx.dispose();
    second.fx.dispose();
  });

  it('reuses one depth-tested FX batch for rings and tracks within the fauna budget', () => {
    const { marks, rain, fx, frame, params, prints } = fixture(field('stone'));
    const buffer = marks.instanceMatrix;
    expect(buffer.count).toBeLessThanOrEqual(36);
    expect(rain.instanceMatrix.count).toBe(120);
    for (const mesh of [marks, rain]) {
      expect(mesh.layers.mask).toBe(1 << LAYER_FX);
      expect(mesh.castShadow).toBe(false);
      expect(mesh.material).toMatchObject({ depthWrite: false, depthTest: true, side: THREE.FrontSide });
    }
    for (let i = 0; i < 90; i++) frame(0.15);
    expect(marks.count).toBeGreaterThan(prints().length);
    expect(prints().length).toBeGreaterThan(0);
    expect(prints().length).toBeLessThanOrEqual(12);
    expect(marks.count).toBeLessThanOrEqual(buffer.count);
    const fullRain = rain.count;
    params.reducedMotion = true;
    frame();
    expect(rain.count).toBeLessThan(fullRain);
    expect(rain.count).toBeGreaterThan(0);
    expect(marks.count).toBe(prints().length);
    params.zone = ensureZone(createInitialWorldState(), 'riverbank');
    params.season = 'winter';
    params.playerX = 11.5;
    frame();
    for (let i = 0; i < 50; i++) frame(-0.12);
    expect(prints().length).toBeGreaterThan(0);
    expect(rain.count).toBe(0);
    expect(marks.instanceMatrix).toBe(buffer);
    expect(fx.group.children).toHaveLength(9);
    expect(fx.group.children.filter(mesh => mesh.visible)).toHaveLength(fx.getActiveDrawCallCount());
    expect(fx.getActiveDrawCallCount()).toBeLessThanOrEqual(6);
    fx.dispose();
  });
});

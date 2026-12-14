import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CameraRig } from '../render/CameraRig';
import { LightingController } from '../render/LightingController';
import { PixelPipeline } from '../render/PixelPipeline';
import { WaterRenderer } from '../render/WaterRenderer';
import { LAYER_WATER } from '../render/layers';

const clear = { weather: 'sunny', season: 'spring' } as const;

describe('Water surface inputs', () => {
  it('shares borrowed inputs with late materials and falls back without disposing pipeline textures', () => {
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const camera = new CameraRig().camera;
    const depth = new THREE.DepthTexture(64, 64);
    const color = new THREE.Texture();
    const disposed = vi.fn();
    depth.addEventListener('dispose', disposed);
    color.addEventListener('dispose', disposed);

    const inputs = water.material.uniforms;
    const fallback = inputs.uOpaqueDepthTex!.value;
    expect(fallback).toBeInstanceOf(THREE.DataTexture);
    expect(inputs.uReflectionReady!.value).toBe(false);
    water.setSurfaceInputs(color, camera, clear);
    expect(inputs.uReflectionReady!.value).toBe(false);
    water.setOpaqueDepthTexture(depth);
    const second = water.createMaterial().uniforms;
    for (const key of ['uOpaqueDepthTex', 'uOpaqueColorTex', 'uReflectionStep', 'uRainIntensity']) {
      expect(second[key]).toBe(inputs[key]);
    }
    for (const key of ['uResolution', 'uTime', 'uSkyColor', 'uPointLightPos', 'uShadowMap']) {
      expect(second[key]).toBe(lighting.sharedUniforms[key]);
    }
    expect(second.uOpaqueColorTex!.value).toBe(color);
    expect(second.uReflectionReady!.value).toBe(true);
    water.setOpaqueDepthTexture(null);
    expect(second.uReflectionReady!.value).toBe(false);
    expect(second.uOpaqueDepthTex!.value).toBe(fallback);
    water.setOpaqueDepthTexture(depth);
    water.setSurfaceInputs(null, camera, clear);
    expect(second.uReflectionReady!.value).toBe(false);
    expect(second.uOpaqueColorTex!.value).toBe(fallback);
    water.setSurfaceInputs(color, camera, clear);
    const release = vi.fn();
    fallback.addEventListener('dispose', release);
    water.dispose();
    expect(release).toHaveBeenCalledOnce();
    expect(disposed).not.toHaveBeenCalled();
    expect(inputs.uOpaqueColorTex!.value).toBe(fallback);
    expect(inputs.uOpaqueDepthTex!.value).toBe(fallback);
    color.dispose();
    depth.dispose();
    lighting.dispose();
  });

  it('binds the detached opaque pair at the water draw across resize, rain, snow and clearing', () => {
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const rig = new CameraRig();
    const scene = new THREE.Scene();
    let target: THREE.WebGLRenderTarget | null = null;
    const draws: number[] = [];
    const renderer = {
      shadowMap: {},
      extensions: { has: () => false },
      getRenderTarget: () => target,
      getClearAlpha: () => 1,
      getClearColor: vi.fn(),
      initRenderTarget: vi.fn(),
      copyTextureToTexture: vi.fn(),
      setClearColor: vi.fn(),
      clearColor: vi.fn(),
      setRenderTarget(next: THREE.WebGLRenderTarget | null) {
        target = next;
      },
      render(_scene: THREE.Scene, camera: THREE.Camera) {
        if (camera !== rig.camera || !camera.layers.isEnabled(LAYER_WATER)) return;
        const { colorRT, compositeRT } = pipeline.targets;
        const u = water.material.uniforms;
        expect(target).toBe(compositeRT);
        expect(u.uOpaqueColorTex!.value).toBe(colorRT.texture);
        expect(u.uOpaqueDepthTex!.value).toBe(colorRT.depthTexture);
        expect(u.uOpaqueDepthTex!.value).not.toBe(compositeRT.depthTexture);
        expect(u.uResolution!.value.toArray()).toEqual([colorRT.width, colorRT.height]);
        draws.push(u.uRainIntensity!.value);
      },
    };
    const pipeline = new PixelPipeline(renderer as unknown as THREE.WebGLRenderer, { width: 1280, height: 720 });
    const original = pipeline.targets.colorRT;
    for (const [season, weather] of [
      ['spring', 'rainy'], ['winter', 'rainy'], ['summer', 'rainy'], ['summer', 'breezy'],
    ] as const) {
      lighting.update({ minuteOfDay: 720, season, weather, focusTarget: scene.position });
      pipeline.render(scene, rig, lighting, water);
      rig.setViewport(800, 600);
    }
    expect(pipeline.targets.colorRT).not.toBe(original);
    expect(draws).toEqual([1, 0, 1, 0]);
    water.dispose();
    pipeline.dispose();
    lighting.dispose();
  });

  it('projects a real reflected point to its source at every yaw and zoom', () => {
    const water = new WaterRenderer();
    const color = new THREE.Texture();
    const surface = new THREE.Vector3(0.3, -0.1, 0.6);
    const normal = new THREE.Vector3(0, 1, 0);
    for (const azimuthIndex of [0, 1, 2, 3]) {
      const rig = new CameraRig({ azimuthIndex });
      const camera = rig.camera;
      for (const zoom of [8, 15, 28]) {
        rig.setZoom(zoom, true);
        water.setSurfaceInputs(color, camera, clear);
        const step: THREE.Vector2 = water.material.uniforms.uReflectionStep!.value;
        const reflected = camera.getWorldDirection(new THREE.Vector3()).reflect(normal);
        const source = surface.clone().addScaledVector(reflected, 1.25 / reflected.y);
        const delta = source.project(camera).sub(surface.clone().project(camera)).multiplyScalar(0.5);
        expect(delta.x).toBeCloseTo(0);
        expect(delta.y).toBeCloseTo(1.25 * step.x);
        expect(delta.z * (camera.far - camera.near)).toBeCloseTo(1.25 * step.y);
      }
    }
    const flat = new CameraRig({ elevationDeg: 0 }).camera;
    water.setSurfaceInputs(color, flat, clear);
    expect(water.material.uniforms.uReflectionStep!.value.toArray()).toEqual([0, 0]);
    water.dispose();
    color.dispose();
  });

  it('keeps flow, reflectivity and rain finite and calms reflections in faster currents', () => {
    const water = new WaterRenderer();
    const pond = water.createMaterial({ flowDirection: [0.18, 0.14], flowSpeed: 0.28 });
    const pool = water.createMaterial({ flowDirection: [-0.15, 0.65], flowSpeed: 0.55 });
    const river = water.createMaterial({ flowDirection: [-0.2, 0.85], flowSpeed: 0.72 });
    const fountain = water.createMaterial({ flowDirection: [0, 0], flowSpeed: 0.45 });
    const fast = water.createMaterial({ flowDirection: [3, 4], flowSpeed: 10 });
    const invalid = water.createMaterial({ flowDirection: [NaN, Infinity], flowSpeed: -1 });
    expect(fountain.uniforms.uFlowDirection!.value.length()).toBe(0);
    expect(fountain.uniforms.uFlowSpeed!.value).toBe(0.45);
    expect(fast.uniforms.uFlowDirection!.value.length()).toBeCloseTo(1);
    expect(fast.uniforms.uFlowSpeed!.value).toBe(1);
    expect(invalid.uniforms.uFlowDirection!.value.length()).toBe(0);
    expect(invalid.uniforms.uFlowSpeed!.value).toBe(0);
    const strengths = [pond, pool, river, fast].map(mat => mat.uniforms.uReflectivity!.value);
    expect(strengths[0]).toBeLessThanOrEqual(0.5);
    expect(strengths[0]).toBeGreaterThan(strengths[1]);
    expect(strengths[1]).toBeGreaterThan(strengths[2]);
    expect(strengths[2]).toBeGreaterThan(strengths[3]);
    expect(strengths[3]).toBeGreaterThan(0);
    for (const [input, expected] of [[-1, 0], [0.4, 0.4], [2, 1], [NaN, 0]] as const) {
      water.setRainIntensity(input);
      expect(pond.uniforms.uRainIntensity!.value).toBe(expected);
    }
    water.dispose();
  });

  it('uses depth-rejected opaque color and world texels without writing over fishing depth', () => {
    const water = new WaterRenderer();
    const material = water.material;
    expect(material).toMatchObject({ transparent: true, depthTest: true, depthWrite: false });
    const shader = material.fragmentShader;
    expect(shader).toContain('floor(vWorldPos.xz * 16.0)');
    expect(shader).toContain('texture2D(uOpaqueColorTex,');
    expect(shader).toContain('texture2D(uOpaqueDepthTex,');
    expect(shader).toContain('uReflectionStep.y');
    expect(shader).toContain('uRainIntensity > 0.0');
    expect(shader).toContain('uSkyColor');
    expect(shader).toContain('viewMatrix');
    for (const match of shader.matchAll(/uniform \w+ (u\w+)/g)) {
      expect(material.uniforms[match[1]!], match[1]).toBeDefined();
    }
    water.dispose();
  });
});

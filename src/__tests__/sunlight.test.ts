import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PALETTE, sampleLightingState } from '../content/palette';
import { CameraRig } from '../render/CameraRig';
import { LightingController } from '../render/LightingController';
import { NormalIdMaterial } from '../render/NormalIdMaterial';
import { PixelPipeline } from '../render/PixelPipeline';
import { PixelToonMaterial, SAMPLE_PIXEL_SHARP_GLSL } from '../render/PixelToonMaterial';
import { TerrainSplatMaterial } from '../render/TerrainSplatMaterial';

const focusTarget = new THREE.Vector3(17.5, 0.45, 7.5);
const dawn = { minuteOfDay: 390, season: 'spring', weather: 'sunny', focusTarget } as const;

describe('valley lighting', () => {
  it('keeps light, tint and haze bounded across keyframes, midnight and seasonal changes', () => {
    const light = new LightingController();
    const u = light.sharedUniforms;
    for (const season of ['spring', 'summer', 'autumn', 'winter', 'spring'] as const) {
      for (const weather of ['sunny', 'breezy', 'rainy'] as const) {
        for (const minuteOfDay of [360, 540, 720, 1020, 1170, 1290, 1440]) {
          const before = sampleLightingState(minuteOfDay - 1, season, weather);
          const after = light.update({ minuteOfDay: minuteOfDay + 1, season, weather, focusTarget });
          expect(Math.abs(after.sunIntensity - before.sunIntensity)).toBeLessThan(0.01);
          expect(Math.abs(after.sunElevationDeg - before.sunElevationDeg)).toBeLessThan(0.05);
          expect(u.uSunDir.value.length()).toBeCloseTo(1);
          expect(u.uSunIntensity.value).within(0.1, 1.5);
          expect(u.uFogDensity.value).within(0.002, 0.025);
          expect(u.uMistMax.value).within(0.01, 0.35);
          expect(u.uLowMist.value).within(0, 0.085);
          expect(u.uGradeStrength.value).within(0.05, 0.32);
          expect(u.uContactStrength.value).within(0.1, 0.35);
          for (const color of [u.uAmbientColor, u.uShadowTint, u.uColorGradeTint, u.uFogColor]) {
            for (const channel of color.value.toArray()) {
              expect(channel).toBeGreaterThan(0);
              expect(channel).toBeLessThanOrEqual(1);
            }
          }
        }
      }
    }
    light.dispose();
  });

  it('separates pearl dawn, green daylight, long honey shadows and moonlit rain or snow', () => {
    const light = new LightingController();
    const u = light.sharedUniforms;
    light.update(dawn);
    expect(u.uSunColor.value.r).toBeGreaterThan(u.uSunColor.value.b);
    expect(u.uAmbientColor.value.b).toBeGreaterThan(u.uAmbientColor.value.r);
    expect(u.uLowMist.value).toBeGreaterThan(0.035);
    light.update({ ...dawn, minuteOfDay: 720 });
    const noonHeight = u.uSunDir.value.y;
    expect(u.uLowMist.value).toBe(0);
    expect(u.uShadowTint.value.b).toBeGreaterThan(u.uShadowTint.value.g);
    light.update({ ...dawn, minuteOfDay: 1020 });
    expect(u.uSunDir.value.y).toBeLessThan(noonHeight * 0.5);
    expect(u.uSunColor.value.g).toBeGreaterThan(0.6);
    expect(u.uShadowTint.value.r).toBeGreaterThan(u.uShadowTint.value.g);
    const storm = { ...dawn, minuteOfDay: 1320, weather: 'rainy' } as const;
    light.update(storm);
    expect(u.uAmbientColor.value.g * u.uAmbientIntensity.value).toBeGreaterThan(0.07);
    expect(u.uSunColor.value.b).toBeGreaterThan(u.uSunColor.value.r);
    const rain = u.uFogColor.value.clone();
    light.update({ ...storm, season: 'winter' });
    expect(u.uFogColor.value.b).toBeGreaterThan(rain.b);
    expect(u.uCloudShadowStrength.value).toBe(0);
    expect(u.uLanternEmissiveIntensity.value).toBeGreaterThan(1);
    light.dispose();
  });

  it('clears outdoor haze and grading inside, then restores them after leaving the cavern', () => {
    const light = new LightingController();
    const u = light.sharedUniforms;
    light.setPointLights([{ position: focusTarget, radius: 4, color: PALETTE.warmLantern }]);
    light.update(dawn);
    const morning = u.uSunDir.value.clone();
    const colors = new Set<number>();
    for (const cavernStratum of [undefined, 'amber_moss', 'cobalt_crystal', 'glimmer_heart'] as const) {
      light.update({ ...dawn, indoor: true, cavernStratum });
      expect(u.uLowMist.value).toBe(0);
      expect(u.uMistMax.value).toBe(0);
      expect(u.uFogDensity.value).toBe(0);
      expect(u.uGradeStrength.value).toBe(0);
      expect(u.uCloudShadowStrength.value).toBe(0);
      colors.add(u.uAmbientColor.value.getHex());
      if (cavernStratum) {
        const key = u.uSunDir.value.clone();
        light.update({ ...dawn, minuteOfDay: 720, weather: 'rainy', cavernStratum });
        expect(u.uSunDir.value).toEqual(key);
        expect(u.uPointLightColor.value[0]!.r).toBe(u.uLanternEmissiveIntensity.value);
      }
    }
    expect(colors.size).toBe(4);
    light.update(dawn);
    expect(u.uSunDir.value).toEqual(morning);
    expect(u.uLowMist.value).toBeGreaterThan(0);
    expect(u.uGradeStrength.value).toBeGreaterThan(0);
    light.dispose();
  });
});

describe('native lighting passes', () => {
  it('shares filtered cutouts, shadow scale and four-band lighting with terrain', () => {
    const light = new LightingController({ shadowMapSize: 1024, shadowFrustumSize: 40 });
    const sharedUniforms = light.sharedUniforms;
    const toon = new PixelToonMaterial({ sharedUniforms, texSize: [64, 96], occlusionCutout: true });
    const terrain = new TerrainSplatMaterial({
      sharedUniforms, terrainGridTexture: new THREE.DataTexture(), gridOrigin: [0, 0], gridSize: [4, 4],
    });
    const normal = new NormalIdMaterial({ sharedUniforms });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), toon);
    normal.syncFromObject(mesh);
    expect(normal.uniforms['uTexSize']!.value).toEqual(new THREE.Vector2(64, 96));
    expect(normal.fragmentShader).toContain(SAMPLE_PIXEL_SHARP_GLSL);
    expect(normal.fragmentShader).toContain('mask > bayer4x4(gl_FragCoord.xy)');
    expect(terrain.fragmentShader).toContain('resolveSplattedGroundColor(terrainPx, terrainSnappedPx)');
    const shadow = light.directionalLight.shadow.camera;
    expect(sharedUniforms.uShadowTexelDepth.value).toBeCloseTo(40 / 1024 / (shadow.far - shadow.near), 8);
    for (const material of [terrain, toon]) {
      const shader = material.fragmentShader;
      expect(material.uniforms['uShadowTexelDepth']).toBe(sharedUniforms.uShadowTexelDepth);
      expect(shader).toContain('mask > bayer4x4(gl_FragCoord.xy)');
      expect(shader).toContain('sampleDirectionalShadow(vShadowCoord, ndotl)');
      expect(shader).toContain('toonBands(ndotl');
      expect(shader).not.toContain('floor(dithered');
      expect(shader).toContain('uTime * uWindStrength');
      expect(shader).toContain('compressHighlights(');
      expect(shader.indexOf('if (albedo.a < uAlphaTest)')).toBeLessThan(shader.indexOf('toonBands(ndotl'));
    }
    mesh.geometry.dispose();
    normal.dispose();
    terrain.dispose();
    toon.dispose();
    light.dispose();
  });

  it('reconstructs world height and rejects coplanar slopes at different zooms and angles', () => {
    const light = new LightingController();
    light.update(dawn);
    let grade = new THREE.ShaderMaterial();
    const renderer = {
      extensions: { has: () => false },
      shadowMap: {},
      getClearColor() {}, setClearColor() {}, getClearAlpha() { return 1; },
      initRenderTarget() {}, getRenderTarget() { return null; }, setRenderTarget() {},
      copyTextureToTexture() {}, clearColor() {},
      render(scene: THREE.Scene) {
        const quad = scene.children[0] as THREE.Mesh | undefined;
        if (quad?.material instanceof THREE.ShaderMaterial && quad.material.uniforms['uNormalIdTex']) {
          grade = quad.material;
        }
      },
    } as unknown as THREE.WebGLRenderer;
    const pipeline = new PixelPipeline(renderer, { width: 1280, height: 720 });
    const scene = new THREE.Scene();
    for (const height of [8, 15, 28]) {
      const rig = new CameraRig({ worldHeight: height, distance: 30 + height, far: 120 + height });
      rig.snapToTarget(focusTarget.x, focusTarget.y, focusTarget.z);
      for (const angle of [45, 83, 135, 225, 315]) {
        rig.setAzimuthDeg(angle);
        pipeline.render(scene, rig, light);
        const u = grade.uniforms;
        expect(u['uColorDepthTex']!.value).toBe(pipeline.targets.colorRT.depthTexture);
        expect(u['uOutlineDepthTex']!.value).toBe(pipeline.targets.normalIdRT.depthTexture);
        expect(u['uFocus']!.value).toEqual(focusTarget);
        const scale = u['uWorldPerPixel']!.value;
        expect(scale).toBeCloseTo(height / 320);
        expect(u['uContactRadius']!.value).within(2 * scale, 0.3);
        const start = focusTarget.clone().project(rig.camera);
        for (const slope of [-0.55, 0, 0.65]) {
          const end = focusTarget.clone().add(new THREE.Vector3(0.1, slope * 0.1, 0)).project(rig.camera);
          const world = end.clone().applyMatrix4(u['uClipToWorld']!.value);
          expect(world.y).toBeCloseTo(focusTarget.y + slope * 0.1);
          const delta = end.sub(start).multiplyScalar(0.5);
          delta.multiply(new THREE.Vector3(rig.bufferWidth * scale, rig.bufferHeight * scale, rig.camera.near - rig.camera.far));
          const normal = new THREE.Vector3(-slope, 1, 0).transformDirection(rig.camera.matrixWorldInverse);
          expect(delta.dot(normal)).toBeCloseTo(0, 6);
        }
      }
    }
    expect(grade.fragmentShader).toContain('dot(normC, delta)');
    expect(grade.fragmentShader).toContain('dot(normN, -delta)');
    expect(grade.fragmentShader).toContain('texture2D(uColorDepthTex, nUv)');
    expect(grade.fragmentShader).toContain('worldPos.y');
    pipeline.dispose();
    light.dispose();
  });
});

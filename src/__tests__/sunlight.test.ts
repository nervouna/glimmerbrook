import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PALETTE, sampleLightingState } from '../content/palette';
import { CameraRig } from '../render/CameraRig';
import { LightingController, MAX_POINT_LIGHTS } from '../render/LightingController';
import { MEADOW_SIZE } from '../render/MeadowPaint';
import { NormalIdMaterial } from '../render/NormalIdMaterial';
import { PixelPipeline } from '../render/PixelPipeline';
import { getMeadowTexture, PixelTextures } from '../render/PixelTextures';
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

  it('keeps one warm lamp over the moving farmer in every stratum and releases it on exit', () => {
    const light = new LightingController();
    const u = light.sharedUniforms;
    const center = new THREE.Vector3(9.5, 0.45, 9.5);
    const night = { ...dawn, minuteOfDay: 1320, focusTarget: center };
    for (const cavernStratum of ['amber_moss', 'cobalt_crystal', 'glimmer_heart'] as const) {
      light.update({ ...night, cavernStratum });
      expect(u.uPointLightCount.value).toBe(1);
      const position = u.uPointLightPos.value[0]!;
      const color = u.uPointLightColor.value[0]!;
      expect(position.x).toBe(center.x);
      expect(position.z).toBe(center.z);
      expect(position.y).within(1.3, 1.9);
      expect(color.r).toBeGreaterThan(color.g);
      expect(color.g).toBeGreaterThan(color.b);
      expect(color.g).toBeGreaterThan(1);
      expect(u.uPointLightRadius.value[0]).within(3.5, 5);
      const ambient = u.uAmbientColor.value.clone();
      const intensity = u.uAmbientIntensity.value;
      const moved = new THREE.Vector3(5.75, 0.95, 12.25);
      const offset = position.y - center.y;
      const glow = color.clone();
      light.update({ ...night, cavernStratum, focusTarget: moved });
      expect(u.uPointLightCount.value).toBe(1);
      expect(position).toEqual(new THREE.Vector3(moved.x, moved.y + offset, moved.z));
      expect(color).toEqual(glow);
      expect(u.uAmbientColor.value).toEqual(ambient);
      expect(u.uAmbientIntensity.value).toBe(intensity);
      light.update(night);
      expect(light.getPooledPointLights()).toHaveLength(0);
      expect(u.uPointLightCount.value).toBe(0);
      expect(u.uPointLightRadius.value[0]).toBe(0);
      expect(color.getHex()).toBe(0);
    }
    light.dispose();
  });

  it('reserves a cavern lamp even when eight closer lights compete and restores the original pool', () => {
    const light = new LightingController();
    const pillars = Array.from({ length: MAX_POINT_LIGHTS }, (_, i) => ({
      id: `pillar_${i}`,
      position: new THREE.Vector3(focusTarget.x + i * 0.05, focusTarget.y, focusTarget.z),
      radius: 8.5,
      color: PALETTE.warmLantern,
      emissiveScaled: false,
    }));
    light.setPointLights(pillars);
    const u = light.sharedUniforms;
    for (const cavernStratum of ['amber_moss', 'cobalt_crystal', 'glimmer_heart'] as const) {
      light.update({ ...dawn, cavernStratum });
      expect(u.uPointLightCount.value).toBe(MAX_POINT_LIGHTS);
      const selected = light.getPooledPointLights();
      expect(selected).toHaveLength(MAX_POINT_LIGHTS);
      const nearest = pillars.slice(0, -1).map((pillar) => pillar.id);
      expect(selected.slice(0, -1).map((source) => source.id)).toEqual(nearest);
      expect(selected.at(-1)!.id).toBe('cavern_player_lamp');
      expect(u.uPointLightRadius.value.at(-1)).toBeLessThan(5);
    }
    light.update({ ...dawn, indoor: true });
    const restored = light.getPooledPointLights().map((source) => source.id);
    expect(restored).toEqual(pillars.map((pillar) => pillar.id));
    expect(u.uPointLightRadius.value).toEqual(pillars.map((pillar) => pillar.radius));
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
    expect(terrain.uniforms.uMeadow!.value).toBeNull();
    expect(terrain.uniforms.uHasMeadow!.value).toBe(0);
    const textures = new PixelTextures();
    const { terrainAtlas } = textures.getSeasonBundle('spring');
    terrain.setMap(terrainAtlas);
    const meadow = getMeadowTexture(terrainAtlas);
    expect(meadow).toBeInstanceOf(THREE.DataTexture);
    expect(terrain.uniforms.uMeadow!.value).toBe(meadow);
    expect(terrain.uniforms.uHasMeadow!.value).toBe(1);
    expect(terrain.fragmentShader).toContain('uniform sampler2D uMeadow;');
    expect(terrain.fragmentShader).toContain('uniform float uHasMeadow;');
    expect(terrain.fragmentShader).toContain(
      `vec4 meadow = texture2D(uMeadow, terrainSnappedPx / ${MEADOW_SIZE.toFixed(1)}) * uHasMeadow;`,
    );
    const splat = 'resolveSplattedGroundColor(terrainPx, terrainSnappedPx, meadow)';
    expect(terrain.fragmentShader).toContain(`vec3 splatRgb = ${splat};`);
    expect(terrain.fragmentShader).toContain(`mode2Rgb = ${splat};`);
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
    textures.dispose();
    toon.dispose();
    light.dispose();
  });

  function createGradeFixture() {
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
    return { pipeline, scene, getGrade: () => grade };
  }

  it('inks one object pixel against clear sky and excludes cutouts from sky and contact', () => {
    const light = new LightingController();
    const { pipeline, scene, getGrade } = createGradeFixture();
    pipeline.render(scene, new CameraRig(), light);
    const shader = getGrade().fragmentShader;
    const center = shader.indexOf('idC > 0.5 && abs(colorDepth - depthC)');
    const empty = shader.indexOf('if (idN < 0.5)');
    const stop = shader.indexOf('break;', empty);
    const contact = shader.indexOf('contact += contactShade');
    expect(center).toBeGreaterThan(0);
    expect(empty).toBeGreaterThan(center);
    expect(stop).toBeGreaterThan(empty);
    expect(contact).toBeGreaterThan(stop);
    const edge = shader.slice(empty, stop);
    expect(edge).toContain('radius == 1');
    expect(edge).toContain('opaqueDepth == 1.0');
    expect(edge).toContain('depthN == 1.0');
    expect(edge).toContain('nidN.r == 0.0');
    expect(edge).toContain('isSilhouetteEdge = true');
    expect(edge).toContain('if (radius == 1 && clearSky) isSilhouetteEdge = true');
    expect(shader).toContain('mix(outColor, uOutlineInkColor');
    const normal = new NormalIdMaterial();
    expect(normal.depthFunc).toBe(THREE.LessEqualDepth);
    expect(normal.fragmentShader).toContain('gl_FragDepth = gl_FragCoord.z');
    expect(normal.fragmentShader).toContain('gl_FragDepth = 1.0');
    expect(normal.fragmentShader).toContain('gl_FragColor = vec4(1.0, 0.0, 0.0, 0.0)');
    expect(normal.fragmentShader).toContain('samplePixelSharp(uMap, vUv, uTexSize).a < uAlphaTest');
    expect(normal.fragmentShader.match(/markCutoutAtFarPlane\(\);\s*return;/g)).toHaveLength(2);
    normal.dispose();
    pipeline.dispose();
    light.dispose();
  });

  it('reconstructs world height and rejects coplanar slopes at different zooms and angles', () => {
    const light = new LightingController();
    light.update(dawn);
    const { pipeline, scene, getGrade } = createGradeFixture();
    for (const height of [8, 15, 28]) {
      const rig = new CameraRig({ worldHeight: height, distance: 30 + height, far: 120 + height });
      rig.snapToTarget(focusTarget.x, focusTarget.y, focusTarget.z);
      for (const angle of [45, 83, 135, 225, 315]) {
        rig.setAzimuthDeg(angle);
        pipeline.render(scene, rig, light);
        const u = getGrade().uniforms;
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
    const grade = getGrade();
    expect(grade.fragmentShader).toContain('dot(normC, delta)');
    expect(grade.fragmentShader).toContain('dot(normN, -delta)');
    expect(grade.fragmentShader).toContain('texture2D(uColorDepthTex, nUv)');
    expect(grade.fragmentShader).toContain('worldPos.y');
    pipeline.dispose();
    light.dispose();
  });
});

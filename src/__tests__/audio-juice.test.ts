import { GardenPlayer } from '../audio/GardenPlayer';
import { MusicSequencer } from '../audio/MusicSequencer';
import { NPC_IDS, type NpcId } from '../content/npcs';
import { DUSK_DUET } from '../content/gardenScore';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { AudioEngine, type ReverbPreset, generateStereoReverbIR } from '../audio/AudioEngine';
import {
  FoleySynth,
  PENTATONIC_PICKUP_FREQS,
  computeHumanizedPitch,
  resolveFootstepSurface,
} from '../audio/FoleySynth';
import { PORCH_HEIGHT } from '../game/collision';
import { CROP_LIST } from '../content/crops';
import { PALETTE } from '../content/palette';
import { CharacterRig } from '../render/CharacterRig';
import {
  CropBatchRenderer,
  buildCropGeometry,
  buildWitheredCropGeometry,
} from '../render/CropMeshes';
import { JuiceFX } from '../render/JuiceFX';
import { LightingController } from '../render/LightingController';
import { buildFarmhouseScene, buildHomesteadScene } from '../render/MeshFactory';
import { LAYER_EMISSIVE, LAYER_OPAQUE, LAYER_OUTLINE } from '../render/layers';
import {
  PixelTextures,
  SLOT_GUTTER_PX,
  SLOT_INNER_SIZE,
  SLOT_STRIDE_PX,
  TERRAIN_ATLAS_SPEC,
  TERRAIN_SLOTS,
} from '../render/PixelTextures';
import { WaterRenderer } from '../render/WaterRenderer';
import type { SimEvent } from '../sim/events';
import { createInitialWorldState, getTile } from '../sim/grid';
import type { TileGround } from '../sim/state';

function createMockAudioContext() {
  const createAudioParam = (initial = 1) => ({
    value: initial,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  });

  const makeNode = (extra: Record<string, unknown> = {}) => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
    ...extra,
  });

  const createdOscillators: Array<ReturnType<typeof makeNode>> = [];
  const createdFilters: Array<ReturnType<typeof makeNode>> = [];
  const createdGains: Array<ReturnType<typeof makeNode>> = [];
  const createdSources: Array<ReturnType<typeof makeNode>> = [];
  let convolverNode: ReturnType<typeof makeNode> | null = null;
  let compressorNode: ReturnType<typeof makeNode> | null = null;

  const ctx = {
    state: 'suspended' as 'suspended' | 'running' | 'closed',
    sampleRate: 44100,
    currentTime: 1.5,
    destination: makeNode(),
    resume: vi.fn(async () => {
      ctx.state = 'running';
    }),
    close: vi.fn(async () => {
      ctx.state = 'closed';
    }),
    createGain: vi.fn(() => {
      const node = makeNode({ gain: createAudioParam(1) });
      createdGains.push(node);
      return node;
    }),
    createDynamicsCompressor: vi.fn(() => {
      const node = makeNode({
        threshold: createAudioParam(-14),
        knee: createAudioParam(12),
        ratio: createAudioParam(6),
        attack: createAudioParam(0.003),
        release: createAudioParam(0.16),
      });
      compressorNode = node;
      return node;
    }),
    createConvolver: vi.fn(() => {
      const node = makeNode({ buffer: null as AudioBuffer | null, normalize: true });
      convolverNode = node;
      return node;
    }),
    createBiquadFilter: vi.fn(() => {
      const node = makeNode({
        type: 'lowpass' as BiquadFilterType,
        frequency: createAudioParam(1000),
        Q: createAudioParam(1),
      });
      createdFilters.push(node);
      return node;
    }),
    createOscillator: vi.fn(() => {
      const node = makeNode({
        type: 'sine' as OscillatorType,
        frequency: createAudioParam(440),
        start: vi.fn(),
        stop: vi.fn(),
      });
      createdOscillators.push(node);
      return node;
    }),
    createBufferSource: vi.fn(() => {
      const node = makeNode({
        buffer: null as AudioBuffer | null,
        loop: false,
        playbackRate: createAudioParam(1),
        start: vi.fn(),
        stop: vi.fn(),
      });
      createdSources.push(node);
      return node;
    }),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => {
      const channelData = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: (ch: number) => channelData[ch]!,
      } as unknown as AudioBuffer;
    }),
  };

  return {
    ctx,
    createdOscillators,
    createdFilters,
    createdGains,
    createdSources,
    getConvolver: () => convolverNode,
    getCompressor: () => compressorNode,
  };
}

describe('AudioEngine & stereo reverb IR', () => {
  it('gracefully no-ops in headless Node without AudioContext while clamping volumes and mute state', () => {
    const engine = new AudioEngine({ contextFactory: () => null });
    expect(engine.getContext()).toBeNull();
    expect(engine.hasStereoReverbIR()).toBe(false);

    engine.setMasterVolume(1.8);
    expect(engine.getMasterVolume()).toBe(1);
    engine.setMasterVolume(-0.4);
    expect(engine.getMasterVolume()).toBe(0);

    engine.setMusicVolume(0.65);
    engine.setSfxVolume(-2);
    expect(engine.getMusicVolume()).toBeCloseTo(0.65, 5);
    expect(engine.getSfxVolume()).toBe(0);

    expect(engine.isMuted()).toBe(false);
    engine.setMuted(true);
    expect(engine.isMuted()).toBe(true);
    expect(engine.toggleMute()).toBe(false);

    engine.dispose();
  });

  it('generates a smooth stereo convolution reverb IR with warm decaying stereo channels', () => {
    const ir = generateStereoReverbIR(44100, 1.15, 4.2);
    expect(ir.length).toBe(Math.round(44100 * 1.15));
    expect(ir.left).toHaveLength(ir.length);
    expect(ir.right).toHaveLength(ir.length);

    let earlyEnergy = 0;
    let tailEnergy = 0;
    let diffSum = 0;
    for (let i = 0; i < ir.length; i += 1) {
      const l = ir.left[i]!;
      const r = ir.right[i]!;
      expect(Number.isFinite(l)).toBe(true);
      expect(Number.isFinite(r)).toBe(true);
      diffSum += Math.abs(l - r);
      if (i >= 441 && i < 8820) {
        earlyEnergy += l * l + r * r;
      }
      if (i >= ir.length - 4410) {
        tailEnergy += l * l + r * r;
      }
    }

    expect(earlyEnergy).toBeGreaterThan(0);
    expect(tailEnergy).toBeLessThan(earlyEnergy * 0.15);
    expect(diffSum).toBeGreaterThan(1);
  });

  it('constructs Master -> Limiter -> Destination, separate music/sfx buses, and stereo convolver send', async () => {
    const mock = createMockAudioContext();
    const engine = new AudioEngine({
      contextFactory: () => mock.ctx as unknown as AudioContext,
    });

    const unlocked = await engine.unlock();
    expect(unlocked).toBe(true);
    expect(mock.ctx.resume).toHaveBeenCalledTimes(1);
    expect(mock.getCompressor()).not.toBeNull();
    expect(mock.getConvolver()).not.toBeNull();
    expect(engine.hasStereoReverbIR()).toBe(true);

    engine.setMasterVolume(0.8);
    engine.setMusicVolume(0.5);
    engine.setSfxVolume(0.9);
    engine.setMuted(true);
    expect(engine.isMuted()).toBe(true);

    engine.dispose();
    expect(mock.ctx.close).toHaveBeenCalledTimes(1);
  });

  it('produces distinct finite non-clipping stereo IRs for pastoral, cavern, and hearth presets', () => {
    const presets: ReverbPreset[] = ['pastoral', 'cavern', 'hearth'];
    const irs = presets.map((preset) => generateStereoReverbIR(44100, undefined, undefined, preset));

    expect(irs[0]!.length).toBe(Math.round(44100 * 1.15));
    expect(irs[1]!.length).toBe(Math.round(44100 * 2.1));
    expect(irs[2]!.length).toBe(Math.round(44100 * 0.72));

    for (const ir of irs) {
      let allFinite = true;
      let maxAbs = 0;
      for (let i = 0; i < ir.length; i += 1) {
        const l = ir.left[i]!;
        const r = ir.right[i]!;
        if (!Number.isFinite(l) || !Number.isFinite(r)) {
          allFinite = false;
        }
        maxAbs = Math.max(maxAbs, Math.abs(l), Math.abs(r));
      }
      expect(allFinite).toBe(true);
      expect(maxAbs).toBeLessThanOrEqual(1);
      expect(maxAbs).toBeGreaterThan(0.05);
    }

    const tailEnergy = (ir: ReturnType<typeof generateStereoReverbIR>, startSec: number) => {
      const startIdx = Math.min(ir.length, Math.round(startSec * ir.sampleRate));
      let sum = 0;
      for (let i = startIdx; i < ir.length; i += 1) {
        sum += ir.left[i]! * ir.left[i]! + ir.right[i]! * ir.right[i]!;
      }
      return sum;
    };
    expect(tailEnergy(irs[1]!, 0.65)).toBeGreaterThan(tailEnergy(irs[0]!, 0.65));
    expect(tailEnergy(irs[0]!, 0.4)).toBeGreaterThan(tailEnergy(irs[2]!, 0.4));
  });

  it('builds 3-stage acoustic mastering chain, switches reverb presets, and falls back without createBiquadFilter', async () => {
    const mock = createMockAudioContext();
    const engine = new AudioEngine({
      contextFactory: () => mock.ctx as unknown as AudioContext,
    });

    expect(engine.getReverbPreset()).toBe('pastoral');
    expect(engine.getMasteringState().initialized).toBe(false);

    await engine.unlock();
    const state = engine.getMasteringState();
    expect(state.initialized).toBe(true);
    expect(state.eqEnabled).toBe(true);
    expect(state.lowShelfHz).toBe(120);
    expect(state.lowShelfGainDb).toBeCloseTo(1.8, 2);
    expect(state.highShelfHz).toBe(8500);
    expect(state.highShelfGainDb).toBeCloseTo(-1.5, 2);
    expect(state.compressorThresholdDb).toBe(-14);
    expect(state.compressorKneeDb).toBe(12);
    expect(state.compressorRatio).toBe(3);
    expect(state.compressorAttackSec).toBeCloseTo(0.008, 4);
    expect(state.compressorReleaseSec).toBeCloseTo(0.18, 3);
    expect(state.ceilingGain).toBeLessThanOrEqual(0.94);
    expect(state.ceilingGain).toBeGreaterThan(0.8);

    engine.setReverbPreset('cavern');
    expect(engine.getReverbPreset()).toBe('cavern');
    expect(engine.getMasteringState().sfxReverbWet).toBeGreaterThan(0.2);

    engine.setReverbPreset('hearth');
    expect(engine.getReverbPreset()).toBe('hearth');
    expect(engine.getMasteringState().sfxReverbWet).toBeLessThan(0.2);

    engine.dispose();

    const noFilterMock = createMockAudioContext();
    const noFilterCtx = { ...noFilterMock.ctx } as Record<string, unknown>;
    delete noFilterCtx.createBiquadFilter;
    const fallbackEngine = new AudioEngine({
      contextFactory: () => noFilterCtx as unknown as AudioContext,
    });
    expect(await fallbackEngine.unlock()).toBe(true);
    expect(fallbackEngine.getMasteringState().initialized).toBe(true);
    expect(fallbackEngine.getMasteringState().eqEnabled).toBe(false);
    fallbackEngine.setReverbPreset('cavern');
    expect(fallbackEngine.getReverbPreset()).toBe('cavern');
    fallbackEngine.dispose();
  });
});

describe('FoleySynth surface footsteps, rising pickup ladder, and SimEvent dispatch', () => {
  it('maps ground tiles and winter snow accurately to footstep surfaces', () => {
    const grounds: TileGround[] = ['grass', 'dirt', 'stone', 'wood', 'bridge'];
    expect(grounds.map((g) => resolveFootstepSurface(g, false))).toEqual([
      'grass',
      'dirt',
      'stone',
      'wood',
      'wood',
    ]);
    expect(resolveFootstepSurface('grass', true)).toBe('snow');
    expect(resolveFootstepSurface('dirt', true)).toBe('snow');
    expect(resolveFootstepSurface('wood', true)).toBe('wood');
    expect(resolveFootstepSurface('stone', true)).toBe('stone');
  });

  it('steps upward along C5-D5-E5-G5-A5-C6 on rapid pickups and resets after combo timeout', () => {
    const mock = createMockAudioContext();
    const engine = new AudioEngine({
      contextFactory: () => mock.ctx as unknown as AudioContext,
    });
    const foley = new FoleySynth(engine);

    const playedPitches: number[] = [];
    for (let i = 0; i < PENTATONIC_PICKUP_FREQS.length; i += 1) {
      playedPitches.push(foley.playPickupChime(10 + i * 0.15));
    }
    expect(playedPitches).toEqual([...PENTATONIC_PICKUP_FREQS]);
    expect(foley.getPickupComboIndex()).toBe(PENTATONIC_PICKUP_FREQS.length - 1);

    const resetPitch = foley.playPickupChime(15.0);
    expect(resetPitch).toBe(PENTATONIC_PICKUP_FREQS[0]);
    expect(foley.getPickupComboIndex()).toBe(0);

    engine.dispose();
  });

  it('synthesizes layered Foley across all farming/chopping/mining/economy SimEvents without errors', () => {
    const mock = createMockAudioContext();
    const engine = new AudioEngine({
      contextFactory: () => mock.ctx as unknown as AudioContext,
    });
    void engine.unlock();
    const foley = new FoleySynth(engine);

    const events: SimEvent[] = [
      { type: 'PLAYER_STEPPED', zone: 'homestead', x: 17, y: 7, ground: 'dirt' },
      { type: 'TILE_TILLED', zone: 'homestead', x: 16, y: 15 },
      { type: 'CROP_WATERED', zone: 'homestead', x: 16, y: 15 },
      { type: 'TREE_HIT', zone: 'homestead', x: 10, y: 10, remainingHp: 2 },
      { type: 'TREE_FELL', zone: 'homestead', x: 10, y: 10, kind: 'tree' },
      { type: 'ROCK_MINED', zone: 'homestead', x: 12, y: 12, kind: 'copper_ore' },
      { type: 'WEED_CLEARED', zone: 'homestead', x: 13, y: 13 },
      { type: 'ITEM_DROPPED', zone: 'homestead', x: 16, y: 15, itemId: 'turnip', count: 1, quality: 1 },
      { type: 'PLAYER_ATE', itemId: 'turnip', staminaRestored: 15, stamina: 95 },
      { type: 'ZONE_CHANGED', fromZone: 'homestead', toZone: 'farmhouse', x: 5, y: 8 },
      { type: 'DAY_ENDED', totalDay: 1, goldEarned: 250 },
    ];

    foley.handleSimEvents(events);
    foley.playUiClick();
    foley.playDoorCreak();

    expect(mock.createdOscillators.length).toBeGreaterThan(10);
    expect(mock.createdSources.length).toBeGreaterThan(5);
    expect(foley.getLastPlayedSound()).toBe('door_creak');

    engine.dispose();
  });

  it('bounds computeHumanizedPitch strictly within ±4% and synthesizes crystal chime & mastery bell cues', async () => {
    const baseFreq = 440;
    const seen = new Set<number>();
    for (let seq = 0; seq < 64; seq += 1) {
      const pitch = computeHumanizedPitch(baseFreq, seq);
      expect(pitch).toBeGreaterThanOrEqual(baseFreq * 0.96);
      expect(pitch).toBeLessThanOrEqual(baseFreq * 1.04);
      expect(pitch).toBe(computeHumanizedPitch(baseFreq, seq));
      seen.add(pitch);
    }
    expect(seen.size).toBeGreaterThan(10);

    const mock = createMockAudioContext();
    const engine = new AudioEngine({
      contextFactory: () => mock.ctx as unknown as AudioContext,
    });
    await engine.unlock();
    const foley = new FoleySynth(engine);

    foley.playCrystalChime();
    expect(foley.getLastPlayedSound()).toBe('crystal_chime');
    foley.playMasteryBell();
    expect(foley.getLastPlayedSound()).toBe('mastery_bell');

    const oscBefore = mock.createdOscillators.length;
    foley.handleSimEvents([
      { type: 'CAVERN_LADDER_FOUND', floor: 3, x: 5, y: 5 },
      { type: 'GEODE_CRACKED', rewardItemId: 'glimmer_crystal', count: 1 },
    ]);
    expect(mock.createdOscillators.length).toBeGreaterThan(oscBefore);
    expect(foley.getLastPlayedSound()).toBe('crystal_chime');

    engine.dispose();
  });
});

describe('CropMeshes 14-crop 3D geometry, tilled soil atlas, farmhouse interior & JuiceFX', () => {
  it('builds valid non-empty pixel-aligned 3D geometries for all 14 crops across every growth stage + withered', () => {
    expect(CROP_LIST).toHaveLength(14);
    for (const crop of CROP_LIST) {
      for (let stage = 0; stage < crop.stages; stage += 1) {
        const geom = buildCropGeometry(crop.id, stage);
        const pos = geom.getAttribute('position');
        const col = geom.getAttribute('color');
        const wind = geom.getAttribute('aWindWeight');
        expect(pos, `${crop.id} stage ${stage} missing position`).toBeDefined();
        expect(pos.count, `${crop.id} stage ${stage} empty`).toBeGreaterThan(12);
        expect(col?.count).toBe(pos.count);
        expect(wind?.count).toBe(pos.count);
        geom.dispose();
      }
    }

    const withered = buildWitheredCropGeometry();
    expect(withered.getAttribute('position').count).toBeGreaterThan(12);
    withered.dispose();
  });

  it('paints distinct dry (#8c5d3c) vs wet (#4f3222) tilled soil slots and batches planted crops cleanly', () => {
    const textures = new PixelTextures();
    const spring = textures.getSeasonBundle('spring');
    expect(TERRAIN_SLOTS.tilledDry).toBeDefined();
    expect(TERRAIN_SLOTS.tilledWet).toBeDefined();
    expect(TERRAIN_ATLAS_SPEC.cols).toBeGreaterThanOrEqual(5);

    const data = (spring.terrainAtlas.image as { data: Uint8Array }).data;
    const avgLuma = (slot: { col: number; row: number }) => {
      const ox = slot.col * SLOT_STRIDE_PX + SLOT_GUTTER_PX;
      const oy = slot.row * SLOT_STRIDE_PX + SLOT_GUTTER_PX;
      let sum = 0;
      for (let y = 0; y < SLOT_INNER_SIZE; y += 1) {
        for (let x = 0; x < SLOT_INNER_SIZE; x += 1) {
          const idx = ((oy + y) * TERRAIN_ATLAS_SPEC.width + (ox + x)) * 4;
          sum += (data[idx] ?? 0) + (data[idx + 1] ?? 0) + (data[idx + 2] ?? 0);
        }
      }
      return sum / (SLOT_INNER_SIZE * SLOT_INNER_SIZE * 3);
    };
    expect(avgLuma(TERRAIN_SLOTS.tilledDry)).toBeGreaterThan(avgLuma(TERRAIN_SLOTS.tilledWet) + 25);

    const lighting = new LightingController();
    const cropRenderer = new CropBatchRenderer(lighting.sharedUniforms, spring);
    const world = createInitialWorldState(1024);
    const zone = world.zones.homestead;

    cropRenderer.syncFromZone(zone);
    expect(cropRenderer.getActiveDrawBucketCount()).toBe(0);

    for (let i = 0; i < CROP_LIST.length; i += 1) {
      const crop = CROP_LIST[i]!;
      const tx = 10 + (i % 7);
      const ty = 12 + Math.floor(i / 7);
      const tile = getTile(zone, tx, ty)!;
      delete tile.obstacle;
      delete tile.placeable;
      tile.ground = 'grass';
      tile.tilled = true;
      tile.watered = i % 2 === 0;
      tile.crop = {
        id: crop.id,
        growthDays: crop.daysToGrow,
        harvestable: true,
        regrowCountdown: 0,
      };
    }

    cropRenderer.syncFromZone(zone);
    // 1 dry tilled + 1 wet tilled + 3 merged crop meshes (small, largeRipe, emissive) + 1 ripe sparkle = 6
    const visibleMeshesRipe = cropRenderer.group.children.filter(
      (c): c is THREE.Mesh => c instanceof THREE.Mesh && c.visible,
    );
    expect(visibleMeshesRipe.length).toBeLessThanOrEqual(6);
    expect(cropRenderer.getActiveDrawBucketCount()).toBeLessThanOrEqual(6);

    // Add multi-stage immature crops + withered crop simultaneously; visible meshes remain <= 6
    for (let i = 0; i < CROP_LIST.length; i += 1) {
      const crop = CROP_LIST[i]!;
      const tx = 10 + (i % 7);
      const ty = 15 + Math.floor(i / 7);
      const tile = getTile(zone, tx, ty)!;
      delete tile.obstacle;
      delete tile.placeable;
      tile.ground = 'grass';
      tile.tilled = true;
      tile.watered = i % 2 === 1;
      tile.crop = {
        id: crop.id,
        growthDays: i % Math.max(1, crop.daysToGrow),
        harvestable: false,
        regrowCountdown: 0,
        withered: i === CROP_LIST.length - 1,
      };
    }
    cropRenderer.syncFromZone(zone);
    const visibleMeshesMultiStage = cropRenderer.group.children.filter(
      (c): c is THREE.Mesh => c instanceof THREE.Mesh && c.visible,
    );
    expect(visibleMeshesMultiStage.length).toBeLessThanOrEqual(6);
    expect(cropRenderer.getActiveDrawBucketCount()).toBeLessThanOrEqual(6);

    const outlinedCropMesh = visibleMeshesMultiStage.find((m) => m.layers.isEnabled(LAYER_OUTLINE));
    expect(outlinedCropMesh).toBeDefined();
    expect(outlinedCropMesh!.castShadow).toBe(true);

    const emissiveCropMesh = visibleMeshesMultiStage.find(
      (m) => m.layers.isEnabled(LAYER_OPAQUE) && m.layers.isEnabled(LAYER_EMISSIVE),
    );
    expect(emissiveCropMesh).toBeDefined();
    expect(emissiveCropMesh!.castShadow).toBe(false);

    cropRenderer.triggerWaterBounce(10, 12);
    cropRenderer.update(0.05, 0.5);
    expect(
      cropRenderer.group.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh && c.visible)
        .length,
    ).toBeLessThanOrEqual(6);
    cropRenderer.update(0.5, 1.0);

    cropRenderer.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('builds 12x10 farmhouse interior with #1b1620 indoor lighting, hearth fire, and stage-reactive trophies', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const fh = buildFarmhouseScene(
      world.zones.farmhouse!,
      textures.getSeasonBundle('spring'),
      lighting.sharedUniforms,
      0,
    );

    expect(fh.pointLights.length).toBeGreaterThanOrEqual(2);
    expect(fh.pointLights.some((l) => l.color === PALETTE.hearthOrange)).toBe(true);
    expect(fh.getVisibleTrophyCount()).toBe(0);

    fh.setRestorationStage(4);
    expect(fh.getVisibleTrophyCount()).toBe(4);

    // Verify plinth top is strictly below PORCH_HEIGHT (no floor Z-fighting)
    const plinthColor = new THREE.Color('#342938');
    const fireboxColor = new THREE.Color('#221a24');
    let plinthMaxY = -Infinity;
    let fireboxMaxZ = -Infinity;
    let flameMesh: THREE.Mesh | null = null;

    fh.group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const pos = obj.geometry.getAttribute('position');
      const col = obj.geometry.getAttribute('color');
      if (pos && col) {
        for (let i = 0; i < pos.count; i += 1) {
          const r = col.getX(i);
          const g = col.getY(i);
          const b = col.getZ(i);
          if (
            Math.abs(r - plinthColor.r) < 0.01 &&
            Math.abs(g - plinthColor.g) < 0.01 &&
            Math.abs(b - plinthColor.b) < 0.01
          ) {
            plinthMaxY = Math.max(plinthMaxY, pos.getY(i));
          }
          if (
            Math.abs(r - fireboxColor.r) < 0.01 &&
            Math.abs(g - fireboxColor.g) < 0.01 &&
            Math.abs(b - fireboxColor.b) < 0.01
          ) {
            fireboxMaxZ = Math.max(fireboxMaxZ, pos.getZ(i));
          }
        }
      }
      if (
        obj.layers.isEnabled(LAYER_OPAQUE) &&
        obj.layers.isEnabled(LAYER_EMISSIVE) &&
        Math.abs(obj.position.x - 7.0) < 0.01
      ) {
        flameMesh = obj;
      }
    });

    expect(plinthMaxY).toBeGreaterThan(-Infinity);
    expect(plinthMaxY).toBeLessThan(PORCH_HEIGHT);
    expect(fireboxMaxZ).toBeGreaterThan(-Infinity);
    expect(flameMesh).not.toBeNull();
    expect(flameMesh!.position.z).toBeGreaterThan(fireboxMaxZ);

    lighting.update({
      minuteOfDay: 720,
      season: 'spring',
      weather: 'sunny',
      focusTarget: new THREE.Vector3(6, 0, 5),
      indoor: true,
    });
    expect(lighting.sharedUniforms.uSkyColor.value.getHexString()).toBe('1b1620');
    expect(lighting.sharedUniforms.uMistMax.value).toBe(0);
    expect(lighting.sharedUniforms.uCloudShadowStrength.value).toBe(0);

    fh.update(0.1, 1.2, lighting.currentLighting);
    fh.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('supports articulated CharacterRig tool swings for all 6 tools and dynamic Homestead obstacle sync', () => {
    const world = createInitialWorldState(1024);
    const textures = new PixelTextures();
    const lighting = new LightingController();
    const water = new WaterRenderer({ sharedUniforms: lighting.sharedUniforms });
    const built = buildHomesteadScene(
      world.zones.homestead,
      textures.getSeasonBundle('spring'),
      lighting.sharedUniforms,
      water,
    );

    const clutterNames = [
      'clutter_grass',
      'clutter_flower',
      'clutter_weed',
      'clutter_twig',
      'clutter_reed',
      'clutter_lily',
      'clutter_shore_stone',
    ];
    for (const clutterName of clutterNames) {
      const clutterMesh = built.group.getObjectByName(clutterName);
      expect(clutterMesh, `missing ${clutterName}`).toBeDefined();
      expect(clutterMesh!.castShadow, `${clutterName} castShadow`).toBe(false);
    }

    const rig = new CharacterRig(lighting.sharedUniforms);
    const toolIds = [
      'tool_hoe',
      'tool_watering_can',
      'tool_axe',
      'tool_pickaxe',
      'tool_sickle',
      'tool_fishing_rod',
      'tool_bug_net',
    ];
    for (const id of toolIds) {
      rig.triggerToolSwing(id, 18.5, 7.5, 1);
      expect(rig.isSwinging()).toBe(true);
      rig.update(0.4);
      expect(rig.isSwinging()).toBe(false);
    }

    let stepCount = 0;
    rig.setMovement(4.0, 0, false);
    for (let i = 0; i < 20; i += 1) {
      rig.update(1 / 30, () => {
        stepCount += 1;
      });
    }
    expect(stepCount).toBeGreaterThan(0);

    let treeCoord: { x: number; y: number } | null = null;
    for (let y = 0; y < world.zones.homestead.height && !treeCoord; y += 1) {
      for (let x = 0; x < world.zones.homestead.width; x += 1) {
        if (getTile(world.zones.homestead, x, y)?.obstacle?.kind === 'tree') {
          treeCoord = { x, y };
          break;
        }
      }
    }
    expect(treeCoord).not.toBeNull();
    built.triggerTreeHit(treeCoord!.x, treeCoord!.y, 17.5, 7.5);
    built.updateObstacles(0.1);
    delete getTile(world.zones.homestead, treeCoord!.x, treeCoord!.y)!.obstacle;
    built.triggerTreeFell(treeCoord!.x, treeCoord!.y, 17.5, 7.5);
    expect(built.syncObstacles(world.zones.homestead)).toBe(false);
    built.updateObstacles(0.7);
    expect(built.syncObstacles(world.zones.homestead)).toBe(false);

    rig.dispose();
    built.dispose();
    water.dispose();
    lighting.dispose();
    textures.dispose();
  });

  it('drives hit-stop, parabolic magnetic item drops, and pooled action particles in JuiceFX', () => {
    const world = createInitialWorldState(1024);
    const fx = new JuiceFX();
    const collected: string[] = [];

    fx.handleSimEvents(
      [
        { type: 'TILE_TILLED', zone: 'homestead', x: 16, y: 15 },
        { type: 'CROP_HARVESTED', zone: 'homestead', x: 16, y: 15, cropId: 'turnip', quality: 1, count: 1 },
        { type: 'ITEM_DROPPED', zone: 'homestead', x: 16, y: 15, itemId: 'turnip', count: 1, quality: 1 },
      ],
      world,
      {
        onPickupCollected: (drop) => collected.push(drop.itemId),
      },
    );

    expect(fx.isHitStopActive()).toBe(true);
    expect(fx.getActiveParticleCount()).toBeGreaterThan(0);
    expect(fx.getActiveDropCount()).toBeGreaterThan(0);

    for (let i = 0; i < 60; i += 1) {
      fx.update(1 / 60, 16.5, 0, 15.5);
    }
    expect(collected).toContain('turnip');
    expect(fx.getActiveDropCount()).toBe(0);

    fx.dispose();
  });
});

it('mixes each Brookside part and the quartet cadence on the original music clock and bus', async () => {
  const mock = createMockAudioContext();
  const engine = new AudioEngine({ contextFactory: () => mock.ctx as unknown as AudioContext });
  await engine.unlock();
  const music = new MusicSequencer(engine);
  const player = new GardenPlayer(engine, music);
  const score = { notes: DUSK_DUET, voice: 'hare', bpm: 120 } as const;
  function play(parts: readonly NpcId[]) {
    const start = mock.createdSources.length;
    player.play(score, 'summer', false, parts);
    for (let step = 0; step < 16; step++) {
      mock.ctx.currentTime += 0.25;
      player.update(0.25);
    }
    mock.ctx.currentTime += 0.031;
    player.update(0.031);
    const sources = mock.createdSources.slice(start);
    expect(player.pulse?.step).toBe(16);
    mock.ctx.currentTime += 0.55;
    expect(player.update(0.55)).toBeNull();
    for (const source of sources) expect(source.connect).toHaveBeenCalledWith(engine.getMusicInput());
    return sources.length;
  }
  const solo = play([]);
  expect(solo).toBeGreaterThan(0);
  let total = solo;
  for (const id of NPC_IDS) {
    const extra = play([id]) - solo;
    expect(extra).toBeGreaterThan(0);
    total += extra;
  }
  expect(play(NPC_IDS)).toBeGreaterThan(total);
  engine.setMuted(true);
  expect(play(NPC_IDS)).toBe(0);
  engine.setMuted(false);
  engine.setMusicVolume(0);
  expect(play(NPC_IDS)).toBe(0);
  player.dispose();
  music.dispose();
  engine.dispose();
});

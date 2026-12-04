import type { RockKind, SimEvent } from '../sim/events';
import type { Season, TileGround } from '../sim/state';
import type { AudioEngine } from './AudioEngine';

export const PENTATONIC_PICKUP_FREQS = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5] as const;

export type FootstepSurface = 'grass' | 'dirt' | 'stone' | 'wood' | 'snow';

const PICKUP_COMBO_RESET_SEC = 1.25;

function deterministicBipolar(stepSeq: number): number {
  let x = (Math.trunc(Number.isFinite(stepSeq) ? stepSeq : 0) ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  return (x / 0xffffffff) * 2 - 1;
}

export function computeHumanizedPitch(baseFreq: number, stepSeq: number): number {
  if (!Number.isFinite(baseFreq) || baseFreq <= 0) {
    return 0;
  }
  const offset = deterministicBipolar(stepSeq) * 0.03;
  return baseFreq * (1 + offset);
}

export function computeHumanizedGain(baseGain: number, stepSeq: number): number {
  if (!Number.isFinite(baseGain) || baseGain <= 0) {
    return 0;
  }
  const offset = deterministicBipolar(stepSeq * 31 + 17) * 0.05;
  return baseGain * (1 + offset);
}

export function resolveFootstepSurface(ground: TileGround, isWinter = false): FootstepSurface {
  if (ground === 'bridge' || ground === 'wood') {
    return 'wood';
  }
  if (ground === 'stone') {
    return 'stone';
  }
  if (isWinter && (ground === 'grass' || ground === 'dirt')) {
    return 'snow';
  }
  if (ground === 'dirt') {
    return 'dirt';
  }
  return 'grass';
}

export class FoleySynth {
  private readonly engine: AudioEngine;
  private isWinter = false;
  private pickupComboIndex = 0;
  private lastPickupTimeSec = -100;
  private stepCount = 0;
  private actionSeq = 0;
  private lastPlayedSound: string | null = null;

  constructor(engine: AudioEngine) {
    this.engine = engine;
  }

  setSeason(season: Season): void {
    this.isWinter = season === 'winter';
  }

  getPickupComboIndex(): number {
    return this.pickupComboIndex;
  }

  getLastPlayedSound(): string | null {
    return this.lastPlayedSound;
  }

  handleSimEvents(
    events: readonly SimEvent[],
    options: { deferPickupChimes?: boolean } = {},
  ): void {
    let tilledPlayed = false;
    let waterPlayed = false;
    let sicklePlayed = false;
    let pickaxePlayed = false;
    const hasDuskCompanionship = events.some((ev) => ev.type === 'DUSK_COMPANIONSHIP_COMPLETED');

    for (const ev of events) {
      switch (ev.type) {
        case 'PLAYER_STEPPED':
          this.playFootstep(ev.ground, this.isWinter);
          break;

        case 'TOOL_SWUNG':
          if (ev.toolId === 'tool_pickaxe' && !pickaxePlayed) {
            this.playPickaxeHit();
            pickaxePlayed = true;
          } else if (ev.toolId === 'tool_sickle' && !sicklePlayed) {
            this.playSickleSwish();
            sicklePlayed = true;
          } else if (ev.toolId === 'tool_bug_net') {
            this.playBugNetSwish();
          }
          break;

        case 'TILE_TILLED':
        case 'TILE_UNTILLED':
          if (!tilledPlayed) {
            this.playHoe();
            tilledPlayed = true;
          }
          break;

        case 'TILE_FERTILIZED':
          this.playFertilizeChime();
          break;

        case 'CROP_WATERED':
          if (!waterPlayed) {
            this.playWaterSplash();
            waterPlayed = true;
          }
          break;

        case 'WATERING_CAN_REFILLED':
          this.playWaterRefill();
          break;

        case 'TREE_HIT':
          this.playAxeHit(ev.remainingHp);
          break;

        case 'TREE_FELL':
          this.playTreeFell();
          break;

        case 'ROCK_MINED':
          if (!pickaxePlayed) {
            this.playPickaxeHit(ev.kind);
            pickaxePlayed = true;
          } else {
            this.playRockShatter(ev.kind);
          }
          break;

        case 'WEED_CLEARED':
          if (!sicklePlayed) {
            this.playSickleSwish();
            sicklePlayed = true;
          }
          break;

        case 'CROP_HARVESTED':
          if (ev.quality === 1) {
            this.playStarSparkle();
          }
          break;

        case 'ITEM_DROPPED':
          if (!options.deferPickupChimes) {
            this.playPickupChime();
          }
          break;

        case 'PLAYER_ATE':
          this.playEatCrunch();
          break;

        case 'PLAYER_RESTED':
          this.playRestChime();
          break;

        case 'ZONE_CHANGED':
          if (ev.fromZone === 'farmhouse' || ev.toZone === 'farmhouse') {
            this.playDoorCreak();
          }
          break;

        case 'DAY_ENDED':
          if (ev.goldEarned > 0) {
            const count = Math.min(8, Math.max(3, Math.ceil(ev.goldEarned / 60)));
            this.playCoinCascade(count);
          }
          break;

        case 'FISH_CAST':
          this.playFishingCast();
          break;

        case 'FISH_BOBBER_LANDED':
          this.playFishingPlop();
          break;

        case 'FISH_BITE_ALERT':
          this.playFishingBiteAlert();
          break;

        case 'FISH_HOOKED':
          this.playFishingReelTick();
          break;

        case 'FISH_CAUGHT':
          this.playFishingCatch(ev.perfect || ev.quality === 1);
          break;

        case 'FISH_ESCAPED':
          this.playFishingEscape();
          break;

        case 'CRITTER_CAUGHT':
          this.playCritterCaught(ev.quality === 1);
          break;

        case 'NPC_GIFTED':
          this.playNpcGiftChime(ev.reaction);
          break;

        case 'CHICKEN_PETTED':
          this.playChickenCluck();
          break;

        case 'BARN_ANIMAL_PETTED':
          this.playBarnAnimalSound(ev.species);
          break;

        case 'BARN_BUILT':
          this.playRestorationFanfare(2);
          break;

        case 'MACHINE_DONE':
          this.playMachineDone();
          break;

        case 'RESTORATION_STAGE_COMPLETE':
          this.playRestorationFanfare(ev.stage);
          break;

        case 'FESTIVAL_COMPLETED':
          this.playFestivalFanfare(ev.tier);
          break;

        case 'DISH_COOKED':
          this.playCookWarmth();
          break;

        case 'BUFF_APPLIED':
          if (!hasDuskCompanionship) {
            this.playBuffChime();
          }
          break;

        case 'DUSK_COMPANIONSHIP_COMPLETED':
          this.playCompanionshipChime();
          break;

        case 'SKETCH_COMMISSION_COMPLETED':
          this.playSketchCommissionChime(ev.stars);
          break;

        case 'CAVERN_LADDER_FOUND':
          this.playCrystalChime();
          break;

        case 'GEODE_CRACKED':
          this.playCrystalChime();
          break;

        case 'DIG_SPOT_FOUND':
          this.playDigDiscovery(ev.kind === 'driftwood');
          break;

        case 'DRIFT_NOTE_FOUND':
          this.playDriftNoteDiscovery();
          break;

        case 'NIGHT_FORAGE_BLOOMED':
          this.playNightBloomChime();
          break;

        case 'CURIO_DONATED':
          this.playCurioDonated(ev.milestoneThreshold !== undefined);
          break;

        default:
          break;
      }
    }
  }

  playFootstep(ground: TileGround, isWinter = this.isWinter): FootstepSurface {
    const surface = resolveFootstepSurface(ground, isWinter);
    this.lastPlayedSound = `footstep_${surface}`;
    this.stepCount += 1;

    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return surface;
    }

    const now = ctx.currentTime;
    const seq = this.stepCount;
    const p = (freq: number) => computeHumanizedPitch(freq, seq);
    const g = (gain: number) => computeHumanizedGain(gain, seq);

    if (surface === 'grass') {
      this.triggerNoiseBurst(ctx, dest, now, 0.065, 'bandpass', p(1750), 1.3, g(0.085));
      this.triggerTone(ctx, dest, now, 0.05, 'sine', p(112), p(68), g(0.06));
    } else if (surface === 'dirt') {
      this.triggerTone(ctx, dest, now, 0.065, 'sine', p(145), p(66), g(0.12));
      this.triggerNoiseBurst(ctx, dest, now, 0.05, 'lowpass', p(620), 0.9, g(0.07));
    } else if (surface === 'stone') {
      this.triggerTone(ctx, dest, now, 0.045, 'triangle', p(860), p(380), g(0.1));
      this.triggerNoiseBurst(ctx, dest, now, 0.025, 'highpass', p(1900), 1.1, g(0.055));
    } else if (surface === 'wood') {
      this.triggerTone(ctx, dest, now, 0.075, 'triangle', p(235), p(118), g(0.13));
      this.triggerTone(ctx, dest, now, 0.04, 'sine', p(420), p(240), g(0.06));
    } else {
      this.triggerNoiseBurst(ctx, dest, now, 0.095, 'bandpass', p(2450), 1.6, g(0.11));
      this.triggerTone(ctx, dest, now, 0.05, 'sine', p(96), p(58), g(0.05));
    }

    return surface;
  }

  playHoe(): void {
    this.lastPlayedSound = 'hoe';
    this.actionSeq += 1;
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const seq = this.actionSeq;
    const p = (freq: number) => computeHumanizedPitch(freq, seq);
    const g = (gain: number) => computeHumanizedGain(gain, seq);
    this.triggerTone(ctx, dest, now, 0.1, 'sine', p(175), p(68), g(0.18));
    this.triggerNoiseBurst(ctx, dest, now, 0.11, 'bandpass', p(740), 1.4, g(0.16));
    this.triggerNoiseBurst(ctx, dest, now + 0.02, 0.06, 'highpass', p(1850), 0.8, g(0.06));
  }

  playWaterSplash(): void {
    this.lastPlayedSound = 'water_splash';
    this.actionSeq += 1;
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const seq = this.actionSeq;
    const p = (freq: number) => computeHumanizedPitch(freq, seq);
    const g = (gain: number) => computeHumanizedGain(gain, seq);
    this.triggerNoiseBurst(ctx, dest, now, 0.19, 'bandpass', p(1350), 1.1, g(0.16));
    this.triggerTone(ctx, dest, now + 0.02, 0.075, 'sine', p(640), p(1080), g(0.07));
    this.triggerTone(ctx, dest, now + 0.065, 0.07, 'sine', p(880), p(1360), g(0.055));
  }

  playWaterRefill(): void {
    this.lastPlayedSound = 'water_refill';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerNoiseBurst(ctx, dest, now, 0.24, 'bandpass', 1050, 1.4, 0.14);
    this.triggerTone(ctx, dest, now + 0.03, 0.1, 'sine', 440, 740, 0.09);
    this.triggerTone(ctx, dest, now + 0.1, 0.12, 'sine', 587, 987, 0.09);
  }

  playAxeHit(remainingHp = 3): void {
    this.lastPlayedSound = 'axe_hit';
    this.actionSeq += 1;
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const clampedHp = Math.max(0, Math.min(4, remainingHp));
    const stepMult = 1 + (3 - Math.min(3, clampedHp)) * 0.11;
    const seq = this.actionSeq;
    const p = (freq: number) => computeHumanizedPitch(freq, seq);
    const g = (gain: number) => computeHumanizedGain(gain, seq);

    this.triggerTone(ctx, dest, now, 0.11, 'triangle', p(225 * stepMult), p(92 * stepMult), g(0.22));
    this.triggerTone(ctx, dest, now, 0.06, 'sine', p(410 * stepMult), p(190 * stepMult), g(0.11));
    this.triggerNoiseBurst(ctx, dest, now, 0.065, 'bandpass', p(1420 * stepMult), 1.8, g(0.15));
  }

  playTreeFell(): void {
    this.lastPlayedSound = 'tree_fell';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerNoiseBurst(ctx, dest, now, 0.09, 'bandpass', 1800, 2.2, 0.2);
    this.triggerTone(ctx, dest, now, 0.09, 'sawtooth', 340, 160, 0.1);
    this.triggerTone(ctx, dest, now + 0.34, 0.24, 'sine', 102, 42, 0.28);
    this.triggerNoiseBurst(ctx, dest, now + 0.34, 0.22, 'lowpass', 520, 0.9, 0.2);
  }

  playPickaxeHit(kind?: RockKind): void {
    this.lastPlayedSound = 'pickaxe_hit';
    this.actionSeq += 1;
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const rawFreq =
      kind === 'glimmer_crystal_ore'
        ? 2240
        : kind === 'geode_node'
          ? 2080
          : kind === 'gold_ore'
            ? 1980
            : kind === 'copper_ore'
              ? 1840
              : 1680;
    const seq = this.actionSeq;
    const baseFreq = computeHumanizedPitch(rawFreq, seq);
    const g = (gain: number) => computeHumanizedGain(gain, seq);
    this.triggerTone(ctx, dest, now, 0.16, 'sine', baseFreq, baseFreq * 0.97, g(0.13));
    this.triggerTone(ctx, dest, now, 0.12, 'triangle', baseFreq * 1.49, baseFreq * 1.46, g(0.075));
    this.triggerNoiseBurst(ctx, dest, now, 0.045, 'highpass', computeHumanizedPitch(2400, seq), 1.2, g(0.1));
    if (kind !== undefined) {
      this.playRockShatter(kind);
    }
  }

  playSickleSwish(): void {
    this.lastPlayedSound = 'sickle_swish';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerNoiseBurst(ctx, dest, now, 0.12, 'bandpass', 2250, 1.8, 0.14);
    this.triggerTone(ctx, dest, now, 0.08, 'sine', 780, 340, 0.045);
  }

  playPickupChime(nowSec?: number): number {
    this.lastPlayedSound = 'pickup_chime';
    const ctx = this.engine.getContext();
    const eventTime = nowSec ?? (ctx ? ctx.currentTime : this.lastPickupTimeSec + 0.1);

    if (eventTime - this.lastPickupTimeSec <= PICKUP_COMBO_RESET_SEC) {
      this.pickupComboIndex = Math.min(
        PENTATONIC_PICKUP_FREQS.length - 1,
        this.pickupComboIndex + 1,
      );
    } else {
      this.pickupComboIndex = 0;
    }
    this.lastPickupTimeSec = eventTime;

    const pitch = PENTATONIC_PICKUP_FREQS[this.pickupComboIndex] ?? PENTATONIC_PICKUP_FREQS[0];
    const dest = this.engine.getSfxInput();
    if (ctx && dest) {
      const now = ctx.currentTime;
      this.triggerTone(ctx, dest, now, 0.2, 'sine', pitch, pitch, 0.15);
      this.triggerTone(ctx, dest, now, 0.12, 'triangle', pitch * 2, pitch * 2, 0.045);
    }
    return pitch;
  }

  playCoinCascade(count = 5): void {
    this.lastPlayedSound = 'coin_cascade';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const notes = [1567.98, 2093.0, 2349.32, 2637.02];
    const safeCount = Math.max(1, Math.min(10, Math.round(count)));
    for (let i = 0; i < safeCount; i += 1) {
      const start = now + i * 0.05;
      const freq = notes[i % notes.length] ?? 2093.0;
      this.triggerTone(ctx, dest, start, 0.14, 'sine', freq, freq * 1.01, 0.11);
      this.triggerTone(ctx, dest, start + 0.015, 0.1, 'triangle', freq * 1.5, freq * 1.5, 0.04);
    }
  }

  playDoorCreak(): void {
    this.lastPlayedSound = 'door_creak';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerTone(ctx, dest, now, 0.04, 'triangle', 320, 150, 0.12);
    this.triggerFilteredTone(ctx, dest, now + 0.03, 0.2, 'sawtooth', 240, 295, 650, 0.055);
    this.triggerTone(ctx, dest, now + 0.21, 0.06, 'sine', 140, 82, 0.12);
  }

  playEatCrunch(): void {
    this.lastPlayedSound = 'eat_crunch';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerNoiseBurst(ctx, dest, now, 0.065, 'bandpass', 1450, 1.7, 0.14);
    this.triggerNoiseBurst(ctx, dest, now + 0.085, 0.07, 'bandpass', 1180, 1.6, 0.13);
    this.triggerTone(ctx, dest, now + 0.15, 0.15, 'sine', 523.25, 659.25, 0.07);
  }

  playUiClick(): void {
    this.lastPlayedSound = 'ui_click';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerTone(ctx, dest, now, 0.032, 'triangle', 640, 390, 0.1);
    this.triggerNoiseBurst(ctx, dest, now, 0.015, 'bandpass', 1900, 2.0, 0.05);
  }

  playCameraShutter(): void {
    this.lastPlayedSound = 'camera_shutter';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerNoiseBurst(ctx, dest, now, 0.028, 'highpass', 2600, 1.4, 0.16);
    this.triggerTone(ctx, dest, now, 0.035, 'triangle', 980, 460, 0.11);
    this.triggerNoiseBurst(ctx, dest, now + 0.042, 0.024, 'bandpass', 1800, 1.8, 0.11);
    this.triggerTone(ctx, dest, now + 0.055, 0.18, 'sine', 1046.5, 1318.5, 0.075);
  }

  playFishingCast(): void {
    this.lastPlayedSound = 'fishing_cast';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerNoiseBurst(ctx, dest, now, 0.16, 'bandpass', 1650, 1.4, 0.13);
    this.triggerTone(ctx, dest, now, 0.14, 'triangle', 360, 740, 0.08);
  }

  playFishingPlop(): void {
    this.lastPlayedSound = 'fishing_plop';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerTone(ctx, dest, now, 0.11, 'sine', 240, 560, 0.16);
    this.triggerNoiseBurst(ctx, dest, now + 0.02, 0.09, 'bandpass', 980, 1.3, 0.11);
  }

  playFishingBiteAlert(): void {
    this.lastPlayedSound = 'fishing_bite_alert';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerTone(ctx, dest, now, 0.12, 'triangle', 987.77, 1020, 0.16);
    this.triggerTone(ctx, dest, now + 0.075, 0.19, 'sine', 1318.51, 1340, 0.18);
    this.triggerNoiseBurst(ctx, dest, now, 0.08, 'bandpass', 1420, 1.2, 0.09);
  }

  playFishingReelTick(): void {
    this.lastPlayedSound = 'fishing_reel_tick';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerTone(ctx, dest, now, 0.028, 'triangle', 740, 420, 0.075);
    this.triggerNoiseBurst(ctx, dest, now, 0.018, 'bandpass', 2100, 2.2, 0.04);
  }

  playFishingCatch(perfect = false): void {
    this.lastPlayedSound = perfect ? 'fishing_catch_perfect' : 'fishing_catch';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i]!;
      this.triggerTone(ctx, dest, now + i * 0.07, 0.22, 'sine', freq, freq * 1.01, 0.13);
      this.triggerTone(ctx, dest, now + i * 0.07, 0.14, 'triangle', freq * 2, freq * 2, 0.045);
    }
    if (perfect) {
      this.triggerTone(ctx, dest, now + 0.28, 0.32, 'sine', 1318.51, 1318.51, 0.1);
      this.triggerTone(ctx, dest, now + 0.34, 0.36, 'sine', 1567.98, 2093.0, 0.095);
    }
  }

  playFishingEscape(): void {
    this.lastPlayedSound = 'fishing_escape';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerNoiseBurst(ctx, dest, now, 0.16, 'lowpass', 900, 1.0, 0.12);
    this.triggerTone(ctx, dest, now + 0.02, 0.18, 'sine', 440, 220, 0.1);
  }

  playNpcGiftChime(reaction: 'love' | 'like' | 'neutral'): void {
    this.lastPlayedSound = `npc_gift_${reaction}`;
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const notes =
      reaction === 'love'
        ? [587.33, 739.99, 880.0, 1174.66]
        : reaction === 'like'
          ? [523.25, 659.25, 783.99]
          : [440.0, 523.25];
    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i]!;
      this.triggerTone(ctx, dest, now + i * 0.065, 0.22, 'sine', freq, freq * 1.01, 0.12);
    }
  }

  playChickenCluck(): void {
    this.lastPlayedSound = 'chicken_cluck';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerFilteredTone(ctx, dest, now, 0.09, 'triangle', 460, 620, 950, 0.12);
    this.triggerFilteredTone(ctx, dest, now + 0.095, 0.11, 'triangle', 540, 410, 880, 0.11);
  }

  playBarnAnimalSound(species: 'sheep' | 'goat'): void {
    this.lastPlayedSound = species === 'sheep' ? 'sheep_bleat' : 'goat_bleat';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    if (species === 'sheep') {
      this.triggerFilteredTone(ctx, dest, now, 0.18, 'triangle', 270, 235, 760, 0.11);
      this.triggerFilteredTone(ctx, dest, now + 0.09, 0.14, 'sine', 255, 220, 680, 0.09);
    } else {
      this.triggerFilteredTone(ctx, dest, now, 0.11, 'triangle', 370, 440, 960, 0.11);
      this.triggerFilteredTone(ctx, dest, now + 0.1, 0.13, 'triangle', 420, 355, 880, 0.1);
    }
  }

  playMachineDone(): void {
    this.lastPlayedSound = 'machine_done';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerTone(ctx, dest, now, 0.16, 'sine', 659.25, 659.25, 0.12);
    this.triggerTone(ctx, dest, now + 0.08, 0.24, 'sine', 987.77, 1046.5, 0.11);
  }

  playRestChime(): void {
    this.lastPlayedSound = 'rest_chime';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 987.77];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.075;
      this.triggerTone(ctx, dest, start, 0.36, 'sine', freq, freq, 0.085);
      this.triggerTone(ctx, dest, start + 0.02, 0.28, 'triangle', freq * 0.5, freq * 0.5, 0.045);
    });
  }

  playPlaceablePlace(): void {
    this.lastPlayedSound = 'placeable_place';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerTone(ctx, dest, now, 0.085, 'triangle', 220, 125, 0.14);
    this.triggerNoiseBurst(ctx, dest, now, 0.045, 'lowpass', 720, 0.9, 0.08);
  }

  playBugNetSwish(): void {
    this.lastPlayedSound = 'bug_net_swish';
    this.actionSeq += 1;
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const p = (freq: number) => computeHumanizedPitch(freq, this.actionSeq);
    this.triggerNoiseBurst(ctx, dest, now, 0.09, 'bandpass', p(2200), 1.4, 0.08);
    this.triggerTone(ctx, dest, now + 0.01, 0.075, 'sine', p(460), p(620), 0.045);
  }

  playCritterCaught(isStar = false): void {
    this.lastPlayedSound = 'critter_caught';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const notes = isStar ? [659.25, 880.0, 1046.5, 1318.51] : [659.25, 880.0, 1046.5];
    notes.forEach((freq, idx) => {
      this.triggerTone(ctx, dest, now + idx * 0.055, 0.18, 'sine', freq, freq * 1.01, 0.095);
    });
  }

  private playStarSparkle(): void {
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerTone(ctx, dest, now, 0.16, 'sine', 1046.5, 1318.5, 0.085);
    this.triggerTone(ctx, dest, now + 0.06, 0.18, 'sine', 1567.98, 2093.0, 0.075);
  }

  private playRockShatter(kind: RockKind): void {
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerNoiseBurst(ctx, dest, now + 0.02, 0.14, 'bandpass', 920, 1.1, 0.15);
    this.triggerTone(ctx, dest, now + 0.02, 0.12, 'sine', 150, 72, 0.14);
    if (
      kind === 'copper_ore' ||
      kind === 'gold_ore' ||
      kind === 'geode_node' ||
      kind === 'glimmer_crystal_ore'
    ) {
      this.triggerTone(ctx, dest, now + 0.05, 0.16, 'sine', 1760, 2217, 0.06);
    }
  }

  playRestorationFanfare(stage: number): void {
    this.lastPlayedSound = `restoration_fanfare_${stage}`;
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const notes =
      stage >= 4
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
        : [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.09;
      this.triggerTone(ctx, dest, start, 0.34, 'triangle', freq, freq, 0.14);
      this.triggerTone(ctx, dest, start + 0.02, 0.28, 'sine', freq * 2, freq * 2, 0.055);
    });
  }

  playFestivalFanfare(tier: 'gold' | 'silver' | 'bronze' | 'special' = 'special'): void {
    this.lastPlayedSound = `festival_fanfare_${tier}`;
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const notes =
      tier === 'gold' || tier === 'special'
        ? [523.25, 659.25, 783.99, 987.77, 1174.66]
        : tier === 'silver'
          ? [523.25, 659.25, 783.99, 1046.5]
          : [440, 554.37, 659.25];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.08;
      this.triggerTone(ctx, dest, start, 0.32, 'triangle', freq, freq, 0.13);
      this.triggerTone(ctx, dest, start + 0.015, 0.26, 'sine', freq * 2, freq * 2, 0.05);
    });
  }

  playFestivalPetalCatch(kind: 'pink_petal' | 'golden_blossom' | 'twig'): void {
    this.lastPlayedSound = `festival_petal_${kind}`;
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    if (kind === 'golden_blossom') {
      this.triggerTone(ctx, dest, now, 0.16, 'sine', 880, 1174.66, 0.13);
      this.triggerTone(ctx, dest, now + 0.05, 0.2, 'triangle', 1318.51, 1567.98, 0.08);
    } else if (kind === 'pink_petal') {
      this.triggerTone(ctx, dest, now, 0.13, 'sine', 659.25, 783.99, 0.11);
    } else {
      this.triggerTone(ctx, dest, now, 0.12, 'triangle', 190, 96, 0.13);
      this.triggerNoiseBurst(ctx, dest, now, 0.07, 'lowpass', 620, 1.0, 0.09);
    }
  }

  playFestivalDerbyCast(caught: boolean): void {
    this.lastPlayedSound = caught ? 'festival_derby_catch' : 'festival_derby_slip';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    if (caught) {
      this.triggerTone(ctx, dest, now, 0.14, 'sine', 587.33, 880, 0.12);
      this.triggerTone(ctx, dest, now + 0.06, 0.18, 'triangle', 1046.5, 1174.66, 0.08);
    } else {
      this.triggerNoiseBurst(ctx, dest, now, 0.12, 'bandpass', 780, 1.2, 0.1);
      this.triggerTone(ctx, dest, now, 0.14, 'sine', 340, 210, 0.09);
    }
  }

  playFestivalJudgeVerdict(tier: 'gold' | 'silver' | 'bronze'): void {
    this.lastPlayedSound = `festival_judge_${tier}`;
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const notes =
      tier === 'gold'
        ? [587.33, 739.99, 880, 1174.66]
        : tier === 'silver'
          ? [523.25, 659.25, 783.99]
          : [440, 523.25];
    notes.forEach((freq, idx) => {
      this.triggerTone(ctx, dest, now + idx * 0.07, 0.24, 'sine', freq, freq, 0.11);
    });
  }

  playFestivalLanternRelease(rating: 'perfect' | 'warm' | 'gentle'): void {
    this.lastPlayedSound = `festival_lantern_${rating}`;
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    if (rating === 'perfect') {
      this.triggerTone(ctx, dest, now, 0.24, 'sine', 783.99, 1046.5, 0.12);
      this.triggerTone(ctx, dest, now + 0.06, 0.28, 'triangle', 1318.51, 1567.98, 0.065);
    } else if (rating === 'warm') {
      this.triggerTone(ctx, dest, now, 0.2, 'sine', 587.33, 783.99, 0.11);
    } else {
      this.triggerTone(ctx, dest, now, 0.18, 'sine', 440, 523.25, 0.09);
    }
  }

  playCookWarmth(): void {
    this.lastPlayedSound = 'cook_warmth';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerNoiseBurst(ctx, dest, now, 0.14, 'bandpass', 1850, 1.3, 0.075);
    this.triggerTone(ctx, dest, now + 0.06, 0.16, 'triangle', 523.25, 587.33, 0.11);
    this.triggerTone(ctx, dest, now + 0.14, 0.22, 'sine', 659.25, 783.99, 0.11);
  }

  playBuffChime(): void {
    this.lastPlayedSound = 'buff_chime';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerTone(ctx, dest, now, 0.16, 'sine', 587.33, 659.25, 0.1);
    this.triggerTone(ctx, dest, now + 0.07, 0.2, 'sine', 880, 1046.5, 0.095);
  }

  playFertilizeChime(): void {
    this.lastPlayedSound = 'fertilize_chime';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerNoiseBurst(ctx, dest, now, 0.085, 'bandpass', 920, 1.2, 0.11);
    this.triggerTone(ctx, dest, now + 0.02, 0.14, 'sine', 659.25, 880, 0.09);
    this.triggerTone(ctx, dest, now + 0.08, 0.18, 'sine', 987.77, 1318.51, 0.085);
  }

  playCrystalChime(): void {
    this.lastPlayedSound = 'crystal_chime';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const notes = [1174.66, 1396.91, 1760.0, 2349.32];
    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i]!;
      const start = now + i * 0.048;
      this.triggerTone(ctx, dest, start, 0.24, 'sine', freq, freq * 1.005, 0.095);
      this.triggerTone(ctx, dest, start, 0.16, 'triangle', freq * 2, freq * 2, 0.03);
    }
  }

  playMasteryBell(): void {
    this.lastPlayedSound = 'mastery_bell';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const notes = [698.46, 880.0, 1046.5, 1396.91];
    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i]!;
      const start = now + i * 0.065;
      this.triggerTone(ctx, dest, start, 0.34, 'sine', freq, freq, 0.105);
      this.triggerTone(ctx, dest, start + 0.01, 0.22, 'triangle', freq * 2, freq * 2, 0.035);
    }
  }

  playDigDiscovery(isDriftwood = false): void {
    this.lastPlayedSound = isDriftwood ? 'driftwood_found' : 'dig_spot_found';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerNoiseBurst(ctx, dest, now, 0.1, 'bandpass', isDriftwood ? 680 : 940, 1.3, 0.14);
    this.triggerTone(ctx, dest, now + 0.03, 0.14, 'triangle', 587.33, 880, 0.1);
    this.triggerTone(ctx, dest, now + 0.08, 0.18, 'sine', 1046.5, 1318.51, 0.09);
  }

  playDriftNoteDiscovery(): void {
    this.lastPlayedSound = 'drift_note_found';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerNoiseBurst(ctx, dest, now, 0.08, 'highpass', 1800, 1.1, 0.06);
    this.triggerTone(ctx, dest, now + 0.03, 0.18, 'sine', 659.25, 783.99, 0.095);
    this.triggerTone(ctx, dest, now + 0.1, 0.24, 'sine', 987.77, 1174.66, 0.09);
  }

  playNightBloomChime(): void {
    this.lastPlayedSound = 'night_bloom_chime';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    this.triggerTone(ctx, dest, now, 0.26, 'sine', 783.99, 987.77, 0.075);
    this.triggerTone(ctx, dest, now + 0.09, 0.3, 'sine', 1174.66, 1567.98, 0.065);
  }

  playCurioDonated(milestoneReached = false): void {
    this.lastPlayedSound = milestoneReached ? 'curio_milestone' : 'curio_donated';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const notes = milestoneReached ? [587.33, 739.99, 880, 1174.66] : [587.33, 783.99, 987.77];
    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i]!;
      this.triggerTone(ctx, dest, now + i * 0.055, 0.24, 'sine', freq, freq, 0.095);
    }
  }

  playCompanionshipChime(): void {
    this.lastPlayedSound = 'dusk_companionship';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i]!;
      const start = now + i * 0.07;
      this.triggerTone(ctx, dest, start, 0.34, 'sine', freq, freq, 0.09);
      this.triggerTone(ctx, dest, start + 0.015, 0.24, 'triangle', freq * 0.5, freq * 0.5, 0.04);
    }
  }

  playSketchCommissionChime(stars: 1 | 2 | 3): void {
    this.lastPlayedSound = `sketch_commission_${stars}`;
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest) {
      return;
    }
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880.0, 1174.66].slice(0, stars + 1);
    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i]!;
      const start = now + i * 0.06;
      this.triggerTone(ctx, dest, start, 0.26, 'sine', freq, freq * 1.005, 0.1);
    }
  }

  playStaminaLowWarn(): void {
    this.lastPlayedSound = 'stamina_low_warn';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest || ctx.state === 'suspended' || ctx.state === 'closed') {
      return;
    }
    const now = ctx.currentTime;
    this.triggerTone(ctx, dest, now, 0.14, 'triangle', 329.63, 329.63, 0.065);
    this.triggerTone(ctx, dest, now, 0.14, 'sine', 329.63, 329.63, 0.055);
    this.triggerTone(ctx, dest, now + 0.11, 0.22, 'triangle', 261.63, 258.0, 0.06);
    this.triggerTone(ctx, dest, now + 0.11, 0.22, 'sine', 261.63, 258.0, 0.055);
  }

  playStaminaCriticalWarn(): void {
    this.lastPlayedSound = 'stamina_critical_warn';
    const ctx = this.engine.getContext();
    const dest = this.engine.getSfxInput();
    if (!ctx || !dest || ctx.state === 'suspended' || ctx.state === 'closed') {
      return;
    }
    const now = ctx.currentTime;
    this.triggerTone(ctx, dest, now, 0.08, 'sine', 132, 68, 0.13);
    this.triggerTone(ctx, dest, now + 0.11, 0.09, 'sine', 118, 62, 0.12);
    this.triggerTone(ctx, dest, now + 0.03, 0.14, 'triangle', 293.66, 293.66, 0.075);
    this.triggerTone(ctx, dest, now + 0.14, 0.2, 'triangle', 246.94, 242.0, 0.075);
    this.triggerTone(ctx, dest, now + 0.14, 0.2, 'sine', 246.94, 242.0, 0.06);
  }

  private triggerTone(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    durationSec: number,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
    if (Math.abs(endFreq - startFreq) > 0.5) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.008, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.01);
  }

  private triggerFilteredTone(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    durationSec: number,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    cutoffHz: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
    osc.frequency.linearRampToValueAtTime(Math.max(20, endFreq), startTime + durationSec);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);
    filter.Q.setValueAtTime(2.2, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.01);
  }

  private triggerNoiseBurst(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    durationSec: number,
    filterType: BiquadFilterType,
    freqHz: number,
    q: number,
    peakGain: number,
  ): void {
    const noiseBuffer = this.engine.getNoiseBuffer();
    if (!noiseBuffer) {
      return;
    }
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqHz, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.006, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    source.start(startTime);
    source.stop(startTime + durationSec + 0.01);
  }
}

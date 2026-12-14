import type { AudioEngine } from '../audio/AudioEngine';
import { GardenPlayer } from '../audio/GardenPlayer';
import type { Postcard } from '../content/postcard';
import { SceneManager } from '../render/SceneManager';
import { stagePostcard } from '../render/postcardScene';
import { createInitialWorldState } from '../sim/grid';
import { GardenStudio, type GardenSnapshot } from './GardenStudio';
import { openScore } from './ScoreStudio';

interface SessionOptions {
  reducedMotion: boolean;
  muted: boolean;
  masterVolume: number;
  musicVolume: number;
  sourceAudio?: AudioEngine;
}

export class PostcardSession {
  private readonly world = createInitialWorldState();
  private readonly scene: SceneManager;
  private readonly player: GardenPlayer;
  private readonly performance: GardenSnapshot;
  private readonly host: HTMLElement;
  private readonly card: Postcard;
  private readonly reduced: boolean;
  private readonly onStep: (step: number) => void;
  private readonly observer?: ResizeObserver;
  private readonly restoreAudio?: () => void;
  private frame: number;
  private previousTime?: number;
  private step = -1;
  private disposed = false;

  constructor(host: HTMLElement, card: Postcard, options: SessionOptions, onStep: (step: number) => void) {
    this.host = host;
    this.card = card;
    this.reduced = options.reducedMotion;
    this.onStep = onStep;
    stagePostcard(this.world, card);
    this.scene = new SceneManager(host, this.world, { maxWorldHeight: 192 });
    const { audioEngine, musicSequencer, cameraRig } = this.scene;
    const studio = new GardenStudio(this.world, cameraRig.azimuthIndex, cameraRig.targetWorldHeight);
    studio.score = {
      ...openScore(this.world), sites: card.sites, draft: card.score, parts: card.parts, mode: 'concert',
    };
    this.performance = studio.snapshot(this.world);
    audioEngine.setMuted(options.muted);
    audioEngine.setMasterVolume(options.masterVolume);
    audioEngine.setMusicVolume(options.musicVolume);
    this.player = new GardenPlayer(audioEngine, musicSequencer);
    const source = options.sourceAudio;
    if (source) {
      const wasMuted = source.isMuted();
      source.setMuted(true);
      this.restoreAudio = () => source.setMuted(wasMuted);
    }
    this.scene.setGardenPreview(this.world, this.performance, true);
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(this.resize);
      this.observer.observe(host);
    } else {
      window.addEventListener('resize', this.resize);
    }
    document.addEventListener('visibilitychange', this.visibility);
    window.addEventListener('pagehide', this.stop);
    this.frame = requestAnimationFrame(this.draw);
  }

  private readonly resize = () => {
    if (this.disposed) return;
    this.scene.resize(this.host.clientWidth, this.host.clientHeight);
    this.scene.setGardenPreview(this.world, this.performance, true);
  };

  private readonly visibility = () => {
    this.previousTime = undefined;
    if (document.hidden) this.stop();
  };

  private readonly draw = (time: number) => {
    if (this.disposed) return;
    const dt = Math.min(0.05, (time - (this.previousTime ?? time)) / 1000);
    this.previousTime = time;
    const pulse = this.player.update(dt);
    this.report(pulse?.step ?? -1);
    const { x, y } = this.world.player;
    this.scene.updateAndRender(
      this.world, x + 0.5, y + 0.5, 0, 0, false, null, this.reduced ? 0 : dt,
      undefined, undefined, true, false, [], this.reduced, pulse,
    );
    this.frame = requestAnimationFrame(this.draw);
  };

  private report(step: number) {
    if (step === this.step) return;
    this.step = step;
    this.onStep(step);
  }

  rotate(direction: 1 | -1): void {
    if (this.disposed) return;
    const rig = this.scene.cameraRig;
    rig.setAzimuthIndex(rig.azimuthIndex + direction, this.reduced);
    this.scene.setGardenPreview(this.world, this.performance, this.reduced);
  }

  setGuests(guests: Postcard['guests']): void {
    if (this.disposed) return;
    this.world.guests.today = guests;
  }

  setMuted(muted: boolean): void {
    if (this.disposed) return;
    const { audioEngine } = this.scene;
    audioEngine.setMuted(muted);
    if (!muted) void audioEngine.unlock();
    this.player.update(0);
  }

  play(): void {
    if (this.disposed || document.hidden) return;
    const { audioEngine } = this.scene;
    if (!audioEngine.isMuted()) void audioEngine.unlock();
    this.player.play(this.card.score, this.card.season, false, this.card.parts);
    this.report(0);
  }

  readonly stop = () => {
    if (this.disposed) return;
    this.player.stop();
    this.report(-1);
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.observer?.disconnect();
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.visibility);
    window.removeEventListener('pagehide', this.stop);
    this.player.dispose();
    this.scene.dispose();
    this.restoreAudio?.();
  }
}

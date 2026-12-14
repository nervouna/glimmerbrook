import type { GuestNote } from '../content/guests';
import type { AudioEngine } from './AudioEngine';

export const NOTE_SECONDS = 0.34;
const PITCH = [523.25, 587.33, 659.25, 783.99, 880];

export class GuestVoice {
  private readonly engine: AudioEngine;
  private readonly voices = new Set<OscillatorNode>();

  constructor(engine: AudioEngine) {
    this.engine = engine;
  }

  play(phrase: readonly GuestNote[]): void {
    this.stop();
    const engine = this.engine;
    if (engine.isMuted() || !engine.getMasterVolume() || !engine.getSfxVolume()) return;
    const ctx = engine.getContext();
    const output = engine.getSfxInput();
    if (!ctx || !output) return;
    const now = ctx.currentTime;
    phrase.forEach((note, i) => {
      const t = now + i * NOTE_SECONDS;
      const pitch = PITCH[note - 1]!;
      const envelope = ctx.createGain();
      envelope.gain.setValueAtTime(0, t);
      envelope.gain.linearRampToValueAtTime(0.105, t + 0.02);
      envelope.gain.exponentialRampToValueAtTime(0.0001, t + 0.31);
      envelope.connect(output);
      const voice = ctx.createOscillator();
      voice.type = 'triangle';
      voice.frequency.setValueAtTime(pitch * 0.93, t);
      voice.frequency.exponentialRampToValueAtTime(pitch, t + 0.035);
      voice.frequency.exponentialRampToValueAtTime(pitch * 1.025, t + 0.25);
      voice.connect(envelope);
      voice.onended = () => {
        voice.disconnect();
        envelope.disconnect();
        this.voices.delete(voice);
      };
      this.voices.add(voice);
      voice.start(t);
      voice.stop(t + 0.32);
    });
  }

  stop(): void {
    for (const voice of this.voices) {
      voice.disconnect();
      voice.stop();
    }
    this.voices.clear();
  }
}

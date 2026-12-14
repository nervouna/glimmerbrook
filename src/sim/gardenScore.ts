import { CROP_LIST } from '../content/crops';
import { GARDEN_DESIGNS, GARDEN_TINTS, type GardenPiece } from '../content/garden';
import { MAX_BPM, MIN_BPM, PHRASE, PITCHES, STEPS } from '../content/gardenScore';
import { GUEST_IDS, GUESTS, type GuestId, type GuestNote } from '../content/guests';
import type { SimActionResult } from './events';
import { getTile } from './grid';
import type { WorldState, ZoneState } from './state';

export interface GardenScore {
  readonly notes: readonly (GuestNote | null)[];
  readonly bpm: number;
  readonly voice: GuestId | null;
}

export type ScoreEdit = { step: number; pitch: GuestNote } | { bpm: number } | { voice: GuestId | null };

export interface ScoreSite extends GardenPiece {
  x: number;
  y: number;
}

export interface ScorePulse {
  step: number;
  phase: number;
}

export function knownVoices(world: WorldState): GuestId[] {
  return GUEST_IDS.filter((id) => (world.guests.records[id]?.trust ?? 0) > 0);
}

export function isGardenScore(world: WorldState, value: unknown): value is GardenScore {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 3) return false;
  const { notes, bpm, voice } = value as GardenScore;
  if (!Number.isInteger(bpm) || bpm < MIN_BPM || bpm > MAX_BPM) return false;
  if (voice !== null && !knownVoices(world).includes(voice)) return false;
  if (!Array.isArray(notes) || notes.length !== STEPS || Object.keys(notes).length !== STEPS) return false;
  for (const pitch of notes) {
    if (pitch !== null && !PITCHES.includes(pitch)) return false;
  }
  return true;
}

function tuning(zone: ZoneState, site: ScoreSite) {
  const { x, y, rotation, tint, design } = site;
  const instrument = GARDEN_DESIGNS.indexOf(design);
  let shift = x + 2 * y + rotation + GARDEN_TINTS.indexOf(tint) * 2 + instrument;
  let answer = Math.floor(instrument / PITCHES.length);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const crop = getTile(zone, x + dx, y + dy)?.crop;
      if (!crop || crop.withered) continue;
      const kind = CROP_LIST.findIndex((entry) => entry.id === crop.id);
      shift += 1 + kind % 4;
      answer += Math.floor(kind / 4);
    }
  }
  return { shift, answer };
}

export function composeGarden(world: WorldState): { sites: ScoreSite[]; score: GardenScore } {
  const zone = world.zones.homestead;
  const sites: ScoreSite[] = [];
  zone.tiles.forEach((tile, i) => {
    const piece = tile.placeable?.garden;
    if (piece) sites.push({ ...piece, x: i % zone.width, y: Math.floor(i / zone.width) });
  });
  const tunings = sites.map((site) => tuning(zone, site));
  const answers = PHRASE.map(() => 0);
  const replySteps = [8, 9, 11, 12, 13, 14];
  tunings.forEach(({ shift, answer }, i) => {
    const step = replySteps[i % replySteps.length]!;
    const echo = PHRASE[i] ? 0 : shift;
    answers[step] = answers[step]! + answer + echo;
  });
  const notes = PHRASE.map((pitch, i) => {
    if (!pitch || !sites.length) return null;
    const voice = tunings[i % sites.length]!;
    const shift = voice.shift + answers[i]!;
    return PITCHES[(pitch - 1 + shift) % PITCHES.length]!;
  });
  return { sites, score: { notes, bpm: 96, voice: null } };
}

export function guestAnswer(score: GardenScore, step: number): GuestNote | null {
  if (!score.voice) return null;
  const index = (step - 5) / 2;
  return GUESTS[score.voice].call[index] ?? null;
}

export function editScore(world: WorldState, score: GardenScore, edit: ScoreEdit): GardenScore {
  let next: GardenScore;
  if ('step' in edit) {
    if (!Number.isInteger(edit.step) || edit.step < 0 || edit.step >= STEPS) return score;
    const notes = [...score.notes];
    notes[edit.step] = notes[edit.step] === edit.pitch ? null : edit.pitch;
    next = { ...score, notes };
  } else {
    next = { ...score, ...edit };
  }
  return isGardenScore(world, next) ? next : score;
}

export function saveFavorite(world: WorldState, score: GardenScore): SimActionResult {
  if (!isGardenScore(world, score)) return { changed: false, events: [] };
  world.gardenScore = { ...score, notes: [...score.notes] };
  return {
    changed: true,
    events: [{ type: 'GARDEN_SCORE_SAVED', totalMinutes: world.calendar.totalMinutes }],
  };
}

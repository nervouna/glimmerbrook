import type { GardenPlayer } from '../audio/GardenPlayer';
import { NPC_IDS, type NpcId } from '../content/npcs';
import { builtPlan } from '../sim/projects';
import type { GuestId, GuestNote } from '../content/guests';
import {
  composeGarden, editScore, knownVoices, type GardenScore, type ScoreEdit, type ScoreSite,
} from '../sim/gardenScore';
import type { WorldState } from '../sim/state';

export type ScoreCommand = ScoreEdit | { part: NpcId } | { audition: GuestNote } |
  'play' | 'concert' | 'loop' | 'stop' | 'reset' | 'recall' | 'save';

export interface ScoreView {
  sites: ScoreSite[];
  voices: GuestId[];
  musicians: NpcId[];
  parts: NpcId[];
  curtainCall: boolean;
  draft: GardenScore;
  source: 'favorite' | 'generated' | 'draft';
  mode: 'preview' | 'concert' | null;
  loop: boolean;
  step: number;
  hasFavorite: boolean;
  saving: boolean;
  failed: boolean;
}

export function openScore(world: WorldState): ScoreView {
  const { sites, score } = composeGarden(world);
  const favorite = world.gardenScore;
  const musicians = NPC_IDS.filter((id) => builtPlan(world.projects[id]));
  return {
    sites, voices: knownVoices(world),
    musicians, parts: musicians, curtainCall: false,
    draft: favorite ? { ...favorite, notes: [...favorite.notes] } : score,
    source: favorite ? 'favorite' : 'generated',
    mode: null, loop: false, step: -1, hasFavorite: !!favorite, saving: false, failed: false,
  };
}

export function runScore(
  world: WorldState, view: ScoreView, command: ScoreCommand, player: GardenPlayer,
): ScoreView {
  if (view.saving || (view.mode === 'concert' && command !== 'stop')) return view;
  if (command === 'loop') {
    player.setLoop(!view.loop);
    return { ...view, loop: !view.loop };
  }
  if (typeof command === 'object' && 'part' in command) {
    const { part } = command;
    if (!view.musicians.includes(part)) return view;
    const parts = view.parts.includes(part) ? view.parts.filter((id) => id !== part) : [...view.parts, part];
    return { ...view, parts, curtainCall: false };
  }
  const season = world.calendar.season;
  player.stop();
  const idle = { ...view, curtainCall: false, mode: null, step: -1, failed: false };
  switch (command) {
    case 'stop': return idle;
    case 'save': return { ...idle, saving: true };
    case 'play':
    case 'concert': {
      if (command === 'concert' && !view.sites.length) return idle;
      const parts = command === 'concert' ? view.parts : [];
      player.play(view.draft, season, command === 'play' && view.loop, parts);
      return { ...idle, mode: command === 'play' ? 'preview' : 'concert', step: 0 };
    }
    case 'recall': return { ...openScore(world), parts: view.parts, loop: view.loop };
    case 'reset': {
      const { sites, score } = composeGarden(world);
      return { ...idle, sites, draft: score, source: 'generated' };
    }
  }
  if ('audition' in command) {
    player.audition(command.audition, season);
    return idle;
  }
  const draft = editScore(world, view.draft, command);
  if (draft === view.draft) return idle;
  if ('step' in command && draft.notes[command.step]) player.audition(command.pitch, season);
  return { ...idle, draft, source: 'draft' };
}

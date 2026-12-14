import type { NpcId } from './npcs';
import type { GardenScore, ScoreSite } from '../sim/gardenScore';
import type { GuestVisit } from '../sim/guests';
import type { Season } from '../sim/state';

export interface Postcard {
  season: Season;
  minuteOfDay: number;
  sites: ScoreSite[];
  guests: GuestVisit[];
  parts: NpcId[];
  score: GardenScore;
}

export const EXAMPLE_POSTCARD: Postcard = {
  season: 'spring',
  minuteOfDay: 570,
  sites: [
    { x: 19, y: 9, design: 'bell_arch', tint: 'honey', rotation: 0 },
    { x: 21, y: 10, design: 'birdbath', tint: 'brook', rotation: 0 },
    { x: 25, y: 10, design: 'trellis', tint: 'rose', rotation: 1 },
    { x: 23, y: 11, design: 'berry_basket', tint: 'rose', rotation: 0 },
    { x: 24, y: 12, design: 'moss_lantern', tint: 'honey', rotation: 0 },
    { x: 20, y: 13, design: 'log_seat', tint: 'honey', rotation: 1 },
    { x: 22, y: 13, design: 'quilt', tint: 'brook', rotation: 1 },
    { x: 21, y: 15, design: 'reed_harp', tint: 'rose', rotation: 0 },
  ],
  guests: [
    { id: 'wren', x: 21, y: 10 },
    { id: 'hare', x: 23, y: 11 },
    { id: 'mouse', x: 22, y: 13 },
  ],
  parts: [],
  score: {
    bpm: 108,
    voice: 'wren',
    notes: [1, 3, 4, null, 5, null, 4, 3, 2, null, 3, 2, 1, 4, 1, null],
  },
};

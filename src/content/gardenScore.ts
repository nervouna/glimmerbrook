import type { GuestNote } from './guests';

export const PITCHES = [1, 2, 3, 4, 5] as const;
export const PHRASE: readonly (GuestNote | null)[] = [
  1, 2, 3, null, 5, 4, 3, null, 2, 4, null, 5, 3, 2, 1, null,
];
export const STEPS = PHRASE.length;
export const MIN_BPM = 60;
export const MAX_BPM = 144;

export const DUSK_DUET: readonly (GuestNote | null)[] = [
  1, null, 3, 4, 5, null, 4, 2, 3, null, 2, 3, 4, 2, 1, null,
];

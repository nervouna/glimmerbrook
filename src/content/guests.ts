import type { GardenDesign } from './garden';

export const GUEST_IDS = ['wren', 'hare', 'frog', 'owl', 'squirrel', 'mouse', 'gecko', 'bat'] as const;
export type GuestId = (typeof GUEST_IDS)[number];
export type GuestNote = 1 | 2 | 3 | 4 | 5;

type Neighbor = GardenDesign | 'watered' | 'ripe' | 'water' | 'planter' | 'fence' | 'path_stone';

interface GuestDefinition {
  perch: GardenDesign;
  needs: readonly [Neighbor, number][];
  call: readonly GuestNote[];
}

export const GUESTS: Record<GuestId, GuestDefinition> = {
  wren: { perch: 'birdbath', needs: [], call: [1, 3, 5, 3] },
  hare: { perch: 'berry_basket', needs: [['watered', 1]], call: [2, 2, 4, 1] },
  frog: { perch: 'reed_harp', needs: [['water', 2], ['moss_lantern', 3]], call: [1, 4, 2, 1] },
  owl: { perch: 'bell_arch', needs: [['fence', 2], ['moss_lantern', 3]], call: [4, 2, 2] },
  squirrel: { perch: 'log_seat', needs: [['trellis', 2], ['ripe', 3]], call: [3, 5, 4, 5, 1] },
  mouse: { perch: 'quilt', needs: [['berry_basket', 2], ['log_seat', 3]], call: [5, 3, 2, 3] },
  gecko: { perch: 'moss_lantern', needs: [['path_stone', 2], ['reed_harp', 3]], call: [3, 1, 3, 4] },
  bat: { perch: 'trellis', needs: [['planter', 2], ['watered', 1]], call: [5, 4, 1, 2, 5] },
};

export interface SeededRng {
  next(): number;
  nextInt(minInclusive: number, maxInclusive: number): number;
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
}

export function hashSeed(...parts: number[]): number {
  let hash = 2166136261 >>> 0;
  for (const part of parts) {
    hash ^= part | 0;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b) >>> 0;
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35) >>> 0;
  hash ^= hash >>> 16;
  return hash >>> 0;
}

export function createRng(seed: number): SeededRng {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const nextInt = (minInclusive: number, maxInclusive: number): number => {
    const min = Math.ceil(minInclusive);
    const max = Math.floor(maxInclusive);
    if (max <= min) {
      return min;
    }
    return min + Math.floor(next() * (max - min + 1));
  };

  const chance = (probability: number): boolean => {
    if (probability <= 0) {
      return false;
    }
    if (probability >= 1) {
      return true;
    }
    return next() < probability;
  };

  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) {
      throw new Error('Cannot pick from an empty array.');
    }
    const index = Math.floor(next() * items.length);
    const value = items[index];
    if (value === undefined) {
      throw new Error('RNG pick index out of range.');
    }
    return value;
  };

  return { next, nextInt, chance, pick };
}

export interface DeterministicRng {
  next(): number;
  nextInt(minInclusive: number, maxInclusive: number): number;
  pick<T>(arr: readonly T[]): T;
  shuffle<T>(arr: T[]): T[];
}

/**
 * Mulberry32 deterministic PRNG — identical sequence across Node & browser.
 */
export function createMulberry32(seed: number): DeterministicRng {
  let state = (seed >>> 0) || 0x9e3779b9;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const nextInt = (minInclusive: number, maxInclusive: number): number => {
    if (maxInclusive <= minInclusive) return minInclusive;
    return minInclusive + Math.floor(next() * (maxInclusive - minInclusive + 1));
  };
  const pick = <T>(arr: readonly T[]): T => arr[nextInt(0, arr.length - 1)];
  const shuffle = <T>(arr: T[]): T[] => {
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = nextInt(0, i);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  };
  return { next, nextInt, pick, shuffle };
}

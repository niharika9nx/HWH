// Seeded PRNG (mulberry32). Deterministic: same seed => same sequence.
// Never uses Math.random.
export function mulberry32(seed: number) {
  let s = seed >>> 0;
  function next(): number {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    randInt: (max: number) => Math.floor(next() * max),
    pick: <T>(arr: T[]): T => arr[Math.floor(next() * arr.length)],
    bool: (p: number) => next() < p,
    range: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
  };
}

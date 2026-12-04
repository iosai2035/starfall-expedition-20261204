// A small seeded random number generator (mulberry32) plus the helpers the sector
// builder uses: the same seed gives the same expedition, which is what makes the
// screenshot scenes repeatable and the fixed-seed playthrough fair.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number in [min, max). */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** An integer in [min, max]. */
export function rangeInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** One element of an array, uniformly. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}

/** One element of an array, weighted: `weights` are relative, in the same order. */
export function pickWeighted(random, items, weights) {
  let total = 0;
  for (const weight of weights) total += weight;
  let roll = random() * total;
  for (let i = 0; i < items.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}

/**
 * A deterministic 2D hash in [0, 1): the same (x, y, seed) always gives the same
 * value, which is how the starfield stays stable without storing every star.
 */
export function hash2d(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 974634721) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * A small seeded random source, so the same project always gets the same trees, cars and nudges (the plan must draw
 * the same building from the same numbers every time). Not for anything secret.
 */

/** A 32-bit hash of a text (FNV-1a). */
export function hashText(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A function that gives numbers from 0 (included) to 1 (not included), the same series for the same seed. */
export type RandomSource = () => number;

/** mulberry32: small, fast and good enough for placing trees. */
export function seededRandom(seed: number | string): RandomSource {
  let state = typeof seed === "string" ? hashText(seed) : seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number from `low` to `high`. */
export function between(random: RandomSource, low: number, high: number): number {
  return low + (high - low) * random();
}

/** One item of a list. */
export function pick<Item>(random: RandomSource, items: readonly Item[]): Item {
  const chosen = items[Math.floor(random() * items.length) % items.length];
  if (chosen === undefined) throw new Error("pick needs at least one item");
  return chosen;
}

// U4: which lessons Home's "Watch how it works" shows. At most five: the first-run tour first
// until it's watched, then the unwatched lessons, then the rest, each group shuffled once per
// day (seeded by the local date, so the row is stable all day and changes the next).

export const HOME_SAMPLES = 5;

/** FNV-1a over the text: a 32-bit seed. */
function seedOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32: a small seeded PRNG in [0, 1). */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The items in an order fixed by `day` (Fisher–Yates with the day's seed). */
export function dailyShuffle<T>(items: readonly T[], day: string): T[] {
  const out = [...items];
  const rand = prng(seedOf(day));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function pickHomeSamples<T extends { id: string; tour: boolean }>(all: readonly T[], watched: ReadonlySet<string>, day: string, n = HOME_SAMPLES): T[] {
  const tour = all.find((s) => s.tour && !watched.has(s.id));
  const rest = all.filter((s) => s !== tour);
  const fresh = dailyShuffle(rest.filter((s) => !watched.has(s.id)), `${day}/new`);
  const seen = dailyShuffle(rest.filter((s) => watched.has(s.id)), `${day}/seen`);
  return [...(tour ? [tour] : []), ...fresh, ...seen].slice(0, n);
}

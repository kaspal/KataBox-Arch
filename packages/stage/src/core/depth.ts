// Depth order for isometric items: further back (smaller x + y) first; anything stacked on a
// base (z > 0) after every ground item, so it is never hidden by its own base. Stable: equal
// keys keep their insertion order, so a scene draws the same way every time.

export interface Placed {
  x: number;
  y: number;
  z?: number;
}

export const STACK_OFFSET = 1000;

export function depthKey(o: Placed): number {
  return ((o.z ?? 0) > 0 ? STACK_OFFSET : 0) + o.x + o.y;
}

export function depthSort<T extends Placed>(items: readonly T[]): T[] {
  return items
    .map((o, i) => ({ o, i, k: depthKey(o) }))
    .sort((a, b) => a.k - b.k || a.i - b.i)
    .map((e) => e.o);
}

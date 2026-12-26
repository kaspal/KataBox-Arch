// Who may move: one large picture, or small ones in turns, or the one that is pointed at.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addMover } from "./moving";

describe("taking turns", () => {
  const undo: (() => void)[] = [];
  const add = (small: boolean) => {
    const el = document.createElement("div"), m = { el, moving: false };
    document.body.append(el);
    undo.push(addMover(el, small, (held) => (m.moving = !held)));
    return m;
  };
  const moving = (all: { moving: boolean }[]) => all.map((m) => (m.moving ? "x" : "-")).join("");
  beforeEach(() => {
    vi.useFakeTimers();
    // No observer: everything counts as on screen.
    vi.stubGlobal("IntersectionObserver", undefined);
  });
  afterEach(() => {
    undo.splice(0).forEach((f) => f());
    document.body.replaceChildren();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it("moves three small pictures at once, and every one of them in turn", () => {
    const all = Array.from({ length: 7 }, () => add(true)), seen = new Set<number>();
    for (let i = 0; i < 7; i++) {
      expect(all.filter((m) => m.moving)).toHaveLength(3);
      all.forEach((m, k) => m.moving && seen.add(k));
      vi.advanceTimersByTime(3600);
    }
    expect(seen.size).toBe(7);
  });
  it("keeps the one that is pointed at moving, alone", () => {
    const all = Array.from({ length: 4 }, () => add(true));
    all[3]!.el.dispatchEvent(new Event("pointerenter"));
    expect(moving(all)).toBe("---x");
    vi.advanceTimersByTime(20000);
    expect(moving(all)).toBe("---x");
    all[3]!.el.dispatchEvent(new Event("pointerleave"));
    expect(all.filter((m) => m.moving)).toHaveLength(3);
  });
  it("moves one large picture, and one small one beside it", () => {
    const first = add(false), small = [add(true), add(true)], second = add(false);
    expect(moving([first, second])).toBe("-x");
    expect(small.filter((m) => m.moving)).toHaveLength(1);
  });
});

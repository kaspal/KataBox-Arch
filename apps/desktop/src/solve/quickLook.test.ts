import { describe, expect, it } from "vitest";
import { placeBesideRow } from "@/solve/QuickLookPopover";

describe("the quick look's placement (screen 19)", () => {
  const H = 900;

  it("points at the row's centre, the panel sitting a little above it", () => {
    const row = { top: 400, height: 36 };
    const p = placeBesideRow(row, 480, H);
    expect(p.top + p.pointerY!).toBe(row.top + row.height / 2);
    expect(p.pointerY).toBeGreaterThan(22);
  });

  it("still points at the row when the panel is pushed up by the window's bottom", () => {
    const row = { top: 820, height: 36 };
    const p = placeBesideRow(row, 480, H);
    expect(p.top).toBe(H - 480 - 8);
    expect(p.top + p.pointerY!).toBe(838);
  });

  it("has no pointer when the row is beyond the clamped panel", () => {
    expect(placeBesideRow({ top: 2, height: 10 }, 480, H).pointerY).toBeNull();
    expect(placeBesideRow({ top: 880, height: 36 }, 860, H).pointerY).toBeNull();
  });

  it("points at every row of a long list, wherever the row is", () => {
    for (let top = 40; top < 860; top += 37) {
      const p = placeBesideRow({ top, height: 36 }, 420, H);
      if (p.pointerY != null) expect(p.top + p.pointerY).toBe(top + 18);
      else expect(top + 18 - p.top < 22 || top + 18 - p.top > 420 - 22).toBe(true);
    }
  });
});

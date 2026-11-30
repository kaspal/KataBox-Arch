import { describe, expect, it } from "vitest";
import { containBox } from "@/scenes/containTags";

describe("containBox (C0: tags inside the thumbnail frame)", () => {
  const view = { x: 0, y: 0, width: 100, height: 50 };
  it("leaves the fit alone when every tag is inside", () => {
    expect(containBox(view, [{ x: 10, y: 10, width: 20, height: 8 }], 4)).toBeNull();
  });
  it("widens upward and sideways to hold a grown tag, with padding", () => {
    expect(containBox(view, [{ x: -8, y: -30, width: 40, height: 20 }], 4)).toEqual({ x: -12, y: -34, width: 112, height: 84 });
  });
  it("holds several tags at once", () => {
    const b = containBox(view, [{ x: 90, y: 0, width: 30, height: 10 }, { x: 0, y: 45, width: 10, height: 10 }], 0)!;
    expect(b).toEqual({ x: 0, y: 0, width: 120, height: 55 });
  });
});

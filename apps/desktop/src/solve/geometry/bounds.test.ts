import { expect, it } from "vitest";
import { fitBox } from "@/solve/geometry/bounds";

it("fits a box with a zoom floor callers can lower", () => {
  const tall = { x: 0, y: 0, w: 200, h: 1200 };
  expect(fitBox(tall, { w: 200, h: 160 }, 12).zoom).toBe(0.3);
  expect(fitBox(tall, { w: 200, h: 160 }, 12, 0.1).zoom).toBeCloseTo((160 - 24) / 1200);
});

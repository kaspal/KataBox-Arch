// Enough of a 2D context for the diagram engine to lay out and "draw" in a test: text is about
// as wide as Inter's.
import { vi } from "vitest";
import { Flow, type FlowOptions } from "@/flow/flow";

/** Every text written on a fake canvas since `fakeCanvas()`, with the canvas it went to. */
export const written: { canvas: unknown; text: string }[] = [];

const context = (canvas: unknown) =>
  new Proxy({ canvas } as Record<string, unknown>, {
    get: (o, k: string) => (k in o ? o[k] : k === "fillText" ? (text: string) => void written.push({ canvas, text }) : k === "measureText" ? (s: string) => ({ width: s.length * 7 }) : k.startsWith("create") ? () => ({ addColorStop: () => {} }) : () => {}),
    set: (o, k: string, v) => ((o[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;

/** From here on every canvas has the fake context. */
export function fakeCanvas(): void {
  written.length = 0;
  if (typeof Path2D === "undefined") vi.stubGlobal("Path2D", class { constructor() { return new Proxy(this, { get: () => () => {} }); } });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    return context(this) as never;
  });
}

export function fakeFlow(options: Partial<FlowOptions> = {}): Flow {
  fakeCanvas();
  return new Flow(document.createElement("canvas"), { glyph: () => null, ...options });
}

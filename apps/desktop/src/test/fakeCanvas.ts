// Enough of a 2D context for the diagram engine to lay out and "draw" in a test: text is about
// as wide as Inter's.
import { vi } from "vitest";
import { Flow, type FlowOptions } from "@/flow/flow";

const context = (canvas: unknown) =>
  new Proxy({ canvas } as Record<string, unknown>, {
    get: (o, k: string) => (k in o ? o[k] : k === "measureText" ? (s: string) => ({ width: s.length * 7 }) : k.startsWith("create") ? () => ({ addColorStop: () => {} }) : () => {}),
    set: (o, k: string, v) => ((o[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;

export function fakeFlow(options: Partial<FlowOptions> = {}): Flow {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    return context(this) as never;
  });
  return new Flow(document.createElement("canvas"), { glyph: () => null, ...options });
}

// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Stage, type SceneFn } from "./Stage";
import { Scene, SHAPES, layersOf } from "../index";
import type { FitDeps } from "../runtime/fit";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const scene: SceneFn = ({ theme, step }) => {
  const sc = new Scene(theme);
  sc.prism({ x: 0, y: 0, ring: SHAPES.hex(1), h: 1, fam: "blue", label: `step ${step}` });
  const path = sc.wire([-3, 0], [0, 0]);
  return { layers: layersOf(sc.build()), streams: [{ path, n: 3, col: theme.pkt.req, rate: 0.5 }], alt: `A service, step ${step}` };
};

const hidden: FitDeps = { observe: () => () => {}, frame: () => 0, cancelFrame: () => {} };

function render(el: React.ReactElement) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(el));
  return { host, rerender: (e: React.ReactElement) => act(() => root.render(e)), unmount: () => act(() => root.unmount()) };
}

describe("<Stage>", () => {
  it("draws the scene, labels it with its text alternative, and redraws on a step change", () => {
    const r = render(<Stage scene={scene} theme="paper" step={0} fitDeps={hidden} />);
    const svg = r.host.querySelector("svg")!;
    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.getAttribute("aria-label")).toBe("A service, step 0");
    expect(svg.querySelector("title")?.textContent).toBe("A service, step 0");
    expect(svg.innerHTML).toContain("step 0");
    expect(svg.innerHTML).toContain("stg-paper-blue");
    r.rerender(<Stage scene={scene} theme="ink" step={1} fitDeps={hidden} />);
    expect(svg.innerHTML).toContain("step 1");
    expect(svg.innerHTML).toContain("stg-ink-blue");
    expect(svg.getAttribute("data-theme")).toBe("ink");
    r.unmount();
  });

  it("shows a still frame in reduced motion: no packets", () => {
    const r = render(<Stage scene={scene} theme="blueprint" reducedMotion fitDeps={hidden} />);
    const svg = r.host.querySelector("svg")!;
    expect(svg.getAttribute("data-still")).toBe("true");
    expect(svg.querySelectorAll("circle[cx]").length).toBe(0);
    r.unmount();
  });

  it("uses a fixed viewBox when given (no measuring)", () => {
    const r = render(<Stage scene={scene} theme="paper" viewBox="0 0 10 10" fitDeps={hidden} />);
    expect(r.host.querySelector("svg")!.getAttribute("viewBox")).toBe("0 0 10 10");
    r.unmount();
  });
});

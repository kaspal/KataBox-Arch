// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { reactAttr, toReact, VNodeView } from "./vnode";
import { h, g, toSvgString } from "../core/vnode";
import { tile2 } from "../core/flat";
import { floorEdges } from "../core/edges";
import { PAPER } from "../core/theme";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** jsdom writes style colours as rgb(); compare through it. */
function css(colour: string) {
  const e = document.createElement("i");
  e.style.color = colour;
  return e.style.color;
}

function draw(el: React.ReactElement) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(<svg>{el}</svg>));
  return { svg: host.querySelector("svg")!, rerender: (e: React.ReactElement) => act(() => root.render(<svg>{e}</svg>)) };
}

describe("toReact", () => {
  it("maps attribute names to React's", () => {
    expect(reactAttr("stroke-width")).toBe("strokeWidth");
    expect(reactAttr("text-anchor")).toBe("textAnchor");
    expect(reactAttr("class")).toBe("className");
    expect(reactAttr("data-tile")).toBe("data-tile");
    expect(reactAttr("aria-hidden")).toBe("aria-hidden");
  });

  it("renders the same SVG as the display list (edges, with text)", () => {
    const node = floorEdges(PAPER, [{ a: [0, 0], b: [2, 1], arrow: true, label: "5", fam: "green" }]);
    const { svg } = draw(toReact(node));
    const host = document.createElement("div");
    host.innerHTML = `<svg>${toSvgString(node)}</svg>`;
    const want = host.querySelector("svg")!;
    const shape = (s: SVGSVGElement) =>
      [...s.querySelectorAll("*")].map((e) => [e.tagName, ...[...e.attributes].map((a) => `${a.name}=${a.value}`).sort()].join(" "));
    // Numbers can be written differently (toSvgString rounds to 2 decimals).
    const round = (x: string) => x.replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n) * 10) / 10));
    expect(shape(svg).map(round)).toEqual(shape(want).map(round));
    expect(svg.querySelector("text")!.textContent).toBe("5");
  });

  it("moves paint into style, merges a transition, appends children and keeps keys", () => {
    const t = tile2(PAPER, 0, 0, { fam: "blue", w: 30, h: 30 });
    const el = toReact(t, { paintAsStyle: true, style: { transition: "fill 200ms" }, children: <text>9</text>, key: "a" });
    expect(el.key).toBe("a");
    const { svg } = draw(el);
    const face = svg.querySelector("rect")!;
    expect(face.getAttribute("fill")).toBeNull();
    expect(face.style.fill).toBe(css(PAPER.fam.blue[1]));
    expect(face.style.transition).toContain("fill");
    expect(face.getAttribute("stroke-width")).toBe("1.8");
    expect(svg.querySelector("path")!.style.fill).toBe(css(PAPER.fam.blue[2]));
    // The group has no paint, so no style; the app's child comes last.
    expect(svg.querySelector("g")!.getAttribute("style")).toBeNull();
    expect(svg.querySelector("g")!.lastElementChild!.tagName).toBe("text");
  });

  it("<VNodeView> updates in place when the node changes (keyed React elements)", () => {
    const a = g({ class: "x" }, [h("circle", { cx: 1, cy: 1, r: 2, fill: "red" })]);
    const b = g({ class: "x" }, [h("circle", { cx: 5, cy: 1, r: 2, fill: "red" })]);
    const r = draw(<VNodeView node={a} />);
    const before = r.svg.querySelector("circle");
    r.rerender(<VNodeView node={b} />);
    const after = r.svg.querySelector("circle")!;
    expect(after).toBe(before);
    expect(after.getAttribute("cx")).toBe("5");
  });
});

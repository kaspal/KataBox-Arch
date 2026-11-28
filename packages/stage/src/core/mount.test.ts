// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { h, mount, toSvgString } from "./vnode";

const svg = () => document.createElementNS("http://www.w3.org/2000/svg", "svg");

/** jsdom writes `<rect></rect>`; the display list writes `<rect/>`. */
const normalise = (html: string) => html.replace(/ xmlns="[^"]*"/g, "").replace(/<(\w+)([^>]*)><\/\1>/g, "<$1$2/>");

describe("mount", () => {
  it("keeps elements built from the same VNode, patches layer groups, rebuilds what changed", () => {
    const root = svg();
    const a = { ...h("circle", { r: 1 }), keep: true };
    const b = { ...h("circle", { r: 2 }), keep: true };
    mount(root, [h("g", { class: "layer" }, [a, b])]);
    const layer = root.firstElementChild!;
    const [ea, eb] = Array.from(layer.children);
    const c = { ...h("circle", { r: 3 }), keep: true };
    mount(root, [h("g", { class: "layer", "data-step": 2 }, [a, c])]);
    expect(root.firstElementChild).toBe(layer);
    expect(layer.getAttribute("data-step")).toBe("2");
    expect(layer.children[0]).toBe(ea);
    expect(layer.children[1]).not.toBe(eb);
    expect(layer.children[1]!.getAttribute("r")).toBe("3");
    mount(root, [h("g", { class: "layer" }, [a])]);
    expect(layer.children).toHaveLength(1);
    expect(layer.hasAttribute("data-step")).toBe(false);
  });

  it("matches the serialised display list after any sequence of steps", () => {
    const root = svg();
    const step = (k: number) => [h("g", {}, Array.from({ length: (k % 4) + 1 }, (_, i) => h("rect", { x: i, y: k })))];
    for (let k = 0; k < 10; k++) {
      mount(root, step(k));
      expect(normalise(root.innerHTML)).toBe(step(k).map(toSvgString).join(""));
    }
  });
});

import { describe, expect, it } from "vitest";
import { floorEdge, floorEdges } from "./edges";
import { tile2, tileDrop } from "./flat";
import { Scene, layersOf } from "./scene";
import { PAPER } from "./theme";
import { P } from "./projection";
import { toSvgString } from "./vnode";
import { SHAPES } from "./outline";

describe("floor edges", () => {
  it("draws a straight line between ground points, at any angle", () => {
    const [line] = floorEdge(PAPER, [0, 0], [3, 1]);
    const [x2, y2] = P(3, 1, 0.02);
    expect(line!.tag).toBe("line");
    expect(line!.attrs.x2).toBeCloseTo(x2);
    expect(line!.attrs.y2).toBeCloseTo(y2);
    expect(line!.attrs.stroke).toBe(PAPER.ink);
    expect(line!.attrs["stroke-width"]).toBe(2);
    expect(line!.attrs.opacity).toBe(0.8);
  });

  it("a family colours and thickens it; opacity and width can be set", () => {
    const [line] = floorEdge(PAPER, [0, 0], [1, 0], { fam: "orange", opacity: 0.35 });
    expect(line!.attrs.stroke).toBe(PAPER.fam.orange[2]);
    expect(line!.attrs["stroke-width"]).toBe(4);
    expect(line!.attrs.opacity).toBe(0.35);
    expect(floorEdge(PAPER, [0, 0], [1, 0], { width: 3 })[0]!.attrs["stroke-width"]).toBe(3);
  });

  it("puts the arrowhead short of the target, pointing at it", () => {
    const nodes = floorEdge(PAPER, [0, 0], [4, 0], { arrow: true });
    const poly = nodes.find((n) => n.tag === "polygon")!;
    const [bx, by] = P(4, 0, 0.02);
    const tip = String(poly.attrs.points).split(" ")[0]!.split(",").map(Number) as [number, number];
    // 22 px short of the target by default, along the edge.
    expect(Math.hypot(bx - tip[0], by - tip[1])).toBeCloseTo(22, 0);
    expect(poly.attrs.fill).toBe(PAPER.ink);
    const far = floorEdge(PAPER, [0, 0], [4, 0], { arrow: true, inset: 40 }).find((n) => n.tag === "polygon")!;
    const t2 = String(far.attrs.points).split(" ")[0]!.split(",").map(Number) as [number, number];
    expect(Math.hypot(bx - t2[0], by - t2[1])).toBeCloseTo(40, 0);
  });

  it("labels the middle", () => {
    const text = floorEdge(PAPER, [0, 0], [2, 2], { label: "7" }).find((n) => n.tag === "text")!;
    const [mx, my] = P(1, 1, 0.02);
    expect(text.text).toBe("7");
    expect(text.attrs.x).toBeCloseTo(mx);
    expect(text.attrs.y).toBeCloseTo(my - 4);
  });

  it("groups several edges, and scenes draw them first in the wires layer", () => {
    const grp = floorEdges(PAPER, [
      { a: [0, 0], b: [1, 0] },
      { a: [1, 0], b: [1, 1], arrow: true },
    ]);
    expect(grp.attrs.class).toBe("stg-edges");
    expect(grp.children.map((c) => c.tag)).toEqual(["line", "line", "polygon"]);

    const sc = new Scene(PAPER);
    sc.prism({ x: 0, y: 0, ring: SHAPES.cyl(0.4), h: 0.4, fam: "blue" });
    sc.edge([0, 0], [2, 0], { arrow: true });
    sc.wire([0, 0], [0, 3]);
    const wires = sc.build().wires;
    expect(wires.children[0]!.attrs.class).toBe("stg-edges");
    expect(wires.children.length).toBeGreaterThan(1);
  });

  it("leaves scenes without edges exactly as before", () => {
    const sc = new Scene(PAPER);
    sc.prism({ x: 0, y: 0, ring: SHAPES.hex(1), h: 1, fam: "blue" });
    sc.wire([-2, 0], [0, 0]);
    const svg = layersOf(sc.build()).map(toSvgString).join("");
    expect(svg).not.toContain("stg-edges");
  });
});

describe("tile2", () => {
  it("draws the drop as a path and the face as the only rect, with the family shades", () => {
    const t = tile2(PAPER, 10, 20, { fam: "violet", w: 40, h: 40 });
    expect(t.attrs["data-tile"]).toBe("violet");
    expect(t.attrs.opacity).toBe(1);
    const [drop, face] = t.children;
    expect(drop!.tag).toBe("path");
    expect(drop!.attrs.fill).toBe(PAPER.fam.violet[2]);
    expect(face!.tag).toBe("rect");
    expect(face!.attrs).toMatchObject({ x: 10, y: 20, width: 40, height: 40, rx: 10, fill: PAPER.fam.violet[1], stroke: PAPER.ink, "stroke-width": 1.8 });
    expect(face!.attrs["stroke-dasharray"]).toBeUndefined();
    // The drop reaches tileDrop below the face's bottom edge.
    expect(String(drop!.attrs.d)).toContain(`v${40 - 20 + tileDrop(40)}`);
  });

  it("top shade, dashed, strong, faded and a custom radius", () => {
    const t = tile2(PAPER, 0, 0, { fam: "orange", w: 80, h: 20, rx: 6, shade: "top", dash: "4 3", strong: true, dim: true });
    const face = t.children[1]!;
    expect(face.attrs).toMatchObject({ rx: 6, fill: PAPER.fam.orange[0], "stroke-width": 2.6, "stroke-dasharray": "4 3" });
    expect(t.attrs.opacity).toBe(0.45);
    expect(tileDrop(10)).toBe(2);
    expect(tileDrop(200)).toBe(5);
  });
});

import { describe, expect, it } from "vitest";
import type { Design } from "@/bindings";
import type { Diagram } from "@/flow";
import { likeThePicture } from "./sandbox";

const node = (id: string, kind: string) => ({ id, kind, flavour: "generic", label: "", position: { x: 5, y: 5 }, props: {}, group_id: null });
const design = (nodes: [string, string][], edges: [string, string][] = []) => ({ id: "d", name: "d", nodes: nodes.map(([i, k]) => node(i, k)), edges: edges.map(([from, to]) => ({ id: `${from}-${to}`, from, to, protocol: "http" })), groups: [], notes: [], problem_id: null, viewport: { x: 0, y: 0, zoom: 1 } }) as unknown as Design;
const picture = (parts: [string, string, number, number][]) => ({ parts: parts.map(([id, kind, x, y]) => ({ id, kind, x: x * 40, y: y * 40, name: id })), wires: [] }) as unknown as Diagram;
const at = (d: Design, id: string) => d.nodes.find((n) => n.id === id)!.position;

describe("a design laid out like the picture", () => {
  it("puts each part where the picture has it, by name first and then by kind", () => {
    const out = likeThePicture(design([["users", "client"], ["b", "app"], ["a", "app"]]), picture([["people", "client", 0, 2], ["a", "app", 4, 0], ["x", "app", 4, 4]]));
    expect(at(out, "a").y).toBe(0);
    expect(at(out, "b").y).toBeGreaterThan(at(out, "users").y);
    expect(at(out, "users").x).toBe(0);
    expect(at(out, "a").x).toBe(at(out, "b").x);
  });
  it("finds a free place beside its neighbour for a part the picture leaves out", () => {
    const out = likeThePicture(design([["users", "client"], ["a", "app"], ["db", "sql"]], [["users", "a"], ["a", "db"]]), picture([["users", "client", 0, 0], ["a", "app", 4, 0]]));
    const places = out.nodes.map((n) => `${n.position.x},${n.position.y}`);
    expect(new Set(places).size).toBe(3);
    expect(Math.abs(at(out, "db").x - at(out, "a").x)).toBeLessThan(500);
  });
  it("leaves a design alone when the picture shows another system", () => {
    const d = design([["users", "client"], ["a", "app"], ["db", "sql"], ["q", "queue"]]);
    expect(likeThePicture(d, picture([["users", "client", 0, 0]]))).toBe(d);
  });
});

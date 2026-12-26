// A5: the empty canvas's starters and the library folding while a design is open.
import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { useEditor } from "@/solve/store";
import { STARTERS, starterDesign } from "@/solve/EmptyCanvas";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

describe("the empty canvas (screen 15)", () => {
  it("offers three starter systems and inserts one as an ordinary design", async () => {
    act(() => useEditor.getState().newDesign("Empty"));
    const { user } = renderApp("/sandbox");
    const start = await screen.findByTestId("starter-web-db");
    expect(screen.getByText("Drop a component here")).toBeInTheDocument();
    await user.click(start);
    await waitFor(() => expect(useEditor.getState().doc.nodes.map((n) => n.kind)).toEqual(["client", "lb", "app", "sql"]));
    expect(useEditor.getState().doc.edges.map((e) => e.protocol)).toEqual(["http", "http", "query"]);
    await waitFor(() => expect(screen.queryByTestId("empty-canvas")).not.toBeInTheDocument());
  });

  it("focuses the library search on / and still opens the palette on Ctrl K (F3)", async () => {
    act(() => useEditor.getState().newDesign("Empty"));
    const { user } = renderApp("/sandbox");
    await screen.findByTestId("empty-canvas");
    await user.keyboard("/");
    expect(screen.getByTestId("library-search")).toHaveFocus();
    expect(screen.getByTestId("library-search")).toHaveValue("");
    await user.keyboard("{Escape}");
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("{Control>}k{/Control}");
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("builds starters from valid kinds with fresh ids each time", () => {
    for (const s of STARTERS) {
      const a = starterDesign(s, "a"),
        b = starterDesign(s, "b");
      expect(a.nodes.map((n) => n.id)).not.toEqual(b.nodes.map((n) => n.id));
      expect(a.edges.every((e) => a.nodes.some((n) => n.id === e.from) && a.nodes.some((n) => n.id === e.to))).toBe(true);
    }
  });
});

describe("the library while a design is open (screen 21)", () => {
  it("folds to a strip of tiles that still add components, and opens on request", async () => {
    act(() => useEditor.getState().load(starterDesign(STARTERS[0]!, "fold"), null));
    const { user } = renderApp("/sandbox");
    const strip = await screen.findByTestId("library-strip");
    expect(strip.querySelectorAll('[data-testid="library-row"]').length).toBeGreaterThan(40);
    expect(strip.querySelector('[data-kind="queue"]')).toHaveAttribute("draggable", "true");
    await user.click(screen.getByTestId("library-open"));
    expect(await screen.findByRole("searchbox", { name: /search/i })).toBeInTheDocument();
    expect(screen.queryByTestId("library-strip")).not.toBeInTheDocument();
  });
});

describe("2D and Iso (D4)", () => {
  it("shows the same design from both sides, to edit in both, and keeps the choice per screen", async () => {
    act(() => useEditor.getState().load(starterDesign(STARTERS[1]!, "iso"), null));
    const { user } = renderApp("/sandbox");
    const canvas = await screen.findByTestId("canvas");
    expect(canvas).toHaveAttribute("data-canvas-view", "2d");
    const before = useEditor.getState().doc;
    await user.click(screen.getByRole("radio", { name: "Iso" }));
    expect(canvas).toHaveAttribute("data-canvas-view", "iso");
    expect(await screen.findAllByTestId("iso-part")).toHaveLength(4);
    // Looking changes nothing.
    expect(useEditor.getState().doc).toBe(before);
    expect(localStorage.getItem("katabox-arch.view.sandbox")).toBe("watch");
    await user.click(screen.getByRole("radio", { name: "2D" }));
    expect(canvas).toHaveAttribute("data-canvas-view", "2d");
  });
});

describe("the stage's Iso drawing (samples, exports)", () => {
  it("builds one shape per card, with load and badges only while running", async () => {
    const { isoScene } = await import("@/solve/IsoView");
    const { PAPER, toSvgString } = await import("@katabox/stage");
    const d = starterDesign(STARTERS[1]!, "s");
    const idle = isoScene(d.nodes, d.edges, {}, false, (n) => n.kind)({ theme: PAPER });
    const ids = d.nodes.filter((n) => n.kind !== "client").map((n) => n.id);
    const svg = idle.layers.map(toSvgString).join("");
    for (const id of ids) expect(svg).toContain(`data-id="${id}"`);
    expect(svg).not.toContain("stg-badge");
    const health = Object.fromEntries(ids.map((id) => [id, { util: 90, queue: 0, down: false, overloaded: true }]));
    const live = isoScene(d.nodes, d.edges, health, true, (n) => n.kind)({ theme: PAPER });
    expect(live.layers.map(toSvgString).join("")).toContain("90%");
    expect(live.streams).toHaveLength(d.edges.length);
  });
});

describe("the player's spotlight on the stage (A6)", () => {
  it("dims every card outside the focus", async () => {
    const { isoScene } = await import("@/solve/IsoView");
    const { PAPER, toSvgString } = await import("@katabox/stage");
    const d = starterDesign(STARTERS[1]!, "f");
    const db = d.nodes.find((n) => n.kind === "sql")!.id;
    const out = isoScene(d.nodes, d.edges, {}, false, (n) => n.kind, new Set([db]))({ theme: PAPER });
    const svg = out.layers.map(toSvgString).join("");
    expect(svg).toMatch(new RegExp(`<g data-id="${db}">`));
    for (const n of d.nodes.filter((x) => x.kind !== "client" && x.id !== db)) expect(svg).toContain(`data-id="${n.id}" opacity="0.35"`);
  });
});

describe("Watch · Iso on a large design (R2, R4)", () => {
  const grid = (cols: number, rows: number, dx: number, dy: number) =>
    Array.from({ length: cols * rows }, (_, i) => ({ id: `n${i}`, position: { x: (i % cols) * dx, y: Math.floor(i / cols) * dy } }));

  it("spaces columns and rows evenly, whatever the 2D gaps, keeping order", async () => {
    const { isoLayout, ISO_GAP } = await import("@/solve/IsoView");
    const at = isoLayout(grid(6, 3, 300, 90));
    const p = (i: number) => at.get(`n${i}`)!;
    expect(p(1)[0] - p(0)[0]).toBeCloseTo(ISO_GAP);
    expect(p(6)[1] - p(0)[1]).toBeCloseTo(ISO_GAP);
    expect(p(5)[0]).toBeGreaterThan(p(4)[0]);
    // One row: the other axis keeps the 2D proportions.
    const row = isoLayout(grid(3, 1, 200, 0));
    expect(row.get("n1")![0] - row.get("n0")![0]).toBeCloseTo(ISO_GAP);
  });

  it("names every card on a tag (long names end in …) and keeps faces to the icon", async () => {
    const { isoScene } = await import("@/solve/IsoView");
    const { PAPER, toSvgString } = await import("@katabox/stage");
    const nodes = grid(6, 3, 300, 90).map((n, i) => ({ ...n, kind: i === 0 ? "client" : "app", label: i === 1 ? "A very long application server" : `card ${i}` }));
    const svg = isoScene(nodes, [], {}, false, (n) => n.label)({ theme: PAPER }).layers.map(toSvgString).join("");
    expect(svg.match(/class="stg-name"/g)).toHaveLength(nodes.length);
    expect(svg).toContain(">A very long a…</text>");
    expect(svg).toContain(">card 17</text>");
    expect(svg).not.toContain("JetBrains Mono,ui-monospace,monospace\" fill=\"#26231f\">card");
  });

  it("A8.2: a dense design tags only the cards that matter (hovered, selected, hot)", async () => {
    const { isoScene, isHot, DENSE_CARDS } = await import("@/solve/IsoView");
    const { PAPER, toSvgString } = await import("@katabox/stage");
    const nodes = grid(5, 3, 300, 90).map((n, i) => ({ ...n, kind: i === 0 ? "client" : "app", label: `card ${i}` }));
    expect(nodes.length).toBeGreaterThanOrEqual(DENSE_CARDS);
    const keep = new Set(["n3", "n7"]);
    const svg = isoScene(nodes, [], {}, false, (n) => n.label, null, (id) => keep.has(id))({ theme: PAPER }).layers.map(toSvgString).join("");
    // The client crowd keeps its tag; of the prisms only the two kept ones have one.
    expect(svg.match(/class="stg-name"/g)).toHaveLength(1 + keep.size);
    expect(svg).toContain(">card 3</text>");
    expect(svg).not.toContain(">card 4</text>");
    expect(isHot({ util: 90, queue: 0, down: false, overloaded: false })).toBe(true);
    expect(isHot({ util: 40, queue: 0, down: true, overloaded: false })).toBe(true);
    expect(isHot({ util: 40, queue: 0, down: false, overloaded: false })).toBe(false);
  });
});

describe("F5 · Iso tags never overlap", () => {
  it("leaves out a tag that would cover another, keeping pinned ones, at any card count", async () => {
    const { declutter } = await import("@/solve/IsoView");
    const nodes = [
      { id: "a", kind: "app", label: "Orders API" },
      { id: "b", kind: "sql", label: "Orders DB" },
      { id: "c", kind: "cache", label: "Far away" },
    ];
    const at = new Map<string, [number, number]>([
      ["a", [0, 0]],
      ["b", [0.2, 0.1]],
      ["c", [9, 9]],
    ]);
    const name = (n: { label: string }) => n.label;
    const free = declutter(nodes, at as never, {}, false, name);
    expect(free.has("c")).toBe(true);
    expect([free.has("a"), free.has("b")].filter(Boolean)).toHaveLength(1);
    const pinned = declutter(nodes, at as never, {}, false, name, null, (id) => id === "b");
    expect(pinned.has("b")).toBe(true);
    expect(pinned.has("a")).toBe(false);
  });

  it("sizes tags as the stage will: a small view grows them, so more are left out", async () => {
    const { declutter, tagScale } = await import("@/solve/IsoView");
    const nodes = [0, 1, 2, 3].map((i) => ({ id: `n${i}`, kind: "app", label: `Service ${i}` }));
    const at = new Map(nodes.map((n, i) => [n.id, [i * 2.2, 0] as [number, number]]));
    const xs = [...at.values()].map((p) => p[0]),
      ys = [...at.values()].map((p) => p[1]);
    const big = tagScale(xs, ys, { width: 4000, height: 3000 });
    const small = tagScale(xs, ys, { width: 300, height: 200 });
    expect(big).toBe(1);
    expect(small).toBeGreaterThan(1);
    const name = (n: { label: string }) => n.label;
    expect(declutter(nodes, at as never, {}, false, name, null, null, small).size).toBeLessThan(declutter(nodes, at as never, {}, false, name, null, null, big).size);
  });
});

describe("A8.2 · Watch · Iso pan and zoom", () => {
  it("zooms with the buttons and resets", async () => {
    const { renderWithProviders } = await import("@/test/renderApp");
    const { IsoView } = await import("@/solve/IsoView");
    const { fireEvent, within } = await import("@testing-library/react");
    act(() => useEditor.getState().load(starterDesign(STARTERS[0]!), null));
    renderWithProviders(<IsoView />);
    const view = await screen.findByTestId("iso-view");
    const zoom = within(view).getByTestId("iso-zoom");
    expect(zoom).toHaveAttribute("data-zoom", "1.00");
    fireEvent.click(within(view).getByRole("button", { name: "Zoom in" }));
    expect(zoom).toHaveAttribute("data-zoom", "1.25");
    fireEvent.click(within(view).getByRole("button", { name: "Reset the view" }));
    expect(zoom).toHaveAttribute("data-zoom", "1.00");
    await waitFor(() => expect(within(view).getByRole("button", { name: "Reset the view" })).toBeDisabled());
  });
});

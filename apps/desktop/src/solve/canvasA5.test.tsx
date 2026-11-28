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

describe("Edit · 2D / Watch · Iso (D5)", () => {
  it("draws the same design on the stage and keeps the choice per screen", async () => {
    act(() => useEditor.getState().load(starterDesign(STARTERS[1]!, "iso"), null));
    const { user } = renderApp("/sandbox");
    await user.click(await screen.findByRole("radio", { name: "Watch · Iso" }));
    const iso = await screen.findByTestId("iso-view");
    expect(iso.querySelector('svg[role="img"]')).toHaveAttribute("aria-label", "The design on the stage: 4 components.");
    expect(screen.queryByTestId("canvas")).not.toBeInTheDocument();
    expect(localStorage.getItem("katabox-arch.view.sandbox")).toBe("watch");
    await user.click(screen.getByRole("radio", { name: "Edit · 2D" }));
    expect(await screen.findByTestId("canvas")).toBeInTheDocument();
  });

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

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

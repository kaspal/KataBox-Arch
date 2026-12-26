// The quiet check in the editor: when it asks, what it shows, and where it says nothing.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import type { Design, QuietCheck } from "@/bindings";
import { useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { STARTERS, starterDesign } from "@/solve/EmptyCanvas";
import { forgetQuiet, REST_MS, useQuiet } from "@/solve/quiet/quietStore";
import { undo, useEditor } from "@/solve/store";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

const design = starterDesign(STARTERS[1]!, "q");
const id = (kind: string) => design.nodes.find((n) => n.kind === kind)!.id;
const fixed: Design = { ...design, nodes: [...design.nodes, { ...design.nodes[3]!, id: "cache-1", kind: "cache", flavour: "redis", position: { x: 300, y: 340 } }], edges: [...design.edges, { id: "e9", from: id("app"), to: "cache-1", protocol: "query" }] };
const answer: QuietCheck = {
  loads: [{ id: id("sql"), util: 78, overloaded: false }],
  cost_month: 565,
  busiest: { id: id("sql"), util: 78 },
  tip: { fact: { rule: "no_cache", part: id("sql"), util: 78, reads_pct: 96 }, fix: { kind: "add_cache", design: fixed } },
} as QuietCheck;
const asks = () => vi.mocked(fake().api.quietCheck);

afterEach(() => {
  act(() => {
    forgetQuiet();
    useQuiet.setState({ away: new Set() });
  });
});

describe("the quiet check", () => {
  it("asks once the design rests, shows loads, cost and one tip; the button is one undo step", async () => {
    asks().mockResolvedValue(answer);
    act(() => useEditor.getState().load(design, null));
    const { user } = renderApp("/sandbox");
    const bar = await screen.findByTestId("tip-bar", {}, { timeout: REST_MS + 2000 });
    expect(asks()).toHaveBeenCalledTimes(1);
    expect(asks().mock.calls[0]![1]).toBeNull();
    expect(bar).toHaveTextContent("It is 78% busy on a normal day. 96% of the requests are reads");
    expect(screen.getByTestId("design-size")).toHaveTextContent("4 parts, $565 a month");
    act(() => useEditor.getState().setSelection([id("sql")]));
    expect(await screen.findByTestId("inspector-busy")).toHaveTextContent("Busy on a normal day78%");
    await user.click(within(bar).getByRole("button", { name: "Add a cache" }));
    expect(useEditor.getState().doc.nodes).toHaveLength(5);
    expect(screen.queryByTestId("tip-bar")).not.toBeInTheDocument();
    act(() => undo());
    expect(useEditor.getState().doc.nodes).toHaveLength(4);
  });

  it("does not ask again when a part only moves, and stops a check the design outran", async () => {
    let done: (v: QuietCheck) => void = () => {};
    asks().mockImplementation(() => new Promise((r) => (done = r)));
    act(() => useEditor.getState().load(design, null));
    renderApp("/sandbox");
    await waitFor(() => expect(asks()).toHaveBeenCalledTimes(1), { timeout: REST_MS + 2000 });
    act(() => useEditor.getState().moveItems([{ id: id("app"), position: { x: 40, y: 170 } }]));
    expect(fake().api.quietStop).not.toHaveBeenCalled();
    act(() => useEditor.getState().setProp(id("app"), "instances", 6));
    expect(fake().api.quietStop).toHaveBeenCalled();
    // The old answer comes too late: it is about another design.
    await act(async () => done(answer));
    expect(screen.queryByTestId("tip-bar")).not.toBeInTheDocument();
  });

  it("puts a tip away when asked", async () => {
    asks().mockResolvedValue(answer);
    act(() => useEditor.getState().load(design, null));
    const { user } = renderApp("/sandbox");
    await screen.findByTestId("tip-bar", {}, { timeout: REST_MS + 2000 });
    await user.click(screen.getByRole("button", { name: "Hide this tip" }));
    expect(screen.queryByTestId("tip-bar")).not.toBeInTheDocument();
  });
});

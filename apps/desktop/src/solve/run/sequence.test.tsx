// F2 request sequence view (ADR 0028): the layout of a path (calls, answers, async hops), and
// the dialog from the problem page's run controls and from the lesson player.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import type { SequenceHop } from "@/bindings";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";
import { ONE, TWO } from "@/test/fakeSamples";
import { layoutSequence } from "@/solve/run/sequenceScene";
import { useSequence } from "@/solve/run/SequenceDialog";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

const hop = (from: string, to: string, is_async = false): SequenceHop => ({ from, to, is_async, net_ms: 0.5, at_ms: 1 });

describe("the sequence layout", () => {
  it("answers each call before its caller's next one, and never answers an async hop", () => {
    const l = layoutSequence([
      hop("client", "lb"),
      hop("lb", "app"),
      hop("app", "cache"),
      hop("app", "db"),
      hop("app", "queue", true),
      hop("queue", "worker", true),
    ]);
    expect(l.lanes).toEqual(["client", "lb", "app", "cache", "db", "queue", "worker"]);
    const at = (i: number) => l.lanes[i];
    const words = l.messages.map((m) => `${m.kind === "call" ? "→" : "←"} ${at(m.from)}>${at(m.to)}`);
    expect(words).toEqual([
      "→ client>lb",
      "→ lb>app",
      "→ app>cache",
      "← cache>app",
      "→ app>db",
      "← db>app",
      "→ app>queue",
      "→ queue>worker",
      "← app>lb",
      "← lb>client",
    ]);
    expect(l.rows).toBe(words.length);
  });
});

describe("the sequence dialog", () => {
  beforeEach(() => useSequence.setState({ request: null, typeId: null, mark: null }));

  it("opens from the problem page's run controls on the chosen visible test", async () => {
    setFakeApi({});
    const { user } = renderApp("/problems/url-shortener");
    await screen.findByTestId("brief");
    await user.click(await screen.findByRole("button", { name: "Sequence" }));
    const dialog = await screen.findByTestId("sequence-dialog");
    expect(within(dialog).getByRole("heading", { name: "Request sequence" })).toBeInTheDocument();
    await waitFor(() => expect(fake().api.requestSequence).toHaveBeenCalled());
    const source = vi.mocked(fake().api.requestSequence).mock.calls[0]![0];
    expect(source).toMatchObject({ type: "test", problem_id: "url-shortener" });
    expect(source.type === "test" && source.test_id).toBeTruthy();
    expect(dialog).toHaveTextContent("in the run of Normal day");
    expect(unnamed(document.body)).toEqual([]);
  });

  it("opens from the lesson player with the step's design and run, and lists the hops in words", async () => {
    setFakeApi({});
    const { user } = renderApp("/samples/hello-traffic");
    await screen.findByTestId("player");
    await user.click(await screen.findByRole("button", { name: "Sequence" }));
    await waitFor(() => expect(fake().api.requestSequence).toHaveBeenCalledWith({ type: "sandbox", design: ONE, preset: "spike" }));
    const steps = await screen.findByTestId("sequence-steps");
    expect(within(steps).getAllByRole("listitem")).toHaveLength(ONE.edges.length);
    expect(steps).toHaveTextContent("Client → App Server: 0.5 ms on the network · 2.3 ms at App Server");
    expect(screen.getByTestId("sequence-stage")).toBeInTheDocument();
    // The second step runs a problem test.
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: /Next/ }));
    await user.click(screen.getByRole("button", { name: "Sequence" }));
    await waitFor(() =>
      expect(fake().api.requestSequence).toHaveBeenLastCalledWith({ type: "test", design: TWO, problem_id: "url-shortener", test_id: "normal" }),
    );
  });

  it("says so when no request of the type succeeded", async () => {
    const f = setFakeApi({});
    vi.mocked(f.api.requestSequence).mockResolvedValue({ types: [{ id: "read", hops: [] }] });
    const { user } = renderApp("/samples/hello-traffic");
    await screen.findByTestId("player");
    await user.click(await screen.findByRole("button", { name: "Sequence" }));
    expect(await screen.findByTestId("sequence-none")).toHaveTextContent("No Read request succeeded in this run");
  });
});

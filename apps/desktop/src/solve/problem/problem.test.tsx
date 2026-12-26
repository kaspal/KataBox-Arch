import { describe, expect, it, vi } from "vitest";
import type { Design } from "@/bindings";
import { act, screen, waitFor, within } from "@testing-library/react";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";
import { useEditor } from "@/solve/store";
import { usePulse, useRunHistory } from "@/solve/problem/runHistory";
import { isActive, useRun } from "@/solve/run/runStore";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const FAKE_DESIGN: Design = {
  schema_version: 2,
  id: "d1",
  name: "D",
  problem_id: null,
  nodes: [{ id: "a1", kind: "app", flavour: "go", label: "", position: { x: 0, y: 0 }, props: {}, group_id: null }],
  edges: [],
  groups: [],
  notes: [],
  viewport: { x: 0, y: 0, zoom: 1 },
};
const fake = useFakeApi();

describe("the problem catalogue", () => {
  it("lists problems with difficulty and status, and filters them", async () => {
    const { user } = renderApp("/problems");
    const row = await screen.findByTestId("problem-row");
    expect(row).toHaveTextContent("#1");
    expect(row).toHaveTextContent("URL Shortener");
    expect(row).toHaveTextContent("Easy");
    expect(row).toHaveTextContent("Not started");
    await user.type(screen.getByRole("searchbox", { name: "Search problems" }), "cache");
    expect(screen.getAllByTestId("problem-row")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Hard" }));
    expect(screen.queryByTestId("problem-row")).not.toBeInTheDocument();
    expect(screen.getByText("No problem matches.")).toBeInTheDocument();
    expect(unnamed(document.body)).toEqual([]);
  });

  it("heads the Core list with its sets (H6)", async () => {
    renderApp("/problems");
    await screen.findByTestId("problem-row");
    const headings = screen.getAllByTestId("set-heading");
    expect(headings[0]).toHaveTextContent("Set 1");
    expect(within(headings[0]!).getByRole("heading", { level: 2 })).toBeInTheDocument();
  });

  it("U6: Topics opens a searchable picker by family; picks show as removable chips and go in the route", async () => {
    const list = await fake().api.listProblems();
    vi.mocked(fake().api.listProblems).mockResolvedValue(list.map((p, i) => (i === 0 ? { ...p, tags: ["caching", "queues", "failover"] } : p)));
    const { user, history } = renderApp("/problems");
    await screen.findAllByTestId("problem-row");
    expect(screen.queryByTestId("tag-cloud")).toBeNull();
    await user.click(screen.getByTestId("topics-button"));
    const pop = await screen.findByTestId("topics-popover");
    expect(within(pop).getByTestId("topics-family-latency")).toHaveTextContent("Latency");
    expect(within(pop).getByTestId("topics-family-async")).toHaveTextContent("#queues");
    await user.type(within(pop).getByTestId("topics-search"), "fail");
    expect(within(pop).queryByTestId("topics-family-async")).toBeNull();
    await user.click(within(pop).getByRole("checkbox", { name: /#failover/ }));
    await waitFor(() => expect(history.location.search).toContain("tags=failover"));
    await user.keyboard("{Escape}");
    const chips = await screen.findByTestId("topic-chips");
    expect(within(chips).getByRole("button", { name: "Remove topic failover" })).toBeInTheDocument();
    expect(screen.getAllByTestId("problem-row")).toHaveLength(1);
    await user.click(within(chips).getByRole("button", { name: "Remove topic failover" }));
    await waitFor(() => expect(screen.queryByTestId("topic-chips")).toBeNull());
    expect(history.location.search).not.toContain("tags=");
  });

  it("U6: the tag filter opens from the route; each row holds two of its tags for hover and focus", async () => {
    renderApp("/problems?tags=read-heavy");
    const rows = await screen.findAllByTestId("problem-row");
    expect(rows).toHaveLength(1);
    expect(screen.getByTestId("topic-chips")).toHaveTextContent("#read-heavy");
    const tags = within(rows[0]!).getByTestId("row-tags");
    // The picked tag comes first; at most two.
    expect(tags.children).toHaveLength(2);
    expect(tags.children[0]).toHaveTextContent("#read-heavy");
    expect(tags).toHaveClass("hidden", "group-hover:flex", "group-focus-visible:flex");
  });

  it("Home offers the recommended next problem", async () => {
    renderApp("/");
    const rec = await screen.findByTestId("home-recommended");
    expect(rec).toHaveTextContent("URL Shortener");
    // R5 (screen 9): the problem's system as a tiny scene, and the streak with its week strip.
    expect(within(rec).getByTestId("home-recommended-scene")).toBeInTheDocument();
    const streak = await screen.findByTestId("home-streak");
    expect(streak).toHaveTextContent("Streak");
    expect(streak).toHaveTextContent("0-day streak");
    const week = within(streak).getByTestId("streak-week");
    expect(week.children).toHaveLength(7);
    expect(week.querySelectorAll('[data-on="true"]')).toHaveLength(0);
  });
});

describe("solving a problem", () => {
  it("the brief shows the statement (no raw HTML), targets, hidden tests by name and hints on demand", async () => {
    const { user } = renderApp("/problems/url-shortener");
    const brief = await screen.findByTestId("brief");
    expect(within(brief).getByRole("heading", { name: "URL Shortener" })).toBeInTheDocument();
    // GitHub tables render; raw HTML in content is dropped.
    expect(within(brief).getByRole("table")).toBeInTheDocument();
    expect(brief.querySelector("b")).toBeNull();
    expect(brief).toHaveTextContent("12,000 req/s");
    expect(brief).toHaveTextContent("≤ 80 ms");
    // A problem with a p99 limit shows it with the targets.
    expect(brief).toHaveTextContent("p99 latency≤ 120 ms");
    const tests = within(brief).getByTestId("tests");
    expect(tests).toHaveTextContent("Link goes viral");
    expect(tests).toHaveTextContent("hidden");
    // A visible test with its own availability limit says so (M7b.4).
    expect(tests).toHaveTextContent("60 s · availability ≥ 99%");
    await user.click(within(brief).getByRole("button", { name: "Show hint 1" }));
    expect(await within(brief).findByText("Look at the reads.")).toBeInTheDocument();
    expect(fake().api.unlockHint).toHaveBeenCalledWith("url-shortener", 1);
    expect(within(brief).getByRole("button", { name: "Show hint 2" })).toBeInTheDocument();
    // The design belongs to the problem.
    expect(useEditor.getState().doc.problem_id).toBe("url-shortener");
  });

  it("Submit judges the design; a failing hidden test names its bottleneck and replays from it", async () => {
    setFakeApi({ verdict: "slo_breach" });
    const { user } = renderApp("/problems/url-shortener");
    await screen.findByTestId("brief");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    const results = await screen.findByTestId("results");
    expect(fake().api.submitDesign).toHaveBeenCalledWith("url-shortener", expect.objectContaining({ problem_id: "url-shortener" }), expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
    expect(within(results).getAllByTestId("verdict")[0]).toHaveTextContent("SLO breach");
    expect(within(results).getByTestId("score")).toHaveTextContent("35 / 70");
    const rows = within(results).getAllByTestId("test-result");
    expect(rows).toHaveLength(2);
    // The first test that failed replays at once, from just before its bottleneck.
    await waitFor(() => expect(fake().runs).toBe(1));
    expect(screen.getByTestId("replay-card")).toHaveTextContent("Link goes viral");
    expect(rows[1]).toHaveTextContent("Link goes viral");
    // A p99 cell only where the test has a p99 limit.
    expect(within(rows[0]).queryByTestId("p99")).toBeNull();
    expect(within(rows[1]).getByTestId("p99")).toHaveTextContent("900 ms / 120 ms");
    // Each test shows its availability limit, and lost messages against theirs (M7b.4).
    expect(within(rows[1]).getByTestId("availability")).toHaveTextContent("96.6% / ≥ 99.9%");
    expect(within(rows[0]).queryByTestId("lost")).toBeNull();
    expect(within(rows[1]).getByTestId("lost")).toHaveTextContent("12 messages lost (limit 0)");
    // The cost says which test's load and which prices it uses.
    expect(within(results).getByTestId("cost-note")).toHaveTextContent("Monthly cost at the load of “Normal day”, at list prices");
    // Retried attempts are their own number, not errors (review F3).
    expect(within(rows[0]).queryByTestId("retried")).toBeNull();
    expect(within(rows[1]).getByTestId("retried")).toHaveTextContent("1,234 attempts failed and were retried: not errors");
    expect(within(rows[1]).getByTestId("bottleneck")).toHaveTextContent("SQL Database saturated from 22 s.");
    // A9.2: AI is off by default: the review offers its setup.
    expect(await within(results).findByTestId("ai-setup")).toBeInTheDocument();
    await user.click(within(rows[1]).getByTestId("replay"));
    await waitFor(() => expect(fake().runs).toBe(2));
    const [, options] = vi.mocked(fake().api.startRun).mock.calls[1];
    expect(options.problem).toEqual({ problem_id: "url-shortener", test_id: "viral" });
    expect(options.startS).toBe(20);
    // The run keeps going once the part is selected.
    await waitFor(() => expect(useEditor.getState().selection).toEqual(["db"]));
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(isActive(useRun.getState().status)).toBe(true);
    // Any other test replays too, from its start.
    await user.click(within(rows[0]).getByRole("button", { name: /^Watch the test/ }));
    // A failed test says what broke even while another one is being watched.
    await waitFor(() => expect(within(rows[1]).getByTestId("broke")).toHaveTextContent(/over the .* limit/));
    await waitFor(() => expect(fake().runs).toBe(3));
    expect(vi.mocked(fake().api.startRun).mock.calls[2][1]).toMatchObject({ startS: 0, problem: { test_id: "normal" } });
    await user.click(within(rows[1]).getByRole("button", { name: /^Watch the test/ }));
    // Back to the design: the replay stops and the toolbar names the hidden test it replayed.
    await user.click(screen.getByRole("button", { name: "Back to the design" }));
    expect(screen.queryByTestId("results")).not.toBeInTheDocument();
    expect(useRun.getState().status).toBe("idle");
    expect(screen.getByRole("combobox", { name: "Test to run" })).toHaveTextContent("Link goes viral");
  });

  it("a first Accepted submission says so and refreshes the brief", async () => {
    const { user } = renderApp("/problems/url-shortener");
    await screen.findByTestId("brief");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    const results = await screen.findByTestId("results");
    expect(results).toHaveTextContent("Solved! The editorial is now in the Brief tab.");
    expect(within(results).getByTestId("score")).toHaveTextContent("95");
    await user.click(screen.getByRole("button", { name: "Back to the design" }));
    expect((await screen.findAllByRole("heading", { name: "Editorial" })).length).toBeGreaterThan(0);
  });

  it("opening a design made for a problem opens it on that problem's page", async () => {
    const mine = { ...structuredClone(FAKE_DESIGN), problem_id: "url-shortener", name: "My shortener" };
    setFakeApi({ files: { "C:/designs/mine.kbarch": mine }, openPick: "C:/designs/mine.kbarch" });
    const { user, history } = renderApp("/");
    await user.click(await screen.findByRole("button", { name: /Open/ }));
    await waitFor(() => expect(history.location.pathname).toBe("/problems/url-shortener"));
    expect(await screen.findByTestId("brief")).toBeInTheDocument();
    expect(useEditor.getState().doc.name).toBe("My shortener");
    expect(useEditor.getState().doc.nodes).toHaveLength(1);
  });

  it("edits autosave the draft", async () => {
    renderApp("/problems/url-shortener");
    await screen.findByTestId("brief");
    act(() => useEditor.getState().rename("My shortener"));
    await waitFor(() => expect(fake().api.saveDraft).toHaveBeenCalled(), { timeout: 2000 });
    const [id, design] = vi.mocked(fake().api.saveDraft).mock.calls.at(-1)!;
    expect(id).toBe("url-shortener");
    expect(design.name).toBe("My shortener");
  });

  it("Run plays the problem's visible test", async () => {
    const { user } = renderApp("/problems/url-shortener");
    await screen.findByTestId("brief");
    await user.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => expect(fake().runs).toBe(1));
    expect(vi.mocked(fake().api.startRun).mock.calls[0][1].problem).toEqual({ problem_id: "url-shortener", test_id: "normal" });
    act(() => useRun.getState().stop());
  });

  it("a failed submission offers the next hint in the results", async () => {
    setFakeApi({ verdict: "slo_breach" });
    const { user } = renderApp("/problems/url-shortener");
    await screen.findByTestId("brief");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    const hint = await within(await screen.findByTestId("results")).findByTestId("results-hint");
    await user.click(within(hint).getByRole("button", { name: "Show hint 1" }));
    expect(await within(hint).findByText("Look at the reads.")).toBeInTheDocument();
    expect(within(hint).getByRole("button", { name: "Show hint 2" })).toBeInTheDocument();
    expect(within(screen.getByTestId("results")).queryByRole("button", { name: "Compare with reference" })).toBeNull();
  });

  it("once solved, Compare shows both designs side by side or overlaid, and the chart sums up the points", async () => {
    const { user } = renderApp("/problems/url-shortener");
    await screen.findByTestId("brief");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    const results = await screen.findByTestId("results");
    expect(within(results).queryByTestId("results-hint")).toBeNull();
    await user.click(await within(results).findByRole("button", { name: "Compare with reference" }));
    const compare = await screen.findByTestId("compare");
    expect(within(compare).getByRole("heading", { name: "Your design and the reference" })).toBeInTheDocument();
    const mine = within(compare).getByTestId("compare-mine");
    const reference = within(compare).getByTestId("compare-reference");
    expect(within(reference).getAllByTestId("diagram-part")).toHaveLength(2);
    expect(reference).toHaveTextContent("Cache");
    expect(within(mine).queryAllByTestId("diagram-part")).toHaveLength(useEditor.getState().doc.nodes.length);
    await user.click(within(compare).getByRole("radio", { name: "Overlay" }));
    expect(within(compare).getByTestId("compare-ghost")).toBeInTheDocument();
    expect(within(compare).getByText("Reference: faint")).toBeInTheDocument();
    expect(unnamed(compare)).toEqual([]);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByTestId("compare")).not.toBeInTheDocument());
    await user.keyboard("{Escape}");
    // The Brief's solved section: Compare again, and (N1) every run on cost and latency with
    // the budget and p95 lines, the best run, and the reference and naive designs.
    const brief = await screen.findByTestId("brief");
    expect(await within(brief).findByTestId("tradeoff-best-text")).toHaveTextContent("Your best run (the cheapest that passed): $1,850 · p95 31.2 ms");
    expect(within(brief).getAllByTestId("tradeoff-run")).toHaveLength(1);
    expect(within(brief).getByTestId("tradeoff-reference")).toBeInTheDocument();
    expect(within(brief).getByTestId("tradeoff-naive")).toBeInTheDocument();
    expect(within(brief).getByTestId("tradeoff-budget")).toHaveTextContent("Budget");
    expect(within(brief).getByTestId("tradeoff-slo")).toHaveTextContent("p95 limit");
    expect(within(brief).getByRole("button", { name: "Compare with reference" })).toBeInTheDocument();
  });
});

describe("pinned model limits (H2)", () => {
  it("shows a hosted model's account limits read-only when the problem sets them", async () => {
    const base = await fake().api.problemBrief("url-shortener");
    const draft: Design = {
      ...FAKE_DESIGN,
      problem_id: "url-shortener",
      nodes: [
        { id: "m1", kind: "infer", flavour: "claude_api", label: "", position: { x: 0, y: 0 }, props: { rpm: 99999 }, group_id: null },
        { id: "m2", kind: "infer", flavour: "openai_api", label: "", position: { x: 300, y: 0 }, props: {}, group_id: null },
      ],
    };
    vi.mocked(fake().api.problemBrief).mockResolvedValue({ ...base, draft, model_limits: [{ flavour: "claude_api", rpm: 4000, tpm: 400000 }] });
    const { user } = renderApp("/problems/url-shortener");
    await screen.findByTestId("brief");
    await waitFor(() => expect(useEditor.getState().doc.nodes).toHaveLength(2));
    act(() => useEditor.getState().setSelection(["m1"]));
    await user.click(screen.getByRole("tab", { name: "Inspect" }));
    const pinned = await screen.findAllByTestId("prop-pinned");
    expect(pinned.map((p) => (p as HTMLInputElement).value)).toEqual(["4000", "400000"]);
    expect(pinned[0]).toHaveAttribute("readonly");
    expect(pinned[0]).toBeDisabled();
    expect(screen.getAllByText("set by the problem")).toHaveLength(2);
    // F5: a hosted model has no GPU instances or batch slots to set.
    const inspector = screen.getByTestId("inspector-node");
    expect(within(inspector).queryByText("Instances")).not.toBeInTheDocument();
    expect(within(inspector).queryByText("Batch slots per GPU")).not.toBeInTheDocument();
    // Another provider's card keeps its own, editable limits.
    act(() => useEditor.getState().setSelection(["m2"]));
    await waitFor(() => expect(screen.queryByTestId("prop-pinned")).not.toBeInTheDocument());
  });
});

describe("the run's test picker (F5)", () => {
  it("shows and runs the first visible test when none is chosen", async () => {
    renderApp("/problems/url-shortener");
    await screen.findByTestId("brief");
    act(() => useRun.getState().setProblemTest(null));
    const picker = await screen.findByRole("combobox", { name: "Test to run" });
    const brief = await fake().api.problemBrief("url-shortener");
    const first = brief.tests.find((x) => !x.hidden) ?? brief.tests[0];
    expect(picker).toHaveTextContent(first.name);
  });
});

describe("opening a draft (H6)", () => {
  it("asks the canvas to fit the draft in view", async () => {
    const base = await fake().api.problemBrief("url-shortener");
    const draft: Design = { ...FAKE_DESIGN, problem_id: "url-shortener" };
    vi.mocked(fake().api.problemBrief).mockResolvedValue({ ...base, draft });
    act(() => useEditor.getState().newDesign("Other"));
    const before = useEditor.getState().fitRequest;
    renderApp("/problems/url-shortener");
    await screen.findByTestId("brief");
    await waitFor(() => expect(useEditor.getState().fitRequest).toBe(before + 1));
  });

  it("A8.3: Why this verdict names each failed check and shows its moment, pulsing the card", async () => {
    setFakeApi({ verdict: "slo_breach" });
    const { user } = renderApp("/problems/url-shortener");
    await screen.findByTestId("brief");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    const results = await screen.findByTestId("results");
    const items = await within(results).findAllByTestId("test-detail");
    expect(items).toHaveLength(1);
    expect(within(results).getAllByTestId("test-result")[1]).toContainElement(items[0]!);
    expect(items[0]).toHaveTextContent("p99 900 ms, over the 120 ms limit");
    expect(items[0]).toHaveTextContent("3.4% of requests failed, over the 0.1% limit");
    expect(items[0]).toHaveTextContent("SQL Database saturated from 22 s.");
    await user.click(within(items[0]!).getByTestId("replay"));
    // The run starts at the moment, and the part pulses.
    expect(usePulse.getState().id).toBe("db");
    expect(vi.mocked(fake().api.startRun).mock.calls.at(-1)![1]).toMatchObject({ startS: 20, problem: { test_id: "viral" } });
  });

  it("A8.3: a second run compares with the first: tests side by side, card diff, cost waterfall", async () => {
    setFakeApi({ verdict: "slo_breach" });
    useRunHistory.setState({ byProblem: {} });
    const { user } = renderApp("/problems/url-shortener");
    await screen.findByTestId("brief");
    const two: Design = {
      schema_version: 4,
      id: "d",
      name: "Mine",
      problem_id: "url-shortener",
      nodes: [
        { id: "c", kind: "client", flavour: "web", label: "", position: { x: 0, y: 0 }, props: {}, group_id: null },
        { id: "a", kind: "app", flavour: "go", label: "API", position: { x: 300, y: 0 }, props: {}, group_id: null },
      ],
      edges: [{ id: "e", from: "c", to: "a", protocol: "http" }],
      groups: [],
      notes: [],
      viewport: { x: 0, y: 0, zoom: 1 },
    } as Design;
    act(() => useEditor.getState().load(two, null));
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await screen.findByTestId("results");
    // Change the design: five instances of the API.
    act(() => useEditor.getState().setProp("a", "instances", 5));
    await user.click(screen.getByRole("button", { name: "Submit" }));
    const compare = await within(await screen.findByTestId("results")).findByTestId("run-compare");
    expect(within(compare).getAllByTestId("compare-row")).toHaveLength(2);
    expect(within(compare).getByTestId("card-diff")).toHaveTextContent("instances:");
    const waterfall = await within(compare).findByTestId("cost-waterfall");
    expect(within(waterfall).getAllByTestId("cost-step").length).toBeGreaterThan(0);
  });
});

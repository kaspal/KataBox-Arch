import { afterEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import type { AskItem, AskList, Loss, ProblemBrief, Strict } from "@/bindings";
import { useInterview } from "@/interview/interviewStore";
import { useAiInterview } from "@/interview/aiInterview";
import { useAsk } from "@/solve/ask/askStore";
import { askTags } from "@/solve/ask/askWords";
import { useRun } from "@/solve/run/runStore";
import { useEditor } from "@/solve/store";
import { unnamed } from "@/test/a11y";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { FAKE_ASSIGNMENT } from "@/test/fakeApi";
import { FAKE_BRIEF, FAKE_REFERENCE } from "@/test/fakeProblems";
import { renderApp } from "@/test/renderApp";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

const loss = (part: string, failed: number, more: Partial<Loss> = {}): Loss => ({ part, copies: 1, failed, undone: 0, p95_ms: 22, calm_p95_ms: 20, lost: 0, survives: false, outcome: "stops", busier: null, ...more });
const own = (id: string, ask: string): AskItem => {
  const text = { ask, name: "The same code, twice", line: "People would land on the wrong page.", answer: "Let the database refuse it. The app tries another code." };
  return { key: `ask:${id}`, about: { about: "problem", en: text, es: text, pt: text, marks: [{ part: "ref-app", tone: "note", en: "tries another code", es: "x", pt: "x" }] }, answer: null };
};
const ASKS: AskList = {
  solved: true,
  measured: true,
  at_s: 20,
  items: [
    { key: "off:ref-app", about: { about: "switched_off", part: "ref-app", loss: loss("ref-app", 0.6667) }, answer: null },
    { key: "off:ref-cache", about: { about: "switched_off", part: "ref-cache", loss: loss("ref-cache", 0.0315, { outcome: "hiccup", busier: { part: "ref-app", before: 0.1, after: 0.9 } }) }, answer: null },
    own("same-code", "Two people get the same code. What happens?"),
    own("expired", "A link has expired. Who removes it?"),
    own("clicks", "Someone counts the clicks twice. How would you notice?"),
  ],
};
/** What Rust sends before the problem is solved. */
const LOCKED: AskList = {
  ...ASKS,
  solved: false,
  items: ASKS.items.map((x) => {
    const a = x.about;
    if (a.about === "switched_off") return { ...x, about: { ...a, loss: null } };
    if (a.about === "problem") return { ...x, about: { ...a, en: { ...a.en, answer: null }, es: { ...a.es, answer: null }, pt: { ...a.pt, answer: null }, marks: [] } };
    return x;
  }),
};

async function submitted(asks: AskList | undefined, more: Parameters<typeof setFakeApi>[0] = {}) {
  setFakeApi({ asks, ...more });
  const brief: ProblemBrief = { ...structuredClone(FAKE_BRIEF), draft: { ...structuredClone(FAKE_REFERENCE), id: "mine" } };
  if (more.strict) brief.summary.strict = { passed: false, attempts: 0 };
  vi.mocked(fake().api.problemBrief).mockResolvedValue(brief);
  const { user } = renderApp("/problems/url-shortener");
  await screen.findByTestId("brief");
  await waitFor(() => expect(useEditor.getState().doc.nodes).toHaveLength(2));
  await user.click(screen.getByRole("button", { name: "Submit" }));
  return { user, results: await screen.findByTestId("results") };
}

afterEach(() => {
  act(() => {
    useInterview.setState({ problemId: null });
    useAiInterview.setState({ problemId: null });
  });
});

describe("the Questions tab", () => {
  it("counts the open questions, opens on the tests, and shows three at once", async () => {
    const { user, results } = await submitted(ASKS);
    const tab = await within(results).findByRole("tab", { name: "Questions (5 open)" });
    expect(within(results).getByRole("tab", { name: "Tests" })).toHaveAttribute("aria-selected", "true");
    expect(within(results).getAllByTestId("test-result")).toHaveLength(2);
    // The quick questions first, then the ones that need the parts switched off.
    expect(vi.mocked(fake().api.reviewAsks).mock.calls.map((c) => c[2])).toEqual([false, true]);
    await user.click(tab);
    const items = within(results).getAllByTestId("ask-item");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("You have one app server. What happens when it dies?");
    expect(items[0]).toHaveTextContent("We switched it off: 66.7% fail");
    expect(results).toHaveTextContent("Your score is final. The questions never change it.");
    await user.click(within(results).getByRole("button", { name: "2 more questions" }));
    expect(within(results).getAllByTestId("ask-item")).toHaveLength(5);
    expect(unnamed(document.body)).toEqual([]);
  });

  it("a click plays the loss on the user's own design, and a test plays the test again", async () => {
    const { user, results } = await submitted(ASKS);
    await user.click(await within(results).findByRole("tab", { name: /Questions/ }));
    const before = fake().runs;
    await user.click(within(results).getByRole("button", { name: /You have one cache/ }));
    await waitFor(() => expect(fake().runs).toBe(before + 1));
    const [design, options] = vi.mocked(fake().api.startRun).mock.calls.at(-1)!;
    expect(design.nodes.map((n) => n.id)).toEqual(["ref-app", "ref-cache"]);
    expect(options).toMatchObject({ loss: { problem_id: "url-shortener", part: "ref-cache" }, problem: null, lesson: null, startS: 19 });
    expect(screen.getByTestId("ask-card")).toHaveTextContent("Without: Cache");
    const body = within(results).getByTestId("ask-body");
    expect(body).toHaveTextContent("App Server then has far more to do: 90% busy instead of 10%.");
    await user.click(within(results).getByRole("tab", { name: "Tests" }));
    await user.click(within(results).getAllByRole("button", { name: /^Watch the test/ })[0]!);
    await waitFor(() => expect(fake().runs).toBe(before + 2));
    expect(vi.mocked(fake().api.startRun).mock.calls.at(-1)![1]).toMatchObject({ loss: null, problem: { test_id: "normal" } });
    expect(screen.queryByTestId("ask-card")).toBeNull();
    expect(screen.getByTestId("replay-card")).toBeInTheDocument();
  });

  it("remembers an answer, and the same button takes it back", async () => {
    const { user, results } = await submitted(ASKS);
    await user.click(await within(results).findByRole("tab", { name: /Questions/ }));
    await user.click(within(results).getByRole("button", { name: /You have one app server/ }));
    await user.click(within(results).getByRole("button", { name: "I accept the risk" }));
    expect(fake().api.answerAsk).toHaveBeenLastCalledWith(expect.objectContaining({ id: "mine" }), "url-shortener", "off:ref-app", "risk");
    expect(within(results).getByRole("tab", { name: "Questions (4 open)" })).toBeInTheDocument();
    expect(within(results).getByTestId("ask-said")).toHaveTextContent("Answered: I accept the risk");
    await user.click(within(results).getByRole("button", { name: "I accept the risk" }));
    expect(fake().api.answerAsk).toHaveBeenLastCalledWith(expect.anything(), "url-shortener", "off:ref-app", null);
    expect(within(results).getByRole("tab", { name: "Questions (5 open)" })).toBeInTheDocument();
  });

  it("Add a second one goes to the editor, shows the part and changes nothing", async () => {
    const { user, results } = await submitted(ASKS);
    await user.click(await within(results).findByRole("tab", { name: /Questions/ }));
    await user.click(within(results).getByRole("button", { name: /You have one app server/ }));
    const doc = useEditor.getState().doc;
    await user.click(within(results).getByRole("button", { name: "Add a second one" }));
    await waitFor(() => expect(screen.queryByTestId("results")).toBeNull());
    expect(useEditor.getState().selection).toEqual(["ref-app"]);
    expect(useEditor.getState().doc.nodes).toEqual(doc.nodes);
    expect(useRun.getState().status).toBe("idle");
    expect(useRun.getState().loss).toBeNull();
  });

  it("asks first and shows the answer on request", async () => {
    const { user, results } = await submitted(ASKS);
    await user.click(await within(results).findByRole("tab", { name: /Questions/ }));
    await user.click(within(results).getByRole("button", { name: /Two people get the same code/ }));
    const body = within(results).getByTestId("ask-body");
    expect(body).toHaveTextContent("Take a moment. What would you do?");
    expect(results).not.toHaveTextContent("Let the database refuse it.");
    await user.click(within(body).getByRole("button", { name: "Show the answer" }));
    expect(results).toHaveTextContent("Let the database refuse it. The app tries another code.");
    expect(results).toHaveTextContent("Answer read");
    // No number in this answer, so nothing to say about where numbers come from.
    expect(within(results).queryByTestId("ask-numbers-from")).toBeNull();
    expect(fake().api.answerAsk).toHaveBeenLastCalledWith(expect.anything(), "url-shortener", "ask:same-code", "read");
    expect(vi.mocked(fake().api.startRun).mock.calls.at(-1)![1].loss).toEqual({ problem_id: "url-shortener", part: null });
  });

  it("works with the keyboard alone", async () => {
    const { user, results } = await submitted(ASKS);
    act(() => within(results).getByRole("tab", { name: "Tests" }).focus());
    await within(results).findByRole("tab", { name: "Questions (5 open)" });
    await user.keyboard("{ArrowRight}");
    expect(within(results).getByRole("tab", { name: /Questions/ })).toHaveAttribute("aria-selected", "true");
    act(() => within(results).getByRole("button", { name: /You have one app server/ }).focus());
    await user.keyboard("{Enter}");
    expect(within(results).getByRole("button", { name: /You have one app server/ })).toHaveAttribute("aria-expanded", "true");
    await user.tab();
    expect(within(results).getByRole("button", { name: "Add a second one" })).toHaveFocus();
  });

  it("before the solve there are only questions: no number, no answer, nothing to press", async () => {
    const { user, results } = await submitted(LOCKED, { verdict: "slo_breach" });
    // Something failed: the tests are what is open.
    const tab = await within(results).findByRole("tab", { name: "Questions" });
    await waitFor(() => expect(fake().api.reviewAsks).toHaveBeenCalledTimes(2));
    expect(within(results).getByRole("tab", { name: "Tests" })).toHaveAttribute("aria-selected", "true");
    expect(tab).toHaveTextContent(/^Questions$/);
    await user.click(tab);
    const ask = within(results).getByTestId("ask");
    expect(within(ask).getAllByText("Answer locked")).toHaveLength(3);
    expect(ask).not.toHaveTextContent(/%|switched/);
    expect(ask).toHaveTextContent("The answers open when every test passes.");
    expect(within(ask).getAllByRole("button")).toHaveLength(1); // more questions
    expect(results).not.toHaveTextContent("Your score is final");
  });

  it("a missing load balancer is a question with its own answers", async () => {
    const front: AskItem = { key: "front", about: { about: "no_balancer", servers: ["ref-app"], copies: 8 }, answer: null };
    const { user, results } = await submitted({ ...ASKS, items: [front] });
    await user.click(await within(results).findByRole("tab", { name: "Questions (1 open)" }));
    await user.click(within(results).getByRole("button", { name: /Your 8 servers share one address/ }));
    expect(within(results).getByTestId("ask-body")).toHaveTextContent("It is a question, not a mistake.");
    await user.click(within(results).getByRole("button", { name: "I forgot it" }));
    expect(fake().api.answerAsk).toHaveBeenLastCalledWith(expect.anything(), "url-shortener", "front", "forgot");
    expect(within(results).getByRole("button", { name: "Add a load balancer" })).toBeInTheDocument();
  });

  it("a wrong answer from Rust puts the old one back", async () => {
    const { user, results } = await submitted(ASKS);
    vi.mocked(fake().api.answerAsk).mockRejectedValueOnce({ code: "store", message: "no" });
    await user.click(await within(results).findByRole("tab", { name: /Questions/ }));
    await user.click(within(results).getByRole("button", { name: /You have one app server/ }));
    await user.click(within(results).getByRole("button", { name: "I accept the risk" }));
    await waitFor(() => expect(useAsk.getState().list!.items[0]!.answer).toBeNull());
  });
});

const STRICT: Strict = {
  losses: [loss("ref-app", 0.002, { copies: 8, survives: true, outcome: "nothing" }), loss("ref-cache", 0.0315, { outcome: "hiccup" })],
  skipped: [
    { part: "browser", why: "client" },
    { part: "dns", why: "provider" },
  ],
  may: { share: 0.02, lost: null },
  at_s: 20,
  tests_passed: true,
  cost_month: 1203,
  budget_usd: 2100,
  passed: false,
};

describe("strict mode", () => {
  const open = async (strict: Strict) => {
    const r = await submitted(ASKS, { strict });
    await r.user.click(await within(r.results).findByRole("tab", { name: /Questions/ }));
    await r.user.click(await within(r.results).findByRole("button", { name: "Strict mode" }));
    await screen.findByTestId("strict-verdict");
    return r;
  };

  it("lists every loss, plays the first that stops it, and leaves the score alone", async () => {
    const { user } = await open(STRICT);
    const panel = screen.getByTestId("strict");
    expect(screen.getByTestId("strict-heading")).toHaveTextContent("1 part can still stop it");
    expect(panel).toHaveTextContent("1 of 2 survived");
    expect(panel).toHaveTextContent("Your score stays the same, whatever happens here.");
    expect(panel).toHaveTextContent("Each part dies after 20 seconds. At most 2% may fail. A part with several copies loses one of them.");
    const rows = within(panel).getAllByTestId("strict-row");
    expect(rows[0]).toHaveTextContent("One of its 8 copies dies0.2% fail");
    expect(rows[1]).toHaveTextContent("You have one3.2% fail");
    expect(rows[1]).toHaveTextContent("does not survive");
    // The client is nobody's part; the rest says why it was skipped.
    expect(within(panel).getAllByTestId("strict-skipped")).toHaveLength(1);
    expect(panel).toHaveTextContent("The provider runs several: skipped");
    await waitFor(() => expect(vi.mocked(fake().api.startRun).mock.calls.at(-1)![1].loss).toEqual({ problem_id: "url-shortener", part: "ref-cache" }));
    await user.click(rows[0]!);
    await waitFor(() => expect(vi.mocked(fake().api.startRun).mock.calls.at(-1)![1].loss).toEqual({ problem_id: "url-shortener", part: "ref-app" }));
    expect(screen.getByTestId("ask-card")).toHaveTextContent("App Server, one copy less");
    expect(unnamed(document.body)).toEqual([]);
    // Back to the result, with its questions and the same score.
    await user.keyboard("{Escape}");
    const results = await screen.findByTestId("results");
    expect(within(results).getByRole("tab", { name: "Questions (5 open)" })).toHaveAttribute("aria-selected", "true");
    await user.click(within(results).getByRole("tab", { name: "Tests" }));
    expect(within(results).getByTestId("score")).toHaveTextContent("95");
  });

  it("a design that survives everything earns the badge and sees what it cost", async () => {
    await open({ ...STRICT, losses: [STRICT.losses[0]!], passed: true, cost_month: 1325 });
    expect(screen.getByTestId("strict-heading")).toHaveTextContent("It survives everything");
    expect(screen.getByTestId("strict-verdict")).toHaveTextContent("Strict badge earned");
    expect(screen.getByTestId("strict-end")).toHaveTextContent("$1,325 a month, and still $775 under the budget.");
    expect(fake().api.problemBrief).toHaveBeenCalledTimes(3); // opened, submitted, strict
  });

  it("surviving is not enough: the ordinary tests count too", async () => {
    await open({ ...STRICT, losses: [STRICT.losses[0]!], tests_passed: false, cost_month: 2300 });
    expect(screen.getByTestId("strict-heading")).toHaveTextContent("It survives, but an ordinary test fails");
    expect(screen.getByTestId("strict-end")).toHaveTextContent("It costs $2,300.");
  });

  it("is not offered without a proof, nor before the solve", async () => {
    const { user, results } = await submitted(ASKS);
    await user.click(await within(results).findByRole("tab", { name: "Questions (5 open)" }));
    expect(within(results).queryByTestId("strict-offer")).toBeNull();
    act(() => useAsk.setState({ list: LOCKED }));
    expect(within(results).queryByTestId("strict-offer")).toBeNull();
  });
});

describe("where nothing is asked", () => {
  const silent = async (more: Parameters<typeof setFakeApi>[0] = {}) => {
    const { results } = await submitted(ASKS, more);
    await waitFor(() => expect(within(results).getAllByTestId("test-result")).toHaveLength(2));
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(within(results).queryByRole("tab")).toBeNull();
    expect(fake().api.reviewAsks).not.toHaveBeenCalled();
  };
  it("an interview", async () => {
    useInterview.setState({ problemId: "url-shortener" });
    await silent();
  });
  it("an AI interview", async () => {
    useAiInterview.setState({ problemId: "url-shortener" });
    await silent();
  });
  it("what a class assigned", async () => {
    await silent({ assignments: { student: [FAKE_ASSIGNMENT] } });
  });
  it("a drill: Rust has nothing to ask", async () => {
    const { results } = await submitted(undefined);
    await waitFor(() => expect(fake().api.reviewAsks).toHaveBeenCalledTimes(1));
    expect(within(results).queryByRole("tab")).toBeNull();
    expect(within(results).getByRole("heading", { name: "Tests" })).toBeInTheDocument();
  });
});

describe("the words on the canvas", () => {
  const t = ((k: string) => k) as never;
  it("a part is marked once it is away, a question's parts once its answer was read", () => {
    expect(askTags(t, "en", ASKS, "off:ref-cache", false)).toEqual([]);
    expect(askTags(t, "en", ASKS, "off:ref-cache", true)).toEqual([
      { at: "ref-cache", text: "ask.mark.off", tone: "bad" },
      { at: "ref-app", text: "ask.mark.busier", tone: "note" },
    ]);
    expect(askTags(t, "en", ASKS, "ask:same-code", true)).toEqual([]);
    // What takes over says so; a card that only lost a copy is not "off".
    const nodes = [...FAKE_REFERENCE.nodes, { ...FAKE_REFERENCE.nodes[1]!, id: "cache-2" }];
    const one = (l: Loss): AskList => ({ ...ASKS, items: [{ key: "off:ref-cache", about: { about: "switched_off", part: "ref-cache", loss: l }, answer: null }] });
    expect(askTags(t, "en", one(loss("ref-cache", 0.01, { survives: true })), "off:ref-cache", true, nodes)).toEqual([
      { at: "ref-cache", text: "ask.mark.off", tone: "bad" },
      { at: "cache-2", text: "strict.mark.on", tone: "good" },
    ]);
    expect(askTags(t, "en", one(loss("ref-cache", 0.01, { survives: true, copies: 3 })), "off:ref-cache", true, nodes)).toEqual([{ at: "ref-cache", text: "strict.mark.copy", tone: "note" }]);
    const read = { ...ASKS, items: ASKS.items.map((x) => ({ ...x, answer: "read" as const })) };
    expect(askTags(t, "en", read, "ask:same-code", true)).toEqual([{ at: "ref-app", text: "tries another code", tone: "info" }]);
    expect(askTags(t, "en", LOCKED, "off:ref-cache", true)).toEqual([]);
  });
});

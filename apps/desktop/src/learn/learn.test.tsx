// Learn (D8): one thing to continue with, and a way to everything that teaches. Home's hero.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import type { LearnMark } from "@/bindings";
import { heroDiagram, HERO_STATES } from "@/pages/Home";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { FAKE_DAILY } from "@/test/fakeApi";
import { FAKE_INDEX } from "@/test/fakeLessons";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();
afterEach(() => localStorage.clear());

const mark = (kind: LearnMark["kind"], id: string, more: Partial<LearnMark>): LearnMark => ({ kind, id, step: 0, reached: 0, done_at: null, best: null, updated_at: 1, ...more });
const ALL_READ = FAKE_INDEX.lessons.map((l) => mark("lesson", l.id, { done_at: 5 }));

describe("Learn", () => {
  it("leads to every page that teaches, with how far you are", async () => {
    setFakeApi({ daily: FAKE_DAILY });
    const { user, history } = renderApp("/learn");
    const page = await screen.findByTestId("learn");
    for (const [name, href] of [
      [/^Daily kata/, "/daily"],
      [/^Review/, "/review"],
      [/^Due for a re-solve/, "/progress"],
      [/^Find the flaw/, "/flaws"],
      [/^Outage replays/, "/replays"],
      [/^Game days/, "/gameday"],
      [/^Estimation drills/, "/estimate"],
      [/^Component Guide/, "/guide"],
      [/^Parts at work/, "/guide/parts-at-work"],
      [/^Patterns/, "/patterns"],
      [/^Numbers cheat sheet/, "/numbers"],
      [/^Glossary/, "/glossary"],
      [/^All paths/, "/paths"],
    ] as const)
      expect(await within(page).findByRole("link", { name })).toHaveAttribute("href", href);
    expect(within(page).getByRole("link", { name: /^Daily kata/ })).toHaveTextContent("0/3");
    expect(within(page).getByTestId("learn-decide").querySelectorAll("a").length).toBeGreaterThan(0);
    const paths = within(page).getAllByTestId("learn-path");
    expect(paths[0]).toHaveTextContent("Foundations");
    expect(within(paths[0]!).getByRole("progressbar")).toHaveAttribute("aria-valuemax", "3");
    expect(unnamed(document.body)).toEqual([]);
    await user.click(within(page).getByRole("link", { name: /^Find the flaw/ }));
    expect(history.location.pathname).toBe("/flaws");
    // The rail still says where you are.
    expect(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Learn" })).toHaveAttribute("aria-current", "true");
  });

  it("continues with the lesson left open, at its step, and shows every module", async () => {
    setFakeApi({ learning: [mark("lesson", "caching", { step: 2, reached: 2, updated_at: 9 }), mark("lesson", "one-request", { done_at: 5 })], settings: { "paths.active": "foundations" } });
    renderApp("/learn");
    const next = await screen.findByTestId("learn-continue");
    expect(next).toHaveTextContent("Caching");
    expect(within(next).getByTestId("learn-go")).toHaveTextContent("Continue at step 3");
    expect(within(next).getByTestId("learn-go")).toHaveAttribute("href", "/learn/caching");
    // The followed path's next step is still one click away.
    expect(await screen.findByTestId("learn-path-next")).toHaveAttribute("href", "/guide/cache");
    expect(screen.getByTestId("learn-progress")).toHaveTextContent("1 of 3 lessons done");
    expect(screen.getAllByTestId("module-card").map((a) => a.getAttribute("href"))).toEqual(FAKE_INDEX.modules.map((m) => `/learn/module/${m.id}`));
    expect(screen.getByRole("link", { name: /^Fix the incident/ })).toHaveAttribute("href", "/practice?kind=fix");
    expect(screen.getByRole("link", { name: /^Grow a system/ })).toHaveAttribute("href", "/grow");
  });

  it("offers the next lesson in order when none is open", async () => {
    setFakeApi({ learning: [mark("lesson", "one-request", { done_at: 5 })] });
    renderApp("/learn");
    expect(await screen.findByTestId("learn-go")).toHaveTextContent("Start the lesson");
    expect(screen.getByTestId("learn-go")).not.toHaveAttribute("href", "/learn/one-request");
  });

  it("once every lesson is read it continues with the followed path's next step", async () => {
    setFakeApi({ learning: ALL_READ, settings: { "paths.active": "foundations" } });
    renderApp("/learn");
    const next = await screen.findByTestId("learn-continue");
    expect(next).toHaveTextContent("Foundations, step 1 of 3");
    expect(within(next).getByTestId("learn-go")).toHaveAttribute("href", "/guide/cache");
  });

  it("without a path or a story it continues with the next problem", async () => {
    setFakeApi({ learning: ALL_READ });
    renderApp("/learn");
    expect(await screen.findByTestId("learn-go")).toHaveAttribute("href", expect.stringContaining("/problems/"));
  });

  it("a module shows its lessons as cards with their state, then its quick check", async () => {
    const m = FAKE_INDEX.modules.find((x) => x.lessons.includes("caching"))!;
    setFakeApi({ learning: [mark("lesson", "caching", { step: 2, reached: 2 })] });
    renderApp(`/learn/module/${m.id}`);
    const cards = await screen.findAllByTestId("lesson-card");
    expect(cards.map((a) => a.getAttribute("href"))).toEqual(m.lessons.map((id) => `/learn/${id}`));
    expect(cards[m.lessons.indexOf("caching")]).toHaveTextContent(/Step 3 of \d/);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(m.title.en);
    expect(unnamed(document.body)).toEqual([]);
  });

  it("an unknown module says so", async () => {
    renderApp("/learn/module/nope");
    expect(await screen.findByText("This lesson is unavailable")).toBeInTheDocument();
  });

  it("Home offers the lesson, Progress counts lessons without touching the city", async () => {
    setFakeApi({ learning: [mark("lesson", "caching", { step: 2, reached: 2, updated_at: 9 }), mark("lesson", "one-request", { done_at: 5 })] });
    const { history } = renderApp("/");
    expect(await screen.findByTestId("home-lesson")).toHaveTextContent("step 3");
    expect(screen.getByTestId("home-lesson")).toHaveAttribute("href", "/learn/caching");
    act(() => history.push("/progress"));
    expect(await screen.findByTestId("progress-lessons")).toHaveTextContent("Lessons1/3");
    act(() => history.push("/progress?tab=history"));
    expect(await screen.findByTestId("history-read")).toHaveTextContent(FAKE_INDEX.lessons.find((l) => l.id === "one-request")!.title.en);
  });

  it("the search finds lessons, practice and growing systems, only once something is typed", async () => {
    const { user, history } = renderApp("/");
    await user.click(await screen.findByTestId("home-search"));
    expect(screen.queryByRole("option", { name: /^Lesson:/ })).toBeNull();
    await user.keyboard("link short");
    expect(await screen.findByRole("option", { name: /^Grow a system:/ })).toBeInTheDocument();
    await user.keyboard("{Control>}a{/Control}replicas");
    await user.click(await screen.findByRole("option", { name: /^Lesson:/ }));
    expect(history.location.pathname).toBe("/learn/replicas");
  });

  it("a part's page leads to the lessons about it", async () => {
    renderApp("/guide/cache");
    expect((await screen.findByTestId("guide-lessons")).querySelector('a[href="/learn/caching"]')).not.toBeNull();
  });
});

describe("Home's hero", () => {
  it("shows a system in three states, without a number, and stays on the one you pick", async () => {
    const { user } = renderApp("/");
    const hero = await screen.findByTestId("home-hero");
    expect(within(hero).getByRole("button", { name: "Normal traffic" })).toHaveAttribute("aria-pressed", "true");
    await user.click(within(hero).getByRole("button", { name: "A server dies" }));
    await waitFor(() => expect(within(hero).getByRole("img", { name: /A server dies/ })).toBeInTheDocument());
    const tag = { down: "down", busy: "busy", copies: "more" };
    const [normal, dead, scaled] = HERO_STATES.map((s) => heroDiagram(s, (k) => k, tag));
    expect(normal!.tags).toEqual([]);
    expect(dead!.parts.filter((p) => p.state === "dead")).toHaveLength(1);
    // Nothing is sent to a dead server.
    expect(dead!.wires.filter((w) => w.to === "web-2" || w.from === "web-2").every((w) => w.rate === 0)).toBe(true);
    expect(scaled!.parts.filter((p) => p.kind === "app")).toHaveLength(3);
  });

  it("the search box opens the search", async () => {
    const { user } = renderApp("/");
    await user.click(await screen.findByTestId("home-search"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});

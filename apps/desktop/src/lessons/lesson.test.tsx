import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { unnamed } from "@/test/a11y";
import { fakeLesson } from "@/test/fakeLessons";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { useRun } from "@/solve/run/runStore";
import { useEditor } from "@/solve/store";
import type { Lesson } from "@/bindings";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

let caching: Lesson;
beforeEach(async () => {
  caching = await fakeLesson("caching");
});
const title = () => within(screen.getByTestId("step-text")).getByRole("heading").textContent;
const next = () => screen.getByTestId("lesson-next");
const saved = () => vi.mocked(fake().api.markLearning).mock.calls.at(-1);

describe("a lesson", () => {
  it("goes step by step, asks before it goes on, and never asks twice", async () => {
    const { user } = renderApp("/learn/caching");
    await screen.findByTestId("lesson");
    expect(title()).toBe(caching.steps[0]!.title.en);
    expect(screen.getByTestId("step-counter")).toHaveTextContent(`Step 1 of ${caching.steps.length}`);
    expect(within(screen.getByTestId("number-cards")).getAllByRole("term")).toHaveLength(3);
    const ask = caching.steps.findIndex((s) => s.predict), wrong = caching.steps[ask]!.predict!.answer === 0 ? 1 : 0;
    for (let i = 0; i < ask; i++) await user.click(next());
    expect(title()).toBe(caching.steps[ask]!.title.en);
    expect(next()).toBeDisabled();
    // The arrow does not jump over the question either.
    await user.keyboard("{ArrowRight}");
    expect(title()).toBe(caching.steps[ask]!.title.en);
    // A wrong answer is explained, and the lesson goes on.
    await user.keyboard(String(wrong + 1));
    expect(screen.getByTestId("step-text")).toHaveTextContent(caching.steps[ask]!.body.en);
    expect(screen.getByTestId("step-after")).toHaveTextContent("Not quite.");
    expect(screen.getByTestId("step-after")).toHaveTextContent(caching.steps[ask]!.predict!.after.en.slice(0, 30));
    expect(next()).toBeEnabled();
    await user.keyboard("{ArrowRight}");
    expect(title()).toBe(caching.steps[ask + 1]!.title.en);
    await waitFor(() => expect(saved()).toEqual(["lesson", "caching", ask + 1, false, null]));
    await user.keyboard("{ArrowLeft}");
    expect(next()).toBeEnabled();
    expect(unnamed(document.body)).toEqual([]);
  });

  it("opens where it was left, and at the start once it was finished", async () => {
    setFakeApi({ learning: [{ kind: "lesson", id: "caching", step: 4, reached: 4, done_at: null, best: null, updated_at: 1 }] });
    const { unmount } = renderApp("/learn/caching");
    await screen.findByTestId("lesson");
    expect(title()).toBe(caching.steps[4]!.title.en);
    unmount();
    const last = caching.steps.length - 1;
    setFakeApi({ learning: [{ kind: "lesson", id: "caching", step: last, reached: last, done_at: 5, best: 3, updated_at: 5 }] });
    const { user } = renderApp("/learn/caching");
    await screen.findByTestId("lesson");
    expect(title()).toBe(caching.steps[0]!.title.en);
    // Read before: no question stands in the way.
    for (let i = 0; i < last; i++) await user.click(next());
    expect(title()).toBe(caching.steps[last]!.title.en);
    await waitFor(() => expect(saved()).toEqual(["lesson", "caching", last, true, null]));
  });

  it("says the picture in words and tells about its parts", async () => {
    const { user } = renderApp("/learn/caching");
    await screen.findByTestId("lesson");
    const first = caching.scene.states.find((s) => s.id === caching.steps[0]!.scene)!;
    expect(screen.getByTestId("scene-words")).toHaveTextContent(/^Parts: /);
    const parts = screen.getAllByTestId("scene-part");
    expect(parts).toHaveLength(first.parts.length);
    const db = parts.find((p) => first.parts.find((x) => x.id === p.dataset.part)?.kind === "sql")!;
    await user.click(db);
    expect(await screen.findByTestId("part-card")).toHaveTextContent("Open SQL Database in the Guide");
    // Escape closes the card first, and only then the lesson.
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByTestId("part-card")).toBeNull());
    expect(screen.getByTestId("lesson")).toBeInTheDocument();
    screen.getByTestId("lesson").focus();
    (document.activeElement as HTMLElement).blur();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByTestId("lesson")).toBeNull());
  });

  it("pauses with the space bar", async () => {
    const { user } = renderApp("/learn/caching");
    const stage = await screen.findByTestId("scene-stage");
    expect(stage).toHaveAttribute("data-state", "moving");
    await user.keyboard(" ");
    expect(stage).toHaveAttribute("data-state", "still");
    await user.click(within(stage).getByRole("button", { name: "Play" }));
    expect(stage).toHaveAttribute("data-state", "moving");
  });

  it("shows the cheat sheet, whose links lead back to the step", async () => {
    const { user } = renderApp("/learn/caching");
    await screen.findByTestId("lesson");
    await user.click(screen.getByRole("tab", { name: "Cheat sheet" }));
    const sheet = screen.getByTestId("cheat-sheet");
    expect(sheet).toHaveTextContent(caching.sheet.idea.en);
    for (const g of [...caching.sheet.good, ...caching.sheet.bad]) expect(sheet).toHaveTextContent(g.en);
    const at = caching.steps.findIndex((s) => s.id === caching.sheet.watch[0]!.step);
    await user.click(within(sheet).getAllByRole("button", { name: new RegExp(`^Step ${at + 1}:`) }).at(-1)!);
    expect(title()).toBe(caching.steps[at]!.title.en);
  });

  it("asks its questions, keeps the best result and says what to do next", async () => {
    const { user } = renderApp("/learn/caching");
    await screen.findByTestId("lesson");
    await user.click(screen.getByRole("tab", { name: "Quiz" }));
    for (const [i, q] of caching.quiz.entries()) {
      expect(screen.getByTestId("quiz-position")).toHaveTextContent(`Question ${i + 1} of ${caching.quiz.length}`);
      await user.keyboard(String((i === 0 ? (q.answer + 1) % q.options.length : q.answer) + 1));
      expect(await screen.findByTestId("quiz-feedback")).toHaveTextContent(q.why.en.slice(0, 30));
      await user.click(screen.getByRole("button", { name: i + 1 < caching.quiz.length ? "Next question" : "See the result" }));
    }
    const right = caching.quiz.length - 1;
    expect(screen.getByTestId("quiz-end")).toHaveTextContent(`${right}/${caching.quiz.length}`);
    expect(saved()).toEqual(["lesson", "caching", 0, false, right]);
    expect(vi.mocked(fake().api.answerQuiz).mock.calls[0]![0]).toBe("lesson:caching:1");
    expect(within(await screen.findByTestId("what-next")).getAllByRole("link").length).toBeGreaterThan(0);
  });

  it("is written in Spanish too", async () => {
    setFakeApi({ settings: { ui_lang: "es" } });
    renderApp("/learn/caching");
    await screen.findByTestId("lesson");
    await waitFor(() => expect(title()).toBe(caching.steps[0]!.title.es));
    expect(screen.getByRole("tab", { name: "Resumen" })).toBeInTheDocument();
  });
});

describe("a measured design in the Sandbox", () => {
  it("opens laid out like the picture, unsaved, with the traffic of the lesson", async () => {
    const base = fake().api.lesson, design = { id: "m", name: "m", problem_id: null, groups: [], notes: [], viewport: { x: 0, y: 0, zoom: 1 }, nodes: ["client", "app", "sql", "lb"].map((kind) => ({ id: kind, kind, flavour: "generic", label: "", position: { x: 0, y: 0 }, props: {}, group_id: null })), edges: [["client", "lb"], ["lb", "app"], ["app", "sql"]].map(([from, to]) => ({ id: `${from}-${to}`, from, to, protocol: "http" })) };
    vi.mocked(base).mockImplementation(async (id: string) => ({ ...(await fakeLesson(id)), designs: [{ id: "before", design: design as never, peak_rps: 1950 }] }));
    const { user, history } = renderApp("/learn/caching");
    await user.click(await screen.findByTestId("open-in-sandbox"));
    await waitFor(() => expect(history.location.pathname).toBe("/sandbox"));
    const doc = useEditor.getState().doc;
    expect(doc.nodes.map((n) => n.id).sort()).toEqual(["app", "client", "lb", "sql"]);
    expect(new Set(doc.nodes.map((n) => `${n.position.x},${n.position.y}`)).size).toBe(4);
    expect(useEditor.getState().path).toBeNull();
    expect(await screen.findByRole("combobox", { name: /traffic/i })).toHaveTextContent("Traffic of the lesson");
    await user.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => expect(vi.mocked(fake().api.startRun).mock.calls.at(-1)?.[1]).toMatchObject({ lesson: "caching/before", durationS: null }));
    // Another design never gets it.
    useEditor.getState().newDesign("x");
    await useRun.getState().start({ ...design, id: "other" } as never);
    expect(vi.mocked(fake().api.startRun).mock.calls.at(-1)?.[1]).toMatchObject({ lesson: null });
  });
});

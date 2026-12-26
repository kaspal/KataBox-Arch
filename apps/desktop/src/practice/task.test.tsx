import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import type { Task } from "@/bindings";
import { sceneDiagrams } from "@/lessons/scene";
import { unnamed } from "@/test/a11y";
import { fakeTask } from "@/test/fakeLessons";
import { useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();
const saved = () => vi.mocked(fake().api.markLearning).mock.calls;
const cards = () => screen.queryByTestId("number-cards")?.textContent ?? "";

describe("practice", () => {
  it("fix the incident: a wrong answer plays its result and says why, the right one ends it", async () => {
    const task = await fakeTask("cache-stampede"), { user } = renderApp("/practice/cache-stampede");
    await screen.findByTestId("task");
    expect(screen.getByTestId("task-state")).toHaveTextContent("In trouble");
    const buttons = () => within(screen.getByTestId("task-options")).getAllByRole("button");
    expect(buttons()).toHaveLength(task.options!.length);
    for (const [k, o] of task.options!.entries()) {
      if (o.verdict === "fixed") continue;
      await user.click(buttons()[k]!);
      expect(screen.getByTestId("task-answer")).toHaveTextContent(o.after.en.slice(0, 40));
      for (const m of o.metrics) expect(cards()).toContain(m.value.en);
      expect(screen.getByTestId("task-state")).toHaveTextContent("In trouble");
      await user.click(screen.getByRole("button", { name: "Try something else" }));
      for (const m of task.ask!.metrics) expect(cards()).toContain(m.value.en);
    }
    expect(saved()).toHaveLength(0);
    const right = task.options!.findIndex((o) => o.verdict === "fixed");
    await user.keyboard(String(right + 1));
    expect(screen.getByTestId("task-state")).toHaveTextContent("Fixed");
    expect(screen.getByTestId("task-answer")).toHaveTextContent(/^Fixed\./);
    await waitFor(() => expect(saved().at(-1)).toEqual(["task", "cache-stampede", 0, true, null]));
    expect(unnamed(document.body)).toEqual([]);
    // Afterwards the others can still be looked at.
    await user.click(buttons()[right === 0 ? 1 : 0]!);
    expect(screen.getByTestId("task-state")).toHaveTextContent("In trouble");
    expect(screen.getByTestId("task-next")).toBeInTheDocument();
  });

  it("find the weak point: every part answers, the right one leads to the change", async () => {
    const task = await fakeTask("single-primary"), { user } = renderApp("/practice/single-primary");
    await screen.findByTestId("task");
    const names = within(screen.getByTestId("part-names")).getAllByRole("button");
    expect(names).toHaveLength(Object.keys(task.wrong!).length + 1);
    const [other, why] = Object.entries(task.wrong!)[0]!, part = (id: string) => screen.getAllByTestId("scene-part").find((p) => p.dataset.part === id)!;
    await user.click(part(other));
    expect(screen.getByTestId("task-answer")).toHaveTextContent(`Not this one. ${why!.en.slice(0, 30)}`);
    expect(part(other)).toHaveAttribute("data-mark", "wrong");
    await user.click(part(task.part!));
    expect(screen.getByTestId("task-answer")).toHaveTextContent("Found it.");
    await user.click(screen.getByTestId("task-mend"));
    const right = task.options!.findIndex((o) => o.verdict === "fixed");
    await user.click(within(screen.getByTestId("task-options")).getAllByRole("button")[right]!);
    expect(screen.getByTestId("task-state")).toHaveTextContent("Mended");
    // One of Arch's own flaws: the same one waits on the canvas.
    expect(within(await screen.findByTestId("task-links")).getAllByRole("link").length).toBeGreaterThan(0);
  });

  it("finish the design: the chosen part drops into the empty place", async () => {
    const task = await fakeTask("two-leeks"), { user } = renderApp("/practice/two-leeks");
    await screen.findByTestId("task");
    expect(screen.getByTestId("task-state")).toHaveTextContent("One part missing");
    const right = task.options!.findIndex((o) => o.verdict === "fixed"), count = screen.getAllByTestId("scene-part").filter((p) => !(p as HTMLButtonElement).disabled).length;
    await user.click(within(screen.getByTestId("task-options")).getAllByRole("button")[right]!);
    expect(screen.getByTestId("task-answer")).toHaveTextContent("That is it.");
    expect(screen.getAllByTestId("scene-part").filter((p) => !(p as HTMLButtonElement).disabled)).toHaveLength(count + 1);
  });

  it("quick check: eight questions, each once, the result is kept", async () => {
    const task = await fakeTask("more-people"), { user } = renderApp("/practice/more-people");
    const seen = new Set<string>();
    for (let i = 0; i < task.questions!.length; i++) {
      const card = await screen.findByTestId("quiz-question"), q = task.questions!.find((x) => card.textContent!.includes(x.q.en))!;
      seen.add(q.q.en);
      await user.keyboard(String(q.answer + 1));
      await screen.findByTestId("quiz-feedback");
      await user.click(screen.getByRole("button", { name: i < 7 ? "Next question" : "See the result" }));
    }
    expect(seen.size).toBe(8);
    expect(screen.getByTestId("quiz-end")).toHaveTextContent("8/8");
    await waitFor(() => expect(saved().at(-1)).toEqual(["task", "more-people", 0, true, 8]));
  });

  it("lists the tasks by kind and says which are done", async () => {
    const { user } = renderApp("/practice");
    expect(await screen.findAllByTestId("task-card")).toHaveLength(1);
    await user.click(screen.getByRole("tab", { name: /Find the weak point/ }));
    await waitFor(() => expect(screen.getByTestId("task-card")).toHaveAttribute("href", expect.stringContaining("/practice/single-primary")));
    expect(unnamed(document.body)).toEqual([]);
  });
});

describe("all the tasks of the content", () => {
  const all = Object.values(import.meta.glob<Task>("../../../../content/lessons/tasks/*.json", { eager: true, import: "default" })), chosen = all.filter((x) => x.kind !== "check");
  const t = ((k: string) => k) as never;
  it("are 20 incidents, 20 weak points, 15 designs and 13 checks", () => {
    expect(["fix", "weak", "finish", "check"].map((k) => all.filter((x) => x.kind === k).length)).toEqual([20, 20, 15, 13]);
  });
  it.each(chosen.map((x) => [x.id, x] as const))("%s: every option shows a picture of its own and one is right", (_, x) => {
    const states = sceneDiagrams(x.id, x.scene!, "en", t), before = JSON.stringify(states.get((x.found ?? x.ask)!.scene));
    expect(x.options!.filter((o) => o.verdict === "fixed")).toHaveLength(1);
    const seen = x.options!.map((o) => JSON.stringify({ ...states.get(o.scene)!, scene: null }));
    for (const s of seen) expect(s).not.toBe(before);
    expect(new Set(x.options!.map((o) => o.scene)).size).toBe(x.options!.length);
    for (const o of x.options!) expect(o.after.en && o.after.es).toBeTruthy();
    if (x.kind === "weak") for (const p of states.get(x.ask!.scene)!.parts) expect(p.id === x.part || x.wrong![p.id]).toBeTruthy();
  });
});

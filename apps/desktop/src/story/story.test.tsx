// N8: story mode. The chapter map on Home and the Story page say each chapter's state in
// words; a solved chapter offers its game day, a locked one says how it opens.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import type { ChapterView, Registry, StoryView } from "@/bindings";
import { makeWiring } from "@/solve/wiring";
import { CHAPTER_ART, chapterDrawing } from "@/story/art";
import { FAKE_BRIEF } from "@/test/fakeProblems";
import fixture from "@/test/fixtures/registry.json";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";
import { nextChapter } from "./Story";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

const chapter = (n: number, status: string): ChapterView => ({
  id: `ch${n}`,
  number: n,
  problem_id: `story--ch${n}`,
  title: `Chapter title ${n}`,
  title_es: `Título ${n}`,
  title_pt: null,
  headline: `Headline ${n}.`,
  headline_es: `Titular ${n}.`,
  headline_pt: null,
  brief: `Brief ${n}.`,
  brief_es: `Resumen ${n}.`,
  brief_pt: null,
  status,
  best_score: status === "solved" ? 80 : null,
  lesson: n === 2 ? { id: "hello-traffic", title: "Hello, traffic", title_es: "Hola, tráfico", title_pt: null, done: false } : null,
  game_day: { id: "bad-deploy", title: "Something just shipped", title_es: "Algo se acaba de desplegar", title_pt: null, done: n === 1 },
});

const STORY: StoryView = {
  id: "growth",
  title: "From 100 users to 100 million",
  title_es: "De 100 usuarios a 100 millones",
  title_pt: null,
  intro: "Two friends start a link shortener.",
  intro_es: "Dos amigos empiezan un acortador.",
  intro_pt: null,
  chapters: [chapter(1, "solved"), chapter(2, "open"), chapter(3, "locked")],
  solved: 1,
};

describe("story mode (N8)", () => {
  it("continues with the first open chapter", () => {
    expect(nextChapter(STORY.chapters)?.id).toBe("ch2");
    expect(nextChapter([chapter(1, "solved")])).toBeUndefined();
  });

  it("shows the chapter map on Home", async () => {
    setFakeApi({ story: STORY });
    renderApp("/");
    const map = await screen.findByTestId("story-map");
    expect(within(map).getByText("1 of 3 chapters solved")).toBeInTheDocument();
    expect(within(map).getByRole("link", { name: "Chapter 1: Chapter title 1 (Solved)" })).toHaveAttribute("href", "/story#chapter-ch1");
    expect(within(map).getByRole("link", { name: "Chapter 3: Chapter title 3 (Locked)" })).toBeInTheDocument();
    expect(within(map).getByRole("link", { name: "Continue: chapter 2, Chapter title 2" })).toHaveAttribute("href", "/problems/story--ch2");
  });

  it("hides the map when there is no story", async () => {
    setFakeApi();
    renderApp("/");
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByTestId("story-map")).not.toBeInTheDocument();
  });

  it("shows a chapter at a time with its lesson, state and game day", async () => {
    setFakeApi({ story: STORY });
    const { user } = renderApp("/story");
    // It opens at the chapter to continue with.
    const card = await screen.findByTestId("story-chapter");
    expect(card).toHaveTextContent("Chapter title 2");
    expect(card).toHaveTextContent("Brief 2.");
    expect(within(card).getByRole("link", { name: "Before you start: Hello, traffic" })).toHaveAttribute("href", "/samples/hello-traffic");
    expect(card).toHaveTextContent("A game day opens after you solve this chapter.");
    expect(screen.getByRole("link", { name: "Start from your chapter 1 design" })).toHaveAttribute("href", "/problems/story--ch2");

    const map = screen.getByTestId("story-map-page");
    expect(within(map).getByRole("progressbar", { name: "1 of 3 chapters solved" })).toHaveAttribute("aria-valuenow", "1");
    expect(within(map).getByRole("button", { name: "Chapter 2: Chapter title 2 (Open)" })).toHaveAttribute("aria-current", "step");
    expect(within(map).getByText("Chapter title 3")).toBeInTheDocument();
    expect(unnamed(document.body)).toEqual([]);

    await user.click(within(map).getByRole("button", { name: "Chapter 1: Chapter title 1 (Solved)" }));
    expect(screen.getByTestId("story-chapter")).toHaveTextContent("Chapter title 1");
    expect(screen.getByTestId("story-chapter")).toHaveTextContent("Solved · best 80");
    expect(screen.getByRole("link", { name: "Game day played: Something just shipped" })).toHaveAttribute("href", "/gameday/bad-deploy");
    expect(screen.getByRole("link", { name: "Open again" })).toHaveAttribute("href", "/problems/story--ch1");
  });

  it("grows with the slider: a locked chapter is a drawing, says how it opens and tells nothing more", async () => {
    setFakeApi({ story: STORY });
    const { user } = renderApp("/story");
    const slider = await screen.findByRole("slider", { name: "Drag to grow it" });
    expect(slider).toHaveValue("1");
    expect(slider).toHaveAttribute("aria-valuetext", "Chapter 2: Chapter title 2 (Open)");
    fireEvent.change(slider, { target: { value: "2" } });
    const card = screen.getByTestId("story-chapter");
    expect(card).toHaveTextContent("Chapter title 3");
    expect(card).toHaveTextContent("Opens when you solve the chapter before.");
    expect(card).not.toHaveTextContent("Brief 3.");
    expect(screen.getByRole("list", { name: "A drawing of its size, not a solution" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Start|Begin/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Go to chapter 2" }));
    expect(screen.getByTestId("story-chapter")).toHaveTextContent("Chapter title 2");
  });

  it("opens at the chapter the address names, with your own design and its loads", async () => {
    const own = { ...chapterDrawing("read-heavy").design, problem_id: "story--ch2" };
    setFakeApi({ story: STORY });
    vi.mocked(fake().api.problemBrief).mockImplementation(async (id) => ({ ...FAKE_BRIEF, summary: { ...FAKE_BRIEF.summary, id }, draft: own }));
    vi.mocked(fake().api.quietCheck).mockResolvedValue({ loads: [{ id: "app-0", util: 91, overloaded: false }], cost_month: 10, busiest: null, tip: null });
    renderApp("/story#chapter-ch2");
    const picture = await screen.findByRole("list", { name: "Your design on a normal day" });
    expect(await within(picture).findByText(/App Server.*91%/)).toBeInTheDocument();
    expect(fake().api.quietCheck).toHaveBeenCalledWith(own, "story--ch2");
    expect(screen.getByTestId("story-peak")).toBeInTheDocument();
  });

  it("every chapter has a drawing whose wires the editor allows, and a dark Region is down", () => {
    const story = readFileSync("../../content/story/story.toml", "utf8");
    const ids = [...story.matchAll(/\[chapter\.change\]\s*\nid = "([^"]+)"/g)].map((m) => m[1]!);
    expect(ids.length).toBeGreaterThanOrEqual(8);
    for (const id of ids) expect(CHAPTER_ART[id], id).toBeDefined();
    expect(Object.values(chapterDrawing("two-regions").loads ?? {}).some((l) => l.down)).toBe(true);
    expect(chapterDrawing("launch").loads).toBeNull();
    const { allowed } = makeWiring(fixture.registry as unknown as Registry);
    for (const id of Object.keys(CHAPTER_ART)) {
      const { design } = chapterDrawing(id);
      const kind = (x: string) => design.nodes.find((n) => n.id === x)!.kind;
      for (const e of design.edges) expect(allowed(kind(e.from), kind(e.to)), `${id} ${e.id}`).toContain(e.protocol);
    }
  });
});

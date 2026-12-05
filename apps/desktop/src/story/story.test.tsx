// N8: story mode. The chapter map on Home and the chapter list say each chapter's state in
// words; a solved chapter offers its game day, a locked one says how it opens.
import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import type { ChapterView, StoryView } from "@/bindings";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";
import { nextChapter } from "./Story";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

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
    expect(within(map).getByRole("link", { name: "Chapter 1: Chapter title 1 (Solved)" })).toBeInTheDocument();
    expect(within(map).getByRole("link", { name: "Chapter 3: Chapter title 3 (Locked)" })).toBeInTheDocument();
    expect(within(map).getByRole("link", { name: "Continue: chapter 2, Chapter title 2" })).toHaveAttribute("href", "/problems/story--ch2");
  });

  it("hides the map when there is no story", async () => {
    setFakeApi();
    renderApp("/");
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByTestId("story-map")).not.toBeInTheDocument();
  });

  it("lists the chapters with their lesson, state and game day", async () => {
    setFakeApi({ story: STORY });
    renderApp("/story");
    const chapters = await screen.findAllByTestId("story-chapter");
    expect(chapters).toHaveLength(3);
    // Q3: the larger map with progress, and each chapter's art.
    const map = screen.getByTestId("story-map-page");
    expect(within(map).getByRole("progressbar", { name: "1 of 3 chapters solved" })).toHaveAttribute("aria-valuenow", "1");
    expect(within(map).getByRole("link", { name: "Chapter 2: Chapter title 2 (Open)" })).toHaveAttribute("href", "/story#chapter-ch2");
    expect(within(map).getByText("Chapter title 3")).toBeInTheDocument();
    expect(screen.getAllByTestId("story-chapter-art")).toHaveLength(3);
    expect(chapters[0]).toHaveTextContent("Solved · best 80");
    expect(within(chapters[0]!).getByRole("link", { name: "Game day played: Something just shipped" })).toBeInTheDocument();
    expect(within(chapters[1]!).getByRole("link", { name: "Before you start: Hello, traffic" })).toBeInTheDocument();
    expect(within(chapters[1]!).getByRole("link", { name: "Start from your chapter 1 design" })).toHaveAttribute("href", "/problems/story--ch2");
    expect(chapters[1]).toHaveTextContent("A game day opens after you solve this chapter.");
    expect(chapters[2]).toHaveTextContent("Opens when you solve the chapter before.");
    expect(within(chapters[2]!).queryByRole("link", { name: /Start|Begin/ })).not.toBeInTheDocument();
    expect(unnamed(document.body)).toEqual([]);
  });
});

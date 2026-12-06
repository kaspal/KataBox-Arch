// A6: scenes are decorative, still in reduced motion, and the hero loop waits for the reader.
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, screen } from "@testing-library/react";
import { useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { useLoop } from "@/scenes/SceneView";
import { readFileSync } from "node:fs";
import { CHAPTER_ART, chainScene, chapterScene, heroScene, kindGlyph, kindsGlyph, platformScene } from "@/scenes/scenes";
import { PAPER, INK, toSvgString } from "@katabox/stage";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

describe("scenes (A6)", () => {
  it("draws the Home hero in three steps: normal, a server down (✕), autoscaled to three", () => {
    const alts = ["a", "b", "c"] as const;
    const svg = (s: number) => heroScene(s, alts)({ theme: PAPER }).layers.map(toSvgString).join("");
    expect(svg(0)).not.toContain("✕");
    expect(svg(1)).toContain("✕");
    expect((svg(2).match(/stg-down/g) ?? []).length).toBe(0);
    expect(heroScene(1, alts)({ theme: INK }).alt).toBe("b");
  });

  it("has art for every story chapter (Q3), with a dark Region marked down", () => {
    const story = readFileSync("../../content/story/story.toml", "utf8");
    const ids = [...story.matchAll(/\[chapter\.change\]\s*\nid = "([^"]+)"/g)].map((m) => m[1]!);
    expect(ids.length).toBeGreaterThanOrEqual(8);
    for (const id of ids) expect(CHAPTER_ART[id], id).toBeDefined();
    const svg = (id: string) => chapterScene(id)({ theme: PAPER }).layers.map(toSvgString).join("");
    expect(svg("two-regions")).toContain("✕");
    expect(svg("launch")).not.toContain("✕");
    expect(svg("viral-week")).not.toBe(svg("launch"));
  });

  it("fills a track's platform with a block per solved problem", () => {
    const blocks = (n: number) => platformScene(Array.from({ length: 10 }, (_, i) => ({ solved: i < n, difficulty: "easy" as const })), "")({ theme: PAPER });
    const count = (o: ReturnType<typeof blocks>) => (o.layers.map(toSvgString).join("").match(/url\(#stg-paper-green\)/g) ?? []).length;
    expect(count(blocks(0))).toBe(0);
    expect(count(blocks(4))).toBeGreaterThan(count(blocks(1)));
  });

  it("builds glyphs and chains for any kind", () => {
    expect(kindGlyph("sql")({ theme: PAPER }).layers.length).toBe(5);
    expect(kindsGlyph(["cache", "queue"])({ theme: PAPER }).layers.map(toSvgString).join("")).toContain("stg-paper-yellow");
    expect(chainScene(["client", "app", "sql"], "x", { flow: true })({ theme: PAPER }).streams).toHaveLength(2);
  });

  it("the hero loop advances, and stays on its first step in reduced motion", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useLoop(3, 1000));
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current).toBe(1);
    document.documentElement.classList.add("reduce-motion");
    const still = renderHook(() => useLoop(3, 1000));
    act(() => vi.advanceTimersByTime(5000));
    expect(still.result.current).toBe(0);
    document.documentElement.classList.remove("reduce-motion");
    vi.useRealTimers();
  });

  it("Home's hero scene is decorative and still in reduced motion", async () => {
    localStorage.setItem("katabox-arch.ui.motion", "reduced");
    renderApp("/");
    const hero = await screen.findByTestId("home-hero-scene");
    const scene = hero.querySelector("[data-scene]")!;
    expect(scene).toHaveAttribute("aria-hidden", "true");
    expect(scene.querySelector("svg")).toHaveAttribute("data-still", "true");
    localStorage.removeItem("katabox-arch.ui.motion");
  });
});

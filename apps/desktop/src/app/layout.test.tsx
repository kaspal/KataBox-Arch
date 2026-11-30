// U2: one scroll container. The window never scrolls (html, body and #root clip), and #main —
// the page content area — scrolls and is the containing block for absolutely positioned bits
// (sr-only labels escaped it before and stretched the document on Guide entries and Settings).
// jsdom has no layout, so this checks the rules that guarantee it; the real-layout sweep over
// every route at 1280×800 and 1920×1080 is in the U2 report.
import { describe, expect, it, vi } from "vitest";
import { waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

// Vitest runs with `css: false`, so the file is read as text.
const layoutCss = readFileSync("src/styles/layout.css", "utf8");

const ROUTES = ["/", "/guide/cache", "/patterns/cache-aside", "/settings", "/progress", "/problems", "/samples"];

describe("layout (U2)", () => {
  it.each(ROUTES)("%s: the document can't scroll; #main is the one scroll container", async (path) => {
    const style = document.createElement("style");
    style.textContent = layoutCss;
    document.head.appendChild(style);
    try {
      renderApp(path);
      await waitFor(() => expect(document.querySelector("main#main")).not.toBeNull());
      for (const el of [document.documentElement, document.body]) {
        expect(getComputedStyle(el).overflow, el.tagName).toBe("hidden");
      }
      const main = document.getElementById("main")!;
      expect(getComputedStyle(main).position).toBe("relative");
      expect(getComputedStyle(main).overflow).toBe("auto");
      expect(document.querySelectorAll("main")).toHaveLength(1);
      // Every sr-only element sits inside #main or the app frame, never on the document.
      for (const el of document.querySelectorAll("main .sr-only")) expect(main.contains(el)).toBe(true);
    } finally {
      style.remove();
    }
  });
});

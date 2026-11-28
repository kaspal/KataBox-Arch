import { describe, expect, it } from "vitest";
import { applyTheme, readTheme, resolveTheme } from "@/lib/prefs";

describe("themes (ADR 0012)", () => {
  it("reads the new names and maps the old light/dark values", () => {
    expect(readTheme("paper")).toBe("paper");
    expect(readTheme("blueprint")).toBe("blueprint");
    expect(readTheme("light")).toBe("paper");
    expect(readTheme("dark")).toBe("ink");
    expect(readTheme("neon")).toBeNull();
    expect(readTheme(3)).toBeNull();
  });

  it("follows the system with Paper or Ink", () => {
    expect(["paper", "ink"]).toContain(resolveTheme("system"));
    expect(resolveTheme("blueprint")).toBe("blueprint");
  });

  it("sets data-theme and the dark class for Ink and Blueprint only", () => {
    const root = document.documentElement;
    applyTheme("blueprint");
    expect(root.dataset.theme).toBe("blueprint");
    expect(root).toHaveClass("dark");
    applyTheme("paper");
    expect(root.dataset.theme).toBe("paper");
    expect(root).not.toHaveClass("dark");
    applyTheme("ink");
    expect(root).toHaveClass("dark");
  });
});

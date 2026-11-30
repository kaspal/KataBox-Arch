// I6: badges on Progress, earned locally; each says its tier and state in words.
import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

describe("badges (I6)", () => {
  it("show on Progress, earned first, with their tier and progress in words", async () => {
    renderApp("/progress?tab=badges");
    const section = await screen.findByTestId("progress-badges");
    expect(within(section).getByTestId("badges-count")).toHaveTextContent("2 of 4 earned");
    const tiles = within(section).getAllByTestId("badge");
    expect(tiles).toHaveLength(4);
    // Families with an earned badge come first; lessons (none earned) last.
    expect(tiles[0]).toHaveAttribute("data-earned", "true");
    expect(tiles[3]).not.toHaveAttribute("data-earned");
    expect(within(section).getByLabelText("Earned: Core track, First step")).toBeInTheDocument();
    expect(within(section).getByLabelText("Not yet: Core track, Halfway, 1 of 30")).toBeInTheDocument();
    expect(within(section).getByLabelText("Not yet: Lessons, First step, 0 of 1")).toBeInTheDocument();
    // F7: one row per family, the families with earned badges first, tiers in order.
    const fams = within(section).getAllByTestId("badge-family");
    expect(fams).toHaveLength(3);
    expect(fams[0]).toHaveAccessibleName("Core track");
    expect(fams[2]).toHaveAccessibleName("Lessons");
    expect(within(fams[0]!).getAllByTestId("badge").map((x) => x.getAttribute("aria-label"))[0]).toMatch(/First step/);
    expect(section).toHaveTextContent("Nothing is sent anywhere.");
    expect(unnamed(section)).toEqual([]);
  });
});

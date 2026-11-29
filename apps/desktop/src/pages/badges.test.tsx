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
    renderApp("/progress");
    const section = await screen.findByTestId("progress-badges");
    expect(within(section).getByTestId("badges-count")).toHaveTextContent("2 of 4 earned");
    const tiles = within(section).getAllByTestId("badge");
    expect(tiles).toHaveLength(4);
    // Earned ones come first.
    expect(tiles[0]).toHaveAttribute("data-earned", "true");
    expect(tiles[1]).toHaveAttribute("data-earned", "true");
    expect(within(section).getByLabelText("Earned: Core track, First step")).toBeInTheDocument();
    expect(within(section).getByLabelText("Not yet: Core track, Halfway, 1 of 30")).toBeInTheDocument();
    expect(within(section).getByLabelText("Not yet: Lessons, First step, 0 of 1")).toBeInTheDocument();
    expect(section).toHaveTextContent("Nothing is sent anywhere.");
    expect(unnamed(section)).toEqual([]);
  });
});

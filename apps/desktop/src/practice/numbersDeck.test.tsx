// N2: today's numbers flashcards on Home.
import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

describe("Numbers to know (N2)", () => {
  it("goes through today's cards: a miss first, then a new one, each judged in Rust", async () => {
    const f = setFakeApi();
    const { user } = renderApp("/");
    const deck = await screen.findByTestId("numbers-deck");
    expect(within(deck).getByRole("heading", { name: "Numbers to know" })).toBeInTheDocument();
    expect(within(deck).getByTestId("numbers-deck-count")).toHaveTextContent("Card 1 of 2");
    expect(within(deck).getByText("Missed before: once more")).toBeInTheDocument();
    await user.click(within(deck).getByRole("button", { name: "86,400" }));
    expect(f.api.answerQuiz).toHaveBeenCalledWith("number:seconds-per-day:1", 2, expect.any(String));
    // After answering: the drills that use the number, and on to the next card.
    expect(await within(deck).findByTestId("numbers-drills")).toHaveTextContent("Used in the estimation drills of");
    expect(within(deck).getByRole("link", { name: /URL Shortener/ })).toHaveAttribute("href", "/estimate?problem=url-shortener");
    await user.click(within(deck).getByTestId("numbers-deck-next"));
    expect(within(deck).getByTestId("numbers-deck-count")).toHaveTextContent("Card 2 of 2");
    await user.click(within(deck).getByRole("button", { name: "16 B" }));
    // No drills use it: no links, straight to Finish.
    await user.click(await within(deck).findByRole("button", { name: "Finish" }));
    expect(within(deck).getByTestId("numbers-deck-done")).toHaveTextContent("Done for today");
    expect(within(deck).getByRole("link", { name: /whole numbers sheet/ })).toHaveAttribute("href", "/numbers");
  });

  it("stays out of the way when there are no cards", async () => {
    setFakeApi({ numbersDeck: [] });
    renderApp("/");
    await screen.findByTestId("home-hero");
    expect(screen.queryByTestId("numbers-deck")).toBeNull();
  });
});

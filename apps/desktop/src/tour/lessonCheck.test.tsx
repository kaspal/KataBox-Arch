// I1: the lesson check after a lesson's last step, and glossary terms in captions.
import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { useFakeApi } from "@/test/mockApi";
import { renderApp, renderWithProviders } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";
import { GlossaryText } from "@/components/GlossaryText";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

describe("lesson check (I1)", () => {
  it("is offered on a lesson and highlighted once the last step is reached", async () => {
    const { user } = renderApp("/samples/hello-traffic");
    const open = await screen.findByTestId("lesson-check-open");
    expect(open).toHaveTextContent("Check yourself");
    expect(fake().api.quiz).toHaveBeenCalledWith("sample:hello-traffic");
    // Not yet at the end: the quiet style.
    expect(open.className).toContain("border");
    await user.click(await screen.findByRole("button", { name: /^Next/ }));
    await waitFor(() => expect(fake().api.setSamplePlayed).toHaveBeenCalledWith("hello-traffic"));
    await waitFor(() => expect(screen.getByTestId("lesson-check-open").className).not.toContain("border-input"));

    await user.click(screen.getByTestId("lesson-check-open"));
    const dialog = await screen.findByTestId("lesson-check");
    expect(within(dialog).getByRole("heading", { name: "Lesson check" })).toBeInTheDocument();
    const questions = within(dialog).getAllByTestId("quiz-question");
    expect(questions.length).toBeGreaterThan(0);
    // Answering goes through the same command as every quiz (a miss joins the review queue).
    await user.click(within(questions[0]!).getAllByRole("button")[0]!);
    await waitFor(() => expect(fake().api.answerQuiz).toHaveBeenCalled());
    expect(vi.mocked(fake().api.answerQuiz).mock.calls[0]![0]).toMatch(/^sample:hello-traffic:1$/);
    expect(unnamed(dialog)).toEqual([]);
  });
});

describe("moving between lessons", () => {
  it("starts the next lesson at its first step (no stale step index)", async () => {
    const { user, history } = renderApp("/samples/hello-traffic");
    await user.click(await screen.findByRole("button", { name: /^Next/ }));
    expect(screen.getByTestId("step-counter")).toHaveTextContent("step 2 of 2");
    act(() => void history.push("/samples/hello-short"));
    expect(await screen.findByRole("heading", { level: 1, name: "Hello, short" })).toBeInTheDocument();
    expect(screen.getByTestId("step-counter")).toHaveTextContent("step 1 of 1");
  });
});

describe("glossary terms in captions (I1)", () => {
  it("marks the first use of a term with its definition, keyboard reachable", async () => {
    renderWithProviders(<GlossaryText text="A short TTL, and another TTL; failover is fast." />);
    const terms = await screen.findAllByTestId("glossary-term");
    expect(terms.map((t) => t.textContent)).toEqual(["TTL", "failover"]);
    expect(terms[0]).toHaveAttribute("href", expect.stringContaining("/glossary"));
    // A link: reachable with Tab, and the tooltip opens on focus.
    terms[0]!.focus();
    expect(await screen.findAllByText("How long a cached copy lives.")).not.toHaveLength(0);
  });
});

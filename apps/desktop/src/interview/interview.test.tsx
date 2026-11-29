// I3 · Interview mode: requirements → design on the problem's page → rubric and debrief.
import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";
import { clock, useInterview } from "./interviewStore";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

describe("interview mode (I3)", () => {
  it("runs from the brief's link through the requirements, the design and the debrief", async () => {
    act(() => useInterview.getState().quit());
    const { user, history } = renderApp("/problems/url-shortener");
    const link = await screen.findByTestId("interview-link");
    expect(link).toHaveTextContent("Practise it as an interview");
    await user.click(link);

    // 1. Requirements: questions with an Ask button; asking shows the brief's answer.
    expect(await screen.findByRole("heading", { level: 1, name: /^Interview:/ })).toBeInTheDocument();
    expect(screen.getByTestId("interview-clock")).toHaveTextContent(/^4[45]:\d\d$/);
    const questions = await screen.findAllByTestId("interview-question");
    expect(questions).toHaveLength(3);
    await user.click(within(questions[0]!).getByRole("button", { name: "Ask" }));
    expect(within(questions[0]!).getByTestId("interview-answer")).toHaveTextContent("12,000 requests a second at peak.");
    await user.click(within(questions[1]!).getByRole("button", { name: "Ask" }));
    expect(within(questions[1]!).getByTestId("interview-answer")).toHaveTextContent("It doesn't change the design here.");
    await user.click(within(questions[2]!).getByRole("button", { name: "Ask" }));
    expect(within(questions[2]!).getByTestId("interview-answer")).toHaveTextContent("Redirect (95%)");
    expect(unnamed(document.body)).toEqual([]);

    // 2. Design on the problem's page, with the interview bar.
    await user.click(screen.getByTestId("interview-to-design"));
    await waitFor(() => expect(history.location.pathname).toBe("/problems/url-shortener"));
    const bar = await screen.findByTestId("interview-bar");
    expect(within(bar).getByRole("timer")).toBeInTheDocument();
    await user.click(within(bar).getByTestId("interview-finish"));

    // 3. The debrief: judged in Rust with what was asked; the rubric and its lines.
    await waitFor(() => expect(history.location.pathname).toBe("/interview/url-shortener"));
    const [, , asked] = vi.mocked(fake().api.interviewDebrief).mock.calls[0]!;
    expect(asked).toEqual(["peak_rps", "language", "request_types"]);
    const debrief = await screen.findByTestId("interview-debrief");
    expect(within(debrief).getByTestId("interview-total")).toHaveTextContent("70/100");
    expect(within(debrief).getByRole("progressbar", { name: "SLOs met (tests passed)" })).toHaveAttribute("aria-valuenow", "35");
    const lines = within(debrief).getByTestId("interview-lines");
    expect(lines).toHaveTextContent("Not asked:");
    expect(within(lines).getByText("What can it cost a month?").tagName).toBe("LI");
    expect(within(lines).getByText("Which programming language must the services use?").tagName).toBe("LI");
    // F7: no question mark meets other punctuation.
    expect(lines.textContent).not.toMatch(/\?[;.,]/);
    expect(lines).toHaveTextContent("The design passed all 3 tests.");
    expect(lines).toHaveTextContent("$1,400 a month, over the $1,000 budget.");
    expect(lines).toHaveTextContent("Missing key pieces: Cache.");
    // The bar is gone once scored; nothing was recorded as a submission.
    expect(screen.queryByTestId("interview-bar")).toBeNull();
    expect(fake().api.submitDesign).not.toHaveBeenCalled();
    expect(unnamed(debrief)).toEqual([]);
  });

  it("formats the clock, over time with a minus", () => {
    expect(clock(45 * 60)).toBe("45:00");
    expect(clock(61)).toBe("01:01");
    expect(clock(-75)).toBe("−01:15");
  });
});

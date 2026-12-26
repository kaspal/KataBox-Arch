// A9.4 the AI interviewer: the choice card when AI is set up, a full scripted interview on the
// problem's page (phase timer, pause, one question at a time, cards pointed at), the judge's
// Submit and the debrief beside it, and History. With AI off, I3 runs as before (interview.test).
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";
import { useAiFocus } from "@/ai/focus";
import { useEditor } from "@/solve/store";
import { FAKE_REFERENCE } from "@/test/fakeProblems";
import { useInterview } from "./interviewStore";
import { phaseAt, TOTAL_MS, useAiInterview } from "./aiInterview";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

afterEach(() => {
  act(() => {
    useAiInterview.getState().stop();
    useInterview.getState().quit();
    useAiFocus.getState().clear();
  });
});

describe("the AI interviewer (A9.4)", () => {
  it("moves on to the next phase before its time is over", async () => {
    setFakeApi({ ai: { configured: "anthropic" } });
    const { user } = renderApp("/interview/url-shortener/ai");
    await user.click(await screen.findByTestId("ai-interview-go"));
    const bar = await screen.findByTestId("ai-interview-bar");
    // Nothing to move on from before the first question.
    expect(within(bar).queryByTestId("ai-move-on")).toBeNull();
    await user.click(await screen.findByTestId("ai-begin-button"));
    const on = await within(bar).findByTestId("ai-move-on");
    expect(on).toHaveAttribute("title", expect.stringContaining("Go to the next phase now"));
    await user.click(on);
    expect(fake().api.aiInterviewMoveOn).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(within(bar).getByRole("listitem", { current: "step" })).not.toHaveTextContent("Requirements"));
    expect(within(bar).getByRole("timer")).toHaveTextContent("40:00");
  });

  it("with AI set up, the interview page offers Classic (first) or the AI interviewer", async () => {
    setFakeApi({ ai: { configured: "anthropic" } });
    const { user } = renderApp("/interview/url-shortener");
    const card = await screen.findByTestId("interview-choice");
    const classic = within(card).getByRole("button", { name: /Classic interview/ });
    expect(classic).toHaveFocus();
    expect(within(card).getByRole("link", { name: /AI interviewer/ })).toHaveAttribute("href", "/interview/url-shortener/ai");
    expect(unnamed(card)).toEqual([]);
    // Classic is the I3 flow, unchanged.
    await user.click(classic);
    expect(await screen.findAllByTestId("interview-question")).toHaveLength(3);
    expect(fake().api.aiInterviewStart).not.toHaveBeenCalled();
  });

  it("runs a whole interview: begin, answer, pause, point at a card, submit, debrief beside the judge", async () => {
    setFakeApi({ ai: { configured: "anthropic" } });
    const { user, history } = renderApp("/interview/url-shortener/ai");
    const start = await screen.findByTestId("ai-interview-start");
    expect(within(start).getByTestId("ai-start-sent")).toHaveTextContent("to anthropic (claude-sonnet-5-5), only when you press Send");
    await user.click(within(start).getByTestId("ai-interview-go"));
    expect(fake().api.aiInterviewStart).toHaveBeenCalledWith("url-shortener", "en");

    // The problem's page with the bar and the chat; nothing sent until Begin.
    await waitFor(() => expect(history.location.pathname).toBe("/problems/url-shortener"));
    act(() => useEditor.getState().load({ ...structuredClone(FAKE_REFERENCE), problem_id: "url-shortener" }, null));
    const bar = await screen.findByTestId("ai-interview-bar");
    expect(within(bar).getByTestId("ai-questions")).toHaveTextContent("Question 0 of 40");
    expect(within(bar).getByRole("timer")).toHaveTextContent("05:00 / 45:00");
    expect(within(bar).getByRole("listitem", { current: "step" })).toHaveTextContent("Requirements");
    const chat = screen.getByTestId("ai-chat");
    expect(fake().api.aiInterviewTurn).not.toHaveBeenCalled();
    await user.click(within(chat).getByTestId("ai-begin-button"));
    expect(await within(chat).findByText("Who uses it, and for what?")).toBeInTheDocument();
    const [, opening, design] = vi.mocked(fake().api.aiInterviewTurn).mock.calls[0]!;
    expect(opening).toBe("");
    expect(design.nodes.length).toBeGreaterThan(0);

    // Pause: logged, and answering waits.
    await user.click(within(bar).getByTestId("ai-pause"));
    expect(await within(bar).findByTestId("ai-paused")).toHaveTextContent("Paused");
    expect(within(chat).getByRole("textbox", { name: "Your answer" })).toBeDisabled();
    await user.click(within(bar).getByRole("button", { name: "Resume" }));
    const box = await within(chat).findByRole("textbox", { name: "Your answer" });
    await waitFor(() => expect(box).toBeEnabled());

    await user.type(box, "Anyone with a link; mostly redirects.");
    await user.click(within(chat).getByRole("button", { name: "Send" }));
    expect(await within(chat).findByText("How many requests at peak?")).toBeInTheDocument();
    expect(within(chat).getAllByTestId("ai-turn-user")[0]).toHaveTextContent("Anyone with a link; mostly redirects.");
    await user.type(within(chat).getByRole("textbox", { name: "Your answer" }), "About 12,000 a second.");
    await user.click(within(chat).getByRole("button", { name: "Send" }));
    // The third answer gets the closing line, pointing at a card.
    expect(await within(chat).findByText("Thanks, submit when you're ready.")).toBeInTheDocument();
    expect(useAiFocus.getState().highlight).toEqual([useEditor.getState().doc.nodes[0]!.id]);
    expect(within(chat).getByTestId("ai-finished")).toHaveTextContent("The interviewer has finished.");
    expect(within(bar).getByTestId("ai-questions")).toHaveTextContent("Question 3 of 40");
    expect(unnamed(chat)).toEqual([]);

    // One Submit only: the bar's, which also asks for the debrief.
    expect(screen.queryByRole("button", { name: "Submit" })).toBeNull();
    // Submit: the judge records the submission, then the debrief.
    await user.click(within(bar).getByTestId("ai-submit"));
    await waitFor(() => expect(history.location.pathname).toBe("/interview/url-shortener/ai"));
    const [problemId] = vi.mocked(fake().api.submitDesign).mock.calls[0]!;
    expect(problemId).toBe("url-shortener");
    const [ivId, subId] = vi.mocked(fake().api.aiInterviewDebrief).mock.calls[0]!;
    expect(ivId).toBe(1);
    expect(subId).toEqual(expect.any(Number));
    const result = await screen.findByTestId("ai-interview-result");
    const judge = within(result).getByTestId("ai-judge-column");
    expect(judge).toHaveTextContent("Judge (your score)");
    expect(await within(judge).findByTestId("ai-judge-score")).toHaveTextContent("/100");
    const opinion = within(result).getByTestId("ai-opinion-column");
    expect(opinion).toHaveTextContent("AI interviewer (opinion)");
    expect(opinion).toHaveTextContent("AI opinion. It never changes your score.");
    expect(within(opinion).getByTestId("ai-rubric")).toHaveTextContent("AI opinion (not your score)");
    expect(judge).not.toContainElement(within(opinion).getByTestId("ai-rubric"));
    expect(within(opinion).getByRole("link", { name: "Solve the URL shortener again." })).toHaveAttribute("href", "/problems/url-shortener");
    expect(within(result).getByTestId("ai-transcript-replay")).toHaveTextContent("paused once");
    expect(screen.queryByTestId("ai-interview-bar")).toBeNull();
    expect(unnamed(result)).toEqual([]);
  });

  it("History lists AI interviews, linking to their result", async () => {
    setFakeApi({ ai: { configured: "anthropic" } });
    await fake().api.aiInterviewStart("url-shortener", "en");
    const { user } = renderApp("/progress?tab=history");
    const list = await screen.findByTestId("history-ai-interviews");
    const link = await within(list).findByRole("link");
    expect(link).toHaveAttribute("href", "/interview/url-shortener/ai?session=1");
    expect(list).toHaveTextContent("In progress");
    await user.click(link);
    expect(await screen.findByTestId("ai-interview-resume")).toHaveTextContent("under way (0 questions so far)");
  });

  it("with AI off, the AI page shows the setup notice and starts nothing", async () => {
    setFakeApi({});
    renderApp("/interview/url-shortener/ai");
    expect(await screen.findByTestId("ai-setup")).toBeInTheDocument();
    expect(screen.queryByTestId("ai-interview-start")).toBeNull();
  });

  it("the clock's phases match Rust's: 5, 5, 20, 10 and 5 minutes", () => {
    const m = 60_000;
    expect(TOTAL_MS).toBe(45 * m);
    expect(phaseAt(0)).toEqual({ phase: "requirements", leftMs: 5 * m });
    expect(phaseAt(12 * m)).toEqual({ phase: "design", leftMs: 18 * m });
    expect(phaseAt(44 * m)).toEqual({ phase: "wrap_up", leftMs: m });
    expect(phaseAt(46 * m)).toEqual({ phase: "wrap_up", leftMs: 0 });
  });
});

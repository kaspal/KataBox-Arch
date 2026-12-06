// F3 daily kata (ADR 0029): the page lists the day's three parts with the drill inline; the
// clock times the kata and its time is kept when it turns done; Home shows the kata; estimation
// drills can run against a clock.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";
import { FAKE_DAILY } from "@/test/fakeApi";
import { clockNow, clockText, stopClock, useDailyClock } from "@/practice/dailyClock";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

const realNow = clockNow.ms;
let now = 1_800_000_000_000;
beforeEach(() => {
  now = 1_800_000_000_000;
  clockNow.ms = () => now;
  stopClock();
});
afterEach(() => {
  clockNow.ms = realNow;
});

describe("the daily kata", () => {
  it("lists today's problem, twist and estimation with what is done", async () => {
    setFakeApi({ daily: { ...FAKE_DAILY, problem: { ...FAKE_DAILY.problem, done: true }, streak: 4 } });
    renderApp("/daily");
    expect(await screen.findByRole("heading", { name: "Daily kata", level: 1 })).toBeInTheDocument();
    const problem = await screen.findByTestId("daily-problem");
    expect(problem).toHaveTextContent("URL Shortener");
    expect(problem).toHaveAttribute("href", expect.stringContaining("/problems/url-shortener"));
    expect(within(problem).getByTestId("daily-part-done")).toBeInTheDocument();
    const twist = screen.getByTestId("daily-twist");
    expect(twist).toHaveTextContent("Ten times the traffic (a twist of Pastebin)");
    expect(twist).toHaveAttribute("href", expect.stringContaining("/problems/pastebin~viral"));
    expect(within(screen.getByTestId("daily-drill")).getByTestId("estimate-drill")).toBeInTheDocument();
    expect(screen.getByTestId("daily-summary")).toHaveTextContent("1 of 3 done");
    expect(screen.getByTestId("daily-streak")).toHaveTextContent("4-day streak");
    expect(unnamed(document.body)).toEqual([]);
  });

  it("times the kata, shows the clock on other pages, and keeps the time once it is done", async () => {
    const f = setFakeApi({ daily: FAKE_DAILY });
    const { user, history } = renderApp("/daily");
    await user.click(await screen.findByRole("button", { name: "Start the clock" }));
    expect(useDailyClock.getState().day).toBe(FAKE_DAILY.day);
    now += 125_000;
    // The clock reads the time every second.
    await waitFor(() => expect(screen.getByRole("timer", { name: "Time on the clock" })).toHaveTextContent("2:05"), { timeout: 2500 });
    // Off to solve: the clock follows as a chip.
    await history.push("/sandbox");
    await waitFor(() => expect(screen.queryByTestId("daily-summary")).not.toBeInTheDocument());
    expect(await screen.findByTestId("daily-clock-chip")).toHaveTextContent("Daily kata: 2:05");
    // The last part is done (a submission elsewhere): back on the kata, the time is kept and the clock stops.
    vi.mocked(f.api.dailyKata).mockResolvedValue({ ...FAKE_DAILY, done: true, seconds: 125, best_seconds: 125 });
    await user.click(screen.getByTestId("daily-clock-chip"));
    await waitFor(() => expect(f.api.dailyTime).toHaveBeenCalledWith(FAKE_DAILY.day, 125));
    await waitFor(() => expect(useDailyClock.getState().startedAt).toBeNull());
    expect(await screen.findByTestId("daily-time")).toHaveTextContent("Done in 2:05");
    expect(screen.queryByTestId("daily-clock-chip")).not.toBeInTheDocument();
  });

  it("is a card on Home", async () => {
    setFakeApi({ settings: { "tour.offered": true }, daily: FAKE_DAILY });
    renderApp("/");
    const card = await screen.findByTestId("home-daily");
    expect(card).toHaveTextContent("0 of 3 done today");
    expect(card).toHaveAttribute("href", expect.stringContaining("/daily"));
  });
});

describe("timed estimation drills", () => {
  it("count down and close the drill at zero without an answer", async () => {
    const f = setFakeApi({});
    const { user } = renderApp("/estimate");
    await user.click(await screen.findByTestId("estimate-timed"));
    const drill = (await screen.findAllByTestId("estimate-drill"))[0]!;
    expect(within(drill).getByTestId("estimate-clock")).toHaveTextContent("1:30 left");
    now += 91_000;
    expect(await within(drill).findByTestId("estimate-timeup")).toBeInTheDocument();
    await user.type(within(drill).getByPlaceholderText(/./), "1000");
    expect(within(drill).getByRole("button", { name: "Check" })).toBeDisabled();
    expect(f.api.checkEstimate).not.toHaveBeenCalled();
    // A fresh clock.
    await user.click(within(drill).getByRole("button", { name: /Try again/ }));
    expect(within(drill).getByTestId("estimate-clock")).toHaveTextContent("1:30 left");
  });
});

describe("the clock text", () => {
  it("reads minutes and seconds, and hours past an hour", () => {
    expect(clockText(0)).toBe("0:00");
    expect(clockText(125)).toBe("2:05");
    expect(clockText(3725)).toBe("1:02:05");
  });
});


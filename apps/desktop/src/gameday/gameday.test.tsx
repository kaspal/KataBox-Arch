// N7: game days. The player reveals a Rust-judged run as its clock advances; a mitigation at
// the clock's second re-runs the drill; the end is judged again, kept, and shown as a
// timeline; a past play replays.
import { describe, expect, it, vi } from "vitest";
import { act as rtlAct, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { fakeDrillRun } from "@/test/fakeApi";
import { unnamed } from "@/test/a11y";
import { act, clock, errorRate, firedBy, polyline, seen, timeline } from "./clock";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

describe("game-day helpers", () => {
  it("reveal the run up to the clock and build the timeline", () => {
    const run = fakeDrillRun(1, []);
    expect(seen(run, 10.7)).toHaveLength(11);
    expect(firedBy(run, 20)).toEqual([]);
    expect(firedBy(run, 21.2).map((a) => a.id)).toEqual(["errors"]);
    expect(errorRate(run.series[25])).toBe(0.3);
    expect(act([{ at_s: 30, mitigation: "x" }], 24.9, "rollback")).toEqual([
      { at_s: 24, mitigation: "rollback" },
      { at_s: 30, mitigation: "x" },
    ]);
    const acts = [{ at_s: 24, mitigation: "rollback" }];
    const fixed = fakeDrillRun(1, acts);
    expect(timeline(fixed, acts).map((e) => e.kind)).toEqual(["onset", "alert", "action", "recovered"]);
    expect(clock(65.9)).toBe("1:05");
    expect(polyline(run.series.slice(0, 2), (s) => s.p95_ms, 60, 80, 600, 80)).toBe("0.0,40.0 10.0,40.0");
  });
});

describe("game days (N7)", () => {
  it("lists the drills and plays one to the end", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const fake = setFakeApi();
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderApp("/gameday");
      const card = await screen.findByTestId("drill-card");
      expect(card).toHaveTextContent("Something just shipped");
      expect(card).toHaveTextContent("Not played yet");
      // The picture is the healthy system, in words for a screen reader.
      expect(within(card).getByTestId("drill-picture")).toBeInTheDocument();
      await user.click(card);
      await user.click(await screen.findByRole("button", { name: "Start the shift" }));
      expect(fake.api.gameDayRun).toHaveBeenCalledWith("bad-deploy", 1, []);
      expect(await screen.findByText("No alerts.")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "8×" }));
      // 22 simulated seconds at 8×: the alert has fired.
      await rtlAct(async () => {
        vi.advanceTimersByTime(3000);
      });
      expect(await screen.findByTestId("gd-alerts")).toHaveTextContent("Error rate above 5%");
      await user.click(screen.getByRole("button", { name: "Pause" }));
      await user.click(screen.getByRole("button", { name: "Roll back the last release" }));
      const [, , acts] = vi.mocked(fake.api.gameDayRun).mock.calls.at(-1)!;
      expect(acts).toHaveLength(1);
      expect(acts[0]!.mitigation).toBe("rollback");
      await user.click(screen.getByRole("button", { name: "Resume" }));
      await rtlAct(async () => {
        vi.advanceTimersByTime(6000);
      });
      const score = await screen.findByTestId("gd-score");
      expect(fake.api.gameDayFinish).toHaveBeenCalledWith("bad-deploy", 1, acts);
      expect(score).toHaveTextContent("Shift over: 90 points");
      const tl = screen.getByTestId("gd-timeline");
      expect(tl).toHaveTextContent("The incident started");
      expect(tl).toHaveTextContent("You: Roll back the last release");
      expect(tl).toHaveTextContent("Recovered and stayed recovered");
      expect(unnamed(document.body)).toEqual([]);
      // Again: the past play is listed and replays read-only.
      await user.click(screen.getByRole("button", { name: "Play it again" }));
      const past = await screen.findByRole("button", { name: /Replay the play of/ });
      await user.click(past);
      expect(await screen.findByText(/the menu is read-only/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Roll back the last release/ })).toBeDisabled();
      expect(within(screen.getByTestId("gd-controls")).getByText(/0:0\d \/ 1:00/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

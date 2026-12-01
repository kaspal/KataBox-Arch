// U1: Progress in tabs (Overview · Badges · History), the tab in the route.
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

describe("Progress tabs (U1)", () => {
  it("opens on Overview, and a tab click puts the tab in the route", async () => {
    const { user, history } = renderApp("/progress");
    expect(await screen.findByTestId("progress-tracks")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
    // Badges and History are not on Overview.
    expect(screen.queryByTestId("progress-badges")).toBeNull();
    expect(screen.queryByTestId("history-runs")).toBeNull();

    await user.click(screen.getByRole("tab", { name: "Badges" }));
    expect(await screen.findByTestId("progress-badges")).toBeInTheDocument();
    expect(history.location.search).toContain("tab=badges");
    expect(screen.queryByTestId("progress-tracks")).toBeNull();

    await user.click(screen.getByRole("tab", { name: "Overview" }));
    await waitFor(() => expect(history.location.search).not.toContain("tab="));
  });

  it("History lists runs, lessons and interviews, each linked, newest first", async () => {
    setFakeApi({
      history: {
        lessons: [
          { id: "hello-traffic", at: Date.UTC(2026, 10, 29, 12) },
          { id: "nope-gone", at: Date.UTC(2026, 10, 28, 12) },
        ],
        interviews: [{ id: "url-shortener", at: Date.UTC(2026, 10, 27, 9) }],
      },
    });
    renderApp("/progress?tab=history");
    const lessons = await screen.findByTestId("history-lessons");
    const links = within(lessons).getAllByRole("link");
    expect(links[0]).toHaveAttribute("href", "/samples/hello-traffic");
    // A lesson that no longer exists still shows, by its id.
    expect(links[1]).toHaveTextContent("nope-gone");
    const interviews = screen.getByTestId("history-interviews");
    expect(within(interviews).getByRole("link")).toHaveAttribute("href", "/interview/url-shortener");
    // No submissions yet: the runs list says how to fill it.
    expect(screen.getByTestId("history-runs")).toHaveTextContent("Submit a design to a problem and it shows up here.");
  });

  it("History charts cost and latency for a problem you ran (N1)", async () => {
    const f = setFakeApi();
    await f.api.submitDesign("url-shortener", {} as never, "2026-11-30");
    renderApp("/progress?tab=history");
    const chart = await screen.findByTestId("history-chart");
    expect(within(chart).getByRole("combobox", { name: "Problem" })).toHaveValue("url-shortener");
    expect(await within(chart).findAllByTestId("tradeoff-run")).toHaveLength(1);
    expect(within(chart).getByTestId("tradeoff-budget")).toBeInTheDocument();
    // Solved: the reference and naive designs join your run.
    expect(within(chart).getByTestId("tradeoff-reference")).toBeInTheDocument();
  });

  it("an unknown tab in the route falls back to Overview", async () => {
    renderApp("/progress?tab=nope");
    expect(await screen.findByTestId("progress-tracks")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
  });
});

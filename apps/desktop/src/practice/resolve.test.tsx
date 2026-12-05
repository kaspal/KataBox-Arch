// F1 re-solve reminders (ADR 0027): Home shows what is due with its two ways back in; Progress
// lists what is due and what comes back next; a re-solve opens an empty canvas, or a twist with
// your own best design.
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import type { ResolveItem, ResolveQueue } from "@/bindings";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";
import { useEditor } from "@/solve/store";
import { FAKE_BRIEF } from "@/test/fakeProblems";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

const item = (over: Partial<ResolveItem>): ResolveItem => ({
  problem_id: "url-shortener",
  number: 1,
  title_en: "URL Shortener",
  title_es: "Acortador de URLs",
  title_pt: "Encurtador de URLs",
  done: 1,
  total: 5,
  due_on: "2026-12-05",
  days_late: 2,
  twist: { id: "url-shortener~viral", title: "Ten times the traffic", title_es: "Diez veces el tráfico", title_pt: null },
  ...over,
});

const QUEUE: ResolveQueue = {
  due: [item({})],
  upcoming: [item({ problem_id: "pastebin", number: 2, title_en: "Pastebin", title_es: "Pastebin", title_pt: null, done: 0, days_late: -4, twist: null })],
  retired: 3,
};

describe("re-solve reminders (F1)", () => {
  it("Home shows nothing until something is due", async () => {
    setFakeApi({ settings: { "tour.offered": true } });
    renderApp("/");
    await screen.findByTestId("home-hero");
    await waitFor(() => expect(fake().api.resolveQueue).toHaveBeenCalled());
    expect(screen.queryByTestId("home-resolve")).not.toBeInTheDocument();
  });

  it("Home lists a due problem with its step, lateness and both ways back in", async () => {
    setFakeApi({ settings: { "tour.offered": true }, resolve: QUEUE });
    renderApp("/");
    const card = await screen.findByTestId("home-resolve");
    expect(within(card).getByRole("heading", { name: "Due for a re-solve" })).toBeInTheDocument();
    const row = within(card).getByTestId("resolve-item");
    expect(row).toHaveTextContent("URL Shortener");
    expect(row).toHaveTextContent("Re-solve 2 of 5");
    expect(row).toHaveTextContent("2 days late");
    expect(within(row).getByRole("link", { name: "Re-solve URL Shortener from scratch" })).toHaveAttribute(
      "href",
      expect.stringContaining("/problems/url-shortener?start=fresh"),
    );
    expect(within(row).getByRole("link", { name: /Twist: Ten times the traffic/ })).toHaveAttribute(
      "href",
      expect.stringContaining("start=mine"),
    );
    expect(unnamed(document.body)).toEqual([]);
  });

  it("Progress lists due and upcoming problems and how many are done", async () => {
    setFakeApi({ resolve: QUEUE });
    renderApp("/progress");
    const panel = await screen.findByTestId("progress-resolve");
    const rows = within(panel).getAllByTestId("resolve-item");
    expect(rows).toHaveLength(2);
    expect(rows[1]).toHaveTextContent("Pastebin");
    expect(rows[1]).toHaveTextContent("Back in 4 days");
    // An upcoming problem can't be started yet.
    expect(within(rows[1]!).queryByRole("link")).not.toBeInTheDocument();
    expect(panel).toHaveTextContent("3 problems have done every re-solve.");
  });

  it("from scratch opens an empty canvas even with a draft", async () => {
    setFakeApi({ resolve: QUEUE });
    renderApp("/problems/url-shortener?start=fresh");
    await screen.findByTestId("brief");
    await waitFor(() => expect(useEditor.getState().doc.problem_id).toBe("url-shortener"));
    expect(useEditor.getState().doc.nodes).toHaveLength(0);
  });

  it("a twist re-solve starts from your best design of the problem", async () => {
    const f = setFakeApi({ resolve: QUEUE });
    vi.mocked(f.api.problemBrief).mockResolvedValue({ ...FAKE_BRIEF, summary: { ...FAKE_BRIEF.summary, id: "url-shortener~viral" } });
    renderApp("/problems/url-shortener~viral?start=mine");
    await waitFor(() => expect(fake().api.resolveDesign).toHaveBeenCalledWith("url-shortener"));
    await waitFor(() => expect(useEditor.getState().doc.nodes.length).toBeGreaterThan(0));
    expect(useEditor.getState().doc.problem_id).toBe("url-shortener~viral");
  });
});

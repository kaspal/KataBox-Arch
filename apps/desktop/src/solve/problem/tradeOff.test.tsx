import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import type { SubmissionSummary, TradeOff } from "@/bindings";
import "@/i18n";
import { bestRun, ticks, TradeOffChart } from "@/solve/problem/TradeOffChart";

const run = (id: number, verdict: string, cost: number, p95: number): SubmissionSummary => ({
  id,
  problem_id: "url-shortener",
  created_at: id,
  verdict,
  score: 50,
  correctness: 50,
  cost_score: 0,
  latency_score: 0,
  cost_usd: cost,
  p95_ms: p95,
  p99_ms: p95 * 2,
  error_rate: verdict === "accepted" ? 0 : 0.04,
});

const data = (runs: SubmissionSummary[], solved: boolean): TradeOff => ({
  problem_id: "url-shortener",
  title: "URL Shortener",
  title_es: "Acortador de URLs",
  title_pt: null,
  budget_usd: 2000,
  p95_ms: 100,
  p99_ms: null,
  error_rate: 0.01,
  runs,
  points: solved
    ? { reference: { cost_usd: 1500, p95_ms: 30, p99_ms: 60, error_rate: 0 }, naive: { cost_usd: 600, p95_ms: 3000, p99_ms: 5000, error_rate: 0.2 } }
    : null,
});

describe("N1 cost vs latency chart", () => {
  it("picks the cheapest passing run as the best", () => {
    const runs = [run(3, "slo_breach", 400, 900), run(2, "accepted", 1800, 40), run(1, "accepted", 1700, 80)];
    expect(bestRun(runs)?.id).toBe(1);
    expect(bestRun([run(1, "slo_breach", 10, 10)])).toBeNull();
  });

  it("makes round ticks, and powers of ten on a log axis", () => {
    expect(ticks(0, 2200, false)).toEqual([0, 1000, 2000]);
    expect(ticks(10, 10000, true)).toEqual([10, 100, 1000, 10000]);
  });

  it("marks passed and failed runs by shape, the best run, the budget and the p95 limit", () => {
    render(<TradeOffChart data={data([run(2, "slo_breach", 900, 400), run(1, "accepted", 1700, 45)], false)} />);
    const marks = screen.getAllByTestId("tradeoff-run");
    expect(marks.map((m) => m.getAttribute("data-passed")).sort()).toEqual(["false", "true"]);
    expect(marks.map((m) => m.tagName.toLowerCase()).sort()).toEqual(["circle", "path"]);
    expect(screen.getByTestId("tradeoff-best")).toHaveTextContent("Best");
    expect(screen.getByTestId("tradeoff-budget")).toHaveTextContent("Budget $2,000");
    expect(screen.getByTestId("tradeoff-slo")).toHaveTextContent("p95 limit 100 ms");
    // Before solving, no reference or naive design.
    expect(screen.queryByTestId("tradeoff-reference")).toBeNull();
    expect(screen.getByRole("img", { name: "Cost and latency of your 2 judged runs, with the budget and the p95 limit" })).toBeInTheDocument();
    // Every mark says what it is in words.
    expect(marks.every((m) => m.querySelector("title")?.textContent)).toBe(true);
    // The same numbers as a table, newest first.
    const rows = within(screen.getByTestId("tradeoff-table")).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent("✕ Failed");
    expect(rows[1]).toHaveTextContent("4%");
    expect(rows[2]).toHaveTextContent("Best");
  });

  it("adds the reference and naive designs once solved, on a log axis when they are far apart", () => {
    render(<TradeOffChart data={data([run(1, "accepted", 1700, 45)], true)} />);
    expect(screen.getByTestId("tradeoff-reference").querySelector("title")).toHaveTextContent("Reference design: $1,500 · p95 30 ms · p99 60 ms · 0% errors");
    expect(screen.getByTestId("tradeoff-naive").querySelector("title")).toHaveTextContent("Naive design: $600 · p95 3,000 ms");
    expect(screen.getByText("p95 (ms, log scale)")).toBeInTheDocument();
  });

  it("leaves runs without a measured p95 (an invalid design) off the plot, but in the table", () => {
    render(<TradeOffChart data={data([run(2, "invalid_design", 0, 0), run(1, "accepted", 1700, 45)], false)} />);
    expect(screen.getAllByTestId("tradeoff-run")).toHaveLength(1);
    expect(within(screen.getByTestId("tradeoff-table")).getAllByRole("row")).toHaveLength(3);
  });

  it("says so when there is nothing to show", () => {
    render(<TradeOffChart data={data([], false)} />);
    expect(screen.getByTestId("tradeoff-empty")).toHaveTextContent("No runs yet");
  });
});

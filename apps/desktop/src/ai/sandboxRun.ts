// A9: the Sandbox has no submission, so a review there gets the Run panel's numbers. Rust checks
// them again (finite, in range, only this design's cards, at most five).
import type { SandboxRunSummary } from "@/bindings";
import { NODE_OVERLOADED } from "@/solve/run/frames";
import { useRun } from "@/solve/run/runStore";

/** The finished (or paused) run's summary, or null before any run has data. */
export function sandboxRunSummary(): SandboxRunSummary | null {
  const { series, frame, info } = useRun.getState();
  if (series.length === 0 || !frame || !info) return null;
  // The live frames carry each second's p95: the run's p95 is the typical second, its "p99" the
  // worst second (there is no live p99).
  const p95s = series.map((s) => s.p95Ms).sort((a, b) => a - b);
  const typical = p95s[Math.floor((p95s.length - 1) * 0.5)] ?? 0;
  const worst = p95s.at(-1) ?? 0;
  const rps = series.reduce((a, s) => a + s.rps, 0) / series.length;
  const errors = series.reduce((a, s) => a + s.errorRate * s.rps, 0);
  const total = series.reduce((a, s) => a + s.rps, 0);
  const loads = info.nodes.map((node, i) => ({ node, utilisation: (frame.util[i] ?? 0) / 100, flags: frame.nodeFlags[i] ?? 0 }));
  const busiest = [...loads].sort((a, b) => b.utilisation - a.utilisation).slice(0, 5);
  return {
    p95_ms: typical,
    p99_ms: worst,
    error_rate: total > 0 ? Math.min(1, errors / total) : 0,
    throughput_rps: rps,
    cost_month: frame.costMonth,
    busiest: busiest.map(({ node, utilisation }) => ({ node, utilisation })),
    bottlenecks: loads.filter((l) => l.flags & NODE_OVERLOADED || l.utilisation >= 0.85).map((l) => l.node).slice(0, 5),
  };
}

/** A run with numbers exists (the Review button's gate in the Sandbox). */
export function useHasRunData(): boolean {
  return useRun((s) => s.series.length > 0 && s.info !== null);
}

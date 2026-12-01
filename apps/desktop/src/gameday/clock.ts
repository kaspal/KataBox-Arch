// N7: pure helpers for the game-day player. The run comes from Rust, already complete; the
// player only reveals it as its clock advances, and builds the timeline at the end.
import type { AlertFired, DrillAction, DrillRun, DrillSecond } from "@/bindings";

export const SPEEDS = [1, 2, 4, 8] as const;

/** The seconds the clock has reached. */
export function seen(run: DrillRun, t: number): DrillSecond[] {
  return run.series.filter((s) => s.t <= Math.floor(t));
}

/** Alerts fired by the clock's time, newest first. */
export function firedBy(run: DrillRun, t: number): AlertFired[] {
  return run.alerts.filter((a) => a.at_s <= Math.floor(t)).sort((a, b) => b.at_s - a.at_s || a.id.localeCompare(b.id));
}

export function errorRate(s: DrillSecond | undefined): number {
  return s && s.requests > 0 ? s.errors / s.requests : 0;
}

/** A new action at the clock's second (actions are kept in time order). */
export function act(actions: DrillAction[], t: number, mitigation: string): DrillAction[] {
  return [...actions, { at_s: Math.floor(t), mitigation }].sort((a, b) => a.at_s - b.at_s);
}

export type TimelineEntry =
  | { at: number; kind: "onset" }
  | { at: number; kind: "alert"; id: string }
  | { at: number; kind: "action"; id: string }
  | { at: number; kind: "recovered" };

/** What happened, in order: the onset (revealed at the end), alerts, actions, recovery. */
export function timeline(run: DrillRun, actions: DrillAction[]): TimelineEntry[] {
  const out: TimelineEntry[] = [{ at: run.score.onset_s, kind: "onset" }];
  for (const a of run.alerts) out.push({ at: a.at_s, kind: "alert", id: a.id });
  for (const a of actions) out.push({ at: a.at_s, kind: "action", id: a.mitigation });
  if (run.score.mitigate_s != null) out.push({ at: run.score.onset_s + run.score.mitigate_s, kind: "recovered" });
  const rank = { onset: 0, alert: 1, action: 2, recovered: 3 } as const;
  return out.sort((a, b) => a.at - b.at || rank[a.kind] - rank[b.kind]);
}

/** An SVG polyline's points for a series value over the full run (y from the top, 0..h). */
export function polyline(series: DrillSecond[], value: (s: DrillSecond) => number, duration: number, max: number, w: number, h: number): string {
  if (max <= 0) return "";
  return series
    .map((s) => `${((s.t / Math.max(duration, 1)) * w).toFixed(1)},${(h - (Math.min(value(s), max) / max) * h).toFixed(1)}`)
    .join(" ");
}

/** "1:05" for 65 s. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

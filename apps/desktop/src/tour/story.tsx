// What a walkthrough is made of, wherever it is shown (the player, a Guide page): the traffic of
// a step, its living picture and its numbers.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { CalloutMetric, Design, SandboxPreset, StoryStep } from "@/bindings";
import { useReportError } from "@/app/dialogs";
import type { Flow, ViewName } from "@/flow/flow";
import { useReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { DesignFlow } from "@/solve/DesignFlow";
import { sceneName } from "@/solve/registry";
import { isActive, onFrame, useRun } from "@/solve/run/runStore";
import { startTelemetry, useTelemetry } from "@/solve/run/telemetry";

export type Story = {
  title: string;
  /** The problem whose tests `run.test` names, if any. */
  problemId: string | null;
  steps: StoryStep[];
  snapshots: Partial<Record<string, Design>>;
};

/** How long a picture takes to become the next one (ms). */
export const STEP_MS = 700;

/**
 * A step's traffic, on the same live run as the editor (one at a time): it starts with the step,
 * again when `again` changes, and at its end when `loop` is set. On the way out the run stops and
 * the run settings the steps changed (preset, test, speed) go back to what they were.
 */
export function useStepRun(design: Design | undefined, step: StoryStep, problemId: string | null, again = 0, loop = false) {
  const report = useReportError();
  useEffect(() => {
    const { preset, problemTest, speed } = useRun.getState();
    const stopTelemetry = startTelemetry();
    return () => {
      stopTelemetry();
      useRun.getState().stop();
      useRun.setState({ preset, problemTest, speed });
    };
  }, []);
  const [laps, setLaps] = useState(0);
  useEffect(() => {
    if (!loop) return;
    return useRun.subscribe((s, was) => {
      if (s.status === "finished" && was.status !== "finished") setLaps((n) => n + 1);
    });
  }, [loop]);
  useEffect(() => {
    const run = useRun.getState();
    if (!design || !step.run) {
      run.stop();
      return;
    }
    const r = step.run;
    useRun.setState({
      preset: (r.preset ?? "normal") as SandboxPreset,
      problemTest: r.test && problemId ? { problem_id: problemId, test_id: r.test } : null,
      speed: r.speed,
    });
    run.start(design, { startS: r.start_s }).catch(report);
  }, [step, design, problemId, again, laps, report]);
}

/** Screen px per floor unit (a part is about two wide) below which a part is hard to read. */
export const READABLE = 12;

/** Shows the whole step; in 2D, a design too wide for that shows what the step is about. */
export function frameStep(flow: Flow, focus: readonly string[] | null | undefined, view: ViewName, animate = true) {
  flow.fit(animate);
  if (view === "2d" && focus?.length && (flow.frameTo ?? flow.flatFrame).k < READABLE) flow.fit(animate, focus);
}

/** A step's design with the traffic of its run, its other parts faded. */
export function StepPicture({ design, step, label, view, pad, className, onReady, children }: { design: Design; step: Pick<StoryStep, "focus">; label: string; view: ViewName; pad: readonly [number, number, number, number]; className?: string; onReady?: (flow: Flow | null) => void; children?: ReactNode }) {
  const [flow, setFlow] = useState<Flow | null>(null), reduced = useReducedMotion();
  const status = useRun((s) => s.status), info = useRun((s) => s.info), live = status !== "idle" && info !== null;
  const byId = useTelemetry((s) => s.byId), rates = useTelemetry((s) => (reduced ? s.edgeRates : null));
  useEffect(() => onFrame((f) => flow?.push(f)), [flow]);
  useEffect(() => onReady?.(flow), [flow, onReady]);
  useEffect(() => {
    if (flow) frameStep(flow, step.focus, view);
  }, [flow, design, step, view]);
  // The people using the system are not a part that can be busy.
  const measured = useMemo(() => {
    const own = Object.entries(byId).filter(([id]) => design.nodes.some((n) => n.id === id && n.kind !== "client"));
    return live && own.length > 0 ? Object.fromEntries(own) : null;
  }, [byId, design.nodes, live]);
  return (
    <DesignFlow
      design={design}
      label={label}
      view={view}
      measured={measured}
      source={live ? "live" : "calm"}
      edges={info?.edges}
      playing={!live || isActive(status)}
      focus={step.focus}
      rates={live ? rates : null}
      pad={pad}
      ms={STEP_MS}
      onFlow={setFlow}
      className={className}
      testId="story-picture"
    >
      {children}
    </DesignFlow>
  );
}

/** One number over the picture. */
export function Tile({ label, value, was, note, tone, testId }: { label: string; value: string; was?: { text: string; label: string }; note?: string; tone?: "good" | "bad"; testId?: string }) {
  return (
    <aside className="pointer-events-auto min-w-36 max-w-56 rounded-2xl border border-card-line bg-card px-[18px] py-2.5 shadow-card" data-testid={testId}>
      <div className="truncate text-[13px] text-muted-foreground" title={label}>
        {label}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <span className={cn("font-mono text-[22px] font-semibold tabular-nums", tone === "good" && "text-green", tone === "bad" && "text-destructive")}>{value}</span>
        {was && (
          <span className="font-mono text-sm text-muted-foreground line-through" aria-label={was.label}>
            {was.text}
          </span>
        )}
      </div>
      {note && <div className="text-xs text-muted-foreground">{note}</div>}
    </aside>
  );
}

function useMetric() {
  const { t, i18n } = useTranslation();
  return (m: CalloutMetric, v: number) => {
    const n = (o: Intl.NumberFormatOptions) => new Intl.NumberFormat(i18n.language, o).format(v);
    switch (m) {
      case "p95_ms":
        return t("player.ms", { v: n({ maximumFractionDigits: v < 10 ? 1 : 0 }) });
      case "error_rate":
        return n({ style: "percent", maximumFractionDigits: 1 });
      case "throughput_rps":
        return t("player.rps", { v: n({ maximumFractionDigits: 0 }) });
      case "cost_month":
        return n({ style: "currency", currency: "USD", maximumFractionDigits: 0 });
      case "lost":
        return n({ maximumFractionDigits: 0 });
    }
  };
}

/** Is `after` better than `before` (or than its limit)? Only then does a number take a colour. */
export function toneOf(c: { metric: CalloutMetric; before?: number | null; after: number; target?: number | null }): "good" | "bad" | undefined {
  const more = c.metric === "throughput_rps", against = c.target ?? c.before;
  if (against === null || against === undefined) return undefined;
  if (c.target === null || c.target === undefined) return c.after === against ? undefined : more === c.after > against ? "good" : "bad";
  return (more ? c.after >= against : c.after <= against) ? "good" : "bad";
}

/** The step's own number, and the busiest part while its traffic plays (faded ones included). */
export function StepNumbers({ step, design }: { step: StoryStep; design: Design | undefined }) {
  const { t } = useTranslation();
  const fmt = useMetric(), byId = useTelemetry((s) => s.byId), c = step.callout;
  let best: { id: string; util: number; hot: boolean } | null = null;
  if (design && step.run)
    for (const n of design.nodes) {
      const h = byId[n.id];
      if (h && n.kind !== "client" && !h.down && (!best || h.util > best.util)) best = { id: n.id, util: h.util, hot: h.overloaded };
    }
  const busy = best && design?.nodes.find((n) => n.id === best.id);
  return (
    <>
      {c && (
        <Tile
          label={t(`player.metric.${c.metric}`)}
          value={fmt(c.metric, c.after)}
          tone={toneOf(c)}
          was={c.before === null || c.before === undefined ? undefined : { text: fmt(c.metric, c.before), label: t("player.before", { v: fmt(c.metric, c.before) }) }}
          note={c.target === null || c.target === undefined ? undefined : t("player.target", { v: fmt(c.metric, c.target) })}
          testId="callout"
        />
      )}
      {best && busy && <Tile label={t("player.busiest", { name: sceneName(t, busy) })} value={`${best.util}%`} tone={best.hot ? "bad" : undefined} testId="load-card" />}
    </>
  );
}

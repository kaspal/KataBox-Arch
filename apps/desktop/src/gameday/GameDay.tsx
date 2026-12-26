// N7 /gameday and /gameday/$id: live incident drills. A drill runs an outage's design with a
// hidden failure; alerts fire from its metrics; the player mitigates from a menu at the
// clock's second. Rust re-runs the drill with the actions so far (deterministic: everything
// before the action stays the same) and the clock keeps going. At the end the drill is
// scored and kept, and its timeline shows what happened; a past play replays exactly.
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { AlarmClock, AlertTriangle, BellRing, CheckCircle2, CircleDot, Flame, History, Pause, Play, RotateCcw, Siren, Wrench } from "lucide-react";
import type { Design, DrillAction, DrillBriefing, DrillResultRow, DrillRun } from "@/bindings";
import { Markdown } from "@/components/Markdown";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { ViewSwitch } from "@/components/ViewSwitch";
import type { ViewName } from "@/flow/flow";
import { PartPicture } from "@/flow/PartPicture";
import type { PartLoad } from "@/flow/types";
import { DesignFlow } from "@/solve/DesignFlow";
import { DesignPicture } from "@/solve/DesignPicture";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { contentLang, pick } from "@/lib/lang";
import { queryKeys, useGameDay, useGameDayResults, useGameDays } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { kindName } from "@/solve/registry";
import { SPEEDS, act, clock, errorRate, firedBy, polyline, seen, timeline } from "./clock";

export function GameDaysPage() {
  const { t, i18n } = useTranslation();
  const list = useGameDays();
  const lang = contentLang(i18n.language);
  return (
    <Page title={t("gameday.title")} intro={t("gameday.intro")}>
      {list.error ? (
        <EmptyState icon={Siren} title={t("guide.unavailable")} body={describeError(i18n, list.error).summary} />
      ) : !list.data ? (
        <Skeleton className="h-60 w-full" />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4">
          {list.data.map((d) => (
            <li key={d.id}>
              <Link to="/gameday/$id" params={{ id: d.id }} className="panel block h-full overflow-hidden hover:bg-control" data-live data-testid="drill-card">
                <DesignPicture design={d.design} className="h-40 bg-canvas" testId="drill-picture" />
                <span className="flex items-center gap-4 px-5 py-4">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-control font-mono text-lg font-semibold">
                    <span className="sr-only">{t("gameday.number", { n: d.number })}</span>
                    <span aria-hidden>{d.number}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-base font-bold">{pick(lang, d.title, d.title_es, d.title_pt)}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                      {d.best != null ? <CheckCircle2 aria-hidden className="size-4 text-ok" /> : <CircleDot aria-hidden className="size-4" />}
                      {d.best != null ? t("gameday.best", { points: d.best, count: d.plays }) : t("gameday.notPlayed")}
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

/** What the drill measured this second, by part. The run says the busiest of each kind, so a kind
 * with several parts gets no number of its own here; the list beside the charts has it. */
export function loadsNow(design: Design, now: DrillRun["series"][number] | undefined): Record<string, PartLoad> | null {
  if (!now) return null;
  const out: Record<string, PartLoad> = {}, busy = new Map(now.busy);
  for (const n of design.nodes) {
    if (n.kind === "client" || design.nodes.filter((x) => x.kind === n.kind).length > 1) continue;
    const b = busy.get(n.kind), down = now.down.includes(n.kind);
    if (b === undefined && !down) continue;
    out[n.id] = { util: Math.round(Math.min(1, b ?? 0) * 100), queue: 0, down, overloaded: (b ?? 0) >= 0.98 };
  }
  return Object.keys(out).length ? out : null;
}

/** The system on call: its parts at work, and once the drill runs, their load and what is down. */
function System({ b, run, t, playing = true, className }: { b: DrillBriefing; run: DrillRun | null; t: number; playing?: boolean; className?: string }) {
  const { t: tr } = useTranslation();
  const [view, setView] = useState<ViewName>("iso");
  const now = run?.series[Math.min(Math.floor(t), run.series.length - 1)];
  const measured = useMemo(() => loadsNow(b.design, now), [b.design, now]);
  return (
    <section className={cn("panel relative min-h-80 overflow-hidden bg-canvas", className)} aria-label={tr("gameday.system")}>
      <DesignFlow design={b.design} label={tr("gameday.system")} view={view} measured={measured} playing={playing} pad={[60, 36, 28, 36]} className="absolute inset-0" testId="gd-system" />
      <ViewSwitch view={view} onChange={setView} className="absolute top-4 right-4 z-10" />
    </section>
  );
}

function Chart({ run, t, value, max, label, limit }: { run: DrillRun; t: number; value: (s: DrillRun["series"][number]) => number; max: number; label: string; limit?: number }) {
  const W = 480;
  const H = 80;
  const shown = seen(run, t);
  return (
    <figure className="flex flex-col gap-1">
      <figcaption className="text-xs text-muted-foreground">{label}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="well h-20 w-full overflow-hidden rounded-xl" role="img" aria-label={label}>
        {limit != null && limit <= max && <line x1={0} x2={W} y1={H - (limit / max) * H} y2={H - (limit / max) * H} className="stroke-muted-foreground" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
        <polyline points={polyline(shown, value, run.duration_s, max, W, H)} fill="none" className="stroke-foreground" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        <line x1={(t / run.duration_s) * W} x2={(t / run.duration_s) * W} y1={0} y2={H} className="stroke-terracotta-ink" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      </svg>
    </figure>
  );
}

function Dashboard({ run, t }: { run: DrillRun; t: number }) {
  const { t: tr, i18n } = useTranslation();
  const now = run.series[Math.min(Math.floor(t), run.series.length - 1)];
  const peakP95 = Math.max(200, ...run.series.map((s) => s.p95_ms));
  const peakReq = Math.max(1, ...run.series.map((s) => s.requests));
  const fmt = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 });
  return (
    <section aria-labelledby="gd-metrics" className="panel flex flex-col gap-4 px-6 py-5">
      <h2 id="gd-metrics" className="text-[17px] font-bold">
        {tr("gameday.metrics")}
      </h2>
      <dl className="grid grid-cols-3 gap-3" data-testid="gd-now">
        {[
          [tr("gameday.errors"), `${fmt.format(errorRate(now) * 100)}%`],
          ["p95", `${fmt.format(now?.p95_ms ?? 0)} ms`],
          [tr("gameday.requests"), `${fmt.format(now?.requests ?? 0)}/s`],
        ].map(([label, value]) => (
          <div key={label} className="well rounded-xl px-4 py-2.5">
            <dt className="text-[13px] text-muted-foreground">{label}</dt>
            <dd className="font-mono text-xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
        <Chart run={run} t={t} value={(s) => errorRate(s) * 100} max={100} label={tr("gameday.errorsChart")} />
        <Chart run={run} t={t} value={(s) => s.p95_ms} max={peakP95} label={tr("gameday.p95Chart")} />
        <Chart run={run} t={t} value={(s) => s.requests} max={peakReq} label={tr("gameday.requestsChart")} />
        <ul className="grid gap-1 sm:grid-cols-2" aria-label={tr("gameday.cards")}>
          {(now?.busy ?? []).map(([kind, busy]) => {
            const down = now?.down.includes(kind);
            return (
              <li key={kind} className="flex items-center gap-2 text-sm">
                <PartPicture kind={kind} w={32} h={26} />
                <span className="w-28 truncate">{kindName(tr, kind)}</span>
                <span className="relative h-2 flex-1 overflow-hidden rounded bg-muted" aria-hidden>
                  <span className={cn("absolute inset-y-0 left-0", busy > 0.85 ? "bg-destructive" : "bg-foreground/60")} style={{ width: `${Math.min(100, busy * 100)}%` }} />
                </span>
                <span className={cn("w-24 text-right font-mono text-xs", down && "text-destructive")}>
                  {down ? (
                    <span className="inline-flex items-center gap-1">
                      <AlertTriangle aria-hidden className="size-3" />
                      {tr("gameday.down")}
                    </span>
                  ) : (
                    tr("gameday.busy", { pct: Math.round(busy * 100) })
                  )}
                </span>
              </li>
            );
          })}
        </ul>
    </section>
  );
}

function Alerts({ b, run, t }: { b: DrillBriefing; run: DrillRun; t: number }) {
  const { t: tr, i18n } = useTranslation();
  const lang = contentLang(i18n.language);
  const fired = firedBy(run, t);
  return (
    <section aria-labelledby="gd-alerts" className="panel flex flex-col gap-2 px-6 py-5">
      <h2 id="gd-alerts" className="flex items-center gap-2 text-[17px] font-bold">
        <BellRing aria-hidden className="size-4" />
        {tr("gameday.alerts")}
      </h2>
      {fired.length === 0 ? (
        <p className="text-sm text-muted-foreground">{tr("gameday.quiet")}</p>
      ) : (
        <ul className="flex flex-col gap-1.5 text-sm font-semibold" role="log" aria-live="polite" data-testid="gd-alerts">
          {fired.map((a) => {
            const rule = b.alerts.find((r) => r.id === a.id);
            return (
              <li key={`${a.id}-${a.at_s}`} className="flex items-center gap-2 text-destructive">
                <Siren aria-hidden className="size-4" />
                <span className="font-mono text-xs">{clock(a.at_s)}</span>
                {rule ? pick(lang, rule.name, rule.name_es, rule.name_pt) : a.id}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

type Phase = { kind: "brief" } | { kind: "live"; seed: number; replay?: DrillResultRow } | { kind: "done"; seed: number; run: DrillRun; replay?: DrillResultRow };

export function DrillPlayer() {
  const { id } = useParams({ from: "/gameday/$id" });
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const brief = useGameDay(id);
  const results = useGameDayResults(id);
  const lang = contentLang(i18n.language);
  const [phase, setPhase] = useState<Phase>({ kind: "brief" });
  const [actions, setActions] = useState<DrillAction[]>([]);
  const [run, setRun] = useState<DrillRun | null>(null);
  const [clockS, setClock] = useState(0);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(2);
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finishing = useRef(false);

  const live = phase.kind === "live";
  useEffect(() => {
    if (!live || paused || busy || !run) return;
    const timer = window.setInterval(() => setClock((c) => Math.min(run.duration_s, c + 0.25 * speed)), 250);
    return () => window.clearInterval(timer);
  }, [live, paused, busy, run, speed]);

  const fail = (err: unknown) => setError(describeError(i18n, err).summary);

  // The end of the run: judge it again in Rust and keep it (a replay is only shown).
  useEffect(() => {
    if (phase.kind !== "live" || !run || clockS < run.duration_s || finishing.current) return;
    finishing.current = true;
    const p = phase;
    void (async () => {
      try {
        const final = p.replay ? run : await api.gameDayFinish(id, p.seed, actions);
        setPhase({ kind: "done", seed: p.seed, run: final, replay: p.replay });
        await qc.invalidateQueries({ queryKey: queryKeys.gameDays });
        await qc.invalidateQueries({ queryKey: queryKeys.gameDay(id) });
        await qc.invalidateQueries({ queryKey: queryKeys.gameDayResults(id) });
      } catch (err) {
        fail(err);
      } finally {
        finishing.current = false;
      }
    })();
  });

  if (brief.error) {
    return (
      <Page title={t("gameday.title")}>
        <EmptyState icon={Siren} title={t("guide.unavailable")} body={describeError(i18n, brief.error).summary} />
      </Page>
    );
  }
  if (!brief.data) {
    return (
      <Page title={t("gameday.title")}>
        <Skeleton className="h-96 w-full" />
      </Page>
    );
  }
  const b = brief.data;
  const title = pick(lang, b.title, b.title_es, b.title_pt);
  const mitigationName = (mid: string) => {
    const m = b.mitigations.find((x) => x.id === mid);
    return m ? pick(lang, m.name, m.name_es, m.name_pt) : mid;
  };

  async function start(seed: number, replay?: DrillResultRow) {
    setError(null);
    setBusy(true);
    try {
      const acts: DrillAction[] = replay ? JSON.parse(replay.actions) : [];
      const r = await api.gameDayRun(id, seed, acts);
      setActions(acts);
      setRun(r);
      setClock(0);
      setPaused(false);
      setPhase({ kind: "live", seed, replay });
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function mitigate(mid: string) {
    if (phase.kind !== "live" || phase.replay) return;
    const next = act(actions, clockS, mid);
    setBusy(true);
    try {
      setRun(await api.gameDayRun(id, phase.seed, next));
      setActions(next);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const crumbs = [{ to: "/gameday" as const, label: t("gameday.title") }, { label: t("gameday.number", { n: b.number }) }];

  if (phase.kind === "brief") {
    return (
      <Page crumbs={crumbs} title={title}>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_28rem]">
          <System b={b} run={null} t={0} className="min-h-[24rem] min-[2200px]:min-h-[40rem]" />
          <section className="panel flex flex-col items-start gap-5 px-[30px] py-[26px]">
            <p className="text-[15px] leading-relaxed">{pick(lang, b.brief, b.brief_es, b.brief_pt)}</p>
            <p className="text-sm text-muted-foreground">{t("gameday.howTo", { minutes: Math.round(b.duration_s / 60) })}</p>
            <Button size="lg" onClick={() => void start(b.next_seed)} disabled={busy}>
              <Play aria-hidden />
              {t("gameday.start")}
            </Button>
          </section>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <section aria-labelledby="gd-past" className="panel flex flex-col gap-3 px-6 py-5">
          <h2 id="gd-past" className="flex items-center gap-2 text-[17px] font-bold">
            <History aria-hidden className="size-4" />
            {t("gameday.past")}
          </h2>
          {(results.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("gameday.noPast")}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {results.data!.map((r) => (
                <li key={r.id} className="flex items-center gap-3 text-sm">
                  <span className="font-mono">{t("gameday.points", { points: r.points })}</span>
                  <span className="text-muted-foreground">{new Date(r.finished_at).toLocaleString(i18n.language)}</span>
                  <Button variant="outline" size="xs" onClick={() => void start(r.seed, r)} aria-label={t("gameday.replayOf", { when: new Date(r.finished_at).toLocaleString(i18n.language) })}>
                    <RotateCcw aria-hidden />
                    {t("gameday.replay")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </Page>
    );
  }

  if (phase.kind === "done") {
    const r = phase.run;
    const s = r.score;
    const fmt = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 });
    const money = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
    return (
      <Page
        crumbs={crumbs}
        title={title}
        actions={
          <Button size="lg" onClick={() => setPhase({ kind: "brief" })}>
            <RotateCcw aria-hidden />
            {t("gameday.again")}
          </Button>
        }
      >
        <section aria-labelledby="gd-score" className="panel flex flex-col gap-4 px-6 py-5" data-testid="gd-score">
          <h2 id="gd-score" className="text-2xl font-[750]">
            {phase.replay ? t("gameday.replayScore", { points: s.points }) : t("gameday.score", { points: s.points })}
          </h2>
          <dl className="grid gap-3 text-sm sm:grid-cols-4 [&>div]:well [&>div]:rounded-xl [&>div]:px-4 [&>div]:py-2.5 [&_dd]:mt-0.5 [&_dd]:font-mono [&_dd]:text-lg [&_dd]:font-semibold">
            <div>
              <dt className="text-muted-foreground">{t("gameday.notice")}</dt>
              <dd>{s.notice_s != null ? t("gameday.seconds", { n: fmt.format(s.notice_s) }) : t("gameday.never")}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("gameday.mitigate")}</dt>
              <dd>{s.mitigate_s != null ? t("gameday.seconds", { n: fmt.format(s.mitigate_s) }) : t("gameday.never")}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("gameday.failed")}</dt>
              <dd>{fmt.format(s.error_share * 100)}%</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("gameday.cost")}</dt>
              <dd>{money.format(s.cost_month)}</dd>
            </div>
          </dl>
          <Chart run={r} t={r.duration_s} value={(x) => errorRate(x) * 100} max={100} label={t("gameday.errorsChart")} />
        </section>
        <section aria-labelledby="gd-timeline" className="panel flex flex-col gap-3 px-6 py-5">
          <h2 id="gd-timeline" className="text-[17px] font-bold">
            {t("gameday.timeline")}
          </h2>
          <ol className="flex flex-col gap-1 text-sm" data-testid="gd-timeline">
            {timeline(r, actions).map((e, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-12 font-mono text-xs">{clock(e.at)}</span>
                {e.kind === "onset" && (
                  <>
                    <Flame aria-hidden className="size-4 text-destructive" />
                    {t("gameday.tl.onset")}
                  </>
                )}
                {e.kind === "alert" && (
                  <>
                    <Siren aria-hidden className="size-4" />
                    {t("gameday.tl.alert", { name: (() => { const rule = b.alerts.find((x) => x.id === e.id); return rule ? pick(lang, rule.name, rule.name_es, rule.name_pt) : e.id; })() })}
                  </>
                )}
                {e.kind === "action" && (
                  <>
                    <Wrench aria-hidden className="size-4" />
                    {t("gameday.tl.action", { name: mitigationName(e.id) })}
                  </>
                )}
                {e.kind === "recovered" && (
                  <>
                    <CheckCircle2 aria-hidden className="size-4 text-ok" />
                    {t("gameday.tl.recovered")}
                  </>
                )}
              </li>
            ))}
          </ol>
        </section>
      </Page>
    );
  }

  // Live.
  const replay = phase.replay;
  return (
    <Page
      crumbs={replay ? [...crumbs, { label: t("gameday.replaying") }] : crumbs}
      title={title}
      actions={
        <div className="flex flex-wrap items-center gap-3" data-testid="gd-controls">
          {busy && <span className="text-sm text-muted-foreground">{t("gameday.applying")}</span>}
          <span className="flex items-center gap-2 font-mono text-2xl font-semibold tabular-nums" aria-label={t("gameday.clockLabel", { time: clock(clockS), total: clock(b.duration_s) })}>
            <AlarmClock aria-hidden className="size-5" />
            {clock(clockS)} / {clock(b.duration_s)}
          </span>
          <Button variant="secondary" onClick={() => setPaused((p) => !p)}>
            {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
            {paused ? t("gameday.resume") : t("gameday.pause")}
          </Button>
          <div className="flex gap-1" role="group" aria-label={t("gameday.speed")}>
            {SPEEDS.map((s) => (
              <Button key={s} size="sm" variant={speed === s ? "default" : "secondary"} aria-pressed={speed === s} onClick={() => setSpeed(s)}>
                {s}×
              </Button>
            ))}
          </div>
        </div>
      }
    >
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] min-[2200px]:grid-cols-[minmax(0,1fr)_28rem]">
        <System b={b} run={run} t={clockS} playing={!paused && clockS < b.duration_s} className="h-[26rem] [@media(max-height:760px)]:h-80 min-[2200px]:h-[36rem]" />
        <div className="flex flex-col gap-5">
          {run && <Alerts b={b} run={run} t={clockS} />}
          <section aria-labelledby="gd-actions" className="panel flex flex-1 flex-col gap-2 px-6 py-5">
            <h2 id="gd-actions" className="flex items-center gap-2 text-[17px] font-bold">
              <Wrench aria-hidden className="size-4" />
              {t("gameday.mitigations")}
            </h2>
          {b.mitigations.map((m) => {
            const done = actions.filter((a) => a.mitigation === m.id);
            return (
              <Button key={m.id} variant="secondary" className="h-auto min-h-10 justify-start py-2 text-left whitespace-normal" disabled={busy || !!replay || clockS >= b.duration_s} onClick={() => void mitigate(m.id)}>
                {pick(lang, m.name, m.name_es, m.name_pt)}
                {done.length > 0 && <span className="ml-auto font-mono text-xs">{done.map((a) => clock(a.at_s)).join(", ")}</span>}
              </Button>
            );
          })}
          {replay && <p className="text-xs text-muted-foreground">{t("gameday.replayNote")}</p>}
          </section>
        </div>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {run && <Dashboard run={run} t={clockS} />}
        <section aria-labelledby="gd-runbook" className="panel px-6 py-5">
          <h2 id="gd-runbook" className="mb-2 text-[17px] font-bold">
            {t("gameday.runbook")}
          </h2>
          <Markdown>{pick(lang, b.runbook, b.runbook_es, b.runbook_pt)}</Markdown>
        </section>
      </div>
    </Page>
  );
}

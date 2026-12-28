// /flaws/$id: "Which one?" (1.1, ADR 0041). The reader looks for the one part a design can't
// lose: every pick, in the list or in the picture, is switched off in a real run and measured.
// Then comes the repair, with one button or in the editor.
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Bug, Check, CircleHelp, OctagonAlert, RotateCcw } from "lucide-react";
import type { Design, FlawOff, FlawWhich, LossReplay } from "@/bindings";
import { useReportError } from "@/app/dialogs";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewSwitch } from "@/components/ViewSwitch";
import type { Flow, ViewName } from "@/flow/flow";
import { Legend, travelsIn } from "@/flow/Legend";
import { api } from "@/lib/api";
import { localDay } from "@/lib/dates";
import { describeError } from "@/lib/errors";
import { useContentLang } from "@/lib/lang";
import { queryKeys, useFlaws, useFlawWhich } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { diagramOf } from "@/solve/diagram";
import { useRun } from "@/solve/run/runStore";
import { startTelemetry } from "@/solve/run/telemetry";
import { StepPicture, Tile } from "@/tour/story";

/** Room for the caption above the picture, and the numbers under it. */
const PAD = [130, 48, 118, 48] as const;
/** The run starts this long before the part goes away. */
const BEFORE_S = 3;
/** A press that moves further than this moves the picture instead of choosing a part. */
const STEADY_PX = 5;
const WHOLE = { focus: [] };

export function FlawPage() {
  const { id } = useParams({ from: "/flaws/$id" });
  const { t, i18n } = useTranslation();
  const which = useFlawWhich(id);
  if (which.error)
    return (
      <Page title={t("flaws.title")}>
        <EmptyState icon={Bug} title={t("guide.unavailable")} body={describeError(i18n, which.error).summary} />
      </Page>
    );
  if (!which.data) return <Skeleton className="m-6 h-[calc(100%-3rem)]" />;
  return <WhichOne key={id} id={id} flaw={which.data} />;
}

/** The drill's normal day, without `part`, over and over. */
function useLossRun(design: Design, replay: LossReplay, startS: number) {
  const report = useReportError(), { problem_id, part } = replay;
  const [laps, setLaps] = useState(0);
  useEffect(() => {
    const { preset, problemTest, speed } = useRun.getState();
    const stopTelemetry = startTelemetry();
    const stopLaps = useRun.subscribe((s, was) => {
      if (s.status === "finished" && was.status !== "finished") setLaps((n) => n + 1);
    });
    return () => {
      stopLaps();
      stopTelemetry();
      useRun.getState().stop();
      useRun.setState({ preset, problemTest, speed });
    };
  }, []);
  useEffect(() => {
    useRun.setState({ loss: { problem_id, part }, problemTest: null, speed: 1 });
    useRun.getState().start(design, { startS }).catch(report);
  }, [design, problem_id, part, startS, laps, report]);
}

function WhichOne({ id, flaw }: { id: string; flaw: FlawWhich }) {
  const { t, i18n } = useTranslation();
  const lang = useContentLang(), report = useReportError(), qc = useQueryClient();
  const solved = !!useFlaws().data?.find((f) => f.id === id)?.solved, problem = `flaw--${id}`;
  const [view, setView] = useState<ViewName>("iso"), [flow, setFlow] = useState<Flow | null>(null);
  const [tried, setTried] = useState<ReadonlyMap<string, FlawOff>>(new Map()), [at, setAt] = useState<string | null>(null), [mended, setMended] = useState(false);
  const off = at === null ? null : (tried.get(at) ?? null), row = flaw.parts.find((p) => p.ids[0] === at) ?? null, mend = off?.mend ?? null;
  const design = mended && mend ? mend.design : flaw.design;
  useLossRun(design, { problem_id: problem, part: at }, at === null ? 0 : Math.max(0, flaw.at_s - BEFORE_S));

  // Only the last pick counts, however long an earlier one takes to answer.
  const asked = useRef<string | null>(null);
  const pick = (part: string) => {
    const first = flaw.parts.find((p) => p.ids.includes(part))?.ids[0];
    if (!first) return;
    asked.current = first;
    const show = () => {
      setMended(false);
      setAt(first);
    };
    if (tried.has(first)) return show();
    api
      .flawSwitchOff(id, first)
      .then((o) => {
        setTried((m) => new Map(m).set(first, o));
        if (asked.current === first) show();
      })
      .catch(report);
  };
  const again = () => {
    asked.current = null;
    setTried(new Map());
    setAt(null);
    setMended(false);
  };
  // The button does what the reader would do in the editor: the repaired design is handed in and
  // judged like any other, so the drill is fixed and its explanation opens.
  const repair = () => {
    if (!mend) return;
    setMended(true);
    if (solved) return;
    api
      .submitDesign(problem, mend.design, localDay())
      .then(() => Promise.all([queryKeys.flaws, queryKeys.brief(problem), queryKeys.submissions(problem), queryKeys.progress].map((queryKey) => qc.invalidateQueries({ queryKey }))))
      .catch(report);
  };

  const pct = (v: number) => new Intl.NumberFormat(i18n.language, { style: "percent", maximumFractionDigits: 1 }).format(v);
  const usd = (v: number) => new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
  const name = row ? row.name[lang] : t("flaws.which.normal");
  const caption = !off ? t("flaws.which.calm", { p: pct(flaw.busiest) }) : mended && mend ? mend.seen[lang] : off.seen[lang];
  const failed = !off ? flaw.calm_failed : mended && mend ? mend.failed : off.failed, cost = mended && mend ? mend.cost : flaw.cost;
  const more = mend ? Math.round(mend.cost) - Math.round(flaw.cost) : 0;
  const said = mended && mend
    ? { title: t("flaws.which.fixed"), body: t(more > 0 ? "flaws.which.now" : "flaws.which.nowSame", { p: pct(mend.failed), was: pct(off!.failed), cost: usd(more) }) }
    : off
      ? { title: t(off.found ? "flaws.which.found" : "flaws.which.not"), body: off.say[lang] }
      : { title: t("flaws.which.tip"), body: flaw.tip[lang] };
  const travels = useMemo(() => travelsIn(diagramOf(t, design), true), [t, design]);

  // In a small window the answer can stand below the fold.
  const saidBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (at !== null) saidBox.current?.scrollIntoView?.({ block: "nearest" });
  }, [at, mended]);

  // The list is the way for the keyboard; a press on the picture is the same choice.
  const down = useRef<readonly [number, number] | null>(null);
  const under = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), hit = flow?.hit(e.clientX - r.left, e.clientY - r.top);
    return hit && hit.type !== "wire" && flaw.parts.some((p) => p.ids.includes(hit.id)) ? hit : null;
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 px-6 pt-[18px] pb-6 max-[1099px]:gap-3 max-[1099px]:px-4 max-[1099px]:pt-3 max-[1099px]:pb-4" data-testid="flaw-which">
      <header className="flex shrink-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <Link to="/flaws" className="text-[13px] font-semibold text-primary hover:underline">
            {t("flaws.title")}
          </Link>
          <h1 className="text-[26px] leading-tight font-[750] max-[1099px]:text-[22px]">{flaw.title[lang]}</h1>
        </div>
        <Button variant="secondary" size="lg" onClick={again} disabled={at === null} data-testid="which-again">
          <RotateCcw aria-hidden />
          {t("flaws.which.again")}
        </Button>
      </header>
      <div className="flex min-h-0 flex-1 gap-4 max-[1099px]:gap-3">
        <section
          aria-label={t("flaws.which.design")}
          className="@container relative min-w-0 flex-1 overflow-hidden rounded-[26px] bg-canvas"
          onPointerDownCapture={(e) => {
            down.current = (e.target as Element).closest("button") ? null : [e.clientX, e.clientY];
          }}
          onPointerMove={(e) => flow?.setHover(under(e))}
          onPointerLeave={() => flow?.setHover(null)}
          onPointerUp={(e) => {
            const from = down.current, hit = from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) <= STEADY_PX ? under(e) : null;
            down.current = null;
            if (hit) pick(hit.id);
          }}
        >
          <StepPicture design={design} step={WHOLE} label={flaw.title[lang]} view={view} pad={PAD} onReady={setFlow} className="absolute inset-0" />
          <div className="pointer-events-none absolute inset-x-5 top-5 flex items-start justify-between gap-3">
            <div className="max-w-[27rem] rounded-[18px] bg-card px-5 py-3.5 shadow-card [.hc_&]:border" aria-live="polite" data-testid="which-caption">
              <p className="text-[13px] text-muted-foreground">{off ? t("flaws.which.off", { s: flaw.at_s }) : t("flaws.which.design")}</p>
              <p className="text-lg leading-snug font-[750]">{name}</p>
              <p className="mt-0.5 text-sm leading-snug">{caption}</p>
            </div>
            <ViewSwitch view={view} onChange={setView} className="pointer-events-auto shrink-0" />
          </div>
          <div className="pointer-events-none absolute inset-x-5 bottom-5 flex items-end justify-between gap-3">
            <Legend show={travels} className="hidden @3xl:flex" />
            <div className="ml-auto flex gap-2.5">
              <Tile label={t("flaws.which.failed")} value={pct(failed)} tone={off?.found && !mended ? "bad" : "good"} testId="which-failed" />
              <Tile label={t("flaws.which.cost")} value={usd(cost)} testId="which-cost" />
            </div>
          </div>
        </section>
        <aside aria-label={t("flaws.which.exercise")} className="-m-3 flex w-[396px] shrink-0 flex-col gap-3.5 overflow-y-auto p-3 max-[1099px]:w-[344px] max-[1099px]:gap-3">
          <section className="panel px-6 py-5 max-[1099px]:px-5 max-[1099px]:py-4">
            <h2 className="mb-1.5 text-[17px] font-[750]">{flaw.headline[lang]}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{flaw.story[lang]}</p>
          </section>
          <section className="panel flex flex-1 flex-col gap-1.5 p-3.5">
            <h2 className="mx-2.5 mt-1 text-[15px] font-bold">{t("flaws.which.title")}</h2>
            <p className="mx-2.5 mb-1.5 text-[13.5px] text-muted-foreground">{t("flaws.which.pick")}</p>
            <ul className="flex flex-col gap-1.5" data-testid="which-parts">
              {flaw.parts.map((p) => {
                const was = tried.get(p.ids[0]!), on = at === p.ids[0], Icon = !was ? CircleHelp : was.found ? OctagonAlert : Check;
                return (
                  <li key={p.ids[0]}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => pick(p.ids[0]!)}
                      data-testid="which-part"
                      data-part={p.ids[0]}
                      className={cn("flex min-h-[52px] w-full items-center gap-3.5 rounded-2xl px-3 py-2 text-left text-sm font-semibold hover:bg-control [.hc_&]:border [.hc_&]:border-card-line", on && "bg-control")}
                    >
                      <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-[11px]", !was ? "bg-control text-muted-foreground" : was.found ? "bg-destructive/15 text-destructive" : "bg-green/15 text-green")}>
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">{p.name[lang]}</span>
                      {was && <span className={cn("shrink-0 font-mono text-[13px]", was.found ? "text-destructive" : "text-green")}>{t("flaws.which.fail", { p: pct(was.failed) })}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="min-h-1 flex-1" />
            <div ref={saidBox} aria-live="polite" className={cn("scroll-mb-3.5 rounded-2xl px-4 py-3.5 [.hc_&]:border", off?.found ? "bg-green/15" : "bg-control")} data-testid="which-said">
              <p className={cn("text-sm font-bold", off?.found && "text-green")}>{said.title}</p>
              <p className="mt-0.5 text-sm leading-normal">{said.body}</p>
              {mend && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {mended ? (
                    <Button variant="secondary" size="lg" onClick={() => setMended(false)} data-testid="which-undo">
                      {t("flaws.which.undo")}
                    </Button>
                  ) : (
                    <Button size="lg" onClick={repair} data-testid="which-mend">
                      {mend.label[lang]}
                    </Button>
                  )}
                  <Button variant="secondary" size="lg" asChild>
                    <Link to="/problems/$id" params={{ id: problem }} data-testid="which-editor">
                      {t(mended ? "flaws.which.editor" : "flaws.which.self")}
                    </Link>
                  </Button>
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

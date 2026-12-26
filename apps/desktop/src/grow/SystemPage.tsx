// /grow/$id: one system at five sizes. The slider under the living picture grows it: parts drop
// in, move and leave, and the panel says what changes at that size and why.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { ArrowLeft, ChartNoAxesColumnIncreasing, ChevronRight } from "lucide-react";
import type { Blueprint, LearnMark } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { markKey, useLessonText, useMarker, useMarks } from "@/lessons/learning";
import { OpenInSandbox } from "@/lessons/OpenInSandbox";
import { PanelBody, SplitPage, STAGE } from "@/lessons/Panel";
import { Related } from "@/lessons/Related";
import { sceneDiagrams } from "@/lessons/scene";
import { busyWith } from "@/lessons/keys";
import { SceneStage } from "@/lessons/SceneStage";
import { describeError } from "@/lib/errors";
import { useBlueprint } from "@/lib/queries";
import { cn } from "@/lib/utils";

const UNITS: Record<string, number> = { K: 1e3, M: 1e6 };
/** "10K" as people write it: 10,000; from a million on in words. In Spanish with a space, as in
 * the lessons' own texts beside it. */
export function sizeWords(at: string, lang: string): string {
  const n = parseFloat(at) * (UNITS[at.slice(-1)] ?? 1);
  if (n >= 1e6) return new Intl.NumberFormat(lang, { notation: "compact", compactDisplay: "long" }).format(n);
  return lang.startsWith("es") ? String(n).replace(/\B(?=(\d{3})+$)/g, "\u00a0") : new Intl.NumberFormat(lang).format(n);
}

export function SystemPage() {
  const { id } = useParams({ from: "/grow/$id" });
  const { t, i18n } = useTranslation();
  const system = useBlueprint(id), marks = useMarks();
  if (system.error)
    return (
      <Page title={t("lesson.kind.grow")}>
        <EmptyState icon={ChartNoAxesColumnIncreasing} title={t("grow.unavailable")} body={describeError(i18n, system.error).summary} />
      </Page>
    );
  if (!system.data || !marks) return <Skeleton className="m-4 h-[calc(100%-2rem)]" />;
  return <Sizes key={id} x={system.data} mark={marks.get(markKey("blueprint", id)) ?? null} />;
}

function Sizes({ x, mark }: { x: Blueprint; mark: LearnMark | null }) {
  const { t, i18n } = useTranslation();
  const { lang, say } = useLessonText(), save = useMarker(), navigate = useNavigate(), last = x.sizes.length - 1;
  const [n, setN] = useState(() => (mark && mark.step < last ? mark.step : 0));
  const states = useMemo(() => sceneDiagrams(`grow:${x.id}`, x.scene, lang, t), [x, lang, t]);
  const s = x.sizes[n]!, next = x.sizes[n + 1], diagram = states.get(s.scene)!, words = (at: string) => sizeWords(at, i18n.language);
  useEffect(() => save("blueprint", x.id, n, n === last), [save, x.id, n, last]);
  const go = useCallback((to: number) => setN(Math.max(0, Math.min(last, to))), [last]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (busyWith(e)) return;
      if (e.key === "Escape") void navigate({ to: "/grow" });
      else if (e.key === "ArrowRight") go(n + 1);
      else if (e.key === "ArrowLeft") go(n - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, n, navigate]);
  return (
    <SplitPage
      testId="system"
      label={say(x.title)}
      stage={
        <div className={cn(STAGE, "flex flex-col bg-canvas")}>
          <SceneStage className="min-h-0 flex-1" diagram={diagram} label={`${say(x.title)}. ${say(s.title)}`} cards={s.metrics} />
          <section className="panel z-10 mx-3 mb-3 shrink-0 px-4 py-3 @container min-[1200px]:mx-6 min-[1200px]:mb-5 min-[1200px]:px-6 min-[1200px]:py-4" aria-labelledby="grow-title" data-testid="sizes">
            <h2 id="grow-title" className="text-[15px] font-bold max-[859px]:sr-only">
              {t("story.grow")}
            </h2>
            {/* The slider starts and ends at the middle of the first and the last stop. */}
            <div className="mt-2" style={{ paddingInline: `calc(${50 / x.sizes.length}% - 8px)` }}>
              <input type="range" min={0} max={last} step={1} value={n} onChange={(e) => go(Number(e.target.value))} aria-labelledby="grow-title" aria-valuetext={`${words(s.at)}: ${say(s.title)}`} className="block w-full cursor-grab accent-primary" data-testid="size-slider" />
            </div>
            <ol className="mt-1.5 grid" style={{ gridTemplateColumns: `repeat(${x.sizes.length}, minmax(0, 1fr))` }}>
              {x.sizes.map((q, i) => (
                <li key={q.at} className="flex justify-center">
                  <button type="button" onClick={() => go(i)} aria-current={i === n ? "step" : undefined} title={say(q.title)} className={cn("min-h-9 rounded-xl px-2 py-1 text-center text-[13px] leading-tight font-semibold @xl:px-3 @xl:text-[15px]", i === n ? "bg-nav-on text-nav-on-ink" : "text-muted-foreground hover:bg-control hover:text-foreground")}>
                    {words(q.at)}
                  </button>
                </li>
              ))}
            </ol>
          </section>
        </div>
      }
    >
      <header className="shrink-0 px-6 pt-4 min-[1200px]:px-8 min-[1200px]:pt-5">
        <Link to="/grow" className="flex min-h-9 items-center text-[13px] font-semibold text-primary hover:underline">
          {t("lesson.kind.grow")}
        </Link>
        <h1 className="mt-0.5 text-[22px] leading-tight font-[750] min-[1200px]:text-[26px]">{say(x.title)}</h1>
        <p className="mt-1 text-[14.5px] leading-snug text-muted-foreground">{say(x.line)}</p>
      </header>
      <PanelBody
        scrollKey={s.at}
        foot={
          <>
            <Button variant="secondary" className="size-14 rounded-[17px]" disabled={n === 0} onClick={() => go(n - 1)} aria-label={t("lesson.back")} title={t("lesson.back")}>
              <ArrowLeft aria-hidden className="size-5" />
            </Button>
            {next ? (
              <Button className="h-14 min-w-0 flex-1 rounded-[17px] text-base" onClick={() => go(n + 1)} data-testid="grow-next">
                <span className="min-w-0 leading-tight text-balance whitespace-normal">{t("grow.to", { size: words(next.at) })}</span>
                <ChevronRight aria-hidden />
              </Button>
            ) : (
              <Button className="h-14 min-w-0 flex-1 rounded-[17px] text-base" asChild>
                <Link to="/grow">{t("grow.others")}</Link>
              </Button>
            )}
          </>
        }
      >
        <div className="pt-5" aria-live="polite" data-testid="size-text">
          <p className="mb-1.5 text-[13px] text-muted-foreground">{t("grow.size", { n: n + 1, total: x.sizes.length, size: words(s.at) })}</p>
          <h2 className="mb-2.5 text-[21px] leading-[1.22] font-[750] min-[1200px]:text-[23px]">{say(s.title)}</h2>
          <p className="text-base leading-[1.55] min-[1200px]:text-[16.5px]">{say(s.body)}</p>
          <p className="mt-4 rounded-[15px] bg-control px-[18px] py-3.5 text-[14.5px] leading-normal text-muted-foreground [.hc_&]:border">{say(s.tip)}</p>
        </div>
        {s.run && <OpenInSandbox designs={x.designs} run={s.run} page={`blueprint-${x.id}`} picture={diagram} name={say(x.title)} />}
        <div className="mt-7">
          <Related links={x.links} target={`blueprint:${x.id}`} />
        </div>
      </PanelBody>
    </SplitPage>
  );
}

// The chosen problem beside the list: a living picture of a design with the loads of a normal day
// (your own work, else the obvious first design, never the reference), what it asks for, and the
// way in.
import { useMemo, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { Mic, Play } from "lucide-react";
import type { ProblemSummary } from "@/bindings";
import { Markdown } from "@/components/Markdown";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { PartLoad } from "@/flow/types";
import { PartPicture } from "@/flow/PartPicture";
import { formatMs, percentileLabel } from "@/lib/format";
import { pick } from "@/lib/lang";
import { cn } from "@/lib/utils";
import { useProblemBrief, useProblemLoads, useProblemPreview } from "@/lib/queries";
import { ChallengeBadge, DifficultyBadge, StrictBadge, useLocalized } from "@/pages/Problems";
import { DesignFlow } from "@/solve/DesignFlow";
import { kindName } from "@/solve/registry";

/** The first paragraph of a statement: what the product is. */
export const firstWords = (statement: string) => statement.split(/\n\s*\n/).find((x) => x.trim() && !/^[#|>-]/.test(x.trim()))?.trim() ?? "";

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="well min-w-0 rounded-xl px-4 py-2.5 [@media(max-height:900px)]:px-2.5 [@media(max-height:900px)]:py-1.5">
      <dt className="truncate text-[13px] text-muted-foreground" title={label}>{label}</dt>
      <dd className="mt-0.5 truncate font-mono text-[17px] font-semibold tabular-nums @max-2xl:text-[15px]" title={value}>{value}</dd>
    </div>
  );
}

const PAD = [58, 36, 26, 36] as const, LOW_PAD = [10, 24, 10, 24] as const;
/** On a low window the picture is a strip: no names fit beside the parts, and the caption stands over it. */
const LOW = "(max-height: 700px)";
const media = () => (typeof window.matchMedia === "function" ? window.matchMedia(LOW) : null);
const watchLow = (on: () => void) => {
  const m = media();
  m?.addEventListener?.("change", on);
  return () => m?.removeEventListener?.("change", on);
};
export function ProblemPreview({ p }: { p: ProblemSummary }) {
  const { t, i18n } = useTranslation(), low = useSyncExternalStore(watchLow, () => media()?.matches ?? false);
  const loc = useLocalized();
  const brief = useProblemBrief(p.id).data, preview = useProblemPreview(p.id), pic = preview.data, measured = useProblemLoads(pic?.design ? p.id : null).data;
  const loads = useMemo(() => {
    // Only what was measured on the design that is shown: a draft may have changed meanwhile.
    if (!measured?.length || !pic?.design || measured.some((l) => !pic.design!.nodes.some((n) => n.id === l.id))) return null;
    return Object.fromEntries(measured.map((l): [string, PartLoad] => [l.id, { util: l.util, queue: 0, down: false, overloaded: l.overloaded }]));
  }, [pic, measured]);
  const n0 = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 0 }), pct = new Intl.NumberFormat(i18n.language, { style: "percent", maximumFractionDigits: 2 });
  const usd = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const label = t(pic?.own ? "problems.preview.own" : "problems.preview.first");
  return (
    <section className="panel @container flex min-h-0 flex-col overflow-hidden" aria-label={loc.title(p)} data-testid="problem-preview">
      <div className="relative min-h-48 flex-1 bg-canvas [@media(max-height:700px)]:min-h-32">
        {!pic && !preview.error && <Skeleton className="absolute inset-0 rounded-none" />}
        {pic?.design && <DesignFlow design={pic.design} label={label} measured={loads} hands={false} notes={false} names={!low} pad={low ? LOW_PAD : PAD} className={low ? "absolute inset-x-0 top-9 bottom-0" : "absolute inset-0"} testId="preview-picture" />}
        {pic?.design && <p className={cn("absolute text-sm font-semibold text-muted-foreground", low ? "top-3 left-5" : "top-4 left-4 rounded-xl bg-card/90 px-3.5 py-2 shadow-card")}>{t(loads ? (pic.own ? "problems.preview.ownLoads" : "problems.preview.firstLoads") : pic.own ? "problems.preview.own" : "problems.preview.first")}</p>}
        {pic && !pic.design && (
          <div className="grid size-full place-content-center justify-items-center gap-3 p-6">
            <div className="flex gap-3">{p.pieces.map((k) => <PartPicture key={k} kind={k} />)}</div>
            <p className="text-sm text-muted-foreground">{t("problems.preview.none")}</p>
          </div>
        )}
      </div>
      <div className="flex min-h-0 shrink-0 flex-col gap-4 overflow-y-auto px-7 pt-5 pb-6 [@media(max-height:900px)]:gap-3 [@media(max-height:900px)]:pt-4 [@media(max-height:900px)]:pb-5 [@media(max-height:700px)]:px-5">
        <header className="flex items-start justify-between gap-4">
          <h2 className="text-2xl leading-tight font-[750]">{loc.title(p)}</h2>
          <span className="flex shrink-0 items-center gap-3 pt-1.5">
            <ChallengeBadge p={p} />
            <StrictBadge p={p} />
            <DifficultyBadge d={p.difficulty} />
          </span>
        </header>
        {brief && (
          <>
            <div className="line-clamp-4 text-[15px] leading-relaxed text-muted-foreground [@media(max-height:900px)]:line-clamp-2 [@media(max-height:700px)]:hidden!">
              <Markdown trust={p.pack !== null ? "pack" : "app"}>{firstWords(pick(loc.lang, brief.statement_en, brief.statement_es, brief.statement_pt) ?? "")}</Markdown>
            </div>
            <dl className="grid grid-cols-[1.35fr_1fr_1fr_1.1fr] gap-2.5 @max-lg:grid-cols-2 [@media(max-height:900px)]:gap-2">
              <Fact label={t("brief.peak")} value={`${n0.format(brief.nfr.peak_rps)} ${t("units.rps")}`} />
              <Fact label={percentileLabel(t, "p95", brief.judged_on)} value={formatMs(i18n.language, brief.nfr.p95_ms)} />
              <Fact label={t("brief.availability")} value={pct.format(brief.nfr.availability)} />
              <Fact label={t("problems.preview.budget")} value={usd.format(brief.nfr.budget_usd)} />
            </dl>
          </>
        )}
        {(p.tags.length > 0 || p.pieces.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 [@media(max-height:900px)]:hidden">
            <ul className="flex flex-wrap gap-1.5" aria-label={t("problems.topics")}>
              {p.tags.map((g) => (
                <li key={g} className="well rounded-full px-2.5 py-1 font-mono text-xs text-muted-foreground">#{g}</li>
              ))}
            </ul>
            {pic?.design && !pic.own && p.pieces.length > 0 && (
              <ul className="flex items-center" aria-label={t("problems.preview.pieces")} title={t("problems.preview.pieces")}>
                {p.pieces.map((k) => (
                  <li key={k} title={kindName(t, k)}>
                    <PartPicture kind={k} w={50} h={42} />
                    <span className="sr-only">{kindName(t, k)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          <Button size="lg" className="flex-1 gap-2" asChild>
            <Link to="/problems/$id" params={{ id: p.id }} data-testid="problem-open">
              <Play aria-hidden className="size-4" />
              {t(p.status === "solved" ? "problems.preview.again" : pic?.own || p.status ? "problems.preview.keep" : "problems.preview.start")}
            </Link>
          </Button>
          <Button size="lg" variant="secondary" className="gap-2" asChild>
            <Link to="/interview/$id" params={{ id: p.id }}>
              <Mic aria-hidden className="size-4" />
              {t("problems.preview.interview")}
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

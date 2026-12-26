// The chosen problem beside the list: a living picture of a design with the loads of a normal day
// (your own work, else the obvious first design, never the reference), what it asks for, and the
// way in.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { Mic, Play } from "lucide-react";
import type { ProblemSummary } from "@/bindings";
import { Markdown } from "@/components/Markdown";
import { Button } from "@/components/ui/button";
import type { PartLoad } from "@/flow/types";
import { PartPicture } from "@/flow/PartPicture";
import { formatMs, percentileLabel } from "@/lib/format";
import { pick } from "@/lib/lang";
import { useProblemBrief, useProblemPreview } from "@/lib/queries";
import { ChallengeBadge, DifficultyBadge, useLocalized } from "@/pages/Problems";
import { DesignFlow } from "@/solve/DesignFlow";
import { kindName } from "@/solve/registry";

/** The first paragraph of a statement: what the product is. */
export const firstWords = (statement: string) => statement.split(/\n\s*\n/).find((x) => x.trim() && !/^[#|>-]/.test(x.trim()))?.trim() ?? "";

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="well min-w-0 rounded-xl px-4 py-2.5">
      <dt className="truncate text-[13px] text-muted-foreground" title={label}>{label}</dt>
      <dd className="mt-0.5 font-mono text-[17px] font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

const PAD = [64, 36, 28, 36] as const;
export function ProblemPreview({ p }: { p: ProblemSummary }) {
  const { t, i18n } = useTranslation();
  const loc = useLocalized();
  const brief = useProblemBrief(p.id).data, preview = useProblemPreview(p.id), pic = preview.data;
  const loads = useMemo(() => {
    if (!pic?.loads.length) return null;
    return Object.fromEntries(pic.loads.map((l): [string, PartLoad] => [l.id, { util: l.util, queue: 0, down: false, overloaded: l.overloaded }]));
  }, [pic]);
  const n0 = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 0 }), pct = new Intl.NumberFormat(i18n.language, { style: "percent", maximumFractionDigits: 2 });
  const usd = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const label = t(pic?.own ? "problems.preview.own" : "problems.preview.first");
  return (
    <section className="panel flex min-h-0 flex-col overflow-hidden" aria-label={loc.title(p)} data-testid="problem-preview">
      <div className="relative min-h-0 flex-1 bg-canvas max-h-[46vh] min-h-40">
        {pic?.design && <DesignFlow design={pic.design} label={label} measured={loads} hands={false} notes={false} pad={PAD} className="absolute inset-0" testId="preview-picture" />}
        {pic?.design && <p className="absolute top-4 left-4 rounded-xl bg-card/90 px-3.5 py-2 text-sm font-semibold text-muted-foreground shadow-card">{t(loads ? (pic.own ? "problems.preview.ownLoads" : "problems.preview.firstLoads") : pic.own ? "problems.preview.own" : "problems.preview.first")}</p>}
        {pic && !pic.design && (
          <div className="grid size-full place-content-center justify-items-center gap-3 p-6">
            <div className="flex gap-3">{p.pieces.map((k) => <PartPicture key={k} kind={k} />)}</div>
            <p className="text-sm text-muted-foreground">{t("problems.preview.none")}</p>
          </div>
        )}
      </div>
      <div className="flex min-h-0 shrink-0 flex-col gap-4 overflow-y-auto px-7 pt-5 pb-6 [@media(max-height:760px)]:gap-3 [@media(max-height:760px)]:px-5 [@media(max-height:760px)]:py-4">
        <header className="flex items-start justify-between gap-4">
          <h2 className="text-2xl leading-tight font-[750]">{loc.title(p)}</h2>
          <span className="flex shrink-0 items-center gap-3 pt-1.5">
            <ChallengeBadge p={p} />
            <DifficultyBadge d={p.difficulty} />
          </span>
        </header>
        {brief && (
          <>
            <div className="line-clamp-4 text-[15px] leading-relaxed text-muted-foreground [@media(max-height:760px)]:line-clamp-2">
              <Markdown trust={p.pack !== null ? "pack" : "app"}>{firstWords(pick(loc.lang, brief.statement_en, brief.statement_es, brief.statement_pt) ?? "")}</Markdown>
            </div>
            <dl className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-2.5">
              <Fact label={t("brief.peak")} value={`${n0.format(brief.nfr.peak_rps)} ${t("units.rps")}`} />
              <Fact label={percentileLabel(t, "p95", brief.judged_on)} value={formatMs(i18n.language, brief.nfr.p95_ms)} />
              <Fact label={t("brief.availability")} value={pct.format(brief.nfr.availability)} />
              <Fact label={t("problems.preview.budget")} value={usd.format(brief.nfr.budget_usd)} />
            </dl>
          </>
        )}
        {(p.tags.length > 0 || p.pieces.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 [@media(max-height:760px)]:hidden">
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

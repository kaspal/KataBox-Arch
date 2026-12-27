// Strict mode, in the results' place (ADR 0041): every part of the design was lost once, and
// this says which losses it survives. A click plays that loss. It has its own badge and never
// touches the score.
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Check, Loader2, Minus, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import type { Loss, Skipped } from "@/bindings";
import { cn } from "@/lib/utils";
import { lossKey, useAsk } from "@/solve/ask/askStore";
import type { Results } from "@/solve/problem/context";
import { usePulse } from "@/solve/problem/runHistory";
import { sceneName } from "@/solve/registry";
import { useEditor } from "@/solve/store";

const TILE = "grid size-8 shrink-0 place-items-center rounded-[10px]";

export function StrictPanel({ results }: { results: Results }) {
  const { t, i18n } = useTranslation();
  const strict = useAsk((s) => s.strict), chosen = useAsk((s) => s.chosen);
  const nodes = useEditor((s) => s.doc.nodes);
  const top = useRef<HTMLDivElement>(null), ready = strict !== null && strict !== "running";
  useEffect(() => top.current?.focus({ preventScroll: true }), [ready]);
  if (strict === null) return null;
  const aside = "kb-results -mx-2 flex h-full min-h-0 flex-col gap-3.5 overflow-y-auto px-2 pb-2 text-sm outline-none";
  if (strict === "running") {
    return (
      <aside ref={top} tabIndex={-1} aria-label={t("strict.mode")} className={aside} data-testid="strict">
        <section className="panel flex shrink-0 items-center gap-4 p-5" role="status">
          <Loader2 aria-hidden className="size-8 shrink-0 animate-spin text-primary motion-reduce:animate-none" />
          <div>
            <p className="text-lg font-bold">{t("strict.running")}</p>
            <p className="text-muted-foreground">{t("strict.runningSub")}</p>
          </div>
        </section>
      </aside>
    );
  }
  const lang = i18n.language, pct = (x: number, digits = 1) => new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: digits }).format(x);
  const usd = (x: number) => new Intl.NumberFormat(lang, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(x);
  const name = (id: string) => {
    const n = nodes.find((x) => x.id === id);
    return n ? sceneName(t, n) : id;
  };
  const alike = (id: string) => {
    const kind = nodes.find((x) => x.id === id)?.kind;
    return nodes.filter((x) => x.kind === kind).length;
  };
  const dying = strict.losses.filter((l) => !l.survives), total = strict.losses.length;
  const cost = (l: Loss) => {
    const n = Math.round(l.lost);
    if (l.outcome === "work_stops") return t("strict.undone", { pct: pct(l.undone) });
    if (l.outcome === "loses") return t("strict.lost", { count: n, n: new Intl.NumberFormat(lang).format(n) });
    return t("strict.failed", { pct: pct(l.failed) });
  };
  const show = (l: Loss) => {
    useAsk.getState().choose(lossKey(l.part));
    usePulse.getState().pulse(l.part);
    results.playLoss(l.part, Math.max(0, strict.at_s - 1));
  };
  const skipped: Skipped[] = strict.skipped.filter((s) => s.why !== "client");
  const Shield = strict.passed ? ShieldCheck : ShieldAlert;
  return (
    <aside ref={top} tabIndex={-1} aria-label={t("strict.mode")} className={aside} data-testid="strict">
      <section className="panel flex shrink-0 items-center gap-5 p-5">
        <Shield aria-hidden strokeWidth={1.6} className={cn("size-16 shrink-0", strict.passed ? "text-green" : "text-muted-foreground")} />
        <div className="min-w-0 space-y-1.5">
          <h2 className="text-lg leading-snug" data-testid="strict-verdict">
            {strict.passed ? t("strict.badge") : t("strict.survived", { ok: total - dying.length, total })}
          </h2>
          <p className="leading-snug text-muted-foreground">{t(strict.passed ? "strict.badgeSub" : "strict.same")}</p>
        </div>
      </section>
      <section className="panel shrink-0 space-y-1 p-2.5" aria-labelledby="strict-list">
        <div className="space-y-1 px-2.5 pt-2 pb-1.5">
          <h3 id="strict-list" className="text-[15px]">
            {t("strict.list")}
          </h3>
          <p className="leading-snug text-muted-foreground">
            {t("strict.rule", { at: Math.round(strict.at_s), pct: pct(strict.may.share, 2) })}
            {strict.losses.some((l) => l.copies > 1) && ` ${t("strict.ruleCopies")}`}
          </p>
        </div>
        <ul className="space-y-1">
          {strict.losses.map((l) => {
            const on = chosen === lossKey(l.part), Icon = l.survives ? Check : TriangleAlert;
            return (
              <li key={l.part}>
                <button type="button" aria-pressed={on} onClick={() => show(l)} className={cn("relative flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-control", on && "bg-control")} data-testid="strict-row" data-survives={l.survives}>
                  <span className={cn(TILE, l.survives ? "bg-[color-mix(in_srgb,var(--green)_16%,var(--card))] text-green" : "bg-[color-mix(in_srgb,var(--destructive)_16%,var(--card))] text-destructive")}>
                    <Icon aria-hidden className="size-4" />
                    <span className="sr-only">{t(l.survives ? "strict.survives" : "strict.dies")}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block leading-snug font-semibold">{name(l.part)}</span>
                    <span className="block text-[13px] leading-snug text-muted-foreground">{l.copies > 1 ? t("strict.copy", { count: l.copies }) : t("strict.have", { count: alike(l.part) })}</span>
                  </span>
                  <span className={cn("shrink-0 font-mono text-sm font-bold whitespace-nowrap", l.survives ? "text-green" : "text-destructive")}>{cost(l)}</span>
                </button>
              </li>
            );
          })}
          {skipped.map((s) => (
            <li key={s.part} className="flex items-center gap-3 rounded-2xl px-3 py-2.5" data-testid="strict-skipped">
              <span className={cn(TILE, "bg-control text-muted-foreground")}>
                <Minus aria-hidden className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block leading-snug font-semibold">{name(s.part)}</span>
                <span className="block text-[13px] leading-snug text-muted-foreground">{t(`strict.skip.${s.why}`)}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-2 rounded-2xl bg-control px-4 py-3.5" data-testid="strict-end">
          <h3 className="text-sm">{t(strict.passed ? "strict.cost" : "strict.fix")}</h3>
          <p className="mt-1 leading-relaxed text-muted-foreground">
            {strict.passed
              ? t("strict.costBody", { cost: usd(strict.cost_month), left: usd(Math.max(0, strict.budget_usd - strict.cost_month)) })
              : dying.length
                ? t(dying.length === 1 ? "strict.fixOne" : "strict.fixMany")
                : t("strict.fixTests", { cost: usd(strict.cost_month), budget: usd(strict.budget_usd) })}
          </p>
        </div>
      </section>
    </aside>
  );
}

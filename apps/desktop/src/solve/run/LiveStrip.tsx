// The slim live-results strip under the canvas while a run plays (A5, screen 21): the live
// checks against the problem's targets, the hottest card, and the cost against the budget.
// It reads the run's frame and telemetry only; the Results dialog stays the full verdict.
import { useTranslation } from "react-i18next";
import { Check, X } from "lucide-react";
import { useProblemMode } from "@/solve/problem/context";
import { kindName } from "@/solve/registry";
import { isActive, useRun } from "@/solve/run/runStore";
import { useTelemetry } from "@/solve/run/telemetry";
import { useEditor } from "@/solve/store";
import { cn } from "@/lib/utils";

function Mark({ ok }: { ok: boolean }) {
  const { t } = useTranslation();
  return ok ? <Check aria-label={t("live.ok")} className="size-3.5 text-green" /> : <X aria-label={t("live.miss")} className="size-3.5 text-destructive" />;
}

export function LiveStrip() {
  const { t, i18n } = useTranslation();
  const status = useRun((s) => s.status);
  const frame = useRun((s) => s.frame);
  const byId = useTelemetry((s) => s.byId);
  const nodes = useEditor((s) => s.doc.nodes);
  const problem = useProblemMode();
  if (!frame || !(isActive(status) || status === "finished")) return null;
  const nfr = problem?.brief.nfr;
  const num = (v: number, d = 0) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: d }).format(v);
  const hottest = Object.entries(byId).sort((a, b) => b[1].util - a[1].util)[0];
  const hotNode = hottest && nodes.find((n) => n.id === hottest[0]);
  const availability = 1 - frame.errorRate;
  const row = (label: string, value: string, ok: boolean | null) => (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-1 font-mono">
        {value}
        {ok != null && <Mark ok={ok} />}
      </span>
    </div>
  );
  return (
    <section aria-label={t("live.title")} className="grid grid-cols-3 gap-6 border-t bg-card px-4 py-2.5 text-xs" data-testid="live-strip">
      <div className="space-y-0.5">
        <h3 className="font-display text-[11px] font-bold uppercase tracking-wide">{t("live.checks")}</h3>
        {row(t("live.p95"), `${num(frame.p95Ms, 1)} ms`, nfr ? frame.p95Ms <= nfr.p95_ms : null)}
        {row(t("live.availability"), `${num(availability * 100, 2)}%`, nfr ? availability >= nfr.availability : null)}
      </div>
      <div className="space-y-0.5">
        <h3 className="font-display text-[11px] font-bold uppercase tracking-wide">{t("live.hotSpot")}</h3>
        {hottest && hotNode ? (
          <p className={cn(hottest[1].util >= 85 && "font-semibold")}>
            {t(hottest[1].util >= 85 ? "live.hotBusy" : "live.hotCalm", { name: hotNode.label.trim() || kindName(t, hotNode.kind), util: hottest[1].util })}
          </p>
        ) : (
          <p className="text-muted-foreground">—</p>
        )}
      </div>
      <div className="space-y-0.5">
        <h3 className="font-display text-[11px] font-bold uppercase tracking-wide">{t("live.cost")}</h3>
        {row(t("live.thisDesign"), t("live.perMonth", { cost: num(frame.costMonth) }), null)}
        {nfr && row(t("live.budget"), t("live.perMonth", { cost: num(nfr.budget_usd) }), frame.costMonth <= nfr.budget_usd)}
      </div>
    </section>
  );
}

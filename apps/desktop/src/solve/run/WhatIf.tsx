// "What if": things that go wrong, one press each, at the moment the run is at. They act on the
// selected part, or on the one worth trying first: the data, and the cache.
import { useTranslation } from "react-i18next";
import type { ChaosEvent, Node, Registry } from "@/bindings";
import { useReportError } from "@/app/dialogs";
import { cn } from "@/lib/utils";
import { useGuideLinks } from "@/solve/guideLinks";
import { kindSpec, sceneName } from "@/solve/registry";
import { chaos } from "@/solve/run/chaos";
import { isActive, useRun } from "@/solve/run/runStore";
import { useTelemetry } from "@/solve/run/telemetry";
import { toDesign, useEditor } from "@/solve/store";

const isCache = (n: Node) => n.kind === "cache" || n.kind === "cdn";

export function WhatIf({ registry, className }: { registry: Registry; className?: string }) {
  const { t } = useTranslation();
  const report = useReportError(), here = useGuideLinks();
  const status = useRun((s) => s.status), byId = useTelemetry((s) => s.byId);
  const nodes = useEditor((s) => s.doc.nodes), chosen = useEditor((s) => (s.selection.length === 1 ? s.selection[0] : undefined));
  if (!here || !isActive(status)) return null;
  const picked = nodes.find((n) => n.id === chosen && n.kind !== "client"), first = (ok: (n: Node) => boolean) => nodes.find((n) => n.kind !== "client" && ok(n));
  const part = picked ?? first((n) => !isCache(n) && kindSpec(registry, n.kind).category === "data") ?? first((n) => !isCache(n)), cache = picked && isCache(picked) ? picked : first(isCache);
  const inject = (event: ChaosEvent) => void useRun.getState().inject(toDesign(useEditor.getState()), event).catch(report);
  const all: { id: string; label: string; hint: string; event: ChaosEvent }[] = [{ id: "traffic", label: t("run.whatIf.traffic"), hint: t("run.injectTraffic"), event: chaos.traffic(3, 10) }];
  if (part) {
    const name = sceneName(t, part);
    if (!byId[part.id]?.down) all.push({ id: "kill", label: t("run.whatIf.kill", { name }), hint: t("run.whatIf.killHint"), event: chaos.kill(part.id) });
    all.push({ id: "slow", label: t("run.whatIf.slow", { name }), hint: t("run.whatIf.slowHint"), event: chaos.latency(part.id, 200, 10) });
  }
  if (cache) all.push({ id: "flush", label: t("run.whatIf.flush", { name: sceneName(t, cache) }), hint: t("run.whatIf.flushHint"), event: chaos.flush(cache.id) });
  return (
    <div role="group" aria-label={t("run.whatIf.title")} className={cn("flex min-w-0 flex-wrap items-center gap-1.5 @xl:gap-2", className)} data-testid="what-if">
      <span aria-hidden className="mr-1 hidden text-sm font-semibold text-muted-foreground @2xl:inline">
        {t("run.whatIf.title")}
      </span>
      {all.map((x) => (
        <button
          key={x.id}
          type="button"
          title={x.hint}
          onClick={() => inject(x.event)}
          disabled={status === "starting"}
          className="pointer-events-auto max-w-56 truncate rounded-xl border border-card-line bg-card px-2.5 py-1.5 text-xs font-semibold shadow-card hover:bg-control disabled:opacity-60 @xl:px-3.5 @xl:py-2.5 @xl:text-sm"
          data-testid={`what-if-${x.id}`}
        >
          {x.label}
        </button>
      ))}
    </div>
  );
}

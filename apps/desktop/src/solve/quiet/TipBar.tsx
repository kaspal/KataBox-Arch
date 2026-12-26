// What the quiet check has to say, in one line under the design. In the Sandbox: one tip, with
// the number it rests on and a button that does it. On a problem: the plain fact, and no more.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { X } from "lucide-react";
import type { QuietFact } from "@/bindings";
import { Button } from "@/components/ui/button";
import { sceneName } from "@/solve/registry";
import { useQuiet } from "@/solve/quiet/quietStore";
import { isActive, useRun } from "@/solve/run/runStore";
import { useProblemMode } from "@/solve/problem/context";
import { useEditor } from "@/solve/store";

const keyOf = (f: QuietFact) => `${f.rule}:${f.part}`;

function wordsOf(t: TFunction, lang: string, f: QuietFact, part: string): { title: string; body: string } {
  const n = new Intl.NumberFormat(lang, { maximumFractionDigits: 0 });
  switch (f.rule) {
    case "over_limit":
      return { title: t("quiet.over_limit.title", { part }), body: t("quiet.over_limit.body", { util: f.util }) };
    case "slow_job":
      return { title: t("quiet.slow_job.title", { part }), body: t("quiet.slow_job.body", { ms: n.format(f.ms) }) };
    case "no_cache":
      return { title: t("quiet.no_cache.title", { part }), body: t("quiet.no_cache.body", { util: f.util, reads: f.reads_pct }) };
    case "single_copy":
      return { title: t("quiet.single_copy.title", { part }), body: t("quiet.single_copy.body", { failed: f.failed_pct }) };
  }
}

export function TipBar() {
  const { t, i18n } = useTranslation();
  const check = useQuiet((s) => s.check), away = useQuiet((s) => s.away), putAway = useQuiet((s) => s.putAway);
  const nodes = useEditor((s) => s.doc.nodes), running = useRun((s) => isActive(s.status));
  const problem = useProblemMode();
  const [said, setSaid] = useState("");
  const name = (id: string) => {
    const n = nodes.find((x) => x.id === id);
    return n ? sceneName(t, n) : "";
  };
  const tip = problem ? null : check?.tip, busiest = problem ? check?.busiest : null;
  const show = !running && ((tip && !away.has(keyOf(tip.fact)) && name(tip.fact.part)) || (busiest && name(busiest.id)));
  const words = !show ? null : tip ? wordsOf(t, i18n.language, tip.fact, name(tip.fact.part)) : { title: t("quiet.fact", { part: name(busiest!.id), util: busiest!.util }), body: t("quiet.factHint") };
  return (
    <>
      <span className="sr-only" role="status">
        {said}
      </span>
      {words && (
        <section aria-label={t("quiet.region")} className="pointer-events-auto flex items-center gap-4 rounded-2xl bg-card px-4 py-3 shadow-float @max-xl:gap-2.5 @max-xl:py-2.5" data-testid="tip-bar">
          <span aria-hidden className="grid size-8.5 shrink-0 @max-xl:hidden place-items-center rounded-[10px] bg-[color-mix(in_srgb,var(--fam-orange-base)_24%,var(--card))] font-mono font-bold text-terracotta-ink">
            {tip ? "!" : "i"}
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-[650]">{words.title}</p>
            <p className="text-muted-foreground">{words.body}</p>
          </div>
          {tip?.fix && (
            <Button
              variant="secondary"
              className="shrink-0"
              onClick={() => {
                useEditor.getState().applyDesign(tip.fix!.design);
                setSaid(t("quiet.applied"));
              }}
              data-testid="tip-fix"
            >
              {t(`quiet.fix.${tip.fix.kind}`)}
            </Button>
          )}
          {tip && (
            <Button variant="ghost" size="icon-sm" aria-label={t("quiet.away")} title={t("quiet.away")} onClick={() => putAway(keyOf(tip.fact))}>
              <X aria-hidden className="size-4" />
            </Button>
          )}
        </section>
      )}
    </>
  );
}

// The run's story (story.ts) fed from the live stores, and its words in the user's language.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useProblemMode } from "@/solve/problem/context";
import { sceneName } from "@/solve/registry";
import { useRun } from "@/solve/run/runStore";
import { storyOf, type Story } from "@/solve/run/story";
import { useTelemetry } from "@/solve/run/telemetry";
import { useEditor } from "@/solve/store";

export function useStory(): { story: Story; line: string; body: string[]; kind: string | null } | null {
  const { t, i18n } = useTranslation();
  const errorRate = useRun((s) => s.frame?.errorRate), p95Ms = useRun((s) => s.frame?.p95Ms);
  const byId = useTelemetry((s) => s.byId), hits = useTelemetry((s) => s.hits);
  const nodes = useEditor((s) => s.doc.nodes), edges = useEditor((s) => s.doc.edges);
  const nfr = useProblemMode()?.brief.nfr;
  return useMemo(() => {
    if (errorRate === undefined || p95Ms === undefined) return null;
    const node = (id?: string | null) => nodes.find((n) => n.id === id);
    const story = storyOf({
      // The people using the system are not a part that can be busy.
      parts: Object.entries(byId).flatMap(([id, h]) => (node(id) && node(id)!.kind !== "client" ? [{ id, ...h }] : [])),
      errorRate,
      p95Ms,
      limits: nfr ? { p95Ms: nfr.p95_ms, errorRate: 1 - nfr.availability } : null,
      cacheHit: edges.find((e) => hits[e.id])?.to ?? null,
    });
    const name = (id?: string) => (node(id) ? sceneName(t, node(id)!) : ""), n = new Intl.NumberFormat(i18n.language);
    const fails = new Intl.NumberFormat(i18n.language, { style: "percent", maximumFractionDigits: 1 }).format(errorRate);
    return {
      story,
      line: t(`run.line.${story.line.key}`, { name: name(story.line.part), fails }),
      body: story.body.map((b) => t(`run.story.${b.key}`, { name: name(b.part), util: b.util, queue: n.format(b.queue ?? 0) })),
      kind: node(story.part)?.kind ?? null,
    };
  }, [errorRate, p95Ms, byId, hits, nodes, edges, nfr, t, i18n.language]);
}

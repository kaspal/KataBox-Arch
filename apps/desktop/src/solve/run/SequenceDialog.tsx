// F2 "Request sequence" (ADR 0028): for the design on screen and the run it would play (a
// problem's visible test or a Sandbox preset), each request type's path as a sequence diagram,
// with each hop's mean network latency and the time at the card it reaches. Rust replays the
// same run headless with hop recording on. Opened from the run controls and the lesson player;
// rendered once by the Shell.
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import type { SequenceSource } from "@/bindings";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { contentLang, pick } from "@/lib/lang";
import { queryKeys } from "@/lib/queries";
import { describeError } from "@/lib/errors";
import { formatMs } from "@/lib/format";
import { SceneView } from "@/scenes/SceneView";
import { sceneName } from "@/solve/registry";
import { layoutSequence, sequenceScene, type SeqCard } from "@/solve/run/sequenceScene";

type SequenceState = { request: SequenceSource | null };
export const useSequence = create<SequenceState>(() => ({ request: null }));
export const openSequence = (request: SequenceSource) => useSequence.setState({ request });
const closeSequence = () => useSequence.setState({ request: null });

/** A stable key for a source (the design's content, not its identity). */
const sourceKey = (s: SequenceSource) => JSON.stringify(s);

export function SequenceDialog() {
  const { t, i18n } = useTranslation();
  const request = useSequence((s) => s.request);
  const [typeId, setTypeId] = useState<string | null>(null);
  useEffect(() => setTypeId(null), [request]);

  const problemId = request?.type === "test" ? request.problem_id : null;
  const brief = useQuery({ queryKey: queryKeys.brief(problemId ?? ""), queryFn: () => api.problemBrief(problemId!), enabled: !!problemId });
  const query = useQuery({
    queryKey: ["requestSequence", request ? sourceKey(request) : null],
    queryFn: () => api.requestSequence(request!),
    enabled: !!request,
    staleTime: Infinity,
    gcTime: 60_000,
    retry: false,
  });

  const types = query.data?.types ?? [];
  const current = types.find((x) => x.id === typeId) ?? types[0];
  const cards = useMemo(() => {
    const m = new Map<string, SeqCard>();
    if (request) for (const n of request.design.nodes) m.set(n.id, { id: n.id, kind: n.kind, name: sceneName(t, n) });
    return m;
  }, [request, t]);
  const layout = useMemo(() => (current ? layoutSequence(current.hops) : null), [current]);
  const fmt = (ms: number) => formatMs(i18n.language, ms);
  const uiLang = i18n.language;
  const scene = useMemo(() => (layout ? sequenceScene(layout, cards, (ms) => formatMs(uiLang, ms)) : null), [layout, cards, uiLang]);
  const name = (id: string) => cards.get(id)?.name ?? id;
  const lang = contentLang(i18n.language);
  const typeName = (id: string) => {
    if (request?.type === "sandbox") return t(id === "write" ? "sequence.sandboxWrite" : "sequence.sandboxRead");
    const rt = brief.data?.request_types.find((x) => x.id === id);
    return (rt && pick(lang, rt.name ?? "", rt.name_es ?? "", rt.name_pt)) || id;
  };
  const runName = !request
    ? ""
    : request.type === "sandbox"
      ? t(`run.presets.${request.preset}`)
      : (() => {
          const test = brief.data?.tests.find((x) => x.id === request.test_id);
          return test ? pick(lang, test.name, test.name_es, test.name_pt) : request.test_id;
        })();

  return (
    <Dialog open={!!request} onOpenChange={(open) => !open && closeSequence()}>
      <DialogContent className="max-w-4xl" data-testid="sequence-dialog">
        <DialogHeader>
          <DialogTitle>{t("sequence.title")}</DialogTitle>
          <DialogDescription>{t("sequence.description", { run: runName })}</DialogDescription>
        </DialogHeader>
        {query.isPending && <p className="text-sm text-muted-foreground" role="status">{t("sequence.loading")}</p>}
        {query.isError && (
          <p className="text-sm text-destructive" role="alert">
            {describeError(i18n, query.error).summary}
          </p>
        )}
        {types.length > 1 && current && (
          <Select value={current.id} onValueChange={setTypeId}>
            <SelectTrigger size="sm" className="w-64 bg-card" aria-label={t("sequence.type")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {types.map((x) => (
                <SelectItem key={x.id} value={x.id}>
                  {typeName(x.id)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {current && current.hops.length === 0 && (
          <p className="text-sm text-muted-foreground" data-testid="sequence-none">
            {t("sequence.none", { type: typeName(current.id) })}
          </p>
        )}
        {current && current.hops.length > 0 && scene && (
          <>
            <SceneView scene={scene} view="2d" className="h-80 w-full rounded-lg border bg-card" testId="sequence-stage" />
            <ol className="max-h-40 space-y-0.5 overflow-auto text-sm" aria-label={t("sequence.steps", { type: typeName(current.id) })} data-testid="sequence-steps">
              {current.hops.map((hop, i) => (
                <li key={i} className="font-mono text-xs">
                  {t(hop.is_async ? "sequence.hopAsync" : "sequence.hop", { from: name(hop.from), to: name(hop.to), net: fmt(hop.net_ms) })}
                  {hop.at_ms != null && ` · ${t("sequence.at", { card: name(hop.to), ms: fmt(hop.at_ms) })}`}
                </li>
              ))}
            </ol>
            <p className="text-xs text-muted-foreground">{t("sequence.legend")}</p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

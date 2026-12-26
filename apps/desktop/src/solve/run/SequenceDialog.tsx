// F2 "Request sequence" (ADR 0028): for the design on screen and the run it would play (a
// problem's visible test or a Sandbox preset), each request type's path as a sequence diagram,
// with each hop's mean network latency and the time at the card it reaches. Rust replays the
// same run headless with hop recording on. Opened from the run controls and the lesson player;
// rendered once by the Shell.
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { Sparkles } from "lucide-react";
import type { SequenceHop, SequenceSource } from "@/bindings";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { contentLang, pick } from "@/lib/lang";
import { queryKeys } from "@/lib/queries";
import { describeError } from "@/lib/errors";
import { formatMs } from "@/lib/format";
import { cn } from "@/lib/utils";
import { sceneName } from "@/solve/registry";
import { layoutSequence } from "@/solve/run/sequenceLayout";
import { SequencePicture, type SeqCard } from "@/solve/run/SequencePicture";

/** A9.3: the cards an Explain step points at, for one request type: its hops are marked. */
export type SequenceMark = { typeId: string; nodes: string[] };
type SequenceState = {
  request: SequenceSource | null;
  /** The request type shown (null: the first). */
  typeId: string | null;
  mark: SequenceMark | null;
};
export const useSequence = create<SequenceState>(() => ({ request: null, typeId: null, mark: null }));
export const openSequence = (request: SequenceSource, typeId: string | null = null, mark: SequenceMark | null = null) =>
  useSequence.setState({ request, typeId, mark });
const closeSequence = () => useSequence.setState({ request: null, typeId: null, mark: null });
/** Update the mark while the dialog is open (an Explain step changed). */
export const markSequence = (mark: SequenceMark | null) => useSequence.setState({ mark });

/** A hop an Explain step points at: it reaches one of the step's cards, from another when the step names several. */
export const hopMarked = (hop: SequenceHop, nodes: readonly string[]) => nodes.includes(hop.to) && (nodes.length < 2 || nodes.includes(hop.from));

/** A stable key for a source (the design's content, not its identity). */
const sourceKey = (s: SequenceSource) => JSON.stringify(s);

export function SequenceDialog() {
  const { t, i18n } = useTranslation();
  const request = useSequence((s) => s.request);
  const [at, setAt] = useState<SequenceHop | null>(null);
  const typeId = useSequence((s) => s.typeId);
  const mark = useSequence((s) => s.mark);
  const setTypeId = (id: string) => useSequence.setState({ typeId: id });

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
  const marked = useMemo(() => (current && mark && mark.typeId === current.id ? mark.nodes : null), [current, mark]);
  const fmt = (ms: number) => formatMs(i18n.language, ms);
  const name = (id: string) => cards.get(id)?.name ?? id;
  const lang = contentLang(i18n.language);
  const typeName = (id: string) => {
    if (request?.type === "sandbox") return t(id === "write" ? "sequence.sandboxWrite" : "sequence.sandboxRead");
    // A lesson's traffic names its requests in English, in one word.
    if (request?.type === "lesson") return id;
    const rt = brief.data?.request_types.find((x) => x.id === id);
    return (rt && pick(lang, rt.name ?? "", rt.name_es ?? "", rt.name_pt)) || id;
  };
  const runName = !request
    ? ""
    : request.type === "sandbox"
      ? t(`run.presets.${request.preset}`)
      : request.type === "lesson"
        ? t("lesson.traffic")
      : (() => {
          const test = brief.data?.tests.find((x) => x.id === request.test_id);
          return test ? pick(lang, test.name, test.name_es, test.name_pt) : request.test_id;
        })();

  return (
    <Dialog open={!!request} onOpenChange={(open) => !open && closeSequence()}>
      <DialogContent className="flex max-h-[88vh] flex-col sm:max-w-5xl" data-testid="sequence-dialog">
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
        {current && current.hops.length > 0 && layout && (
          <>
            <SequencePicture layout={layout} cards={cards} fmt={fmt} marked={marked ? (hop) => hopMarked(hop, marked) : undefined} at={at} onAt={setAt} />
            <ol className="max-h-44 min-h-16 shrink-0 space-y-0.5 overflow-auto text-sm" aria-label={t("sequence.steps", { type: typeName(current.id) })} data-testid="sequence-steps">
              {current.hops.map((hop, i) => {
                const on = marked !== null && hopMarked(hop, marked);
                return (
                  <li key={i} className={cn("flex gap-2.5 rounded-lg px-2 py-1", on && "bg-accent font-semibold", hop === at && "bg-accent")} onPointerEnter={() => setAt(hop)} onPointerLeave={() => setAt(null)} data-ai-mark={on || undefined}>
                    <span aria-hidden className="w-5 shrink-0 text-right font-mono text-muted-foreground">{i + 1}</span>
                    <span>
                      {on && (
                        <span className="mr-1 inline-flex items-center gap-0.5">
                          <Sparkles aria-hidden className="size-3" style={{ color: "var(--stage-accent)" }} />
                          {t("sequence.explainStep")}
                        </span>
                      )}
                      {t(hop.is_async ? "sequence.hopAsync" : "sequence.hop", { from: name(hop.from), to: name(hop.to), net: fmt(hop.net_ms) })}
                      {hop.at_ms != null && ` · ${t("sequence.at", { card: name(hop.to), ms: fmt(hop.at_ms) })}`}
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className="text-xs text-muted-foreground">{t("sequence.legend")}{current.hops.some((h) => h.is_async) && ` ${t("sequence.legendAsync")}`}</p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

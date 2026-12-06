// A9.3 "Explain my design": how requests move through the design, step by step. It works from the
// design alone, and uses the last run's numbers when there is one. Stepping through a walkthrough
// marks that step's cards on the canvas and, in the sequence view of the same request type, the
// matching hops. Nothing is sent until the user presses Explain and then Send in the preview.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Gauge, ListOrdered, Loader2, Sparkles, Telescope, X } from "lucide-react";
import type { AiOutcome, AiRequest, ExplainOut, SequenceSource, Walkthrough } from "@/bindings";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { contentLang, pick } from "@/lib/lang";
import { queryKeys, useAiConfig } from "@/lib/queries";
import { uiLang } from "@/ai/lang";
import { useAiFocus } from "@/ai/focus";
import { matchRequestType, type TypeCandidate } from "@/ai/explainMatch";
import { AiError, AiFooter, AiMarkdown, AiSetupNotice, NodeChips } from "@/ai/parts";
import { PreviewDialog } from "@/ai/PreviewDialog";
import { sandboxRunSummary } from "@/ai/sandboxRun";
import { aiReady, useAiRequest } from "@/ai/useAiRequest";
import { useRun } from "@/solve/run/runStore";
import { markSequence, openSequence } from "@/solve/run/SequenceDialog";
import { docJson, toDesign, useEditor } from "@/solve/store";

/** The sequence view's request types, to match walkthroughs to (D11). */
function useTypeCandidates(problemId: string | null): { candidates: TypeCandidate[]; name: (id: string) => string | null } {
  const { t, i18n } = useTranslation();
  const brief = useQuery({ queryKey: queryKeys.brief(problemId ?? ""), queryFn: () => api.problemBrief(problemId!), enabled: !!problemId });
  return useMemo(() => {
    if (!problemId) {
      const read = t("sequence.sandboxRead");
      const write = t("sequence.sandboxWrite");
      return {
        candidates: [
          { id: "read", names: [read, "reads"] },
          { id: "write", names: [write, "writes"] },
        ],
        name: (id) => (id === "read" ? read : id === "write" ? write : null),
      };
    }
    const lang = contentLang(i18n.language);
    const types = brief.data?.request_types ?? [];
    return {
      candidates: types.map((rt) => ({ id: rt.id, names: [rt.name, rt.name_es, rt.name_pt].filter((x): x is string => !!x) })),
      name: (id) => {
        const rt = types.find((x) => x.id === id);
        return rt ? pick(lang, rt.name ?? "", rt.name_es ?? "", rt.name_pt) || null : null;
      },
    };
  }, [problemId, brief.data, t, i18n.language]);
}

/** What the sequence view would replay now: the problem's chosen test, or the Sandbox preset. */
function sequenceSource(problemId: string | null): SequenceSource | null {
  const { preset, problemTest } = useRun.getState();
  const design = toDesign(useEditor.getState());
  if (!problemId) return { type: "sandbox", design, preset };
  return problemTest?.problem_id === problemId ? { type: "test", design, problem_id: problemId, test_id: problemTest.test_id } : null;
}

function WalkthroughCard({
  walk,
  index,
  step,
  typeId,
  typeName,
  stale,
  onStep,
  onSequence,
}: {
  walk: Walkthrough;
  index: number;
  step: number;
  typeId: string | null;
  typeName: string;
  stale: boolean;
  onStep: (w: number, s: number) => void;
  onSequence: ((w: number) => void) | null;
}) {
  const { t } = useTranslation();
  const total = walk.steps.length;
  const current = walk.steps[step];
  return (
    <li className="space-y-2 rounded-md border p-2.5" data-testid="ai-walkthrough" data-type={typeId ?? undefined}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
          <ListOrdered aria-hidden className="size-4" />
          {typeName}
        </span>
        <span className="text-xs text-muted-foreground" aria-live="polite" data-testid="ai-step-of">
          {t("ai.explain.stepOf", { n: step + 1, total })}
        </span>
      </div>
      {current && (
        <div className="space-y-1.5" data-testid="ai-step">
          <AiMarkdown className="text-sm">{current.text}</AiMarkdown>
          {!stale && <NodeChips ids={current.nodes ?? []} />}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="ghost" size="icon" className="size-7" aria-label={t("ai.explain.prev")} disabled={step === 0 || stale} onClick={() => onStep(index, step - 1)}>
          <ChevronLeft aria-hidden className="size-4" />
        </Button>
        {walk.steps.map((_, i) => (
          <button
            key={i}
            type="button"
            aria-label={t("ai.explain.dot", { n: i + 1 })}
            aria-current={i === step ? "step" : undefined}
            disabled={stale}
            onClick={() => onStep(index, i)}
            className={`size-2.5 rounded-full border border-ol ${i === step ? "bg-foreground" : "bg-transparent"} disabled:opacity-50`}
          />
        ))}
        <Button variant="ghost" size="icon" className="size-7" aria-label={t("ai.explain.next")} disabled={step >= total - 1 || stale} onClick={() => onStep(index, step + 1)}>
          <ChevronRight aria-hidden className="size-4" />
        </Button>
        {onSequence && !stale && (
          <Button variant="link" size="sm" className="ml-auto h-7 px-1 text-xs" onClick={() => onSequence(index)}>
            {t("ai.explain.inSequence")}
          </Button>
        )}
      </div>
    </li>
  );
}

function ExplainView({ out, problemId, stale }: { out: ExplainOut; problemId: string | null; stale: boolean }) {
  const { t } = useTranslation();
  const { candidates, name } = useTypeCandidates(problemId);
  const [steps, setSteps] = useState<number[]>(() => out.walkthroughs.map(() => 0));
  useEffect(() => setSteps(out.walkthroughs.map(() => 0)), [out]);
  const typeIds = useMemo(() => out.walkthroughs.map((w) => matchRequestType(w.request_type, candidates)), [out, candidates]);

  const select = (w: number, s: number) => {
    const walk = out.walkthroughs[w];
    const step = walk?.steps[s];
    if (!walk || !step) return;
    setSteps((prev) => prev.map((x, i) => (i === w ? s : x)));
    const nodes = step.nodes ?? [];
    useAiFocus.getState().focusNodes(nodes);
    const typeId = typeIds[w];
    markSequence(typeId ? { typeId, nodes } : null);
  };
  const toSequence = (w: number) => {
    const typeId = typeIds[w];
    const source = sequenceSource(problemId);
    const nodes = out.walkthroughs[w]?.steps[steps[w] ?? 0]?.nodes ?? [];
    if (!typeId || !source) return;
    useAiFocus.getState().focusNodes(nodes);
    openSequence(source, typeId, { typeId, nodes });
  };
  const lookAt = (out.look_at ?? []).slice(0, 3);

  return (
    <div className="space-y-4" data-testid="ai-explain-result">
      {stale && (
        <p className="rounded-md bg-muted p-2 text-sm" data-testid="ai-stale">
          {t("ai.explain.stale")}
        </p>
      )}
      <AiMarkdown className="text-sm">{out.overview}</AiMarkdown>
      {out.walkthroughs.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">{t("ai.explain.walkthroughs")}</h4>
          <ul className="space-y-2">
            {out.walkthroughs.map((walk, i) => {
              const typeId = typeIds[i] ?? null;
              return (
                <WalkthroughCard
                  key={`${i}-${walk.request_type}`}
                  walk={walk}
                  index={i}
                  step={steps[i] ?? 0}
                  typeId={typeId}
                  typeName={(typeId && name(typeId)) || walk.request_type}
                  stale={stale}
                  onStep={select}
                  onSequence={typeId && sequenceSource(problemId) ? toSequence : null}
                />
              );
            })}
          </ul>
        </section>
      )}
      <section className="space-y-1.5" data-testid="ai-peak">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-semibold">{t("ai.explain.peak")}</h4>
          <span className="inline-flex items-center gap-1 rounded-full border border-line px-2 text-xs text-muted-foreground" data-testid="ai-peak-source">
            {out.peak.estimated ? <Telescope aria-hidden className="size-3" /> : <Gauge aria-hidden className="size-3" />}
            {out.peak.estimated ? t("ai.explain.estimated") : t("ai.explain.fromRun")}
          </span>
        </div>
        <AiMarkdown className="text-sm">{out.peak.text}</AiMarkdown>
      </section>
      {lookAt.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">{t("ai.explain.lookAt")}</h4>
          <ul className="space-y-2">
            {lookAt.map((l, i) => (
              <li key={i} className="space-y-1.5 rounded-md border p-2.5" data-testid="ai-look-at">
                <AiMarkdown className="text-sm">{l.text}</AiMarkdown>
                {!stale && <NodeChips ids={l.nodes ?? []} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function ExplainPanel({ problemId }: { problemId: string | null }) {
  const { t, i18n } = useTranslation();
  const config = useAiConfig();
  const ready = aiReady(config.data);
  const doc = useEditor((s) => s.doc);
  const docKey = useMemo(() => docJson(doc), [doc]);
  const build = useCallback(
    (): AiRequest => ({
      feature: "explain",
      problem_id: problemId,
      design: toDesign(useEditor.getState()),
      submission_id: null,
      // Works without a run; with one, its numbers go along.
      sandbox_run: sandboxRunSummary(),
      lang: uiLang(i18n.language),
    }),
    [problemId, i18n.language],
  );
  const req = useAiRequest(build);
  const { state, show, sentFor } = req;

  // A stored explanation of this very design opens without a request.
  useEffect(() => {
    if (!ready) return;
    let live = true;
    const key = docJson(useEditor.getState().doc);
    api
      .aiLatest("explain", problemId, toDesign(useEditor.getState()))
      .then((o: AiOutcome | null) => {
        if (live && o && o.output.feature === "explain") {
          sentFor.current = key;
          show(o);
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // Once per opening (and when AI becomes ready).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, problemId]);

  // Closing the panel or Escape clears the marks on the canvas and in the sequence view.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      useAiFocus.getState().clear();
      markSequence(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      useAiFocus.getState().clear();
      markSequence(null);
    };
  }, []);

  if (config.isPending) return null;
  return (
    <section className="space-y-3 rounded-md border p-3" data-testid="ai-explain" aria-labelledby="ai-explain-h">
      <h3 id="ai-explain-h" className="flex items-center gap-2 font-semibold">
        <Sparkles aria-hidden className="size-4" />
        {t("ai.explain.title")}
        <span className="rounded-full border border-line px-2 text-xs font-normal text-muted-foreground">{t("ai.explain.label")}</span>
      </h3>
      {!ready ? (
        <AiSetupNotice />
      ) : (
        <>
          {state.kind === "idle" && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">{t("ai.explain.intro")}</p>
              <Button size="sm" className="gap-2" onClick={() => void req.start(false, docKey)} data-testid="ai-explain-start">
                <Sparkles aria-hidden className="size-4" />
                {t("ai.explain.start")}
              </Button>
            </div>
          )}
          {(state.kind === "preparing" || state.kind === "loading") && (
            <div className="flex items-center gap-2 text-sm" aria-live="polite" data-testid="ai-loading">
              <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
              {state.kind === "loading" ? t("ai.explain.loading") : t("ai.review.preparing")}
              {state.kind === "loading" && (
                <Button variant="ghost" size="sm" className="gap-1" onClick={req.cancel}>
                  <X aria-hidden className="size-4" />
                  {t("common.cancel")}
                </Button>
              )}
            </div>
          )}
          {state.kind === "error" && <AiError code={state.code} message={state.message} onRetry={() => void req.start(true, docKey)} />}
          {state.kind === "done" && state.outcome.output.feature === "explain" && (
            <>
              <ExplainView out={state.outcome.output.output} problemId={problemId} stale={sentFor.current !== null && sentFor.current !== docKey} />
              <AiFooter outcome={state.outcome} againLabel={t("ai.explain.again")} onAgain={() => void req.start(true, docKey)} />
            </>
          )}
          <PreviewDialog preview={state.kind === "preview" ? state.preview : null} onSend={(skip) => void req.confirm(skip)} onCancel={req.reset} />
        </>
      )}
    </section>
  );
}

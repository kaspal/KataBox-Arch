// A9.2 "Review my design": an AI opinion on the design, kept apart from the judge's score. It
// never changes a score. Nothing is sent until the user presses Review and then Send in the
// preview. A stored review for the same design opens without a request.
import { useCallback, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { BookOpen, CircleAlert, CircleDot, Loader2, OctagonAlert, RefreshCw, Sparkles, X } from "lucide-react";
import type { AiOutcome, AiRequest, Issue, ReviewOut, Severity } from "@/bindings";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useAiConfig } from "@/lib/queries";
import { uiLang } from "@/ai/lang";
import { useAiFocus } from "@/ai/focus";
import { FollowupThread } from "@/ai/FollowupThread";
import { AiError, AiMarkdown, AiSetupNotice, NodeChips, RubricBars } from "@/ai/parts";
import { PreviewDialog } from "@/ai/PreviewDialog";
import { sandboxRunSummary } from "@/ai/sandboxRun";
import { aiReady, useAiRequest } from "@/ai/useAiRequest";
import { docJson, toDesign, useEditor } from "@/solve/store";

const SEVERITY: Record<Severity, { icon: typeof CircleAlert; rank: number }> = {
  high: { icon: OctagonAlert, rank: 0 },
  medium: { icon: CircleAlert, rank: 1 },
  low: { icon: CircleDot, rank: 2 },
};

function IssueItem({ issue }: { issue: Issue }) {
  const { t } = useTranslation();
  const { icon: Icon } = SEVERITY[issue.severity];
  const g = issue.guide;
  return (
    <li className="space-y-1.5 rounded-md border p-2.5" data-testid="ai-issue" data-severity={issue.severity}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-semibold">
          <Icon aria-hidden className="size-3.5" />
          {t(`ai.severity.${issue.severity}`)}
        </span>
        <span className="rounded-full border border-line px-2 text-xs">{t(`ai.category.${issue.category}`)}</span>
        <span className="text-sm font-semibold">{issue.title}</span>
      </div>
      <AiMarkdown className="text-sm">{issue.detail}</AiMarkdown>
      <NodeChips ids={issue.nodes ?? []} />
      {g && (
        <Link
          to="/guide/$kind"
          params={{ kind: g.kind as never }}
          hash={g.pitfall != null ? `pitfall-${g.pitfall}` : undefined}
          className="inline-flex items-center gap-1 text-xs text-primary underline underline-offset-2"
        >
          <BookOpen aria-hidden className="size-3.5" />
          {g.pitfall != null ? t("ai.guidePitfall", { n: g.pitfall + 1 }) : t("ai.guideEntry")}
        </Link>
      )}
    </li>
  );
}

function ReviewView({ review, outcome, stale, build }: { review: ReviewOut; outcome: AiOutcome; stale: boolean; build: () => AiRequest | null }) {
  const { t } = useTranslation();
  const issues = [...(review.issues ?? [])].sort((a, b) => SEVERITY[a.severity].rank - SEVERITY[b.severity].rank);
  return (
    <div className="space-y-4" data-testid="ai-review-result">
      {stale && (
        <p className="rounded-md bg-muted p-2 text-sm" data-testid="ai-stale">
          {t("ai.review.stale")}
        </p>
      )}
      <AiMarkdown className="text-sm">{review.summary}</AiMarkdown>
      {(review.strengths ?? []).length > 0 && (
        <section className="space-y-1">
          <h4 className="text-sm font-semibold">{t("ai.review.strengths")}</h4>
          <ul className="list-disc space-y-0.5 pl-5 text-sm">
            {review.strengths!.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
      )}
      {issues.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">{t("ai.review.issues")}</h4>
          <ul className="space-y-2">
            {issues.map((issue, i) => (
              <IssueItem key={i} issue={issue} />
            ))}
          </ul>
        </section>
      )}
      <RubricBars rubric={review.rubric} />
      {(review.tradeoffs ?? []).length > 0 && (
        <section className="space-y-1">
          <h4 className="text-sm font-semibold">{t("ai.review.tradeoffs")}</h4>
          <ul className="list-disc space-y-0.5 pl-5 text-sm">
            {review.tradeoffs!.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
      )}
      <section className="space-y-2">
        <h4 className="text-sm font-semibold">{t("ai.review.followups")}</h4>
        <ul className="space-y-2">
          {review.followups.map((q, i) => (
            <FollowupThread key={`${outcome.response_id}-${outcome.created_at}-${i}`} responseId={outcome.response_id} question={i} text={q} build={build} disabled={stale} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function Footer({ outcome, onAgain }: { outcome: AiOutcome; onAgain: () => void }) {
  const { t, i18n } = useTranslation();
  const n = new Intl.NumberFormat(i18n.language);
  const usd = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 4 });
  return (
    <footer className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs text-muted-foreground" data-testid="ai-footer">
      <span>
        <strong className="font-semibold text-foreground">{t("ai.review.notScore")}</strong>{" "}
        {t("ai.review.usage", { model: outcome.model, input: n.format(outcome.input_tokens), output: n.format(outcome.output_tokens) })}
        {outcome.cost_usd !== null && ` · ${usd.format(outcome.cost_usd)}`}
        {outcome.cached && ` · ${t("ai.review.cached")}`}
      </span>
      <Button variant="outline" size="sm" className="gap-1.5" onClick={onAgain}>
        <RefreshCw aria-hidden className="size-3.5" />
        {t("ai.review.again")}
      </Button>
    </footer>
  );
}

export function ReviewPanel({ problemId, submissionId, sandbox }: { problemId: string | null; submissionId: number | null; sandbox: boolean }) {
  const { t, i18n } = useTranslation();
  const config = useAiConfig();
  const ready = aiReady(config.data);
  const doc = useEditor((s) => s.doc);
  const docKey = useMemo(() => docJson(doc), [doc]);
  const build = useCallback(
    (): AiRequest => ({
      feature: "review",
      problem_id: problemId,
      design: toDesign(useEditor.getState()),
      submission_id: submissionId,
      sandbox_run: sandbox ? sandboxRunSummary() : null,
      lang: uiLang(i18n.language),
    }),
    [problemId, submissionId, sandbox, i18n.language],
  );
  const req = useAiRequest(build);
  const { state, show, sentFor } = req;

  // A stored review of this very design opens without a request.
  useEffect(() => {
    if (!ready) return;
    let live = true;
    const key = docJson(useEditor.getState().doc);
    api
      .aiLatest("review", problemId, toDesign(useEditor.getState()))
      .then((o) => {
        if (live && o && o.output.feature === "review") {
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

  // Closing the panel or Escape clears the AI marks on the canvas.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && useAiFocus.getState().clear();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      useAiFocus.getState().clear();
    };
  }, []);

  if (config.isPending) return null;
  return (
    <section className="space-y-3 rounded-md border p-3" data-testid="ai-review" aria-labelledby="ai-review-h">
      <h3 id="ai-review-h" className="flex items-center gap-2 font-semibold">
        <Sparkles aria-hidden className="size-4" />
        {t("ai.review.title")}
        <span className="rounded-full border border-line px-2 text-xs font-normal text-muted-foreground">{t("ai.review.opinion")}</span>
      </h3>
      {!ready ? (
        <AiSetupNotice />
      ) : (
        <>
          {state.kind === "idle" && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">{t("ai.review.intro")}</p>
              <Button size="sm" className="gap-2" onClick={() => void req.start(false, docKey)} data-testid="ai-review-start">
                <Sparkles aria-hidden className="size-4" />
                {t("ai.review.start")}
              </Button>
            </div>
          )}
          {(state.kind === "preparing" || state.kind === "loading") && (
            <div className="flex items-center gap-2 text-sm" aria-live="polite" data-testid="ai-loading">
              <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
              {state.kind === "loading" ? t("ai.review.loading") : t("ai.review.preparing")}
              {state.kind === "loading" && (
                <Button variant="ghost" size="sm" className="gap-1" onClick={req.cancel}>
                  <X aria-hidden className="size-4" />
                  {t("common.cancel")}
                </Button>
              )}
            </div>
          )}
          {state.kind === "error" && <AiError code={state.code} message={state.message} onRetry={() => void req.start(true, docKey)} />}
          {state.kind === "done" && state.outcome.output.feature === "review" && (
            <>
              <ReviewView review={state.outcome.output.output} outcome={state.outcome} stale={sentFor.current !== null && sentFor.current !== docKey} build={build} />
              <Footer outcome={state.outcome} onAgain={() => void req.start(true, docKey)} />
            </>
          )}
          <PreviewDialog preview={state.kind === "preview" ? state.preview : null} onSend={(skip) => void req.confirm(skip)} onCancel={req.reset} />
        </>
      )}
    </section>
  );
}

// A9.2: the toolbar's "Review my design". In the Sandbox it reviews the last run's numbers; on a
// problem, the latest submission's results. With AI off it opens the setup notice.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAiConfig, useSubmissions } from "@/lib/queries";
import { AiDock } from "@/ai/AiDock";
import { ReviewPanel } from "@/ai/ReviewPanel";
import { useHasRunData } from "@/ai/sandboxRun";
import { aiReady } from "@/ai/useAiRequest";
import { useProblemMode } from "@/solve/problem/context";

function ProblemSubmission({ id, children }: { id: string; children: (submissionId: number | null) => React.ReactNode }) {
  const subs = useSubmissions(id);
  const latest = subs.data?.reduce<number | null>((best, s) => (best === null || s.id > best ? s.id : best), null) ?? null;
  return <>{children(latest)}</>;
}

function ReviewButton({ ready, blockedTip, onOpen }: { ready: boolean; blockedTip: string | null; onOpen: () => void }) {
  const { t } = useTranslation();
  const blocked = ready && blockedTip !== null;
  const button = (
    <Button variant="secondary" title={t("sandbox.aiReview")} onClick={onOpen} disabled={blocked} tabIndex={blocked ? -1 : undefined} data-testid="ai-review-button">
      <Sparkles aria-hidden className="size-4" />
      <span className="sr-only min-[1640px]:not-sr-only">{t("sandbox.aiReview")}</span>
    </Button>
  );
  if (!blocked) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-flex rounded-md" aria-label={`${t("sandbox.aiReview")}: ${blockedTip}`}>
          {button}
        </span>
      </TooltipTrigger>
      <TooltipContent>{blockedTip}</TooltipContent>
    </Tooltip>
  );
}

export function AiReviewButton() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ready = aiReady(useAiConfig().data);
  const problem = useProblemMode();
  const hasRun = useHasRunData();
  const sheet = (submissionId: number | null) => (
    <AiDock
      open={open}
      onOpenChange={setOpen}
      title={t("ai.review.title")}
      description={problem ? t("ai.review.aboutSubmission") : t("ai.review.aboutRun")}
      testId="ai-review-sheet"
    >
      <ReviewPanel problemId={problem?.id ?? null} submissionId={submissionId} sandbox={!problem} />
    </AiDock>
  );
  if (problem) {
    return (
      <ProblemSubmission id={problem.id}>
        {(sub) => (
          <>
            <ReviewButton ready={ready} blockedTip={sub === null ? t("ai.review.submitFirst") : null} onOpen={() => setOpen(true)} />
            {sheet(sub)}
          </>
        )}
      </ProblemSubmission>
    );
  }
  return (
    <>
      <ReviewButton ready={ready} blockedTip={hasRun ? null : t("ai.review.runFirst")} onOpen={() => setOpen(true)} />
      {sheet(null)}
    </>
  );
}

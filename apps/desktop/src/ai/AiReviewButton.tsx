// A9.2: the toolbar's "Review my design". In the Sandbox it reviews the last run's numbers; on a
// problem, the latest submission's results. With AI off it opens the setup notice.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAiConfig, useSubmissions } from "@/lib/queries";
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
    <Button variant="outline" size="sm" className="gap-2" onClick={onOpen} disabled={blocked} tabIndex={blocked ? -1 : undefined} data-testid="ai-review-button">
      <Sparkles aria-hidden className="size-4" />
      {t("sandbox.aiReview")}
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
    // Docked on the right and non-modal, so the cards an answer points at stay in view: clicks on
    // the canvas keep it open; Escape or the close button shut it.
    <Dialog open={open} onOpenChange={setOpen} modal={false}>
      <DialogContent
        overlay={false}
        onInteractOutside={(e) => e.preventDefault()}
        className="top-20 right-4 left-auto max-h-[calc(100vh-6rem)] w-[min(36rem,calc(100vw-2rem))] translate-x-0 translate-y-0 overflow-y-auto data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 sm:max-w-none"
        data-testid="ai-review-sheet"
      >
        <DialogHeader>
          <DialogTitle>{t("ai.review.title")}</DialogTitle>
          <DialogDescription>{problem ? t("ai.review.aboutSubmission") : t("ai.review.aboutRun")}</DialogDescription>
        </DialogHeader>
        {open && <ReviewPanel problemId={problem?.id ?? null} submissionId={submissionId} sandbox={!problem} />}
      </DialogContent>
    </Dialog>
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

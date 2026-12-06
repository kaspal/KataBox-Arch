// A9.3: the toolbar's "Explain", next to "Review my design", in the Sandbox and on a problem. It
// needs no run: without one, "at peak" is the model's estimate. With AI off it opens the setup
// notice.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AiDock } from "@/ai/AiDock";
import { ExplainPanel } from "@/ai/ExplainPanel";
import { useHasRunData } from "@/ai/sandboxRun";
import { useProblemMode } from "@/solve/problem/context";

export function AiExplainButton() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const problem = useProblemMode();
  const hasRun = useHasRunData();
  return (
    <>
      <Button variant="ghost" size="sm" className="gap-2" onClick={() => setOpen(true)} title={t("ai.explain.title")} data-testid="ai-explain-button">
        <Route aria-hidden className="size-4" />
        <span className="sr-only min-[1600px]:not-sr-only">{t("ai.explain.button")}</span>
      </Button>
      <AiDock open={open} onOpenChange={setOpen} title={t("ai.explain.title")} description={hasRun ? t("ai.explain.aboutRun") : t("ai.explain.aboutDesign")} testId="ai-explain-sheet">
        <ExplainPanel problemId={problem?.id ?? null} />
      </AiDock>
    </>
  );
}

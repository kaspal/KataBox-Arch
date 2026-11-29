// I1: the lesson check. Two questions after a lesson's last step, in a dialog; a missed one
// joins the spaced review queue like any Guide or pattern question (ADR 0010, ADR 0013).
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { QuizQuestionCard } from "@/practice/QuizBlock";
import { useQuiz } from "@/lib/queries";

export function LessonCheck({ id, highlight }: { id: string; highlight: boolean }) {
  const { t } = useTranslation();
  const quiz = useQuiz(`sample:${id}`);
  const [open, setOpen] = useState(false);
  if (!quiz.data || quiz.data.length === 0) return null;
  return (
    <>
      <Button variant={highlight ? "default" : "outline"} size="sm" className="gap-1.5" onClick={() => setOpen(true)} data-testid="lesson-check-open">
        <ListChecks aria-hidden className="size-4" />
        {t("samples.check")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto" data-testid="lesson-check">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">{t("samples.checkTitle")}</DialogTitle>
            <DialogDescription>{t("samples.checkIntro")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {quiz.data.map((item, i) => (
              <QuizQuestionCard key={item.id} item={item} number={i + 1} />
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

// I3: the interview banner on the problem's page while an interview of that problem is in
// its design step: the clock, and "Finish and score" (the design is judged in Rust).
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-router";
import { Mic } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { toDesign, useEditor } from "@/solve/store";
import { useInterview } from "./interviewStore";
import { useInterviewClock } from "./InterviewPage";
import { clock } from "./interviewStore";

export function InterviewBar({ problemId }: { problemId: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const active = useInterview((s) => s.problemId === problemId && s.phase === "design");
  const left = useInterviewClock();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!active) return null;
  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      const rubric = await api.interviewDebrief(problemId, toDesign(useEditor.getState()), useInterview.getState().asked);
      useInterview.getState().finish(rubric, Date.now());
      void navigate({ to: "/interview/$id", params: { id: problemId } });
    } catch (e) {
      setError(describeError(i18n, e).summary);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="panel mx-6 mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm" role="region" aria-label={t("interview.title")} data-testid="interview-bar">
      <Mic aria-hidden className="size-4 text-primary" />
      <span className="font-semibold">{t("interview.title")}</span>
      <span className={left < 0 ? "font-mono text-destructive" : "font-mono"} role="timer" aria-label={left < 0 ? t("interview.overTime", { time: clock(-left) }) : t("interview.timeLeft", { time: clock(left) })}>
        {clock(left)}
      </span>
      <span className="text-muted-foreground">{t("interview.designHint")}</span>
      {error && (
        <span role="alert" className="text-destructive">
          {error}
        </span>
      )}
      <Button size="sm" className="ml-auto" disabled={busy} onClick={() => void finish()} data-testid="interview-finish">
        {busy ? t("interview.scoring") : t("interview.finish")}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => useInterview.getState().quit()}>
        {t("interview.quit")}
      </Button>
    </div>
  );
}

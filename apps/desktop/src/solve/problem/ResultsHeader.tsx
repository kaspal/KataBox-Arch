// The top bar while results are on screen: how it went, and the two ways on.
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Pencil } from "lucide-react";
import { useAiInterview } from "@/interview/aiInterview";
import { useInterview } from "@/interview/interviewStore";
import { Button } from "@/components/ui/button";
import { contentLang, pick } from "@/lib/lang";
import { useProgress } from "@/lib/queries";
import { useProblemMode, type Results } from "@/solve/problem/context";
import { RunAnnouncer } from "@/solve/run/RunControls";

export function ResultsHeader({ results }: { results: Results }) {
  const { t, i18n } = useTranslation();
  const mode = useProblemMode(), progress = useProgress();
  const interviewing = useInterview((s) => s.problemId) === mode?.id || useAiInterview((s) => s.problemId) === mode?.id;
  const { tests, verdict } = results.result.judgement, passed = tests.filter((x) => x.verdict === "accepted").length, solved = verdict === "accepted";
  const next = progress.data?.recommended, offer = solved && !interviewing && next && next !== mode?.id;
  const s = mode?.brief.summary;
  return (
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-4">
      <RunAnnouncer />
      <div className="min-w-[220px] flex-1">
        <p className="truncate text-[13px] text-muted-foreground">{s && pick(contentLang(i18n.language), s.title_en, s.title_es, s.title_pt)}</p>
        <h1 className="text-xl leading-tight" data-testid="results-heading">
          {solved ? t("results.head.all") : tests.length ? t("results.head.some", { passed, total: tests.length }) : t("results.head.invalid")}
        </h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={offer ? "secondary" : "default"} size="lg" onClick={results.close}>
          <Pencil aria-hidden className="size-4" />
          {t("results.back")}
        </Button>
        {offer && (
          <Button asChild size="lg">
            <Link to="/problems/$id" params={{ id: next }}>
              {t("results.next")}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </Button>
        )}
      </div>
    </header>
  );
}

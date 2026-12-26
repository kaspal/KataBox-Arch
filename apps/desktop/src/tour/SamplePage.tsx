// /samples/$id: one sample in the walkthrough player. "Try it yourself" copies the step's
// design (new ids, no problem) into the Sandbox.
import { contentLang, pick } from "@/lib/lang";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { PlayCircle } from "lucide-react";
import type { Design } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { queryKeys, useSample } from "@/lib/queries";
import { useEditor } from "@/solve/store";
import { forkDesign } from "@/tour/fork";
import { LessonCheck } from "@/tour/LessonCheck";
import { Player } from "@/tour/Player";

export function SamplePage() {
  const { id } = useParams({ from: "/samples/$id" });
  // One player per lesson: moving from one lesson to another (a path, the Samples list, a
  // link) starts the new one at its first step instead of keeping the old step index.
  return <Lesson key={id} id={id} />;
}

function Lesson({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const sample = useSample(id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [ended, setEnded] = useState(false);

  if (sample.error) {
    return (
      <Page title={t("nav.samples")}>
        <EmptyState icon={PlayCircle} title={t("samples.unavailable")} body={describeError(i18n, sample.error).summary} />
      </Page>
    );
  }
  if (!sample.data) {
    return <Skeleton className="m-4 h-[calc(100%-2rem)]" />;
  }
  const def = sample.data.def;
  const title = pick(contentLang(i18n.language), def.title, def.title_es, def.title_pt);
  const tryIt = (d: Design) => {
    useEditor.getState().load(forkDesign(d, t("samples.copyName", { title })), null);
    void navigate({ to: "/sandbox" });
  };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Player
        story={{ title, problemId: def.problem ?? null, steps: def.steps, snapshots: sample.data.snapshots }}
        onTry={tryIt}
        onLastStep={() => {
          // Played to the end: the lesson counts as done (learning paths, progress), and the
          // lesson check is offered.
          setEnded(true);
          void api.setSamplePlayed(id).then(() => {
            void qc.invalidateQueries({ queryKey: queryKeys.paths });
            void qc.invalidateQueries({ queryKey: queryKeys.watched });
          });
        }}
        header={
          <>
            <div className="min-w-0">
              <Link to="/samples" className="text-[13px] font-semibold text-primary hover:underline">
                {t("nav.samples")}
              </Link>
              <h1 className="truncate text-xl font-[750]">{title}</h1>
            </div>
            <LessonCheck id={id} highlight={ended} />
          </>
        }
      />
    </div>
  );
}

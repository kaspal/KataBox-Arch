// /samples/$id: one sample in the walkthrough player. "Try it yourself" copies the step's
// design (new ids, no problem) into the Sandbox.
import { contentLang, pick } from "@/lib/lang";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { ChevronLeft, PlayCircle } from "lucide-react";
import type { Design } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { queryKeys, useRegistry, useSample } from "@/lib/queries";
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
  const registry = useRegistry();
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
  if (!sample.data || !registry.data) {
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
        registry={registry.data}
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
            <Link to="/samples" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
              <ChevronLeft aria-hidden className="size-4" />
              {t("nav.samples")}
            </Link>
            <span aria-hidden className="text-muted-foreground">
              /
            </span>
            <h1 className="truncate font-display text-2xl font-semibold">{title}</h1>
            <span className="ml-2">
              <LessonCheck id={id} highlight={ended} />
            </span>
          </>
        }
      />
    </div>
  );
}

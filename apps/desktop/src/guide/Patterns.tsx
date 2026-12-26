// /patterns and /patterns/$id: the pattern library. Each pattern has a Guide-style page and a
// template; "Insert into the Sandbox" adds the template to the design being edited, centred
// in the view with fresh ids, as one undo step.
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { Check, Circle, Layers, Plus } from "lucide-react";
import type { PatternPage as PatternPageData } from "@/bindings";
import { useReportError } from "@/app/dialogs";
import { Markdown } from "@/components/Markdown";
import { EmptyState, Page } from "@/components/Page";
import { PartLink } from "@/components/PartLink";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewSwitch } from "@/components/ViewSwitch";
import type { ViewName } from "@/flow/flow";
import { Legend, travelsIn } from "@/flow/Legend";
import { Card, Reasons } from "@/guide/GuideEntryPage";
import { RelatedInKatabox } from "@/guide/RelatedInKatabox";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { usePattern, usePatterns, useProblems } from "@/lib/queries";
import { DifficultyBadge, useLocalized } from "@/pages/Problems";
import { QuizBlock } from "@/practice/QuizBlock";
import { PrintMenu } from "@/print/PrintMenu";
import { requestAdd } from "@/solve/bridge";
import { DesignFlow } from "@/solve/DesignFlow";
import { DesignPicture } from "@/solve/DesignPicture";
import { diagramOf } from "@/solve/diagram";
import { forkDesign } from "@/tour/fork";
import { useState } from "react";

export function PatternsIndex() {
  const { t, i18n } = useTranslation();
  const patterns = usePatterns();
  const es = i18n.language.startsWith("es");
  if (patterns.error) {
    return (
      <Page title={t("patterns.title")}>
        <EmptyState icon={Layers} title={t("patterns.unavailable")} body={describeError(i18n, patterns.error).summary} />
      </Page>
    );
  }
  if (!patterns.data) {
    return (
      <Page title={t("patterns.title")}>
        <Skeleton className="h-80 w-full" />
      </Page>
    );
  }
  const read = patterns.data.filter((p) => p.read).length;
  return (
    <Page crumbs={[{ to: "/guide", label: t("guide.title") }]} title={t("patterns.title")} intro={<span data-testid="patterns-progress">{t("patterns.subtitle", { read, total: patterns.data.length })}</span>}>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] gap-4">
        {patterns.data.map((p) => (
          <li key={p.id} data-live>
            <Link to="/patterns/$id" params={{ id: p.id }} className="panel flex h-full flex-col overflow-hidden hover:bg-control" data-testid="pattern-card">
              <DesignPicture design={p.template} className="h-44 bg-canvas" />
              <div className="space-y-1 px-5 pt-3.5 pb-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-bold">{es ? p.title_es : p.title}</h2>
                  {p.read && (
                    <span className="flex items-center gap-1 text-xs text-green">
                      <Check aria-hidden className="size-3.5" />
                      {t("guide.read")}
                    </span>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">{es ? p.one_liner_es : p.one_liner}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}

function Pattern({ page }: { page: PatternPageData }) {
  const [view, setView] = useState<ViewName>("iso");
  const { t, i18n } = useTranslation();
  const loc = useLocalized();
  const report = useReportError();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const problems = useProblems();
  const e = page.entry;
  const es = i18n.language.startsWith("es");
  const L = <T,>(en: T, esv: T) => (es ? esv : en);
  const title = L(e.title, e.title_es);

  const insert = () => {
    requestAdd({ pattern: forkDesign(page.template, title) });
    void navigate({ to: "/sandbox" });
  };
  const toggleRead = async () => {
    try {
      await api.setPatternRead(e.id, !page.read);
      await qc.invalidateQueries({ queryKey: ["patterns"] });
    } catch (err) {
      report(err);
    }
  };

  return (
    <Page
      testId="pattern"
      crumbs={[{ to: "/guide", label: t("guide.title") }, { to: "/patterns", label: t("patterns.title") }]}
      title={title}
      intro={L(e.one_liner, e.one_liner_es)}
      actions={
        <>
          <PrintMenu what={`pattern:${e.id}`} name={title} />
          <Button variant="secondary" className="gap-2" onClick={() => void toggleRead()} aria-pressed={page.read}>
            {page.read ? <Check aria-hidden className="size-4" /> : <Circle aria-hidden className="size-4" />}
            {page.read ? t("guide.markedRead") : t("guide.markRead")}
          </Button>
          <Button size="lg" className="gap-2" onClick={insert}>
            <Plus aria-hidden className="size-4" />
            {t("patterns.insert")}
          </Button>
        </>
      }
    >
      <section className="panel relative h-[26rem] min-[2200px]:h-[36rem] overflow-hidden bg-canvas" aria-label={t("patterns.template")}>
        <DesignFlow design={page.template} label={t("patterns.template")} view={view} zoom pad={[40, 40, 60, 40]} className="absolute inset-0" testId="pattern-picture" />
        <ViewSwitch view={view} onChange={setView} className="absolute top-5 right-5 z-10" />
        <Legend show={travelsIn(diagramOf(t, page.template))} className="pointer-events-none absolute right-5 bottom-5 z-10" />
      </section>
      <p className="text-sm text-muted-foreground">{t("patterns.templateHint")}</p>
      <div className="grid gap-5 md:grid-cols-3">
        <Card title={t("guide.useWhen")} tone="good">
          <Reasons items={L(e.use_when, e.use_when_es)} good />
        </Card>
        <Card title={t("guide.gains")} tone="good">
          <Reasons items={L(e.gains, e.gains_es)} good />
        </Card>
        <Card title={t("guide.costs")} tone="bad">
          <Reasons items={L(e.costs, e.costs_es)} good={false} />
        </Card>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_23rem] min-[2200px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_30rem]">
        <div className="space-y-5">
          <Card title={t("patterns.problem")}>
            <p className="text-[15px] leading-relaxed">{L(e.problem, e.problem_es)}</p>
          </Card>
          <Card title={t("patterns.howItWorks")}>
            <Markdown>{L(page.md_en, page.md_es)}</Markdown>
          </Card>
        </div>
        <div className="xl:max-[2199px]:col-start-1">
          <QuizBlock page={`pattern:${e.id}`} />
        </div>
        <aside className="space-y-5 xl:col-start-2 xl:row-span-2 xl:row-start-1 min-[2200px]:col-start-3 min-[2200px]:row-span-1">
          <section className="panel space-y-3 px-[26px] py-[22px]" data-testid="pattern-sim">
            <h2 className="text-[17px] font-bold">{t("guide.inSimulator")}</h2>
            <p className="text-sm">{L(e.in_simulator, e.in_simulator_es)}</p>
          </section>
          <Card title={t("patterns.builtFrom")}>
            <ul className="flex flex-wrap gap-2">
              {e.kinds.map((k) => (
                <li key={k}>
                  <PartLink kind={k} />
                </li>
              ))}
            </ul>
          </Card>
          {(e.practice ?? []).length > 0 && (
            <Card title={t("guide.practice")}>
              <ul className="divide-y">
                {(e.practice ?? []).map((pid) => {
                  const s = problems.data?.find((x) => x.id === pid);
                  return (
                    <li key={pid}>
                      <Link to="/problems/$id" params={{ id: pid }} className="flex items-center justify-between gap-2 py-2 text-sm font-semibold hover:underline">
                        {s ? loc.title(s) : pid}
                        {s && <DifficultyBadge d={s.difficulty} />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
          <RelatedInKatabox target={`pattern:${e.id}`} />
        </aside>
      </div>
    </Page>
  );
}

export function PatternPage() {
  const { t, i18n } = useTranslation();
  const { id } = useParams({ from: "/patterns/$id" });
  const page = usePattern(id);
  if (page.error) {
    return (
      <Page title={t("patterns.title")}>
        <EmptyState icon={Layers} title={t("patterns.unavailable")} body={describeError(i18n, page.error).summary} />
      </Page>
    );
  }
  if (!page.data) return <Skeleton className="m-8 h-96" />;
  return <Pattern key={id} page={page.data} />;
}

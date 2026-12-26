// /learn/$id: one lesson. The living picture shows the state of the step; the panel beside it has
// the lesson, its cheat sheet and its quiz. A question in a step must be answered to go on: a
// wrong answer is explained, and going back never asks again.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, GraduationCap, LayoutGrid, Play } from "lucide-react";
import type { LearnMark, Lesson, LessonIndex } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Diagram } from "@/flow";
import { describeError } from "@/lib/errors";
import { useGuidePage, useLesson, useLessonIndex, useProblems } from "@/lib/queries";
import { Choices } from "@/lessons/Choices";
import { markKey, placeOf, useLessonText, useMarker, useMarks } from "@/lessons/learning";
import { Bars, PanelBody, SplitPage, STAGE } from "@/lessons/Panel";
import { QuizRun } from "@/lessons/QuizRun";
import { Related, Rows, useRows, type Row } from "@/lessons/Related";
import { useOpenInSandbox } from "@/lessons/sandbox";
import { sceneDiagrams } from "@/lessons/scene";
import { busyWith, SceneStage } from "@/lessons/SceneStage";
import { useLocalized } from "@/pages/Problems";

export function LessonPage() {
  const { id } = useParams({ from: "/learn/$id" });
  const { t, i18n } = useTranslation();
  const lesson = useLesson(id), index = useLessonIndex(), marks = useMarks(), error = lesson.error ?? index.error;
  if (error)
    return (
      <Page title={t("nav.learn")}>
        <EmptyState icon={GraduationCap} title={t("lesson.unavailable")} body={describeError(i18n, error).summary} />
      </Page>
    );
  if (!lesson.data || !index.data || !marks) return <Skeleton className="m-4 h-[calc(100%-2rem)]" />;
  return <Reader key={id} lesson={lesson.data} index={index.data} mark={marks.get(markKey("lesson", id)) ?? null} />;
}

const TABS = ["lesson", "sheet", "quiz"] as const;
type Tab = (typeof TABS)[number];

function Reader({ lesson, index, mark }: { lesson: Lesson; index: LessonIndex; mark: LearnMark | null }) {
  const { t } = useTranslation();
  const { lang, say } = useLessonText(), save = useMarker(), navigate = useNavigate(), last = lesson.steps.length - 1;
  // A finished lesson opened again starts at its beginning; any other goes on where it was.
  const [step, setStep] = useState(() => (mark?.done_at && mark.step >= last ? 0 : Math.min(mark?.step ?? 0, last)));
  const [passed] = useState(() => (mark?.done_at ? last + 1 : (mark?.reached ?? 0)));
  const [picks, setPicks] = useState<Readonly<Record<number, number>>>({});
  const [tab, setTab] = useState<Tab>("lesson");
  const states = useMemo(() => sceneDiagrams(`lesson:${lesson.id}`, lesson.scene, lang, t), [lesson, lang, t]);
  const s = lesson.steps[step]!, asking = !!s.predict && step >= passed && picks[step] === undefined;
  const state = tab !== "lesson" ? lesson.sheet.scene : asking ? (s.ask ?? lesson.steps[step - 1]?.scene ?? s.scene) : s.scene;
  const diagram = states.get(state)!, place = placeOf(index, lesson.id);

  const complete = step === last && !asking;
  useEffect(() => save("lesson", lesson.id, step, complete), [save, lesson.id, step, complete]);

  const go = useCallback((to: number) => setStep(Math.max(0, Math.min(last, to))), [last]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (busyWith(e)) return;
      if (e.key === "Escape") void navigate({ to: "/learn" });
      else if (tab !== "lesson") return;
      else if (e.key === "ArrowRight" && !asking) go(step + 1);
      else if (e.key === "ArrowLeft") go(step - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, step, asking, tab, navigate]);

  return (
    <SplitPage
      testId="lesson"
      label={say(lesson.title)}
      stage={<SceneStage className={STAGE} diagram={diagram} label={tab === "lesson" ? say(s.title) : say(lesson.title)} cards={tab === "lesson" && !asking ? s.metrics : []} />}
    >
      <header className="shrink-0 px-6 pt-4 min-[1200px]:px-8 min-[1200px]:pt-5">
        <div className="flex items-center justify-between gap-3 text-[13px]">
          <span className="min-w-0 leading-snug text-balance text-muted-foreground">{place && t("lesson.place", { module: say(place.module.title), n: place.n + 1, total: place.module.lessons.length })}</span>
          <Link to="/learn" hash="learn-lessons" className="flex h-9 shrink-0 items-center font-semibold text-primary hover:underline">
            {t("lesson.all")}
          </Link>
        </div>
        <h1 className="mb-3 text-[22px] leading-tight font-[750] min-[1200px]:text-[26px]">{say(lesson.title)}</h1>
      </header>
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="min-h-0 flex-1 gap-0">
        <div className="shrink-0 px-6 min-[1200px]:px-8">
          <TabsList className="w-full" aria-label={t("lesson.tabs")}>
            {TABS.map((x) => (
              <TabsTrigger key={x} value={x} className="px-2">
                {t(`lesson.tab.${x}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="lesson" className="flex min-h-0 flex-col">
          <Step
            lesson={lesson}
            step={step}
            asking={asking}
            picked={picks[step] ?? null}
            diagram={diagram}
            onPick={(i) => setPicks((p) => ({ ...p, [step]: i }))}
            onBack={() => go(step - 1)}
            onNext={() => (step < last ? go(step + 1) : setTab("quiz"))}
          />
        </TabsContent>
        <TabsContent value="sheet" className="flex min-h-0 flex-col">
          <Sheet
            lesson={lesson}
            onStep={(i) => {
              go(i);
              setTab("lesson");
            }}
          />
        </TabsContent>
        <TabsContent value="quiz" className="flex min-h-0 flex-col">
          <Quiz lesson={lesson} next={place?.next ?? null} onEnd={(right) => save("lesson", lesson.id, step, complete, right)} />
        </TabsContent>
      </Tabs>
    </SplitPage>
  );
}

function Step({ lesson, step, asking, picked, diagram, onPick, onBack, onNext }: { lesson: Lesson; step: number; asking: boolean; picked: number | null; diagram: Diagram; onPick: (i: number) => void; onBack: () => void; onNext: () => void }) {
  const { t } = useTranslation();
  const { say } = useLessonText(), s = lesson.steps[step]!, next = lesson.steps[step + 1], right = s.predict && picked === s.predict.answer;
  // In a low window the explanation may be under the fold: it comes into view with the answer.
  const showAfter = useCallback(
    (el: HTMLElement | null) => {
      if (el && picked !== null) el.scrollIntoView?.({ block: "nearest" });
    },
    [picked],
  );
  return (
    <PanelBody
      scrollKey={s.id}
      foot={
        <>
          <Button variant="secondary" className="size-14 rounded-[17px]" disabled={step === 0} onClick={onBack} aria-label={t("lesson.back")} title={t("lesson.back")}>
            <ArrowLeft aria-hidden className="size-5" />
          </Button>
          <Button className="h-14 min-w-0 flex-1 rounded-[17px] text-base" disabled={asking} onClick={onNext} data-testid="lesson-next">
            <span className="line-clamp-2 min-w-0 text-balance whitespace-normal leading-tight">{asking ? t("lesson.pickFirst") : next ? t("lesson.next", { what: say(next.short) }) : t("lesson.toQuiz")}</span>
            {!asking && <ChevronRight aria-hidden />}
          </Button>
        </>
      }
    >
      <div className="pt-5">
        <Bars total={lesson.steps.length} done={step + (asking ? 0 : 1)} />
        <p className="mt-4 mb-1.5 text-[13px] text-muted-foreground" data-testid="step-counter">
          {t("player.stepOf", { n: step + 1, total: lesson.steps.length })}
        </p>
        <div aria-live="polite" data-testid="step-text">
          <h2 className="mb-2.5 text-[21px] leading-[1.22] font-[750] min-[1200px]:text-[23px]">{say(s.title)}</h2>
          <p className="text-base leading-[1.55] min-[1200px]:text-[16.5px]">{say(s.body)}</p>
        </div>
        {s.predict && (
          <div className="mt-4">
            <Choices options={s.predict.options.map(say)} answer={s.predict.answer} picked={picked} open={asking} onPick={onPick} />
            <div aria-live="polite">
              {!asking && (
                <p ref={showAfter} className="mt-2.5 rounded-[15px] bg-control px-[18px] py-3.5 text-[15px] leading-normal [.hc_&]:border" data-testid="step-after">
                  {picked !== null && <b className={right ? "text-green" : "text-terracotta-ink"}>{t(right ? "quiz.correct" : "quiz.incorrect")} </b>}
                  {say(s.predict.after)}
                </p>
              )}
            </div>
          </div>
        )}
        {s.tip && !asking && <p className="mt-4 rounded-[15px] bg-control px-[18px] py-3.5 text-[14.5px] leading-normal text-muted-foreground [.hc_&]:border">{say(s.tip)}</p>}
        {s.run && !asking && <OpenInSandbox designs={lesson.designs} run={s.run} page={lesson.id} picture={diagram} name={say(lesson.title)} />}
      </div>
    </PanelBody>
  );
}

/** For a step that rests on a measured design: open that design. */
export function OpenInSandbox({ designs = [], run, page, picture, name }: { designs?: Lesson["designs"]; run: string; page: string; picture: Diagram; name: string }) {
  const { t } = useTranslation();
  const open = useOpenInSandbox(), m = designs.find((d) => d.id === run);
  if (!m) return null;
  return (
    <div className="mt-4 space-y-1.5">
      <Button variant="secondary" size="sm" onClick={() => open(m, picture, t("samples.copyName", { title: name }), `${page}/${run}`)} data-testid="open-in-sandbox">
        <LayoutGrid aria-hidden />
        {t("lesson.sandbox")}
      </Button>
      <p className="text-[12.5px] leading-snug text-muted-foreground">{t("lesson.sandboxNote")}</p>
    </div>
  );
}

function Sheet({ lesson, onStep }: { lesson: Lesson; onStep: (i: number) => void }) {
  const { t } = useTranslation();
  const { say } = useLessonText(), s = lesson.sheet;
  const Go = ({ id }: { id: string }) => {
    const i = lesson.steps.findIndex((x) => x.id === id);
    return (
      <button type="button" onClick={() => onStep(i)} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-0.5 text-[12.5px] font-semibold text-primary hover:underline" aria-label={t("player.goTo", { n: i + 1, title: say(lesson.steps[i]!.title) })}>
        <Play aria-hidden className="size-3" />
        {t("lesson.sheet.step", { n: i + 1 })}
      </button>
    );
  };
  const box = "rounded-2xl bg-control px-4 py-3.5 [.hc_&]:border";
  const list = (title: string, items: readonly { en: string; es: string }[], look: string, ink: string) => (
    <section className={`${box} ${look}`}>
      <h2 className={`mb-1.5 text-sm font-bold ${ink}`}>{title}</h2>
      <ul className="list-disc space-y-1 pl-4 text-[14.5px] leading-snug">
        {items.map((x) => (
          <li key={x.en}>{say(x)}</li>
        ))}
      </ul>
    </section>
  );
  return (
    <PanelBody scrollKey="sheet">
      <div className="grid gap-3.5 pt-5" data-testid="cheat-sheet">
        <p className="text-lg leading-[1.35] font-bold">
          {say(s.idea)} <Go id={s.idea_step} />
        </p>
        {s.numbers.length > 0 && (
          <section className={box}>
            <h2 className="mb-1.5 text-sm font-bold">{t("lesson.sheet.numbers")}</h2>
            <dl className="grid gap-1.5 text-[14.5px]">
              {s.numbers.map((n) => (
                <div key={n.label.en} className="flex items-baseline justify-between gap-3">
                  <dt>{say(n.label)}</dt>
                  <dd className="text-right font-mono font-semibold">{say(n.value)}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        {list(s.good_title ? say(s.good_title) : t("lesson.sheet.good"), s.good, "bg-green/10", "text-green")}
        {list(s.bad_title ? say(s.bad_title) : t("lesson.sheet.bad"), s.bad, "bg-terracotta/10", "text-terracotta-ink")}
        <section className={box}>
          <h2 className="mb-1.5 text-sm font-bold">{t("lesson.sheet.watch")}</h2>
          <ul className="space-y-2 text-[14.5px] leading-snug">
            {s.watch.map((w) => (
              <li key={w.t.en}>
                {say(w.t)} <Go id={w.step} />
              </li>
            ))}
          </ul>
        </section>
        <Related links={lesson.links} target={`lesson:${lesson.id}`} />
      </div>
    </PanelBody>
  );
}

function Quiz({ lesson, next, onEnd }: { lesson: Lesson; next: LessonIndex["lessons"][number] | null; onEnd: (right: number) => void }) {
  const [round, setRound] = useState(0);
  return (
    <QuizRun key={round} page={`lesson:${lesson.id}`} questions={lesson.quiz} onEnd={onEnd} again={() => setRound(round + 1)}>
      <WhatNext lesson={lesson} next={next} />
    </QuizRun>
  );
}

/** After the last question: the next lesson, a practice that fits, and a problem that uses it. */
function WhatNext({ lesson, next }: { lesson: Lesson; next: LessonIndex["lessons"][number] | null }) {
  const { t } = useTranslation();
  const { say } = useLessonText(), loc = useLocalized(), rows = useRows(), marks = useMarks();
  const page = useGuidePage(lesson.links.parts[0] ?? "client").data, problems = useProblems().data;
  const practice = lesson.links.practice.find((id) => !marks?.get(markKey("task", id))?.done_at) ?? lesson.links.practice[0];
  const some = (page?.entry.practice ?? []).flatMap((id) => problems?.filter((p) => p.id === id) ?? []), problem = some.find((p) => p.status !== "solved") ?? some[0];
  const list: Row[] = [
    ...(next ? [{ key: "next", what: t("lesson.nextLesson"), title: say(next.title), to: "/learn/$id" as const, params: { id: next.id } }] : []),
    ...rows({ practice: practice ? [practice] : [] }),
    ...(lesson.links.parts.length && problem ? [{ key: "problem", what: t("lesson.problem"), title: loc.title(problem), to: "/problems/$id" as const, params: { id: problem.id } }] : []),
  ];
  return (
    <section aria-labelledby="what-next" className="space-y-3">
      <h2 id="what-next" className="font-bold">
        {t("lesson.whatNext")}
      </h2>
      <Rows rows={list} testId="what-next" />
    </section>
  );
}

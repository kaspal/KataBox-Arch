// /practice/$id: one task. An incident to fix, a weak point to find, a design to finish, or the
// questions about a module. Every answer plays what it does, the wrong ones too, with its own
// numbers and one sentence why.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { Check, ChevronRight, MousePointerClick, RotateCcw, Shapes, X } from "lucide-react";
import type { LearnMark, LessonIndex, Task, TaskKind, TaskVerdict } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { baseOf, SLOT } from "@/flow";
import { PartPicture } from "@/flow/PartPicture";
import { useNumberKeys } from "@/lessons/Choices";
import { markKey, useLessonText, useMarker, useMarks } from "@/lessons/learning";
import { OpenInSandbox } from "@/lessons/OpenInSandbox";
import { PanelBody, SplitPage, STAGE } from "@/lessons/Panel";
import { QuizRun } from "@/lessons/QuizRun";
import { Rows, useRows, type Row } from "@/lessons/Related";
import { sceneDiagrams } from "@/lessons/scene";
import { spokenName } from "@/lessons/sceneWords";
import { busyWith } from "@/lessons/keys";
import { SceneStage, type StageMark } from "@/lessons/SceneStage";
import { describeError } from "@/lib/errors";
import { useFlaws, useLesson, useLessonIndex, useLessonTask, useOutages } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { kindName } from "@/solve/registry";

export function TaskPage() {
  const { id } = useParams({ from: "/practice/$id" });
  const { t, i18n } = useTranslation();
  const task = useLessonTask(id), index = useLessonIndex(), marks = useMarks(), error = task.error ?? index.error;
  if (error)
    return (
      <Page title={t("practice.title")}>
        <EmptyState icon={Shapes} title={t("practice.unavailable")} body={describeError(i18n, error).summary} />
      </Page>
    );
  if (!task.data || !index.data || !marks) return <Skeleton className="m-4 h-[calc(100%-2rem)]" />;
  const props = { task: task.data, index: index.data, marks };
  return task.data.kind === "check" ? <QuickCheck key={id} {...props} /> : <Choose key={id} {...props} />;
}

type Props = { task: Task; index: LessonIndex; marks: ReadonlyMap<string, LearnMark> };
const done = (marks: Props["marks"], id: string) => !!marks.get(markKey("task", id))?.done_at;

/** The next one of the same kind that is still to do, looking on from this one. */
export function nextTask(index: LessonIndex, marks: Props["marks"], kind: TaskKind, id: string) {
  const list = index.tasks.filter((x) => x.kind === kind), at = list.findIndex((x) => x.id === id);
  return [...list.slice(at + 1), ...list.slice(0, Math.max(0, at))].find((x) => !done(marks, x.id)) ?? null;
}

function useEscape(kind: TaskKind) {
  const navigate = useNavigate();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busyWith(e)) void navigate({ to: "/practice", search: { kind } });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, kind]);
}

function Head({ task, index, solved, chip }: { task: Task; index: LessonIndex; solved: boolean; chip: string | null }) {
  const { t } = useTranslation();
  const { say } = useLessonText(), list = index.tasks.filter((x) => x.kind === task.kind);
  return (
    <header className="shrink-0 px-6 pt-4 min-[1200px]:px-8 min-[1200px]:pt-5">
      <div className="flex min-h-9 items-center justify-between gap-3 text-[13px]">
        <span className="leading-snug text-muted-foreground">
          <Link to="/practice" search={{ kind: task.kind }} className="font-semibold text-primary hover:underline">
            {t(`lesson.kind.${task.kind}`)}
          </Link>
          ,{" "}
          <span className="whitespace-nowrap">{t("practice.place", { n: list.findIndex((x) => x.id === task.id) + 1, total: list.length })}</span>
        </span>
        {chip && (
          <span className={cn("shrink-0 rounded-lg px-2.5 py-1 text-[13px] font-bold [.hc_&]:border", solved ? "bg-green/15 text-green" : "bg-destructive/15 text-destructive")} data-testid="task-state">
            {chip}
          </span>
        )}
      </div>
      <h1 className="mt-0.5 mb-3 text-[22px] leading-tight font-[750] min-[1200px]:text-[26px]">{say(task.title)}</h1>
    </header>
  );
}

function Onward({ task, index, marks }: Props) {
  const { t } = useTranslation();
  const next = nextTask(index, marks, task.kind, task.id);
  return (
    <Button size="lg" className="h-14 flex-1 text-base" asChild>
      {next ? (
        <Link to="/practice/$id" params={{ id: next.id }} data-testid="task-next">
          {t(`practice.next.${task.kind}`)}
          <ChevronRight aria-hidden />
        </Link>
      ) : (
        <Link to="/practice" search={{ kind: task.kind }} data-testid="task-next">
          {t("practice.allDone")}
        </Link>
      )}
    </Button>
  );
}

const VERDICT: Record<TaskVerdict, string> = { fixed: "text-green", helps: "text-terracotta-ink", costs: "text-terracotta-ink", same: "text-terracotta-ink", worse: "text-destructive" };

function Choose({ task, index, marks }: Props) {
  const { t } = useTranslation();
  const { lang, say } = useLessonText(), save = useMarker(), rows = useRows(), flaws = useFlaws().data, outages = useOutages().data;
  const weak = task.kind === "weak", drawn = task.kind === "finish";
  const options = task.options ?? [];
  const [stage, setStage] = useState<"look" | "found" | "choose">(weak ? "look" : "choose");
  const [missed, setMissed] = useState<readonly string[]>([]), [pick, setPick] = useState<number | null>(null), [tried, setTried] = useState<ReadonlySet<number>>(new Set());
  const states = useMemo(() => sceneDiagrams(`task:${task.id}`, task.scene!, lang, t), [task, lang, t]);
  const option = pick === null ? null : options[pick]!, solved = [...tried].some((k) => options[k]!.verdict === "fixed"), fixed = option?.verdict === "fixed";
  const moment = option ?? (weak && stage !== "look" ? task.found! : task.ask!), diagram = states.get(moment.scene)!;
  useEscape(task.kind);

  const choose = (k: number) => {
    setPick(k);
    setTried((s) => new Set(s).add(k));
    if (options[k]!.verdict === "fixed") save("task", task.id, 0, true);
  };
  const point = (part: string) => {
    if (part === task.part) setStage("found");
    else setMissed((l) => [...l.filter((x) => x !== part), part]);
  };
  useNumberKeys(stage === "choose", options.length, choose);

  // What was just answered comes into view, in a low window too.
  const answer = useRef<HTMLDivElement>(null), last = missed.at(-1);
  useEffect(() => {
    if (pick !== null || last || stage === "found") answer.current?.scrollIntoView?.({ block: "nearest" });
  }, [pick, last, stage]);

  const at = stage === "look" ? states.get(task.ask!.scene)!.parts.filter((p) => baseOf(p.kind) !== SLOT) : [];
  const partMarks = useMemo((): Record<string, StageMark> | undefined => (stage === "choose" ? undefined : { ...Object.fromEntries(missed.map((p) => [p, "wrong" as const])), ...(stage === "found" ? { [task.part!]: "right" as const } : {}) }), [stage, missed, task.part]);
  const label = option ? `${say(task.title)}. ${option.text ? say(option.text) : kindName(t, option.part!)}` : say(task.title);

  // Where a solved one leads: the whole outage, the same one on the canvas, the lesson behind it.
  const links: Row[] = [
    ...(task.kind === "fix" && outages?.some((o) => o.id === task.id)
      ? [
          { key: "replay", what: t("practice.replay"), title: t("practice.replayOpen"), to: "/replays/$id", params: { id: task.id } } as Row,
          { key: "drill", what: t("practice.canvas"), title: t("practice.fixYourself"), to: "/problems/$id", params: { id: `outage--${task.id}` } } as Row,
        ]
      : []),
    ...(weak && flaws?.some((f) => f.id === task.id) ? [{ key: "drill", what: t("practice.canvas"), title: t("practice.fixYourself"), to: "/problems/$id", params: { id: `flaw--${task.id}` } } as Row] : []),
    ...rows({ lessons: task.links.lessons.slice(0, 1), blueprints: task.links.blueprints.slice(0, 1) }),
  ];

  const foot = solved ? (
    <Onward task={task} index={index} marks={marks} />
  ) : stage === "found" ? (
    <Button size="lg" className="h-14 flex-1 text-base" onClick={() => setStage("choose")} data-testid="task-mend">
      {t("practice.mend")}
      <ChevronRight aria-hidden />
    </Button>
  ) : pick !== null ? (
    <Button size="lg" className="h-14 flex-1 text-base" onClick={() => setPick(null)} data-testid="task-again">
      <RotateCcw aria-hidden />
      {t(drawn ? "practice.tryPart" : "practice.try")}
    </Button>
  ) : (
    <Button variant="secondary" size="lg" className="h-14 flex-1 text-base" asChild>
      <Link to="/practice" search={{ kind: task.kind }}>
        {t("practice.later")}
      </Link>
    </Button>
  );

  return (
    <SplitPage testId="task" label={say(task.title)} stage={<SceneStage className={STAGE} diagram={diagram} label={label} cards={moment.metrics} onPick={stage === "look" ? point : undefined} marks={partMarks} />}>
      <Head task={task} index={index} solved={fixed} chip={t(`practice.state.${task.kind as "fix"}.${fixed ? "done" : "open"}`)} />
      <PanelBody scrollKey={stage === "choose" ? "choose" : "look"} foot={foot}>
        <p className="text-base leading-[1.55] min-[1200px]:text-[16.5px]" data-testid="task-ask">
          {say(weak && stage === "choose" ? task.found!.body : task.ask!.body)}
        </p>
        {weak && stage === "choose" && <h2 className="mt-5 text-base font-bold">{t("practice.mend")}</h2>}
        {stage !== "choose" && (
          <>
            <p className="mt-5 mb-2.5 flex items-center gap-2 text-[14.5px] font-semibold">
              <MousePointerClick aria-hidden className="size-[18px] shrink-0 text-muted-foreground" />
              {t("practice.point")}
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("lesson.pickPart")} data-testid="part-names">
              {(stage === "look" ? at : states.get(task.found!.scene)!.parts).map((p) => {
                const mark = partMarks?.[p.id];
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={stage !== "look" || !!mark}
                    onClick={() => point(p.id)}
                    className={cn("flex min-h-10 items-center gap-2 rounded-xl border border-card-line bg-control px-3.5 py-1.5 text-left text-sm font-semibold enabled:hover:bg-control-hover", mark === "right" ? "border-green bg-green/10" : mark === "wrong" ? "border-terracotta bg-terracotta/10 text-muted-foreground" : stage === "found" && "text-muted-foreground")}
                  >
                    {mark === "right" && <Check aria-label={t("lesson.words.right")} className="size-4 text-green" />}
                    {mark === "wrong" && <X aria-label={t("lesson.words.wrong")} className="size-4 text-terracotta-ink" />}
                    {spokenName(p, t)}
                  </button>
                );
              })}
            </div>
          </>
        )}
        {stage === "choose" && (
          <div className={cn("mt-5 grid gap-2.5", drawn && (options.length === 4 ? "grid-cols-2" : "grid-cols-3"))} data-testid="task-options">
            {options.map((o, k) => {
              const on = k === pick, was = tried.has(k), right = was && o.verdict === "fixed", name = o.text ? say(o.text) : kindName(t, o.part!);
              const icon = right ? <Check aria-label={t("lesson.words.right")} className="size-5 shrink-0 text-green" /> : was ? <X aria-label={t("practice.triedIt")} className="size-5 shrink-0 text-terracotta-ink" /> : null;
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  onClick={() => choose(k)}
                  className={cn(
                    "relative flex min-h-[52px] items-center gap-3 rounded-[15px] border border-card-line bg-control px-4 py-2.5 text-left text-[15px] leading-snug font-semibold hover:bg-control-hover",
                    drawn && "flex-col justify-start gap-1 px-1.5 pt-3 pb-3 text-center text-sm",
                    on && (right ? "border-green bg-green/10 hover:bg-green/15" : "border-terracotta bg-terracotta/10 hover:bg-terracotta/15"),
                  )}
                >
                  {drawn && o.part && <PartPicture kind={o.part} w={78} h={64} />}
                  {!drawn && !was && (
                    <kbd aria-hidden className="grid size-5 shrink-0 place-items-center rounded-md border border-line font-mono text-[11px] text-muted-foreground">
                      {k + 1}
                    </kbd>
                  )}
                  {!drawn && icon}
                  <span>{name}</span>
                  {drawn && icon && <span className="absolute top-2 right-2">{icon}</span>}
                </button>
              );
            })}
          </div>
        )}
        <div role="status" ref={answer} className="scroll-mb-2">
          {stage === "look" && last && (
            <p className="mt-3 rounded-[15px] bg-control px-[18px] py-3.5 text-[15px] leading-normal [.hc_&]:border" data-testid="task-answer">
              <b className="text-terracotta-ink">{t("practice.notHere")} </b>
              {say(task.wrong?.[last])}
            </p>
          )}
          {stage === "found" && (
            <p className="mt-3 rounded-[15px] bg-control px-[18px] py-3.5 text-[15px] leading-normal [.hc_&]:border" data-testid="task-answer">
              <b className="text-green">{t("practice.found")} </b>
              {say(task.found!.body)}
            </p>
          )}
          {option && (
            <p className="mt-3 rounded-[15px] bg-control px-[18px] py-3.5 text-[15px] leading-normal [.hc_&]:border" data-testid="task-answer">
              <b className={VERDICT[option.verdict]}>{t(option.verdict === "fixed" && drawn ? "practice.verdict.fits" : `practice.verdict.${option.verdict}`)} </b>
              {say(option.after)}
            </p>
          )}
        </div>
        {option?.run && <OpenInSandbox designs={task.designs} run={option.run} page={`task-${task.id}`} picture={diagram} name={say(task.title)} />}
        {solved && (
          <section aria-labelledby="task-next-title" className="mt-6 space-y-2.5">
            <h2 id="task-next-title" className="text-[15px] font-bold">
              {t("lesson.whatNext")}
            </h2>
            <Rows rows={links} testId="task-links" />
          </section>
        )}
      </PanelBody>
    </SplitPage>
  );
}

const shuffled = (n: number) => {
  const l = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1));
    [l[i], l[k]] = [l[k]!, l[i]!];
  }
  return l;
};

/** Eight questions about a module, in a new order each time, each over the picture of its lesson. */
function QuickCheck({ task, index, marks }: Props) {
  const { t } = useTranslation();
  const { lang, say } = useLessonText(), save = useMarker(), rows = useRows();
  const questions = task.questions ?? [];
  const [round, setRound] = useState(() => ({ n: 0, order: shuffled(questions.length) })), [at, setAt] = useState(0);
  const first = index.modules.find((m) => m.id === task.module)?.lessons[0] ?? "", about = questions[round.order[Math.min(at, round.order.length - 1)]!]?.lesson ?? first, lesson = useLesson(about).data;
  const diagram = useMemo(() => (lesson ? (sceneDiagrams(`lesson:${lesson.id}`, lesson.scene, lang, t).get(lesson.sheet.scene) ?? null) : null), [lesson, lang, t]);
  const [stood, setStood] = useState(diagram);
  useEffect(() => {
    if (diagram) setStood(diagram);
  }, [diagram]);
  useEscape("check");
  const picture = diagram ?? stood, best = marks.get(markKey("task", task.id))?.best ?? null;
  const again = useCallback(() => {
    setAt(0);
    setRound((r) => ({ n: r.n + 1, order: shuffled(questions.length) }));
  }, [questions.length]);
  return (
    <SplitPage testId="task" label={say(task.title)} stage={picture ? <SceneStage className={STAGE} diagram={picture} label={lesson ? say(lesson.title) : say(task.title)} /> : <Skeleton className={cn(STAGE, "rounded-none")} />}>
      <Head task={task} index={index} solved chip={best === null ? null : t("practice.best", { right: best, total: questions.length })} />
      <QuizRun
        key={round.n}
        page={`check:${task.id}`}
        questions={questions}
        order={round.order}
        onAt={setAt}
        onEnd={(right) => save("task", task.id, 0, true, right)}
        again={again}
        after={(q) => q.lesson && <Rows rows={rows({ lessons: [q.lesson] })} />}
        foot={<Onward task={task} index={index} marks={marks} />}
      />
    </SplitPage>
  );
}

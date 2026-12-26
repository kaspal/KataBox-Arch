// /guide/parts-at-work: how twelve parts behave, each in a small design that moves. The pictures
// take turns (or move while pointed at); a state that changes can also be chosen by hand.
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { Page } from "@/components/Page";
import { ViewSwitch } from "@/components/ViewSwitch";
import type { ViewName } from "@/flow/flow";
import { FlowView } from "@/flow/FlowView";
import { Legend } from "@/flow/Legend";
import { useReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { workDiagram, WORKS, type Work } from "@/guide/atWork";

const PAD = [34, 22, 18, 22] as const;
/** In a picture's turn: the next state after a moment, and again while it is pointed at. */
const FIRST_MS = 1500;
const EACH_MS = 3400;

function Card({ work, view }: { work: Work; view: ViewName }) {
  const { t } = useTranslation();
  const [at, setAt] = useState(0), [moving, setMoving] = useState(false), reduced = useReducedMotion();
  const n = work.states.length;
  useEffect(() => {
    if (!moving || n < 2 || reduced) return;
    const next = () => setAt((i) => (i + 1) % n);
    let again: ReturnType<typeof setInterval> | undefined;
    const first = setTimeout(() => {
      next();
      again = setInterval(next, EACH_MS);
    }, FIRST_MS);
    return () => {
      clearTimeout(first);
      clearInterval(again);
    };
  }, [moving, n, reduced]);
  const diagrams = useMemo(() => work.states.map((s) => workDiagram(s, (tag) => t(`atWork.tag.${tag}`))), [work, t]);
  const title = t(`atWork.${work.id}.title`), body = t(`atWork.${work.id}.body`);
  return (
    <li className="panel flex flex-col overflow-hidden" data-live data-testid="work-card">
      <FlowView diagram={diagrams[at]!} view={view} small names={false} grid={false} kmax={40} pad={PAD} ms={650} label={t("atWork.alt", { title, body })} className="h-[12.25rem] bg-canvas" onTurn={setMoving} />
      <div className="flex flex-1 flex-col gap-2 px-[18px] pt-3 pb-4">
        <div>
          <h2 className="text-[15.5px] font-bold">
            <Link to="/guide/$kind" params={{ kind: work.kind }} className="hover:underline">
              {title}
            </Link>
          </h2>
          <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{body}</p>
        </div>
        {n > 1 && (
          <div role="group" aria-label={t("guide.states")} className="mt-auto flex flex-wrap gap-1.5">
            {work.states.map((s, i) => (
              <button key={s.key} type="button" aria-pressed={i === at} onClick={() => setAt(i)} className={cn("rounded-lg px-2.5 py-1 text-xs font-semibold", i === at ? "bg-nav-on text-nav-on-ink" : "bg-control text-muted-foreground hover:text-foreground")} data-testid="work-state">
                {t(`atWork.state.${s.key}`)}
              </button>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

export function PartsAtWork() {
  const { t } = useTranslation();
  const [view, setView] = useState<ViewName>("iso");
  return (
    <Page
      crumbs={[{ to: "/guide", label: t("guide.title") }]}
      intro={t("atWork.intro")}
      title={t("atWork.title")}
      actions={
        <>
          <Legend show={["request", "answer", "failed", "message", "copy"]} className="mr-2" />
          <ViewSwitch view={view} onChange={setView} />
        </>
      }
    >
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(18.5rem,1fr))] gap-4" data-testid="parts-at-work">
        {WORKS.map((w) => (
          <Card key={w.id} work={w} view={view} />
        ))}
      </ul>
    </Page>
  );
}

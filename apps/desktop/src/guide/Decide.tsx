// /decide/$id: a "Which one do I need?" guide, one question at a time, ending at a Guide
// entry. /glossary: the terms the app uses, searchable.
import { useLocalized } from "@/pages/Problems";
import { useProblems } from "@/lib/queries";
import { contentLang, pick } from "@/lib/lang";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearch } from "@tanstack/react-router";
import { BookA, ChevronRight, RotateCcw, Search, Signpost } from "lucide-react";
import type { ComponentKind, DecideFlow, DecideOption, Protocol } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { describeError } from "@/lib/errors";
import { useDecideFlows, useGlossary, useRegistry } from "@/lib/queries";
import { PartPicture } from "@/flow/PartPicture";
import { UNIT } from "@/flow/camera";
import { FlowView } from "@/flow/FlowView";
import type { Diagram } from "@/flow/types";
import { wireKind } from "@/guide/atWork";
import { makeWiring } from "@/solve/wiring";
import { kindName } from "@/solve/registry";

function Flow({ flow }: { flow: DecideFlow }) {
  const { t, i18n } = useTranslation();
  const lang = contentLang(i18n.language);
  const L = (en: string, esv: string, pt?: string | null) => pick(lang, en, esv, pt);
  // The answers given so far (question id, option), in order.
  const [path, setPath] = useState<{ q: string; o: DecideOption }[]>([]);
  const last = path.at(-1)?.o;
  const current = last?.next ?? (last ? null : flow.start);
  const question = flow.questions.find((q) => q.id === current);
  const result = last?.result ?? null;
  // What the answers can lead to, each once.
  const ends = [...new Set(flow.questions.flatMap((q) => q.options.map((o) => o.result)).filter((k) => k != null))];
  return (
    <Page
      testId="decide"
      crumbs={[{ to: "/guide", label: t("guide.title") }]}
      title={L(flow.title, flow.title_es, flow.title_pt)}
      intro={L(flow.intro, flow.intro_es, flow.intro_pt)}
      actions={
        path.length > 0 && (
          <Button variant="secondary" className="gap-2" onClick={() => setPath([])}>
            <RotateCcw aria-hidden className="size-4" />
            {t("decide.restart")}
          </Button>
        )
      }
    >
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-4">
          {path.length > 0 && (
            <ol className="panel space-y-3 px-[26px] py-[22px] text-sm" aria-label={t("decide.answers")}>
              {path.map(({ q, o }, i) => {
                const qq = flow.questions.find((x) => x.id === q);
                return (
                  <li key={q} className="flex items-start justify-between gap-4">
                    <span>
                      <span className="block text-muted-foreground">{qq ? L(qq.text, qq.text_es, qq.text_pt) : q}</span>
                      <span className="font-semibold">{L(o.label, o.label_es, o.label_pt)}</span>
                    </span>
                    <Button variant="ghost" size="sm" onClick={() => setPath((p) => p.slice(0, i))}>
                      {t("decide.change")}
                    </Button>
                  </li>
                );
              })}
            </ol>
          )}
          {question && (
            <section className="panel space-y-4 px-[26px] py-[22px]" aria-labelledby="decide-q" data-testid="decide-question">
              <h2 id="decide-q" className="text-xl font-bold">
                {L(question.text, question.text_es, question.text_pt)}
              </h2>
              <div className="flex flex-col gap-2.5">
                {question.options.map((o) => (
                  <Button key={o.label} variant="secondary" size="lg" className="h-auto min-h-[52px] justify-between py-3 text-left whitespace-normal" onClick={() => setPath((p) => [...p, { q: question.id, o }])}>
                    {L(o.label, o.label_es, o.label_pt)}
                    <ChevronRight aria-hidden className="size-4 shrink-0" />
                  </Button>
                ))}
              </div>
            </section>
          )}
        </div>
        {result && last ? (
          <section className="panel overflow-hidden" aria-labelledby="decide-r" data-testid="decide-result">
            <AnswerScene kind={result} />
            <div className="space-y-4 px-[26px] py-[22px]">
              <div>
                <h2 id="decide-r" className="text-sm font-semibold text-muted-foreground">
                  {t("decide.result")}
                </h2>
                <Link to="/guide/$kind" params={{ kind: result }} className="inline-flex items-center gap-2 text-2xl font-[750] hover:underline">
                  {kindName(t, result)}
                  <ChevronRight aria-hidden className="size-5" />
                </Link>
              </div>
              <p className="text-[15px] leading-relaxed">{L(last.why, last.why_es, last.why_pt)}</p>
              <ProblemsUsing kind={result} />
            </div>
          </section>
        ) : (
          <section className="panel space-y-4 px-[26px] py-[22px]" aria-labelledby="decide-ends">
            <h2 id="decide-ends" className="text-sm font-semibold text-muted-foreground">
              {t("decide.between")}
            </h2>
            <ul className="flex flex-wrap gap-4">
              {ends.map((k) => (
                <li key={k} className="well flex w-32 flex-col items-center gap-1 rounded-2xl px-2 py-4 text-center text-sm font-semibold">
                  <PartPicture kind={k} />
                  {kindName(t, k)}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Page>
  );
}

/**
 * Q3: one kind per chip, drawn large enough to read: the problem's own key piece other than
 * the answer (every chip in the list already uses the answer), else the answer itself.
 */
export function chipKind(pieces: readonly string[], answer: string): string {
  return pieces.find((k) => k !== answer && k !== "client") ?? answer;
}

/** Screen 18: problems whose reference design relies on the answer (its key pieces). */
function ProblemsUsing({ kind }: { kind: string }) {
  const { t } = useTranslation();
  const problems = useProblems();
  const loc = useLocalized();
  const list = (problems.data ?? []).filter((p) => !p.pack && p.pieces.includes(kind as never)).slice(0, 5);
  if (list.length === 0) return null;
  return (
    <div className="space-y-1" data-testid="decide-problems">
      <h3 className="text-sm font-semibold text-muted-foreground">{t("decide.problemsUsing")}</h3>
      <ul className="flex flex-wrap gap-2">
        {list.map((p) => (
          <li key={p.id}>
            <Link to="/problems/$id" params={{ id: p.id }} className="well inline-flex items-center gap-2 rounded-xl py-1 pr-3.5 pl-1.5 text-sm font-semibold hover:bg-control">
              <PartPicture kind={chipKind(p.pieces, kind)} w={44} h={36} />
              {loc.title(p)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The answer at work: requests reaching the chosen part, on wires the editor allows. */
function AnswerScene({ kind }: { kind: ComponentKind }) {
  const { t } = useTranslation();
  const registry = useRegistry().data;
  const diagram = useMemo<Diagram | null>(() => {
    if (!registry) return null;
    const chain: ComponentKind[] = ["client", ...(kind === "app" || kind === "client" ? [] : (["app"] as const)), kind], wiring = makeWiring(registry);
    const links = chain.slice(1).flatMap((to, i) => {
      const from = chain[i]!, there = wiring.allowed(from, to)[0], back = wiring.allowed(to, from)[0];
      const [a, b, p]: [string, string, Protocol | undefined] = there ? [from, to, there] : [to, from, back];
      return p ? [{ id: `${a}-${b}`, from: a, to: b, kind: wireKind(p), labelShown: false }] : [];
    });
    return { parts: chain.map((k, i) => ({ id: k, kind: k, x: i * 3.8 * UNIT, y: 0, name: kindName(t, k) })), wires: links };
  }, [registry, kind, t]);
  return diagram && <FlowView diagram={diagram} label="" pad={[28, 30, 20, 30]} kmax={48} className="h-64 bg-canvas" testId="decide-answer-scene" />;
}

export function DecidePage() {
  const { t, i18n } = useTranslation();
  const { id } = useParams({ from: "/decide/$id" });
  const flows = useDecideFlows();
  if (flows.error) {
    return (
      <Page title={t("decide.title")}>
        <EmptyState icon={Signpost} title={t("guide.unavailable")} body={describeError(i18n, flows.error).summary} />
      </Page>
    );
  }
  if (!flows.data) return <Skeleton className="m-8 h-80" />;
  const flow = flows.data.find((f) => f.id === id);
  if (!flow) {
    return (
      <Page title={t("decide.title")}>
        <EmptyState icon={Signpost} title={t("decide.notFound")} body={t("decide.notFoundBody")} />
      </Page>
    );
  }
  return <Flow key={flow.id} flow={flow} />;
}

export function GlossaryPage() {
  const { t, i18n } = useTranslation();
  const glossary = useGlossary();
  const [q, setQ] = useState("");
  const { term: target } = useSearch({ from: "/glossary" });
  // A link from a term in the prose: bring that term into view and move focus to it.
  useEffect(() => {
    if (!target || !glossary.data) return;
    const el = document.getElementById(target);
    el?.scrollIntoView?.({ block: "center" });
    el?.focus({ preventScroll: true });
  }, [target, glossary.data]);
  if (glossary.error) {
    return (
      <Page title={t("glossary.title")}>
        <EmptyState icon={BookA} title={t("guide.unavailable")} body={describeError(i18n, glossary.error).summary} />
      </Page>
    );
  }
  if (!glossary.data) {
    return (
      <Page title={t("glossary.title")}>
        <Skeleton className="h-80 w-full" />
      </Page>
    );
  }
  const needle = q.trim().toLowerCase();
  const terms = [...glossary.data]
    .map((g) => ({ g, term: pick(contentLang(i18n.language), g.term, g.term_es, g.term_pt), def: pick(contentLang(i18n.language), g.definition, g.definition_es, g.definition_pt) }))
    .filter((x) => !needle || `${x.term} ${x.def} ${x.g.term}`.toLowerCase().includes(needle))
    .sort((a, b) => a.term.localeCompare(b.term, i18n.language));
  return (
    <Page
      crumbs={[{ to: "/guide", label: t("guide.title") }]}
      title={t("glossary.title")}
      actions={
        <label className="relative block w-72">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("glossary.search")} aria-label={t("glossary.search")} className="pl-10" />
        </label>
      }
    >
      {terms.length === 0 ? (
        <p className="text-muted-foreground">{t("guide.noMatch")}</p>
      ) : (
        <dl className="grid grid-cols-[repeat(auto-fill,minmax(24rem,1fr))] gap-3" data-testid="glossary">
          {terms.map(({ g, term, def }) => (
            <div
              key={g.id}
              id={g.id}
              tabIndex={g.id === target ? -1 : undefined}
              data-current={g.id === target ? "true" : undefined}
              className="panel scroll-mt-4 space-y-1 rounded-[18px] px-5 py-4 outline-none data-[current=true]:bg-nav-on"
            >
              <dt className="font-bold">{term}</dt>
              <dd className="text-sm">
                {def}
                {g.see && (
                  <>
                    {" "}
                    <Link to="/guide/$kind" params={{ kind: g.see }} className="font-semibold text-primary underline underline-offset-2">
                      {t("glossary.see", { name: kindName(t, g.see) })}
                    </Link>
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Page>
  );
}

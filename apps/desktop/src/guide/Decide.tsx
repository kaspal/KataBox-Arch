// /decide/$id: a "Which one do I need?" guide, one question at a time, ending at a Guide
// entry. /glossary: the terms the app uses, searchable.
import { useLocalized } from "@/pages/Problems";
import { useProblems } from "@/lib/queries";
import { contentLang, pick } from "@/lib/lang";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearch } from "@tanstack/react-router";
import { BookA, ChevronRight, RotateCcw, Search, Signpost } from "lucide-react";
import type { DecideFlow, DecideOption, Registry } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { describeError } from "@/lib/errors";
import { useDecideFlows, useGlossary, useRegistry } from "@/lib/queries";
import { GlyphTile } from "@/solve/icons";
import { SceneView } from "@/scenes/SceneView";
import { chainScene, kindGlyph } from "@/scenes/scenes";
import { kindName, kindSpec } from "@/solve/registry";

function Flow({ flow, registry }: { flow: DecideFlow; registry: Registry }) {
  const { t, i18n } = useTranslation();
  const lang = contentLang(i18n.language);
  const L = (en: string, esv: string, pt?: string | null) => pick(lang, en, esv, pt);
  // The answers given so far (question id, option), in order.
  const [path, setPath] = useState<{ q: string; o: DecideOption }[]>([]);
  const last = path.at(-1)?.o;
  const current = last?.next ?? (last ? null : flow.start);
  const question = flow.questions.find((q) => q.id === current);
  const result = last?.result ?? null;
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-8 py-8" data-testid="decide">
      <nav aria-label={t("guide.breadcrumb")} className="text-sm">
        <Link to="/guide" className="underline underline-offset-4">
          {t("guide.title")}
        </Link>
        <span aria-hidden className="mx-2 text-muted-foreground">
          /
        </span>
        <span>{L(flow.title, flow.title_es, flow.title_pt)}</span>
      </nav>
      <header className="space-y-1">
        <h1 className="font-display text-4xl font-semibold">{L(flow.title, flow.title_es, flow.title_pt)}</h1>
        <p className="text-muted-foreground">{L(flow.intro, flow.intro_es, flow.intro_pt)}</p>
      </header>
      {/* Screen 18: the questions and the answer side by side. */}
      <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="space-y-4">
      {path.length > 0 && (
        <ol className="space-y-1 text-sm" aria-label={t("decide.answers")}>
          {path.map(({ q, o }) => {
            const qq = flow.questions.find((x) => x.id === q);
            return (
              <li key={q} className="flex flex-wrap gap-x-2 text-muted-foreground">
                <span>{qq ? L(qq.text, qq.text_es, qq.text_pt) : q}</span>
                <span className="font-semibold text-foreground">{L(o.label, o.label_es, o.label_pt)}</span>
              </li>
            );
          })}
        </ol>
      )}
      {question && (
        <section className="space-y-3 rounded-xl border bg-card p-5" aria-labelledby="decide-q" data-testid="decide-question">
          <h2 id="decide-q" className="text-xl font-semibold">
            {L(question.text, question.text_es, question.text_pt)}
          </h2>
          <div className="flex flex-col gap-2">
            {question.options.map((o) => (
              <Button key={o.label} variant="outline" className="h-auto justify-between py-3 text-left whitespace-normal" onClick={() => setPath((p) => [...p, { q: question.id, o }])}>
                {L(o.label, o.label_es, o.label_pt)}
                <ChevronRight aria-hidden className="size-4 shrink-0" />
              </Button>
            ))}
          </div>
        </section>
      )}
      </div>
      {result && last && (
        <section className="space-y-3 rounded-xl border bg-card p-5" aria-labelledby="decide-r" data-testid="decide-result">
          <AnswerScene kind={result} />
          <h2 id="decide-r" className="text-xs font-semibold tracking-wide uppercase">
            {t("decide.result")}
          </h2>
          <Link to="/guide/$kind" params={{ kind: result }} className="flex items-center gap-3 rounded-lg border bg-background p-3 hover:border-primary">
            <GlyphTile icon={kindSpec(registry, result).icon} category={kindSpec(registry, result).category} className="size-10 [&_svg]:size-5" />
            <span className="font-display text-2xl font-semibold">{kindName(t, result)}</span>
            <ChevronRight aria-hidden className="ml-auto size-5" />
          </Link>
          <p>{L(last.why, last.why_es, last.why_pt)}</p>
          <ProblemsUsing kind={result} />
        </section>
      )}
      </div>
      {path.length > 0 && (
        <Button variant="ghost" className="gap-2" onClick={() => setPath([])}>
          <RotateCcw aria-hidden className="size-4" />
          {t("decide.restart")}
        </Button>
      )}
    </div>
  );
}

/**
 * Q3: one kind per chip, drawn large enough to read: the problem's own key piece other than
 * the answer (every chip in the list already uses the answer), else the answer itself.
 */
export function chipKind(pieces: readonly string[], answer: string): string {
  return pieces.find((k) => k !== answer && k !== "client") ?? answer;
}

function ChipGlyph({ kind }: { kind: string }) {
  const scene = useMemo(() => kindGlyph(kind), [kind]);
  return <SceneView scene={scene} className="h-11 w-11 shrink-0" pad={4} testId="decide-chip-glyph" />;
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
      <h3 className="text-xs font-semibold tracking-wide uppercase text-muted-foreground">{t("decide.problemsUsing")}</h3>
      <ul className="flex flex-wrap gap-2">
        {list.map((p) => (
          <li key={p.id}>
            <Link to="/problems/$id" params={{ id: p.id }} className="inline-flex items-center gap-2 rounded-xl border bg-background py-1 pr-3 pl-1 text-sm hover:border-primary">
              <ChipGlyph kind={chipKind(p.pieces, kind)} />
              {loc.title(p)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The answer on the stage: traffic reaching the chosen kind (decorative; the card names it). */
function AnswerScene({ kind }: { kind: string }) {
  const scene = useMemo(() => chainScene(["client", "app", kind], "", { flow: true, size: 0.9 }), [kind]);
  return <SceneView scene={scene} className="h-36 rounded-lg bg-muted" pad={10} testId="decide-answer-scene" />;
}

export function DecidePage() {
  const { t, i18n } = useTranslation();
  const { id } = useParams({ from: "/decide/$id" });
  const flows = useDecideFlows();
  const registry = useRegistry();
  if (flows.error) {
    return (
      <Page title={t("decide.title")}>
        <EmptyState icon={Signpost} title={t("guide.unavailable")} body={describeError(i18n, flows.error).summary} />
      </Page>
    );
  }
  if (!flows.data || !registry.data) return <Skeleton className="m-8 h-80" />;
  const flow = flows.data.find((f) => f.id === id);
  if (!flow) {
    return (
      <Page title={t("decide.title")}>
        <EmptyState icon={Signpost} title={t("decide.notFound")} body={t("decide.notFoundBody")} />
      </Page>
    );
  }
  return <Flow key={flow.id} flow={flow} registry={registry.data} />;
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
      title={t("glossary.title")}
      actions={
        <label className="relative block w-72">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("glossary.search")} aria-label={t("glossary.search")} className="bg-card pl-9" />
        </label>
      }
    >
      {terms.length === 0 ? (
        <p className="text-muted-foreground">{t("guide.noMatch")}</p>
      ) : (
        <dl className="divide-y rounded-xl border bg-card" data-testid="glossary">
          {terms.map(({ g, term, def }) => (
            <div
              key={g.id}
              id={g.id}
              tabIndex={g.id === target ? -1 : undefined}
              data-current={g.id === target ? "true" : undefined}
              className="grid scroll-mt-4 gap-1 px-5 py-3 outline-none data-[current=true]:bg-accent/40 sm:grid-cols-[14rem_1fr] sm:gap-6"
            >
              <dt className="font-semibold">{term}</dt>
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

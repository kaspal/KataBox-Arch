// /guide/$kind: one Component Guide entry (guide-entry mockup). What it does, when to use it
// or skip it, how the simulator models it (numbers read from the registry, one column per
// flavour), the flavours compared, pitfalls, trade-offs, practice, related kinds, an
// interview tip and the vendor sources. `?section=sim` scrolls to "In the simulator".
import { forkDesign } from "@/tour/fork";
import { useEditor } from "@/solve/store";
import { useNavigate } from "@tanstack/react-router";
import { contentLang, pick } from "@/lib/lang";
import { PrintMenu } from "@/print/PrintMenu";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useParams, useSearch } from "@tanstack/react-router";
import { BookOpen, Check, Circle, Lightbulb, PlayCircle, X } from "lucide-react";
import type { ComponentKind, GuidePage, KindSpec, Registry } from "@/bindings";
import { useReportError } from "@/app/dialogs";
import { Markdown } from "@/components/Markdown";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { queryKeys, useConcept, useGuidePage, useProblems, useRegistry } from "@/lib/queries";
import { DifficultyBadge, useLocalized } from "@/pages/Problems";
import { GlyphTile } from "@/solve/icons";
import { KindShape } from "@/guide/GuideIndex";
import { categoryName, flavourName, kindName, kindSpec } from "@/solve/registry";
import { simLabel, simValue } from "@/guide/values";
import { QuizBlock } from "@/practice/QuizBlock";
import { RelatedInKatabox } from "@/guide/RelatedInKatabox";
import { Player } from "@/tour/Player";
import { DesignThumb } from "@/tour/SamplesPage";

function Card({ title, id, children, className }: { title: string; id?: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-h` : undefined} className={`scroll-mt-4 space-y-3 rounded-xl border bg-card p-5 ${className ?? ""}`}>
      <h2 id={id ? `${id}-h` : undefined} className="font-display text-2xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Screen 16: the entry's first simulator values as chips (its default flavour), next to the prose. */
function KeyNumbers({ page, spec }: { page: GuidePage; spec: KindSpec }) {
  const { t, i18n } = useTranslation();
  const first = spec.flavours[0]?.flavour;
  if (!first || page.entry.sim.length === 0) return null;
  return (
    <ul className="mb-3 flex flex-wrap gap-2" data-testid="key-numbers">
      {page.entry.sim.slice(0, 3).map((row, i) => (
        <li key={i} className="inline-flex items-baseline gap-1.5 rounded-full border border-ol bg-chip px-3 py-1 text-xs">
          <span className="text-muted-foreground">{simLabel(t, row)}</span>
          <span className="font-mono font-semibold tabular-nums">{simValue(t, i18n.language, spec, first, row)}</span>
        </li>
      ))}
    </ul>
  );
}

const NO = /^(no|not|none|nothing|ninguno|ninguna|nenhum|nenhuma|não|nao)\b/i;
const YES = /^(yes|sí|si|sim|built[ -]in|integrad|included|incluid|supported|compatible|optional|opcional)/i;

/** U7 (screen 16): a row of "The products compared" reads as ✓/✕ when every cell is a plain
 * yes or no ("Built in" / "Not built in", "Optional" / "None"); prose rows stay words only. */
export function yesNoRow(cells: string[]): ("yes" | "no")[] | null {
  const marks = cells.map((c) => (NO.test(c.trim()) ? "no" : YES.test(c.trim()) ? "yes" : null));
  return marks.every((m) => m !== null) && marks.includes("yes") && marks.includes("no") ? (marks as ("yes" | "no")[]) : null;
}

/** A cell with its ✓ or ✕ and its words. */
export function YesNo({ text, mark }: { text: string; mark?: "yes" | "no" | null }) {
  const { t } = useTranslation();
  if (!mark) return <>{text}</>;
  return (
    <span className="inline-flex items-start gap-1">
      {mark === "yes" ? <Check aria-label={t("guide.yes")} className="mt-0.5 size-3.5 shrink-0 text-green" /> : <X aria-label={t("guide.no")} className="mt-0.5 size-3.5 shrink-0 text-destructive" />}
      <span>{text}</span>
    </span>
  );
}

/** More flavours than this and "In the simulator" wraps the flavours into rows (U7). */
export const SIM_COLUMNS = 3;

function SimTable({ page, spec }: { page: GuidePage; spec: KindSpec }) {
  const { t, i18n } = useTranslation();
  const es = i18n.language.startsWith("es");
  const flavours = spec.flavours.map((f) => f.flavour);
  if (flavours.length > SIM_COLUMNS) {
    // U7: one compact row per value: its name and what it does, then every flavour's value,
    // wrapping; a value all flavours share is shown once.
    return (
      <dl className="divide-y text-[13px] leading-snug" data-testid="sim-table">
        {page.entry.sim.map((row, i) => {
          const values = flavours.map((f) => simValue(t, i18n.language, spec, f, row));
          const same = values.every((v) => v === values[0]);
          return (
            <div key={i} className="grid gap-x-6 gap-y-1 py-2 sm:grid-cols-[13rem_1fr]" data-testid="sim-row">
              <dt>
                <span className="font-semibold">{simLabel(t, row)}</span>
                <span className="block text-xs text-muted-foreground">{es ? row.note_es : row.note}</span>
              </dt>
              <dd>
                <ul className="flex flex-wrap gap-x-5 gap-y-1">
                  {same ? (
                    <li className="inline-flex items-baseline gap-1.5">
                      <span className="text-xs text-muted-foreground">{t("guide.allFlavours")}</span>
                      <span className="font-mono tabular-nums">{values[0]}</span>
                    </li>
                  ) : (
                    flavours.map((f, k) => (
                      <li key={f} className="inline-flex items-baseline gap-1.5" data-testid="sim-value">
                        <span className="text-xs text-muted-foreground">{flavourName(t, f)}</span>
                        <span className="font-mono tabular-nums">{values[k]}</span>
                      </li>
                    ))
                  )}
                </ul>
              </dd>
            </div>
          );
        })}
      </dl>
    );
  }
  return (
    <table className="w-full table-fixed text-[13px] leading-snug" data-testid="sim-table">
      <thead>
        <tr className="border-b text-left text-xs text-muted-foreground">
          <th className="w-[11rem] py-2 pr-3 font-medium">{t("guide.value")}</th>
          {flavours.map((f) => (
            <th key={f} className="py-2 pr-3 font-medium">
              {flavourName(t, f)}
            </th>
          ))}
          <th className="py-2 font-medium">{t("guide.whatItDoes")}</th>
        </tr>
      </thead>
      <tbody>
        {page.entry.sim.map((row, i) => (
          <tr key={i} className="border-b align-top last:border-0">
            <th scope="row" className="py-1 pr-3 text-left font-semibold">
              {simLabel(t, row)}
            </th>
            {flavours.map((f) => (
              <td key={f} className="py-1 pr-3 font-mono tabular-nums break-words">
                {simValue(t, i18n.language, spec, f, row)}
              </td>
            ))}
            <td className="py-1 text-xs text-muted-foreground">{es ? row.note_es : row.note}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Entry({ page, registry }: { page: GuidePage; registry: Registry }) {
  const { t, i18n } = useTranslation();
  const loc = useLocalized();
  const report = useReportError();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const problems = useProblems();
  const { section } = useSearch({ from: "/guide/$kind" });
  const simRef = useRef<HTMLDivElement>(null);
  const concept = useConcept(page.entry.kind);
  const [playing, setPlaying] = useState(false);
  const e = page.entry;
  const es = i18n.language.startsWith("es");
  const spec = kindSpec(registry, e.kind);
  const name = kindName(t, e.kind);
  const L = <T,>(en: T, esv: T) => (es ? esv : en);

  useEffect(() => {
    if (section === "sim") simRef.current?.scrollIntoView({ block: "start" });
  }, [section, e.kind]);

  const toggleRead = async () => {
    try {
      await api.setGuideRead(e.kind, !page.read);
      await Promise.all([qc.invalidateQueries({ queryKey: queryKeys.guidePage(e.kind) }), qc.invalidateQueries({ queryKey: queryKeys.guide })]);
    } catch (err) {
      report(err);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-8 py-8" data-testid="guide-entry">
      <nav aria-label={t("guide.breadcrumb")} className="text-sm">
        <Link to="/guide" className="underline underline-offset-4">
          {t("guide.title")}
        </Link>
        <span aria-hidden className="mx-2 text-muted-foreground">
          /
        </span>
        <span className="text-muted-foreground">{categoryName(t, spec.category)}</span>
        <span aria-hidden className="mx-2 text-muted-foreground">
          /
        </span>
        <span>{name}</span>
      </nav>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <KindShape kind={spec.kind} className="size-20" />
          <div>
            <h1 className="font-display text-5xl font-semibold">{name}</h1>
            <p className="text-lg text-muted-foreground">{L(e.one_liner, e.one_liner_es)}</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-3">
          <ul className="flex flex-wrap justify-end gap-1.5" aria-label={t("library.flavours")}>
            {spec.flavours.map((f) => (
              <li key={f.flavour} className="rounded-full border bg-card px-2.5 py-0.5 text-xs font-medium">
                {flavourName(t, f.flavour)}
              </li>
            ))}
          </ul>
          <Button variant={page.read ? "outline" : "default"} className="gap-2" onClick={() => void toggleRead()} aria-pressed={page.read}>
            {page.read ? <Check aria-hidden className="size-4" /> : <Circle aria-hidden className="size-4" />}
            {page.read ? t("guide.markedRead") : t("guide.markRead")}
          </Button>
          <PrintMenu what={`entry:${e.kind}`} name={name} />
        </div>
      </header>

      {playing && concept.data && (
        <section className="h-[38rem] overflow-hidden rounded-xl border bg-card" aria-label={t("guide.conceptCard")} data-testid="concept-player">
          <Player
            story={{
              title: pick(contentLang(i18n.language), concept.data.def.title, concept.data.def.title_es, concept.data.def.title_pt),
              problemId: concept.data.def.problem ?? null,
              steps: concept.data.def.steps,
              snapshots: concept.data.snapshots,
            }}
            registry={registry}
            onTry={(d) => {
              useEditor.getState().load(forkDesign(d, t("samples.copyName", { title: name })), null);
              void navigate({ to: "/sandbox" });
            }}
            onLastStep={() => {
              void api.setConceptPlayed(e.kind).then(() => qc.invalidateQueries({ queryKey: queryKeys.paths }));
            }}
            header={
              <>
                <h2 className="font-display text-xl font-semibold">{t("guide.conceptCard")}</h2>
                <Button variant="ghost" size="sm" className="gap-1" onClick={() => setPlaying(false)}>
                  <X aria-hidden className="size-4" />
                  {t("common.close")}
                </Button>
              </>
            }
          />
        </section>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <Card title={t("guide.whatItDoes")}>
            <KeyNumbers page={page} spec={spec} />
            <Markdown>{L(page.md_en, page.md_es)}</Markdown>
          </Card>
          <div className="grid gap-6 sm:grid-cols-2">
            <section className="space-y-2 rounded-xl border bg-card p-5" aria-labelledby="use-when">
              <h2 id="use-when" className="font-semibold text-green">
                {t("guide.useWhen")}
              </h2>
              <ul className="space-y-2 text-sm">
                {L(e.use_when, e.use_when_es).map((s) => (
                  <li key={s} className="flex gap-2">
                    <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-green" />
                    {s}
                  </li>
                ))}
              </ul>
            </section>
            <section className="space-y-2 rounded-xl border bg-card p-5" aria-labelledby="skip-when">
              <h2 id="skip-when" className="font-semibold text-destructive">
                {t("guide.skipWhen")}
              </h2>
              <ul className="space-y-2 text-sm">
                {L(e.skip_when, e.skip_when_es).map((s) => (
                  <li key={s} className="flex gap-2">
                    <X aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
                    {s}
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <div ref={simRef}>
            <Card title={t("guide.inSimulator")} id="sim">
              <SimTable page={page} spec={spec} />
              <pre className="rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap" data-testid="formula">
                {L(e.formula, e.formula_es)}
              </pre>
              <p className="text-xs text-muted-foreground">{t("guide.simNote")}</p>
            </Card>
          </div>
          {(e.not_simulated ?? []).length > 0 && (
            <Card title={t("guide.notSimulated")} id="not-simulated">
              <ul className="list-disc space-y-1 pl-5 text-sm" data-testid="not-simulated">
                {L(e.not_simulated ?? [], e.not_simulated_es ?? []).map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </Card>
          )}
          <Card title={t("guide.pitfalls")}>
            <dl className="divide-y">
              {e.pitfalls.map((p, i) => (
                // A9: AI answers link a pitfall by index (`#pitfall-<n>`).
                <div key={p.title} id={`pitfall-${i}`} className="grid scroll-mt-4 gap-1 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
                  <dt className="font-semibold">{L(p.title, p.title_es)}</dt>
                  <dd className="space-y-1 text-sm">
                    <p>{L(p.body, p.body_es)}</p>
                    <p>
                      <span className="font-semibold text-green">{t("guide.fix")}</span> {L(p.fix, p.fix_es)}
                    </p>
                    {p.seen_in && (
                      <p className="font-mono text-xs text-muted-foreground">
                        {t("guide.seenIn")}{" "}
                        <Link to="/problems/$id" params={{ id: p.seen_in }} className="underline underline-offset-2">
                          {(() => {
                            const s = problems.data?.find((x) => x.id === p.seen_in);
                            return s ? loc.title(s) : p.seen_in;
                          })()}
                        </Link>
                      </p>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card title={t("guide.tradeoffs")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="mb-1 text-sm font-semibold text-green">{t("guide.gains")}</h3>
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  {L(e.gains, e.gains_es).map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-1 text-sm font-semibold text-destructive">{t("guide.costs")}</h3>
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  {L(e.costs, e.costs_es).map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>
        </div>

        <aside className="space-y-6">
          {concept.data && !playing && (
            <section className="space-y-3 rounded-xl border bg-card p-5" aria-labelledby="concept-card" data-testid="concept-card">
              <h2 id="concept-card" className="text-xs font-semibold tracking-wide uppercase">
                {t("guide.conceptCard")}
              </h2>
              {concept.data.snapshots[concept.data.def.steps[0].snapshot] && (
                <DesignThumb design={concept.data.snapshots[concept.data.def.steps[0].snapshot]!} registry={registry} label={t("guide.conceptCard")} />
              )}
              <Button className="w-full gap-2" onClick={() => setPlaying(true)}>
                <PlayCircle aria-hidden className="size-4" />
                {t("guide.playConcept", { count: concept.data.def.steps.length })}
              </Button>
            </section>
          )}
          {e.flavours_compared && (
            <Card title={t("guide.flavoursCompared")}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm" data-testid="flavours-compared">
                  <thead>
                    <tr className="border-b text-left">
                      <td />
                      {e.flavours_compared.flavours.map((f) => (
                        <th key={f} className="py-1.5 pr-2 font-semibold">
                          {flavourName(t, f)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {e.flavours_compared.rows.map((r) => {
                      // The marks come from the English cells, so both languages mark the same row.
                      const marks = yesNoRow(r.cells);
                      return (
                        <tr key={r.label} className="border-b align-top last:border-0">
                          <th scope="row" className="py-1.5 pr-2 text-left font-normal text-muted-foreground">
                            {L(r.label, r.label_es)}
                          </th>
                          {L(r.cells, r.cells_es).map((c, i) => (
                            <td key={i} className="py-1.5 pr-2">
                              <YesNo text={c} mark={marks?.[i]} />
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
          {(e.practice ?? []).length > 0 && (
            <Card title={t("guide.practice")}>
              <ul className="divide-y">
                {(e.practice ?? []).map((pid) => {
                  const s = problems.data?.find((x) => x.id === pid);
                  return (
                    <li key={pid}>
                      <Link to="/problems/$id" params={{ id: pid }} className="flex items-center gap-3 py-2 text-sm font-semibold hover:underline" data-testid="practice-row">
                        {s && s.pieces.length > 0 && (
                          <span className="flex shrink-0 gap-1" aria-hidden data-testid="practice-glyphs">
                            {s.pieces.slice(0, 3).map((k) => {
                              const ps = kindSpec(registry, k);
                              return <GlyphTile key={k} icon={ps.icon} category={ps.category} className="size-7 rounded-md [&_svg]:size-4" />;
                            })}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">{s ? loc.title(s) : pid}</span>
                        {s && <DifficultyBadge d={s.difficulty} />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
          <section className="space-y-2 rounded-xl border bg-card p-5" aria-labelledby="works-with">
            <h2 id="works-with" className="text-xs font-semibold tracking-wide uppercase">
              {t("guide.worksWith")}
            </h2>
            <ul className="flex flex-wrap gap-2">
              {e.works_with.map((k: ComponentKind) => {
                const s = kindSpec(registry, k);
                return (
                  <li key={k}>
                    <Link to="/guide/$kind" params={{ kind: k }} className="flex items-center gap-2 rounded-full border bg-background py-1 pr-3 pl-1 text-sm font-medium hover:border-primary">
                      <GlyphTile icon={s.icon} category={s.category} className="size-6 rounded-full [&_svg]:size-3.5" />
                      {kindName(t, k)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="flex gap-3 rounded-xl border bg-card p-5" aria-labelledby="tip" data-testid="interview-tip">
            <Lightbulb aria-hidden className="mt-1 size-5 shrink-0 text-[var(--amber-ink)]" />
            <div>
              <h2 id="tip" className="text-xs font-semibold tracking-wide uppercase">
                {t("guide.interviewTip")}
              </h2>
              <p className="font-display text-lg leading-snug">{L(e.interview_tip, e.interview_tip_es)}</p>
            </div>
          </section>
          <section className="space-y-2 rounded-xl border bg-card p-5 text-sm" aria-labelledby="sources">
            <h2 id="sources" className="text-xs font-semibold tracking-wide uppercase">
              {t("guide.sources")}
            </h2>
            <ul className="space-y-1">
              {e.sources.map((s) => (
                <li key={s.url}>
                  <span className="font-medium">{flavourName(t, s.flavour)}:</span> {s.title}
                  <span className="block font-mono text-xs break-all text-muted-foreground select-all">{s.url}</span>
                </li>
              ))}
            </ul>
            {e.sources.some((s) => !s.checked) && <p className="text-xs text-muted-foreground">{t("guide.sourcesUnchecked")}</p>}
          </section>
        </aside>
      </div>
      <QuizBlock page={`guide:${e.kind}`} />
      <RelatedInKatabox target={`guide:${e.kind}`} />
    </div>
  );
}

export function GuideEntryPage() {
  const { t, i18n } = useTranslation();
  const { kind } = useParams({ from: "/guide/$kind" });
  const page = useGuidePage(kind as ComponentKind);
  const registry = useRegistry();
  if (page.error) {
    return (
      <Page title={t("guide.title")}>
        <EmptyState icon={BookOpen} title={t("guide.unavailable")} body={describeError(i18n, page.error).summary} />
      </Page>
    );
  }
  if (!page.data || !registry.data) return <Skeleton className="m-8 h-96" />;
  return <Entry page={page.data} registry={registry.data} />;
}

// /guide/$kind: one part of the Guide. The part itself, a living picture of it at work with a
// switch for its states, when to use it or skip it, what you can set and which product to pick;
// then how the simulator models it (numbers read from the registry), pitfalls, trade-offs,
// practice, related parts, an interview tip and the vendor sources. `?section=sim` scrolls to
// "In the simulator".
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useRouterState, useSearch } from "@tanstack/react-router";
import { BookOpen, Check, Circle, Lightbulb, X } from "lucide-react";
import type { ComponentKind, Flavour, GuidePage, KindSpec, Registry } from "@/bindings";
import { useReportError } from "@/app/dialogs";
import { chip } from "@/components/chip";
import { Markdown } from "@/components/Markdown";
import { EmptyState, Page } from "@/components/Page";
import { PartLink } from "@/components/PartLink";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PartPicture } from "@/flow/PartPicture";
import { ConceptStage } from "@/guide/ConceptStage";
import { RelatedInKatabox } from "@/guide/RelatedInKatabox";
import { simLabel, simValue } from "@/guide/values";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { contentLang, pick } from "@/lib/lang";
import { queryKeys, useConcept, useGuidePage, useLessonIndex, useProblems, useRegistry } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { DifficultyBadge, useLocalized } from "@/pages/Problems";
import { useLessonText } from "@/lessons/learning";
import { Rows } from "@/lessons/Related";
import { QuizBlock } from "@/practice/QuizBlock";
import { PrintMenu } from "@/print/PrintMenu";
import { categoryName, flavourName, kindName, kindSpec } from "@/solve/registry";
import { useEditor } from "@/solve/store";
import { forkDesign } from "@/tour/fork";

export function Card({ title, id, tone, actions, children, className }: { title: string; id?: string; tone?: "good" | "bad"; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-h` : undefined} className={cn("panel scroll-mt-4 space-y-3 px-[26px] py-[22px]", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={id ? `${id}-h` : undefined} className={cn("text-[17px] font-bold", tone === "good" && "text-green", tone === "bad" && "text-destructive")}>
          {title}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** Reasons for or against, each with its mark. */
export function Reasons({ items, good }: { items: readonly string[]; good: boolean }) {
  return (
    <ul className="space-y-2 text-sm">
      {items.map((s) => (
        <li key={s} className="flex gap-2.5">
          {good ? <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-green" /> : <X aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />}
          {s}
        </li>
      ))}
    </ul>
  );
}

/** The first things to set, with the product's own values. */
function KeyNumbers({ page, spec, flavour }: { page: GuidePage; spec: KindSpec; flavour: Flavour }) {
  const { t, i18n } = useTranslation();
  const es = i18n.language.startsWith("es");
  return (
    <dl className="space-y-3 text-sm" data-testid="key-numbers">
      {page.entry.sim.slice(0, 4).map((row, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4" data-testid="key-number">
          <dt>
            {simLabel(t, row)}
            <span className="block text-xs leading-snug text-muted-foreground">{es ? row.note_es : row.note}</span>
          </dt>
          <dd className="max-w-40 text-right font-mono font-semibold break-words tabular-nums">{simValue(t, i18n.language, spec, flavour, row)}</dd>
        </div>
      ))}
    </dl>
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

/** Which product: one at a time in boxes, or every one side by side. */
function Products({ page, spec, flavour, setFlavour }: { page: GuidePage; spec: KindSpec; flavour: Flavour; setFlavour: (f: Flavour) => void }) {
  const { t, i18n } = useTranslation();
  const es = i18n.language.startsWith("es"), cmp = page.entry.flavours_compared, [all, setAll] = useState(false);
  const at = cmp ? cmp.flavours.indexOf(flavour) : -1;
  // The marks come from the English cells, so both languages mark the same row.
  const rows = cmp?.rows.map((r) => ({ label: es ? r.label_es : r.label, cells: es ? r.cells_es : r.cells, marks: yesNoRow(r.cells) })) ?? [];
  if (spec.flavours.length < 2 && !cmp) return null;
  return (
    <Card
      title={t("guide.whichProduct")}
      id="products"
      actions={
        <div role="group" aria-label={t("library.flavours")} className="flex flex-wrap gap-2">
          {spec.flavours.map((f) => (
            <button key={f.flavour} type="button" aria-pressed={!all && f.flavour === flavour} className={chip(!all && f.flavour === flavour)} onClick={() => {
              setAll(false);
              setFlavour(f.flavour);
            }}>
              {flavourName(t, f.flavour)}
            </button>
          ))}
          {cmp && (
            <button type="button" aria-pressed={all} className={chip(all)} onClick={() => setAll(true)} data-testid="products-all">
              {t("guide.sideBySide")}
            </button>
          )}
        </div>
      }
    >
      {all && cmp ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="flavours-compared">
            <thead>
              <tr className="border-b text-left">
                <td />
                {cmp.flavours.map((f) => (
                  <th key={f} className="py-2 pr-4 font-semibold">
                    {flavourName(t, f)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-b align-top last:border-0">
                  <th scope="row" className="py-2 pr-4 text-left font-normal text-muted-foreground">
                    {r.label}
                  </th>
                  {r.cells.map((c, i) => (
                    <td key={i} className="py-2 pr-4">
                      <YesNo text={c} mark={r.marks?.[i]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-3" data-testid="product-facts">
          {at >= 0
            ? rows.map((r) => (
                <div key={r.label} className="well rounded-[14px] px-4 py-3">
                  <dt className="text-[13px] text-muted-foreground">{r.label}</dt>
                  <dd className="mt-0.5 text-sm font-semibold">
                    <YesNo text={r.cells[at]!} mark={r.marks?.[at]} />
                  </dd>
                </div>
              ))
            : page.entry.sim.map((row, i) => (
                <div key={i} className="well rounded-[14px] px-4 py-3">
                  <dt className="text-[13px] text-muted-foreground">{simLabel(t, row)}</dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold">{simValue(t, i18n.language, spec, flavour, row)}</dd>
                </div>
              ))}
        </dl>
      )}
    </Card>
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
  const concept = useConcept(page.entry.kind).data;
  const e = page.entry, kind = e.kind;
  const es = i18n.language.startsWith("es"), lang = contentLang(i18n.language);
  const spec = kindSpec(registry, kind);
  const [flavour, setFlavour] = useState<Flavour>(spec.default_flavour);
  const name = kindName(t, kind);
  const L = <T,>(en: T, esv: T) => (es ? esv : en);

  useEffect(() => {
    if (section === "sim") simRef.current?.scrollIntoView({ block: "start" });
  }, [section, kind, concept]);
  // A9: an answer's link to a pitfall lands on it, also once the picture above has come in.
  const hash = useRouterState({ select: (s) => s.location.hash });
  useEffect(() => {
    if (/^pitfall-\d+$/.test(hash)) document.getElementById(hash)?.scrollIntoView?.({ block: "start" });
  }, [hash, kind, concept]);

  const toggleRead = async () => {
    try {
      await api.setGuideRead(kind, !page.read);
      await Promise.all([qc.invalidateQueries({ queryKey: queryKeys.guidePage(kind) }), qc.invalidateQueries({ queryKey: queryKeys.guide })]);
    } catch (err) {
      report(err);
    }
  };
  const story = useMemo(
    () => concept && { title: pick(lang, concept.def.title, concept.def.title_es, concept.def.title_pt), problemId: concept.def.problem ?? null, steps: concept.def.steps, snapshots: concept.snapshots },
    [concept, lang],
  );
  const onSeen = useCallback(() => void api.setConceptPlayed(kind).then(() => qc.invalidateQueries({ queryKey: queryKeys.paths })), [kind, qc]);

  return (
    <Page
      testId="guide-entry"
      crumbs={[{ to: "/guide", label: t("guide.title") }, { label: categoryName(t, spec.category) }]}
      lead={<PartPicture kind={kind} w={104} h={84} className="-my-1 -ml-1" />}
      title={name}
      intro={L(e.one_liner, e.one_liner_es)}
      actions={
        <>
          <PrintMenu what={`entry:${kind}`} name={name} />
          <Button variant={page.read ? "secondary" : "default"} size="lg" className="gap-2" onClick={() => void toggleRead()} aria-pressed={page.read}>
            {page.read ? <Check aria-hidden className="size-4" /> : <Circle aria-hidden className="size-4" />}
            {page.read ? t("guide.markedRead") : t("guide.markRead")}
          </Button>
        </>
      }
    >
      {story && (
        <ConceptStage
          story={story}
          label={t("guide.conceptCard")}
          onSeen={onSeen}
          onTry={(d) => {
            useEditor.getState().load(forkDesign(d, t("samples.copyName", { title: name })), null);
            void navigate({ to: "/sandbox" });
          }}
        />
      )}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Card title={t("guide.useWhen")} id="use-when" tone="good">
          <Reasons items={L(e.use_when, e.use_when_es)} good />
        </Card>
        <Card title={t("guide.skipWhen")} id="skip-when" tone="bad">
          <Reasons items={L(e.skip_when, e.skip_when_es)} good={false} />
        </Card>
        {e.sim.length > 0 && (
          <Card title={t("guide.canSet")} id="can-set" className="md:col-span-2 xl:col-span-1" actions={<span className="text-[13px] text-muted-foreground">{flavourName(t, flavour)}</span>}>
            <KeyNumbers page={page} spec={spec} flavour={flavour} />
          </Card>
        )}
      </div>
      <Products page={page} spec={spec} flavour={flavour} setFlavour={setFlavour} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_23rem] min-[2200px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_30rem]">
        <div className="space-y-5">
          <Card title={t("guide.whatItDoes")} id="what">
            <Markdown>{L(page.md_en, page.md_es)}</Markdown>
          </Card>
          <Card title={t("guide.tradeoffs")} id="tradeoffs">
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-green">{t("guide.gains")}</h3>
                <Reasons items={L(e.gains, e.gains_es)} good />
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-destructive">{t("guide.costs")}</h3>
                <Reasons items={L(e.costs, e.costs_es)} good={false} />
              </div>
            </div>
          </Card>
          <Card title={t("guide.pitfalls")} id="pitfalls">
            <dl className="divide-y">
              {e.pitfalls.map((p, i) => (
                // A9: AI answers link a pitfall by index (`#pitfall-<n>`).
                <div key={p.title} id={`pitfall-${i}`} className="grid scroll-mt-4 gap-1 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
                  <dt className="text-sm font-semibold">{L(p.title, p.title_es)}</dt>
                  <dd className="space-y-1 text-sm">
                    <p>{L(p.body, p.body_es)}</p>
                    <p>
                      <span className="font-semibold text-green">{t("guide.fix")}</span> {L(p.fix, p.fix_es)}
                    </p>
                    {p.seen_in && (
                      <p className="text-xs text-muted-foreground">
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
        </div>
        <div className="space-y-5 xl:max-[2199px]:col-start-1">
          <div ref={simRef}>
            <Card title={t("guide.inSimulator")} id="sim">
              <SimTable page={page} spec={spec} />
              <pre className="well rounded-xl p-3 font-mono text-xs whitespace-pre-wrap" data-testid="formula">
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
          <QuizBlock page={`guide:${kind}`} />
        </div>
        <aside className="space-y-5 xl:col-start-2 xl:row-span-2 xl:row-start-1 min-[2200px]:col-start-3 min-[2200px]:row-span-1">
          <LessonsAbout kind={kind as ComponentKind} />
          {(e.practice ?? []).length > 0 && (
            <Card title={t("guide.practice")} id="practice">
              <ul className="divide-y">
                {(e.practice ?? []).map((pid) => {
                  const s = problems.data?.find((x) => x.id === pid);
                  return (
                    <li key={pid}>
                      <Link to="/problems/$id" params={{ id: pid }} className="flex items-center gap-3 py-2 text-sm font-semibold hover:underline" data-testid="practice-row">
                        {s && s.pieces.length > 0 && (
                          <span className="flex shrink-0" aria-hidden data-testid="practice-glyphs">
                            {s.pieces.slice(0, 3).map((k) => (
                              <PartPicture key={k} kind={k} w={36} h={30} />
                            ))}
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
          <Card title={t("guide.worksWith")} id="works-with">
            <ul className="flex flex-wrap gap-2">
              {e.works_with.map((k: ComponentKind) => (
                <li key={k}>
                  <PartLink kind={k} />
                </li>
              ))}
            </ul>
          </Card>
          <section className="panel flex gap-3 px-[26px] py-[22px]" aria-labelledby="tip" data-testid="interview-tip">
            <Lightbulb aria-hidden className="mt-0.5 size-5 shrink-0 text-[var(--amber-ink)]" />
            <div className="space-y-1">
              <h2 id="tip" className="text-[17px] font-bold">
                {t("guide.interviewTip")}
              </h2>
              <p className="text-[15px] leading-relaxed">{L(e.interview_tip, e.interview_tip_es)}</p>
            </div>
          </section>
          <Card title={t("guide.sources")} id="sources">
            <ul className="space-y-1.5 text-sm">
              {e.sources.map((s) => (
                <li key={s.url}>
                  <span className="font-medium">{flavourName(t, s.flavour)}:</span> {s.title}
                  <span className="block font-mono text-xs break-all text-muted-foreground select-all">{s.url}</span>
                </li>
              ))}
            </ul>
            {e.sources.some((s) => !s.checked) && <p className="text-xs text-muted-foreground">{t("guide.sourcesUnchecked")}</p>}
          </Card>
          <RelatedInKatabox target={`guide:${kind}`} />
        </aside>
      </div>
    </Page>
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
  return <Entry key={kind} page={page.data} registry={registry.data} />;
}

/** The lessons that are about this part. */
function LessonsAbout({ kind }: { kind: ComponentKind }) {
  const { t } = useTranslation();
  const { say } = useLessonText(), index = useLessonIndex().data;
  const lessons = index?.lessons.filter((l) => l.parts.includes(kind)) ?? [];
  if (!lessons.length) return null;
  const module = (id: string) => index!.modules.find((m) => m.id === id);
  return (
    <Card title={t("guide.lessons")} id="lessons">
      <Rows testId="guide-lessons" rows={lessons.map((l) => ({ key: l.id, what: say(module(l.module)?.title), title: say(l.title), to: "/learn/$id", params: { id: l.id } }))} />
    </Card>
  );
}

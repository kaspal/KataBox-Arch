// N5 /author/$id: one problem in the editor. Everything is picked from presets the simulator
// understands (routes, tests), so no TOML is needed. Save writes the draft (Rust checks it);
// Verify runs it like `ka-pack validate --run` + `seeds`: the reference must pass every test
// on 20 seeds and the naive design must fail a hidden one on 20 seeds.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, CheckCircle2, FileInput, LayoutGrid, Play, Plus, Save, Trash2, XCircle } from "lucide-react";
import type { Difficulty, DraftRequestType, DraftTest, DraftTestKind, ProblemDraft, RoutePreset, VerifyReport } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { queryKeys, useDraft } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { DesignFlow } from "@/solve/DesignFlow";
import { toDesign, useEditor } from "@/solve/store";
import { missing, newRequestType, newTest, ROUTES, shareTotal, TEST_KINDS, testOfKind } from "./draft";

const AREA = "min-h-24 w-full rounded-[13px] border border-card-line bg-muted px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring";
const SELECT = "h-11 rounded-[13px] border border-card-line bg-muted px-3 text-sm";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="panel flex min-w-0 flex-col gap-4 p-6">
      <h2 id={id} className="text-xl font-[750]">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Text({ label, value, onChange, area }: { label: string; value: string; onChange: (v: string) => void; area?: boolean }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      {area ? <textarea className={AREA} value={value} onChange={(e) => onChange(e.target.value)} /> : <Input value={value} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );
}

function Num({ label, value, onChange, step }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <Input type="number" step={step ?? "any"} value={Number.isFinite(value) ? value : ""} onChange={(e) => onChange(e.target.valueAsNumber)} />
    </label>
  );
}

function RequestRow({ r, set, remove }: { r: DraftRequestType; set: (r: DraftRequestType) => void; remove: () => void }) {
  const { t } = useTranslation();
  return (
    <li className="grid gap-2 well p-3 sm:grid-cols-[1fr_1fr_5.5rem_10rem_auto]" data-testid="author-request">
      <Text label={t("author.traffic.name")} value={r.name} onChange={(name) => set({ ...r, name })} />
      <Text label={t("author.traffic.nameEs")} value={r.name_es} onChange={(name_es) => set({ ...r, name_es })} />
      <Num label={t("author.traffic.share")} value={Math.round(r.share * 1000) / 10} onChange={(v) => set({ ...r, share: v / 100 })} />
      <label className="flex flex-col gap-1 text-sm">
        {t("author.traffic.route")}
        <select className={SELECT} value={r.route} onChange={(e) => set({ ...r, route: e.target.value as RoutePreset })}>
          {ROUTES.map((x) => (
            <option key={x} value={x}>
              {t(`author.route.${x}`)}
            </option>
          ))}
        </select>
      </label>
      <Button variant="ghost" size="sm" className="self-end" onClick={remove} aria-label={t("author.traffic.remove", { name: r.name || r.id })}>
        <Trash2 aria-hidden />
      </Button>
      <p className="text-xs text-muted-foreground sm:col-span-5">{t(`author.routeHelp.${r.route}`)}</p>
    </li>
  );
}

function TestRow({ x, set, remove }: { x: DraftTest; set: (x: DraftTest) => void; remove: () => void }) {
  const { t } = useTranslation();
  const k = x.test;
  const setK = (test: DraftTestKind) => set({ ...x, test });
  return (
    <li className="flex flex-col gap-2 well p-3" data-testid="author-test">
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_10rem_auto]">
        <Text label={t("author.tests.name")} value={x.name} onChange={(name) => set({ ...x, name })} />
        <Text label={t("author.tests.nameEs")} value={x.name_es} onChange={(name_es) => set({ ...x, name_es })} />
        <label className="flex flex-col gap-1 text-sm">
          {t("author.tests.kind")}
          <select className={SELECT} value={k.kind} onChange={(e) => setK(testOfKind(e.target.value as DraftTestKind["kind"]))}>
            {TEST_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`author.testKind.${kind}`)}
              </option>
            ))}
          </select>
        </label>
        <Button variant="ghost" size="sm" className="self-end" onClick={remove} aria-label={t("author.tests.remove", { name: x.name || x.id })}>
          <Trash2 aria-hidden />
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {k.kind === "spike" && <Num label={t("author.tests.x")} value={k.x} onChange={(v) => setK({ ...k, x: v })} />}
        {(k.kind === "kill" || k.kind === "slow") && <Text label={t("author.tests.cardKind")} value={k.card_kind} onChange={(v) => setK({ ...k, card_kind: v })} />}
        {k.kind === "slow" && <Num label={t("author.tests.addMs")} value={k.add_ms} onChange={(v) => setK({ ...k, add_ms: v })} />}
        {k.kind !== "normal" && <Num label={t("author.tests.forS")} value={k.for_s} onChange={(v) => setK({ ...k, for_s: v })} />}
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" className="size-4" checked={x.hidden} onChange={(e) => set({ ...x, hidden: e.target.checked })} />
          {t("author.tests.hidden")}
        </label>
      </div>
    </li>
  );
}

function VerifyResult({ r }: { r: VerifyReport }) {
  const { t } = useTranslation();
  const ok = r.issues.length === 0;
  return (
    <div className="flex flex-col gap-2" data-testid="author-verify">
      <p className={cn("flex items-center gap-2 font-semibold", ok ? "text-ok" : "text-destructive")} role="status">
        {ok ? <CheckCircle2 aria-hidden className="size-5" /> : <XCircle aria-hidden className="size-5" />}
        {ok ? t("author.verify.ok") : t("author.verify.issues", { count: r.issues.length })}
      </p>
      {r.issues.length > 0 && (
        <ul className="list-disc pl-6 text-sm">
          {r.issues.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      )}
      {r.reference.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {t("author.verify.seeds", { ref: r.reference_seeds, naive: r.naive_seeds, total: r.seeds_total, cost: Math.round(r.reference_cost) })}
        </p>
      )}
      {r.challenge_ratio != null && <p className="text-sm text-muted-foreground">{t("author.verify.challenge", { pct: Math.round(r.challenge_ratio * 100) })}</p>}
    </div>
  );
}

export function AuthorEditor() {
  const { id } = useParams({ from: "/author/$id" });
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const saved = useDraft(id);
  const [d, setD] = useState<ProblemDraft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<"save" | "verify" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<VerifyReport | null>(null);
  useEffect(() => {
    if (saved.data && !dirty) setD(saved.data);
  }, [saved.data, dirty]);
  if (saved.error) {
    return (
      <Page title={t("author.title")}>
        <EmptyState icon={AlertTriangle} title={t("guide.unavailable")} body={describeError(i18n, saved.error).summary} />
      </Page>
    );
  }
  if (!d) {
    return (
      <Page title={t("author.title")}>
        <Skeleton className="h-96 w-full" />
      </Page>
    );
  }
  const edit = (patch: Partial<ProblemDraft>) => {
    setD({ ...d, ...patch });
    setDirty(true);
    setReport(null);
  };
  const after = (next: ProblemDraft) => {
    setD(next);
    setDirty(false);
    qc.setQueryData(queryKeys.draft(id), next);
    void qc.invalidateQueries({ queryKey: queryKeys.drafts });
  };
  async function save(): Promise<boolean> {
    if (!d) return false;
    setBusy("save");
    setError(null);
    try {
      after(await api.authorSave(d));
      return true;
    } catch (err) {
      setError(describeError(i18n, err).summary);
      return false;
    } finally {
      setBusy(null);
    }
  }
  async function verify() {
    if (dirty && !(await save())) return;
    setBusy("verify");
    setError(null);
    try {
      setReport(await api.authorVerify(id));
    } catch (err) {
      setError(describeError(i18n, err).summary);
    } finally {
      setBusy(null);
    }
  }
  async function importDesign(naive: boolean) {
    if (dirty && !(await save())) return;
    try {
      const next = await api.authorImportDesign(id, naive);
      if (next) after(next);
    } catch (err) {
      setError(describeError(i18n, err).summary);
    }
  }
  async function fromCanvas(naive: boolean) {
    if (!d) return;
    const design = toDesign(useEditor.getState());
    try {
      after(await api.authorSave(naive ? { ...d, naive: design } : { ...d, reference: design }));
    } catch (err) {
      setError(describeError(i18n, err).summary);
    }
  }
  const canvasCards = useEditor.getState().doc.nodes.length;
  const todo = missing(d);
  const hint = (i: number, es: boolean) => (v: string) => {
    const h = [...(es ? d.hints_es : d.hints)] as [string, string, string];
    h[i] = v;
    edit(es ? { hints_es: h } : { hints: h });
  };
  return (
    <Page
      eyebrow={t("author.eyebrow")}
      title={d.title || d.id}
      actions={
        <>
          <Button variant="outline" asChild>
            <Link to="/author">
              <ArrowLeft aria-hidden />
              {t("author.back")}
            </Link>
          </Button>
          <Button variant="outline" onClick={() => void save()} disabled={!dirty || busy !== null}>
            <Save aria-hidden />
            {dirty ? t("author.save") : t("author.saved")}
          </Button>
          <Button onClick={() => void verify()} disabled={busy !== null}>
            <Play aria-hidden />
            {busy === "verify" ? t("author.verify.busy") : t("author.verify.run")}
          </Button>
        </>
      }
    >
      {error && (
        <p role="alert" className="flex items-center gap-2 well border-destructive p-3 text-sm text-destructive">
          <AlertTriangle aria-hidden className="size-4" />
          {error}
        </p>
      )}
      {(report || todo.length > 0) && (
        <Section id="author-check" title={t("author.check")}>
          {todo.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm" data-testid="author-missing">
              {todo.map((m) => (
                <li key={m} className="flex items-center gap-2">
                  <AlertTriangle aria-hidden className="size-4 text-muted-foreground" />
                  {t(`author.missing.${m}`)}
                </li>
              ))}
            </ul>
          )}
          {report && <VerifyResult r={report} />}
        </Section>
      )}
      <Section id="author-brief" title={t("author.brief.title")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Text label={t("author.brief.name")} value={d.title} onChange={(title) => edit({ title })} />
          <Text label={t("author.brief.nameEs")} value={d.title_es} onChange={(title_es) => edit({ title_es })} />
          <Text label={t("author.brief.teaches")} value={d.teaches} onChange={(teaches) => edit({ teaches })} />
          <Text label={t("author.brief.teachesEs")} value={d.teaches_es} onChange={(teaches_es) => edit({ teaches_es })} />
          <label className="flex flex-col gap-1 text-sm">
            {t("author.brief.difficulty")}
            <select className={SELECT} value={d.difficulty} onChange={(e) => edit({ difficulty: e.target.value as Difficulty })}>
              {(["easy", "medium", "hard"] as const).map((x) => (
                <option key={x} value={x}>
                  {t(`problems.difficulty.${x}`)}
                </option>
              ))}
            </select>
          </label>
          <Text label={t("author.brief.tags")} value={(d.tags ?? []).join(", ")} onChange={(v) => edit({ tags: v.split(",").map((s) => s.trim()).filter(Boolean) })} />
          <Text area label={t("author.brief.statement")} value={d.statement} onChange={(statement) => edit({ statement })} />
          <Text area label={t("author.brief.statementEs")} value={d.statement_es} onChange={(statement_es) => edit({ statement_es })} />
          {[0, 1, 2].map((i) => (
            <div key={i} className="contents">
              <Text area label={t("author.brief.hint", { n: i + 1 })} value={d.hints[i]} onChange={hint(i, false)} />
              <Text area label={t("author.brief.hintEs", { n: i + 1 })} value={d.hints_es[i]} onChange={hint(i, true)} />
            </div>
          ))}
          <Text area label={t("author.brief.editorial")} value={d.editorial} onChange={(editorial) => edit({ editorial })} />
          <Text area label={t("author.brief.editorialEs")} value={d.editorial_es} onChange={(editorial_es) => edit({ editorial_es })} />
        </div>
      </Section>
      <div className="grid items-start gap-5 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-5">
      <Section id="author-numbers" title={t("author.numbers.title")}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Num label={t("author.numbers.peak")} value={d.nfr.peak_rps} onChange={(peak_rps) => edit({ nfr: { ...d.nfr, peak_rps } })} />
          <Num label={t("author.numbers.p95")} value={d.nfr.p95_ms} onChange={(p95_ms) => edit({ nfr: { ...d.nfr, p95_ms } })} />
          <Num label={t("author.numbers.availability")} value={d.nfr.availability} onChange={(availability) => edit({ nfr: { ...d.nfr, availability } })} step={0.001} />
          <Num label={t("author.numbers.budget")} value={d.nfr.budget_usd} onChange={(budget_usd) => edit({ nfr: { ...d.nfr, budget_usd } })} />
          <Num label={t("author.numbers.errors")} value={Math.round(d.error_rate * 10000) / 100} onChange={(v) => edit({ error_rate: v / 100 })} />
        </div>
      </Section>
      <Section id="author-traffic" title={t("author.traffic.title")}>
        <ul className="flex flex-col gap-2">
          {d.request_types.map((r, i) => (
            <RequestRow
              key={r.id}
              r={r}
              set={(nr) => edit({ request_types: d.request_types.map((x, j) => (j === i ? nr : x)) })}
              remove={() => edit({ request_types: d.request_types.filter((_, j) => j !== i) })}
            />
          ))}
        </ul>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => edit({ request_types: [...d.request_types, newRequestType(d)] })} disabled={d.request_types.length >= 12}>
            <Plus aria-hidden />
            {t("author.traffic.add")}
          </Button>
          <span className="text-sm text-muted-foreground" data-testid="author-share-total">
            {t("author.traffic.total", { pct: shareTotal(d) })}
          </span>
        </div>
      </Section>
      </div>
      <Section id="author-tests" title={t("author.tests.title")}>
        <p className="text-sm text-muted-foreground">{t("author.tests.body")}</p>
        <ul className="flex flex-col gap-2">
          {d.tests.map((x, i) => (
            <TestRow
              key={x.id}
              x={x}
              set={(nx) => edit({ tests: d.tests.map((y, j) => (j === i ? nx : y)) })}
              remove={() => edit({ tests: d.tests.filter((_, j) => j !== i) })}
            />
          ))}
        </ul>
        <div>
          <Button variant="outline" size="sm" onClick={() => edit({ tests: [...d.tests, newTest(d)] })} disabled={d.tests.length >= 10}>
            <Plus aria-hidden />
            {t("author.tests.add")}
          </Button>
        </div>
      </Section>
      </div>
      <Section id="author-designs" title={t("author.designs.title")}>
        <p className="text-sm text-muted-foreground">{t("author.designs.body")}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {([false, true] as const).map((naive) => {
            const has = naive ? d.naive : d.reference;
            const name = naive ? t("author.designs.naive") : t("author.designs.reference");
            return (
              <div key={String(naive)} className="flex flex-col gap-2 well p-3">
                <span className="flex items-center gap-2 font-semibold">
                  {has ? <CheckCircle2 aria-hidden className="size-4 text-ok" /> : <AlertTriangle aria-hidden className="size-4 text-muted-foreground" />}
                  {name}
                </span>
                {has && <DesignFlow design={has} label={name} hands={false} notes={false} className="h-56 rounded-xl bg-canvas" />}
                <span className="text-sm text-muted-foreground">
                  {has ? t("author.designs.cards", { count: has.nodes.length }) : t("author.designs.none")}
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => void fromCanvas(naive)} disabled={canvasCards === 0} aria-label={`${name}: ${t("author.designs.canvas", { count: canvasCards })}`}>
                    <LayoutGrid aria-hidden />
                    {t("author.designs.canvas", { count: canvasCards })}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => void importDesign(naive)}>
                    <FileInput aria-hidden />
                    {t("author.designs.pick", { name })}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Section>
    </Page>
  );
}

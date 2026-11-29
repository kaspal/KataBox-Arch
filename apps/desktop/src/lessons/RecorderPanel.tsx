// L0 · Lesson recorder panel (Settings → Developer → Lesson recorder; debug builds only).
// "Record step" captures the canvas design, the chosen test or preset and start time, the
// selected cards as focus, and measures the run the way `validate --run` does, so a callout
// starts from the measured number. Steps can be reordered, edited and deleted. "Export lesson"
// writes `content/samples/<id>/` through a Rust command; "Verify" checks the written sample.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDown, ArrowUp, CheckCircle2, ChevronDown, ChevronUp, CircleDot, Pencil, Trash2, XCircle } from "lucide-react";
import type { CalloutMetric, Design, LessonCheck, LessonExport, StepRun } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { useProblemMode } from "@/solve/problem/context";
import { PRESETS } from "@/solve/run/RunControls";
import { useRun } from "@/solve/run/runStore";
import { toDesign, useEditor } from "@/solve/store";
import { defaultTarget, runLabel, sig3, snapshotNameFor, stepKey, toDraft, useRecorder, type RecorderStep } from "./recorderStore";

const METRICS: CalloutMetric[] = ["p95_ms", "error_rate", "throughput_rps", "cost_month", "lost"];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
      <span>{label}</span>
      {children}
    </label>
  );
}

const area = "min-h-14 w-full rounded-md border border-line bg-chip px-2 py-1 text-sm text-foreground";
const select = "h-8 w-full rounded-md border border-line bg-chip px-2 text-sm text-foreground";

/** Measure a step's run on its design, and on the previous step's design (for `before`). */
async function measureStep(step: RecorderStep, prev: RecorderStep | undefined, problem: string | null) {
  if (!step.run) return { measure: null, measureBefore: null };
  const measure = await api.lessonMeasure(step.design, step.run, problem);
  const measureBefore = prev ? await api.lessonMeasure(prev.design, step.run, problem) : null;
  return { measure, measureBefore };
}

function StepEditor({ i }: { i: number }) {
  const { t, i18n } = useTranslation();
  const problem = useProblemMode();
  const steps = useRecorder((s) => s.steps);
  const meta = useRecorder((s) => s.meta);
  const update = useRecorder((s) => s.updateStep);
  const step = steps[i];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!step) return null;
  const set = (patch: Partial<RecorderStep>) => update(i, patch);
  const setRun = (patch: Partial<StepRun>) => set({ run: { ...(step.run ?? { test: null, preset: null, start_s: 0, speed: 1 }), ...patch }, measure: null, measureBefore: null });
  const metric = step.callout?.metric ?? null;
  const measured = metric && step.measure ? step.measure[metric] : null;
  const measuredBefore = metric && step.measureBefore ? step.measureBefore[metric] : null;
  const tests = problem?.brief.tests ?? [];
  const remeasure = async () => {
    setBusy(true);
    setError(null);
    try {
      set(await measureStep(step, steps[i - 1], meta.problem));
    } catch (e) {
      setError(describeError(i18n, e).summary);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-2 rounded-lg border border-line bg-background p-2" data-testid="recorder-editor">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
        <Field label={t("recorder.titleEn")}>
          <Input value={step.title} onChange={(e) => set({ title: e.target.value })} data-testid="recorder-step-title" />
        </Field>
        <Field label={t("recorder.titleEs")}>
          <Input value={step.title_es} onChange={(e) => set({ title_es: e.target.value })} />
        </Field>
        <Field label={t("recorder.captionEn")}>
          <textarea className={area} value={step.caption} onChange={(e) => set({ caption: e.target.value })} data-testid="recorder-step-caption" />
        </Field>
        <Field label={t("recorder.captionEs")}>
          <textarea className={area} value={step.caption_es} onChange={(e) => set({ caption_es: e.target.value })} />
        </Field>
        <Field label={t("recorder.snapshot")}>
          <Input value={step.snapshot} onChange={(e) => set({ snapshot: e.target.value })} className="font-mono" data-testid="recorder-step-snapshot" />
        </Field>
        <Field label={t("recorder.focus")}>
          <div className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-foreground" title={step.focus.join(", ")}>
              {step.focus.length ? step.focus.join(", ") : t("recorder.focusNone")}
            </span>
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              onClick={() => {
                const ids = new Set(step.design.nodes.map((n) => n.id));
                set({ focus: useEditor.getState().selection.filter((id) => ids.has(id)) });
              }}
            >
              {t("recorder.useSelection")}
            </Button>
          </div>
        </Field>
        {tests.length > 0 ? (
          <Field label={t("recorder.test")}>
            <select className={select} value={step.run?.test ?? ""} onChange={(e) => setRun({ test: e.target.value || null, preset: null })} data-testid="recorder-step-test">
              {tests.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.id}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <Field label={t("recorder.preset")}>
            <select className={select} value={step.run?.preset ?? ""} onChange={(e) => setRun({ preset: e.target.value || null, test: null })}>
              {PRESETS.map((p) => (
                <option key={p} value={p}>
                  {t(`run.presets.${p}`)}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label={t("recorder.startS")}>
          <Input type="number" min={0} value={step.run?.start_s ?? 0} onChange={(e) => setRun({ start_s: Math.max(0, Number(e.target.value) || 0) })} />
        </Field>
      </div>
      <div className="grid grid-cols-[repeat(4,minmax(0,1fr))] items-end gap-2">
        <Field label={t("recorder.metric")}>
          <select
            className={select}
            value={metric ?? ""}
            data-testid="recorder-step-metric"
            onChange={(e) => {
              const m = (e.target.value || null) as CalloutMetric | null;
              if (!m) return set({ callout: null });
              const v = step.measure ? sig3(step.measure[m]) : 0;
              set({ callout: { metric: m, before: null, after: v, target: defaultTarget(m, problem?.brief.nfr ?? null) } });
            }}
          >
            <option value="">{t("recorder.metricNone")}</option>
            {METRICS.map((m) => (
              <option key={m} value={m}>
                {t(`player.metric.${m}`)}
              </option>
            ))}
          </select>
        </Field>
        {step.callout && (
          <>
            <Field label={t("recorder.after")}>
              <Input type="number" value={step.callout.after} onChange={(e) => set({ callout: { ...step.callout!, after: Number(e.target.value) } })} data-testid="recorder-step-after" />
            </Field>
            <Field label={t("recorder.before")}>
              <Input
                type="number"
                value={step.callout.before ?? ""}
                disabled={i === 0}
                onChange={(e) => set({ callout: { ...step.callout!, before: e.target.value === "" ? null : Number(e.target.value) } })}
              />
            </Field>
            <Field label={t("recorder.target")}>
              <Input type="number" value={step.callout.target ?? ""} onChange={(e) => set({ callout: { ...step.callout!, target: e.target.value === "" ? null : Number(e.target.value) } })} />
            </Field>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Button size="sm" variant="outline" disabled={busy || !step.run} onClick={() => void remeasure()} data-testid="recorder-measure">
          {busy ? t("recorder.measuring") : t("recorder.measure")}
        </Button>
        {measured !== null && (
          <span className="font-mono" data-testid="recorder-measured">
            {t("recorder.measured", { v: sig3(measured) })}
          </span>
        )}
        {measured !== null && step.callout && step.callout.after !== sig3(measured) && (
          <Button size="sm" variant="ghost" onClick={() => set({ callout: { ...step.callout!, after: sig3(measured) } })}>
            {t("recorder.useMeasured")}
          </Button>
        )}
        {measuredBefore !== null && step.callout && (
          <Button size="sm" variant="ghost" onClick={() => set({ callout: { ...step.callout!, before: sig3(measuredBefore) } })} data-testid="recorder-use-before">
            {t("recorder.useBefore", { v: sig3(measuredBefore) })}
          </Button>
        )}
        {error && <span className="text-destructive">{error}</span>}
      </div>
    </div>
  );
}

function StepRow({ step, i, count }: { step: RecorderStep; i: number; count: number }) {
  const { t } = useTranslation();
  const editing = useRecorder((s) => s.editing === i);
  const { moveStep, removeStep, setEditing } = useRecorder.getState();
  return (
    <li className="grid gap-1" data-testid="recorder-step">
      <div className="flex min-w-0 items-center gap-1 text-sm">
        <span className="w-5 font-mono text-xs text-muted-foreground">{i + 1}.</span>
        <span className="min-w-0 flex-1 truncate">{step.title || t("recorder.untitled")}</span>
        <span className="max-w-[8rem] truncate font-mono text-[11px] text-muted-foreground" title={step.snapshot}>{step.snapshot}</span>
        <span className="max-w-[7rem] truncate font-mono text-[11px] text-muted-foreground" title={runLabel(step.run)}>{runLabel(step.run)}</span>
        <Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label={t("recorder.up")} disabled={i === 0} onClick={() => moveStep(i, -1)}>
          <ArrowUp aria-hidden className="size-3.5" />
        </Button>
        <Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label={t("recorder.down")} disabled={i === count - 1} onClick={() => moveStep(i, 1)}>
          <ArrowDown aria-hidden className="size-3.5" />
        </Button>
        <Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label={t("recorder.edit")} aria-pressed={editing} onClick={() => setEditing(editing ? null : i)}>
          <Pencil aria-hidden className="size-3.5" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="size-7 shrink-0"
          aria-label={t("recorder.show")}
          onClick={() => {
            useEditor.getState().loadUnsaved(step.design);
            useEditor.getState().setSelection(step.focus);
          }}
        >
          <CircleDot aria-hidden className="size-3.5" />
        </Button>
        <Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label={t("recorder.delete")} onClick={() => removeStep(i)}>
          <Trash2 aria-hidden className="size-3.5" />
        </Button>
      </div>
      {editing && <StepEditor i={i} />}
    </li>
  );
}

function CheckTable({ check }: { check: LessonCheck }) {
  const { t } = useTranslation();
  const ok = check.issues.length === 0 && check.callouts.every((c) => c.ok);
  return (
    <div className="grid gap-1 text-xs" data-testid="recorder-check">
      <p className={ok ? "flex items-center gap-1 text-green" : "flex items-center gap-1 text-destructive"}>
        {ok ? <CheckCircle2 aria-hidden className="size-3.5" /> : <XCircle aria-hidden className="size-3.5" />}
        {ok ? t("recorder.verifyOk") : t("recorder.verifyIssues", { n: check.issues.length + check.callouts.filter((c) => !c.ok).length })}
      </p>
      {check.callouts.length > 0 && (
        <table className="w-full font-mono">
          <thead className="text-muted-foreground">
            <tr>
              <th className="text-left font-normal">{t("recorder.step")}</th>
              <th className="text-left font-normal">{t("recorder.metric")}</th>
              <th className="text-right font-normal">{t("recorder.written")}</th>
              <th className="text-right font-normal">{t("recorder.measuredCol")}</th>
              <th className="sr-only">{t("recorder.result")}</th>
            </tr>
          </thead>
          <tbody>
            {check.callouts.map((c) => (
              <tr key={`${c.step}-${c.which}`} data-testid="recorder-check-row">
                <td>
                  {c.step} · {t(`recorder.which.${c.which as "after" | "before"}`)}
                </td>
                <td>{t(`player.metric.${c.metric}`)}</td>
                <td className="text-right">{c.written}</td>
                <td className="text-right">{sig3(c.measured)}</td>
                <td className="pl-1">
                  {c.ok ? <CheckCircle2 aria-label={t("recorder.within")} className="size-3.5 text-green" /> : <XCircle aria-label={t("recorder.outside")} className="size-3.5 text-destructive" />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {check.issues.map((m) => (
        <p key={m} className="break-words text-destructive">
          {m}
        </p>
      ))}
    </div>
  );
}

export function RecorderPanel() {
  const { t, i18n } = useTranslation();
  const problem = useProblemMode();
  const { meta, steps } = useRecorder();
  const { setMeta, addStep, loadDraft, reset } = useRecorder.getState();
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState<null | "record" | "export" | "verify" | "load">(null);
  const [error, setError] = useState<string | null>(null);
  const [exported, setExported] = useState<LessonExport | null>(null);
  const [check, setCheck] = useState<LessonCheck | null>(null);

  const guard = async (what: NonNullable<typeof busy>, f: () => Promise<void>) => {
    setBusy(what);
    setError(null);
    try {
      await f();
    } catch (e) {
      const d = describeError(i18n, e);
      setError(d.detail ? `${d.summary} ${d.detail}` : d.summary);
    } finally {
      setBusy(null);
    }
  };

  const record = () =>
    guard("record", async () => {
      const ed = useEditor.getState();
      const design: Design = toDesign(ed);
      const ids = new Set(design.nodes.map((n) => n.id));
      const run = useRun.getState();
      const startS = run.frame ? Math.max(0, Math.floor(run.frame.tMs / 1000)) : 0;
      const stepRun: StepRun = problem
        ? { test: run.problemTest?.test_id ?? problem.brief.tests.find((x) => !x.hidden)?.id ?? null, preset: null, start_s: startS, speed: 1 }
        : { test: null, preset: run.preset, start_s: startS, speed: 1 };
      if (problem && !meta.problem) setMeta({ problem: problem.id });
      const problemId = problem?.id ?? meta.problem;
      const step: RecorderStep = {
        key: stepKey(),
        design,
        snapshot: snapshotNameFor(design, steps),
        title: "",
        title_es: "",
        caption: "",
        caption_es: "",
        focus: ed.selection.filter((id) => ids.has(id)),
        camera: null,
        run: stepRun,
        callout: null,
        measure: null,
        measureBefore: null,
      };
      const m = await measureStep(step, steps[steps.length - 1], problemId ?? null);
      const target = defaultTarget("p95_ms", problem?.brief.nfr ?? null);
      addStep({ ...step, ...m, callout: m.measure ? { metric: "p95_ms", before: null, after: sig3(m.measure.p95_ms), target } : null });
    });

  return (
    <aside
      aria-label={t("recorder.title")}
      className="absolute bottom-3 right-3 z-30 flex max-h-[80%] w-[34rem] flex-col rounded-xl border-[1.5px] border-ol bg-card shadow-lg"
      data-testid="lesson-recorder"
    >
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <span className="size-2.5 rounded-full bg-terracotta" aria-hidden />
        <h2 className="flex-1 font-display text-sm font-bold">{t("recorder.title")}</h2>
        <span className="font-mono text-xs text-muted-foreground">{t("recorder.steps", { count: steps.length })}</span>
        <Button size="icon" variant="ghost" className="size-7" aria-label={open ? t("recorder.collapse") : t("recorder.expand")} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <ChevronDown aria-hidden className="size-4" /> : <ChevronUp aria-hidden className="size-4" />}
        </Button>
      </div>
      {open && (
        <div className="grid min-h-0 gap-3 overflow-y-auto overflow-x-hidden p-3">
          <div className="grid grid-cols-[minmax(0,1fr)_5rem_auto] items-end gap-2">
            <Field label={t("recorder.id")}>
              <Input value={meta.id} onChange={(e) => setMeta({ id: e.target.value.trim() })} className="font-mono" placeholder="news-feed-fan-out" data-testid="recorder-id" />
            </Field>
            <Field label={t("recorder.number")}>
              <Input type="number" min={1} value={meta.number || ""} onChange={(e) => setMeta({ number: Number(e.target.value) || 0 })} data-testid="recorder-number" />
            </Field>
            <Button size="sm" variant="outline" disabled={!meta.id || busy !== null} onClick={() => void guard("load", async () => loadDraft(await api.lessonLoad(meta.id)))}>
              {t("recorder.load")}
            </Button>
            <Field label={t("recorder.titleEn")}>
              <Input value={meta.title} onChange={(e) => setMeta({ title: e.target.value })} data-testid="recorder-title" />
            </Field>
            <div className="col-span-2">
              <Field label={t("recorder.titleEs")}>
                <Input value={meta.title_es} onChange={(e) => setMeta({ title_es: e.target.value })} />
              </Field>
            </div>
            <Field label={t("recorder.summaryEn")}>
              <textarea className={area} value={meta.summary} onChange={(e) => setMeta({ summary: e.target.value })} />
            </Field>
            <div className="col-span-2">
              <Field label={t("recorder.summaryEs")}>
                <textarea className={area} value={meta.summary_es} onChange={(e) => setMeta({ summary_es: e.target.value })} />
              </Field>
            </div>
            <Field label={t("recorder.problem")}>
              <Input value={meta.problem ?? ""} onChange={(e) => setMeta({ problem: e.target.value.trim() || null })} className="font-mono" />
            </Field>
          </div>

          {steps.length ? (
            <ol className="grid gap-1.5" aria-label={t("recorder.stepList")}>
              {steps.map((s, i) => (
                <StepRow key={s.key} step={s} i={i} count={steps.length} />
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">{t("recorder.empty")}</p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => void record()} disabled={busy !== null} data-testid="recorder-record">
              {busy === "record" ? t("recorder.measuring") : t("recorder.record")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy !== null || !steps.length || !meta.id}
              data-testid="recorder-export"
              onClick={() =>
                void guard("export", async () => {
                  setCheck(null);
                  setExported(await api.lessonExport(toDraft(meta, steps)));
                })
              }
            >
              {t("recorder.export")}
            </Button>
            <Button size="sm" variant="outline" disabled={busy !== null || !meta.id} data-testid="recorder-verify" onClick={() => void guard("verify", async () => setCheck(await api.lessonVerify(meta.id)))}>
              {busy === "verify" ? t("recorder.verifying") : t("recorder.verify")}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => (reset(), setExported(null), setCheck(null))}>
              {t("recorder.clear")}
            </Button>
          </div>
          {exported && (
            <p className="text-xs text-muted-foreground" data-testid="recorder-exported">
              {t("recorder.exported", { count: exported.files.length, dir: exported.dir })}
            </p>
          )}
          {check && <CheckTable check={check} />}
          {error && (
            <p role="alert" className="break-words text-xs text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
    </aside>
  );
}

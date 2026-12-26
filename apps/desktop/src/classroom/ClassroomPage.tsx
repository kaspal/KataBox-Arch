// N6 /classroom: assignments and hand-ins as files, with no server and no network. A teacher
// writes an assignment and saves it as a .kbclass file. A student imports it, solves it, and
// saves a hand-in (.kbhandin) with each design and what it measured. The teacher imports
// hand-ins, and Rust judges every design again, so the table shows what the designs earn.
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleDashed, CircleDot, FileDown, FileUp, GraduationCap, ShieldAlert, ShieldCheck, Trash2, XCircle } from "lucide-react";
import type { AssignmentView, ClassItem, HandInImport } from "@/bindings";
import { chip } from "@/components/chip";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { contentLang, pick } from "@/lib/lang";
import { queryKeys, useAssignments, useClassResults, useProblems, useSamples } from "@/lib/queries";
import { cn } from "@/lib/utils";

type Role = "student" | "teacher";

function useError() {
  const { i18n } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const run = async (f: () => Promise<unknown>) => {
    setError(null);
    try {
      await f();
    } catch (err) {
      setError(describeError(i18n, err).summary);
    }
  };
  return { error, run, setError };
}

function Alert({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
      <XCircle aria-hidden className="size-4" />
      {text}
    </p>
  ) : null;
}

function StatusMark({ status }: { status: string }) {
  const { t } = useTranslation();
  const Icon = status === "solved" ? CheckCircle2 : status === "attempted" ? CircleDot : CircleDashed;
  return (
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      <Icon aria-hidden className={cn("size-4", status === "solved" && "text-ok")} />
      {t(`classroom.status.${status as "solved" | "attempted" | "new"}`)}
    </span>
  );
}

function itemTitle(item: ClassItem, es: boolean): string | null {
  return (es ? item.title_es : item.title) ?? null;
}

function Items({ items }: { items: ClassItem[] }) {
  const { t, i18n } = useTranslation();
  const es = i18n.language.startsWith("es");
  return (
    <ul className="flex flex-col gap-1">
      {items.map((it) => {
        const title = itemTitle(it, es);
        const twist = it.problem_id.includes("~");
        return (
          <li key={it.problem_id} className="flex flex-wrap items-center gap-3 text-sm" data-testid="class-item">
            {title ? (
              <Link to="/problems/$id" params={{ id: it.problem_id }} className="font-semibold hover:underline">
                {title}
              </Link>
            ) : (
              <span className="font-mono text-muted-foreground">{it.problem_id}</span>
            )}
            {twist && <span className="well rounded-full px-2 text-xs">{t("classroom.twist")}</span>}
            {title ? <StatusMark status={it.status} /> : <span className="text-xs text-destructive">{t("classroom.notInstalled")}</span>}
          </li>
        );
      })}
    </ul>
  );
}

function Head({ v }: { v: AssignmentView }) {
  const { t, i18n } = useTranslation();
  const a = v.assignment;
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-xl font-[750]">{a.title}</h3>
      {a.due && <p className="text-sm text-muted-foreground">{t("classroom.due", { date: new Date(`${a.due}T00:00:00`).toLocaleDateString(i18n.language) })}</p>}
      {a.note && <p className="whitespace-pre-wrap text-sm">{a.note}</p>}
    </div>
  );
}

// --- Student ----------------------------------------------------------------------------

function StudentAssignment({ v }: { v: AssignmentView }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem("classroom.name") ?? "";
    } catch {
      return "";
    }
  });
  const [notice, setNotice] = useState<string | null>(null);
  const { error, run } = useError();
  const samples = useSamples();
  const solved = v.items.filter((i) => i.status === "solved").length;
  const saveHandIn = () =>
    run(async () => {
      try {
        localStorage.setItem("classroom.name", name.trim());
      } catch {
        /* a convenience only */
      }
      const out = await api.classSaveHandin(v.assignment.id, name.trim());
      if (out) setNotice(t("classroom.handin.saved", { path: out[0], count: out[1] }));
    });
  return (
    <li className="panel flex flex-col gap-4 p-6" data-testid="class-assignment">
      <Head v={v} />
      <Items items={v.items} />
      {(v.assignment.lessons?.length ?? 0) > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t("classroom.lessons")}</span>
          {(v.assignment.lessons ?? []).map((id) => (
            <Link key={id} to="/samples/$id" params={{ id }} className="underline">
              {samples.data?.find((s) => s.id === id)?.title ?? id}
            </Link>
          ))}
        </div>
      )}
      <form
        className="flex flex-wrap items-end gap-3 border-t pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          void saveHandIn();
        }}
      >
        <label className="flex min-w-56 flex-col gap-1 text-sm">
          {t("classroom.handin.name")}
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <Button type="submit" disabled={!name.trim() || solved === 0}>
          <FileDown aria-hidden />
          {t("classroom.handin.save")}
        </Button>
        <span className="text-sm text-muted-foreground">{t("classroom.handin.progress", { solved, total: v.items.length })}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ml-auto"
          aria-label={t("classroom.remove", { title: v.assignment.title })}
          onClick={() =>
            void run(async () => {
              if (!window.confirm(t("classroom.removeConfirm", { title: v.assignment.title }))) return;
              await api.classDelete(v.assignment.id, "student");
              await qc.invalidateQueries({ queryKey: queryKeys.assignments("student") });
            })
          }
        >
          <Trash2 aria-hidden />
        </Button>
      </form>
      {notice && <p role="status" className="text-sm">{notice}</p>}
      <Alert text={error} />
    </li>
  );
}

function StudentTab() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const list = useAssignments("student");
  const { error, run } = useError();
  return (
    <section aria-labelledby="class-student" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p id="class-student" className="max-w-2xl text-muted-foreground">
          {t("classroom.student.intro")}
        </p>
        <Button
          onClick={() =>
            void run(async () => {
              const v = await api.classImportAssignment();
              if (v) await qc.invalidateQueries({ queryKey: queryKeys.assignments("student") });
            })
          }
        >
          <FileUp aria-hidden />
          {t("classroom.student.import")}
        </Button>
      </div>
      <Alert text={error} />
      {list.error ? (
        <Alert text={describeError(i18n, list.error).summary} />
      ) : !list.data ? (
        <Skeleton className="h-40 w-full" />
      ) : list.data.length === 0 ? (
        <EmptyState icon={GraduationCap} kinds={["client", "lb", "app", "sql"]} title={t("classroom.student.emptyTitle")} body={t("classroom.student.emptyBody")} />
      ) : (
        <ul className="grid items-start gap-5 xl:grid-cols-2">
          {list.data.map((v) => (
            <StudentAssignment key={v.assignment.id} v={v} />
          ))}
        </ul>
      )}
    </section>
  );
}

// --- Teacher ----------------------------------------------------------------------------

function NewAssignment() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const problems = useProblems();
  const samples = useSamples();
  const es = i18n.language.startsWith("es");
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [due, setDue] = useState("");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [lessons, setLessons] = useState<string[]>([]);
  const { error, run } = useError();
  const options = useMemo(() => {
    const out: { id: string; label: string }[] = [];
    for (const p of problems.data ?? []) {
      const name = pick(contentLang(i18n.language), p.title_en, p.title_es, p.title_pt);
      out.push({ id: p.id, label: name });
      for (const tw of p.twists) out.push({ id: `${p.id}~${tw}`, label: `${name} · ${t("classroom.twist")} ${tw}` });
    }
    return out;
  }, [problems.data, es, t]);
  const needle = q.trim().toLowerCase();
  const shown = needle ? options.filter((o) => `${o.label} ${o.id}`.toLowerCase().includes(needle)).slice(0, 30) : [];
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const create = () =>
    run(async () => {
      await api.classCreate({ title, note, due: due || null, problems: picked, lessons });
      setTitle("");
      setNote("");
      setDue("");
      setPicked([]);
      setLessons([]);
      await qc.invalidateQueries({ queryKey: queryKeys.assignments("teacher") });
    });
  return (
    <form
      className="panel flex flex-col gap-4 p-6"
      aria-labelledby="class-new"
      onSubmit={(e) => {
        e.preventDefault();
        void create();
      }}
    >
      <h2 id="class-new" className="text-xl font-[750]">
        {t("classroom.teacher.new")}
      </h2>
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <label className="flex flex-col gap-1 text-sm">
          {t("classroom.teacher.title")}
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("classroom.teacher.due")}
          <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        {t("classroom.teacher.note")}
        <textarea className="min-h-20 rounded-[13px] border border-card-line bg-muted px-3 py-2 text-sm" value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm">{t("classroom.teacher.problems", { count: picked.length })}</legend>
        {picked.length > 0 && (
          <ul className="flex flex-wrap gap-2" data-testid="class-picked">
            {picked.map((id) => (
              <li key={id}>
                <Button type="button" variant="outline" size="xs" onClick={() => setPicked(toggle(picked, id))} aria-label={t("classroom.teacher.unpick", { name: options.find((o) => o.id === id)?.label ?? id })}>
                  {options.find((o) => o.id === id)?.label ?? id}
                  <XCircle aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("classroom.teacher.search")} aria-label={t("classroom.teacher.search")} />
        {shown.length > 0 && (
          <ul className="flex max-h-60 flex-col gap-1 overflow-auto well p-2">
            {shown.map((o) => (
              <li key={o.id}>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4" checked={picked.includes(o.id)} onChange={() => setPicked(toggle(picked, o.id))} />
                  {o.label}
                </label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>
      {(samples.data?.length ?? 0) > 0 && (
        <details>
          <summary className="cursor-pointer text-sm">{t("classroom.teacher.lessons", { count: lessons.length })}</summary>
          <ul className="mt-2 grid max-h-60 gap-1 overflow-auto sm:grid-cols-2">
            {samples.data!.map((s) => (
              <li key={s.id}>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4" checked={lessons.includes(s.id)} onChange={() => setLessons(toggle(lessons, s.id))} />
                  {es ? s.title_es : s.title}
                </label>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div>
        <Button type="submit" disabled={!title.trim() || picked.length === 0}>
          <GraduationCap aria-hidden />
          {t("classroom.teacher.create")}
        </Button>
      </div>
      <Alert text={error} />
    </form>
  );
}

function Results({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const res = useClassResults(id);
  const es = i18n.language.startsWith("es");
  if (res.error) return <Alert text={describeError(i18n, res.error).summary} />;
  if (!res.data) return <Skeleton className="h-24 w-full" />;
  if (res.data.rows.length === 0) return <p className="text-sm text-muted-foreground">{t("classroom.results.none")}</p>;
  const money = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" data-testid="class-results">
        <caption className="sr-only">{t("classroom.results.caption", { title: res.data.assignment.title })}</caption>
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th scope="col" className="py-2 pr-4">{t("classroom.results.student")}</th>
            <th scope="col" className="py-2 pr-4">{t("classroom.results.check")}</th>
            {res.data.items.map((it) => (
              <th key={it.problem_id} scope="col" className="py-2 pr-4">
                {itemTitle(it, es) ?? it.problem_id}
              </th>
            ))}
            <th scope="col" className="py-1">{t("classroom.results.total")}</th>
          </tr>
        </thead>
        <tbody>
          {res.data.rows.map((r) => (
            <tr key={r.student} className="border-b last:border-0">
              <th scope="row" className="py-2 pr-4 text-left font-semibold">{r.student}</th>
              <td className="py-2 pr-4">
                <span className={cn("flex items-center gap-1", r.verified ? "text-ok" : "text-destructive")}>
                  {r.verified ? <ShieldCheck aria-hidden className="size-4" /> : <ShieldAlert aria-hidden className="size-4" />}
                  {r.verified ? t("classroom.results.verified") : t("classroom.results.mismatch")}
                </span>
              </td>
              {r.cells.map((c, i) => (
                <td key={res.data.items[i]?.problem_id ?? i} className="py-2 pr-4">
                  {c ? (
                    <span className="flex flex-col">
                      <span className="flex items-center gap-1">
                        {c.found.verdict === "accepted" ? <CheckCircle2 aria-hidden className="size-4 text-ok" /> : <XCircle aria-hidden className="size-4 text-destructive" />}
                        {t(`results.verdict.${c.found.verdict}` as "results.verdict.accepted", { defaultValue: c.found.verdict })} · {c.found.score}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {money.format(c.found.cost_month)} · p95 {Math.round(c.found.p95_ms)} ms{c.matches ? "" : ` · ${t("classroom.results.claimDiffers")}`}
                      </span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">{t("classroom.results.missing")}</span>
                  )}
                </td>
              ))}
              <td className="py-1">{t("classroom.results.totalCell", { solved: r.solved, total: res.data.items.length, score: r.total_score })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TeacherAssignment({ v }: { v: AssignmentView }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { error, run } = useError();
  const [notice, setNotice] = useState<string | null>(null);
  const [imports, setImports] = useState<HandInImport[]>([]);
  const id = v.assignment.id;
  return (
    <li className="panel flex flex-col gap-4 p-6" data-testid="class-assignment">
      <Head v={v} />
      <Items items={v.items} />
      <div className="flex flex-wrap gap-2 border-t pt-3">
        <Button
          variant="outline"
          onClick={() =>
            void run(async () => {
              const path = await api.classSaveAssignment(id);
              if (path) setNotice(t("classroom.teacher.saved", { path }));
            })
          }
        >
          <FileDown aria-hidden />
          {t("classroom.teacher.save")}
        </Button>
        <Button
          onClick={() =>
            void run(async () => {
              const out = await api.classImportHandins();
              if (!out) return;
              setImports(out);
              await qc.invalidateQueries({ queryKey: queryKeys.classResults(id) });
              await qc.invalidateQueries({ queryKey: queryKeys.assignments("teacher") });
            })
          }
        >
          <FileUp aria-hidden />
          {t("classroom.teacher.import")}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          aria-label={t("classroom.remove", { title: v.assignment.title })}
          onClick={() =>
            void run(async () => {
              if (!window.confirm(t("classroom.removeConfirmTeacher", { title: v.assignment.title }))) return;
              await api.classDelete(id, "teacher");
              await qc.invalidateQueries({ queryKey: queryKeys.assignments("teacher") });
            })
          }
        >
          <Trash2 aria-hidden />
        </Button>
      </div>
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {imports.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm" data-testid="class-imports">
          {imports.map((r) => (
            <li key={r.file} className="flex items-center gap-2">
              {r.error ? <XCircle aria-hidden className="size-4 text-destructive" /> : r.verified ? <ShieldCheck aria-hidden className="size-4 text-ok" /> : <ShieldAlert aria-hidden className="size-4 text-destructive" />}
              {r.error
                ? t("classroom.teacher.importFailed", { file: r.file, reason: t(`errors.${r.error}` as "errors.not_found", { defaultValue: r.error }) })
                : r.verified
                  ? t("classroom.teacher.imported", { file: r.file, student: r.student })
                  : t("classroom.teacher.importedMismatch", { file: r.file, student: r.student })}
            </li>
          ))}
        </ul>
      )}
      <h4 className="font-semibold">{t("classroom.results.title", { count: v.handins })}</h4>
      <Results id={id} />
      <Alert text={error} />
    </li>
  );
}

function TeacherTab() {
  const { t, i18n } = useTranslation();
  const list = useAssignments("teacher");
  return (
    <section aria-labelledby="class-teacher" className="flex flex-col gap-4">
      <p id="class-teacher" className="max-w-2xl text-muted-foreground">
        {t("classroom.teacher.intro")}
      </p>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <NewAssignment />
      {list.error ? (
        <Alert text={describeError(i18n, list.error).summary} />
      ) : !list.data ? (
        <Skeleton className="h-40 w-full" />
      ) : list.data.length === 0 ? (
        <EmptyState icon={GraduationCap} kinds={["client", "gateway", "queue", "worker"]} title={t("classroom.teacher.emptyTitle")} body={t("classroom.teacher.emptyBody")} />
      ) : (
        <ul className="flex min-w-0 flex-col gap-5">
          {list.data.map((v) => (
            <TeacherAssignment key={v.assignment.id} v={v} />
          ))}
        </ul>
      )}
      </div>
    </section>
  );
}

export function ClassroomPage() {
  const { t } = useTranslation();
  const [role, setRole] = useState<Role>("student");
  return (
    <Page eyebrow={t("classroom.eyebrow")} title={t("classroom.title")}>
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label={t("classroom.roles")}>
        {(["student", "teacher"] as const).map((r) => (
          <button key={r} type="button" role="tab" aria-selected={role === r} className={chip(role === r)} onClick={() => setRole(r)}>
            {t(`classroom.role.${r}`)}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{t("classroom.offline")}</p>
      {role === "student" ? <StudentTab /> : <TeacherTab />}
    </Page>
  );
}

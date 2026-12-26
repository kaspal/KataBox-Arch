// N5 /author: problems the user writes in the app. A draft lives in the data folder; Verify
// checks it like a built-in problem and Export packs the chosen drafts as a `.kbpack` anyone
// can install from Settings → Content packs. No Developer setting is needed.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleDashed, FilePlus2, PackageOpen, PencilLine, Trash2 } from "lucide-react";
import type { AuthorPack } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { queryKeys, useDrafts } from "@/lib/queries";
import { idFromTitle, validId } from "./draft";

function NewDraft() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const id = idFromTitle(title);
  const ok = validId(id);
  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!ok) return;
    try {
      const d = await api.authorNew(id);
      await api.authorSave({ ...d, title: title.trim() });
      await qc.invalidateQueries({ queryKey: queryKeys.drafts });
      void navigate({ to: "/author/$id", params: { id } });
    } catch (err) {
      setError(describeError(i18n, err).summary);
    }
  }
  return (
    <form onSubmit={create} className="panel flex flex-col gap-3 p-6" aria-labelledby="author-new">
      <h2 id="author-new" className="text-xl font-[750]">
        {t("author.new.title")}
      </h2>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-64 flex-1 flex-col gap-1 text-sm">
          {t("author.new.name")}
          <Input value={title} onChange={(e) => { setTitle(e.target.value); setError(null); }} placeholder={t("author.new.placeholder")} />
        </label>
        <Button type="submit" disabled={!ok}>
          <FilePlus2 aria-hidden />
          {t("author.new.create")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground" data-testid="author-new-id">
        {title.trim() ? (ok ? t("author.new.id", { id }) : t("author.new.badId")) : t("author.new.hint")}
      </p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  );
}

function ExportForm({ ids, onDone }: { ids: string[]; onDone: (msg: string) => void }) {
  const { t, i18n } = useTranslation();
  const [info, setInfo] = useState<AuthorPack>({ id: "my-problems", name: "", author: "", version: "1.0.0", licence: "CC-BY-4.0" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = (k: keyof AuthorPack, label: string) => (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <Input value={info[k]} onChange={(e) => setInfo({ ...info, [k]: e.target.value })} />
    </label>
  );
  const ready = validId(info.id) && info.name.trim() && info.author.trim() && /^\d+\.\d+\.\d+$/.test(info.version) && info.licence.trim() && ids.length > 0;
  async function exportPack(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const out = await api.authorExport(ids, info);
      if (out) onDone(t("author.export.done", { path: out[0], sha: out[1].slice(0, 12) }));
    } catch (err) {
      setError(describeError(i18n, err).summary);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={exportPack} className="panel flex flex-col gap-4 p-6" aria-labelledby="author-export">
      <h2 id="author-export" className="text-xl font-[750]">
        {t("author.export.title", { count: ids.length })}
      </h2>
      <p className="text-sm text-muted-foreground">{t("author.export.body")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {field("id", t("author.export.id"))}
        {field("name", t("author.export.name"))}
        {field("author", t("author.export.author"))}
        {field("version", t("author.export.version"))}
        {field("licence", t("author.export.licence"))}
      </div>
      <div>
        <Button type="submit" disabled={!ready || busy}>
          <PackageOpen aria-hidden />
          {busy ? t("author.export.busy") : t("author.export.save")}
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  );
}

export function AuthorPage() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const drafts = useDrafts();
  const [picked, setPicked] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const es = i18n.language.startsWith("es");
  async function remove(id: string) {
    if (!window.confirm(t("author.deleteConfirm", { id }))) return;
    await api.authorDelete(id);
    setPicked((p) => p.filter((x) => x !== id));
    await qc.invalidateQueries({ queryKey: queryKeys.drafts });
  }
  return (
    <Page eyebrow={t("author.eyebrow")} title={t("author.title")}>
      <p className="max-w-3xl text-muted-foreground">{t("author.intro")}</p>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-5 xl:col-start-2 xl:row-start-1">
          <NewDraft />
          {picked.length > 0 && <ExportForm ids={picked} onDone={setNotice} />}
        </div>
        {drafts.error ? (
          <EmptyState icon={PencilLine} title={t("guide.unavailable")} body={describeError(i18n, drafts.error).summary} />
        ) : !drafts.data ? (
          <Skeleton className="h-40 w-full" />
        ) : drafts.data.length === 0 ? (
          <EmptyState icon={PencilLine} kinds={["client", "lb", "app", "cache", "sql"]} title={t("author.empty.title")} body={t("author.empty.body")} />
        ) : (
          <section aria-labelledby="author-drafts" className="panel flex min-w-0 flex-col gap-3 p-6">
            <h2 id="author-drafts" className="text-xl font-[750]">
              {t("author.drafts")}
            </h2>
            <ul className="flex flex-col gap-2">
              {drafts.data.map((d) => {
                const title = (es ? d.title_es || d.title : d.title || d.title_es) || d.id;
                const designs = d.has_reference && d.has_naive;
                return (
                  <li key={d.id} className="well flex flex-wrap items-center gap-4 px-4 py-3" data-testid="author-draft">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={picked.includes(d.id)}
                      onChange={(e) => setPicked((p) => (e.target.checked ? [...p, d.id] : p.filter((x) => x !== d.id)))}
                      aria-label={t("author.pick", { title })}
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <Link to="/author/$id" params={{ id: d.id }} className="truncate text-[15px] font-semibold hover:underline">
                        {title}
                      </Link>
                      <span className="font-mono text-xs text-muted-foreground">{d.id}</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      {designs ? <CheckCircle2 aria-hidden className="size-4 text-ok" /> : <CircleDashed aria-hidden className="size-4" />}
                      {designs ? t("author.designsReady") : t("author.designsMissing")}
                    </span>
                    <Button variant="ghost" size="icon-sm" onClick={() => void remove(d.id)} aria-label={t("author.delete", { title })}>
                      <Trash2 aria-hidden />
                    </Button>
                  </li>
                );
              })}
            </ul>
            {notice && (
              <p role="status" className="well p-3 text-sm">
                {notice}
              </p>
            )}
            {picked.length === 0 && <p className="text-sm text-muted-foreground">{t("author.pickHint")}</p>}
          </section>
        )}
      </div>
    </Page>
  );
}

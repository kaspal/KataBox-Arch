// Settings → Data (U3, ADR 0015), like KataBox's: export progress to one file and import one
// back (a preview first, then a merge where the newer record wins), and automatic backups to a
// folder the user picks. Every dialog opens in Rust; the page never sees a path except the
// chosen backup folder, which it shows.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FolderOpen, HardDriveDownload, Upload } from "lucide-react";
import type { BackupStatus, ImportPreview, TransferCounts } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";

export const EVERY_DAYS = [1, 3, 7, 14, 30] as const;
export const KEEP = [3, 5, 10, 20] as const;

function when(ms: number, lang: string) {
  return new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ms));
}

function ErrorLine({ error }: { error: unknown }) {
  const { i18n } = useTranslation();
  return (
    <p role="alert" className="text-sm text-terracotta-ink" data-testid="data-error">
      {describeError(i18n, error).summary}
    </p>
  );
}

export function DataBody() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const backup = useQuery({ queryKey: ["backup-status"], queryFn: api.backupStatus });
  const setStatus = (s: BackupStatus | null) => {
    if (s) qc.setQueryData(["backup-status"], s);
  };
  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await job();
    } catch (e) {
      setError(e);
      void qc.invalidateQueries({ queryKey: ["backup-status"] });
    } finally {
      setBusy(false);
    }
  };
  const total = (c: TransferCounts) => Object.values(c).reduce((a, b) => a + b, 0);
  const b = backup.data;
  const cancel = () => {
    if (preview) void api.importCancel(preview.id).catch(() => {});
    setPreview(null);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3" data-testid="data-transfer">
        <h3 className="font-semibold">{t("data.transfer")}</h3>
        <p className="max-w-2xl text-sm text-muted-foreground">{t("data.intro")}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const c = await api.exportProgress();
                if (c) setNotice(t("data.exported", { count: total(c) }));
              })
            }
          >
            <Download aria-hidden />
            {t("data.export")}
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const p = await api.importPreview();
                if (p) setPreview(p);
              })
            }
          >
            <Upload aria-hidden />
            {t("data.import")}
          </Button>
        </div>
      </div>

      <div className="space-y-3 border-t border-line pt-5" data-testid="data-backups">
        <h3 className="font-semibold">{t("data.backups")}</h3>
        <p className="max-w-2xl text-sm text-muted-foreground">{t("data.backupsIntro")}</p>
        <div className="grid grid-cols-[11rem_1fr] items-center gap-x-6 gap-y-3 text-sm">
          <span className="text-muted-foreground">{t("data.folder")}</span>
          <span className="flex flex-wrap items-center gap-2">
            <span className="select-all break-all font-mono text-xs" data-testid="backup-folder">
              {b?.folder ?? t("data.folderNone")}
            </span>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(async () => setStatus(await api.chooseBackupFolder()))}>
              <FolderOpen aria-hidden />
              {t("data.chooseFolder")}
            </Button>
            {b?.folder && (
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run(async () => setStatus(await api.clearBackupFolder()))}>
                {t("data.turnOff")}
              </Button>
            )}
          </span>
          <span className="text-muted-foreground">{t("data.every")}</span>
          <Select
            value={String(b?.every_days ?? 7)}
            disabled={!b}
            onValueChange={(v) => void run(async () => setStatus(await api.setBackupOptions(Number(v), b?.keep ?? 5)))}
          >
            <SelectTrigger className="w-48 bg-chip" aria-label={t("data.every")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EVERY_DAYS.map((d) => (
                <SelectItem key={d} value={String(d)}>
                  {t("data.everyValue", { count: d })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-muted-foreground">{t("data.keep")}</span>
          <Select
            value={String(b?.keep ?? 5)}
            disabled={!b}
            onValueChange={(v) => void run(async () => setStatus(await api.setBackupOptions(b?.every_days ?? 7, Number(v))))}
          >
            <SelectTrigger className="w-48 bg-chip" aria-label={t("data.keep")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KEEP.map((k) => (
                <SelectItem key={k} value={String(k)}>
                  {t("data.keepValue", { count: k })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-muted-foreground">{t("data.last")}</span>
          <span data-testid="backup-last">
            {b?.last ? when(b.last, i18n.language) : t("data.never")}
            {b?.folder && b.next_due ? ` · ${t("data.next", { when: when(Math.max(b.next_due, Date.now()), i18n.language) })}` : ""}
          </span>
        </div>
        {b?.error && (
          <p role="alert" className="text-sm text-terracotta-ink" data-testid="backup-error">
            {t("data.backupFailed", { reason: b.error })}
          </p>
        )}
        <Button
          variant="outline"
          disabled={busy || !b?.folder}
          onClick={() =>
            void run(async () => {
              setStatus(await api.backupNow());
              setNotice(t("data.backedUp"));
            })
          }
        >
          <HardDriveDownload aria-hidden />
          {t("data.backupNow")}
        </Button>
      </div>

      {notice && (
        <p role="status" className="text-sm" data-testid="data-notice">
          {notice}
        </p>
      )}
      {error !== null && <ErrorLine error={error} />}

      <Dialog open={preview !== null} onOpenChange={(open) => !open && cancel()}>
        <DialogContent className="sm:max-w-md" data-testid="import-preview">
          <DialogHeader>
            <DialogTitle>{t("data.previewTitle")}</DialogTitle>
            {preview && (
              <DialogDescription>
                {t("data.previewFrom", {
                  date: new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" }).format(new Date(preview.exported_at)),
                  version: preview.app_version,
                })}
              </DialogDescription>
            )}
          </DialogHeader>
          {preview && (
            <>
              <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
                {(Object.entries(preview.counts) as [keyof TransferCounts, number][])
                  .filter(([, n]) => n > 0)
                  .map(([kind, n]) => (
                    <div key={kind} className="contents">
                      <dt className="text-muted-foreground">{t(`data.kinds.${kind}`)}</dt>
                      <dd className="text-right font-mono">{n}</dd>
                    </div>
                  ))}
              </dl>
              <p className="text-sm">{preview.conflicts > 0 ? t("data.conflicts", { count: preview.conflicts }) : t("data.noConflicts")}</p>
            </>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={cancel}>
              {t("data.cancel")}
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  if (!preview) return;
                  const r = await api.importApply(preview.id);
                  setPreview(null);
                  setNotice(t("data.imported", { added: r.added, updated: r.updated, unchanged: r.unchanged }));
                  await qc.invalidateQueries();
                })
              }
            >
              {t("data.apply")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

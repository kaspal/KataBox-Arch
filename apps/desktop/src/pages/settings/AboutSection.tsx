// Settings → About (U3), like KataBox's: the version, the content that ships, the data folder,
// licences and the bundled third-party notices, the documentation and changelog addresses (to
// copy: the app opens no browser), the keyboard shortcuts, and Copy diagnostics (shown first,
// then copied; versions and counts only).
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { PREVIEW } from "@/lib/build";
import { describeError } from "@/lib/errors";
import { useLessonIndex } from "@/lib/queries";

export const DOCS_URL = "https://github.com/kaspal/KataBox-Arch/blob/main/docs/user-guide.md";
export const CHANGELOG_URL = "https://github.com/kaspal/KataBox-Arch/blob/main/CHANGELOG.md";

type ShortcutId = "palette" | "new" | "open" | "save" | "saveAs" | "undo" | "redo" | "librarySearch" | "connect" | "delete" | "lessonSteps";

/** The shortcuts the app answers to, as [keys, i18n key]. */
export const SHORTCUTS: [string, ShortcutId][] = [
  ["Ctrl K", "palette"],
  ["Ctrl N", "new"],
  ["Ctrl O", "open"],
  ["Ctrl S", "save"],
  ["Ctrl Shift S", "saveAs"],
  ["Ctrl Z", "undo"],
  ["Ctrl Y", "redo"],
  ["/", "librarySearch"],
  ["C", "connect"],
  ["Delete", "delete"],
  ["← →", "lessonSteps"],
];

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

type Copied = "idle" | "done" | "failed";

function CopyStatus({ state }: { state: Copied }) {
  const { t } = useTranslation();
  return (
    <span role="status" className="text-xs text-muted-foreground">
      {state === "done" ? t("about.copied") : state === "failed" ? t("about.copyFailed") : ""}
    </span>
  );
}

/** Text to select by hand, with a Copy button. */
export function Copyable({ text, label, testId }: { text: string; label: string; testId: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState<Copied>("idle");
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-2">
      <span className="min-w-0 select-all break-all font-mono text-xs" data-testid={testId}>
        {text}
      </span>
      <Button variant="outline" size="sm" aria-label={t("about.copyLabel", { what: label })} onClick={async () => setCopied((await copyText(text)) ? "done" : "failed")}>
        {t("about.copy")}
      </Button>
      <CopyStatus state={copied} />
    </span>
  );
}

function NoticesButton() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const notices = useQuery({ queryKey: ["third-party-notices"], queryFn: api.thirdPartyNotices, enabled: open, staleTime: Infinity });
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        {t("about.noticesView")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl" data-testid="notices">
          <DialogHeader>
            <DialogTitle>{t("about.notices")}</DialogTitle>
            <DialogDescription>{t("about.noticesIntro")}</DialogDescription>
          </DialogHeader>
          {notices.isPending ? (
            <Skeleton className="h-64 w-full" />
          ) : notices.error ? (
            <p role="alert" className="text-sm text-terracotta-ink">
              {describeError(i18n, notices.error).summary}
            </p>
          ) : notices.data === null ? (
            <p className="text-sm text-muted-foreground" data-testid="notices-dev">
              {t("about.noticesDev")}
            </p>
          ) : (
            <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap well p-3 font-mono text-xs" tabIndex={0} data-testid="notices-text">
              {notices.data}
            </pre>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("about.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function DiagnosticsButton() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<Copied>("idle");
  const diag = useQuery({
    queryKey: ["diagnostics"],
    queryFn: async () =>
      `${await api.diagnostics()}UI language: ${i18n.language}\nTheme: ${document.documentElement.dataset.theme ?? "?"}\nWeb view: ${navigator.userAgent}\n`,
    enabled: open,
    staleTime: 0,
    gcTime: 0,
  });
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setCopied("idle");
          setOpen(true);
        }}
      >
        {t("about.diagnostics")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl" data-testid="diagnostics">
          <DialogHeader>
            <DialogTitle>{t("about.diagnosticsTitle")}</DialogTitle>
            <DialogDescription>{t("about.diagnosticsIntro")}</DialogDescription>
          </DialogHeader>
          {diag.isPending ? (
            <Skeleton className="h-40 w-full" />
          ) : diag.error ? (
            <p role="alert" className="text-sm text-terracotta-ink">
              {describeError(i18n, diag.error).summary}
            </p>
          ) : (
            <pre className="max-h-[50vh] overflow-auto whitespace-pre-wrap well p-3 font-mono text-xs" tabIndex={0} data-testid="diagnostics-text">
              {diag.data}
            </pre>
          )}
          <DialogFooter className="items-center gap-3">
            <CopyStatus state={copied} />
            <Button disabled={!diag.data} onClick={async () => setCopied((await copyText(diag.data ?? "")) ? "done" : "failed")}>
              {t("about.copy")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[11rem_1fr] items-start gap-x-6 gap-y-1 text-sm">
      <dt className="pt-1 text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

export function AboutBody() {
  const { t } = useTranslation();
  const about = useQuery({ queryKey: ["about"], queryFn: api.aboutInfo, staleTime: Infinity });
  const a = about.data, index = useLessonIndex();
  return (
    <div className="space-y-5">
      <dl className="space-y-3">
        <Line label={t("settings.version")}>
          <span className="flex items-center gap-2 pt-1 font-mono" data-testid="about-version">
            {PREVIEW ?? a?.version ?? "…"}
            {a?.dev_data && <Badge className="bg-dev-badge text-dev-badge-foreground">{t("app.devData")}</Badge>}
          </span>
        </Line>
        <Line label={t("about.content")}>
          <span className="block pt-1" data-testid="about-content">
            {a && !index.isPending ? t("about.contentValue", { problems: a.problems, lessons: index.data?.lessons.length ?? 0, samples: a.lessons, replays: a.replays }) : "…"}
          </span>
        </Line>
        <Line label={t("about.dataFolder")}>{a ? <Copyable text={a.data_folder} label={t("about.dataFolder")} testId="about-data-folder" /> : "…"}</Line>
        <Line label={t("about.licence")}>
          <span className="flex flex-wrap items-center gap-3">
            <span className="pt-1">{t("about.licenceValue")}</span>
            <NoticesButton />
          </span>
        </Line>
        <Line label={t("about.docs")}>
          <Copyable text={DOCS_URL} label={t("about.docs")} testId="about-docs" />
        </Line>
        <Line label={t("about.changelog")}>
          <Copyable text={CHANGELOG_URL} label={t("about.changelog")} testId="about-changelog" />
        </Line>
      </dl>

      <div className="space-y-2 border-t border-line pt-4">
        <h3 className="font-semibold">{t("about.shortcuts")}</h3>
        <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-6 gap-y-2 text-sm min-[1400px]:grid-cols-[auto_1fr_auto_1fr]" data-testid="about-shortcuts">
          {SHORTCUTS.map(([keys, id]) => (
            <div key={id} className="contents">
              <dt>
                <kbd className="rounded-md bg-control px-2 py-1 font-mono text-xs font-semibold">{keys}</kbd>
              </dt>
              <dd className="text-muted-foreground">{t(`about.shortcut.${id}`)}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <DiagnosticsButton />
        <span className="text-sm text-muted-foreground">{t("about.diagnosticsHint")}</span>
      </div>
      <p className="text-sm text-muted-foreground">{t("settings.privacy")}</p>
      <p className="text-sm text-muted-foreground">{t("settings.trademarks")}</p>
    </div>
  );
}

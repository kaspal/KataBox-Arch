// /paths: learning paths (M5.4). Ordered tracks through the Guide, concept cards,
// patterns, problems and drills, with progress from what you've already done. Following a
// path makes Home's "Recommended next" its next unfinished item.
import { PrintMenu } from "@/print/PrintMenu";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Circle, Flag, Route as RouteIcon } from "lucide-react";
import type { PathView } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { describeError } from "@/lib/errors";
import { usePaths } from "@/lib/queries";
import { ItemLink, useActivePath, useItemLabel } from "./pathItems";

function PathCard({ path, active, onFollow }: { path: PathView; active: boolean; onFollow: () => void }) {
  const { t, i18n } = useTranslation();
  const label = useItemLabel();
  const es = i18n.language.startsWith("es");
  const done = path.items.filter((i) => i.done).length;
  const total = path.items.length;
  const head = `path-${path.id}`;
  return (
    <section aria-labelledby={head} className="space-y-3 rounded-xl border bg-card p-5" data-testid="path">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id={head} className="font-display text-2xl font-semibold">
            {es ? path.title_es : path.title}
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">{es ? path.blurb_es : path.blurb}</p>
        </div>
        <div className="flex items-center gap-2">
        <PrintMenu what={`path:${path.id}`} name={es ? path.title_es : path.title} />
        {active ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-green" data-testid="path-following">
            <Flag aria-hidden className="size-4" />
            {t("paths.following")}
          </span>
        ) : (
          <Button variant="outline" size="sm" onClick={onFollow}>
            {t("paths.follow")}
          </Button>
        )}
        </div>
      </div>
      <div className="space-y-1">
        <div
          className="h-2 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label={t("paths.progressLabel", { name: es ? path.title_es : path.title })}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
        >
          <div className="h-full bg-green" style={{ width: `${total ? (100 * done) / total : 0}%` }} />
        </div>
        <p className="text-xs text-muted-foreground" data-testid="path-progress">
          {t("paths.progress", { done, total })}
        </p>
      </div>
      <ol className="grid gap-1 sm:grid-cols-2">
        {path.items.map((item, i) => (
          <li key={`${item.kind}:${item.target}`}>
            <ItemLink item={item} className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-accent/60" testId="path-item">
              {item.done ? (
                <CheckCircle2 aria-label={t("paths.done")} className="size-4 shrink-0 text-green" />
              ) : (
                <Circle aria-label={t("paths.todo")} className="size-4 shrink-0 text-muted-foreground" />
              )}
              <span className="font-mono text-xs text-muted-foreground">{i + 1}.</span>
              <span className="truncate">{label(item)}</span>
            </ItemLink>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function PathsPage() {
  const { t, i18n } = useTranslation();
  const paths = usePaths();
  const active = useActivePath();
  if (paths.error) {
    return (
      <Page title={t("paths.title")}>
        <EmptyState icon={RouteIcon} title={t("guide.unavailable")} body={describeError(i18n, paths.error).summary} />
      </Page>
    );
  }
  if (!paths.data) {
    return (
      <Page title={t("paths.title")}>
        <Skeleton className="h-80 w-full" />
      </Page>
    );
  }
  return (
    <Page title={t("paths.title")}>
      <p className="mb-6 max-w-2xl text-sm text-muted-foreground">{t("paths.intro")}</p>
      <div className="space-y-6">
        {paths.data.map((p) => (
          <PathCard key={p.id} path={p} active={active.id === p.id} onFollow={() => void active.set(p.id)} />
        ))}
      </div>
    </Page>
  );
}

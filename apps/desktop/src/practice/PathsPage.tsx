// /paths: learning paths (M5.4). Ordered tracks through the Guide, concept cards,
// patterns, problems and drills, with progress from what you've already done. Following a
// path makes Home's "Recommended next" its next unfinished item.
import { PrintMenu } from "@/print/PrintMenu";
import { useEffect } from "react";
import { useLocation } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Circle, Flag, Route as RouteIcon } from "lucide-react";
import type { Design, PathView } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { describeError } from "@/lib/errors";
import { usePaths } from "@/lib/queries";
import { usePathDesigns } from "@/learn/pictures";
import { cn } from "@/lib/utils";
import { DesignPicture } from "@/solve/DesignPicture";
import { ItemLink, useActivePath, useItemLabel } from "./pathItems";

function PathCard({ path, active, onFollow, design }: { path: PathView; design?: Design; active: boolean; onFollow: () => void }) {
  const { t, i18n } = useTranslation();
  const label = useItemLabel();
  const es = i18n.language.startsWith("es");
  const done = path.items.filter((i) => i.done).length;
  const total = path.items.length;
  const head = `path-${path.id}`;
  const name = es ? path.title_es : path.title, next = path.items.find((i) => !i.done);
  return (
    <section id={head} aria-labelledby={`${head}-title`} data-live className="panel grid scroll-mt-5 overflow-hidden lg:grid-cols-[21rem_minmax(0,1fr)]" data-testid="path">
      <div className="flex flex-col">
        {design && <DesignPicture design={design} className="h-44 shrink-0 bg-canvas" />}
        <div className="flex flex-1 flex-col gap-3 px-6 pt-4 pb-6">
          <h2 id={`${head}-title`} className="text-xl leading-tight font-[750]">
            {name}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">{es ? path.blurb_es : path.blurb}</p>
          <div className="space-y-1.5">
            <div className="h-2 overflow-hidden rounded-full bg-control [.hc_&]:border" role="progressbar" aria-label={t("paths.progressLabel", { name })} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
              <div className="h-full rounded-full bg-green" style={{ width: `${total ? (100 * done) / total : 0}%` }} />
            </div>
            <p className="text-sm text-muted-foreground" data-testid="path-progress">
              {t("paths.progress", { done, total })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {active ? (
              <span className="inline-flex h-9 items-center gap-1.5 pr-2 text-sm font-semibold text-green" data-testid="path-following">
                <Flag aria-hidden className="size-4" />
                {t("paths.following")}
              </span>
            ) : (
              <Button variant="secondary" size="sm" onClick={onFollow}>
                {t("paths.follow")}
              </Button>
            )}
            <PrintMenu what={`path:${path.id}`} name={name} />
          </div>
        </div>
      </div>
      <ol className="grid content-start gap-x-3 gap-y-0.5 p-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,19rem),1fr))]">
        {path.items.map((item, i) => (
          <li key={`${item.kind}:${item.target}`}>
            <ItemLink item={item} className={cn("flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-sm hover:bg-control", item === next && "bg-nav-on font-semibold text-nav-on-ink hover:bg-nav-on")} testId="path-item">
              {item.done ? (
                <CheckCircle2 aria-label={t("paths.done")} className="size-4 shrink-0 text-green" />
              ) : (
                <Circle aria-label={t("paths.todo")} className="size-4 shrink-0 opacity-60" />
              )}
              <span className="font-mono text-xs opacity-70">{i + 1}.</span>
              <span className="truncate" title={label(item)}>{label(item)}</span>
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
  const active = useActivePath(), designs = usePathDesigns(paths.data), shown = !!paths.data;
  // Learn links to one path: go there once the paths are on the page.
  const hash = useLocation({ select: (l) => l.hash });
  useEffect(() => {
    if (shown && hash) document.getElementById(hash)?.scrollIntoView?.({ block: "start" });
  }, [shown, hash]);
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
    <Page title={t("paths.title")} intro={t("paths.intro")}>
      <div className="space-y-5">
        {paths.data.map((p) => (
          <PathCard key={p.id} design={designs.get(p.id)} path={p} active={active.id === p.id} onFollow={() => void active.set(p.id)} />
        ))}
      </div>
    </Page>
  );
}

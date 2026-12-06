// F1 re-solve reminders (ADR 0027): solved problems come back after growing gaps. Home shows
// what is due; Progress lists what is due and what comes back next. A re-solve starts from a
// fresh canvas, or opens a twist with your own best design.
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { RotateCcw, Shuffle } from "lucide-react";
import type { ResolveItem } from "@/bindings";
import { Button } from "@/components/ui/button";
import { contentLang, pick } from "@/lib/lang";
import { useResolveQueue } from "@/lib/queries";

function When({ item }: { item: ResolveItem }) {
  const { t } = useTranslation();
  if (item.days_late > 0) return <>{t("resolve.late", { count: item.days_late })}</>;
  if (item.days_late === 0) return <>{t("resolve.today")}</>;
  return <>{t("resolve.in", { count: -item.days_late })}</>;
}

/** One problem in the queue: its title, where it stands, and the two ways to re-solve it. */
export function ResolveRow({ item, actions = true }: { item: ResolveItem; actions?: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = contentLang(i18n.language);
  const title = pick(lang, item.title_en, item.title_es, item.title_pt);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/60 p-3" data-testid="resolve-item">
      <div className="min-w-0">
        <p className="truncate font-semibold">{title}</p>
        <p className="text-xs text-muted-foreground">
          {t("resolve.step", { n: item.done + 1, total: item.total })} · <When item={item} />
        </p>
      </div>
      {actions && (
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline" className="gap-1.5">
            <Link to="/problems/$id" params={{ id: item.problem_id }} search={{ start: "fresh" }} aria-label={t("resolve.fromScratchLabel", { title })}>
              <RotateCcw aria-hidden className="size-3.5" />
              {t("resolve.fromScratch")}
            </Link>
          </Button>
          {item.twist && (
            <Button asChild size="sm" variant="outline" className="gap-1.5">
              <Link to="/problems/$id" params={{ id: item.twist.id }} search={{ start: "mine" }}>
                <Shuffle aria-hidden className="size-3.5" />
                {t("resolve.twist", { title: pick(lang, item.twist.title, item.twist.title_es, item.twist.title_pt) })}
              </Link>
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/** Home: the problems due for a re-solve today (at most three), or nothing. */
export function DueForResolve() {
  const { t } = useTranslation();
  const q = useResolveQueue();
  const due = q.data?.due ?? [];
  if (due.length === 0) return null;
  return (
    <section aria-labelledby="resolve-title" className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-[0_1px_0_var(--desk)]" data-testid="home-resolve">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="resolve-title" className="font-display text-xl font-semibold">
          {t("resolve.dueTitle")}
        </h2>
        <span className="text-sm text-muted-foreground">{t("resolve.dueCount", { count: due.length })}</span>
      </div>
      <p className="text-sm text-muted-foreground">{t("resolve.body")}</p>
      <ul className="flex flex-col gap-2">
        {due.slice(0, 3).map((item) => (
          <ResolveRow key={item.problem_id} item={item} />
        ))}
      </ul>
      {due.length > 3 && (
        <Link to="/progress" className="text-sm font-medium underline underline-offset-4">
          {t("resolve.all", { count: due.length })}
        </Link>
      )}
    </section>
  );
}

/** Progress: every problem due, the next ones coming back, and how many are done. */
export function ResolvePanel() {
  const { t } = useTranslation();
  const q = useResolveQueue();
  if (!q.data) return null;
  const { due, upcoming, retired } = q.data;
  return (
    <section aria-labelledby="resolve-panel-title" className="flex flex-col gap-3 rounded-xl border bg-card p-4" data-testid="progress-resolve">
      <h2 id="resolve-panel-title" className="font-display text-xl font-semibold">
        {t("resolve.progressTitle")}
      </h2>
      {due.length === 0 && upcoming.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("resolve.none")}</p>
      ) : (
        <>
          {due.length > 0 && (
            <ul className="flex flex-col gap-2" aria-label={t("resolve.dueTitle")}>
              {due.map((item) => (
                <ResolveRow key={item.problem_id} item={item} />
              ))}
            </ul>
          )}
          {upcoming.length > 0 && (
            <>
              <h3 className="text-sm font-semibold text-muted-foreground">{t("resolve.upcoming")}</h3>
              <ul className="flex flex-col gap-2" aria-label={t("resolve.upcoming")}>
                {upcoming.map((item) => (
                  <ResolveRow key={item.problem_id} item={item} actions={false} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {retired > 0 && <p className="text-xs text-muted-foreground">{t("resolve.retired", { count: retired })}</p>}
    </section>
  );
}

// /flaws: Find the flaw (M5.3). Working-looking designs, each with one flaw and a test it fails.
// A drill opens on the Solve layout as the problem `flaw--<id>`: run it, find the flaw, fix it,
// and Submit until every test passes. Since 1.1 some start with "Which one?" (`/flaws/<id>`).
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { Bug, CheckCircle2, Circle } from "lucide-react";
import { EmptyState, Page } from "@/components/Page";
import { Skeleton } from "@/components/ui/skeleton";
import { contentLang, pick } from "@/lib/lang";
import { describeError } from "@/lib/errors";
import { useFlaws } from "@/lib/queries";
import { ProblemPicture } from "@/learn/pictures";
import { kindName } from "@/solve/registry";

export function FlawsPage() {
  const { t, i18n } = useTranslation();
  const flaws = useFlaws();
  const lang = contentLang(i18n.language);
  if (flaws.error) {
    return (
      <Page title={t("flaws.title")}>
        <EmptyState icon={Bug} title={t("guide.unavailable")} body={describeError(i18n, flaws.error).summary} />
      </Page>
    );
  }
  if (!flaws.data) {
    return (
      <Page title={t("flaws.title")}>
        <Skeleton className="h-80 w-full" />
      </Page>
    );
  }
  const solved = flaws.data.filter((f) => f.solved).length;
  return (
    <Page
      title={t("flaws.title")}
      intro={t("flaws.intro")}
      actions={
        <span className="text-sm text-muted-foreground" data-testid="flaws-progress">
          {t("flaws.progress", { solved, total: flaws.data.length })}
        </span>
      }
    >
      <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,21rem),1fr))]" data-testid="flaw-list">
        {flaws.data.map((f) => (
          <li key={f.id} data-live>
            <Link
              {...(f.which ? { to: "/flaws/$id", params: { id: f.id } } : { to: "/problems/$id", params: { id: `flaw--${f.id}` } })}
              className="panel flex h-full flex-col overflow-hidden hover:bg-control"
              data-testid="flaw-row"
            >
              <ProblemPicture id={`flaw--${f.id}`} className="h-40 shrink-0" />
              <span className="flex flex-1 flex-col gap-1 px-5 pt-3.5 pb-4">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-bold">{pick(lang, f.title, f.title_es, f.title_pt)}</span>
                  <span className="font-mono text-sm text-muted-foreground">#{f.number}</span>
                </span>
                <span className="text-[13px] text-muted-foreground">{/* The kinds of a "Which one?" are its answer. */}
                  {f.which && !f.solved ? t("flaws.which.title") : f.kinds.map((k) => kindName(t, k)).join(", ")}</span>
              {f.solved ? (
                <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-semibold text-green">
                  <CheckCircle2 aria-hidden className="size-4" />
                  {t("flaws.fixed")}
                </span>
              ) : (
                <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-semibold text-muted-foreground">
                  <Circle aria-hidden className="size-4" />
                  {t(f.which ? "flaws.which.open" : "flaws.open")}
                </span>
              )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}

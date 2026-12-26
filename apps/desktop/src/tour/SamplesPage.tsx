// /samples: the gallery. Each card shows its first design at work; the pictures take turns to move.
// U5: filter chips by learning path (All first, each with its count), a search box and a "Not
// watched" toggle, all in the route (`?path=&q=&unwatched=1`); watched lessons carry a mark.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { CheckCircle2, PlayCircle, Search } from "lucide-react";
import type { SampleSummary } from "@/bindings";
import { chip } from "@/components/chip";
import { EmptyState, Page } from "@/components/Page";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { describeError } from "@/lib/errors";
import { contentLang, pick } from "@/lib/lang";
import { usePaths, useSamples, useWatched } from "@/lib/queries";
import { DesignPicture } from "@/solve/DesignPicture";
import { SAMPLE_PATHS, validSamplesSearch, type SamplesSearch } from "@/tour/samplesSearch";

/** Lower case without accents, so "cache" finds "Caché". */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function SampleCard({ s, watched, testId = "sample-card" }: { s: SampleSummary; watched: boolean; testId?: string }) {
  const { t, i18n } = useTranslation();
  const lang = contentLang(i18n.language);
  return (
    <li data-live>
      <Link to="/samples/$id" params={{ id: s.id }} className="panel flex h-full flex-col overflow-hidden hover:bg-control" data-testid={testId} data-watched={watched || undefined}>
        <DesignPicture design={s.preview} className="h-36 shrink-0 bg-canvas min-[2200px]:h-44" />
        <div className="flex flex-1 flex-col gap-1 px-[18px] pt-3 pb-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-bold">{pick(lang, s.title, s.title_es, s.title_pt)}</h2>
            <span className="shrink-0 font-mono text-xs text-muted-foreground">{t("samples.steps", { count: s.steps })}</span>
          </div>
          <p className="text-[13px] leading-snug text-muted-foreground">{pick(lang, s.summary, s.summary_es, s.summary_pt)}</p>
          {(watched || s.tour) && (
            <div className="mt-auto flex flex-wrap items-center gap-3 pt-1">
              {watched && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-green" data-testid="sample-watched">
                  <CheckCircle2 aria-hidden className="size-3.5" />
                  {t("samples.watched")}
                </span>
              )}
              {s.tour && <span className="text-xs font-semibold text-primary">{t("samples.tour")}</span>}
            </div>
          )}
        </div>
      </Link>
    </li>
  );
}

function Chip({ active, onClick, label, count, testId }: { active: boolean; onClick: () => void; label: string; count: number; testId: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} data-testid={testId} className={chip(active)}>
      {label}
      <span className="font-mono text-xs opacity-75">{count}</span>
    </button>
  );
}

export function SamplesPage() {
  const { t, i18n } = useTranslation();
  const samples = useSamples();
  const paths = usePaths();
  const watchedQ = useWatched();
  const search = validSamplesSearch(useSearch({ from: "/samples" }));
  const navigate = useNavigate({ from: "/samples" });
  const set = (next: Partial<SamplesSearch>) => void navigate({ search: validSamplesSearch({ ...search, ...next }) as SamplesSearch, replace: true });
  const lang = contentLang(i18n.language);

  const watched = useMemo(() => new Set(watchedQ.data ?? []), [watchedQ.data]);
  const byPath = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const p of paths.data ?? []) m.set(p.id, new Set(p.items.filter((i) => i.kind === "sample").map((i) => i.target)));
    return m;
  }, [paths.data]);
  const all = samples.data ?? [];
  const q = fold(search.q?.trim() ?? "");
  // Search and the toggle first; the chips count what they would show.
  const base = all.filter(
    (s) =>
      (!search.unwatched || !watched.has(s.id)) &&
      (!q || fold(`${s.title} ${s.summary} ${pick(lang, s.title, s.title_es, s.title_pt)} ${pick(lang, s.summary, s.summary_es, s.summary_pt)}`).includes(q)),
  );
  const inPath = (id: string, s: SampleSummary) => byPath.get(id)?.has(s.id) ?? false;
  const chips = SAMPLE_PATHS.filter((p) => byPath.has(p));
  const shown = search.path ? base.filter((s) => inPath(search.path!, s)) : base;

  return (
    <Page
      title={t("nav.samples")}
      intro={all.length > 0 && t("samples.intro", { count: all.length })}
      actions={
        <label className="relative block w-64">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={search.q ?? ""} onChange={(e) => set({ q: e.target.value || undefined })} placeholder={t("samples.search")} aria-label={t("samples.search")} className="pl-10" data-testid="samples-search" />
        </label>
      }
    >
      {samples.error ? (
        <EmptyState icon={PlayCircle} title={t("samples.unavailable")} body={describeError(i18n, samples.error).summary} />
      ) : !samples.data ? (
        <Skeleton className="h-60 w-full" />
      ) : samples.data.length === 0 ? (
        <EmptyState icon={PlayCircle} title={t("samples.none")} body={t("samples.noneBody")} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3" data-testid="samples-filters">
            <div role="group" aria-label={t("samples.paths")} className="flex flex-wrap gap-2">
              <Chip active={!search.path} onClick={() => set({ path: undefined })} label={t("samples.all")} count={base.length} testId="samples-chip-all" />
              {chips.map((p) => (
                <Chip key={p} active={search.path === p} onClick={() => set({ path: p })} label={t(`samples.path.${p}`)} count={base.filter((s) => inPath(p, s)).length} testId={`samples-chip-${p}`} />
              ))}
            </div>
            <label className="ml-auto inline-flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={!!search.unwatched} onChange={(e) => set({ unwatched: e.target.checked ? 1 : undefined })} className="size-4 accent-[var(--primary)]" data-testid="samples-unwatched" />
              {t("samples.notWatched")}
            </label>
            <span className="text-[13px] text-muted-foreground" data-testid="samples-watched-count">
              {t("samples.watchedCount", { done: all.filter((s) => watched.has(s.id)).length, total: all.length })}
            </span>
          </div>
          {shown.length === 0 ? (
            <p className="panel p-6 text-sm text-muted-foreground" data-testid="samples-empty">
              {t("samples.noMatch")}
            </p>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(17.5rem,1fr))] gap-4 min-[2200px]:grid-cols-[repeat(auto-fill,minmax(22rem,1fr))]">
              {shown.map((s) => (
                <SampleCard key={s.id} s={s} watched={watched.has(s.id)} />
              ))}
            </ul>
          )}
        </>
      )}
    </Page>
  );
}

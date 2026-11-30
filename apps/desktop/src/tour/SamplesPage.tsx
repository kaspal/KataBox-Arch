// /samples: the gallery. Each card shows its first design as a still picture (review A4: no
// engine runs here; the single live preview on Home arrives with the samples, M3.3).
// U5: filter chips by learning path (All first, each with its count), a search box and a "Not
// watched" toggle, all in the route (`?path=&q=&unwatched=1`); watched lessons carry a mark.
import { contentLang, pick } from "@/lib/lang";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { CheckCircle2, PlayCircle, Search } from "lucide-react";
import type { Design, Registry, SampleSummary } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Skeleton } from "@/components/ui/skeleton";
import { describeError } from "@/lib/errors";
import { usePaths, useRegistry, useSamples, useWatched } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { SceneView } from "@/scenes/SceneView";
import { isoScene } from "@/solve/IsoView";
import { kindName } from "@/solve/registry";
import { SAMPLE_PATHS, validSamplesSearch, type SamplesSearch } from "@/tour/samplesSearch";

/** Lower case without accents, so "cache" finds "Caché". */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** A6 (screen 13): a sample's design as an Iso thumbnail on the stage (decorative; the card's
 * title says what it is). */
export function DesignThumb({ design }: { design: Design; registry?: Registry; label?: string }) {
  const { t } = useTranslation();
  const scene = useMemo(() => isoScene(design.nodes, design.edges, {}, false, (n) => n.label.trim() || kindName(t, n.kind as never)), [design, t]);
  return <SceneView scene={scene} className="pointer-events-none h-40 overflow-hidden rounded-md border bg-canvas" pad={12} testId="design-thumb" />;
}

function SampleCard({ s, registry, watched }: { s: SampleSummary; registry: Registry; watched: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = contentLang(i18n.language);
  const title = pick(lang, s.title, s.title_es, s.title_pt);
  return (
    <li>
      <Link
        to="/samples/$id"
        params={{ id: s.id }}
        className="flex h-full flex-col gap-3 rounded-xl border bg-card p-3 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-ring"
        data-testid="sample-card"
        data-watched={watched || undefined}
      >
        <DesignThumb design={s.preview} registry={registry} label={title} />
        <div className="space-y-1 px-1">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-semibold">{title}</h2>
            <span className="shrink-0 font-mono text-xs text-muted-foreground">{t("samples.steps", { count: s.steps })}</span>
          </div>
          <p className="text-sm text-muted-foreground">{pick(lang, s.summary, s.summary_es, s.summary_pt)}</p>
          <div className="flex flex-wrap items-center gap-3 pt-0.5">
            {watched && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-green" data-testid="sample-watched">
                <CheckCircle2 aria-hidden className="size-3.5" />
                {t("samples.watched")}
              </span>
            )}
            {s.tour && <span className="text-xs font-semibold text-primary">{t("samples.tour")}</span>}
          </div>
        </div>
      </Link>
    </li>
  );
}

function Chip({ active, onClick, label, count, testId }: { active: boolean; onClick: () => void; label: string; count: number; testId: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      data-testid={testId}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors",
        active ? "border-ol bg-accent font-semibold text-foreground" : "border-line text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
      <span className="font-mono text-xs">{count}</span>
    </button>
  );
}

export function SamplesPage() {
  const { t, i18n } = useTranslation();
  const samples = useSamples();
  const registry = useRegistry();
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
    <Page title={t("nav.samples")}>
      {samples.error ? (
        <EmptyState icon={PlayCircle} title={t("samples.unavailable")} body={describeError(i18n, samples.error).summary} />
      ) : !samples.data || !registry.data ? (
        <Skeleton className="h-60 w-full" />
      ) : samples.data.length === 0 ? (
        <EmptyState icon={PlayCircle} title={t("samples.none")} body={t("samples.noneBody")} />
      ) : (
        <>
          <div className="flex flex-col gap-3" data-testid="samples-filters">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex w-72 items-center gap-2 rounded-[10px] border border-line bg-chip px-3 py-1.5">
                <Search aria-hidden className="size-4 text-muted-foreground" />
                <input
                  type="search"
                  value={search.q ?? ""}
                  onChange={(e) => set({ q: e.target.value || undefined })}
                  placeholder={t("samples.search")}
                  aria-label={t("samples.search")}
                  className="w-full bg-transparent text-sm outline-none"
                  data-testid="samples-search"
                />
              </label>
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!search.unwatched}
                  onChange={(e) => set({ unwatched: e.target.checked ? 1 : undefined })}
                  className="size-4 accent-[var(--primary)]"
                  data-testid="samples-unwatched"
                />
                {t("samples.notWatched")}
              </label>
              <span className="ml-auto font-mono text-xs text-muted-foreground" data-testid="samples-watched-count">
                {t("samples.watchedCount", { done: all.filter((s) => watched.has(s.id)).length, total: all.length })}
              </span>
            </div>
            <div role="group" aria-label={t("samples.paths")} className="flex flex-wrap gap-2">
              <Chip active={!search.path} onClick={() => set({ path: undefined })} label={t("samples.all")} count={base.length} testId="samples-chip-all" />
              {chips.map((p) => (
                <Chip key={p} active={search.path === p} onClick={() => set({ path: p })} label={t(`samples.path.${p}`)} count={base.filter((s) => inPath(p, s)).length} testId={`samples-chip-${p}`} />
              ))}
            </div>
          </div>
          {shown.length === 0 ? (
            <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground" data-testid="samples-empty">
              {t("samples.noMatch")}
            </p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((s) => (
                <SampleCard key={s.id} s={s} registry={registry.data} watched={watched.has(s.id)} />
              ))}
            </ul>
          )}
        </>
      )}
    </Page>
  );
}

// The problem catalogue: search, difficulty and topic filters, status and best score, plus
// "Continue" (the last attempted, unsolved problem) and "Random problem" (an unsolved one).
// U6: topics are picked in one Topics popover (searchable, by family), shown as removable chips
// and kept in the route (`?tags=`); a row shows two of its tags on hover or focus.
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Check, CheckCircle2, ChevronDown, CircleDashed, CircleDollarSign, CircleDot, Ellipsis, GraduationCap, List, Loader2, Package, PencilLine, Play, Ruler, Search, Shuffle, Tags, X, ShieldCheck } from "lucide-react";
import type { Difficulty, ProblemSummary } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { chip } from "@/components/chip";
import { EmptyState, Page } from "@/components/Page";
import { describeError } from "@/lib/errors";
import { contentLang, pick } from "@/lib/lang";
import { useEstimateStatuses, useProblems, useProgress } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { familyOf, groupTags, parseTags } from "@/pages/tagFamilies";
import { ProblemPreview } from "@/pages/ProblemPreview";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { usePackImport } from "@/packs/PackImport";

const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard"];

export function useLocalized() {
  const { i18n } = useTranslation();
  const es = i18n.language.startsWith("es");
  const lang = contentLang(i18n.language);
  return {
    es,
    lang,
    title: (p: { title_en: string; title_es: string; title_pt?: string | null }) => pick(lang, p.title_en, p.title_es, p.title_pt),
    teaches: (p: { teaches_en: string; teaches_es: string; teaches_pt?: string | null }) => pick(lang, p.teaches_en, p.teaches_es, p.teaches_pt),
  };
}

/** Difficulty as text with a colour that only reinforces it. */
export function DifficultyBadge({ d }: { d: Difficulty }) {
  const { t } = useTranslation();
  const tone = d === "easy" ? "text-green" : d === "medium" ? "text-amber-ink" : "text-terracotta-ink";
  const level = d === "easy" ? 1 : d === "medium" ? 2 : 3;
  // Screen 10: a three-bar glyph next to the word (a shape, not colour alone).
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", tone)}>
      <span aria-hidden className="inline-flex h-2.5 items-end gap-[1.5px]">
        {[4, 7, 10].map((h, i) => (
          <span key={h} className={cn("w-[3px] rounded-[1px]", i < level ? "bg-current" : "bg-line")} style={{ height: h }} />
        ))}
      </span>
      {t(`problems.difficulty.${d}`)}
    </span>
  );
}

export function StatusMark({ status }: { status: string | null }) {
  const { t } = useTranslation();
  if (status === "solved") {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-green">
        <CheckCircle2 aria-hidden className="size-3.5" />
        {t("problems.status.solved")}
      </span>
    );
  }
  if (status === "attempted") {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-amber-ink">
        <CircleDot aria-hidden className="size-3.5" />
        {t("problems.status.attempted")}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <CircleDashed aria-hidden className="size-3.5" />
      {t("problems.status.new")}
    </span>
  );
}

/** M8 tracks, in catalogue order. */
export const TRACKS = ["core", "ai", "de"] as const;
export type TrackId = (typeof TRACKS)[number];

/** "#7" in the core sets, "AI 7" / "DE 7" in the tracks. */
export function problemNumber(p: Pick<ProblemSummary, "number" | "track">): string {
  return p.track === "ai" ? `AI ${p.number}` : p.track === "de" ? `DE ${p.number}` : `#${p.number}`;
}

/** A progress ring: solved of total, with the count as text (colour only reinforces it). */
export function ProgressRing({ solved, total, label }: { solved: number; total: number; label: string }) {
  const r = 9;
  const c = 2 * Math.PI * r;
  const share = total > 0 ? solved / total : 0;
  return (
    <span className="inline-flex items-center gap-1.5" data-testid="progress-ring">
      <svg aria-hidden viewBox="0 0 24 24" className="size-5 -rotate-90">
        <circle cx="12" cy="12" r={r} fill="none" stroke="var(--border)" strokeWidth="3" />
        <circle cx="12" cy="12" r={r} fill="none" stroke="var(--green)" strokeWidth="3" strokeDasharray={`${share * c} ${c}`} />
      </svg>
      <span className="text-xs tabular-nums opacity-80">
        <span className="sr-only">{label} </span>
        {solved}/{total}
      </span>
    </span>
  );
}

/** Screen 10: a set's progress beside its heading: "3 of 15", and one dot per problem
 * (filled when solved). */
function SetProgress({ problems }: { problems: ProblemSummary[] }) {
  const { t } = useTranslation();
  const solved = problems.filter((q) => q.status === "solved").length;
  return (
    <>
      <span className="shrink-0 text-xs text-muted-foreground">{t("problems.setSolved", { solved, total: problems.length })}</span>
      <span aria-hidden className="ml-auto flex min-w-0 gap-1 overflow-hidden">
        {problems.map((q) => (
          <span key={q.id} className={cn("h-1.5 w-3 rounded-full", q.status === "solved" ? "bg-primary" : "bg-line")} />
        ))}
      </span>
    </>
  );
}

/** M8.5: the "same SLO, half the cost" challenge's badge: "Half the cost" at 50%, else
 * "−40%" and so on. */
/** `compact`: a coin with its words in the tooltip, for a list row. */
export function ChallengeBadge({ p, compact }: { p: ProblemSummary; compact?: boolean }) {
  const { t } = useTranslation();
  const c = p.challenge;
  if (!c) return null;
  const label = c.ratio <= 0.5 ? t("challenge.half") : t("challenge.minus", { pct: Math.round((1 - c.ratio) * 100) });
  if (compact) {
    return (
      <span className={cn("relative inline-flex", c.solved ? "text-green" : "text-muted-foreground")} title={c.solved ? `${label}. ${t("challenge.solved")}` : label} data-testid="challenge-badge">
        <CircleDollarSign aria-hidden className="size-4.5" />
        {c.solved && <CheckCircle2 aria-hidden className="absolute -right-1.5 -bottom-1 size-3 rounded-full bg-card" />}
        <span className="sr-only">{c.solved ? `${label}. ${t("challenge.solved")}` : label}</span>
      </span>
    );
  }
  return (
    // Screen 10: a coin pill (the stage's "cost" mark).
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border-[1.5px] px-2 py-px font-mono text-[11px]",
        c.solved ? "border-green text-green" : "border-muted-foreground text-foreground",
      )}
      data-testid="challenge-badge"
    >
      <CircleDollarSign aria-hidden className="size-3.5" />
      {label}
      {c.solved && <span className="sr-only">{t("challenge.solved")}</span>}
      {c.solved && <CheckCircle2 aria-hidden className="size-3" />}
    </span>
  );
}

/** Strict mode passed (ADR 0041): a shield, beside the coin and never part of the score. */
export function StrictBadge({ p }: { p: ProblemSummary }) {
  const { t } = useTranslation();
  if (!p.strict?.passed) return null;
  return (
    <span className="inline-flex text-green" title={t("strict.passed")} data-testid="strict-badge">
      <ShieldCheck aria-hidden className="size-4.5" />
      <span className="sr-only">{t("strict.passed")}</span>
    </span>
  );
}

function normalise(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/** U6: the route's search: `?tags=a,b` (a problem with any of them shows). */
export function validProblemsSearch(s: Record<string, unknown>): { tags?: string } {
  const tags = parseTags(s.tags);
  return tags.length ? { tags: tags.join(",") } : {};
}

/** U6: one Topics button opening a searchable multi-select of the tags, by family. */
function TopicsPicker({ tags, counts, selected, onToggle, onClear }: { tags: string[]; counts: Map<string, number>; selected: string[]; onToggle: (tag: string) => void; onClear: () => void }) {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const needle = normalise(q.trim());
  const groups = groupTags(tags.filter((g) => !needle || normalise(g).includes(needle) || normalise(t(`problems.family.${familyOf(g)}`)).includes(needle)));
  return (
    <Popover onOpenChange={(open) => !open && setQ("")}>
      <PopoverTrigger asChild>
        <Button variant="ghost" className={chip(false)} data-testid="topics-button">
          <Tags aria-hidden className="size-4" />
          {t("problems.topics")}
          {selected.length > 0 && <span className="rounded-full bg-foreground px-1.5 font-mono text-[11px] text-background">{selected.length}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[22rem] p-0" data-testid="topics-popover" aria-label={t("problems.topics")}>
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <Search aria-hidden className="size-4 text-muted-foreground" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("problems.topicsSearch")}
            aria-label={t("problems.topicsSearch")}
            className="w-full bg-transparent text-sm outline-none"
            data-testid="topics-search"
            autoFocus
          />
        </div>
        <div className="max-h-80 overflow-y-auto px-3 py-2">
          {groups.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">{t("problems.topicsNone")}</p>}
          {groups.map((g) => (
            <fieldset key={g.family} className="py-1.5" data-testid={`topics-family-${g.family}`}>
              <legend className="pb-1 text-[13px] font-semibold text-muted-foreground">{t(`problems.family.${g.family}`)}</legend>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {g.tags.map((tag) => (
                  <label key={tag} className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-xs">
                    <input type="checkbox" checked={selected.includes(tag)} onChange={() => onToggle(tag)} className="size-3.5 accent-[var(--primary)]" />
                    #{tag}
                    <span className="text-muted-foreground">{counts.get(tag) ?? 0}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        {selected.length > 0 && (
          <div className="flex justify-end border-t px-3 py-2">
            <Button size="sm" variant="ghost" onClick={onClear} data-testid="topics-clear">
              {t("problems.topicsClear")}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function ProblemsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const problems = useProblems();
  // Estimation drills done per problem (scored lightly: a mark here, never in the judge's score).
  const statuses = useEstimateStatuses();
  const estimated = new Map<string, number>();
  for (const s of statuses.data ?? []) if (s.done) estimated.set(s.problem_id, (estimated.get(s.problem_id) ?? 0) + 1);
  const progress = useProgress();
  const loc = useLocalized();
  const [query, setQuery] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  // U6: the topic tags picked in Topics, in the route.
  const search = useSearch({ from: "/problems" });
  const selected = useMemo(() => parseTags(search.tags), [search.tags]);
  const setSelected = (tags: string[]) => void navigate({ to: "/problems", search: tags.length ? { tags: tags.join(",") } : {}, replace: true });
  const toggleTag = (tag: string) => setSelected(selected.includes(tag) ? selected.filter((x) => x !== tag) : [...selected, tag]);
  const [source, setSource] = useState<"all" | "builtin" | "packs">("all");
  const [track, setTrack] = useState<TrackId>("core");
  const [challengeOnly, setChallengeOnly] = useState(false);

  const everything = useMemo(() => problems.data ?? [], [problems.data]);
  const all = useMemo(() => everything.filter((p) => (p.track || "core") === track), [everything, track]);
  const tags = useMemo(() => [...new Set(all.flatMap((p) => p.tags))].sort(), [all]);
  const tagCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of all) for (const g of p.tags) m.set(g, (m.get(g) ?? 0) + 1);
    return m;
  }, [all]);
  const q = normalise(query.trim());
  const shown = all.filter(
    (p) =>
      (!difficulty || p.difficulty === difficulty) &&
      (selected.length === 0 || p.tags.some((g) => selected.includes(g))) &&
      (!challengeOnly || p.challenge !== null) &&
      (source === "all" || (source === "packs") === (p.pack !== null)) &&
      (!q || normalise(`${p.title_en} ${p.title_es} ${p.title_pt ?? ""} ${p.teaches_en} ${p.teaches_es} ${p.tags.join(" ")}`).includes(q)),
  );
  const hasPacks = all.some((p) => p.pack !== null);
  const unsolved = all.filter((p) => p.status !== "solved");
  const continueWith = all.find((p) => p.id === progress.data?.continue_with);
  // The one shown beside the list: the one picked, else the one to go on with, else the first.
  const [chosen, setChosen] = useState<string | null>(null);
  const current = shown.find((p) => p.id === chosen) ?? shown.find((p) => p.id === progress.data?.continue_with) ?? shown[0];
  const list = useRef<HTMLUListElement>(null);
  const packs = usePackImport();
  const scrolled = useRef(false);
  useEffect(() => {
    if (scrolled.current || !current || !progress.data) return;
    scrolled.current = true;
    list.current?.querySelector(`[data-problem="${CSS.escape(current.id)}"]`)?.scrollIntoView?.({ block: "center" });
  }, [current, progress.data]);
  const open = (p: ProblemSummary) => void navigate({ to: "/problems/$id", params: { id: p.id } });

  if (problems.error) {
    return (
      <Page title={t("nav.problems")}>
        <EmptyState icon={List} title={t("problems.unavailable")} body={describeError(i18n, problems.error).summary} />
      </Page>
    );
  }
  const go = (step: number) => {
    const to = shown[Math.max(0, Math.min(shown.length - 1, shown.findIndex((p) => p.id === current?.id) + step))];
    if (!to) return;
    setChosen(to.id);
    list.current?.querySelector<HTMLElement>(`[data-problem="${CSS.escape(to.id)}"]`)?.focus();
  };
  return (
    <Page
      className="h-full min-h-0 pb-6"
      title={t("nav.problems")}
      actions={
        <>
          <div className="relative">
            <Search aria-hidden className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("problems.searchN", { count: all.length })} aria-label={t("problems.search")} className="w-60 pl-10 max-[1100px]:w-52 max-[1100px]:pr-2" />
          </div>
          <Button variant="secondary" className="gap-2" disabled={unsolved.length === 0} onClick={() => open(unsolved[Math.floor(Math.random() * unsolved.length)]!)}>
            <Shuffle aria-hidden className="size-4" />
            {t("problems.random")}
          </Button>
          <Button variant="secondary" className="gap-2" asChild>
            <Link to="/author">
              <PencilLine aria-hidden className="size-4" />
              {t("author.write")}
            </Link>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" className="gap-2" data-testid="problems-more">
                {packs.checking ? t("packs.checking") : t("problems.more")}
                {packs.checking ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <ChevronDown aria-hidden className="size-4" />}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {continueWith && (
                <DropdownMenuItem onSelect={() => open(continueWith)}>
                  <Play aria-hidden />
                  {t("problems.continue", { title: loc.title(continueWith) })}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => void navigate({ to: "/classroom" })}>
                <GraduationCap aria-hidden />
                {t("classroom.title")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={packs.pick} disabled={packs.busy} data-testid="import-pack">
                <Package aria-hidden />
                {t("packs.import")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {packs.dialog}
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label={t("problems.tracks")}>
          {TRACKS.map((tr) => {
            const inTrack = everything.filter((p) => (p.track || "core") === tr);
            if (tr !== "core" && inTrack.length === 0) return null;
            return (
              <button key={tr} type="button" role="tab" id={`track-tab-${tr}`} aria-controls="track-panel" aria-selected={track === tr} className={chip(track === tr, "gap-2.5 pr-3")} onClick={() => setTrack(tr)} data-testid={`track-${tr}`}>
                {t(`problems.track.${tr}`)}
                <ProgressRing solved={inTrack.filter((p) => p.status === "solved").length} total={inTrack.length} label={t("problems.solvedOf")} />
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("problems.filterDifficulty")}>
          {[null, ...DIFFICULTIES].map((d) => (
            <button key={d ?? "all"} type="button" aria-pressed={difficulty === d} onClick={() => setDifficulty(d)} className={chip(difficulty === d)}>
              {d ? t(`problems.difficulty.${d}`) : t("problems.all")}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-pressed={challengeOnly} onClick={() => setChallengeOnly(!challengeOnly)} data-testid="challenge-filter" className={chip(challengeOnly)}>
            <CircleDollarSign aria-hidden className="size-4" />
            {t("challenge.filter")}
          </button>
          {tags.length > 0 && <TopicsPicker tags={tags} counts={tagCounts} selected={selected} onToggle={toggleTag} onClear={() => setSelected([])} />}
          {hasPacks && (
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("problems.source.label")}>
              {(["all", "builtin", "packs"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={source === s} onClick={() => setSource(s)} className={chip(source === s)}>
                  {t(`problems.source.${s}`)}
                </button>
              ))}
            </div>
          )}
          {selected.length > 0 && (
            <ul className="flex flex-wrap items-center gap-1.5" aria-label={t("problems.topicsSelected")} data-testid="topic-chips">
              {selected.map((tag) => (
                <li key={tag}>
                  <button type="button" onClick={() => toggleTag(tag)} aria-label={t("problems.topicRemove", { tag })} className="inline-flex h-8 items-center gap-1 rounded-full bg-accent px-3 font-mono text-xs hover:bg-control">
                    #{tag}
                    <X aria-hidden className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-5" role="tabpanel" id="track-panel" aria-labelledby={`track-tab-${track}`}>
        <div className="panel flex min-h-0 flex-col overflow-hidden">
          {problems.isLoading && <Skeleton className="m-2.5 h-40" />}
          <ul ref={list} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-2.5" data-testid="problem-list" onKeyDown={(e) => {
            const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (!step) return;
            e.preventDefault();
            go(step);
          }}>
            {shown.map((p, i) => (
              <Fragment key={p.id}>
                {/* H6: Set headings on the Core tab (built-in problems, in set order). */}
                {track === "core" && p.pack === null && (i === 0 || shown[i - 1]!.set !== p.set || shown[i - 1]!.pack !== null) && (
                  <li className="flex items-center gap-3 px-4 pt-4 pb-2 first:pt-2" data-testid="set-heading">
                    <h2 className="shrink-0 text-sm font-bold">{t("problems.setHeading", { n: p.set })}</h2>
                    <SetProgress problems={shown.filter((q) => q.pack === null && q.set === p.set)} />
                  </li>
                )}
                <Row p={p} on={p.id === current?.id} selected={selected} estimated={estimated.get(p.id)} onChoose={() => setChosen(p.id)} onOpen={() => open(p)} />
              </Fragment>
            ))}
            {!problems.isLoading && shown.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted-foreground">{t("problems.none")}</li>}
          </ul>
        </div>
        {current ? <ProblemPreview key={current.id} p={current} /> : <div className="panel" aria-hidden />}
      </div>
    </Page>
  );
}

/** One problem: a press shows it beside the list, a second one (or Enter) opens it. */
function Row({ p, on, selected, estimated, onChoose, onOpen }: { p: ProblemSummary; on: boolean; selected: string[]; estimated: number | undefined; onChoose: () => void; onOpen: () => void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  return (
    <li style={{ contentVisibility: "auto", containIntrinsicSize: "auto 62px" }}>
      <button
        type="button"
        aria-current={on || undefined}
        data-problem={p.id}
        className={cn("group grid w-full grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-2 rounded-xl px-4 py-2.5 text-left", on ? "bg-nav-on [.hc_&]:bg-card [.hc_&]:ring-2 [.hc_&]:ring-foreground [.hc_&]:ring-inset" : "hover:bg-control/60")}
        onClick={onChoose}
        onDoubleClick={onOpen}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          onOpen();
        }}
        data-testid="problem-row"
      >
        <span className="font-mono text-sm text-muted-foreground">{problemNumber(p)}</span>
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold">{loc.title(p)}</span>
          <span className="block truncate text-[13px] text-muted-foreground">{loc.teaches(p)}</span>
          {p.tags.length > 0 && (
            <span className="hidden gap-2 pt-0.5 font-mono text-[11px] text-muted-foreground group-hover:flex group-focus-visible:flex" data-testid="row-tags">
              {[...p.tags].sort((a, b) => Number(selected.includes(b)) - Number(selected.includes(a))).slice(0, 2).map((g) => (
                <span key={g}>#{g}</span>
              ))}
            </span>
          )}
          {p.pack !== null && (
            <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground" data-testid="pack-badge">
              <Package aria-hidden className="size-3.5" />
              {t("problems.fromPack", { name: p.pack })}
            </span>
          )}
        </span>
        <span className="flex items-center gap-3">
          {estimated !== undefined && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" title={t("problems.estimated")} data-testid="estimated-mark">
              <Ruler aria-hidden className="size-3.5" />
              <span className="sr-only">{t("problems.estimated")}</span>
              {estimated}
            </span>
          )}
          <StrictBadge p={p} />
          <ChallengeBadge p={p} compact />
          <span className="flex flex-col items-end">
            <DifficultyBadge d={p.difficulty} />
            {p.best_score !== null && <span className="font-mono text-[11px] text-muted-foreground tabular-nums">{t("problems.best", { score: p.best_score })}</span>}
          </span>
          <StatusBox status={p.status} />
        </span>
      </button>
    </li>
  );
}

/** Solved, tried or new, as a small square with its own mark. */
export function StatusBox({ status }: { status: string | null }) {
  const { t } = useTranslation();
  const label = t(`problems.status.${status === "solved" || status === "attempted" ? status : "new"}`);
  return (
    <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", status === "solved" ? "bg-green/20 text-green" : status === "attempted" ? "bg-amber/20 text-amber-ink" : "bg-control [.hc_&]:border")} title={label}>
      {status === "solved" ? <Check aria-hidden className="size-4" strokeWidth={3} /> : status === "attempted" ? <Ellipsis aria-hidden className="size-4" strokeWidth={3} /> : null}
      <span className="sr-only">{label}</span>
    </span>
  );
}

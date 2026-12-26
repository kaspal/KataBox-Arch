// /guide: every part, drawn, by category; the six to start with as one small system that works;
// the decision guides, and the way to Parts at work, the patterns, the numbers and the glossary.
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { BookOpen, Check, Search } from "lucide-react";
import type { ComponentKind, GuideSummary } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { UNIT } from "@/flow/camera";
import { FlowView } from "@/flow/FlowView";
import { PartPicture } from "@/flow/PartPicture";
import type { Diagram } from "@/flow/types";
import { wireKind } from "@/guide/atWork";
import { describeError } from "@/lib/errors";
import { useDecideFlows, useGuide, useRegistry } from "@/lib/queries";
import { PrintMenu } from "@/print/PrintMenu";
import { categoryName, kindName, kindSpec } from "@/solve/registry";

/** The six pieces almost every design uses, in the order a request meets them. */
export const START_HERE: ComponentKind[] = ["cdn", "lb", "app", "cache", "sql", "queue"];

const SPOTS = [["client", 0, 0], ["cdn", 3.7, 0], ["lb", 7.4, 0], ["app", 11.1, 0], ["queue", 11.1, -3.4], ["cache", 14.8, -1.8], ["sql", 14.8, 1.8]] as const;
const WIRES = [["client", "cdn", "http"], ["cdn", "lb", "http"], ["lb", "app", "http"], ["app", "cache", "query"], ["app", "sql", "query"], ["app", "queue", "publish"]] as const;

function StartHere({ guide }: { guide: GuideSummary[] }) {
  const { t } = useTranslation();
  const diagram = useMemo<Diagram>(
    () => ({
      parts: SPOTS.map(([kind, x, y]) => ({ id: kind, kind, x: x * UNIT, y: y * UNIT, name: kindName(t, kind) })),
      wires: WIRES.map(([from, to, protocol]) => ({ id: `${from}-${to}`, from, to, kind: wireKind(protocol), labelShown: false, rate: protocol === "publish" ? 0.6 : 1 })),
    }),
    [t],
  );
  const read = (k: ComponentKind) => guide.find((g) => g.kind === k)?.read;
  const next = START_HERE.find((k) => !read(k));
  return (
    <section className="panel grid overflow-hidden lg:grid-cols-[21rem_minmax(0,1fr)]" aria-labelledby="start-here" data-testid="start-here">
      <div className="flex flex-col gap-3 px-[30px] py-[26px]">
        <h2 id="start-here" className="text-xl font-bold">
          {t("guide.startHere")}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t("guide.startHereBody")}</p>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm font-semibold">
          {START_HERE.map((k) => (
            <li key={k}>
              <Link to="/guide/$kind" params={{ kind: k }} className="inline-flex items-center gap-1 text-primary hover:underline">
                {kindName(t, k)}
                {read(k) && <Check aria-label={t("guide.read")} className="size-3.5 text-green" />}
              </Link>
            </li>
          ))}
        </ul>
        {next && (
          <Button size="lg" className="mt-1 self-start" asChild>
            <Link to="/guide/$kind" params={{ kind: next }}>
              {t(next === START_HERE[0] ? "guide.readFirst" : "guide.readNext")}
            </Link>
          </Button>
        )}
      </div>
      <FlowView diagram={diagram} label={t("guide.startHereAlt")} pad={[26, 30, 18, 30]} kmax={40} className="h-64 bg-canvas lg:h-auto lg:min-h-[17rem] min-[2200px]:min-h-[22rem]" testId="start-here-scene" />
    </section>
  );
}

function Tile({ g }: { g: GuideSummary }) {
  const { t, i18n } = useTranslation();
  const line = i18n.language.startsWith("es") ? g.one_liner_es : g.one_liner;
  return (
    <li>
      <Link to="/guide/$kind" params={{ kind: g.kind }} title={line} className="panel relative flex h-full min-h-32 flex-col items-center gap-1 rounded-[18px] px-2 pt-4 pb-3 text-center hover:bg-control" data-testid="guide-tile">
        <PartPicture kind={g.kind} />
        <span className="text-[13px] leading-tight font-semibold">{kindName(t, g.kind)}</span>
        <span className="sr-only">{line}</span>
        {g.read && (
          <span className="absolute top-2.5 right-2.5 grid size-5 place-items-center rounded-full bg-green/20 text-green" title={t("guide.read")}>
            <Check aria-hidden className="size-3.5" strokeWidth={3} />
            <span className="sr-only">{t("guide.read")}</span>
          </span>
        )}
      </Link>
    </li>
  );
}

export function GuideIndex() {
  const { t, i18n } = useTranslation();
  const guide = useGuide();
  const registry = useRegistry();
  const [q, setQ] = useState("");
  const flows = useDecideFlows();
  const es = i18n.language.startsWith("es");

  if (guide.error) {
    return (
      <Page title={t("guide.title")}>
        <EmptyState icon={BookOpen} title={t("guide.unavailable")} body={describeError(i18n, guide.error).summary} />
      </Page>
    );
  }
  if (!guide.data || !registry.data) {
    return (
      <Page title={t("guide.title")}>
        <Skeleton className="h-96 w-full" />
      </Page>
    );
  }
  const reg = registry.data;
  const all = guide.data;
  const needle = q.trim().toLowerCase();
  const shown = needle ? all.filter((g) => `${kindName(t, g.kind)} ${es ? g.one_liner_es : g.one_liner} ${g.kind}`.toLowerCase().includes(needle)) : all;
  const to = (path: "/guide/parts-at-work" | "/patterns" | "/numbers" | "/glossary", label: string) => (
    <Button variant="secondary" asChild>
      <Link to={path}>{label}</Link>
    </Button>
  );
  return (
    <Page
      title={t("guide.title")}
      intro={<span data-testid="guide-progress">{t("guide.subtitle", { read: all.filter((g) => g.read).length, total: all.length })}</span>}
      actions={
        <>
          <label className="relative block w-60">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("guide.search")} aria-label={t("guide.searchLabel")} className="pl-10" />
          </label>
          {to("/guide/parts-at-work", t("atWork.title"))}
          {to("/patterns", t("patterns.title"))}
          {to("/numbers", t("numbers.title"))}
          {to("/glossary", t("glossary.title"))}
          <PrintMenu what="guide" name={t("guide.title")} label={t("print.wholeGuide")} />
        </>
      }
    >
      {!needle && <StartHere guide={all} />}
      {!needle && (flows.data ?? []).length > 0 && (
        <section aria-labelledby="decide-h" className="space-y-2.5" data-testid="decide-list">
          <h2 id="decide-h" className="text-base font-bold">
            {t("decide.title")}
          </h2>
          <ul className="flex flex-wrap gap-2">
            {(flows.data ?? []).map((f) => (
              <li key={f.id}>
                <Link to="/decide/$id" params={{ id: f.id }} className="block rounded-[13px] bg-card px-4 py-2.5 text-sm font-semibold shadow-card hover:bg-control">
                  {es ? f.title_es : f.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {shown.length === 0 && <p className="text-muted-foreground">{t("guide.noMatch")}</p>}
      {reg.categories.map((c) => {
        const items = shown.filter((g) => kindSpec(reg, g.kind).category === c);
        if (items.length === 0) return null;
        return (
          <section key={c} aria-labelledby={`cat-${c}`} className="space-y-2.5">
            <h2 id={`cat-${c}`} className="flex items-center gap-2.5 text-base font-bold">
              <span aria-hidden className="size-3 rounded-[3px]" style={{ background: `var(--cat-${c})` }} />
              {categoryName(t, c)}
            </h2>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2.5 min-[2200px]:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]">
              {items.map((g) => (
                <Tile key={g.kind} g={g} />
              ))}
            </ul>
          </section>
        );
      })}
    </Page>
  );
}

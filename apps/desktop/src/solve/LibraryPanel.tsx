// The component library (left panel): every kind as a drawn part, by category, plus zones and
// notes. A click (or Enter) adds the part where there is room; dragging puts it exactly there.
// Both open the product picker. Folded, it is a strip of small tiles.
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronRight, ChevronsLeft, ChevronsRight, Info, Search } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { Category, ComponentKind, KindSpec, MetaKind, Registry } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { PartPicture } from "@/flow/PartPicture";
import { useGuidePage } from "@/lib/queries";
import { normalizeForSearch } from "@/app/paletteFilter";
import { requestAdd, type AddRequest } from "@/solve/bridge";
import { KIND_MIME } from "@/solve/Canvas";
import { Glyph } from "@/solve/icons";
import { categoryName, flavourName, kindName } from "@/solve/registry";
import { QuickLookPopover } from "@/solve/QuickLookPopover";
import { useGuideLinks } from "@/solve/guideLinks";

type Row = { key: string; label: string; icon: string; category: Category | "meta"; req: AddRequest; spec?: KindSpec };

const META_ICON: Record<MetaKind, string> = { region: "zone", az: "zone", note: "note" };

function startDrag(e: React.DragEvent, req: AddRequest) {
  e.dataTransfer.setData(KIND_MIME, JSON.stringify(req));
  e.dataTransfer.effectAllowed = "copy";
}

export function LibraryPanel({ registry, onFold }: { registry: Registry; onFold?: () => void }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string>("all");
  const [quickLook, setQuickLook] = useState<{ spec: KindSpec; anchor: HTMLElement } | null>(null);
  const asideRef = useRef<HTMLElement>(null);

  const chips = useMemo(() => [{ id: "all", title: t("library.all") }, ...registry.categories.map((c) => ({ id: c as string, title: categoryName(t, c) })), { id: "meta", title: t("library.meta") }], [registry, t]);
  const groups = useMemo(() => {
    const q = normalizeForSearch(query);
    const matches = (texts: string[]) => q === "" || texts.some((s) => normalizeForSearch(s).includes(q));
    const out: { id: string; title: string; rows: Row[] }[] = registry.categories.map((c) => ({
      id: c,
      title: categoryName(t, c),
      rows: registry.kinds
        .filter((k) => k.category === c)
        .filter((k) => matches([kindName(t, k.kind), ...k.flavours.map((f) => flavourName(t, f.flavour))]))
        .map((k) => ({ key: k.kind, label: kindName(t, k.kind), icon: k.icon, category: k.category, req: { kind: k.kind }, spec: k })),
    }));
    const meta: Row[] = registry.meta
      .filter((m) => matches([t(`canvas.zone.${m.kind}`)]))
      .map((m) => ({ key: m.kind, label: t(`canvas.zone.${m.kind}`), icon: META_ICON[m.kind], category: "meta", req: { meta: m.kind } }));
    out.push({ id: "meta", title: t("library.meta"), rows: meta });
    // A search looks everywhere, whatever chip is on.
    return out.filter((g) => g.rows.length > 0 && (q !== "" || group === "all" || g.id === group));
  }, [query, group, registry, t]);

  return (
    <aside ref={asideRef} aria-label={t("library.title")} className="panel flex h-full min-h-0 flex-col overflow-hidden rounded-3xl" data-testid="library">
      <div className="flex items-center gap-2 px-3 pt-4">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-muted-foreground" />
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("library.search")} aria-label={t("library.searchLabel")} className="h-11 pl-10" data-testid="library-search" />
        </div>
        {onFold && (
          <Button variant="ghost" size="icon-sm" aria-label={t("library.fold")} title={t("library.fold")} onClick={onFold} data-testid="library-fold">
            <ChevronsLeft aria-hidden className="size-4" />
          </Button>
        )}
      </div>
      <div role="group" aria-label={t("library.groups")} className="flex flex-wrap gap-1.5 px-3 pb-3 pt-2.5">
        {chips.map((c) => {
          const on = query === "" && c.id === group;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setGroup(c.id);
                setQuery("");
              }}
              className="h-8 rounded-[10px] bg-control px-2.5 text-[13px] font-semibold hover:bg-control-hover aria-pressed:bg-foreground aria-pressed:text-background"
              data-testid={`library-group-${c.id}`}
            >
              {c.title}
            </button>
          );
        })}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {groups.length === 0 && <p className="px-1 py-4 text-sm text-muted-foreground">{t("library.noMatch")}</p>}
        {groups.map((g) => (
          <section key={g.id} aria-labelledby={`library-${g.id}`} className="mb-4">
            <h3 id={`library-${g.id}`} className={groups.length > 1 ? "mb-1.5 px-1 text-[13px] text-muted-foreground" : "sr-only"}>
              {g.title}
            </h3>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))] gap-2">
              {g.rows.map((r) => (
                <li key={r.key} className="group relative">
                  <div
                    role="button"
                    tabIndex={0}
                    draggable
                    onDragStart={(e) => startDrag(e, r.req)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        requestAdd({ ...r.req, pick: true });
                      }
                    }}
                    // A double click is one wish, not two parts.
                    onClick={(e) => e.detail < 2 && requestAdd({ ...r.req, pick: true })}
                    aria-label={t("library.add", { name: r.label })}
                    className="well flex h-full cursor-pointer flex-col items-center justify-start rounded-2xl px-1 pb-2.5 pt-1 text-center outline-none hover:bg-control-hover focus-visible:ring-[3px] focus-visible:ring-ring active:cursor-grabbing"
                    data-testid="library-row"
                    data-kind={r.key}
                  >
                    {r.category === "meta" ? (
                      <span className="grid h-[78px] w-24 place-items-center text-muted-foreground" aria-hidden>
                        <Glyph icon={r.icon} className="size-9" />
                      </span>
                    ) : (
                      <PartPicture kind={r.key} />
                    )}
                    <span className="max-w-full text-[12.5px] font-semibold leading-tight [overflow-wrap:anywhere]">{r.label}</span>
                  </div>
                  {r.spec && (
                    <button
                      type="button"
                      className="absolute right-1 top-1 grid size-7 place-items-center rounded-[9px] text-muted-foreground opacity-60 outline-none hover:bg-control hover:text-foreground focus-visible:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring group-hover:opacity-100"
                      aria-label={t("library.quickLook", { name: r.label })}
                      aria-expanded={quickLook?.spec.kind === r.spec.kind}
                      onClick={(e) => {
                        const row = (e.currentTarget as HTMLElement).closest("li") as HTMLElement;
                        setQuickLook(quickLook?.spec.kind === r.spec!.kind ? null : { spec: r.spec!, anchor: row });
                      }}
                    >
                      <Info aria-hidden className="size-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {quickLook && (
        <QuickLookPopover
          spec={quickLook.spec}
          anchor={quickLook.anchor}
          besideRef={asideRef}
          onClose={() => setQuickLook(null)}
          onDragStart={(e) => startDrag(e, { kind: quickLook.spec.kind })}
        >
          <QuickLookEntry kind={quickLook.spec.kind} onOpen={() => setQuickLook(null)} />
        </QuickLookPopover>
      )}
    </aside>
  );
}

/** The Guide's short version: definition, when to use it, what to watch for, Open in Guide. */
function QuickLookEntry({ kind, onOpen }: { kind: ComponentKind; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const page = useGuidePage(kind);
  const guideLinks = useGuideLinks();
  const es = i18n.language.startsWith("es");
  if (page.isLoading) return <Skeleton className="h-24 w-full" />;
  const e = page.data?.entry;
  return (
    <div className="space-y-3 pt-1" data-testid="quick-look-entry">
      {e && (
        <>
          <p className="text-base">{es ? e.one_liner_es : e.one_liner}</p>
          <div>
            <h4 className="mb-1 font-[650]">{t("guide.useWhen")}</h4>
            <ul className="space-y-1">
              {(es ? e.use_when_es : e.use_when).slice(0, 3).map((s) => (
                <li key={s} className="flex gap-2">
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-green" />
                  {s}
                </li>
              ))}
            </ul>
          </div>
          {e.pitfalls[0] && (
            <p className="well rounded-2xl p-3.5">
              <span className="font-semibold">{t("library.watchFor")}</span> {es ? e.pitfalls[0].body_es : e.pitfalls[0].body}
            </p>
          )}
        </>
      )}
      <div className="flex items-center justify-between gap-3 pt-1 text-xs text-muted-foreground">
        <span>{t("library.dragHint")}</span>
        {guideLinks && (
          <Link to="/guide/$kind" params={{ kind }} onClick={onOpen} className="flex shrink-0 items-center gap-1 text-sm font-semibold text-primary-ink underline-offset-4 hover:underline">
            {t("library.openInGuide")}
            <ChevronRight aria-hidden className="size-4" />
          </Link>
        )}
      </div>
    </div>
  );
}

/** The folded library: one tile per kind, its name on hover, and a button that opens it all. */
export function LibraryStrip({ registry, onOpen }: { registry: Registry; onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <aside aria-label={t("library.title")} className="panel mr-4 flex h-full w-16 shrink-0 flex-col items-center rounded-3xl py-3" data-testid="library-strip">
      <Button variant="ghost" size="icon-sm" onClick={onOpen} aria-label={t("library.unfold")} title={t("library.unfold")} data-testid="library-open">
        <ChevronsRight aria-hidden className="size-4" />
      </Button>
      <ul className="mt-1 min-h-0 flex-1 space-y-0.5 overflow-y-auto [scrollbar-width:none]">
        {registry.kinds.map((k) => {
          const label = kindName(t, k.kind);
          return (
            <li key={k.kind}>
              <div
                role="button"
                tabIndex={0}
                draggable
                title={label}
                onDragStart={(e) => startDrag(e, { kind: k.kind })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    requestAdd({ kind: k.kind, pick: true });
                  }
                }}
                onClick={() => requestAdd({ kind: k.kind, pick: true })}
                aria-label={t("library.add", { name: label })}
                className="cursor-pointer rounded-xl outline-none hover:bg-control focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring active:cursor-grabbing"
                data-testid="library-row"
                data-kind={k.kind}
              >
                <PartPicture kind={k.kind} w={54} h={46} />
              </div>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

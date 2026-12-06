// The component library (left panel): every kind as a row with its own icon tile, grouped
// by category with collapsible headers and counts, plus zones and notes. Rows drag onto
// the canvas; Enter adds at the viewport centre (both open the flavour picker).
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, ChevronRight, Info, Search } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { Category, ComponentKind, KindSpec, MetaKind, Registry } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useGuidePage } from "@/lib/queries";
import { normalizeForSearch } from "@/app/paletteFilter";
import { cn } from "@/lib/utils";
import { requestAdd, type AddRequest } from "@/solve/bridge";
import { KIND_MIME } from "@/solve/Canvas";
import { Glyph, GlyphTile } from "@/solve/icons";
import { categoryName, flavourName, kindName } from "@/solve/registry";
import { QuickLookPopover } from "@/solve/QuickLookPopover";
import { useGuideLinks } from "@/solve/guideLinks";

type Row = { key: string; label: string; icon: string; category: Category | "meta"; req: AddRequest; spec?: KindSpec };

const META_ICON: Record<MetaKind, string> = { region: "zone", az: "zone", note: "note" };

function startDrag(e: React.DragEvent, req: AddRequest) {
  e.dataTransfer.setData(KIND_MIME, JSON.stringify(req));
  e.dataTransfer.effectAllowed = "copy";
}

export function LibraryPanel({ registry }: { registry: Registry }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [quickLook, setQuickLook] = useState<{ spec: KindSpec; anchor: HTMLElement } | null>(null);
  const asideRef = useRef<HTMLElement>(null);

  const groups = useMemo(() => {
    const q = normalizeForSearch(query);
    const matches = (texts: string[]) => q === "" || texts.some((s) => normalizeForSearch(s).includes(q));
    const out: { id: string; title: string; rows: Row[] }[] = registry.categories.map((c) => ({
      id: c,
      title: categoryName(t, c),
      rows: registry.kinds
        .filter((k) => k.category === c)
        .filter((k) => matches([kindName(t, k.kind), ...k.flavours.map((f) => flavourName(t, f.flavour))]))
        .map((k) => ({
          key: k.kind,
          label: kindName(t, k.kind),
          icon: k.icon,
          category: k.category,
          req: { kind: k.kind },
          spec: k,
        })),
    }));
    const meta: Row[] = registry.meta
      .filter((m) => matches([t(`canvas.zone.${m.kind === "note" ? "note" : m.kind}`)]))
      .map((m) => ({
        key: m.kind,
        label: t(`canvas.zone.${m.kind === "note" ? "note" : m.kind}`),
        icon: META_ICON[m.kind],
        category: "meta",
        req: { meta: m.kind },
      }));
    out.push({ id: "meta", title: t("library.meta"), rows: meta });
    return out.filter((g) => g.rows.length > 0);
  }, [query, registry, t]);

  const toggle = (id: string) =>
    setCollapsed((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <aside ref={asideRef} aria-label={t("library.title")} className="flex h-full min-h-0 flex-col bg-background" data-testid="library">
      <div className="flex items-baseline justify-between px-4 pb-2 pt-4">
        <h2 className="text-base font-semibold">{t("library.title")}</h2>
        <span className="text-xs text-muted-foreground">{t("library.hint")}</span>
      </div>
      <div className="relative px-4 pb-3">
        <Search aria-hidden className="pointer-events-none absolute left-6.5 top-2.5 size-4 text-muted-foreground" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("library.search")}
          aria-label={t("library.searchLabel")}
          className="bg-card pl-8"
          data-testid="library-search"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {groups.length === 0 && <p className="px-2 py-4 text-sm text-muted-foreground">{t("library.noMatch")}</p>}
        {groups.map((g) => {
          const open = query !== "" || !collapsed.has(g.id);
          const headId = `library-${g.id}`;
          return (
            <section key={g.id} aria-labelledby={headId} className="mb-1">
              <h3 id={headId}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent"
                  aria-expanded={open}
                  onClick={() => toggle(g.id)}
                >
                  <span>
                    {g.title} · {g.rows.length}
                  </span>
                  {open ? <ChevronDown aria-hidden className="size-3.5" /> : <ChevronRight aria-hidden className="size-3.5" />}
                </button>
              </h3>
              {open && (
                <ul className="space-y-0.5">
                  {g.rows.map((r) => (
                    <li key={r.key} className="group flex items-center gap-1">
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
                        onDoubleClick={() => requestAdd({ ...r.req, pick: true })}
                        aria-label={t("library.add", { name: r.label })}
                        className={cn(
                          "flex min-w-0 flex-1 cursor-grab items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-accent active:cursor-grabbing",
                        )}
                        data-testid="library-row"
                        data-kind={r.key}
                      >
                        {r.category === "meta" ? (
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground" aria-hidden>
                            <Glyph icon={r.icon} />
                          </span>
                        ) : (
                          <GlyphTile icon={r.icon} category={r.category} kind={r.spec?.kind} />
                        )}
                        <span className="truncate">{r.label}</span>
                      </div>
                      {r.spec && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-muted-foreground opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
                          aria-label={t("library.quickLook", { name: r.label })}
                          aria-expanded={quickLook?.spec.kind === r.spec.kind}
                          onClick={(e) => {
                            const row = (e.currentTarget as HTMLElement).closest("li") as HTMLElement;
                            setQuickLook(quickLook?.spec.kind === r.spec!.kind ? null : { spec: r.spec!, anchor: row });
                          }}
                        >
                          <Info aria-hidden className="size-3.5" />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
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
    <div className="space-y-3 pt-2" data-testid="quick-look-entry">
      {e && (
        <>
          <p className="text-base">{es ? e.one_liner_es : e.one_liner}</p>
          <div>
            <h4 className="mb-1 text-xs font-semibold tracking-wide text-green uppercase">{t("guide.useWhen")}</h4>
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
            <p className="rounded-md border bg-muted p-3">
              <span className="font-semibold">{t("library.watchFor")}</span> {es ? e.pitfalls[0].body_es : e.pitfalls[0].body}
            </p>
          )}
        </>
      )}
      <div className="flex items-center justify-between gap-3 border-t pt-3 text-xs text-muted-foreground">
        <span>{t("library.dragHint")}</span>
        {guideLinks && (
          <Link to="/guide/$kind" params={{ kind }} onClick={onOpen} className="flex items-center gap-1 text-sm font-semibold text-primary underline underline-offset-4">
            {t("library.openInGuide")}
            <ChevronRight aria-hidden className="size-4" />
          </Link>
        )}
      </div>
    </div>
  );
}

/** The folded library (screen 21): one draggable tile per kind, its name on hover, and a
 * button that opens the full library. Keyboard: Enter on a tile adds it (flavour picker). */
export function LibraryStrip({ registry, onOpen }: { registry: Registry; onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <aside aria-label={t("library.title")} className="flex h-full w-14 shrink-0 flex-col items-center border-r bg-background" data-testid="library-strip">
      <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto py-3">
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
                onDoubleClick={() => requestAdd({ kind: k.kind, pick: true })}
                aria-label={t("library.add", { name: label })}
                className="cursor-grab rounded-[10px] p-0.5 hover:bg-accent active:cursor-grabbing"
                data-testid="library-row"
                data-kind={k.kind}
              >
                <GlyphTile icon={k.icon} category={k.category} kind={k.kind} className="size-9 [&_svg]:size-5" />
              </div>
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={onOpen} className="mb-3 rounded-md px-1.5 py-1 font-mono text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground" data-testid="library-open">
        {t("library.open")}
      </button>
    </aside>
  );
}

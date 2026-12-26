// The empty canvas (A5, screen 15): it says what to do. A drop target, three starter systems
// to begin from (each a small design inserted at the centre, then edited like any other),
// and the keys that find anything.
import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { Design, Protocol } from "@/bindings";
import { FlowView } from "@/flow/FlowView";
import { diagramOf } from "@/solve/diagram";
import { SCHEMA_VERSION } from "@/solve/store";

type StarterNode = { key: string; kind: Design["nodes"][number]["kind"]; flavour: Design["nodes"][number]["flavour"]; x: number; y: number };
type Starter = { id: "client-server" | "web-db" | "queue-workers"; nodes: StarterNode[]; edges: [string, string, Protocol][] };

export const STARTERS: Starter[] = [
  {
    id: "client-server",
    nodes: [
      { key: "client", kind: "client", flavour: "web", x: 0, y: 0 },
      { key: "app", kind: "app", flavour: "go", x: 0, y: 170 },
    ],
    edges: [["client", "app", "http"]],
  },
  {
    id: "web-db",
    nodes: [
      { key: "client", kind: "client", flavour: "web", x: 0, y: 0 },
      { key: "lb", kind: "lb", flavour: "nginx", x: 0, y: 170 },
      { key: "app", kind: "app", flavour: "go", x: 0, y: 340 },
      { key: "db", kind: "sql", flavour: "postgresql", x: 0, y: 510 },
    ],
    edges: [
      ["client", "lb", "http"],
      ["lb", "app", "http"],
      ["app", "db", "query"],
    ],
  },
  {
    id: "queue-workers",
    nodes: [
      { key: "client", kind: "client", flavour: "web", x: 0, y: 0 },
      { key: "app", kind: "app", flavour: "go", x: 0, y: 170 },
      { key: "queue", kind: "queue", flavour: "sqs", x: 0, y: 340 },
      { key: "workers", kind: "worker", flavour: "celery", x: 0, y: 510 },
    ],
    edges: [
      ["client", "app", "http"],
      ["app", "queue", "publish"],
      ["queue", "workers", "consume"],
    ],
  },
];

/** A starter as a design fragment with fresh ids (the store places it at the centre). */
export function starterDesign(s: Starter, stamp = Date.now().toString(36)): Design {
  const id = (k: string) => `${k}-${stamp}`;
  return {
    schema_version: SCHEMA_VERSION,
    id: `starter-${stamp}`,
    name: s.id,
    problem_id: null,
    nodes: s.nodes.map((n) => ({ id: id(n.key), kind: n.kind, flavour: n.flavour, label: "", position: { x: n.x, y: n.y }, props: {}, group_id: null })),
    edges: s.edges.map(([a, b, protocol], i) => ({ id: id(`e${i}`), from: id(a), to: id(b), protocol })),
    groups: [],
    notes: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  } as Design;
}

const PAD = [6, 4, 8, 4] as const;

export function EmptyCanvas({ onStart }: { onStart: (d: Design) => void }) {
  const { t } = useTranslation();
  const pictures = useMemo(() => STARTERS.map((s) => diagramOf(t, starterDesign(s, "still"))), [t]);
  // F3: "/" (as the hint says) focuses the library's search, unless you're typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      const search = () => document.querySelector<HTMLInputElement>('[data-testid="library-search"]'), strip = document.querySelector<HTMLElement>('[data-testid="library-open"]');
      if (!search() && !strip) return;
      e.preventDefault();
      if (search()) search()!.focus();
      else {
        strip!.click();
        requestAnimationFrame(() => search()?.focus());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="pointer-events-none absolute inset-0 z-[5] flex flex-col items-center justify-center gap-4 overflow-hidden px-6 pb-6 pt-20" data-testid="empty-canvas">
      <p className="kb-drop-hint shrink-0 rounded-2xl border-2 border-dashed border-primary bg-card px-6 py-4 text-center font-semibold text-primary-ink">{t("canvas.empty.drop")}</p>
      <h2 className="mt-2 shrink-0 text-lg">{t("canvas.empty.title")}</h2>
      <ul className="pointer-events-auto grid w-full max-w-3xl shrink-0 grid-cols-3 gap-3">
        {STARTERS.map((s, i) => (
          <li key={s.id}>
            <button type="button" onClick={() => onStart(starterDesign(s))} className="panel flex size-full flex-col items-center gap-1 rounded-2xl p-2 pb-3 text-sm font-semibold hover:bg-control" data-testid={`starter-${s.id}`}>
              <FlowView small diagram={pictures[i]!} label="" bare grid={false} names={false} pad={PAD} className="h-32 w-full" />
              {t(`canvas.empty.${s.id}`)}
            </button>
          </li>
        ))}
      </ul>
      <p className="shrink-0 text-center text-xs text-muted-foreground">{t("canvas.empty.keys", { slash: "/", palette: "Ctrl K" })}</p>
    </div>
  );
}

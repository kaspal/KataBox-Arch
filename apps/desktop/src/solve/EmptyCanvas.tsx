// The empty canvas (A5, screen 15): it says what to do. A drop target, three starter systems
// to begin from (each a small design inserted at the centre, then edited like any other),
// and the keys that find anything.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Stage } from "@katabox/stage/react";
import { SHAPES, Scene, UV, layersOf, lookOf, ringFor, type Theme, type ThemeId } from "@katabox/stage";
import type { Design, Protocol } from "@/bindings";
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

function thumbScene(s: Starter) {
  return ({ theme }: { theme: Theme }) => {
    const sc = new Scene(theme);
    sc.floor({ x0: -3.5, x1: 3.5, y0: -3.5, y1: 3.5 });
    // Lay the chain out left to right on the floor.
    const at = (i: number) => UV(-3 + (i * 6) / Math.max(1, s.nodes.length - 1), 0);
    s.edges.forEach(([a, b]) => {
      const ia = s.nodes.findIndex((n) => n.key === a),
        ib = s.nodes.findIndex((n) => n.key === b);
      sc.wire(at(ia), at(ib), { ra: 0.8, rb: 0.8 });
    });
    s.nodes.forEach((n, i) => {
      const look = lookOf(n.kind);
      const [x, y] = at(i);
      sc.prism({ x, y, ring: look.shape === "crowd" ? SHAPES.slab(1.4, 1.1, 0.3) : ringFor(look, 0.55), h: look.shape === "crowd" ? 0.2 : look.h * 0.6, fam: look.family, icon: look.icon, iconSize: 0.4 });
    });
    return { layers: layersOf(sc.build()), alt: "" };
  };
}

function theme(): ThemeId {
  const v = document.documentElement.dataset.theme;
  return v === "ink" || v === "blueprint" ? v : "paper";
}

export function EmptyCanvas({ onStart }: { onStart: (d: Design) => void }) {
  const { t } = useTranslation();
  const [scenes] = useState(() => STARTERS.map(thumbScene));
  // F3: "/" (as the hint says) focuses the library's search, unless you're typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      const search = document.querySelector<HTMLInputElement>('[data-testid="library-search"]');
      if (!search) return;
      e.preventDefault();
      search.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="pointer-events-none absolute inset-0 z-[5] flex flex-col items-center justify-center gap-5" data-testid="empty-canvas">
      <div className="kb-drop-hint rounded-2xl border-2 border-dashed border-primary bg-accent-soft/60 px-6 py-5 font-semibold text-primary-ink">
        {t("canvas.empty.drop")}
      </div>
      <h2 className="font-display text-lg font-bold">{t("canvas.empty.title")}</h2>
      <ul className="pointer-events-auto flex gap-3">
        {STARTERS.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => onStart(starterDesign(s))}
              className="flex w-36 flex-col items-center gap-1 rounded-xl border border-line bg-card p-2 text-sm font-semibold hover:border-ol"
              data-testid={`starter-${s.id}`}
            >
              <Stage scene={scenes[i]!} theme={theme()} className="h-20 w-full" />
              {t(`canvas.empty.${s.id}`)}
            </button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        {t("canvas.empty.keys", { slash: "/", palette: "Ctrl K" })}
      </p>
    </div>
  );
}

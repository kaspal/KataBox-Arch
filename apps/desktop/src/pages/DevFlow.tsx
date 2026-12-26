// /dev/flow (development builds only): the living diagram on its own. Every kind and state, small
// real designs at work, and any shipped design in either view; `check` lays out all of them and
// reports names that are hidden or in the way (`node scripts/flow-check.mjs` runs it).
//   #/dev/flow?kinds   #/dev/flow?states   #/dev/flow?design=<part of a path>   #/dev/flow?check
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import type { Design } from "@/bindings";
import { FlowView, KINDS, type Diagram, type FlowPart, type PartLoad, type ViewName } from "@/flow";
import { diagramOf, flowWords } from "@/solve/diagram";
import { kindName } from "@/solve/registry";
import { checkDesigns, type Fault } from "@/flow/check";

const FILES = import.meta.glob("../../../../content/**/*.kbarch", { query: "?raw", import: "default" }) as Record<string, () => Promise<string>>;
const parse = (raw: string): Design => {
  const d = JSON.parse(raw) as { design?: Design } & Design;
  return d.design ?? d;
};
const short = (p: string) => p.replace(/^.*\/content\//, "");

function Kinds({ view, states }: { view: ViewName; states: boolean }) {
  const { t, i18n } = useTranslation();
  const words = useMemo(() => flowWords(t, i18n.language), [t, i18n.language]);
  const kinds = Object.keys(KINDS);
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3 p-4">
      {kinds.flatMap((kind) =>
        (states ? (["ok", "hot", "dead", "copies"] as const) : (["ok"] as const)).map((s) => {
          const part: FlowPart = { id: kind, kind, x: 0, y: 0, name: kindName(t, kind as never), state: s === "copies" ? "ok" : s, copies: s === "copies" ? 6 : 1 };
          const load: Record<string, PartLoad> | null = states ? { [kind]: { util: s === "hot" ? 97 : s === "copies" ? 72 : 38, queue: s === "hot" ? 48 : 0, down: s === "dead", overloaded: s === "hot" } } : null;
          return (
            <li key={kind + s} data-live className="overflow-hidden rounded-xl border bg-card">
              <FlowView diagram={{ parts: [part], wires: [] }} view={view} measured={load} words={words} names={states} small bare grid={false} kmax={46} pad={[18, 14, 12, 14]} label={kind} className="h-36" />
              {states ? null : <p className="px-2 pb-3 text-center text-sm font-semibold">{part.name}</p>}
            </li>
          );
        }),
      )}
    </ul>
  );
}

function One({ path, view }: { path: string; view: ViewName }) {
  const { t, i18n } = useTranslation();
  const words = useMemo(() => flowWords(t, i18n.language), [t, i18n.language]);
  const [d, setD] = useState<Design | null>(null);
  const key = Object.keys(FILES).find((p) => p.includes(path));
  useEffect(() => {
    if (key) void FILES[key]!().then((raw) => setD(parse(raw)));
  }, [key]);
  const diagram = useMemo<Diagram | null>(() => d && diagramOf(t, d), [d, t]);
  if (!diagram) return <p className="p-4">{key ?? `no design matches ${path}`}</p>;
  return <FlowView diagram={diagram} view={view} words={words} label={path} className="h-full" onFlow={(f) => ((window as unknown as { flow: unknown }).flow = f)} />;
}

function Check({ part }: { part: string }) {
  const { t } = useTranslation();
  const [out, setOut] = useState<{ done: number; faults: Fault[]; ms: number } | null>(null);
  useEffect(() => {
    void (async () => {
      await document.fonts.ready;
      // `check=1/4`: every fourth design, so several windows can share the work.
      const [i0, of] = part.split("/").map(Number) as [number, number];
      const files = Object.keys(FILES).sort().filter((_, i) => !of || i % of === i0), t0 = performance.now(), faults: Fault[] = [];
      for (let i = 0; i < files.length; i += 40) {
        const some = await Promise.all(files.slice(i, i + 40).map(async (p) => ({ name: short(p), diagram: diagramOf(t, parse(await FILES[p]!())) })));
        faults.push(...checkDesigns(some));
        setOut({ done: Math.min(files.length, i + 40), faults, ms: performance.now() - t0 });
        await new Promise((r) => setTimeout(r));
      }
      (window as unknown as { flowCheck: unknown }).flowCheck = { designs: files.length, faults, ms: performance.now() - t0 };
    })();
  }, [t, part]);
  return <pre className="p-4 text-xs">{out ? `${out.done} designs, ${out.faults.length} faults\n${out.faults.slice(0, 200).map((f) => `${f.design} ${f.view} ${f.width}: ${f.what}`).join("\n")}` : "…"}</pre>;
}

export function DevFlow() {
  const hash = useSyncExternalStore((on) => (window.addEventListener("hashchange", on), () => window.removeEventListener("hashchange", on)), () => window.location.hash);
  const q = new URLSearchParams(hash.split("?")[1] ?? "");
  const [view, setView] = useState<ViewName>(q.has("2d") ? "2d" : "iso");
  if (q.has("check")) return <Check part={q.get("check") ?? ""} />;
  return (
    <main className="relative h-full overflow-auto">
      <button type="button" className="fixed right-4 top-4 z-10 rounded-md border bg-card px-3 py-1.5" onClick={() => setView((v) => (v === "iso" ? "2d" : "iso"))} data-testid="dev-view">
        {view}
      </button>
      {q.has("design") ? <One key={hash} path={q.get("design")!} view={view} /> : <Kinds view={view} states={q.has("states")} />}
    </main>
  );
}

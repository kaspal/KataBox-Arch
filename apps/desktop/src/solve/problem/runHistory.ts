// A8.3: the last two judged runs of each problem (this session only), for the results' run
// compare, and the short "pulse" that points at a card from "Why this verdict".
import { create } from "zustand";
import type { Design, Judgement } from "@/bindings";

export type JudgedRun = { design: Design; judgement: Judgement };

type History = {
  byProblem: Record<string, JudgedRun[]>;
  record: (problemId: string, run: JudgedRun) => void;
};

export const useRunHistory = create<History>()((set) => ({
  byProblem: {},
  record: (problemId, run) =>
    set((s) => ({ byProblem: { ...s.byProblem, [problemId]: [...(s.byProblem[problemId] ?? []), run].slice(-2) } })),
}));

type Pulse = { id: string | null; n: number; pulse: (id: string) => void };

/** A card pulses for a moment (three beats; a steady ring with reduced motion). */
export const usePulse = create<Pulse>()((set) => ({
  id: null,
  n: 0,
  pulse: (id) => {
    set((s) => ({ id, n: s.n + 1 }));
    const n = usePulse.getState().n;
    setTimeout(() => {
      if (usePulse.getState().n === n) set({ id: null });
    }, 2400);
  },
}));

export type CardChange = { id: string; kind: "added" | "removed" | "changed"; label: string; changes: string[] };

/** What changed between two designs, card by card (props, flavour, label). */
export function cardDiff(before: Design, after: Design): CardChange[] {
  const out: CardChange[] = [];
  const old = new Map(before.nodes.map((n) => [n.id, n]));
  const now = new Map(after.nodes.map((n) => [n.id, n]));
  const name = (n: Design["nodes"][number]) => n.label.trim() || n.kind;
  for (const n of after.nodes) {
    const o = old.get(n.id);
    if (!o) {
      out.push({ id: n.id, kind: "added", label: name(n), changes: [] });
      continue;
    }
    const changes: string[] = [];
    if (o.flavour !== n.flavour) changes.push(`flavour: ${o.flavour} → ${n.flavour}`);
    if (o.label !== n.label) changes.push(`label: ${o.label || "—"} → ${n.label || "—"}`);
    const keys = new Set([...Object.keys(o.props), ...Object.keys(n.props)]);
    for (const k of [...keys].sort()) {
      const a = JSON.stringify(o.props[k] ?? null),
        b = JSON.stringify(n.props[k] ?? null);
      if (a !== b) changes.push(`${k}: ${o.props[k] ?? "—"} → ${n.props[k] ?? "—"}`);
    }
    if (changes.length) out.push({ id: n.id, kind: "changed", label: name(n), changes });
  }
  for (const o of before.nodes) if (!now.has(o.id)) out.push({ id: o.id, kind: "removed", label: name(o), changes: [] });
  return out;
}

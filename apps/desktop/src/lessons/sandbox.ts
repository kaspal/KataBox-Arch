// "Open in the Sandbox": the design a step was measured with, as an unsaved design laid out like
// the picture. It keeps its parts' ids, because the lesson's traffic may name them (a server that
// goes down), and the Sandbox offers that traffic beside its own.
import { useNavigate } from "@tanstack/react-router";
import type { Design, Measured } from "@/bindings";
import type { Diagram } from "@/flow";
import { UNIT } from "@/flow/camera";
import { baseOf } from "@/flow/kinds";
import { useRun } from "@/solve/run/runStore";
import { newId, useEditor } from "@/solve/store";

/** One step of the picture's grid on the Sandbox's canvas, where a card is wider than it is high. */
const STEP = { x: 112, y: 72 };
const NEAR = 1.75;

/** The design with its parts where the picture has them. Parts the picture leaves out find a free
 * place beside what they are wired to. A picture that shows another system changes nothing. */
export function likeThePicture(design: Design, picture: Diagram): Design {
  const cells = picture.parts.map((p) => ({ id: p.id, kind: baseOf(p.kind), x: p.x / UNIT, y: p.y / UNIT, used: false })), at = new Map<string, { x: number; y: number }>();
  const take = (id: string, cell: (typeof cells)[number] | undefined) => {
    if (!cell) return;
    cell.used = true;
    at.set(id, { x: cell.x, y: cell.y });
  };
  for (const n of design.nodes) take(n.id, cells.find((c) => !c.used && c.id === n.id && c.kind === n.kind));
  for (const n of design.nodes) if (!at.has(n.id)) take(n.id, cells.find((c) => !c.used && c.kind === n.kind));
  if (at.size * 2 <= design.nodes.length) return design;
  const free = (x: number, y: number) => [...at.values()].every((p) => Math.abs(p.x - x) >= NEAR || Math.abs(p.y - y) >= NEAR);
  let left = design.nodes.filter((n) => !at.has(n.id));
  while (left.length) {
    const near = (id: string) => design.edges.flatMap((e) => (e.from === id ? [at.get(e.to)] : e.to === id ? [at.get(e.from)] : [])).filter((p) => p !== undefined);
    const n = left.find((x) => near(x.id).length) ?? left[0]!, by = near(n.id), list = by.length ? by : [...at.values()];
    const cx = Math.round(list.reduce((s, p) => s + p.x, 0) / list.length), cy = Math.round(list.reduce((s, p) => s + p.y, 0) / list.length);
    for (let r = 0, done = false; !done; r++)
      for (let k = 0; k < Math.max(1, 8 * r) && !done; k++) {
        const a = (k / Math.max(1, 8 * r)) * 2 * Math.PI, x = cx + Math.round(r * Math.cos(a)), y = cy + Math.round(r * Math.sin(a));
        if (!free(x, y)) continue;
        at.set(n.id, { x, y });
        done = true;
      }
    left = left.filter((x) => x !== n);
  }
  const x0 = Math.min(...[...at.values()].map((p) => p.x)), y0 = Math.min(...[...at.values()].map((p) => p.y));
  return { ...design, nodes: design.nodes.map((n) => ({ ...n, position: { x: Math.round((at.get(n.id)!.x - x0) * STEP.x), y: Math.round((at.get(n.id)!.y - y0) * STEP.y) } })) };
}

/** Puts a measured design in the Sandbox, with the traffic it was measured with ready to play. */
export function useOpenInSandbox() {
  const navigate = useNavigate();
  return (measured: Measured, picture: Diagram, name: string, run: string) => {
    const design = likeThePicture(measured.design, picture), id = newId("design");
    useRun.getState().stop();
    useEditor.getState().loadUnsaved({ ...design, id, name, problem_id: null, viewport: { x: 0, y: 0, zoom: 0.8 } });
    useEditor.getState().requestFit();
    useRun.getState().setLesson({ design: id, run, on: true });
    void navigate({ to: "/sandbox" });
  };
}

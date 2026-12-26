// The layout check: lays a design out at the sizes the app shows it and lists what a reader would
// trip over. It uses the same code as the screen, on a canvas nobody sees.
import { Flow } from "./flow";
import { footprint } from "./route";
import { lengthInside, meet, overlap, type Rect } from "./math";
import { apart, spreadOf } from "./camera";
import type { Diagram, PartLoad } from "./types";

export type Fault = { design: string; view: "iso" | "2d"; width: number; what: string };
export const SIZES: readonly (readonly [number, number])[] = [[1040, 720], [2300, 1240]];

/** Wires that run through a part they do not join. Free of any canvas. */
export function wireFaults(d: Diagram, wires: readonly { id: string; from: string; to: string; path: readonly (readonly [number, number])[] }[]): string[] {
  const parts = apart(d.parts), spread = spreadOf(parts), out: string[] = [];
  for (const w of wires)
    for (const p of parts) {
      if (p.id === w.from || p.id === w.to) continue;
      const r = footprint(p, spread, -4);
      let inside = 0;
      for (let k = 1; k < w.path.length; k++) inside += lengthInside(w.path[k - 1] as [number, number], w.path[k] as [number, number], r);
      if (inside > 3) out.push(`wire ${w.from}→${w.to} runs through ${p.id}`);
    }
  return out;
}

const shrink = (r: Rect, k: number): Rect => ({ x: r.x + (r.w * (1 - k)) / 2, y: r.y + (r.h * (1 - k)) / 2, w: r.w * k, h: r.h * k });

export function checkDesigns(list: readonly { name: string; diagram: Diagram }[]): Fault[] {
  const out: Fault[] = [];
  const flow = new Flow(document.createElement("canvas"), { glyph: () => null });
  flow.setReduced(true);
  flow.setSource("none");
  for (const { name, diagram } of list) {
    // Loads make names one line taller: the harder case, and the one a run shows.
    const loads: Record<string, PartLoad> = Object.fromEntries(diagram.parts.map((p) => [p.id, { util: 88, queue: 0, down: false, overloaded: false }]));
    for (const [w, h] of SIZES)
      for (const view of ["iso", "2d"] as const) {
        const say = (what: string) => out.push({ design: name, view, width: w, what });
        flow.setView(view, false);
        flow.setLoads(loads);
        flow.show(diagram);
        flow.size(w, h, 1);
        flow.fit(false);
        flow.draw();
        const { bodies, names, wires, scale } = flow.report();
        if (view === "2d" && w === SIZES[0]![0]) wireFaults(diagram, wires).forEach(say);
        for (let i = 0; i < bodies.length; i++)
          for (let j = i + 1; j < bodies.length; j++) {
            const a = bodies[i]!, b = bodies[j]!;
            if (overlap(shrink(a.rect, 0.8), shrink(b.rect, 0.8)) > 0.12 * Math.min(a.rect.w * a.rect.h, b.rect.w * b.rect.h)) say(`${a.id} hides ${b.id}`);
          }
        for (const n of names) {
          if (!n.shown) {
            say(`the name of ${n.id} does not fit`);
            continue;
          }
          const r = shrink(n.rect, 0.96);
          for (const b of bodies) if (b.id !== n.id && overlap(r, b.rect) > 40 * scale * scale) say(`the name of ${n.id} is on ${b.id}`);
          for (const m of names) if (m.id > n.id && m.shown && meet(r, shrink(m.rect, 0.96)) && overlap(r, m.rect) > 20 * scale * scale) say(`the names of ${n.id} and ${m.id} touch`);
          if (n.rect.x < -2 || n.rect.y < -2 || n.rect.x + n.rect.w > w + 2 || n.rect.y + n.rect.h > h + 2) say(`the name of ${n.id} is cut by the edge`);
        }
      }
  }
  flow.destroy();
  return out;
}

/** The stage of a lesson beside its panel in windows 960, 1280, 1600 and 3440 px wide, and the
 * room its cards and buttons keep free there. */
export const STAGES: readonly { window: number; w: number; h: number }[] = [{ window: 960, w: 536, h: 552 }, { window: 1280, w: 804, h: 752 }, { window: 1600, w: 1088, h: 922 }, { window: 3440, w: 2868, h: 1392 }];
/** A lesson has few parts and a wide stage: they may stand larger than in a design. */
export const STAGE_KMAX = 68;
export const stagePad = (w: number): readonly [number, number, number, number] => (w < 700 ? [76, 14, 50, 14] : [104, 28, 72, 28]);

/** Every state of a scene, in both views, at each size. */
export function checkScenes(list: readonly { name: string; states: ReadonlyMap<string, Diagram> }[], glyph: (kind: string) => Path2D | null = () => null): Fault[] {
  const out: Fault[] = [], flow = new Flow(document.createElement("canvas"), { glyph, pad: stagePad, kmax: STAGE_KMAX });
  flow.setReduced(true);
  flow.setSource("story");
  for (const { name, states } of list)
    for (const s of STAGES) {
      flow.size(s.w, s.h, 1);
      for (const view of ["iso", "2d"] as const) {
        flow.setView(view, false);
        for (const [state, diagram] of states) {
          const say = (what: string) => out.push({ design: `${name}/${state}`, view, width: s.window, what });
          flow.show(diagram);
          flow.fit(false);
          flow.draw();
          const { bodies, names, tags, scale } = flow.report(), room = stagePad(s.w), inside = (r: Rect) => r.x >= room[3] - 8 && r.y >= room[0] - 8 && r.x + r.w <= s.w - room[1] + 8 && r.y + r.h <= s.h - room[2] + 8;
          for (let i = 0; i < bodies.length; i++)
            for (let j = i + 1; j < bodies.length; j++) {
              const a = bodies[i]!, b = bodies[j]!;
              if (overlap(shrink(a.rect, 0.8), shrink(b.rect, 0.8)) > 0.1 * Math.min(a.rect.w * a.rect.h, b.rect.w * b.rect.h)) say(`${a.id} hides ${b.id}`);
            }
          for (const n of names) {
            if (!n.shown) {
              say(`the name of ${n.id} does not fit`);
              continue;
            }
            const r = shrink(n.rect, 0.94), own = bodies.find((b) => b.id === n.id)!.rect, away = Math.hypot(Math.max(0, r.x - own.x - own.w, own.x - r.x - r.w), Math.max(0, r.y - own.y - own.h, own.y - r.y - r.h));
            if (away > 26 * scale) say(`the name of ${n.id} is far from its part`);
            for (const b of bodies) if (b.id !== n.id && overlap(r, shrink(b.rect, 0.94)) > 30 * scale * scale) say(`the name of ${n.id} is on ${b.id}`);
            for (const m of names) if (m.id > n.id && m.shown && overlap(r, shrink(m.rect, 0.94)) > 16 * scale * scale) say(`the names of ${n.id} and ${m.id} touch`);
            if (!inside(n.rect)) say(`the name of ${n.id} is cut by the edge`);
          }
          tags.forEach((t, i) => {
            for (const b of bodies) if (overlap(shrink(t, 0.94), shrink(b.rect, 0.86)) > 30) say(`callout ${i + 1} is on ${b.id}`);
            for (const n of names) if (n.shown && overlap(t, shrink(n.rect, 0.94)) > 16) say(`callout ${i + 1} is on the name of ${n.id}`);
            for (const u of tags.slice(i + 1)) if (overlap(t, u) > 4) say("two callouts touch");
            if (!inside(t)) say(`callout ${i + 1} is cut by the edge`);
          });
        }
      }
    }
  flow.destroy();
  return out;
}

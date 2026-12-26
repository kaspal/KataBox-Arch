// Every sample and concept-card step shows its whole design in the clear: at two window sizes and
// in both views, each part lies between the title and the step card. Where a 2D design is too wide
// to read that way, the parts the step is about do. The fixture comes from the content (`cargo test -p ka-pack --test stories` keeps it in step).
import { describe, expect, it } from "vitest";
import stories from "@/test/fixtures/stories.json";
import { fakeFlow } from "@/test/fakeCanvas";
import { CARD_H, CARD_W } from "@/solve/store";
import { STAGE_PAD } from "@/guide/ConceptStage";
import { PLAYER_PAD } from "@/tour/Player";
import { frameStep, READABLE } from "@/tour/story";

type FixtureStep = { focus: string[]; nodes: { id: string; x: number; y: number }[] };
type FixtureStory = { kind: string; id: string; steps: FixtureStep[] };
const SIZES = { sample: [[868, 600], [1188, 800]], concept: [[812, 432], [1132, 500]] } as const;

describe("story framing", () => {
  const all = stories as FixtureStory[];
  it("covers the shipped stories", () => {
    expect(all.filter((s) => s.kind === "sample").length).toBeGreaterThanOrEqual(5);
    expect(all.some((s) => s.id === "hello-traffic")).toBe(true);
  });
  for (const kind of ["sample", "concept"] as const)
    it(`shows every part of every ${kind} step`, () => {
      const pad = kind === "sample" ? PLAYER_PAD : STAGE_PAD, f = fakeFlow({ pad }), wrong: string[] = [];
      f.setReduced(true);
      for (const [w, h] of SIZES[kind])
        for (const story of all.filter((s) => (s.kind === "sample") === (kind === "sample")))
          story.steps.forEach((step, i) => {
            const parts = step.nodes.map((n) => ({ id: n.id, kind: "app", x: n.x + CARD_W / 2, y: n.y + CARD_H / 2, name: "" }));
            f.show({ parts, wires: [] });
            f.size(w, h, 1);
            for (const view of ["iso", "2d"] as const) {
              f.setView(view, false);
              frameStep(f, step.focus, view, false);
              const about = step.focus.length ? step.focus : parts.map((p) => p.id), all = f.wholeInView;
              const k = (view === "iso" ? f.isoFrame : f.flatFrame).k;
              if (k < READABLE && step.focus.length) wrong.push(`${story.id} step ${i + 1} ${view} at ${w}: ${k.toFixed(1)} px a unit`);
              for (const p of parts.filter((x) => all || about.includes(x.id))) {
                const b = f.boxOf(p.id)!;
                if (b.x < pad[3] - 2 || b.y < pad[0] - 2 || b.x + b.w > w - pad[1] + 2 || b.y + b.h > h - pad[2] + 2) wrong.push(`${story.id} step ${i + 1} ${view} at ${w}: ${p.id} is under something`);
              }
            }
          });
      f.destroy();
      expect(wrong).toEqual([]);
    });
});

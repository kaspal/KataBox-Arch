// Every scene that ships, put into the diagram's words: nothing is lost on the way, and nothing
// travels where there is no wire. How it looks is checked by `pnpm flow:check`.
import fs from "node:fs";
import path from "node:path";
import i18n from "i18next";
import { describe, expect, it, vi } from "vitest";
import type { Scene } from "@/bindings";
import { baseOf } from "@/flow";
import { STORY_GLYPHS } from "@/flow/glyphs";
import { isCrowd, sizeOf, variant, variantOf } from "@/flow/kinds";
import { travelsIn } from "@/flow/Legend";
import { fakeFlow } from "@/test/fakeCanvas";
import "@/i18n";
import { lessonLang, sceneDiagrams } from "./scene";

const root = path.resolve(import.meta.dirname, "../../../../content/lessons"), t = i18n.getFixedT("en");
const all = ["lessons", "tasks", "blueprints"].flatMap((dir) =>
  fs.readdirSync(path.join(root, dir)).map((f) => JSON.parse(fs.readFileSync(path.join(root, dir, f), "utf8")) as { id: string; scene?: Scene }),
).filter((d): d is { id: string; scene: Scene } => !!d.scene);
const lesson = (id: string) => sceneDiagrams(id, all.find((d) => d.id === id)!.scene, "en", t);

describe("scenes", () => {
  it("draws every state of every scene, each thing on something that is there", () => {
    expect(all).toHaveLength(80 + 55 + 16);
    for (const { id, scene } of all)
      for (const [state, d] of sceneDiagrams(id, scene, "es", i18n.getFixedT("es"))) {
        const at = `${id}/${state}`, wires = new Set(d.wires.map((w) => w.id)), parts = new Set(d.parts.map((p) => p.id));
        for (const w of [...d.streams!.map((s) => s.wire), ...d.trips!.flatMap((x) => x.hops.map((h) => h.wire)), ...d.lines!.map((l) => l.wire)]) expect(wires.has(w), `${at} ${w}`).toBe(true);
        for (const tag of d.tags!) expect(parts.has(tag.at) && !!tag.text, at).toBe(true);
        expect(d.scene?.states).toHaveLength(scene.states.length);
        for (const p of d.parts) {
          const glyph = variantOf(p.kind)?.glyph;
          if (glyph) expect(STORY_GLYPHS[glyph], `${at} ${glyph}`).toBeTruthy();
        }
      }
  });
  it("calls what lies in a queue a message, and a copy between databases a copy", () => {
    const kinds = new Set(all.flatMap(({ id, scene }) => [...sceneDiagrams(id, scene, "en", t).values()].flatMap((d) => d.streams!.flatMap((s) => {
      const w = d.wires.find((x) => x.id === s.wire)!, broker = [w.from, w.to].some((p) => ["queue", "stream", "pubsub", "dlq", "mqtt"].includes(baseOf(d.parts.find((q) => q.id === p)!.kind)));
      return s.what === "copy" || s.what === "message" ? [`${broker} ${s.what}`] : [];
    }))));
    expect([...kinds].sort()).toEqual(["false copy", "true message"]);
  });
  it("ends a wire at the edge of an empty place", () => {
    const ends = all.flatMap(({ id, scene }) => [...sceneDiagrams(id, scene, "en", t).values()].flatMap((d) => d.parts.filter((p) => baseOf(p.kind) === "slot").flatMap((hole) =>
      d.wires.filter((w) => w.from === hole.id || w.to === hole.id).map((w) => ({ hole, at: w.from === hole.id ? w.path![0]! : w.path!.at(-1)! })))));
    expect(ends.length).toBeGreaterThan(20);
    for (const { hole, at: [x, y] } of ends) expect(Math.hypot(x - hole.x, y - hole.y)).toBeCloseTo((sizeOf(hole.kind).w / 2) * 40);
  });
  it("shows English to a reader of another language", () => {
    expect(["en", "es-MX", "pt-BR", "fr"].map(lessonLang)).toEqual(["en", "es", "en", "en"]);
  });
  it("names in the legend what the lesson lets travel", () => {
    expect(travelsIn(lesson("one-request").values().next().value!)).toEqual(["request", "answer"]);
  });
});

describe("the camera of a scene", () => {
  it("stands still from step to step, and goes to where a part is now", () => {
    vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const flow = fakeFlow();
    const states = [...lesson("caching").values()];
    flow.setSource("story");
    flow.show(states[0]!);
    flow.size(1000, 700, 1);
    const frame = flow.isoFrame;
    for (const d of states) {
      flow.show(d, 600);
      flow.step(300);
      flow.draw();
      expect(flow.isoFrame).toEqual(frame);
      flow.step(5000);
      flow.draw();
    }
    vi.unstubAllGlobals();
  });
});

describe("another drawing of a kind", () => {
  it("is the kind itself when nothing differs", () => {
    expect(variant("app", {})).toBe("app");
    expect(baseOf("app")).toBe("app");
  });
  it("is a thing and not a crowd once a client has a drawing", () => {
    const phone = variant("client", { glyph: "phone" });
    expect([baseOf(phone), isCrowd(phone), isCrowd(variant("client", { size: 0.5 }))]).toEqual(["client", false, true]);
    expect(sizeOf(phone).h).toBeGreaterThan(sizeOf("client").h);
  });
  it("makes a tray long enough for its letters, and scales a small part", () => {
    expect(sizeOf(variant("queue", { room: 8 })).w).toBeGreaterThan(sizeOf("queue").w);
    expect(sizeOf(variant("queue", { room: 4 })).w).toBe(sizeOf("queue").w);
    expect(sizeOf(variant("sql", { size: 0.5 })).w).toBeCloseTo(sizeOf("sql").w / 2);
  });
});

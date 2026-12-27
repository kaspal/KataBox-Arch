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
import { coloursIn, travelsIn } from "@/flow/Legend";
import { emptied, speaking } from "@/flow/story";
import { fakeFlow } from "@/test/fakeCanvas";
import "@/i18n";
import { lessonLang } from "./lang";
import { sceneDiagrams } from "./scene";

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
  it("calls what lies in a queue or is said to a person a message, and what goes between stores a copy", () => {
    const brokers = ["queue", "stream", "pubsub", "dlq", "mqtt", "ws"], stores = ["sql", "nosql", "object", "cache", "warehouse", "cdn"], has = { broker: new Set<string>(), store: new Set<string>() };
    for (const { id, scene } of all)
      for (const d of sceneDiagrams(id, scene, "en", t).values())
        for (const s of d.streams!) {
          if (s.what !== "copy" && s.what !== "message") continue;
          const w = d.wires.find((x) => x.id === s.wire)!, ends = [w.from, w.to].map((p) => baseOf(d.parts.find((q) => q.id === p)!.kind));
          if (ends.some((k) => brokers.includes(k))) has.broker.add(s.what);
          else if (ends.some((k) => stores.includes(k))) has.store.add(s.what);
        }
    expect([[...has.broker], [...has.store]]).toEqual([["message"], ["copy"]]);
  });
  it("points an arrow the way things go when all of them come back along the wire", () => {
    const d = [...lesson("live-stream").values()].find((x) => x.wires.some((w) => w.flip))!;
    expect(d.wires.filter((w) => w.flip).map((w) => w.id).sort()).toEqual(["lb-g", "users-lb"]);
    expect(d.streams!.filter((s) => s.back).map((s) => s.what)).toEqual(["message", "message"]);
  });
  it("draws a red answer as a failure, and says of a red part without a callout that it is in trouble", () => {
    expect(travelsIn(lesson("retry-storm").get("pause")!)).toEqual(["request", "failed"]);
    expect([...lesson("the-whole-year").values()].flatMap((x) => x.tags!).map((x) => x.text)).toContain("in trouble");
  });
  it("puts one box on a shelf for what failed, unless the story says how many", () => {
    const on = (id: string, state: string, part: string) => lesson(id).get(state)!.parts.find((p) => p.id === part)!.waiting;
    expect([on("poison-message", "shelf", "shelf"), on("poison-message", "late", "shelf"), on("missing-dlq", "aside", "dlq")]).toEqual([1, 1, 4]);
  });
  it("lets a dead part send nothing, and does not call a closed box dead", () => {
    const auto = lesson("safe-releases").get("auto")!, clock = lesson("late-events").get("clock")!;
    expect(auto.streams!.map((s) => s.wire)).not.toContain("new-watch");
    expect(clock.parts.filter((p) => p.closed).map((p) => p.name)).toEqual(["10:04", "10:05", "10:06"]);
  });
  it("sends questions through a bucket that answers as questions, and a sign of life as a message", () => {
    expect(lesson("rate-limiting").get("ask")!.streams!.some((s) => s.what === "message")).toBe(false);
    expect(new Set([...lesson("scheduled-jobs").get("twice")!.streams!].filter((s) => s.wire.startsWith("clock")).map((s) => s.what))).toEqual(new Set(["message"]));
  });
  it("keeps what somebody hands to a carrier the same thing behind it", () => {
    expect(lesson("locked-data").get("sealed")!.streams!.map((s) => s.what)).toEqual(["message", "message"]);
  });
  it("says of an empty store that it is empty, so that it does not look broken", () => {
    expect(lesson("news-feed").get("wiped")!.tags).toContainEqual({ at: "shelf", text: "empty", tone: "info" });
  });
  it("gives a light the colour that the story says", () => {
    for (const d of lesson("agreeing").values()) for (const x of d.tags!) if (/: red$|green( for you)?$/.test(x.text)) expect(x.tone, x.text).toBe(x.text.endsWith("red") ? "bad" : "good");
  });
  it("moves the letters on a tray only while somebody takes them", () => {
    expect([lesson("queues").get("twice")!, lesson("queues").get("late")!].map((d) => emptied(d).has(d.parts.find((p) => p.name === "Queue")!.id))).toEqual([false, true]);
  });
  it("lets words rise from a model only while it answers", () => {
    const d = lesson("when-the-model-is-down");
    expect(speaking(d.get("hang")!).has("primary")).toBe(false);
    expect(speaking([...d.values()][0]!).has("primary")).toBe(true);
  });
  it("shows a story's colour in the legend beside the shape it belongs to", () => {
    const colours = [...lesson("caching").values()].map((x) => coloursIn(x).get("answer")).filter(Boolean);
    expect(colours).toContainEqual(["yellow"]);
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

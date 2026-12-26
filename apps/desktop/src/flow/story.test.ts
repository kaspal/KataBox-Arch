// What travels in a lesson: streams said in words, and the one traveller that stops at each part.
import { describe, expect, it } from "vitest";
import { track, type Track } from "./route";
import { busyOf, StoryTraffic, type FlowTrip, type StoryMark } from "./story";
import { ANSWER, FAILED, MESSAGE, REQUEST } from "./traffic";

const ways: Record<string, Track> = { "a-b": track([[0, 0], [160, 0]]), "b-c": track([[160, 0], [320, 0]]) };
const way = (id: string) => ways[id] ?? null;
const marks = (t: StoryTraffic, still = false) => {
  const out: StoryMark[] = [];
  t.each(way, (m) => out.push({ ...m }), still);
  return out;
};
const trip = (more: Partial<FlowTrip> = {}): FlowTrip => ({
  id: "a>b>c>b>a",
  stops: [{ at: "a", stay: 0, on: false }, { at: "b", stay: 0.45, on: true }, { at: "c", stay: 1, on: true }, { at: "b", stay: 0.45, on: true }, { at: "a", stay: 0, on: false }],
  hops: [{ wire: "a-b", back: false, out: 30, in: 30 }, { wire: "b-c", back: false, out: 30, in: 30 }, { wire: "b-c", back: true, out: 30, in: 30 }, { wire: "a-b", back: true, out: 30, in: 30 }],
  turn: 2,
  rest: 0.6,
  start: 0,
  ...more,
});

describe("streams", () => {
  it("fills a wire by how busy it is, and still shows a quiet one", () => {
    expect(busyOf(1000, 1000)).toBe(1);
    expect(busyOf(500, 1000)).toBeCloseTo(0.85);
    expect(busyOf(1, 100_000)).toBe(0.1);
    expect(busyOf(0, 1000)).toBe(0);
    const t = new StoryTraffic();
    t.set([{ wire: "a-b", what: "ask", busy: 1 }], [], false);
    const many = marks(t).length;
    t.set([{ wire: "a-b", what: "ask", busy: 0.1 }], [], false);
    expect(marks(t)).toHaveLength(1);
    expect(many).toBeGreaterThan(3);
  });
  it("sends requests out and answers back, or the other way round", () => {
    const t = new StoryTraffic();
    t.set([{ wire: "a-b", what: "both", busy: 1 }], [], false);
    for (const m of marks(t)) expect(m.dx, String(m.kind)).toBeCloseTo(m.kind === REQUEST ? 1 : -1);
    t.set([{ wire: "a-b", what: "both", busy: 1, back: true }], [], false);
    for (const m of marks(t)) expect(m.dx).toBeCloseTo(m.kind === ANSWER ? 1 : -1);
  });
  it("lets a failed one fall before the door", () => {
    const t = new StoryTraffic();
    t.set([{ wire: "a-b", what: "fail", busy: 1 }], [], false);
    for (let i = 0; i < 40; i++) {
      t.clock += 0.05;
      for (const m of marks(t)) {
        expect(m.kind).toBe(FAILED);
        expect(m.x).toBeLessThanOrEqual(128.1);
      }
    }
  });
  it("keeps what goes on and fades the rest", () => {
    const t = new StoryTraffic();
    t.set([{ wire: "a-b", what: "ask", busy: 1 }], [], false);
    const before = marks(t).map((m) => m.x);
    t.set([{ wire: "a-b", what: "ask", busy: 1 }, { wire: "b-c", what: "message", busy: 1 }], [], true);
    expect(marks(t).filter((m) => m.kind === REQUEST).map((m) => m.x)).toEqual(before);
    expect(marks(t).filter((m) => m.kind === MESSAGE).every((m) => m.alpha === 0)).toBe(true);
    expect(t.step(1000)).toBe(true);
    expect(t.step(16)).toBe(false);
    t.set([], [], true);
    expect(t.empty).toBe(false);
    t.step(1000);
    expect(t.empty).toBe(true);
  });
});

describe("the one traveller", () => {
  it("stops on every part and brings the answer back from the farthest", () => {
    const t = new StoryTraffic(), seen: string[] = [];
    t.set([], [trip()], false);
    for (let i = 0; i < 900; i++) {
      t.clock += 0.02;
      const m = marks(t)[0], at = m ? `${m.on ?? m.wire} ${m.kind === ANSWER ? "answer" : "request"}` : "rests";
      if (seen.at(-1) !== at) seen.push(at);
      if (at === "rests") break;
    }
    expect(seen).toEqual(["a-b request", "b request", "b-c request", "c request", "c answer", "b-c answer", "b answer", "a-b answer", "rests"]);
  });
  it("is never more than one, and shows the whole way when nothing may move", () => {
    const t = new StoryTraffic();
    t.set([], [trip()], false);
    for (let i = 0; i < 60; i++) {
      t.clock += 0.13;
      expect(marks(t).length).toBeLessThanOrEqual(1);
    }
    expect(marks(t, true).map((m) => m.kind)).toEqual([REQUEST, REQUEST, ANSWER, ANSWER]);
  });
  it("waits for a wire that is not there yet", () => {
    const t = new StoryTraffic();
    t.set([], [trip({ hops: [{ wire: "gone", back: false, out: 0, in: 0 }] })], false);
    expect(marks(t)).toEqual([]);
  });
});

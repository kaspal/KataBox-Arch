import { describe, expect, it } from "vitest";
import { storyOf, type PartFact, type RunFacts } from "@/solve/run/story";

const part = (id: string, util: number, x: Partial<PartFact> = {}): PartFact => ({ id, util, queue: 0, down: false, overloaded: false, ...x });
const facts = (x: Partial<RunFacts>): RunFacts => ({ parts: [part("app", 20), part("db", 40)], errorRate: 0, p95Ms: 20, limits: null, cacheHit: null, ...x });
const LIMITS = { p95Ms: 80, errorRate: 0.001 };

describe("storyOf", () => {
  it("is calm when nothing is wrong and names the busiest part", () => {
    expect(storyOf(facts({}))).toEqual({ tone: "ok", line: { key: "calm" }, body: [{ key: "calm", part: "db", util: 40 }], part: "db" });
    expect(storyOf(facts({ limits: LIMITS })).line.key).toBe("within");
  });
  it("holds a problem's own limits against the run", () => {
    expect(storyOf(facts({ limits: LIMITS, p95Ms: 157 }))).toMatchObject({ tone: "bad", line: { key: "slow" } });
    expect(storyOf(facts({ limits: LIMITS, errorRate: 0.002 }))).toMatchObject({ tone: "bad", line: { key: "fails" } });
    // In the Sandbox there is no limit to miss: a few failures are not the story.
    expect(storyOf(facts({ errorRate: 0.002, p95Ms: 900 })).tone).toBe("ok");
  });
  it("tells a part that is down apart by whether users notice", () => {
    const parts = [part("app", 30), part("db", 0, { down: true })];
    expect(storyOf(facts({ parts, errorRate: 0.5 }))).toMatchObject({ tone: "bad", line: { key: "downFail", part: "db" }, part: "db" });
    expect(storyOf(facts({ parts }))).toMatchObject({ tone: "warn", line: { key: "downFine", part: "db" } });
  });
  it("says who is full, with its line, before who is merely hot", () => {
    const parts = [part("db", 99), part("app", 100, { overloaded: true, queue: 300 })];
    const s = storyOf(facts({ parts }));
    expect(s).toMatchObject({ tone: "warn", line: { key: "full", part: "app" } });
    expect(s.body[0]).toEqual({ key: "full", part: "app", queue: 300 });
    expect(storyOf(facts({ parts: [part("db", 85)] })).line).toEqual({ key: "hot", part: "db" });
    expect(storyOf(facts({ parts: [part("db", 84)] })).tone).toBe("ok");
  });
  it("mentions a cache that answers, and nothing at all before traffic arrives", () => {
    expect(storyOf(facts({ cacheHit: "redis" })).body.map((b) => b.key)).toEqual(["cache", "calm"]);
    expect(storyOf(facts({ parts: [part("app", 0)] }))).toMatchObject({ body: [{ key: "idle" }], part: null });
  });
});

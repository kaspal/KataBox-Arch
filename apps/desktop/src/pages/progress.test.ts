import { describe, expect, it } from "vitest";
import type { ProblemSummary } from "@/bindings";
import { tagStrengths } from "@/pages/ProgressPage";

const p = (id: string, tags: string[], solved: boolean) => ({ id, tags, status: solved ? "solved" : null }) as unknown as ProblemSummary;

describe("strongest and weakest tags (screen 11)", () => {
  it("ranks tags with enough problems by the share solved, best three and worst two", () => {
    const list: ProblemSummary[] = [];
    const add = (tag: string, solved: number, total: number) => {
      for (let i = 0; i < total; i++) list.push(p(`${tag}${i}`, [tag], i < solved));
    };
    add("caching", 4, 5);
    add("replication", 3, 5);
    add("queues", 2, 4);
    add("sharding", 0, 3);
    add("backpressure", 1, 10);
    add("tiny", 2, 2);
    const r = tagStrengths(list);
    expect(r.map((x) => x.tag)).toEqual(["caching", "replication", "queues", "backpressure", "sharding"]);
    expect(r[0]!.share).toBeCloseTo(0.8);
  });
});

// U6: every topic tag in the built-in problems has one of the eight families.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TAG_FAMILIES, familyOf, groupTags, parseTags } from "@/pages/tagFamilies";

const problemsDir = path.resolve(process.cwd(), "../../content/problems");

function contentTags(): string[] {
  const out = new Set<string>();
  for (const dir of readdirSync(problemsDir)) {
    let text: string;
    try {
      text = readFileSync(path.join(problemsDir, dir, "problem.toml"), "utf8");
    } catch {
      continue;
    }
    const m = /^tags\s*=\s*\[([^\]]*)\]/m.exec(text);
    for (const t of m?.[1]?.match(/"([^"]+)"/g) ?? []) out.add(t.slice(1, -1));
  }
  return [...out];
}

describe("tag families (U6)", () => {
  it("every built-in tag has a family", () => {
    const tags = contentTags();
    expect(tags.length).toBeGreaterThan(100);
    expect(tags.filter((t) => familyOf(t) === "other")).toEqual([]);
  });

  it("there are eight families, each used", () => {
    expect(TAG_FAMILIES).toHaveLength(8);
    const used = new Set(contentTags().map(familyOf));
    for (const f of TAG_FAMILIES) expect(used.has(f), f).toBe(true);
  });

  it("groups in family order; unknown tags go last, under Other", () => {
    expect(groupTags(["queues", "zzz-pack-tag", "caching", "cdn"])).toEqual([
      { family: "async", tags: ["queues"] },
      { family: "latency", tags: ["caching", "cdn"] },
      { family: "other", tags: ["zzz-pack-tag"] },
    ]);
  });

  it("parses the route's tags strictly", () => {
    expect(parseTags("caching, queues,caching,Bad Tag,../x")).toEqual(["caching", "queues"]);
    expect(parseTags(5)).toEqual([]);
  });
});

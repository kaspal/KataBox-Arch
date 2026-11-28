// The vendored stage package (ADR 0012 D6): the copy matches its VERSION, and the app can
// import it and draw with it.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { Scene, SHAPES, PAPER, INK, BLUEPRINT, layersOf, toSvgString, KIND_LOOK } from "@katabox/stage";
import registryFixture from "@/test/fixtures/registry.json";

describe("packages/stage", () => {
  it("matches the commit and hash in its VERSION file (pnpm stage:check)", () => {
    const root = path.resolve(process.cwd(), "../..");
    const out = execFileSync("node", ["scripts/sync-stage.mjs", "--check"], { cwd: root, encoding: "utf8" });
    expect(out).toMatch(/^stage ok: [0-9a-f]{7}/);
  });

  it("draws a scene in each theme", () => {
    for (const t of [PAPER, INK, BLUEPRINT]) {
      const sc = new Scene(t);
      sc.prism({ x: 0, y: 0, ring: SHAPES.hex(1), h: 1, fam: "blue", label: "api" });
      expect(layersOf(sc.build()).map(toSvgString).join("")).toContain(`stg-${t.id}-blue`);
    }
  });

  it("has a stage look for every component kind in the registry", () => {
    const kinds = (registryFixture as { registry: { kinds: { kind: string }[] } }).registry.kinds.map((k) => k.kind);
    expect(kinds.filter((k) => !KIND_LOOK[k])).toEqual([]);
  });
});

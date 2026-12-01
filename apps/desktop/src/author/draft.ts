// N5: pure helpers for the problem editor. Rust checks every draft it saves and verifies it
// with the same code as `ka-pack`; these only keep the form tidy and say early what's missing.
import type { DraftRequestType, DraftTest, DraftTestKind, ProblemDraft, RoutePreset } from "@/bindings";

export const ROUTES: RoutePreset[] = ["read", "write", "queued", "file", "model"];
export const TEST_KINDS: DraftTestKind["kind"][] = ["normal", "spike", "kill", "slow", "region_lost"];

/** A fresh test of a kind, with the numbers the Sandbox presets use. */
export function testOfKind(kind: DraftTestKind["kind"]): DraftTestKind {
  switch (kind) {
    case "normal":
      return { kind: "normal" };
    case "spike":
      return { kind: "spike", x: 3, for_s: 30 };
    case "kill":
      return { kind: "kill", card_kind: "sql", for_s: 30 };
    case "slow":
      return { kind: "slow", card_kind: "sql", add_ms: 200, for_s: 30 };
    case "region_lost":
      return { kind: "region_lost", for_s: 30 };
  }
}

/** The next free id with a prefix (`read`, `read-2`, …). */
export function nextId(prefix: string, taken: string[]): string {
  if (!taken.includes(prefix)) return prefix;
  for (let i = 2; ; i++) if (!taken.includes(`${prefix}-${i}`)) return `${prefix}-${i}`;
}

export function newRequestType(d: ProblemDraft): DraftRequestType {
  return { id: nextId("request", d.request_types.map((r) => r.id)), name: "", name_es: "", share: 0, route: "read", key_space: 0, skew: 0 };
}

export function newTest(d: ProblemDraft): DraftTest {
  return { id: nextId("test", d.tests.map((x) => x.id)), name: "", name_es: "", hidden: true, test: testOfKind("spike"), error_rate: null };
}

/** The shares as a percentage (rounded), to say when they don't add up. */
export function shareTotal(d: ProblemDraft): number {
  return Math.round(d.request_types.reduce((s, r) => s + r.share, 0) * 1000) / 10;
}

/** What the form can already tell is missing (i18n keys under `author.missing.*`). */
export type Missing = "title" | "titleEs" | "statement" | "statementEs" | "shares" | "hidden" | "reference" | "naive";

export function missing(d: ProblemDraft): Missing[] {
  const out: Missing[] = [];
  if (!d.title.trim()) out.push("title");
  if (!d.title_es.trim()) out.push("titleEs");
  if (!d.statement.trim()) out.push("statement");
  if (!d.statement_es.trim()) out.push("statementEs");
  if (Math.abs(shareTotal(d) - 100) > 0.5) out.push("shares");
  if (!d.tests.some((x) => x.hidden)) out.push("hidden");
  if (!d.reference) out.push("reference");
  if (!d.naive) out.push("naive");
  return out;
}

/** A draft id from a title: lowercase words joined by `-` (3–40 characters, starts with a letter). */
export function idFromTitle(title: string): string {
  const s = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^[^a-z]+/, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return s;
}

export function validId(id: string): boolean {
  return /^[a-z][a-z0-9-]{2,39}$/.test(id) && !id.endsWith("-") && !id.includes("--");
}

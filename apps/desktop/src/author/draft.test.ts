import { describe, expect, it } from "vitest";
import { emptyDraft } from "@/test/fakeAuthor";
import { idFromTitle, missing, newRequestType, newTest, nextId, shareTotal, testOfKind, validId } from "./draft";

describe("problem editor helpers", () => {
  it("makes ids from names like a problem id", () => {
    expect(idFromTitle("Rate limiter for a public API")).toBe("rate-limiter-for-a-public-api");
    expect(idFromTitle("  Caché de sesiones!  ")).toBe("cache-de-sesiones");
    expect(idFromTitle("42 things")).toBe("things");
    expect(validId(idFromTitle("ab"))).toBe(false);
    expect(validId("my-cache")).toBe(true);
    for (const bad of ["a--b", "a-", "1abc", "Abc"]) expect(validId(bad)).toBe(false);
  });

  it("finds free ids and fresh rows", () => {
    expect(nextId("test", ["test", "test-2"])).toBe("test-3");
    const d = emptyDraft();
    expect(newRequestType(d).id).toBe("request");
    const x = newTest(d);
    expect(x.hidden).toBe(true);
    expect(x.test.kind).toBe("spike");
    expect(testOfKind("slow")).toEqual({ kind: "slow", card_kind: "sql", add_ms: 200, for_s: 30 });
  });

  it("says what is missing before Verify", () => {
    const d = emptyDraft();
    expect(missing(d)).toEqual(["title", "titleEs", "statement", "statementEs", "hidden", "reference", "naive"]);
    d.request_types[0].share = 0.6;
    expect(shareTotal(d)).toBe(60);
    expect(missing(d)).toContain("shares");
  });
});

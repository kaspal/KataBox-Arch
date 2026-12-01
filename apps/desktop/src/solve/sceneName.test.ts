import { describe, expect, it } from "vitest";
import i18n from "@/i18n";
import { sceneName } from "@/solve/registry";

describe("sceneName (C0: lesson pictures never show raw ids)", () => {
  const t = i18n.getFixedT("en");
  it("keeps a real label", () => {
    expect(sceneName(t, { id: "db", kind: "sql", label: "Orders DB" })).toBe("Orders DB");
  });
  it("names the kind when the label only repeats the id", () => {
    expect(sceneName(t, { id: "lb", kind: "lb", label: "lb" })).toBe(t("registry.kind.lb"));
    expect(sceneName(t, { id: "lb", kind: "lb", label: "lb" })).not.toBe("lb");
  });
  it("names the kind when the label is empty", () => {
    expect(sceneName(t, { id: "x1", kind: "cache", label: "  " })).toBe(t("registry.kind.cache"));
  });
});

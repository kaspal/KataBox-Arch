import { describe, expect, it } from "vitest";
import i18n from "@/i18n";
import type { DesignDoc } from "@/bindings";
import { designDocMarkdown } from "@/solve/export/designDoc";

const doc: DesignDoc = {
  name: "Short links v2",
  problem: {
    id: "url-shortener",
    title: "URL Shortener",
    title_es: "Acortador de URLs",
    nfr: { peak_rps: 12000, read_ratio: 0.95, p95_ms: 80, availability: 0.999, budget_usd: 2100 },
    request_types: [
      { name: "Redirect", name_es: "Redirección", share: 0.95 },
      { name: "Create | link", name_es: "Crear", share: 0.05 },
    ],
  },
  measured_on: "Normal day",
  measured_on_es: "Día normal",
  cards: [
    { id: "lb", label: "NGINX", kind: "lb", flavour: "nginx", instances: 2, cost_month: 140, utilisation: 0.32 },
    { id: "db", label: "Links DB", kind: "sql", flavour: "postgresql", instances: null, cost_month: 900, utilisation: 0.91 },
  ],
  cost_month: 1040,
  tests: [
    { name: "Normal day", name_es: "Día normal", hidden: false, verdict: "accepted", p95_ms: 21.8, p99_ms: 30.5, error_rate: 0, cost_month: 1040, bottleneck: null },
    { name: "A link goes viral", name_es: "Un enlace se hace viral", hidden: true, verdict: "slo_breach", p95_ms: null, p99_ms: null, error_rate: null, cost_month: null, bottleneck: "Links DB" },
  ],
  risks: [
    { kind: "failed_test", test: "A link goes viral", test_es: "Un enlace se hace viral", verdict: "slo_breach" },
    { kind: "hot_spot", card: "Links DB", utilisation: 0.91 },
    { kind: "single_point", card: "Links DB" },
  ],
  trade_off: null,
};

describe("N3 design document", () => {
  it("writes requirements, components, results, trade-offs and risks in English", () => {
    const md = designDocMarkdown(doc, i18n.getFixedT("en"), "en");
    expect(md).toContain("# Short links v2");
    expect(md).toContain("*A design for URL Shortener, written by KataBox Arch.*");
    expect(md).toContain("| Peak traffic | 12,000 requests/s |");
    expect(md).toContain("![The design (2D)]({{image:diagram}})");
    expect(md).toContain("| Links DB | PostgreSQL · SQL Database | – | $900 | 91% |");
    expect(md).toContain("Total: $1,040 a month.");
    // A hidden test shows its verdict, not its numbers.
    expect(md).toMatch(/\| A link goes viral \(hidden\) \| [^|]+ \| – \| – \| – \| – \|/);
    expect(md).toContain("Cost: $1,040 a month, 50% of the $2,100 budget.");
    expect(md).toContain("Latency: p95 21.8 ms on the first test, within the 80 ms limit.");
    expect(md).toContain("- Links DB is 91% busy");
    expect(md).toContain("- Links DB stands alone");
    // Outside a table a "|" needs no escape.
    expect(md).toContain("- Create | link: 5%");
  });

  it("leaves the pictures out for the print view, and speaks Spanish", () => {
    const md = designDocMarkdown(doc, i18n.getFixedT("es"), "es", { images: false });
    expect(md).not.toContain("{{image:");
    expect(md).toContain("## Requisitos y SLO");
    expect(md).toContain("*Un diseño para Acortador de URLs, escrito por KataBox Arch.*");
  });

  it("without a problem, has no requirements or results, only the cost", () => {
    const md = designDocMarkdown({ ...doc, problem: null, tests: [], risks: [] }, i18n.getFixedT("en"), "en");
    expect(md).not.toContain("## Requirements");
    expect(md).not.toContain("## Measured results");
    expect(md).toContain("There are no targets to compare with outside a problem.");
    expect(md).toContain("None found");
  });
});

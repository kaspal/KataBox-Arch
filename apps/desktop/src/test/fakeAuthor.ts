// N5: a draft as `ProblemDraft::new` makes it (for the editor's tests).
import type { ProblemDraft } from "@/bindings";

export function emptyDraft(id = "my-problem"): ProblemDraft {
  return {
    id,
    title: "",
    title_es: "",
    teaches: "",
    teaches_es: "",
    difficulty: "medium",
    tags: [],
    nfr: { peak_rps: 1000, read_ratio: null, p95_ms: 200, availability: 0.999, budget_usd: 2000 },
    error_rate: 0.01,
    request_types: [{ id: "read", name: "Read", name_es: "Lectura", share: 1, route: "read", key_space: 0, skew: 0 }],
    tests: [{ id: "normal", name: "Normal", name_es: "Normal", hidden: false, test: { kind: "normal" }, error_rate: null }],
    statement: "",
    statement_es: "",
    hints: ["", "", ""],
    hints_es: ["", "", ""],
    editorial: "",
    editorial_es: "",
    reference: null,
    naive: null,
    updated_at: 0,
  };
}

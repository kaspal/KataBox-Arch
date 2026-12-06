// A9: the AI commands for UI tests, in memory. Off by default, like the app; `configured` turns a
// provider on. Answers name the request design's own cards, so node chips find them.
import { vi } from "vitest";
import { createFakeInterview } from "@/test/fakeInterview";
import type { AiConfig, AiConfigInput, AiFollowupRequest, AiOutcome, AiOutput, AiPreview, AiRequest, AiTurn, AiUsage, AppError, ExplainOut, ReviewOut } from "@/bindings";

export type FakeAiOptions = {
  configured?: "anthropic" | "openai-compat" | null;
  hasKey?: boolean;
  /** Every run fails with this code (the message is "7" for rate limits: seconds to wait). */
  error?: AppError["code"];
  previewSkip?: boolean;
  /** Runs wait until cancelled. */
  hang?: boolean;
  /** A saved review for the design opens at once. */
  cached?: boolean;
  /** The fake provider (development) is chosen. */
  fake?: string | null;
};

const err = (code: AppError["code"], message: string = code): AppError => ({ code, message });

export function fakeReview(ids: string[]): ReviewOut {
  const a = ids[0] ?? "x";
  const b = ids[1] ?? a;
  const s = (n: number) => ({ score: n, why: `Because ${n}.` });
  return {
    summary: "A clear design with one weak spot.",
    strengths: ["Short request path."],
    issues: [
      { title: "Spare capacity", detail: "Runs well below its limit.", severity: "low", category: "cost", nodes: [b], guide: null },
      { title: "Single point of failure", detail: "Every request goes through one card.", severity: "high", category: "reliability", nodes: [a], guide: { kind: "lb", pitfall: 0 } },
    ],
    rubric: { scalability: s(3), reliability: s(2), cost: s(4), simplicity: s(5) },
    tradeoffs: ["A replica costs more but stays up."],
    followups: ["What if it restarts?", "Ten times the traffic?", "Where is the bottleneck?"],
  };
}

/** A9.3: an explanation naming the design's own cards; "at peak" is an estimate without a run. */
export function fakeExplain(ids: string[], estimated: boolean): ExplainOut {
  const a = ids[0] ?? "x";
  const b = ids[1] ?? a;
  return {
    overview: "Requests enter at the first card and read the store.",
    walkthroughs: [
      {
        request_type: "read",
        steps: [
          { text: "The request arrives.", nodes: [a] },
          { text: "It reads the data.", nodes: [a, b] },
        ],
      },
      { request_type: "Uploads", steps: [{ text: "An upload is stored.", nodes: [b] }] },
    ],
    peak: { text: "The store fills first.", estimated },
    look_at: [
      { text: "One store.", nodes: [b] },
      { text: "Two.", nodes: [] },
      { text: "Three.", nodes: [] },
      { text: "A fourth, never shown.", nodes: [] },
    ],
  };
}

const answer = (request: AiRequest): AiOutput => {
  const ids = request.design.nodes.map((n) => n.id);
  return request.feature === "explain" ? { feature: "explain", output: fakeExplain(ids, request.sandbox_run === null) } : { feature: "review", output: fakeReview(ids) };
};

export function createFakeAi(opts: FakeAiOptions = {}, devData = true) {
  let config: AiConfig = {
    provider: opts.configured ?? null,
    model: "claude-sonnet-5-5",
    base_url: opts.configured === "openai-compat" ? "http://localhost:11434/v1" : null,
    connect_timeout_s: 10,
    total_timeout_s: 90,
    preview_skip: opts.previewSkip ?? false,
    has_key: opts.hasKey ?? !!opts.configured,
    keychain_available: true,
    fake: opts.fake ?? null,
    fake_scenarios: devData ? ["ok", "bad_key", "rate_limited", "timeout", "unreachable", "invalid_output", "server"] : [],
    models: [
      { id: "claude-sonnet-5-5", hint: "balanced", input_usd: 2, output_usd: 10 },
      { id: "claude-haiku-5-5", hint: "cheapest", input_usd: 0.1, output_usd: 0.5 },
      { id: "claude-opus-5-5", hint: "deepest", input_usd: 4, output_usd: 20 },
    ],
    servers: [
      { id: "ollama", base_url: "http://localhost:11434/v1" },
      { id: "lm-studio", base_url: "http://localhost:1234/v1" },
      { id: "openai", base_url: "https://api.openai.com/v1" },
    ],
  };
  const ready = () => config.provider !== null || config.fake !== null;
  const saved: AiOutcome[] = [];
  const threads = new Map<string, AiTurn[]>();
  const usage: AiUsage[] = [];
  const cancels = new Map<number, () => void>();
  let runs = 0;

  const outcome = (request: AiRequest, cached: boolean): AiOutcome => ({
    response_id: saved.length + 1,
    cached,
    output: answer(request),
    provider: config.provider ?? "fake",
    model: config.model,
    input_tokens: 1200,
    output_tokens: 300,
    cost_usd: config.provider === "anthropic" ? 0.0054 : null,
    created_at: 1_765_000_000_000,
    design_hash: "h",
  });
  if (opts.cached) saved.push({ ...outcome({ feature: "review", problem_id: null, design: { nodes: [] } as never, submission_id: null, sandbox_run: null, lang: "en" }, true) });

  const ai = {
    aiConfig: vi.fn(async (): Promise<AiConfig> => structuredClone(config)),
    setAiConfig: vi.fn(async (input: AiConfigInput): Promise<AiConfig> => {
      if (input.provider === "openai-compat" && input.base_url?.startsWith("http://") && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(input.base_url)) throw err("ai_url_not_allowed");
      config = { ...config, ...input, has_key: input.provider === config.provider ? config.has_key : false };
      return structuredClone(config);
    }),
    setAiFake: vi.fn(async (scenario: string | null): Promise<AiConfig> => {
      if (!devData) throw err("dev_only");
      config = { ...config, fake: scenario };
      return structuredClone(config);
    }),
    setAiKey: vi.fn(async (key: string): Promise<AiConfig> => {
      if (!config.provider) throw err("ai_not_configured");
      if (key.trim().length < 8) throw err("ai_keychain");
      config = { ...config, has_key: true };
      return structuredClone(config);
    }),
    removeAiKey: vi.fn(async (): Promise<AiConfig> => (config = { ...config, has_key: false })),
    resetAiPreviews: vi.fn(async (): Promise<AiConfig> => (config = { ...config, preview_skip: false })),
    testAiConnection: vi.fn(async () => {
      if (!ready()) throw err("ai_not_configured");
      return { endpoint: "https://api.anthropic.com/v1/models", models: ["claude-sonnet-5-5", "claude-haiku-5-5"] };
    }),
    aiPreview: vi.fn(async (request: AiRequest): Promise<AiPreview> => {
      if (!ready()) throw err("ai_not_configured");
      return {
        feature: request.feature,
        provider: config.provider ?? "fake",
        model: config.model,
        endpoint: "https://api.anthropic.com/v1/messages",
        body: JSON.stringify({ model: config.model, max_tokens: 2500, system: "…", messages: [{ role: "user", content: `Design (JSON): ${request.design.nodes.map((n) => n.id).join(",")}` }] }),
        est_input_tokens: 1234,
        max_output_tokens: 2500,
        est_cost_usd: config.provider === "anthropic" ? 0.0275 : null,
        cached: false,
      };
    }),
    aiRun: vi.fn(async (request: AiRequest, requestId: number): Promise<AiOutcome> => {
      if (!ready()) throw err("ai_not_configured");
      if (opts.hang) {
        await new Promise<void>((_, reject) => cancels.set(requestId, () => reject(err("ai_cancelled"))));
      }
      if (opts.error) throw err(opts.error, opts.error === "ai_rate_limited" ? "7" : opts.error);
      runs += 1;
      const o = outcome(request, false);
      saved.push(o);
      usage.splice(0, usage.length, { provider: o.provider, model: o.model, requests: runs, input_tokens: 1200 * runs, output_tokens: 300 * runs, cost_usd: o.cost_usd });
      return o;
    }),
    aiCancel: vi.fn(async (requestId: number) => {
      cancels.get(requestId)?.();
      cancels.delete(requestId);
      return null;
    }),
    aiLatest: vi.fn(async (feature: string, _problem: string | null, design: { nodes: { id: string }[] }): Promise<AiOutcome | null> => {
      const last = saved.filter((o) => o.output.feature === feature).at(-1);
      if (!last) return null;
      const ids = design.nodes.map((n) => n.id);
      const output: AiOutput = feature === "explain" ? { feature: "explain", output: fakeExplain(ids, last.output.feature === "explain" && last.output.output.peak.estimated) } : { feature: "review", output: fakeReview(ids) };
      return { ...last, cached: true, output };
    }),
    aiThread: vi.fn(async (responseId: number, question: number): Promise<AiTurn[]> => structuredClone(threads.get(`${responseId}/${question}`) ?? [])),
    aiFollowup: vi.fn(async (request: AiFollowupRequest): Promise<AiTurn> => {
      const key = `${request.response_id}/${request.question}`;
      const turns = threads.get(key) ?? [];
      if (turns.length + 2 > 6) throw err("invalid_input");
      const answer: AiTurn = { ai: true, text: `Answer ${turns.length / 2 + 1}.`, nodes: [], guide: null, created_at: 1 };
      threads.set(key, [...turns, { ai: false, text: request.text, nodes: [], guide: null, created_at: 1 }, answer]);
      return answer;
    }),
    aiUsage: vi.fn(async (): Promise<AiUsage[]> => structuredClone(usage)),
    clearAiHistory: vi.fn(async () => {
      saved.length = 0;
      threads.clear();
      return null;
    }),
  };
  return { ...ai, ...createFakeInterview(ready) };
}

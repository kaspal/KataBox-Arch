// A9: one AI request, as a small state machine: idle → preview (unless the user turned it off) →
// loading (with Cancel) → done, or error with its stable code. Nothing is sent until the user
// presses Send in the preview (or Review, with the preview turned off).
import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { AiConfig, AiOutcome, AiPreview, AiRequest } from "@/bindings";
import { api } from "@/lib/api";
import { isAppError } from "@/lib/errors";
import { queryKeys } from "@/lib/queries";

export type AiRequestState =
  | { kind: "idle" }
  | { kind: "preparing" }
  | { kind: "preview"; preview: AiPreview; force: boolean }
  | { kind: "loading"; id: number }
  | { kind: "done"; outcome: AiOutcome }
  | { kind: "error"; code: string; message: string };

/** Request ids for Cancel: unique for the app session. */
let nextId = 1;
export const newRequestId = () => nextId++;

export function errorState(e: unknown): AiRequestState {
  return isAppError(e) ? { kind: "error", code: e.code, message: e.message } : { kind: "error", code: "internal", message: String(e) };
}

/** AI is usable: a provider chosen (or, in development, the fake). */
export const aiReady = (c: AiConfig | undefined) => !!c && (c.provider !== null || c.fake !== null);

export function useAiRequest(build: () => AiRequest | null) {
  const qc = useQueryClient();
  const [state, setState] = useState<AiRequestState>({ kind: "idle" });
  // The doc the answer is about, to mark it stale once the canvas moves on.
  const sentFor = useRef<string | null>(null);

  const send = useCallback(
    async (request: AiRequest, force: boolean) => {
      const id = newRequestId();
      setState({ kind: "loading", id });
      try {
        const outcome = await api.aiRun(request, id, force);
        setState({ kind: "done", outcome });
        void qc.invalidateQueries({ queryKey: queryKeys.aiUsage });
      } catch (e) {
        setState(isAppError(e) && e.code === "ai_cancelled" ? { kind: "idle" } : errorState(e));
      }
    },
    [qc],
  );

  /** Review (or Review again with `force`): the preview first, unless it's turned off. */
  const start = useCallback(
    async (force = false, docKey?: string) => {
      const request = build();
      if (!request) return;
      sentFor.current = docKey ?? null;
      const config: AiConfig = qc.getQueryData<AiConfig>(queryKeys.aiConfig) ?? (await qc.fetchQuery({ queryKey: queryKeys.aiConfig, queryFn: api.aiConfig }));
      if (config.preview_skip) return send(request, force);
      setState({ kind: "preparing" });
      try {
        const preview = await api.aiPreview(request);
        setState({ kind: "preview", preview, force });
      } catch (e) {
        setState(errorState(e));
      }
    },
    [build, qc, send],
  );

  /** Send from the preview; `skipNext` turns the preview off for the next requests. */
  const confirm = useCallback(
    async (skipNext: boolean) => {
      if (state.kind !== "preview") return;
      const request = build();
      if (!request) return;
      if (skipNext) {
        const c = qc.getQueryData<AiConfig>(queryKeys.aiConfig);
        if (c) {
          const saved = await api.setAiConfig({
            provider: c.provider,
            model: c.model,
            base_url: c.base_url,
            connect_timeout_s: c.connect_timeout_s,
            total_timeout_s: c.total_timeout_s,
            preview_skip: true,
          });
          qc.setQueryData(queryKeys.aiConfig, saved);
        }
      }
      await send(request, state.force);
    },
    [build, qc, send, state],
  );

  const cancel = useCallback(() => {
    if (state.kind === "loading") void api.aiCancel(state.id);
    else setState({ kind: "idle" });
  }, [state]);

  const show = useCallback((outcome: AiOutcome) => setState({ kind: "done", outcome }), []);
  const reset = useCallback(() => setState({ kind: "idle" }), []);

  return { state, start, confirm, cancel, show, reset, sentFor };
}

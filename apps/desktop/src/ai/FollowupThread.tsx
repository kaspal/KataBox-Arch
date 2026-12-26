// A9: a short thread on one of a review's follow-up questions: at most three exchanges (six turns),
// about the reviewed design only.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageCircleQuestion, Send, X } from "lucide-react";
import type { AiRequest, AiTurn } from "@/bindings";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/queries";
import { AiError, AiMarkdown, NodeChips } from "@/ai/parts";
import { errorState, newRequestId, type AiRequestState } from "@/ai/useAiRequest";

/** Six turns: three questions and their answers (Rust refuses a seventh). */
export const THREAD_TURNS = 6;
const MAX_QUESTION = 1000;

export function FollowupThread({
  responseId,
  question,
  text,
  build,
  disabled,
}: {
  responseId: number;
  question: number;
  text: string;
  build: () => AiRequest | null;
  /** The design changed since the review: follow-ups would be about a design the model never saw. */
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [state, setState] = useState<AiRequestState>({ kind: "idle" });
  const key = queryKeys.aiThread(responseId, question);
  const thread = useQuery({ queryKey: key, queryFn: () => api.aiThread(responseId, question), enabled: open });
  const turns = thread.data ?? [];
  const full = turns.length + 2 > THREAD_TURNS;

  const ask = async () => {
    const request = build();
    const q = draft.trim();
    if (!request || !q) return;
    const id = newRequestId();
    setState({ kind: "loading", id });
    try {
      const answer = await api.aiFollowup({ response_id: responseId, question, text: q, request }, id);
      const asked: AiTurn = { ai: false, text: q, nodes: [], guide: null, created_at: Date.now() };
      qc.setQueryData<AiTurn[]>(key, (old) => [...(old ?? []), asked, answer]);
      void qc.invalidateQueries({ queryKey: queryKeys.aiUsage });
      setDraft("");
      setState({ kind: "idle" });
    } catch (e) {
      const s = errorState(e);
      setState(s.kind === "error" && s.code === "ai_cancelled" ? { kind: "idle" } : s);
    }
  };

  return (
    <li className="space-y-2 well p-2.5" data-testid="ai-followup">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm">{text}</p>
        <Button variant="ghost" size="sm" className="shrink-0 gap-1.5" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <MessageCircleQuestion aria-hidden className="size-4" />
          {open ? t("ai.followup.hide") : t("ai.followup.open")}
        </Button>
      </div>
      {open && (
        <div className="space-y-2 border-t pt-2">
          {turns.length > 0 && (
            <ol className="space-y-2" data-testid="ai-thread">
              {turns.map((turn, i) => (
                <li key={i} className={turn.ai ? "space-y-1 rounded-xl bg-control px-3.5 py-2.5 text-sm" : "text-sm font-medium"} data-role={turn.ai ? "ai" : "user"}>
                  <span className="sr-only">{turn.ai ? t("ai.followup.ai") : t("ai.followup.you")}</span>
                  {turn.ai ? <AiMarkdown>{turn.text}</AiMarkdown> : <p className="whitespace-pre-wrap">{turn.text}</p>}
                  {turn.ai && <NodeChips ids={turn.nodes} />}
                </li>
              ))}
            </ol>
          )}
          {state.kind === "error" && <AiError code={state.code} message={state.message} onRetry={() => void ask()} />}
          {full ? (
            <p className="text-sm text-muted-foreground" data-testid="ai-thread-full">
              {t("ai.followup.full")}
            </p>
          ) : disabled ? (
            <p className="text-sm text-muted-foreground">{t("ai.followup.stale")}</p>
          ) : state.kind === "loading" ? (
            <div className="flex items-center gap-2 text-sm" aria-live="polite">
              <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
              {t("ai.followup.thinking")}
              <Button variant="ghost" size="sm" className="gap-1" onClick={() => void api.aiCancel(state.id)}>
                <X aria-hidden className="size-4" />
                {t("common.cancel")}
              </Button>
            </div>
          ) : (
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void ask();
              }}
            >
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, MAX_QUESTION))}
                rows={2}
                className="min-h-[2.5rem] flex-1 resize-y rounded-[13px] border border-card-line bg-muted px-2 py-1 text-sm"
                aria-label={t("ai.followup.label")}
                placeholder={t("ai.followup.placeholder")}
              />
              <Button type="submit" size="sm" className="gap-1.5" disabled={!draft.trim()}>
                <Send aria-hidden className="size-4" />
                {t("ai.followup.ask")}
              </Button>
            </form>
          )}
        </div>
      )}
    </li>
  );
}

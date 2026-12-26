// A9.4: the AI interview on the problem's page: a bar with the phase timer, Pause and the
// question count, and a chat panel docked on the right. The interviewer asks one question at a
// time and sees the design at each answer; it can only point at cards. Each turn is sent only
// when the user presses Begin or Send. At the end: the judge's Submit, then the AI debrief.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronsRight, Loader2, MessageSquare, Minimize2, Pause, Play, Send, Sparkles, User, X } from "lucide-react";
import type { AiInterview } from "@/bindings";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { localDay } from "@/lib/dates";
import { isAppError } from "@/lib/errors";
import { queryKeys, refreshDaily } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useAiFocus } from "@/ai/focus";
import { AiError, NodeChips } from "@/ai/parts";
import { newRequestId } from "@/ai/useAiRequest";
import { toDesign, useEditor } from "@/solve/store";
import { clock } from "./interviewStore";
import { PHASES, phaseAt, TOTAL_MS, useAiInterview, useInterviewElapsed } from "./aiInterview";

/** Answers longer than this are refused in Rust too. */
export const MAX_ANSWER = 2000;

function PhaseTimer({ iv, elapsed }: { iv: AiInterview; elapsed: number }) {
  const { t } = useTranslation();
  const { phase, leftMs } = phaseAt(elapsed);
  const totalLeft = Math.max(0, TOTAL_MS - elapsed);
  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="ai-phase-timer">
      <ol className="flex items-center gap-1.5" aria-label={t("interview.ai.phases")}>
        {PHASES.map((p) => {
          const current = p.id === phase;
          const past = PHASES.findIndex((x) => x.id === p.id) < PHASES.findIndex((x) => x.id === phase);
          return (
            <li
              key={p.id}
              aria-current={current ? "step" : undefined}
              className={cn(
                "rounded-lg px-2.5 py-1 text-[13px]",
                current ? "bg-foreground font-semibold text-background" : past ? "text-muted-foreground line-through" : "bg-control",
                // Narrower windows show only the current phase; the others stay for screen readers.
                !current && "max-[1599px]:sr-only",
              )}
            >
              {t(`interview.ai.phase.${p.id}`)} · {p.minutes}′
            </li>
          );
        })}
      </ol>
      <span className="font-mono text-sm tabular-nums" role="timer" aria-label={t("interview.ai.clockLabel", { phase: clock(leftMs / 1000), total: clock(totalLeft / 1000) })} data-testid="ai-clock">
        {clock(leftMs / 1000)} / {clock(totalLeft / 1000)}
      </span>
      <span className="text-[13px] text-muted-foreground" data-testid="ai-questions">
        {t("interview.ai.questions", { n: iv.questions, max: iv.max_questions })}
      </span>
      {iv.paused && (
        <span className="inline-flex items-center gap-1 text-xs font-semibold" data-testid="ai-paused">
          <Pause aria-hidden className="size-3" />
          {t("interview.ai.paused")}
        </span>
      )}
    </div>
  );
}

type TurnState = { kind: "idle" } | { kind: "sending"; id: number } | { kind: "error"; code: string; message: string; retry: string };

export function AiInterviewPanel({ problemId }: { problemId: string }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const session = useAiInterview((s) => (s.problemId === problemId ? s.session : null));
  const q = useQuery({ queryKey: queryKeys.aiInterview(session ?? 0), queryFn: () => api.aiInterview(session!), enabled: session !== null });
  const iv = q.data;
  const elapsed = useInterviewElapsed(iv);
  const [text, setText] = useState("");
  const [turn, setTurn] = useState<TurnState>({ kind: "idle" });
  const [open, setOpen] = useState(true);
  const [ending, setEnding] = useState<string | null>(null);
  const endRef = useRef<HTMLLIElement>(null);
  // The chat stands under the bar, over the panel on the right; the bar may take two rows.
  const [bar, setBar] = useState<HTMLDivElement | null>(null), [top, setTop] = useState(160);
  useLayoutEffect(() => {
    if (!bar) return;
    const read = () => setTop(Math.round(bar.getBoundingClientRect().bottom) + 16);
    read();
    const o = new ResizeObserver(read);
    o.observe(bar);
    o.observe(document.body);
    return () => o.disconnect();
  }, [bar]);
  const lastAi = iv?.turns.filter((x) => x.ai).at(-1);

  // The interviewer's latest pointer marks its cards.
  useEffect(() => {
    if (lastAi && lastAi.highlight.length > 0) useAiFocus.getState().focusNodes(lastAi.highlight);
    endRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [lastAi]);

  if (session === null) return null;
  if (!iv) return null;

  const timeUp = elapsed >= TOTAL_MS;
  const finished = iv.finished || timeUp;
  const busy = turn.kind === "sending";
  const set = (now: AiInterview) => qc.setQueryData(queryKeys.aiInterview(now.id), now);

  const send = async (answer: string) => {
    const id = newRequestId();
    setTurn({ kind: "sending", id });
    try {
      set(await api.aiInterviewTurn(iv.id, answer, toDesign(useEditor.getState()), id));
      setText("");
      setTurn({ kind: "idle" });
    } catch (e) {
      if (isAppError(e) && e.code === "ai_cancelled") setTurn({ kind: "idle" });
      else setTurn({ kind: "error", code: isAppError(e) ? e.code : "internal", message: isAppError(e) ? e.message : String(e), retry: answer });
    }
  };
  const pause = async (paused: boolean) => set(await api.aiInterviewPause(iv.id, paused));
  const next = PHASES[PHASES.findIndex((p) => p.id === phaseAt(elapsed).phase) + 1];
  const submit = async () => {
    setEnding("submitting");
    try {
      const r = await api.submitDesign(problemId, toDesign(useEditor.getState()), localDay());
      refreshDaily(qc);
      void Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.brief(problemId) }),
        qc.invalidateQueries({ queryKey: queryKeys.problems }),
        qc.invalidateQueries({ queryKey: queryKeys.progress }),
        qc.invalidateQueries({ queryKey: queryKeys.submissions(problemId) }),
        qc.invalidateQueries({ queryKey: queryKeys.history }),
      ]);
      setEnding("debrief");
      // A failed debrief can be asked again on the result page; the submission is kept.
      const ended = await api.aiInterviewDebrief(iv.id, r.submission_id, newRequestId()).catch(() => null);
      if (ended) set(ended);
      else await qc.invalidateQueries({ queryKey: queryKeys.aiInterview(iv.id) });
      useAiInterview.getState().stop();
      useAiFocus.getState().clear();
      void qc.invalidateQueries({ queryKey: queryKeys.aiInterviews });
      void navigate({ to: "/interview/$id/ai", params: { id: problemId }, search: { session: iv.id } });
    } catch (e) {
      setEnding(null);
      setTurn({ kind: "error", code: isAppError(e) ? e.code : "internal", message: isAppError(e) ? e.message : String(e), retry: "" });
    }
  };

  return (
    <>
      <div ref={setBar} className="panel mx-6 mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm" role="region" aria-label={t("interview.ai.title")} data-testid="ai-interview-bar">
        <Sparkles aria-hidden className="size-4 text-primary" />
        <span className="font-semibold">{t("interview.ai.title")}</span>
        <PhaseTimer iv={iv} elapsed={elapsed} />
        <div className="ml-auto flex items-center gap-1">
          {!finished && next && iv.turns.length > 0 && (
            <Button size="sm" variant="ghost" className="gap-1" onClick={async () => set(await api.aiInterviewMoveOn(iv.id))} disabled={busy || iv.paused} title={t("interview.ai.moveOnTo", { phase: t(`interview.ai.phase.${next.id}`) })} data-testid="ai-move-on">
              <ChevronsRight aria-hidden className="size-4" />
              {t("interview.ai.moveOn")}
            </Button>
          )}
          {!finished && (
            <Button size="sm" variant="ghost" className="gap-1" onClick={() => void pause(!iv.paused)} disabled={busy} data-testid="ai-pause">
              {iv.paused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
              {iv.paused ? t("interview.ai.resume") : t("interview.ai.pause")}
            </Button>
          )}
          {!open && (
            <Button size="sm" variant="ghost" className="gap-1" onClick={() => setOpen(true)}>
              <MessageSquare aria-hidden className="size-4" />
              {t("interview.ai.showChat")}
            </Button>
          )}
          <Button size="sm" onClick={() => void submit()} disabled={busy || ending !== null} data-testid="ai-submit">
            {ending === "submitting" ? t("interview.ai.submitting") : ending === "debrief" ? t("interview.ai.debriefing") : t("interview.ai.submit")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => useAiInterview.getState().stop()} disabled={ending !== null}>
            {t("interview.ai.leave")}
          </Button>
        </div>
      </div>
      {open && (
        <aside className="fixed right-6 bottom-6 z-40 flex w-78 max-w-[calc(100vw-3rem)] max-[1099px]:w-64 flex-col overflow-hidden rounded-3xl border border-card-line bg-card shadow-float" style={{ top }} aria-label={t("interview.ai.chat")} data-testid="ai-chat">
          <header className="flex items-center justify-between border-b border-card-line px-5 py-3">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <Sparkles aria-hidden className="size-4" />
              {t("interview.ai.chat")}
            </h2>
            <Button variant="ghost" size="icon" className="size-7" aria-label={t("interview.ai.hideChat")} onClick={() => setOpen(false)}>
              <Minimize2 aria-hidden className="size-4" />
            </Button>
          </header>
          <ol className="flex-1 space-y-3 overflow-y-auto p-5 text-sm" aria-live="polite" data-testid="ai-transcript">
            {iv.turns.length === 0 && (
              <li className="space-y-2" data-testid="ai-begin">
                <p>{t("interview.ai.beginIntro")}</p>
                <p className="text-xs text-muted-foreground">{t("interview.ai.sentEachTurn", { provider: iv.provider, model: iv.model })}</p>
              </li>
            )}
            {iv.turns.map((x) => (
              <li key={x.n} className={cn("space-y-1", !x.ai && "ml-8 well px-3.5 py-2.5")} data-testid={x.ai ? "ai-turn-ai" : "ai-turn-user"}>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                  {x.ai ? <Sparkles aria-hidden className="size-3" /> : <User aria-hidden className="size-3" />}
                  {x.ai ? t("interview.ai.interviewer") : t("interview.ai.you")}
                  {x.ai && <span className="font-normal">· {t(`interview.ai.phase.${x.phase}`)}</span>}
                </span>
                <p className="whitespace-pre-wrap">{x.text}</p>
                {x.ai && <NodeChips ids={x.highlight} />}
              </li>
            ))}
            <li ref={endRef} aria-hidden />
          </ol>
          <div className="space-y-2 border-t border-card-line p-4">
            {turn.kind === "error" && (
              <AiError code={turn.code} message={turn.message} onRetry={turn.retry || iv.turns.length === 0 ? () => void send(turn.retry) : () => setTurn({ kind: "idle" })} />
            )}
            {busy && (
              <div className="flex items-center gap-2 text-sm" data-testid="ai-loading">
                <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
                {t("interview.ai.thinking")}
                <Button variant="ghost" size="sm" className="gap-1" onClick={() => turn.kind === "sending" && void api.aiCancel(turn.id)}>
                  <X aria-hidden className="size-4" />
                  {t("common.cancel")}
                </Button>
              </div>
            )}
            {finished ? (
              <p className="text-sm font-semibold" data-testid="ai-finished">
                {timeUp ? t("interview.ai.timeUp") : iv.questions >= iv.max_questions ? t("interview.ai.capReached") : t("interview.ai.over")}
              </p>
            ) : iv.turns.length === 0 ? (
              <Button className="gap-2" onClick={() => void send("")} disabled={busy || iv.paused} data-testid="ai-begin-button">
                <Play aria-hidden className="size-4" />
                {t("interview.ai.begin")}
              </Button>
            ) : (
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (text.trim()) void send(text);
                }}
              >
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value.slice(0, MAX_ANSWER))}
                  maxLength={MAX_ANSWER}
                  rows={3}
                  disabled={busy || iv.paused}
                  aria-label={t("interview.ai.answer")}
                  placeholder={t("interview.ai.placeholder")}
                  className="min-h-16 flex-1 resize-y well px-3 py-2 text-sm"
                  lang={i18n.language}
                />
                <Button type="submit" size="sm" className="gap-1" disabled={busy || iv.paused || !text.trim()}>
                  <Send aria-hidden className="size-4" />
                  {t("interview.ai.send")}
                </Button>
              </form>
            )}
          </div>
        </aside>
      )}
    </>
  );
}

// A9.4: the AI interview commands for UI tests, in memory. A short scripted interviewer: it
// says it has heard enough after `doneAfter` questions (3 unless set).
import { vi } from "vitest";
import type { AiInterview, AiInterviewSummary, AppError, DebriefOut, Design } from "@/bindings";

const err = (code: AppError["code"], message: string = code): AppError => ({ code, message });

export const FAKE_QUESTIONS = ["Who uses it, and for what?", "How many requests at peak?", "What happens when this card is at its limit?", "What would you change first?"];

export function fakeDebrief(): DebriefOut {
  const s = (n: number) => ({ score: n, why: `Because ${n}.` });
  return {
    phases: [
      { phase: "requirements", note: "Asked about users first." },
      { phase: "design", note: "A clean main path." },
    ],
    rubric: { scalability: s(3), reliability: s(2), cost: s(4), simplicity: s(4) },
    strengths: ["Talked it through."],
    practise: [{ text: "Solve the URL shortener again.", target: { type: "problem", id: "url-shortener" } }],
  };
}

export function createFakeInterview(ready: () => boolean, doneAfter = 3) {
  const all = new Map<number, AiInterview>();
  const view = (iv: AiInterview) => structuredClone(iv);
  const get = (id: number) => {
    const iv = all.get(id);
    if (!iv) throw err("not_found");
    return iv;
  };
  return {
    aiInterviewStart: vi.fn(async (problemId: string, lang: string): Promise<AiInterview> => {
      if (!ready()) throw err("ai_not_configured");
      const id = all.size + 1;
      const iv: AiInterview = {
        id,
        problem_id: problemId,
        provider: "anthropic",
        model: "claude-sonnet-5-5",
        lang,
        started_at: 1_765_000_000_000,
        ended_at: null,
        now: 1_765_000_000_000,
        elapsed_ms: 0,
        paused: false,
        pauses: [],
        phase: "requirements",
        phase_left_ms: 300_000,
        total_left_ms: 2_700_000,
        turns: [],
        questions: 0,
        max_questions: 40,
        finished: false,
        submission_id: null,
        debrief: null,
        input_tokens: 0,
        output_tokens: 0,
      };
      all.set(id, iv);
      return view(iv);
    }),
    aiInterview: vi.fn(async (id: number) => view(get(id))),
    aiInterviews: vi.fn(async (): Promise<AiInterviewSummary[]> =>
      [...all.values()].map((iv) => ({ id: iv.id, problem_id: iv.problem_id, started_at: iv.started_at, ended_at: iv.ended_at, questions: iv.questions, has_debrief: iv.debrief !== null })),
    ),
    aiInterviewPause: vi.fn(async (id: number, paused: boolean) => {
      const iv = get(id);
      if (paused && !iv.paused) iv.pauses.push({ from: iv.now, to: null });
      if (!paused && iv.paused) iv.pauses[iv.pauses.length - 1]!.to = iv.now + 5000;
      iv.paused = paused;
      return view(iv);
    }),
    aiInterviewMoveOn: vi.fn(async (id: number) => {
      const iv = get(id);
      if (iv.phase !== "requirements") throw err("invalid_input");
      iv.phase = "estimates";
      iv.elapsed_ms = 300_000;
      iv.phase_left_ms = 300_000;
      iv.total_left_ms = 2_400_000;
      return view(iv);
    }),
    aiInterviewTurn: vi.fn(async (id: number, answer: string, design: Design): Promise<AiInterview> => {
      const iv = get(id);
      if (iv.finished) throw err("invalid_input");
      if (iv.paused) throw err("invalid_input");
      const at = iv.turns.length + 1;
      if (answer.trim()) iv.turns.push({ n: at, ai: false, phase: iv.phase, text: answer.trim(), highlight: [], done: false, created_at: 1 });
      const q = iv.questions;
      const done = q + 1 >= doneAfter;
      iv.turns.push({
        n: iv.turns.length + 1,
        ai: true,
        phase: q < 2 ? "requirements" : "design",
        text: done ? "Thanks, submit when you're ready." : FAKE_QUESTIONS[q % FAKE_QUESTIONS.length]!,
        highlight: q === 2 && design.nodes[0] ? [design.nodes[0].id] : [],
        done,
        created_at: 1,
      });
      iv.questions = q + 1;
      iv.finished = done;
      iv.input_tokens += 900;
      iv.output_tokens += 80;
      return view(iv);
    }),
    aiInterviewDebrief: vi.fn(async (id: number, submissionId: number): Promise<AiInterview> => {
      const iv = get(id);
      iv.submission_id = submissionId;
      iv.ended_at = iv.now + 60_000;
      iv.paused = false;
      iv.debrief = fakeDebrief();
      return view(iv);
    }),
  };
}

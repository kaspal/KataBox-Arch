# ADR 0036: the AI interviewer (A9.4)

## Context
The I3 interview mode is a fixed set of clarifying questions, a 45-minute clock, a design step and a rubric. An AI
interviewer can ask follow-ups about the design as it grows, the way a real interview does. It must not replace
I3: with AI off, I3 must work exactly as before, its tests unchanged. And the score must still come only from the
judge.

## Decision
- **Entry:** with AI set up, opening an interview offers "Classic interview" (the default, focused first) or "AI
  interviewer", plus "Random AI interview" (a Set 1 or 2 problem). With AI off, the classic interview starts at once,
  as in I3.
- **Where it runs:** on the problem's own page. A bar shows the phase clock (Requirements 5, Estimates 5,
  Design 20, Deep dive 10, Wrap-up 5: 45 minutes), Pause and Resume, the question count out of 40, Submit and
  Leave. A docked chat sits beside the canvas, so the cards a question points at stay in view.
  `/interview/$id/ai` starts an interview, resumes an open one, and shows the result.
- **Turns are user-started.** Before the first turn, the start card says what every turn sends: the problem, the
  conversation so far, and the design. "Begin" is the consent, and there's no per-turn preview, which would break
  the conversation.
  - Each turn sends the full design (the conversation alone doesn't carry the cards' ids), plus what changed since
    the last turn when anything did.
  - The model may highlight only cards of the current design.
  - It ends with `done`, at 40 questions, or when the clock runs out.
- **Pause** stops the clock, and no turn can be sent while paused. Pauses are kept and noted in the debrief.
- **The end is the judge's Submit.** The debrief follows on that submission. The result page shows "Judge (your
  score)" and "AI interviewer (opinion)" side by side: per-phase notes, the four-area rubric, strengths, and practice
  links checked against real Guide entries, lessons and problems. The AI never changes the score.
- **Storage:** the `ai_interviews` and `ai_interview_turns` tables from migration 0012, with the language held at the
  start. Progress › History lists AI interviews and marks unfinished ones "In progress".

## Consequences
- I3 and the AI interviewer share nothing but the entry page. The classic flow, its rubric and its tests are
  unchanged.
- Each turn costs the full design's tokens. The cap of 40 questions and 600 output tokens per turn bounds an
  interview's cost, and the token count is shown with the result.
- The clock is wall time while not paused, so an interview left open keeps running until it's paused or ended.

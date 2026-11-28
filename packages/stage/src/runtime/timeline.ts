// A deterministic step timeline. Time is passed in (no wall clock here): the caller's frame
// loop calls `tick(nowMs)`. Seeking is exact: the same (step, t) always gives the same frame,
// and `t` is counted from the start of the step. In reduced motion every step is a still
// frame (t pinned to the step's still time) and autoplay waits for the reader.

export interface TimelineOpts {
  /** Steps in the timeline. */
  steps: number;
  /** How long a step plays before autoplay moves on (ms); one value or one per step. */
  stepMs?: number | readonly number[];
  /** Where the still frame of a step sits (ms from its start). */
  stillMs?: number;
  /** Loop the packets within a step for this long, then hold (ms; Infinity = loop forever). */
  loopMs?: number;
}

export interface Frame {
  step: number;
  /** ms since the step started (pinned to the still time in reduced motion). */
  t: number;
  /** 0–1 within the step's play time. */
  progress: number;
  still: boolean;
}

export class Timeline {
  readonly steps: number;
  private readonly stepMs: readonly number[];
  private readonly stillMs: number;
  private cur = 0;
  private startAt: number | null = null;
  private lastNow = 0;
  private pausedAt: number | null = null;
  autoplay = false;
  reduced = false;
  private listeners = new Set<(f: Frame) => void>();

  constructor(o: TimelineOpts) {
    if (!Number.isInteger(o.steps) || o.steps < 1) throw new Error("a timeline needs at least one step");
    this.steps = o.steps;
    const ms = o.stepMs ?? 4000;
    this.stepMs = Array.from({ length: o.steps }, (_, i) => (typeof ms === "number" ? ms : (ms[i] ?? 4000)));
    this.stillMs = o.stillMs ?? 0;
  }

  get step(): number {
    return this.cur;
  }

  durationOf(step: number): number {
    return this.stepMs[this.clamp(step)]!;
  }

  private clamp(step: number): number {
    return Math.max(0, Math.min(this.steps - 1, Math.trunc(step)));
  }

  /** The frame for (step, t), pure: no state involved. */
  frameAt(step: number, t: number): Frame {
    const s = this.clamp(step);
    if (this.reduced) return { step: s, t: this.stillMs, progress: 0, still: true };
    const d = this.stepMs[s]!;
    const tt = Math.max(0, t);
    return { step: s, t: tt, progress: Math.min(1, tt / d), still: false };
  }

  /** Jump to a step (and a time in it). The next tick counts from here. */
  seek(step: number, t = 0): Frame {
    this.cur = this.clamp(step);
    this.startAt = this.lastNow - Math.max(0, t);
    const f = this.frameAt(this.cur, t);
    this.emit(f);
    return f;
  }

  next(): Frame {
    return this.seek(this.cur + 1);
  }

  prev(): Frame {
    return this.seek(this.cur - 1);
  }

  pause(): void {
    if (this.pausedAt == null) this.pausedAt = this.lastNow;
  }

  resume(): void {
    if (this.pausedAt != null && this.startAt != null) this.startAt += this.lastNow - this.pausedAt;
    this.pausedAt = null;
  }

  get paused(): boolean {
    return this.pausedAt != null;
  }

  /** Advance to `nowMs` (the frame loop's clock) and return the current frame. */
  tick(nowMs: number): Frame {
    this.lastNow = nowMs;
    if (this.startAt == null) this.startAt = nowMs;
    if (this.pausedAt != null) return this.frameAt(this.cur, this.pausedAt - this.startAt);
    let t = nowMs - this.startAt;
    if (this.autoplay && !this.reduced) {
      while (t >= this.stepMs[this.cur]! && this.cur < this.steps - 1) {
        t -= this.stepMs[this.cur]!;
        this.startAt += this.stepMs[this.cur]!;
        this.cur++;
        this.emit(this.frameAt(this.cur, t));
      }
    }
    return this.frameAt(this.cur, t);
  }

  onStep(fn: (f: Frame) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(f: Frame) {
    for (const fn of this.listeners) fn(f);
  }
}

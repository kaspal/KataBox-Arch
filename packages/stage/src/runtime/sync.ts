// Sync channels: the panels beside a scene (the code line, counters, metric chips, logs, a
// trace waterfall, a sequence diagram) follow the same step as the stage. Each channel is a
// pure function of the step; a bus computes them on a step change and notifies listeners
// only for channels whose value changed.

export interface Counter {
  label: string;
  value: string | number;
}
export interface MetricChip {
  label: string;
  value: string;
  /** Status, always shown with its word (never colour alone). */
  status?: "ok" | "warn" | "bad";
}
export interface LogLine {
  at: string;
  level: "info" | "warn" | "error";
  text: string;
}
export interface Span {
  name: string;
  startMs: number;
  endMs: number;
  family?: string;
}
export interface SeqMessage {
  from: string;
  to: string;
  label: string;
  reply?: boolean;
}

export interface StandardChannels {
  codeLine: number | null;
  counters: Counter[];
  metrics: MetricChip[];
  logs: LogLine[];
  trace: Span[];
  sequence: SeqMessage[];
}

export type ChannelFns<C> = { [K in keyof C]?: (step: number) => C[K] };

export class SyncBus<C extends object = StandardChannels> {
  private values: Partial<C> = {};
  private listeners = new Map<keyof C, Set<(v: unknown) => void>>();
  constructor(private readonly fns: ChannelFns<C>) {}

  /** Compute every channel for a step; notify those that changed. */
  set(step: number): Partial<C> {
    for (const k of Object.keys(this.fns) as (keyof C)[]) {
      const fn = this.fns[k];
      if (!fn) continue;
      const v = fn(step);
      if (!sameValue(this.values[k], v)) {
        this.values[k] = v;
        for (const l of this.listeners.get(k) ?? []) l(v);
      }
    }
    return { ...this.values };
  }

  get<K extends keyof C>(k: K): C[K] | undefined {
    return this.values[k];
  }

  on<K extends keyof C>(k: K, fn: (v: C[K]) => void): () => void {
    let s = this.listeners.get(k);
    if (!s) this.listeners.set(k, (s = new Set()));
    const f = fn as (v: unknown) => void;
    s.add(f);
    return () => s.delete(f);
  }
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Lay out a trace waterfall: one bar per span, scaled to `width`. */
export function waterfall(spans: readonly Span[], width: number, rowH = 23): { name: string; x: number; y: number; w: number }[] {
  const max = Math.max(1, ...spans.map((s) => s.endMs));
  return spans.map((s, i) => ({
    name: s.name,
    x: (s.startMs / max) * width,
    y: i * rowH,
    w: Math.max(3, ((s.endMs - s.startMs) / max) * width),
  }));
}

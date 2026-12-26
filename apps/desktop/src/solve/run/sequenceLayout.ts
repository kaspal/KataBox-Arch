// The order of a request's calls and answers (ADR 0028): one lane per part, in the order they are
// first visited; a call is answered before its caller's next one; a message waits for no answer.
import type { SequenceHop } from "@/bindings";

export type SeqMessage =
  | { kind: "call"; hop: SequenceHop; from: number; to: number; row: number }
  | { kind: "answer"; from: number; to: number; row: number };

export type SeqLayout = { lanes: string[]; messages: SeqMessage[]; rows: number };

/** Lifelines in order of first visit, and the messages with their answers, row by row. */
export function layoutSequence(hops: readonly SequenceHop[]): SeqLayout {
  const lanes: string[] = [];
  const lane = (id: string) => {
    let i = lanes.indexOf(id);
    if (i < 0) i = lanes.push(id) - 1;
    return i;
  };
  const messages: SeqMessage[] = [];
  let row = 0;
  // The callers waiting on an answer, innermost last; async hops wait for none.
  const stack: { id: string; sync: boolean }[] = [];
  const unwindTo = (id: string | null) => {
    while (stack.length > 1 && stack[stack.length - 1]!.id !== id) {
      const top = stack.pop()!;
      if (top.sync) messages.push({ kind: "answer", from: lane(top.id), to: lane(stack[stack.length - 1]!.id), row: row++ });
    }
  };
  for (const hop of hops) {
    if (stack.length === 0) stack.push({ id: hop.from, sync: false });
    if (stack.some((s) => s.id === hop.from)) unwindTo(hop.from);
    messages.push({ kind: "call", hop, from: lane(hop.from), to: lane(hop.to), row: row++ });
    stack.push({ id: hop.to, sync: !hop.is_async });
  }
  unwindTo(null);
  return { lanes, messages, rows: row };
}

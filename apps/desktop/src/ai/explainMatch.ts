// A9.3 (D11): a walkthrough's request type, as the model wrote it, matched to the sequence view's
// request types: the exact id first, otherwise the name ignoring case. No match: the walkthrough
// still marks cards on the canvas, just not hops in the sequence view.
export type TypeCandidate = { id: string; names: string[] };

export function matchRequestType(written: string, candidates: readonly TypeCandidate[]): string | null {
  const w = written.trim();
  const exact = candidates.find((c) => c.id === w);
  if (exact) return exact.id;
  const lower = w.toLowerCase();
  const byName = candidates.find((c) => c.id.toLowerCase() === lower || c.names.some((n) => n.trim().toLowerCase() === lower));
  return byName?.id ?? null;
}

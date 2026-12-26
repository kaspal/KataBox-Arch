// What a run is doing, in words: one line for the run's panel and a few sentences beside it.
// Pure: it only reads measured facts and answers with the texts to say.
export type PartFact = { id: string; util: number; queue: number; down: boolean; overloaded: boolean };
export type RunFacts = {
  parts: readonly PartFact[];
  /** The last completed second. */
  errorRate: number;
  p95Ms: number;
  /** The problem's limits; null in the Sandbox. */
  limits: { p95Ms: number; errorRate: number } | null;
  /** A cache or CDN that has answered requests by itself a moment ago. */
  cacheHit: string | null;
};
export type Said = { key: "downFail" | "downFine" | "fails" | "slow" | "full" | "hot" | "calm" | "within"; part?: string };
export type Sentence = { key: "down" | "full" | "hot" | "cache" | "calm" | "idle"; part?: string; util?: number; queue?: number };
export type Story = { tone: "ok" | "warn" | "bad"; line: Said; body: Sentence[]; /** The part to read about. */ part: string | null };

/** From this load on, requests start to wait. */
export const HOT = 85;
/** Without a problem's limit: more failures than this are worth saying. */
const FAILS = 0.01;

export function storyOf(f: RunFacts): Story {
  const byLoad = [...f.parts].sort((a, b) => b.util - a.util || a.id.localeCompare(b.id));
  const down = f.parts.find((p) => p.down), full = byLoad.find((p) => p.overloaded && !p.down), top = byLoad.find((p) => !p.down && p.util > 0), hot = top && top.util >= HOT ? top : undefined;
  const fails = f.errorRate > (f.limits?.errorRate ?? FAILS), slow = !!f.limits && f.p95Ms > f.limits.p95Ms;

  const body: Sentence[] = [];
  if (down) body.push({ key: "down", part: down.id });
  if (full) body.push({ key: "full", part: full.id, queue: full.queue });
  else if (hot) body.push({ key: "hot", part: hot.id, util: hot.util });
  if (f.cacheHit && body.length < 2) body.push({ key: "cache", part: f.cacheHit });
  if (!body.length || (body.length === 1 && body[0]!.key === "cache")) body.push(top ? { key: "calm", part: top.id, util: top.util } : { key: "idle" });

  const said = (tone: Story["tone"], line: Said): Story => ({ tone, line, body, part: down?.id ?? full?.id ?? hot?.id ?? f.cacheHit ?? top?.id ?? null });
  if (down) return fails ? said("bad", { key: "downFail", part: down.id }) : said("warn", { key: "downFine", part: down.id });
  if (fails) return said("bad", { key: "fails" });
  if (slow) return said("bad", { key: "slow" });
  if (full) return said("warn", { key: "full", part: full.id });
  if (hot) return said("warn", { key: "hot", part: hot.id });
  return said("ok", { key: f.limits ? "within" : "calm" });
}

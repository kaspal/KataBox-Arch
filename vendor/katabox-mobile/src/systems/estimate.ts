// "Do the sum": numbers that change every time, four answers about a factor of three apart,
// and the sum step by step. Pure; also run by the checks (Node reads this file as it is).
import { calc, FORMATS, sig, type Lang } from "./numbers.ts";

type Text = { en: string; es: string };
/** What a number may be: one of these, or one of the sizes times a unit. */
export type Var = { of: number[]; as?: string };
export type Sum = {
  vars: Record<string, Var>;
  /** Facts of the file: value and format. */
  consts?: Record<string, [number, string] | undefined>;
  answer: string;
  as: string;
  /** Things that come in whole pieces, such as servers. */
  whole?: boolean;
  ask: { scene: string; body: Text };
  steps: { t: Text; scene?: string }[];
};
export type Estimate = {
  values: Record<string, number>;
  answer: number;
  options: number[];
  /** Which option is right. */
  right: number;
};
const FACTOR = 3;
const valueOf = (s: Sum, values: Record<string, number>) => (name: string) => values[name] ?? s.consts?.[name]?.[0];

/** New numbers. `random` gives numbers from 0 to 1. */
export function estimate(s: Sum, random: () => number = Math.random): Estimate {
  const pick = <T>(l: readonly T[]) => l[Math.min(l.length - 1, Math.floor(random() * l.length))]!;
  const values = Object.fromEntries(Object.entries(s.vars).map(([k, v]) => [k, pick(v.of)])), answer = calc(s.answer, valueOf(s, values));
  const round = (x: number) => (s.whole ? Math.max(1, Math.round(x < 100 ? x : sig(x, 2))) : sig(x, 2));
  // The right one may stand anywhere, but a whole number of things is never less than one.
  const most = s.whole ? Math.max(0, Math.min(3, Math.floor(Math.log(answer) / Math.log(FACTOR) + 0.4))) : 3, right = Math.min(most, Math.floor(random() * 4));
  return { values, answer, right, options: [0, 1, 2, 3].map((k) => round(answer * FACTOR ** (k - right))) };
}
/** Fills {$users} and {$= users * 3 |usd} in a text. */
export function fillIn(t: string, s: Sum, e: Pick<Estimate, "values" | "answer">, lang: Lang): string {
  return t.replace(/\{\$([^{}]+)\}/g, (_, what: string) => {
    const [path, as] = what.split("|") as [string, string?], sum = path.startsWith("="), name = path.trim();
    const v = sum ? calc(path.slice(1), (n) => (n === "answer" ? e.answer : valueOf(s, e.values)(n))) : name === "answer" ? e.answer : valueOf(s, e.values)(name);
    const f = FORMATS[as ?? (sum ? "n" : name === "answer" ? s.as : (s.vars[name]?.as ?? s.consts?.[name]?.[1] ?? "n"))];
    if (v === undefined || !f) throw new Error(`cannot fill {$${what}}`);
    return f(v, lang);
  });
}
/** The same anywhere inside a scene, a step or a whole task. */
export function fillAll<T>(x: T, s: Sum, e: Pick<Estimate, "values" | "answer">): T {
  if (Array.isArray(x)) return x.map((y) => fillAll(y, s, e)) as T;
  if (!x || typeof x !== "object") return x;
  const t = x as { en?: unknown; es?: unknown };
  if (typeof t.en === "string" && typeof t.es === "string") return { ...x, en: fillIn(t.en, s, e, "en"), es: fillIn(t.es, s, e, "es") };
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, fillAll(v, s, e)])) as T;
}
/** Tries many random numbers and says what is wrong with them. */
export function tries(s: Sum & { id?: string }, times: number): string[] {
  const out = new Set<string>();
  let seed = 7;
  const random = () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff), seed / 0x7fffffff);
  for (let k = 0; k < times && out.size < 5; k++) {
    try {
      const e = estimate(s, random), f = FORMATS[s.as];
      if (!f) return [`no format ${s.as}`];
      if (!(e.answer > 0)) out.add(`the answer is ${e.answer} for ${JSON.stringify(e.values)}`);
      const close = e.options.filter((o) => Math.abs(Math.log(o / e.answer)) < Math.log(1.7)).length;
      if (close !== 1 || Math.abs(e.options[e.right]! / e.answer - 1) > (s.whole && e.answer < 10 ? 0.2 : 0.06)) out.add(`the options ${e.options.join(", ")} do not have one clear answer ${e.answer} for ${JSON.stringify(e.values)}`);
      for (const l of ["en", "es"] as const) {
        if (new Set(e.options.map((o) => f(o, l))).size !== 4) out.add(`two options look the same: ${e.options.map((o) => f(o, l)).join(", ")}`);
        for (const t of [s.ask.body, ...s.steps.map((x) => x.t)]) fillIn(t[l], s, e, l);
      }
    } catch (x) {
      out.add((x as Error).message);
    }
  }
  return [...out];
}

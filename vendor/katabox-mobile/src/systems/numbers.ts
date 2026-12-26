// Numbers of Systems: how a reader sees them, and the sums written in the content. The app
// uses it for estimates with new numbers each time; the build and the checks use it for
// everything else (Node runs this file as it is, so it has only types that can be left out).
export type Lang = "en" | "es";
const NB = "\u00a0";
const trim = (x: number, d: number) => String(Number(x.toFixed(d)));
/** 12400 as "12,400" or "12 400"; four digits stay together in Spanish. */
export const count = (n: number, lang: Lang): string => {
  const [int, dec] = String(n).split(".") as [string, string?], far = lang === "en" ? 3 : 4;
  return (int.replace("-", "").length > far ? int.replace(/\B(?=(\d{3})+$)/g, lang === "en" ? "," : NB) : int) + (dec ? `.${dec}` : "");
};
export const sig = (x: number, k: number) => (x === 0 ? 0 : Number(x.toPrecision(k)));

const seconds = (x: number, l: Lang) => (x < 10 ? `${trim(x, 1)}${NB}s` : x < 90 ? `${trim(x, 0)}${NB}s` : x < 5400 ? `${trim(x / 60, x < 600 ? 1 : 0)}${NB}min` : x < 129_600 ? `${trim(x / 3600, x < 36_000 ? 1 : 0)}${NB}h` : `${count(sig(x / 86_400, 2), l)}${NB}${l === "en" ? "days" : "días"}`);
/** One number the way a reader sees it. */
export const FORMATS: Record<string, (x: number, l: Lang) => string> = {
  ms: (x, l) => (x > 0 && x < 0.001 ? `${trim(x * 1e6, 0)}${NB}ns` : x < 0.1 ? `${trim(x * 1000, 0)}${NB}µs` : x < 10 ? `${trim(x, 1)}${NB}ms` : x < 1000 ? `${trim(x, 0)}${NB}ms` : seconds(x / 1000, l)),
  s: seconds,
  pct: (x) => (x > 0 && x < 0.0001 ? "0.01%" : x < 0.001 ? `${trim(x * 100, 2)}%` : x < 0.02 ? `${trim(x * 100, 1)}%` : x > 0.99 && x < 0.9995 ? `${trim(x * 100, 1)}%` : `${trim(x * 100, 0)}%`),
  load: (x) => `${x > 0 && x < 0.01 ? trim(x * 100, 1) : trim(x * 100, 0)}%`,
  usd: (x, l) => `$${count(x < 10 && x % 1 ? Number(x.toFixed(2)) : Math.round(x) < 10_000 ? Math.round(x) : sig(x, 3), l)}`,
  n: (x, l) => (x >= 1e9 ? (l === "en" ? `${trim(x / 1e9, 1)}${NB}billion` : `${count(sig(x / 1e6, 3), l)}${NB}millones`) : x >= 1e6 ? `${trim(x / 1e6, 1)}${NB}${l === "en" ? "million" : Math.abs(x / 1e6 - 1) < 0.05 ? "millón" : "millones"}` : count(x < 10 ? Number(x.toFixed(1)) : x < 1000 ? Math.round(x) : sig(x, 3), l)),
  exact: (x, l) => count(Number(x.toFixed(2)), l),
  x: (x) => `${trim(x, x < 10 ? 1 : 0)}×`,
  bytes: (x) => {
    const u = ["B", "KB", "MB", "GB", "TB", "PB"];
    let k = 0;
    while (x >= 1000 && k < 5) { x /= 1000; k++; }
    return `${trim(x, x < 10 ? 1 : 0)}${NB}${u[k]}`;
  },
};

const CALLS: Record<string, (...x: number[]) => number> = { ceil: Math.ceil, floor: Math.floor, round: Math.round, log2: Math.log2, min: Math.min, max: Math.max };
/** The value of a sum such as "ceil(users * 3 / 86400)". Names are looked up with `get`;
 * a name or a sign it does not know is an error. */
export function calc(text: string, get: (name: string) => number | undefined): number {
  const words = text.match(/[A-Za-z_][\w-]*(?:\.[\w-]+)*|\d+(?:\.\d+)?(?:e\d+)?|\*\*|[-+*/(),]|\S/g) ?? [];
  let k = 0;
  const wrong = (): never => { throw new Error(`cannot read the sum "${text}"${words[k] ? ` at "${words[k]}"` : ""}`); };
  const need = (w: string) => {
    if (words[k] !== w) wrong();
    k++;
  };
  const one = (): number => {
    const w = words[k];
    if (w === undefined) return wrong();
    k++;
    if (w === "-") return -one();
    if (w === "(") {
      const x = add();
      need(")");
      return x;
    }
    if (/^\d/.test(w)) return Number(w);
    if (!/^[A-Za-z_]/.test(w)) return wrong();
    const f = CALLS[w];
    if (f && words[k] === "(") {
      k++;
      const all = [add()];
      while (words[k] === ",") { k++; all.push(add()); }
      need(")");
      return f(...all);
    }
    const v = get(w);
    if (v === undefined) throw new Error(`the sum "${text}" has no value for ${w}`);
    return v;
  };
  const power = (): number => {
    const x = one();
    if (words[k] !== "**") return x;
    k++;
    return x ** power();
  };
  const times = (): number => {
    let x = power();
    while (words[k] === "*" || words[k] === "/") x = words[k++] === "*" ? x * power() : x / power();
    return x;
  };
  const add = (): number => {
    let x = times();
    while (words[k] === "+" || words[k] === "-") x = words[k++] === "+" ? x + times() : x - times();
    return x;
  };
  const x = add();
  if (k < words.length) wrong();
  if (!Number.isFinite(x)) throw new Error(`the sum "${text}" is no number`);
  return x;
}

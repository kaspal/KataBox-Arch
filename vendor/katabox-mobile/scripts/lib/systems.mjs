// Content of Systems: reads what is written by hand in content/systems/, puts the numbers of
// the stored runs in their places, and says what is wrong. The format is in
// spec/systems-format.md. Used by the build, by `systems:check` and by `systems:show`.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "smol-toml";
import { ARCH_VENDOR } from "./arch.mjs";
import { calc, count, FORMATS } from "../../src/systems/numbers.ts";
import { estimate, fillAll } from "../../src/systems/estimate.ts";
import { addPair, addStorms } from "./storm.mjs";
import { ROOT } from "./vendor.mjs";

export { count, FORMATS };

export const DIR = join(ROOT, "content", "systems");
export const LANGS = ["en", "es"];
const read = (p) => JSON.parse(readFileSync(p, "utf8"));
export const idsOf = (kind) => (existsSync(join(DIR, kind)) ? readdirSync(join(DIR, kind)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort() : []);
export const fileOf = (kind, id) => join(DIR, kind, `${id}.json`);
export const load = (kind, id) => read(fileOf(kind, id));

// Numbers ----------------------------------------------------------------------------------

const NB = "\u00a0";
const FIELD = { net: "ms", at: "ms", p50: "ms", p95: "ms", p99: "ms", ttft_p95: "ms", errors: "pct", busy: "load", stale_rate: "pct", dup: "n", rps: "n", queue: "n", drops: "n", requests: "n", lost: "n", cost: "usd" };

/** "full.db.busy" in the runs of a file: the whole run, one of its request types, one of its
 * parts, or its window. */
export function valueIn(runs, path) {
  const [name, ...rest] = path.split("."), r = runs?.[name]?.result;
  if (!r) return undefined;
  let at = r, k = 0;
  if (rest[0] === "hops") { at = r.hops?.[rest[1]]; return at?.[rest[2]]; }
  if (rest[0] === "window") { at = r.window; k = 1; }
  let x = at?.[rest[k]];
  if (x && typeof x === "object") x = x[rest[k + 1]]; // done.p50, first_token.p95
  else if (x === undefined && rest.length > k + 1) x = (at?.parts?.[rest[k]] ?? at?.types?.[rest[k]])?.[rest[k + 1]];
  return typeof x === "number" ? x : undefined;
}
let figures;
const figure = (id) => (figures ??= new Map(parse(readFileSync(join(ARCH_VENDOR, "content", "numbers.toml"), "utf8")).figure.map((f) => [f.id, f]))).get(id);
const UNIT = { ns: [1e-6, "ms"], us: [1e-3, "ms"], ms: [1, "ms"], s: [1, "s"], "%": [0.01, "pct"], USD: [1, "usd"], "$": [1, "usd"], B: [1, "bytes"], bytes: [1, "bytes"], KB: [1e3, "bytes"], MB: [1e6, "bytes"], GB: [1e9, "bytes"], TB: [1e12, "bytes"] };

/** All named numbers of one content file. `say` hears what is wrong. */
export function numbersFor(file, runs, say) {
  const facts = file.facts ?? {}, busy = new Set();
  const get = (name) => {
    if (facts[name]) {
      if (busy.has(name)) { say(`the fact ${name} needs itself`); return undefined; }
      busy.add(name);
      const f = facts[name];
      let v = f.v;
      if (f.sum !== undefined) v = sum(f.sum);
      if (f.arch !== undefined) {
        const p = join(ARCH_VENDOR, f.arch);
        if (!existsSync(p)) say(`fact ${name}: Arch has no ${f.arch}`);
        else if (!f.quote || !readFileSync(p, "utf8").includes(f.quote)) say(`fact ${name}: ${f.arch} does not say "${f.quote}"`);
      } else if (f.sum === undefined && !f.why && !f.url) say(`fact ${name} needs a source: sum, arch and quote, url, or why`);
      busy.delete(name);
      return typeof v === "number" ? [v, f.as ?? "n"] : undefined;
    }
    if (name.startsWith("num.")) {
      const f = figure(name.slice(4)), u = f && (UNIT[f.unit] ?? [1, "n"]);
      return f ? [f.value * u[0], u[1]] : undefined;
    }
    const v = valueIn(runs, name);
    return v === undefined ? undefined : [v, FIELD[name.split(".").at(-1)] ?? "n"];
  };
  const sum = (text) => {
    try { return calc(text, (w) => get(w)?.[0]); } catch (e) { say(e.message); return NaN; }
  };
  return { get, sum, format: (what, lang) => {
    // {$users}: chosen anew each time an estimate opens; the app fills it in.
    if (what.startsWith("$")) return `{${what}}`;
    const [path, as] = what.split("|"), v = path.startsWith("=") ? [sum(path.slice(1)), "n"] : get(path);
    if (!v) { say(`no value for {${what}}`); return "?"; }
    const f = FORMATS[as ?? v[1]];
    if (!f) { say(`no format ${as}`); return "?"; }
    return f(v[0], lang);
  } };
}

// Files ------------------------------------------------------------------------------------

const isText = (x) => x && typeof x === "object" && !Array.isArray(x) && typeof x.en === "string";
/** Every { en, es } of a file, with where it stands. */
export function* textsOf(x, at = "") {
  if (!x || typeof x !== "object") return;
  if (isText(x)) { yield [at, x]; return; }
  for (const [k, v] of Object.entries(x)) yield* textsOf(v, at ? `${at}.${k}` : k);
}
/** The same file with every {place} filled in, in both languages. */
export function fill(x, numbers, words) {
  if (!x || typeof x !== "object") return x;
  if (isText(x)) return Object.fromEntries(LANGS.map((l) => [l, tidy(String(x[l] ?? "").replace(/\{([^{}]+)\}/g, (_, w) => numbers.format(w, l)))]));
  if (Array.isArray(x)) return x.map((y) => fill(y, numbers, words));
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, fill(v, numbers, words)]));
}
/** A number stays with its unit. */
const tidy = (t) => t.replace(/(\d) (?=(?:ms|s|min|h|µs|%|KB|MB|GB|TB)\b)/g, `$1${NB}`);

const LABEL = {
  p50: { en: "Typical wait", es: "Espera típica" },
  p95: { en: "Slowest 5%", es: "5% más lento" },
  p99: { en: "Slowest 1%", es: "1% más lento" },
  ttft_p95: { en: "First word", es: "Primera palabra" },
  errors: { en: "Errors", es: "Errores" },
  stale_rate: { en: "Old answers", es: "Respuestas viejas" },
  rps: { en: "Requests a second", es: "Peticiones por s" },
  cost: { en: "Cost a month", es: "Coste al mes" },
  lost: { en: "Lost", es: "Perdidos" },
  queue: { en: "Waiting", es: "En espera" },
  drops: { en: "Turned away", es: "Rechazadas" },
};
export const TONES = ["ok", "warn", "bad", "note"];
let looks;
/** Names of the kinds, read from the scenes' own list. */
const kindName = (kind) => {
  if (!looks) {
    looks = {};
    const src = readFileSync(join(ROOT, "src", "scenes", "parts.ts"), "utf8");
    for (const m of src.matchAll(/^ {2}(\w+): look\(.*"([^"]+)", "([^"]+)"\),/gm)) looks[m[1]] = { en: m[2], es: m[3] };
  }
  return looks[kind];
};
export const kinds = () => (kindName(""), Object.keys(looks));

/** "full.p50 ok", "full.db.busy bad", or { label, from, tone, text }. */
export function metricOf(m, scene, numbers, say) {
  if (typeof m === "object") {
    const value = m.text ? Object.fromEntries(LANGS.map((l) => [l, m.text[l].replace(/\{([^{}]+)\}/g, (_, w) => numbers.format(w, l))])) : Object.fromEntries(LANGS.map((l) => [l, numbers.format(m.from, l)]));
    if (m.text && !m.source && /\d/.test(m.text.en.replace(/\{[^{}]+\}/g, ""))) say(`the card "${m.label?.en}" needs a source`);
    return { label: m.label, value, tone: m.tone ?? "note" };
  }
  const [path, tone = "note", ...more] = m.split(" ");
  if (more.length || !TONES.includes(tone)) say(`cannot read the card "${m}"`);
  const words = path.split("."), field = words.at(-1), who = words.length > 2 && words.at(-2) !== "window" ? words.at(-2) : undefined, part = who && scene?.parts?.[who];
  let label = LABEL[field];
  if (part && field === "busy") label = part.name || kindName(part.kind);
  else if (!label) say(`the card "${m}" needs a label: write it as an object`);
  return { label, value: Object.fromEntries(LANGS.map((l) => [l, numbers.format(path, l)])), tone };
}

let back;
/** The way from a lesson to what was written later about it: every practice, blueprint and guide
 * that names it first, then others that name it while the list is short. The last lesson of a
 * module also leads to the module's quick check. */
function leadsTo(id) {
  if (!back) {
    back = {};
    const note = (lesson, kind, to, first) => ((back[lesson] ??= { practice: [], blueprints: [], guides: [] })[kind].push([first ? 0 : 1, to]));
    for (const [folder, kind] of [["practice", "practice"], ["blueprints", "blueprints"], ["choose", "guides"]]) for (const to of idsOf(folder)) {
      const x = load(folder, to);
      if (x.kind === "check") note(load(".", "modules").find((m) => m.id === x.module)?.lessons.at(-1), kind, to, true);
      else (x.links?.lessons ?? []).forEach((l, k) => note(l, kind, to, k === 0));
    }
    for (const l of Object.values(back)) for (const k of Object.keys(l)) l[k].sort((a, b) => a[0] - b[0]);
  }
  return back[id] ?? {};
}
const MOST_LINKS = { practice: 3, blueprints: 2, guides: 1 };
let links;
/** The algorithms a lesson uses, its own first (content/algorithms/links.json). */
export function linksOf(lesson) {
  links ??= JSON.parse(readFileSync(join(ROOT, "content", "algorithms", "links.json"), "utf8")).links;
  return links.filter((l) => l.lesson === lesson || l.also?.includes(lesson)).sort((a, b) => Number(b.lesson === lesson) - Number(a.lesson === lesson)).map((l) => l.topic);
}
/** A lesson as the app gets it. */
export function compileLesson(id, say = () => {}) {
  const l = load("lessons", id), scene = load("scenes", id), runs = existsSync(fileOf("runs", id)) ? load("runs", id).runs : {}, numbers = numbersFor(l, runs, say);
  const { facts, given, notes, ...rest } = l, filled = fill(rest, numbers), drawn = { id, ...fill(scene, numbers) };
  delete drawn.notes;
  for (const [k, s] of filled.steps.entries()) s.metrics = (l.steps[k].metrics ?? []).map((m) => metricOf(m, scene, numbers, (t) => say(`step ${k + 1}: ${t}`)));
  if (filled.sheet.numbers) filled.sheet.numbers = filled.sheet.numbers.map(({ n, ...x }) => ({ ...x, value: Object.fromEntries(LANGS.map((g) => [g, numbers.format(n, g)])) }));
  // Which algorithms are inside stands in one file for the whole app.
  const topics = linksOf(id);
  if (topics.length) filled.sheet.topics = topics;
  const later = leadsTo(id);
  for (const kind of Object.keys(MOST_LINKS)) {
    const list = [...(l.sheet[kind] ?? [])];
    for (const [late, to] of later[kind] ?? []) if (!list.includes(to) && (!late || list.length < MOST_LINKS[kind])) list.push(to);
    if (list.length) filled.sheet[kind] = list;
  }
  return { id, ...filled, scene: drawn };
}

// Practice, blueprints, component cards and decision guides ----------------------------------

/** The folder of each kind of item, and what the names of its runs and scenes begin with:
 * practice "cache-stampede" has runs/task-cache-stampede.json. */
export const PREFIX = { practice: "task", blueprints: "blueprint", parts: "part", choose: "choose", break: "break", follow: "follow" };
export const partGroups = () => load(".", "groups");
/** Puts the finished cards wherever a file has a list of "metrics". */
function cards(raw, done, scene, numbers, say, at = "") {
  if (!raw || typeof raw !== "object" || isText(raw)) return;
  for (const [k, v] of Object.entries(raw)) {
    if (k === "metrics") done[k] = v.map((m) => metricOf(m, scene, numbers, (t) => say(`${at}: ${t}`)));
    else cards(v, done[k], scene, numbers, say, at ? `${at}.${k}` : k);
  }
}
/** One of them as the app gets it. */
export function compileItem(kind, id, say = () => {}) {
  const raw = load(kind, id), key = `${PREFIX[kind]}-${id}`, scene = existsSync(fileOf("scenes", key)) ? load("scenes", key) : null, runs = existsSync(fileOf("runs", key)) ? load("runs", key).runs : {}, numbers = numbersFor(raw, runs, say);
  const { facts, given, notes, version, ...rest } = raw, { kind: sort, ...filled } = fill(rest, numbers), out = { id, ...filled };
  cards(rest, out, scene, numbers, say);
  if (sort) out.sort = sort;
  if (scene) {
    out.scene = { id: key, ...fill(scene, numbers) };
    delete out.scene.notes;
    // The time of each leg is a sum of what the simulator measured and the roads outside.
    if (kind === "follow") for (const t of out.tours) for (const l of t.legs) for (const f of ["road", "stop"]) l[f] = Number((numbers.sum(l[f]) || 0).toPrecision(4));
    if (kind === "break") addPair(raw, out, runs, { kindName, format: (v, as, l) => FORMATS[as](v, l) }, say);
    if (kind === "blueprints") addStorms(raw, out, runs, { kindName, format: (v, as, l) => FORMATS[as](v, l) }, say);
  }
  // An estimate does its sums on the phone: it takes the facts it needs along.
  if (sort === "sum") out.consts = Object.fromEntries(Object.keys(facts ?? {}).map((n) => [n, numbers.get(n)]));
  return out;
}
/** Arch's figures by group, with our own words for them (content/systems/numbers.json). */
export function compileNumbers(say = () => {}) {
  const f = load(".", "numbers"), numbers = numbersFor({}, {}, say);
  return f.groups.map((g) => ({ title: g.title, rows: g.rows.map(({ id, unit = "", ...r }) => {
    const x = figure(id);
    if (!x) say(`numbers: Arch has no figure ${id}`);
    return { ...r, value: Object.fromEntries(LANGS.map((l) => [l, numbers.format(`num.${id}${r.as ? `|${r.as}` : ""}`, l) + unit])), source: x?.source ?? "" };
  }) }));
}
export const allFigures = () => parse(readFileSync(join(ARCH_VENDOR, "content", "numbers.toml"), "utf8")).figure;

/** "caching" is a lesson, "task-cache-stampede" a practice, "part-cache" a card, and so on. */
export function compiled(key, say = () => {}) {
  const kind = Object.keys(PREFIX).find((k) => key.startsWith(`${PREFIX[k]}-`) && existsSync(fileOf(k, key.slice(PREFIX[k].length + 1))));
  const x = kind ? compileItem(kind, key.slice(PREFIX[kind].length + 1), say) : compileLesson(key, say);
  if (x.sort !== "sum") return x;
  const e = estimate(x, () => 0.999), { scene, ask, steps } = x;
  return { ...x, ...fillAll({ scene, ask, steps }, x, e) };
}
export const allKeys = () => [...idsOf("lessons"), ...Object.keys(PREFIX).flatMap((k) => idsOf(k).map((id) => `${PREFIX[k]}-${id}`))];
/** What a sheet shows of it: one picture for every state the reader can reach, with its words. */
export function picturesOf(l, lang) {
  const cards = (m = []) => m.map((x) => ({ label: x.label[lang], value: x.value[lang], tone: x.tone }));
  const one = (state, title, body, x = {}) => ({ state, cards: cards(x.metrics), title, body: body?.[lang] ?? body ?? "", tip: x.tip?.[lang] });
  if (l.steps && l.sheet) return l.steps.flatMap((s, k) => [...(s.predict ? [one(s.ask ?? l.steps[k - 1]?.scene, `? ${s.title[lang]}`, `${s.body[lang]}\n${s.predict.options.map((o, i) => `${i === s.predict.answer ? "● " : "○ "}${o[lang]}`).join("\n")}`)] : []), one(s.scene, s.title[lang], s.predict ? s.predict.after : s.body, s)]);
  if (l.sizes) return l.sizes.flatMap((s) => [one(s.scene, `${s.at}: ${s.title[lang]}`, s.body, s), ...(s.storm ? [one(s.storm.rush.scene, `${s.at}: rush`, s.storm.rush.text, s.storm.rush), one(s.storm.dead.scene, `${s.at}: ${s.storm.kind} stops`, s.storm.dead.text, s.storm.dead)] : [])]);
  if (l.tours) return l.tours.map((t) => one(t.scene, t.name?.[lang] ?? l.title[lang], t.legs.map((g) => `${g.title[lang]}: ${g.text[lang]} (${g.road} + ${g.stop} ms)`).join("\n")));
  if (l.designs) return ["calm", "rush", "dead"].flatMap((w) => l.designs.map((d) => one(d[w].scene, `${d.name[lang]}: ${w}`, l.storm[w], d[w])));
  if (l.states) return l.states.map((s) => one(s.scene, s.t[lang], s.body, s));
  if (l.ends) return [one(l.open, l.title[lang], l.questions[l.start].q), ...Object.values(l.ends).map((e) => one(e.scene, e.title[lang], `${e.because.map((b) => `✓ ${b[lang]}`).join("\n")}\n${e.price[lang]}`))];
  if (l.sort === "sum") return [one(l.ask.scene, l.title[lang], l.ask.body), ...l.steps.filter((s) => s.scene).map((s, k) => one(s.scene, `${k + 1}`, s.t))];
  return [one(l.ask.scene, l.title[lang], l.ask.body, l.ask), ...(l.found ? [one(l.found.scene, "✓", l.found.body, l.found)] : []), ...l.options.map((o) => one(o.scene, `${o.verdict}: ${o.t?.[lang] ?? o.part}`, o.after, o))];
}

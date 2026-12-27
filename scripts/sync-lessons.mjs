// Bring the lessons, the practice and the blueprints over from KataBox Mobile (ADR 0040), and
// check that nobody edited the copy.
//
//   node scripts/sync-lessons.mjs <commit> [--repo ../katabox-mobile]   take that commit
//   node scripts/sync-lessons.mjs --check                               verify (pnpm lessons:check)
//
// The texts are written in KataBox Mobile, and a mistake in one is fixed there. Reads git
// objects, never the working folder, and never writes to that repository. Two things come out:
//
// - `vendor/katabox-mobile/`: the sources as they are there, with a `VERSION`;
// - `content/lessons/`: finished files. Mobile's own compiler puts the measured numbers in their
//   places; here every state of a scene is written out in full, and so is every design that was
//   measured, so `ka-pack lessons --check-runs` can measure it again.
//
// Mobile also has things that Arch does not ("Break it", "Follow one request", "Look inside",
// tapped words). They stay there: `lib/lessons-scope.mjs` says what comes over.
//
// What must differ on the desktop stands in `content/lessons-overrides.json`, each with its reason.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runComesOver, withoutStorms } from "./lib/lessons-scope.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const VENDOR = path.join(ROOT, "vendor", "katabox-mobile");
const OUT = path.join(ROOT, "content", "lessons");
const OVERRIDES = path.join(ROOT, "content", "lessons-overrides.json");
/** Arch has its own Guide, estimation drills and eight of the decision guides: only these come over. */
const GUIDES = ["replicas-or-shards", "polling-or-open-line", "servers-or-functions", "own-or-hosted-model"];
/** What the files are made with, kept beside them so that the copy can be read on its own. */
const TOOLS = ["scripts/lib/systems.mjs", "scripts/lib/runs.mjs", "scripts/lib/storm.mjs", "scripts/sim/src/main.rs", "src/scenes/parts.ts", "src/stage/glyphs.ts", "src/systems/numbers.ts", "src/systems/estimate.ts", "spec/systems-format.md"];

const read = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const json = (p) => JSON.parse(read(p));
const posix = (p) => p.split(path.sep).join("/");
const git = (repo, ...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "buffer", maxBuffer: 1 << 29 });
function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}
function put(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
/** One SHA-256 over a folder: every path with its content, line endings normalised. */
function treeHash(files, base) {
  const h = createHash("sha256");
  for (const rel of files.map((f) => posix(path.relative(base, f))).sort()) h.update(`${rel}\0${read(path.join(base, rel))}\0`);
  return h.digest("hex");
}
const hashes = () => ({ vendor: treeHash(walk(VENDOR).filter((f) => path.basename(f) !== "VERSION"), VENDOR), lessons: treeHash([...walk(OUT), OVERRIDES], path.dirname(OUT)) });

// Finished files ---------------------------------------------------------------------------

/** An object without the entries that say nothing. */
const slim = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== false && v !== null));
const NO_WORDS = ["both", "ask", "answer", "fail", "copy"];

/** Every state of a scene in full: who is there and how each part is doing, the wires between
 * them, and what travels. Mobile writes only what changes from one state to the next. */
function sceneOf(id, s) {
  const wide = s.wide?.parts ?? {}, bends = { ...s.wires, ...s.wide?.wires };
  const states = Object.entries(s.states).map(([name, st]) => {
    const parts = (st.show ?? Object.keys(s.parts)).map((pid) => {
      const change = st.parts?.[pid], c = typeof change === "string" ? { mood: change } : (change ?? {}), base = s.parts[pid], p = { ...base, ...c }, at = c.at ?? wide[pid] ?? base.at;
      // A name left out for want of room is still said aloud.
      return slim({ id: pid, kind: p.kind === "slot" ? undefined : p.kind, x: at[0], y: at[1], name: p.name || base.name || undefined, quiet: p.name === "", mood: p.mood === "ok" ? undefined : p.mood, people: p.people, items: p.items, glyph: p.gl, tone: p.f, size: p.size === 1 ? undefined : p.size, no_card: p.tap === false });
    });
    const here = new Set(parts.map((p) => p.id)), ends = (w) => w.split("-");
    const wires = (st.wires ?? Object.keys(s.wires).filter((w) => ends(w).every((x) => here.has(x)))).map((w) => {
      const [wid, ...more] = w.split(" "), [from, to] = ends(wid);
      return slim({ from, to, via: bends[wid]?.length ? bends[wid] : undefined, dash: more.includes("dash"), dim: more.includes("dim") });
    });
    const flows = [], trips = [];
    for (const f of st.flows ?? []) {
      if (typeof f !== "string") {
        trips.push(slim({ stops: f.trip.map((x) => slim({ at: x, stay: f.stay?.[x] })), rest: f.rest, start: f.from, one_way: f.oneway, tone: f.f }));
        continue;
      }
      const [wid, rate, ...words] = f.split(" "), [from, to] = ends(wid), what = words.find((w) => NO_WORDS.includes(w)) ?? "both";
      const rest = words.filter((w) => ![what, "back", "slow", "fast", "big"].includes(w));
      if (rest.length > 1 || !Number.isFinite(Number(rate))) throw new Error(`${id}/${name}: cannot read the flow "${f}"`);
      if (Number(rate) > 0) flows.push(slim({ from, to, rate: Number(rate), what, back: words.includes("back"), pace: words.includes("slow") ? "slow" : words.includes("fast") ? "fast" : undefined, big: words.includes("big"), tone: rest[0] }));
    }
    const queues = Object.entries(st.queues ?? {}).map(([key, n]) => {
      const [at, by] = key.split("<"), from = by ?? wires.find((w) => w.to === at)?.from;
      if (!from) throw new Error(`${id}/${name}: nothing leads to ${at}, so nobody waits there`);
      return { at, from, n };
    });
    return { id: name, parts, wires, ...(flows.length && { flows }), ...(trips.length && { trips }), ...(queues.length && { queues }), ...(st.calls?.length && { calls: st.calls.map((c) => ({ at: c.at, text: c.t, tone: c.c ?? "note" })) }) };
  });
  return { id, full: s.full ?? Math.max(1, ...states.flatMap((st) => (st.flows ?? []).map((f) => f.rate))), states };
}

/** The run a step rests on: the first one its cards or its words quote. */
function runOf(raw, runs) {
  const said = JSON.stringify([raw?.metrics ?? [], raw?.body, raw?.after, raw?.tip]);
  for (const m of said.matchAll(/["{=(*/+\s-]([A-Za-z]\w*)\.[a-z]/g)) if (runs[m[1]]) return m[1];
  return undefined;
}

async function compile(stage) {
  const lib = (f) => import(pathToFileURL(path.join(stage, "scripts", "lib", f)).href);
  const systems = await lib("systems.mjs"), runs = await lib("runs.mjs"), faults = [], left = [];
  // Topics of KataBox by the last word of their id, as Mobile names them.
  const topic = new Map([...read(path.join(ROOT, "content", "katabox-ids.toml")).split(/^\[\[problem\]\]$/m)[0].matchAll(/^id = "([^"]+)"/gm)].map((m) => [m[1].split("/").at(-1), `learn:${m[1]}`]));
  const raw = (kind, id) => systems.load(kind, id), sums = new Set(systems.idsOf("practice").filter((id) => raw("practice", id).kind === "sum"));
  const measured = (key) => (fs.existsSync(systems.fileOf("runs", key)) ? raw("runs", key) : { runs: {} });
  const guides = new Set([...GUIDES, ...fs.readdirSync(path.join(ROOT, "content", "decide")).map((f) => f.replace(/\.toml$/, ""))]);
  /** Links to what did not come over are left out, and said. */
  const links = (from, l = {}) => {
    const keep = (kind, ok) => (l[kind] ?? []).filter((x) => ok(x) || (left.push(`${from}: ${kind} ${x}`), false));
    return { parts: l.parts ?? [], lessons: l.lessons ?? [], practice: keep("practice", (x) => !sums.has(x)), blueprints: l.blueprints ?? [], guides: keep("guides", (x) => guides.has(x)), topics: keep("topics", (x) => topic.has(x)).map((x) => topic.get(x)) };
  };
  const files = {}, say = (id) => (m) => faults.push(`${id}: ${m}`);
  const moduleOf = Object.fromEntries(raw(".", "modules").flatMap((m) => m.lessons.map((l) => [l, m.id])));

  for (const id of systems.idsOf("lessons")) {
    const src = raw("lessons", id), l = systems.compileLesson(id, say(id)), r = measured(id).runs, s = l.sheet;
    files[`lessons/${id}`] = slim({
      id, module: moduleOf[id], title: l.title, line: l.line, chip: l.chip, minutes: l.minutes,
      steps: l.steps.map((x, k) => slim({ id: x.id, scene: x.scene, title: x.title, short: x.short, body: x.body, tip: x.tip, metrics: x.metrics, ask: x.ask, predict: x.predict, run: runOf(src.steps[k], r) })),
      quiz: l.quiz.map((q) => ({ q: q.q, options: q.o, answer: q.a, why: q.why })),
      sheet: slim({ scene: s.scene, idea: s.idea, idea_step: s.ideaStep, numbers: (s.numbers ?? []).map((n) => ({ label: n.t, value: n.value, step: n.step })), good_title: s.goodTitle, good: s.good, bad_title: s.badTitle, bad: s.bad, watch: s.watch ?? [] }),
      links: links(id, s), scene: sceneOf(id, l.scene),
    });
  }
  for (const id of systems.idsOf("practice").filter((x) => !sums.has(x))) {
    const src = raw("practice", id), t = systems.compileItem("practice", id, say(id)), r = measured(`task-${id}`).runs;
    const at = (x, was) => slim({ scene: x.scene, body: x.body, metrics: x.metrics ?? [], run: runOf(was, r) });
    files[`tasks/${id}`] = slim({
      id, kind: src.kind, module: t.module, title: t.title, line: t.line,
      ask: t.ask && at(t.ask, src.ask), part: t.part, wrong: t.wrong, found: t.found && at(t.found, src.found),
      options: t.options?.map((o, k) => slim({ text: o.t, part: o.part, scene: o.scene, verdict: o.verdict === "fits" ? "fixed" : o.verdict, metrics: o.metrics ?? [], after: o.after, run: runOf(src.options[k], r) })),
      questions: t.questions?.map((q) => ({ lesson: q.lesson, q: q.q, options: q.o, answer: q.a, why: q.why })),
      links: links(id, t.links), scene: t.scene && sceneOf(`task-${id}`, t.scene),
    });
  }
  for (const id of systems.idsOf("blueprints")) {
    const src = raw("blueprints", id), b = systems.compileItem("blueprints", id, say(id)), r = measured(`blueprint-${id}`).runs;
    files[`blueprints/${id}`] = {
      id, title: b.title, line: b.line,
      sizes: b.sizes.map((z, k) => slim({ at: z.at, scene: z.scene, title: z.title, body: z.body, tip: z.tip, metrics: z.metrics, run: r[`s${k + 1}`] ? `s${k + 1}` : runOf(src.sizes[k], r) })),
      links: links(id, b.links), scene: sceneOf(`blueprint-${id}`, withoutStorms(b.scene, b.sizes)),
    };
  }
  files.modules = raw(".", "modules").map((m) => ({ id: m.id, title: m.title, line: m.line, lessons: m.lessons }));
  // Every run, also those of the cards and guides that stay behind: they prove the simulator.
  for (const key of systems.idsOf("runs").filter((k) => runComesOver(k))) {
    const f = raw("runs", key), all = runs.shared(f);
    files[`runs/${key}`] = Object.entries(all).filter(([name]) => runComesOver(key, name)).map(([name, r]) => {
      const { design, ...job } = runs.jobOf(key, name, r);
      return slim({ id: name, design, ...job, window: r.window, result: r.result });
    });
  }
  if (faults.length) throw new Error(`Mobile's compiler found faults:\n${faults.join("\n")}`);
  return { files, left };
}

function override(files) {
  const { items } = json(OVERRIDES);
  for (const { file, at, from, to, why } of items) {
    const keys = at.split("."), last = keys.pop(), holder = keys.reduce((o, k) => o?.[k], files[file]);
    if (!why) throw new Error(`the override of ${file} ${at} has no reason`);
    if (typeof holder?.[last] !== "string" || !holder[last].includes(from)) throw new Error(`${file} ${at} no longer says "${from}": look at the override again`);
    holder[last] = holder[last].replace(from, to);
  }
  return items.length;
}

/** Lists of plain things in one line each, so that a change can be read. */
const text = (x, deep) => (Array.isArray(x) && deep ? `[\n${x.map((y) => `  ${JSON.stringify(y)}`).join(",\n")}\n]\n` : `{\n${Object.entries(x).map(([k, v]) => (Array.isArray(v) && v.length && typeof v[0] === "object" ? `  ${JSON.stringify(k)}: [\n${v.map((y) => `    ${JSON.stringify(y)}`).join(",\n")}\n  ]` : k === "scene" ? `  "scene": {"id":${JSON.stringify(v.id)},"full":${v.full},"states":[\n${v.states.map((y) => `    ${JSON.stringify(y)}`).join(",\n")}\n  ]}` : `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`)).join(",\n")}\n}\n`);

async function sync(commitish, repo) {
  const commit = git(repo, "rev-parse", "--verify", `${commitish}^{commit}`).toString().trim(), date = git(repo, "show", "-s", "--format=%cI", commit).toString().trim();
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), "katabox-lessons-")), modules = path.join(stage, "node_modules");
  try {
    execFileSync("tar", ["-xf", "-"], { cwd: stage, input: git(repo, "archive", "--format=tar", commit, "content/systems", "content/algorithms", "scripts", "src", "spec", "vendor/katabox-arch", "package.json"), maxBuffer: 1 << 29 });
    // It looks for its own repository when it loads; an empty one will do.
    git(stage, "init", "-q");
    // The compiler reads TOML with a package that Mobile has installed.
    fs.symlinkSync(path.join(repo, "node_modules"), modules, "junction");
    const { files, left } = await compile(stage), changed = override(files);
    fs.rmSync(VENDOR, { recursive: true, force: true });
    fs.rmSync(OUT, { recursive: true, force: true });
    const systems = path.join(stage, "content", "systems"), sums = (f) => json(f).kind === "sum";
    const wanted = (rel, f) => (rel.startsWith("runs/") && runComesOver(path.basename(rel, ".json"))) || /^(lessons|blueprints)\/|^(modules\.json|LICENSE\.md)$/.test(rel) || (rel.startsWith("practice/") && !sums(f)) || (rel.startsWith("choose/") && GUIDES.includes(path.basename(rel, ".json")))
      || (rel.startsWith("scenes/") && (!/^scenes\/(part|choose|break|follow)-/.test(rel) || GUIDES.some((g) => rel === `scenes/choose-${g}.json`)));
    for (const f of walk(systems)) {
      const rel = posix(path.relative(systems, f));
      if (wanted(rel, f)) put(path.join(VENDOR, "content", "systems", rel), read(f));
    }
    for (const f of TOOLS) put(path.join(VENDOR, f), read(path.join(stage, f)));
    for (const [name, x] of Object.entries(files)) put(path.join(OUT, `${name}.json`), text(x, true));
    put(path.join(OUT, "LICENSE.md"), read(path.join(systems, "LICENSE.md")).replace("The content of Systems (this folder)", "The content of this folder"));
    const h = hashes();
    put(path.join(VENDOR, "VERSION"), `# Written by scripts/sync-lessons.mjs: do not edit this folder or content/lessons by hand.\n# A mistake in a text is fixed in KataBox Mobile, then the new commit is taken over.\ncommit: ${commit}\ndate: ${date}\nsha256: ${h.vendor}\nlessons-sha256: ${h.lessons}\n`);
    const count = (k) => Object.keys(files).filter((f) => f.startsWith(`${k}/`)).length;
    console.log(`lessons <- ${commit.slice(0, 7)} (${date}): ${count("lessons")} lessons, ${count("tasks")} tasks, ${count("blueprints")} blueprints, ${Object.entries(files).filter(([f]) => f.startsWith("runs/")).reduce((n, [, r]) => n + r.length, 0)} runs, ${changed} overrides`);
    if (left.length) console.log(`links left out:\n  ${left.join("\n  ")}`);
  } finally {
    // The junction goes first, so that nothing behind it is ever touched.
    if (fs.existsSync(modules)) fs.unlinkSync(modules);
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

function check() {
  const v = read(path.join(VENDOR, "VERSION")), want = { vendor: /^sha256: ([0-9a-f]{64})$/m.exec(v)?.[1], lessons: /^lessons-sha256: ([0-9a-f]{64})$/m.exec(v)?.[1] }, now = hashes();
  if (want.vendor !== now.vendor) fail("vendor/katabox-mobile was edited by hand");
  if (want.lessons !== now.lessons) fail("content/lessons or its overrides were edited by hand");
  console.log(`lessons ok: ${/^commit: (.{7})/m.exec(v)[1]} (${walk(OUT).length} files)`);
}
function fail(what) {
  console.error(`${what}: fix the text in KataBox Mobile, or write an override, then run scripts/sync-lessons.mjs <commit>`);
  process.exit(1);
}

const args = process.argv.slice(2), repoAt = args.indexOf("--repo"), repo = path.resolve(ROOT, repoAt >= 0 ? args[repoAt + 1] : "../katabox-mobile");
if (args.includes("--check")) check();
else if (args[0] && !args[0].startsWith("--")) await sync(args[0], repo);
else {
  console.error("usage: node scripts/sync-lessons.mjs <commit> [--repo DIR] | --check");
  process.exit(2);
}

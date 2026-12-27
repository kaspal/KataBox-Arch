// Runs of Arch's simulator, as content/systems/runs/<id>.json describes them (see
// spec/systems-format.md): a design and its traffic go in, a short list of numbers comes out.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "smol-toml";
import { ARCH_VENDOR } from "./arch.mjs";

const content = join(ARCH_VENDOR, "content");
const json = (p) => JSON.parse(readFileSync(p, "utf8"));
const plain = (x) => JSON.parse(JSON.stringify(x));

/** "app:go instances=4" as a part of a design. */
function part(id, text, k) {
  const [head, ...props] = text.trim().split(/\s+/), [kind, flavour] = head.split(":");
  return { id, kind, flavour, label: "", position: { x: (k % 4) * 260, y: Math.floor(k / 4) * 170 }, props: Object.fromEntries(props.map((p) => p.split("=")).map(([n, v]) => [n, value(v)])), group_id: null };
}
const value = (v) => (v === "true" ? true : v === "false" ? false : v !== "" && !Number.isNaN(Number(v)) ? Number(v) : v);
/** "app>db:query" as a connection. */
function wire(text, k) {
  const [, from, to, protocol] = /^([\w-]+)>([\w-]+):(\w+)$/.exec(text.trim()) ?? [];
  if (!from) throw new Error(`cannot read the wire "${text}"`);
  return { id: `e${k}`, from, to, protocol };
}

/** The whole design: a file of Arch or one written here, with the changes on top. */
export function designOf(run) {
  let d;
  if (typeof run.design === "string") {
    const p = join(content, `${run.design}.kbarch`);
    if (!existsSync(p)) throw new Error(`Arch has no design ${run.design}`);
    d = json(p);
  } else {
    d = { schema_version: 4, id: "run", name: "run", problem_id: null, nodes: Object.entries(run.design.parts).map(([id, t], k) => part(id, t, k)), edges: (run.design.wires ?? []).map(wire), groups: (run.design.groups ?? []).map((g) => ({ ...g })), notes: [], viewport: { x: 0, y: 0, zoom: 1 } };
    for (const g of d.groups) for (const id of g.parts ?? []) d.nodes.find((n) => n.id === id).group_id = g.id;
    for (const g of d.groups) delete g.parts;
  }
  for (const [id, props] of Object.entries(run.change ?? {})) {
    if (props === null) {
      d.nodes = d.nodes.filter((n) => n.id !== id);
      d.edges = d.edges.filter((e) => e.from !== id && e.to !== id);
      continue;
    }
    const n = d.nodes.find((x) => x.id === id);
    if (typeof props === "string") {
      const p = part(id, props, d.nodes.length);
      if (n) Object.assign(n, { kind: p.kind, flavour: p.flavour, props: p.props });
      else d.nodes.push(p);
    } else if (!n) throw new Error(`the design has no part ${id}`);
    else for (const [k, v] of Object.entries(props)) v === null ? delete n.props[k] : (n.props[k] = v);
  }
  for (const w of run.unwire ?? []) d.edges = d.edges.filter((e) => `${e.from}>${e.to}` !== w);
  for (const [k, w] of (run.wire ?? []).entries()) d.edges.push({ ...wire(w, k), id: `x${k}` });
  return d;
}

/** The numbers Arch uses for one of its own cases. */
function caseOf(name) {
  const file = ["sample.toml", "outage.toml", "flaw.toml", "problem.toml"].map((f) => join(content, name, f)).find(existsSync);
  if (!file) throw new Error(`Arch has no case ${name}`);
  const t = parse(readFileSync(file, "utf8")), c = plain(t.scenario ?? t), kind = name.split("/")[0];
  return { ...c, seed: kind === "problems" ? t.id : `${{ outages: "outage", flaws: "flaw", samples: "sample" }[kind]}--${t.id}` };
}

const TEST = ["traffic", "chaos", "type_multipliers", "key_skew_override", "cold_caches"];
/** Traffic that several runs of a file share: "traffic": "shop", or { "use": "shop", … } with changes. */
export const shared = (f) => Object.fromEntries(Object.entries(f.runs).map(([n, r]) => {
  const t = r.traffic, use = typeof t === "string" ? t : t?.use, base = use && f.traffic?.[use];
  if (!base) return [n, r];
  const { use: _, ...more } = typeof t === "string" ? {} : t;
  return [n, { ...r, traffic: { ...base, ...more } }];
}));
const CASE = ["request_types", "externals", "model_limits", "connections", "replication_loss", "stale_after_s"];
/** One job for the simulator. `traffic` is a preset, "<case>#<test>", or a scenario of ours. */
export function jobOf(id, name, run) {
  const design = designOf(run), t = run.traffic ?? "normal";
  const limit = { ...(run.limit ? { limit: run.limit } : {}), ...(run.hops ? { hops: true } : {}) };
  if (typeof t === "string" && !t.includes("#")) return { design, preset: t, ...limit };
  let scenario, key, cap = run.sample_cap;
  if (typeof t === "string") {
    const [from, test] = t.split("#"), c = caseOf(from), x = c.tests.find((y) => y.id === test);
    if (!x) throw new Error(`${from} has no test ${test}`);
    scenario = { peak_rps: c.nfr.peak_rps, duration_s: x.duration_s ?? 60 };
    for (const k of CASE) if (c[k] !== undefined) scenario[k] = c[k];
    for (const k of TEST) if (x[k] !== undefined) scenario[k] = x[k];
    key = `${c.seed}/${x.id}`;
    cap ??= (x.pass?.stale_rate ?? c.pass?.stale_rate) !== undefined ? 0 : c.sample_cap;
  } else {
    scenario = t;
    key = `mobile/${id}`;
  }
  if (run.scenario) scenario = { ...scenario, ...run.scenario };
  return { design, scenario, key, ...(cap === undefined ? {} : { sample_cap: cap }), ...limit };
}

const round = (v) => (v === 0 || !Number.isFinite(v) ? 0 : Number(v.toPrecision(4)));
const waits = (p) => (p ? { p50: round(p.p50_ms), p95: round(p.p95_ms), p99: round(p.p99_ms) } : undefined);
/** What the content may quote of a run. `window` looks at some seconds only. */
export function numbersOf(r, window) {
  if (r.limit_rps !== undefined) return { limit_rps: round(r.limit_rps), times: round(r.multiplier), beyond: r.beyond_ceiling, first: r.first_failure?.node ?? null };
  const out = { ...waits(r.latency), errors: round(r.error_rate), rps: round(r.throughput_rps), cost: round(r.cost_month) };
  for (const k of ["lost", "dead_lettered", "retried", "stale_rate", "shed", "conflicts", "conn_drops", "connected_min", "rate_limited", "late_rate", "duplicates", "tasks_retried", "residency_violations"]) if (r[k]) out[k] = round(r[k]);
  const c = waits(r.completion), f = waits(r.ttft);
  if (c) out.done = c;
  if (f) out.first_token = f;
  if (r.jobs?.length) out.jobs = r.jobs.map((j) => (j.completion_s === null ? null : round(j.completion_s)));
  if (r.per_type.length > 1) out.types = Object.fromEntries(r.per_type.map((t) => [t.id, { p50: round(t.latency.p50_ms), p95: round(t.latency.p95_ms), p99: round(t.latency.p99_ms), errors: round(t.requests ? t.errors / t.requests : 0), requests: round(t.requests) }]));
  out.parts = Object.fromEntries(r.nodes.map((n) => [n.id, { busy: round(n.utilisation), queue: round(n.max_queue), drops: round(n.drops), rps: round(n.served / r.duration_s), cost: round(n.cost_month) }]));
  // How long a request was on each wire and at the part behind it, on average, and which way the first one went.
  if (r.hops) {
    const many = new Set(r.hops.stats.map((h) => h.type)).size > 1, key = (h) => `${many ? `${h.type}_` : ""}${h.from ?? "in"}_${h.to}`;
    out.hops = Object.fromEntries(r.hops.stats.map((h) => [key(h), { net: round(h.net_ms), at: round(h.at_ms), sent: round(h.sent) }]));
    out.paths = Object.fromEntries(Object.entries(r.hops.paths).map(([t, p]) => [t, p.map(([a, b, late]) => `${a ?? "in"}>${b}${late ? " later" : ""}`)]));
  }
  if (window) {
    const [a, b] = window, s = r.series.filter((x) => x.t >= a && x.t < b), sum = (k) => s.reduce((v, x) => v + x[k], 0), mean = (l) => (l.length ? l.reduce((v, x) => v + x, 0) / l.length : 0);
    out.window = { errors: round(sum("errors") / Math.max(1, sum("ok") + sum("errors"))), p95: round(Math.max(...s.map((x) => x.p95_ms))), rps: round(sum("requests") / (b - a)) };
    out.window.parts = Object.fromEntries(r.nodes.map((n) => [n.id, { busy: round(mean(n.util_series.slice(a, b))), queue: round(Math.max(0, ...n.queue_series.slice(a, b))), drops: round(n.drop_series.slice(a, b).reduce((v, x) => v + x, 0)) }]));
  }
  return out;
}

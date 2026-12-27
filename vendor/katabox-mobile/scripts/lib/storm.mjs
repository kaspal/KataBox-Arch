// Break it: the storms of a design, drawn and told from their runs. A blueprint's file holds the
// sentences and names the part that stops; everything else follows from the numbers here.
// Runs: rush1..5 (four times the traffic for a quarter of the time) and dead1..5 (the part stops
// after a third of it), beside s1..5, the ordinary minute.
const T = (en, es) => ({ en, es });
const linked = (scene, st) => st.wires ?? Object.keys(scene.wires).filter((w) => w.split("-").every((p) => !st.show || st.show.includes(p)));
const idOf = (w) => w.split(" ")[0];
const amount = (n) => String(Number(n.toPrecision(3)));
const change = (st, id, more) => { const was = st.parts?.[id]; st.parts = { ...st.parts, [id]: { ...(typeof was === "string" ? { mood: was } : was), ...more } }; };
const TIMES = T("×4", "×4");

/** The share of requests that fail while it lasts, from the errors of the whole run. */
const during = (errors, part, all) => Math.min(1, (errors * all) / part);

/** The share that fails on the line of a client: of its own kind of request, where the file names it. */
const failing = (r, fails, id, part, all) => (fails[id] === "none" ? 0 : during(r.types?.[fails[id] ?? fails[id.split("-")[0]]]?.errors ?? r.errors, part, all));

/** Four times the people: more of everything, red where it does not fit, and what waits. */
export function rushOf(scene, state, run, { map = {}, clients, hush = [], steady = [], most, full = T("turning away", "rechaza gente"), fails = {}, crowd: called }, format) {
  const st = structuredClone(scene.states[state]), shown = st.show ?? Object.keys(scene.parts), r = run.result, calls = [];
  st.wires = [...linked(scene, st)];
  const crowd = clients ?? shown.filter((p) => scene.parts[p].kind === "client" && st.wires.some((w) => idOf(w).startsWith(`${p}-`)));
  for (const id of crowd) { const was = st.parts?.[id], n = (typeof was === "object" && was.people) || 3; change(st, id, { people: Math.min(9, n * 3), ...(called && id === crowd[0] ? { name: called } : {}) }); }
  calls.push({ at: crowd[0], t: TIMES, c: "warn" });
  const flows = [], refused = 1 - during(r.errors, 60, 105);
  for (const f of st.flows ?? []) {
    if (typeof f !== "string") { flows.push(f); continue; }
    const [id, n, ...words] = f.split(" "), more = Number(n) * (steady.includes(id) ? 1 : 4), first = crowd.some((c) => id.startsWith(`${c}-`)) && !words.length, fail = first ? failing(r, fails, id, 60, 105) : 0;
    flows.push([id, amount(first ? more * (1 - fail) : words.length ? more : more * refused), ...words].join(" "));
    if (first && fail > 0.005) flows.push(`${id} ${amount(more * fail)} fail`);
  }
  st.flows = flows;
  const told = new Set(), trouble = [];
  for (const [sim, p] of Object.entries(r.window.parts)) {
    const id = map[sim] ?? sim;
    if (!shown.includes(id) || scene.parts[id].kind === "client") continue;
    const store = ["queue", "stream"].includes(scene.parts[id].kind);
    if (p.drops > 0) trouble.push([3 + p.drops / 1e9, id, full]);
    else if (store && p.queue > 200) trouble.push([2, id, T(`${format(p.queue, "n", "en")} wait`, `esperan ${format(p.queue, "n", "es")}`)]);
    else if (p.busy >= 0.85) trouble.push([1 + p.busy / 2, id, T(`${format(p.busy, "load", "en")} busy`, `al ${format(p.busy, "load", "es")}`)]);
  }
  // A full design has room for two callouts: the crowd, and where it hurts most.
  for (const [, id, t] of trouble.sort((a, b) => b[0] - a[0])) {
    const store = ["queue", "stream"].includes(scene.parts[id].kind);
    change(st, id, store ? { items: 8 } : { mood: "hot" });
    if (calls.length > (most ?? (shown.length > 7 ? 1 : 2)) || told.has(t.en)) continue;
    // One line of people is enough to say it, and a full design has no room for it.
    if (!store && shown.length <= 7 && st.wires.some((w) => idOf(w).endsWith(`-${id}`))) { const own = crowd.find((c) => st.wires.some((w) => idOf(w) === `${c}-${id}`)); st.queues = { ...st.queues, [own ? `${id}<${own}` : id]: 7 }; }
    calls.push({ at: id, t, c: "bad" });
    told.add(t.en);
  }
  st.calls = calls;
  for (const id of hush) change(st, id, { name: "" });
  return st;
}

/** The part is gone. Where a copy stands behind it, the copy goes on; where not, requests end there. */
export function deadOf(scene, state, run, { part, map = {}, ways = {}, hush = [], fails = {}, idle = [] }) {
  const st = structuredClone(scene.states[state]), shown = st.show ?? Object.keys(scene.parts), r = run.result, wires = linked(scene, st);
  const busy = (id) => Object.entries(r.parts).some(([sim, p]) => (map[sim] ?? sim) === id && p.rps > 0);
  const copy = wires.map(idOf).filter((w) => w.startsWith(`${part}-`)).map((w) => w.split("-")[1]).find((id) => scene.parts[id].kind === scene.parts[part].kind && busy(id));
  change(st, part, { mood: "down" });
  const extra = [];
  st.wires = wires.map((w) => (idOf(w).split("-").includes(part) ? `${idOf(w)} dash` : w));
  st.flows = (st.flows ?? []).flatMap((f) => {
    if (typeof f !== "string") return f.trip.includes(part) ? [] : [f];
    const [id, n, ...words] = f.split(" "), [a, b] = id.split("-");
    if (a === part || idle.includes(id)) return [];
    if (b === part) {
      if (!copy) return [`${id} ${n} fail`];
      const to = `${a}-${copy}`;
      if (!extra.includes(to)) extra.push(to);
      scene.wires[to] ??= ways[to] ?? around(scene, st, id, a, copy);
      return [`${id} ${amount(Number(n) * 0.2)} fail`, [to, n, ...words].join(" ")];
    }
    const fail = failing(r, fails, id, 40, 60), first = scene.parts[a].kind === "client" && !words.length && fail > 0.02;
    return first ? [...(fail < 0.98 ? [`${id} ${amount(Number(n) * (1 - fail))}`] : []), `${id} ${amount(Number(n) * fail)} fail`] : [f];
  });
  st.wires.push(...extra);
  st.calls = [{ at: part, t: T("down", "no responde"), c: "bad" }, ...(copy ? [{ at: copy, t: T("goes on", "sigue"), c: "ok" }] : [])];
  for (const id of hush) change(st, id, { name: "" });
  return st;
}
/** The way to the copy: like the way to the part it stands in for, and on to the copy. */
function around(scene, st, id, a, copy) {
  const at = (p) => (typeof st.parts?.[p] === "object" && st.parts[p].at) || scene.parts[p].at, via = scene.wires[id] ?? [], [x, y] = via.at(-1) ?? at(a), [cx, cy] = at(copy);
  if (x === cx || y === cy) return via.length ? via.slice(0, -1).concat([[x, y]]) : [];
  return [...(via.length ? via.slice(0, -1) : []), [x, cy]];
}

const tone = (v, warn, bad) => (v >= bad ? "bad" : v >= warn ? "warn" : "ok");
/** Errors, the slowest 5% and the busiest part, all from one run. */
export function cardsOf(scene, state, run, calm, { map = {}, wait, waitLabel, watch, nameOf }, format, dead) {
  const LANGS = ["en", "es"], both = (v, as) => Object.fromEntries(LANGS.map((l) => [l, format(v, as, l)])), r = run.result, p95 = (x) => (wait ? x.result.types?.[wait]?.p95 : undefined) ?? x.result.p95;
  const parts = (r.window ?? r).parts, [top] = Object.entries(parts).map(([sim, p]) => [map[sim] ?? sim, p.busy]).filter(([id]) => scene.parts[id] && scene.parts[id].kind !== "client").sort((a, b) => b[1] - a[1]);
  const third = watch ? [watch, Math.max(0, ...Object.entries(parts).filter(([sim]) => (map[sim] ?? sim) === watch).map(([, p]) => p.busy))] : top;
  return [
    { label: T("Errors", "Errores"), value: both(r.errors, "pct"), tone: tone(r.errors, 0.001, 0.05) },
    { label: waitLabel ?? T("Slowest 5%", "5% más lento"), value: both(p95(run), "ms"), tone: tone(p95(run) / p95(calm), 1.5, 3) },
    dead ? { label: nameOf(state, dead), value: T("down", "no responde"), tone: "bad" } : { label: nameOf(state, third[0]), value: third[1] < 0.01 ? T("<1%", "<1%") : both(third[1], "load"), tone: tone(third[1], 0.7, 0.9) },
  ];
}

/** Two designs in the same storm (content/systems/break): their pictures and cards in every weather. */
export function addPair(raw, out, runs, { kindName, format }, say) {
  const { scene } = out, { part, stops, note, clients, hush, full, calm, rush, dead } = raw.storm;
  for (const st of Object.values(scene.states)) st.wires = [...linked(scene, st)];
  const nameOf = (state, id) => { const p = scene.states[state].parts?.[id], n = (typeof p === "object" ? p.name : undefined) || scene.parts[id].name; return n || kindName(scene.parts[id].kind); };
  out.designs = raw.designs.map((d, k) => {
    const [quiet, busy, gone] = ["calm", "rush", "dead"].map((w) => runs[`${"ab"[k]}_${w}`]), o = { ...d, part, nameOf, most: 1, ...(full ? { full } : {}), clients, hush };
    if (!quiet || !busy || !gone) { say(`design ${k + 1}: no runs of the storm`); return d; }
    if (!(d.scene in scene.states)) { say(`design ${k + 1}: no state ${d.scene}`); return d; }
    const names = { rush: d.states?.rush ?? `${d.scene}!rush`, dead: d.states?.dead ?? `${d.scene}!dead` };
    if (!d.states?.rush) scene.states[names.rush] = rushOf(scene, d.scene, busy, o, format);
    if (!d.states?.dead) scene.states[names.dead] = deadOf(scene, d.scene, gone, o);
    const stopped = scene.states[names.dead].parts?.[part]?.mood === "down" && !d.states?.dead;
    return { name: out.designs[k].name, calm: { scene: d.scene, metrics: cardsOf(scene, d.scene, quiet, quiet, o, format) }, rush: { scene: names.rush, metrics: cardsOf(scene, d.scene, busy, quiet, o, format) }, dead: { scene: names.dead, metrics: cardsOf(scene, d.scene, gone, quiet, o, format, stopped && part === d.watch ? part : undefined) } };
  });
  const said = out.storm;
  out.storm = { kind: scene.parts[part].kind, ...(stops ? { stops: said.stops } : {}), ...(note ? { note: said.note } : {}), span: runs.a_rush.traffic.chaos[0].traffic.at * 3, calm: said.calm, rush: said.rush, dead: said.dead };
}
/** Adds the storms to a compiled blueprint: two states of the scene and three texts with cards a size. */
export function addStorms(raw, out, runs, { kindName, format }, say) {
  const { scene } = out, common = raw.storm ?? {};
  for (const st of Object.values(scene.states)) st.wires = [...linked(scene, st)];
  const nameOf = (state, id) => { const p = scene.states[state].parts?.[id], n = (typeof p === "object" ? p.name : undefined) || scene.parts[id].name; return n || kindName(scene.parts[id].kind); };
  delete out.storm;
  for (const [k, s] of raw.sizes.entries()) {
    const own = s.storm, to = out.sizes[k];
    if (!own) continue;
    const [calm, rush, dead] = ["s", "rush", "dead"].map((n) => runs[`${n}${k + 1}`]), o = { ...common, ...own, nameOf };
    if (!rush || !dead) { say(`size ${k + 1}: no runs of the storm`); continue; }
    if (!(s.scene in scene.states)) continue;
    const kill = dead.traffic.chaos[0].kill.id;
    if ((o.map?.[kill] ?? kill) !== o.part) say(`size ${k + 1}: ${kill} stops in the run and ${o.part} in the picture`);
    const names = { rush: `${s.scene}!rush`, dead: `${s.scene}!dead` };
    scene.states[names.rush] ??= rushOf(scene, s.scene, rush, o, format);
    scene.states[names.dead] ??= deadOf(scene, s.scene, dead, o);
    to.storm = {
      ...(o.stops ? { stops: o.stops } : {}), kind: scene.parts[o.part].kind, span: rush.traffic.duration_s,
      calm: { text: to.storm.calm, metrics: cardsOf(scene, s.scene, calm, calm, o, format) },
      rush: { scene: names.rush, text: to.storm.rush, metrics: cardsOf(scene, s.scene, rush, calm, o, format) },
      dead: { scene: names.dead, text: to.storm.dead, metrics: cardsOf(scene, s.scene, dead, calm, o, format, o.part) },
    };
  }
}

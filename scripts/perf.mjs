// Speed of the editor under full traffic, measured in the running app over DevTools.
//   1. VITE_PERF=1 pnpm build, served on port 1420 (`vite preview --port 1420`)
//   2. the app started with WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9377
//   3. node scripts/perf.mjs [--out file.json]
// It opens the largest shipped design with 30 synthetic frames a second, and for each of: rest,
// pan, drag a card, zoom, says how long the main thread worked per frame (scripts,
// style, layout and paint) and how far apart frames were. Then it opens the
// editor five times and types into the library's search there.
import fs from "node:fs";

const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const port = arg("--port", "9377"), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page" && t.url.startsWith("http://localhost:1420/"));
// Another program may have the port: never drive a window that does not show this build.
if (!page) throw new Error(`no page of http://localhost:1420 on port ${port}`);
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = no)));
let id = 0;
const waiting = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id) waiting.get(d.id)?.(d), waiting.delete(d.id);
};
const send = (method, params = {}) => new Promise((ok) => (waiting.set(++id, ok), ws.send(JSON.stringify({ id, method, params }))));
const ev = async (js) => {
  const r = (await send("Runtime.evaluate", { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true })).result;
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const mouse = (type, x, y, o = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 0, clickCount: 1, deltaX: 0, deltaY: 0, ...o });
const at = (list, q) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))] ?? 0;
const round = (x) => Math.round(x * 10) / 10;
const read = async () => {
  const r = await ev("return { gap: window.perf.gap, work: window.perf.work }");
  return { frames: r.gap.length, work50: round(at(r.work, 0.5)), work95: round(at(r.work, 0.95)), gap50: round(at(r.gap, 0.5)), gap95: round(at(r.gap, 0.95)) };
};
const out = {};
for (const [w, h] of [[1600, 970], [3440, 1440]]) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await ev(`location.hash = "#/dev/perf?design=largest"; setTimeout(() => location.reload(), 50)`);
  await sleep(6000);
  const size = (out[`${w}x${h}`] = {}), cx = w * 0.55;
  const run = async (name, act) => {
    await ev("window.perf.reset()");
    await act();
    size[name] = await read();
  };
  await run("rest", () => sleep(3000));
  // Empty canvas: a spot in the upper half with nothing under the pointer.
  const [px, py] = await ev(`for (let y = 160; y < innerHeight / 2; y += 20) for (let x = innerWidth / 2; x < innerWidth - 300; x += 40) if ([[0, 0], [30, 0], [0, 30], [-30, 0], [0, -30]].every(([a, b]) => document.elementFromPoint(x + a, y + b)?.classList.contains("react-flow__pane"))) return [x, y]; return [innerWidth * 0.55, innerHeight * 0.2]`);
  await run("pan", async () => {
    await mouse("mousePressed", px, py, { buttons: 1 });
    for (let i = 0; i < 160; i++) {
      await mouse("mouseMoved", px + Math.sin(i / 12) * 160, py + Math.cos(i / 12) * 60, { buttons: 1 });
      await sleep(8);
    }
    await mouse("mouseReleased", px, py);
  });
  const card = await ev(`const e=[...document.querySelectorAll('.react-flow__node-component')].map((n)=>n.getBoundingClientRect()).filter((r)=>r.x>300&&r.y>200&&r.x<innerWidth-400&&r.y<innerHeight-200)[3]; return [e.x+e.width/2,e.y+e.height/2]`);
  await run("drag", async () => {
    await mouse("mousePressed", ...card, { buttons: 1 });
    for (let i = 0; i < 160; i++) {
      await mouse("mouseMoved", card[0] + Math.sin(i / 12) * 90, card[1] + Math.cos(i / 12) * 50, { buttons: 1 });
      await sleep(8);
    }
    await mouse("mouseReleased", card[0], card[1] + 40);
  });
  await run("zoom", async () => {
    for (let i = 0; i < 80; i++) {
      await mouse("mouseWheel", cx, h / 2, { deltaY: i % 40 < 20 ? -40 : 40, button: "none" });
      await sleep(16);
    }
  });
}
await send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 970, deviceScaleFactor: 1, mobile: false });
// Both versions in the same view: 2D.
await ev(`location.hash = "#/problems/${arg("--problem", "url-shortener")}"`);
await sleep(2500);
await ev(`document.querySelector("[data-testid=view-toggle] button:last-child")?.click()`);
await sleep(1200);
// Opening the editor: from the click to the first frame with every card in place.
const opens = [];
for (let i = 0; i < 6; i++) {
  await ev(`location.hash = "#/settings"`);
  await sleep(900);
  opens.push(await ev(`const t0 = performance.now(); location.hash = "#/problems/${arg("--problem", "url-shortener")}"; for (;;) { await new Promise((r) => requestAnimationFrame(r)); if (document.querySelector(".react-flow__pane") || performance.now() - t0 > 8000) { await new Promise((r) => requestAnimationFrame(r)); return performance.now() - t0; } }`));
}
// The first time also loads code.
out.openFirstMs = round(opens[0]);
out.openMs = round(at(opens.slice(1), 0.5));
// Typing: the same clock as the page above, put into the editor from here.
await ev(`const log = (window.perf = { gap: [], work: [], reset() { log.gap.length = log.work.length = 0; } }), after = new MessageChannel(); let last = 0, start = 0;
after.port1.onmessage = () => log.work.push(performance.now() - start);
const tick = (t) => { requestAnimationFrame(tick); start = performance.now(); if (last) log.gap.push(t - last); last = t; after.port2.postMessage(0); }; requestAnimationFrame(tick);
document.querySelector("[data-testid=library-open]")?.click(); await new Promise((r) => setTimeout(r, 600));
document.querySelector("[data-testid=library-search]").focus();`);
await sleep(500);
await ev("window.perf.reset()");
for (const ch of "load balancer cache queue database worker") {
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: ch, text: ch });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: ch });
  await sleep(50);
}
out.type = await read();
await send("Emulation.clearDeviceMetricsOverride");
console.log(JSON.stringify(out, null, 1));
if (arg("--out")) fs.writeFileSync(arg("--out"), JSON.stringify(out, null, 1));
ws.close();

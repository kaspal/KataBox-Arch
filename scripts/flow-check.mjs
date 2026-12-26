// The layout check of the living diagram over every shipped design (`pnpm flow:check`): no name
// cut, covered or on another; no part hidden; no wire through a part. It opens the development
// page `/dev/flow?check` in a headless Edge or Chrome, in a few tabs that share the designs.
//   node scripts/flow-check.mjs [--scenes] [--port 1430] [--json out.json]
// With `--scenes` it lays out every state of every lesson, task and blueprint instead, in both
// languages, at the four sizes of the lesson page.
// Needs a running dev server (`pnpm dev:web`, or `vite --port 1430`). No dependencies.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const scenes = process.argv.includes("--scenes");
const port = Number(arg("--port", 1420)), cdp = Number(arg("--cdp", 9391)), TABS = Number(arg("--tabs", 6));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = [process.env.FLOW_BROWSER, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/microsoft-edge", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
if (!browser) throw new Error("no Edge or Chrome found (set FLOW_BROWSER)");
// A browser that is still there from another run would answer in place of the new one.
if (await fetch(`http://127.0.0.1:${cdp}/json`).then(() => true, () => false)) throw new Error(`port ${cdp} is taken: close the browser there, or give another with --cdp`);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "flow-check-"));
const child = spawn(browser, ["--headless=new", `--remote-debugging-port=${cdp}`, `--user-data-dir=${profile}`, "--no-first-run", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "about:blank"], { stdio: "ignore" });

/** Ending the first process does not end the browser on Windows: it is asked to close itself. */
async function closeBrowser() {
  try {
    const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${cdp}/json/version`)).json(), ws = new WebSocket(webSocketDebuggerUrl);
    await new Promise((ok) => {
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "Browser.close" }));
      ws.onclose = ws.onerror = ok;
      setTimeout(ok, 3000);
    });
  } catch {
    // It is gone already.
  }
  child.kill();
}

async function run(i) {
  const url = `http://localhost:${port}/#/dev/flow?${scenes ? "scenes" : "check"}=${i}/${TABS}`;
  const target = await (await fetch(`http://127.0.0.1:${cdp}/json/new?${encodeURIComponent(url)}`, { method: "PUT" })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = no)));
  let id = 0;
  const ask = (expression) => new Promise((ok) => {
    const n = ++id;
    const on = (m) => {
      const d = JSON.parse(m.data);
      if (d.id !== n) return;
      ws.removeEventListener("message", on);
      ok(d.result?.result?.value);
    };
    ws.addEventListener("message", on);
    ws.send(JSON.stringify({ id: n, method: "Runtime.evaluate", params: { expression, returnByValue: true } }));
  });
  for (let k = 0; k < 400; k++) {
    const r = await ask("window.flowCheck ?? null");
    if (r) return r;
    await sleep(500);
  }
  throw new Error("the check did not finish in 200 seconds");
}
let code = 1;
try {
  for (let i = 0; ; i++) {
    try {
      await fetch(`http://127.0.0.1:${cdp}/json`);
      break;
    } catch (e) {
      if (i > 40) throw e;
      await sleep(250);
    }
  }
  const all = await Promise.all(Array.from({ length: TABS }, (_, i) => run(i)));
  const faults = all.flatMap((r) => r.faults), designs = all.reduce((n, r) => n + r.designs, 0);
  if (arg("--json")) fs.writeFileSync(arg("--json"), JSON.stringify(faults));
  for (const f of faults.slice(0, 60)) console.log(`${f.design} ${f.view} ${f.width}: ${f.what}`);
  if (faults.length > 60) console.log(`… and ${faults.length - 60} more`);
  console.log(`${designs} ${scenes ? "states" : "designs"}, ${faults.length} faults`);
  code = faults.length || designs < (scenes ? 1100 : 1000) ? 1 : 0;
} finally {
  await closeBrowser();
  await sleep(500);
  try {
    fs.rmSync(profile, { recursive: true, force: true });
  } catch {
    // The browser may still hold a file; the system clears its temp folder.
  }
}
process.exit(code);

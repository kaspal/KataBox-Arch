// M13.3: the web bundle carries no desktop-only code (nothing from @tauri-apps, no generated
// Tauri commands), and its sizes are reported against the targets (wasm < 2 MB gzip, JS < 1.5 MB).
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const dist = path.resolve(import.meta.dirname, "../dist/assets");
let js = 0;
let wasm = 0;
const bad = [];
for (const f of readdirSync(dist)) {
  const bytes = readFileSync(path.join(dist, f));
  if (f.endsWith(".js")) {
    js += gzipSync(bytes).length;
    const text = bytes.toString("utf8");
    for (const needle of ["__TAURI_INTERNALS__", "@tauri-apps", "plugin:dialog", "ipc.localhost"]) {
      if (text.includes(needle)) bad.push(`${f}: ${needle}`);
    }
  }
  if (f.endsWith(".wasm")) wasm += gzipSync(bytes).length;
}
const mb = (n) => (n / 1024 / 1024).toFixed(2);
console.log(`web bundle: JS ${mb(js)} MB gzip (target < 1.5), wasm ${mb(wasm)} MB gzip (target < 2)`);
if (bad.length) {
  console.error("desktop-only code in the web bundle:\n  " + bad.join("\n  "));
  process.exit(1);
}
if (js > 1.5 * 1024 * 1024 || wasm > 2 * 1024 * 1024) {
  console.error("over the size targets");
  process.exit(1);
}

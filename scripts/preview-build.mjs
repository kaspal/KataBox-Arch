// KataBox Arch Preview: a private Windows test build that installs beside the real KataBox Arch
// and shares nothing with it (`pnpm preview:build`). Never publish, tag or sign it.
//
// The names live in apps/desktop/src-tauri/tauri.preview.conf.json; the cargo feature `preview`
// gives it its own keychain entry; VITE_KATABOX_PREVIEW adds the PREVIEW badge, the title and the
// version in Settings → About. The checks run before the build (on the configuration) and after it
// (on what the build really used); one shared name stops it.
//   node scripts/preview-build.mjs           build and check
//   node scripts/preview-build.mjs --check   check the configuration only
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const tauriDir = path.join(root, "apps/desktop/src-tauri");
const json = (f) => JSON.parse(fs.readFileSync(path.join(tauriDir, f), "utf8"));
const fail = (errors) => {
  if (!errors.length) return;
  for (const e of errors) console.error(`error: ${e}`);
  process.exit(1);
};

/** JSON merge patch (RFC 7396), as Tauri merges a config overlay. */
function merge(base, patch) {
  if (patch === null || typeof patch !== "object" || Array.isArray(patch)) return patch;
  const out = base && typeof base === "object" && !Array.isArray(base) ? { ...base } : {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else out[k] = merge(out[k], v);
  }
  return out;
}

const real = json("tauri.conf.json");
const preview = merge(real, json("tauri.preview.conf.json"));
const REAL_EXE = real.mainBinaryName ?? "katabox-arch-desktop";
const keys = fs.readFileSync(path.join(root, "crates/ka-review/src/keys.rs"), "utf8");
const service = (name) => new RegExp(`const ${name}: &str = "([^"]+)"`).exec(keys)?.[1];
const REAL_KEYS = service("REAL_SERVICE"), PREVIEW_KEYS = service("PREVIEW_SERVICE");
/** What only the real app registers: its links, and .kbarch files should it ever claim them. */
const CLAIMS = /hooks\.nsh|Software\\Classes\\katabox|\.kbarch|APP_ASSOCIATE/i;

function checkConfig() {
  const errors = [];
  const differs = (what, a, b) => {
    if (!a || !b || a.toLowerCase() === b.toLowerCase()) errors.push(`${what}: "${b}" is not the preview's own name`);
  };
  differs("productName (start menu, uninstaller, folder)", real.productName, preview.productName);
  differs("identifier (data folder)", real.identifier, preview.identifier);
  differs("mainBinaryName", REAL_EXE, preview.mainBinaryName);
  differs("version", real.version, preview.version);
  differs("keychain service", REAL_KEYS, PREVIEW_KEYS);
  for (const k of ["installerIcon", "uninstallerIcon"]) differs(k, real.bundle.windows.nsis[k], preview.bundle.windows.nsis[k]);
  for (const icon of preview.bundle.icon) {
    if (real.bundle.icon.includes(icon)) errors.push(`icon: ${icon} is the real app's`);
    const same = path.join(tauriDir, "icons", path.basename(icon));
    if (fs.existsSync(same) && fs.readFileSync(same).equals(fs.readFileSync(path.join(tauriDir, icon)))) errors.push(`icon: ${icon} is a copy of the real app's`);
  }
  if (preview.bundle.windows.nsis.installerHooks) errors.push("installerHooks: the preview must have none (katabox-arch:// links)");
  if (preview.bundle.fileAssociations) errors.push("fileAssociations: the preview must not open .kbarch files");
  if (preview.plugins?.updater || preview.bundle.createUpdaterArtifacts) errors.push("updater: must stay off");
  if (JSON.stringify(preview.bundle.targets) !== '["nsis"]') errors.push("targets: only nsis (the MSI registers the links itself)");
  // The overlay replaces the whole window list: everything but the title must follow the real app.
  const plain = (c) => JSON.stringify(c.app.windows.map((w) => ({ ...w, title: "" })));
  if (plain(real) !== plain(preview)) errors.push("app.windows: differs from tauri.conf.json in more than the title");
  if (!preview.app.windows.every((w) => w.title === preview.productName)) errors.push("app.windows: a window has another title");
  if (JSON.stringify(real.app.security) !== JSON.stringify(preview.app.security)) errors.push("app.security: the CSP must not change");
  fail(errors);
  console.log(`preview config ok: ${preview.productName}, ${preview.identifier}, ${preview.mainBinaryName}.exe, keys ${PREVIEW_KEYS}, registers no links or files`);
}

/** What the build really used: the generated NSIS script, the page and the executable. */
function checkBuild(started) {
  const target = process.env.CARGO_TARGET_DIR ?? path.join(root, "target");
  const nsi = path.join(target, "release/nsis/x64/installer.nsi");
  const exe = path.join(target, `release/${preview.mainBinaryName}.exe`);
  const setup = path.join(target, `release/bundle/nsis/${preview.productName}_${preview.version}_x64-setup.exe`);
  const errors = [nsi, exe, setup].filter((f) => !fs.existsSync(f) || fs.statSync(f).mtimeMs < started).map((f) => `${f} was not written by this build`);
  fail(errors);
  const script = fs.readFileSync(nsi, "utf8");
  const define = (name) => new RegExp(`^!define ${name} "([^"]*)"`, "m").exec(script)?.[1];
  for (const [name, want] of Object.entries({ PRODUCTNAME: preview.productName, BUNDLEID: preview.identifier, MAINBINARYNAME: preview.mainBinaryName, VERSION: preview.version }))
    if (define(name) !== want) errors.push(`installer.nsi: ${name} is "${define(name)}", expected "${want}"`);
  const claim = CLAIMS.exec(script);
  if (claim) errors.push(`installer.nsi: it contains "${claim[0]}", which belongs to the real app`);
  const bytes = fs.readFileSync(exe);
  // A name that goes on ("dev.katabox.arch.preview") is another name.
  const count = (s, enc) => {
    const want = Buffer.from(s, enc), wide = enc === "utf16le" ? 2 : 1;
    let n = 0;
    for (let i = bytes.indexOf(want); i >= 0; i = bytes.indexOf(want, i + 1)) if (bytes.toString(enc, i + want.length, i + want.length + 8 * wide) !== ".preview") n++;
    return n;
  };
  const has = (s) => bytes.includes(Buffer.from(s, "utf8")) || bytes.includes(Buffer.from(s, "utf16le"));
  if (!has(preview.identifier)) errors.push(`${preview.mainBinaryName}.exe does not contain ${preview.identifier}`);
  if (!has(PREVIEW_KEYS)) errors.push(`${preview.mainBinaryName}.exe does not contain ${PREVIEW_KEYS}`);
  const shared = count(real.identifier, "utf8") + count(real.identifier, "utf16le");
  if (shared) errors.push(`${preview.mainBinaryName}.exe contains the real identifier ${real.identifier} ${shared} times`);
  fail(errors);
  console.log(`preview build ok: ${setup}`);
  console.log(`sha256 ${createHash("sha256").update(fs.readFileSync(setup)).digest("hex")}`);
}

checkConfig();
if (!process.argv.includes("--check")) {
  const env = { ...process.env, VITE_KATABOX_PREVIEW: preview.version };
  const run = (cmd) => execSync(cmd, { cwd: root, env, stdio: "inherit" });
  const started = Date.now();
  run("node scripts/gen-notices.mjs");
  run("pnpm --filter @katabox-arch/desktop tauri build --config src-tauri/tauri.preview.conf.json --features preview --bundles nsis");
  checkBuild(started);
}

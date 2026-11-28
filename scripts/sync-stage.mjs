// Vendor the shared stage package (github.com/kaspal/katabox-stage, ADR 0012 D6) into
// packages/stage at an exact commit, and check that the copy is honest.
//
//   node scripts/sync-stage.mjs <commit> [--repo ../katabox-stage]   copy that commit
//   node scripts/sync-stage.mjs --check                              verify (pnpm stage:check)
//
// The copy holds the package's `src/`, README, CHANGELOG and licences, plus a package.json
// reduced to what the app needs (name and exports: the stage repo's own dev tooling stays
// there). `VERSION` records the commit and a SHA-256 over every copied file;
// `--check` recomputes it, so an edit made here instead of upstream fails the check. When the
// stage repo is next to this one, `--check` also compares the files with that commit.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const DEST = path.join(ROOT, "packages", "stage");
const COPY = ["src", "README.md", "CHANGELOG.md", "LICENSE-MIT", "LICENSE-APACHE"];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

/** Every vendored file except VERSION, as posix paths relative to packages/stage, sorted. */
function files() {
  return walk(DEST)
    .map((p) => path.relative(DEST, p).split(path.sep).join("/"))
    .filter((p) => p !== "VERSION")
    .sort();
}

/** Line endings normalised, so a Windows checkout and a Linux CI hash the same. */
function content(rel) {
  return fs.readFileSync(path.join(DEST, rel)).toString("utf8").replace(/\r\n/g, "\n");
}

function treeHash() {
  const h = createHash("sha256");
  for (const rel of files()) {
    h.update(rel + "\0");
    h.update(content(rel) + "\0");
  }
  return h.digest("hex");
}

function readVersion() {
  const v = fs.readFileSync(path.join(DEST, "VERSION"), "utf8");
  const commit = /^commit: ([0-9a-f]{40})$/m.exec(v)?.[1];
  const tree = /^sha256: ([0-9a-f]{64})$/m.exec(v)?.[1];
  if (!commit || !tree) throw new Error("packages/stage/VERSION is malformed");
  return { commit, tree };
}

function git(repo, ...args) {
  return execFileSync("git", ["-C", repo, ...args], { encoding: "buffer", maxBuffer: 64 << 20 });
}

function sync(commitish, repo) {
  const commit = git(repo, "rev-parse", "--verify", `${commitish}^{commit}`).toString().trim();
  fs.rmSync(DEST, { recursive: true, force: true });
  fs.mkdirSync(DEST, { recursive: true });
  const list = git(repo, "ls-tree", "-r", "--name-only", commit, "--", ...COPY)
    .toString()
    .split("\n")
    .filter(Boolean);
  for (const rel of list) {
    const out = path.join(DEST, rel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, git(repo, "show", `${commit}:${rel}`).toString("utf8").replace(/\r\n/g, "\n"));
  }
  const pkg = JSON.parse(git(repo, "show", `${commit}:package.json`).toString("utf8"));
  const slim = {
    name: pkg.name,
    private: true,
    version: pkg.version,
    description: pkg.description,
    license: pkg.license,
    type: "module",
    exports: pkg.exports,
    // No peer dependencies here: the app provides React, and an offline install can't
    // resolve a peer range without registry metadata.
  };
  fs.writeFileSync(path.join(DEST, "package.json"), JSON.stringify(slim, null, 2) + "\n");
  const tree = treeHash();
  fs.writeFileSync(
    path.join(DEST, "VERSION"),
    `# Vendored by scripts/sync-stage.mjs: do not edit packages/stage by hand.\ncommit: ${commit}\nsha256: ${tree}\n`,
  );
  console.log(`packages/stage <- ${commit} (${list.length} files)`);
}

function check(repo) {
  const { commit, tree } = readVersion();
  const now = treeHash();
  if (now !== tree) {
    console.error(`packages/stage differs from VERSION (sha256 ${now} != ${tree}): edit upstream and re-sync.`);
    process.exit(1);
  }
  if (fs.existsSync(path.join(repo, ".git"))) {
    let known = true;
    try {
      git(repo, "cat-file", "-e", `${commit}^{commit}`);
    } catch {
      known = false;
    }
    if (known) {
      for (const rel of files().filter((f) => f !== "package.json")) {
        const upstream = git(repo, "show", `${commit}:${rel}`).toString("utf8").replace(/\r\n/g, "\n");
        if (upstream !== content(rel)) {
          console.error(`packages/stage/${rel} differs from ${commit}`);
          process.exit(1);
        }
      }
    }
  }
  console.log(`stage ok: ${commit.slice(0, 7)} (${files().length} files)`);
}

const args = process.argv.slice(2);
const repoAt = args.indexOf("--repo");
const repo = path.resolve(ROOT, repoAt >= 0 ? args[repoAt + 1] : "../katabox-stage");
if (args.includes("--check")) check(repo);
else if (args[0] && !args[0].startsWith("--")) sync(args[0], repo);
else {
  console.error("usage: node scripts/sync-stage.mjs <commit> [--repo DIR] | --check");
  process.exit(2);
}

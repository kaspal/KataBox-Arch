# Development

How to build, run and check KataBox Arch from source. The project rules (for people and AI pairs alike) are in
[CLAUDE.md](../CLAUDE.md), and the decisions behind them in [docs/adr/](adr/).

## Prerequisites

- **Rust**, stable (`rust-toolchain.toml`), 1.99 or later (the workspace's `rust-version`).
- **Node 22 or later** and **pnpm 10** (`packageManager` in `package.json`).
- **WebView2** on Windows (it comes with Windows 10 and 11), or WebKitGTK 4.1 on Linux
  ([linux-webkitgtk.md](linux-webkitgtk.md)).

## Workspace layout

| Path | What it is |
| --- | --- |
| `apps/desktop/` | The Tauri 2 app. `src/` is the React 19 + TypeScript UI (`flow/` draws every picture of a system, `solve/` is the editor; `lib/api.ts` is the only module that calls the generated `bindings.ts`). `src-tauri/` is a thin Rust shell: commands, dialogs, window state, the close guard |
| `packages/stage` | The stage renderer shared with KataBox ([katabox-stage](https://github.com/kaspal/katabox-stage)), vendored at the commit in `VERSION`. Change it upstream, then `node scripts/sync-stage.mjs <commit>`; `pnpm stage:check` fails if the copy was edited here |
| `vendor/katabox-mobile` | The sources of the lessons, taken from KataBox Mobile at the commit in `VERSION`. Correct a text there, then `node scripts/sync-lessons.mjs <commit>` (ADR 0040) |
| `crates/ka-core` | Domain types, the component registry, the wiring rules, design validation. No I/O |
| `crates/ka-sim` | The deterministic traffic simulator |
| `crates/ka-judge` | The judge: tests, verdicts and scores |
| `crates/ka-pack` | Content tooling: validates `content/`, builds `content.db`, reads and writes `.kbpack` packs |
| `crates/ka-store` | SQLite (`user.db`) and its numbered migrations |
| `crates/ka-app` | The app service behind the Tauri commands: `.kbarch` files, recent files, settings, typed errors |
| `crates/ka-web` | The simulator compiled to WebAssembly for the web viewer (registry, the strict `.kbarch` parser with caps, a Sandbox live run). Not in the default build: `cargo build --target wasm32-unknown-unknown -p ka-web` |
| `apps/web/` | The read-only web viewer (M13): the desktop's UI by path alias with `@/lib/api` swapped for `src/webApi.ts` (wasm); opens share links. Needs `wasm32-unknown-unknown` and `wasm-bindgen-cli 0.2.130` |
| `content/` | Problems, outage replays, the Guide, patterns and the rest of the built-in content (CC BY-SA 4.0) |
| `docs/` | User and author documentation, ADRs |

## Run

```sh
pnpm install
pnpm dev        # run the desktop app
pnpm dev:web    # the UI alone in a browser (no backend, so commands fail)
```

After `node scripts/sync-stage.mjs <commit>`, restart `pnpm dev`: Vite doesn't watch the vendored package through its
`node_modules` link, so a running app keeps the old stage.

The web viewer (`apps/web`):

```sh
pnpm --filter @katabox-arch/web wasm      # build ka-web for wasm32 and run wasm-bindgen into src/wasm (git-ignored)
pnpm --filter @katabox-arch/web dev       # http://localhost:1430; a share link's fragment opens its design
pnpm --filter @katabox-arch/web build     # tsc + vite, then the bundle check (no desktop-only code; size targets)
pnpm --filter @katabox-arch/web test      # parity with the native frames, untrusted links, the viewer UI
```

Debug builds keep their data in folders ending in `-dev` (for example `%APPDATA%\dev.katabox.arch-dev`) and show a
**DEV DATA** badge, so they never touch a real profile.

## Checks

Run these before opening a pull request:

```sh
cargo fmt --all
cargo clippy --all-targets -- -D warnings
cargo clippy -p katabox-arch-desktop --all-targets -- -D warnings   # and again with --features updater
cargo test                       # library crates (the default members; the desktop shell is built with -p katabox-arch-desktop)
pnpm build                       # UI build (tsc + vite)
pnpm test                        # UI tests (Vitest + Testing Library)
cargo deny check                 # advisories, bans, licences, sources (ignores in deny.toml carry a review date)
pnpm licenses:check              # npm licence allow-list
pnpm versions:check              # the version matches across Cargo.toml, package.json and tauri.conf.json
pnpm stage:check                 # packages/stage matches its VERSION (and the stage repo, when it sits next to this one)
pnpm lessons:check               # content/lessons and vendor/katabox-mobile match their VERSION (never edited here)
cargo run --release -p ka-pack -- lessons --check-runs   # every number the lessons quote, measured again (906 runs)
```

A change to routing, names or kinds in `src/flow/` also needs the layout check, with `pnpm dev:web` running (it starts a
hidden Edge itself; `--port` names another dev server):

```sh
pnpm flow:check                  # every shipped design in Iso and 2D, then every state of every lesson, task and growing system
                                 # in both views, both languages and four window sizes; both must end with 0 faults
```

`#/dev/flow?scene=<lesson>` (add `&lang=es`, `&2d` or `&at=<n>`) shows every state of one scene, `#/dev/flow?glyphs` the drawings
that only stories use.

How fast the diagram draws is measured in the desktop app with `node scripts/perf.mjs --out <file.json>`; the head of the
script says how to start the app for it. Compare the numbers of a perf build (`VITE_PERF=1 pnpm build`) before and after a
change, with nothing else heavy running. The goal is less than 8 ms of drawing in 95% of frames.

Other commands:

```sh
cargo run -p katabox-arch-desktop --features bindings --bin export-bindings   # regenerate bindings.ts and the registry fixture
KA_UPDATE_SNAPSHOTS=1 cargo test -p ka-core   # accept a reviewed change to the wiring matrix snapshot
cargo run -p ka-pack -- validate --run        # validate content/ and judge every reference and naive design
pnpm notices                                  # third-party notices for a release build
pnpm release:build                            # notices, then the installers
```

Adding content: [problem-authoring.md](problem-authoring.md) and [pack-authoring.md](pack-authoring.md). Packaging:
[packaging.md](packaging.md).

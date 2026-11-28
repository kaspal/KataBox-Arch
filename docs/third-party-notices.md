# Third-party notices

KataBox Arch is MIT OR Apache-2.0. Release packages must ship each bundled component's
license text (`LICENSE`/`COPYING` files from the component, or the npm package's license
file). Rust crates and npm packages linked into the app are checked against the
allow-lists in `deny.toml` and `scripts/check-npm-licenses.mjs`; their texts go into the
bundle's generated notices (`pnpm notices`).

## Fonts

| Component | License | Notes |
| --- | --- | --- |
| Inter (`@fontsource-variable/inter`) | OFL-1.1 | Text (ADR 0012) |
| JetBrains Mono (`@fontsource-variable/jetbrains-mono`) | OFL-1.1 | Headings, numbers, code and notes (ADR 0012) |

The fonts are bundled with the app; nothing loads from the network.

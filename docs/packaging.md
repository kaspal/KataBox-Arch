# Packaging

## Versions

The app version lives in three files and must match: `Cargo.toml` (`[workspace.package]`),
`apps/desktop/package.json` and `apps/desktop/src-tauri/tauri.conf.json`. `pnpm versions:check`
checks them, Cargo.lock, and the MSI version.

Windows Installer compares only three numeric fields, so `bundle.windows.wix.version` is derived
from the app version by `msiVersion` in `scripts/check-versions.mjs` (KataBox's rule, unchanged):

| App version | MSI version |
| --- | --- |
| `0.M.p` (before 1.0: plain versions only, minor ≤ 98) | `0.M.p` |
| `1.0.0-beta.N` | `0.99.N` |
| `1.0.0-rc.N` | `0.99.(100+N)` |
| `M.m.p` | `M.m.p` |

The 0.x line is itself the pre-release line, so `0.x.y-beta.N` is refused.

## Signing and updates

Off until the maintainer turns them on. The `updater` cargo feature and `tauri.updater.conf.json`
exist with a placeholder key; never generate, commit or ask for a signing or updater key.

## Third-party notices

`pnpm notices` writes `apps/desktop/src-tauri/resources/THIRD_PARTY_NOTICES.txt` (Rust crates,
npm packages, `docs/third-party-notices.md`). Release builds refuse the development placeholder.

## KataBox Arch Preview (private test build)

`pnpm preview:build` builds an installer that sits beside the real app and shares nothing with it, so a coming version can be
tried without touching the installed one. It is never published, tagged or signed.

- The names are in `apps/desktop/src-tauri/tauri.preview.conf.json`: "KataBox Arch Preview", `dev.katabox.arch.preview`,
  `katabox-arch-preview.exe` and an amber icon (`icons/preview/`). With them come its own data folder, start menu entry and
  uninstaller. NSIS only, without the installer hooks: it registers no `katabox-arch://` links and no `.kbarch` files.
- The cargo feature `preview` gives it its own keychain entry.
- `VITE_KATABOX_PREVIEW` adds the PREVIEW badge, the window title and the preview's own version in Settings → About.
- The script stops when a name equals the real app's, before the build and in its result.

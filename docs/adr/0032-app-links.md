# ADR 0032: `katabox-arch://` links to a problem or a lesson (F6)

## Context
A link in a README, a course page or a chat message could open a problem or a lesson in the app. The plan asks for
exactly `katabox-arch://problem/<id>` and `katabox-arch://lesson/<id>`, with the slugs checked in Rust. The installers
register the scheme in HKCU and remove it on uninstall. A link opened while the app runs reaches that app
(`tauri-plugin-single-instance`, on the tauri minor). The plan sets a hard stop on any CSP or capability change and on
any network use.

## Decision
- **Rust reads every link (`ka_app::links`).** The scheme may be in any case (browsers lowercase it); the rest must be
  exact:
  - the host must be `problem` or `lesson`;
  - the path is one segment, a slug (lowercase letters, digits, single dashes, at most 64), the rule lesson ids already
    follow.
  
  Anything else opens nothing: a query, a fragment, a trailing slash, percent-escapes, `..`, a twist id or another host.
  The worst a web page can do with a link is open one of the app's pages. The page shows its own "not found" for an
  unknown id. A link never edits, saves, imports or runs anything.
- **How a link arrives:**
  - When Windows starts the app for a link, the link is an argument. Rust keeps it until the UI asks once
    (`take_launch_link`).
  - When the app is already running, the second start hands its arguments to the first through
    `tauri-plugin-single-instance` and exits. The first app shows and focuses its window and sends the link to the UI as
    the `open-link` event, the same way the existing close guard sends its event.
  - The UI only navigates: a problem to `/problems/<id>`, a lesson to `/samples/<id>`.
- **The plugin** is pinned at `=2.5.5`, on tauri 2.12. It is Rust only: it adds no commands and needs no permission.
  On Windows it uses a named mutex and window messages, so there is no socket and no network. It is registered in
  release builds only, so a development build never hands its start to an installed app (and development builds
  can't receive links).
- **Registration, current user only:**
  - *NSIS (currentUser):* an installer hook writes `HKCU\Software\Classes\katabox-arch` with `URL Protocol` and an
    `open` command of `"<install dir>\<exe>" "%1"`. On uninstall (not on update), the key is deleted if it still points
    at this install.
  - *MSI:* a WiX fragment writes the same key in HKCU. The bundler's own deep-link support would write HKLM for the
    per-machine MSI. The key belongs to a component whose key path is that HKCU value, so uninstall removes it.
  - Linux packages don't register the scheme yet (Linux is in the backlog).
- **No CSP, capability or network change.** `tauri.conf.json` changes only in its bundle section (the hook and the
  fragment).

## Consequences
- The dependency brings zbus 5 on Linux. Three of zbus's crates are marked unmaintained (merged into zbus 6), with no
  vulnerability reported. They are ignored in `deny.toml` with a review date. Windows builds don't compile them.
- A second window can't be opened by starting the app again (single instance), which also keeps two windows from
  writing `user.db` at once.
- Problem pages and lessons now have stable public addresses, so renaming a problem or lesson id breaks links to it.

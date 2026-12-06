# ADR 0034: AI providers and keys (A9)

## Context
Users should be able to bring their own Anthropic API key, or run a model locally (Ollama, LM Studio) without any
key. The key is a secret worth money. The plan treats any path where it could reach `user.db`, logs, errors, IPC back
to the UI, crash output or screenshots as a hard stop. New dependencies need exact pins at least two weeks old, on
the licence allow-lists.

## Decision
- **Two providers behind one trait** (`ka_review::provider::Provider`, boxed futures, no `async-trait`):
  - **Anthropic:** `POST https://api.anthropic.com/v1/messages`, with no tools and no streaming. Test connection is
    `GET /v1/models`, which spends no tokens. The presets are Sonnet 5.5 (balanced, the default), Haiku 5.5
    (cheapest) and Opus 5.5 (deepest), or any model id.
  - **OpenAI-compatible:** `POST {base}/chat/completions` with JSON mode, retried once without it when a server
    refuses it. The presets are Ollama, LM Studio and OpenAI, or a custom URL. A key is optional.
- **HTTP:**
  - `reqwest` 0.13.5 with `rustls` 0.23.46 on `ring`, the stack the updater already locked, so there are no new
    crates and no OpenSSL. Certificates are checked against the Windows store.
  - No redirects are followed, so a key can't follow one to another host.
  - Connect and total timeouts are 10 s and 90 s by default, adjustable in Settings.
  - The system proxy setting isn't read; the `HTTP(S)_PROXY` variables are.
- **Base URL rule** (checked when saved and again before every request):
  - `https`, except `http` on localhost, 127.0.0.1 and [::1];
  - no user info, query or fragment;
  - at most 2048 characters.
- **Keys live only in the OS keychain:**
  - `keyring` 4.2.0, Windows Credential Manager only (declared for `cfg(windows)`). There is one entry for
    Anthropic and one per OpenAI-compatible host, under the service `dev.katabox.arch` (`dev.katabox.arch-dev` in
    debug builds, so a dev run never touches the installed app's key).
  - Elsewhere the store reports that no keychain is available, and the app saves no key.
- **The key's path is one way.** It enters Rust once (`set_ai_key`), is trimmed and length-checked, and goes
  straight to the keychain. It is read only when a request is built, held in a `Secret` (whose Debug prints `***`,
  with no Display and no Serialize) until the header is set.
  - The UI only ever learns `has_key`; there is no "show key".
  - Errors are typed (`ai_bad_key`, `ai_rate_limited`, `ai_unreachable_local`, …) with hand-written messages that
    never include headers, the key or response bodies.
  - Settings that name the provider are Rust-only and never exported.
  - Redaction tests cover `user.db`, exports, errors, every IPC response type, panic output and the fake provider's
    recordings.
- **The eval command** (`ka-review eval`) takes the key from `ANTHROPIC_API_KEY` / `OPENAI_API_KEY`, or from the same
  keychain entry, and never prints it.
- **Cost:** a cited price table (Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50, Opus 5.5 $4/$20 per million input/output
  tokens, checked 2026-12-06) gives "at most $x" before sending and the cost after. Unknown models and
  OpenAI-compatible servers show tokens only. Settings › AI lists the tokens used per provider and model.

## Consequences
- Linux has no key storage yet. A keyless local server still works there.
- A corporate proxy configured only in Windows settings isn't used. Setting `HTTPS_PROXY` works around it.
- API use is billed by the provider, separately from any Claude subscription, and the guides say so.

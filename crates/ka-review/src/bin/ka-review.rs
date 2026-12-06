//! `ka-review` command line: the AI review eval set (A9.5). A maintainer step: it sends real
//! requests to the provider named on the command line, and only when run by hand.
//!
//! ```text
//! ka-review eval --provider anthropic|openai-compat --model ID [--base-url URL]
//!                [--only id,id] [--record] [--timeout SECONDS]
//! ```
//!
//! The key comes from `ANTHROPIC_API_KEY` / `OPENAI_API_KEY`, or else from the keychain entry the
//! app's Settings › AI stored: a release build (`cargo run --release`) reads the installed app's
//! entry, a debug build the development app's (plan D4). It is never printed or written anywhere. Results go to
//! `crates/ka-review/eval/results/<date>-<model>.md`; `--record` also replaces the answers in
//! `eval/recorded/` with the ones just received.

use std::io::Write as _;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use ka_review::contract::{AiOutput, Ctx};
use ka_review::eval::{
    CaseFile, CaseResult, RunInfo, date_from_unix, file_part, report, score, summarise,
};
use ka_review::payload::{BriefText, PayloadInput, Source, build, design_view};
use ka_review::provider::{Feature, ProviderConfig, ProviderKind, Usage, make_provider};
use ka_review::run::{cancel_pair, complete_validated};
use ka_review::{KeyId, KeyStore, Secret, SystemKeyStore, http};

const USAGE: &str = "usage:
  ka-review eval --provider anthropic|openai-compat --model ID [--base-url URL]
                 [--only id,id] [--record] [--timeout SECONDS]

The key comes from ANTHROPIC_API_KEY / OPENAI_API_KEY, or the keychain entry Settings › AI stored
(a release build reads the installed app's entry; a debug build, the development app's).
This sends real requests to the provider, one or two per case (15 cases).";

struct Args {
    kind: ProviderKind,
    model: String,
    base_url: Option<String>,
    only: Option<Vec<String>>,
    record: bool,
    timeout: Duration,
}

fn parse_args(mut it: impl Iterator<Item = String>) -> Result<Args, String> {
    if it.next().as_deref() != Some("eval") {
        return Err("the only command is `eval`".into());
    }
    let (mut kind, mut model, mut base_url, mut only) = (None, None, None, None);
    let (mut record, mut timeout) = (false, ProviderConfig::DEFAULT_TOTAL);
    while let Some(a) = it.next() {
        let mut val = || it.next().ok_or_else(|| format!("{a} needs a value"));
        match a.as_str() {
            "--provider" => {
                kind = Some(match val()?.as_str() {
                    "anthropic" => ProviderKind::Anthropic,
                    "openai-compat" => ProviderKind::OpenAiCompat,
                    other => return Err(format!("unknown provider {other}")),
                })
            }
            "--model" => model = Some(val()?),
            "--base-url" => base_url = Some(val()?),
            "--only" => only = Some(val()?.split(',').map(str::to_owned).collect()),
            "--timeout" => {
                let s: u64 = val()?.parse().map_err(|_| "--timeout takes seconds")?;
                timeout = Duration::from_secs(s.clamp(10, 600));
            }
            "--record" => record = true,
            other => return Err(format!("unknown argument {other}")),
        }
    }
    let kind = kind.ok_or("--provider is required")?;
    if kind == ProviderKind::OpenAiCompat && base_url.is_none() {
        return Err("--base-url is required for openai-compat".into());
    }
    Ok(Args {
        kind,
        model: model.ok_or("--model is required")?,
        base_url,
        only,
        record,
        timeout,
    })
}

/// The key: the environment first, then the keychain. Optional for OpenAI-compatible servers.
fn key_for(args: &Args) -> Result<Option<Secret>, String> {
    let (var, id) = match args.kind {
        ProviderKind::Anthropic => ("ANTHROPIC_API_KEY", KeyId::Anthropic),
        _ => {
            let host = args
                .base_url
                .as_deref()
                .and_then(http::host_of)
                .ok_or("--base-url has no host")?;
            ("OPENAI_API_KEY", KeyId::OpenAiCompat { host })
        }
    };
    if let Ok(v) = std::env::var(var)
        && !v.trim().is_empty()
    {
        return Secret::new(v.trim())
            .map(Some)
            .map_err(|_| format!("{var} is not a valid key"));
    }
    let store = SystemKeyStore::new();
    if !store.available() {
        return Ok(None);
    }
    store.get(&id).map_err(|e| format!("keychain: {e}"))
}

fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn read(rel: &str) -> Result<String, String> {
    std::fs::read_to_string(root().join(rel)).map_err(|e| format!("{rel}: {e}"))
}

fn run(args: Args) -> Result<bool, String> {
    let eval_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("eval");
    let file: CaseFile = serde_json::from_str(&read("crates/ka-review/eval/cases.json")?)
        .map_err(|e| format!("cases.json: {e}"))?;
    let registry = ka_core::registry::registry();
    let cfg = ProviderConfig {
        kind: args.kind,
        model: args.model.clone(),
        base_url: args.base_url.clone(),
        connect_timeout: ProviderConfig::DEFAULT_CONNECT,
        total_timeout: args.timeout,
    };
    if args.kind == ProviderKind::Anthropic && key_for(&args)?.is_none() {
        return Err("no Anthropic key: set ANTHROPIC_API_KEY or store one in Settings › AI".into());
    }
    let provider = make_provider(&cfg, key_for(&args)?).map_err(|e| e.to_string())?;
    let rt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|e| e.to_string())?;

    let mut results: Vec<CaseResult> = Vec::new();
    let mut usage = Usage::default();
    for case in &file.cases {
        if args.only.as_ref().is_some_and(|o| !o.contains(&case.id)) {
            continue;
        }
        let bytes = std::fs::read(root().join(&case.design)).map_err(|e| e.to_string())?;
        let design = ka_core::kbarch::parse(&bytes, &registry)
            .map_err(|e| format!("{}: {e:?}", case.design))?;
        let view = design_view(&design, &registry);
        let text = match (&case.brief.text, &case.brief.file) {
            (Some(t), _) => t.clone(),
            (None, Some(f)) => read(f)?,
            (None, None) => String::new(),
        };
        let input = PayloadInput {
            feature: Feature::Review,
            lang: "en".into(),
            brief: Some(BriefText {
                problem_id: case.problem_id.clone().unwrap_or_else(|| case.id.clone()),
                title: case.brief.title.clone(),
                text,
                source: Source::App,
            }),
            design: view.clone(),
            run: None,
            guide: Default::default(),
            review: None,
            thread: Vec::new(),
            interview: None,
            links: Default::default(),
        };
        let ctx = Ctx {
            nodes: view.nodes.iter().map(|n| n.id.clone()).collect(),
            ..Ctx::default()
        };
        let payload = build(&input);
        let (_tx, cancel) = cancel_pair();
        print!("{} … ", case.id);
        let _ = std::io::stdout().flush();
        let result = rt.block_on(complete_validated(
            provider.as_ref(),
            &payload.request,
            &ctx,
            cancel,
        ));
        match result {
            Ok(done) => {
                usage += done.usage;
                if args.record {
                    let path = eval_dir.join(format!("recorded/{}.json", case.id));
                    std::fs::write(&path, format!("{}\n", done.text.trim()))
                        .map_err(|e| e.to_string())?;
                }
                let AiOutput::Review(r) = &done.output else {
                    return Err(format!("{}: not a review", case.id));
                };
                let s = score(case, r);
                println!(
                    "{}",
                    if !s.false_alarms.is_empty() {
                        "false alarm"
                    } else if s.found() || case.must_raise.is_empty() {
                        "ok"
                    } else {
                        "missed"
                    }
                );
                results.push(s);
            }
            Err(e) => {
                println!("failed ({})", e.code());
                results.push(CaseResult::failed(&case.id, case.kind, e.to_string()));
            }
        }
    }

    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let info = RunInfo {
        date: date_from_unix(secs),
        provider: args.kind.id().into(),
        model: args.model.clone(),
        input_tokens: usage.input_tokens,
        output_tokens: usage.output_tokens,
        source: "live".into(),
    };
    let md = report(&info, &results);
    let dir = eval_dir.join("results");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let out = dir.join(format!("{}-{}.md", info.date, file_part(&args.model)));
    std::fs::write(&out, &md).map_err(|e| e.to_string())?;
    let s = summarise(&results);
    println!(
        "\nrecall {}/{} · false alarms {} (on {} of {} references) · failed {} · tokens {} in / {} out",
        s.found,
        s.flaws,
        s.false_alarms,
        s.references_alarmed,
        s.references,
        s.errors,
        usage.input_tokens,
        usage.output_tokens
    );
    println!("wrote {}", out.display());
    Ok(s.errors == 0)
}

fn main() -> ExitCode {
    let args = match parse_args(std::env::args().skip(1)) {
        Ok(a) => a,
        Err(e) => {
            eprintln!("{e}\n\n{USAGE}");
            return ExitCode::from(2);
        }
    };
    match run(args) {
        Ok(true) => ExitCode::SUCCESS,
        Ok(false) => ExitCode::FAILURE,
        Err(e) => {
            eprintln!("error: {e}");
            ExitCode::FAILURE
        }
    }
}

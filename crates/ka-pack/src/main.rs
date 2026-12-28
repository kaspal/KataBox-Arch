//! `ka-pack` command line (manual argument parsing, as in KataBox):
//!
//! ```text
//! ka-pack new <id>                       scaffold content/problems/<id>/ (with TODO markers)
//! ka-pack validate [--run] [--problems a,b] [--kind problems|samples|guide|practice|review] [--content DIR]
//! ka-pack build --out FILE [--content DIR]
//! ```
//!
//! `--run` judges each reference (Accepted on every test) and naive design (fails a hidden
//! test) with `ka-judge`, and simulates every sample step with a callout to check its numbers.

use std::path::PathBuf;
use std::process::ExitCode;

use ka_pack::{
    Issue, build_content, load_guide, load_problems, load_samples, validate_guide,
    validate_problems, validate_samples, write_db,
};

const USAGE: &str = "usage:
  ka-pack new <id>
  ka-pack validate [--run [--verbose]] [--problems a,b] [--kind problems|samples|guide|practice|review] [--content DIR]
  ka-pack build --out FILE [--content DIR]
  ka-pack pack HEAD.toml --problems a,b --out FILE.kbpack [--content DIR]
  ka-pack try --problems a,b [seconds]   judge the designs only, cards per test (tuning drafts; not a check)
  ka-pack migrate [--content DIR]   rewrite every .kbarch in the current format
  ka-pack challenge [--problems a,b] [--write] [--evals N]   search half-cost proofs (M8.5)
  ka-pack seeds [--problems a,b] [--verbose] [n=20]   reference and naive on n seeds per test (H8); --verbose prints failing seeds
  ka-pack losses [--problems a,b] [DESIGN.kbarch]   the reference (or a design) without each of its parts, on the calm test (ADR 0041)
  ka-pack strict [--problems a,b] [--write]                  search strict-mode proofs (1.1)
  ka-pack coverage [--content DIR]   Brazilian Portuguese texts the briefs, twists, game days and story lack (ADR 0026)
  ka-pack lessons [--check-runs]   lessons, practice and blueprints: structure and links; every stored run measured again (ADR 0040)
  ka-pack story   story mode: every chapter's reference on 20 seeds, and each change breaks the previous design (N8)
  ka-pack flaws [--problems a,b]   find-the-flaw drills: the flaw shows, the fix holds, and only the part to find stops the design
  ka-pack gameday [--problems a,b]   game-day drills: broken without action, fixed by the solution on 20 seeds (N7)
  ka-pack gameday --problems <id> try <mitigation>@<s after onset> …   one drill on seed 0, second by second
  ka-pack sample-seeds [--problems sample-a,sample-b] [n=20]   every sample callout with a target, on n seeds: same side of the target
  ka-pack sample-measure [--problems sample-a,sample-b]   every sample step's run measured (for writing captions and callouts)
  ka-pack sample-check --problems sample-a,sample-b   structural checks and callouts of these samples only
  ka-pack sample-format --problems sample-a,sample-b   rewrite these samples in the house style (as the recorder exports)
  (the sample-* commands take --kind concepts to work on content/concepts/<kind>/ instead)";

struct Args {
    content: PathBuf,
    run: bool,
    verbose: bool,
    problems: Option<Vec<String>>,
    kind: Option<String>,
    out: Option<PathBuf>,
    rest: Vec<String>,
}

fn parse(mut it: impl Iterator<Item = String>) -> Result<Args, String> {
    let mut a = Args {
        content: PathBuf::from("content"),
        run: false,
        verbose: false,
        problems: None,
        kind: None,
        out: None,
        rest: Vec::new(),
    };
    while let Some(arg) = it.next() {
        let mut value = |name: &str| it.next().ok_or(format!("{name} needs a value"));
        match arg.as_str() {
            "--content" => a.content = PathBuf::from(value("--content")?),
            "--run" => a.run = true,
            "--verbose" => a.verbose = true,
            "--problems" => {
                a.problems = Some(value("--problems")?.split(',').map(str::to_owned).collect())
            }
            "--kind" => a.kind = Some(value("--kind")?),
            "--out" => a.out = Some(PathBuf::from(value("--out")?)),
            // `challenge --write` (as the usage says) is the same as the bare `write`.
            "--check-runs" => a.rest.push("check-runs".into()),
            "--write" => a.rest.push("write".into()),
            s if s.starts_with("--") => return Err(format!("unknown option {s}")),
            _ => a.rest.push(arg),
        }
    }
    Ok(a)
}

/// The authoring commands work on `samples/`, or on `concepts/` with `--kind concepts`.
fn story_folder(args: &Args) -> &'static str {
    if args.kind.as_deref() == Some("concepts") {
        "concepts"
    } else {
        "samples"
    }
}

fn report(issues: &[Issue]) -> ExitCode {
    for i in issues {
        eprintln!("  {i}");
    }
    eprintln!("{} issue(s)", issues.len());
    ExitCode::FAILURE
}

fn main() -> ExitCode {
    let mut argv = std::env::args().skip(1);
    let Some(cmd) = argv.next() else {
        eprintln!("{USAGE}");
        return ExitCode::FAILURE;
    };
    let args = match parse(argv) {
        Ok(a) => a,
        Err(e) => {
            eprintln!("{e}\n{USAGE}");
            return ExitCode::FAILURE;
        }
    };
    let registry = ka_core::registry();
    match cmd.as_str() {
        // M8.5: search each problem's "same SLO, half the cost" proof in parallel.
        "challenge" => {
            let write = args.rest.iter().any(|a| a == "--write" || a == "write");
            let cap: usize = args
                .rest
                .iter()
                .find_map(|a| a.strip_prefix("evals=").and_then(|v| v.parse().ok()))
                .unwrap_or(400);
            let mut problems = match ka_pack::problems::load_problems_only(
                &args.content,
                &registry,
                args.problems.as_deref(),
            ) {
                Ok(p) => p,
                Err(issues) => return report(&issues),
            };
            if let Some(only) = &args.problems {
                problems.retain(|p| only.contains(&p.def.id));
            }
            let found: Vec<Option<ka_pack::challenge::Found>> = std::thread::scope(|s| {
                let handles: Vec<_> = problems
                    .iter()
                    .map(|p| {
                        let r = &registry;
                        s.spawn(move || ka_pack::challenge::search(p, r, cap))
                    })
                    .collect();
                handles
                    .into_iter()
                    .map(|h| h.join().ok().flatten())
                    .collect()
            });
            for (p, f) in problems.iter().zip(&found) {
                let Some(f) = f else {
                    println!("{}: the reference isn't Accepted; skipped", p.def.id);
                    continue;
                };
                println!(
                    "{}: ${:.0} -> ${:.0} ({:.0}%), {} evaluations, ratio {}",
                    f.id,
                    f.ref_cost,
                    f.cost,
                    f.cost / f.ref_cost.max(1e-9) * 100.0,
                    f.evals,
                    f.ratio()
                        .map_or("none (over 80%)".into(), |r| r.to_string())
                );
                if write && let Err(e) = ka_pack::challenge::write(&args.content, p, f, &registry) {
                    eprintln!("{}: {e}", p.def.id);
                }
            }
            ExitCode::SUCCESS
        }
        // 1.1: a proof that strict mode can be passed, searched from the designs we have.
        "strict" => {
            let write = args.rest.iter().any(|a| a == "--write" || a == "write");
            let problems = match ka_pack::problems::load_problems_only(
                &args.content,
                &registry,
                args.problems.as_deref(),
            ) {
                Ok(p) => p,
                Err(issues) => return report(&issues),
            };
            let mut missing = 0;
            for p in &problems {
                let (found, log) = ka_pack::strict::search(p, &registry);
                println!("{}: {log}", p.def.id);
                match found {
                    Some(d) if write => {
                        if let Err(e) = ka_pack::strict::write(&args.content, p, d, &registry) {
                            eprintln!("{}: {e}", p.def.id);
                            return ExitCode::FAILURE;
                        }
                    }
                    Some(_) => {}
                    None => missing += 1,
                }
            }
            println!(
                "{} proven, {missing} without a proof",
                problems.len() - missing
            );
            ExitCode::SUCCESS
        }
        // 1.1: a design (each problem's reference, or a file) without each of its parts.
        "losses" => {
            let problems = match ka_pack::problems::load_problems_only(
                &args.content,
                &registry,
                args.problems.as_deref(),
            ) {
                Ok(p) => p,
                Err(issues) => return report(&issues),
            };
            let file = args.rest.iter().find(|a| a.ends_with(".kbarch"));
            let own = match file.map(|f| ka_pack::losses::read_design(f, &registry)) {
                Some(Err(e)) => {
                    eprintln!("{e}");
                    return ExitCode::FAILURE;
                }
                Some(Ok(d)) => Some(d),
                None => None,
            };
            for p in &problems {
                let design = own.as_ref().unwrap_or(&p.reference);
                match ka_pack::losses::report(p, design, &registry) {
                    Ok(text) => print!("{text}"),
                    Err(e) => {
                        eprintln!("{}: {e}", p.def.id);
                        return ExitCode::FAILURE;
                    }
                }
            }
            ExitCode::SUCCESS
        }
        "new" => {
            let Some(id) = args.rest.first() else {
                eprintln!("{USAGE}");
                return ExitCode::FAILURE;
            };
            match ka_pack::scaffold::new_problem(&args.content, id) {
                Ok(dir) => {
                    println!(
                        "created {} (fill in every {})",
                        dir.display(),
                        ka_pack::TODO_MARKER
                    );
                    ExitCode::SUCCESS
                }
                Err(e) => {
                    eprintln!("{e}");
                    ExitCode::FAILURE
                }
            }
        }
        // Write a `.kbpack` from problem folders, then open it the way the app does (every
        // check, the designs judged), so an author sees what an importer would.
        "pack" => {
            let (Some(only), Some(out), Some(head_path)) =
                (&args.problems, &args.out, args.rest.first())
            else {
                eprintln!("pack needs HEAD.toml --problems a,b --out FILE\n{USAGE}");
                return ExitCode::FAILURE;
            };
            let head: ka_pack::kbpack::PackHead = match std::fs::read_to_string(head_path)
                .map_err(|e| e.to_string())
                .and_then(|s| toml::from_str(&s).map_err(|e| e.to_string()))
            {
                Ok(h) => h,
                Err(e) => {
                    eprintln!("{head_path}: {e}");
                    return ExitCode::FAILURE;
                }
            };
            let dirs: Vec<PathBuf> = only
                .iter()
                .map(|id| args.content.join("problems").join(id))
                .collect();
            let sha = match ka_pack::kbpack::write_pack(&dirs, &head, out) {
                Ok(s) => s,
                Err(e) => {
                    eprintln!("{e}");
                    return ExitCode::FAILURE;
                }
            };
            let staging =
                std::env::temp_dir().join(format!("ka-pack-check-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&staging);
            let opened = ka_app::packs::PackOpener::open(
                &ka_pack::kbpack::Opener,
                out,
                &staging,
                &std::collections::BTreeSet::new(),
                env!("CARGO_PKG_VERSION"),
                &registry,
            );
            let _ = std::fs::remove_dir_all(&staging);
            match opened {
                Ok(p) => {
                    println!(
                        "wrote {} ({} problem(s), SHA-256 {sha}); it opens and judges cleanly",
                        out.display(),
                        p.problems.len()
                    );
                    ExitCode::SUCCESS
                }
                Err(issues) => {
                    for i in &issues {
                        eprintln!("  {i}");
                    }
                    eprintln!("wrote {}, but the app would refuse it", out.display());
                    ExitCode::FAILURE
                }
            }
        }
        // Judge only (no text or structure checks), for tuning a problem's designs while its
        // prose is still a draft. It proves nothing: `validate --run` is the check.
        // H8: robustness. Every test's seed comes from the problem id, so judging a copy whose
        // id carries a suffix runs the same tests on other seeds (seed 0 is the shipped one).
        "seeds" => {
            let n: usize = args
                .rest
                .iter()
                .find_map(|a| a.strip_prefix("n=").and_then(|v| v.parse().ok()))
                .unwrap_or(20);
            let mut problems = match ka_pack::problems::load_problems_only(
                &args.content,
                &registry,
                args.problems.as_deref(),
            ) {
                Ok(p) => p,
                Err(issues) => return report(&issues),
            };
            if let Ok(outages) = ka_pack::outages::load_outages(&args.content, &registry) {
                problems.extend(
                    outages
                        .iter()
                        .map(ka_pack::problems::ProblemDir::from_outage),
                );
            }
            if let Some(only) = &args.problems {
                problems.retain(|p| only.contains(&p.def.id));
            }
            let mut weak = 0;
            for p in &problems {
                // Per test: reference passes, naive fails, and the reference's worst use of
                // any of its limits (1.0 = at the limit; S7: every limit kind the verdict
                // checks, `ka_judge::limit_use`), with the kind that came closest.
                let tests = p.def.tests.len();
                let mut ref_pass = vec![0usize; tests];
                let mut naive_fail = vec![0usize; tests];
                let mut worst = vec![0.0f64; tests];
                let mut worst_kind = vec![""; tests];
                let mut naive_hidden_fail = 0usize;
                for k in 0..n {
                    let mut def = p.def.clone();
                    if k > 0 {
                        def.id = format!("{}~{k}", p.def.id);
                    }
                    let first = ka_judge::judge(&def, &p.reference, &registry, 1.0);
                    let (r, uses) = ka_judge::judge_with_margins(
                        &def,
                        &p.reference,
                        &registry,
                        first.cost_month,
                    );
                    let nv = ka_judge::judge(&def, &p.naive, &registry, first.cost_month);
                    for (i, t) in r.tests.iter().enumerate() {
                        if t.verdict == ka_judge::Verdict::Accepted {
                            ref_pass[i] += 1;
                        } else if args.verbose {
                            println!(
                                "  {} seed {k} {}: reference {:?} (p95 {:.1} ms, errors {:.3}%, lost {:.0})",
                                p.def.id,
                                t.id,
                                t.verdict,
                                t.p95_ms,
                                t.error_rate * 100.0,
                                t.lost
                            );
                        }
                        for u in uses.get(i).into_iter().flatten() {
                            if u.used > worst[i] {
                                worst[i] = u.used;
                                worst_kind[i] = u.kind;
                            }
                        }
                    }
                    for (i, t) in nv.tests.iter().enumerate() {
                        if t.verdict != ka_judge::Verdict::Accepted {
                            naive_fail[i] += 1;
                        }
                    }
                    if nv
                        .tests
                        .iter()
                        .any(|t| t.hidden && t.verdict != ka_judge::Verdict::Accepted)
                        || nv.tests.iter().all(|t| !t.hidden)
                    {
                        naive_hidden_fail += 1;
                    }
                }
                let cols = p
                    .def
                    .tests
                    .iter()
                    .enumerate()
                    .map(|(i, t)| {
                        format!(
                            "{} ref {}/{n} worst {:.0}%{} naive-fails {}/{n}",
                            t.id,
                            ref_pass[i],
                            worst[i] * 100.0,
                            kind_note(worst_kind[i]),
                            naive_fail[i]
                        )
                    })
                    .collect::<Vec<_>>()
                    .join(" | ");
                let ok = ref_pass.iter().all(|&x| x == n) && naive_hidden_fail == n;
                if !ok {
                    weak += 1;
                }
                println!(
                    "{}: {} naive fails a hidden test {naive_hidden_fail}/{n} | {cols}",
                    p.def.id,
                    if ok { "ok" } else { "WEAK" }
                );
                // N4: each twist's reference passes every test of the twist on every seed.
                for (tid, design) in &p.twist_refs {
                    let Some(tw) = p.def.twists.iter().find(|t| &t.id == tid) else {
                        continue;
                    };
                    let twisted = ka_core::twist::apply_twist(&p.def, tw);
                    let mut passed = 0usize;
                    let mut worst = 0.0f64;
                    let mut worst_kind = "";
                    for k in 0..n {
                        let mut def = twisted.clone();
                        if k > 0 {
                            def.id = format!("{}~{k}", twisted.id);
                        }
                        let first = ka_judge::judge(&def, design, &registry, 1.0);
                        let (j, uses) =
                            ka_judge::judge_with_margins(&def, design, &registry, first.cost_month);
                        if j.verdict == ka_judge::Verdict::Accepted {
                            passed += 1;
                        } else if args.verbose {
                            println!("  {} seed {k}: {}", twisted.id, ka_pack::run::summary(&j));
                        }
                        for u in uses.iter().flatten() {
                            if u.used > worst {
                                worst = u.used;
                                worst_kind = u.kind;
                            }
                        }
                    }
                    if passed < n {
                        weak += 1;
                    }
                    println!(
                        "{}: {} twist reference {passed}/{n} worst {:.0}%{}",
                        twisted.id,
                        if passed == n { "ok" } else { "WEAK" },
                        worst * 100.0,
                        kind_note(worst_kind)
                    );
                }
            }
            println!("{} problem(s), {weak} weak", problems.len());
            ExitCode::SUCCESS
        }
        "sample-check" | "sample-format" => {
            let Some(names) = &args.problems else {
                eprintln!(
                    "{cmd} needs --problems sample-a,sample-b
{USAGE}"
                );
                return ExitCode::FAILURE;
            };
            if cmd == "sample-format" {
                return match ka_pack::recorder::format_named(
                    &args.content,
                    story_folder(&args),
                    names,
                    &registry,
                ) {
                    Ok(()) => {
                        println!("formatted {} sample(s)", names.len());
                        ExitCode::SUCCESS
                    }
                    Err(e) => {
                        eprintln!("{e}");
                        ExitCode::FAILURE
                    }
                };
            }
            match ka_pack::recorder::check_named(
                &args.content,
                story_folder(&args),
                names,
                &registry,
            ) {
                Ok((lines, issues)) => {
                    for l in lines {
                        println!("{l}");
                    }
                    if issues.is_empty() {
                        println!("0 issues");
                        ExitCode::SUCCESS
                    } else {
                        for i in &issues {
                            eprintln!("  {i}");
                        }
                        eprintln!("{} issue(s)", issues.len());
                        ExitCode::FAILURE
                    }
                }
                Err(e) => {
                    eprintln!("{e}");
                    ExitCode::FAILURE
                }
            }
        }
        "sample-measure" => {
            match ka_pack::recorder::measure_samples(
                &args.content,
                story_folder(&args),
                args.problems.as_deref(),
                &registry,
            ) {
                Ok(lines) => {
                    for l in lines {
                        println!("{l}");
                    }
                    ExitCode::SUCCESS
                }
                Err(e) => {
                    eprintln!("{e}");
                    ExitCode::FAILURE
                }
            }
        }
        "sample-seeds" => {
            let n: usize = args
                .rest
                .iter()
                .find_map(|a| a.strip_prefix("n=").and_then(|v| v.parse().ok()))
                .unwrap_or(20);
            match ka_pack::recorder::seed_checks(
                &args.content,
                story_folder(&args),
                args.problems.as_deref(),
                n,
                &registry,
            ) {
                Ok(rows) => {
                    let mut weak = 0;
                    for c in &rows {
                        let ok = c.same_side == c.n;
                        if !ok {
                            weak += 1;
                        }
                        println!(
                            "{} step {} {}: {:?} written {} target {} same side {}/{} (simulated {:.4}–{:.4}){}",
                            c.sample,
                            c.step,
                            c.which,
                            c.metric,
                            c.written,
                            c.target,
                            c.same_side,
                            c.n,
                            c.min,
                            c.max,
                            if ok { "" } else { "  WEAK" }
                        );
                    }
                    println!("{} callout(s) with a target, {weak} weak", rows.len());
                    if weak == 0 {
                        ExitCode::SUCCESS
                    } else {
                        ExitCode::FAILURE
                    }
                }
                Err(e) => {
                    eprintln!("{e}");
                    ExitCode::FAILURE
                }
            }
        }
        "try" => {
            let Some(only) = &args.problems else {
                eprintln!("try needs --problems a,b\n{USAGE}");
                return ExitCode::FAILURE;
            };
            let mut problems = match ka_pack::problems::load_problems_only(
                &args.content,
                &registry,
                args.problems.as_deref(),
            ) {
                Ok(p) => p,
                Err(issues) => return report(&issues),
            };
            // M10: `outage--<id>` tries a replay (fix = reference, as it was = naive).
            match ka_pack::outages::load_outages(&args.content, &registry) {
                Ok(outages) => problems.extend(
                    outages
                        .iter()
                        .filter(|o| only.contains(&ka_core::outage::outage_problem_id(&o.def.id)))
                        .map(ka_pack::problems::ProblemDir::from_outage),
                ),
                Err(issues) => {
                    for i in &issues {
                        println!("  {i}");
                    }
                }
            }
            problems.retain(|p| only.contains(&p.def.id));
            // Per card, on every test (F4): where the money and the load go.
            for p in &problems {
                for t in &p.def.tests {
                    for (name, d) in [("reference", &p.reference), ("naive", &p.naive)] {
                        if let Ok((r, lanes)) = ka_sim::simulate_with_lanes(
                            d,
                            &registry,
                            &p.def.scenario(t),
                            ka_judge::test_seed(&p.def.id, &t.id),
                            &ka_judge::options_for(&p.def, t),
                        ) {
                            let cards = r
                                .nodes
                                .iter()
                                .map(|n| {
                                    format!(
                                        "{} ${:.0} {:.0}%{}",
                                        n.id,
                                        n.cost_month,
                                        n.utilisation * 100.0,
                                        if n.drops > 0.0 {
                                            format!(" drops {:.0}", n.drops)
                                        } else {
                                            String::new()
                                        }
                                    )
                                })
                                .collect::<Vec<_>>()
                                .join(", ");
                            println!("  {name} cards ({}): {cards}", t.id);
                            // S7: a card with partitions or shards shows how evenly they work
                            // (a hot key fills one lane while the card's average looks idle).
                            for (n, l) in r.nodes.iter().zip(&lanes) {
                                if l.len() > 1 {
                                    println!("    {}", lane_line(&n.id, l));
                                }
                            }
                        }
                    }
                }
            }
            // `try --problems a seconds`: every test's seconds with errors (or over the p95).
            if args.rest.iter().any(|a| a == "seconds") {
                for p in &problems {
                    for t in &p.def.tests {
                        for (name, d) in [("reference", &p.reference), ("naive", &p.naive)] {
                            let Ok(r) = ka_judge::run_test(&p.def, t, d, &registry) else {
                                continue;
                            };
                            let bad = r
                                .series
                                .iter()
                                .filter(|s| s.errors > 0.0 || s.p95_ms > p.def.nfr.p95_ms)
                                .map(|s| {
                                    format!(
                                        "{}:{:.0}e/{:.0}ms",
                                        s.t,
                                        100.0 * s.errors / s.requests.max(1.0),
                                        s.p95_ms
                                    )
                                })
                                .collect::<Vec<_>>()
                                .join(" ");
                            println!(
                                "  {name} {} seconds (error %/p95): {bad}{}",
                                t.id,
                                if r.conflicts > 0.0 || r.duplicates > 0.0 || r.dead_lettered > 0.0
                                {
                                    format!(
                                        " | conflicts {:.0}, duplicates {:.0}, dead-lettered {:.0}",
                                        r.conflicts, r.duplicates, r.dead_lettered
                                    )
                                } else {
                                    String::new()
                                }
                            );
                        }
                    }
                }
            }
            let issues = ka_pack::run::run_checks(&problems, &registry, true);
            for i in &issues {
                println!("  {i}");
            }
            println!("(try: designs judged only; run validate --run before committing)");
            ExitCode::SUCCESS
        }
        "migrate" => match ka_pack::migrate::rewrite(&args.content, &registry) {
            Ok((changed, total)) => {
                println!("{changed} of {total} .kbarch file(s) rewritten");
                ExitCode::SUCCESS
            }
            Err(issues) => report(&issues),
        },
        "coverage" => match ka_pack::coverage::pt_missing(&args.content, &registry) {
            // ADR 0026: every missing Portuguese twin; a non-zero count fails.
            Ok(missing) => {
                for m in &missing {
                    println!("missing {m}");
                }
                println!("pt-BR coverage: {} missing", missing.len());
                if missing.is_empty() {
                    ExitCode::SUCCESS
                } else {
                    ExitCode::FAILURE
                }
            }
            Err(issues) => report(&issues),
        },
        "lessons" => {
            let all = match ka_pack::lessons::load_lessons(&args.content) {
                Ok(l) => l,
                Err(issues) => return report(&issues),
            };
            let known = match ka_pack::lessons::known(&args.content) {
                Ok(k) => k,
                Err(issues) => return report(&issues),
            };
            let issues = ka_pack::lessons::validate_lessons(&all, &known);
            if !issues.is_empty() {
                return report(&issues);
            }
            println!(
                "{} lessons in {} modules, {} tasks, {} blueprints: valid",
                all.lessons.len(),
                all.modules.len(),
                all.tasks.len(),
                all.blueprints.len()
            );
            if args.rest.iter().any(|a| a == "check-runs") {
                let (same, issues) = ka_pack::lessons::check_runs(&all, &registry);
                println!("{same} of {} runs repeat", same + issues.len());
                if !issues.is_empty() {
                    return report(&issues);
                }
            }
            ExitCode::SUCCESS
        }
        "story" => {
            // N8: check the story's chapters (references on 20 seeds; each change bites).
            let practice = match ka_pack::practice::load_practice(&args.content, &registry) {
                Ok(p) => p,
                Err(issues) => return report(&issues),
            };
            let Some(story) = &practice.story else {
                eprintln!("no content/story/story.toml");
                return ExitCode::FAILURE;
            };
            let drills = practice.gamedays.iter().map(|g| g.def.id.clone()).collect();
            let mut issues = ka_pack::growth::validate_story(story, &practice.sample_ids, &drills);
            if issues.is_empty() {
                let (found, details) = ka_pack::growth::check_story(story, &registry, false);
                for d in details {
                    println!("{d}");
                }
                issues.extend(found);
            }
            if issues.is_empty() {
                println!(
                    "story {}: {} chapter(s) valid, judged",
                    story.def.id,
                    story.def.chapters.len()
                );
                ExitCode::SUCCESS
            } else {
                report(&issues)
            }
        }
        "flaws" => {
            // Find the flaw: the drills (all, or --problems a,b), judged and measured.
            let mut flaws = match ka_pack::flaws::load_flaws(&args.content, &registry) {
                Ok(f) => f,
                Err(issues) => return report(&issues),
            };
            let mut issues = ka_pack::flaws::validate_flaws(&flaws, &registry);
            flaws.retain(|f| args.problems.as_ref().is_none_or(|p| p.contains(&f.def.id)));
            for f in &flaws {
                println!("{}", f.def.id);
                let (found, warnings, details) = ka_pack::flaws::check_flaw(f, &registry);
                for l in warnings.iter().chain(&details) {
                    println!("{l}");
                }
                issues.extend(found);
            }
            if issues.is_empty() {
                println!("{} drill(s) valid, judged", flaws.len());
                return ExitCode::SUCCESS;
            }
            report(&issues)
        }
        "gameday" => {
            // N7: check game-day drills (all, or --problems a,b), or try one with actions:
            // `ka-pack gameday --problems <id> try <mitigation>@<seconds after onset> …`.
            let outages = match ka_pack::outages::load_outages(&args.content, &registry) {
                Ok(o) => o,
                Err(issues) => return report(&issues),
            };
            let drills = match ka_pack::gamedays::load_gamedays(&args.content) {
                Ok(d) => d,
                Err(issues) => return report(&issues),
            };
            let picked: Vec<_> = drills
                .iter()
                .filter(|d| args.problems.as_ref().is_none_or(|p| p.contains(&d.def.id)))
                .cloned()
                .collect();
            let issues = ka_pack::gamedays::validate_gamedays(&picked, &outages);
            if !issues.is_empty() {
                return report(&issues);
            }
            if args.rest.first().map(String::as_str) == Some("try") {
                let Some(d) = picked.first() else {
                    eprintln!("gameday try: name one drill with --problems");
                    return ExitCode::FAILURE;
                };
                let doc = match ka_pack::gamedays::drill_doc(d, &outages) {
                    Ok(doc) => doc,
                    Err(e) => {
                        eprintln!("{e}");
                        return ExitCode::FAILURE;
                    }
                };
                let seed: u32 = 0;
                let onset = ka_core::gameday::onset_s(&d.def, u64::from(seed));
                let actions: Vec<ka_core::gameday::DrillAction> = args.rest[1..]
                    .iter()
                    .filter_map(|a| {
                        let (m, t) = a.split_once('@')?;
                        Some(ka_core::gameday::DrillAction {
                            at_s: onset + t.parse::<f64>().ok()?,
                            mitigation: m.to_owned(),
                        })
                    })
                    .collect();
                match ka_judge::gameday::run_drill(&doc, seed, &actions, &registry) {
                    Ok(r) => {
                        for s in &r.series {
                            let busy: Vec<String> = s
                                .busy
                                .iter()
                                .map(|(k, b)| format!("{k:?} {:.0}%", b * 100.0))
                                .collect();
                            println!(
                                "{:>4}s req {:>8.0} err {:>6.2}% p95 {:>8.1} ms  {}{}",
                                s.t,
                                s.requests,
                                if s.requests > 0.0 {
                                    s.errors / s.requests * 100.0
                                } else {
                                    0.0
                                },
                                s.p95_ms,
                                busy.join(", "),
                                if s.down.is_empty() {
                                    String::new()
                                } else {
                                    format!("  DOWN {:?}", s.down)
                                }
                            );
                        }
                        println!(
                            "alerts: {:?}",
                            r.alerts
                                .iter()
                                .map(|a| (a.id.as_str(), a.at_s))
                                .collect::<Vec<_>>()
                        );
                        println!("score: {:?}", r.score);
                        return ExitCode::SUCCESS;
                    }
                    Err(e) => {
                        eprintln!("{e}");
                        return ExitCode::FAILURE;
                    }
                }
            }
            let mut all = Vec::new();
            for d in &picked {
                let (found, details) = ka_pack::gamedays::check_drill(d, &outages, &registry, true);
                println!(
                    "{}: {}",
                    d.def.id,
                    if found.is_empty() { "ok" } else { "FAILED" }
                );
                for line in details {
                    println!("{line}");
                }
                all.extend(found);
            }
            if all.is_empty() {
                println!("{} drill(s) valid, judged", picked.len());
                ExitCode::SUCCESS
            } else {
                report(&all)
            }
        }
        "validate" => {
            let kind = args.kind.as_deref();
            if let Some(k) = kind
                && !["problems", "samples", "guide", "practice", "review"].contains(&k)
            {
                eprintln!("--kind {k}: one of problems, samples, guide, practice, review");
                return ExitCode::FAILURE;
            }
            // A9: the AI review prompts. Checked silently in a full run (its output is guarded).
            if kind.is_none() || kind == Some("review") {
                let issues = ka_pack::review::check_prompts(&args.content);
                if !issues.is_empty() {
                    return report(&issues);
                }
                if kind == Some("review") {
                    println!("{} prompt(s) valid", ka_review::prompts::expected().len());
                    return ExitCode::SUCCESS;
                }
            }
            let mut problems = match load_problems(&args.content, &registry) {
                Ok(p) => p,
                Err(issues) => return report(&issues),
            };
            // Samples and concept cards (the same story format) read the full problem list
            // (their runs name problem tests).
            let check_samples = |problems: &[ka_pack::ProblemDir]| -> Result<usize, ExitCode> {
                let samples = load_samples(&args.content, &registry).map_err(|i| report(&i))?;
                let concepts =
                    ka_pack::load_concepts(&args.content, &registry).map_err(|i| report(&i))?;
                let mut issues = validate_samples(&samples, problems, &registry);
                issues.extend(ka_pack::validate_concepts(&concepts, problems, &registry));
                if issues.is_empty() && args.run {
                    for stories in [&samples, &concepts] {
                        issues.extend(ka_pack::samples::check_callouts(
                            stories,
                            problems,
                            &registry,
                            args.verbose,
                        ));
                    }
                }
                if issues.is_empty() && !concepts.is_empty() {
                    println!("{} concept card(s) valid", concepts.len());
                }
                if issues.is_empty() {
                    Ok(samples.len())
                } else {
                    Err(report(&issues))
                }
            };
            // The Guide and the patterns read the problem list (practice links) and need no
            // simulation.
            let check_guide = |problems: &[ka_pack::ProblemDir]| -> Result<usize, ExitCode> {
                let guide = load_guide(&args.content).map_err(|i| report(&i))?;
                let patterns = ka_pack::patterns::load_patterns(&args.content, &registry)
                    .map_err(|i| report(&i))?;
                let mut issues = validate_guide(&guide, problems, &registry);
                issues.extend(ka_pack::patterns::validate_patterns(
                    &patterns, problems, &registry,
                ));
                let flows = ka_pack::decide::load_decide(&args.content).map_err(|i| report(&i))?;
                let glossary =
                    ka_pack::decide::load_glossary(&args.content).map_err(|i| report(&i))?;
                issues.extend(ka_pack::decide::validate_decide(&flows));
                issues.extend(ka_pack::decide::validate_glossary(
                    &glossary,
                    &ka_pack::decide::corpus(&args.content),
                ));
                if issues.is_empty() {
                    println!(
                        "{} pattern(s), {} decision guide(s), {} glossary term(s) valid",
                        patterns.len(),
                        flows.len(),
                        glossary.len()
                    );
                }
                if !issues.is_empty() {
                    return Err(report(&issues));
                }
                if args.verbose {
                    for (kind, url) in ka_pack::guide::unchecked_sources(&guide) {
                        println!("unchecked source: {kind} {url}");
                    }
                }
                Ok(guide.len())
            };
            // Practice content (numbers, drills, paths): structural, plus `--run` for drills.
            let check_practice = |problems: &[ka_pack::ProblemDir]| -> Result<String, ExitCode> {
                let practice = ka_pack::practice::load_practice(&args.content, &registry)
                    .map_err(|i| report(&i))?;
                let issues = ka_pack::practice::validate_practice(&practice, problems, &registry);
                if !issues.is_empty() {
                    return Err(report(&issues));
                }
                if args.run {
                    let issues =
                        ka_pack::practice::run_practice(&practice, &registry, args.verbose);
                    if !issues.is_empty() {
                        return Err(report(&issues));
                    }
                }
                Ok(ka_pack::practice::summary(&practice))
            };
            if kind == Some("practice") {
                return match check_practice(&problems) {
                    Ok(line) => {
                        println!("{line}");
                        ExitCode::SUCCESS
                    }
                    Err(code) => code,
                };
            }
            if kind == Some("guide") {
                return match check_guide(&problems) {
                    Ok(n) => {
                        println!("{n} guide entr(ies) valid");
                        ExitCode::SUCCESS
                    }
                    Err(code) => code,
                };
            }
            if kind == Some("samples") {
                return match check_samples(&problems) {
                    Ok(n) => {
                        println!(
                            "{n} sample(s) valid{}",
                            if args.run { ", callouts checked" } else { "" }
                        );
                        ExitCode::SUCCESS
                    }
                    Err(code) => code,
                };
            }
            // Everything (no --kind, no --problems): the samples too.
            let (samples, guide) = if kind.is_none() && args.problems.is_none() {
                let s = match check_samples(&problems) {
                    Ok(n) => n,
                    Err(code) => return code,
                };
                let g = match check_guide(&problems) {
                    Ok(n) => n,
                    Err(code) => return code,
                };
                match check_practice(&problems) {
                    Ok(line) => println!("{line}"),
                    Err(code) => return code,
                }
                (Some(s), Some(g))
            } else {
                (None, None)
            };
            if let Some(only) = &args.problems {
                problems.retain(|p| only.contains(&p.def.id));
                if problems.len() != only.len() {
                    eprintln!("some of {only:?} don't exist");
                    return ExitCode::FAILURE;
                }
            }
            let mut issues = validate_problems(&problems, &registry);
            issues.extend(ka_pack::problems::all_asked(&problems));
            if !issues.is_empty() {
                return report(&issues);
            }
            if args.run {
                let issues = ka_pack::run::run_checks(&problems, &registry, args.verbose);
                if !issues.is_empty() {
                    return report(&issues);
                }
            }
            println!(
                "{} problem(s) valid{}",
                problems.len(),
                if args.run { ", judged" } else { "" }
            );
            if let Some(n) = samples {
                println!(
                    "{n} sample(s) valid{}",
                    if args.run { ", callouts checked" } else { "" }
                );
            }
            if let Some(n) = guide {
                println!("{n} guide entr(ies) valid");
            }
            ExitCode::SUCCESS
        }
        "build" => {
            let Some(out) = &args.out else {
                eprintln!("build needs --out FILE\n{USAGE}");
                return ExitCode::FAILURE;
            };
            let data = match build_content(&args.content, &registry) {
                Ok(d) => d,
                Err(issues) => return report(&issues),
            };
            match write_db(out, &data) {
                Ok(()) => {
                    println!(
                        "wrote {} ({} problems, {} samples)",
                        out.display(),
                        data.problems.len(),
                        data.samples.len()
                    );
                    ExitCode::SUCCESS
                }
                Err(e) => {
                    eprintln!("{e}");
                    ExitCode::FAILURE
                }
            }
        }
        _ => {
            eprintln!("unknown command {cmd}\n{USAGE}");
            ExitCode::FAILURE
        }
    }
}

/// S7: the limit kind a `seeds` worst-% belongs to, as " (kind)" (nothing when no limit
/// was used).
fn kind_note(kind: &str) -> String {
    if kind.is_empty() {
        String::new()
    } else {
        format!(" ({kind})")
    }
}

/// S7: one card's lanes for `try`: the busiest three, the mean, and how many are idle.
fn lane_line(id: &str, lanes: &[f64]) -> String {
    let mut by_busy: Vec<(usize, f64)> = lanes.iter().copied().enumerate().collect();
    by_busy.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
    let top = by_busy
        .iter()
        .take(3)
        .map(|(i, u)| format!("#{i} {:.0}%", u * 100.0))
        .collect::<Vec<_>>()
        .join(", ");
    let mean = lanes.iter().sum::<f64>() / lanes.len() as f64;
    let idle = lanes.iter().filter(|u| **u < 0.01).count();
    format!(
        "{id} lanes ({}): busiest {top}; mean {:.0}%; idle {idle}",
        lanes.len(),
        mean * 100.0
    )
}

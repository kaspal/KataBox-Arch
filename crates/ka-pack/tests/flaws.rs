//! "Which one?" (1.1): the three drills hold, and the checks notice when one does not.

use std::path::Path;

use ka_pack::flaws::{FlawDir, check_flaw, flaw_doc, load_flaws, validate_flaws};

fn flaws() -> Vec<FlawDir> {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../content");
    load_flaws(&root, &ka_core::registry()).unwrap()
}

/// One test for each drill, so they run side by side.
fn holds(id: &str) {
    let r = ka_core::registry();
    let all = flaws();
    let f = all.iter().find(|f| f.def.id == id).unwrap();
    let (issues, warnings, _) = check_flaw(f, &r);
    assert!(issues.is_empty(), "{issues:?}");
    assert!(warnings.is_empty(), "{warnings:?}");
    let doc = flaw_doc(f, &r).unwrap();
    let (w, m) = (f.def.which.as_ref().unwrap(), doc.which.unwrap());
    assert_eq!(m.failed.len(), w.parts.len());
    assert_eq!(m.calm_failed, 0.0, "the page says that nothing fails");
    let worst = m.failed.iter().copied().fold(0.0, f64::max);
    assert!(m.mended_failed * 3.0 < worst, "the repair shows");
    assert!(m.mended_cost >= m.cost, "the page speaks of more money");
}

#[test]
fn one_front_door_has_one_part_to_find_and_a_repair_that_holds() {
    holds("one-front-door");
}

#[test]
fn bored_database_has_one_part_to_find_and_a_repair_that_holds() {
    holds("bored-database");
}

#[test]
fn two_zones_has_one_part_to_find_and_a_repair_that_holds() {
    holds("two-zones");
}

#[test]
fn every_which_one_drill_is_checked_above() {
    let all = flaws();
    assert!(validate_flaws(&all, &ka_core::registry()).is_empty());
    let ids: Vec<_> = all
        .iter()
        .filter(|f| f.def.which.is_some())
        .map(|f| f.def.id.as_str())
        .collect();
    assert_eq!(ids, ["bored-database", "one-front-door", "two-zones"]);
}

/// The ten older drills work as before: no "Which one?" and no new texts.
#[test]
fn the_older_drills_stay_as_they_were() {
    let old: Vec<_> = flaws().into_iter().filter(|f| f.def.number <= 10).collect();
    assert_eq!(old.len(), 10);
    assert!(
        old.iter()
            .all(|f| f.def.which.is_none() && f.hints_pt.is_empty())
    );
}

#[test]
fn a_drill_with_a_wrong_answer_or_a_missing_text_is_refused() {
    let r = ka_core::registry();
    let good = flaws()
        .into_iter()
        .find(|f| f.def.id == "one-front-door")
        .unwrap();
    let wrong = |change: &dyn Fn(&mut FlawDir)| {
        let mut f = good.clone();
        change(&mut f);
        let mut issues = validate_flaws(std::slice::from_ref(&f), &r);
        if issues.is_empty() {
            issues = check_flaw(&f, &r).0;
        }
        issues
            .iter()
            .map(|i| i.message.clone())
            .collect::<Vec<_>>()
            .join("\n")
    };
    let answer = wrong(&|f| f.def.which.as_mut().unwrap().answer = "db".into());
    assert!(
        answer.contains("the answer must stop the design"),
        "{answer}"
    );
    let text = wrong(&|f| f.def.which.as_mut().unwrap().parts[1].say.pt.clear());
    assert!(text.contains("which.app-1.say.pt"), "{text}");
    let row = wrong(&|f| {
        f.def.which.as_mut().unwrap().parts.pop();
    });
    assert!(
        row.contains("`db-replica` can be lost, but has no row"),
        "{row}"
    );
    let hints = wrong(&|f| f.hints_pt.clear());
    assert!(hints.contains("hints.pt.md"), "{hints}");
}

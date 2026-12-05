//! ADR 0026: Brazilian Portuguese coverage of the problem briefs, twists, game days and the
//! story. Each text with a Spanish twin should have a Portuguese one; a missing one still
//! works (the app shows the English), so this is a report, and the shipped content keeps it
//! at zero (a test checks it).

use std::path::Path;

use ka_core::registry::Registry;

use crate::Issue;

/// Every Portuguese text the content lacks, one line each (`<where>: <field>`), in order.
pub fn pt_missing(root: &Path, registry: &Registry) -> Result<Vec<String>, Vec<Issue>> {
    let mut out = Vec::new();
    let mut need = |place: &str, field: &str, es: &str, pt: &str| {
        if !es.is_empty() && pt.is_empty() {
            out.push(format!("{place}: {field}"));
        }
    };
    for p in crate::problems::load_problems(root, registry)? {
        let place = p.dir.as_str();
        let d = &p.def;
        need(place, "title_pt", &d.title_es, &d.title_pt);
        need(place, "teaches_pt", &d.teaches_es, &d.teaches_pt);
        need(place, "statement.pt.md", &p.statement_es, &p.statement_pt);
        need(place, "editorial.pt.md", &p.editorial_es, &p.editorial_pt);
        if !p.hints_es.is_empty() && p.hints_pt.is_empty() {
            need(place, "hints.pt.md", "x", "");
        }
        for t in &d.tests {
            need(
                place,
                &format!("tests.{}.name_pt", t.id),
                &t.name_es,
                &t.name_pt,
            );
        }
        for r in &d.request_types {
            need(
                place,
                &format!("request_types.{}.name_pt", r.id),
                r.name_es.as_deref().unwrap_or(""),
                r.name_pt.as_deref().unwrap_or(""),
            );
        }
        for tw in &d.twists {
            need(
                place,
                &format!("twist.{}.title_pt", tw.id),
                &tw.title_es,
                &tw.title_pt,
            );
            need(
                place,
                &format!("twist.{}.brief_pt", tw.id),
                &tw.brief_es,
                &tw.brief_pt,
            );
            for t in &tw.tests {
                let f = format!("twist.{}.tests.{}.name_pt", tw.id, t.id);
                need(place, &f, &t.name_es, &t.name_pt);
            }
        }
    }
    for f in crate::gamedays::load_gamedays(root)? {
        let place = f.path.as_str();
        let d = &f.def;
        need(place, "title_pt", &d.title_es, &d.title_pt);
        need(place, "brief_pt", &d.brief_es, &d.brief_pt);
        need(place, "runbook_pt", &d.runbook_es, &d.runbook_pt);
        for a in &d.alerts {
            need(
                place,
                &format!("alerts.{}.name_pt", a.id),
                &a.name_es,
                a.name_pt.as_deref().unwrap_or(""),
            );
        }
        for m in &d.mitigations {
            need(
                place,
                &format!("mitigations.{}.name_pt", m.id),
                &m.name_es,
                m.name_pt.as_deref().unwrap_or(""),
            );
        }
    }
    if let Some(s) = crate::growth::load_story(root, registry)? {
        let d = &s.def;
        let place = "story";
        need(place, "title_pt", &d.title_es, &d.title_pt);
        need(place, "intro_pt", &d.intro_es, &d.intro_pt);
        for ch in &d.chapters {
            let c = &ch.change;
            need(
                place,
                &format!("{}.headline_pt", c.id),
                &ch.headline_es,
                &ch.headline_pt,
            );
            need(
                place,
                &format!("{}.title_pt", c.id),
                &c.title_es,
                &c.title_pt,
            );
            need(
                place,
                &format!("{}.brief_pt", c.id),
                &c.brief_es,
                &c.brief_pt,
            );
        }
    }
    Ok(out)
}

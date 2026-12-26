//! A9.4 interviewer tests: the clock and its phases, pauses, turns with the design (full, then a
//! diff), the 40-question cap, the end on the judge's submission and the debrief's links.

use super::*;
use ka_review::contract::Phase;

fn turn_json(say: &str, phase: &str, highlight: &[&str], done: bool) -> String {
    json!({"say": say, "phase": phase, "highlight": highlight, "done": done}).to_string()
}

fn debrief_json(target: Value) -> String {
    let s = |n: u8| json!({"score": n, "why": "Because."});
    json!({
        "phases": [{"phase": "requirements", "note": "Asked good questions."}],
        "rubric": {"scalability": s(3), "reliability": s(2), "cost": s(4), "simplicity": s(4)},
        "strengths": ["Talked it through."],
        "practise": [{"text": "Try it.", "target": target}]
    })
    .to_string()
}

/// The user text of the last request the stub received.
fn last_user_text(s: &Stub) -> String {
    let seen = s.seen.lock().unwrap();
    let req = seen.last().unwrap();
    let body = &req[req.find("\r\n\r\n").unwrap() + 4..];
    let v: Value = serde_json::from_str(body).unwrap();
    let msgs = v["messages"].as_array().unwrap();
    msgs.last().unwrap()["content"]
        .as_str()
        .unwrap()
        .to_string()
}

#[test]
fn the_clock_runs_through_five_phases_in_45_minutes() {
    let m = 60_000;
    assert_eq!(interview::total_ms(), 45 * m);
    assert_eq!(interview::phase_at(0), (Phase::Requirements, 5 * m));
    assert_eq!(interview::phase_at(5 * m), (Phase::Estimates, 5 * m));
    assert_eq!(interview::phase_at(12 * m), (Phase::Design, 18 * m));
    assert_eq!(interview::phase_at(30 * m), (Phase::DeepDive, 10 * m));
    assert_eq!(interview::phase_at(44 * m), (Phase::WrapUp, m));
    assert_eq!(interview::phase_at(50 * m), (Phase::WrapUp, 0));
}

#[tokio::test]
async fn an_interview_needs_ai_and_a_set_1_or_2_problem() {
    let app = app_with_keys().await;
    assert_eq!(
        code(app.ai_interview_start("demo".into(), "en".into()).await),
        AppErrorCode::AiNotConfigured
    );
    let s = stub(vec![]);
    use_stub(&app, &s).await;
    assert_eq!(
        code(app.ai_interview_start("nope".into(), "en".into()).await),
        AppErrorCode::InvalidInput
    );
    assert_eq!(
        code(app.ai_interview_start("demo".into(), "xx".into()).await),
        AppErrorCode::InvalidInput
    );
    // Starting sends nothing.
    let i = app
        .ai_interview_start("demo".into(), "en".into())
        .await
        .unwrap();
    assert_eq!(s.hits.load(Ordering::SeqCst), 0);
    assert_eq!((i.questions, i.max_questions), (0, 40));
    assert_eq!(i.phase, Phase::Requirements);
    assert!(!i.paused && !i.finished && i.turns.is_empty());
}

#[tokio::test]
async fn turns_send_the_design_and_its_changes_and_keep_the_transcript() {
    let s = stub(vec![
        (
            200,
            chat(&turn_json("Who uses it?", "requirements", &[], false)),
            0,
        ),
        (
            200,
            chat(&turn_json(
                "What if this card fails?",
                "design",
                &["db"],
                false,
            )),
            0,
        ),
    ]);
    let app = app_with_keys().await;
    use_stub(&app, &s).await;
    let i = app
        .ai_interview_start("demo".into(), "en".into())
        .await
        .unwrap();
    // The opening turn: no answer yet, the design in full.
    let i = app
        .ai_interview_turn(i.id, String::new(), design(), 1)
        .await
        .unwrap();
    assert_eq!(i.questions, 1);
    assert_eq!(i.turns[0].text, "Who uses it?");
    assert!(i.turns[0].ai);
    let first = last_user_text(&s);
    assert!(first.contains("The candidate is ready to start."));
    assert!(first.contains("Design (JSON):"));
    assert!(first.contains("Phase: requirements."));
    // An empty answer after the opening is refused, and nothing is sent.
    assert_eq!(
        code(app.ai_interview_turn(i.id, "  ".into(), design(), 2).await),
        AppErrorCode::InvalidInput
    );
    assert_eq!(s.hits.load(Ordering::SeqCst), 1);
    // Later turns send the full design again (the ids stay known), then the change.
    let mut d = design();
    d.nodes[1].label = "API".into();
    let i = app
        .ai_interview_turn(i.id, "Shoppers, about a million a day.".into(), d, 3)
        .await
        .unwrap();
    assert_eq!(i.questions, 2);
    let words: Vec<(bool, &str)> = i.turns.iter().map(|t| (t.ai, t.text.as_str())).collect();
    assert_eq!(
        words,
        [
            (true, "Who uses it?"),
            (false, "Shoppers, about a million a day."),
            (true, "What if this card fails?")
        ]
    );
    assert_eq!(i.turns[2].highlight, ["db"]);
    // The model said "design", but the clock leads: its turn is filed under the clock's phase.
    assert_eq!(i.turns[2].phase, Phase::Requirements);
    let second = last_user_text(&s);
    assert!(second.contains("Design (JSON):"));
    assert!(second.contains("Design changes since your last turn"));
    assert!(second.contains("Shoppers, about a million a day."));
    // It reads back the same.
    assert_eq!(app.ai_interview(i.id).await.unwrap().turns, i.turns);
    let list = app.ai_interviews().await.unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!((list[0].questions, list[0].has_debrief), (2, false));
}

#[tokio::test]
async fn a_highlight_must_name_a_card_of_the_design() {
    let s = stub(vec![
        (
            200,
            chat(&turn_json("Look here.", "design", &["ghost"], false)),
            0,
        ),
        (
            200,
            chat(&turn_json("Look here.", "design", &["ghost"], false)),
            0,
        ),
    ]);
    let app = app_with_keys().await;
    use_stub(&app, &s).await;
    let i = app
        .ai_interview_start("demo".into(), "en".into())
        .await
        .unwrap();
    assert_eq!(
        code(
            app.ai_interview_turn(i.id, String::new(), design(), 1)
                .await
        ),
        AppErrorCode::AiInvalidOutput
    );
    // Nothing was stored; the opening can be tried again.
    assert!(app.ai_interview(i.id).await.unwrap().turns.is_empty());
}

#[tokio::test]
async fn pauses_stop_the_clock_and_block_turns() {
    let app = app_with_keys().await;
    let s = stub(vec![]);
    use_stub(&app, &s).await;
    let i = app
        .ai_interview_start("demo".into(), "en".into())
        .await
        .unwrap();
    let p = app.ai_interview_pause(i.id, true).await.unwrap();
    assert!(p.paused);
    assert_eq!(p.pauses.len(), 1);
    // Pausing twice changes nothing.
    assert_eq!(
        app.ai_interview_pause(i.id, true)
            .await
            .unwrap()
            .pauses
            .len(),
        1
    );
    assert_eq!(
        code(
            app.ai_interview_turn(i.id, String::new(), design(), 1)
                .await
        ),
        AppErrorCode::InvalidInput
    );
    assert_eq!(s.hits.load(Ordering::SeqCst), 0);
    let r = app.ai_interview_pause(i.id, false).await.unwrap();
    assert!(!r.paused);
    assert!(r.pauses[0].to.is_some());
}

#[tokio::test]
async fn move_on_starts_the_next_phase_and_the_interviewer_hears_it() {
    let s = stub(vec![
        (
            200,
            chat(&turn_json("Who uses it?", "requirements", &[], false)),
            0,
        ),
        (
            200,
            chat(&turn_json("How many?", "requirements", &[], false)),
            0,
        ),
    ]);
    let app = app_with_keys().await;
    use_stub(&app, &s).await;
    let m = 60_000;
    let i = app
        .ai_interview_start("demo".into(), "en".into())
        .await
        .unwrap();
    app.ai_interview_turn(i.id, String::new(), design(), 1)
        .await
        .unwrap();
    // A pause before and one after: the jump is kept beside them.
    app.ai_interview_pause(i.id, true).await.unwrap();
    assert_eq!(
        code(app.ai_interview_move_on(i.id).await),
        AppErrorCode::InvalidInput
    );
    app.ai_interview_pause(i.id, false).await.unwrap();
    let on = app.ai_interview_move_on(i.id).await.unwrap();
    assert_eq!(on.phase, Phase::Estimates);
    assert!(on.phase_left_ms > 4 * m && on.total_left_ms <= 40 * m);
    app.ai_interview_pause(i.id, true).await.unwrap();
    let on = app.ai_interview_pause(i.id, false).await.unwrap();
    assert_eq!((on.phase, on.pauses.len()), (Phase::Estimates, 2));
    // Nothing was sent for it; the next turn says it, and is filed under the new phase.
    assert_eq!(s.hits.load(Ordering::SeqCst), 1);
    let on = app
        .ai_interview_turn(i.id, "Shoppers.".into(), design(), 2)
        .await
        .unwrap();
    assert!(last_user_text(&s).contains("Phase: estimates. It has just begun"));
    assert_eq!(on.turns[2].phase, Phase::Estimates);
    for next in [Phase::Design, Phase::DeepDive, Phase::WrapUp] {
        assert_eq!(app.ai_interview_move_on(i.id).await.unwrap().phase, next);
    }
    assert_eq!(
        code(app.ai_interview_move_on(i.id).await),
        AppErrorCode::InvalidInput
    );
}

#[tokio::test]
async fn done_ends_the_turns_and_the_debrief_follows_the_submission() {
    let s = stub(vec![
        (
            200,
            chat(&turn_json(
                "Thanks, submit when ready.",
                "wrap_up",
                &[],
                true,
            )),
            0,
        ),
        (
            200,
            chat(&debrief_json(json!({"type": "problem", "id": "nope"}))),
            0,
        ),
        (
            200,
            chat(&debrief_json(json!({"type": "problem", "id": "nope"}))),
            0,
        ),
        (
            200,
            chat(&debrief_json(json!({"type": "problem", "id": "demo"}))),
            0,
        ),
    ]);
    let app = app_with_keys().await;
    use_stub(&app, &s).await;
    let i = app
        .ai_interview_start("demo".into(), "en".into())
        .await
        .unwrap();
    app.ai_interview_pause(i.id, true).await.unwrap();
    app.ai_interview_pause(i.id, false).await.unwrap();
    let i = app
        .ai_interview_turn(i.id, String::new(), design(), 1)
        .await
        .unwrap();
    assert!(i.finished);
    assert!(i.turns[0].done);
    assert_eq!(
        code(
            app.ai_interview_turn(i.id, "More?".into(), design(), 2)
                .await
        ),
        AppErrorCode::InvalidInput
    );
    // The judge's Submit, then the debrief on that submission.
    let (def, ref_cost) = app.problem_for_judging("demo").await.unwrap();
    let j = judge_design(&def, &design(), app.registry(), ref_cost);
    let sub = app
        .record_submission(&design(), j, "2026-12-06")
        .await
        .unwrap();
    // A link to a problem that doesn't exist fails validation (after one repair turn), and the
    // interview still ends on the submission so the debrief can be asked again.
    assert_eq!(
        code(app.ai_interview_debrief(i.id, sub.submission_id, 3).await),
        AppErrorCode::AiInvalidOutput
    );
    let ended = app.ai_interview(i.id).await.unwrap();
    assert_eq!(ended.submission_id, Some(sub.submission_id));
    assert!(ended.ended_at.is_some() && ended.debrief.is_none());
    let done = app
        .ai_interview_debrief(i.id, sub.submission_id, 4)
        .await
        .unwrap();
    let d = done.debrief.as_ref().unwrap();
    assert_eq!(d.rubric.reliability.score, 2);
    // The debrief heard the transcript and the pause.
    let text = last_user_text(&s);
    assert!(text.contains("Thanks, submit when ready."));
    assert!(text.contains("paused 1 time(s)"));
    // Asking again returns the stored debrief without a request.
    let hits = s.hits.load(Ordering::SeqCst);
    let again = app
        .ai_interview_debrief(i.id, sub.submission_id, 5)
        .await
        .unwrap();
    assert_eq!(again.debrief, done.debrief);
    assert_eq!(s.hits.load(Ordering::SeqCst), hits);
    assert!(app.ai_interviews().await.unwrap()[0].has_debrief);
    // The score is the judge's, untouched.
    let stored = app
        .user
        .submission(sub.submission_id)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(stored.summary.score, i64::from(sub.judgement.score.total));
}

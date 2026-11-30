# ADR 0022: Classroom mode (N6)

- Status: accepted (N6, 2026-11-30)

## Context
Teachers asked for a way to set work and see results, like KataBox's classroom mode, without a server, accounts or
network (the app never sends anything). N6 does it with files a teacher and students exchange however they like.

## Decision
- **Two file formats**, both JSON with a `format` name and a `version` (1). Readers are strict: `deny_unknown_fields`,
  a 16 MB cap, and refusal of a newer version (`newer_file_schema`).
  - **Assignment (`.kbclass`):**
    - an id chosen by the app (`<slug>-<ms>`), a title, a note and an optional due date (shown, not enforced: no
      file carries a trusted clock);
    - 1–40 problem ids: built-in, pack (`<pack>--<id>`) or twist (`<problem>~<twist>`);
    - optional lesson ids.
  - **Hand-in (`.kbhandin`):**
    - the assignment's id and title, the student's typed name and when it was written;
    - per solved problem: the student's best accepted design and what it measured (verdict, score, p95, error rate,
      monthly cost).
- **Hand-ins are judged again.**
  - On import, every design goes through the `.kbarch` reader's checks and is judged on the teacher's machine with
    the same deterministic judge.
  - The results table shows the teacher's own judgement.
  - A claim that doesn't match marks the hand-in "claims differ". Same verdict and score are required, and the
    numbers must agree within rounding. The verdict is never taken from the file.
  - A hand-in for an assignment this teacher didn't write is refused, and so is an entry for a problem outside it.
- **Names are not identities.** There are no accounts, so the student's name is whatever they type. A newer hand-in
  from the same name replaces the older one.
- **Storage:** `user.db` migration 0009 adds:
  - `class_assignments` (id, role `student` | `teacher`, body, added_at);
  - `class_handins` (assignment, student, body, the app's results, verified, written_at, added_at).
  - Seeds and the upgrade test are in `migration_tests.rs`.
- **Problems a student lacks** (a pack not installed) stay in the list, marked "not installed here", so the pack can
  be installed afterwards.
- **Dialogs are opened in Rust.** Assignment save and open use `.kbclass`; hand-in save uses `.kbhandin`; hand-ins
  import as a multi-pick of up to 200 files, each with its own result row. The UI never names a path.
- **The UI** (`/classroom`, reached from Problems and the command palette) has Student and Teacher tabs.
  - Every state is said in words with an icon: solved, attempted, not started; verified or claims differ.
  - Strings are in English, Spanish and pt-BR.

## Consequences
- Anyone can write a hand-in by hand. What they can't do is make a design earn more than it does: the table is the
  teacher's judgement. Copying a classmate's design is not detectable, as on paper.
- The judge must stay deterministic across machines and versions for "verified" to mean anything. A hand-in made by an
  older version whose numbers have since changed shows "claims differ", and the table still shows today's numbers.
- No network, no new dependency, no CSP or capability change.

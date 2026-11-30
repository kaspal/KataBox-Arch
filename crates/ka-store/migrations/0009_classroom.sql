-- user.db v9 (KataBox Arch, N6): classroom mode. Released migrations are never edited; add a new file.

-- Assignments: the ones a student imported, and the ones a teacher wrote. `body` is the
-- assignment file's JSON as checked by the app.
CREATE TABLE class_assignments (
    id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('student', 'teacher')),
    body TEXT NOT NULL,
    added_at INTEGER NOT NULL,
    PRIMARY KEY (id, role)
);

-- Hand-ins a teacher imported, one per student and assignment (a newer one replaces it).
-- `results` is the app's own judgement of every design (JSON); `verified` is 1 when every
-- claim in the file matched it.
CREATE TABLE class_handins (
    assignment_id TEXT NOT NULL,
    student TEXT NOT NULL,
    body TEXT NOT NULL,
    results TEXT NOT NULL,
    verified INTEGER NOT NULL,
    written_at INTEGER NOT NULL,
    added_at INTEGER NOT NULL,
    PRIMARY KEY (assignment_id, student)
);

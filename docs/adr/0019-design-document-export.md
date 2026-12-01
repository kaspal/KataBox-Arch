# ADR 0019: Design document export (N3)

- Status: accepted (N3, 2026-11-30)

## Context
N3 turns any design into a document to keep or share: the diagram, the requirements, what the design measured, what
each card costs, the trade-offs and the open risks. It comes as Markdown or as a PDF.

## Decision
- **Rust measures; the UI writes the words.**
  - `design_doc` (ka-app) judges the design on every test of its problem, or runs it on the Sandbox's normal traffic
    when there is no problem. It returns structured data: the problem's NFRs and traffic mix, each card's cost and
    busy share on the first test, each test's verdict and numbers (hidden ones by verdict only until solved), N1's
    run data, and the risks.
  - **Risks:**
    - failed tests;
    - cards at 80% busy or more;
    - single points of failure: a service card with one instance, or a data store no Replicate edge joins.
  - The UI writes the Markdown in the user's language (`designDoc.*` keys), as for every user-facing string.
- **Pictures:**
  - the 2D diagram is the existing SVG export;
  - the isometric one is the stage scene, serialised and measured in a hidden element for its viewBox.
- **Markdown:**
  - `save_design_doc` opens the Save dialog in Rust and writes `<name>.md` with each picture as `<name>-<part>.svg`
    beside it;
  - the Markdown's `{{image:<part>}}` placeholders become those file names, so the folder can be moved;
  - picture names and sizes are checked, and only SVG is accepted.
- **PDF:**
  - the existing print path (`/print`, Rust's PDF dialog and `print_pdf`) gains a `design` mode;
  - it shows the same text with the pictures and N1's chart drawn in place (the pictures are the app's own SVG);
  - the HTML fallback works as for the Guide.

## Consequences
- No new dependency, no `user.db` change.
- The document is only as fresh as the design. It records the numbers at export time and says they come from a
  teaching model.

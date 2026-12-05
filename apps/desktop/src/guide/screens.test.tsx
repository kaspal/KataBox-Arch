// A8.4: screens 16–18 details — Guide entry chips, ✓/✕ cells and practice glyphs; the concept
// card's "Try it in the Sandbox"; the decision guide's problems that use the answer.
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import { useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { YesNo, yesNoRow } from "@/guide/GuideEntryPage";
import { useTelemetry } from "@/solve/run/telemetry";
import { act } from "@testing-library/react";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

describe("screens 16–18 (A8.4)", () => {
  it("16: the entry shows its key numbers as chips and each practice problem's glyph", async () => {
    renderApp("/guide/cache");
    const chips = await screen.findByTestId("key-numbers");
    expect(within(chips).getAllByRole("listitem").length).toBeGreaterThan(0);
    const row = (await screen.findAllByTestId("practice-row"))[0]!;
    expect(row).toHaveTextContent("URL Shortener");
    // U7: the problem's pieces as glyph tiles, 28 px.
    const glyphs = within(row).getByTestId("practice-glyphs");
    expect(glyphs.children.length).toBeGreaterThan(0);
    expect(glyphs.firstElementChild).toHaveClass("size-7");
  });

  it("16 (U7): a row of plain yes/no cells reads as ✓/✕ with their words; prose rows don't", () => {
    expect(yesNoRow(["Built in", "Not built in"])).toEqual(["yes", "no"]);
    expect(yesNoRow(["Optional (snapshots, append-only file)", "None"])).toEqual(["yes", "no"]);
    expect(yesNoRow(["None built in", "Built in, with a web interface"])).toEqual(["no", "yes"]);
    // "No servers to run" is a feature, not a no: a prose row gets no marks.
    expect(yesNoRow(["Vectors next to the rows", "No servers to run, pay per use"])).toBeNull();
    expect(yesNoRow(["Strings only", "Strings, hashes"])).toBeNull();
    const { container, rerender } = render(<YesNo text="Built in" mark="yes" />);
    expect(container).toHaveTextContent("Built in");
    expect(screen.getByLabelText("Yes")).toBeInTheDocument();
    rerender(<YesNo text="Not built in" mark="no" />);
    expect(screen.getByLabelText("No")).toBeInTheDocument();
    rerender(<YesNo text="Multi-threaded" />);
    expect(container.querySelector("svg")).toBeNull();
  });

  it("17: a concept card offers Try it in the Sandbox", async () => {
    const { user, history } = renderApp("/guide/cache");
    await user.click(await screen.findByRole("button", { name: /Play the concept card/ }));
    const player = await screen.findByTestId("concept-player");
    await user.click(within(player).getByRole("button", { name: /Try it yourself/ }));
    await waitFor(() => expect(history.location.pathname).toBe("/sandbox"));
  });

  it("18: the answer lists the problems that use it", async () => {
    const { user } = renderApp("/decide/sql-or-nosql");
    const q = await screen.findByTestId("decide-question");
    await user.click(within(q).getByRole("button", { name: "Yes" }));
    const result = await screen.findByTestId("decide-result");
    const using = await within(result).findByTestId("decide-problems");
    expect(within(using).getByRole("link", { name: /URL Shortener/ })).toBeInTheDocument();
    // F6: each chip's glyph is at least 44 px tall (h-11). Q3: one kind per chip.
    const first = within(using).getAllByRole("link")[0]!;
    expect(first.querySelector(".h-11")).not.toBeNull();
    expect(within(first).getAllByTestId("decide-chip-glyph")).toHaveLength(1);
  });

  it("17: while traffic plays, a second card shows the busiest card in the spotlight", async () => {
    renderApp("/samples/hello-traffic");
    await screen.findByTestId("callout");
    expect(screen.queryByTestId("load-card")).toBeNull();
    act(() => useTelemetry.setState({ byId: { app: { util: 72, queue: 0, down: false, overloaded: false }, client: { util: 5, queue: 0, down: false, overloaded: false } } }));
    expect(await screen.findByTestId("load-card")).toHaveTextContent("72%");
    // F6: a dimmed card (outside the step's focus) counts too.
    act(() => useTelemetry.setState({ byId: { app: { util: 72, queue: 0, down: false, overloaded: false }, client: { util: 95, queue: 0, down: false, overloaded: false } } }));
    expect(await screen.findByTestId("load-card")).toHaveTextContent("95%");
    act(() => useTelemetry.setState({ byId: {} }));
  });
});

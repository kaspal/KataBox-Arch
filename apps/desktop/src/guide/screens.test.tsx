// A8.4: screens 16–18 details — Guide entry chips, ✓/✕ cells and practice glyphs; the concept
// card's "Try it in the Sandbox"; the decision guide's problems that use the answer.
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import { useFakeApi } from "@/test/mockApi";
import { FAKE_SAMPLE, ONE } from "@/test/fakeSamples";
import { renderApp, renderWithProviders } from "@/test/renderApp";
import { StepNumbers } from "@/tour/story";
import { YesNo, yesNoRow } from "@/guide/GuideEntryPage";
import { useTelemetry } from "@/solve/run/telemetry";
import { act } from "@testing-library/react";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

describe("screens 16–18 (A8.4)", () => {
  it("16: the entry shows what you can set and each practice problem's glyph", async () => {
    renderApp("/guide/cache");
    const chips = await screen.findByTestId("key-numbers");
    expect(within(chips).getAllByTestId("key-number").length).toBeGreaterThan(0);
    const row = (await screen.findAllByTestId("practice-row"))[0]!;
    expect(row).toHaveTextContent("URL Shortener");
    // The problem's key pieces, drawn.
    const glyphs = within(row).getByTestId("practice-glyphs");
    expect(glyphs.children.length).toBeGreaterThan(0);
    expect(glyphs.firstElementChild).toHaveAttribute("data-part-picture");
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
    // Q3: one kind per chip.
    const first = within(using).getAllByRole("link")[0]!;
    expect(first.querySelectorAll("[data-part-picture]")).toHaveLength(1);
  });

  it("17: while traffic plays, a second card shows the busiest card in the spotlight", async () => {
    renderApp("/samples/hello-traffic");
    await screen.findByTestId("callout");
    expect(screen.queryByTestId("load-card")).toBeNull();
    act(() => useTelemetry.setState({ byId: { app: { util: 72, queue: 0, down: false, overloaded: false }, client: { util: 5, queue: 0, down: false, overloaded: false } } }));
    expect(await screen.findByTestId("load-card")).toHaveTextContent("72%");
    // The people using the system are not a part that can be busy.
    act(() => useTelemetry.setState({ byId: { app: { util: 73, queue: 0, down: false, overloaded: false }, client: { util: 95, queue: 0, down: false, overloaded: false } } }));
    await waitFor(() => expect(screen.getByTestId("load-card")).toHaveTextContent("73%"));
    act(() => useTelemetry.setState({ byId: {} }));
  });

  it("17 (F6): a faded part, outside the step's focus, counts as the busiest too", async () => {
    useTelemetry.setState({ byId: { app: { util: 91, queue: 0, down: false, overloaded: true } } });
    renderWithProviders(<StepNumbers step={{ ...FAKE_SAMPLE.def.steps[0]!, focus: ["client"], callout: null }} design={ONE} />);
    expect(await screen.findByTestId("load-card")).toHaveTextContent("91%");
    act(() => useTelemetry.setState({ byId: {} }));
  });
});

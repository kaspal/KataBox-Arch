// A8.4: screens 16–18 details — Guide entry chips, ✓/✕ cells and practice glyphs; the concept
// card's "Try it in the Sandbox"; the decision guide's problems that use the answer.
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import { useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { YesNo } from "@/guide/GuideEntryPage";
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
    expect(row.querySelector("svg")).not.toBeNull();
  });

  it("16: yes/no cells read as ✓/✕ with their words", () => {
    const { container, rerender } = render(<YesNo text="Yes, built in" />);
    expect(container).toHaveTextContent("Yes, built in");
    expect(screen.getByLabelText("Yes")).toBeInTheDocument();
    rerender(<YesNo text="No" />);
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
    // F6: each chip's glyph is at least 44 px tall (h-11).
    expect(within(using).getAllByRole("link")[0]!.querySelector(".h-11")).not.toBeNull();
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

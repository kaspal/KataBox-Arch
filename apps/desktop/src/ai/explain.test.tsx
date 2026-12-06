// A9.3 "Explain my design": works without a run, steps through each request type marking cards
// and the sequence view's hops, and marks "at peak" as an estimate exactly when there was no run.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import type { Design } from "@/bindings";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";
import { useAiFocus } from "@/ai/focus";
import { matchRequestType } from "@/ai/explainMatch";
import { useEditor } from "@/solve/store";
import { useRun } from "@/solve/run/runStore";
import { useSequence } from "@/solve/run/SequenceDialog";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

// The design the frame fixture was encoded for (see solve/run/frames.test.ts).
const design: Design = {
  schema_version: 1,
  id: "design-1",
  name: "Explained",
  problem_id: null,
  nodes: [
    { id: "c1", kind: "client", flavour: "web", label: "", position: { x: 0, y: 0 }, props: {}, group_id: null },
    { id: "a1", kind: "app", flavour: "go", label: "API", position: { x: 300, y: 0 }, props: {}, group_id: null },
  ],
  edges: [{ id: "e1", from: "c1", to: "a1", protocol: "http" }],
  groups: [],
  notes: [],
  viewport: { x: 0, y: 0, zoom: 1 },
};

beforeEach(() => useSequence.setState({ request: null, typeId: null, mark: null }));
afterEach(() => {
  act(() => useAiFocus.getState().clear());
  act(() => useRun.getState().stop());
});

/** Open the Sandbox with the design and the Explain panel. */
async function openExplain() {
  act(() => useEditor.getState().load(structuredClone(design), null));
  const r = renderApp("/sandbox");
  await r.user.click(await screen.findByTestId("ai-explain-button"));
  const sheet = await screen.findByTestId("ai-explain-sheet");
  return { ...r, sheet };
}

async function explain(user: Awaited<ReturnType<typeof openExplain>>["user"], sheet: HTMLElement) {
  await user.click(await within(sheet).findByTestId("ai-explain-start"));
  const preview = await screen.findByTestId("ai-preview");
  expect(fake().api.aiRun).not.toHaveBeenCalled();
  await user.click(within(preview).getByRole("button", { name: "Send" }));
  return within(sheet).findByTestId("ai-explain-result");
}

describe("Explain my design (A9.3)", () => {
  it("works without a run: walkthroughs, an estimated peak, at most three things to look at", async () => {
    setFakeApi({ ai: { configured: "anthropic" } });
    const { user, sheet } = await openExplain();
    expect(sheet).toHaveTextContent("How requests move through this design (no run yet).");
    const result = await explain(user, sheet);
    const [request, , force] = vi.mocked(fake().api.aiRun).mock.calls[0]!;
    expect(request).toMatchObject({ feature: "explain", problem_id: null, submission_id: null, sandbox_run: null });
    expect(force).toBe(false);
    expect(result).toHaveTextContent("Requests enter at the first card and read the store.");
    const walks = within(result).getAllByTestId("ai-walkthrough");
    // "read" is the Sandbox's Read type; "Uploads" matches nothing and keeps the model's words.
    expect(walks.map((w) => w.dataset.type ?? null)).toEqual(["read", null]);
    expect(walks[0]).toHaveTextContent("Read");
    expect(walks[1]).toHaveTextContent("Uploads");
    expect(within(walks[1]!).queryByRole("button", { name: "Show in the sequence view" })).toBeNull();
    expect(within(result).getByTestId("ai-peak-source")).toHaveTextContent("Estimate (no run yet)");
    expect(within(result).getAllByTestId("ai-look-at")).toHaveLength(3);
    expect(result).not.toHaveTextContent("A fourth, never shown.");
    expect(within(sheet).getByTestId("ai-footer")).toHaveTextContent("AI opinion. It never changes your score.");
    expect(within(sheet).getByRole("button", { name: "Explain again" })).toBeInTheDocument();
    expect(unnamed(sheet)).toEqual([]);
  });

  it("stepping marks each step's cards and the sequence view's matching hop", async () => {
    setFakeApi({ ai: { configured: "anthropic", previewSkip: true } });
    const { user, sheet } = await openExplain();
    await user.click(await within(sheet).findByTestId("ai-explain-start"));
    const result = await within(sheet).findByTestId("ai-explain-result");
    const read = within(result).getAllByTestId("ai-walkthrough")[0]!;
    expect(within(read).getByTestId("ai-step-of")).toHaveTextContent("Step 1 of 2");
    expect(within(read).getByRole("button", { name: "Previous step" })).toBeDisabled();
    await user.click(within(read).getByRole("button", { name: "Next step" }));
    expect(within(read).getByTestId("ai-step-of")).toHaveTextContent("Step 2 of 2");
    expect(within(read).getByRole("button", { name: "Step 2" })).toHaveAttribute("aria-current", "step");
    expect(useAiFocus.getState().highlight).toEqual(["c1", "a1"]);
    expect(useSequence.getState().mark).toEqual({ typeId: "read", nodes: ["c1", "a1"] });
    // The sequence view opens on the same request type with the step's hop marked.
    await user.click(within(read).getByRole("button", { name: "Show in the sequence view" }));
    expect(useSequence.getState()).toMatchObject({ typeId: "read", request: { type: "sandbox", preset: "normal" } });
    const steps = await screen.findByTestId("sequence-steps");
    const hop = within(steps).getAllByRole("listitem")[0]!;
    expect(hop).toHaveAttribute("data-ai-mark", "true");
    expect(hop).toHaveTextContent("Explain step");
    expect(screen.getByTestId("sequence-stage").querySelector("[data-marked]")).not.toBeNull();
    // Back to step 1 (only the client): no hop reaches it, so nothing is marked.
    act(() => useSequence.setState({ mark: { typeId: "read", nodes: ["c1"] } }));
    await waitFor(() => expect(within(steps).getAllByRole("listitem")[0]).not.toHaveAttribute("data-ai-mark"));
  });

  it("with a run, its numbers go along and the peak comes from it", async () => {
    setFakeApi({ ai: { configured: "anthropic", previewSkip: true } });
    act(() => useEditor.getState().load(structuredClone(design), null));
    const { user } = renderApp("/sandbox");
    await user.click(await screen.findByRole("button", { name: "Run" }));
    await waitFor(() => expect(fake().api.startRun).toHaveBeenCalled());
    const b = readFileSync(resolve(__dirname, "../test/fixtures/frame.kaf"));
    act(() => fake().pushFrame(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
    await user.click(screen.getByTestId("ai-explain-button"));
    const sheet = await screen.findByTestId("ai-explain-sheet");
    expect(sheet).toHaveTextContent("How requests move through this design, using its last run.");
    await user.click(await within(sheet).findByTestId("ai-explain-start"));
    const result = await within(sheet).findByTestId("ai-explain-result");
    const [request] = vi.mocked(fake().api.aiRun).mock.calls[0]!;
    expect(request.sandbox_run).toMatchObject({ p95_ms: expect.any(Number), throughput_rps: expect.any(Number) });
    expect(within(result).getByTestId("ai-peak-source")).toHaveTextContent("From the last run");
  });

  it("an edit marks it stale and stops the stepping; Escape clears the marks", async () => {
    setFakeApi({ ai: { configured: "anthropic", previewSkip: true } });
    const { user, sheet } = await openExplain();
    await user.click(await within(sheet).findByTestId("ai-explain-start"));
    const result = await within(sheet).findByTestId("ai-explain-result");
    const read = within(result).getAllByTestId("ai-walkthrough")[0]!;
    await user.click(within(read).getByRole("button", { name: "Next step" }));
    expect(useAiFocus.getState().highlight).toHaveLength(2);
    await user.keyboard("{Escape}");
    expect(useAiFocus.getState().highlight).toEqual([]);
    expect(useSequence.getState().mark).toBeNull();
    // Reopen: the saved explanation for this design opens at once.
    await user.click(screen.getByTestId("ai-explain-button"));
    const again = await within(await screen.findByTestId("ai-explain-sheet")).findByTestId("ai-explain-result");
    expect(vi.mocked(fake().api.aiRun)).toHaveBeenCalledTimes(1);
    act(() => useEditor.getState().rename("Edited"));
    expect(await within(again).findByTestId("ai-stale")).toHaveTextContent("The design changed since this explanation");
    expect(within(within(again).getAllByTestId("ai-walkthrough")[0]!).getByRole("button", { name: "Previous step" })).toBeDisabled();
  });

  it("with AI off, Explain opens the setup notice and sends nothing", async () => {
    setFakeApi({});
    const { sheet } = await openExplain();
    expect(await within(sheet).findByTestId("ai-setup")).toBeInTheDocument();
    expect(fake().api.aiPreview).not.toHaveBeenCalled();
  });
});

describe("matching a walkthrough to a request type (D11)", () => {
  const types = [
    { id: "shorten", names: ["Shorten a URL", "Acortar una URL"] },
    { id: "redirect", names: ["Redirect"] },
  ];
  it("takes the exact id, then the name ignoring case, else nothing", () => {
    expect(matchRequestType("redirect", types)).toBe("redirect");
    expect(matchRequestType("  shorten a url ", types)).toBe("shorten");
    expect(matchRequestType("ACORTAR UNA URL", types)).toBe("shorten");
    expect(matchRequestType("Redirects", types)).toBeNull();
  });
});

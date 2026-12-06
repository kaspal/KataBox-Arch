// A9.2: Review my design and Settings › AI, state by state: off (setup notice), preview, sending,
// loading with Cancel, each typed error with its next step, the result (issues by severity, the
// rubric as "AI opinion" apart from the score, node chips), the saved answer and Review again,
// stale reviews, follow-up threads to full, the Sandbox gate, and Settings › AI.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import type { AppError, Design } from "@/bindings";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";
import { useAiFocus } from "@/ai/focus";
import { useEditor } from "@/solve/store";
import { useRun } from "@/solve/run/runStore";
import { FAKE_REFERENCE } from "@/test/fakeProblems";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

afterEach(() => {
  act(() => useAiFocus.getState().clear());
  vi.restoreAllMocks();
});

/** Submit the fake problem and return the Results dialog. */
async function openResults() {
  const r = renderApp("/problems/url-shortener");
  await screen.findByTestId("brief");
  // A design with cards, so answers can point at them.
  act(() => useEditor.getState().load({ ...structuredClone(FAKE_REFERENCE), problem_id: "url-shortener" }, null));
  await r.user.click(screen.getByRole("button", { name: "Submit" }));
  const results = await screen.findByTestId("results");
  return { ...r, results };
}

describe("Review my design (A9.2)", () => {
  it("previews the exact request, sends only on Send, and shows the review apart from the score", async () => {
    setFakeApi({ ai: { configured: "anthropic" } });
    const { user, results } = await openResults();
    const panel = await within(results).findByTestId("ai-review");
    expect(fake().api.aiRun).not.toHaveBeenCalled();
    await user.click(within(panel).getByTestId("ai-review-start"));
    const preview = await screen.findByTestId("ai-preview");
    expect(within(preview).getByTestId("ai-preview-endpoint")).toHaveTextContent("POST https://api.anthropic.com/v1/messages");
    expect(within(preview).getByTestId("ai-preview-tokens")).toHaveTextContent("About 1,234 input tokens, up to 2,500 output tokens");
    expect(within(preview).getByTestId("ai-preview-cost")).toHaveTextContent("At most $0.0275");
    expect(preview).toHaveTextContent("Sent with your API key in a header (not shown here).");
    expect(within(preview).getByTestId("ai-preview-body")).toHaveTextContent('"model": "claude-sonnet-5-5"');
    // Still nothing sent.
    expect(fake().api.aiRun).not.toHaveBeenCalled();
    await user.click(within(preview).getByRole("button", { name: "Send" }));
    const result = await within(results).findByTestId("ai-review-result");
    const [request, , force] = vi.mocked(fake().api.aiRun).mock.calls[0]!;
    expect(request).toMatchObject({ feature: "review", problem_id: "url-shortener", lang: "en", sandbox_run: null });
    expect(request.submission_id).toEqual(expect.any(Number));
    expect(force).toBe(false);
    // Issues, high first, each with words beside its icon.
    const issues = within(result).getAllByTestId("ai-issue");
    expect(issues.map((i) => i.dataset.severity)).toEqual(["high", "low"]);
    expect(issues[0]).toHaveTextContent("High");
    expect(issues[0]).toHaveTextContent("Reliability");
    expect(within(issues[0]!).getByRole("link", { name: "Component Guide, pitfall 1" })).toHaveAttribute("href", "/guide/lb#pitfall-0");
    // The rubric is the AI's opinion, outside the judge's score section.
    const rubric = within(result).getByTestId("ai-rubric");
    expect(rubric).toHaveTextContent("AI opinion (not your score)");
    expect(rubric).toHaveTextContent("2 / 5");
    expect(within(results).getByTestId("score")).not.toContainElement(rubric);
    expect(within(results).getByTestId("ai-footer")).toHaveTextContent("AI opinion. It never changes your score.");
    expect(within(results).getByTestId("ai-footer")).toHaveTextContent("claude-sonnet-5-5 · 1,200 in / 300 out tokens · $0.0054");
    // A node chip marks its card and asks the canvas to bring it into view.
    const chip = within(issues[0]!).getAllByRole("button")[0]!;
    await user.click(chip);
    const first = useEditor.getState().doc.nodes[0]!.id;
    expect(useAiFocus.getState().highlight).toEqual([first]);
    expect(useAiFocus.getState().focus.ids).toEqual([first]);
    expect(unnamed(results)).toEqual([]);
  });

  it("opens a saved review without a request, and Review again asks again", async () => {
    setFakeApi({ ai: { configured: "anthropic", cached: true } });
    const { user, results } = await openResults();
    expect(await within(results).findByTestId("ai-review-result")).toBeInTheDocument();
    expect(within(results).getByTestId("ai-footer")).toHaveTextContent("Saved answer");
    expect(fake().api.aiRun).not.toHaveBeenCalled();
    await user.click(within(results).getByRole("button", { name: "Review again" }));
    await user.click(within(await screen.findByTestId("ai-preview")).getByRole("button", { name: "Send" }));
    await waitFor(() => expect(fake().api.aiRun).toHaveBeenCalledTimes(1));
    expect(vi.mocked(fake().api.aiRun).mock.calls[0]![2]).toBe(true);
  });

  it("\"Don't show this preview again\" sends straight away next time", async () => {
    setFakeApi({ ai: { configured: "anthropic" } });
    const { user, results } = await openResults();
    await user.click(await within(results).findByTestId("ai-review-start"));
    const preview = await screen.findByTestId("ai-preview");
    await user.click(within(preview).getByRole("checkbox", { name: "Don't show this preview again" }));
    await user.click(within(preview).getByRole("button", { name: "Send" }));
    await within(results).findByTestId("ai-review-result");
    expect(fake().api.setAiConfig).toHaveBeenCalledWith(expect.objectContaining({ preview_skip: true }));
    await user.click(within(results).getByRole("button", { name: "Review again" }));
    await waitFor(() => expect(fake().api.aiRun).toHaveBeenCalledTimes(2));
    expect(fake().api.aiPreview).toHaveBeenCalledTimes(1);
  });

  it("shows a loading state that Cancel stops", async () => {
    setFakeApi({ ai: { configured: "anthropic", hang: true, previewSkip: true } });
    const { user, results } = await openResults();
    await user.click(await within(results).findByTestId("ai-review-start"));
    const loading = await within(results).findByTestId("ai-loading");
    expect(loading).toHaveTextContent("The AI is reading your design…");
    await user.click(within(loading).getByRole("button", { name: "Cancel" }));
    expect(fake().api.aiCancel).toHaveBeenCalledWith(expect.any(Number));
    expect(await within(results).findByTestId("ai-review-start")).toBeInTheDocument();
    expect(within(results).queryByTestId("ai-error")).toBeNull();
  });

  const cases: [AppError["code"], string, string | null][] = [
    ["ai_no_key", "No API key is saved for this provider", "Open Settings → AI"],
    ["ai_bad_key", "The provider refused the API key", "Open Settings → AI"],
    ["ai_rate_limited", "Try again in 7 seconds.", "Retry"],
    ["ai_unreachable_local", "The local server isn't running", "Retry"],
    ["ai_unreachable", "can't be reached", "Retry"],
    ["ai_timeout", "took too long", "Retry"],
    ["ai_server", "had a problem answering", "Retry"],
    ["ai_invalid_output", "try a stronger model", "Retry"],
  ];
  it.each(cases)("%s shows its message and next step", async (code, text, action) => {
    setFakeApi({ ai: { configured: "anthropic", error: code, previewSkip: true } });
    const { user, results } = await openResults();
    await user.click(await within(results).findByTestId("ai-review-start"));
    const error = await within(results).findByTestId("ai-error");
    expect(error).toHaveAttribute("data-code", code);
    expect(error).toHaveTextContent(text);
    if (action === "Open Settings → AI") expect(within(error).getByRole("link", { name: action })).toHaveAttribute("href", "/settings?section=ai");
    else if (action) expect(within(error).getByRole("button", { name: action })).toBeInTheDocument();
  });

  it("a follow-up thread holds three questions, then says it's full", async () => {
    setFakeApi({ ai: { configured: "anthropic", previewSkip: true } });
    const { user, results } = await openResults();
    await user.click(await within(results).findByTestId("ai-review-start"));
    const result = await within(results).findByTestId("ai-review-result");
    const thread = within(result).getAllByTestId("ai-followup")[0]!;
    await user.click(within(thread).getByRole("button", { name: "Ask about this" }));
    for (const n of [1, 2, 3]) {
      await user.type(within(thread).getByRole("textbox", { name: "Your question or answer" }), `Question ${n}`);
      await user.click(within(thread).getByRole("button", { name: "Send" }));
      expect(await within(thread).findByText(`Answer ${n}.`)).toBeInTheDocument();
    }
    expect(within(thread).getByTestId("ai-thread-full")).toHaveTextContent("This thread is full");
    expect(within(thread).queryByRole("textbox")).toBeNull();
    const [req] = vi.mocked(fake().api.aiFollowup).mock.calls[0]!;
    expect(req).toMatchObject({ question: 0, text: "Question 1", request: { feature: "review", problem_id: "url-shortener" } });
  });

  it("an edit marks the review stale, clears the card marks and closes follow-ups", async () => {
    setFakeApi({ ai: { configured: "anthropic", previewSkip: true } });
    const { user, results } = await openResults();
    await user.click(await within(results).findByTestId("ai-review-start"));
    const result = await within(results).findByTestId("ai-review-result");
    await user.click(within(within(result).getAllByTestId("ai-issue")[0]!).getAllByRole("button")[0]!);
    expect(useAiFocus.getState().highlight).toHaveLength(1);
    act(() => useEditor.getState().rename("Edited"));
    expect(await within(results).findByTestId("ai-stale")).toHaveTextContent("The design changed since this review");
    expect(useAiFocus.getState().highlight).toEqual([]);
    // A card removed since the answer keeps a disabled chip, named without its raw id.
    const gone = useEditor.getState().doc.nodes[0]!.id;
    act(() => useEditor.getState().removeItems([gone]));
    const chip = await within(within(result).getAllByTestId("ai-issue")[0]!).findByRole("button", { name: "Show Removed card on the canvas" });
    expect(chip).toBeDisabled();
    expect(result).not.toHaveTextContent(gone);
    const thread = within(result).getAllByTestId("ai-followup")[0]!;
    await user.click(within(thread).getByRole("button", { name: "Ask about this" }));
    expect(within(thread).queryByRole("textbox")).toBeNull();
  });
});

describe("Review my design with the development fake", () => {
  it("the preview doesn't mention an API key the fake doesn't have", async () => {
    setFakeApi({ ai: { fake: "ok" } });
    const { user, results } = await openResults();
    await user.click(await within(results).findByTestId("ai-review-start"));
    const preview = await screen.findByTestId("ai-preview");
    expect(within(preview).getByTestId("ai-preview-body")).toBeInTheDocument();
    expect(preview).not.toHaveTextContent("API key");
  });
});

describe("Review my design in the Sandbox", () => {
  it("is offered after a run; before one it says to run first", async () => {
    setFakeApi({ ai: { configured: "anthropic" } });
    renderApp("/sandbox");
    await screen.findByTestId("library");
    const button = await screen.findByTestId("ai-review-button");
    await waitFor(() => expect(button).toBeDisabled());
    expect(screen.getByLabelText("Review my design: Run the design first")).toBeInTheDocument();
  });

  it("opens docked beside the canvas, and clicking the canvas leaves it open", async () => {
    setFakeApi({ ai: { configured: "anthropic" } });
    // The design the frame fixture was encoded for (see solve/run/frames.test.ts).
    const design: Design = {
      schema_version: 1,
      id: "design-1",
      name: "Docked",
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
    act(() => useEditor.getState().load(design, null));
    const { user } = renderApp("/sandbox");
    await user.click(await screen.findByRole("button", { name: "Run" }));
    await waitFor(() => expect(fake().api.startRun).toHaveBeenCalled());
    const b = readFileSync(resolve(__dirname, "../test/fixtures/frame.kaf"));
    act(() => fake().pushFrame(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
    const button = screen.getByTestId("ai-review-button");
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);
    const sheet = await screen.findByTestId("ai-review-sheet");
    // Non-modal: no overlay over the canvas, and the canvas stays reachable.
    expect(document.querySelector('[data-slot="dialog-overlay"]')).toBeNull();
    await user.click(screen.getByTestId("design-name"));
    expect(sheet).toBeInTheDocument();
    expect(within(sheet).getByTestId("ai-review")).toBeInTheDocument();
    act(() => useRun.getState().stop());
  });
});

describe("Settings › AI", () => {
  it("is off by default; choosing Anthropic, saving a key and testing the connection", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const { user } = renderApp("/settings?section=ai");
    const section = await screen.findByTestId("settings-ai");
    expect(await within(section).findByRole("radio", { name: "Off" })).toHaveAttribute("aria-checked", "true");
    expect(within(section).queryByTestId("ai-key-status")).toBeNull();
    expect(within(section).getByTestId("ai-privacy")).toHaveTextContent("Anthropic API use is billed by Anthropic, separately from any Claude subscription.");
    expect(within(section).getByTestId("ai-privacy")).toHaveTextContent("Only when you press Send");

    await user.click(within(section).getByRole("radio", { name: "Anthropic" }));
    await waitFor(() => expect(fake().api.setAiConfig).toHaveBeenCalledWith(expect.objectContaining({ provider: "anthropic" })));
    expect(await within(section).findByTestId("ai-key-status")).toHaveTextContent("No key stored");

    await user.click(within(section).getByRole("button", { name: "Set key" }));
    const dialog = await screen.findByTestId("ai-key-dialog");
    const field = within(dialog).getByLabelText("API key");
    expect(field).toHaveAttribute("type", "password");
    await user.type(field, "sk-ant-test-0123456789");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fake().api.setAiKey).toHaveBeenCalledWith("sk-ant-test-0123456789"));
    expect(await within(section).findByTestId("ai-key-status")).toHaveTextContent("Stored in your system keychain");
    // The key is never shown again anywhere on the page.
    expect(document.body.textContent).not.toContain("sk-ant-test");

    await user.click(within(section).getByRole("button", { name: "Test connection" }));
    expect(await within(section).findByTestId("ai-test-ok")).toHaveTextContent("2 models available");

    await user.click(within(section).getByRole("button", { name: "Remove key" }));
    expect(confirm).toHaveBeenCalled();
    expect(await within(section).findByTestId("ai-key-status")).toHaveTextContent("No key stored");

    await user.click(within(section).getByRole("button", { name: "Clear AI history" }));
    await waitFor(() => expect(fake().api.clearAiHistory).toHaveBeenCalled());
    expect(unnamed(section)).toEqual([]);
  });

  it("an OpenAI-compatible server must use https, or http to this computer", async () => {
    setFakeApi({ ai: { configured: "openai-compat", hasKey: false } });
    const { user } = renderApp("/settings?section=ai");
    const section = await screen.findByTestId("settings-ai");
    const url = await within(section).findByRole("textbox", { name: "Server URL" });
    expect(url).toHaveValue("http://localhost:11434/v1");
    await user.clear(url);
    await user.type(url, "http://example.com/v1");
    await user.tab();
    expect(await within(section).findByTestId("ai-settings-error")).toHaveTextContent("That server address isn't allowed");
    expect(within(section).getByTestId("ai-key-status")).toHaveTextContent("local servers usually need none");
  });

  it("the developer section offers the fake provider in development builds", async () => {
    const { user } = renderApp("/settings?section=developer");
    const section = await screen.findByTestId("settings-developer");
    await user.click(await within(section).findByRole("combobox", { name: "Fake AI provider" }));
    await user.click(await screen.findByRole("option", { name: "ok" }));
    await waitFor(() => expect(fake().api.setAiFake).toHaveBeenCalledWith("ok"));
  });
});

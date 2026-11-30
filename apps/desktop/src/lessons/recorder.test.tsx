// L0 · Lesson recorder: off by default, behind Settings → Developer; records steps from the
// canvas with a measured callout, reorders, edits and deletes them, exports through the
// command and shows Verify's written-vs-measured table.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Design } from "@/bindings";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";
import { useEditor } from "@/solve/store";
import { useRecorder, sig3, snapshotNameFor, toDraft, type RecorderStep } from "./recorderStore";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

const node = (id: string, kind: "client" | "app" | "sql", x: number) => ({
  id,
  kind,
  flavour: kind === "client" ? "web" : kind === "app" ? "go" : "postgresql",
  label: "",
  position: { x, y: 0 },
  props: {},
  group_id: null,
});

const design = (ids: string[]): Design =>
  ({
    schema_version: 4,
    id: "d",
    name: "Lesson",
    problem_id: null,
    nodes: ids.map((id, i) => node(id, i === 0 ? "client" : i === 1 ? "app" : "sql", i * 260)),
    edges: [],
    groups: [],
    notes: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  }) as Design;

async function openSandboxWithRecorder() {
  setFakeApi({ settings: { "dev.lessonRecorder": true } });
  useRecorder.getState().reset();
  renderApp("/sandbox");
  return await screen.findByTestId("lesson-recorder");
}

describe("lesson recorder (L0)", () => {
  it("is off by default and switched on in Settings → Developer", async () => {
    useRecorder.getState().reset();
    renderApp("/settings?section=developer");
    const section = await screen.findByTestId("settings-developer");
    const toggle = within(section).getByRole("switch", { name: "Lesson recorder" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    fireEvent.click(toggle);
    await waitFor(() => expect(fake().api.setSetting).toHaveBeenCalledWith("dev.lessonRecorder", true));
  });

  it("isn't on the Sandbox while the setting is off", async () => {
    renderApp("/sandbox");
    await screen.findByTestId("library");
    expect(screen.queryByTestId("lesson-recorder")).toBeNull();
  });

  it("records steps from the canvas with focus, traffic and a measured callout", async () => {
    const panel = await openSandboxWithRecorder();
    expect(unnamed(panel)).toEqual([]);
    act(() => {
      useEditor.getState().load(design(["client", "app"]), null);
      useEditor.getState().setSelection(["app"]);
    });
    fireEvent.click(within(panel).getByTestId("recorder-record"));
    await waitFor(() => expect(within(panel).getAllByTestId("recorder-step")).toHaveLength(1));
    const s1 = useRecorder.getState().steps[0];
    expect(s1.focus).toEqual(["app"]);
    expect(s1.run).toMatchObject({ preset: "normal", test: null, start_s: 0 });
    expect(s1.snapshot).toBe("step-1.kbarch");
    // 20 + 10 × 2 cards in the fake: the callout starts from the measured number.
    expect(s1.callout).toMatchObject({ metric: "p95_ms", after: 40 });
    expect(within(panel).getByTestId("recorder-measured")).toHaveTextContent("measured 40");

    // The same design again keeps the snapshot; a changed one gets a new file.
    fireEvent.click(within(panel).getByTestId("recorder-record"));
    await waitFor(() => expect(within(panel).getAllByTestId("recorder-step")).toHaveLength(2));
    expect(useRecorder.getState().steps[1].snapshot).toBe("step-1.kbarch");
    act(() => useEditor.getState().load(design(["client", "app", "db"]), null));
    fireEvent.click(within(panel).getByTestId("recorder-record"));
    await waitFor(() => expect(within(panel).getAllByTestId("recorder-step")).toHaveLength(3));
    const s3 = useRecorder.getState().steps[2];
    expect(s3.snapshot).toBe("step-3.kbarch");
    expect(s3.callout?.after).toBe(50);
    // `before` is this run on the previous step's design (2 cards): offered as 40.
    expect(s3.measureBefore?.p95_ms).toBe(40);
    fireEvent.click(within(panel).getByTestId("recorder-use-before"));
    expect(useRecorder.getState().steps[2].callout?.before).toBe(40);
  });

  it("edits, reorders and deletes steps", async () => {
    const panel = await openSandboxWithRecorder();
    act(() => useEditor.getState().load(design(["client", "app"]), null));
    fireEvent.click(within(panel).getByTestId("recorder-record"));
    await waitFor(() => expect(within(panel).getAllByTestId("recorder-step")).toHaveLength(1));
    // A new step opens in the editor.
    fireEvent.change(within(panel).getByTestId("recorder-step-title"), { target: { value: "First" } });
    fireEvent.change(within(panel).getByTestId("recorder-step-caption"), { target: { value: "One server." } });
    act(() => useEditor.getState().load(design(["client", "app", "db"]), null));
    fireEvent.click(within(panel).getByTestId("recorder-record"));
    await waitFor(() => expect(within(panel).getAllByTestId("recorder-step")).toHaveLength(2));
    fireEvent.change(within(panel).getByTestId("recorder-step-title"), { target: { value: "Second" } });
    expect(useRecorder.getState().steps.map((s) => s.title)).toEqual(["First", "Second"]);

    const rows = within(panel).getAllByTestId("recorder-step");
    fireEvent.click(within(rows[1]).getByRole("button", { name: "Move step up" }));
    expect(useRecorder.getState().steps.map((s) => s.title)).toEqual(["Second", "First"]);
    expect(within(panel).getAllByTestId("recorder-step")[0]).toHaveTextContent("Second");
    // The open editor follows its step.
    expect(useRecorder.getState().editing).toBe(0);

    // The callout can be switched off and back on (from the measured number).
    fireEvent.change(within(panel).getByTestId("recorder-step-metric"), { target: { value: "" } });
    expect(useRecorder.getState().steps[0].callout).toBeNull();
    fireEvent.change(within(panel).getByTestId("recorder-step-metric"), { target: { value: "error_rate" } });
    expect(useRecorder.getState().steps[0].callout).toMatchObject({ metric: "error_rate", after: 0.0012 });

    fireEvent.click(within(within(panel).getAllByTestId("recorder-step")[1]).getByRole("button", { name: "Delete step" }));
    expect(useRecorder.getState().steps.map((s) => s.title)).toEqual(["Second"]);
  });

  it("exports through the command and shows Verify's table", async () => {
    const panel = await openSandboxWithRecorder();
    act(() => useEditor.getState().load(design(["client", "app"]), null));
    fireEvent.click(within(panel).getByTestId("recorder-record"));
    await waitFor(() => expect(within(panel).getAllByTestId("recorder-step")).toHaveLength(1));
    const exportBtn = within(panel).getByTestId("recorder-export");
    expect(exportBtn).toBeDisabled();
    fireEvent.change(within(panel).getByTestId("recorder-id"), { target: { value: "my-lesson" } });
    fireEvent.click(exportBtn);
    expect(await within(panel).findByTestId("recorder-exported")).toHaveTextContent("Wrote 2 files to samples/my-lesson.");
    const sent = vi.mocked(fake().api.lessonExport).mock.calls[0][0];
    expect(sent.id).toBe("my-lesson");
    expect(sent.steps[0]).not.toHaveProperty("measure");
    expect(sent.steps[0]).not.toHaveProperty("key");
    expect(sent.steps[0].design.nodes).toHaveLength(2);

    fireEvent.click(within(panel).getByTestId("recorder-verify"));
    const check = await within(panel).findByTestId("recorder-check");
    expect(check).toHaveTextContent("Every check passes");
    expect(within(check).getAllByTestId("recorder-check-row")).toHaveLength(1);
    expect(within(check).getByLabelText("Within tolerance")).toBeInTheDocument();
  });

  it("shows a refused export by its error code", async () => {
    const panel = await openSandboxWithRecorder();
    vi.mocked(fake().api.lessonExport).mockRejectedValueOnce({ code: "dev_only", message: "x" });
    act(() => useEditor.getState().load(design(["client", "app"]), null));
    fireEvent.click(within(panel).getByTestId("recorder-record"));
    await waitFor(() => expect(within(panel).getAllByTestId("recorder-step")).toHaveLength(1));
    fireEvent.change(within(panel).getByTestId("recorder-id"), { target: { value: "x" } });
    fireEvent.click(within(panel).getByTestId("recorder-export"));
    expect(await within(panel).findByRole("alert")).toHaveTextContent("only in development builds");
  });

  it("loads an existing lesson into the draft", async () => {
    const panel = await openSandboxWithRecorder();
    fireEvent.change(within(panel).getByTestId("recorder-id"), { target: { value: "hello-traffic" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Load" }));
    await waitFor(() => expect(useRecorder.getState().steps.length).toBeGreaterThan(0));
    expect(useRecorder.getState().meta.title).not.toBe("");
    // Export sends the loaded lesson's check back unchanged.
    expect(toDraft(useRecorder.getState().meta, useRecorder.getState().steps).quiz).toEqual(useRecorder.getState().meta.quiz);
  });
});

describe("recorder helpers", () => {
  it("rounds callouts to three significant figures", () => {
    expect(sig3(348.99)).toBe(349);
    expect(sig3(83.94)).toBe(83.9);
    expect(sig3(0.010496)).toBe(0.0105);
    expect(sig3(12345)).toBe(12300);
    expect(sig3(0)).toBe(0);
  });

  it("names snapshots by design and strips recorder fields on export", () => {
    const step = (snapshot: string, d: Design): RecorderStep => ({
      key: snapshot,
      design: d,
      snapshot,
      title: "",
      title_es: "",
      caption: "",
      caption_es: "",
      focus: [],
      camera: null,
      run: null,
      callout: null,
      measure: null,
      measureBefore: null,
    });
    const a = design(["client", "app"]);
    const panned = { ...a, viewport: { x: 50, y: 0, zoom: 1 } };
    const steps = [step("naive.kbarch", a)];
    expect(snapshotNameFor(panned, steps)).toBe("naive.kbarch");
    expect(snapshotNameFor(design(["client"]), steps)).toBe("step-2.kbarch");
    const draft = toDraft({ id: "x", number: 1, title: "", title_es: "", summary: "", summary_es: "", problem: null }, steps);
    expect(Object.keys(draft.steps[0]).sort()).toEqual(["callout", "camera", "caption", "caption_es", "design", "focus", "run", "snapshot", "title", "title_es"]);
  });
});

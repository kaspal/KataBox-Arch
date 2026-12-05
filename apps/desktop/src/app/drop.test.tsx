// F4 (ADR 0030): a .kbarch dropped anywhere on the window opens unsaved; other files are refused
// without asking Rust; and a library drag (an HTML5 drag of the app's own type) still reaches
// the canvas (which asks for the flavour, then adds the card) and never shows the file drop zone.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { useEditor } from "@/solve/store";
import { KIND_MIME } from "@/solve/Canvas";
import { ONE } from "@/test/fakeSamples";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

/** A DataTransfer for jsdom: typed data and files. */
function transfer(files: File[] = []) {
  const data = new Map<string, string>();
  return {
    files,
    get types() {
      return [...(files.length ? ["Files"] : []), ...data.keys()];
    },
    setData: (k: string, v: string) => void data.set(k, v),
    getData: (k: string) => data.get(k) ?? "",
    dropEffect: "none",
    effectAllowed: "all",
  };
}

const kbarch = (name: string, text: string) => new File([text], name, { type: "" });

describe("opening by dropping a file", () => {
  it("opens a dropped .kbarch unsaved and shows the drop zone while dragging", async () => {
    const f = setFakeApi({ settings: { "tour.offered": true } });
    vi.mocked(f.api.openDropped).mockResolvedValue(ONE);
    const { history } = renderApp("/");
    await screen.findByTestId("home-hero");
    const dt = transfer([kbarch("hello.kbarch", JSON.stringify(ONE))]);
    fireEvent.dragEnter(window, { dataTransfer: dt });
    expect(await screen.findByTestId("file-drop")).toHaveTextContent("Drop a .kbarch file to open it");
    fireEvent.dragOver(window, { dataTransfer: dt });
    fireEvent.drop(window, { dataTransfer: dt });
    await waitFor(() => expect(f.api.openDropped).toHaveBeenCalledWith("hello.kbarch", JSON.stringify(ONE)));
    await waitFor(() => expect(history.location.pathname).toBe("/sandbox"));
    expect(useEditor.getState().doc.name).toBe(ONE.name);
    expect(useEditor.getState().path).toBeNull();
    expect(screen.queryByTestId("file-drop")).not.toBeInTheDocument();
  });

  it("refuses another kind of file without asking Rust", async () => {
    setFakeApi({ settings: { "tour.offered": true } });
    renderApp("/");
    await screen.findByTestId("home-hero");
    const dt = transfer([kbarch("notes.txt", "hello")]);
    fireEvent.dragEnter(window, { dataTransfer: dt });
    fireEvent.drop(window, { dataTransfer: dt });
    expect(await screen.findByText(/isn't a design file|not a valid/i)).toBeInTheDocument();
    expect(fake().api.openDropped).not.toHaveBeenCalled();
  });

  it("leaves library drags alone: no drop zone, and the card lands on the canvas", async () => {
    setFakeApi({});
    const { user } = renderApp("/sandbox");
    const item = await screen.findByRole("button", { name: /^Load Balancer/ });
    const dt = transfer();
    fireEvent.dragStart(item, { dataTransfer: dt });
    expect(dt.types).toContain(KIND_MIME);
    const before = useEditor.getState().doc.nodes.length;
    const pane = document.querySelector(".kb-canvas")!;
    fireEvent.dragEnter(window, { dataTransfer: dt });
    expect(screen.queryByTestId("file-drop")).not.toBeInTheDocument();
    fireEvent.dragOver(pane, { dataTransfer: dt, clientX: 300, clientY: 200 });
    fireEvent.drop(pane, { dataTransfer: dt, clientX: 300, clientY: 200 });
    // The canvas asks for the flavour, then adds the card.
    const picker = await screen.findByTestId("floating-picker");
    await user.click(within(picker).getAllByRole("option")[0]!);
    await waitFor(() => expect(useEditor.getState().doc.nodes.length).toBe(before + 1));
    expect(fake().api.openDropped).not.toHaveBeenCalled();
  });
});

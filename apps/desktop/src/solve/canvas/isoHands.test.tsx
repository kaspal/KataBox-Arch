// Editing in Iso: the pointer on the diagram's floor writes the same saved positions, on the
// same grid, as the 2D view. The engine is the real one; only its paper is missing.
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Flow } from "@/flow/flow";
import type { Diagram } from "@/flow/types";
import { STARTERS, starterDesign } from "@/solve/EmptyCanvas";
import { IsoHands, type Connect } from "@/solve/canvas/IsoHands";
import { CARD_H, CARD_W, undo, useEditor } from "@/solve/store";

const context = (canvas: unknown) =>
  new Proxy({ canvas } as Record<string, unknown>, {
    get: (o, k: string) => (k in o ? o[k] : k === "measureText" ? (s: string) => ({ width: s.length * 7 }) : k.startsWith("create") ? () => ({ addColorStop: () => {} }) : () => {}),
    set: (o, k: string, v) => ((o[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;

const design = starterDesign(STARTERS[1]!, "i");
const id = (kind: string) => design.nodes.find((n) => n.kind === kind)!.id;
const diagram = (): Diagram => {
  const d = useEditor.getState().doc;
  return {
    parts: d.nodes.map((n) => ({ id: n.id, kind: n.kind, x: n.position.x + CARD_W / 2, y: n.position.y + CARD_H / 2, name: n.kind })),
    wires: d.edges.map((e) => ({ id: e.id, from: e.from, to: e.to, kind: "request" })),
    zones: d.groups.map((g) => ({ id: g.id, kind: g.kind, label: g.label, x: g.position.x, y: g.position.y, w: g.size.w, h: g.size.h })),
  };
};
let flow: Flow;
const onWire = vi.fn();
function Hands({ snapping = true }: { snapping?: boolean }) {
  const [connect, setConnect] = useState<Connect | null>(null);
  return (
    <div data-testid="canvas" tabIndex={-1}>
      <IsoHands flow={flow} snapping={snapping} names={{ part: (x) => x, wire: (x) => x }} connect={connect} blocked={null} setConnect={setConnect} onReady={() => {}} onZoom={() => {}} onWire={onWire} />
    </div>
  );
}
const over = (part: string) => {
  const b = flow.boxOf(part)!;
  return { clientX: b.x + b.w / 2, clientY: b.y + b.h / 2, button: 0, pointerId: 1 };
};
const placeOf = (part: string) => useEditor.getState().doc.nodes.find((n) => n.id === part)!.position;

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    return context(this) as never;
  });
  onWire.mockClear();
  useEditor.getState().load(design, null);
  flow = new Flow(document.createElement("canvas"), { glyph: () => null, exact: true });
  flow.setView("iso", false);
  flow.show(diagram());
  flow.size(1200, 800, 1);
});
afterEach(() => {
  flow.destroy();
  vi.restoreAllMocks();
});

describe("the Iso view's hands", () => {
  it("selects what is clicked, adds with Shift, and lets go on the empty floor", () => {
    render(<Hands />);
    const pane = screen.getByTestId("iso-pane");
    fireEvent.pointerDown(pane, over(id("app")));
    fireEvent.pointerUp(pane, over(id("app")));
    expect(useEditor.getState().selection).toEqual([id("app")]);
    fireEvent.pointerDown(pane, { ...over(id("sql")), shiftKey: true });
    fireEvent.pointerUp(pane, { ...over(id("sql")), shiftKey: true });
    expect(useEditor.getState().selection).toEqual([id("app"), id("sql")]);
    fireEvent.pointerDown(pane, { clientX: 4, clientY: 4, button: 0, pointerId: 1 });
    fireEvent.pointerUp(pane, { clientX: 4, clientY: 4, button: 0, pointerId: 1 });
    expect(useEditor.getState().selection).toEqual([]);
  });

  it("moves a part on the 8 px grid; one drag is one undo step, and the floor's scale stays", () => {
    render(<Hands />);
    const pane = screen.getByTestId("iso-pane"), from = over(id("app")), was = placeOf(id("app")), k = flow.isoFrame.k;
    act(() => useEditor.temporal.getState().clear());
    fireEvent.pointerDown(pane, from);
    for (let i = 1; i <= 5; i++) fireEvent.pointerMove(pane, { ...from, clientX: from.clientX + i * 17, clientY: from.clientY + i * 9 });
    const a = flow.floorAt(from.clientX, from.clientY), b = flow.floorAt(from.clientX + 85, from.clientY + 45), now = placeOf(id("app"));
    expect(now.x).toBe(Math.round((was.x + b[0] - a[0]) / 8) * 8);
    expect(now.y).toBe(Math.round((was.y + b[1] - a[1]) / 8) * 8);
    expect(now).not.toEqual(was);
    fireEvent.pointerUp(pane, from);
    act(() => flow.show(diagram()));
    expect(flow.isoFrame.k).toBe(k);
    expect(useEditor.temporal.getState().pastStates).toHaveLength(1);
    act(() => undo());
    expect(placeOf(id("app"))).toEqual(was);
  });

  it("pulls a wire from the port to another part, or clicks one after the other", () => {
    render(<Hands />);
    const pane = screen.getByTestId("iso-pane"), port = screen.getByTestId("iso-port");
    fireEvent.pointerMove(pane, over(id("client")));
    fireEvent.pointerDown(port, over(id("client")));
    fireEvent.pointerMove(port, over(id("app")));
    fireEvent.pointerUp(port, over(id("app")));
    expect(onWire).toHaveBeenLastCalledWith(id("client"), id("app"));
    fireEvent.pointerMove(pane, over(id("lb")));
    fireEvent.pointerDown(port, over(id("lb")));
    fireEvent.pointerUp(port, over(id("lb")));
    expect(onWire).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(pane, over(id("sql")));
    fireEvent.pointerDown(pane, over(id("sql")));
    fireEvent.pointerUp(pane, over(id("sql")));
    expect(onWire).toHaveBeenLastCalledWith(id("lb"), id("sql"));
  });

  it("does it all from the keyboard: pick, move, delete, undo", async () => {
    const user = userEvent.setup();
    render(<Hands />);
    const app = screen.getAllByTestId("iso-part").find((b) => b.dataset.id === id("app"))!, was = placeOf(id("app"));
    app.focus();
    await user.keyboard("{Enter}");
    expect(app).toHaveAttribute("aria-pressed", "true");
    await user.keyboard("{ArrowRight}{Shift>}{ArrowDown}{/Shift}");
    expect(placeOf(id("app"))).toEqual({ x: was.x + 8, y: was.y + 32 });
    await user.keyboard("{Delete}");
    expect(useEditor.getState().doc.nodes).toHaveLength(3);
    expect(useEditor.getState().doc.edges).toHaveLength(1);
    act(() => undo());
    expect(useEditor.getState().doc.nodes).toHaveLength(4);
  });

  it("the arrow keys move a part that was picked with the pointer, and Escape lets go", async () => {
    const user = userEvent.setup();
    render(<Hands />);
    const pane = screen.getByTestId("iso-pane"), was = placeOf(id("app"));
    fireEvent.pointerDown(pane, over(id("app")));
    fireEvent.pointerUp(pane, over(id("app")));
    await user.keyboard("{ArrowRight}");
    expect(placeOf(id("app"))).toEqual({ x: was.x + 8, y: was.y });
    await user.keyboard("{Escape}");
    expect(useEditor.getState().selection).toEqual([]);
  });

  it("pans when the empty floor is dragged, and changes nothing in the design", () => {
    render(<Hands />);
    const pane = screen.getByTestId("iso-pane"), before = useEditor.getState().doc, box = flow.boxOf(id("app"))!;
    fireEvent.pointerDown(pane, { clientX: 4, clientY: 4, button: 0, pointerId: 1 });
    fireEvent.pointerMove(pane, { clientX: 64, clientY: 44, button: 0, pointerId: 1 });
    fireEvent.pointerUp(pane, { clientX: 64, clientY: 44, button: 0, pointerId: 1 });
    expect(flow.boxOf(id("app"))!.x - box.x).toBeCloseTo(60);
    expect(useEditor.getState().doc).toBe(before);
  });
});

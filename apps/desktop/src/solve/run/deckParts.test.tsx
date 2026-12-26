// The pieces of the run panel: the chart's gaps, what was pressed under "What if", and the calm
// load figures.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import type { Registry, RunInfo } from "@/bindings";
import type { Frame } from "@/solve/run/frames";
import { chaos } from "@/solve/run/chaos";
import { RunChart } from "@/solve/run/RunChart";
import { emitFrame, useRun, type SeriesPoint } from "@/solve/run/runStore";
import { startTelemetry, useTelemetry } from "@/solve/run/telemetry";
import { WhatIf } from "@/solve/run/WhatIf";
import { renderWithProviders } from "@/test/renderApp";
import { useFakeApi } from "@/test/mockApi";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

const info = (over: Partial<RunInfo> = {}) => ({ duration_s: 60, nodes: ["app"], edges: [], sample_factor: 1, chaos: [], ...over }) as unknown as RunInfo;
const frame = (tMs: number, util: number) => ({ tMs, windowMs: 33, util: [util], queue: [0], nodeFlags: [0], packetCount: 0, packetTotal: 0, packetEdge: [], packetType: [], packetStart: [], packetTravel: [] }) as unknown as Frame;
const point = (t: number, p95Ms: number, errorRate = 0): SeriesPoint => ({ t, p95Ms, rps: 100, errorRate });

afterEach(() => {
  act(() => useRun.setState({ status: "idle", info: null, frame: null }));
  vi.useRealTimers();
});

describe("the p95 chart", () => {
  it("breaks its line where every request failed, and marks those seconds", () => {
    const { container } = render(<RunChart series={[point(0, 20), point(1, 22), point(2, 0, 1), point(3, 0, 1), point(4, 30)]} duration={10} now={5} limitMs={null} label="p95" />);
    expect(container.querySelectorAll("polyline")).toHaveLength(2);
    const silent = screen.getAllByTestId("run-silent");
    expect(silent).toHaveLength(1);
    expect(silent[0]).toHaveAttribute("x", "200");
    expect(silent[0]).toHaveAttribute("width", "200");
  });
  it("is one line without marks when answers keep coming", () => {
    const { container } = render(<RunChart series={[point(0, 20), point(1, 22, 0.4)]} duration={10} now={2} limitMs={null} label="p95" />);
    expect(container.querySelectorAll("polyline")).toHaveLength(1);
    expect(screen.queryByTestId("run-silent")).toBeNull();
  });
});

describe("What if", () => {
  it("keeps a pressed button pressed for as long as its event lasts", async () => {
    const at5 = { traffic: { at: 5, x: 3, for: 10 } } as unknown as ReturnType<typeof chaos.traffic>;
    useRun.setState({ status: "playing", info: info({ chaos: [at5] }), frame: frame(6000, 10) });
    renderWithProviders(<WhatIf registry={{ kinds: [] } as unknown as Registry} />);
    const button = await screen.findByTestId("what-if-traffic");
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(button).toBeDisabled();
    act(() => useRun.setState({ frame: frame(15_500, 10) }));
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(button).toBeEnabled();
  });
});

describe("the load figures", () => {
  it("are averaged, so one jumpy frame does not show", () => {
    vi.useFakeTimers();
    useRun.setState({ status: "playing", info: info() });
    const stop = startTelemetry(), util = () => useTelemetry.getState().byId.app!.util;
    for (let i = 0; i < 60; i++) emitFrame(frame(i * 33, i % 2 ? 80 : 40));
    vi.advanceTimersByTime(200);
    expect(util()).toBeGreaterThan(52);
    expect(util()).toBeLessThan(68);
    // A jump in time starts again from what is there.
    emitFrame(frame(20_000, 10));
    vi.advanceTimersByTime(200);
    expect(util()).toBe(10);
    stop();
  });
});

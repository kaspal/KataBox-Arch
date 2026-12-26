import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { Flow } from "@/flow/flow";
import { Painter } from "@/flow/paint";
import { AnimationError, HUD_H, MAX_H, MAX_W, MIN_W, paced, renderer, unpackFrames, webmType, type Clock, type FramesInfo } from "@/solve/export/animation";
import { designPng, paperSvg, pictureOf } from "@/solve/export/picture";
import { PACKET_DROP, type Frame } from "@/solve/run/frames";
import { fakeCanvas, written } from "@/test/fakeCanvas";
import { emptyFrame, packFrames } from "@/test/fakeFrames";
import { FAKE_REFERENCE } from "@/test/fakeProblems";

const info: FramesInfo = {
  duration_s: 60,
  sample_factor: 1,
  nodes: ["ref-app", "ref-cache"],
  edges: ["ref-e1"],
  fps: 30,
  from_s: 2,
  design: FAKE_REFERENCE,
};

describe("animated export frames (M7b.2)", () => {
  it("unpack what Rust packs, and refuse anything else", () => {
    const buf = packFrames(info, [emptyFrame(0), emptyFrame(1), emptyFrame(2)]);
    const { info: got, frames } = unpackFrames(buf);
    expect(got).toEqual(info);
    expect(frames.map((f) => f.frame)).toEqual([0, 1, 2]);
    expect(() => unpackFrames(buf.slice(0, buf.byteLength - 1))).toThrow(AnimationError);
    const extra = new Uint8Array(buf.byteLength + 1);
    extra.set(new Uint8Array(buf));
    expect(() => unpackFrames(extra.buffer)).toThrow(AnimationError);
  });

  it("paint 1,800 frames for 60 s at 30 fps, each on time from the start (B5)", async () => {
    // A fake clock: sleeping moves time on, and every paint costs 5 ms. Chaining 33 ms waits
    // after each paint would drift by 9 s over the clip; scheduling from the start doesn't.
    let now = 1000;
    const clock: Clock = { now: () => now, sleep: async (ms) => void (now += Math.max(0, ms)) };
    const at: number[] = [];
    const n = await paced(1800, 30, () => {
      at.push(now - 1000);
      now += 5;
    }, clock, () => false);
    expect(n).toBe(1800);
    expect(at).toHaveLength(1800);
    at.forEach((t, i) => expect(Math.abs(t - (i * 1000) / 30)).toBeLessThan(6));
  });

  it("stop when asked", async () => {
    let now = 0;
    const clock: Clock = { now: () => now, sleep: async (ms) => void (now += Math.max(0, ms)) };
    let painted = 0;
    const n = await paced(100, 30, () => void painted++, clock, () => painted >= 10);
    expect(n).toBe(10);
  });

  it("know when the web view can't record WebM", () => {
    // jsdom, like WebKitGTK, has no MediaRecorder.
    expect(webmType()).toBeNull();
  });
});

describe("the picture and the video of a design", () => {
  const t = i18n.getFixedT("en");
  const wide = { ...FAKE_REFERENCE, nodes: FAKE_REFERENCE.nodes.map((n, i) => ({ ...n, position: { x: i * 900, y: 0 } })) };
  const tall = { ...FAKE_REFERENCE, nodes: FAKE_REFERENCE.nodes.map((n, i) => ({ ...n, position: { x: 0, y: i * 500 } })) };
  const frame = (i: number, packets: number[] = []): Frame => ({
    frame: i, tMs: 2000 + i * 33, windowMs: 33, playing: true, finished: false, speed: 1, p95Ms: 31, rps: 1200, errorRate: 0, costMonth: 900, staleRate: 0, retried: 0,
    util: Uint8Array.from([20 + i * 10, 97]), queue: Uint16Array.from([0, 12]), nodeFlags: Uint8Array.from([0, 0]),
    packetCount: packets.length, packetTotal: packets.length, packetEdge: Uint16Array.from(packets.map(() => 0)), packetType: Uint8Array.from(packets), packetStart: Uint16Array.from(packets.map(() => 0)), packetTravel: Uint16Array.from(packets.map(() => 10)),
  });
  const ask = vi.fn(() => 1);
  beforeEach(() => {
    fakeCanvas();
    vi.stubGlobal("requestAnimationFrame", ask);
    ask.mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("fit the video in 1280 x 720 and at least 640 px wide, with even sides", () => {
    for (const design of [FAKE_REFERENCE, wide, tall])
      for (const view of ["2d", "iso"] as const) {
        const r = renderer([frame(0)], { ...info, design }, () => "", t, { lang: "en", view }), { width: w, height: h } = r.canvas;
        expect(w).toBeLessThanOrEqual(MAX_W);
        expect(w).toBeGreaterThanOrEqual(MIN_W);
        expect(h).toBeLessThanOrEqual(MAX_H);
        expect(h).toBeGreaterThan(HUD_H + 60);
        expect((w % 2) + (h % 2)).toBe(0);
        r.done();
      }
  });

  it("paint frame by frame: the run's numbers and words on it, moved only by the recorder", () => {
    const push = vi.spyOn(Flow.prototype, "push"), advance = vi.spyOn(Flow.prototype, "advance"), ball = vi.spyOn(Painter.prototype, "ball");
    const frames = [frame(0), frame(1, [0]), frame(2, [PACKET_DROP]), frame(3)];
    const shoot = () => {
      written.length = 0;
      const r = renderer(frames, info, (f) => `t ${f.tMs} ms`, t, { lang: "en", view: "iso" });
      frames.forEach((_, i) => r.paint(i));
      const text = written.map((w) => [w.canvas === r.canvas, w.text] as const);
      r.done();
      return text;
    };
    const first = shoot();
    // The same frames make the same video, and nothing asks for a frame of its own.
    expect(shoot()).toEqual(first);
    // The requests of the frames are on the wire: the one that left and the one that was dropped.
    const looks = ball.mock.calls.map((c) => c[3]);
    expect(looks).toContain("ball");
    expect(looks).toContain("cross");
    expect(ask).not.toHaveBeenCalled();
    expect(push.mock.calls.slice(0, 4).map(([f]) => f)).toEqual(frames);
    expect(advance.mock.calls.every(([ms]) => Math.abs(ms - 1000 / 30) < 1e-9)).toBe(true);
    // The line under the picture is the recorder's; the loads are written by the parts.
    expect(first.filter(([own]) => own).map(([, x]) => x)).toEqual(["t 2000 ms", "t 2033 ms", "t 2066 ms", "t 2099 ms"]);
    expect(first.some(([own, x]) => !own && x.includes("97%"))).toBe(true);
  });

  it("cut a picture to what is drawn, with each part's name on it", () => {
    const flow = pictureOf(FAKE_REFERENCE, t, { view: "2d", lang: "en", maxW: 1600, maxH: 1200, scale: 2 }), box = flow.extent()!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.w).toBeLessThanOrEqual(flow.cv.width / 2 + 1);
    expect(box.y + box.h).toBeLessThanOrEqual(flow.cv.height / 2 + 1);
    expect(flow.cv.width).toBeLessThan(3200);
    const text = written.map((w) => w.text).join(" ");
    for (const n of FAKE_REFERENCE.nodes) if (n.label) expect(text).toContain(n.label.split(" ")[0]);
    flow.destroy();
  });

  it("save a PNG, and an SVG that holds the picture for a document", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done, type) => done({ arrayBuffer: async () => new TextEncoder().encode(type ?? "").buffer } as Blob));
    expect(new TextDecoder().decode(await designPng(FAKE_REFERENCE, t, { view: "iso", lang: "en" }))).toBe("image/png");
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,AAAA");
    expect(paperSvg(FAKE_REFERENCE, t, "en", "iso")).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 \d+ \d+" width="\d+" height="\d+"><image href="data:image\/png;base64,AAAA" /);
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation((done) => done(null));
    await expect(designPng(FAKE_REFERENCE, t, { view: "iso", lang: "en" })).rejects.toThrow("PNG");
  });
});

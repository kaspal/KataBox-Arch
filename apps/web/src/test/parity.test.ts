// @vitest-environment node
// M13.5: the simulator in the browser plays exactly what the desktop plays. The native side
// (ka-web's `the_parity_fixture_matches_the_native_frames`) hashed the frames of a fixed schedule;
// the built wasm must give the same hash.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { Viewer, initSync, parse_design } from "@web/wasm/ka_web";
import fixture from "./fixtures/parity.json";

initSync({ module: readFileSync(path.resolve(import.meta.dirname, "../wasm/ka_web_bg.wasm")) });

function fnv(bytes: Uint8Array, h = 0xcbf29ce484222325n): bigint {
  for (const b of bytes) h = ((h ^ BigInt(b)) * 0x100000001b3n) & 0xffffffffffffffffn;
  return h;
}

describe("wasm parity (M13.5)", () => {
  it("the wasm frames hash to the native fixture", () => {
    const json = parse_design(new TextEncoder().encode(fixture.design));
    const v = new Viewer(json, fixture.preset);
    v.seek(fixture.seek_us);
    let h = 0xcbf29ce484222325n;
    for (let i = 0; i < fixture.steps; i++) h = fnv(v.step(fixture.dt_us, true, 1), h);
    expect(h.toString(16).padStart(16, "0")).toBe(fixture.fnv);
    v.free();
  });
});

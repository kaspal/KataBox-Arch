// @vitest-environment node
// M13.4: share links are untrusted input. The link reader caps what it inflates and refuses
// anything that isn't a v1 base64url payload; the simulator's parser then reads the JSON
// strictly. Fuzz-style cases: truncated and garbled payloads, a wrong version, a deflate bomb,
// oversize JSON, unknown fields, 151 cards, script-like labels.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { initSync, parse_design } from "@web/wasm/ka_web";
import { SHARE_MAX_JSON_BYTES, ShareLinkError, readShareLink, shareLink } from "@/lib/share";

initSync({ module: readFileSync(path.resolve(import.meta.dirname, "../wasm/ka_web_bg.wasm")) });

const design = readFileSync(path.resolve(import.meta.dirname, "../../../../content/samples/hello-traffic/one-server.kbarch"), "utf8");
const BASE = "https://example.test/viewer/";

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "ok";
  } catch (e) {
    return e instanceof ShareLinkError ? e.code : `other: ${String(e)}`;
  }
}

function parseCode(text: string): string {
  try {
    parse_design(new TextEncoder().encode(text));
    return "ok";
  } catch (e) {
    return String((e as Error).message ?? e).split(":")[0]!;
  }
}

describe("share links are untrusted (M13.4)", () => {
  it("a good link round-trips", async () => {
    const link = await shareLink(design, BASE);
    expect(JSON.parse(await readShareLink(link))).toEqual(JSON.parse(design));
  });

  it("refuses truncated, garbled, wrong-version and non-links", async () => {
    const link = await shareLink(design, BASE);
    expect(await code(readShareLink(link.slice(0, link.length - 40)))).toBe("bad_encoding");
    expect(await code(readShareLink(`${BASE}#v1.!!!not-base64$$`))).toBe("bad_encoding");
    expect(await code(readShareLink(`${BASE}#v1.AAAA`))).toBe("bad_encoding");
    expect(await code(readShareLink(`${BASE}#v2.${link.split("#v1.")[1]}`))).toBe("bad_version");
    expect(await code(readShareLink(`${BASE}#about`))).toBe("not_a_link");
    expect(await code(readShareLink(BASE))).toBe("not_a_link");
    expect(await code(readShareLink(`${BASE}#v1.`))).toBe("bad_encoding");
  });

  it("stops inflating a deflate bomb at the cap", async () => {
    // 4 MB of spaces compresses to a few KB.
    const bomb = await shareLink(" ".repeat(4 * 1024 * 1024), BASE).catch(() => null);
    // The desktop refuses to make it (over 24 KB of payload) or it's small enough to make: either
    // way, reading it stops at the cap.
    const link = bomb ?? (await shareLink(" ".repeat(SHARE_MAX_JSON_BYTES + 1), BASE));
    expect(await code(readShareLink(link))).toBe("too_large");
  });

  it("reads the JSON strictly: unknown fields, newer formats, oversize, too many cards", () => {
    expect(parseCode(design)).toBe("ok");
    const v = JSON.parse(design);
    expect(parseCode(JSON.stringify({ ...v, extra: 1 }))).toBe("invalid_file");
    expect(parseCode(JSON.stringify({ ...v, schema_version: 99 }))).toBe("newer_file_schema");
    expect(parseCode("{")).toBe("invalid_file");
    expect(parseCode(" ".repeat(256 * 1024 + 1))).toBe("too_large");
    const many = { ...v, edges: [], nodes: Array.from({ length: 151 }, (_, i) => ({ ...v.nodes[0], id: `n${i}` })) };
    expect(["too_many_nodes", "invalid_design"]).toContain(parseCode(JSON.stringify(many)));
  });

  it("keeps script-like labels as plain data", () => {
    const v = JSON.parse(design);
    v.nodes[0].label = "<img src=x onerror=alert(1)>";
    const back = JSON.parse(parse_design(new TextEncoder().encode(JSON.stringify(v))));
    expect(back.nodes[0].label).toBe("<img src=x onerror=alert(1)>");
  });

  it("no shared or web code renders raw HTML (two known static uses aside)", () => {
    // icons.tsx: bundled glyph markup (GLYPHS), never user data. PrintPage.tsx: desktop-only
    // printing of the app's own SVG export; not in the viewer.
    const allowed = ["solve/icons.tsx", "print/PrintPage.tsx"];
    const roots = [path.resolve(import.meta.dirname, ".."), path.resolve(import.meta.dirname, "../../../desktop/src")];
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) {
          if (e.name !== "node_modules" && e.name !== "wasm") walk(p);
        } else if (/\.(tsx?)$/.test(e.name) && !/\.test\./.test(e.name) && readFileSync(p, "utf8").includes("dangerouslySetInnerHTML")) {
          offenders.push(p);
        }
      }
    };
    roots.forEach(walk);
    expect(offenders.filter((p) => !allowed.some((a) => p.split(path.sep).join("/").endsWith(a)))).toEqual([]);
  });
});

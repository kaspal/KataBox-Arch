// M13 share links: a design travels in the link's fragment, compressed. Rust supplies the
// canonical .kbarch JSON (validated, the same bytes Save writes); this module compresses it with
// deflate-raw and base64url-encodes it as `<SHARE_BASE>#v1.<payload>`. The fragment never
// reaches a server; the web viewer (apps/web) opens it. Links over SHARE_LIMIT_BYTES are
// refused: share the file instead.

/**
 * H6: share links were hidden until the web viewer that opens them shipped. On with the viewer
 * (A7/M13.4); the link opens once the maintainer turns on hosting (maintainer-steps.md).
 */
export const SHARE_LINKS_ENABLED = true;

/** Where the web viewer will live (a maintainer step turns on hosting; see maintainer-steps). */
export const SHARE_BASE = "https://kaspal.github.io/KataBox-Arch/";
export const SHARE_PREFIX = "#v1.";
export const SHARE_LIMIT_BYTES = 24 * 1024;

export class ShareTooLarge extends Error {
  constructor(readonly bytes: number) {
    super(`share link payload is ${bytes} bytes (limit ${SHARE_LIMIT_BYTES})`);
  }
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const body = new Response(bytes as Uint8Array<ArrayBuffer>).body;
  if (!body) throw new Error("no stream");
  return new Uint8Array(await new Response(body.pipeThrough(stream)).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** The link for a design's canonical JSON. Throws ShareTooLarge over the limit. */
export async function shareLink(json: string, base = SHARE_BASE): Promise<string> {
  const packed = await pipe(new TextEncoder().encode(json), new CompressionStream("deflate-raw"));
  const payload = toBase64Url(packed);
  if (payload.length > SHARE_LIMIT_BYTES) throw new ShareTooLarge(payload.length);
  return `${base}${SHARE_PREFIX}${payload}`;
}

/** The most a link may decompress to (the web viewer stops reading past it: no deflate bombs). */
export const SHARE_MAX_JSON_BYTES = 256 * 1024;

export class ShareLinkError extends Error {
  constructor(readonly code: "not_a_link" | "bad_version" | "bad_encoding" | "too_large") {
    super(code);
  }
}

/** Decompress, stopping as soon as the output passes `max` bytes. */
async function inflateCapped(packed: Uint8Array, max: number): Promise<Uint8Array> {
  const body = new Response(packed as Uint8Array<ArrayBuffer>).body;
  if (!body) throw new ShareLinkError("bad_encoding");
  const reader = body.pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) {
        await reader.cancel();
        throw new ShareLinkError("too_large");
      }
      parts.push(value);
    }
  } catch (e) {
    if (e instanceof ShareLinkError) throw e;
    throw new ShareLinkError("bad_encoding");
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}

/** The JSON inside a link's fragment (the web viewer, M13.4): untrusted input, so the version
 * must be `v1`, the encoding base64url, and the decompressed JSON at most `max` bytes. The JSON
 * is then read strictly by the simulator's own parser. */
export async function readShareLink(link: string, max = SHARE_MAX_JSON_BYTES): Promise<string> {
  const hash = link.indexOf("#");
  if (hash < 0) throw new ShareLinkError("not_a_link");
  const fragment = link.slice(hash);
  if (!fragment.startsWith("#v")) throw new ShareLinkError("not_a_link");
  if (!fragment.startsWith(SHARE_PREFIX)) throw new ShareLinkError("bad_version");
  const text = fragment.slice(SHARE_PREFIX.length);
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length === 0) throw new ShareLinkError("bad_encoding");
  let packed: Uint8Array;
  try {
    packed = fromBase64Url(text);
  } catch {
    throw new ShareLinkError("bad_encoding");
  }
  const bytes = await inflateCapped(packed, max);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new ShareLinkError("bad_encoding");
  }
}

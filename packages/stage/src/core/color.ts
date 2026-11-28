// Colour helpers on 6-digit hex.

export function hexRgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`not a 6-digit hex colour: ${hex}`);
  const v = parseInt(m[1]!, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** Linear mix in sRGB: k = 0 → a, k = 1 → b. Returns `#rrggbb`. */
export function mix(a: string, b: string, k: number): string {
  const A = hexRgb(a),
    B = hexRgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i]! - v) * Math.max(0, Math.min(1, k))));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
}

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const [r, g, b] = hexRgb(hex).map(channel) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

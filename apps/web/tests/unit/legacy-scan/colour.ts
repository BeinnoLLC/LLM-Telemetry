// T-26 Run B (LLMTELEMET-297): colour maths shared by the colour-suite ports.
// The legacy suites ran in jsdom where getComputedStyle resolved var(--x) to a
// hex; here var() is resolved statically against tokens.css: the theme block
// first, then the shared `:root{` block, recursively, honouring fallbacks.
import type { RGB } from "./helpers";
import { DARK_SEL, LIGHT_SEL, themeBlock, tokensCss } from "./helpers";

export type Theme = "light" | "dark";
const TOKENS = tokensCss();
const BLOCKS: Record<Theme, string[]> = {
  light: [themeBlock(TOKENS, LIGHT_SEL), themeBlock(TOKENS, "\n:root{")],
  dark: [themeBlock(TOKENS, DARK_SEL), themeBlock(TOKENS, "\n:root{")],
};

function decl(theme: Theme, name: string): string | undefined {
  for (const b of BLOCKS[theme]) {
    const m = new RegExp("(?:^|[{;\\s])" + name + ":\\s*([^;\\n]+)").exec(b);
    if (m) return m[1].trim();
  }
  return undefined;
}

export function hsl2rgb(h: number, s: number, l: number): RGB {
  h /= 360; s /= 100; l /= 100;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number): number => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}

/** Resolve a CSS colour value to RGB in a theme, or null if unresolvable. */
export function resolve(theme: Theme, value: string, depth = 0): RGB | null {
  const v = value.trim();
  if (depth > 12) return null;
  const hex = /^#([0-9a-fA-F]{6})$/.exec(v);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as RGB;
  const h = /^hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*(?:\/\s*[\d.]+)?\)$/.exec(v);
  if (h) return hsl2rgb(+h[1], +h[2], +h[3]);
  const vr = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(v);
  if (vr) {
    const d = decl(theme, vr[1]);
    const got = d ? resolve(theme, d, depth + 1) : null;
    return got ?? (vr[2] ? resolve(theme, vr[2], depth + 1) : null);
  }
  return null;
}

export function lab([r, g, b]: RGB): [number, number, number] {
  const f3 = (v: number): number => {
    v /= 255;
    return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92;
  };
  const R = f3(r), G = f3(g), B = f3(b);
  const f4 = (v: number): number => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const x = f4((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047);
  const y = f4(R * 0.2126 + G * 0.7152 + B * 0.0722);
  const z = f4((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const dE = (c1: RGB, c2: RGB): number => {
  const a = lab(c1), b = lab(c2);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
};

/** Closest pair by dE; [Infinity, "", ""] for fewer than two entries. */
export function worstPair(m: Record<string, RGB>): [number, string, string] {
  const ks = Object.keys(m);
  let w: [number, string, string] = [Infinity, "", ""];
  for (let i = 0; i < ks.length; i++) {
    for (let j = i + 1; j < ks.length; j++) {
      const d = dE(m[ks[i]], m[ks[j]]);
      if (d < w[0]) w = [d, ks[i], ks[j]];
    }
  }
  return w;
}

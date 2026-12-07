// Port of tests/check_accent2_text_contrast.js (T-26 Run B, LLMTELEMET-297).
// LST-310: --accent2 is text in light theme, so its light value must clear
// 4.5:1 on --bg, --card and the accent-wash badge; 3:1 graphic floor; hue
// 180..220; dark --accent2 >= 4.5 on --bg/--card. Computed from the shared
// tokens.css that apps/web/styles/tokens.css forwards to.
import { describe, expect, it } from "vitest";

import {
  DARK_SEL,
  LIGHT_SEL,
  type RGB,
  hexTok as hex,
  ratio,
  rgbOf,
  themeBlock,
  tokensCss,
} from "./legacy-scan/helpers";

const tokens = tokensCss();
const light = themeBlock(tokens, LIGHT_SEL);
const dark = themeBlock(tokens, DARK_SEL);
const rgba = (b: string, n: string): number[] | null => {
  const m = new RegExp(
    "--" + n + ":\\s*rgba\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*([\\d.]+)\\s*\\)",
  ).exec(b);
  return m ? [+m[1], +m[2], +m[3], +m[4]] : null;
};
const over = ([r, g, b, a]: number[], bg: RGB): RGB =>
  [0, 1, 2].map((i) => a * [r, g, b][i] + (1 - a) * bg[i]) as RGB;
const hue = ([r, g, b]: RGB): number => {
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
const r2 = (a: RGB, b: RGB): number => +ratio(a, b).toFixed(2);
const H = (b: string, n: string): RGB => rgbOf(hex(b, n) ?? "#000000");

describe("check_accent2_text_contrast (legacy port)", () => {
  for (const [name, b] of [["light", light], ["dark", dark]] as const) {
    it(`${name} block declares --accent2/--bg/--card as hex`, () => {
      expect(!!hex(b, "accent2") && !!hex(b, "bg") && !!hex(b, "card")).toBe(true);
    });
  }
  const lA2 = H(light, "accent2");
  const lCard = H(light, "card");
  const wash = rgba(light, "accent-wash");
  it("light block declares --accent-wash as rgba (the .olbadge text surface)", () => {
    expect(wash).not.toBeNull();
  });
  const badgeBg = over(wash ?? [0, 0, 0, 0], lCard);
  const surfaces: [string, RGB][] = [
    ["--bg", H(light, "bg")],
    ["--card", lCard],
    ["accent-wash badge", badgeBg],
  ];
  for (const [surface, rgb] of surfaces) {
    it(`light --accent2 text on ${surface} >= 4.5:1`, () => {
      expect(r2(lA2, rgb)).toBeGreaterThanOrEqual(4.5);
    });
  }
  it("light --accent2 chart/bar strokes >= 3:1 on --card", () => {
    expect(r2(lA2, lCard)).toBeGreaterThanOrEqual(3);
  });
  it("light --accent2 keeps its blue-grey hue family", () => {
    const h = Math.round(hue(lA2));
    expect(h >= 180 && h <= 220, `${h}deg`).toBe(true);
  });
  const dA2 = H(dark, "accent2");
  for (const s of ["bg", "card"]) {
    it(`dark --accent2 text on --${s} >= 4.5:1`, () => {
      expect(r2(dA2, H(dark, s))).toBeGreaterThanOrEqual(4.5);
    });
  }
});

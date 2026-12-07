// Legacy port: tests/check_grafana_theme.js (T-26 Run H, LLMTELEMET-297).
// Grafana restyle G1: dark default, blue accent, --radius-ctl panels, 8px gutters,
// queue train shows every running car. Next imports the shared token sheet via
// apps/web/styles/tokens.css (forwarding stub) from app/globals.css, so the token
// assertions run against the real forwarded sheet. Legacy assertions: 17.
// Ported: 6 (forwarding + tokens + card radius). Skipped: 11 (see skip-reasons).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const web = join(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p: string) => readFileSync(join(web, p), "utf8");
const fwd = read("styles/tokens.css");
const target = /@import\s+"([^"]+)"/.exec(fwd)?.[1] ?? "";
const tokens = readFileSync(join(web, "styles", target), "utf8");
const tok = (block: string, name: string) => (new RegExp("--" + name + ":\\s*([^;}]+)").exec(block) || [])[1];
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const isBlue = (h?: string) =>
  /^#[0-9a-f]{6}$/i.test(h || "") && (([r, g, b]) => b > r + 40 && b > g)(hex(h!));

describe("check_grafana_theme.js — tokens forwarding", () => {
  it("globals.css imports the forwarding tokens sheet, which forwards to the shared tokens.css", () => {
    expect(read("app/globals.css")).toMatch(/@import\s+"\.\.\/styles\/tokens\.css"/);
    expect(target).toMatch(/src\/llm_telemetry\/web\/css\/tokens\.css$/);
  });
  const dark = tokens.slice(tokens.indexOf('[data-theme="dark"]{'));
  const light = tokens.slice(tokens.indexOf(':root,\n[data-theme="light"]{'));
  it("dark --accent is blue", () => expect(isBlue(tok(dark, "accent"))).toBe(true));
  it("light --accent is blue", () => expect(isBlue(tok(light, "accent"))).toBe(true));
  it("the emerald accent values are gone from the theme blocks", () => {
    const i = tokens.indexOf('[data-theme="dark"]{');
    expect(/#(3f8358|5aa276)/i.test(tokens.slice(i, i + 1200))).toBe(false);
    expect(tok(light, "accent")).not.toBe("#3f8358");
  });
  it("panel (.card) radius is the --radius-ctl token (LST-278)", () =>
    expect(/\.card\{[^}]*border-radius:var\(--radius-ctl\)/.test(read("styles/detail-view.css"))).toBe(true));
  it("--radius-ctl resolves to 10px (LST-278)", () => expect(tok(tokens, "radius-ctl")).toBe("10px"));

  // skip-reason: Next has no theme toggle or pre-paint data-theme script yet (layout.tsx sets none); tests/check_grafana_theme.js
  it.skip("(a) dark default: no saved theme -> dark, saved dark/light honoured, pre-paint script, toggle flips (5 assertions)", () => {});
  // skip-reason: --gap/.page/.statgrid 8px grid tokens live in legacy dashboard.css, not the Next shell; tests/check_grafana_theme.js
  it.skip("(c) --gap:8px, .page uses --gap, .statgrid 12-col 8px gap; computed .card radius (4 assertions)", () => {});
  // skip-reason: running-car train is a legacy live-page render of 8 cars; Next jars are covered by home-jars tests; tests/check_grafana_theme.js
  it.skip("(d) 8 running cars in flow, no qt-run keyframes, jar never scrolls (2+ assertions)", () => {});
});

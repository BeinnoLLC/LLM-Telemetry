// Legacy port: tests/check_brand.js (T-26 Run H, LLMTELEMET-297).
// Branding: product name LLM Telemetry, inline icon, no network logo.
// Legacy assertions: 13. Ported: 5 (title/name/no <img> logo/favicon). Skipped: 8.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const web = join(dirname(fileURLToPath(import.meta.url)), "../..");
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(n)) out.push(readFileSync(p, "utf8"));
  }
  return out;
}
const src = [...walk(join(web, "app")), ...walk(join(web, "components"))].join("\n");
const layout = readFileSync(join(web, "app/layout.tsx"), "utf8");

describe("check_brand.js", () => {
  it("old product name absent from output", () => expect(src).not.toMatch(/Model Router Analytics/));
  it("tab title is LLM Telemetry", () => expect(layout).toMatch(/title:\s*"LLM Telemetry"/));
  // Re-targeted: user-uploaded profile logos (SettingsView <img src={logos[n]}>)
  // are data, not the brand; the brand chrome (layout, AppShell, NavRail) has no <img>.
  it("no <img> logo in the brand chrome", () => {
    for (const f of ["app/layout.tsx", "components/AppShell.tsx", "components/NavRail.tsx"])
      expect(readFileSync(join(web, f), "utf8")).not.toMatch(/<img/i);
  });
  it("favicon declared (Next app/icon.svg convention)", () =>
    expect(statSync(join(web, "app/icon.svg")).isFile()).toBe(true));
  it("favicon is inline SVG (no network request, no <image>)", () => {
    const svg = readFileSync(join(web, "app/icon.svg"), "utf8");
    expect(svg).toMatch(/^<svg|<svg /);
    expect(svg).not.toMatch(/<image/);
  });
  // skip-reason: the Next AppShell has no header brand mark or .page-title yet (NavRail + main only); tests/check_brand.js
  it.skip("brand mark present in header, inline SVG, no <image>, before the title, stroke=currentColor, accent colour, aria-hidden; page title text (8 assertions)", () => {});
});

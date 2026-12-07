// Legacy port: tests/check_logs_gutter.js (T-26 Run H, LLMTELEMET-297; LST-254).
// The retired #logbtn edge tab must not creep back into the Next app, plus the
// CSS hygiene checks that still have a Next counterpart. Re-targeted from
// src/llm_telemetry/web/{css/dashboard.css,dashboard.html} to apps/web
// styles/ + app/ CSS and components/ + app/ TSX.
// Legacy assertions: 11. Ported: 5. Skipped: 6 (in 3 skip blocks).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const web = join(dirname(fileURLToPath(import.meta.url)), "../..");
const walk = (d: string, ext: RegExp, out: string[] = []): string[] => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p, ext, out);
    else if (ext.test(p)) out.push(p);
  }
  return out;
};
const css = [...walk(join(web, "styles"), /\.css$/), ...walk(join(web, "app"), /\.css$/)]
  .map((f) => readFileSync(f, "utf8")).join("\n");
const tsx = [...walk(join(web, "components"), /\.tsx$/), ...walk(join(web, "app"), /\.tsx$/)]
  .map((f) => readFileSync(f, "utf8")).join("\n");
const rule = (sel: string) => {
  const m = css.match(new RegExp("(?:^|\\n)\\s*" + sel.replace(/[.#]/g, "\\$&") + "\\{([^}]*)\\}"));
  return m && m[1];
};

describe("check_logs_gutter.js", () => {
  it("no floating Logs tab CSS left (no #logbtn rule, no --logtab-* variable)", () => {
    expect(/logbtn|logtab/.test(css)).toBe(false);
  });
  it("no floating Logs tab markup in the app components", () => {
    expect(/logbtn|logtab/.test(tsx)).toBe(false);
  });
  it("no page reserves the dead edge-tab gutter", () => {
    expect(/max\(\s*var\(--pad\)\s*,\s*var\(--logtab-gutter\)\s*\)/.test(css)).toBe(false);
  });
  it("jar tiles carry no chopper mask", () => {
    expect(rule(".qt-cars")).not.toBeNull();
    expect(/mask-image/.test(rule(".qt-cars") ?? "")).toBe(false);
  });
  it("dead .n2 rule stays removed", () => {
    expect(/\n\s*\.n2\{/.test(css)).toBe(false);
  });
  // skip-reason: tests/check_logs_gutter.js `.page{padding:var(--pad) var(--pad) 40px var(--pad)}` and
  // `body.hasnav .page` — the Next shell lays out with a CSS grid (home-base.css), no .page/.hasnav rules.
  it.skip(".page pads symmetrically / nav rules only touch padding-left", () => {});
  // skip-reason: tests/check_logs_gutter.js .fbwrap/.fb-label/.kseg + `fbwrap` markup — no Next fleet bar
  // yet (check_fleet_bar is blocked in T-26 for the same reason).
  it.skip("fleet-bar wrapper min-width:0, labels collapse at 1023px, markup carries .fbwrap", () => {});
  // skip-reason: tests/check_logs_gutter.js `.olhead{flex-wrap:wrap}` — the Ollama host card header has
  // no Next counterpart yet.
  it.skip(".olhead wraps long hostnames", () => {});
});

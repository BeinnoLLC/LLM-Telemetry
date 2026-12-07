// T-26 Run I-2 (LLMTELEMET-297): shared reader for the Next stylesheets
// (apps/web/styles/*.css + app/globals.css, comments stripped) so ported
// legacy CSS-regex suites scan the Next sources instead of dashboard.html.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "@playwright/test";

export const WEB = join(__dirname, "..");
export const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "");

export function cssSources(): [string, string][] {
  const dir = join(WEB, "styles");
  const out: [string, string][] = readdirSync(dir)
    .filter((f) => f.endsWith(".css"))
    .map((f) => [`styles/${f}`, strip(readFileSync(join(dir, f), "utf8"))]);
  out.push(["app/globals.css", strip(readFileSync(join(WEB, "app", "globals.css"), "utf8"))]);
  return out;
}

export const allCss = (): string => cssSources().map(([, t]) => t).join("\n");

export function srcFiles(dir: string): [string, string][] {
  const out: [string, string][] = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...srcFiles(p));
    else if (/\.(tsx?|jsx?)$/.test(f)) out.push([p.slice(WEB.length + 1), strip(readFileSync(p, "utf8"))]);
  }
  return out;
}

/** A legacy assertion whose subject the Next tree does not render. */
export const missing = (name: string, reason: string): void =>
  test(name, () => {
    test.fixme(true, reason);
  });

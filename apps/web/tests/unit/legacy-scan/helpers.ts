// T-26 Run B (LLMTELEMET-297): shared plumbing for the static token-scan
// ports of tests/check_*.js. The legacy suites scanned
// src/llm_telemetry/web/{css,js}; the ports scan the Next.js equivalents:
//   css  -> apps/web/styles/**/*.css + apps/web/app/**/*.css
//   js   -> apps/web/{app,components,lib}/**/*.{ts,tsx}
// The shared token sheet is still src/llm_telemetry/web/css/tokens.css (the
// apps/web stub @imports it, see tokens-guard.test.ts).
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

export const WEB = process.cwd();
export const ROOT = resolve(WEB, "../..");
export const TOKENS_PATH = join(ROOT, "src/llm_telemetry/web/css/tokens.css");
export const tokensCss = (): string => readFileSync(TOKENS_PATH, "utf8");

const SKIP_DIRS = new Set(["node_modules", ".next", "tests"]);

function walk(dir: string, ext: RegExp): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) out.push(...walk(join(dir, e.name), ext));
    } else if (ext.test(e.name)) out.push(join(dir, e.name));
  }
  return out.sort();
}

/** apps/web CSS (the legacy web/css set). The forwarding stub tokens.css is
 *  excluded exactly as the legacy scans excluded tokens.css. */
export function webCssFiles(opts: { includeTokens?: boolean } = {}): string[] {
  return ["styles", "app"]
    .flatMap((d) => walk(join(WEB, d), /\.css$/))
    .filter((f) => opts.includeTokens || !f.endsWith("tokens.css"));
}

/** apps/web TS/TSX source (the legacy web/js set). */
export function webCodeFiles(): string[] {
  return ["app", "components", "lib"].flatMap((d) => walk(join(WEB, d), /\.(ts|tsx)$/));
}

export const read = (f: string): string => readFileSync(f, "utf8");
export const rel = (f: string): string => relative(WEB, f);

/** Blank comments but keep line numbers (legacy blankComments). */
export const blankComments = (src: string): string =>
  src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));

/** tokens.css theme blocks, located exactly as the legacy suites did. */
export function themeBlock(tokens: string, sel: string): string {
  const i = tokens.indexOf(sel);
  return i < 0 ? "" : tokens.slice(i, tokens.indexOf("\n}", i));
}
export const LIGHT_SEL = ':root,\n[data-theme="light"]{';
export const DARK_SEL = '[data-theme="dark"]{';

export const hexTok = (b: string, n: string): string | undefined =>
  (new RegExp("--" + n + ":\\s*(#[0-9a-fA-F]{6})\\b").exec(b) || [])[1];

// WCAG 2.x relative luminance / contrast (legacy formula, .03928 knee).
const lin = (c: number): number => {
  c /= 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
export type RGB = [number, number, number];
export const rgbOf = (h: string): RGB =>
  [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
export const lum = ([r, g, b]: RGB): number =>
  0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export const ratio = (a: RGB, b: RGB): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// Legacy port: tests/check_inline_sized_elements.js (T-26 Run H, LLMTELEMET-297).
// P2-05 (#29) custom lint: a sized inline element is a 0x0 element. Same rule,
// same tag list, same escapes; re-targeted from src/llm_telemetry/web/css to the
// Next stylesheets in apps/web/styles (+ app/*.css). Legacy assertions: 2. Ported: 2.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const web = join(dirname(fileURLToPath(import.meta.url)), "../..");
const DIRS = [join(web, "styles"), join(web, "app")];
const INLINE_TAGS = ["i", "span", "em", "b", "small", "code", "a", "strong", "abbr", "sub", "sup"];
const SIZE_PROPS = /^(width|height|min-width|min-height|max-width|max-height|inline-size|block-size|aspect-ratio)$/;
const ESCAPES = /^(display|float|position|flex|grid-area|contain)$/;

const files = DIRS.filter(existsSync).flatMap((d) =>
  readdirSync(d).filter((f) => f.endsWith(".css")).map((f) => join(d, f)),
);

function rulesOf(css: string) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return (clean.match(/[^{}]+\{[^{}]*\}/g) || []).map((rule) => {
    const at = rule.indexOf("{");
    return { sel: rule.slice(0, at).trim(), body: rule.slice(at + 1, -1) };
  });
}
const baseSelector = (s: string) => s.replace(/:{1,2}[\w-]+(\([^)]*\))?/g, "").trim();

function offenders(): string[] {
  const sizing = new Set<string>();
  for (const f of files)
    for (const { sel, body } of rulesOf(readFileSync(f, "utf8"))) {
      const boxed =
        /display\s*:\s*(inline-block|inline-flex|block|flex|grid|inline-grid|flow-root|table)/.test(body) ||
        /(float\s*:\s*(left|right))|(position\s*:\s*(absolute|fixed))/.test(body);
      if (boxed) sel.split(",").forEach((p) => sizing.add(baseSelector(p)));
    }
  const out: string[] = [];
  for (const f of files)
    for (const { sel, body } of rulesOf(readFileSync(f, "utf8"))) {
      const decls = body.split(";").map((d) => d.trim()).filter(Boolean);
      const props = decls.map((d) => d.split(":")[0].trim().toLowerCase());
      const sizes = decls.filter((d) => SIZE_PROPS.test(d.split(":")[0].trim().toLowerCase()));
      if (!sizes.length) continue;
      const inlineParts = sel.split(",").map((s) => s.trim()).filter((p) => {
        const last = p.split(/[\s>+~]+/).filter(Boolean).pop() || "";
        return INLINE_TAGS.includes(last.replace(/[.#:[].*$/, "").toLowerCase());
      });
      if (!inlineParts.length) continue;
      if (props.some((p) => ESCAPES.test(p))) continue;
      if (/position\s*:\s*(absolute|fixed)/.test(body)) continue;
      if (/float\s*:/.test(body)) continue;
      if (baseSelector(sel).split(",").some((p) => sizing.has(baseSelector(p)))) continue;
      out.push(`${f}: "${sel}" (${sizes.join("; ")})`);
    }
  return out;
}

describe("check_inline_sized_elements.js", () => {
  it("found stylesheets to check", () => expect(files.length).toBeGreaterThan(0));
  it("no rule sizes an inline element without a sizing display", () => expect(offenders()).toEqual([]));
});

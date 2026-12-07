// Port of tests/check_mono_token.js (T-26 Run B, LLMTELEMET-297).
// No monospace stack / var(--mono, fallback) / font-family monospace outside
// tokens.css. Legacy walked web/**/*.{css,js}; the port walks apps/web CSS +
// app/components/lib TS(X), excluding the tokens.css stub.
import { describe, expect, it } from "vitest";

import { read, rel, webCodeFiles, webCssFiles } from "./legacy-scan/helpers";

const stripComments = (src: string): string =>
  src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

describe("check_mono_token (legacy port)", () => {
  it("no monospace fallback/stack outside tokens.css", () => {
    const bad: string[] = [];
    for (const f of [...webCssFiles(), ...webCodeFiles()]) {
      const src = stripComments(read(f));
      if (/ui-monospace|SFMono-Regular|Menlo,monospace/.test(src)) bad.push(rel(f) + ": stack");
      if (/var\(--mono\s*,/.test(src)) bad.push(rel(f) + ": fallback");
      const re = /(?:^|[;{])\s*(?:font(?:-family)?\s*:\s*[^;}]*monospace[^;}]*[;}])/gm;
      if (re.test(src)) bad.push(rel(f) + ": monospace");
    }
    expect(bad).toEqual([]);
  });
});
